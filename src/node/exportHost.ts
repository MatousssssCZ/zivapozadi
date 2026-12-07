import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { EncoderHost } from '../core/export/runExport';
import type { ExportPlan } from '../core/export/plan';
import { estimateOutputBytes } from '../core/export/plan';
import type { SimState } from '../core/sim/types';
import { runFfmpeg, explainFfmpegError, pickVideoEncoder, type RunResult, type VideoEncoderChoice } from './ffmpeg';
import { writeFileAtomic } from './projectIO';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';

export class ExportError extends Error { constructor(msg: string) { super(msg); this.name = 'ExportError'; } }

interface WorkManifest {
  format: 'zimni-scena-export'; version: 1; jobHash: string; output: string;
  width: number; height: number; fps: number; totalFrames: number; chunkFrames: number;
  chunks: { index: number; startFrame: number; endFrame: number; done: boolean; file: string }[];
}

/** Ověření výstupní cesty a volného místa před exportem. */
export async function validateOutput(outputPath: string, plan: ExportPlan): Promise<void> {
  if (!outputPath) throw new ExportError('Není zvolena výstupní cesta.');
  const ext = path.extname(outputPath).toLowerCase(), want = `.${plan.container ?? 'mp4'}`;
  if (!plan.diagnosticPng && ext !== want) throw new ExportError(`Výstupní soubor musí mít příponu ${want}.`);
  const dir = path.dirname(path.resolve(outputPath));
  try { const st = await fs.stat(dir); if (!st.isDirectory()) throw new Error(); }
  catch { throw new ExportError(`Výstupní složka neexistuje: ${dir}`); }
  try { const st = await fs.stat(outputPath); if (st.isDirectory()) throw new ExportError(`Výstupní cesta je složka: ${outputPath}`); } catch (e) { if (e instanceof ExportError) throw e; }
  try { await fs.access(dir, (await import('node:fs')).constants.W_OK); } catch { throw new ExportError(`Do výstupní složky nelze zapisovat: ${dir}`); }
  const need = estimateOutputBytes(plan) * 2.1 + 200e6;
  try {
    const sf = await fs.statfs(dir);
    const free = Number(sf.bavail) * Number(sf.bsize);
    if (free < need) throw new ExportError(`Nedostatek místa na disku: volno ${(free / 1e9).toFixed(1)} GB, odhad potřeby ${(need / 1e9).toFixed(1)} GB (části + výsledný soubor).`);
  } catch (e) { if (e instanceof ExportError) throw e; /* statfs nedostupné – pokračujeme */ }
}

/**
 * Enkodér v Node: každá část = samostatný proces FFmpeg (surové RGBA přes stdin → H.264 MP4),
 * checkpointy a manifest v pracovní složce `<výstup>.casti/`. Po dokončení spojení bez překódování
 * a připojení zvuku.
 */
export class NodeEncoderHost implements EncoderHost {
  readonly workDir: string;
  private manifest!: WorkManifest;
  private plan!: ExportPlan;
  /** běžící části: každá má vlastní proces FFmpeg (souběžný export po částech) */
  private runs = new Map<number, { proc: ChildProcessWithoutNullStreams; done: Promise<RunResult>; failed: string | null; tmp: string }>();
  private lastBegun = -1;
  private mfQueue: Promise<void> = Promise.resolve();
  /** zvolený kodér (popis pro uživatele) */ encoder: VideoEncoderChoice | null = null;

  constructor(private ffmpeg: string, readonly outputPath: string, private projectDir: string, private log: (m: string) => void = () => {}) {
    this.workDir = path.resolve(outputPath) + '.casti';
  }

  private mfPath() { return path.join(this.workDir, 'manifest.json'); }
  /** zápisy manifestu za sebou (souběžné části končí v libovolném pořadí) */
  private saveManifest() { this.mfQueue = this.mfQueue.then(() => writeFileAtomic(this.mfPath(), JSON.stringify(this.manifest, null, 2))); return this.mfQueue; }

  async prepare(plan: ExportPlan) {
    this.plan = plan;
    await validateOutput(this.outputPath, plan);
    if (!plan.diagnosticPng) {
      this.encoder = pickVideoEncoder(this.ffmpeg, plan.encoder ?? 'auto', plan.bitDepth ?? 8, { crf: plan.crf, preset: plan.preset, fps: plan.fps, width: plan.width });
      if (!this.encoder) throw new ExportError(plan.encoder === 'gpu' ? 'Kódování na grafické kartě není k dispozici (FFmpeg nemá funkční NVENC / Quick Sync / AMF / VideoToolbox). Zvolte kodér „automaticky“ nebo „procesor“.' : 'FFmpeg nemá potřebný kodér (libx264 / libx265).');
      this.log(`Kodér: ${this.encoder.label}`);
    }
    let old: WorkManifest | null = null;
    try { old = JSON.parse(await fs.readFile(this.mfPath(), 'utf8')); } catch { /* žádný */ }
    let discardedStale = false;
    const compatible = old && old.format === 'zimni-scena-export' && old.jobHash === plan.jobHash && old.totalFrames === plan.totalFrames && old.chunkFrames === plan.chunkFrames && old.width === plan.width;
    if (old && !compatible) {
      // Projekt nebo nastavení se změnily ⇒ checkpointy jsou zastaralé a nesmí se použít.
      await fs.rm(this.workDir, { recursive: true, force: true });
      discardedStale = true;
      this.log('Zastaralé části exportu byly odstraněny (projekt nebo nastavení se změnily).');
    }
    await fs.mkdir(this.workDir, { recursive: true });
    if (compatible && old) {
      this.manifest = old;
      // Ověř, že hotové části skutečně existují.
      for (const c of this.manifest.chunks) if (c.done) { try { await fs.access(path.join(this.workDir, c.file)); } catch { c.done = false; } }
    } else {
      this.manifest = {
        format: 'zimni-scena-export', version: 1, jobHash: plan.jobHash, output: path.resolve(this.outputPath),
        width: plan.width, height: plan.height, fps: plan.fps, totalFrames: plan.totalFrames, chunkFrames: plan.chunkFrames,
        chunks: plan.chunks.map((c) => ({ ...c, done: false, file: plan.diagnosticPng ? `png_${String(c.index).padStart(4, '0')}` : `cast_${String(c.index).padStart(4, '0')}.mp4` })),
      };
      await this.saveManifest();
    }
    const firstChunk = this.manifest.chunks.findIndex((c) => !c.done);
    const fc = firstChunk === -1 ? this.manifest.chunks.length : firstChunk;
    let checkpoint: SimState | null = null;
    if (fc > 0 && fc < this.manifest.chunks.length) {
      try { checkpoint = JSON.parse(await fs.readFile(path.join(this.workDir, `checkpoint_${String(fc).padStart(4, '0')}.json`), 'utf8')); }
      catch {
        // Checkpoint chybí: bezpečně začít znovu od začátku.
        for (const c of this.manifest.chunks) c.done = false;
        await this.saveManifest();
        return { firstChunk: 0, checkpoint: null, discardedStale, done: [], encoder: this.encoder?.label };
      }
    }
    return { firstChunk: fc, checkpoint, discardedStale, done: this.manifest.chunks.filter((c) => c.done).map((c) => c.index), encoder: this.encoder?.label };
  }

  async saveCheckpoint(i: number, state: SimState) {
    await writeFileAtomic(path.join(this.workDir, `checkpoint_${String(i).padStart(4, '0')}.json`), JSON.stringify(state));
  }

  async beginChunk(i: number) {
    const c = this.manifest.chunks[i];
    const p = this.plan;
    let args: string[], tmp: string;
    const input = ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${p.width}x${p.height}`, '-framerate', String(p.fps), '-i', 'pipe:0'];
    if (p.diagnosticPng) {
      const dir = path.join(this.workDir, c.file);
      await fs.rm(dir, { recursive: true, force: true });
      await fs.mkdir(dir, { recursive: true });
      tmp = dir;
      args = ['-y', ...input, '-start_number', String(c.startFrame), path.join(dir, 'snimek_%07d.png')];
    } else {
      tmp = path.join(this.workDir, c.file.replace('.mp4', '.tmp.mp4'));
      const enc = this.encoder!, pf = enc.args[enc.args.indexOf('-pix_fmt') + 1];
      // vyrovnaná kvalita bez „dýchání“: klíčový snímek po 10 s a jen mírně kvalitnější I/P snímky
      // (u libx264 ipratio/pbratio 1,1 a CRF −3; kodéry karty obdobná konstantní kvalita)
      args = ['-y', ...input, '-an',
        '-vf', `scale=out_color_matrix=bt709:out_range=tv,format=${pf}`, ...enc.args,
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        ...(enc.codec === 'hevc' ? ['-tag:v', 'hvc1'] : []),
        '-video_track_timescale', '15360', '-f', 'mp4', tmp];
    }
    const r = runFfmpeg(this.ffmpeg, args);
    const run = { proc: r.proc, done: r.done, failed: null as string | null, tmp };
    this.runs.set(i, run); this.lastBegun = i;
    r.proc.stdin.on('error', (e) => { run.failed = (e as NodeJS.ErrnoException).code === 'EPIPE' ? 'Enkodér se neočekávaně ukončil.' : e.message; });
    r.done.then((res) => { if (res.code !== 0 && res.code !== null) run.failed = explainFfmpegError(res.stderrTail); });
  }

  async writeFrame(rgba: Uint8Array, chunk = this.lastBegun) {
    const run = this.runs.get(chunk);
    if (!run) throw new ExportError('Enkodér neběží.');
    if (run.failed) throw new ExportError(run.failed);
    if (rgba.byteLength !== this.plan.width * this.plan.height * 4) throw new ExportError(`Snímek má nesprávnou velikost (${rgba.byteLength} B).`);
    const proc = run.proc, ok = proc.stdin.write(rgba);
    if (!ok) {
      await new Promise<void>((resolve, reject) => {
        const onDrain = () => { cleanup(); resolve(); };
        const onClose = () => { cleanup(); reject(new ExportError(run.failed ?? 'Enkodér se neočekávaně ukončil.')); };
        const cleanup = () => { proc.stdin.off('drain', onDrain); proc.off('close', onClose); };
        proc.stdin.once('drain', onDrain); proc.once('close', onClose);
      });
    }
    if (run.failed) throw new ExportError(run.failed);
  }

  async endChunk(i: number) {
    const run = this.runs.get(i); if (!run) throw new ExportError('Enkodér neběží.');
    run.proc.stdin.end();
    const res = await run.done;
    this.runs.delete(i);
    if (res.code !== 0) throw new ExportError(explainFfmpegError(res.stderrTail));
    const c = this.manifest.chunks[i];
    if (!this.plan.diagnosticPng) await fs.rename(run.tmp, path.join(this.workDir, c.file));
    c.done = true;
    await this.saveManifest();
  }

  async finalize() {
    const p = this.plan;
    if (p.diagnosticPng) {
      const outDir = this.outputPath.replace(/\.(mp4|mkv)$/i, '') + '_snimky';
      await fs.rm(outDir, { recursive: true, force: true }); await fs.mkdir(outDir, { recursive: true });
      for (const c of this.manifest.chunks) for (const f of await fs.readdir(path.join(this.workDir, c.file))) await fs.rename(path.join(this.workDir, c.file, f), path.join(outDir, f));
      await fs.rm(this.workDir, { recursive: true, force: true });
      return { outputPath: outDir };
    }
    const list = this.manifest.chunks.map((c) => `file '${path.join(this.workDir, c.file).replace(/'/g, "'\\''")}'`).join('\n');
    const listFile = path.join(this.workDir, 'seznam.txt');
    await fs.writeFile(listFile, list);
    await muxOutput(this.ffmpeg, ['-f', 'concat', '-safe', '0', '-i', listFile], p, this.outputPath, this.projectDir);
    await fs.rm(this.workDir, { recursive: true, force: true });
    return { outputPath: this.outputPath };
  }

  async abort() {
    for (const run of this.runs.values()) { try { run.proc.stdin.destroy(); run.proc.kill('SIGKILL'); } catch { /* */ } await run.done.catch(() => {}); await fs.rm(run.tmp, { recursive: true, force: true }).catch(() => {}); }
    this.runs.clear();
  }
}

/**
 * Výsledný soubor z hotového videa (bez překódování): připojí zvuk podle plánu a zvolí kontejner
 * (MP4 s indexem na začátku / MKV). Zapisuje do dočasného souboru a pak ho přejmenuje.
 */
export async function muxOutput(ffmpeg: string, videoIn: string[], p: ExportPlan, outputPath: string, projectDir: string): Promise<void> {
  const mkv = p.container === 'mkv', tmpOut = path.join(path.dirname(path.resolve(outputPath)), `.${path.basename(outputPath)}.spojovani.${mkv ? 'mkv' : 'mp4'}`);
  const args = ['-y', ...videoIn];
  if (p.audio) {
    const audioPath = path.resolve(projectDir, p.audio.file);
    if (p.audio.mode === 'loop') args.push('-stream_loop', '-1');
    args.push('-i', audioPath, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000');
    const filters: string[] = [];
    if (p.audio.mode === 'silence') filters.push('apad');
    if (p.audio.mode === 'trim' || p.audio.mode === 'loop') filters.push(`afade=t=out:st=${Math.max(0, p.durationSec - 1.5).toFixed(3)}:d=1.5`);
    if (filters.length) args.push('-af', filters.join(','));
    args.push('-t', p.durationSec.toFixed(3));
  } else args.push('-c', 'copy', '-an');
  if (mkv) args.push('-f', 'matroska', tmpOut); // Matroska: čitelná i rozpracovaná, bez přesouvání indexu
  else args.push('-movflags', '+faststart', tmpOut);
  const res = await runFfmpeg(ffmpeg, args).done;
  if (res.code !== 0) { await fs.rm(tmpOut, { force: true }); throw new ExportError(explainFfmpegError(res.stderrTail)); }
  await fs.rename(tmpOut, outputPath);
}

/**
 * Aplikace, rychlá cesta: video kóduje renderer (WebCodecs → kodér grafické karty) a sem posílá jen hotová
 * data MP4 s pozicí v souboru. Zapisují se do dočasného souboru vedle výstupu; dokončení doplní zvuk
 * a kontejner (FFmpeg bez překódování). Bez navazování po částech.
 */
export class StreamFileHost {
  private fh: import('node:fs/promises').FileHandle | null = null;
  private tmp = '';
  private plan!: ExportPlan;
  constructor(private ffmpeg: string | null, readonly outputPath: string, private projectDir: string) {}

  async open(plan: ExportPlan) {
    this.plan = plan;
    await validateOutput(this.outputPath, plan);
    this.tmp = path.join(path.dirname(path.resolve(this.outputPath)), `.${path.basename(this.outputPath)}.zapis.mp4`);
    this.fh = await fs.open(this.tmp, 'w');
  }

  async write(data: Uint8Array, position: number) {
    if (!this.fh) throw new ExportError('Export není připraven.');
    let off = 0;
    while (off < data.byteLength) { const { bytesWritten } = await this.fh.write(data, off, data.byteLength - off, position + off); off += bytesWritten; }
  }

  async finish(): Promise<{ outputPath: string }> {
    if (!this.fh) throw new ExportError('Export není připraven.');
    await this.fh.close(); this.fh = null;
    if (this.ffmpeg) await muxOutput(this.ffmpeg, ['-i', this.tmp], this.plan, this.outputPath, this.projectDir);
    else if (!this.plan.audio && this.plan.container !== 'mkv') await fs.copyFile(this.tmp, this.outputPath);
    else throw new ExportError('FFmpeg nebyl nalezen – zvuk ani formát MKV nelze připojit.');
    await fs.rm(this.tmp, { force: true });
    return { outputPath: this.outputPath };
  }

  async abort() {
    try { await this.fh?.close(); } catch { /* */ }
    this.fh = null;
    if (this.tmp) await fs.rm(this.tmp, { force: true }).catch(() => {});
  }
}

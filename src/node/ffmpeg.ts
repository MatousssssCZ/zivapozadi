import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

/**
 * Hledání FFmpeg: ZIMNI_SCENA_FFMPEG → přibalený ffmpeg-static (v zabalené aplikaci rozbalený mimo asar) → PATH.
 */
export function locateFfmpeg(): { path: string; source: string } | null {
  const env = process.env.ZIMNI_SCENA_FFMPEG;
  if (env && existsSync(env)) return { path: env, source: 'proměnná ZIMNI_SCENA_FFMPEG' };
  try {
    const req = createRequire(typeof __filename !== 'undefined' ? __filename : import.meta.url);
    let p = req('ffmpeg-static') as string | null;
    if (p) {
      p = p.replace('app.asar' + require_sep(), 'app.asar.unpacked' + require_sep());
      if (existsSync(p) && probe(p)) return { path: p, source: 'přibalený ffmpeg-static' };
    }
  } catch { /* nepřibaleno */ }
  if (probe('ffmpeg')) return { path: 'ffmpeg', source: 'systémový ffmpeg (PATH)' };
  return null;
}
function require_sep() { return process.platform === 'win32' ? '\\' : '/'; }

function probe(bin: string): boolean {
  try { const r = spawnSync(bin, ['-hide_banner', '-version'], { timeout: 8000 }); return r.status === 0; } catch { return false; }
}

export function ffmpegHasEncoder(bin: string, name: string): boolean {
  const r = spawnSync(bin, ['-hide_banner', '-encoders'], { timeout: 10000, encoding: 'utf8' });
  return r.status === 0 && new RegExp(`\\s${name}\\s`).test(r.stdout);
}

/** Délka zvukového souboru z výpisu `ffmpeg -i` (bez ffprobe). */
export function probeDuration(bin: string, file: string): number | null {
  const r = spawnSync(bin, ['-hide_banner', '-i', file], { timeout: 20000, encoding: 'utf8' });
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(r.stderr ?? '');
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

export function hasAudioStream(bin: string, file: string): boolean {
  const r = spawnSync(bin, ['-hide_banner', '-i', file], { timeout: 20000, encoding: 'utf8' });
  return /Stream #\d+:\d+.*Audio:/.test(r.stderr ?? '');
}

export interface RunResult { code: number | null; stderrTail: string }

export function runFfmpeg(bin: string, args: string[]): { proc: ChildProcessWithoutNullStreams; done: Promise<RunResult> } {
  const proc = spawn(bin, ['-hide_banner', '-nostdin', '-loglevel', 'error', ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
  let tail = '';
  proc.stderr.on('data', (d: Buffer) => { tail = (tail + d.toString()).slice(-4000); });
  proc.stdout.resume();
  const done = new Promise<RunResult>((resolve) => {
    proc.on('error', (e) => resolve({ code: -1, stderrTail: tail + '\n' + e.message }));
    proc.on('close', (code) => resolve({ code, stderrTail: tail }));
  });
  return { proc, done };
}

/** Převod chybového výstupu FFmpeg na srozumitelnou zprávu. */
export function explainFfmpegError(tail: string): string {
  if (/No space left on device/i.test(tail)) return 'Na disku došlo místo. Uvolněte místo a pokračujte v exportu (dokončené části zůstaly zachovány).';
  if (/Permission denied/i.test(tail)) return 'FFmpeg nemá oprávnění zapisovat do výstupní složky.';
  if (/Unknown encoder|Encoder .* not found/i.test(tail)) return 'Použitý FFmpeg nepodporuje enkodér libx264.';
  if (/No such file or directory/i.test(tail)) return 'FFmpeg nenašel vstupní nebo výstupní soubor: ' + tail.trim().split('\n').slice(-1)[0];
  return 'Chyba enkodéru FFmpeg: ' + (tail.trim().split('\n').slice(-3).join(' ') || 'neznámá chyba');
}

// ---------------------------------------------------------------- výběr kodéru (CPU / grafická karta)
export interface VideoEncoderChoice {
  /** název kodéru FFmpeg */ name: string; codec: 'h264' | 'hevc'; hw: boolean;
  /** srozumitelný popis pro uživatele */ label: string;
  /** argumenty kodéru (bez vstupu a výstupu) */ args: string[];
}
const GPU_CANDIDATES: { id: string; label: string }[] = [
  { id: 'nvenc', label: 'NVIDIA NVENC' }, { id: 'qsv', label: 'Intel Quick Sync' }, { id: 'amf', label: 'AMD AMF' }, { id: 'videotoolbox', label: 'Apple VideoToolbox' },
];
const encWorks = new Map<string, boolean>();
/** Kodér je v FFmpeg a opravdu funguje (zkušební zakódování pár snímků – kodér může být ve výpisu bez ovladače / karty). */
function encoderWorks(bin: string, name: string, pixFmt: string): boolean {
  const key = `${bin}|${name}|${pixFmt}`; const hit = encWorks.get(key); if (hit !== undefined) return hit;
  let ok = false;
  try {
    if (ffmpegHasEncoder(bin, name)) {
      const r = spawnSync(bin, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=320x240:r=30:d=0.2', '-frames:v', '4', '-pix_fmt', pixFmt, '-c:v', name, '-f', 'null', '-'], { timeout: 20000 });
      ok = r.status === 0;
    }
  } catch { ok = false; }
  encWorks.set(key, ok); return ok;
}
/**
 * Volba kodéru: 8 bitů = H.264, 10 bitů = HEVC (Main10). `auto` zkusí grafickou kartu (NVENC, Quick Sync,
 * AMF, VideoToolbox) a jinak procesor (libx264 / libx265); `gpu` jen kartu (jinak null); `cpu` jen procesor.
 * Kvalita: CRF se převede na obdobnou konstantní kvalitu kodéru karty.
 */
export function pickVideoEncoder(bin: string, pref: 'auto' | 'cpu' | 'gpu', bitDepth: 8 | 10, q: { crf: number; preset: string; fps: number; width: number }): VideoEncoderChoice | null {
  const ten = bitDepth === 10, codec: 'h264' | 'hevc' = ten ? 'hevc' : 'h264', pf = ten ? 'p010le' : 'nv12', gop = ['-g', String(q.fps * 10), '-keyint_min', String(q.fps)];
  const cq = String(Math.max(0, q.crf - 3));
  if (pref !== 'cpu') {
    for (const c of GPU_CANDIDATES) {
      const name = `${codec}_${c.id}`;
      if (!encoderWorks(bin, name, pf)) continue;
      const pix = ['-pix_fmt', pf];
      let args: string[];
      if (c.id === 'nvenc') args = [...pix, '-c:v', name, '-preset', 'p6', '-tune', 'hq', '-rc', 'vbr', '-cq', cq, '-b:v', '0', '-spatial-aq', '1', '-bf', '2', ...(ten ? ['-profile:v', 'main10'] : ['-profile:v', 'high']), ...gop];
      else if (c.id === 'qsv') args = [...pix, '-c:v', name, '-preset', 'slower', '-global_quality', cq, ...(ten ? ['-profile:v', 'main10'] : ['-profile:v', 'high']), ...gop];
      else if (c.id === 'amf') args = [...pix, '-c:v', name, '-quality', 'quality', '-rc', 'cqp', '-qp_i', cq, '-qp_p', String(Number(cq) + 2), ...(ten ? ['-profile:v', 'main10'] : ['-profile:v', 'high']), ...gop];
      else args = [...pix, '-c:v', name, '-q:v', String(Math.round(Math.max(30, Math.min(85, 100 - Number(cq) * 2)))), ...(ten ? ['-profile:v', 'main10'] : ['-profile:v', 'high']), ...gop];
      return { name, codec, hw: true, label: `${c.label} (${ten ? 'HEVC 10 bit' : 'H.264'})`, args };
    }
    if (pref === 'gpu') return null;
  }
  if (ten) {
    if (!encoderWorks(bin, 'libx265', 'yuv420p10le')) return null;
    return { name: 'libx265', codec, hw: false, label: 'procesor – libx265 (HEVC 10 bit)', args: ['-pix_fmt', 'yuv420p10le', '-c:v', 'libx265', '-preset', q.preset, '-crf', cq, '-profile:v', 'main10', ...gop, '-x265-params', 'log-level=error:ipratio=1.1:pbratio=1.1:qcomp=0.7'] };
  }
  const level = q.width >= 3840 ? '5.1' : '4.1';
  return { name: 'libx264', codec, hw: false, label: 'procesor – libx264 (H.264)', args: ['-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', q.preset, '-crf', cq, '-profile:v', 'high', '-level:v', level, ...gop, '-sc_threshold', '0', '-x264-params', 'ipratio=1.1:pbratio=1.1:qcomp=0.7'] };
}

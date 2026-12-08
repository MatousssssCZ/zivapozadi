/**
 * Kódování videa přes WebCodecs – prohlížeč i aplikace (Chromium v Electronu).
 *
 * Aplikace: snímky se kreslí na plátna na grafické kartě a jdou rovnou do kodéru karty (NVENC / Quick Sync /
 * AMF / VideoToolbox přes WebCodecs) – bez vyčítání pixelů a bez posílání 8–33 MB surových dat na snímek
 * mezi procesy. Do hlavního procesu putují jen hotová zakódovaná data (MP4 se zapisuje přímo na disk);
 * zvuk a výsledný kontejner doplní FFmpeg bez překódování.
 */
import { Muxer, StreamTarget } from 'mp4-muxer';
import type { EncoderHost } from '../core/export/runExport';
import type { ExportPlan } from '../core/export/plan';
import { zs } from './api';

export type WebPick = { label: string; mux: 'av1' | 'vp9' | 'avc'; config: VideoEncoderConfig; perFrame?: Record<string, unknown> };

/**
 * Výběr kodéru: konstantní kvalita (kvantizér odvozený z CRF), klíčový snímek po 10 s.
 * Měřeno na kluzišti (SSIM Y): AV1/VP9 kvantizér 28 ≈ 22,4 dB rovnoměrně, H.264 (OpenH264, pevný tok) 15,4 dB
 * s propadem na 12 dB u každého klíčového snímku. `hwOnly`: jen kodér grafické karty (jinak null).
 */
export async function pickWebEncoder(w: number, h: number, fps: number, crf: number, pref: 'av1' | 'h264', hwOnly = false): Promise<WebPick | null> {
  const q = Math.max(4, Math.min(55, Math.round(28 + (crf - 20) * 2))), qAvc = Math.max(10, Math.min(45, Math.round(crf + 2)));
  const avcCodec = w * h > 1920 * 1088 ? 'avc1.640033' : 'avc1.640028';
  const cands: WebPick[] = [
    { label: `AV1, konstantní kvalita q${q}`, mux: 'av1', config: { codec: w * h > 1920 * 1088 ? 'av01.0.12M.08' : 'av01.0.08M.08', width: w, height: h, framerate: fps, bitrateMode: 'quantizer' } as VideoEncoderConfig, perFrame: { av1: { quantizer: q } } },
    { label: `VP9, konstantní kvalita q${q}`, mux: 'vp9', config: { codec: 'vp09.00.40.08', width: w, height: h, framerate: fps, bitrateMode: 'quantizer' } as VideoEncoderConfig, perFrame: { vp9: { quantizer: q } } },
    { label: `H.264, konstantní kvalita q${qAvc}`, mux: 'avc', config: { codec: avcCodec, width: w, height: h, framerate: fps, bitrateMode: 'quantizer' } as VideoEncoderConfig, perFrame: { avc: { quantizer: qAvc } } },
    // vysoký tok podle kvality: CRF 18 ≈ 0,3 bitu na pixel, každé +6 CRF polovina
    { label: 'H.264, vysoký proměnný datový tok', mux: 'avc', config: { codec: avcCodec, width: w, height: h, framerate: fps, bitrate: Math.round(w * h * fps * 0.3 * Math.pow(2, (18 - crf) / 6)), bitrateMode: 'variable', latencyMode: 'quality' } },
  ];
  const order = pref === 'h264' ? cands.slice(2) : cands;
  // nejdřív kodér na grafické kartě (NVENC / Quick Sync / AMF přes WebCodecs), pak softwarový
  for (const c of order) {
    for (const hw of hwOnly ? (['prefer-hardware'] as const) : (['prefer-hardware', 'no-preference'] as const)) {
      const cfg = { ...c.config, hardwareAcceleration: hw } as VideoEncoderConfig;
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { ...c, config: cfg, label: `${c.label}${hw === 'prefer-hardware' ? ' – grafická karta' : ' – procesor'}` }; } catch { /* další */ }
    }
  }
  return hwOnly ? null : cands[3];
}

/** Lze v aplikaci použít rychlou cestu (WebCodecs + kodér karty)? Procesor, 10 bitů a PNG jdou přes FFmpeg. */
export function fastDesktopEligible(plan: ExportPlan): boolean {
  return !!zs().exportStreamOpen && typeof VideoEncoder !== 'undefined' && plan.encoder !== 'cpu' && (plan.bitDepth ?? 8) === 8 && !plan.diagnosticPng;
}

/**
 * Aplikace: enkodér WebCodecs (kodér grafické karty) se zápisem MP4 na disk v hlavním procesu.
 * Každá část plánu je samostatný MP4 (začíná klíčovým snímkem) – po pádu nebo zrušení export naváže
 * na hotové části. Vrací null, když karta požadovaný kodek neumí (pak se použije FFmpeg).
 */
export async function desktopWebCodecsHost(outputPath: string, projectDir: string, plan: ExportPlan): Promise<EncoderHost | null> {
  const api = zs();
  if (!fastDesktopEligible(plan) || !api.exportStreamBegin || !api.exportStreamEnd) return null;
  // H.264 (8 bitů) na kodéru karty – NVENC / Quick Sync / AMF / VideoToolbox
  const pick = await pickWebEncoder(plan.width, plan.height, plan.fps, plan.crf, 'h264', true);
  if (!pick) return null;
  const { width: w, height: h, fps } = plan;
  let writes: Promise<void> = Promise.resolve(), inflight = 0, werr: Error | null = null, encErr: Error | null = null, n = 0, key = true;
  let muxer: Muxer<StreamTarget> | null = null, fresh = false, cfg: EncodedVideoChunkMetadata | undefined;
  // popis kodeku přijde jen s prvním výstupem po nastavení kodéru – každá další část (nový MP4) ho dostane znovu
  const encoder = new VideoEncoder({ output: (chunk, meta) => {
    if (meta?.decoderConfig) cfg = meta;
    muxer?.addVideoChunk(chunk, fresh && !meta?.decoderConfig ? cfg : meta); fresh = false;
  }, error: (e) => { encErr = e as Error; } });
  // klíčový snímek na začátku každé části a dál po 10 s
  const opts = () => { const k = key || n % (fps * 10) === 0; key = false; return { keyFrame: k, ...(pick.perFrame ?? {}) } as VideoEncoderEncodeOptions; };
  const ts = () => ({ timestamp: Math.round((n * 1e6) / fps), duration: Math.round(1e6 / fps) });
  const throttle = async () => {
    if (encErr) throw encErr; if (werr) throw werr;
    while (encoder.encodeQueueSize > 4 || inflight > 3) { await new Promise((r) => setTimeout(r, 2)); if (encErr) throw encErr; if (werr) throw werr; }
  };
  return {
    async prepare(p) {
      const r = await api.exportStreamOpen!(outputPath, projectDir, p, pick.label);
      encoder.configure(pick.config);
      console.info('Export videa (aplikace, WebCodecs):', pick.label, r.done.length ? `– navazuje na ${r.done.length} hotových částí` : '');
      const first = p.chunks.findIndex((c) => !r.done.includes(c.index));
      return { firstChunk: first < 0 ? p.chunks.length : first, checkpoint: null, discardedStale: r.discardedStale, done: r.done, encoder: pick.label };
    },
    async saveCheckpoint() { /* vlákna krokují simulaci sama od začátku (deterministicky) */ },
    async beginChunk(i) {
      await api.exportStreamBegin!(i);
      n = plan.chunks[i].startFrame; key = true; writes = Promise.resolve();
      const target = new StreamTarget({
        chunked: true, chunkSize: 8 << 20,
        onData: (data, pos) => {
          const copy = data.slice(); inflight++;
          writes = writes.then(() => api.exportStreamWrite!(copy, pos)).catch((e) => { werr ??= e as Error; }).finally(() => { inflight--; });
        },
      });
      // časy v části od nuly (části se spojují za sebou)
      fresh = true; muxer = new Muxer({ target, video: { codec: pick.mux, width: w, height: h, frameRate: fps }, fastStart: false, firstTimestampBehavior: 'offset' });
    },
    async writeFrame(buf) {
      await throttle();
      const frame = new VideoFrame(buf, { format: 'RGBA', codedWidth: w, codedHeight: h, ...ts() });
      encoder.encode(frame, opts()); frame.close(); n++;
    },
    async writeCanvasFrame(cv) {
      await throttle();
      const frame = new VideoFrame(cv as CanvasImageSource, ts());
      encoder.encode(frame, opts()); frame.close(); n++;
    },
    async endChunk(i) {
      await encoder.flush(); if (encErr) throw encErr;
      muxer!.finalize(); muxer = null;
      await writes; if (werr) throw werr;
      await api.exportStreamEnd!(i);
    },
    async finalize() {
      if (encoder.state !== 'closed') encoder.close();
      return api.exportStreamFinish!();
    },
    async abort() { try { encoder.close(); } catch { /* */ } await writes.catch(() => {}); await api.exportStreamAbort!().catch(() => {}); },
  };
}

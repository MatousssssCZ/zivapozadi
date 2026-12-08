import { runExport, runExportParallel, ExportCancelled, type EncoderHost, type FrameRenderer, type ExportProgress, type ExportResult, type ChunkRenderer } from '../core/export/runExport';
import ExportWorker from './exportWorker?worker&inline';
import type { ImageCache } from './images';
import { planForWorkers, type ExportPlan } from '../core/export/plan';
import { renderFrame } from '../core/render/sceneRenderer';
import type { ProjectFile } from '../core/model/types';
import type { CharacterManifest } from '../core/anim/manifest';
import type { AssetImages } from '../core/render/sceneRenderer';
import { zs } from './api';
import { desktopWebCodecsHost } from './webcodecs';

/** Enkodér přes IPC (FFmpeg běží v hlavním procesu). `writeFrame` čeká na převzetí ⇒ omezená fronta. */
export function ipcEncoderHost(outputPath: string, projectDir: string): EncoderHost {
  return {
    prepare: (plan) => zs().exportPrepare(outputPath, projectDir, plan),
    saveCheckpoint: (i, st) => zs().exportSaveCheckpoint(i, st),
    beginChunk: (i) => zs().exportBeginChunk(i),
    writeFrame: (buf, i) => zs().exportFrame(buf, i),
    ...(zs().exportCanvasFrame ? { writeCanvasFrame: (cv: unknown) => zs().exportCanvasFrame!(cv as OffscreenCanvas) } : {}),
    endChunk: (i) => zs().exportEndChunk(i),
    finalize: () => zs().exportFinalize(),
    abort: () => zs().exportAbort(),
  };
}

/** Vykreslení snímku v cílovém rozlišení do OffscreenCanvas (stejný renderer jako náhled, bez značek). */
export function offscreenRenderer(project: ProjectFile, images: AssetImages, w: number, h: number, readback = true): FrameRenderer {
  const canvas = new OffscreenCanvas(w, h);
  // bez vyčítání pixelů (WebCodecs bere snímek z plátna) zůstane plátno na GPU – výrazně rychlejší kreslení
  const ctx = canvas.getContext('2d', { willReadFrequently: readback }) as unknown as CanvasRenderingContext2D;
  return {
    draw(sim, time) { renderFrame(ctx, w, h, project, sim, images, time); return canvas; },
    render(sim, time) {
      renderFrame(ctx, w, h, project, sim, images, time);
      const d = ctx.getImageData(0, 0, w, h).data;
      return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    },
  };
}

/** Počet souběžných kreslířů: zadaný, jinak jádra − 1 (1–8). */
export function exportWorkers(requested: number): number {
  if (requested > 0) return Math.min(16, Math.round(requested));
  return Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
}

/** Kreslíři částí ve Web Workerech (každý vlastní kopie obrázků, simulace a plátna). */
async function workerRenderers(project: ProjectFile, manifests: Record<string, CharacterManifest>, images: AssetImages, plan: ExportPlan, n: number): Promise<ChunkRenderer[]> {
  const all = (images as ImageCache).entries?.() ?? [];
  const out: ChunkRenderer[] = [];
  for (let k = 0; k < n; k++) {
    const w = new ExportWorker();
    const imgs: [string, ImageBitmap | null][] = await Promise.all(all.map(async ([id, b]) => [id, b ? await createImageBitmap(b) : null] as [string, ImageBitmap | null]));
    const ready = new Promise<void>((res, rej) => { w.onmessage = (e) => (e.data?.type === 'ready' ? res() : rej(new Error('Kreslící vlákno se nespustilo.'))); w.onerror = (e) => rej(new Error(e.message)); });
    w.postMessage({ type: 'init', project, manifests, images: imgs, width: plan.width, height: plan.height, fps: plan.fps, raster: plan.raster }, imgs.map(([, b]) => b).filter((b): b is ImageBitmap => !!b));
    await ready;
    out.push({
      renderChunk: (job, onFrame, signal) => new Promise<void>((resolve, reject) => {
        w.onmessage = async (e) => {
          const m = e.data as { type: string; buf?: ArrayBuffer; error?: string };
          try {
            if (m.type === 'frame') { if (signal?.cancelled) throw new ExportCancelled(); await onFrame(new Uint8Array(m.buf!)); w.postMessage({ type: 'ack' }); }
            else if (m.type === 'chunkDone') resolve();
            else if (m.type === 'error') reject(new Error(m.error));
          } catch (err) { w.postMessage({ type: 'stop' }); reject(err); }
        };
        w.onerror = (e) => reject(new Error(e.message));
        w.postMessage({ type: 'job', job });
      }),
      dispose: () => w.terminate(),
    });
  }
  return out;
}

/**
 * Souběžné kreslení po snímcích (prohlížeč i aplikace s kodérem karty). N vláken kreslí (vlákno k snímky
 * k, k+N, …), hlavní vlákno je skládá ve správném pořadí a předává kodéru po částech plánu. Hotové části
 * z přerušeného exportu se přeskočí (vlákna jen dokrokují simulaci). Výsledek je stejný jako postupné
 * kreslení – simulace je deterministická a každé vlákno ji krokuje celou.
 */
async function runWebInterleaved(project: ProjectFile, manifests: Record<string, CharacterManifest>, plan: ExportPlan, host: EncoderHost, images: AssetImages, n: number,
  onProgress: (p: ExportProgress) => void, signal: { cancelled: boolean }): Promise<ExportResult> {
  const t0 = Date.now() / 1000, total = plan.totalFrames;
  const prep = await host.prepare(plan);
  const doneSet = new Set(prep.done ?? []), todo = plan.chunks.filter((c) => !doneSet.has(c.index));
  const ranges = todo.map((c) => [c.startFrame, c.endFrame] as [number, number]);
  const before = total - todo.reduce((a, c) => a + c.endFrame - c.startFrame, 0), resumed = plan.chunks.length - todo.length;
  const all = (images as ImageCache).entries?.() ?? [];
  const ws: Worker[] = [], ready: Map<number, ImageBitmap | ArrayBuffer> = new Map(), acks: Map<number, Worker> = new Map();
  let failed: Error | null = null, wake: (() => void) | null = null;
  const poke = () => { const f = wake; wake = null; f?.(); };
  try {
    if (todo.length) for (let k = 0; k < n; k++) {
      const w = new ExportWorker(); ws.push(w);
      const imgs: [string, ImageBitmap | null][] = await Promise.all(all.map(async ([id, b]) => [id, b ? await createImageBitmap(b) : null] as [string, ImageBitmap | null]));
      await new Promise<void>((res, rej) => { w.onmessage = (e) => (e.data?.type === 'ready' ? res() : rej(new Error('Kreslící vlákno se nespustilo.'))); w.onerror = (e) => rej(new Error(e.message)); w.postMessage({ type: 'init', project, manifests, images: imgs, width: plan.width, height: plan.height, fps: plan.fps, raster: 'gpu' }, imgs.map(([, b]) => b).filter((b): b is ImageBitmap => !!b)); });
      w.onmessage = (e) => {
        const m = e.data as { type: string; f?: number; bmp?: ImageBitmap; buf?: ArrayBuffer; error?: string };
        if (m.type === 'bitmap') { ready.set(m.f!, (m.bmp ?? m.buf)!); acks.set(m.f!, w); poke(); }
        else if (m.type === 'error') { failed = new Error(m.error); poke(); }
      };
      w.onerror = (e) => { failed = new Error(e.message); poke(); };
      w.postMessage({ type: 'interleave', offset: k, stride: n, total, ranges, gpu: plan.raster === 'gpu' });
    }
    let doneFrames = before;
    const tr = Date.now() / 1000;
    for (const c of todo) {
      await host.beginChunk(c.index);
      for (let f = c.startFrame; f < c.endFrame; f++) {
        while (!ready.has(f)) { if (failed) throw failed; if (signal.cancelled) throw new ExportCancelled(); await new Promise<void>((r) => { wake = r; }); }
        const bmp = ready.get(f)!; ready.delete(f);
        acks.get(f)!.postMessage({ type: 'ack' }); acks.delete(f); // vlákno už může kreslit další snímek
        if (bmp instanceof ArrayBuffer) await host.writeFrame(new Uint8Array(bmp)); else { await host.writeCanvasFrame!(bmp); bmp.close(); }
        doneFrames++;
        const el = Date.now() / 1000 - t0, rate = (doneFrames - before) / Math.max(1e-3, Date.now() / 1000 - tr);
        onProgress({ framesDone: doneFrames, totalFrames: total, chunk: c.index, chunks: plan.chunks.length, elapsedSec: el, etaSec: (total - doneFrames) / rate, fpsRate: rate, phase: 'render', resumedFromChunk: resumed });
      }
      await host.endChunk(c.index);
    }
    onProgress({ framesDone: total, totalFrames: total, chunk: plan.chunks.length - 1, chunks: plan.chunks.length, elapsedSec: Date.now() / 1000 - t0, etaSec: 0, fpsRate: 0, phase: 'finalize', resumedFromChunk: resumed });
    const out = await host.finalize();
    return { outputPath: out.outputPath, frames: total, elapsedSec: Date.now() / 1000 - t0, resumedFromChunk: resumed, discardedStale: prep.discardedStale, finalStateHash: '', encoder: prep.encoder, workers: n };
  } catch (e) {
    await host.abort?.().catch(() => {});
    throw e;
  } finally { for (const w of ws) w.terminate(); for (const b of ready.values()) if (!(b instanceof ArrayBuffer)) b.close(); }
}

export async function exportVideo(project: ProjectFile, manifests: Record<string, CharacterManifest>, plan: ExportPlan, dir: string, outputPath: string, images: AssetImages,
  onProgress: (p: ExportProgress) => void, signal: { cancelled: boolean }): Promise<ExportResult> {
  // aplikace: kodér grafické karty přes WebCodecs (snímky jdou z plátna rovnou do kodéru, na disk jen hotová data);
  // procesor / 10 bitů / PNG nebo karta bez kodéru → FFmpeg po částech (s navazováním)
  const fast = zs().exportCanvasFrame ? null : await desktopWebCodecsHost(outputPath, dir, plan);
  if (fast) {
    // i jedno vlákno přes Web Worker: navázání po částech (vlákno dokrokuje simulaci k první nehotové části)
    const nw = plan.workers === 1 ? 1 : exportWorkers(plan.workers);
    return runWebInterleaved(project, manifests, plan, fast, images, nw, onProgress, signal);
  }
  const host = ipcEncoderHost(outputPath, dir);
  // prohlížeč (WebCodecs) kóduje postupně z plátna; aplikace kreslí části souběžně ve vláknech
  if (zs().exportCanvasFrame && plan.workers !== 1 && typeof OffscreenCanvas !== 'undefined') {
    const nw = exportWorkers(plan.workers);
    if (nw > 1) return runWebInterleaved(project, manifests, plan, host, images, nw, onProgress, signal);
  }
  const n = zs().exportCanvasFrame || plan.workers === 1 ? 1 : exportWorkers(plan.workers);
  if (n > 1) {
    // části nejméně podle počtu vláken – jinak video kratší než jedna část (60 s) kreslí jediné vlákno
    const pp = planForWorkers(plan, n);
    return runExportParallel(project, manifests, pp, host, await workerRenderers(project, manifests, images, pp, n), { onProgress, signal });
  }
  const renderer = offscreenRenderer(project, images, plan.width, plan.height, !zs().exportCanvasFrame && plan.raster !== 'gpu');
  return runExport(project, manifests, plan, host, renderer, { onProgress, signal });
}

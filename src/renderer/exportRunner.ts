import { runExport, runExportParallel, ExportCancelled, type EncoderHost, type FrameRenderer, type ExportProgress, type ExportResult, type ChunkRenderer } from '../core/export/runExport';
import ExportWorker from './exportWorker?worker&inline';
import type { ImageCache } from './images';
import type { ExportPlan } from '../core/export/plan';
import { renderFrame } from '../core/render/sceneRenderer';
import type { ProjectFile } from '../core/model/types';
import type { CharacterManifest } from '../core/anim/manifest';
import type { AssetImages } from '../core/render/sceneRenderer';
import { zs } from './api';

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

export async function exportVideo(project: ProjectFile, manifests: Record<string, CharacterManifest>, plan: ExportPlan, dir: string, outputPath: string, images: AssetImages,
  onProgress: (p: ExportProgress) => void, signal: { cancelled: boolean }): Promise<ExportResult> {
  const host = ipcEncoderHost(outputPath, dir);
  // prohlížeč (WebCodecs) kóduje postupně z plátna; aplikace kreslí části souběžně ve vláknech
  const n = zs().exportCanvasFrame || plan.workers === 1 ? 1 : exportWorkers(plan.workers);
  if (n > 1) return runExportParallel(project, manifests, plan, host, await workerRenderers(project, manifests, images, plan, n), { onProgress, signal });
  const renderer = offscreenRenderer(project, images, plan.width, plan.height, !zs().exportCanvasFrame && plan.raster !== 'gpu');
  return runExport(project, manifests, plan, host, renderer, { onProgress, signal });
}

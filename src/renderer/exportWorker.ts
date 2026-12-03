/**
 * Kreslící Web Worker souběžného exportu: vlastní simulace (obnovená z checkpointu části), obrázky
 * (ImageBitmap) a OffscreenCanvas. Snímky posílá hlavnímu vláknu bez kopírování a čeká na převzetí.
 */
import { setCanvasFactory } from '../core/render/rigRenderer';
import { Simulation } from '../core/sim/simulation';
import { renderFrame, type AssetImages } from '../core/render/sceneRenderer';
import { STEPS_PER_SECOND } from '../core/sim/types';
import type { ProjectFile } from '../core/model/types';
import type { CharacterManifest } from '../core/anim/manifest';

setCanvasFactory((w, h) => new OffscreenCanvas(w, h) as never);
let project: ProjectFile, manifests: Record<string, CharacterManifest>, images: AssetImages, ctx: OffscreenCanvasRenderingContext2D, W = 0, H = 0, fps = 30;
let stop = false, ackWait: (() => void) | null = null;
const post = (m: unknown, tr: Transferable[] = []) => (self as unknown as Worker).postMessage(m, tr);

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data as { type: string; [k: string]: unknown };
  if (m.type === 'ack') { const f = ackWait; ackWait = null; f?.(); return; }
  if (m.type === 'stop') { stop = true; const f = ackWait; ackWait = null; f?.(); return; }
  if (m.type === 'init') {
    project = m.project as ProjectFile; manifests = m.manifests as Record<string, CharacterManifest>; W = m.width as number; H = m.height as number; fps = m.fps as number;
    const map = new Map<string, ImageBitmap | null>(m.images as [string, ImageBitmap | null][]);
    images = { get: (id: string) => map.get(id) } as AssetImages;
    // gpu: plátno zůstane na grafické kartě (Chromium kreslí přes Skia GPU); po snímku se pixely jednou přečtou
    ctx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: m.raster !== 'gpu' })!;
    post({ type: 'ready' }); return;
  }
  if (m.type !== 'job') return;
  stop = false;
  try {
    const job = m.job as { startFrame: number; endFrame: number; checkpoint: unknown; preFrom: number }, spf = STEPS_PER_SECOND / fps;
    const sim = Simulation.restore(project, manifests, job.checkpoint as never);
    let prev: Promise<void> = Promise.resolve();
    for (let f = job.preFrom; f < job.endFrame && !stop; f++) {
      while (sim.state.step < f * spf) sim.step();
      renderFrame(ctx as unknown as CanvasRenderingContext2D, W, H, project, sim, images, f / fps);
      if (f < job.startFrame) continue; // předběh – jen zahřát kresbu
      const d = ctx.getImageData(0, 0, W, H).data, buf = d.buffer as ArrayBuffer;
      await prev; if (stop) break;
      prev = new Promise<void>((r) => { ackWait = r; });
      post({ type: 'frame', buf }, [buf]);
    }
    await prev;
    post({ type: 'chunkDone' });
  } catch (e) { post({ type: 'error', error: (e as Error).message }); }
};

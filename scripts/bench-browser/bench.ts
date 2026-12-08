// Kreslící vlákno benchmarku v prohlížeči: stejný renderer jako export aplikace (OffscreenCanvas ve Web Workeru).
import { setCanvasFactory } from '../../src/core/render/rigRenderer';
import { Simulation } from '../../src/core/sim/simulation';
import { renderFrame, type AssetImages } from '../../src/core/render/sceneRenderer';
import { STEPS_PER_SECOND } from '../../src/core/sim/types';
let soft = true;
// pomocná plátna: softwarová (jako hlavní plátno v režimu procesoru), volitelně výchozí (Chrome je může dát na GPU)
setCanvasFactory((w, h) => { const c = new OffscreenCanvas(w, h); if (soft) { const g = c.getContext.bind(c) as (t: string, o?: object) => unknown; (c as unknown as { getContext: unknown }).getContext = (t: string, o?: object) => g(t, { ...(o ?? {}), willReadFrequently: true }); } return c as never; });
export function runBench(d: { project: any; manifests: any; imgs: [string, ImageBitmap][]; W: number; H: number; fps: number; offset: number; stride: number; frames: number; start: number; gpu: boolean; read: boolean }) {
  soft = (d as { helpers?: string }).helpers !== 'default';
  const { manifests, imgs, W, H, fps, offset, stride, frames, start, gpu, read } = d;
  // diagnostika: vypnutí skupin prvků (jen měření podílu)
  const project = structuredClone(d.project); const mut = String((d as { mut?: string }).mut ?? '');
  const cz = project.cozy as any;
  if (mut.includes('odrazy') && project.rink) project.rink.reflections = false;
  if (mut.includes('mlha') && cz?.air) cz.air.fog = 0;
  if (mut.includes('opar') && cz?.air) cz.air.haze = 0;
  if (mut.includes('dech') && cz?.air) cz.air.breath = false;
  if (mut.includes('jednota') && cz) cz.unity = undefined;
  if (mut.includes('snih')) project.scene.snowfall.enabled = false;
  if (mut.includes('lide')) project.crowd = { ...(project.crowd ?? {}), walkersN: 0, skatersN: 0, walkers: 0, skaters: 0, dogs: 0, cats: 0 } as any;
  if (mut.includes('ptaci') && (project as any).birds) (project as any).birds.enabled = false;
  const map = new Map<string, ImageBitmap>(imgs);
  const images = { get: (id: string) => map.get(id) ?? null } as AssetImages;
  const cv = new OffscreenCanvas(W, H), g = cv.getContext('2d', { willReadFrequently: !gpu })!;
  const sim = Simulation.create(project, manifests), spf = STEPS_PER_SECOND / fps;
  const t0 = performance.now(); let draw = 0, n = 0, js = 0, sim0 = 0; const abT: Record<string, number[]> = {};
  for (let i = offset; i < frames; i += stride) {
    const f = Math.round(start * fps) + i;
    const s0 = performance.now(); while (sim.state.step < f * spf) sim.step(); if (i > offset) sim0 += performance.now() - s0;
    // prokládané varianty (A/B na stejném snímku, stejné vlákno): globalThis.__ABL = varianta
    const vs = String((d as { ab?: string }).ab ?? '').split(',');
    for (const v of vs) {
      (globalThis as { __ABL?: string }).__ABL = v;
      const a = performance.now();
      renderFrame(g as unknown as CanvasRenderingContext2D, W, H, project, sim, images, f / fps); const dj = performance.now() - a;
      if (read) g.getImageData(0, 0, W, H); else { const b = cv.transferToImageBitmap(); b.close(); }
      const dt = performance.now() - a;
      if (i > offset) { (abT[v] ??= []).push(dt); }
      if (v === vs[0]) { js += dj; draw += dt; n++; }
    }
  }
  const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
  return { n, draw, js, sim: sim0, wall: performance.now() - t0, ab: Object.fromEntries(Object.entries(abT).map(([k, v]) => [k || 'výchozí', med(v)])) };
}
if (typeof window === 'undefined') self.onmessage = (ev: MessageEvent) => { (self as unknown as Worker).postMessage(runBench(ev.data)); };

import type { ProjectFile } from '../model/types';
import type { CharacterManifest } from '../anim/manifest';
import { Simulation } from '../sim/simulation';
import type { SimState } from '../sim/types';
import type { ExportPlan } from './plan';

/** Strana enkodéru (Node: přímo; Electron: přes IPC do hlavního procesu). */
export interface EncoderHost {
  /** Připraví pracovní složku; vrátí index první nehotové části a její checkpoint (při navázání). */
  prepare(plan: ExportPlan): Promise<{ firstChunk: number; checkpoint: SimState | null; discardedStale: boolean; /** všechny hotové části (souběžný export je dokončuje mimo pořadí) */ done?: number[]; /** zvolený kodér (popis) */ encoder?: string }>;
  saveCheckpoint(chunkIndex: number, state: SimState): Promise<void>;
  beginChunk(chunkIndex: number): Promise<void>;
  /** Předá snímek; vrací se, až ho enkodér převezme (omezená fronta ⇒ omezená paměť). */
  writeFrame(rgba: Uint8Array, chunkIndex?: number): Promise<void>;
  /** Volitelně: snímek přímo z plátna (bez vyčítání pixelů – prohlížeč / WebCodecs). */
  writeCanvasFrame?(canvas: unknown): Promise<void>;
  endChunk(chunkIndex: number): Promise<void>;
  finalize(): Promise<{ outputPath: string }>;
  abort(): Promise<void>;
}

export interface FrameRenderer {
  render(sim: Simulation, time: number): Uint8Array | Promise<Uint8Array>;
  /** Volitelně: jen vykreslit do plátna (pro `writeCanvasFrame`). */
  draw?(sim: Simulation, time: number): unknown;
}

export interface ExportProgress {
  framesDone: number; totalFrames: number; chunk: number; chunks: number;
  elapsedSec: number; etaSec: number | null; fpsRate: number; phase: 'render' | 'finalize' | 'done';
  resumedFromChunk: number;
}

export interface ExportResult { outputPath: string; frames: number; elapsedSec: number; resumedFromChunk: number; discardedStale: boolean; finalStateHash: string; encoder?: string; workers?: number; /** kolik hotových částí bylo převzato z přerušeného exportu */ resumedChunks?: number }

export class ExportCancelled extends Error { constructor() { super('Export byl zrušen.'); this.name = 'ExportCancelled'; } }

/**
 * Export po snímcích: pro každý snímek posune simulaci na přesný čas, vykreslí ho v cílovém rozlišení
 * a předá enkodéru. Na začátku každé části uloží checkpoint (stav simulace včetně RNG).
 * Průběh nezávisí na rychlosti počítače – žádné snímky se nevynechávají.
 */
export async function runExport(
  project: ProjectFile, manifests: Record<string, CharacterManifest>, plan: ExportPlan,
  host: EncoderHost, renderer: FrameRenderer,
  opts: { onProgress?: (p: ExportProgress) => void; signal?: { cancelled: boolean }; now?: () => number; stopAfterChunks?: number } = {},
): Promise<ExportResult> {
  const now = opts.now ?? (() => Date.now() / 1000);
  const t0 = now();
  const prep = await host.prepare(plan);
  const first = prep.firstChunk;
  let sim: Simulation;
  if (first >= plan.chunks.length) {
    // Všechny části hotové (např. selhalo jen spojení) – rovnou finalizace.
    const out = await host.finalize();
    return { outputPath: out.outputPath, frames: plan.totalFrames, elapsedSec: now() - t0, resumedFromChunk: first, discardedStale: prep.discardedStale, finalStateHash: '' };
  }
  if (first > 0 && prep.checkpoint) {
    sim = Simulation.restore(project, manifests, prep.checkpoint);
    const expected = plan.chunks[first].startFrame * plan.stepsPerFrame;
    if (sim.state.step !== expected) throw new Error(`Checkpoint neodpovídá části ${first} (krok ${sim.state.step} ≠ ${expected}).`);
  } else {
    sim = Simulation.create(project, manifests);
  }
  const framesBefore = plan.chunks[first].startFrame;
  let done = framesBefore;
  let pending: Promise<void> | null = null;
  let chunksThisRun = 0;
  try {
    for (let ci = first; ci < plan.chunks.length; ci++) {
      const ch = plan.chunks[ci];
      if (ci === first) await host.saveCheckpoint(ci, sim.snapshot());
      await host.beginChunk(ci);
      for (let f = ch.startFrame; f < ch.endFrame; f++) {
        if (opts.signal?.cancelled) throw new ExportCancelled();
        const targetStep = f * plan.stepsPerFrame;
        while (sim.state.step < targetStep) sim.step();
        // překrytí: kodér zpracovává předchozí snímek, zatímco se kreslí další (nejvýš jeden v letu)
        if (renderer.draw && host.writeCanvasFrame) { const cv = renderer.draw(sim, f / plan.fps); if (pending) await pending; pending = host.writeCanvasFrame(cv); }
        else { const rgba = await renderer.render(sim, f / plan.fps); if (pending) await pending; pending = host.writeFrame(rgba); }
        done++;
        const el = now() - t0;
        const rate = (done - framesBefore) / Math.max(1e-6, el);
        opts.onProgress?.({ framesDone: done, totalFrames: plan.totalFrames, chunk: ci, chunks: plan.chunks.length, elapsedSec: el, etaSec: rate > 0 ? (plan.totalFrames - done) / rate : null, fpsRate: rate, phase: 'render', resumedFromChunk: first });
      }
      // Checkpoint další části = přesný stav simulace v jejím prvním snímku (vč. RNG).
      // Ukládá se dřív, než je část označena za hotovou ⇒ hotová část má vždy navazující checkpoint.
      if (ci + 1 < plan.chunks.length) {
        const nextStep = plan.chunks[ci + 1].startFrame * plan.stepsPerFrame;
        while (sim.state.step < nextStep) sim.step();
        await host.saveCheckpoint(ci + 1, sim.snapshot());
      }
      if (pending) { await pending; pending = null; }
      await host.endChunk(ci);
      chunksThisRun++;
      if (opts.stopAfterChunks !== undefined && chunksThisRun >= opts.stopAfterChunks && ci < plan.chunks.length - 1) {
        // Testovací přerušení (simulace pádu/zrušení po dokončené části).
        throw new ExportCancelled();
      }
    }
  } catch (e) {
    await host.abort().catch(() => {});
    throw e;
  }
  opts.onProgress?.({ framesDone: done, totalFrames: plan.totalFrames, chunk: plan.chunks.length - 1, chunks: plan.chunks.length, elapsedSec: now() - t0, etaSec: 0, fpsRate: 0, phase: 'finalize', resumedFromChunk: first });
  const out = await host.finalize();
  opts.onProgress?.({ framesDone: done, totalFrames: plan.totalFrames, chunk: plan.chunks.length - 1, chunks: plan.chunks.length, elapsedSec: now() - t0, etaSec: 0, fpsRate: 0, phase: 'done', resumedFromChunk: first });
  return { outputPath: out.outputPath, frames: done, elapsedSec: now() - t0, resumedFromChunk: first, discardedStale: prep.discardedStale, finalStateHash: sim.stateHash(), encoder: prep.encoder, workers: 1, resumedChunks: first };
}

/**
 * Kreslíř části pro souběžný export: obnoví simulaci z checkpointu části, vykreslí snímky
 * [startFrame, endFrame) a každý předá `onFrame` (čeká na převzetí ⇒ omezená paměť).
 */
export interface ChunkRenderer {
  renderChunk(job: { chunk: number; startFrame: number; endFrame: number; checkpoint: SimState; /** předběh: kreslit už od tohoto snímku (stav v checkpointu), snímky před startFrame zahodit */ preFrom: number }, onFrame: (rgba: Uint8Array) => Promise<void>, signal?: { cancelled: boolean }): Promise<void>;
  dispose?(): void | Promise<void>;
}

/**
 * Souběžný export: 1) rychlý průchod samotnou simulací (bez kreslení) uloží checkpoint na začátek každé
 * nehotové části; 2) kreslíři (Web Workery / vlákna) si berou nehotové části a kreslí je současně, každá
 * část jde do vlastního enkodéru; 3) spojení. Výsledek je stejný jako při postupném exportu (simulace je
 * deterministická a každá část začíná z přesného stavu). Hotové části zůstávají – export lze navázat.
 */
export async function runExportParallel(
  project: ProjectFile, manifests: Record<string, CharacterManifest>, plan: ExportPlan,
  host: EncoderHost, renderers: ChunkRenderer[],
  opts: { onProgress?: (p: ExportProgress) => void; signal?: { cancelled: boolean }; now?: () => number } = {},
): Promise<ExportResult> {
  const now = opts.now ?? (() => Date.now() / 1000);
  const t0 = now();
  const prep = await host.prepare(plan);
  const first = prep.firstChunk;
  const doneSet = new Set<number>(); for (let i = 0; i < first; i++) doneSet.add(i);
  for (const i of prep.done ?? []) doneSet.add(i); // části za první nehotovou se mohly dokončit při souběžném běhu
  const todo = plan.chunks.filter((c) => !doneSet.has(c.index)).map((c) => c.index);
  let finalHash = '';
  if (todo.length) {
    // 1) checkpointy (jen simulace – desítky až stovky × rychlejší než kreslení). Kreslíř dostane stav
    // o PRE snímků dřív (předběh): kresba postav si drží plynulé dobíhání pózy, které se po obnovení
    // rozbíhá od nuly – po předběhu je obraz shodný s postupným exportem. Na disk jde přesný začátek části.
    const PRE = 20;
    let sim = Simulation.create(project, manifests);
    const cps = new Map<number, { st: SimState; preFrom: number }>();
    for (const ci of todo) {
      if (opts.signal?.cancelled) throw new ExportCancelled();
      const start = plan.chunks[ci].startFrame, preFrom = Math.max(0, start - PRE);
      while (sim.state.step < preFrom * plan.stepsPerFrame) sim.step();
      const pre = sim.snapshot();
      while (sim.state.step < start * plan.stepsPerFrame) sim.step();
      cps.set(ci, { st: pre, preFrom }); await host.saveCheckpoint(ci, sim.snapshot());
    }
    { const endStep = plan.totalFrames * plan.stepsPerFrame; while (sim.state.step < Math.max(0, endStep - plan.stepsPerFrame)) sim.step(); finalHash = sim.stateHash(); }
    // 2) souběžné kreslení
    const queue = [...todo];
    let framesDone = plan.totalFrames - todo.reduce((a, ci) => a + plan.chunks[ci].endFrame - plan.chunks[ci].startFrame, 0), lastChunk = todo[0];
    const framesBefore = framesDone;
    const progress = () => { const el = now() - t0, rate = (framesDone - framesBefore) / Math.max(1e-6, el); opts.onProgress?.({ framesDone, totalFrames: plan.totalFrames, chunk: lastChunk, chunks: plan.chunks.length, elapsedSec: el, etaSec: rate > 0 ? (plan.totalFrames - framesDone) / rate : null, fpsRate: rate, phase: 'render', resumedFromChunk: first }); };
    let failure: unknown = null;
    const worker = async (r: ChunkRenderer) => {
      while (queue.length && !failure) {
        const ci = queue.shift()!, ch = plan.chunks[ci];
        await host.beginChunk(ci);
        const cp = cps.get(ci)!;
        await r.renderChunk({ chunk: ci, startFrame: ch.startFrame, endFrame: ch.endFrame, checkpoint: cp.st, preFrom: cp.preFrom }, async (rgba) => {
          if (opts.signal?.cancelled) throw new ExportCancelled();
          if (failure) throw failure;
          await host.writeFrame(rgba, ci); framesDone++; lastChunk = ci; progress();
        }, opts.signal);
        await host.endChunk(ci);
      }
    };
    try {
      await Promise.all(renderers.map((r) => worker(r).catch((e) => { failure ??= e; throw e; })));
    } catch (e) {
      await host.abort().catch(() => {});
      throw failure ?? e;
    } finally { for (const r of renderers) await r.dispose?.(); }
  }
  opts.onProgress?.({ framesDone: plan.totalFrames, totalFrames: plan.totalFrames, chunk: plan.chunks.length - 1, chunks: plan.chunks.length, elapsedSec: now() - t0, etaSec: 0, fpsRate: 0, phase: 'finalize', resumedFromChunk: first });
  const out = await host.finalize();
  opts.onProgress?.({ framesDone: plan.totalFrames, totalFrames: plan.totalFrames, chunk: plan.chunks.length - 1, chunks: plan.chunks.length, elapsedSec: now() - t0, etaSec: 0, fpsRate: 0, phase: 'done', resumedFromChunk: first });
  return { outputPath: out.outputPath, frames: plan.totalFrames, elapsedSec: now() - t0, resumedFromChunk: first, discardedStale: prep.discardedStale, finalStateHash: finalHash, encoder: prep.encoder, workers: renderers.length, resumedChunks: doneSet.size };
}

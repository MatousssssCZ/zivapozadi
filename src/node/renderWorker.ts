/** Kreslící vlákno exportu (Node): obnoví simulaci z checkpointu části a kreslí její snímky. */
import { parentPort, workerData } from 'node:worker_threads';
import { loadProject } from './projectIO';
import { loadNodeImages, createNodeFrameRenderer } from './napiRender';
import { Simulation } from '../core/sim/simulation';
import { STEPS_PER_SECOND } from '../core/sim/types';

const { projectDir, width, height } = workerData as { projectDir: string; width: number; height: number };
const lp = await loadProject(projectDir);
const images = await loadNodeImages(lp);
const fr = createNodeFrameRenderer(lp, images, width, height);
let stop = false, ackWait: (() => void) | null = null;
parentPort!.on('message', async (m: { type: string; job?: { startFrame: number; endFrame: number; checkpoint: unknown; preFrom: number }; fps?: number }) => {
  if (m.type === 'ack') { const f = ackWait; ackWait = null; f?.(); return; }
  if (m.type === 'stop') { stop = true; const f = ackWait; ackWait = null; f?.(); return; }
  if (m.type !== 'job') return;
  stop = false;
  try {
    const { startFrame, endFrame, checkpoint, preFrom } = m.job!, spf = STEPS_PER_SECOND / m.fps!;
    const sim = Simulation.restore(lp.project, lp.manifests, checkpoint as never);
    // překrytí: další snímek se kreslí, zatímco enkodér přebírá předchozí (nejvýš jeden v letu)
    let prev: Promise<void> = Promise.resolve();
    for (let f = preFrom; f < endFrame && !stop; f++) {
      // Pustit smyčku událostí vlákna (jednou za snímek): nativní buffery snímků (getImageData) uvolňují
      // finalizery napi, které čekají na otočku smyčky. Bez ní běží celá část v mikroúlohách (await na už
      // splněný slib) a paměť rostla o velikost snímku na každý snímek (1080p: ~9 MB, 300 snímků ≈ 3 GB).
      await new Promise<void>((r) => setImmediate(r));
      while (sim.state.step < f * spf) sim.step();
      if (f < startFrame) { fr.render(sim, f / m.fps!); continue; } // předběh – jen zahřát kresbu
      const px = fr.render(sim, f / m.fps!), buf = px.buffer.slice(px.byteOffset, px.byteOffset + px.byteLength) as ArrayBuffer;
      await prev; if (stop) break;
      prev = new Promise<void>((r) => { ackWait = r; });
      parentPort!.postMessage({ type: 'frame', buf }, [buf]);
    }
    await prev;
    parentPort!.postMessage({ type: 'chunkDone' });
  } catch (e) { parentPort!.postMessage({ type: 'error', error: (e as Error).message }); }
});
parentPort!.postMessage({ type: 'ready' });

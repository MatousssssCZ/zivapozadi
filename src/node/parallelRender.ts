/**
 * Souběžné kreslení částí exportu v Node (příkazová řádka): každé vlákno (worker_threads) má vlastní
 * simulaci, obrázky a plátno; snímky předává hlavnímu vláknu bez kopírování (přenos ArrayBufferu)
 * a čeká na převzetí enkodérem (omezená paměť).
 */
import { Worker } from 'node:worker_threads';
import os from 'node:os';
import type { ChunkRenderer } from '../core/export/runExport';
import { ExportCancelled } from '../core/export/runExport';

/** Počet souběžných kreslířů: zadaný, jinak jádra − 1 (min. 1, max. 8). */
export function workerCount(requested: number | undefined): number {
  if (requested && requested > 0) return Math.min(16, Math.round(requested));
  return Math.max(1, Math.min(8, (os.availableParallelism?.() ?? os.cpus().length) - 1));
}

export function nodeChunkRenderers(projectDir: string, width: number, height: number, fps: number, n: number): ChunkRenderer[] {
  const out: ChunkRenderer[] = [];
  for (let k = 0; k < n; k++) {
    let w: Worker | null = null, ready: Promise<void> | null = null;
    const start = () => {
      w = new Worker(new URL('./renderWorkerBoot.mjs', import.meta.url), { workerData: { projectDir, width, height } });
      ready = new Promise((res, rej) => { w!.once('message', (m) => (m?.type === 'ready' ? res() : rej(new Error('Kreslící vlákno se nespustilo.')))); w!.once('error', rej); });
    };
    out.push({
      async renderChunk(job, onFrame, signal) {
        if (!w) start();
        await ready;
        const wk = w!;
        await new Promise<void>((resolve, reject) => {
          const onMsg = async (m: { type: string; buf?: ArrayBuffer; error?: string }) => {
            try {
              if (m.type === 'frame') {
                if (signal?.cancelled) throw new ExportCancelled();
                await onFrame(new Uint8Array(m.buf!)); wk.postMessage({ type: 'ack' });
              } else if (m.type === 'chunkDone') { cleanup(); resolve(); }
              else if (m.type === 'error') { cleanup(); reject(new Error(m.error)); }
            } catch (e) { cleanup(); wk.postMessage({ type: 'stop' }); reject(e); }
          };
          const onErr = (e: Error) => { cleanup(); reject(e); };
          const cleanup = () => { wk.off('message', onMsg); wk.off('error', onErr); };
          wk.on('message', onMsg); wk.on('error', onErr);
          wk.postMessage({ type: 'job', job, fps });
        });
      },
      async dispose() { if (w) { await w.terminate(); w = null; } },
    });
  }
  return out;
}

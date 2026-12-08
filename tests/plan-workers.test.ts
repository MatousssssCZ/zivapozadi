import { describe, it, expect } from 'vitest';
import { planForWorkers, type ExportPlan } from '../src/core/export/plan';

const base = (total: number, chunkFrames: number, fps = 30): ExportPlan => {
  const chunks = []; for (let s = 0, i = 0; s < total; s += chunkFrames, i++) chunks.push({ index: i, startFrame: s, endFrame: Math.min(total, s + chunkFrames) });
  return { fps, totalFrames: total, chunkFrames, chunks } as unknown as ExportPlan;
};

describe('části pro souběžné kreslení', () => {
  it('krátké video (jedna 60s část) se rozdělí mezi všechna vlákna, beze ztráty a překryvu snímků', () => {
    const p = planForWorkers(base(300, 1800), 3);
    expect(p.chunks.length).toBe(3);
    expect(p.chunks[0].startFrame).toBe(0);
    for (let i = 1; i < p.chunks.length; i++) expect(p.chunks[i].startFrame).toBe(p.chunks[i - 1].endFrame);
    expect(p.chunks.at(-1)!.endFrame).toBe(300);
    expect(p.chunks.map((c) => c.index)).toEqual([0, 1, 2]);
  });
  it('počet částí je násobkem vláken (rovnoměrné vytížení); dlouhé video a jedno vlákno beze změny', () => {
    expect(planForWorkers(base(30 * 150, 1800), 3).chunks.length % 3).toBe(0);
    const long = base(30 * 3600, 1800); expect(planForWorkers(long, 3)).toBe(long);
    const one = base(300, 1800); expect(planForWorkers(one, 1)).toBe(one);
  });
  it('část nejméně 1 s', () => {
    expect(planForWorkers(base(40, 1800), 8).chunkFrames).toBeGreaterThanOrEqual(30);
  });
});

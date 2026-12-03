/**
 * Bruslaři se neodráží jako na povel: fáze odrazů jsou rozložené (i hned po rozjezdu, kdy všichni
 * vyjíždějí z místa) a brusle v póze nepřeskakují (plynulé přechody série / skluzu / brzdy).
 */
import { describe, it, expect } from 'vitest';
import { loadProject } from '../src/node/projectIO';
import { Simulation } from '../src/core/sim/simulation';

describe('rytmus bruslení', () => {
  it('odrazy nejsou synchronní a brusle se mění plynule', { timeout: 120_000 }, async () => {
    const lp = await loadProject('demo/Pastelove-kluziste.zscena');
    const sim = Simulation.create(lp.project, lp.manifests);
    const Rs: number[] = []; let maxJump = 0;
    const prev = new Map<string, { u: number; lat: number; h: number }[]>();
    for (let n = 0; n < 60 * 12; n++) {
      sim.step();
      const sk = (sim.state as unknown as { rink: { sk: Record<string, { push: { on: boolean; t: number; int: number }; fv?: { u: number; lat: number; h: number }[] }> } }).rink.sk;
      let cx = 0, cy = 0, k = 0;
      for (const [id, s] of Object.entries(sk)) {
        if (s.push.on) { const ph = s.push.t / s.push.int; cx += Math.cos(2 * Math.PI * ph); cy += Math.sin(2 * Math.PI * ph); k++; }
        const fv = s.fv; if (!fv) continue;
        const p = prev.get(id); if (p) for (let i = 0; i < 2; i++) maxJump = Math.max(maxJump, Math.abs(fv[i].u - p[i].u), Math.abs(fv[i].lat - p[i].lat), Math.abs(fv[i].h - p[i].h));
        prev.set(id, fv.map((b) => ({ ...b })));
      }
      if (k >= 6 && n >= 60 && n <= 300 && n % 10 === 0) Rs.push(Math.hypot(cx, cy) / k);
    }
    const mean = Rs.reduce((a, b) => a + b, 0) / Rs.length;
    expect(mean).toBeLessThan(0.45); // prvních 5 s po rozjezdu; dřív ~0,6 (všichni v rytmu 1,0 s)
    expect(maxJump).toBeLessThan(0.03); // délky nohy za snímek
  });
});

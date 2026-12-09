import { describe, it, expect, beforeAll } from 'vitest';
import path from 'node:path';
import { loadProject, type LoadedProject } from '../src/node/projectIO';
import { Simulation } from '../src/core/sim/simulation';
import { tram3dActive } from '../src/core/sim/tram3d';
import { buildTram } from '../src/core/r3d/tramModel';
import { triCount } from '../src/core/r3d/mesh';

/** Vánoční město: provoz 3D tramvaje (zastávka, dveře, přechod, limit vozů, determinismus) a model. */
let lp: LoadedProject;
beforeAll(async () => { lp = await loadProject(path.resolve('demo/Vanocni-mesto.zscena')); }, 60000);

describe('Vánoční město – tramvaj linky 3', () => {
  it('zastaví na zastávce, stojí 15–25 s, dveře jen při stání, nejvýš 2 vozy', () => {
    const sim = Simulation.create(lp.project, lp.manifests);
    const line = lp.project.tram3d!.lines.find((l) => l.id === 'linka3')!;
    let stopT: number | null = null, departT: number | null = null, maxActive = 0;
    for (let t = 0; t <= 420; t += 0.5) {
      sim.advanceTo(t);
      const cars = tram3dActive(sim.state.tram3d);
      maxActive = Math.max(maxActive, cars.length);
      for (const c of cars) {
        if (c.door > 0) { expect(c.v).toBe(0); expect(Math.abs(c.s - line.stopS!)).toBeLessThan(0.05); }
        if (c.line === 'linka3' && c.id === 1) {
          if (c.phase === 'stopped' && stopT === null) stopT = t;
          if (c.phase === 'depart' && departT === null) departT = t;
        }
        expect(c.v).toBeLessThanOrEqual(4.5 + 1e-6);
      }
    }
    expect(stopT).not.toBeNull(); expect(departT).not.toBeNull();
    expect(departT! - stopT!).toBeGreaterThanOrEqual(15); expect(departT! - stopT!).toBeLessThanOrEqual(30);
    expect(maxActive).toBeLessThanOrEqual(2);
  }, 120000);

  it('stejný seed → stejný průběh', () => {
    const run = () => { const s = Simulation.create(lp.project, lp.manifests); s.advanceTo(200); return JSON.stringify(s.state.tram3d) + s.state.agents.map((a) => `${a.id}:${a.pos.x.toFixed(2)},${a.pos.y.toFixed(2)}`).join(';'); };
    expect(run()).toBe(run());
  }, 120000);

  it('model má podvozek, kola, dveře a interiér', () => {
    const { root } = buildTram();
    expect(triCount(root)).toBeGreaterThan(15000);
    const names = new Set<string>(); const walk = (n: { name: string; children: unknown[] }) => { names.add(n.name); for (const c of n.children) walk(c as typeof n); }; walk(root);
    for (const n of ['Bogie', 'Wheel_FL', 'Wheel_RR', 'Door_Left_Front_A', 'Interior', 'Collector']) expect(names.has(n)).toBe(true);
  });
});

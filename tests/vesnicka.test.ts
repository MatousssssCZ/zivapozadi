import { describe, it, expect, beforeAll } from 'vitest';
import path from 'node:path';
import { tmpDir } from './helpers';
import { loadProject, type LoadedProject } from '../src/node/projectIO';
import { generateVillage, VILLAGE } from '../scripts/generate-vesnicka-demo';
import { Simulation } from '../src/core/sim/simulation';
import { woodWorld } from '../src/core/sim/ep/wood';
import { villageOutfit, VILLAGE_OUTFITS } from '../src/core/vector/outfit';
import { planExport } from '../src/core/export/plan';

/** Živá zimní vesnička: 4:3, skrytý vstup za štítem, nošení dříví, odhrnování, dobové oblečení. */
let lp: LoadedProject;
beforeAll(async () => {
  const dir = path.join(await tmpDir(), 'ves.zscena');
  await generateVillage(dir);
  lp = await loadProject(dir);
}, 60000);

// domy a střechy (px scény): sem nesmí nikdo vstoupit
const HOUSES = [
  { x0: 0, x1: 390, y0: 240, y1: 600 }, // levá chalupa
  { x0: 410, x1: 590, y0: 330, y1: 495 }, // prostřední chalupa (za pravým štítem vede cesta ke skrytému vstupu – maska)
  { x0: 985, x1: 1440, y0: 330, y1: 530 }, // pravé domy
];
const inHouse = (p: { x: number; y: number }) => HOUSES.some((h) => p.x > h.x0 && p.x < h.x1 && p.y > h.y0 && p.y < h.y1);

describe('Živá zimní vesnička', () => {
  it('export nativně 4:3 (1440 × 1080)', () => {
    const plan = planExport(lp.project);
    expect([plan.width, plan.height]).toEqual([1440, 1080]);
  });

  it('5 min: nikdo na střechách ani ve zdech, zjevení jen mimo obraz / ve dveřích / za štítem, dříví a úklid proběhnou', () => {
    const sim = Simulation.create(lp.project, lp.manifests);
    const hid = lp.project.nav.nodes.filter((n) => n.door || n.hidden);
    const atEntry = (p: { x: number; y: number }) => hid.some((d) => Math.hypot(d.x - p.x, d.y - p.y) < 40);
    const bs = (id: string) => sim.characterOf(id)?.baseScale ?? 1;
    const was = new Map(sim.state.agents.map((a) => [a.id, { hidden: !!a.hidden, pos: { ...a.pos } }]));
    const bad: string[] = [], roof: string[] = [];
    const sleigh = new Set(['ch_koci', 'ch_sane_1', 'ch_sane_2']);
    for (let i = 0; i < 60 * 300; i++) {
      sim.step();
      for (const a of sim.state.agents) {
        const w = was.get(a.id)!;
        if (!a.hidden && !sleigh.has(a.id) && inHouse(a.pos) && !atEntry(a.pos) && roof.length < 5) roof.push(`${sim.time().toFixed(1)} ${a.name} (${a.pos.x.toFixed(0)}, ${a.pos.y.toFixed(0)}) ${a.status}`);
        if (!sleigh.has(a.id) && w.hidden && !a.hidden && !sim.isOffscreen(a.pos, bs(a.id)) && !atEntry(a.pos)) bad.push(`${sim.time().toFixed(1)} objevení ${a.name} (${a.pos.x.toFixed(0)}, ${a.pos.y.toFixed(0)})`);
        if (!sleigh.has(a.id) && !w.hidden && a.hidden && !sim.isOffscreen(w.pos, bs(a.id)) && !sim.isOffscreen(a.pos, bs(a.id)) && !atEntry(w.pos)) bad.push(`${sim.time().toFixed(1)} zmizení ${a.name} (${w.pos.x.toFixed(0)}, ${w.pos.y.toFixed(0)}) ${a.status}`);
        was.set(a.id, { hidden: !!a.hidden, pos: { ...a.pos } });
      }
    }
    expect(roof).toEqual([]);
    expect(bad).toEqual([]);
    const eps = sim.state.episodes!;
    expect(eps.ep_drivi_d.done + eps.ep_drivi_a.done).toBeGreaterThanOrEqual(2); // dříví donesené domů
    expect(woodWorld(eps.ep_drivi_d, sim.time()).logs).toBeLessThanOrEqual(28);
    const log = sim.state.log.map((l) => l.msg).join('\n');
    expect(log).toMatch(/odhrnout sníh/);
    expect(log).toMatch(/polen/);
  }, 120000);

  it('deterministické: stejný projekt → stejný stav po 2 min', () => {
    const a = Simulation.create(lp.project, lp.manifests), b = Simulation.create(lp.project, lp.manifests);
    a.advanceTo(120); b.advanceTo(120);
    expect(a.stateHash()).toBe(b.stateHash());
  }, 60000);

  it('dobové oblečení: žádné péřovky, parky ani sportovní bundy; stabilní ze seedu', () => {
    for (let s = 0; s < 200; s++) for (const age of ['adult', 'senior', 'child'] as const) {
      const o = villageOutfit(s, age, s % 2 ? 'm' : 'f');
      expect(['coat']).toContain(o.top.kind);
      expect(o.age).toBe(age);
    }
    expect(villageOutfit(7, 'adult', 'f')).toEqual(villageOutfit(7, 'adult', 'f'));
    expect(VILLAGE_OUTFITS.some((o) => o.hat === 'kerchief')).toBe(true);
    expect(VILLAGE.road.length).toBeGreaterThan(10);
  });
});

/**
 * Kontrola scény Vánoční město: průběh tramvají (fáze, rychlost, poloha), přechod, cestující;
 * volitelně snímky v zadaných časech.
 * npx tsx scripts/vanocni-mesto-check.ts [--do 600] [--snimky 90,110,140] [--out složka] [--seed N]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadProject } from '../src/node/projectIO';
import { loadNodeImages, createNodeFrameRenderer } from '../src/node/napiRender';
import { Simulation } from '../src/core/sim/simulation';
import { carPose, tram3dActive } from '../src/core/sim/tram3d';
import { TRAM3D_STATS } from '../src/core/render/tram3dRender';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const dir = path.resolve(arg('--scena', 'demo/Vanocni-mesto.zscena')), until = Number(arg('--do', '420')), out = path.resolve(arg('--out', 'vystup-mesto'));
const shots = arg('--snimky', '').split(',').filter(Boolean).map(Number);
const lp = await loadProject(dir);
if (process.argv.includes('--seed')) lp.project.seed = Number(arg('--seed', '1'));
const sim = Simulation.create(lp.project, lp.manifests);
const r = shots.length ? createNodeFrameRenderer(lp, await loadNodeImages(lp), 1920, 1080) : null;
if (shots.length) await fs.mkdir(out, { recursive: true });
let last = '', simMs = 0;
const events: string[] = [];
for (let t = 0; t <= until + 1e-9; t += 0.5) {
  const a = performance.now(); sim.advanceTo(t); simMs += performance.now() - a;
  const st = sim.state.tram3d;
  const desc = tram3dActive(st).map((k) => `${k.line}#${k.id}:${k.phase}`).join(' ');
  if (desc !== last) { const lines = tram3dActive(st).map((k) => { const l = lp.project.tram3d!.lines.find((x) => x.id === k.line)!, P = carPose(l, k.s); return `${k.line}#${k.id} ${k.phase} s=${k.s.toFixed(1)} Z=${P.Z.toFixed(1)} v=${k.v.toFixed(2)} door=${k.door.toFixed(2)} vystoupí ${k.alighted}/${k.nAlight} nastoupí ${k.boarded}/${k.nBoard}${k.holds.length ? ' drží přechod' : ''}${k.yielding ? ' dává přednost' : ''}`; }); events.push(`${t.toFixed(1)} s: ${lines.join(' | ') || '—'}`); last = desc; }
  if (r && shots.some((s) => Math.abs(s - t) < 0.25)) {
    const b = performance.now(); r.render(sim, t); const ms = performance.now() - b;
    await fs.writeFile(path.join(out, `mesto_${String(t).padStart(5, '0')}.png`), r.png());
    console.log(`snímek ${t}s: render ${ms.toFixed(0)} ms (3D ${TRAM3D_STATS.ms.toFixed(0)} ms, ${TRAM3D_STATS.tris} trojúhelníků), viditelných postav ${sim.state.agents.filter((x) => !x.hidden).length}`);
  }
}
console.log(events.join('\n'));
const log = sim.state.log?.filter?.((e: { msg: string }) => /tramvaj|přechod|sněhul|obchod|odhrn|odklidil/i.test(e.msg)).slice(-40) ?? [];
console.log(log.map((e: { t: number; msg: string }) => `${e.t?.toFixed?.(1)} ${e.msg}`).join('\n'));
const { createHash } = await import('node:crypto');
console.log('otisk stavu:', createHash('sha1').update(JSON.stringify(sim.state.agents.map((a) => [a.id, Math.round(a.pos.x * 100), Math.round(a.pos.y * 100), a.hidden])) + JSON.stringify(sim.state.tram3d)).digest('hex').slice(0, 16), 'heap MB', (process.memoryUsage().heapUsed / 1048576).toFixed(0));
console.log(`simulace ${until} s: ${simMs.toFixed(0)} ms, tramvají celkem ${sim.state.tram3d?.runs ?? 0}`);

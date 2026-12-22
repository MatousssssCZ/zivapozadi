/**
 * A02 – Nošení dříví (Živá zimní vesnička). Obyvatel domu vyjde dveřmi (nebo přijde zpoza domu),
 * dojde k hranici polen, třikrát se předkloní a nabere polena do náruče (hranice ubývá po polenech),
 * s náručí jde pomaleji ke dveřím, otevře je a zajde dovnitř. Hranice je trvalý stav: ubývá nošením
 * a pomalu přibývá (domácnost štípe za domem: +1 poleno / 20 s, nejvýš do plné hranice). Když je
 * hranice skoro prázdná, epizoda se odloží (nikdo nenabírá z prázdného místa).
 */
import type { World } from '../../scene/camera';
import type { AgentState } from '../types';
import { registerEpisode, W, S, type ActorHost, type EpisodeConfig, type EpisodeState, type Step } from '../episodes';

export const WOOD = { max: 28, start: 20, take: 6, refillEvery: 20, rows: 4 } as const;
export interface WoodWorld { logs: number; at: number }
export function woodWorld(st: EpisodeState, t: number): WoodWorld {
  const w = (st.world.wood ??= { logs: WOOD.start, at: t }) as WoodWorld;
  // doplňování (štípání za domem) – deterministicky z času
  const k = Math.floor((t - w.at) / WOOD.refillEvery);
  if (k > 0) { w.logs = Math.min(WOOD.max, w.logs + k); w.at += k * WOOD.refillEvery; }
  if (w.logs >= WOOD.max) w.at = t;
  return w;
}
interface D { took?: number; armed?: boolean }

function plan(c: EpisodeConfig, st: EpisodeState, A: AgentState[], h: ActorHost): Step[] {
  const a = A[0], d = st.data as D, t = h.time(), ww = woodWorld(st, t);
  if (d.took === undefined && ww.logs < WOOD.take) return [{ k: 'call', fn: () => h.log('Hranice dříví je skoro prázdná – nošení počká.') }];
  const P: World = W(h, c.pts.pile), at = (dx: number, dz: number) => S(h, { X: P.X + dx, Z: P.Z + dz });
  const near = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y) < 3;
  const fromDoor = !!c.pts.door && near(c.pts.in, c.pts.door);
  const steps: Step[] = [];
  if (fromDoor) steps.push({ k: 'call', fn: () => h.door?.() });
  steps.push(
    { k: 'enter', who: [0], at: ['in'] },
    { k: 'walk', label: 'jde k hranici dříví', moves: [{ who: 0, to: [...(c.paths?.go ?? []), at(0.15, -0.75)], sp: 0.8 }] },
    { k: 'do', dur: 6.6, label: 'nabírá polena do náruče', tick: (el) => {
      h.face(a, S(h, P, 0.5));
      // tři předklony: dolů (0,6 s), uchopí poleno, narovná se s ním k hrudi
      const ph = el % 2.2, w = ph < 0.7 ? ph / 0.7 : ph < 1.3 ? 1 : ph < 2.0 ? 1 - (ph - 1.3) / 0.7 : 0;
      h.pose(a, 'lift', w * 0.75, el);
      const n = Math.min(3, Math.floor((el + 0.9) / 2.2));
      if (n > (d.took ?? 0) / 2) { const k = Math.min(2, ww.logs); ww.logs -= k; d.took = (d.took ?? 0) + k; }
      if (d.took && !a.carry) { a.carry = { k: 'wood', v: d.took > 4 ? 1 : 0, nextSip: 1e9, nextAdj: 1e9 }; }
      if (a.carry) a.carry.v = (d.took ?? 0) > 4 ? 1 : 0;
      a.status = 'Nabírá polena';
    } },
    { k: 'call', fn: () => { h.pose(a, null); h.face(a, null); d.armed = true; } },
    { k: 'walk', label: 'nese dříví ke dveřím', moves: [{ who: 0, to: [...(c.paths?.back ?? []), c.pts.door ?? c.pts.in], sp: 0.62 }] },
    { k: 'do', dur: 1.1, label: 'otevírá dveře loktem', tick: (el) => { if (el < h.dt * 1.5) h.door?.(); a.status = 'Odnáší dříví domů'; } },
    { k: 'call', fn: () => { a.carry = null; h.log(`${a.name} odnesl(a) domů ${d.took ?? 0} polen (na hranici ${ww.logs}).`, a.id); } },
  );
  return steps;
}
function tick(_c: EpisodeConfig, st: EpisodeState, A: AgentState[]) {
  const d = st.data as D; if (st.phase === 'run' && d.armed && A[0].route) A[0].status = 'Nese náruč dříví';
}
registerEpisode('wood', plan, tick);

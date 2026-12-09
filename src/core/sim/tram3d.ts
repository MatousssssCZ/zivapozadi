/**
 * Provoz 3D tramvají (Vánoční město): dráhy ve světových souřadnicích kalibrované kamery (X, Z v m na
 * rovině země), každá dráha má směr jízdy, úsek mimo obraz na obou koncích a případnou zastávku.
 *
 * Poloha vozu = metry po dráze (střed rozvoru). Přední a zadní náprava leží na dráze (±rozvor/2),
 * směr skříně = spojnice náprav → vůz v oblouku sedí na kolejích bez skoků měřítka (měřítko dává
 * kamera). Kola se točí o ujetou dráhu / poloměr.
 *
 * Fáze (podle zadání): approach → brake → stopped → doors_opening → alighting → boarding →
 * doors_closing → depart → cruise → (pryč). Průjezdná linka jen approach/cruise. Plánování je
 * deterministické (seedovaný generátor; žádná náhoda v kreslení). Nejvýše `maxActive` vozů.
 * Přechod: vůz, který nestihne bezpečně zastavit, si přechod „drží“ (chodci čekají); když je na
 * přechodu chodec, vůz před ním zastaví.
 */
import type { RngState } from '../math/rng';
import { rand, randRange } from '../math/rng';

export interface WPt { X: number; Z: number }
export interface Tram3dLine {
  id: string; name: string;
  /** false = linka nejezdí (editor) */ enabled?: boolean;
  /** osa koleje ve směru jízdy (svět, m); začíná i končí mimo obraz / za horizontem */ track: WPt[];
  /** zastávka: metry po dráze (střed rozvoru) při stání; bez zastávky = průjezd */ stopS?: number;
  /** strana dveří k chodníku (model: left = +z) */ doorSide?: 'left' | 'right';
  /** interval odjezdů (s), první příjezd (s) */ interval: [number, number]; firstAt: number;
  /** pobyt v zastávce (s), cestovní rychlost (m/s) */ dwell?: [number, number]; cruise?: [number, number];
  alight?: [number, number]; board?: [number, number];
  /** přechody: úseky dráhy [s0, s1] (m) a id přechodu */ crossings?: { id: string; s0: number; s1: number }[];
}
export interface Tram3dConfig {
  lines: Tram3dLine[]; maxActive?: number;
  /** zrychlení / brzdění (m/s²) */ accel?: number; decel?: number;
  /** výška troleje (m), sloupy trakčního vedení (svět) */ wireH?: number; poles?: WPt[];
  /** čekací místa na zastávce (px scény) */ waitSpots: { x: number; y: number }[];
  /** oblasti obrazu, kde vůz zakrývá kulisa (stromy, hřbet ulice): body dál než zMin jsou skryté */
  occluders?: { poly: { x: number; y: number }[]; zMin: number }[];
  /** výchozí stav: true = ladicí zobrazení dráhy (jen editor) */ debug?: boolean;
}
export type Tram3dPhase = 'approach' | 'brake' | 'stopped' | 'doors_opening' | 'alighting' | 'boarding' | 'doors_closing' | 'depart' | 'cruise' | 'gone';
export interface Tram3dCar {
  id: number; line: string; s: number; v: number; vCruise: number; phase: Tram3dPhase; t: number; until: number;
  door: number; wheel: number; nAlight: number; nBoard: number; alighted: number; boarded: number;
  /** přechod, který vůz drží (chodci nesmí vstoupit) */ holds: string[];
  /** zastavení před přechodem kvůli chodci */ yielding?: boolean;
  /** čas zastavení a plánovaný pobyt v zastávce (s) */ stopT?: number; dwell?: number;
  /** kolik nastupujících už je uvnitř (stojí na plošině) */ boardedIn?: number;
}
export interface Tram3dState { cars: Tram3dCar[]; next: Record<string, number>; rng: RngState; seq: number; runs: number }

export const TRAM3D_DEF = { accel: 0.42, decel: 0.45, wheelbase: 3.2, wheelR: 0.35, length: 9.0, doorOpenS: 1.9, maxActive: 2, wireH: 5.2 };
export const TRAM3D_LABEL: Record<Tram3dPhase, string> = {
  approach: 'přijíždí', brake: 'brzdí', stopped: 'stojí', doors_opening: 'otevírá dveře', alighting: 'výstup', boarding: 'nástup',
  doors_closing: 'zavírá dveře', depart: 'rozjíždí se', cruise: 'jede', gone: 'mimo scénu',
};

/** Geometrie dráhy: kumulativní délky. */
export interface LineGeo { pts: WPt[]; cum: number[]; len: number }
const geoCache = new WeakMap<object, LineGeo>();
export function lineGeo(l: Tram3dLine): LineGeo {
  let g = geoCache.get(l); if (g) return g;
  const cum = [0]; for (let i = 1; i < l.track.length; i++) cum.push(cum[i - 1] + Math.hypot(l.track[i].X - l.track[i - 1].X, l.track[i].Z - l.track[i - 1].Z));
  g = { pts: l.track, cum, len: cum[cum.length - 1] }; geoCache.set(l, g); return g;
}
export function lineAt(g: LineGeo, s: number): WPt {
  const c = g.cum; let lo = 0, hi = c.length - 1;
  if (s <= 0) { const a = g.pts[0], b = g.pts[1], L = c[1] || 1; return { X: a.X + ((b.X - a.X) * s) / L, Z: a.Z + ((b.Z - a.Z) * s) / L }; }
  if (s >= g.len) { const a = g.pts[c.length - 2], b = g.pts[c.length - 1], L = c[c.length - 1] - c[c.length - 2] || 1, e = s - g.len; return { X: b.X + ((b.X - a.X) * e) / L, Z: b.Z + ((b.Z - a.Z) * e) / L }; }
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const k = (s - c[lo]) / (c[hi] - c[lo] || 1), a = g.pts[lo], b = g.pts[hi];
  return { X: a.X + (b.X - a.X) * k, Z: a.Z + (b.Z - a.Z) * k };
}
/** Póza vozu: střed (na temeni kolejnice), směr (X → cos, Z → sin), polohy náprav. */
export function carPose(l: Tram3dLine, s: number): { X: number; Z: number; hd: number; F: WPt; R: WPt } {
  const g = lineGeo(l), h = TRAM3D_DEF.wheelbase / 2, F = lineAt(g, s + h), R = lineAt(g, s - h);
  return { X: (F.X + R.X) / 2, Z: (F.Z + R.Z) / 2, hd: Math.atan2(F.Z - R.Z, F.X - R.X), F, R };
}
/** Projekce bodu na dráhu: metry po dráze nejbližšího bodu. */
export function projectS(l: Tram3dLine, p: WPt): number {
  const g = lineGeo(l); let best = Infinity, bs = 0;
  for (let i = 1; i < g.pts.length; i++) {
    const a = g.pts[i - 1], b = g.pts[i], dx = b.X - a.X, dz = b.Z - a.Z, L2 = dx * dx + dz * dz || 1;
    const k = Math.max(0, Math.min(1, ((p.X - a.X) * dx + (p.Z - a.Z) * dz) / L2)), x = a.X + dx * k, z = a.Z + dz * k, d = Math.hypot(p.X - x, p.Z - z);
    if (d < best) { best = d; bs = g.cum[i - 1] + Math.sqrt(L2) * k; }
  }
  return bs;
}

export function newTram3dState(c: Tram3dConfig, rng: RngState, t: number): Tram3dState {
  const next: Record<string, number> = {};
  for (const l of c.lines) next[l.id] = t + l.firstAt;
  return { cars: [], next, rng, seq: 0, runs: 0 };
}

export interface Tram3dPeople {
  /** výměna cestujících hotová, dveře volné */ alightDone(car: Tram3dCar): boolean; boardDone(car: Tram3dCar): boolean; doorClear(car: Tram3dCar): boolean;
  /** je na přechodu (nebo do něj právě vstupuje) chodec? */ crossingBusy(id: string): boolean;
}

/** Jeden krok provozu. */
export function stepTram3d(c: Tram3dConfig, st: Tram3dState, t: number, dt: number, people: Tram3dPeople): void {
  const A = c.accel ?? TRAM3D_DEF.accel, Dc = c.decel ?? TRAM3D_DEF.decel, maxA = c.maxActive ?? TRAM3D_DEF.maxActive;
  // vypravení: v pořadí linek; je-li plno, odklad o 20–40 s (žádné kolony)
  for (const l of c.lines) {
    if (l.enabled === false || t < st.next[l.id]) continue;
    const active = st.cars.filter((k) => k.phase !== 'gone');
    const sameLine = active.filter((k) => k.line === l.id);
    const head = sameLine.length ? Math.min(...sameLine.map((k) => k.s)) : Infinity;
    if (active.length >= maxA || head < 60) { st.next[l.id] = t + randRange(st.rng, 20, 40); continue; }
    const cr = l.cruise ?? [2.5, 4.5], vc = randRange(st.rng, cr[0], cr[1]);
    const al = l.alight ?? [1, 3], bo = l.board ?? [0, 3];
    st.cars.push({ id: ++st.seq, line: l.id, s: 0, v: vc, vCruise: vc, phase: 'approach', t, until: 0, door: 0, wheel: 0,
      nAlight: Math.floor(randRange(st.rng, al[0], al[1] + 0.999)), nBoard: Math.floor(randRange(st.rng, bo[0], bo[1] + 0.999)), alighted: 0, boarded: 0, holds: [] });
    st.next[l.id] = t + randRange(st.rng, l.interval[0], l.interval[1]);
  }
  for (const car of st.cars) {
    if (car.phase === 'gone') continue;
    const l = c.lines.find((x) => x.id === car.line)!, g = lineGeo(l);
    const to = (ph: Tram3dPhase, dur = 0) => { car.phase = ph; car.t = t; car.until = t + dur; };
    const front = car.s + TRAM3D_DEF.length / 2;
    // cílová rychlost: zastávka, přechody (obsazené / nedosažitelné), vůz před námi
    let vWant = car.vCruise;
    const stopAt = (sTarget: number) => { const rem = sTarget - car.s; vWant = Math.min(vWant, rem <= 0 ? 0 : Math.sqrt(2 * Dc * rem)); return rem; };
    car.yielding = false;
    for (const x of l.crossings ?? []) {
      const before = x.s0 - 1.5 - TRAM3D_DEF.length / 2; // střed vozu tak, aby čelo stálo 1,5 m před přechodem
      const passed = car.s - TRAM3D_DEF.length / 2 > x.s1;
      const brakeD = (car.v * car.v) / (2 * Dc) + 2;
      const held = car.holds.includes(x.id);
      if (passed) { if (held) car.holds = car.holds.filter((h) => h !== x.id); continue; }
      if (held) continue;
      // zastávka těsně před přechodem: během příjezdu a pobytu přechod nedržet (chodci smí přejít před stojícím vozem); drží se až při rozjezdu
      const atStop = l.stopS !== undefined && car.s <= l.stopS + 0.01 && l.stopS + TRAM3D_DEF.length / 2 <= x.s0 && car.phase !== 'depart' && car.phase !== 'cruise';
      if (atStop) continue;
      if (front + brakeD >= x.s0 - 0.5 && !people.crossingBusy(x.id) && car.v > 0.3) { car.holds.push(x.id); continue; } // už nezastaví → drží přechod
      if (front > x.s0 - 25 && (people.crossingBusy(x.id) || car.phase === 'stopped' || car.phase === 'doors_opening' || car.phase === 'alighting' || car.phase === 'boarding' || car.phase === 'doors_closing')) {
        if (people.crossingBusy(x.id)) { stopAt(before); car.yielding = true; }
      } else if (front > x.s0 - 25 && !held && car.v <= 0.3 && !people.crossingBusy(x.id) && (car.phase === 'cruise' || car.phase === 'depart' || car.phase === 'approach')) car.holds.push(x.id);
    }
    for (const o of st.cars) if (o !== car && o.line === car.line && o.phase !== 'gone' && o.s > car.s) stopAt(o.s - TRAM3D_DEF.length - 6);
    switch (car.phase) {
      case 'approach': case 'brake': {
        if (l.stopS !== undefined && car.s < l.stopS + 0.01) {
          const rem = stopAt(l.stopS);
          if (rem < 40 && car.phase === 'approach' && vWant < car.vCruise - 0.05) to('brake');
          if (rem < 0.03 || (car.v < 0.05 && rem < 0.12)) { const dw = l.dwell ?? [15, 25]; car.s = l.stopS; car.v = 0; car.stopT = t; car.dwell = randRange(st.rng, dw[0], dw[1]); to('stopped', 1.2); break; }
        } else if (car.phase === 'approach' && l.stopS === undefined && car.s > 5) car.phase = 'cruise';
        move(car, vWant, A, Dc, dt);
        break;
      }
      case 'stopped': if (t >= car.until) to('doors_opening', TRAM3D_DEF.doorOpenS); break;
      case 'doors_opening': car.door = Math.min(1, (t - car.t) / TRAM3D_DEF.doorOpenS); if (t >= car.until) { car.door = 1; to('alighting', 40); } break;
      case 'alighting': if (people.alightDone(car) || t >= car.until) to('boarding', 45); break;
      case 'boarding': {
        // pobyt 15–25 s od zastavení (déle, dokud nástup neskončí); nikdy nezavřít s člověkem ve dveřích
        if ((people.boardDone(car) || t >= car.until) && t - (car.stopT ?? car.t) >= (car.dwell ?? 15) - TRAM3D_DEF.doorOpenS && people.doorClear(car)) to('doors_closing', TRAM3D_DEF.doorOpenS);
        break;
      }
      case 'doors_closing': car.door = Math.max(0, 1 - (t - car.t) / TRAM3D_DEF.doorOpenS); if (t >= car.until) { car.door = 0; to('depart', 1.5); } break;
      case 'depart': if (t >= car.until) { move(car, vWant, A, Dc, dt); if (car.v > 0.2) to('cruise'); } break;
      case 'cruise': move(car, vWant, A, Dc, dt); break;
    }
    if (car.s > g.len + TRAM3D_DEF.length) { car.phase = 'gone'; car.holds = []; st.runs++; }
  }
  // dokončené vozy zahodit (omezená paměť)
  if (st.cars.length > 6) st.cars = st.cars.filter((k) => k.phase !== 'gone');
  void rand;
}
function move(car: Tram3dCar, vWant: number, A: number, D: number, dt: number) {
  car.v = car.v > vWant ? Math.max(vWant, car.v - D * 1.4 * dt) : Math.min(vWant, car.v + A * dt);
  const ds = car.v * dt; car.s += ds; car.wheel = (car.wheel + ds / TRAM3D_DEF.wheelR) % (Math.PI * 2);
}
/** Doba stání v zastávce od zastavení – pro rozpis a testy. */
export const tram3dActive = (st: Tram3dState | undefined) => (st?.cars ?? []).filter((k) => k.phase !== 'gone');

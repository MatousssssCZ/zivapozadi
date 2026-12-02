/**
 * Kůň se saněmi – spřežení na trase: stavový automat (čeká, příprava, rozjezd, chůze, zastavování,
 * srovnání nohou, odjel), saně tažené pevnými ojemi (vzdálenost oje se drží přesně), stopy kopyt
 * a souvislé stopy ližin, sekundární pohyby (uši, mrkání, ocas, gesta cestujících) a rezervace koridoru
 * před koněm (chodci, vozidla → zpomalí / zastaví a počká).
 *
 * Vše je deterministické (seed projektu, pevný krok simulace). Délky ve světových jednotkách kamery,
 * model koně a saní v metrech modelu × k (měřítko postav v místě – stejně jako traktor).
 */
import type { Vec2 } from '../math/vec';
import { hashNoise } from '../math/rng';
import { newGait, stepGait, isSettled, type GaitState, type GaitMode, type GP, type GaitEvent, isFore } from './gait';
import { neutralHoof, TUG } from './rig';

export type TeamPhase = 'WAITING' | 'PREPARE_START' | 'STARTING' | 'WALKING' | 'STOPPING' | 'SETTLING' | 'EXITED';
export type SleighDir = 'ltr' | 'rtl' | 'alternate' | 'random';
export type Passengers = 'coachman' | 'family' | 'gifts';

export interface HorseSleighConfig {
  /** trasa (obraz, zleva doprava; první a poslední bod mimo obraz) */ path: Vec2[];
  enabled?: boolean;
  /** první průjezd od–do (s), pauza mezi průjezdy od–do (s) – výchozí 1 průjezd za 3–6 min */ firstDelay?: [number, number]; interval?: [number, number];
  /** nejvýš současně (vždy 1 – jedno spřežení) */ maxConcurrent?: 1;
  /** rychlost chůze (m/s, 0,6–1,0) */ speed?: number;
  direction?: SleighDir;
  horseAppearance?: 'bay' | 'chestnut';
  sleighStyle?: 'wine' | 'green';
  passengers?: Passengers;
  /** zvonky, chvojí, mašle, lucerna */ decorations?: boolean;
  /** zastávka uprostřed záběru (od–do s) – výchozí vypnuto */ pauseAtStop?: boolean; stopX?: number; stopFor?: [number, number];
  breath?: boolean; tracks?: boolean; snowParticles?: boolean;
  /** zvuk (kopyta, zvonky) – výchozí vypnuto; scéna zatím zvuk nevytváří */ soundEnabled?: boolean;
  /** vlastní seed (jinak seed projektu) */ seed?: number;
  /** id postav: kočí, cestující (routine „sleigh“) */ coachmanId?: string; passengerIds?: string[];
  /** ladicí parametry (omezené): podíl opory, zdvih kopyta ×, rampa rozjezdu (s) */ debug?: { rampS?: number; liftK?: number };
}

/** stopa kopyta: bod, směr, čas, přední / zadní */
export interface HoofPrint { X: number; Z: number; hd: number; t: number; fore: boolean }
export interface RunnerPt { X: number; Z: number; t: number }
export interface TeamState {
  phase: TeamPhase; since: number; until: number; n: number; dir: 1 | -1;
  /** poloha těla koně na trase (m od začátku jízdy), rychlost, zrychlení, cílová rychlost jízdy */ d: number; v: number; a: number; cruise: number;
  /** cíl zastavení (m), důvod */ dStop?: number; why?: 'block' | 'pause' | 'end';
  /** saně: poloha na trase (m), ujetá dráha */ sd: number; sDist: number;
  gait: GaitState;
  prints: HoofPrint[]; runners: [RunnerPt[], RunnerPt[]]; lastRunD: number;
  /** zastávka už proběhla, blokováno od (s), naposledy volno od */ stopDone: boolean; blockedSince: number; clearSince: number;
  /** sekundární pohyb: uši (cíl, čas), mrknutí, švihnutí ocasem, zvednutí hlavy, gesto cestujícího */
  ear: { at: number; kind: number; t0: number }; blink: number; swish: { at: number; t0: number }; toss: { at: number; t0: number }; gesture: { at: number; who: number; t0: number };
  /** výdech (čas posledního) */ breathAt: number;
  /** události kroku z posledního kroku simulace (zdvih / došlap) – částice, testy */ evts: GaitEvent[];
}

export const TEAM = {
  /** délka ojí (m modelu) od čepu na saních k poutku na sedélku; čep na saních (x, z, h modelu saní) */
  shaftL: 2.0, pivot: [0.98, 0.42, 0.66] as const,
  /** nos koně před středem, záď saní za středem saní (m modelu) */ nose: 1.5, sleighBack: 1.2, sleighFront: 1.25,
  printsMax: 160, runnerMax: 700, printLife: 420,
} as const;

export interface TeamCtx {
  t: number; dt: number; seed: number;
  cfg: HorseSleighConfig;
  /** délka trasy (svět), bod a směr (svět) v poloze s na ose */ len: number; at: (s: number) => { P: GP; hd: number };
  /** měřítko modelu v bodě */ kAt: (P: GP) => number;
  /** je bod mimo obraz (s rezervou r m) */ offscreen: (P: GP, r: number) => boolean;
  /** překážky v koridoru (svět): chodci, vozidla */ blockers: () => GP[];
  /** nesmí vyjet (traktor na silnici apod.) */ blocked: () => boolean;
  log: (m: string) => void;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** bounded config values (ladicí i uživatelské) */
export function teamParams(c: HorseSleighConfig) {
  return {
    speed: clamp(c.speed ?? 0.8, 0.6, 1.0),
    ramp: clamp(c.debug?.rampS ?? 3, 2, 4),
    first: c.firstDelay ?? [20, 45], every: c.interval ?? [180, 360],
    stopFor: c.stopFor ?? [6, 10],
  };
}

/** poloha na trase pro jízdu ve směru dir (d = ujetá dráha od začátku jízdy) */
export function routeAt(ctx: Pick<TeamCtx, 'len' | 'at'>, dir: 1 | -1, d: number): { P: GP; hd: number } {
  const r = ctx.at(dir > 0 ? d : ctx.len - d);
  return dir > 0 ? r : { P: r.P, hd: r.hd + Math.PI };
}

export function newTeamState(ctx: TeamCtx): TeamState {
  const p = teamParams(ctx.cfg), sd = ctx.cfg.seed ?? ctx.seed;
  const st: TeamState = {
    phase: 'EXITED', since: 0, until: p.first[0] + (p.first[1] - p.first[0]) * hashNoise(sd, 9700, 0), n: 0, dir: 1,
    d: 0, v: 0, a: 0, cruise: 0, sd: 0, sDist: 0, gait: newGait(() => ({ X: 0, Z: 0 })),
    prints: [], runners: [[], []], lastRunD: 0, stopDone: false, blockedSince: -1, clearSince: 0,
    ear: { at: 3, kind: 0, t0: -9 }, blink: 2, swish: { at: 6, t0: -9 }, toss: { at: 12, t0: -9 }, gesture: { at: 8, who: 0, t0: -9 }, breathAt: 0, evts: [],
  };
  return st;
}

/** neutrální body kopyt pro polohu těla d */
function neutralFn(ctx: TeamCtx, st: TeamState) {
  return (s: number, leg: number) => { const { P, hd } = routeAt(ctx, st.dir, s); return neutralHoof(P, hd, ctx.kAt(P), leg); };
}
/** poutko oje na koni (střed obou stran) – svět */
function tugAt(ctx: TeamCtx, st: TeamState, d: number): GP {
  const { P, hd } = routeAt(ctx, st.dir, d), k = ctx.kAt(P);
  return { X: P.X + Math.cos(hd) * TUG[0] * k, Z: P.Z + Math.sin(hd) * TUG[0] * k };
}
/** čep ojí na saních (střed) – svět */
function pivotAt(ctx: TeamCtx, st: TeamState, sd: number): GP {
  const { P, hd } = routeAt(ctx, st.dir, sd), k = ctx.kAt(P);
  return { X: P.X + Math.cos(hd) * TEAM.pivot[0] * k, Z: P.Z + Math.sin(hd) * TEAM.pivot[0] * k };
}
/** Saně na trase tak, aby vzdálenost čep → poutko byla přesně délka ojí (pevné oje). */
export function sleighFollow(ctx: TeamCtx, st: TeamState): number {
  const T = tugAt(ctx, st, st.d), k = ctx.kAt(T), L = TEAM.shaftL * k;
  let lo = st.d - 4 * L, hi = st.d - 0.5 * L; // čep vždy za koněm
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, p = pivotAt(ctx, st, m); if (Math.hypot(T.X - p.X, T.Z - p.Z) > L) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/** nejbližší překážka v koridoru před koněm (m podél trasy), nebo Infinity */
export function corridorBlock(ctx: TeamCtx, st: TeamState): number {
  const { P, hd } = routeAt(ctx, st.dir, st.d), k = ctx.kAt(P), f = { X: Math.cos(hd), Z: Math.sin(hd) };
  const N = { X: P.X + f.X * TEAM.nose * k, Z: P.Z + f.Z * TEAM.nose * k }, look = 4.5 * k, half = 0.95 * k;
  let best = Infinity;
  for (const B of ctx.blockers()) {
    const rx = B.X - N.X, rz = B.Z - N.Z, along = rx * f.X + rz * f.Z, lat = -rx * f.Z + rz * f.X;
    if (along > -0.6 * k && along < look && Math.abs(lat) < half) best = Math.min(best, Math.max(0, along));
  }
  return best;
}

function nextPass(ctx: TeamCtx, st: TeamState) {
  const p = teamParams(ctx.cfg), sd = ctx.cfg.seed ?? ctx.seed;
  st.until = ctx.t + p.every[0] + (p.every[1] - p.every[0]) * hashNoise(sd, 9710, st.n);
}
function go(st: TeamState, ph: TeamPhase, t: number) { st.phase = ph; st.since = t; }

/** Jeden krok simulace spřežení. */
export function stepTeam(ctx: TeamCtx, st: TeamState): void {
  const { t, dt, cfg } = ctx, p = teamParams(cfg), sd = cfg.seed ?? ctx.seed;
  if (st.phase === 'EXITED') {
    if (cfg.enabled === false || t < st.until) return;
    if (ctx.blocked()) { st.until = t + 5; return; }
    // nový průjezd: start celý mimo obraz, nohy srovnané
    const dm = cfg.direction ?? 'alternate';
    st.dir = dm === 'ltr' ? 1 : dm === 'rtl' ? -1 : dm === 'alternate' ? (st.n % 2 === 0 ? 1 : -1) : hashNoise(sd, 9720, st.n) < 0.5 ? 1 : -1;
    st.d = 0; st.v = 0; st.a = 0; st.cruise = p.speed; st.dStop = undefined; st.why = undefined; st.stopDone = !cfg.pauseAtStop; st.blockedSince = -1; st.clearSince = t;
    const { P } = routeAt(ctx, st.dir, 0), k = ctx.kAt(P);
    // posun startu tak, aby i saně byly mimo obraz
    st.d = (TEAM.shaftL + TEAM.sleighBack + 1.6) * k;
    const nf = neutralFn(ctx, st);
    st.gait = newGait((i) => nf(st.d, i));
    st.sd = sleighFollow(ctx, st); st.sDist = 0; st.lastRunD = st.sd; st.runners = [[], []];
    go(st, 'PREPARE_START', t);
    ctx.log(`Kůň se saněmi přijíždí (${st.dir > 0 ? 'zleva' : 'zprava'}).`);
    return;
  }
  const { P: P0 } = routeAt(ctx, st.dir, st.d), k = ctx.kAt(P0), vCruise = p.speed * k;
  // plánování: koridor před koněm
  const blockD = st.phase === 'WAITING' || st.phase === 'SETTLING' || st.phase === 'STOPPING' || st.phase === 'STARTING' || st.phase === 'WALKING' ? corridorBlock(ctx, st) : Infinity;
  const STOP_D = 1.2 * k, SLOW_D = 3.6 * k;
  if (blockD < Infinity) { st.clearSince = t; if (st.blockedSince < 0) st.blockedSince = t; } else st.blockedSince = -1;
  const endD = ctx.len; // konec trasy (tělo koně)
  let vT = 0, mode: GaitMode = 'walk';
  switch (st.phase) {
    case 'PREPARE_START': if (t - st.since > 0.9) go(st, 'STARTING', t); break;
    case 'STARTING': case 'WALKING': {
      vT = vCruise * (blockD < Infinity ? clamp((blockD - STOP_D) / (SLOW_D - STOP_D), 0, 1) : 1);
      if (st.phase === 'STARTING' && st.v >= vCruise * 0.97) go(st, 'WALKING', t);
      // zastávka uprostřed záběru
      if (!st.stopDone && cfg.pauseAtStop) {
        const sx = cfg.stopX ?? 0.5, want = st.dir > 0 ? ctx.len * sx : ctx.len * (1 - sx);
        if (st.d + (st.v * st.v) / (2 * 0.25 * k) + 0.4 * k >= want) { st.dStop = Math.max(st.d + 0.3 * k, want); st.why = 'pause'; st.stopDone = true; go(st, 'STOPPING', t); ctx.log('Kočí zastavuje koně (zastávka).'); }
      }
      if (blockD < STOP_D * 1.15 && (st.phase as TeamPhase) !== 'STOPPING') { st.dStop = st.d + Math.max(0.25 * k, Math.min(blockD - 0.6 * k, (st.v * st.v) / (2 * 0.45 * k) + 0.1 * k)); st.why = 'block'; go(st, 'STOPPING', t); ctx.log('Kůň zpomaluje a zastavuje – v cestě je chodec.'); }
      break;
    }
    case 'STOPPING': {
      if (st.why === 'block' && blockD === Infinity && t - st.since > 0.8) { st.dStop = undefined; go(st, 'STARTING', t); vT = st.v; break; }
      const rem = Math.max(0, (st.dStop ?? st.d) - st.d);
      if (rem < 0.003 * k || (st.v < 0.01 * k && rem < 0.05 * k)) { st.v = 0; st.a = 0; go(st, 'SETTLING', t); }
      break;
    }
    case 'SETTLING': mode = 'settle'; vT = 0; break;
    case 'WAITING': {
      mode = 'hold'; vT = 0;
      const wait = st.why === 'pause' ? p.stopFor[0] + (p.stopFor[1] - p.stopFor[0]) * hashNoise(sd, 9730, st.n) : 1.5;
      const clear = blockD === Infinity && t - st.clearSince >= (st.why === 'block' ? 1.5 : 0);
      if (t - st.since >= wait && clear) { st.dStop = undefined; st.why = undefined; go(st, 'PREPARE_START', t); ctx.log('Kůň se znovu rozjíždí.'); }
      break;
    }
  }
  if (st.phase === 'STOPPING') {
    // rovnoměrné dobrzdění přesně do cíle (i v kroku, kdy se zastavování právě rozhodlo)
    const rem = Math.max(0, (st.dStop ?? st.d) - st.d), aS = Math.max(0.3 * k, (st.v * st.v) / (2 * Math.max(1e-4, rem)));
    vT = Math.sqrt(2 * aS * rem);
  }
  if (st.phase === 'PREPARE_START' || st.phase === 'SETTLING' || st.phase === 'WAITING') mode = st.phase === 'SETTLING' ? 'settle' : 'hold';
  // rychlost: plynulá rampa (rozjezd 2–4 s), brzdění podle plánu
  const aMax = vCruise / p.ramp, dMax = 0.6 * k;
  const v0 = st.v;
  if (st.phase === 'STOPPING') st.v = Math.max(0, Math.min(st.v + aMax * dt, vT));
  else if (vT > st.v) { const x = st.v / Math.max(1e-6, vCruise), sm = 0.35 + 0.65 * Math.sin(Math.PI * clamp(x, 0, 1)); st.v = Math.min(vT, st.v + aMax * 1.3 * sm * dt); }
  else st.v = Math.max(vT, st.v - dMax * dt);
  if (st.phase === 'STOPPING' && st.dStop !== undefined) st.v = Math.min(st.v, Math.max(0, (st.dStop - st.d) / dt));
  st.a = (st.v - v0) / dt;
  st.d += st.v * dt;
  // nohy
  const nf = neutralFn(ctx, st);
  stepGait(st.gait, { dt, t, s: st.d, v: st.v, a: st.a, k, mode, sStop: st.phase === 'STOPPING' ? st.dStop : mode === 'walk' ? undefined : st.d, neutral: nf, fwd: (s) => { const { hd } = routeAt(ctx, st.dir, s); return { X: Math.cos(hd), Z: Math.sin(hd) }; } });
  if (st.phase === 'SETTLING' && isSettled(st.gait, st.d, k, nf)) go(st, 'WAITING', t);
  // saně (pevné oje), stopy
  const sd0 = st.sd; st.sd = Math.max(st.sd, sleighFollow(ctx, st)); st.sDist += st.sd - sd0;
  for (const e of st.gait.events) {
    if (e.kind !== 'land' || cfg.tracks === false) continue;
    const { hd } = routeAt(ctx, st.dir, st.d);
    st.prints.push({ X: e.P.X, Z: e.P.Z, hd, t, fore: isFore(e.leg) });
    if (st.prints.length > TEAM.printsMax) st.prints.shift();
  }
  if (cfg.tracks !== false && st.sd - st.lastRunD > 0.18 * k) {
    st.lastRunD = st.sd;
    const { P, hd } = routeAt(ctx, st.dir, st.sd), ks = ctx.kAt(P);
    for (const [i, z] of [[0, 0.48], [1, -0.48]] as const) {
      const R = st.runners[i]; R.push({ X: P.X - Math.sin(hd) * z * ks, Z: P.Z + Math.cos(hd) * z * ks, t });
      if (R.length > TEAM.runnerMax) R.shift();
    }
  }
  // sekundární pohyby (seedované, s odstupem)
  const rn = (a: number, b: number, salt: number) => a + (b - a) * hashNoise(sd, salt, Math.floor(t * 7));
  if (t >= st.ear.at) st.ear = { at: t + rn(2.5, 7, 9741), kind: Math.floor(rn(0, 3.99, 9742)), t0: t };
  if (t >= st.blink) st.blink = t + rn(2.2, 6.5, 9743);
  if (t >= st.swish.at) st.swish = { at: t + rn(6, 16, 9744), t0: t };
  if (t >= st.toss.at) st.toss = { at: t + rn(9, 22, 9745), t0: t };
  if (t >= st.gesture.at) st.gesture = { at: t + rn(7, 15, 9746), who: Math.floor(rn(0, 1.99, 9747)), t0: t };
  // konec trasy: celé spřežení mimo obraz
  if (st.phase !== 'WAITING' && st.phase !== 'SETTLING') {
    const { P: Ps } = routeAt(ctx, st.dir, st.sd), ks = ctx.kAt(Ps);
    if (st.d >= endD || (st.d > endD * 0.5 && ctx.offscreen(Ps, (TEAM.sleighBack + 0.6) * ks) && ctx.offscreen(routeAt(ctx, st.dir, st.d).P, (TEAM.nose + 0.5) * ks))) {
      go(st, 'EXITED', t); st.n++; nextPass(ctx, st); st.v = 0;
      ctx.log('Kůň se saněmi odjel za okraj scény.');
    }
  }
  st.evts = st.gait.events.slice(); st.gait.events.length = 0;
}

/** Je spřežení v záběru / na trase (kreslí se, překáží chodcům)? */
export const teamActive = (st: TeamState | undefined) => !!st && st.phase !== 'EXITED';

/** Polohy koně a saní (svět) + náklon saní z profilu cesty (deterministicky z ujeté dráhy). */
export function teamPoses(ctx: Pick<TeamCtx, 'len' | 'at' | 'kAt'>, st: TeamState) {
  const h = routeAt(ctx, st.dir, st.d), s = routeAt(ctx, st.dir, st.sd), kh = ctx.kAt(h.P), ks = ctx.kAt(s.P), q = st.sDist / ks;
  const roll = 0.018 * Math.sin(q * 1.7) + 0.01 * Math.sin(q * 4.3 + 1), pitch = 0.008 * Math.sin(q * 2.3 + 0.4);
  return { horse: { P: h.P, hd: h.hd, k: kh }, sleigh: { P: { X: s.P.X, Z: s.P.Z }, hd: s.hd, k: ks, roll, pitch, lift: 0.004 * Math.sin(q * 6.1) } };
}

/** Sekundární pohyb pro kresbu: uši (vzdálené, bližší), mrknutí, švihnutí ocasem, gesto, tah opratí. */
export function teamSecondary(st: TeamState, t: number) {
  const ea = t - st.ear.t0, e = Math.max(0, Math.min(1, ea / 0.25)) * Math.max(0, Math.min(1, (1.8 - ea) / 0.4));
  const base = st.phase === 'PREPARE_START' ? 0.35 : 0.12, k = st.ear.kind;
  const ears: [number, number] = [base - (k === 1 || k === 2 ? 0.7 * e : 0) + (k === 3 ? 0.4 * Math.sin(t * 14) * e : 0), base - (k === 0 || k === 2 ? 0.7 * e : 0)];
  const bt = st.blink - t, blink = bt > 0 && bt < 0.16 ? Math.sin((Math.PI * bt) / 0.16) : 0;
  const sw = t - st.swish.t0, swish = sw > 0 && sw < 1.4 ? Math.sin((Math.PI * sw) / 1.4) : 0;
  const gt = t - st.gesture.t0, gesture = gt > 0 && gt < 2.4 ? Math.sin((Math.PI * gt) / 2.4) : 0;
  const pull = st.phase === 'STOPPING' ? 1 : st.phase === 'PREPARE_START' ? 0.6 : st.phase === 'SETTLING' ? 0.4 : 0;
  const tt = t - st.toss.t0, toss = tt > 0 && tt < 1.2 ? Math.sin((Math.PI * tt) / 1.2) * 0.12 : 0;
  return { ears, blink, swish, gesture, who: st.gesture.who, pull, headUp: toss + (st.phase === 'PREPARE_START' ? 0.08 : 0) };
}

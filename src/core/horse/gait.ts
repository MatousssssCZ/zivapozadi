/**
 * Kůň se saněmi – řízení kroku (čtyřdobá chůze). Každá noha má vlastní stav opora / švih; kopyto v opoře
 * je pevně ukotvené ve světě (nikdy neklouže), švih vede z bodu odrazu do předem spočteného bodu došlapu.
 *
 * Pořadí došlapů v cyklu: LH 0 → LF 0,25 → RH 0,5 → RF 0,75 (LH = levá zadní, LF = levá přední …).
 * Podíl opory D = 0,68 → v každé chvíli stojí na zemi aspoň dvě nohy, žádná fáze letu.
 * Fáze cyklu postupuje s uraženou dráhou (rychlost / délka kroku), při rozjezdu a zastavování má
 * nejmenší rychlost, takže švih se vždy dokončí – žádná noha nezamrzne ve vzduchu.
 *
 * Všechny délky jsou ve světových jednotkách (m kamery); k = měřítko modelu (m modelu → svět).
 */
import { hashNoise } from '../math/rng';

export interface GP { X: number; Z: number }
/** podíl opory v cyklu */
export const DUTY = 0.68;
/** pořadí nohou a jejich posun fáze (došlap) */
export const LEG_IDS = ['LH', 'LF', 'RH', 'RF'] as const;
export type LegId = (typeof LEG_IDS)[number];
export const LEG_OFFSET = [0, 0.25, 0.5, 0.75] as const;
export const isFore = (i: number) => i === 1 || i === 3;
export const isLeft = (i: number) => i < 2;
/** výška kohoutku (m modelu), délka kroku a doba cyklu při 0,8 m/s */
export const HORSE_H = 1.6, STRIDE = 1.28, CYCLE_T = 1.6;
/** nejmenší tempo cyklu (cykly/s) při rozjezdu a zastavování, tempo srovnávání nohou vestoje */
const RATE_MIN = 0.36, RATE_SETTLE = 0.55;
/** nejdelší švih (s) – i při téměř nulové rychlosti se noha do této doby položí */
const SWING_MAX = 0.85;
/** zdvih kopyta (podíl výšky kohoutku): přední, zadní – v rozsahu 0,04–0,07 H ze zadání */
export const LIFT = [0.044, 0.062, 0.044, 0.062] as const;

export interface LegGait {
  stance: boolean;
  /** kotva kopyta v opoře (svět) */ A: GP;
  /** švih: odkud, kam, postup 0–1, výška zdvihu (svět) */ from: GP; to: GP; u: number; lift: number;
  /** postup opory 0–1 (kvůli zatížení spěnky a odvalení) – počítá se z fáze, ve stoji 0,4 */ f: number;
  /** čeká na zvednutí (nastala fáze zdvihu, ale nebylo bezpečné) */ pend: boolean;
  /** očekávaná dráha opory (svět) – postup f roste s uraženou dráhou; f v okamžiku zdvihu (navázání švihu) */ fLen: number; f0: number;
  /** čas posledního došlapu (s) */ tLand: number;
}
export interface GaitEvent { leg: number; kind: 'lift' | 'land'; P: GP; t: number }
export interface GaitState {
  /** fáze cyklu (neomezená; zlomek = poloha v cyklu) */ phi: number;
  legs: LegGait[];
  /** události od posledního vyzvednutí (stopy, částice, testy) */ events: GaitEvent[];
  /** intenzita pohybu těla 0–1 (vyhlazená rychlostí) – kývání hřbetu a krku */ w: number;
}
export type GaitMode = 'walk' | 'settle' | 'hold';
export interface GaitInput {
  dt: number; t: number;
  /** poloha těla na trase (svět, m), rychlost (svět/s), zrychlení (svět/s²) */ s: number; v: number; a: number;
  /** měřítko modelu v místě koně */ k: number;
  mode: GaitMode;
  /** cíl zastavení (poloha těla) – došlapy za něj nemíří */ sStop?: number;
  /** neutrální bod kopyta (pod kořenem nohy) při poloze těla s; směr trasy v s */
  neutral: (s: number, leg: number) => GP; fwd: (s: number) => GP;
}

const frac = (x: number) => x - Math.floor(x);
/** hladký průběh minimálního trhu (0→1) */
export const minJerk = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * x * (10 - 15 * x + 6 * x * x); };

export function newGait(neutral: (leg: number) => GP): GaitState {
  return {
    phi: DUTY - 0.002, // první se zvedne levá zadní
    legs: [0, 1, 2, 3].map((i) => { const A = neutral(i); return { stance: true, A, from: A, to: A, u: 0, lift: 0, f: 0.4, pend: false, tLand: 0, fLen: 0, f0: 0.4 }; }),
    events: [], w: 0,
  };
}

/** tempo cyklu (cykly/s) při rychlosti v (svět/s) */
export function cycleRate(v: number, k: number, mode: GaitMode): number {
  if (mode === 'hold') return 0;
  if (mode === 'settle') return RATE_SETTLE;
  return Math.max(v / (STRIDE * k), RATE_MIN);
}
export const stanceCount = (g: GaitState) => g.legs.reduce((n, l) => n + (l.stance ? 1 : 0), 0);

/** Poloha kopyta (svět, H = výška nad zemí). */
export function hoofOf(l: LegGait): { X: number; Z: number; H: number } {
  if (l.stance) return { X: l.A.X, Z: l.A.Z, H: 0 };
  const q = minJerk(l.u), s = Math.sin(Math.PI * l.u);
  return { X: l.from.X + (l.to.X - l.from.X) * q, Z: l.from.Z + (l.to.Z - l.from.Z) * q, H: l.lift * s * s };
}

/** Jeden krok řízení nohou. */
export function stepGait(g: GaitState, I: GaitInput): void {
  const rate = cycleRate(I.v, I.k, I.mode), dphi = rate * I.dt, phi0 = g.phi;
  g.phi += dphi;
  // intenzita kývání: rychlost vůči běžné chůzi, plynule (≈ 0,6 s)
  const wT = Math.min(1, I.v / (0.8 * I.k)), aw = 1 - Math.exp(-I.dt / 0.6);
  g.w += (wT - g.w) * aw;
  // 1) švihy: postup (nejméně tak, aby švih skončil do SWING_MAX), došlap
  for (let i = 0; i < 4; i++) {
    const l = g.legs[i];
    if (l.stance) continue;
    l.u += Math.max(dphi / (1 - DUTY), I.dt / SWING_MAX);
    if (l.u >= 1) {
      l.stance = true; l.u = 0; l.A = { ...l.to }; l.tLand = I.t; l.pend = false; l.f = 0;
      g.events.push({ leg: i, kind: 'land', P: l.A, t: I.t });
    }
  }
  // 2) fáze opory (pro pózu spěnky) a zdvihy
  for (let i = 0; i < 4; i++) {
    const l = g.legs[i], p0 = frac(phi0 - LEG_OFFSET[i]), p1 = p0 + dphi;
    if (l.stance) {
      // postup opory podle uražené dráhy od došlapu (plynule – žádný skok pózy spěnky ani kopyta);
      // ve stoji se pomalu vrací k uvolněnému postoji
      if (l.fLen <= 0) l.fLen = STRIDE * I.k * DUTY;
      if (I.mode === 'walk') l.f = Math.min(1, l.f + (I.v * I.dt) / l.fLen);
      else l.f += (0.4 - l.f) * (1 - Math.exp(-I.dt / 1.2));
    }
    if (!l.stance) continue;
    if (dphi > 0 && ((p0 < DUTY && p1 >= DUTY) || p1 >= 1 + DUTY)) l.pend = true;
    // pojistka při rozjezdu (zrychlování prodlužuje oporu): noha příliš vzadu se zvedne dřív
    if (I.mode === 'walk' && !l.pend) { const n0 = I.neutral(I.s, i), F0 = I.fwd(I.s); if ((l.A.X - n0.X) * F0.X + (l.A.Z - n0.Z) * F0.Z < -(STRIDE * I.k * DUTY) / 2 * 1.08) l.pend = true; }
    if (!l.pend) continue;
    const nS = I.neutral(I.s, i);
    if (I.mode === 'settle' && Math.hypot(l.A.X - nS.X, l.A.Z - nS.Z) < 0.07 * I.k) { l.pend = false; continue; } // už stojí srovnaně
    if (I.mode === 'hold') { l.pend = false; continue; }
    // bezpečnost: v chůzi zůstanou na zemi aspoň dvě nohy, při srovnávání tři
    if (stanceCount(g) - 1 < (I.mode === 'settle' ? 3 : 2)) continue;
    // cíl došlapu: kde bude tělo v okamžiku došlapu (+ polovina délky opory dopředu)
    let to: GP, offL = 0;
    if (I.mode === 'settle') to = nS;
    else {
      const tau = Math.min((1 - DUTY) / rate, SWING_MAX);
      let sTd = I.s + I.v * tau + 0.5 * I.a * tau * tau, vTd = I.v + I.a * tau;
      if (vTd < 0) { sTd = I.s + (I.a < 0 ? (I.v * I.v) / (-2 * I.a) : 0); vTd = 0; }
      let off = 0;
      const rTd = cycleRate(vTd, I.k, 'walk'), half = (STRIDE * I.k * DUTY) / 2;
      const vMid = Math.max(0, vTd + I.a * (DUTY / rTd) * 0.5); // rychlost v půli příští opory (rozjezd / brzdění)
      off = Math.min(half, (((vMid / Math.max(rTd, cycleRate(vMid, I.k, 'walk'))) * DUTY) / 2));
      if (I.sStop !== undefined && sTd >= I.sStop - 1e-6) { sTd = I.sStop; off = 0; }
      // drobná přirozená nepravidelnost (± 1,5 cm), stabilní pro daný krok
      off += (hashNoise(Math.floor(g.phi), 7100 + i) - 0.5) * 0.03 * I.k;
      offL = off;
      const N = I.neutral(sTd, i), F = I.fwd(sTd);
      to = { X: N.X + F.X * off, Z: N.Z + F.Z * off };
    }
    const d = Math.hypot(to.X - l.A.X, to.Z - l.A.Z);
    l.stance = false; l.pend = false; l.from = { ...l.A }; l.to = to; l.u = 0; l.f0 = l.f;
    l.fLen = Math.max(2 * offL, 0.5 * STRIDE * I.k * DUTY);
    l.lift = LIFT[i] * HORSE_H * I.k * Math.max(0.45, Math.min(1, d / (STRIDE * I.k * 0.9)));
    g.events.push({ leg: i, kind: 'lift', P: l.from, t: I.t });
  }
}

/** Stojí všechny nohy srovnaně pod tělem (a žádná není ve švihu)? */
export function isSettled(g: GaitState, s: number, k: number, neutral: (s: number, leg: number) => GP): boolean {
  return g.legs.every((l, i) => { if (!l.stance || l.pend) return false; const n = neutral(s, i); return Math.hypot(l.A.X - n.X, l.A.Z - n.Z) < 0.07 * k; });
}

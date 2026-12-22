/**
 * Složení kolemjdoucích (zadání „Nastavitelné složení davu“): každý běžný chodec dostane při příchodu
 * do scény právě jeden typ (bez rekvizity, s nákupem, kávou, batohem, pečivem, dárkem, balíkem,
 * květinou, bruslemi, sáňkami, stromkem) – losováním úměrně vahám způsobilých typů. Losuje se
 * z vlastního proudu (seed scény, id postavy, pořadí příchodu), takže změna poměru neposune příchody
 * ani jiné volby. Typ si postava nechá až do odchodu za okraj.
 *
 * Póza rukou: cíle rukou v délkách nohy (u vpřed, h výška, lat do strany; 0 = vzdálená, 1 = blízká
 * ruka) podle úchopu – zavěšená taška má zmenšený kyv proti kroku, kelímek drží ruka před tělem
 * (občas zpomalí a upije), krabice oběma rukama u trupu, sáňky na provázku za chodcem.
 */
import type { ProjectFile } from '../model/types';
import type { AgentState } from './types';
import type { HandTarget } from '../anim/animator';
import { hashNoise } from '../math/rng';

export type CarryKind = 'none' | 'shopping' | 'coffee' | 'backpack' | 'bakery' | 'gift' | 'parcel' | 'flowers' | 'skates' | 'sled' | 'tree' | 'wood';
export const CARRY_KINDS: CarryKind[] = ['none', 'shopping', 'coffee', 'backpack', 'bakery', 'gift', 'parcel', 'flowers', 'skates', 'sled', 'tree', 'wood'];
export const CARRY_DEFAULT: Record<CarryKind, number> = { none: 40, shopping: 20, coffee: 10, backpack: 12, bakery: 5, gift: 5, parcel: 3, flowers: 2, skates: 1, sled: 1, tree: 1, wood: 0 };
export const CARRY_LABEL: Record<CarryKind, string> = {
  none: 'Bez rekvizity', shopping: 'S nákupem', coffee: 'S kávou', backpack: 'S batohem nebo taškou přes rameno', bakery: 'S pečivem',
  gift: 'S dárkem', parcel: 'S balíkem', flowers: 'S květinou nebo větvičkami', skates: 'S bruslemi', sled: 'Se sáňkami', tree: 'Se stromkem', wood: 'S náručí dříví',
};
/** počet variant každého typu (taška látková / papírová / dvě tašky, malý / velký dárek …) */
const VARIANTS: Record<CarryKind, number> = { none: 2, shopping: 3, coffee: 2, backpack: 2, bakery: 2, gift: 2, parcel: 1, flowers: 2, skates: 1, sled: 1, tree: 1, wood: 2 };

export interface CarryState {
  k: CarryKind; v: number;
  /** upíjení: začátek posledního doušku (s); další doušek */ sip?: number; nextSip?: number;
  /** úprava popruhu batohu */ adj?: number; nextAdj?: number;
  /** sáňky za chodcem (svět, m): poloha, směr, ujetá dráha, napnutí provázku 0–1 */ sled?: { X: number; Z: number; hd: number; dist: number; taut: number };
  /** kyv zavěšeného předmětu (rad) a jeho rychlost – tlumený výkyv od pohybu ruky */ sw?: number; swV?: number;
}

/** váhy (uložené nebo výchozí) */
export function carryWeights(p: ProjectFile): Record<CarryKind, number> {
  const m = p.crowd?.mix ?? {};
  return Object.fromEntries(CARRY_KINDS.map((k) => [k, Math.max(0, Math.min(100, m[k] ?? CARRY_DEFAULT[k]))])) as Record<CarryKind, number>;
}
/** způsobilost typu v celé scéně (null = lze, jinak důvod) */
export function carryBlocked(p: ProjectFile, k: CarryKind): string | null {
  if (k === 'sled' && !p.areas.some((a) => a.kind === 'snow') && !p.hill) return 'Scéna nemá zasněženou průchozí trasu (oblast sněhu).';
  return null;
}
/** podíly nově příchozích (0–1) mezi způsobilými typy; všechny nuly → jen bez rekvizity */
export function carryShares(p: ProjectFile): { share: Record<CarryKind, number>; allZero: boolean } {
  const w = carryWeights(p), ok = CARRY_KINDS.filter((k) => !carryBlocked(p, k)), sum = ok.reduce((s, k) => s + w[k], 0);
  const share = Object.fromEntries(CARRY_KINDS.map((k) => [k, sum > 0 && ok.includes(k) ? w[k] / sum : 0])) as Record<CarryKind, number>;
  if (sum <= 0) share.none = 1;
  return { share, allZero: sum <= 0 };
}
const idHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/**
 * Typ pro příchozího chodce. `limited` = má zaměstnanou ruku (pes na vodítku, drží se za ruce) nebo je
 * dítě – pak jen typy bez úchopu v ruce (bez rekvizity, batoh).
 */
export function pickCarry(p: ProjectFile, a: AgentState, limited: boolean): CarryState {
  const n = (a.carryN = (a.carryN ?? 0) + 1), h = idHash(a.id);
  const w = carryWeights(p), ok = CARRY_KINDS.filter((k) => !carryBlocked(p, k) && (!limited || k === 'none' || k === 'backpack'));
  const sum = ok.reduce((s, k) => s + w[k], 0);
  let k: CarryKind = 'none';
  if (sum > 0) {
    let r = hashNoise(p.seed, 7100 + n, h) * sum;
    for (const q of ok) { r -= w[q]; if (r < 0) { k = q; break; } }
    if (r >= 0) k = ok[ok.length - 1];
  }
  const v = Math.floor(hashNoise(p.seed, 7200 + n, h) * VARIANTS[k]);
  return { k, v, nextSip: 6 + 10 * hashNoise(p.seed, 7300 + n, h), nextAdj: 8 + 14 * hashNoise(p.seed, 7400 + n, h) };
}
/** typ, který zaměstná ruce (chodec pak nevolí nákup, kávu u stánku ani hry s dítětem) */
export const carryBusy = (c: CarryState | null | undefined) => !!c && c.k !== 'none' && c.k !== 'backpack';
/** typ vyžaduje víc místa při míjení */
export const carryWide = (c: CarryState | null | undefined) => !!c && (c.k === 'tree' || c.k === 'sled');

const W = (u: number, h: number, lat: number): HandTarget => ({ u, h, lat });
/**
 * Cíle rukou a násobek rychlosti pro krok simulace. Kyv paže se odvozuje od fáze kroku (ph 0–1)
 * a míry chůze (wb 0–1); zaměstnaná paže má menší rozsah podle úchopu.
 */
export function carryPose(c: CarryState, t: number, ph: number, wb: number): { t: [HandTarget | null, HandTarget | null]; speed: number } | null {
  const s = Math.sin(ph * Math.PI * 2) * wb; // kladné = blízká noha vpřed → blízká paže vzad
  switch (c.k) {
    case 'none': return c.v === 1 ? { t: [W(0.03, 0.97, -0.22), W(0.05, 0.97, 0.22)], speed: 1 } : null; // ruce v kapsách
    case 'shopping': {
      const amp = c.v === 2 ? 0.06 : 0.1; // dvě tašky = plnější nákup, menší rozmach
      return { t: [c.v === 2 ? W(0.02 + amp * s, 0.99, -0.2) : null, W(0.02 - amp * s, 0.99, 0.2)], speed: c.v === 2 ? 0.92 : 1 };
    }
    case 'coffee': {
      // kelímek před tělem, loket ohnutý; občas zpomalí a upije
      const sipT = c.sip !== undefined ? t - c.sip : 99, up = sipT < 1.6 ? Math.sin(Math.PI * Math.min(1, sipT / 1.6)) : 0;
      return { t: [null, W(0.3 - 0.16 * up, 1.26 + 0.42 * up, 0.06)], speed: 1 - 0.35 * up };
    }
    case 'backpack': {
      const at = c.adj !== undefined ? t - c.adj : 99, up = at < 1.4 ? Math.sin(Math.PI * Math.min(1, at / 1.4)) : 0;
      return up > 0.01 ? { t: [null, W(0.04, 1.0 + 0.62 * up, 0.16)], speed: 1 } : null; // úprava popruhu
    }
    case 'bakery': return { t: [null, W(0.24, 1.2, 0.14)], speed: 1 }; // sáček v ohbí lokte
    case 'gift': return c.v === 0 ? { t: [null, W(0.12, 1.1, 0.2)], speed: 1 } : { t: [W(0.3, 1.18, -0.16), W(0.32, 1.18, 0.16)], speed: 0.9 };
    case 'parcel': return { t: [W(0.3, 1.14, -0.17), W(0.32, 1.14, 0.17)], speed: 0.88 };
    case 'wood': return { t: [W(0.3, 1.08, -0.18), W(0.32, 1.1, 0.18)], speed: 0.82 };
    case 'flowers': return c.v === 0 ? { t: [W(0.25, 1.36, -0.09), W(0.27, 1.36, 0.09)], speed: 0.95 } : { t: [null, W(0.1, 1.12, 0.2)], speed: 1 };
    case 'skates': return { t: [null, W(0.02 - 0.12 * s, 1.0, 0.2)], speed: 1 };
    case 'sled': return { t: [null, W(-0.1 - 0.04 * s, 0.96, 0.2)], speed: 0.95 };
    case 'tree': return { t: [null, W(0.16, 1.14, 0.2)], speed: 0.9 };
  }
}

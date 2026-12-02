/**
 * Kůň – anatomie (m modelu, výška kohoutku 1,6 m) a póza z řízení kroku.
 * Model: u vpřed, z doleva, h nahoru; počátek = střed trupu na zemi. Světový bod = P + k·(u·f + z·l), H = k·h.
 *
 * Nohy se skládají odspodu: kopyto (z kotvy / dráhy švihu) → korunka → spěnka (úhel spěnky podle fáze:
 * zatížení, odvalení přes špičku, ohnutí ve švihu) → zápěstí / hlezno (úhel holeně: ohnutí zápěstí
 * u přední, hlezna u zadní) → horní část dvoučlánkovou IK ke kořeni (přední: lopatka se natáčí s nohou,
 * loket se ohýbá dozadu; zadní: kyčel, koleno se ohýbá dopředu). Délky článků jsou stálé.
 */
import type { GaitState } from './gait';
import { hoofOf, isFore } from './gait';

export interface W3 { X: number; Z: number; H: number }
export interface V2 { x: number; y: number }

/** délky článků (m modelu) */
export const FORE = { scap: 0.372, hum: 0.3, fore: 0.44, cannon: 0.26, pastern: 0.17 } as const;
export const HIND = { femur: 0.42, tibia: 0.44, cannon: 0.32, pastern: 0.16 } as const;
/** kořeny nohou (u, h) a stopa (z) */
export const SCAP0: V2 = { x: 0.4, y: 1.42 }, HIP0: V2 = { x: -0.58, y: 1.12 };
export const HOOF_U = [-0.55, 0.5, -0.55, 0.5] as const, TRACK_Z = 0.19;
/** úhel lopatky v klidu (od svislice, dolním koncem vpřed) */
const SCAP_A0 = Math.atan2(0.22, 0.3);
const NEUTRAL_LIMB = Math.atan2(HOOF_U[1] - SCAP0.x, SCAP0.y);
/** kořen krku (otáčení krku) a týl (otáčení hlavy) */
export const NECK0: V2 = { x: 0.62, y: 1.42 }, POLL: V2 = { x: 1.02, y: 1.98 };
/** uchycení: postraňky (chomout), poutko ojí (sedélko), oko udidla, kroužky na sedélku */
export const TUG: [number, number, number] = [0.12, 0.36, 1.06];
export const TRACE_HAME: [number, number, number] = [0.66, 0.3, 1.22];

export interface LegPose {
  /** klouby v pořadí: kořen, (lopatkový kloub), loket/koleno, zápěstí/hlezno, spěnka, korunka, kopyto (střed) */ pts: W3[];
  /** natočení kopyta (rad, + = pata nahoru), bod špičky a paty (svět) */ hoofRot: number; toe: W3; heel: W3;
  fore: boolean; left: boolean;
  /** model (u, h) kloubů – pro kontrolu délek v testech */ m: V2[];
  /** chyba dosahu (m modelu): 0 = kopyto přesně tam, kam patří */ err: number;
}
export interface HorsePose {
  P: { X: number; Z: number }; hd: number; k: number; f: { X: number; Z: number }; l: { X: number; Z: number };
  /** svislý posun těla v místě u (m modelu) – kývání plece a pánve */ bob: (u: number) => number;
  /** natočení krku a hlavy (rad, + = nahoru) */ neck: number; head: number;
  legs: LegPose[];
  /** fáze cyklu */ phi: number;
  /** projekce bodu modelu (u, z, h) do světa – s kýváním trupu */ M: (u: number, z: number, h: number) => W3;
}

const sm = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const D2R = Math.PI / 180;

/** dvoučlánková IK v rovině: kořen R, cíl C, délky a, b; bend = +1 koleno vpřed, −1 dozadu */
export function ik2(R: V2, C: V2, a: number, b: number, bend: 1 | -1): { J: V2; err: number } {
  const dx = C.x - R.x, dy = C.y - R.y, d0 = Math.hypot(dx, dy) || 1e-9;
  const d = Math.min(d0, a + b - 1e-6), err = Math.max(0, d0 - d);
  const ca = (a * a + d * d - b * b) / (2 * a * d), A = Math.acos(Math.max(-1, Math.min(1, ca)));
  const base = Math.atan2(dy, dx), ang = base + bend * A; // cíl je pod kořenem: bend +1 → koleno vpřed
  return { J: { x: R.x + Math.cos(ang) * a, y: R.y + Math.sin(ang) * a }, err };
}

/** Distální část nohy odspodu: kopyto → korunka → spěnka → zápěstí/hlezno (model u, h). */
export function distal(fore: boolean, hoof: V2, stance: boolean, f: number, u: number, flexK = 1) {
  let th: number, ap: number, ac: number; // natočení kopyta, směr spěnky a holeně (od svislice, + = horní konec vpřed)
  if (stance) {
    const load = (f < 0.85 ? Math.sin((Math.PI * f) / 0.85) : 0) * flexK, bo = sm((f - 0.8) / 0.2) * flexK;
    th = 25 * bo; ap = -((fore ? 35 : 30) + 10 * load) + 20 * bo; ac = fore ? 2 : -4;
  } else {
    const fl = Math.sin(Math.PI * Math.min(1, u / 0.8)) * flexK, e = sm(u);
    th = 25 * (1 - e) * (1 - e) + (fore ? 80 : 60) * fl;
    ap = -15 + ((fore ? -35 : -30) + 15) * e + (fore ? 95 : 70) * fl;
    ac = fore ? 2 + 58 * fl : -4 - 35 * fl;
  }
  const t = th * D2R, c = Math.cos(t), s = Math.sin(t);
  // otáčení kopyta: v opoře kolem špičky (pata se zvedá), ve švihu kolem středu
  const piv = stance ? { x: hoof.x + 0.07, y: hoof.y } : hoof;
  const rot = (p: V2): V2 => { const x = p.x - piv.x, y = p.y - piv.y; return { x: piv.x + x * c + y * s, y: piv.y - x * s + y * c }; };
  const cor = rot({ x: hoof.x - 0.01, y: hoof.y + 0.08 });
  const Lp = fore ? FORE.pastern : HIND.pastern, Lc = fore ? FORE.cannon : HIND.cannon;
  const fet = { x: cor.x + Math.sin(ap * D2R) * Lp, y: cor.y + Math.cos(ap * D2R) * Lp };
  const up = { x: fet.x + Math.sin(ac * D2R) * Lc, y: fet.y + Math.cos(ac * D2R) * Lc };
  return { th: t, cor, fet, up, toe: rot({ x: hoof.x + 0.07, y: hoof.y }), heel: rot({ x: hoof.x - 0.055, y: hoof.y }), hoofC: rot(hoof) };
}

/** Celá noha v rovině (model u, h): vrací klouby od kořene po kopyto. */
export function solveLeg(fore: boolean, root: V2, hoof: V2, stance: boolean, f: number, u: number) {
  // ohnutí zápěstí / spěnky se zmenší, kdyby horní část nohy nedosáhla (kopyto zůstává tam, kam patří)
  let best = solveLegK(fore, root, hoof, stance, f, u, 1);
  for (let q = 0.85; best.err > 1e-4 && q >= -1e-9; q -= 0.15) { const r = solveLegK(fore, root, hoof, stance, f, u, Math.max(0, q)); if (r.err < best.err) best = r; }
  return best;
}
function solveLegK(fore: boolean, root: V2, hoof: V2, stance: boolean, f: number, u: number, flexK: number) {
  const d = distal(fore, hoof, stance, f, u, flexK);
  if (fore) {
    // lopatka se natáčí s celou nohou (kořen = horní třetina lopatky)
    const limb = Math.atan2(d.up.x - root.x, root.y - d.up.y), g = SCAP_A0 + 0.95 * (limb - NEUTRAL_LIMB);
    let J = { x: root.x + Math.sin(g) * FORE.scap, y: root.y - Math.cos(g) * FORE.scap };
    let r = ik2(J, d.up, FORE.hum, FORE.fore, -1);
    if (r.err > 0) { // daleko vzadu: lopatka míří přímo k zápěstí
      const dd = Math.hypot(d.up.x - root.x, d.up.y - root.y) || 1;
      J = { x: root.x + ((d.up.x - root.x) / dd) * FORE.scap, y: root.y + ((d.up.y - root.y) / dd) * FORE.scap };
      r = ik2(J, d.up, FORE.hum, FORE.fore, -1);
    }
    return { m: [root, J, r.J, d.up, d.fet, d.cor, d.hoofC], err: r.err, d };
  }
  const r = ik2(root, d.up, HIND.femur, HIND.tibia, 1);
  return { m: [root, r.J, d.up, d.fet, d.cor, d.hoofC], err: r.err, d };
}

/** Kývání trupu, krku a hlavy z fáze cyklu (dvakrát za cyklus; plece a pánev v protifázi). */
export function bodyMotion(phi: number, w: number, t: number) {
  const A = 0.0085 * 1.6 * w, tau = Math.PI * 2;
  const fore = A * Math.cos(2 * tau * (phi - 0.09)), hind = A * Math.cos(2 * tau * (phi - 0.34));
  const neck = (3.5 * Math.cos(2 * tau * (phi - 0.16)) * w + 2.2 * Math.sin(t * 0.31) * (1 - w) + 1.2 * Math.sin(t * 0.13)) * D2R;
  return { fore, hind, neck, head: -0.55 * neck + 1.2 * Math.sin(t * 0.47) * (1 - w) * D2R };
}

/** Póza koně: P = střed trupu na zemi (svět), hd = směr, k = měřítko modelu, g = stav kroku. */
export function horsePose(P: { X: number; Z: number }, hd: number, k: number, g: GaitState, t: number, headUp = 0): HorsePose {
  const f = { X: Math.cos(hd), Z: Math.sin(hd) }, l = { X: -Math.sin(hd), Z: Math.cos(hd) };
  const bm = bodyMotion(g.phi, g.w, t);
  const bob = (u: number) => { const a = Math.max(0, Math.min(1, (u + 0.58) / 1.0)); return bm.hind + (bm.fore - bm.hind) * a; };
  const M = (u: number, z: number, h: number): W3 => ({ X: P.X + k * (u * f.X + z * l.X), Z: P.Z + k * (u * f.Z + z * l.Z), H: k * (h + bob(u)) });
  const legs: LegPose[] = g.legs.map((lg, i) => {
    const fore = isFore(i), left = i < 2, zS = left ? TRACK_Z : -TRACK_Z;
    const W = hoofOf(lg), dx = W.X - P.X, dz = W.Z - P.Z;
    const hoof: V2 = { x: (dx * f.X + dz * f.Z) / k, y: W.H / k }, zH = (dx * l.X + dz * l.Z) / k;
    const R0 = fore ? SCAP0 : HIP0, root: V2 = { x: R0.x, y: R0.y + bob(R0.x) };
    const s = solveLeg(fore, root, hoof, lg.stance, lg.stance ? lg.f : 0, lg.u);
    // příčně: kořen v ose nohy (±0,17), dole v kotvě kopyta
    const toW = (p: V2): W3 => { const a = Math.max(0, Math.min(1, p.y / root.y)), z = zH + (zS * 0.9 - zH) * a; return { X: P.X + k * (p.x * f.X + z * l.X), Z: P.Z + k * (p.x * f.Z + z * l.Z), H: k * p.y }; };
    const pts = s.m.map(toW);
    return { pts, hoofRot: s.d.th, toe: toW(s.d.toe), heel: toW(s.d.heel), fore, left, m: s.m, err: s.err };
  });
  return { P, hd, k, f, l, bob, neck: bm.neck + headUp, head: bm.head, legs, phi: g.phi, M };
}

/** Nominální neutrální bod kopyta (svět) pro polohu těla P, směr hd, měřítko k. */
export function neutralHoof(P: { X: number; Z: number }, hd: number, k: number, leg: number) {
  const f = { X: Math.cos(hd), Z: Math.sin(hd) }, l = { X: -Math.sin(hd), Z: Math.cos(hd) }, z = leg < 2 ? TRACK_Z : -TRACK_Z, u = HOOF_U[leg];
  return { X: P.X + k * (u * f.X + z * l.X), Z: P.Z + k * (u * f.Z + z * l.Z) };
}

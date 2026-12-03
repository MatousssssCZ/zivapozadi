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
export const FORE = { scap: 0.372, hum: 0.33, fore: 0.47, cannon: 0.26, pastern: 0.17 } as const;
export const HIND = { femur: 0.38, tibia: 0.53, cannon: 0.32, pastern: 0.16 } as const;
/** kořeny nohou (u, h) a stopa (z) */
export const SCAP0: V2 = { x: 0.4, y: 1.42 }, HIP0: V2 = { x: -0.58, y: 1.2 };
export const HOOF_U = [-0.55, 0.5, -0.55, 0.5] as const, TRACK_Z = 0.19;
/** úhel lopatky v klidu (od svislice, dolním koncem vpřed) */
const SCAP_A0 = Math.atan2(0.22, 0.3);
let NL: number | null = null;
const neutralLimb = () => { if (NL === null) { const d = distal(true, { x: HOOF_U[1], y: 0 }, true, 0.4, 0); NL = Math.atan2((HOOF_U[1] + d.up.x) / 2 - SCAP0.x, SCAP0.y - d.up.y / 2); } return NL; };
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
  /** diagnostika: použitá míra ohnutí a dodatečné natočení lopatky */ fk?: number; w?: number;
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
/** úhly v opoře (natočení kopyta, směr spěnky) podle postupu opory f – sdílí opora i začátek švihu */
function stanceAngles(fore: boolean, f: number, flexK = 1) {
  const load = (f < 0.85 ? Math.sin((Math.PI * f) / 0.85) ** 2 : 0) * flexK, bo = sm((f - 0.8) / 0.2); // odvalení dosah zlepšuje – nezmenšuje se
  return { th: 25 * bo, ap: -((fore ? 35 : 30) + 10 * load) + 20 * bo };
}
export function distal(fore: boolean, hoof: V2, stance: boolean, f: number, u: number, flexK = 1, f0 = 1, amp = 1) {
  let th: number, ap: number, ac: number; // natočení kopyta, směr spěnky a holeně (od svislice, + = horní konec vpřed)
  if (stance) {
    const a = stanceAngles(fore, f, flexK); th = a.th; ap = a.ap; ac = fore ? 2 : -4;
  } else {
    // švih navazuje přesně na pózu v okamžiku zdvihu (f0) a končí v pózě došlapu
    const fl = Math.sin(Math.PI * Math.min(1, u / 0.82)) ** 2 * flexK * amp, e = sm(u), a0 = stanceAngles(fore, f0, flexK);
    th = a0.th * (1 - e) * (1 - e) + (fore ? 62 : 55) * fl;
    ap = a0.ap + ((fore ? -35 : -30) - a0.ap) * e + (fore ? 72 : 62) * fl;
    ac = fore ? 2 + 40 * fl : -4 - 28 * fl;
  }
  const t = th * D2R, c = Math.cos(t), s = Math.sin(t);
  // otáčení kopyta: v opoře kolem špičky (pata se zvedá), ve švihu se střed otáčení plynule přesune ze špičky do středu
  const po = stance ? 0.07 : 0.07 * (1 - sm(u / 0.35)), piv = { x: hoof.x + po, y: hoof.y };
  const rot = (p: V2): V2 => { const x = p.x - piv.x, y = p.y - piv.y; return { x: piv.x + x * c + y * s, y: piv.y - x * s + y * c }; };
  const cor = rot({ x: hoof.x - 0.01, y: hoof.y + 0.08 });
  const Lp = fore ? FORE.pastern : HIND.pastern, Lc = fore ? FORE.cannon : HIND.cannon;
  const fet = { x: cor.x + Math.sin(ap * D2R) * Lp, y: cor.y + Math.cos(ap * D2R) * Lp };
  const up = { x: fet.x + Math.sin(ac * D2R) * Lc, y: fet.y + Math.cos(ac * D2R) * Lc };
  return { th: t, cor, fet, up, toe: rot({ x: hoof.x + 0.07, y: hoof.y }), heel: rot({ x: hoof.x - 0.055, y: hoof.y }), hoofC: rot(hoof) };
}

/** Celá noha v rovině (model u, h): vrací klouby od kořene po kopyto. */
export function solveLeg(fore: boolean, root: V2, hoof: V2, stance: boolean, f: number, u: number, f0 = 1, amp = 1) {
  // nedosáhne-li horní část nohy: nejdřív se plynule zmenší ohnutí zápěstí / spěnky (největší proveditelné),
  // až pak se lopatka natočí víc k zápěstí – vždy nejmenší nutná změna (půlení intervalu), takže póza
  // nikdy nepřeskočí a kopyto zůstává tam, kam patří
  const ok = (r: { soft: number }) => r.soft <= 1e-6;
  const full = solveLegK(fore, root, hoof, stance, f, u, 1, f0, 0, amp);
  if (ok(full)) return full;
  const bis = (fn: (m: number) => ReturnType<typeof solveLegK>, okAt1: boolean) => {
    // najde hranici proveditelnosti: okAt1 → největší m s ok, jinak nejmenší m s ok
    let lo = 0, hi = 1, best = fn(okAt1 ? 1 : 1);
    for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2, r = fn(m); if (ok(r) === okAt1) { lo = m; if (okAt1) best = r; } else { hi = m; if (!okAt1) best = r; } }
    return best;
  };
  // přední noha ve švihu: nejdřív se vysune lopatka (přirozená protrakce), pak teprve méně ohnutí
  if (fore && !stance) {
    const w1 = solveLegK(fore, root, hoof, stance, f, u, 1, f0, 1, amp);
    if (ok(w1)) return bis((m) => solveLegK(fore, root, hoof, stance, f, u, 1, f0, m, amp), false);
  }
  const wMax = fore && !stance ? 1 : 0;
  const z = solveLegK(fore, root, hoof, stance, f, u, 0, f0, wMax, amp);
  if (ok(z)) return bis((m) => solveLegK(fore, root, hoof, stance, f, u, 1 - m, f0, wMax, amp), false);
  if (!fore) return z;
  const w1 = solveLegK(fore, root, hoof, stance, f, u, 0, f0, 1, amp); if (!ok(w1)) return w1;
  return bis((m) => solveLegK(fore, root, hoof, stance, f, u, 0, f0, m, amp), false);
}
function solveLegK(fore: boolean, root: V2, hoof: V2, stance: boolean, f: number, u: number, flexK: number, f0: number, w: number, amp = 1) {
  const d = distal(fore, hoof, stance, f, u, flexK, f0, amp);
  if (fore) {
    // lopatka se natáčí s celou nohou podle polohy kopyta (plynulá dráha); w = dodatečné natočení k zápěstí
    // (natočení podle bodu mezi kopytem a zápěstím: ve švihu zápěstí vede, lopatka se vysune dřív)
    const mx = (hoof.x + d.up.x) / 2, my = (hoof.y + d.up.y) / 2, limb = Math.atan2(mx - root.x, root.y - my), g0 = SCAP_A0 + 0.95 * (limb - neutralLimb());
    const gD = Math.atan2(d.up.x - root.x, root.y - d.up.y), g = g0 + (gD - g0) * w;
    const J = { x: root.x + Math.sin(g) * FORE.scap, y: root.y - Math.cos(g) * FORE.scap }, r = ik2(J, d.up, FORE.hum, FORE.fore, -1);
    return { m: [root, J, r.J, d.up, d.fet, d.cor, d.hoofC], err: r.err, soft: slack(J, d.up, FORE.hum + FORE.fore), d, fk: flexK, w };
  }
  const r = ik2(root, d.up, HIND.femur, HIND.tibia, 1);
  return { m: [root, r.J, d.up, d.fet, d.cor, d.hoofC], err: r.err, soft: slack(root, d.up, HIND.femur + HIND.tibia), d, fk: flexK, w };
}
/** rezerva dosahu: horní část nohy se nikdy úplně nenapne (u napnutého kloubu by IK škubala) */
function slack(R: V2, C: V2, L: number) { return Math.max(0, Math.hypot(C.x - R.x, C.y - R.y) - 0.975 * L);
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
    const amp = lg.stance ? 1 : Math.max(0.35, Math.min(1, Math.hypot(lg.to.X - lg.from.X, lg.to.Z - lg.from.Z) / k / 0.7)); // krátký krok = menší ohnutí
    const s = solveLeg(fore, root, hoof, lg.stance, lg.stance ? lg.f : 0, lg.u, lg.f0, amp);
    // příčně: kořen v ose nohy (±0,17), dole v kotvě kopyta
    const toW = (p: V2): W3 => { const a = Math.max(0, Math.min(1, p.y / root.y)), z = zH + (zS * 0.9 - zH) * a; return { X: P.X + k * (p.x * f.X + z * l.X), Z: P.Z + k * (p.x * f.Z + z * l.Z), H: k * p.y }; };
    const pts = s.m.map(toW);
    return { pts, hoofRot: s.d.th, toe: toW(s.d.toe), heel: toW(s.d.heel), fore, left, m: s.m, err: s.err, fk: s.fk, w: s.w };
  });
  return { P, hd, k, f, l, bob, neck: bm.neck + headUp, head: bm.head, legs, phi: g.phi, M };
}

/** Nominální neutrální bod kopyta (svět) pro polohu těla P, směr hd, měřítko k. */
export function neutralHoof(P: { X: number; Z: number }, hd: number, k: number, leg: number) {
  const f = { X: Math.cos(hd), Z: Math.sin(hd) }, l = { X: -Math.sin(hd), Z: Math.cos(hd) }, z = leg < 2 ? TRACK_Z : -TRACK_Z, u = HOOF_U[leg];
  return { X: P.X + k * (u * f.X + z * l.X), Z: P.Z + k * (u * f.Z + z * l.Z) };
}

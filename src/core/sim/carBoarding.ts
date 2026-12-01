/**
 * Nástup do auta a výstup z něj (Zasněžená ulice) – podrobná choreografie dveří řidiče a těla.
 *
 * Nástup: postava stojí za zadní hranou dveří čelem ke klice → sáhne na kliku (ruka přesně na klice),
 * cvakne zámek (dveře se pootevřou o pár centimetrů), táhne – dveře se rozhoupnou, ruka kliku pustí,
 * dveře dojedou na omezovač a lehce pruží → krok do otvoru mezi dveře a sloupek → otočka zády k sedadlu
 * → sednutí na kraj sedačky s hlavou skloněnou pod rám, ruka opřená o rám nad dveřmi → přetočení dovnitř,
 * nohy se zvednou přes práh a dosednou k pedálům → ruka na volant. Zavření zevnitř: předklon k dveřím,
 * ruka na madlo, přitažení, pustí – dveře bouchnou (ze střechy u dveří se sesype trocha sněhu) →
 * zapnutí pásu (ruka přes rameno ke sloupku, pás přes tělo k zámku) → ruce na volant.
 *
 * Výstup: rozepnutí pásu → klika zevnitř, odjištění, odtlačení dveří (dojedou na omezovač) → nohy ven
 * na zem, otočka ven → opora o rám, vstane s hlavou skloněnou → odstoupí od dveří → otočí se k nim,
 * ruka na horní roh dveří, dotlačí je a pustí – přibouchnou.
 *
 * Vše v lokálních souřadnicích auta (x vpřed, z doleva = strana řidiče a silnice, h nahoru; metry modelu
 * = metry postavy). Póza těla se skládá z klíčů (pánev, chodidla, trup, hlava) a ruce míří na skutečné
 * body dveří, rámu, pásu a volantu (přesné cíle v obraze).
 */
import type { Vec2 } from '../math/vec';
import type { AgentState } from './types';
import type { Camera } from '../scene/camera';
import type { FallKey, P3 } from '../anim/fallPoses';
import { directionFromAngle } from './movement';
import { carGeo, carShape, seatX, SEAT_Z } from '../render/car3d';
import type { Car } from './street';
import type { StreetHost } from './carOwners';

export interface BoardRun { mode: 'in' | 'out'; ph: string; t0: number; done?: boolean; psi?: number; px?: number; pz?: number }
/** dveře: úhel otevření při door = 1 (rad) – stejně jako v modelu auta */
export const DOOR_MAX = 1.1;
const LEG = 0.9; // délka nohy dospělého (m) – jednotka klíčů pózy
/** kořen postavy na sedadle (m nad zemí) – pánev v sedu pak asi 0,58 m, hlava pod střechou */
export const SEAT_ROOT = 0.08;
const SEAT_H = SEAT_ROOT;

const ss = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const easeOut = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
const easeIn = (x: number) => Math.pow(Math.max(0, Math.min(1, x)), 2);
const W = (u: number, h: number, lat = 0, th = 0): P3 => ({ u, h, lat, th });
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpP = (a: P3, b: P3, k: number): P3 => ({ u: lerp(a.u, b.u, k), h: lerp(a.h, b.h, k), lat: lerp(a.lat ?? 0, b.lat ?? 0, k), th: lerp(a.th ?? 0, b.th ?? 0, k) });
function mixKey(a: FallKey, b: FallKey, k: number): FallKey {
  return { t: 0, ph: 'pause', hip: lerpP(a.hip, b.hip, k), pitch: lerp(a.pitch, b.pitch, k), roll: lerp(a.roll ?? 0, b.roll ?? 0, k), head: lerp(a.head, b.head, k),
    feet: [lerpP(a.feet[0], b.feet[0], k), lerpP(a.feet[1], b.feet[1], k)], hands: [lerpP(a.hands[0], b.hands[0], k), lerpP(a.hands[1], b.hands[1], k)], c: k < 0.5 ? a.c : b.c };
}
/** stoj (lehký předklon / záklon), chodidla na zemi */
const STAND = (pitch = 3, head = 0, step = 0): FallKey => ({ t: 0, ph: 'pause', hip: W(0, 1.04), pitch, head, feet: [W(-0.05 - step, 0, -0.08), W(0.06 + step, 0, 0.08)], hands: [W(-0.04, 1.0, -0.12), W(0.06, 1.0, 0.12)], c: ['f0', 'f1'] });
/** sed na kraji sedačky čelem ven: kořen ve výšce sedadla, chodidla dole na zemi před autem */
const SIT_OUT = (pitch = 14, head = 10): FallKey => ({ t: 0, ph: 'pause', hip: W(-0.1, 0.56), pitch, head, feet: [W(0.36, -SEAT_H / LEG, -0.1), W(0.42, -SEAT_H / LEG, 0.1)], hands: [W(0.18, 0.62, -0.18), W(0.22, 0.62, 0.18)], c: ['s', 'f0', 'f1'] });
/**
 * řidič: sed opřený o sklopené opěradlo (trup ~18° dozadu, hlava za pánví u předního okraje sloupku B),
 * chodidla u pedálů s mírně pokrčenými koleny, ruce na volantu. `pitch` = náklon vůči opřenému sedu.
 */
const RECLINE = 18;
const DRIVE = (pitch = 6, head = 2): FallKey => ({ t: 0, ph: 'pause', hip: W(-0.12, 0.56), pitch: pitch - RECLINE, head: head + 6, feet: [W(0.6, 0.07, -0.1), W(0.64, 0.07, 0.1)], hands: [W(0.55, 1.0, -0.15), W(0.57, 1.0, 0.15)], c: ['s'] });

interface Geo { xd0: number; xd1: number; D: number; zB: number; SX: number; SZ: number; hs: (x: number) => number; q3: (x: number) => [number, number] }
function geo(c: Car): Geo {
  const g = carGeo(c.body), S = carShape(c.body), xd0 = g.wsBase[0] - 0.05, xd1 = g.doors === 4 ? (g.wsTop[0] + g.roofBack[0]) / 2 + 0.05 : g.roofBack[0] + 0.25;
  return { xd0, xd1, D: xd0 - xd1, zB: g.zB, SX: seatX(g), SZ: SEAT_Z, hs: (x) => S.sec(x)[0][1], q3: (x) => S.sec(x)[3] };
}
/** bod na dveřích: d = vzdálenost od pantu podél dveří, n = odsazení ven (+) / dovnitř (−), h výška */
function doorPt(G: Geo, door: number, d: number, n: number, h: number): [number, number, number] {
  const th = door * DOOR_MAX, dx = -Math.cos(th), dz = Math.sin(th), nx = Math.sin(th), nz = Math.cos(th);
  return [G.xd0 + dx * d + nx * n, G.zB + dz * d + nz * n, h];
}
/** místo, kam postava dojde před nástupem (za zadní hranou dveří, čelem ke klice) – obraz */
export function boardApproach(cam: Camera, c: Car, k: number, local: (cam: Camera, c: Car, k: number, x: number, z: number, h?: number) => { g: Vec2 }): Vec2 {
  const G = geo(c); return local(cam, c, k, G.xd1 - 0.24, G.zB + 0.5).g;
}

type Local = (cam: Camera, c: Car, k: number, x: number, z: number, h?: number) => { X: number; Z: number; s: Vec2; g: Vec2 };
export interface BoardCtx { h: StreetHost; cam: Camera; c: Car; k: number; a: AgentState; t: number; local: Local; dt: number; /** poslední poloha postavy (lokálně) */ lastAt?: [number, number, number] }

/** postava: kořen v (x, z) ve výšce hr (m), natočení psi (lokální, 0 = dopředu jako auto, π/2 = ven ze dveří) */
function place(B: BoardCtx, x: number, z: number, hr: number, psi: number) {
  const { a, cam, c, k, local } = B, P = local(cam, c, k, x, z, hr), ahead = local(cam, c, k, x + Math.cos(psi), z + Math.sin(psi));
  B.lastAt = [x, z, hr];
  a.route = null; a.speed = 0; a.vel = { X: 0, Z: 0 }; a.off = { x: 0, y: 0 };
  a.pos = P.s; a.lift = P.g.y - P.s.y;
  a.facing = Math.atan2(ahead.g.y - P.g.y, ahead.g.x - P.g.x); a.groundHeading = c.hd + psi;
  a.anim.dir = directionFromAngle(a.facing, a.anim.dir);
}
function pose(B: BoardCtx, key: FallKey, w = 1) { B.a.anim.sit = { kind: 'drive', t: B.t, dur: 1e9, w, r: 0, key }; }
/** ruka (blízká = 1) na bod auta (lokální x, z, h); w = váha (0 = ruka v póze) */
function hand(B: BoardCtx, p: [number, number, number] | null, w: number) {
  if (!p || w <= 0.001) { B.h.hand(B.a, 1, null, 0); return; }
  B.h.hand(B.a, 1, B.local(B.cam, B.c, B.k, p[0], p[1], p[2]).s, Math.min(1, w));
}
/** obrys dveří (obraz) v dané poloze otevření */
function doorPoly(B: BoardCtx, G: Geo, door: number): Vec2[] {
  const pts: Vec2[] = [], n = 8, P = (q: [number, number, number]) => B.local(B.cam, B.c, B.k, q[0], q[1], q[2]).s;
  for (let i = 0; i <= n; i++) { const d = (G.D * i) / n; pts.push(P(doorPt(G, door, d, 0.02, 0.3))); }
  for (let i = n; i >= 0; i--) { const d = (G.D * i) / n; pts.push(P(doorPt(G, door, d, 0.02, Math.max(G.hs(G.xd0 - d) + 0.06, G.q3(G.xd0 - d)[1] - 0.03)))); }
  return pts;
}
/**
 * Zakrytí postavy: stojí-li mezi dveřmi a autem a dveře jsou ke kameře vnější stranou, kreslí se po
 * autě a otevřené dveře ji zakryjí; je-li strana řidiče od kamery odvrácená, řadí se běžně (za autem).
 * `seated` = sedí v otvoru (ořez bokem auta + otvorem dveří).
 */
function occlude(B: BoardCtx, G: Geo, seated: boolean) {
  // postava se kreslí mezi plochami auta podle své polohy: co je blíž kameře (otevřené dveře, kapota,
  // bok, sloupky), ji zakryje, skly je vidět (průsvitná) – platí pro libovolné natočení auta
  const { a, c } = B, p = B.lastAt ?? [G.SX, G.zB, 0];
  a.clipRings = null; a.clipOut = null; a.boarding = c.id; a.boardAt = [p[0], p[1], p[2] + (seated ? 0.6 : 0.95)];
  void doorPoly;
}
const clearOcc = (a: AgentState) => { a.clipRings = null; a.clipOut = null; a.boarding = null; a.boardAt = null; };
/**
 * Dva kroky z P do Q (lokálně): kořen jede plynule, chodidla se střídají (první noha v první
 * polovině, druhá ve druhé) a opěrná noha stojí pevně na zemi; natočení ve směru pohybu.
 */
function stepTo(B: BoardCtx, P: { x: number; z: number }, Q: { x: number; z: number }, f: number, psi: number) {
  const d = Math.hypot(Q.x - P.x, Q.z - P.z), e = ss(f), s = d * e;
  const dir = Math.atan2(Q.z - P.z, Q.x - P.x), cosd = Math.cos(dir - psi);
  place(B, P.x + (Q.x - P.x) * e, P.z + (Q.z - P.z) * e, 0, psi);
  const f0 = ss(f / 0.5), f1 = ss((f - 0.5) / 0.5);
  const s0 = -0.05 + (d * 0.55 + 0.05) * f0, s1 = 0.06 + (d - 0.06 + 0.06) * f1; // dráha chodidel podél pohybu (m)
  const lift0 = Math.sin(Math.PI * Math.min(1, Math.max(0, f / 0.5))) * 0.1, lift1 = Math.sin(Math.PI * Math.min(1, Math.max(0, (f - 0.5) / 0.5))) * 0.1;
  const key = STAND(4, 0);
  key.feet = [W(((s0 - s) * cosd) / LEG, lift0, -0.08), W(((s1 - s) * cosd) / LEG, lift1, 0.08)];
  key.hip = W(0, 1.04 - 0.015 * Math.sin(Math.PI * 2 * f));
  pose(B, key);
}
/** úhel na nejkratší cestě */
const angLerp = (a: number, b: number, k: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };

/**
 * Jeden krok nástupu / výstupu. `canOpen` = dveře se smí otevřít (mezera v provozu). Vrací true, když
 * je hotovo: nástup = sedí, dveře zavřené, pás zapnutý; výstup = stojí venku, dveře zavřené.
 */
export function stepBoard(B: BoardCtx, run: BoardRun, canOpen = true): boolean {
  const { a, c, t } = B, G = geo(c), el = t - run.t0;
  const go = (ph: string) => { run.ph = ph; run.t0 = t; };
  const handle = (door: number) => doorPt(G, door, G.D - 0.2, 0.035, G.hs(G.xd1 + 0.2) - 0.12); // vnější klika
  const grip = (door: number) => doorPt(G, door, G.D * 0.52, -0.07, 0.74); // madlo / opěrka zevnitř
  const inner = (door: number) => doorPt(G, door, G.D * 0.42, -0.05, 0.86); // vnitřní klika
  const corner = (door: number) => doorPt(G, door, G.D - 0.1, 0.02, G.q3(G.xd1 + 0.15)[1] - 0.06); // horní zadní roh dveří (rám okna)
  const roofRail = (): [number, number, number] => { const q = G.q3(G.SX + 0.3); return [G.SX + 0.3, q[0] + 0.03, q[1] - 0.04]; };
  const wheel: [number, number, number] = [G.SX + 0.5, G.SZ, 0.97];
  const beltTop: [number, number, number] = [G.SX - 0.32, G.zB - 0.22, G.q3(G.SX - 0.32)[1] - 0.12];
  const buckle: [number, number, number] = [G.SX - 0.05, G.SZ - 0.36, 0.58];
  const A = { x: G.xd1 - 0.24, z: G.zB + 0.5 }, C = { x: G.SX + 0.1, z: G.zB + 0.44 }, E = { x: G.SX + 0.04, z: G.zB - 0.12 }, Sx = G.SX, Sz = G.SZ;
  const F = { x: G.xd1 - 0.42, z: G.zB + 0.66 };
  const OUT = Math.PI / 2 - 0.35; // sed na kraji: čelem ven a trochu dopředu
  const faceTo = (from: { x: number; z: number }, p: [number, number, number]) => Math.atan2(p[1] - from.z, p[0] - from.x);
  const setStatus = (s: string) => { a.status = s; };

  if (run.mode === 'in') switch (run.ph) {
    case 'start': { go('reach'); return stepBoard(B, run, canOpen); }
    case 'reach': { // ruka ke klice, mírný předklon
      c.door = 0; const f = el / 0.55, h0 = handle(0);
      place(B, A.x, A.z, 0, faceTo(A, h0)); pose(B, STAND(lerp(3, 10, ss(f)), lerp(0, -8, ss(f))), ss(f / 0.6));
      hand(B, h0, ss(f)); setStatus('Bere za kliku');
      if (f >= 1) go('unlatch'); break;
    }
    case 'unlatch': { // cvaknutí zámku: dveře se pootevřou
      const f = el / 0.3; c.door = 0.07 * easeIn(f);
      place(B, A.x, A.z, 0, faceTo(A, handle(c.door))); pose(B, STAND(lerp(10, 4, f), -6)); hand(B, handle(c.door), 1); setStatus('Otevírá dveře');
      if (f >= 1) go('swing'); break;
    }
    case 'swing': { // tah: dveře se rozhoupnou, ruka kliku pustí, dveře dojedou na omezovač a pruží
      const f = el / 1.15, base = 0.07 + 0.93 * easeOut(f / 0.8), bounce = f > 0.7 ? -0.035 * Math.sin(Math.min(1, (f - 0.7) / 0.3) * Math.PI) * (1 - Math.min(1, (f - 0.7) / 0.3) * 0.4) : 0;
      c.door = Math.min(1, base) + bounce;
      const hw = f < 0.35 ? 1 : Math.max(0, 1 - (f - 0.35) / 0.25);
      place(B, A.x - 0.05 * ss(f / 0.4), A.z + 0.06 * ss(f / 0.4), 0, faceTo(A, handle(Math.min(c.door, 0.45))));
      pose(B, STAND(lerp(4, -3, ss(f / 0.4)) + 3 * ss((f - 0.4) / 0.4), -4, 0.06 * ss(f / 0.4)));
      hand(B, handle(c.door), hw); setStatus('Otevírá dveře');
      if (f >= 1) { c.door = 1; hand(B, null, 0); go('step'); }
      break;
    }
    case 'step': { // dva kroky do otvoru mezi dveře a sloupek
      const f = el / 1.0, psi = Math.atan2(C.z - A.z, C.x - A.x);
      stepTo(B, A, C, f, psi); occlude(B, G, false); setStatus('Vstupuje mezi dveře a auto');
      if (f >= 1) { run.psi = psi; go('turn'); }
      break;
    }
    case 'turn': { // otočka zády k sedadlu
      const f = el / 0.55; run.psi = run.psi ?? -Math.PI / 2;
      place(B, C.x, C.z, 0, angLerp(run.psi ?? 0, OUT, ss(f))); pose(B, STAND(4, 6), ss(f / 0.3)); occlude(B, G, false);
      hand(B, roofRail(), ss((f - 0.4) / 0.6) * 0.9); setStatus('Otáčí se zády k sedadlu');
      if (f >= 1) go('sit'); break;
    }
    case 'sit': { // sedne na kraj sedačky, hlava skloněná pod rám, ruka na rámu
      const f = el / 0.95, e = ss(f), duck = Math.sin(Math.PI * Math.min(1, f * 1.1));
      place(B, lerp(C.x, E.x, e), lerp(C.z, E.z, e), SEAT_H * e, OUT);
      const st = STAND(4 + 22 * duck, 10 + 8 * duck), so = SIT_OUT(14 + 16 * duck, 12);
      const key = mixKey(st, so, e); key.feet = [W(lerp(-0.05, 0.36, e), -SEAT_H * e / LEG, -0.1), W(lerp(0.06, 0.42, e), -SEAT_H * e / LEG, 0.1)];
      key.hip = W(lerp(0, -0.1, e), lerp(1.04, 0.56, e));
      pose(B, key); hand(B, roofRail(), 0.9);
      occlude(B, G, true); setStatus('Usedá do auta');
      if (f >= 1) go('legsIn'); break;
    }
    case 'legsIn': { // přetočení dovnitř: nohy přes práh k pedálům, ruka z rámu na volant
      const f = el / 1.05, e = ss(f), lift = Math.sin(Math.PI * Math.min(1, f * 1.05));
      place(B, lerp(E.x, Sx, e), lerp(E.z, Sz, e), SEAT_H, angLerp(OUT, 0, e));
      const key = mixKey(SIT_OUT(30 - 16 * e, 12), DRIVE(), e);
      key.feet = [W(key.feet[0].u, key.feet[0].h + 0.32 * lift, -0.1), W(key.feet[1].u, key.feet[1].h + 0.36 * Math.sin(Math.PI * Math.min(1, Math.max(0, f * 1.05 - 0.06))), 0.1)];
      key.pitch += 8 * lift; pose(B, key);
      hand(B, f < 0.55 ? roofRail() : wheel, f < 0.55 ? 0.9 : 0.9 * ss((f - 0.55) / 0.45));
      occlude(B, G, true); setStatus('Usedá do auta');
      if (f >= 1) { clearOcc(a); a.vehicle = true; c.driver = a.id; hand(B, null, 0); go('reachDoor'); }
      break;
    }
    case 'reachDoor': { // předklon k otevřeným dveřím, ruka na madlo
      const f = el / 0.55; c.door = 1;
      place(B, Sx, Sz, SEAT_H, 0.35 * ss(f)); pose(B, DRIVE(lerp(6, 14, ss(f)), -6)); hand(B, grip(1), ss(f)); setStatus('Sahá po dveřích');
      if (f >= 1) go('pull'); break;
    }
    case 'pull': { // přitáhne dveře k sobě
      const f = el / 0.5; c.door = 1 - 0.62 * easeIn(f);
      place(B, Sx, Sz, SEAT_H, 0.35 * (1 - ss(f))); pose(B, DRIVE(lerp(14, 4, ss(f)), -4)); hand(B, grip(c.door), 1); setStatus('Zavírá dveře');
      if (f >= 1) go('slam'); break;
    }
    case 'slam': { // pustí – dveře bouchnou
      const f = el / 0.16; c.door = 0.38 * (1 - easeIn(f));
      place(B, Sx, Sz, SEAT_H, 0); pose(B, DRIVE(4, -2)); hand(B, grip(c.door), Math.max(0, 1 - f));
      if (f >= 1) { c.door = 0; slamPuff(B, G); go('belt'); }
      setStatus('Zavírá dveře'); break;
    }
    case 'belt': { // zapnutí pásu: ruka přes rameno ke sloupku, pás přes tělo k zámku, ruka na volant
      const f = el / 1.5; place(B, Sx, Sz, SEAT_H, 0); pose(B, DRIVE(6, f < 0.45 ? -10 : 4));
      if (f < 0.35) hand(B, beltTop, ss(f / 0.35));
      else if (f < 0.75) { const k2 = ss((f - 0.35) / 0.4); hand(B, [lerp(beltTop[0], buckle[0], k2), lerp(beltTop[1], buckle[1], k2), lerp(beltTop[2], buckle[2], k2) + 0.12 * Math.sin(Math.PI * k2)], 1); }
      else hand(B, wheel, 1 - ss((f - 0.75) / 0.25) * 0.1);
      setStatus('Zapíná si pás');
      if (f >= 1) { hand(B, null, 0); run.done = true; }
      break;
    }
  }
  else switch (run.ph) {
    case 'start': { go('unbelt'); return stepBoard(B, run, canOpen); }
    case 'unbelt': { // rozepne pás a vrátí ho ke sloupku
      const f = el / 1.0; c.door = 0; place(B, Sx, Sz, SEAT_H, 0); pose(B, DRIVE(8, -8));
      if (f < 0.35) hand(B, buckle, ss(f / 0.35));
      else { const k2 = ss((f - 0.35) / 0.5); hand(B, [lerp(buckle[0], beltTop[0], k2), lerp(buckle[1], beltTop[1], k2), lerp(buckle[2], beltTop[2], k2) + 0.1 * Math.sin(Math.PI * k2)], 1 - ss((f - 0.85) / 0.15)); }
      setStatus('Rozepíná pás'); if (f >= 1) go('wait'); break;
    }
    case 'wait': { // otevře až v mezeře provozu
      place(B, Sx, Sz, SEAT_H, 0); pose(B, DRIVE(4, Math.sin(t * 2) * 10)); hand(B, null, 0);
      setStatus(canOpen ? 'Otevírá dveře' : 'Čeká s otevřením dveří, až projede auto');
      if (canOpen) go('openIn'); break;
    }
    case 'openIn': { // vnitřní klika, odjištění
      const f = el / 0.5; c.door = 0.06 * easeIn((f - 0.6) / 0.4);
      place(B, Sx, Sz, SEAT_H, 0.3 * ss(f)); pose(B, DRIVE(lerp(4, 12, ss(f)), -6)); hand(B, inner(c.door), ss(f / 0.6)); setStatus('Otevírá dveře');
      if (f >= 1) go('push'); break;
    }
    case 'push': { // odtlačí dveře, pustí je – dojedou na omezovač
      const f = el / 0.6; c.door = 0.06 + 0.7 * easeOut(f);
      place(B, Sx, Sz, SEAT_H, 0.3); pose(B, DRIVE(lerp(12, 16, f), -4)); hand(B, inner(c.door), 1 - ss((f - 0.55) / 0.45)); setStatus('Otevírá dveře');
      if (f >= 1) { a.vehicle = false; c.driver = undefined; go('legsOut'); }
      break;
    }
    case 'legsOut': { // nohy ven na zem, otočka ven
      const f = el / 1.05, e = ss(f), lift = Math.sin(Math.PI * Math.min(1, f * 1.05));
      c.door = 0.76 + 0.24 * easeOut(f / 0.45) - (f > 0.45 && f < 0.75 ? 0.03 * Math.sin((f - 0.45) / 0.3 * Math.PI) : 0);
      place(B, lerp(Sx, E.x, e), lerp(Sz, E.z, e), SEAT_H, angLerp(0.3 * (1 - e), OUT, e));
      const key = mixKey(DRIVE(16, -4), SIT_OUT(18, 14), e);
      key.feet = [W(key.feet[0].u, key.feet[0].h + 0.34 * lift, -0.1), W(key.feet[1].u, key.feet[1].h + 0.3 * lift, 0.1)];
      pose(B, key); hand(B, roofRail(), 0.85 * ss((f - 0.4) / 0.6));
      occlude(B, G, true); setStatus('Vystupuje z auta');
      if (f >= 1) { c.door = 1; go('standUp'); }
      break;
    }
    case 'standUp': { // opora o rám, vstane s hlavou skloněnou
      const f = el / 0.95, e = ss(f), duck = Math.sin(Math.PI * Math.min(1, f));
      place(B, lerp(E.x, C.x, e), lerp(E.z, C.z, e), SEAT_H * (1 - e), OUT);
      const key = mixKey(SIT_OUT(18 + 14 * duck, 14), STAND(4 + 16 * duck, 8), e);
      key.feet = [W(lerp(0.36, -0.05, e), -SEAT_H * (1 - e) / LEG, -0.1), W(lerp(0.42, 0.06, e), -SEAT_H * (1 - e) / LEG, 0.1)];
      pose(B, key); hand(B, roofRail(), 0.85 * (1 - ss((f - 0.7) / 0.3)));
      occlude(B, G, true); setStatus('Vystupuje z auta');
      if (f >= 1) { hand(B, null, 0); go('stepBack'); }
      break;
    }
    case 'stepBack': { // dva kroky ven z otvoru za zadní hranu dveří (otočí se po směru)
      const f = el / 1.1, psi = Math.atan2(F.z - C.z, F.x - C.x), tw = ss(f / 0.35);
      stepTo(B, C, F, Math.max(0, (f - 0.15) / 0.85), angLerp(OUT, psi, tw));
      if (f < 0.7) occlude(B, G, false); else clearOcc(a);
      setStatus('Odstupuje od dveří');
      if (f >= 1) { clearOcc(a); run.psi = psi; go('turnDoor'); }
      break;
    }
    case 'turnDoor': { // otočí se k dveřím, ruka na horní roh
      const f = el / 0.5; c.door = 1;
      place(B, F.x, F.z, 0, angLerp(run.psi ?? 0, faceTo(F, corner(1)), ss(f / 0.7))); pose(B, STAND(lerp(3, 8, ss(f)), -2)); hand(B, corner(1), ss(f)); setStatus('Zavírá dveře');
      if (f >= 1) go('pushShut'); break;
    }
    case 'pushShut': { // dotlačí dveře (půlkrok vpřed), pustí – přibouchnou
      const f = el / 0.75, e = easeIn(f); c.door = 1 - 0.7 * e;
      const fx = F.x + 0.12 * ss(f), fz = F.z - 0.1 * ss(f);
      place(B, fx, fz, 0, faceTo({ x: fx, z: fz }, corner(c.door))); pose(B, STAND(lerp(8, 16, ss(f)), -4, 0.1 * ss(f))); hand(B, corner(c.door), 1); setStatus('Zavírá dveře');
      if (f >= 1) go('slamOut'); break;
    }
    case 'slamOut': {
      const f = el / 0.15; c.door = 0.3 * (1 - easeIn(f));
      pose(B, STAND(lerp(16, 6, f), -2, 0.1)); hand(B, corner(Math.max(0, c.door)), Math.max(0, 1 - f * 1.5));
      if (f >= 1) { c.door = 0; slamPuff(B, G); go('after'); }
      setStatus('Zavírá dveře'); break;
    }
    case 'after': { // krátce se zastaví a narovná
      const f = el / 0.4; pose(B, STAND(lerp(6, 3, f), 0, 0.1), 1 - ss(f)); hand(B, null, 0);
      if (f >= 1) { a.anim.sit = null; run.done = true; }
      break;
    }
  }
  return !!run.done;
}

/** bouchnutí dveří: ze střechy a rámu nad dveřmi se sesype trocha sněhu */
function slamPuff(B: BoardCtx, G: Geo) {
  const { c } = B, roof = Math.max(...c.snow.roof), sideWin = Math.max(...c.snow.winL);
  if (roof < 0.08 && sideWin < 0.1) return;
  for (const x of [G.xd1 + 0.2, (G.xd0 + G.xd1) / 2, G.xd0 - 0.2]) {
    const q = G.q3(x), P = B.local(B.cam, c, B.k, x, q[0] + 0.05, q[1]).s;
    B.h.puff(P.x, P.y + 4, 2, Math.floor(B.t * 50) + Math.round(x * 100));
  }
  for (let i = 0; i < c.snow.winL.length; i++) c.snow.winL[i] = Math.max(0, c.snow.winL[i] - 0.15);
}

/** nová běžící sekvence */
export const newBoard = (mode: 'in' | 'out', t: number): BoardRun => ({ mode, ph: 'start', t0: t });

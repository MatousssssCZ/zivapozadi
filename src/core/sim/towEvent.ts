/**
 * Vzácné zapadnutí a vyproštění (Zasněžená ulice). Stylizovaná herní událost, ne návod.
 *
 * Na bočním vjezdu vpravo stojí auto čelem k silnici; u vyústění vjezdu je dynamická závěj (za
 * sněžení roste). Občas (výchozí 10–15 min, nikdy víc aut naráz) přijde majitel, nastoupí a zkusí
 * vyjet: kola prokluzují, auto se mírně pohne, ale zastaví se (nejvýš 3 pokusy). Vystoupí, prohlédne
 * situaci a zavolá pomoc. Traktor přijede vzdáleným pruhem (doprava za ním čeká – prostor je
 * rezervovaný) a zastaví ve směru tahu. Majitel připojí lano u tažného oka auta a u závěsu traktoru,
 * nastoupí (mezi vozidly během tahu nikdo nestojí). Traktor se pomalu rozjede, lano se z prověšeného
 * napne a teprve pak auto následuje po své dráze (z vjezdu obloukem do pruhu) – žádné trhání ani tažení
 * skrz jiné auto. Po uvolnění oba zastaví, lano povolí, majitel ho odpojí a uloží do traktoru, traktor
 * odjede a auto se zařadí do provozu. Za pár minut přijede jiné auto a zacouvá zpět na vjezd.
 */
import type { Vec2 } from '../math/vec';
import type { ProjectFile } from '../model/types';
import type { AgentState } from './types';
import { SIM_DT } from './types';
import { cameraFor, toWorld, toScreen, type Camera, type World } from '../scene/camera';
import { hashNoise } from '../math/rng';
import { carGeo, newCarSnow, CAR_COLORS, type CarBody } from '../render/car3d';
import { carScale, type Car, type StreetState } from './street';
import { carLocal, placeDriver, enterClip, type StreetHost } from './carOwners';

export interface TowConfig {
  /** vjezd (obraz): od vrat garáže dolů k vyústění, pak obloukem do vzdáleného pruhu a dál po něm */ path: Vec2[];
  /** podíl dráhy, kde je závěj (vyústění vjezdu) a kde už je auto v pruhu */ driftS: number; laneS: number;
  every?: [number, number]; first?: number; owner: string; tractorDriver?: string; lane: number;
}
export type TowPhase = 'idle' | 'come' | 'doorIn' | 'enterCar' | 'tryOut' | 'giveUp' | 'exitCar' | 'call' | 'tractor' | 'toCarHook' | 'hookCar' | 'toTrHook' | 'hookTr' | 'toDoor2' | 'enter2' | 'tow' | 'stopped' | 'exit2' | 'unhookCar' | 'toTr2' | 'unhookTr' | 'toCar3' | 'enter3' | 'depart' | 'gone' | 'arrive' | 'reverseIn' | 'arrExit';
export interface TowState {
  ph: TowPhase; t0: number; next: number; n: number;
  car?: number; s: number; tries: number;
  /** závěj u vyústění vjezdu (0–1) */ drift: number;
  /** traktor: poloha na ose pruhu (X), rychlost, ujetá dráha; lano */ tr?: { X: number; v: number; dist: number } | null;
  rope: { car: boolean; tr: boolean };
}

const ROPE = 4.2; // délka lana (m)
export interface PathS { pts: World[]; cum: number[]; len: number }
const cache = new WeakMap<TowConfig, PathS>();
export function towPath(cam: Camera, cfg: TowConfig): PathS { return pathOf(cam, cfg); }
export function towAt(P: PathS, s: number) { return at(P, s); }
function pathOf(cam: Camera, cfg: TowConfig): PathS {
  let p = cache.get(cfg);
  if (!p) {
    const pts: World[] = [];
    for (let i = 0; i < cfg.path.length - 1; i++) { const a = cfg.path[i], b = cfg.path[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8)); for (let j = 0; j < n; j++) pts.push(toWorld(cam, { x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n })); }
    pts.push(toWorld(cam, cfg.path[cfg.path.length - 1]));
    // vyhlazení (oblouk z vjezdu do pruhu bez zlomu)
    for (let it = 0; it < 6; it++) for (let i = 1; i < pts.length - 1; i++) pts[i] = { X: (pts[i - 1].X + 2 * pts[i].X + pts[i + 1].X) / 4, Z: (pts[i - 1].Z + 2 * pts[i].Z + pts[i + 1].Z) / 4 };
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].X - pts[i - 1].X, pts[i].Z - pts[i - 1].Z));
    p = { pts, cum, len: cum[cum.length - 1] }; cache.set(cfg, p);
  }
  return p;
}
function at(P: PathS, s: number): { P: World; hd: number } {
  s = Math.max(0, Math.min(P.len, s));
  let lo = 0, hi = P.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.cum[m] <= s) lo = m; else hi = m; }
  const a = P.pts[lo], b = P.pts[hi], L = P.cum[hi] - P.cum[lo] || 1e-9, f = (s - P.cum[lo]) / L;
  return { P: { X: a.X + (b.X - a.X) * f, Z: a.Z + (b.Z - a.Z) * f }, hd: Math.atan2(b.Z - a.Z, b.X - a.X) };
}
/** auto na dráze: střed v s, směr podle tečny mezi přední a zadní nápravou (tuhé auto, bez smyku) */
function putCar(cam: Camera, project: ProjectFile, c: Car, P: PathS, s: number) {
  const k = carScale(cam, project, c.X, c.Z), half = (carGeo(c.body).L * k) / 2 * 0.6;
  const f = at(P, s + half).P, r = at(P, s - half).P, m = at(P, s).P;
  c.X = m.X; c.Z = m.Z; c.hd = Math.atan2(f.Z - r.Z, f.X - r.X);
}

export function initTow(project: ProjectFile, st: StreetState): TowState {
  const cfg = project.street!.tow!, cam = cameraFor(project.scene), P = pathOf(cam, cfg);
  const c: Car = { id: st.nextId++, body: 'sedan', color: '#3d5f7a', X: 0, Z: 0, hd: 0, v: 0, lane: cfg.lane, mode: 'tow', park: -1, dist: 0, snow: newCarSnow(0.8), blink: 0, brake: false, since: -1e4 };
  putCar(cam, project, c, P, 2.6);
  st.cars.push(c);
  return { ph: 'idle', t0: 0, next: cfg.first ?? 300, n: 0, car: c.id, s: 2.6, tries: 0, drift: 0.9, tr: null, rope: { car: false, tr: false } };
}

/** traktor: poloha na ose vzdáleného pruhu (směr −X); závěs = zadní konec */
export function tractorPose(cam: Camera, project: ProjectFile, ts: TowState) {
  const cfg = project.street!, ln = cfg.lanes[cfg.tow!.lane], Z = toWorld(cam, { x: 960, y: ln.y }).Z;
  const P = { X: ts.tr!.X, Z }, k = carScale(cam, project, P.X, P.Z), hd = ln.dir > 0 ? 0 : Math.PI;
  const hitch = { X: P.X - Math.cos(hd) * 1.85 * k, Z };
  return { P, hd, k, hitch };
}
export function towHook(cam: Camera, project: ProjectFile, c: Car) {
  const k = carScale(cam, project, c.X, c.Z), g = carGeo(c.body), w = carLocal(cam, c, k, g.L / 2 + 0.05, 0, 0.35);
  return { W: { X: w.X, Z: w.Z }, s: w.s, k };
}

export function stepTow(h: StreetHost, st: StreetState, ts: TowState, t: number): { blockX: number | null; except?: number } {
  const p = h.project, cfg = p.street!.tow!, cam = cameraFor(p.scene), P = pathOf(cam, cfg), dt = SIM_DT, seed = p.seed;
  const c = st.cars.find((x) => x.id === ts.car);
  const a = h.agent(cfg.owner);
  const el = t - ts.t0, go = (ph: TowPhase) => { ts.ph = ph; ts.t0 = t; };
  // závěj: za sněžení pomalu roste
  if (p.scene.snowfall?.enabled && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) ts.drift = Math.min(1, ts.drift + 0.5 / 900);
  let blockX: number | null = null;
  const laneLeft = at(P, cfg.laneS * P.len).P.X, mouth = at(P, cfg.driftS * P.len).P;
  // traktor odjíždí za okraj (pak zmizí)
  if (ts.tr && (ts.ph === 'gone' || ts.ph === 'depart') && toScreen(cam, { X: ts.tr.X, Z: tractorPose(cam, p, ts).P.Z }).x < -450) ts.tr = null;
  // auto ze silnice zmizelo za okrajem → majitel s ním; za pár minut přijede jiné auto a zacouvá na vjezd
  if (ts.ph === 'gone' && !st.cars.some((x) => x.id === ts.car)) {
    if (a) h.hide(a); ts.tr = null; ts.rope = { car: false, tr: false }; ts.n++;
    const [a0, a1] = cfg.every ?? [600, 900];
    ts.next = t + a0 + (a1 - a0) * hashNoise(seed, 9900, ts.n);
    // nové auto na vjezd: přijede vzdáleným pruhem, minulo vyústění, zastaví a zacouvá nahoru
    const body = (['sedan', 'hatch', 'wagon'] as CarBody[])[Math.floor(hashNoise(seed, 9901, ts.n) * 3)];
    const nc: Car = { id: st.nextId++, body, color: CAR_COLORS[Math.floor(hashNoise(seed, 9902, ts.n) * CAR_COLORS.length)], X: toWorld(cam, { x: p.scene.width + 1300, y: p.street!.lanes[cfg.lane].y }).X, Z: toWorld(cam, { x: 960, y: p.street!.lanes[cfg.lane].y }).Z, hd: Math.PI, v: 6, lane: cfg.lane, mode: 'drive', dist: 0, snow: newCarSnow(0.1, 0.2), blink: 0, brake: false, drivewayIn: true };
    (ts as TowState & { pending?: Car; arriveAt?: number }).pending = nc; (ts as TowState & { arriveAt?: number }).arriveAt = t + 120 + 120 * hashNoise(seed, 9903, ts.n);
    ts.car = undefined; ts.ph = 'arrive'; ts.t0 = t; ts.s = P.len;
  }
  // nové auto vyjede (mimo záběr) až za pár minut
  { const tx = ts as TowState & { pending?: Car; arriveAt?: number }; if (ts.ph === 'arrive' && tx.pending && t >= (tx.arriveAt ?? 0)) { st.cars.push(tx.pending); ts.car = tx.pending.id; tx.pending = undefined; } }
  if (!c || !a) return { blockX };
  const k = carScale(cam, p, c.X, c.Z), g = carGeo(c.body);
  const doorPt = () => carLocal(cam, c, k, g.wsBase[0] - 0.55, g.zB + 0.5).g;
  switch (ts.ph) {
    case 'idle': {
      if (t < ts.next || c.mode !== 'tow') break;
      if (ts.drift < 0.45) { ts.next = t + 60; break; } // závěj ještě nenapadla – zkusí se později
      // majitel přijde po vzdáleném chodníku zprava k autu na vjezdu
      h.show(a, { x: p.scene.width + 90, y: 594 }); a.lift = 0;
      h.walk(a, [{ x: 1800, y: 596 }, doorPt()], 1); go('come'); ts.tries = 0;
      h.log(`${a.name} jde k autu na vjezdu.`, a.id);
      break;
    }
    case 'come': a.status = 'Jde k autu na vjezdu'; if (!h.moving(a)) go('doorIn'); break;
    case 'doorIn': c.door = Math.min(1, el / 0.8); a.status = 'Otevírá dveře'; if (el > 0.8) go('enterCar'); break;
    case 'enterCar': case 'enter2': case 'enter3': {
      const f = Math.min(1, el / 1.3), e = f * f * (3 - 2 * f), seat = carLocal(cam, c, k, g.wsBase[0] - 0.75, 0.32, 0.45), D = doorPt();
      a.pos = { x: D.x + (seat.g.x - D.x) * e, y: D.y + (seat.g.y - D.y) * e - (seat.g.y - seat.s.y) * e }; a.lift = (seat.g.y - seat.s.y) * e; a.speed = 0;
      a.anim.sit = { kind: 'drive', t: el, dur: 1e9, w: e, r: 0 }; a.clipRings = enterClip(cam, c, k, a); a.boarding = c.id; a.status = 'Nastupuje do auta';
      if (f >= 1) {
        a.vehicle = true; a.clipRings = null; a.boarding = null; c.driver = a.id;
        if (ts.ph === 'enterCar') go('tryOut'); else if (ts.ph === 'enter2') { go('tow'); h.log('Traktor se pomalu rozjíždí, lano se napíná.'); } else go('depart');
      }
      if (ts.ph !== 'enterCar' && ts.ph !== 'enter2' && ts.ph !== 'enter3') break;
      c.door = Math.max(0, 1 - Math.max(0, el - 1.3) / 0.6);
      break;
    }
    case 'tryOut': {
      // rozjezd k závěji, pak pokusy: kola prokluzují, karoserie se zhoupne, postup se zastaví
      placeDriver(cam, c, k, a, t); a.status = `Zkouší vyjet přes závěj (pokus ${Math.min(3, ts.tries + 1)})`;
      c.door = Math.max(0, (c.door ?? 0) - dt / 0.6);
      // místo, kde se přední kola zarazí o závěj (spočítané jednou na začátku pokusu)
      const tsx = ts as TowState & { sStop?: number; appr?: boolean };
      if (tsx.sStop === undefined) { tsx.sStop = cfg.driftS * P.len - (carGeo(c.body).L * k) / 2 - 0.3 + (1 - ts.drift) * 1.5; tsx.appr = true; }
      if (tsx.appr) {
        const rem = tsx.sStop - ts.s, v = Math.max(0.03, Math.min(1.2, 0.3 + el * 0.5, Math.sqrt(2 * 0.8 * Math.max(0, rem))));
        if (rem > 0.02) { ts.s = Math.min(tsx.sStop, ts.s + v * dt); c.dist += v * dt; putCar(cam, p, c, P, ts.s); c.v = v; break; }
        tsx.appr = false; ts.t0 = t; break;
      }
      // pokus: 2,4 s plyn (kola se protáčí, auto se zhoupne o pár cm), 1,2 s pauza
      const cyc = el % 3.6, push = cyc < 2.4;
      c.v = 0;
      if (push) {
        c.dist += 3.2 * dt; // kola se točí, auto skoro stojí
        const wob = 0.06 * Math.sin(el * 9) * Math.min(1, cyc / 0.4);
        putCar(cam, p, c, P, ts.s + wob);
        if (Math.floor(t / 0.08) !== Math.floor((t - dt) / 0.08)) { const r = carLocal(cam, c, k, -carGeo(c.body).L * 0.32, -carGeo(c.body).zB, 0.15).s; h.puff(r.x, r.y, 3, Math.floor(t * 40)); }
        ts.drift = Math.max(0.6, ts.drift - 0.004 * dt); // závěj se jen trochu udusá
      } else putCar(cam, p, c, P, ts.s);
      if (Math.floor(el / 3.6) > ts.tries) { ts.tries++; if (ts.tries >= 3) { (ts as TowState & { sStop?: number }).sStop = undefined; go('giveUp'); h.log(`${a.name}: auto zapadlo v závěji.`, a.id); } }
      break;
    }
    case 'arrExit': {
      if (el < 0.8) { c.door = el / 0.8; placeDriver(cam, c, k, a, t); a.status = 'Otevírá dveře'; break; }
      if (el < 2.0) { const f = (el - 0.8) / 1.2, e = f * f * (3 - 2 * f), seat = carLocal(cam, c, k, g.wsBase[0] - 0.75, 0.32, 0.45), D = doorPt(); a.vehicle = false; c.driver = undefined; a.pos = { x: seat.g.x + (D.x - seat.g.x) * e, y: seat.s.y + (D.y - seat.s.y) * e }; a.lift = (seat.g.y - seat.s.y) * (1 - e); a.anim.sit = { kind: 'drive', t: el, dur: 1e9, w: 1 - e, r: 0 }; a.clipRings = enterClip(cam, c, k, a); a.boarding = c.id; a.status = 'Vystupuje z auta'; break; }
      if (a.boarding != null) { a.anim.sit = null; a.lift = 0; a.clipRings = null; a.boarding = null; h.walk(a, [{ x: 1800, y: 596 }, { x: p.scene.width + 90, y: 594 }], 1); }
      c.door = Math.max(0, (c.door ?? 0) - dt / 0.6); a.status = 'Odchází domů';
      if (!h.moving(a) && el > 2.5) { h.hide(a); go('idle'); }
      break;
    }
    case 'giveUp': placeDriver(cam, c, k, a, t); a.status = 'Auto zapadlo – vzdává to'; if (el > 1.5) go('exitCar'); break;
    case 'exitCar': case 'exit2': {
      if (el < 0.8) { c.door = el / 0.8; placeDriver(cam, c, k, a, t); a.status = 'Otevírá dveře'; break; }
      const f = Math.min(1, (el - 0.8) / 1.2), e = f * f * (3 - 2 * f), seat = carLocal(cam, c, k, g.wsBase[0] - 0.75, 0.32, 0.45), D = doorPt();
      a.vehicle = false; c.driver = undefined;
      a.pos = { x: seat.g.x + (D.x - seat.g.x) * e, y: seat.s.y + (D.y - seat.s.y) * e }; a.lift = (seat.g.y - seat.s.y) * (1 - e);
      a.anim.sit = { kind: 'drive', t: el, dur: 1e9, w: 1 - e, r: 0 }; a.clipRings = enterClip(cam, c, k, a); a.boarding = c.id; a.status = 'Vystupuje z auta';
      if (f >= 1) {
        a.anim.sit = null; a.lift = 0; a.clipRings = null; a.boarding = null;
        if (ts.ph === 'exitCar') { h.walk(a, [carLocal(cam, c, k, g.L / 2 + 0.9, -g.zB - 0.7).g], 0.8); go('call'); }
        else { h.walk(a, [carLocal(cam, c, k, g.L / 2 + 0.55, 0.2).g], 0.8); go('unhookCar'); }
      }
      break;
    }
    case 'call': {
      // prohlédne závěj u kol, pak telefonuje pro pomoc (telefon u ucha)
      c.door = Math.max(0, (c.door ?? 0) - dt / 0.6);
      if (h.moving(a)) { a.status = 'Jde se podívat na kola'; break; }
      if (el < 3) { a.status = 'Prohlíží zapadlé auto'; a.facing = Math.atan2(toScreen(cam, c).y - a.pos.y, toScreen(cam, c).x - a.pos.x); break; }
      if (!a.holding) h.equipPhone(a, true);
      a.anim.hands = { t: [null, { u: 0.06, h: 1.75, lat: 0.14 }], w: Math.min(1, (el - 3) / 0.5) };
      a.status = 'Volá o pomoc';
      if (el > 8) {
        a.anim.hands = null; h.equipPhone(a, false);
        // traktor vyjíždí (mimo záběr vpravo, vzdáleným pruhem)
        ts.tr = { X: toWorld(cam, { x: p.scene.width + 700, y: p.street!.lanes[cfg.lane].y }).X, v: 3.2, dist: 0 };
        go('tractor'); h.log('Přijíždí traktor na pomoc.');
      }
      break;
    }
    case 'tractor': {
      // traktor dojede do místa tahu: závěs kousek za oblouk (lano nejdřív volně prověšené)
      a.status = 'Čeká na traktor';
      const tp = tractorPose(cam, p, ts), hook = towHook(cam, p, c);
      const stopX = laneLeft - 0.5; void hook;
      const toGo = ts.tr!.X - (stopX + 0.8 - 1.85 * tp.k); // závěs (vzadu = vpravo) u začátku pruhu
      const v = toGo > 0.05 ? Math.min(3.2, Math.max(0.25, Math.sqrt(2 * 0.7 * toGo))) : 0;
      ts.tr!.v = v; ts.tr!.X -= v * dt; ts.tr!.dist += v * dt;
      if (v === 0) { go('toCarHook'); h.walk(a, [carLocal(cam, c, k, g.L / 2 + 0.55, 0.2).g], 0.8); }
      break;
    }
    case 'toCarHook': a.status = 'Jde připojit lano k autu'; if (!h.moving(a)) go('hookCar'); break;
    case 'hookCar': case 'unhookCar': {
      if (ts.ph === 'unhookCar' && h.moving(a)) { a.status = 'Jde odpojit lano'; break; }
      a.anim.sit = { kind: 'squat', t: el, dur: 2.6, w: Math.min(1, el / 0.5) * Math.min(1, (2.6 - el) / 0.5), r: 0.3 };
      a.facing = Math.atan2(towHook(cam, p, c).s.y - a.pos.y, towHook(cam, p, c).s.x - a.pos.x);
      a.status = ts.ph === 'hookCar' ? 'Připojuje lano k tažnému oku auta' : 'Odpojuje lano od auta';
      if (el > 2.6) {
        a.anim.sit = null; ts.rope.car = ts.ph === 'hookCar';
        const tp = tractorPose(cam, p, ts), hs = toScreen(cam, { X: tp.hitch.X - Math.cos(tp.hd) * 0.6 * tp.k, Z: tp.hitch.Z - 0.9 * tp.k });
        h.walk(a, [hs], 1.05); go(ts.ph === 'hookCar' ? 'toTrHook' : 'toTr2');
      }
      break;
    }
    case 'toTrHook': case 'toTr2': a.status = 'Jde k traktoru s lanem'; if (!h.moving(a)) go(ts.ph === 'toTrHook' ? 'hookTr' : 'unhookTr'); break;
    case 'hookTr': case 'unhookTr': {
      a.anim.sit = { kind: 'bend', t: el, dur: 2, w: Math.min(1, el / 0.4) * Math.min(1, (2 - el) / 0.4), r: 0.3 };
      a.status = ts.ph === 'hookTr' ? 'Připojuje lano k závěsu traktoru' : 'Odpojuje a ukládá lano do traktoru';
      if (el > 2) {
        a.anim.sit = null; ts.rope.tr = ts.ph === 'hookTr';
        h.walk(a, [carLocal(cam, c, k, g.L / 2 + 0.7, -g.zB - 0.6).g, doorPt()], 1.05); go(ts.ph === 'hookTr' ? 'toDoor2' : 'toCar3');
      }
      break;
    }
    case 'toDoor2': case 'toCar3': a.status = 'Jde k autu'; if (!h.moving(a)) { c.door = 0; go(ts.ph === 'toDoor2' ? 'enter2' : 'enter3'); } break;
    case 'tow': {
      // tah: traktor pomalu zrychlí; auto se pohne až po napnutí lana (jen tah, žádné trhnutí)
      placeDriver(cam, c, k, a, t); a.status = 'Řídí taženého auto';
      const sEnd = cfg.laneS * P.len + 1.0, tp = tractorPose(cam, p, ts), vT = el < 1.5 ? 0.35 : Math.min(1.0, Math.max(0.06, (sEnd - ts.s) * 0.45)); // před koncem plynule zpomalí
      ts.tr!.v += Math.sign(vT - ts.tr!.v) * Math.min(Math.abs(vT - ts.tr!.v), 0.35 * dt);
      ts.tr!.X -= ts.tr!.v * dt; ts.tr!.dist += ts.tr!.v * dt;
      const hook = towHook(cam, p, c), d = Math.hypot(tp.hitch.X - hook.W.X, tp.hitch.Z - hook.W.Z);
      if (d > ROPE * 0.985) {
        // napnuto: poloha auta na dráze, kde má lano právě svou délku (půlení intervalu), nejvýš o tolik,
        // kolik ujel traktor (+ rezerva) – plynulý pohyb bez cukání
        const maxStep = Math.max(0.002, ts.tr!.v * dt * 1.6), dAt = (sx: number) => { putCar(cam, p, c, P, sx); const hk = towHook(cam, p, c); return Math.hypot(tp.hitch.X - hk.W.X, tp.hitch.Z - hk.W.Z); };
        let lo = ts.s, hi = ts.s + maxStep;
        if (dAt(hi) > ROPE * 0.985) lo = hi; else for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (dAt(m) > ROPE * 0.985) lo = m; else hi = m; }
        const s1 = lo;
        c.dist += s1 - ts.s; c.v += ((s1 - ts.s) / dt - c.v) * 0.2; ts.s = s1; ts.drift = Math.max(0.15, ts.drift - 0.6 * dt * c.v);
        if (ts.s < cfg.driftS * P.len + 1.5 && Math.floor(t / 0.1) !== Math.floor((t - dt) / 0.1)) { const r = carLocal(cam, c, k, g.L * 0.45, 0, 0.1).s; h.puff(r.x, r.y, 2, Math.floor(t * 30)); }
      } else c.v *= 0.8;
      putCar(cam, p, c, P, ts.s);
      if (ts.s >= sEnd - 0.05 || (el > 4 && ts.tr!.v < 0.08 && ts.s > sEnd - 0.3)) { ts.tr!.v = 0; c.v = 0; go('stopped'); h.log('Auto je venku ze závěje.'); }
      break;
    }
    case 'stopped': placeDriver(cam, c, k, a, t); c.v = 0; a.status = 'Zastavil, lano povoluje'; if (el > 1.5) go('exit2'); break;
    case 'depart': {
      // traktor odjede, auto se zařadí do provozu (po něm)
      placeDriver(cam, c, k, a, t); a.status = 'Odjíždí autem';
      c.door = Math.max(0, (c.door ?? 0) - dt / 0.6);
      if (ts.tr) { ts.tr.v = Math.min(5, ts.tr.v + 0.8 * dt); ts.tr.X -= ts.tr.v * dt; ts.tr.dist += ts.tr.v * dt; if (toScreen(cam, { X: ts.tr.X, Z: tractorPose(cam, p, ts).P.Z }).x < -400) ts.tr = null; }
      if (el > 3 && (!ts.tr || ts.tr.X < c.X - 14)) {
        // zařazení: běžné auto v pruhu (dál ho vede doprava); řidič zmizí s autem za okrajem
        c.mode = 'drive'; c.park = undefined; c.v = 0; c.lane = cfg.lane; c.Z = toWorld(cam, { x: 960, y: p.street!.lanes[cfg.lane].y }).Z; c.hd = Math.PI;
        go('gone'); ts.car = c.id;
      }
      break;
    }
    case 'gone': {
      if (st.cars.some((x) => x.id === c.id)) { placeDriver(cam, c, k, a, t); if (ts.tr) { ts.tr.v = Math.min(5, ts.tr.v + 0.8 * dt); ts.tr.X -= ts.tr.v * dt; } break; }
      break;
    }
    default: break;
  }
  // dveře se po nastoupení dovřou i v dalších fázích (tah, zastavení, odjezd, couvání)
  if (c && ['tow', 'stopped', 'depart', 'gone', 'tryOut', 'giveUp', 'reverseIn'].includes(ts.ph) && (c.door ?? 0) > 0) c.door = Math.max(0, (c.door ?? 0) - dt / 0.6);
  if (ts.ph === 'arrive' && c && c.drivewayIn && c.mode === 'drive' && c.tX === undefined) { c.tX = at(P, cfg.laneS * P.len + 6).P.X; c.blink = 1; }
  if (ts.ph === 'arrive' && c && c.drivewayIn && c.mode === 'tow') { ts.s = cfg.laneS * P.len + 6; putCar(cam, p, c, P, ts.s); go('reverseIn'); }
  if (ts.ph === 'reverseIn' && c) {
    // couvání po dráze vjezdu nahoru (pomalu), pak stání
    const v = ts.s > 3.6 ? Math.min(1.3, 0.3 + el * 0.4) : Math.max(0.15, (ts.s - 2.6) * 0.8);
    ts.s = Math.max(2.6, ts.s - v * dt); c.dist -= v * dt; putCar(cam, p, c, P, ts.s); c.blink = 0; c.brake = ts.s < 3.2;
    c.reversing = true;
    if (ts.s <= 2.61) {
      c.reversing = false; c.brake = false; c.drivewayIn = false; c.snow = newCarSnow(0.15); h.log('Auto zacouvalo na vjezd.');
      // řidič (majitel) sedí uvnitř – vystoupí a odejde po chodníku
      if (a) { const seat = carLocal(cam, c, k, g.wsBase[0] - 0.75, 0.32, 0.45); h.show(a, seat.s); a.vehicle = true; c.driver = a.id; }
      go('arrExit');
    }
  }
  // rezervace prostoru: vzdálený pruh od vjezdu doprava stojí, dokud traktor / auto manévrují
  if (['tractor', 'toCarHook', 'hookCar', 'toTrHook', 'hookTr', 'toDoor2', 'enter2', 'tow', 'stopped', 'exit2', 'unhookCar', 'toTr2', 'unhookTr', 'toCar3', 'enter3', 'depart', 'reverseIn'].includes(ts.ph)) {
    blockX = Math.max(mouth.X, ts.tr ? ts.tr.X : -1e9, c.X) + 3;
  }
  // přijíždějící auto (zacouvá na vjezd): za ním se pruh zastaví u vyústění, aby mělo místo na couvání
  if (ts.ph === 'arrive' && c && c.mode !== 'parked' && c.X < mouth.X + 30) return { blockX: mouth.X + 3, except: c.id };
  void seed;
  return { blockX, except: ts.ph === 'reverseIn' ? undefined : undefined };
}

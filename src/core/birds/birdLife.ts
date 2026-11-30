/**
 * Rozšířené chování ptáků (balíček grafika/ptaci, 01_Chovani.md):
 *  - hnízdění: jedna fáze na celou relaci (stavba = nošení stébel, krmení = nošení hmyzu, vyvedená mláďata);
 *    let do hnízda začne až se skutečně získaným nákladem; vrabec škvíra, koňadra dutina / budka, kos keř,
 *    holub krytá římsa, rorýs otvor pod střechou. Bez vhodného místa se nic nespustí.
 *  - vyvedené mládě (kratší ocas, načepýřené) sedí u krytu, při přiblížení rodiče s potravou žebrá
 *    (třese křídly, otevírá zobák), rodič ho nakrmí zobákem do zobáku. Dospělci nenosí mláďata.
 *  - vrabec na jaře čimčará u otvoru, rorýs vlétne do označeného otvoru.
 *  - pití: zobák ponořený v mělké vodě; zamrzlá louže pití vypne právě u ní.
 *  - kos: obrácení listu (zobák u okraje listu, list odletí stranou, prohlédne odkryté místo a zobne),
 *    trhání bobulí (dosažitelná strana, konkrétní plod zmizí).
 *  - námluvy holubů na jaře: samec nafoukne krk, ukloní se a obchází partnerku; ta může odejít.
 */
import type { Camera } from '../scene/camera';
import { toScreen, toWorld } from '../scene/camera';
import { hashNoise } from '../math/rng';
import { pointInPolygon } from '../math/geom';
import type { BirdPose } from '../render/birdRender';
import {
  SPEC, rnd, ss, reserve, release, freePerchSlot, perchSpot, perchW, groundPoint, pickPerch, startFlight, escapeOff, seasonOf,
  type Bird, type BirdsState, type BirdHost, type W3, type BirdNest, type BirdWater, type SpeciesId,
} from './birds';

const NEST_OK: Record<SpeciesId, BirdNest['kind'][]> = { sparrow: ['crevice', 'cavity', 'box'], great_tit: ['cavity', 'box'], blackbird: ['bush'], pigeon: ['ledge'], swift: ['roofhole'] };
const WINTER = (m: number) => seasonOf(m) === 'winter';
export const waterFrozen = (w: BirdWater, month: number) => w.frozen ?? WINTER(month);
const dist = (a: { X: number; Z: number }, b: { X: number; Z: number }) => Math.hypot(a.X - b.X, a.Z - b.Z);
const nestW = (h: BirdHost, cam: Camera, n: BirdNest): W3 => perchW(cam, h.project, n);
const waterW = (cam: Camera, w: BirdWater) => { const G = toWorld(cam, { x: w.x, y: w.y }); return { X: G.X, Z: G.Z, H: 0 }; };

/** fáze hnízdění pro relaci (deterministicky podle měsíce a seedu) */
function nestPhase(h: BirdHost): 'off' | 'material' | 'feeding' | 'fledged' {
  const cfg = h.project.birds!, m = cfg.month ?? 12;
  if (cfg.nesting && cfg.nesting !== 'auto') return cfg.nesting;
  if (m === 3 || m === 4) return 'material';
  if (m === 5) return hashNoise(h.project.seed, 14001) < 0.5 ? 'material' : 'feeding';
  if (m === 6) return hashNoise(h.project.seed, 14002) < 0.5 ? 'feeding' : 'fledged';
  if (m === 7) return 'fledged';
  return 'off';
}
const free = (b: Bird) => !b.task && !b.juv && !b.load && (b.mode === 'ground' || b.mode === 'perch') && !b.at?.startsWith('feeder:') && !b.at?.startsWith('nest:');

/** příprava stavu (bobule, listy) a plánování hnízdních cest */
export function stepNesting(h: BirdHost, st: BirdsState, cam: Camera, t: number) {
  const p = h.project, cfg = p.birds!;
  if (!st.fruit) { st.fruit = {}; for (const q of cfg.perches) if (q.fruit) st.fruit[q.id] = Math.round(q.fruit * 6); }
  if (!st.leaves) {
    st.leaves = []; let id = 1;
    for (const g of cfg.grounds) if (g.surface === 'leaves') {
      const xs = g.poly.map((q) => q.x), ys = g.poly.map((q) => q.y);
      for (let i = 0, k = 0; i < 14 && k < 80; k++) {
        const x = Math.min(...xs) + hashNoise(p.seed, 14100 + k, 1) * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + hashNoise(p.seed, 14100 + k, 2) * (Math.max(...ys) - Math.min(...ys));
        if (!pointInPolygon({ x, y }, g.poly)) continue;
        const G = toWorld(cam, { x, y }); st.leaves.push({ id: id++, X: G.X, Z: G.Z, rot: hashNoise(p.seed, 14100 + k, 3) * 6.28 }); i++;
      }
    }
  }
  const N = (st.nest ??= { phase: nestPhase(h), next: t + 20 + 20 * hashNoise(p.seed, 14010) });
  if (N.phase === 'off' || t < N.next || !(cfg.nests?.length)) return;
  N.next = t + 30 + 45 * hashNoise(p.seed, 14011, Math.floor(t));
  if (cfg.daytime === 'night') return;
  // vyvedené mládě: jednou za relaci u druhu s hnízdem (kos v keři, vrabec, koňadra)
  if (N.phase === 'fledged' && !N.juvDone) {
    for (const n of cfg.nests ?? []) {
      if (!['blackbird', 'sparrow', 'great_tit'].includes(n.sp)) continue;
      const par = st.birds.find((b) => b.sp === n.sp && free(b)); if (!par) continue;
      // místo pro mládě: kryt (keř / větev) blízko rodiče
      const pk = pickPerch(h, st, par, (q) => (q.kind === 'hedge' || q.kind === 'branch' ? 3 : 0.2)); if (!pk) continue;
      const w = perchSpot(cam, p, pk.q, pk.key);
      const juv: Bird = { ...structuredClone(par), id: st.nextId++, juv: true, parent: par.id, mode: 'perch', act: 'rest', t0: t, until: t + 3, X: w.X, Z: w.Z, H: w.H, at: pk.q.id, held: undefined, task: null, load: null, n: 0, stay: t + 600, g: par.g, react: undefined, fl: undefined, step: undefined };
      reserve(st, pk.key, juv); st.birds.push(juv); N.juvDone = true;
      par.task = { k: 'feedJuv', juv: juv.id };
      par.stay = Math.max(par.stay, t + 420); // rodič s mládětem zůstane déle
      h.log(`${n.sp === 'blackbird' ? 'Kos' : n.sp === 'sparrow' ? 'Vrabec' : 'Koňadra'} krmí vyvedené mládě.`);
      return;
    }
  }
  if (N.phase === 'fledged') { // rodič znovu sbírá potravu pro mládě
    const juv = st.birds.find((b) => b.juv); const par = juv ? st.birds.find((b) => b.id === juv.parent) : undefined;
    if (juv && par && !par.task && free(par)) par.task = { k: 'feedJuv', juv: juv.id };
    return;
  }
  // stavba / krmení: pták druhu s hnízdem dostane úlohu (pro hnízdo právě jedné páry)
  const ns = (cfg.nests ?? []).filter((n) => n.sp !== 'swift');
  for (let i = 0; i < ns.length; i++) {
    const n = ns[(i + Math.floor(t)) % ns.length], b = st.birds.find((x) => x.sp === n.sp && free(x));
    if (!b || !NEST_OK[n.sp].includes(n.kind)) continue;
    b.task = { k: 'nest', nest: n.id, phase: N.phase === 'feeding' ? 'feeding' : 'material' };
    return;
  }
}

/** sběr nákladu: stéblo (stavba) – vždy; hmyz (krmení) – jen někdy úspěšné zobnutí (na sněhu vzácně) */
function collect(h: BirdHost, b: Bird, t: number, kind: 'straw' | 'insect', snow: boolean): boolean {
  const ok = kind === 'straw' ? rnd(h.project, b) < 0.6 : rnd(h.project, b) < (snow ? 0.12 : 0.35);
  if (ok) { b.load = kind; b.act = 'look'; b.t0 = t; b.until = t + 0.5; }
  else { b.act = kind === 'straw' ? 'gather' : 'peck'; b.t0 = t; b.until = t + 0.45; }
  return ok;
}
function goNest(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number, nestId: string) {
  const n = h.project.birds!.nests?.find((x) => x.id === nestId); if (!n) { b.task = null; b.load = null; return; }
  const key = `n:${n.id}`; if (st.resv[key] && st.resv[key] !== b.id) { b.act = 'look'; b.until = t + 1.5; return; } // druhý z páru je uvnitř – počká
  release(st, b); b.at = undefined; reserve(st, key, b); b.tgt = { k: 'nest', id: n.id }; startFlight(h, b, nestW(h, cam, n), t);
}
function goJuv(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number, juv: Bird) {
  release(st, b); b.at = undefined; b.tgt = { k: 'juv', id: juv.id };
  startFlight(h, b, { X: juv.X + 0.13 * (juv.dir || 1), Z: juv.Z, H: juv.H }, t);
}

/** zem: úlohy a jejich spouštěče; true = akce zahájena */
export function lifeGround(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number): boolean {
  const p = h.project, cfg = p.birds!, m = cfg.month ?? 12, tk = b.task;
  const here = toScreen(cam, { X: b.X, Z: b.Z }), area = cfg.grounds.find((g) => pointInPolygon(here, g.poly)), snow = area?.surface === 'snow';
  const stepTo = (P: { X: number; Z: number }, speed: number) => {
    const dx = P.X - b.X, dz = P.Z - b.Z, d = Math.hypot(dx, dz) || 1, L = Math.min(d, b.sp === 'pigeon' ? 0.4 : 0.09);
    const hop = b.sp !== 'pigeon';
    b.act = hop ? 'hop' : 'walk'; b.step = { a: { X: b.X, Z: b.Z, H: 0 }, b: { X: b.X + (dx / d) * L, Z: b.Z + (dz / d) * L, H: 0 }, t0: t, T: hop ? 0.12 : L / speed, hop }; b.until = t;
  };
  if (tk?.k === 'drink') {
    const w = cfg.waters?.find((x) => x.id === tk.water);
    if (!w || waterFrozen(w, m)) { b.task = null; return false; }
    const W = waterW(cam, w), edge = { X: W.X + (b.X - W.X) * 0, Z: W.Z }, R = (w.r ?? 0.35) * 0.9, d = dist(b, W);
    if (d > R + 0.05) { const k = (d - R) / d; stepTo({ X: b.X + (W.X - b.X) * k, Z: b.Z + (W.Z - b.Z) * k }, 0.4); return true; }
    void edge;
    if (b.act !== 'drink') { b.act = 'drink'; b.t0 = t; b.until = t + 2.4 + 1.6 * rnd(p, b); return true; }
    b.task = null; b.act = 'look'; b.t0 = t; b.until = t + 1; return true;
  }
  if (tk?.k === 'leaf') {
    const L = st.leaves?.find((x) => x.id === tk.leaf); if (!L) { b.task = null; return false; }
    const d = dist(b, L);
    if (d > 0.13 && b.act !== 'flip') { stepTo(L, 0.6); return true; }
    if (b.act !== 'flip' && b.act !== 'flipLook') { b.act = 'flip'; b.t0 = t; b.until = t + 0.5; b.dir = toScreen(cam, L).x >= here.x ? 1 : -1;
      // odhoz listu stranou (kontakt zobáku s okrajem listu)
      const side = (rnd(p, b) < 0.5 ? -1 : 1); L.fX = L.X; L.fZ = L.Z; L.t0 = t + 0.18; L.X += side * 0.05 + b.dir * 0.12; L.Z += side * 0.14; L.rot += side * 1.6;
      return true; }
    if (b.act === 'flip') { b.act = 'flipLook'; b.t0 = t; b.until = t + 1.1; b.head = 0.5; return true; }
    b.task = null; b.act = 'peck'; b.pecks = 2; b.t0 = t; b.until = t + 0.3; return true;
  }
  if (tk?.k === 'court') {
    const mate = st.birds.find((x) => x.id === tk.mate);
    if (!mate || mate.mode !== 'ground' || t > tk.until) { b.task = null; b.act = 'look'; b.t0 = t; b.until = t + 1; return true; }
    // samec: úklon s nafouknutým krkem, pak pár kroků kolem partnerky
    if (b.act !== 'bow' || rnd(p, b) < 0.4) { b.act = 'bow'; b.t0 = t; b.until = t + 1.1; b.dir = toScreen(cam, mate).x >= here.x ? 1 : -1; return true; }
    const a = Math.atan2(b.Z - mate.Z, b.X - mate.X) + 0.7, P = { X: mate.X + Math.cos(a) * 0.38, Z: mate.Z + Math.sin(a) * 0.38 };
    stepTo(P, 0.35); b.act = 'courtWalk'; return true;
  }
  if (tk?.k === 'nest' || tk?.k === 'feedJuv') {
    if (b.load) {
      if (tk.k === 'nest') goNest(h, st, cam, b, t, tk.nest);
      else { const j = st.birds.find((x) => x.id === tk.juv); if (j && j.mode !== 'off') goJuv(h, st, cam, b, t, j); else { b.task = null; b.load = null; } }
      return true;
    }
    collect(h, b, t, tk.k === 'nest' && tk.phase === 'material' ? 'straw' : 'insect', snow);
    return true;
  }
  // ----- spouštěče
  const r = rnd(p, b);
  if (b.sp !== 'swift' && r < 0.07) {
    const w = (cfg.waters ?? []).find((x) => !waterFrozen(x, m) && dist(b, waterW(cam, x)) < 6);
    if (w) { b.task = { k: 'drink', water: w.id }; return lifeGround(h, st, cam, b, t); }
  }
  if (b.sp === 'blackbird' && area?.surface === 'leaves' && r < 0.3) {
    const L = (st.leaves ?? []).filter((x) => dist(b, x) < 2.2 && (x.t0 === undefined || t - x.t0 > 20)).sort((x, y) => dist(b, x) - dist(b, y))[0];
    if (L) { b.task = { k: 'leaf', leaf: L.id }; return lifeGround(h, st, cam, b, t); }
  }
  if (b.sp === 'pigeon' && m >= 3 && m <= 6 && r > 0.93 && (cfg.daytime ?? 'day') !== 'night') {
    const mate = st.birds.find((x) => x !== b && x.sp === 'pigeon' && x.mode === 'ground' && !x.task && dist(b, x) < 3 && dist(b, x) > 0.25);
    if (mate) {
      b.task = { k: 'court', mate: mate.id, until: t + 6 + 4 * rnd(p, b) };
      // partnerka: chvíli se dívá, někdy odejde
      mate.act = 'look'; mate.t0 = t; mate.until = t + 2 + 2 * rnd(p, mate); mate.head = 0.3;
      if (rnd(p, mate) < 0.4) { const dx = mate.X - b.X, dz = mate.Z - b.Z, d = Math.hypot(dx, dz) || 1; mate.step = { a: { X: mate.X, Z: mate.Z, H: 0 }, b: { X: mate.X + (dx / d) * 0.6, Z: mate.Z + (dz / d) * 0.6, H: 0 }, t0: t + 1.5, T: 1.6, hop: false }; mate.act = 'walk'; }
      h.log('Holubí námluvy: samec se uklání a obchází partnerku.');
      return lifeGround(h, st, cam, b, t);
    }
  }
  return false;
}

/** posed: hnízdo, mládě, bobule, čimčarání; true = akce probíhá / zahájena */
export function lifePerch(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number): boolean {
  const p = h.project, cfg = p.birds!, m = cfg.month ?? 12, tk = b.task;
  // v hnízdě: zalezení (průhlednost), pobyt uvnitř, vylezení a odlet; náklad se odevzdá uvnitř
  if (b.at?.startsWith('nest:')) {
    const n = cfg.nests?.find((x) => 'nest:' + x.id === b.at), hole = n && n.kind !== 'bush' && n.kind !== 'ledge';
    if (!n) { b.inside = 0; release(st, b); escapeOff(h, st, cam, b, t); return true; }
    if (t < b.until) { const el = t - b.t0; if (b.act === 'nestIn' && hole) b.inside = Math.min(1, el / 0.45); if (b.act === 'nestOut' && hole) b.inside = Math.max(0, 1 - el / 0.45); return true; }
    if (b.act === 'nestIn') { b.load = null; b.act = 'inNest'; b.t0 = t; b.until = t + 2.5 + 4 * rnd(p, b); if (hole) b.inside = 1; return true; }
    if (b.act === 'inNest') { b.act = 'nestOut'; b.t0 = t; b.until = t + 0.5; return true; }
    b.inside = 0; b.task = null; release(st, b); b.at = undefined;
    const pk = pickPerch(h, st, b, (q) => (q.kind === 'hedge' || q.kind === 'branch' ? 2 : 1));
    if (pk) { reserve(st, pk.key, b); b.tgt = { k: 'perch', id: pk.q.id }; startFlight(h, b, perchSpot(cam, p, pk.q, pk.key), t); } else escapeOff(h, st, cam, b, t);
    return true;
  }
  // mládě: žebrá, když se blíží rodič s potravou; po odletu rodiče ze scény odletí s ním
  if (b.juv) {
    const par = st.birds.find((x) => x.id === b.parent);
    if (!par || par.mode === 'off') { release(st, b); escapeOff(h, st, cam, b, t); b.juv = true; return true; }
    const near = par.load && dist(par, b) < 2.8;
    if (near && b.act !== 'beg') { b.act = 'beg'; b.t0 = t; b.until = t + 30; return true; }
    if (!near && b.act === 'beg' && !(par.at === 'juv:' + b.id)) { b.act = 'rest'; b.t0 = t; b.until = t + 2; return true; }
    if (t >= b.until && b.act !== 'beg') { b.act = rnd(p, b) < 0.8 ? 'rest' : 'preen'; b.t0 = t; b.until = t + 2 + 3 * rnd(p, b); }
    b.stay = t + 600; // odchází jen s rodičem
    return true;
  }
  // rodič u mláděte: krmení zobák do zobáku
  if (b.at?.startsWith('juv:')) {
    if (t < b.until) return true;
    if (b.act === 'feedJuv') { b.load = null; b.act = 'look'; b.t0 = t; b.until = t + 0.8; const j = st.birds.find((x) => 'juv:' + x.id === b.at); if (j) { j.act = 'rest'; j.t0 = t; j.until = t + 3; } return true; }
    b.at = undefined; b.task = null; b.mode = 'perch';
    const pk = pickPerch(h, st, b); if (pk) { reserve(st, pk.key, b); b.tgt = { k: 'perch', id: pk.q.id }; startFlight(h, b, perchSpot(cam, p, pk.q, pk.key), t); } else escapeOff(h, st, cam, b, t);
    return true;
  }
  if (t < b.until) return false;
  // bobule: kos trhá plod z dosažitelné strany; konkrétní plod zmizí, pak polkne
  if (tk?.k === 'berry') {
    if (b.at !== tk.perch) { b.task = null; return false; }
    if (b.act === 'pluck') { if ((st.fruit?.[tk.perch] ?? 0) > 0) { st.fruit![tk.perch]--; b.load = 'berry'; } b.act = 'swallow'; b.t0 = t; b.until = t + 0.7; return true; }
    if (b.act === 'swallow') { b.load = null; if ((st.fruit?.[tk.perch] ?? 0) > 0 && rnd(p, b) < 0.5) { b.act = 'pluck'; b.t0 = t; b.until = t + 0.45; return true; } b.task = null; b.act = 'rest'; b.t0 = t; b.until = t + 2; return true; }
    b.act = 'pluck'; b.t0 = t; b.until = t + 0.45; return true;
  }
  // čimčarání u otvoru (vrabec na jaře)
  if (tk?.k === 'chirp') { if (b.act === 'chirp') { b.task = null; return false; } b.act = 'chirp'; b.t0 = t; b.until = t + 4 + 3 * rnd(p, b); return true; }
  // hnízdní úloha na posedu: koňadra sbírá hmyz na větvi (i zespodu), vrabec stébla v keři; s nákladem do hnízda / k mláděti
  if (tk?.k === 'nest' || tk?.k === 'feedJuv') {
    if (b.load) {
      if (tk.k === 'nest') goNest(h, st, cam, b, t, tk.nest);
      else { const j = st.birds.find((x) => x.id === tk.juv); if (j && j.mode !== 'off') goJuv(h, st, cam, b, t, j); else { b.task = null; b.load = null; } }
      return true;
    }
    const q = cfg.perches.find((x) => x.id === b.at), material = tk.k === 'nest' && tk.phase === 'material';
    if (q && (q.kind === 'branch' || q.kind === 'hedge') && (b.sp === 'great_tit' || (material && q.kind === 'hedge'))) {
      if (!collect(h, b, t, material ? 'straw' : 'insect', false)) { b.act = b.sp === 'great_tit' ? 'glean' : 'gather'; b.t0 = t; b.until = t + 0.55; }
      return true;
    }
    // jinak sestup na zem pro potravu / stébla
    const g = cfg.grounds.find((x) => SPEC[b.sp].surfaces.includes(x.surface));
    if (g) { const to = groundPoint(h, cam, g, b); if (to) { release(st, b); b.at = undefined; b.tgt = { k: 'ground', X: to.X, Z: to.Z, area: g.id }; startFlight(h, b, to, t); return true; } }
    // koňadra bez větve v dosahu: k větvi
    const pk = pickPerch(h, st, b, (x) => (x.kind === 'branch' ? 3 : x.kind === 'hedge' ? 1.5 : 0.1));
    if (pk && pk.q.id !== b.at) { release(st, b); b.at = undefined; reserve(st, pk.key, b); b.tgt = { k: 'perch', id: pk.q.id }; startFlight(h, b, perchSpot(cam, p, pk.q, pk.key), t); return true; }
    b.task = null; return false;
  }
  // ----- spouštěče na posedu
  const r = rnd(p, b);
  if (b.sp === 'blackbird' && r < (WINTER(m) || seasonOf(m) === 'autumn' ? 0.18 : 0.06)) {
    const fr = cfg.perches.filter((q) => (st.fruit?.[q.id] ?? 0) > 0 && freePerchSlot(st, q));
    if (fr.length) {
      const q = fr.sort((x, y) => dist(b, perchW(cam, p, x)) - dist(b, perchW(cam, p, y)))[0], key = freePerchSlot(st, q)!;
      release(st, b); b.at = undefined; reserve(st, key, b); b.task = { k: 'berry', perch: q.id }; b.tgt = { k: 'perch', id: q.id }; startFlight(h, b, perchSpot(cam, p, q, key), t);
      return true;
    }
  }
  if (b.sp === 'sparrow' && m >= 3 && m <= 5 && (cfg.daytime ?? 'day') !== 'night' && r < 0.1) {
    const n = (cfg.nests ?? []).find((x) => x.sp === 'sparrow' && !st.resv[`n:${x.id}`]);
    if (n) { release(st, b); b.at = undefined; reserve(st, `n:${n.id}`, b); b.task = { k: 'chirp', nest: n.id }; b.tgt = { k: 'nest', id: n.id }; startFlight(h, b, nestW(h, cam, n), t); return true; }
  }
  return false;
}

/** přistání u hnízda / mláděte */
export function landLife(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number) {
  const p = h.project, tg = b.tgt!;
  if (tg.k === 'nest') {
    const n = p.birds!.nests?.find((x) => x.id === tg.id); if (!n) { release(st, b); escapeOff(h, st, cam, b, t); return; }
    const w = nestW(h, cam, n); b.X = w.X; b.Z = w.Z; b.H = w.H; b.mode = 'perch'; b.at = 'nest:' + n.id;
    if (b.task?.k === 'chirp') { b.act = 'chirp'; b.t0 = t; b.until = t + 4 + 3 * rnd(p, b); b.at = undefined; b.task = null; release(st, b); b.held = undefined; return; }
    b.act = 'nestIn'; b.t0 = t; b.until = t + 0.6; return;
  }
  if (tg.k === 'juv') {
    const j = st.birds.find((x) => x.id === tg.id); if (!j || j.mode === 'off') { b.task = null; b.load = null; escapeOff(h, st, cam, b, t); return; }
    // pták zůstane, kam doletěl (žádný skok); natočí se k mláděti a mládě k němu
    const sx = toScreen(cam, { X: b.X, Z: b.Z }).x, jx = toScreen(cam, { X: j.X, Z: j.Z }).x; b.dir = jx >= sx ? 1 : -1; j.dir = -b.dir;
    b.mode = j.mode === 'ground' ? 'ground' : 'perch'; b.at = 'juv:' + j.id; b.act = 'feedJuv'; b.t0 = t; b.until = t + 0.7;
    if (b.mode === 'ground') { b.mode = 'perch'; } // krátké krmení řídí posed
  }
}

/** rorýs: vlet do označeného otvoru pod střechou (léto) – oblouk k otvoru a zmizení v něm */
export function lifeSky(h: BirdHost, st: BirdsState, b: Bird, t: number, dt: number, tick: boolean): boolean {
  const p = h.project, cfg = p.birds!, m = cfg.month ?? 12;
  if (!b.task && tick && m >= 5 && m <= 7 && t < b.until && rnd(p, b) < 0.012 && !st.birds.some((x) => x.task?.k === 'hole')) {
    const n = (cfg.nests ?? []).find((x) => x.sp === 'swift' && x.kind === 'roofhole'); if (n) b.task = { k: 'hole', nest: n.id };
  }
  const tk = b.task; if (tk?.k !== 'hole') return false;
  const n = cfg.nests?.find((x) => x.id === tk.nest); if (!n) { b.task = null; return false; }
  const dx = n.x - b.sx!, dy = n.y - b.sy!, d = Math.hypot(dx, dy), want = Math.atan2(dy / 0.6, dx);
  let da = want - b.sa!; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  b.sw = Math.max(-3, Math.min(3, da * 4)); b.sa! += b.sw * dt;
  const v = Math.min(b.sv!, 60 + d * 2.5);
  b.sx! += Math.cos(b.sa!) * v * dt; b.sy! += Math.sin(b.sa!) * v * dt * 0.6; b.dir = Math.cos(b.sa!) >= 0 ? 1 : -1; b.turn = b.dir;
  if (d < 6) { b.mode = 'off'; h.log('Rorýs vlétl do otvoru pod střechou.'); }
  return true;
}

/** doplnění pózy o nové akce, náklad a mládě */
export function lifePose(b: Bird, t: number, P: BirdPose): BirdPose {
  const el = t - b.t0, out: BirdPose = { ...P, load: b.load, juv: b.juv };
  switch (b.act) {
    case 'drink': { const k = Math.min(1, el / 0.3); out.pitch = 0.8 * k; out.headRot = 0.55 * k; out.headDy = 2 * k + 0.8 * Math.sin(el * 7) * k; out.tailRot = -0.25 * k; break; } // zobák ponořený, sací pohyby
    case 'gather': case 'glean': { const k = Math.sin(Math.PI * Math.min(1, el / 0.3)); out.pitch = 0.6 * k; out.headRot = 0.4 * k; if (b.act === 'glean' && b.sp === 'great_tit') out.hang = 1.6 * Math.sin(Math.PI * Math.min(1, el / 0.55)); out.legs = b.mode === 'perch' ? 'perch' : 'stand'; break; }
    case 'flip': { const k = Math.min(1, el / 0.18), fl = el > 0.18 ? Math.sin(Math.PI * Math.min(1, (el - 0.18) / 0.25)) : 0; out.pitch = 0.7 * k - 0.2 * fl; out.headRot = 0.4 * k - 0.9 * fl; out.tailRot = -0.3 * k; break; }
    case 'flipLook': { out.headRot = 0.55 + 0.05 * Math.sin(el * 4); out.pitch = 0.22; break; } // hlava nakloněná k odkrytému místu
    case 'bow': { const k = Math.sin(Math.PI * Math.min(1, el / 1.1)); out.fluff = 1.6; out.pitch = 0.55 * k; out.headRot = 0.5 * k; out.tailSpread = 0.7 * k; out.tailRot = -0.35 * k; break; } // nafouknutý krk, úklon, vlečený ocas
    case 'courtWalk': { out.fluff = 1.3; out.tailSpread = 0.4; break; }
    case 'pluck': { const k = Math.sin(Math.PI * Math.min(1, el / 0.45)); out.pitch = -0.35 * k; out.headRot = -0.5 * k; out.headDx = 6 * k; out.legs = 'perch'; break; } // natažení k plodu
    case 'swallow': { out.headRot = -0.6 * Math.sin(Math.PI * Math.min(1, el / 0.7)); out.legs = 'perch'; break; }
    case 'chirp': { out.beak = 0.4 + 0.6 * Math.abs(Math.sin(el * 17)); out.headRot = -0.2 + 0.15 * Math.sin(el * 3); out.tailRot = 0.08 * Math.sin(el * 9); out.wingOpen = 0.15 * Math.abs(Math.sin(el * 5)); out.legs = 'perch'; break; }
    case 'beg': { out.crouch = 0.4; out.beak = 0.6 + 0.4 * Math.abs(Math.sin(el * 14)); out.wingOpen = 0.5 + 0.4 * Math.sin(el * 26); out.headRot = -0.5; out.fluff = 1; out.legs = 'perch'; break; } // žebrání
    case 'feedJuv': { const k = Math.sin(Math.PI * Math.min(1, el / 0.7)); out.pitch = 0.35 * k; out.headRot = 0.25 * k; out.legs = 'perch'; break; }
    case 'nestIn': case 'nestOut': case 'inNest': out.legs = 'perch'; break;
  }
  if (b.juv && b.act !== 'beg') { out.fluff = Math.max(out.fluff, 0.9); }
  return out;
}

/** pomocné pro kreslení a testy */
export const birdAlpha = (b: Bird) => 1 - 0.92 * (b.inside ?? 0);
export function waterScreen(cam: Camera, w: BirdWater) { return waterW(cam, w); }
export { NEST_OK };

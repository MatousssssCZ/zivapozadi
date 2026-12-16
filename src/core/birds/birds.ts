/**
 * Ptáci českého města (balíček grafika/ptaci): holub, vrabec, kos, sýkora koňadra, rorýs.
 *
 * Prostor: scéna popisuje místa značkami – posedy (parapet, římsa, střecha, větev, keř, plot, lampa;
 * bod v obraze + y země pod ním = hloubka; kapacita; krytý), plochy země (polygon + podklad + potrava),
 * obloha (polygon pro rorýse) a krmítka (domek, zásobník, košík; zásoba, sloty). Pták žije ve světových
 * metrech (X, Z na zemi, H výška); obraz = bod země − H × px/m (stejné měřítko jako postavy).
 *
 * Rozhodování v taktu 4 Hz (pohyb 60 Hz), deterministicky ze seedu: při stejném nastavení a seedu se
 * přehraje tentýž záběr. Každý jedinec: druh, varianta, akce, cíl, rezervace posedu / slotu, ostražitost,
 * čas posledního vyrušení, skupina a vlastní fáze animace. Akce se vybírají při dokončení fráze, přerušují
 * se jen hrozbou nebo ztrátou cíle.
 *
 * Zemní pták: klid → rozhlédnutí → přesun (holub chůze s kýváním hlavy, vrabec poskoky, kos skoky / krátký
 * běh a pauza s nakloněnou hlavou) → zobání → klid; péče o peří. Hrozba (člověk mířící k ptákovi, běžící
 * dítě, pes na stejném chodníku, kočka, vozidlo blízko) → ostražitost → ústup pár kroky nebo vzlet do krytu /
 * na posed / pryč; sousedé v dohledu reagují s vlastní prodlevou 0,08–0,45 s. Návrat až po zklidnění
 * (delší prodleva než odlet). Let: vzlet (přikrčení, odraz), oblouk s mávnutím, přistání (zpomalení, zvednutý
 * trup, rozevřený ocas, vysunuté nohy, kontakt, složení křídel). Rorýs: průlety v obloucích po obloze.
 * Krmítko: rezervace slotu, přílet, rozhlédnutí, zobnutí = jedna porce (právě jednou), koňadra odnese
 * semeno na větev a rozklove ho; spadlé semeno ze domku zpřístupní zem pod krmítkem.
 */
import type { Vec2 } from '../math/vec';
import type { ProjectFile } from '../model/types';
import { cameraFor, toScreen, toWorld, Q, type Camera } from '../scene/camera';
import { depthScaleAt } from '../scene/geometry';
import { hashNoise } from '../math/rng';
import { pointInPolygon } from '../math/geom';
import { SPECIES_DATA, FEEDER_DATA } from './birdModels';
import { lifeGround, lifePerch, lifeSky, landLife, stepNesting, lifePose } from './birdLife';

export type SpeciesId = 'pigeon' | 'sparrow' | 'blackbird' | 'great_tit' | 'swift';
export const SPECIES: SpeciesId[] = ['pigeon', 'sparrow', 'blackbird', 'great_tit', 'swift'];
export const SPECIES_LABEL: Record<SpeciesId, string> = { pigeon: 'Holub městský', sparrow: 'Vrabec domácí', blackbird: 'Kos černý', great_tit: 'Sýkora koňadra', swift: 'Rorýs obecný' };
export type PerchKind = 'ledge' | 'roof' | 'branch' | 'hedge' | 'fence' | 'lamp';
export interface BirdPerch { id: string; x: number; y: number; /** y země pod posedem (hloubka) */ gy: number; kind: PerchKind; cap?: number; /** krytý (pod převisem) */ covered?: boolean; /** plody (bobule) */ fruit?: number }
export interface BirdGround { id: string; poly: Vec2[]; surface: 'paving' | 'lawn' | 'soil' | 'snow' | 'leaves'; food?: number }
export interface BirdFeeder { id: string; type: 'domek' | 'tubus' | 'kosik'; x: number; y: number; gy: number; fill?: number; food?: 'mix' | 'sunflower' | 'suet'; /** plocha pro spadlá semena */ seedArea?: string }
export interface BirdsConfig {
  enabled?: boolean; /** celková hustota (0–2) */ density?: number; /** nejvíc jedinců naráz */ max?: number;
  /** relativní zastoupení druhů 0–100 (0 = vyřazen) */ species?: Partial<Record<SpeciesId, number>>;
  /** násobek velikosti skupin */ groupSize?: number; /** násobek četnosti průletů / příletů */ flyby?: number;
  /** zvětšení ptáků při kreslení (čitelnost na videu; výchozí 1,6 – 1 = skutečná velikost) */ size?: number;
  /** přednost místům blízko kamery (0 = rovnoměrně, výchozí 1) a nízké průlety popředím (násobek četnosti, výchozí 1, 0 = vypnuto) */ near?: number; nearPass?: number;
  month?: number; daytime?: 'dawn' | 'day' | 'dusk' | 'night';
  perches: BirdPerch[]; grounds: BirdGround[]; sky?: Vec2[]; feeders?: BirdFeeder[];
  /** mělká voda (louže, okraj kašny): bod na zemi; zamrzlá = bez pití (chybí = zamrzlá v zimních měsících) */ waters?: BirdWater[];
  /** hnízdní místa: bod v obraze + y země, druh ptáka a typ (škvíra, dutina, budka, keř, římsa, otvor pod střechou) */ nests?: BirdNest[];
  /** hnízdní fáze na celou relaci: auto (podle měsíce), vypnuto, stavba, krmení, vyvedená mláďata */ nesting?: 'auto' | 'off' | 'material' | 'feeding' | 'fledged';
  /** počasí pro ptáky: jasno, slabý déšť (kos na vlhké půdě), silný déšť, nárazový vítr (víc pod krytem) */ weather?: 'clear' | 'drizzle' | 'rain' | 'wind';
}
export interface BirdWater { id: string; x: number; y: number; /** poloměr (m) */ r?: number; frozen?: boolean }
export type NestKind = 'crevice' | 'cavity' | 'box' | 'bush' | 'ledge' | 'roofhole';
export interface BirdNest { id: string; x: number; y: number; gy: number; sp: SpeciesId; kind: NestKind }

interface SpecDef { len: number; models: string[]; group: [number, number]; gait: string; fly: number; flapHz: number; flushP: number; flushDog: number; perches: PerchKind[]; surfaces: BirdGround['surface'][]; feeder: boolean; season: Record<string, number> }
const SDATA = Object.fromEntries((SPECIES_DATA as unknown as { id: SpeciesId; referenceLengthCm: number; models: string[]; groupSize: [number, number]; gait: string; seasonWeight: Record<string, number> }[]).map((s) => [s.id, s]));
const mdl = (s: SpeciesId) => (SDATA[s].models as string[]).map((m) => m.replace(/^models\//, '').replace(/\.svg$/, ''));
export const SPEC: Record<SpeciesId, SpecDef> = {
  pigeon: { len: 33, models: mdl('pigeon'), group: [2, 6], gait: 'walk', fly: 8, flapHz: 6.5, flushP: 1.3, flushDog: 4, perches: ['ledge', 'roof', 'lamp', 'fence'], surfaces: ['paving', 'snow', 'soil'], feeder: false, season: SDATA.pigeon.seasonWeight },
  sparrow: { len: 15, models: mdl('sparrow'), group: [3, 7], gait: 'hop', fly: 6, flapHz: 15, flushP: 2.2, flushDog: 4.5, perches: ['hedge', 'branch', 'ledge', 'fence'], surfaces: ['paving', 'snow', 'lawn', 'soil'], feeder: true, season: SDATA.sparrow.seasonWeight },
  blackbird: { len: 25, models: mdl('blackbird'), group: [1, 2], gait: 'hop_run', fly: 7, flapHz: 10, flushP: 3, flushDog: 6, perches: ['hedge', 'branch', 'roof', 'fence'], surfaces: ['lawn', 'soil', 'snow', 'leaves'], feeder: false, season: SDATA.blackbird.seasonWeight },
  great_tit: { len: 14, models: mdl('great_tit'), group: [1, 3], gait: 'hop_climb', fly: 5.5, flapHz: 16, flushP: 2.5, flushDog: 4, perches: ['branch', 'hedge'], surfaces: [], feeder: true, season: SDATA.great_tit.seasonWeight },
  swift: { len: 17, models: mdl('swift'), group: [2, 5], gait: 'aerial', fly: 14, flapHz: 9, flushP: 0, flushDog: 0, perches: [], surfaces: [], feeder: false, season: SDATA.swift.seasonWeight },
};
export const FEEDER_SIZE_M: Record<BirdFeeder['type'], number> = { domek: 0.7, tubus: 0.42, kosik: 0.32 }; // tácek domku ~45 cm, tubus ~11 cm průměr // výška modelu (m) od úchytu
type FeederType = { id: string; pivot: [number, number]; slots: { feet: [number, number]; beak: [number, number] }[]; hanging: boolean };
export const FEEDERS = Object.fromEntries((FEEDER_DATA as unknown as FeederType[]).map((f) => [f.id, f])) as Record<BirdFeeder['type'], FeederType>;

export type BirdMode = 'off' | 'ground' | 'perch' | 'fly' | 'sky';
export interface W3 { X: number; Z: number; H: number }
export interface Bird {
  id: number; sp: SpeciesId; m: string; g: number; mode: BirdMode; act: string; t0: number; until: number;
  X: number; Z: number; H: number; dir: number; turn: number;
  /** cíl: posed / slot krmítka / bod na zemi / odlet / hnízdo / mládě */ tgt?: { k: 'perch'; id: string } | { k: 'slot'; feeder: string; i: number } | { k: 'ground'; X: number; Z: number; area: string } | { k: 'off'; X: number; Z: number; H: number } | { k: 'nest'; id: string } | { k: 'juv'; id: number };
  /** let: Bézier ve světě */ fl?: { a: W3; c: W3; b: W3; t0: number; T: number };
  /** krok / skok po zemi */ step?: { a: W3; b: W3; t0: number; T: number; hop: boolean };
  /** obsazený posed / slot (klíč rezervace) */ held?: string; at?: string;
  alert: number; scared: number; calm: number; n: number; ph: number; flapPh: number; seed?: boolean; stay: number;
  pecks?: number; dist: number; headT: number; head: number;
  /** rorýs: obraz (px), rychlost (px/s), směr (rad), zatáčení (rad/s) */ sx?: number; sy?: number; sv?: number; sa?: number; sw?: number;
  /** reakce na vyrušení s prodlevou (čas) */ react?: number;
  /** náklad v zobáku */ load?: 'straw' | 'insect' | 'berry' | null;
  /** vyvedené mládě a jeho rodič; rodič krmící mládě */ juv?: boolean; parent?: number;
  /** probíhající úloha (birdLife.ts) */ task?: BirdTask | null;
  /** schovaný v hnízdním otvoru (0–1, kreslí se průhledněji) */ inside?: number;
  /** pohled v letu (odlet od kamery = zezadu) */ view?: 'side' | 'back';
}
export type BirdTask =
  | { k: 'nest'; nest: string; phase: 'material' | 'feeding' }
  | { k: 'feedJuv'; juv: number }
  | { k: 'court'; mate: number; until: number }
  | { k: 'drink'; water: string }
  | { k: 'berry'; perch: string }
  | { k: 'leaf'; leaf: number }
  | { k: 'chirp'; nest: string }
  | { k: 'hole'; nest: string };
export interface FeederState { fill: number; swing: number; swingV: number }
export interface BirdsState { birds: Bird[]; nextId: number; nextGroup: number; spawnT: number; skyT: number; /** další nízký průlet popředím */ passT?: number; resv: Record<string, number>; feeders: Record<string, FeederState>; seeds: Record<string, number>; log: string[];
  /** zbylé bobule na posedech s plody */ fruit?: Record<string, number>;
  /** listy na zemi (svět; t0/od/do = právě odhozený list) */ leaves?: { id: number; X: number; Z: number; rot: number; t0?: number; fX?: number; fZ?: number }[];
  /** hnízdění v relaci: fáze a čas další cesty */ nest?: { phase: 'off' | 'material' | 'feeding' | 'fledged'; next: number; juvDone?: boolean } }

export interface BirdHost {
  project: ProjectFile; time(): number; dt: number;
  /** pohybující se aktéři (svět, m): lidé, děti, psi, kočky, vozidla */ actors(): { X: number; Z: number; vX: number; vZ: number; kind: 'person' | 'child' | 'dog' | 'cat' | 'vehicle' }[];
  log(m: string): void;
  /** dosažené místo sněhu je odklizené (lopatou) */ cleared?(X: number, Z: number): boolean;
  /** drobky od krmícího člověka na lavičce (svět, m; r = poloměr rozhozu) – holubi a vrabci se slétnou */ crumbs?(): { X: number; Z: number; r: number }[];
}
/** bod mezi drobky (nebo null, když nikdo nekrmí); druh: holub, vrabec, kos */
export function crumbPoint(h: BirdHost, b: { id: number; n: number; sp: SpeciesId }): W3 | null {
  if (b.sp !== 'pigeon' && b.sp !== 'sparrow' && b.sp !== 'blackbird') return null;
  const cs = h.crumbs?.() ?? []; if (!cs.length) return null;
  const c = cs[Math.floor(rnd(h.project, b) * cs.length)], a = rnd(h.project, b) * Math.PI * 2, d = Math.sqrt(rnd(h.project, b)) * c.r;
  return { X: c.X + Math.cos(a) * d, Z: c.Z + Math.sin(a) * d * 0.6, H: 0 };
}
/** je pták u drobků? */
const nearCrumbs = (h: BirdHost, b: { X: number; Z: number }) => (h.crumbs?.() ?? []).some((c) => Math.hypot(b.X - c.X, b.Z - c.Z) < c.r + 0.35);

// ------------------------------------------------------------------ pomocné
export const ss = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
export const rnd = (p: ProjectFile, b: { id: number; n: number }) => hashNoise(p.seed, 13000 + b.n++ * 7, b.id * 131 + 17);
export const ppmAt = (p: ProjectFile, gy: number) => depthScaleAt(p.scene.depth, gy) / Q;
/** obraz ptáka: bod mezi chodidly (x, y), y země, px/m */
export function birdScreen(cam: Camera, p: ProjectFile, b: { X: number; Z: number; H: number }) {
  const g = toScreen(cam, { X: b.X, Z: b.Z }), k = ppmAt(p, g.y);
  return { x: g.x, y: g.y - b.H * k, gy: g.y, ppm: k };
}
export function perchW(cam: Camera, p: ProjectFile, q: { x: number; y: number; gy: number }): W3 {
  const G = toWorld(cam, { x: q.x, y: q.gy }); return { X: G.X, Z: G.Z, H: Math.max(0, (q.gy - q.y) / ppmAt(p, q.gy)) };
}
/** sloty krmítka ve světě (chodidla a zobák) – s výkyvem závěsu */
export function feederSlots(cam: Camera, p: ProjectFile, f: BirdFeeder, swing = 0): { feet: W3; beak: Vec2; dir: number }[] {
  const T = FEEDERS[f.type], ppm = ppmAt(p, f.gy), upp = (160 * (T.hanging ? 1 : 154 / 160)) / (FEEDER_SIZE_M[f.type] * ppm); // jednotek modelu na px
  return T.slots.map((s) => {
    const rot = (q: [number, number]) => { const dx = (q[0] - T.pivot[0]) / upp, dy = (q[1] - T.pivot[1]) / upp, c = Math.cos(swing), sn = Math.sin(swing); return { x: f.x + dx * c - dy * sn, y: f.y + dx * sn + dy * c }; };
    const fe = rot(s.feet), be = rot(s.beak);
    return { feet: perchW(cam, p, { x: fe.x, y: fe.y, gy: f.gy }), beak: be, dir: Math.sign(be.x - fe.x) || 1 };
  });
}
export const feederUnitsPerPx = (p: ProjectFile, f: BirdFeeder) => { const T = FEEDERS[f.type]; return (160 * (T.hanging ? 1 : 154 / 160)) / (FEEDER_SIZE_M[f.type] * ppmAt(p, f.gy)); };

/** období podle měsíce (výchozí prosinec) */
export const seasonOf = (m: number) => (m <= 2 || m === 12 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn');
/** váha výskytu: rorýs podle měsíčního výskytu (přílet 22. 4.–7. 5., odlet 25. 7.–25. 8.), ostatní podle období */
export function speciesWeight(cfg: BirdsConfig, sp: SpeciesId): number {
  const m = cfg.month ?? 12;
  if (sp === 'swift') { const d = (m - 1) * 30.5 + 15; return d < 112 ? 0 : d < 127 ? (d - 112) / 15 : d < 206 ? 1 : d < 237 ? 1 - (d - 206) / 31 : 0; }
  return SPEC[sp].season[seasonOf(m)] ?? 1;
}
/** způsobilost druhu ve scéně (null = lze, jinak důvod) */
export function speciesBlocked(cfg: BirdsConfig, sp: SpeciesId): string | null {
  if (speciesWeight(cfg, sp) <= 0) return sp === 'swift' ? 'V tomto měsíci se rorýsi nevyskytují (konec dubna – srpen).' : 'V tomto období se nevyskytuje.';
  const S = SPEC[sp];
  if (sp === 'swift') return cfg.sky && cfg.sky.length >= 3 ? null : 'Scéna nemá označenou oblohu.';
  const perch = cfg.perches.some((q) => S.perches.includes(q.kind)), ground = cfg.grounds.some((g) => S.surfaces.includes(g.surface)), feed = S.feeder && (cfg.feeders?.length ?? 0) > 0;
  return perch || ground || feed ? null : 'Scéna nemá vhodné místo (posed, plochu země ani krmítko).';
}
const W_SP = (cfg: BirdsConfig, sp: SpeciesId) => Math.max(0, Math.min(100, cfg.species?.[sp] ?? 50)) * speciesWeight(cfg, sp) * (speciesBlocked(cfg, sp) ? 0 : 1);
/** cílový počet jedinců (hustota × denní doba × počasí) */
export function targetCount(p: ProjectFile, cfg: BirdsConfig): number {
  const k = cfg.daytime === 'night' ? 0.12 : cfg.daytime === 'dusk' ? 0.75 : cfg.daytime === 'dawn' ? 0.9 : 1;
  const wx = (p.scene.snowfall?.enabled ? 1 - Math.min(0.45, (p.scene.snowfall.density ?? 1) * 0.18) : 1) * (cfg.weather === 'rain' ? 0.7 : cfg.weather === 'wind' ? 0.85 : 1);
  return Math.round((cfg.max ?? 12) * Math.max(0, cfg.density ?? 1) * k * wx);
}

export function initBirds(p: ProjectFile): BirdsState {
  const cfg = p.birds!, feeders: Record<string, FeederState> = {};
  for (const f of cfg.feeders ?? []) feeders[f.id] = { fill: Math.max(0, Math.min(1, f.fill ?? 0.8)), swing: 0, swingV: 0 };
  return { birds: [], nextId: 1, nextGroup: 1, spawnT: 1.5 + 4 * hashNoise(p.seed, 13001), skyT: 6 + 20 * hashNoise(p.seed, 13002), resv: {}, feeders, seeds: {}, log: [] };
}

// ------------------------------------------------------------------ rezervace posedů a slotů
const perchKey = (id: string, i = 0) => `p:${id}:${i}`;
export function reserve(st: BirdsState, key: string, b: Bird) { if (st.resv[key] && st.resv[key] !== b.id) return false; st.resv[key] = b.id; b.held = key; return true; }
export function release(st: BirdsState, b: Bird) { if (b.held && st.resv[b.held] === b.id) delete st.resv[b.held]; b.held = undefined; }
export function freePerchSlot(st: BirdsState, q: BirdPerch): string | null { for (let i = 0; i < (q.cap ?? 1); i++) { const k = perchKey(q.id, i); if (!st.resv[k]) return k; } return null; }
/** poloha i-tého místa na posedu (kapacita > 1: vedle sebe po 0,22 m) */
export function perchSpot(cam: Camera, p: ProjectFile, q: BirdPerch, key: string): W3 {
  const i = Number(key.split(':')[2] ?? 0), w = perchW(cam, p, q), n = q.cap ?? 1;
  return { X: w.X + (i - (n - 1) / 2) * 0.24, Z: w.Z, H: w.H };
}

// ------------------------------------------------------------------ výběr cílů
export function groundPoint(h: BirdHost, cam: Camera, g: BirdGround, b: Bird, near?: W3): W3 | null {
  const p = h.project;
  for (let k = 0; k < 8; k++) {
    let x: number, y: number;
    if (near) { const s = toScreen(cam, near); x = s.x + (rnd(p, b) - 0.5) * 160; y = s.y + (rnd(p, b) - 0.5) * 14; }
    else {
      const xs = g.poly.map((q) => q.x), ys = g.poly.map((q) => q.y), y0 = Math.min(...ys), y1 = Math.max(...ys);
      x = Math.min(...xs) + rnd(p, b) * (Math.max(...xs) - Math.min(...xs));
      // přednost bližší části plochy (níž v obraze): u = r^(1/(1+near)) táhne k dolnímu okraji
      y = y0 + Math.pow(rnd(p, b), 1 / (1 + Math.max(0, p.birds?.near ?? 1))) * (y1 - y0);
    }
    if (x < 30 || x > p.scene.width - 30) continue;
    if (pointInPolygon({ x, y }, g.poly)) { const G = toWorld(cam, { x, y }); return { X: G.X, Z: G.Z, H: 0 }; }
  }
  return null;
}
/** dostupnost potravy na ploše (sníh ji zakryje, odklizené místo zpřístupní, semena pod krmítkem) */
export function groundFood(h: BirdHost, st: BirdsState, g: BirdGround, P?: W3): number {
  let f = g.food ?? (g.surface === 'snow' ? 0.15 : 0.5);
  if ((h.project.birds?.weather === 'drizzle' || h.project.birds?.weather === 'rain') && (g.surface === 'lawn' || g.surface === 'soil')) f += 0.3; // vlhká půda zpřístupní žížaly
  if (g.surface === 'snow' && P && h.cleared?.(P.X, P.Z)) f = 0.75;
  return f + (st.seeds[g.id] ?? 0) * 0.15;
}
export function pickPerch(h: BirdHost, st: BirdsState, b: Bird, prefer?: (q: BirdPerch) => number): { q: BirdPerch; key: string } | null {
  const cfg = h.project.birds!, S = SPEC[b.sp];
  const cands = cfg.perches.filter((q) => S.perches.includes(q.kind) && freePerchSlot(st, q));
  if (!cands.length) return null;
  const cam = cameraFor(h.project.scene), here = b.mode === 'off' || b.X === 0 ? null : { X: b.X, Z: b.Z };
  // blízké posedy mají přednost (krátké přelety), vzdálené jen občas
  const H = h.project.scene.height, nr = Math.max(0, cfg.near ?? 1);
  // posedy blízko kamery (nízko v obraze) mají přednost – vzdálené římsy jsou na videu jen tečky
  const w = cands.map((q) => { const P = here ? perchW(cam, h.project, q) : null, d = P ? Math.hypot(P.X - here!.X, P.Z - here!.Z) : 0; return (prefer ? prefer(q) : 1) * (0.5 + rnd(h.project, b)) / (1 + d / 5) * Math.pow(0.35 + q.gy / H, 2 * nr); });
  const q = cands[w.indexOf(Math.max(...w))];
  return { q, key: freePerchSlot(st, q)! };
}

// ------------------------------------------------------------------ let
export function startFlight(h: BirdHost, b: Bird, to: W3, t: number) {
  const a = { X: b.X, Z: b.Z, H: b.H }, d = Math.hypot(to.X - a.X, to.Z - a.Z, to.H - a.H), S = SPEC[b.sp];
  // oblouk: stoupání jen při letu vzhůru / po rovině; při sestupu pozvolné klouzání (řídicí bod blíž cíli, nízko)
  const dh = to.H - a.H, hor = Math.hypot(to.X - a.X, to.Z - a.Z), down = dh < -0.5;
  const up = down ? Math.min(0.6, 0.15 + hor * 0.05) : Math.min(4, 0.4 + d * 0.22), k = down ? 0.65 : 0.5;
  const c = { X: a.X + (to.X - a.X) * k, Z: a.Z + (to.Z - a.Z) * k, H: down ? a.H + up : Math.max(a.H, to.H) + up };
  const len = hor + Math.abs(dh) + 2 * up; // přibližná délka dráhy
  b.fl = { a, c, b: to, t0: t, T: Math.max(0.7, len / S.fly * 1.15 + 0.35) };
  b.mode = 'fly'; b.act = 'fly'; b.step = undefined;
}
const bez = (a: number, c: number, e: number, u: number) => (1 - u) * (1 - u) * a + 2 * u * (1 - u) * c + u * u * e;

/** spawn skupiny letící zpoza okraje k cíli */
function spawnGroup(h: BirdHost, st: BirdsState, cam: Camera, t: number) {
  const p = h.project, cfg = p.birds!, tmp = { id: 99991 + st.nextGroup, n: st.nextId };
  const ws = SPECIES.filter((s) => s !== 'swift').map((s) => W_SP(cfg, s)), sum = ws.reduce((a, c) => a + c, 0);
  if (sum <= 0) return;
  let r = rnd(p, tmp) * sum, sp: SpeciesId = 'pigeon';
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r < 0) { sp = SPECIES[i]; break; } }
  const S = SPEC[sp], room = targetCount(p, cfg) - st.birds.filter((x) => x.mode !== 'off').length; // limit v jedincích (vč. rorýsů)
  const n = Math.max(1, Math.min(room, Math.round((S.group[0] + rnd(p, tmp) * (S.group[1] - S.group[0])) * (cfg.groupSize ?? 1))));
  if (room <= 0) return;
  const g = st.nextGroup++, fromLeft = rnd(p, tmp) < 0.5;
  // cíl skupiny: plocha země (zemní druhy) nebo posedy
  const grounds0 = cfg.grounds.filter((q) => S.surfaces.includes(q.surface)), soft = grounds0.filter((q) => q.surface !== 'snow' && q.surface !== 'paving');
  const grounds = sp === 'blackbird' && soft.length ? soft : grounds0; // kos: listí, trávník, hlína
  const ground = grounds.length && rnd(p, tmp) < (sp === 'great_tit' ? 0 : sp === 'pigeon' ? 0.55 : 0.45) ? grounds[Math.floor(rnd(p, tmp) * grounds.length)] : null;
  let first: W3 | undefined;
  for (let i = 0; i < n; i++) {
    const b: Bird = { id: st.nextId++, sp, m: S.models[Math.floor(hashNoise(p.seed, 13100 + st.nextId) * S.models.length)], g, mode: 'fly', act: 'fly', t0: t, until: 0, X: 0, Z: 0, H: 0, dir: fromLeft ? 1 : -1, turn: fromLeft ? 1 : -1, alert: 0, scared: -99, calm: 0, n: 0, ph: hashNoise(p.seed, 13200 + st.nextId), flapPh: hashNoise(p.seed, 13300 + st.nextId), stay: 0, dist: 0, headT: 0, head: 0 };
    b.stay = t + 70 + 160 * rnd(p, b);
    let to: W3 | null = null;
    const cr = (sp === 'pigeon' || sp === 'sparrow') && rnd(p, tmp) < 0.7 ? crumbPoint(h, b) : null; // někdo krmí – skupina letí k lavičce
    if (cr) { to = cr; b.tgt = { k: 'ground', X: cr.X, Z: cr.Z, area: cfg.grounds[0]?.id ?? 'drobky' }; }
    else if (ground) { to = groundPoint(h, cam, ground, b, first); if (to) b.tgt = { k: 'ground', X: to.X, Z: to.Z, area: ground.id }; }
    if (!to) { const pk = pickPerch(h, st, b, (q) => (cfg.daytime === 'night' && q.covered ? 3 : 1) * (sp === 'sparrow' && q.kind === 'hedge' ? 2 : 1)); if (pk) { reserve(st, pk.key, b); to = perchSpot(cam, p, pk.q, pk.key); b.tgt = { k: 'perch', id: pk.q.id }; } }
    if (!to) { st.nextId--; continue; }
    first ??= to;
    const sx = fromLeft ? -60 - i * 25 : p.scene.width + 60 + i * 25, E = toWorld(cam, { x: sx, y: toScreen(cam, to).y });
    b.X = E.X; b.Z = E.Z; b.H = to.H + 5 + 3 * rnd(p, b);
    startFlight(h, b, to, t + i * (0.15 + 0.35 * rnd(p, b)));
    b.fl!.t0 = t + i * 0.25;
    st.birds.push(b);
  }
  h.log(`Přilétá ${n}× ${SPECIES_LABEL[sp].toLowerCase()}.`);
}
/** nízký průlet hejnka popředím (blízko kamery, ~1–2 m nad zemí) z jedné strany na druhou */
function spawnNearPass(h: BirdHost, st: BirdsState, cam: Camera, t: number) {
  const p = h.project, cfg = p.birds!, tmp = { id: 55555 + st.nextGroup, n: st.nextId };
  const opts = (['pigeon', 'sparrow', 'blackbird'] as SpeciesId[]).filter((s) => W_SP(cfg, s) > 0); if (!opts.length) return;
  const ws = opts.map((s) => W_SP(cfg, s)), sum = ws.reduce((a, c) => a + c, 0); let r = rnd(p, tmp) * sum, sp = opts[0];
  for (let i = 0; i < opts.length; i++) { r -= ws[i]; if (r < 0) { sp = opts[i]; break; } }
  const S = SPEC[sp], n = Math.max(1, Math.round((S.group[0] + rnd(p, tmp) * (S.group[1] - S.group[0])) * (cfg.groupSize ?? 1)));
  const g = st.nextGroup++, fromLeft = rnd(p, tmp) < 0.5, W = p.scene.width, Hs = p.scene.height;
  // pás popředí: 86–98 % výšky obrazu (co nejblíž kameře), mírně šikmo, 0,8–1,8 m nad zemí (v úrovni postav)
  const y0 = Hs * (0.86 + 0.12 * rnd(p, tmp)), y1 = Math.min(Hs * 0.99, Math.max(Hs * 0.8, y0 + (rnd(p, tmp) - 0.5) * Hs * 0.14)), hh = 0.8 + 1.0 * rnd(p, tmp);
  for (let i = 0; i < n; i++) {
    const b: Bird = { id: st.nextId++, sp, m: S.models[Math.floor(hashNoise(p.seed, 13800 + st.nextId) * S.models.length)], g, mode: 'fly', act: 'fly', t0: t, until: 0, X: 0, Z: 0, H: 0, dir: fromLeft ? 1 : -1, turn: fromLeft ? 1 : -1, alert: 0, scared: -99, calm: 0, n: 0, ph: hashNoise(p.seed, 13900 + st.nextId), flapPh: hashNoise(p.seed, 14000 + st.nextId), stay: 0, dist: 0, headT: 0, head: 0 };
    const jy = (rnd(p, b) - 0.5) * 40, jh = (rnd(p, b) - 0.5) * 0.5;
    const A = toWorld(cam, { x: fromLeft ? -90 - i * 30 : W + 90 + i * 30, y: y0 + jy }), B = toWorld(cam, { x: fromLeft ? W + 120 : -120, y: y1 + jy });
    b.X = A.X; b.Z = A.Z; b.H = hh + jh;
    b.tgt = { k: 'off', X: B.X, Z: B.Z, H: hh + jh + 0.6 };
    startFlight(h, b, { X: B.X, Z: B.Z, H: hh + jh + 0.6 }, t);
    b.fl!.c.H = hh + jh + 0.5 + 0.6 * rnd(p, b); // nízko nad zemí po celé dráze (ne oblouk nad střechy)
    b.fl!.t0 = t + i * (0.12 + 0.2 * rnd(p, b));
    st.birds.push(b);
  }
  h.log(`Popředím přelétá ${n}× ${SPECIES_LABEL[sp].toLowerCase()}.`);
}
function spawnSwifts(h: BirdHost, st: BirdsState, t: number) {
  const p = h.project, cfg = p.birds!, sky = cfg.sky!; if (W_SP(cfg, 'swift') <= 0) return;
  const tmp = { id: 77777 + st.nextGroup, n: st.nextId }, S = SPEC.swift, room = targetCount(p, cfg) - st.birds.filter((x) => x.mode !== 'off').length;
  const n = Math.min(room, Math.round((S.group[0] + rnd(p, tmp) * (S.group[1] - S.group[0])) * (cfg.groupSize ?? 1))), g = st.nextGroup++;
  if (n <= 0) return;
  const ys = sky.map((q) => q.y), y0 = Math.min(...ys), y1 = Math.max(...ys), fromLeft = rnd(p, tmp) < 0.5;
  for (let i = 0; i < n; i++) {
    const b: Bird = { id: st.nextId++, sp: 'swift', m: S.models[0], g, mode: 'sky', act: 'sky', t0: t, until: t + 12 + 14 * rnd(p, tmp), X: 0, Z: 0, H: 0, dir: fromLeft ? 1 : -1, turn: fromLeft ? 1 : -1, alert: 0, scared: -99, calm: 0, n: 0, ph: rnd(p, tmp), flapPh: rnd(p, tmp), stay: 0, dist: 0, headT: 0, head: 0 };
    b.sx = fromLeft ? -40 - i * 60 : p.scene.width + 40 + i * 60; b.sy = y0 + (y1 - y0) * (0.2 + 0.6 * rnd(p, b)); b.sv = 260 + 140 * rnd(p, b); b.sa = fromLeft ? 0 : Math.PI; b.sw = 0;
    st.birds.push(b);
  }
  h.log(`Nad střechami prolétají rorýsi (${n}).`);
}

// ------------------------------------------------------------------ hrozby
function threatOf(h: BirdHost, b: Bird, actors: ReturnType<BirdHost['actors']>): number {
  if (b.mode !== 'ground' && !(b.mode === 'perch' && b.H < 1.2)) return 0;
  const S = SPEC[b.sp]; let best = 0;
  for (const a of actors) {
    const dx = b.X - a.X, dz = b.Z - a.Z, d = Math.hypot(dx, dz), v = Math.hypot(a.vX, a.vZ);
    const closing = d > 1e-3 ? (a.vX * dx + a.vZ * dz) / d : 0; // > 0 = míří k ptákovi
    const R = a.kind === 'dog' || a.kind === 'cat' ? S.flushDog : a.kind === 'vehicle' ? 3.5 : a.kind === 'child' && v > 1.6 ? S.flushP * 2 : S.flushP;
    // odhad nejbližšího míjení během 1,5 s
    const tc = v > 0.05 ? Math.max(0, Math.min(1.5, closing / v * d / v)) : 0, px = a.X + a.vX * tc - b.X, pz = a.Z + a.vZ * tc - b.Z, dmin = Math.min(d, Math.hypot(px, pz));
    const r = (R - dmin) / R + (closing > 0.3 ? 0.25 : 0) - (b.mode === 'perch' ? 0.3 : 0);
    if (r > best) best = r;
  }
  return best;
}

// ------------------------------------------------------------------ krok
export function stepBirds(h: BirdHost, st: BirdsState, t: number) {
  const p = h.project, cfg = p.birds; if (!cfg || cfg.enabled === false) { for (const b of st.birds) release(st, b); st.birds = []; return; }
  const cam = cameraFor(p.scene), dt = h.dt;
  // příchody skupin podle hustoty (taktem, ne doháněním po pauze)
  const live = st.birds.filter((b) => b.mode !== 'off').length, target = targetCount(p, cfg);
  if (t >= st.spawnT) {
    if (live < target) spawnGroup(h, st, cam, t);
    st.spawnT = t + (8 + 22 * hashNoise(p.seed, 13400 + Math.floor(t))) / Math.max(0.2, (cfg.flyby ?? 1) * (cfg.weather === 'rain' || cfg.weather === 'wind' ? 0.4 : 1)); // silný déšť a vítr: méně exponovaných přeletů
  }
  stepNesting(h, st, cam, t);
  const np = cfg.nearPass ?? 1;
  if (np > 0 && cfg.daytime !== 'night') {
    st.passT ??= 10 + 15 * hashNoise(p.seed, 13600);
    if (t >= st.passT) { spawnNearPass(h, st, cam, t); st.passT = t + (25 + 35 * hashNoise(p.seed, 13700 + Math.floor(t))) / Math.max(0.2, np * (cfg.weather === 'rain' || cfg.weather === 'wind' ? 0.5 : 1)); }
  }
  if (cfg.sky && cfg.sky.length >= 3 && t >= st.skyT) { spawnSwifts(h, st, t); st.skyT = t + (25 + 45 * hashNoise(p.seed, 13500 + Math.floor(t))) / Math.max(0.2, cfg.flyby ?? 1); }
  const actors = h.actors();
  const tick4 = Math.floor(t * 4) !== Math.floor((t - dt) * 4);
  // krmítka: tlumený výkyv závěsu
  for (const f of cfg.feeders ?? []) { const fs = (st.feeders[f.id] ??= { fill: f.fill ?? 0.8, swing: 0, swingV: 0 }); fs.swingV += (-fs.swing * 30 - fs.swingV * 2.2) * dt; fs.swing += fs.swingV * dt; }
  for (const b of st.birds) stepBird(h, st, cam, b, t, dt, tick4, actors);
  st.birds = st.birds.filter((b) => b.mode !== 'off');
}

function stepBird(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number, dt: number, tick: boolean, actors: ReturnType<BirdHost['actors']>) {
  const p = h.project, cfg = p.birds!, S = SPEC[b.sp];
  b.flapPh = (b.flapPh + dt * S.flapHz) % 1;
  // ---------------- rorýs: oblouky po obloze v obraze
  if (b.mode === 'sky') {
    if (lifeSky(h, st, b, t, dt, tick)) return;
    if (tick && rnd(p, b) < 0.25) b.sw = (rnd(p, b) - 0.5) * 1.8; // změna zatáčky (vlastní poloměr)
    const ys = cfg.sky!.map((q) => q.y), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (b.sy! < y0 + 20) b.sw = Math.abs(b.sw!) * Math.sign(Math.cos(b.sa!)); if (b.sy! > y1 - 20) b.sw = -Math.abs(b.sw!) * Math.sign(Math.cos(b.sa!));
    const leaving = t > b.until; if (leaving) b.sw = 0;
    b.sa! += b.sw! * dt; b.sx! += Math.cos(b.sa!) * b.sv! * dt; b.sy! += Math.sin(b.sa!) * b.sv! * dt * 0.6;
    b.dir = Math.cos(b.sa!) >= 0 ? 1 : -1; b.turn = b.dir;
    if (leaving && (b.sx! < -120 || b.sx! > p.scene.width + 120)) b.mode = 'off';
    if (!leaving && (b.sx! < -300 || b.sx! > p.scene.width + 300)) b.sa = Math.PI - b.sa!; // otočka mimo záběr
    return;
  }
  // ---------------- let
  if (b.mode === 'fly' && b.fl) {
    const u = Math.max(0, (t - b.fl.t0) / b.fl.T); if (t < b.fl.t0) return;
    const uu = Math.min(1, u), e = 0.45 * uu + 0.55 * ss(uu); // plynulý rozjezd po odrazu a zpomalení před přistáním
    const X = bez(b.fl.a.X, b.fl.c.X, b.fl.b.X, Math.min(1, e)), Z = bez(b.fl.a.Z, b.fl.c.Z, b.fl.b.Z, Math.min(1, e)), H = bez(b.fl.a.H, b.fl.c.H, b.fl.b.H, Math.min(1, e));
    const g0 = toScreen(cam, { X: b.X, Z: b.Z }), g1 = toScreen(cam, { X, Z }), sx0 = g0.x, sx1 = g1.x;
    if (Math.abs(sx1 - sx0) > 0.05) b.dir = sx1 > sx0 ? 1 : -1;
    // odlet od kamery (bod země pod ptákem se v obraze vzdaluje vzhůru víc než do strany): zadní silueta
    { const ddx = Math.abs(g1.x - g0.x), ddy = g0.y - g1.y; b.view = ddy > 1.3 * ddx && ddy > 0.02 ? 'back' : ddy < -0.05 || ddx > 0.8 * Math.abs(ddy) ? 'side' : b.view; }
    b.X = X; b.Z = Z; b.H = H; b.turn += (b.dir - b.turn) * Math.min(1, dt * 12);
    if (u >= 1) land(h, st, cam, b, t);
    return;
  }
  // ---------------- odchod: po čase pobytu nebo v noci méně aktivní
  if (tick && t > b.stay && b.mode !== 'off' && rnd(p, b) < 0.08) { flyOff(h, st, cam, b, t); return; }
  // ---------------- hrozba: ostražitost, ústup / vzlet, sousedé s prodlevou
  if (tick && (b.mode === 'ground' || b.mode === 'perch')) {
    const th = threatOf(h, b, actors);
    if (th > 0 && b.react === undefined) {
      if (th > 0.45 || b.sp !== 'pigeon') { b.react = t + (b.alert > 0.5 ? 0.02 : 0.08 + 0.12 * rnd(p, b)); for (const o of st.birds) if (o !== b && o.g === b.g && o.react === undefined && (o.mode === 'ground' || o.mode === 'perch') && Math.hypot(o.X - b.X, o.Z - b.Z) < 4) o.react = t + 0.08 + 0.37 * rnd(p, o); }
      else if (b.mode === 'ground' && !b.step) { // holub: jen pohled a pár kroků stranou
        const a = actors.reduce((m, x) => (Math.hypot(x.X - b.X, x.Z - b.Z) < Math.hypot(m.X - b.X, m.Z - b.Z) ? x : m)), dx = b.X - a.X, dz = b.Z - a.Z, d = Math.hypot(dx, dz) || 1;
        b.act = 'walk'; b.step = { a: { X: b.X, Z: b.Z, H: 0 }, b: { X: b.X + (dx / d) * 0.45, Z: b.Z + (dz / d) * 0.45, H: 0 }, t0: t, T: 0.9, hop: false }; b.alert = 1;
      }
    }
    b.alert = Math.max(0, b.alert - 0.25 * (th > 0 ? -1 : 1) * 0.25);
    if (th > 0) b.calm = t;
  }
  if (b.react !== undefined && t >= b.react) {
    b.react = undefined; b.scared = t; b.alert = 1;
    if (b.mode === 'ground' && b.sp === 'sparrow' && rnd(p, b) < 0.3) { hopAway(h, b, t, actors); }
    else { escape(h, st, cam, b, t); return; }
  }
  // ---------------- země
  if (b.mode === 'ground') return stepGround(h, st, cam, b, t, dt, tick);
  if (b.mode === 'perch') return stepPerch(h, st, cam, b, t, dt, tick);
}

function land(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number) {
  const p = h.project, tg = b.tgt; b.fl = undefined; b.t0 = t;
  if (!tg) { b.mode = 'off'; release(st, b); return; }
  if (tg.k === 'off') { b.mode = 'off'; release(st, b); return; }
  if (tg.k === 'ground') { b.mode = 'ground'; b.H = 0; b.act = 'settle'; b.until = t + 0.35; return; }
  if (tg.k === 'perch') {
    const q = p.birds!.perches.find((x) => x.id === tg.id); if (!q || !b.held) { b.tgt = undefined; escapeOff(h, st, cam, b, t); return; } // posed zmizel
    const w = perchSpot(cam, p, q, b.held); b.X = w.X; b.Z = w.Z; b.H = w.H; b.mode = 'perch'; b.at = q.id; b.act = 'settle'; b.until = t + 0.4; return;
  }
  if (tg.k === 'nest' || tg.k === 'juv') { landLife(h, st, cam, b, t); return; }
  if (tg.k === 'slot') {
    const f = p.birds!.feeders?.find((x) => x.id === tg.feeder); if (!f) { release(st, b); escapeOff(h, st, cam, b, t); return; } // krmítko odebráno
    const fs = st.feeders[f.id], s = feederSlots(cam, p, f, fs?.swing ?? 0)[tg.i]; b.X = s.feet.X; b.Z = s.feet.Z; b.H = s.feet.H; b.dir = s.dir; b.turn = s.dir;
    if (fs && FEEDERS[f.type].hanging) fs.swingV += 0.25 * s.dir; // zakývání po dosednutí
    b.mode = 'perch'; b.at = 'feeder:' + f.id; b.act = 'feedLook'; b.until = t + 0.4 + 0.4 * rnd(p, b); return;
  }
}
function flyOff(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number) { release(st, b); escapeOff(h, st, cam, b, t); }
export function escapeOff(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number) {
  const p = h.project, s = toScreen(cam, { X: b.X, Z: b.Z }), left = s.x < p.scene.width / 2 ? rnd(p, b) < 0.7 : rnd(p, b) < 0.3;
  const E = toWorld(cam, { x: left ? -80 : p.scene.width + 80, y: s.y }); release(st, b);
  b.tgt = { k: 'off', X: E.X, Z: E.Z, H: b.H + 6 }; startFlight(h, b, { X: E.X, Z: E.Z, H: b.H + 6 }, t);
}
/** útěk: vrabec do keře, holub na římsu, kos do keře / pryč, koňadra na větev; jinak pryč za okraj */
export function escape(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number) {
  release(st, b); b.at = undefined; b.seed = false; b.inside = 0;
  const bad = h.project.birds?.weather === 'rain' || h.project.birds?.weather === 'wind';
  const pk = pickPerch(h, st, b, (q) => (q.kind === 'hedge' ? 3 : 1) * (q.gy < 700 || q.kind === 'branch' ? 1.5 : 1) * (q.covered ? (bad ? 4 : 1.3) : 1));
  if (pk && rnd(h.project, b) < 0.8) { reserve(st, pk.key, b); b.tgt = { k: 'perch', id: pk.q.id }; startFlight(h, b, perchSpot(cam, h.project, pk.q, pk.key), t); b.fl!.T *= 0.8; return; }
  escapeOff(h, st, cam, b, t);
}
function hopAway(h: BirdHost, b: Bird, t: number, actors: ReturnType<BirdHost['actors']>) {
  const a = actors.reduce((m, x) => (Math.hypot(x.X - b.X, x.Z - b.Z) < Math.hypot(m.X - b.X, m.Z - b.Z) ? x : m)), dx = b.X - a.X, dz = b.Z - a.Z, d = Math.hypot(dx, dz) || 1;
  b.act = 'hop'; b.step = { a: { X: b.X, Z: b.Z, H: 0 }, b: { X: b.X + (dx / d) * 0.25, Z: b.Z + (dz / d) * 0.25, H: 0 }, t0: t, T: 0.14, hop: true };
}

function stepGround(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number, dt: number, tick: boolean) {
  const p = h.project, cfg = p.birds!, S = SPEC[b.sp];
  // probíhající krok / skok
  if (b.step) {
    const u = Math.min(1, (t - b.step.t0) / b.step.T), e = b.step.hop ? u : ss(u);
    const nx = b.step.a.X + (b.step.b.X - b.step.a.X) * e, nz = b.step.a.Z + (b.step.b.Z - b.step.a.Z) * e;
    const sx0 = toScreen(cam, { X: b.X, Z: b.Z }).x, sx1 = toScreen(cam, { X: nx, Z: nz }).x;
    // směr v obraze se mění jen při zřetelném vodorovném pohybu (při chůzi do hloubky se pták neotáčí sem a tam)
    { const sy0 = toScreen(cam, { X: b.step.a.X, Z: b.step.a.Z }), sy1 = toScreen(cam, { X: b.step.b.X, Z: b.step.b.Z }), ddx = sy1.x - sy0.x, ddy = sy1.y - sy0.y; if (Math.abs(ddx) > 0.5 * Math.abs(ddy) && Math.abs(sx1 - sx0) > 0.02) b.dir = ddx > 0 ? 1 : -1; }
    b.dist += Math.hypot(nx - b.X, nz - b.Z); b.X = nx; b.Z = nz;
    b.H = b.step.hop ? Math.sin(Math.PI * u) * (b.sp === 'blackbird' ? 0.035 : 0.024) : 0; // h = gT²/8 (T ≈ 0,14 s → 2,4 cm)
    if (u >= 1) { b.step = undefined; b.H = 0; b.t0 = t; }
  }
  // rozestup na zemi: ptáci se nepřekrývají (holub nešlape přes vrabce) – plynulé odsunutí
  for (const o of st.birds) {
    if (o === b || o.mode !== 'ground' || o.id > b.id) continue;
    const dx = b.X - o.X, dz = b.Z - o.Z, d = Math.hypot(dx, dz), R = (SPEC[b.sp].len + SPEC[o.sp].len) / 100 * 0.6;
    if (d < R && d > 1e-4) { const k = Math.min(R - d, 0.35 * dt) / d; b.X += dx * k; b.Z += dz * k; if (b.step) { b.step.b.X += dx * k; b.step.b.Z += dz * k; } }
    else if (d <= 1e-4) b.X += 0.01;
  }
  // otočka: šířka se přes tříčtvrteční tvar převrátí za ~0,25 s (ne okamžitě)
  b.turn += Math.sign(b.dir - b.turn) * Math.min(Math.abs(b.dir - b.turn), dt / 0.13);
  if (b.step || t < b.until) return;
  if (lifeGround(h, st, cam, b, t)) return;
  // nová fráze (při dokončení předchozí)
  const area = cfg.grounds.find((g) => pointInPolygon(toScreen(cam, { X: b.X, Z: b.Z }), g.poly)) ?? cfg.grounds.find((g) => S.surfaces.includes(g.surface));
  const atCr = nearCrumbs(h, b), food = atCr ? 1.3 : area ? groundFood(h, st, area, b) : 0, r = rnd(p, b);
  if (b.act === 'peck' && (b.pecks ?? 0) > 0) { b.pecks!--; b.act = 'peck'; b.t0 = t; b.until = t + (b.sp === 'pigeon' ? 0.32 : 0.26); return; }
  if (b.act === 'peck' || b.act === 'settle' || r < 0.18) { b.act = 'look'; b.t0 = t; b.until = t + (b.sp === 'blackbird' ? 1.2 + 1.5 * rnd(p, b) : 0.5 + 1.2 * rnd(p, b)); b.head = (rnd(p, b) - 0.5) * 0.8; return; }
  if (r < 0.18 + food * 0.5 && b.act !== 'peck') { b.act = 'peck'; b.pecks = 1 + Math.floor(rnd(p, b) * (b.sp === 'pigeon' ? 5 : 3)); b.t0 = t; b.until = t + 0.3; return; }
  if (r > 0.96) { b.act = 'preen'; b.t0 = t; b.until = t + 1.6 + 1.5 * rnd(p, b); return; }
  // přesun po ploše (krátký): holub chůze, vrabec poskok, kos skoky / krátký běh
  if (r > 0.965 && b.sp !== 'pigeon') { escape(h, st, cam, b, t); return; } // přelet do keře / na posed
  // u drobků: přesun k dalšímu drobku (ne pryč po ploše); jinak drobky jinde – dojít / doletět k nim
  const crTo = atCr || ((b.sp === 'pigeon' || b.sp === 'sparrow') && r < 0.6) ? crumbPoint(h, b) : null;
  if (crTo && !atCr && Math.hypot(crTo.X - b.X, crTo.Z - b.Z) > 3) { b.tgt = { k: 'ground', X: crTo.X, Z: crTo.Z, area: cfg.grounds[0]?.id ?? 'drobky' }; startFlight(h, b, crTo, t); return; }
  const g2 = crTo ?? (area ? groundPoint(h, cam, area, b, { X: b.X, Z: b.Z, H: 0 }) : null); if (!g2) { b.act = 'look'; b.until = t + 1; return; }
  const dx = g2.X - b.X, dz = g2.Z - b.Z, d = Math.hypot(dx, dz) || 1;
  if (b.sp === 'pigeon') { const L = Math.min(d, 0.25 + 0.6 * rnd(p, b)); b.act = 'walk'; b.step = { a: { X: b.X, Z: b.Z, H: 0 }, b: { X: b.X + dx / d * L, Z: b.Z + dz / d * L, H: 0 }, t0: t, T: L / 0.42, hop: false }; }
  else if (b.sp === 'blackbird' && rnd(p, b) < 0.35) { const L = Math.min(d, 0.5 + 0.5 * rnd(p, b)); b.act = 'run'; b.step = { a: { X: b.X, Z: b.Z, H: 0 }, b: { X: b.X + dx / d * L, Z: b.Z + dz / d * L, H: 0 }, t0: t, T: L / 1.1, hop: false }; }
  else { const L = Math.min(d, (b.sp === 'blackbird' ? 0.14 : 0.07) + 0.07 * rnd(p, b)); b.act = 'hop'; b.step = { a: { X: b.X, Z: b.Z, H: 0 }, b: { X: b.X + dx / d * L, Z: b.Z + dz / d * L, H: 0 }, t0: t, T: 0.1 + 0.06 * rnd(p, b), hop: true }; b.until = t; }
  void tick;
}

function stepPerch(h: BirdHost, st: BirdsState, cam: Camera, b: Bird, t: number, dt: number, tick: boolean) {
  const p = h.project, cfg = p.birds!;
  b.turn += Math.sign(b.dir - b.turn) * Math.min(Math.abs(b.dir - b.turn), dt / 0.13);
  // na krmítku: poloha sleduje výkyv závěsu (sedící pták i úchyt sdílí transformaci)
  if (b.at?.startsWith('feeder:')) {
    const f = cfg.feeders?.find((x) => 'feeder:' + x.id === b.at); const tg = b.tgt;
    if (!f || !tg || tg.k !== 'slot') { release(st, b); escapeOff(h, st, cam, b, t); return; }
    const fs = st.feeders[f.id], s = feederSlots(cam, p, f, fs.swing)[tg.i]; b.X = s.feet.X; b.Z = s.feet.Z; b.H = s.feet.H;
    if (t < b.until) return;
    if (b.act === 'feedLook') { b.act = 'feedPeck'; b.t0 = t; b.until = t + 0.3; b.pecks = b.sp === 'great_tit' ? 1 : 3 + Math.floor(rnd(p, b) * 4); return; }
    if (b.act === 'feedPeck') {
      // kontakt zobáku s potravou: jedna porce právě jednou
      if (fs.fill > 0.002) { fs.fill = Math.max(0, fs.fill - (b.sp === 'great_tit' ? 0.006 : 0.004)); if (f.type === 'domek' && f.seedArea && rnd(p, b) < 0.3) st.seeds[f.seedArea] = Math.min(4, (st.seeds[f.seedArea] ?? 0) + 1); if (b.sp === 'great_tit') b.seed = true; }
      b.pecks = (b.pecks ?? 1) - 1;
      if (b.pecks > 0 && fs.fill > 0.002) { b.t0 = t; b.until = t + 0.3 + 0.2 * rnd(p, b); return; }
      // koňadra se semenem odletí na volnou větev, jinak pryč / do krytu
      release(st, b); b.at = undefined;
      const pk = pickPerch(h, st, b, (q) => (q.kind === 'branch' ? 3 : 1));
      if (pk) { reserve(st, pk.key, b); b.tgt = { k: 'perch', id: pk.q.id }; startFlight(h, b, perchSpot(cam, p, pk.q, pk.key), t); }
      else escapeOff(h, st, cam, b, t);
      return;
    }
    return;
  }
  if (b.at?.startsWith('nest:') || b.juv || b.task) { if (lifePerch(h, st, cam, b, t)) return; }
  if (t < b.until) return;
  if (lifePerch(h, st, cam, b, t)) return;
  const r = rnd(p, b), m = cfg.month ?? 12, dt2 = cfg.daytime ?? 'day';
  // koňadra se semenem: přidrží ho nohou a rozklove (údery zobáku)
  if (b.seed) { if (b.act !== 'hammer') { b.act = 'hammer'; b.t0 = t; b.until = t + 2.5 + 1.5 * rnd(p, b); return; } b.seed = false; }
  // zpěv: kos a koňadra za svítání / soumraku z vyvýšeného místa (jaro), ne v noci
  const singer = (b.sp === 'blackbird' || b.sp === 'great_tit') && (dt2 === 'dawn' || dt2 === 'dusk') && m >= 2 && m <= 7 && b.H > 2;
  if (singer && r < 0.35) { b.act = 'song'; b.t0 = t; b.until = t + 3 + 4 * rnd(p, b); return; }
  // sestup na zem (k potravě) – po zklidnění, delší prodleva než odlet
  // drobky u lavičky: holubi a vrabci se slétnou dřív a častěji než k běžnému hledání potravy
  if (t - b.scared > 5 && r < 0.35 && dt2 !== 'night') { const cr = crumbPoint(h, b); if (cr) { release(st, b); b.at = undefined; b.tgt = { k: 'ground', X: cr.X, Z: cr.Z, area: cfg.grounds[0]?.id ?? 'drobky' }; startFlight(h, b, cr, t); return; } }
  const grounds = cfg.grounds.filter((g) => SPEC[b.sp].surfaces.includes(g.surface));
  const wet = cfg.weather === 'drizzle' && b.sp === 'blackbird' ? 2 : cfg.weather === 'rain' || cfg.weather === 'wind' ? 0.4 : 1;
  if (grounds.length && t - b.scared > 12 && t - b.calm > 6 && r < 0.15 * wet && dt2 !== 'night') {
    const soft = b.sp === 'blackbird' ? grounds.filter((x) => x.surface !== 'snow' && x.surface !== 'paving') : [], gs = soft.length ? soft : grounds;
    const g = gs[Math.floor(rnd(p, b) * gs.length)], to = groundPoint(h, cam, g, b);
    if (to && groundFood(h, st, g, to) > 0.12) { release(st, b); b.at = undefined; b.tgt = { k: 'ground', X: to.X, Z: to.Z, area: g.id }; startFlight(h, b, to, t); return; }
  }
  // krmítko (vrabec, koňadra): volný slot s ověřeným příletem
  if (SPEC[b.sp].feeder && r < 0.32 && dt2 !== 'night') {
    for (const f of cfg.feeders ?? []) {
      if ((st.feeders[f.id]?.fill ?? 0) <= 0.005 && rnd(p, b) > 0.08) continue; // prázdné: jen občasná kontrola
      if (b.sp === 'sparrow' && f.type === 'kosik') continue;
      const slots = feederSlots(cam, p, f, st.feeders[f.id]?.swing ?? 0);
      for (let i = 0; i < slots.length; i++) {
        const key = `f:${f.id}:${i}`; if (st.resv[key]) continue;
        release(st, b); b.at = undefined; reserve(st, key, b); b.tgt = { k: 'slot', feeder: f.id, i }; startFlight(h, b, slots[i].feet, t); return;
      }
    }
  }
  // přesun na jiný posed (koňadra po větvích, vrabec v keři)
  if (r < (b.sp === 'great_tit' ? 0.5 : 0.42) && (b.sp === 'great_tit' || b.sp === 'sparrow')) { const pk = pickPerch(h, st, b, (q) => (q.kind === 'branch' || q.kind === 'hedge' ? 2 : 1)); if (pk && pk.q.id !== b.at) { release(st, b); b.at = undefined; reserve(st, pk.key, b); b.tgt = { k: 'perch', id: pk.q.id }; startFlight(h, b, perchSpot(cam, p, pk.q, pk.key), t); return; } }
  // klid: rozhlížení, péče o peří, načechrání v zimě
  b.act = r < 0.85 ? 'rest' : 'preen'; b.t0 = t; b.until = t + 3.5 + 8 * rnd(p, b); b.head = (rnd(p, b) - 0.5) * 0.9;
  void tick;
}

/** vynucení legální akce (ladění): odlet, krmítko, zpěv, vyrušení */
export type ForceWhat = 'spawn' | 'scare' | 'feeder' | 'song' | 'swifts' | 'nest' | 'drink' | 'berry' | 'leaf' | 'court' | 'hole';
export function forceBirdAction(h: BirdHost, st: BirdsState, sp: SpeciesId | null, what: ForceWhat): string {
  const p = h.project, cam = cameraFor(p.scene), t = h.time();
  const pick = (f: (b: Bird) => boolean) => st.birds.find((b) => !b.juv && !b.task && (b.mode === 'ground' || b.mode === 'perch') && !b.at?.startsWith('feeder:') && f(b));
  if (what === 'nest') {
    const n = (p.birds?.nests ?? []).find((x) => x.sp !== 'swift' && st.birds.some((b) => b.sp === x.sp)); if (!n) return 'Žádné hnízdo pro druh, který je ve scéně.';
    const b = pick((x) => x.sp === n.sp); if (!b) return 'Pták je zaneprázdněný.';
    const ph = st.nest?.phase === 'feeding' || st.nest?.phase === 'fledged' ? 'feeding' : 'material'; b.task = { k: 'nest', nest: n.id, phase: ph }; b.until = t; return ph === 'material' ? 'Pták sbírá stéblo pro hnízdo.' : 'Pták sbírá potravu pro mláďata.';
  }
  if (what === 'drink') { const w = (p.birds?.waters ?? [])[0]; if (!w) return 'Scéna nemá vodu.'; const b = pick((x) => x.mode === 'ground'); if (!b) return 'Žádný pták na zemi.'; b.task = { k: 'drink', water: w.id }; b.until = t; return 'Pták jde pít.'; }
  if (what === 'leaf') { const L = st.leaves?.[0]; const b = pick((x) => x.sp === 'blackbird' && x.mode === 'ground'); if (!L || !b) return 'Žádný kos na zemi nebo žádné listí.'; b.task = { k: 'leaf', leaf: L.id }; b.until = t; return 'Kos obrací list.'; }
  if (what === 'berry') { const q = p.birds?.perches.find((x) => (st.fruit?.[x.id] ?? 0) > 0 && freePerchSlot(st, x)); const b = pick((x) => x.sp === 'blackbird'); if (!q || !b) return 'Žádný kos nebo žádné bobule.'; const key = freePerchSlot(st, q)!; release(st, b); b.at = undefined; reserve(st, key, b); b.task = { k: 'berry', perch: q.id }; b.tgt = { k: 'perch', id: q.id }; startFlight(h, b, perchSpot(cam, p, q, key), t); return 'Kos letí k bobulím.'; }
  if (what === 'court') { const b = pick((x) => x.sp === 'pigeon' && x.mode === 'ground'), m = b && st.birds.find((x) => x !== b && x.sp === 'pigeon' && x.mode === 'ground'); if (!b || !m) return 'Potřeba dva holubi na zemi.'; b.task = { k: 'court', mate: m.id, until: t + 8 }; b.until = t; return 'Holubí námluvy.'; }
  if (what === 'hole') { const n = (p.birds?.nests ?? []).find((x) => x.sp === 'swift'); const b = st.birds.find((x) => x.mode === 'sky' && !x.task); if (!n || !b) return 'Žádný rorýs na obloze nebo otvor.'; b.task = { k: 'hole', nest: n.id }; return 'Rorýs míří do otvoru.'; }
  if (what === 'spawn') { spawnGroup(h, st, cam, t); return 'Přilétá skupina ptáků.'; }
  if (what === 'swifts') { if (!p.birds?.sky) return 'Scéna nemá oblohu.'; spawnSwifts(h, st, t); return 'Rorýsi prolétají.'; }
  const bs = st.birds.filter((b) => (!sp || b.sp === sp) && (b.mode === 'ground' || b.mode === 'perch'));
  if (!bs.length) return 'Žádný vhodný pták ve scéně.';
  if (what === 'scare') { for (const b of bs) b.react = t + 0.08 + 0.3 * hashNoise(p.seed, b.id, Math.floor(t)); return `Vyrušeno ${bs.length} ptáků.`; }
  if (what === 'song') { const b = bs.find((x) => x.mode === 'perch'); if (!b) return 'Nikdo nesedí na posedu.'; b.act = 'song'; b.t0 = t; b.until = t + 5; return 'Zpívá.'; }
  const b = bs.find((x) => SPEC[x.sp].feeder && x.mode === 'perch'); if (!b) return 'Žádný vrabec ani koňadra na posedu.';
  b.until = t; b.calm = -99; b.scared = -99; return 'Pták zamíří ke krmítku.';
}

/** póza pro kreslení (odvozená z akce, fáze a pohybu) */
export function birdPose(b: Bird, t: number) {
  const el = t - b.t0, S = SPEC[b.sp];
  const P = { flight: 0, flap: b.flapPh, flapAmp: 1, wingOpen: 0, headRot: b.head * 0.4, headDx: 0, headDy: 0, tailRot: 0, tailSpread: 0, legs: 'stand' as 'stand' | 'walk' | 'hop' | 'tuck' | 'perch', legPh: 0, pitch: 0, crouch: 0, fluff: 0, beak: 0, turn: b.turn, seed: b.seed };
  if (b.mode === 'sky') { P.flight = 1; P.flapAmp = Math.sin(t * 1.7 + b.id) > 0.1 ? 1 : 0; P.pitch = -(b.sw ?? 0) * 0.25; return { ...P, bank: Math.max(-1, Math.min(1, (b.sw ?? 0) * 1.2)) }; }
  if (b.mode === 'fly' && b.fl) {
    const u = Math.max(0, (t - b.fl.t0) / b.fl.T); P.flight = 1; P.legs = 'tuck';
    if (u < 0.12) { P.crouch = 0.6 * (1 - u / 0.12); P.legs = 'stand'; } // vzlet: přikrčení a odraz
    if (b.sp === 'sparrow' || b.sp === 'great_tit') P.flapAmp = Math.sin(t * 6 + b.id) > -0.3 ? 1 : 0.1; // série záběrů a přitažení
    if (b.sp === 'pigeon' && u > 0.5 && u < 0.8 && b.fl.b.H < b.fl.a.H) P.flapAmp = 0.15; // klouzání při sestupu
    if (u > 0.82) { const k = (u - 0.82) / 0.18; P.pitch = -0.45 * k; P.tailSpread = k; P.legs = 'stand'; P.flapAmp = 1; } // přistání
    return { ...P, view: u > 0.08 && u < 0.85 ? b.view : 'side', load: b.load, juv: b.juv };
  }
  if (el < 0.35 && b.act === 'settle') { P.wingOpen = 0.6 * (1 - el / 0.35); P.tailSpread = 0.6 * (1 - el / 0.35); } // skládání křídel po dosednutí
  const fluff = b.H > 0.5 ? 0.6 : 0.3;
  switch (b.act) {
    case 'walk': case 'run': {
      P.legs = 'walk'; const stride = b.act === 'run' ? 0.07 : 0.055; P.legPh = (b.dist / stride) % 1;
      if (b.sp === 'pigeon') { const f = (b.dist / (stride * 2)) % 1; P.headDx = f < 0.7 ? 6 - 9 * (f / 0.7) : -3 + 9 * ((f - 0.7) / 0.3); } // hlava setrvá ve světě, pak rychle vpřed
      if (b.act === 'run') P.pitch = 0.12;
      break;
    }
    case 'hop': { P.legs = 'hop'; P.legPh = b.step ? Math.min(1, (t - b.step.t0) / b.step.T) : 0; P.tailRot = -0.15 * Math.sin(Math.PI * P.legPh); P.crouch = 0.25 * Math.cos(Math.PI * P.legPh) ** 2; break; }
    case 'peck': { const k = Math.sin(Math.PI * Math.min(1, el / 0.25)); P.pitch = (b.sp === 'blackbird' ? 0.7 : 0.55) * k; P.headRot = 0.35 * k; P.tailRot = -0.3 * k; break; }
    case 'look': { P.headRot = b.head * (b.sp === 'blackbird' ? 1.2 : 0.8) + 0.08 * Math.sin(el * 3); if (b.sp === 'blackbird' && el > 0.5) P.pitch = 0.18; break; } // kos nakloní hlavu k trávě
    case 'preen': { const k = Math.min(1, el / 0.3) * Math.min(1, (b.until - t) / 0.3); P.headRot = -2.2 * k; P.headDx = -8 * k; P.headDy = 6 * k; P.wingOpen = 0.25 * k * (0.5 + 0.5 * Math.sin(el * 5)); P.fluff = fluff; break; }
    case 'rest': { P.fluff = fluff; P.crouch = b.mode === 'perch' ? 0.35 : 0.15; P.headRot = b.head * 0.7; P.legs = b.mode === 'perch' ? 'perch' : 'stand'; break; }
    case 'song': { P.beak = 0.5 + 0.5 * Math.abs(Math.sin(el * 11)); P.headRot = -0.35; P.pitch = -0.12; P.legs = 'perch'; P.tailRot = 0.05 * Math.sin(el * 2); break; }
    case 'hammer': { const k = Math.abs(Math.sin(el * 9)); P.pitch = 0.5 * k; P.headRot = 0.4 * k; P.legs = 'perch'; P.seed = true; break; }
    case 'feedLook': { P.headRot = 0.3 * Math.sin(el * 7); P.legs = 'perch'; break; }
    case 'feedPeck': { const k = Math.sin(Math.PI * Math.min(1, el / 0.25)); P.pitch = 0.45 * k; P.headRot = 0.3 * k; P.legs = 'perch'; break; }
    default: if (b.mode === 'perch') P.legs = 'perch';
  }
  if (b.alert > 0.5 && b.act !== 'peck') { P.headRot = -0.15; P.fluff = 0; P.crouch = 0; }
  void S;
  return lifePose(b, t, P);
}

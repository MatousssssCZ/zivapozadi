/**
 * Scéna „Zasněžená ulice“ (zadání grafika/zasnezena-ulice/ZADANI_PRO_CLAUDE.md): řada domů v modrém
 * podvečeru, vzdálený chodník, parkování, dvoupruhová silnice (pravostranná doprava), přední parkování
 * vlevo, přední chodník, dětská plocha vpravo dole, boční vjezd vpravo nahoře.
 * Pozadí 1672 × 941 → scéna 1920 × 1080 (jednotné měřítko). Prvky (lampy, lavička, strom, plotek, koš)
 * zpracuje scripts/process-street-graphics.py (ořez, kotva z alfa masky).
 * Spuštění: npx tsx scripts/generate-street-demo.ts [cílová složka]
 */
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createEmptyProject } from '../src/core/model/defaults';
import type { ProjectFile, NavNode, NavEdge, CharacterInstance, AssetEntry, SceneObject } from '../src/core/model/types';
import type { Vec2 } from '../src/core/math/vec';
import { addBuiltinAsset } from '../src/node/builtin';
import type { PartLibrary } from '../src/core/anim/partLibrary';
import { generateGroup } from '../src/core/anim/appearanceGenerator';
import { createProjectDir, saveProject, importAssetFile } from '../src/node/projectIO';
import { defaultIntegration } from '../src/core/render/integration';
import { importBreeds } from './generate-liberec-demo';
import { cozyFor, STREET_BENCH_SEATS } from './cozyMarkers';
import { cameraFor, toWorld } from '../src/core/scene/camera';

const G = 'grafika/zasnezena-ulice';
const U = (u: number, v: number): [number, number] => [Math.round(u * 1920), Math.round(v * 1080)];
type P2 = [number, number];
/** Kalibrace scény (px 1920 × 1080) – změřeno nad mřížkou pozadí. */
export const STREET = {
  /** dospělý na vzdáleném chodníku (y ≈ 585) ~ 97 px, na předním (y ≈ 900) ~ 120 px (dveře domů ≈ 2,1 m) */
  depth: { yFar: 540, scaleFar: 0.726, yNear: 1080, scaleNear: 1.017 },
  /** vzdálený chodník (střed průchozí šířky y 560–605); vpravo přes boční vjezd */
  farWalk: [[-70, 586], [300, 586], [700, 585], [1100, 585], [1500, 586], [1700, 590], [1990, 594]] as P2[],
  /** přední chodník: vlevo pod parkovištěm (y 880–925), vpravo širší dlažba (y 805–880) */
  nearWalk: [[-70, 903], [300, 903], [650, 903], [920, 900], [1000, 878], [1100, 848], [1400, 843], [1700, 842], [1990, 842]] as P2[],
  /** pásy silnice a parkování (y): vzdálený pruh jede zprava doleva, bližší zleva doprava */
  road: { farParkY: 633, farLaneY: 690, nearLaneY: 760, nearParkY: 838, nearParkX1: 930, kerbFar: 657, kerbNear: 800 },
  /** boční vjezd vpravo nahoře (zapadnutí): od vrat k silnici */
  driveway: [[1712, 486], [1760, 540], [1820, 600], [1880, 650]] as P2[],
  /** dětská plocha (sněhulák) vpravo dole */
  kids: { x0: 1300, x1: 1800, y0: 905, y1: 1060 },
  props: {
    lampFar: { at: U(0.25, 0.56), h: 0.17 }, lampNear: { at: U(0.53, 0.88), h: 0.24 },
    bench: { at: U(0.61, 0.91), h: 0.085 }, tree: { at: U(0.985, 0.985), h: 0.4 },
    fence1: { at: U(0.72, 0.86), h: 0.055 }, fence2: { at: U(0.87, 0.86), h: 0.055 }, bin: { at: U(0.545, 0.91), h: 0.065 },
  },
};

export async function generateStreet(dir: string): Promise<ProjectFile> {
  await fs.rm(dir, { recursive: true, force: true });
  await createProjectDir(dir);
  const meta = JSON.parse(await fs.readFile(path.join(G, 'podklady.json'), 'utf8')) as Record<string, { w: number; h: number; fullH: number; anchor: [number, number] }>;
  const p = createEmptyProject('Zasněžená ulice – modrý podvečer', 8417);
  p.scene.depth = { enabled: true, ...STREET.depth };
  p.scene.fovDeg = 23; // užší zorný úhel: hloubka silnice odpovídá malbě (2 pruhy ≈ 6,9 m) – auta se vejdou do pruhu
  p.scene.snowfall = { enabled: true, density: 0.3, wind: 0.04 };
  p.scene.environment = { variableSnow: true, gusts: false, cupSteam: false, stallSteam: false, sources: [] };
  p.scene.vectorFigures = true; p.scene.paintedHeads = true;
  const imp = async (file: string, name: string, anchor: Vec2): Promise<AssetEntry> => {
    const a = await importAssetFile(dir, path.join(G, file), 'image'); a.name = name; a.anchor = anchor; a.pixelScale = 1; p.assets.push(a); return a;
  };
  const bg = await imp('pozadi.png', 'Pozadí – zasněžená ulice', { x: 0, y: 0 }); bg.pixelScale = 1920 / 1672; p.scene.backgroundAssetId = bg.id;
  const A = async (key: string, name: string) => imp(`${key}-scena.png`, name, { x: meta[key].anchor[0], y: meta[key].anchor[1] });
  const lamp = await A('lampa', 'Lampa'), bench = await A('lavicka', 'Lavička'), tree = await A('strom', 'Strom'), fence = await A('plotek', 'Plůtek'), bin = await A('kos', 'Koš');
  lamp.shape = { bodyU0: 0.4, bodyU1: 0.6, depthM: 0.3, lights: [{ u: 0.5, v: 0.08, color: '#FFD49A', heightM: 3.6, radiusM: 2.6, groundGain: 0.06, haloOpacity: 0.06, haloSigmaPx: 4, characterGain: 0.12, flicker: 0.01 }] };
  for (const id of ['builtin_postava_cg', 'builtin_postava_dite']) await addBuiltinAsset('resources/builtin', dir, p, id);
  // sprity sdílené s ostatními scénami: sněhulák, koule, lopata, hromada, odkrytá dlažba, telefon
  const ZP = 'grafika/ziva-pozadi';
  for (const n of ['snowman_base', 'snowman_middle', 'snowman_head', 'snowball', 'carrot', 'scarf', 'coal_0', 'coal_1', 'coal_2', 'coal_3', 'coal_4']) {
    const a = await importAssetFile(dir, path.join(ZP, 'sprites_clean', `${n}.png`), 'image'); a.id = `sprite_${n}`; a.name = `Sprite – ${n}`; a.anchor = { x: 0.5, y: 0.5 }; a.pixelScale = 1; p.assets.push(a);
  }
  for (const n of ['phone_front', 'phone_back', 'mitten_ground', 'mitten_held', 'shovel', 'shovel_snow', 'snow_pile', 'pavement']) {
    const a = await importAssetFile(dir, path.join(ZP, 'sprites', `${n}.png`), 'image'); a.id = `sprite_${n}`; a.name = `Sprite – ${n}`; a.anchor = { x: 0.5, y: 0.5 }; a.pixelScale = 1; p.assets.push(a);
  }
  const obj = (o: Partial<SceneObject> & Pick<SceneObject, 'id' | 'name' | 'assetId' | 'x' | 'y' | 'scale'>): SceneObject => ({ layer: 'world', zBias: 0, flipX: false, visible: true, locked: false, ...o });
  /** měřítko z výšky vůči obrazu (vztaženo k celému PNG, ne k ořezu) */
  const sc = (key: string, h: number) => (h * 1080) / meta[key].fullH;
  /** kolizní půdorys kolem paty (px scény → px obrázku) */
  const fp = (k: number, hw: number, hd: number) => [{ x: -hw, y: -hd }, { x: hw, y: -hd }, { x: hw, y: hd }, { x: -hw, y: hd }].map((q) => ({ x: Math.round(q.x / k), y: Math.round(q.y / k) }));
  const lampI = () => { const x = defaultIntegration(); x.grade.enabled = false; x.lights.enabled = true; x.lights.gain = 0.9; return x; };
  const P = STREET.props;
  const kLf = sc('lampa', P.lampFar.h), kLn = sc('lampa', P.lampNear.h), kB = sc('lavicka', P.bench.h), kT = sc('strom', P.tree.h), kF = sc('plotek', P.fence1.h), kK = sc('kos', P.bin.h);
  p.objects = [
    obj({ id: 'obj_lampa_far', name: 'Lampa (vzdálená)', assetId: lamp.id, x: P.lampFar.at[0], y: P.lampFar.at[1], scale: kLf, integration: lampI(), footprint: fp(kLf, 9, 4) }),
    obj({ id: 'obj_lampa_near', name: 'Lampa (blízká)', assetId: lamp.id, x: P.lampNear.at[0], y: P.lampNear.at[1], scale: kLn, integration: lampI(), footprint: fp(kLn, 12, 5) }),
    obj({ id: 'obj_lavicka', name: 'Lavička', assetId: bench.id, x: P.bench.at[0], y: P.bench.at[1], scale: kB, footprint: fp(kB, 62, 10), interaction: STREET_BENCH_SEATS() }),
    obj({ id: 'obj_kos', name: 'Koš', assetId: bin.id, x: P.bin.at[0], y: P.bin.at[1], scale: kK, footprint: fp(kK, 18, 8) }),
    obj({ id: 'obj_plotek1', name: 'Plůtek 1', assetId: fence.id, x: P.fence1.at[0], y: P.fence1.at[1], scale: kF, footprint: fp(kF, 58, 3) }),
    obj({ id: 'obj_plotek2', name: 'Plůtek 2', assetId: fence.id, x: P.fence2.at[0], y: P.fence2.at[1], scale: kF, footprint: fp(kF, 58, 3) }),
    // strom: kmen v pravém dolním rohu, koruna může překrýt projíždějící auta (řazení podle paty kmene)
    obj({ id: 'obj_strom', name: 'Strom', assetId: tree.id, x: P.tree.at[0], y: P.tree.at[1], scale: kT, footprint: fp(kT, 14, 6) }),
  ];
  // trasy chodců: vzdálený a přední chodník (portály mimo obraz); silnici chodci nepřecházejí
  const nodes: NavNode[] = [], edges: NavEdge[] = [];
  const chain = (pts: P2[], pre: string, label: string) => pts.forEach(([x, y], i) => {
    nodes.push({ id: `${pre}${i}`, x, y, name: `${label} ${i}`, portal: x < 0 || x > 1920 || undefined });
    if (i) edges.push({ id: `e_${pre}${i}`, a: `${pre}${i - 1}`, b: `${pre}${i}`, oneWay: false, narrow: false });
  });
  chain(STREET.farWalk, 'f', 'Vzdálený chodník'); chain(STREET.nearWalk, 'n', 'Přední chodník');
  p.nav.nodes = nodes; p.nav.edges = edges;
  const K = STREET.kids;
  p.areas = [
    { id: 'area_snih', name: 'Sníh (dětská plocha a okraje)', kind: 'snow', polygon: [{ x: 600, y: 935 }, { x: 1000, y: 905 }, { x: 1100, y: 888 }, { x: 1920, y: 885 }, { x: 1920, y: 1080 }, { x: 600, y: 1080 }] },
    { id: 'area_kere', name: 'Keře vlevo dole (neprůchozí)', kind: 'obstacle', polygon: [{ x: 0, y: 930 }, { x: 240, y: 935 }, { x: 610, y: 990 }, { x: 610, y: 1080 }, { x: 0, y: 1080 }] },
  ];
  void K;
  // postavy: chodci (jednotlivci, dvojice), pejskař, sousedé
  await importBreeds(dir, p, ['dog_dalmatian']);
  const lib = JSON.parse(await fs.readFile('resources/builtin/painted-parts-cg/library.json', 'utf8')) as PartLibrary;
  const pal = { coat: '#c8553d', hat: '#f2c14e', scarf: '#f7f3e3', skin: '#f1c9a5', trousers: '#3b4a6b' };
  const heads = ['head_02_cg', 'head_04_cg', 'head_06_cg', 'head_08_cg', 'head_01_cg', 'head_03_cg', 'head_09_cg', 'head_12_cg'];
  const names = ['Jakub', 'Lucie', 'Martin', 'Veronika', 'Pavel', 'Hana', 'Pan Karel', 'Paní Marie'];
  const apps = generateGroup(lib, heads.length, 8418).appearances;
  const starts = ['f0', 'n0', 'f6', 'n8'];
  p.characters = apps.map((app, i): CharacterInstance => {
    app.variants = { ...app.variants, head: heads[i] };
    return { id: `ch_${i + 1}`, name: names[i], assetId: 'builtin_postava_cg', startNodeId: starts[i % starts.length], baseScale: 1, walkSpeed: Math.round(56 * app.motion.speed * 10) / 10, palette: pal, wander: true, appearance: app, routine: 'visitor', activities: {}, ...(i >= 6 ? { gaitProfile: 'elderA' as const } : {}) };
  });
  Object.assign(p.characters[7], { companionId: 'ch_7', companionSide: 1, holdHands: true }); // senioři za ruce
  Object.assign(p.characters[2], { pet: 'dog', petBreed: 'dog_dalmatian' });
  // doprava: pravostranná, bližší pruh doprava, vzdálený doleva; parkování podél obou chodníků
  const RD = STREET.road;
  p.street = {
    lanes: [{ y: RD.nearLaneY, dir: 1 }, { y: RD.farLaneY, dir: -1 }],
    parks: [{ y: RD.nearParkY, x0: 20, x1: RD.nearParkX1, lane: 0 }, { y: RD.farParkY, x0: 40, x1: 1640, lane: 1 }],
    gap: [6, 24], speed: 7.5, parkShare: 0.3, parkedInit: [2, 2],
    roadSnow: 0.7, laneHalf: 1.3, plowTruck: { every: [240, 420], first: 150, speed: 4.2 },
  };
  // majitelé aut (přijdou ometat a odjet; vystoupí po zaparkování) – zásoba postav, mimo scénu, dokud nejsou potřeba
  const ownApps = generateGroup(lib, 4, 8419).appearances, ownHeads = ['head_05_cg', 'head_07_cg', 'head_01_cg', 'head_11_cg'], ownNames = ['Tomáš (řidič)', 'Jana (řidička)', 'Petr (řidič)', 'Alena (řidička)'];
  ownApps.forEach((app, i) => { app.variants = { ...app.variants, head: ownHeads[i] }; p.characters.push({ id: `ch_ridic${i + 1}`, name: ownNames[i], assetId: 'builtin_postava_cg', startNodeId: 'f0', baseScale: 1, walkSpeed: 55, palette: pal, wander: false, appearance: app, routine: 'driver', activities: {} }); });
  p.street!.owners = ownApps.map((_, i) => `ch_ridic${i + 1}`); p.street!.departEvery = [70, 150];
  // zapadnutí a vyproštění: auto na bočním vjezdu, závěj u vyústění, traktor s traktoristou (pracovní mundúr)
  const twApps = generateGroup(lib, 2, 8420).appearances;
  twApps[0].variants = { ...twApps[0].variants, head: 'head_06_cg' }; twApps[1].variants = { ...twApps[1].variants, head: 'head_02_cg' };
  p.characters.push({ id: 'ch_vjezd', name: 'Soused z vjezdu', assetId: 'builtin_postava_cg', startNodeId: 'f6', baseScale: 1, walkSpeed: 55, palette: pal, wander: false, appearance: twApps[0], routine: 'driver', activities: {} });
  p.characters.push({ id: 'ch_traktor_ulice', name: 'Traktorista Franta', assetId: 'builtin_postava_cg', startNodeId: 'f6', baseScale: 1, walkSpeed: 55, palette: pal, wander: false, appearance: twApps[1], routine: 'plow', activities: {} });
  p.street!.tow = { path: [{ x: 1712, y: 500 }, { x: 1745, y: 545 }, { x: 1780, y: 590 }, { x: 1800, y: 625 }, { x: 1790, y: 660 }, { x: 1720, y: 688 }, { x: 1600, y: 690 }, { x: 1300, y: 690 }, { x: 900, y: 690 }], driftS: 0.257, laneS: 0.545, every: [600, 900], first: 420, owner: 'ch_vjezd', tractorDriver: 'ch_traktor_ulice', lane: 1 };
  // úklid chodníků před domy: krátké úseky vzdáleného chodníku, sníh se hrne podél a skládá k patě domu
  // (vyhrazený okraj u zdi – ne do silnice ani přes kolemjdoucí); průchozí část zůstává volná
  const cam = cameraFor(p.scene), W2 = (x: number, y: number) => toWorld(cam, { x, y });
  const strip = (x0: number, x1: number, right: boolean, delay: number, id: string) => {
    const A = W2(x0, 598), B = W2(x1, 598), C = W2(x0, 576), H = W2(x1, 566);
    return { workerId: id, work: { x0: A.X, x1: B.X, z0: A.Z, z1: C.Z }, pileAt: { X: H.X + 0.3, Z: H.Z }, enter: right ? { x: 2000, y: 594 } : { x: -80, y: 586 }, approach: right ? [{ x: Math.min(1860, x1 + 160), y: 590 }] : [{ x: Math.max(60, x0 - 140), y: 586 }], firstDelay: delay, repeat: [180, 360] as [number, number] };
  };
  const shApps = generateGroup(lib, 2, 8421).appearances;
  shApps[0].variants = { ...shApps[0].variants, head: 'head_10_cg' }; shApps[1].variants = { ...shApps[1].variants, head: 'head_08_cg' };
  p.characters.push({ id: 'ch_lopata1', name: 'Pan Josef (zelený dům)', assetId: 'builtin_postava_cg', startNodeId: 'f0', baseScale: 1, walkSpeed: 50, palette: pal, wander: false, appearance: shApps[0], routine: 'shovel', activities: {} });
  p.characters.push({ id: 'ch_lopata2', name: 'Paní Irena (pekárna)', assetId: 'builtin_postava_cg', startNodeId: 'f6', baseScale: 1, walkSpeed: 52, palette: pal, wander: false, appearance: shApps[1], routine: 'shovel', activities: {} });
  p.clearings = [strip(120, 290, false, 40, 'ch_lopata1'), strip(1120, 1290, true, 140, 'ch_lopata2')];
  // stavba sněhuláka: rodič s dětmi na dětské ploše vpravo dole (za plůtkem, mezerou mezi úseky)
  p.zones.push({ id: 'zone_snehulak', name: 'Sněhulák (dětská plocha)', activityType: 'snowman', activityVersion: 1, enabled: true, bounds: [{ x: 1440, y: 950 }, { x: 1640, y: 950 }, { x: 1640, y: 1010 }, { x: 1440, y: 1010 }], objectRoles: {}, params: { chance: 0.9 } });
  const kidLib = JSON.parse(await fs.readFile('resources/builtin/painted-parts-child/library.json', 'utf8')) as PartLibrary;
  const kApps = generateGroup(kidLib, 2, 8422).appearances, famApp = generateGroup(lib, 1, 8423).appearances[0];
  famApp.variants = { ...famApp.variants, head: 'head_03_cg' };
  p.characters.unshift({ id: 'ch_maminka', name: 'Maminka Petra', assetId: 'builtin_postava_cg', startNodeId: 'n8', baseScale: 1, walkSpeed: 52, palette: pal, wander: true, appearance: famApp, routine: 'visitor', activities: {} });
  kApps.forEach((app, i) => p.characters.splice(1 + i, 0, { id: `kid_${i + 1}`, name: ['Toník', 'Rozárka'][i], assetId: 'builtin_postava_dite', startNodeId: 'n8', baseScale: 1, walkSpeed: 50, palette: pal, wander: true, appearance: app, routine: 'visitor', activities: {}, companionId: 'ch_maminka', companionSide: i ? -1 : 1 }));
  p.crowd = { walkersN: 9, dogs: 1, walkSpeed: 0.95 };
  // ptáci (prosinec, soumrak): kryté římsy a parapety (holubi), keře u domů a s bobulemi (vrabci, kos),
  // větve stromu se zásobníkem (koňadra), domek na sloupku u dětské plochy, chodníky a sníh jako země
  const L = (id: string, x: number, y: number, gy: number, kind: import('../src/core/birds/birds').PerchKind, cap = 1, extra: Partial<import('../src/core/birds/birds').BirdPerch> = {}) => ({ id, x, y, gy, kind, cap, ...extra });
  p.birds = {
    enabled: true, density: 1, max: 14, month: 12, daytime: 'dusk', groupSize: 1, flyby: 1,
    species: { pigeon: 60, sparrow: 60, blackbird: 40, great_tit: 55, swift: 50 },
    perches: [
      ...[105, 205, 305, 450, 545, 640].map((x, i) => L(`sill_a${i}`, x, 246, 548, 'ledge', 2)),
      ...[780, 885, 985].map((x, i) => L(`sill_r${i}`, x, 259, 548, 'ledge', 2)),
      ...[1110, 1205, 1295, 1430, 1520, 1610].map((x, i) => L(`sill_c${i}`, x, 250, 548, 'ledge', 2)),
      ...[760, 880, 1000].map((x, i) => L(`cornice_r${i}`, x, 152, 548, 'ledge', 2, { covered: true })),
      ...[470, 600, 1430, 1560].map((x, i) => L(`cornice_c${i}`, x, 139, 548, 'ledge', 2, { covered: true })),
      ...[780, 900, 1010].map((x, i) => L(`awning${i}`, x, 384, 548, 'ledge', 2)),
      ...[[95, 28], [530, 25], [720, 22], [985, 22], [1320, 32], [1600, 15]].map(([x, y], i) => L(`chimney${i}`, x, y, 548, 'roof')),
      ...[[60, 528], [395, 526], [470, 530], [705, 536], [1075, 536], [1340, 534], [1625, 534]].map(([x, y], i) => L(`hedge${i}`, x, y, 548, 'hedge', 3)),
      L('hedge_r1', 1790, 486, 500, 'hedge', 3), L('hedge_r2', 1870, 515, 530, 'hedge', 3),
      ...[[60, 965, 1000], [170, 975, 1010], [330, 1010, 1040], [520, 1020, 1050]].map(([x, y, gy], i) => L(`berry${i}`, x, y, gy, 'hedge', 2, { fruit: 1 })),
      ...[[1772, 722], [1835, 700], [1790, 830], [1850, 800], [1745, 880]].map(([x, y], i) => L(`branch${i}`, x, y, 1060, 'branch')),
      ...[1340, 1395, 1630, 1690].map((x, i) => L(`fence${i}`, x, 904, 915, 'fence')),
      L('lamp_near', 1015, 727, 935, 'lamp'),
    ],
    grounds: [
      { id: 'g_far', poly: [{ x: 0, y: 552 }, { x: 1690, y: 552 }, { x: 1700, y: 600 }, { x: 0, y: 600 }], surface: 'snow', food: 0.15 },
      { id: 'g_near', poly: [{ x: 0, y: 862 }, { x: 930, y: 862 }, { x: 950, y: 810 }, { x: 1920, y: 810 }, { x: 1920, y: 895 }, { x: 1000, y: 895 }, { x: 985, y: 905 }, { x: 0, y: 905 }], surface: 'paving', food: 0.4 },
      { id: 'g_kids', poly: [{ x: 640, y: 935 }, { x: 1880, y: 935 }, { x: 1880, y: 1060 }, { x: 640, y: 1060 }], surface: 'snow', food: 0.08 },
      { id: 'g_berry', poly: [{ x: 0, y: 995 }, { x: 600, y: 1005 }, { x: 600, y: 1072 }, { x: 0, y: 1072 }], surface: 'snow', food: 0.3 },
      { id: 'g_domek', poly: [{ x: 1215, y: 1030 }, { x: 1325, y: 1030 }, { x: 1325, y: 1062 }, { x: 1215, y: 1062 }], surface: 'snow', food: 0.05 },
    ],
    sky: [{ x: 0, y: 0 }, { x: 1920, y: 0 }, { x: 1920, y: 120 }, { x: 0, y: 120 }],
    // louže u dětské plochy (v prosinci zamrzlá), hnízdní místa: škvíra pod okapem (vrabec), budka na stromě (koňadra),
    // keř (kos), krytá římsa (holub), otvor pod střechou (rorýs)
    waters: [{ id: 'louze', x: 900, y: 1000, r: 0.45 }],
    nests: [
      { id: 'n_vrabec', x: 1352, y: 118, gy: 548, sp: 'sparrow', kind: 'crevice' },
      { id: 'n_konadra', x: 1818, y: 845, gy: 1060, sp: 'great_tit', kind: 'box' },
      { id: 'n_kos', x: 1872, y: 512, gy: 530, sp: 'blackbird', kind: 'bush' },
      { id: 'n_holub', x: 1000, y: 150, gy: 548, sp: 'pigeon', kind: 'ledge' },
      { id: 'n_rorys', x: 640, y: 96, gy: 548, sp: 'swift', kind: 'roofhole' },
    ],
    feeders: [
      { id: 'tubus', type: 'tubus', x: 1806, y: 772, gy: 1060, fill: 0.85, food: 'sunflower' },
      { id: 'domek', type: 'domek', x: 1270, y: 1046, gy: 1046, fill: 0.7, food: 'mix', seedArea: 'g_domek' },
    ],
  };
  p.export = { ...p.export, durationSec: 60, chunkSec: 20 };
  p.cozy = cozyFor('street');
  await saveProject(dir, p);
  return p;
}

if (process.argv[1]?.includes('generate-street-demo')) {
  const dir = path.resolve(process.argv[2] ?? 'demo/Zasnezena-ulice.zscena');
  generateStreet(dir).then(() => console.log('Demo vytvořeno:', dir));
}

/**
 * Scéna „Vánoční město“ (balíček grafika/vanocni-mesto): klidné město se 3D tramvají linky 3.
 *
 * Podklady: grafika/vanocni-mesto/pracovni (scripts/process-vanocni-mesto.py) – master 1672×941
 * zvětšený K = 1920/1672 a oříznutý o 1 spodní řádek. Body masteru se převádějí B(x, y) = (x·K, y·K).
 * Kamera: kalibrace na namalované koleje (rozchod 1 m; scripts – viz docs/VANOCNI_MESTO.md):
 * horizont y_h = 225 px masteru, výška kamery 13,34 m, vodorovný zorný úhel 50°.
 * Koleje: grafika/vanocni-mesto/pracovni/koleje.json (osy obou kolejí ve světě, m).
 * Spuštění: npx tsx scripts/generate-vanocni-mesto.ts [cílová složka = demo/Vanocni-mesto.zscena]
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
import { cameraFor, toScreen, toWorld, Q } from '../src/core/scene/camera';
import type { Tram3dLine, WPt } from '../src/core/sim/tram3d';
import { importBreeds } from './generate-liberec-demo';

const G = 'grafika/vanocni-mesto/pracovni';
const K = 1920 / 1672;
const B = (x: number, y: number): Vec2 => ({ x: Math.round(x * K * 10) / 10, y: Math.round(y * K * 10) / 10 });
/** kalibrace kamery (px scény) */
const CAM = { yh: 225 * K, h: 13.34 };

/** Přehledná konfigurace scény (px masteru 1672×941, převod B()). */
export const MESTO = {
  seed: 12092026,
  /** lampy na chodníku u stromu (pata na zemi) a jedna na náměstí */
  lamps: [[398, 404], [430, 445], [472, 500], [524, 568], [588, 650], [668, 736], [862, 768]] as [number, number][],
  lampHeightM: 4.2,
  /** zastávka (B): čekací místa na chodníku u předních dveří */
  waitSpots: [[628, 668], [650, 690], [606, 646], [674, 708]] as [number, number][],
  /** přechod (F): pásy zebry v hloubce (m od kamery) */
  crossingZ: [43.4, 46.1] as [number, number],
  /** zastávka: střed vozu (Z, m) – čelo 1,5 m před přechodem */
  stopZ: 52.4,
  /** kulisa, za kterou vůz mizí (levé stromy nad hřbetem ulice) – px masteru, platí dál než zMin */
  occluder: { poly: [[-40, -40], [331, -40], [331, 378], [327, 398], [323, 420], [329, 446], [336, 472], [-40, 472]] as [number, number][], zMin: 112 },
  /** sloupy trolejového vedení: na levém okraji vozovky (m vlevo od osy levé koleje) */
  poleEvery: 26, poleOffset: -2.6,
  bakery: { door: [1050, 664, 1108, 734] as [number, number, number, number], inside: [1079, 731] as [number, number], outside: [1079, 754] as [number, number], sweep: [[1010, 756], [1150, 760]] as [[number, number], [number, number]] },
  /** obrubníky vozovky odečtené z pozadí (px scény 1920×1080, shora dolů) – vozovka mezi nimi je mimo přechod neprůchozí */
  curbRight: [[440, 460], [470, 490], [505, 535], [545, 590], [592, 650], [632, 707], [670, 760], [715, 807], [735, 835], [790, 905], [813, 947], [843, 1000], [873, 1047], [893, 1090]] as [number, number][],
  curbLeft: [[371, 460], [368, 520], [365, 620], [350, 750], [315, 820], [300, 877], [285, 950], [255, 1090]] as [number, number][],
  visitors: 14, families: 2, seniors: 2, dogs: 1,
};

export async function generateMesto(dir: string): Promise<ProjectFile> {
  await fs.rm(dir, { recursive: true, force: true });
  await createProjectDir(dir);
  const meta = JSON.parse(await fs.readFile(path.join(G, 'podklady.json'), 'utf8'));
  const tracks = JSON.parse(await fs.readFile(path.join(G, 'koleje.json'), 'utf8')) as Record<'L' | 'R', { pts: [number, number][] }>;
  const p = createEmptyProject('Vánoční město', MESTO.seed);
  p.demoRev = 1; // zvýšit při změně tras / provozu / vrstev – uložené kopie ve webové verzi to převezmou
  // hloubka z kalibrace: s(y) = a·(y − y_h), a = Q / h
  const a = Q / CAM.h, yF = 420, yN = 1080;
  p.scene.depth = { enabled: true, yFar: yF, scaleFar: +(a * (yF - CAM.yh)).toFixed(5), yNear: yN, scaleNear: +(a * (yN - CAM.yh)).toFixed(5) };
  p.scene.fovDeg = 50;
  p.scene.snowfall = { enabled: true, density: 0.45, wind: 0.06 };
  p.scene.maxWalkSlopeDeg = 90; // chodníky vedou k divákovi: bez cik-caku (ten by stáčel chodce z úzkého chodníku do vozovky)
  p.scene.environment = { variableSnow: true, gusts: false, cupSteam: true, stallSteam: false, sources: [],
    door: { x: B(1050, 664).x, y: B(1050, 664).y, w: Math.round(58 * K), h: Math.round(70 * K) } };
  const cam = cameraFor(p.scene);
  const imp = async (file: string, name: string, anchor: Vec2, id?: string): Promise<AssetEntry> => {
    const as = await importAssetFile(dir, path.join(G, file), 'image'); as.name = name; as.anchor = anchor; as.pixelScale = 1; if (id) as.id = id; p.assets.push(as); return as;
  };
  const bg = await imp('pozadi.png', 'Pozadí – Vánoční město', { x: 0, y: 0 }); p.scene.backgroundAssetId = bg.id;
  const L = meta.lampa, lamp = await imp('lampa.png', 'Pouliční lampa', { x: L.foot[0] / L.w, y: L.foot[1] / L.h });
  lamp.shape = { bodyU0: 0.42, bodyU1: 0.58, depthM: 0.3, lights: [{ u: L.glow[0] / L.w, v: L.glow[1] / L.h, color: '#FFD6A0', heightM: 3.7, radiusM: 2.6, groundGain: 0.06, haloOpacity: 0.07, haloSigmaPx: 3.5, characterGain: 0.1, flicker: 0.008 }] };
  const fg = await imp('porost.png', 'Pravý porost (strom a keře)', { x: 0, y: 0 });
  const fgL = await imp('porost-levy.png', 'Levý keř (popředí)', { x: 0, y: 0 });
  for (const id of ['builtin_postava_cg', 'builtin_postava_dite']) await addBuiltinAsset('resources/builtin', dir, p, id);
  // sprity sněhuláka sdílené s ostatními scénami
  for (const n of ['shovel', 'shovel_snow', 'snow_pile', 'pavement']) {
    const a = await importAssetFile(dir, n === 'pavement' ? path.join(G, 'dlazba.png') : path.join('grafika/ziva-pozadi', 'sprites', `${n}.png`), 'image'); a.id = `sprite_${n}`; a.name = `Sprite – ${n}`; a.anchor = { x: 0.5, y: 0.5 }; a.pixelScale = 1; p.assets.push(a);
  }
  for (const n of ['snowman_base', 'snowman_middle', 'snowman_head', 'snowball', 'carrot', 'scarf', 'coal_0', 'coal_1', 'coal_2', 'coal_3', 'coal_4']) {
    const a = await importAssetFile(dir, path.join('grafika/ziva-pozadi', 'sprites_clean', `${n}.png`), 'image'); a.id = `sprite_${n}`; a.name = `Sprite – ${n}`; a.anchor = { x: 0.5, y: 0.5 }; a.pixelScale = 1; p.assets.push(a);
  }
  const obj = (o: Partial<SceneObject> & Pick<SceneObject, 'id' | 'name' | 'assetId' | 'x' | 'y' | 'scale'>): SceneObject => ({ layer: 'world', zBias: 0, flipX: false, visible: true, locked: false, ...o });
  const lampI = () => { const x = defaultIntegration(); x.grade.enabled = false; x.lights.enabled = true; x.lights.gain = 0.8; return x; };
  const ppm = (y: number) => (y - cam.yh) / cam.h;
  p.objects = [
    ...MESTO.lamps.map(([x, y], i) => { const q = B(x, y), sc = (MESTO.lampHeightM * ppm(q.y)) / L.h;
      return obj({ id: `obj_lampa${i + 1}`, name: `Lampa ${i + 1}`, assetId: lamp.id, x: q.x, y: q.y, scale: +sc.toFixed(4), integration: lampI(),
        footprint: [[-0.18, -0.12], [0.18, -0.12], [0.18, 0.12], [-0.18, 0.12]].map(([u, v]) => ({ x: Math.round((u * ppm(q.y)) / sc), y: Math.round((v * ppm(q.y) * 0.4) / sc) })) }); }),
    // pravý strom s keři: jedna přední vrstva (chodci vedou za ní – vstup G)
    obj({ id: 'obj_porost', name: 'Pravý porost', assetId: fg.id, x: 0, y: 0, scale: 1, layer: 'foreground' }),
    // levý keř: přední vrstva – levý chodník dolů (k0–k3) vede za ním
    obj({ id: 'obj_porost_levy', name: 'Levý keř', assetId: fgL.id, x: 0, y: 0, scale: 1, layer: 'foreground' }),
  ];
  // ---------------------------------------------------------------- tramvaje
  const W = (q: [number, number]): WPt => ({ X: q[0], Z: q[1] });
  const R = tracks.R.pts.map(W).reverse(), Lt = tracks.L.pts.map(W); // R: z dálky ke kameře; L: od kamery do dálky
  const sAtZ = (pts: WPt[], Z: number) => { let s = 0; for (let i = 1; i < pts.length; i++) { const A = pts[i - 1], Bq = pts[i], d = Math.hypot(Bq.X - A.X, Bq.Z - A.Z); if ((A.Z - Z) * (Bq.Z - Z) <= 0 && Math.abs(Bq.Z - A.Z) > 1e-6) return s + d * ((Z - A.Z) / (Bq.Z - A.Z)); s += d; } return s; };
  const cr = (pts: WPt[]) => { const s0 = sAtZ(pts, MESTO.crossingZ[0]), s1 = sAtZ(pts, MESTO.crossingZ[1]); return [{ id: 'F', s0: Math.min(s0, s1), s1: Math.max(s0, s1) }]; };
  const lines: Tram3dLine[] = [
    { id: 'linka3', name: 'Linka 3 – do centra (zastavuje)', track: R, stopS: +sAtZ(R, MESTO.stopZ).toFixed(2), doorSide: 'left', interval: [100, 160], firstAt: 20, dwell: [15, 25], cruise: [3.2, 4.4], alight: [1, 3], board: [0, 3], crossings: cr(R) },
    { id: 'linka3z', name: 'Linka 3 – opačný směr (průjezd)', track: Lt, interval: [90, 150], firstAt: 50, cruise: [3.0, 4.2], crossings: cr(Lt) },
  ];
  const poles: WPt[] = [];
  for (let Z = 13; Z <= 128; Z += MESTO.poleEvery) { const i = Lt.findIndex((q) => q.Z >= Z); const q = Lt[Math.max(0, i)]; poles.push({ X: +(q.X + MESTO.poleOffset).toFixed(2), Z: +q.Z.toFixed(2) }); }
  p.tram3d = {
    lines, maxActive: 2, wireH: 5.2, poles,
    waitSpots: MESTO.waitSpots.map(([x, y]) => B(x, y)),
    occluders: [{ poly: MESTO.occluder.poly.map(([x, y]) => B(x, y)), zMin: MESTO.occluder.zMin }],
  };
  // vozovka mimo přechod = neprůchozí plocha (chodci jen po chodnících a přechodu; výjimkou nástup / výstup)
  {
    const right = MESTO.curbRight, left = MESTO.curbLeft;
    const dense = (pl: [number, number][]) => { const out: Vec2[] = []; for (let i = 1; i < pl.length; i++) { const [x0, y0] = pl[i - 1], [x1, y1] = pl[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6)); for (let k = 0; k < n; k++) out.push({ x: x0 + ((x1 - x0) * k) / n, y: y0 + ((y1 - y0) * k) / n }); } const [xl, yl] = pl[pl.length - 1]; out.push({ x: xl, y: yl }); return out; };
    const R2 = dense(right), L2 = dense(left), Zof = (q: Vec2) => toWorld(cam, q).Z;
    const part = (keep: (z: number) => boolean) => { const r = R2.filter((q) => keep(Zof(q))), l = L2.filter((q) => keep(Zof(q))).reverse(); return [...r, ...l].map((q) => ({ x: +q.x.toFixed(1), y: +q.y.toFixed(1) })); };
    p.noWalk = [part((z) => z >= MESTO.crossingZ[1] + 0.8), part((z) => z <= MESTO.crossingZ[0] - 0.8)].filter((poly) => poly.length >= 3);
  }
  // ---------------------------------------------------------------- pekárna (zelený dům): pekař a dveře
  const bk = MESTO.bakery, d0 = B(bk.door[0], bk.door[1]), d1 = B(bk.door[2], bk.door[3]);
  // pekař: odhrnuje sníh lopatou před pekárnou (modul odklízení), ven a zpět dveřmi pekárny, každých 8–15 min
  {
    const toW = (m: [number, number]) => toWorld(cam, B(...m));
    const a0 = toW(bk.sweep[0]), a1 = toW(bk.sweep[1]), o = toW(bk.outside);
    p.clearings = [{ workerId: 'ch_pekar', viaDoor: true, enter: B(...bk.inside), approach: [B(...bk.outside)], work: { x0: +a0.X.toFixed(2), x1: +a1.X.toFixed(2), z0: +(o.Z - 2.2).toFixed(2), z1: +(o.Z - 0.3).toFixed(2) }, pileAt: { X: +(a1.X + 0.5).toFixed(2), Z: +(o.Z - 1.2).toFixed(2) }, firstDelay: 150, repeat: [480, 900] }];
  }
  // návštěva pekárny: část odchodů vejde dveřmi dovnitř, za 25–70 s vyjde týmiž dveřmi s pečivem
  p.shopVisit = { portal: 'pek_dvere', stay: [25, 70], chance: 0.35, carry: 'bakery' };
  // ---------------------------------------------------------------- trasy (px masteru)
  const nodes: NavNode[] = [], edges: NavEdge[] = [];
  const add = (id: string, x: number, y: number, name: string, extra: Partial<NavNode> = {}) => { const q = B(x, y); nodes.push({ id, ...q, name, ...extra }); };
  const link = (a2: string, b2: string, extra: Partial<NavEdge> = {}) => edges.push({ id: `e_${a2}_${b2}`, a: a2, b: b2, oneWay: false, narrow: false, ...extra });
  // B: chodník u stromu (od hřbetu ulice za levými stromy dolů k náměstí)
  // (střed chodníku mezi obrubníkem a zábradlím – dřív body ležely na obrubníku a chodci zasahovali do vozovky)
  const bpts: [number, number][] = [[300, 386], [348, 389], [400, 401], [432, 428], [467, 466], [509, 514], [549, 566], [589, 616], [624, 662], [661, 704], [676, 728]];
  bpts.forEach(([x, y], i) => add(`b${i}`, x, y, i === 0 ? 'Vstup – chodník za stromy' : i === 8 ? 'Zastávka' : `Chodník u stromu ${i}`, i === 0 ? { portal: true } : {}));
  for (let i = 1; i < bpts.length; i++) link(`b${i - 1}`, `b${i}`);
  // C: před obchody (pekárna, kavárna, knihkupectví) → G (za pravým stromem)
  const cpts: [number, number][] = [[760, 734], [880, 742], [990, 752], [1079, 760], [1160, 764], [1228, 768], [1330, 772], [1435, 776], [1540, 782], [1720, 790]];
  const cn = ['Náměstí', 'Náměstí 2', 'U pekárny', 'Před pekárnou', 'Mezi obchody', 'Před kavárnou', 'Mezi obchody 2', 'Před knihkupectvím', 'Za stromem', 'Vstup vpravo (za stromem)'];
  cpts.forEach(([x, y], i) => add(`c${i}`, x, y, cn[i], i === cpts.length - 1 ? { portal: true } : {}));
  link('b10', 'c0'); for (let i = 1; i < cpts.length; i++) link(`c${i - 1}`, `c${i}`);
  add('pek_dvere', 1079, 742, 'Dveře pekárny', { portal: true, door: true }); link('c3', 'pek_dvere');
  // spodní chodník vpravo od ulice → spodní okraj
  add('s0', 740, 810, 'Chodník dolů'); add('s1', 771, 906, 'Chodník dolů 2'); add('s2', 806, 1001, 'Vstup dole', { portal: true });
  link('b10', 's0'); link('c0', 's0'); link('s0', 's1'); link('s1', 's2');
  // F: přechod přes obě koleje (rezervace proti tramvaji)
  add('f0', 688, 753, 'Přechod – vpravo'); add('f1', 540, 762, 'Přechod 1'); add('f2', 430, 762, 'Přechod 2'); add('f3', 318, 764, 'Přechod – vlevo');
  link('b10', 'f0'); link('s0', 'f0'); link('f0', 'f1', { crossing: 'F' }); link('f1', 'f2', { crossing: 'F' }); link('f2', 'f3', { crossing: 'F' });
  // levá strana: chodník podél ulice dolů a park E (krátká procházka k lavičce)
  // (dřívější „levý chodník“ dolů vedl po okraji vozovky schovaném za keři → odchod vlevo parkem kolem lavičky)
  add('l1', -40, 724, 'Vstup vlevo (park)', { portal: true });
  add('e0', 262, 712, 'Park – cesta'); add('e1', 214, 716, 'Park – u lavičky');
  // zebra pokračuje pod keři v popředí až k levému obrubníku (f4); teprve odtud do parku – jinak šli šikmo přes vozovku
  add('f4', 261, 764, 'Přechod – levý obrubník'); link('f3', 'f4', { crossing: 'F' });
  link('f4', 'e0'); link('e0', 'e1'); link('e1', 'l1');
  // levý chodník dolů za levým keřem (≈ 1,1 m od obrubníku) a odchod dolním okrajem
  add('k0', 209, 794, 'Levý chodník (za keřem)'); add('k1', 195, 838, 'Levý chodník 2'); add('k2', 179, 889, 'Levý chodník 3');
  add('k3', 148, 996, 'Vstup vlevo dole (za keřem)', { portal: true });
  link('f4', 'k0'); link('k0', 'k1'); link('k1', 'k2'); link('k2', 'k3');
  // D: pravé náměstí (sněhulák, pes) – volná plocha mezi keři
  add('d0', 930, 800, 'Náměstí – volná plocha'); add('d1', 1060, 812, 'Náměstí – u keřů'); add('d2', 1160, 808, 'Náměstí – vpravo');
  link('c1', 'd0'); link('d0', 'd1'); link('d1', 'd2'); link('d2', 'c5');
  p.nav.nodes = nodes; p.nav.edges = edges;
  p.areas = [{ id: 'area_snih', name: 'Zasněžené chodníky a náměstí', kind: 'snow', polygon: [{ x: 0, y: 430 }, { x: 1920, y: 430 }, { x: 1920, y: 1080 }, { x: 0, y: 1080 }] }];
  // prohlížení stromu a výloh
  p.zones = [
    // sněhulák: jednou za běh (maxBuilds 1), nejdřív v 6.–18. minutě (notBefore ze seedu), pak stojí do konce
    { id: 'zone_snehulak', name: 'Sněhulák na náměstí', activityType: 'snowman', activityVersion: 1, enabled: true, bounds: [B(1000, 790), B(1120, 790), B(1120, 822), B(1000, 822)], objectRoles: {}, params: { chance: 0.95, maxBuilds: 1, notBefore: 360 + ((p.seed * 7919) % 600) } },
    { id: 'zone_strom', name: 'Pohled na vánoční strom', activityType: 'viewing', activityVersion: 1, enabled: true, bounds: [B(560, 600), B(700, 600), B(700, 740), B(560, 740)], objectRoles: {}, params: { lookMin: 5, lookMax: 14 } },
  ];
  // ---------------------------------------------------------------- postavy
  await importBreeds(dir, p, ['dog_collie']);
  const lib = JSON.parse(await fs.readFile('resources/builtin/painted-parts-cg/library.json', 'utf8')) as PartLibrary;
  const childLib = JSON.parse(await fs.readFile('resources/builtin/painted-parts-child/library.json', 'utf8')) as PartLibrary;
  const pal = { coat: '#c8553d', hat: '#f2c14e', scarf: '#f7f3e3', skin: '#f1c9a5', trousers: '#3b4a6b' };
  const vis = generateGroup(lib, MESTO.visitors, 9301).appearances, portals = ['b0', 'c9', 's2', 'l1'];
  const names = ['Adéla', 'Boris', 'Cyril', 'Dagmar', 'Erik', 'Fanny', 'Gerta', 'Hugo', 'Ilona', 'Jonáš', 'Kamila', 'Lukáš', 'Marie', 'Norbert'];
  // chůze 0,7–1,3 m/s (jednotky postavy za s: m / Q)
  p.characters = vis.map((app, i): CharacterInstance => ({ id: `ch_${i + 1}`, name: names[i], assetId: 'builtin_postava_cg', startNodeId: portals[i % 4], baseScale: 1, walkSpeed: Math.round(((0.85 + 0.35 * app.motion.speed - 0.3) / Q) * 10) / 10, palette: pal, wander: true, appearance: app, routine: 'visitor', activities: {} }));
  // dvojice (stálý doprovod), pes
  for (const [a2, b2] of [['ch_2', 'ch_9'], ['ch_5', 'ch_12']]) { const c = p.characters.find((x) => x.id === b2)!; c.companionId = a2; c.companionSide = 1; c.startNodeId = p.characters.find((x) => x.id === a2)!.startNodeId; }
  p.characters[2].pet = 'dog'; p.characters[2].petBreed = 'dog_collie';
  const kids = generateGroup(childLib, MESTO.families, 9302).appearances;
  ['ch_4', 'ch_7'].slice(0, MESTO.families).forEach((pid, i) => { const par = p.characters.find((c) => c.id === pid)!; p.characters.push({ id: `kid_${i + 1}`, name: ['Toník', 'Bára'][i], assetId: 'builtin_postava_dite', startNodeId: par.startNodeId, baseScale: 1, walkSpeed: par.walkSpeed, palette: pal, wander: true, appearance: kids[i], routine: 'visitor', activities: {}, companionId: par.id, companionSide: i % 2 ? 1 : -1 }); });
  const olds = generateGroup(lib, MESTO.seniors, 9303).appearances;
  olds.forEach((old, i) => { if (lib.variants.some((v) => v.id === 'head_11_cg')) old.variants.head = 'head_11_cg'; p.characters.push({ id: `ch_senior${i + 1}`, name: ['Pan Bohumil', 'Paní Věra'][i], assetId: 'builtin_postava_cg', startNodeId: portals[(i + 1) % 4], baseScale: 0.97, walkSpeed: Math.round((0.55 / Q) * 10) / 10, palette: pal, wander: true, appearance: old, routine: 'visitor', activities: {}, gaitProfile: i ? 'elderA' : 'elderB' }); });
  const baker = generateGroup(lib, 1, 9304).appearances[0];
  p.characters.push({ id: 'ch_pekar', name: 'Pekař', assetId: 'builtin_postava_cg', startNodeId: 'c3', baseScale: 1, walkSpeed: 55, palette: pal, wander: false, appearance: baker, routine: 'shovel', activities: {} });
  p.crowd = { walkers: 1, walkersN: 15, dogs: 1 };
  p.director = { gap: [240, 480], maxSessions: 1 };
  p.export = { ...p.export, durationSec: 3600, chunkSec: 30 };
  await saveProject(dir, p);
  void toScreen;
  return p;
}

if (process.argv[1]?.includes('generate-vanocni-mesto')) {
  const dir = path.resolve(process.argv[2] ?? 'demo/Vanocni-mesto.zscena');
  generateMesto(dir).then((p) => console.log('Scéna vytvořena:', dir, 'postav:', p.characters.length, 'stop s:', p.tram3d?.lines[0].stopS));
}

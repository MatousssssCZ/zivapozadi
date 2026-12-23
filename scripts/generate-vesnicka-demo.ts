/**
 * Scéna „Živá česká zimní vesnička“ (zadání grafika/zimni-vesnicka/zadani/CLAUDE_PROMPT.md).
 * Nativně 4:3 (1440 × 1080, pozadí 1448 × 1086 zmenšené 0,9945×, bez deformace a bez ořezu).
 * Pozadí je vyretušované (grafika/zimni-vesnicka/retus.py – odstraněné namalované postavy),
 * masky hloubky (masky.py) zakrývají postavy za plotem žlutého domu a za štítem prostřední chalupy
 * (tam cesta mizí z obrazu – vzdálený vstup/výstup bez objevení v záběru).
 *
 * Měřítko: lineární fit pěti výškových kotev zadání (35–200 px dospělý) → yFar 420 / 0,206,
 * yNear 1080 / 1,920 (odchylka kotev ≤ 6 px). Obyvatelé jsou stálé postavy domácností A (levá
 * chalupa) a D (žlutý dům), hosté jsou běžní kolemjdoucí. Oblečení dobové (scene.period).
 * Spuštění: npx tsx scripts/generate-vesnicka-demo.ts [cílová složka]
 */
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createEmptyProject } from '../src/core/model/defaults';
import type { ProjectFile, NavNode, NavEdge, CharacterInstance, AssetEntry, SceneObject } from '../src/core/model/types';
import type { Vec2 } from '../src/core/math/vec';
import type { PartLibrary, CharacterAppearance } from '../src/core/anim/partLibrary';
import { addBuiltinAsset } from '../src/node/builtin';
import { generateGroup } from '../src/core/anim/appearanceGenerator';
import { createProjectDir, saveProject, importAssetFile } from '../src/node/projectIO';
import { defaultIntegration } from '../src/core/render/integration';
import { cameraFor, toWorld } from '../src/core/scene/camera';
import { importBreeds } from './generate-liberec-demo';
import { addHorseSleigh } from './horseSleigh';
import type { BirdPerch, PerchKind } from '../src/core/birds/birds';

const G = 'grafika/zimni-vesnicka';
const SW = 1440, SH = 1080, K = SW / 1448;
type P2 = [number, number];
/** Konfigurace scény (px scény 1440 × 1080). */
export const VILLAGE = {
  depth: { yFar: 420, scaleFar: 0.2058, yNear: 1080, scaleNear: 1.9203 },
  /** cesta esem od štítu prostřední chalupy (skrytý portál) dolů k popředí */
  road: [[600, 434], [660, 431], [720, 425], [800, 430], [885, 448], [935, 478], [902, 512], [845, 546], [838, 565], [905, 583], [1000, 603], [1100, 625], [1190, 650], [1290, 684], [1360, 718], [1345, 762], [1270, 805], [1180, 838], [1060, 852], [930, 852]] as P2[],
  /** stezka napříč popředím (oba konce mimo obraz; vpravo za smrkem) */
  front: [[-80, 845], [150, 840], [400, 835], [650, 840], [930, 852], [1150, 868], [1380, 880], [1530, 886]] as P2[],
  /** dvorek před levou chalupou (vstup zpoza domu vlevo) a spojka k cestě */
  yard: [[-80, 655], [100, 655], [265, 650], [420, 648], [560, 660], [700, 610], [838, 565]] as P2[],
  /** spojka dvorek – popředí přes dětskou plochu */
  link: [[560, 660], [610, 760], [650, 840]] as P2[],
  /** žlutý dům: dveře (portál s dveřmi), dvorek za plotem, branka k cestě */
  door: { x: 1365, y: 548 } as { x: number; y: number },
  doorYard: [[1365, 548], [1335, 556], [1268, 578], [1190, 650]] as P2[],
  /** dveře v malbě (otvor, px scény) */
  doorRect: { x: 1352, y: 492, w: 26, h: 46, r: 5 },
  /** rekvizity ze zadání (normalizované kotvy × 1440 / 1080, výška v px malby × 0,9945) */
  props: {
    strom: { x: 173, y: 896, h: 388 }, lampa: { x: 1066, y: 713, h: 224 }, smrk: { x: 1310, y: 972, h: 338 },
    lavicka: { x: 533, y: 778, h: 88 }, plot: { x: 288, y: 1015, h: 104 },
  },
  /** hranice dříví: u žlutého domu za plotem (vedle dveří), u levé chalupy u rohu podezdívky (vpravo od stromu, aby ji nezakryl) */
  woodD: { x: 1318, y: 551 }, woodA: { x: 364, y: 616 },
  /** odhrnování před plotem levé chalupy (zóna cottage_shoveling ze zadání: x 390–650, y 594–670) */
  shovel: { x0: 400, x1: 615, yNear: 650, yFar: 624 },
};

/** Pohlaví a věk vektorové postavy podle semínka vzhledu (stejně jako vectorPlan / bodyOf). */
const frac = (seed: number, k: number) => { const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
function pickApp(lib: PartLibrary, want: { sex?: 'm' | 'f'; senior?: boolean }, seed: number): CharacterAppearance {
  for (let s = seed; s < seed + 4000; s++) {
    const app = generateGroup(lib, 1, s).appearances[0];
    const sex = frac(app.seed, 2) < 0.5 ? 'f' : 'm', senior = app.seed % 7 === 0;
    if ((!want.sex || want.sex === sex) && (want.senior === undefined || want.senior === senior)) return app;
  }
  throw new Error('vzhled nenalezen');
}

export async function generateVillage(dir: string): Promise<ProjectFile> {
  await fs.rm(dir, { recursive: true, force: true });
  await createProjectDir(dir);
  const meta = JSON.parse(await fs.readFile(path.join(G, 'podklady.json'), 'utf8'));
  const masks = JSON.parse(await fs.readFile(path.join(G, 'masky.json'), 'utf8'));
  const kour: Record<string, [number, number, number, number]> = JSON.parse(await fs.readFile(path.join(G, 'kour.json'), 'utf8'));
  const p = createEmptyProject('Živá zimní vesnička', 22122026);
  p.scene.width = SW; p.scene.height = SH;
  p.scene.depth = { enabled: true, ...VILLAGE.depth };
  p.scene.snowfall = { enabled: true, density: 0.18, wind: 0.04 };
  p.scene.environment = { variableSnow: true, gusts: false, cupSteam: false, stallSteam: false, sources: [], door: VILLAGE.doorRect };
  p.scene.vectorFigures = true; p.scene.paintedHeads = false; p.scene.period = 'village1930'; p.scene.clearedSurface = 'packed';
  const imp = async (file: string, name: string, anchor: Vec2): Promise<AssetEntry> => {
    const a = await importAssetFile(dir, path.join(G, file), 'image'); a.name = name; a.anchor = anchor; a.pixelScale = 1; p.assets.push(a); return a;
  };
  const bg = await imp('pozadi-bez-koure.png', 'Pozadí – zimní vesnička (vyretušované, kouř zvlášť)', { x: 0, y: 0 }); bg.pixelScale = K; p.scene.backgroundAssetId = bg.id;
  const A = {
    strom: await imp('strom-scena.png', 'Listnatý strom', { x: 0.5, y: 1 }), lampa: await imp('lampa-scena.png', 'Lampa', { x: 0.5, y: 1 }),
    smrk: await imp('smrk-scena.png', 'Smrk', { x: 0.5, y: 1 }), lavicka: await imp('lavicka-scena.png', 'Lavička', { x: 0.5, y: 1 }),
    plot: await imp('plot-scena.png', 'Plot', { x: 0.5, y: 1 }),
    mPlot: await imp('maska-plot-zluty.png', 'Maska – plot žlutého domu', { x: 0, y: 1 }),
    mStit: await imp('maska-chalupa-stit.png', 'Maska – štít prostřední chalupy', { x: 0, y: 1 }),
  };
  for (const id of ['builtin_postava_cg', 'builtin_postava_dite']) await addBuiltinAsset('resources/builtin', dir, p, id);
  // sdílené sprity: lopata se sněhem, hromada (odhrnování) a díly sněhuláka (dětská plocha)
  const spr = async (n: string, sub: string) => { const a = await importAssetFile(dir, path.join('grafika/ziva-pozadi', sub, `${n}.png`), 'image'); a.id = `sprite_${n}`; a.name = `Sprite – ${n}`; a.anchor = { x: 0.5, y: 0.5 }; a.pixelScale = 1; p.assets.push(a); };
  for (const n of ['shovel', 'shovel_snow', 'snow_pile']) await spr(n, 'sprites');
  for (const n of ['snowman_base', 'snowman_middle', 'snowman_head', 'snowball', 'carrot', 'scarf', 'coal_0', 'coal_1', 'coal_2', 'coal_3', 'coal_4']) await spr(n, 'sprites_clean');
  const obj = (o: Partial<SceneObject> & Pick<SceneObject, 'id' | 'name' | 'assetId' | 'x' | 'y' | 'scale'>): SceneObject => ({ layer: 'world', zBias: 0, flipX: false, visible: true, locked: false, ...o });
  const integ = () => { const x = defaultIntegration(); x.grade.enabled = false; x.lights.enabled = false; x.snowLip.enabled = false; return x; };
  const pr = VILLAGE.props, sc = (k: keyof typeof pr, m: string) => pr[k].h / meta[m].h;
  const foot = (hw: number, s: number) => [{ x: -hw, y: -5 }, { x: hw, y: -5 }, { x: hw, y: 5 }, { x: -hw, y: 5 }].map((q) => ({ x: Math.round(q.x / s), y: Math.round(q.y / s) }));
  p.objects = [
    obj({ id: 'obj_strom', name: 'Listnatý strom', assetId: A.strom.id, x: pr.strom.x, y: pr.strom.y, scale: sc('strom', 'strom'), integration: integ(), footprint: foot(14, sc('strom', 'strom')) }),
    obj({ id: 'obj_lampa', name: 'Lampa u cesty', assetId: A.lampa.id, x: pr.lampa.x, y: pr.lampa.y, scale: sc('lampa', 'lampa'), integration: integ(), footprint: foot(8, sc('lampa', 'lampa')) }),
    obj({ id: 'obj_smrk', name: 'Smrk v popředí', assetId: A.smrk.id, x: pr.smrk.x, y: pr.smrk.y, scale: sc('smrk', 'smrk'), integration: integ() }),
    obj({ id: 'obj_lavicka', name: 'Lavička', assetId: A.lavicka.id, x: pr.lavicka.x, y: pr.lavicka.y, scale: sc('lavicka', 'lavicka'), integration: integ(), footprint: foot(60, sc('lavicka', 'lavicka')) }),
    obj({ id: 'obj_plot', name: 'Plot v popředí', assetId: A.plot.id, x: pr.plot.x, y: pr.plot.y, scale: sc('plot', 'plot'), integration: integ() }),
    // masky hloubky (výřezy pozadí 1:1 na svém místě; řadí se podle paty předmětu)
    obj({ id: 'obj_maska_plot', name: 'Maska – plot žlutého domu', assetId: A.mPlot.id, x: masks.plot_zluty.x0, y: masks.plot_zluty.y1, scale: K }),
    obj({ id: 'obj_maska_stit', name: 'Maska – štít chalupy', assetId: A.mStit.id, x: masks.chalupa_stit.x0, y: masks.chalupa_stit.y1, scale: K }),
  ];
  // namalovaný kouř z komínů jako samostatné vrstvy (kour.py): pata u komína stojí, vršek se pomalu vlní
  const KOUR: Record<string, [string, number, number]> = { 'kour-levy': ['levé chalupy', 7, 0], 'kour-stredni': ['prostřední chalupy', 5, 2.1], 'kour-pravy': ['žlutého domu', 7, 4.3] };
  for (const [f, [label, amp, phase]] of Object.entries(KOUR)) {
    const a = await imp(`${f}.png`, `Kouř z komína ${label}`, { x: 0, y: 0 }), [x0, y0] = kour[f];
    p.objects.push(obj({ id: `obj_${f.replace('-', '_')}`, name: `Kouř z komína ${label}`, assetId: a.id, x: x0 * K, y: y0 * K, scale: K, layer: 'background', sway: { amp, period: 9 + phase, phase } }));
  }
  // ------------------------------------------------------------------ trasy
  const nodes: NavNode[] = [], edges: NavEdge[] = [];
  const key = (x: number, y: number) => nodes.find((n) => Math.hypot(n.x - x, n.y - y) < 4)?.id;
  const chain = (pts: P2[], pre: string, label: string, portalAt: number[] = []) => {
    let prev: string | null = null;
    pts.forEach(([x, y], i) => {
      let id = key(x, y);
      if (!id) { id = `${pre}${i}`; nodes.push({ id, x, y, name: `${label} ${i}`, portal: x < 0 || x > SW || portalAt.includes(i) || undefined }); }
      if (prev && !edges.some((e) => (e.a === prev && e.b === id) || (e.a === id && e.b === prev))) edges.push({ id: `e${edges.length + 1}`, a: prev, b: id, oneWay: false, narrow: false });
      prev = id;
    });
  };
  chain(VILLAGE.front, 'f', 'Popředí');
  chain(VILLAGE.road, 'r', 'Cesta', [0]); // r0 = za štítem chalupy (maska), skrytý portál
  chain(VILLAGE.yard, 'y', 'Dvorek levé chalupy');
  chain(VILLAGE.link, 'l', 'Přes dětskou plochu');
  nodes.push({ id: 'd_dvere', x: VILLAGE.door.x, y: VILLAGE.door.y, name: 'Dveře žlutého domu', portal: true, door: true });
  chain(VILLAGE.doorYard, 'z', 'Dvorek žlutého domu');
  nodes.find((n) => n.id === 'r0')!.hidden = true;
  p.nav.nodes = nodes; p.nav.edges = edges;
  p.areas = [{ id: 'area_snih', name: 'Sníh', kind: 'snow', polygon: [{ x: 0, y: 410 }, { x: SW, y: 410 }, { x: SW, y: SH }, { x: 0, y: SH }] }];
  // ------------------------------------------------------------------ zóny (dětská plocha Z05, anděl v čerstvém sněhu)
  const R = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  p.zones = [
    { id: 'zone_snehulak', name: 'Dětská plocha – sněhulák', activityType: 'snowman', activityVersion: 1, enabled: true, bounds: R(260, 700, 470, 790), objectRoles: {}, params: { chance: 0.7 } },
    { id: 'zone_koulovacka', name: 'Dětská plocha – koulovačka', activityType: 'snowballFight', activityVersion: 1, enabled: true, bounds: R(240, 700, 640, 820), objectRoles: {}, params: { chance: 0.5, allowAdults: true } },
    { id: 'zone_andel', name: 'Čerstvý sníh – anděl', activityType: 'snowAngel', activityVersion: 1, enabled: true, bounds: R(700, 920, 900, 1000), objectRoles: {}, params: {} },
  ];
  // ------------------------------------------------------------------ obyvatelé (stálé postavy)
  await importBreeds(dir, p, ['dog_collie']);
  const lib = JSON.parse(await fs.readFile('resources/builtin/painted-parts-cg/library.json', 'utf8')) as PartLibrary;
  const kidLib = JSON.parse(await fs.readFile('resources/builtin/painted-parts-child/library.json', 'utf8')) as PartLibrary;
  const pal = { coat: '#9a4a32', hat: '#a8823e', scarf: '#e8dcc4', skin: '#f1c9a5', trousers: '#3a3330' };
  const person = (id: string, name: string, app: CharacterAppearance, start: string, routine: CharacterInstance['routine'], extra: Partial<CharacterInstance> = {}): CharacterInstance =>
    ({ id, name, assetId: app.bodyTemplate?.startsWith('child') ? 'builtin_postava_dite' : 'builtin_postava_cg', startNodeId: start, baseScale: 1, walkSpeed: 52, palette: pal, wander: routine === 'visitor', appearance: app, routine, activities: {}, ...extra });
  p.characters = [
    // domácnost A (levá chalupa): hospodyně s dětmi (dětská plocha), hospodář (odhrnování), děda (procházka)
    person('a_marie', 'Marie (chalupa A)', pickApp(lib, { sex: 'f', senior: false }, 22100), 'y0', 'visitor'),
    person('a_jenik', 'Jeník (chalupa A)', pickApp(kidLib, { sex: 'm' }, 22110), 'y0', 'visitor', { companionId: 'a_marie', companionSide: 1 }),
    person('a_marenka', 'Mařenka (chalupa A)', pickApp(kidLib, { sex: 'f' }, 22117), 'y0', 'visitor', { companionId: 'a_marie', companionSide: -1 }),
    person('a_josef', 'Josef (chalupa A)', pickApp(lib, { sex: 'm', senior: false }, 22130), 'y0', 'shovel', { walkSpeed: 50 }),
    person('a_deda', 'Děda Václav (chalupa A)', pickApp(lib, { sex: 'm', senior: true }, 22140), 'y0', 'visitor', { walkSpeed: 44, gaitProfile: 'elderB', caneSide: 'R' }),
    person('a_dribi', 'Tonda (chalupa A, dříví)', pickApp(lib, { sex: 'm', senior: false }, 22150), 'y0', 'actor'),
    // domácnost D (žlutý dům): hospodyně nosí dříví, hospodář se psem
    person('d_anna', 'Anna (žlutý dům)', pickApp(lib, { sex: 'f', senior: false }, 22200), 'd_dvere', 'actor'),
    person('d_frantisek', 'František (žlutý dům)', pickApp(lib, { sex: 'm', senior: false }, 22210), 'd_dvere', 'visitor', { pet: 'dog', petBreed: 'dog_collie' }),
    person('d_babicka', 'Babička Ludmila (žlutý dům)', pickApp(lib, { sex: 'f', senior: true }, 22220), 'd_dvere', 'visitor', { walkSpeed: 42, gaitProfile: 'elderA' }),
  ];
  // nošení dříví (A02): Anna dveřmi k hranici za plotem a zpět; Tonda zpoza chalupy k podezdívce a zpět
  const V = (q: { x: number; y: number }) => ({ x: q.x, y: q.y });
  p.episodes = [
    { id: 'ep_drivi_d', type: 'wood', actors: ['d_anna'], interval: [140, 280], firstAt: 8, pts: { in: V(VILLAGE.door), door: V(VILLAGE.door), pile: V(VILLAGE.woodD) } },
    { id: 'ep_drivi_a', type: 'wood', actors: ['a_dribi'], interval: [160, 320], firstAt: 40, pts: { in: { x: -70, y: 655 }, pile: V(VILLAGE.woodA) }, paths: { go: [{ x: 80, y: 655 }, { x: 265, y: 650 }], back: [{ x: 265, y: 650 }, { x: 80, y: 655 }] } },
  ];
  // odhrnování (A01): pás před levou chalupou, sníh se hrne doprava na hromadu u plotu prostřední chalupy
  const cam = cameraFor(p.scene), W2 = (x: number, y: number) => toWorld(cam, { x, y });
  { const S = VILLAGE.shovel, a = W2(S.x0, S.yNear), b = W2(S.x1, S.yNear), c = W2(S.x0, S.yFar), h = W2(S.x1, (S.yNear + S.yFar) / 2);
    p.clearings = [{ workerId: 'a_josef', work: { x0: a.X, x1: b.X, z0: a.Z, z1: c.Z }, pileAt: { X: h.X + 0.3, Z: h.Z }, enter: { x: -80, y: 655 }, approach: [{ x: 60, y: 655 }, { x: 265, y: 650 }, { x: 380, y: 652 }], firstDelay: 20, repeat: [180, 360] }]; }
  // kolemjdoucí a hosté (pošťák, sousedé): dobové rekvizity – dříví, nákup, sáňky, balík
  p.crowd = { walkersN: 5, dogs: 0, walkSpeed: 0.9, mix: { none: 40, shopping: 18, coffee: 0, backpack: 0, bakery: 6, gift: 3, parcel: 5, flowers: 2, skates: 0, sled: 10, tree: 2, wood: 14 } };
  // kůň se saněmi (domácnost E) po cestě esem
  addHorseSleigh(p, 'village');
  // ptáci: komíny, hřebeny, ploty, strom, krmítko u dětské plochy
  const L = (id: string, x: number, y: number, gy: number, kind: PerchKind, cap = 1, extra: Partial<BirdPerch> = {}): BirdPerch => ({ id, x, y, gy, kind, cap, ...extra });
  p.birds = {
    enabled: true, density: 1, max: 12, month: 12, daytime: 'day', groupSize: 1, flyby: 1, size: 1.6,
    species: { pigeon: 20, sparrow: 70, blackbird: 45, great_tit: 60, swift: 0 },
    perches: [
      L('komin_a', 105, 250, 600, 'roof'), L('komin_b', 520, 330, 500, 'roof'), L('komin_c', 1110, 365, 540, 'roof'), L('komin_d', 1350, 300, 560, 'roof'),
      ...[30, 70, 110].map((x, i) => L(`plot_a${i}`, x, 552, 625, 'fence')), ...[400, 450, 490].map((x, i) => L(`plot_b${i}`, x, 545, 605, 'fence')),
      ...[1300, 1340, 1400].map((x, i) => L(`plot_d${i}`, x, 540, 595, 'fence')), ...[940, 980].map((x, i) => L(`plot_c${i}`, x, 520, 545, 'fence')),
      ...[[90, 640], [140, 590], [230, 600], [270, 660], [120, 720]].map(([x, y], i) => L(`vetev${i}`, x, y, 896, 'branch')),
      L('lampa', 1066, 500, 713, 'lamp'), L('lavicka', 533, 742, 778, 'fence', 2),
    ],
    grounds: [
      { id: 'g_dvorek', poly: R(40, 640, 560, 700), surface: 'snow', food: 0.25 },
      { id: 'g_cesta', poly: R(880, 580, 1300, 660), surface: 'snow', food: 0.12 },
      { id: 'g_krmitko', poly: R(400, 700, 470, 730), surface: 'snow', food: 0.05 },
      { id: 'g_popredi', poly: R(0, 880, 1200, 1060), surface: 'snow', food: 0.08 },
    ],
    sky: R(0, 0, SW, 120),
    waters: [],
    nests: [],
    feeders: [{ id: 'krmitko', type: 'domek', x: 435, y: 714, gy: 714, fill: 0.8, food: 'mix', seedArea: 'g_krmitko' }],
  };
  p.export = { ...p.export, resolution: '1440x1080', durationSec: 90, chunkSec: 30 };
  await saveProject(dir, p);
  return p;
}

if (process.argv[1]?.includes('generate-vesnicka-demo')) {
  const dir = path.resolve(process.argv[2] ?? 'demo/Zimni-vesnicka.zscena');
  generateVillage(dir).then(() => console.log('Demo vytvořeno:', dir));
}

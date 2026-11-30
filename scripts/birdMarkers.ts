/**
 * Značky pro ptáky v demo scénách (posedy, plochy země, obloha, voda, hnízda, krmítka) – souřadnice
 * v obraze scény 1920 × 1080 podle malovaných pozadí. Použití: generátory scén a doplnění do uložených
 * demo projektů (`npx tsx scripts/birdMarkers.ts` – zapíše jen pole `birds`, nic jiného nemění).
 */
import type { BirdsConfig, BirdPerch, PerchKind } from '../src/core/birds/birds';

const L = (id: string, x: number, y: number, gy: number, kind: PerchKind, cap = 1, extra: Partial<BirdPerch> = {}): BirdPerch => ({ id, x, y, gy, kind, cap, ...extra });
const R = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

/** Horské městečko: kaple, chalupy v dálce, lampy u chodníku, smrk v popředí, sněhové pole */
export const MOUNTAIN_BIRDS: BirdsConfig = {
  enabled: true, density: 1, max: 12, month: 12, daytime: 'dusk', groupSize: 1, flyby: 1,
  species: { pigeon: 40, sparrow: 60, blackbird: 50, great_tit: 60, swift: 50 },
  perches: [
    L('lamp_l', 474, 700, 873, 'lamp'), L('lamp_r', 1549, 700, 849, 'lamp'),
    L('kaple_hreben', 573, 171, 333, 'roof', 2), L('kaple_vez', 597, 93, 333, 'roof'),
    L('chalupa_hreben', 1240, 144, 427, 'roof', 2), L('chalupa_balkon', 1287, 247, 427, 'ledge', 2, { covered: true }),
    L('chalupa_zel', 960, 203, 420, 'roof', 2), L('chalupa_zluta', 1533, 233, 420, 'roof', 2),
    L('stromek1', 1053, 373, 400, 'hedge', 2), L('stromek2', 1300, 400, 420, 'hedge', 2), L('stromek3', 1600, 380, 400, 'hedge', 2),
    L('smrk_spicka', 1880, 545, 1040, 'branch'), L('smrk_v1', 1765, 827, 1040, 'branch'), L('smrk_v2', 1738, 985, 1040, 'branch'),
  ],
  grounds: [
    { id: 'g_chodnik', poly: R(0, 815, 1720, 878), surface: 'paving', food: 0.35 },
    { id: 'g_pole', poly: R(160, 520, 1700, 745), surface: 'snow', food: 0.1 },
    { id: 'g_ves', poly: R(1000, 412, 1900, 440), surface: 'paving', food: 0.3 },
  ],
  sky: R(300, 0, 1920, 90),
  waters: [{ id: 'louze', x: 760, y: 852, r: 0.4 }],
  nests: [
    { id: 'n_rorys', x: 597, y: 127, gy: 333, sp: 'swift', kind: 'roofhole' },
    { id: 'n_vrabec', x: 1333, y: 253, gy: 427, sp: 'sparrow', kind: 'crevice' },
    { id: 'n_kos', x: 1053, y: 373, gy: 400, sp: 'blackbird', kind: 'bush' },
    { id: 'n_konadra', x: 1768, y: 760, gy: 1040, sp: 'great_tit', kind: 'box' },
  ],
  feeders: [{ id: 'domek', type: 'domek', x: 640, y: 760, gy: 760, fill: 0.7, food: 'mix', seedArea: 'g_pole' }],
};

/** Liberec – živý trh: náměstí s radnicí, stánky, lampy, vánoční strom, lavičky (y země posedů těsně před patou objektu – pták se kreslí před ním) */
export const LIBEREC_BIRDS: BirdsConfig = {
  enabled: true, density: 1, max: 14, month: 12, daytime: 'dusk', groupSize: 1, flyby: 1,
  species: { pigeon: 80, sparrow: 60, blackbird: 25, great_tit: 40, swift: 60 },
  perches: [
    L('lampa_l', 127, 100, 864, 'lamp'), L('lampa_p', 1803, 100, 864, 'lamp'), L('lampa_ls', 547, 349, 687, 'lamp'), L('lampa_ps', 1437, 360, 698, 'lamp'),
    L('stanek1', 140, 470, 887, 'roof', 2), L('stanek1b', 300, 480, 887, 'roof', 2), L('stanek2', 433, 513, 755, 'roof', 2), L('stanek3', 613, 520, 678, 'roof', 2),
    L('stanek4', 1413, 513, 692, 'roof', 2), L('stanek5', 1547, 500, 778, 'roof', 2), L('stanek6', 1760, 473, 874, 'roof', 2),
    L('radnice_rimsa1', 867, 440, 620, 'ledge', 3, { covered: true }), L('radnice_rimsa2', 1040, 440, 620, 'ledge', 3, { covered: true }), L('radnice_balkon', 960, 507, 620, 'ledge', 2),
    L('lavicka_l', 147, 827, 1024, 'fence', 2), L('lavicka_p', 1773, 827, 1024, 'fence', 2),
    L('strom1', 1240, 400, 668, 'branch'), L('strom2', 1200, 560, 668, 'branch'), L('strom3', 1280, 587, 668, 'branch'),
  ],
  grounds: [
    { id: 'g_dlazba', poly: [{ x: 720, y: 640 }, { x: 1333, y: 640 }, { x: 1560, y: 1067 }, { x: 440, y: 1067 }], surface: 'paving', food: 0.55 },
    { id: 'g_snih_l', poly: R(40, 1000, 420, 1070), surface: 'snow', food: 0.1 },
  ],
  sky: R(250, 0, 1700, 170),
  waters: [{ id: 'louze', x: 1010, y: 905, r: 0.5 }],
  nests: [
    { id: 'n_rorys', x: 960, y: 260, gy: 620, sp: 'swift', kind: 'roofhole' },
    { id: 'n_holub', x: 880, y: 387, gy: 620, sp: 'pigeon', kind: 'ledge' },
    { id: 'n_vrabec', x: 287, y: 333, gy: 627, sp: 'sparrow', kind: 'crevice' },
  ],
  feeders: [],
};

/**
 * Pastelová kluziště (1, 2, 3 – stejné pozadí): řada domů s komíny a štíty, holé stromy vlevo a vpravo,
 * vánoční strom, lampy, stánek, lavička, koš; ušlapaný sníh mezi domy a ledem, sněhový val vpředu.
 * Led je jen pro bruslaře (ptáci na něm nepřistávají). y země posedů těsně před patou objektu.
 */
export const PASTEL_BIRDS: BirdsConfig = {
  enabled: true, density: 1, max: 14, month: 12, daytime: 'day', groupSize: 1, flyby: 1,
  species: { pigeon: 70, sparrow: 70, blackbird: 35, great_tit: 55, swift: 50 },
  perches: [
    ...[[53, 287], [240, 273], [420, 273], [593, 307], [1193, 320], [1391, 293], [1524, 287]].map(([x, y], i) => L(`komin${i}`, x, y, 727, 'roof', 2)),
    L('stit_l', 340, 327, 727, 'roof'), L('stit_p1', 1287, 320, 727, 'roof'), L('stit_p2', 1560, 320, 727, 'roof'),
    L('balkon', 1660, 353, 727, 'ledge', 3, { covered: true }),
    L('truhlik1', 253, 607, 727, 'ledge', 2), L('truhlik2', 473, 580, 727, 'ledge', 2), L('truhlik3', 1200, 607, 727, 'ledge', 2), L('truhlik4', 1433, 593, 727, 'ledge', 2),
    L('lampa1', 330, 603, 745, 'lamp'), L('lampa2', 700, 603, 743, 'lamp'), L('lampa3', 1235, 603, 743, 'lamp'), L('lampa4', 1560, 606, 747, 'lamp'),
    L('strom_l1', 80, 160, 720, 'branch'), L('strom_l2', 200, 213, 720, 'branch'), L('strom_l3', 120, 307, 720, 'branch'),
    L('strom_p1', 1733, 200, 720, 'branch'), L('strom_p2', 1840, 160, 720, 'branch'), L('strom_p3', 1680, 307, 720, 'branch'),
    L('vanocni1', 907, 440, 723, 'branch'), L('vanocni2', 1013, 400, 723, 'branch'), L('vanocni3', 933, 333, 723, 'branch'),
    L('kerik1', 360, 707, 727, 'hedge', 3), L('kerik2', 1467, 707, 727, 'hedge', 3), L('smrcek', 1633, 667, 727, 'hedge', 2, { fruit: 0.5 }),
    L('stanek', 1787, 613, 801, 'roof', 2), L('lavicka', 40, 733, 765, 'fence', 2), L('kos', 1660, 763, 807, 'fence'),
  ],
  grounds: [
    { id: 'g_nameski', poly: R(0, 705, 1690, 765), surface: 'paving', food: 0.35 },
    { id: 'g_val', poly: R(60, 1015, 1860, 1072), surface: 'snow', food: 0.1 },
  ],
  sky: R(260, 0, 1600, 200),
  nests: [
    { id: 'n_vrabec', x: 1287, y: 347, gy: 727, sp: 'sparrow', kind: 'crevice' },
    { id: 'n_rorys', x: 340, y: 360, gy: 727, sp: 'swift', kind: 'roofhole' },
    { id: 'n_konadra', x: 1773, y: 440, gy: 720, sp: 'great_tit', kind: 'box' },
    { id: 'n_kos', x: 1633, y: 667, gy: 727, sp: 'blackbird', kind: 'bush' },
  ],
  feeders: [{ id: 'domek', type: 'domek', x: 150, y: 1040, gy: 1040, fill: 0.7, food: 'mix', seedArea: 'g_val' }],
};

// doplnění do uložených demo projektů (jen pole birds)
if (process.argv[1]?.endsWith('birdMarkers.ts')) {
  const fs = await import('node:fs/promises');
  for (const [dir, cfg] of [['demo/Horske-mestecko.zscena', MOUNTAIN_BIRDS], ['demo/Liberec-zivy-trh.zscena', LIBEREC_BIRDS], ['demo/Pastelove-kluziste.zscena', PASTEL_BIRDS], ['demo/Pastelove-kluziste-2.zscena', PASTEL_BIRDS], ['demo/Pastelove-kluziste-3.zscena', PASTEL_BIRDS]] as const) {
    const f = `${dir}/project.json`, p = JSON.parse(await fs.readFile(f, 'utf8'));
    p.birds = cfg; await fs.writeFile(f, JSON.stringify(p, null, 2));
    console.log('ptáci doplněni:', dir);
  }
}

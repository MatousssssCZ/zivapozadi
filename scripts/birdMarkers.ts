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

// doplnění do uložených demo projektů (jen pole birds)
if (process.argv[1]?.endsWith('birdMarkers.ts')) {
  const fs = await import('node:fs/promises');
  for (const [dir, cfg] of [['demo/Horske-mestecko.zscena', MOUNTAIN_BIRDS], ['demo/Liberec-zivy-trh.zscena', LIBEREC_BIRDS]] as const) {
    const f = `${dir}/project.json`, p = JSON.parse(await fs.readFile(f, 'utf8'));
    p.birds = cfg; await fs.writeFile(f, JSON.stringify(p, null, 2));
    console.log('ptáci doplněni:', dir);
  }
}

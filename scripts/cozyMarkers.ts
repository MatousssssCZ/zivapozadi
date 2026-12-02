/**
 * Útulnost v demo scénách: okna (automaticky nalezená v pozadí + ručně doplněné výlohy), pata fasád,
 * stmívání, rozsvěcení lamp, světýlka na vánočním stromku.
 * `npx tsx scripts/cozyMarkers.ts` – najde okna v pozadích, uloží je do scripts/data/cozy-windows.json
 * a do uložených demo projektů zapíše jen pole `cozy` (a body světýlek `sparkle` u vánočních stromů).
 * Generátory scén používají `cozyFor()` (čte uložený JSON, nic nehledá).
 */
import { readFileSync, existsSync } from 'node:fs';
import type { CozyConfig, CozyWindow } from '../src/core/cozy/cozy';

const DATA = new URL('./data/cozy-windows.json', import.meta.url);
type Kind = 'street' | 'pastel' | 'tree';
const BASE = { enabled: true, intensity: 0.6, dusk: { enabled: true, seconds: 300, strength: 0.5 }, lampIgnite: true, treeLights: true, silhouettes: true, air: { snowLayers: true, flakeGlow: true, breath: true, haze: 0.6, fog: 0.45 }, unity: { grade: 0.6, shadows: true, soft: true }, pace: { enabled: true, pauses: 0.4, feed: 0.5, sit: 0.2, slow: true, benches: [] as string[] } };
/** ručně doplněná okna, která detekce nenajde (pekařství na ulici má výlohu jiné barvy) */
const EXTRA: Record<string, CozyWindow[]> = {
  street: [{ id: 'vyloha_pekarstvi', x: 812, y: 442, w: 212, h: 80, kind: 'shop' }],
  pastel: [],
};
const GROUND_Y: Record<string, number> = { street: 548, pastel: 727 };

type Data = { street?: CozyWindow[]; pastel?: CozyWindow[]; bulbs?: Record<string, [number, number][]> };
const readData = (): Data => (existsSync(DATA) ? JSON.parse(readFileSync(DATA, 'utf8')) : {});
/** místa k sezení na lavičce ulice (offset v pixelech obrázku lavičky, pohled k divákovi) */
export const STREET_BENCH_SEATS = () => ({ kind: 'generic' as const, points: [-300, 300].map((x, i) => ({ id: `seat${i + 1}`, kind: 'seat' as const, offset: { x, y: 13 }, facing: Math.PI / 2, seatH: 0.72, label: `Místo ${i + 1}` })) });
export function cozyFor(kind: Kind): CozyConfig {
  if (kind === 'tree') return { enabled: true, intensity: 0.6, windows: [], treeLights: true };
  const base = structuredClone(BASE); if (kind === 'street') { base.air.haze = 0.3; base.air.fog = 0.35; base.pace.benches = ['obj_lavicka']; } // domy ulice jsou blízko – jen slabý opar; lavička u lampy
  const cats = kind === 'street' ? [{ window: 'o46', u: 0.3, dir: 1 as const }, { window: 'o48', u: 0.44, dir: -1 as const }] : [];
  return { ...base, cats, windows: [...(readData()[kind] ?? []), ...EXTRA[kind]], groundY: GROUND_Y[kind] };
}
/** body světýlek vánočního stromu (klíč: 'tree' = Liberec, 'strom-radnice' = náměstí s radnicí) */
export const treeBulbs = (key: string): [number, number][] => readData().bulbs?.[key] ?? [];
const BULB_KEY: Record<string, string> = { asset_image_tree_331ccb9a: 'tree', asset_image_strom_a5578c9a: 'strom-radnice' };

// body světýlek pro malované vánoční stromy (u, v v obrázku), nalezené jako malé jasné teplé skvrny
async function findBulbs(file: string): Promise<[number, number][]> {
  const { loadImage, createCanvas } = await import('@napi-rs/canvas');
  const im = await loadImage(file), W = im.width, H = im.height, c = createCanvas(W, H), x = c.getContext('2d');
  x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, W, H).data;
  const pts: [number, number, number][] = [];
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) {
    const k = (y * W + i) * 4, R = d[k], G = d[k + 1], B = d[k + 2], A = d[k + 3];
    if (A < 200 || R < 225 || G < 175) continue;
    const s = (R + G) / 2 - B * 0.6; if (s > 0) pts.push([i, y, s]);
  }
  pts.sort((a, b) => b[2] - a[2]);
  const md = W * 0.028, keep: [number, number, number][] = [];
  for (const p of pts) {
    if (p[1] < H * 0.09) continue; // hvězda na špičce
    if (keep.every((q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > md * md)) keep.push(p);
    if (keep.length >= 110) break;
  }
  return keep.map(([u, v]) => [Math.round((u / W) * 1e4) / 1e4, Math.round((v / H) * 1e4) / 1e4]);
}

if (process.argv[1]?.endsWith('cozyMarkers.ts')) {
  const fs = await import('node:fs/promises');
  const { loadImage, createCanvas } = await import('@napi-rs/canvas');
  const { detectWindows } = await import('../src/core/cozy/cozy');
  const found: Data = { bulbs: {} };
  for (const [kind, dir] of [['street', 'demo/Zasnezena-ulice.zscena'], ['pastel', 'demo/Pastelove-kluziste.zscena']] as const) {
    const p = JSON.parse(await fs.readFile(`${dir}/project.json`, 'utf8')), a = p.assets.find((x: { id: string }) => x.id === p.scene.backgroundAssetId);
    const im = await loadImage(`${dir}/${a.file}`), c = createCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const ws = detectWindows(x.getImageData(0, 0, im.width, im.height).data, im.width, im.height, p.scene.width / im.width, p.scene.height / im.height);
    // ruční výlohy mají přednost – detekované okno, které se s nimi překrývá, vypadne
    found[kind] = ws.filter((w) => !EXTRA[kind].some((e) => w.x < e.x + e.w && e.x < w.x + w.w && w.y < e.y + e.h && e.y < w.y + w.h));
    console.log(kind, 'oken:', found[kind]!.length, '+ ručně', EXTRA[kind].length);
  }
  for (const [dir, id] of [['demo/Liberec-zivy-trh.zscena', 'asset_image_tree_331ccb9a'], ['demo/Namesti-radnice.zscena', 'asset_image_strom_a5578c9a']]) {
    const p = JSON.parse(await fs.readFile(`${dir}/project.json`, 'utf8')), a = p.assets.find((x: { id: string }) => x.id === id);
    found.bulbs![BULB_KEY[id]] = await findBulbs(`${dir}/${a.file}`); console.log('světýlka', id, found.bulbs![BULB_KEY[id]].length);
  }
  await fs.mkdir(new URL('./data/', import.meta.url), { recursive: true });
  await fs.writeFile(DATA, JSON.stringify(found));
  const sets: [string, Kind][] = [['demo/Zasnezena-ulice.zscena', 'street'], ['demo/Pastelove-kluziste.zscena', 'pastel'], ['demo/Pastelove-kluziste-2.zscena', 'pastel'], ['demo/Pastelove-kluziste-3.zscena', 'pastel'],
    ['demo/Liberec-zivy-trh.zscena', 'tree'], ['demo/Kluziste-test.zscena', 'tree'], ['demo/Namesti-radnice.zscena', 'tree'], ['demo/Zivy-trh.zscena', 'tree']];
  for (const [dir, kind] of sets) {
    const f = `${dir}/project.json`, p = JSON.parse(await fs.readFile(f, 'utf8'));
    p.cozy = cozyFor(kind);
    for (const a of p.assets) if (BULB_KEY[a.id]) a.sparkle = found.bulbs![BULB_KEY[a.id]];
    if (kind === 'street') { const b = p.objects.find((o: { id: string }) => o.id === 'obj_lavicka'); if (b) b.interaction = STREET_BENCH_SEATS(); }
    await fs.writeFile(f, JSON.stringify(p, null, 2));
    console.log('útulnost doplněna:', dir);
  }
}

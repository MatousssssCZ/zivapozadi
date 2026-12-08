/**
 * Obrazová kontrola optimalizací: stejné scény, stejné časy, stejný seed → porovnání pixelů s referencí.
 *
 *   npx tsx scripts/frame-diff.ts --uloz [složka]   uloží referenční snímky (PNG, 1920×1080)
 *   npx tsx scripts/frame-diff.ts [složka]          porovná: max. rozdíl, průměr, podíl pixelů > 8 úrovní, PSNR
 *
 * Scény: Pastelové kluziště (útulnost, měkké stíny, mlha, led s odrazy), Zasněžená ulice, Liberec.
 */
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { loadProject } from '../src/node/projectIO';
import { loadNodeImages, createNodeFrameRenderer } from '../src/node/napiRender';
import { Simulation } from '../src/core/sim/simulation';

const save = process.argv.includes('--uloz');
const dir = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '.frame-ref');
await fs.mkdir(dir, { recursive: true });
const scenes = [
  { name: 'kluziste', dir: 'demo/Pastelove-kluziste.zscena', times: [8, 20, 45, 90, 150] },
  { name: 'ulice', dir: 'demo/Zasnezena-ulice.zscena', times: [15, 60] },
  { name: 'liberec', dir: 'demo/Liberec-zivy-trh.zscena', times: [31, 110] },
];
let worst = { psnr: Infinity, name: '' };
for (const sc of scenes) {
  if (!(await fs.stat(sc.dir).catch(() => null))) continue;
  const lp = await loadProject(sc.dir);
  const img = await loadNodeImages(lp);
  const r = createNodeFrameRenderer(lp, img, 1920, 1080);
  const sim = Simulation.create(lp.project, lp.manifests);
  for (const t of sc.times) {
    sim.advanceTo(t);
    const px = r.render(sim, t);
    const file = path.join(dir, `${sc.name}-${t}.png`);
    if (save) { await fs.writeFile(file, r.png()); console.log(`uloženo ${file}`); continue; }
    const ref = await loadImage(file); const c = createCanvas(1920, 1080); c.getContext('2d').drawImage(ref, 0, 0);
    const R = c.getContext('2d').getImageData(0, 0, 1920, 1080).data;
    let max = 0, sum = 0, sq = 0, big = 0, n = 0;
    for (let i = 0; i < R.length; i += 4) for (let k = 0; k < 3; k++) {
      const d = Math.abs(R[i + k] - px[i + k]); if (d > max) max = d; sum += d; sq += d * d; n++; if (d > 8) big++;
    }
    const mse = sq / n, psnr = mse ? 10 * Math.log10(255 * 255 / mse) : Infinity;
    if (psnr < worst.psnr) worst = { psnr, name: `${sc.name}-${t}` };
    console.log(`${`${sc.name} t=${t}`.padEnd(16)} max ${String(max).padStart(3)}  průměr ${(sum / n).toFixed(4)}  >8 úrovní ${(100 * big / n).toFixed(4)} %  PSNR ${psnr === Infinity ? '∞ (shodné)' : psnr.toFixed(1) + ' dB'}`);
  }
}
if (!save) console.log(`nejhorší: ${worst.name} PSNR ${worst.psnr === Infinity ? '∞' : worst.psnr.toFixed(1) + ' dB'}`);

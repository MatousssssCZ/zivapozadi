/**
 * Ukázkový klip Vánočního města od zvoleného času + měření fází (simulace / 2D / 3D / čtení pixelů / kódování).
 * npx tsx scripts/vanocni-mesto-klip.ts --od 70 --delka 30 --out klip.mp4 [--fps 30] [--sirka 1920] [--crf 20]
 * Měření: simulace = advanceTo, 2D = vykreslení snímku bez 3D tramvaje, 3D = rasterizace tramvají (TRAM3D_STATS),
 * čtení = getImageData, kódování = čekání na zápis do FFmpeg (běží souběžně v samostatném procesu).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { loadProject } from '../src/node/projectIO';
import { loadNodeImages, createNodeFrameRenderer } from '../src/node/napiRender';
import { Simulation } from '../src/core/sim/simulation';
import { TRAM3D_STATS } from '../src/core/render/tram3dRender';
import { locateFfmpeg } from '../src/node/ffmpeg';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const dir = path.resolve(arg('--scena', 'demo/Vanocni-mesto.zscena'));
const t0 = Number(arg('--od', '0')), dur = Number(arg('--delka', '30')), fps = Number(arg('--fps', '30')), W = Number(arg('--sirka', '1920')), H = Math.round((W * 9) / 16);
const out = path.resolve(arg('--out', 'mesto.mp4'));
const lp = await loadProject(dir);
const sim = Simulation.create(lp.project, lp.manifests);
const r = createNodeFrameRenderer(lp, await loadNodeImages(lp), W, H);
let a = performance.now(); sim.advanceTo(t0); const warm = performance.now() - a;
const ff = spawn(locateFfmpeg()!.path, ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', arg('--crf', '20'), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const write = (buf: Uint8Array) => new Promise<void>((res) => { if (ff.stdin.write(buf)) res(); else ff.stdin.once('drain', () => res()); });
const N = Math.round(dur * fps), acc = { sim: 0, draw: 0, d3: 0, read: 0, enc: 0 };
const wall0 = performance.now();
for (let i = 0; i < N; i++) {
  const t = t0 + i / fps;
  a = performance.now(); sim.advanceTo(t); acc.sim += performance.now() - a;
  const m3 = TRAM3D_STATS.msTotal;
  a = performance.now(); r.renderDraw(sim, t); acc.draw += performance.now() - a; acc.d3 += TRAM3D_STATS.msTotal - m3;
  a = performance.now(); const px = r.readPixels(); acc.read += performance.now() - a;
  a = performance.now(); await write(Buffer.from(px)); acc.enc += performance.now() - a;
  if (i % (fps * 10) === 0) console.log(`snímek ${i}/${N} (t = ${t.toFixed(1)} s)`);
}
ff.stdin.end();
a = performance.now(); await new Promise((res) => ff.on('close', res)); acc.enc += performance.now() - a;
const wall = performance.now() - wall0, per = (v: number) => +(v / N).toFixed(1);
const rep = {
  klip: path.basename(out), od: t0, delka: dur, fps, rozliseni: `${W}x${H}`, snimku: N, nahrati_do_startu_ms: Math.round(warm),
  ms_na_snimek: { simulace: per(acc.sim), vykresleni_2d_bez_3d: per(acc.draw - acc.d3), tramvaj_3d: per(acc.d3), cteni_pixelu: per(acc.read), kodovani_cekani: per(acc.enc), celkem: per(wall) },
  realny_cas_k_delce: +(wall / 1000 / dur).toFixed(2), halda_MB: Math.round(process.memoryUsage().heapUsed / 1048576), rss_MB: Math.round(process.memoryUsage().rss / 1048576),
};
console.log(JSON.stringify(rep, null, 2));
await fs.writeFile(out.replace(/\.mp4$/, '.json'), JSON.stringify(rep, null, 2));

/**
 * Benchmark exportu po fázích (stejná simulace, renderer a enkodér jako export z příkazové řádky / aplikace).
 *
 *   npx tsx scripts/bench-render.ts [scéna] [--res 1920x1080] [--fps 30] [--frames 90] [--start 20]
 *        [--encode cpu|gpu|none] [--diag] [--json out.json] [--prof]
 *
 * Fáze na snímek (ms, medián / p95 / max):
 *   sim      – posun simulace na čas snímku (deterministicky podle indexu snímku)
 *   draw     – volání kreslení (JS + záznam příkazů do Skia)
 *   raster   – skutečné vykreslení pixelů (vynucené čtením 1 px; Skia kreslí odloženě)
 *   readback – zkopírování celého snímku do paměti (getImageData)
 *   encode   – čekání na převzetí snímku enkodérem (FFmpeg běží souběžně v jiném procesu)
 * Na konci: dokončení kódování, spojení (zápis výsledného souboru), propustnost, paměť a GC.
 * --diag: navíc vypínání skupin prvků (diagnostika podílu – ne optimalizace).
 * --prof: rozpad kreslení na sekce (zapne měření v rendereru; vynucuje vykreslení po sekcích ⇒ pomalejší celkem).
 */
import path from 'node:path';
import os from 'node:os';
import { promises as fs } from 'node:fs';
import { PerformanceObserver, performance } from 'node:perf_hooks';
import { loadProject } from '../src/node/projectIO';
import { loadNodeImages, createNodeFrameRenderer } from '../src/node/napiRender';
import { Simulation } from '../src/core/sim/simulation';
import { planExport } from '../src/core/export/plan';
import { NodeEncoderHost } from '../src/node/exportHost';
import { locateFfmpeg } from '../src/node/ffmpeg';
import { renderProf } from '../src/core/render/renderProf';
import type { ProjectFile, ExportResolution } from '../src/core/model/types';

const arg = (n: string, d?: string) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (n: string) => process.argv.includes('--' + n);
const scene = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'Pastelove-kluziste';
const dir = path.resolve(scene.includes('/') ? scene : `demo/${scene}.zscena`);
const RES = arg('res', '1920x1080')!, FPS = Number(arg('fps', '30')), FRAMES = Number(arg('frames', '90')), START = Number(arg('start', '20'));
const ENC = arg('encode', 'cpu') as 'cpu' | 'gpu' | 'none';
const [W, H] = RES.split('x').map(Number);

const stats = (a: number[]) => { const s = [...a].sort((x, y) => x - y), q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; const mean = a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); return { mean, p50: q(0.5), p95: q(0.95), max: s[s.length - 1] ?? 0 }; };
const fmt = (o: { mean: number; p50: number; p95: number; max: number }) => `${o.mean.toFixed(1).padStart(7)} ${o.p50.toFixed(1).padStart(7)} ${o.p95.toFixed(1).padStart(7)} ${o.max.toFixed(1).padStart(7)}`;

let gcMs = 0, gcN = 0;
new PerformanceObserver((l) => { for (const e of l.getEntries()) { gcMs += e.duration; gcN++; } }).observe({ entryTypes: ['gc'] });

async function prep(mut?: (p: ProjectFile) => void) {
  const t0 = performance.now(); const lp = await loadProject(dir); mut?.(lp.project);
  const t1 = performance.now(); const images = await loadNodeImages(lp);
  const t2 = performance.now(); const sim = Simulation.create(lp.project, lp.manifests);
  const t3 = performance.now(); sim.advanceTo(START);
  const t4 = performance.now();
  return { lp, images, sim, t: { load: t1 - t0, decode: t2 - t1, init: t3 - t2, warmSim: t4 - t3 } };
}

/** Jeden běh: N snímků od času START (sim → kreslení → raster → čtení → enkodér). */
async function run(label: string, mut?: (p: ProjectFile) => void, encode: 'cpu' | 'gpu' | 'none' = ENC, frames = FRAMES) {
  const P = await prep(mut);
  const { lp, images, sim } = P;
  const fr = createNodeFrameRenderer(lp, images, W, H);
  const ctx = fr.canvas.getContext('2d');
  let host: NodeEncoderHost | null = null, out = '';
  if (encode !== 'none') {
    const ff = locateFfmpeg(); if (!ff) throw new Error('FFmpeg nenalezen');
    const ex = lp.project.export; ex.resolution = RES as ExportResolution; ex.fps = FPS as never; ex.durationSec = frames / FPS; ex.durationMode = 'manual'; ex.audioAssetId = null; ex.encoder = encode; ex.chunkSec = 3600; ex.container = 'mp4';
    out = path.join(os.tmpdir(), `bench_${process.pid}_${label.replace(/\W+/g, '_')}.mp4`);
    host = new NodeEncoderHost(ff.path, out, lp.dir);
    const plan = planExport(lp.project);
    await host.prepare(plan); await host.beginChunk(0);
  }
  const ph = { sim: [] as number[], draw: [] as number[], raster: [] as number[], readback: [] as number[], encode: [] as number[], total: [] as number[] };
  const gc0 = gcMs, gcn0 = gcN, rss: number[] = [], heap: number[] = [];
  const t0 = performance.now();
  for (let f = 0; f < frames; f++) {
    const time = START + f / FPS;
    const a = performance.now(); sim.advanceTo(time);
    const b = performance.now(); fr.renderDraw(sim, time);
    const c = performance.now(); ctx.getImageData(0, 0, 1, 1); // vynutí dokreslení (Skia kreslí odloženě)
    const d = performance.now(); const px = fr.readPixels();
    const e = performance.now(); if (host) await host.writeFrame(px, 0);
    const g = performance.now();
    ph.sim.push(b - a); ph.draw.push(c - b); ph.raster.push(d - c); ph.readback.push(e - d); ph.encode.push(g - e); ph.total.push(g - a);
    if (f % 10 === 0) { const m = process.memoryUsage(); rss.push(m.rss / 1e6); heap.push(m.heapUsed / 1e6); }
  }
  const tLoop = performance.now() - t0;
  let tEnd = 0, tMux = 0, size = 0;
  if (host) {
    const a = performance.now(); await host.endChunk(0); tEnd = performance.now() - a;
    const b = performance.now(); await host.finalize(); tMux = performance.now() - b;
    size = (await fs.stat(out)).size; await fs.rm(out, { force: true });
  }
  const wall = tLoop + tEnd + tMux;
  const half = Math.floor(frames / 2), first = stats(ph.total.slice(0, half)).mean, second = stats(ph.total.slice(half)).mean;
  return { label, prep: P.t, ph: Object.fromEntries(Object.entries(ph).map(([k, v]) => [k, stats(v)])), tLoop, tEnd, tMux, wall, fps: frames / (wall / 1000), size, gcMs: gcMs - gc0, gcN: gcN - gcn0, rssMax: Math.max(...rss), heapMin: Math.min(...heap), heapMax: Math.max(...heap), drift: second / first, agents: sim.state.agents.filter((x) => !x.hidden).length };
}

function report(r: Awaited<ReturnType<typeof run>>) {
  console.log(`\n== ${r.label} == ${W}×${H} @ ${FPS} fps, ${FRAMES} snímků od ${START} s, viditelných postav ${r.agents}, enkodér ${ENC}`);
  console.log(`příprava: načtení ${r.prep.load.toFixed(0)} ms, dekódování obrázků ${r.prep.decode.toFixed(0)} ms, inicializace ${r.prep.init.toFixed(0)} ms, simulace do startu ${r.prep.warmSim.toFixed(0)} ms`);
  console.log('fáze (ms/snímek)    průměr  medián     p95     max');
  for (const [k, v] of Object.entries(r.ph)) console.log(`  ${k.padEnd(16)} ${fmt(v)}`);
  console.log(`smyčka ${(r.tLoop / 1000).toFixed(1)} s, dokončení kódování ${(r.tEnd / 1000).toFixed(2)} s, spojení ${(r.tMux / 1000).toFixed(2)} s → celkem ${(r.wall / 1000).toFixed(1)} s = ${r.fps.toFixed(2)} sn/s; soubor ${(r.size / 1e6).toFixed(1)} MB`);
  console.log(`paměť: RSS max ${r.rssMax.toFixed(0)} MB, heap ${r.heapMin.toFixed(0)}–${r.heapMax.toFixed(0)} MB; GC ${r.gcN}× ${r.gcMs.toFixed(0)} ms; zpomalování (2. pol./1. pol.) ${r.drift.toFixed(2)}×`);
}

const results: unknown[] = [];
console.log(`prostředí: ${os.cpus()[0]?.model} ×${os.cpus().length}, ${(os.totalmem() / 1e9).toFixed(0)} GB, Node ${process.version}, ${os.platform()}; scéna ${scene}`);
const base = await run('celá scéna'); report(base); results.push(base);
if (flag('prof')) {
  renderProf.on = true; renderProf.totals = {}; renderProf.counts = {};
  await run('rozpad', undefined, 'none');
  console.log('\nrozpad kreslení (ms/snímek, vč. vykreslení pixelů sekce; měření samo přidává režii):');
  for (const [k, v] of Object.entries(renderProf.totals).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(28)} ${(v / FRAMES).toFixed(1).padStart(7)}  (${(renderProf.counts[k] / FRAMES).toFixed(1)}×/snímek)`);
  renderProf.on = false;
}
if (flag('diag')) {
  const V: [string, (p: ProjectFile) => void][] = [
    ['bez lidí a zvířat', (p) => { p.crowd = { ...(p.crowd ?? {}), walkersN: 0, skatersN: 0, walkers: 0, skaters: 0, dogs: 0, cats: 0 }; }],
    ['bez psů a koček', (p) => { p.crowd = { ...(p.crowd ?? {}), dogs: 0, cats: 0 }; }],
    ['bez sněžení', (p) => { p.scene.snowfall.enabled = false; }],
    ['bez útulnosti (světlo, mlha, okna)', (p) => { if (p.cozy) (p.cozy as { enabled?: boolean }).enabled = false; }],
    ['bez ptáků', (p) => { if (p.birds) (p.birds as { enabled?: boolean }).enabled = false; }],
    ['bez koně', (p) => { delete p.horseSleigh; }],
    ['bez prostředí (kouř, pára)', (p) => { p.scene.environment = undefined; }],
  ];
  for (const [l, fn] of V) { const r = await run(l, fn, 'none', Math.min(FRAMES, 45)); console.log(`${l.padEnd(36)} sim ${r.ph.sim.mean.toFixed(1)} + draw ${r.ph.draw.mean.toFixed(1)} + raster ${r.ph.raster.mean.toFixed(1)} + readback ${r.ph.readback.mean.toFixed(1)} = ${r.ph.total.mean.toFixed(1)} ms/snímek (postav ${r.agents})`); results.push(r); }
}
if (arg('json')) await fs.writeFile(arg('json')!, JSON.stringify({ scene, RES, FPS, FRAMES, START, ENC, results }, null, 1));
process.exit(0);

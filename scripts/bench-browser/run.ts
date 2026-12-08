/**
 * Benchmark kreslení v Chromiu (stejný renderer jako export v aplikaci / prohlížeči):
 *   npx tsx scripts/bench-browser/run.ts [scéna] [--workers 1,3] [--frames 60] [--gpu] [--read]
 * Vypíše ms/snímek v jednom vlákně a propustnost (snímků/s) při N vláknech (zahrnuje i simulaci od začátku).
 *   --ab ",X:odrazy,X:mlha"  prokládané varianty na stejných snímcích ve stejném vlákně (medián ms/snímek);
 *                            prázdná = výchozí; přepínače: X:postavy X:stiny X:odrazy X:koleje X:stopy X:dech
 *                            X:snih X:mlha X:zare X:noacc X:det0 (viz abl() v renderProf.ts)
 *   --mut odrazy|mlha|…      úprava projektu před měřením; --profile profil CPU (CDP) v hlavním vlákně
 * Stroj s proměnlivým výkonem: porovnávejte jen prokládané varianty (--ab), ne oddělené běhy.
 */
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { promises as fs } from 'node:fs';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { loadProject, resolveInside } from '../../src/node/projectIO';
import { rigImageKey } from '../../src/core/render/rigRenderer';
const arg = (n: string, d?: string) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const scene = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'Pastelove-kluziste';
const lp = await loadProject(path.resolve(`demo/${scene}.zscena`));
const out = await fs.mkdtemp(path.join(os.tmpdir(), 'zs-bench-'));
const files = new Map<string, string>(), images: [string, string][] = [];
const add = (key: string, abs: string) => { const u = `f/${files.size}${path.extname(abs)}`; files.set(u, abs); images.push([key, u]); };
for (const a of lp.project.assets) if (a.kind === 'image' && !lp.missingAssets.includes(a.id)) add(a.id, resolveInside(lp.dir, a.file));
const seen = new Set<string>();
for (const m of Object.values(lp.manifests)) { if (!m.rigLibrary || m.rigLibraryDir === undefined) continue; for (const p of m.rigLibrary.parts) for (const f of [p.texture, p.mask]) { if (!f) continue; const k = rigImageKey(m.rigLibraryDir, f); if (seen.has(k)) continue; seen.add(k); add(k, resolveInside(lp.dir, `${m.rigLibraryDir}/${f}`)); } }
await fs.writeFile(path.join(out, 'data.json'), JSON.stringify({ project: lp.project, manifests: lp.manifests, images }));
await build({ entryPoints: { page: 'scripts/bench-browser/page.ts', worker: 'scripts/bench-browser/worker.ts' }, bundle: true, outdir: out, format: 'esm', target: 'es2022', minify: !process.argv.includes('--profile'), logLevel: 'error' });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><script type="module" src="page.js"></script>');
const srv = http.createServer(async (req, res) => {
  const u = decodeURIComponent((req.url ?? '/').split('?')[0].slice(1)) || 'index.html';
  const p = files.get(u) ?? path.join(out, path.basename(u));
  try { const b = await fs.readFile(p); res.writeHead(200, { 'content-type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = (srv.address() as { port: number }).port;
// Playwright: z projektu, jinak globálně nainstalovaný (není závislostí projektu)
const req = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pw: any;
try { pw = req('playwright'); } catch { pw = req(path.join(execSync('npm root -g').toString().trim(), 'playwright')); }
const { chromium } = pw;
const browser = await chromium.launch({ args: process.argv.includes('--gpu') ? ['--enable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [] });
const page = await browser.newPage();
page.on('pageerror', (e: Error) => console.error('chyba stránky:', e.message));
const frames = Number(arg('frames', '60'));
if (process.argv.includes('--profile')) {
  // profil kreslení v hlavním vlákně stránky (CDP), souhrn vlastního času funkcí
  await page.goto(`http://localhost:${port}/?main=1&frames=${frames}&start=${arg('start', '20')}&read=1`);
  await page.waitForFunction(() => (window as any).__ready, null, { timeout: 600000, polling: 300 });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  await page.evaluate(() => (window as any).__go());
  const r = await page.waitForFunction(() => (window as any).__res, null, { timeout: 900000, polling: 500 }).then((h: { jsonValue(): Promise<unknown> }) => h.jsonValue()) as { perFrame: number };
  const { profile } = await cdp.send('Profiler.stop') as { profile: { nodes: { id: number; callFrame: { functionName: string; url: string }; children?: number[] }[]; samples: number[]; timeDeltas: number[] } };
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), self: Record<string, number> = {}; let tot = 0;
  profile.samples.forEach((s, i) => { const n = byId.get(s)!; const k = n.callFrame.functionName || '(anon)'; self[k] = (self[k] ?? 0) + profile.timeDeltas[i]; tot += profile.timeDeltas[i]; });
  console.log(`hlavní vlákno: ${r.perFrame.toFixed(1)} ms/snímek; vlastní čas funkcí:`);
  for (const [k, v] of Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, Number(arg('top', '35')))) console.log(`  ${(100 * v / tot).toFixed(1).padStart(5)} %  ${k}`);
  await browser.close(); srv.close(); process.exit(0);
}
for (const n of (arg('workers', '1,3') ?? '1').split(',').map(Number)) {
  await page.goto(`http://localhost:${port}/?workers=${n}&frames=${frames}&start=${arg('start', '20')}&gpu=${process.argv.includes('--gpu') ? 1 : 0}&read=${process.argv.includes('--read') ? 1 : 0}&mut=${arg('mut', '')}&helpers=${arg('helpers', '')}&ab=${encodeURIComponent(arg('ab', '') ?? '')}`);
  const r = await page.waitForFunction(() => (window as unknown as { __res?: unknown }).__res, null, { timeout: 900000, polling: 500 }).then((h: { jsonValue(): Promise<unknown> }) => h.jsonValue()) as { wall: number; perFrame: number; fps: number; res: { n: number; js: number; sim: number; ab?: Record<string, number> }[] };
  if (arg('ab')) { console.log('A/B (medián ms/snímek, prokládaně):', JSON.stringify(r.res[0].ab)); continue; }
  const R = r.res.reduce((a, x) => ({ n: a.n + x.n, js: a.js + x.js, sim: a.sim + x.sim }), { n: 0, js: 0, sim: 0 });
  console.log(`${scene}${arg('mut') ? ' bez ' + arg('mut') : ''}: ${n} vláken → kreslení ${r.perFrame.toFixed(1)} ms/snímek (z toho volání kreslení ${(R.js / R.n).toFixed(1)}, simulace ${(R.sim / R.n).toFixed(1)}) (ve vlákně), propustnost ${r.fps.toFixed(2)} snímků/s (vč. simulace od 0 s a startu vláken)`);
}
await browser.close(); srv.close(); await fs.rm(out, { recursive: true, force: true });

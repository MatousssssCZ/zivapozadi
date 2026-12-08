// Stránka benchmarku: načte scénu (připravenou skriptem), spustí N kreslících vláken prokládaně (jako export) a změří propustnost.
const q = new URLSearchParams(location.search);
(async () => {
  const data = await (await fetch('data.json')).json();
  const imgs: [string, ImageBitmap][] = await Promise.all(data.images.map(async ([k, url]: [string, string]) => [k, await createImageBitmap(await (await fetch(url)).blob())]));
  const N = Number(q.get('workers') ?? 1), frames = Number(q.get('frames') ?? 60), gpu = q.get('gpu') === '1', read = q.get('read') === '1';
  if (q.get('main') === '1') { const { runBench } = await import('./bench'); (window as any).__ready = true; await new Promise((r) => ((window as any).__go = r)); const t1 = performance.now(); const r = runBench({ project: data.project, manifests: data.manifests, imgs, W: 1920, H: 1080, fps: 30, offset: 0, stride: 1, frames, start: Number(q.get('start') ?? 20), gpu, read }); (window as any).__res = { wall: performance.now() - t1, perFrame: r.draw / r.n, fps: r.n / ((performance.now() - t1) / 1000), res: [r] }; return; }
  const t0 = performance.now();
  const res = await Promise.all(Array.from({ length: N }, (_, k) => new Promise<{ n: number; draw: number; wall: number }>((resolve) => {
    const w = new Worker('worker.js'); w.onmessage = (e) => { resolve(e.data); w.terminate(); };
    const copy = imgs.map(([key, b]) => [key, b] as [string, ImageBitmap]); // ImageBitmap se kopíruje strukturovaně
    w.postMessage({ project: data.project, manifests: data.manifests, imgs: copy, W: 1920, H: 1080, fps: 30, offset: k, stride: N, frames, start: Number(q.get('start') ?? 20), gpu, read, mut: q.get('mut') ?? '', helpers: q.get('helpers') ?? '', ab: q.get('ab') ?? '' });
  })));
  const wall = performance.now() - t0;
  (window as unknown as { __res: unknown }).__res = { wall, perFrame: res.reduce((a, r) => a + r.draw, 0) / res.reduce((a, r) => a + r.n, 0), fps: frames / (wall / 1000), res };
})();

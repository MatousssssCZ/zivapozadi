/**
 * Kontrola 3D tramvaje: postaví procedurální model, uloží GLB, počty trojúhelníků a kontrolní náhledy
 * (přední 3/4, zadní 3/4, bok s otevřenými dveřmi). Náhled ve scéně dělá scripts/vanocni-mesto-check.ts.
 * Spuštění: npx tsx scripts/tram3d-check.ts [cílová složka = grafika/vanocni-mesto/tramvaj]
 */
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { buildTram, tramDyn, TRAM } from '../src/core/r3d/tramModel';
import { renderModel, lookAtView, poseMatrix } from '../src/core/r3d/raster';
import { toGLB } from '../src/core/r3d/glb';
import { triCount, ident, type Node3 } from '../src/core/r3d/mesh';

const OUT = path.resolve(process.argv[2] ?? 'grafika/vanocni-mesto/tramvaj');

async function main() {
  await fs.mkdir(OUT, { recursive: true });
  const t0 = performance.now();
  const { root, mats, doorPivots } = buildTram();
  const tBuild = performance.now() - t0;
  const counts: Record<string, number> = {};
  const walk = (n: Node3) => { counts[n.name] = triCount(n); n.children.forEach(walk); };
  walk(root);
  const glb = toGLB(root, mats);
  await fs.writeFile(path.join(OUT, 'tramvaj.glb'), glb);
  const W = 1600, H = 1000;
  const views: { file: string; eye: [number, number, number]; target: [number, number, number]; open?: boolean; fov: number }[] = [
    { file: 'nahled-predni-34.png', eye: [10.5, 3.6, 6.2], target: [0.6, 1.5, 0], fov: 42 },
    { file: 'nahled-zadni-34.png', eye: [-10.5, 4.2, -6.4], target: [-0.6, 1.5, 0], fov: 42 },
    { file: 'nahled-bok-dvere.png', eye: [1.2, 2.3, 11.5], target: [1.2, 1.5, 0], fov: 46, open: true },
  ];
  const timings: Record<string, number> = {};
  for (const v of views) {
    const view = lookAtView(v.eye, v.target, v.fov, W, H);
    const dyn = tramDyn(doorPivots, { wheel: 0.4, doorLeftFront: v.open ? 1 : 0, doorLeftRear: v.open ? 0.55 : 0 });
    const t1 = performance.now();
    const r = renderModel(root, poseMatrix(0, 0, 0), mats, view, { ss: 3, dyn, light: { dir: [-0.45, 0.75, 0.45], key: 0.45, sky: [0.66, 0.68, 0.72], ground: [0.56, 0.53, 0.5] } });
    timings[v.file] = Math.round(performance.now() - t1);
    const c = createCanvas(W, H), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#c9c6bf'); g.addColorStop(0.62, '#b8b3aa'); g.addColorStop(0.63, '#e9eaee'); g.addColorStop(1, '#d9dbe0');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // koleje pod vozem (orientačně)
    x.strokeStyle = 'rgba(70,60,50,0.55)'; x.lineWidth = 2;
    for (const z of [-0.5, 0.5]) { x.beginPath(); for (let k = -14; k <= 14; k += 0.5) { const p = projectPt(view, [k, 0, z]); if (!p) continue; if (k === -14) x.moveTo(p[0], p[1]); else x.lineTo(p[0], p[1]); } x.stroke(); }
    if (r) { const im = x.createImageData(r.w, r.h); im.data.set(r.rgba); const tmp = createCanvas(r.w, r.h); tmp.getContext('2d').putImageData(im, 0, 0); x.drawImage(tmp, r.x0, r.y0); }
    x.fillStyle = '#2a2a2a'; x.font = '22px sans-serif'; x.fillText(`${v.file.replace('.png', '')} – ${r?.tris ?? 0} trojúhelníků, ${timings[v.file]} ms (ss 3, ${W}×${H})`, 20, 34);
    await fs.writeFile(path.join(OUT, v.file), c.toBuffer('image/png'));
  }
  const report = { triangles: { total: triCount(root), farLOD: triCount(root, true), byNode: counts }, glbBytes: glb.length, buildMs: Math.round(tBuild), renderMs: timings, dims: TRAM };
  await fs.writeFile(path.join(OUT, 'tramvaj-info.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ ...report, triangles: { total: report.triangles.total, farLOD: report.triangles.farLOD } }));
  void ident;
}
function projectPt(v: ReturnType<typeof lookAtView>, p: [number, number, number]): [number, number] | null {
  const R = v.R, x = R[0] * p[0] + R[1] * p[1] + R[2] * p[2] + R[3], y = R[4] * p[0] + R[5] * p[1] + R[6] * p[2] + R[7], z = R[8] * p[0] + R[9] * p[1] + R[10] * p[2] + R[11];
  return z > 0.1 ? [v.cx + (v.f * x) / z, v.cy + (v.f * y) / z] : null;
}
main();

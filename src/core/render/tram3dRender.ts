/**
 * 3D tramvaje ve 2D scéně (Vánoční město).
 *
 * Každý vůz se vykreslí softwarovým rasterizérem (r3d/raster.ts) do výřezu s hloubkou každého
 * pixelu. Pro správné prolnutí s 2D položkami (postavy, lampy, pes …, řazené podle paty na zemi) se
 * pixely vozu rozdělí do vrstev přesně v hloubkách těch položek, které do rozsahu hloubky vozu
 * padají: pixel s hloubkou d se kreslí po všech položkách dál než d a před všemi bližšími.
 * Kulisa (stromy nad hřbetem ulice) skryje pixely dál než zMin uvnitř svého mnohoúhelníku.
 * Trolej: tenká čára v pozadí + úseky nad vozem (rasterizér je kreslí jen tam, kde jsou blíž).
 */
import type { ProjectFile } from '../model/types';
import type { Simulation } from '../sim/simulation';
import type { Camera } from '../scene/camera';
import { toScreen } from '../scene/camera';
import { buildTram, tramDyn, TRAM, TRAM_PAX } from '../r3d/tramModel';
import { renderModel, sceneView, poseMatrix, type RenderOut } from '../r3d/raster';
import type { Node3, Material } from '../r3d/mesh';
import { carPose, lineGeo, lineAt, tram3dActive, type Tram3dCar, type Tram3dLine, type WPt } from '../sim/tram3d';
import { getCanvasFactory } from './rigRenderer';

type Ctx = CanvasRenderingContext2D;
type Item = { key: number; tie: number; draw: () => void; cat?: string };
let MODEL: { root: Node3; mats: Material[]; doorPivots: ReturnType<typeof buildTram>['doorPivots'] } | null = null;
export const tramModel = () => (MODEL ??= buildTram());

/** Statistika posledního snímku (měření výkonu): ms rasterizace a počet trojúhelníků. */
export const TRAM3D_STATS = { ms: 0, tris: 0, frames: 0, msTotal: 0 };
/** Cache vykreslení stojícího vozu (stejná póza a dveře = stejné pixely). */
const cache = new Map<number, { key: string; out: RenderOut | null }>();

const inPoly = (x: number, y: number, poly: { x: number; y: number }[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1e-9) + a.x) c = !c; }
  return c;
};

export function carWorld(line: Tram3dLine, car: Tram3dCar) { return carPose(line, car.s); }

/** Bod modelu vozu (x vpřed, y nahoru, z doleva) → svět (X, Z) a výška. */
export function carPoint(line: Tram3dLine, car: Tram3dCar, x: number, y: number, z: number): { X: number; Z: number; H: number } {
  const P = carPose(line, car.s), c = Math.cos(P.hd), s = Math.sin(P.hd);
  return { X: P.X + x * c - z * s, Z: P.Z + x * s + z * c, H: y };
}

function renderCar(project: ProjectFile, cam: Camera, line: Tram3dLine, car: Tram3dCar, wires: boolean): RenderOut | null {
  const M = tramModel(), P = carPose(line, car.s), W = project.scene.width, H = project.scene.height;
  const side = line.doorSide ?? 'left', d = car.door;
  const dyn = tramDyn(M.doorPivots, { wheel: car.wheel, doorLeftFront: side === 'left' ? d : 0, doorRightFront: side === 'right' ? d : 0 });
  const far = P.Z > 75;
  // cestující na plošině: ještě nevystoupivší (místa alighted+1..nAlight) a už nastoupivší (1..boardedIn)
  const hide = new Set<string>(), sd = side === 'left' ? 'L' : 'R', inn = car.boardedIn ?? 0;
  for (const s2 of ['L', 'R']) for (let i = 1; i <= TRAM_PAX.length; i++) {
    const on = s2 === sd && ((i > car.alighted && i <= car.nAlight) || i <= inn);
    if (!on) hide.add(`Pax${s2}_${i}`);
  }
  const ck = `${car.s.toFixed(3)}|${d.toFixed(3)}|${car.wheel.toFixed(3)}|${far}|${[...hide].join(',')}`;
  const hit = cache.get(car.id); if (hit && hit.key === ck) return hit.out;
  const view = sceneView(cam, W, H);
  // trolej nad vozem (jen úsek kolem vozu)
  const lines: { a: [number, number, number]; b: [number, number, number]; widthPx: number; color: [number, number, number] }[] = [];
  if (wires) {
    const g = lineGeo(line), wh = project.tram3d?.wireH ?? TRAM.wireH;
    for (let s = car.s - 8; s < car.s + 8; s += 2) { const A = lineAt(g, s), B = lineAt(g, s + 2); lines.push({ a: [A.X, wh, A.Z], b: [B.X, wh, B.Z], widthPx: Math.max(0.8, 1.3 * (60 / A.Z)), color: [0.16, 0.15, 0.14] }); }
  }
  const t0 = performance.now();
  const out = renderModel(M.root, poseMatrix(P.X, P.Z, P.hd), M.mats, view, { ss: 2, dyn, lodFar: far, lines, hide });
  const ms = performance.now() - t0;
  TRAM3D_STATS.ms += ms; TRAM3D_STATS.tris += out?.tris ?? 0;
  // kulisa: skrýt vzdálené pixely v mnohoúhelníku (stromy, hřbet ulice)
  if (out) for (const oc of project.tram3d?.occluders ?? []) {
    let any = false;
    for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
      const k = y * out.w + x; if (out.depth[k] <= oc.zMin || out.rgba[k * 4 + 3] === 0) continue;
      if (inPoly(out.x0 + x + 0.5, out.y0 + y + 0.5, oc.poly)) { out.rgba[k * 4 + 3] = 0; out.depth[k] = Infinity; any = true; }
    }
    void any;
  }
  cache.set(car.id, { key: ck, out });
  return out;
}

/** Položky vrstvy světa pro všechny viditelné vozy (vrstvy podle hloubky + stín). */
export function tram3dItems(ctx: Ctx, project: ProjectFile, sim: Simulation, cam: Camera, itemKeys: number[]): Item[] {
  const c = project.tram3d, st = sim.state.tram3d; if (!c || !st) return [];
  const fac = getCanvasFactory(); if (!fac) return [];
  const items: Item[] = [];
  const keyOfZ = (Z: number) => cam.yh + (cam.f * cam.h) / Z;
  const keys = [...itemKeys].sort((a, b) => a - b);
  TRAM3D_STATS.ms = 0; TRAM3D_STATS.tris = 0;
  for (const car of tram3dActive(st)) {
    const line = c.lines.find((l) => l.id === car.line); if (!line) continue;
    const P = carPose(line, car.s);
    // úplně mimo obraz (za spodním okrajem, daleko za kulisou) – nic
    const tip = toScreen(cam, { X: P.X, Z: P.Z }, 3.3); if (P.Z < 6 || tip.y > project.scene.height + 40) continue;
    const out = renderCar(project, cam, line, car, true); if (!out) continue;
    let kmin = Infinity, kmax = -Infinity;
    for (let k = 0; k < out.depth.length; k++) { const d = out.depth[k]; if (!isFinite(d) || out.rgba[k * 4 + 3] === 0) continue; const kk = keyOfZ(d); if (kk < kmin) kmin = kk; if (kk > kmax) kmax = kk; }
    if (!isFinite(kmin)) continue;
    const splits = keys.filter((k) => k > kmin && k < kmax);
    const groups = splits.length + 1;
    // rozdělení pixelů do vrstev
    const layers: { x0: number; y0: number; x1: number; y1: number; data: Uint8ClampedArray | null }[] = Array.from({ length: groups }, () => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, data: null }));
    const gid = new Int16Array(out.w * out.h).fill(-1);
    for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
      const k = y * out.w + x; if (out.rgba[k * 4 + 3] === 0) continue;
      const kk = keyOfZ(out.depth[k]); let g = 0; while (g < splits.length && kk >= splits[g]) g++;
      gid[k] = g; const L = layers[g]; if (x < L.x0) L.x0 = x; if (x > L.x1) L.x1 = x; if (y < L.y0) L.y0 = y; if (y > L.y1) L.y1 = y;
    }
    // stín pod vozem (měkký, na zemi) – nejdál, před vrstvami vozu
    const shadow = [[-4.6, 1.2], [4.6, 1.2], [4.6, -1.2], [-4.6, -1.2]].map(([x, z]) => { const cs = Math.cos(P.hd), sn = Math.sin(P.hd); return toScreen(cam, { X: P.X + x * cs - z * sn, Z: P.Z + x * sn + z * cs }); });
    items.push({ key: kmin - 0.01, tie: 9400, cat: 'tramvaj', draw: () => {
      ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = '#2a2622'; ctx.filter = 'blur(3px)';
      ctx.beginPath(); shadow.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fill(); ctx.restore();
    } });
    for (let g = 0; g < groups; g++) {
      const L = layers[g]; if (!isFinite(L.x0)) continue;
      const w = L.x1 - L.x0 + 1, h = L.y1 - L.y0 + 1;
      const key = groups === 1 ? (kmin + kmax) / 2 : g === 0 ? splits[0] - 0.001 : splits[g - 1] + 0.001;
      items.push({ key, tie: 9500 + g, cat: 'tramvaj', draw: () => {
        const cv = fac(w, h), x2 = cv.getContext('2d') as CanvasRenderingContext2D, im = x2.createImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const k = (y + L.y0) * out.w + (x + L.x0); if (gid[k] !== g) continue;
          const o = (y * w + x) * 4; im.data[o] = out.rgba[k * 4]; im.data[o + 1] = out.rgba[k * 4 + 1]; im.data[o + 2] = out.rgba[k * 4 + 2]; im.data[o + 3] = out.rgba[k * 4 + 3];
        }
        x2.putImageData(im, 0, 0); ctx.drawImage(cv as unknown as CanvasImageSource, out.x0 + L.x0, out.y0 + L.y0);
      } });
    }
    // záře reflektoru a teplá okna (jemně, aditivně) – nejbližší
    const hp = carPoint(line, car, TRAM.xe + 0.13, 1.05, 0), hs = toScreen(cam, { X: hp.X, Z: hp.Z }, hp.H);
    const hidden = (project.tram3d?.occluders ?? []).some((o) => hp.Z > o.zMin && inPoly(hs.x, hs.y, o.poly));
    if (!hidden && Math.cos(P.hd + Math.PI / 2) !== 2) {
      const facing = -Math.sin(P.hd) > 0.2; // čelo míří ke kameře
      const r = (cam.f / hp.Z) * (facing ? 0.9 : 0.35);
      items.push({ key: kmax + 0.002, tie: 9590, cat: 'tramvaj', draw: () => {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(hs.x, hs.y, 0, hs.x, hs.y, r); gr.addColorStop(0, 'rgba(255,236,190,0.55)'); gr.addColorStop(0.3, 'rgba(255,214,150,0.18)'); gr.addColorStop(1, 'rgba(255,200,130,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(hs.x, hs.y, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      } });
    }
  }
  TRAM3D_STATS.frames++; TRAM3D_STATS.msTotal += TRAM3D_STATS.ms;
  return items;
}

/** Trolejové vedení: dráty nad oběma kolejemi a sloupy s výložníkem (sloupy jako položky podle paty). */
export function tram3dWireItems(ctx: Ctx, project: ProjectFile, cam: Camera): Item[] {
  const c = project.tram3d; if (!c) return [];
  const wh = c.wireH ?? TRAM.wireH, items: Item[] = [], occ = c.occluders ?? [];
  const S = (p: WPt, H: number) => toScreen(cam, p, H);
  const hiddenAt = (p: WPt, H: number) => { const q = S(p, H); return occ.some((o) => p.Z > o.zMin && inPoly(q.x, q.y, o.poly)); };
  // dráty: kreslí se hned za pozadím (všechno ostatní je před nimi; nad vozem je doplní rasterizér)
  items.push({ key: -1e6, tie: 1, cat: 'trolej', draw: () => {
    ctx.save(); ctx.lineCap = 'round';
    for (const l of c.lines) {
      const g = lineGeo(l); let prev: { x: number; y: number } | null = null;
      for (let s = 0; s <= g.len; s += 1.5) {
        const p = lineAt(g, s); if (p.Z < 8 || hiddenAt(p, wh)) { prev = null; continue; }
        const q = S(p, wh); if (prev) { ctx.strokeStyle = `rgba(38,34,30,${Math.min(0.75, 0.35 + 18 / p.Z).toFixed(3)})`; ctx.lineWidth = Math.max(0.6, 55 / p.Z); ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        prev = q;
      }
    }
    ctx.restore();
  } });
  // sloupy s výložníkem přes obě koleje
  const trackX = (l: Tram3dLine, Z: number) => { const g = lineGeo(l); for (let i = 1; i < g.pts.length; i++) { const a = g.pts[i - 1], b = g.pts[i]; if ((a.Z - Z) * (b.Z - Z) <= 0) return a.X + ((b.X - a.X) * (Z - a.Z)) / (b.Z - a.Z || 1e-9); } return null; };
  for (const pole of c.poles ?? []) {
    if (hiddenAt(pole, 3)) continue;
    const foot = S(pole, 0), top = S(pole, wh + 1.0);
    const xs = c.lines.map((l) => trackX(l, pole.Z)).filter((v): v is number => v !== null);
    const far = xs.length ? Math.max(...xs) + 0.4 : pole.X + 4;
    const arm0 = S(pole, wh + 0.55), arm1 = S({ X: far, Z: pole.Z }, wh + 0.55), tie0 = S(pole, wh + 1.0);
    const hangers = xs.map((x) => [S({ X: x, Z: pole.Z }, wh + 0.55), S({ X: x, Z: pole.Z }, wh)]);
    const lw = Math.max(1, 0.2 * (cam.f / pole.Z));
    items.push({ key: foot.y, tie: 9300, cat: 'trolej', draw: () => {
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = '#2f3a33'; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      ctx.lineWidth = lw * 0.45; ctx.beginPath(); ctx.moveTo(arm0.x, arm0.y); ctx.lineTo(arm1.x, arm1.y); ctx.moveTo(tie0.x, tie0.y); ctx.lineTo(arm1.x, arm1.y); ctx.stroke();
      ctx.lineWidth = Math.max(0.6, lw * 0.25); for (const [a, b] of hangers) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      // sníh na výložníku a hlavici sloupu
      ctx.strokeStyle = 'rgba(245,247,250,0.85)'; ctx.lineWidth = Math.max(0.6, lw * 0.3); ctx.beginPath(); ctx.moveTo(arm0.x, arm0.y - lw * 0.3); ctx.lineTo(arm1.x, arm1.y - lw * 0.3); ctx.stroke();
      ctx.fillStyle = '#2f3a33'; ctx.beginPath(); ctx.arc(top.x, top.y, lw * 0.75, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } });
  }
  return items;
}

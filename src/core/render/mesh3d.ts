/**
 * Malý low-poly vykreslovač (stejný princip jako 3D traktor): plochy v souřadnicích modelu (x vpřed,
 * z doleva, h nahoru) se promítnou kamerou scény, odvrácené se vynechají a zbytek se seřadí od
 * nejvzdálenější. Skupiny ploch se kreslí v zadaném pořadí (vrstvy: vzdálená ližina → interiér →
 * cestující → bližší bok …) – uvnitř skupiny malířovým algoritmem.
 */
import type { Camera, World } from '../scene/camera';
import { toScreen } from '../scene/camera';
import type { Vec2 } from '../math/vec';

type Ctx = CanvasRenderingContext2D;
export type V3 = [number, number, number];
export interface MFace { pts: V3[]; color: string; alpha?: number; bias?: number; o?: V3; noCull?: boolean; stroke?: boolean; post?: (P: (v: V3) => Vec2) => void }
export interface MeshPose { P: World; hd: number; k: number; /** náklon kolem podélné osy (rad, + = levý bok nahoru), klopení (+ = předek nahoru), zdvih (m modelu) */ roll?: number; pitch?: number; lift?: number }

export function meshProjector(cam: Camera, m: MeshPose) {
  const c = Math.cos(m.hd) * m.k, s = Math.sin(m.hd) * m.k, cr = Math.cos(m.roll ?? 0), sr = Math.sin(m.roll ?? 0), cp = Math.cos(m.pitch ?? 0), sp = Math.sin(m.pitch ?? 0), lift = m.lift ?? 0;
  const tilt = (v: V3): V3 => { const x1 = v[0] * cp - v[2] * sp, h1 = v[0] * sp + v[2] * cp; const z2 = v[1] * cr - h1 * sr, h2 = v[1] * sr + h1 * cr; return [x1, z2, h2 + lift]; };
  const world = (v: V3) => { const q = tilt(v); return { X: m.P.X + q[0] * c - q[1] * s, Z: m.P.Z + q[0] * s + q[1] * c, H: q[2] * m.k }; };
  const proj = (v: V3): Vec2 => { const w = world(v); return toScreen(cam, { X: w.X, Z: w.Z }, w.H); };
  return { world, proj };
}

const shadeCache = new Map<string, string>();
export function shade(hex: string, q0: number): string {
  const q = Math.round(q0 * 20) / 20, key = hex + q;
  let r = shadeCache.get(key);
  if (!r) {
    const n = parseInt(hex.slice(1), 16), R = (n >> 16) & 255, G = (n >> 8) & 255, B = n & 255;
    const f = (v: number, cool: number, warm: number) => Math.round(Math.max(0, Math.min(255, q < 0.8 ? v * q + cool * (1 - q) * 0.25 : v * q + (warm - v) * (q - 0.8) * 0.4)));
    r = `rgb(${f(R, 70, 255)},${f(G, 60, 205)},${f(B, 110, 200)})`;
    shadeCache.set(key, r);
  }
  return r;
}

/** Vykreslí skupiny ploch (každá skupina zvlášť seřazená). */
export function drawMesh(ctx: Ctx, cam: Camera, m: MeshPose, groups: MFace[][], ppm: number) {
  const { world, proj } = meshProjector(cam, m);
  const camW = { X: 0, Z: 0, H: cam.h }, L = { X: -0.55, Z: 0.45, H: 0.7 }, Ln = Math.hypot(L.X, L.Z, L.H), lw = Math.max(0.5, 0.016 * ppm);
  for (const faces of groups) {
    const items: { d: number; f: MFace; sh: number }[] = [];
    for (const f of faces) {
      if (f.pts.length < 3) { if (f.post) items.push({ d: dist(world(f.pts[0]), camW) + (f.bias ?? 0) * m.k, f, sh: 1 }); continue; }
      const W = f.pts.map(world);
      const ux = W[1].X - W[0].X, uz = W[1].Z - W[0].Z, uh = W[1].H - W[0].H, vx = W[2].X - W[0].X, vz = W[2].Z - W[0].Z, vh = W[2].H - W[0].H;
      let nx = uz * vh - uh * vz, nz = uh * vx - ux * vh, nh = ux * vz - uz * vx;
      const nl = Math.hypot(nx, nz, nh) || 1; nx /= nl; nz /= nl; nh /= nl;
      const C = W.reduce((a, p) => ({ X: a.X + p.X / W.length, Z: a.Z + p.Z / W.length, H: a.H + p.H / W.length }), { X: 0, Z: 0, H: 0 });
      if (f.o) { const O = world(f.o); if (nx * (C.X - O.X) + nz * (C.Z - O.Z) + nh * (C.H - O.H) < 0) { nx = -nx; nz = -nz; nh = -nh; } }
      const tc = { X: camW.X - C.X, Z: camW.Z - C.Z, H: camW.H - C.H };
      if (nx * tc.X + nz * tc.Z + nh * tc.H <= 0 && !f.noCull) continue;
      items.push({ d: Math.hypot(tc.X, tc.Z, tc.H) + (f.bias ?? 0) * m.k, f, sh: 0.62 + 0.38 * Math.abs(nx * L.X + nz * L.Z + nh * L.H) / Ln });
    }
    items.sort((a, b) => b.d - a.d);
    for (const { f, sh } of items) {
      if (f.pts.length >= 3) {
        const pts = f.pts.map(proj);
        ctx.save();
        if (f.alpha !== undefined) ctx.globalAlpha = f.alpha;
        ctx.fillStyle = shade(f.color, sh);
        ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill();
        if (f.stroke !== false) { ctx.strokeStyle = 'rgba(40,22,28,0.35)'; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
        else { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(0.6, 0.01 * ppm); ctx.stroke(); }
        ctx.restore();
      }
      if (f.post) f.post(proj);
    }
  }
}
const dist = (a: { X: number; Z: number; H: number }, b: { X: number; Z: number; H: number }) => Math.hypot(a.X - b.X, a.Z - b.Z, a.H - b.H);

export function box(x0: number, x1: number, z0: number, z1: number, h0: number, h1: number, color: string, top = color, extra: Partial<MFace> = {}): MFace[] {
  const v = (x: number, z: number, h: number): V3 => [x, z, h], o: V3 = [(x0 + x1) / 2, (z0 + z1) / 2, (h0 + h1) / 2];
  return ([
    { pts: [v(x0, z0, h1), v(x1, z0, h1), v(x1, z1, h1), v(x0, z1, h1)], color: top },
    { pts: [v(x0, z0, h0), v(x0, z1, h0), v(x1, z1, h0), v(x1, z0, h0)], color },
    { pts: [v(x1, z0, h0), v(x1, z1, h0), v(x1, z1, h1), v(x1, z0, h1)], color },
    { pts: [v(x0, z0, h0), v(x0, z0, h1), v(x0, z1, h1), v(x0, z1, h0)], color },
    { pts: [v(x0, z1, h0), v(x0, z1, h1), v(x1, z1, h1), v(x1, z1, h0)], color },
    { pts: [v(x0, z0, h0), v(x1, z0, h0), v(x1, z0, h1), v(x0, z0, h1)], color },
  ] as MFace[]).map((f) => ({ ...f, o, ...extra }));
}

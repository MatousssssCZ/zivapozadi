/**
 * Softwarový rasterizér se z-bufferem pro 3D modely ve 2D malované scéně (tramvaj Vánočního města).
 *
 * Proč vlastní: scéna se kreslí 2D canvasem (Node/napi při exportu, prohlížeč, worker) a 3D objekt
 * musí mít per-pixel hloubku, aby se dal správně proložit s 2D postavami, lampami a porostem. WebGL
 * není ve všech cestách exportu a čtení z GPU by bylo dražší než rasterizace jednoho vozu.
 *
 * Průchody: (1) neprůhledné trojúhelníky s testem hloubky (1/z), (2) sklo (alfa, test proti
 * neprůhledným, bez zápisu hloubky), (3) tenké čáry „přes“ už vykreslený model (trolejový drát nad
 * vozem). Nadvzorkování ss×ss, výsledek po zprůměrování: RGBA (nepremultiplikované – pro ImageData)
 * a hloubka každého pixelu (Z kamery, m) pro rozdělení modelu do hloubkových vrstev.
 * Deterministické (žádná náhoda, žádný čas) – stejný vstup = stejné pixely.
 */
import type { M34, Material, Node3, V3 } from './mesh';
import { mul, apply, applyDir, ident } from './mesh';

/** Pohled: svět (X doprava, Y nahoru, Z od kamery – metry) → pohled R (x doprava, y dolů, z vpřed) → obraz cx + f·x/z */
export interface View { f: number; cx: number; cy: number; R: M34; W: number; H: number; near?: number }
/** Kamera scény (camera.ts): pinhole bez náklonu ve výšce h, horizont yh. Svět H = Y. */
export function sceneView(cam: { f: number; cx: number; yh: number; h: number }, W: number, H: number): View {
  return { f: cam.f, cx: cam.cx, cy: cam.yh, R: new Float64Array([1, 0, 0, 0, 0, -1, 0, cam.h, 0, 0, 1, 0]), W, H };
}
/** Kamera „look-at“ pro kontrolní náhledy. */
export function lookAtView(eye: V3, target: V3, fovDeg: number, W: number, H: number): View {
  const fz = norm3([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  const rx = norm3(cross3(fz, [0, 1, 0])), dy = cross3(fz, rx); // y dolů
  const R = new Float64Array([rx[0], rx[1], rx[2], 0, dy[0], dy[1], dy[2], 0, fz[0], fz[1], fz[2], 0]);
  const t = apply(R, eye); R[3] = -t[0]; R[7] = -t[1]; R[11] = -t[2];
  return { f: W / 2 / Math.tan((fovDeg * Math.PI) / 360), cx: W / 2, cy: H / 2, R, W, H };
}
const norm3 = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export interface Light {
  /** směr ke světlu (svět) */ dir: V3; key: number;
  /** obloha (shora) a odraz od sněhu (zdola) */ sky: V3; ground: V3;
  /** opar: barva a vzdálenost (m) poloviční síly; max podíl */ haze?: { color: V3; half: number; max: number };
}
export const WINTER_DUSK: Light = {
  dir: norm3([-0.45, 0.75, -0.35]), key: 0.42,
  sky: [0.62, 0.66, 0.72], ground: [0.55, 0.52, 0.5],
  haze: { color: [0.74, 0.73, 0.71], half: 160, max: 0.55 },
};

export interface RenderOpts {
  ss?: number;
  /** omezení výstupu na výřez obrazu (px) – jinak obal modelu */ clip?: [number, number, number, number];
  light?: Light;
  /** tenké čáry ve světě vykreslené jen přes model (a jen tam, kde jsou blíž) */
  lines?: { a: V3; b: V3; widthPx: number; color: V3 }[];
  /** dynamické transformace uzlů podle jména (nahrazují lokální T) */
  dyn?: Map<string, M34>;
  /** vynechat uzly s lodNear (vzdálený vůz) */ lodFar?: boolean;
  /** skrýt uzly těchto jmen (i s potomky) */ hide?: Set<string>;
  /** násobek svitu (např. ztlumení interiéru) */ emitGain?: number;
}
export interface RenderOut { x0: number; y0: number; w: number; h: number; rgba: Uint8ClampedArray; depth: Float32Array; tris: number; ms?: number }

interface Tri { x: Float64Array; y: Float64Array; w: Float64Array; r: number; g: number; b: number; a: number; z: number }

/** Vykreslí strom uzlů s transformací model → svět. */
export function renderModel(root: Node3, model: M34, mats: Material[], view: View, o: RenderOpts = {}): RenderOut | null {
  const ss = o.ss ?? 2, L = o.light ?? WINTER_DUSK, near = view.near ?? 0.3, eg = o.emitGain ?? 1;
  const opaque: Tri[] = [], glass: Tri[] = [];
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  const VW = mul(view.R, ident());
  const walk = (n: Node3, M: M34) => {
    if (o.lodFar && n.lodNear) return;
    if (o.hide?.has(n.name)) return;
    const T = mul(M, o.dyn?.get(n.name) ?? n.T);
    if (n.mesh) {
      const m = n.mesh, nv = m.pos.length / 3;
      const sx = new Float64Array(nv), sy = new Float64Array(nv), sw = new Float64Array(nv), wz = new Float64Array(nv), ok = new Uint8Array(nv);
      const nw: V3[] = new Array(nv);
      const MV = mul(VW, T);
      for (let i = 0; i < nv; i++) {
        const p: V3 = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
        const v = apply(MV, p);
        nw[i] = applyDir(T, [m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]]);
        wz[i] = v[2];
        if (v[2] > near) { ok[i] = 1; sw[i] = 1 / v[2]; sx[i] = view.cx + view.f * v[0] * sw[i]; sy[i] = view.cy + view.f * v[1] * sw[i]; }
      }
      for (let t = 0; t < m.tri.length; t += 3) {
        const i = m.tri[t], j = m.tri[t + 1], k = m.tri[t + 2];
        if (!ok[i] || !ok[j] || !ok[k]) continue;
        const mat = mats[m.mat[t / 3]];
        // osvětlení: průměrná normála, obrácená k pozorovateli (oboustranné plochy – interiér oknem)
        let n: V3 = norm3([nw[i][0] + nw[j][0] + nw[k][0], nw[i][1] + nw[j][1] + nw[k][1], nw[i][2] + nw[j][2] + nw[k][2]]);
        const e1x = sx[j] - sx[i], e1y = sy[j] - sy[i], e2x = sx[k] - sx[i], e2y = sy[k] - sy[i];
        const area = e1x * e2y - e1y * e2x; if (Math.abs(area) < 1e-9) continue;
        // směr k pozorovateli ve světě: z pohledu – normála v pohledu
        const nv2 = applyDir(view.R, n); const toward = nv2[0] * (sx[i] - view.cx) / view.f + nv2[1] * (sy[i] - view.cy) / view.f + nv2[2];
        if (toward > 0) n = [-n[0], -n[1], -n[2]];
        const c = shadeTri(mat, n, L, eg);
        const zc = (wz[i] + wz[j] + wz[k]) / 3;
        let r = c[0], g = c[1], b = c[2];
        if (L.haze) { const hk = L.haze.max * (1 - Math.pow(0.5, Math.max(0, zc - 15) / L.haze.half)) * (1 - Math.min(0.7, (mat.emit ?? 0) * 0.8)); r += (L.haze.color[0] - r) * hk; g += (L.haze.color[1] - g) * hk; b += (L.haze.color[2] - b) * hk; }
        const tr: Tri = { x: new Float64Array([sx[i], sx[j], sx[k]]), y: new Float64Array([sy[i], sy[j], sy[k]]), w: new Float64Array([sw[i], sw[j], sw[k]]), r, g, b, a: mat.alpha ?? 1, z: zc };
        (tr.a < 0.999 ? glass : opaque).push(tr);
        for (let q = 0; q < 3; q++) { bx0 = Math.min(bx0, tr.x[q]); bx1 = Math.max(bx1, tr.x[q]); by0 = Math.min(by0, tr.y[q]); by1 = Math.max(by1, tr.y[q]); }
      }
    }
    for (const ch of n.children) walk(ch, T);
  };
  walk(root, model);
  if (!opaque.length && !glass.length) return null;
  let x0 = Math.max(0, Math.floor(bx0) - 1), y0 = Math.max(0, Math.floor(by0) - 1), x1 = Math.min(view.W, Math.ceil(bx1) + 1), y1 = Math.min(view.H, Math.ceil(by1) + 1);
  if (o.clip) { x0 = Math.max(x0, o.clip[0]); y0 = Math.max(y0, o.clip[1]); x1 = Math.min(x1, o.clip[2]); y1 = Math.min(y1, o.clip[3]); }
  const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) return null;
  const SW = w * ss, SH = h * ss, N = SW * SH;
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), A = new Float32Array(N), D = new Float32Array(N); // D = 1/z (0 = prázdno)
  const raster = (t: Tri, blend: boolean) => {
    const X = [(t.x[0] - x0) * ss, (t.x[1] - x0) * ss, (t.x[2] - x0) * ss], Y = [(t.y[0] - y0) * ss, (t.y[1] - y0) * ss, (t.y[2] - y0) * ss];
    let area = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (Math.abs(area) < 1e-12) return;
    let i1 = 1, i2 = 2; if (area < 0) { i1 = 2; i2 = 1; area = -area; }
    const ax = X[0], ay = Y[0], bx = X[i1], by = Y[i1], cx = X[i2], cy = Y[i2], wa = t.w[0], wb = t.w[i1], wc = t.w[i2];
    const mnx = Math.max(0, Math.floor(Math.min(ax, bx, cx))), mxx = Math.min(SW - 1, Math.ceil(Math.max(ax, bx, cx)));
    const mny = Math.max(0, Math.floor(Math.min(ay, by, cy))), mxy = Math.min(SH - 1, Math.ceil(Math.max(ay, by, cy)));
    const inv = 1 / area;
    for (let py = mny; py <= mxy; py++) {
      const fy = py + 0.5;
      for (let px = mnx; px <= mxx; px++) {
        const fx = px + 0.5;
        const e0 = (cx - bx) * (fy - by) - (cy - by) * (fx - bx); if (e0 < 0) continue;
        const e1 = (ax - cx) * (fy - cy) - (ay - cy) * (fx - cx); if (e1 < 0) continue;
        const e2 = (bx - ax) * (fy - ay) - (by - ay) * (fx - ax); if (e2 < 0) continue;
        const wv = (e0 * wa + e1 * wb + e2 * wc) * inv, k = py * SW + px;
        if (wv <= D[k]) continue;
        if (!blend) { D[k] = wv; R[k] = t.r; G[k] = t.g; B[k] = t.b; A[k] = 1; }
        else { const al = t.a, ia = 1 - al; R[k] = t.r * al + R[k] * ia * A[k]; G[k] = t.g * al + G[k] * ia * A[k]; B[k] = t.b * al + B[k] * ia * A[k]; const na = al + A[k] * ia; if (na > 0) { R[k] /= na; G[k] /= na; B[k] /= na; } A[k] = na; }
      }
    }
  };
  for (const t of opaque) raster(t, false);
  // sklo: od nejvzdálenějšího (správné skládání dvou vrstev oken), hloubku nezapisuje
  glass.sort((p, q) => q.z - p.z);
  const Dg = D.slice();
  for (const t of glass) raster(t, true);
  D.set(Dg);
  if (o.lines?.length) {
    for (const ln of o.lines) {
      const pa = apply(view.R, ln.a), pb = apply(view.R, ln.b); if (pa[2] < near || pb[2] < near) continue;
      const ax = (view.cx + (view.f * pa[0]) / pa[2] - x0) * ss, ay = (view.cy + (view.f * pa[1]) / pa[2] - y0) * ss;
      const bx = (view.cx + (view.f * pb[0]) / pb[2] - x0) * ss, by = (view.cy + (view.f * pb[1]) / pb[2] - y0) * ss;
      const len = Math.hypot(bx - ax, by - ay); if (len < 1e-6) continue;
      const hw = (ln.widthPx * ss) / 2, steps = Math.ceil(len);
      for (let s = 0; s <= steps; s++) {
        const u = s / steps, px = ax + (bx - ax) * u, py = ay + (by - ay) * u, wv = 1 / (pa[2] + (pb[2] - pa[2]) * u);
        for (let oy = -Math.ceil(hw); oy <= Math.ceil(hw); oy++) {
          const qy = Math.round(py + oy); if (qy < 0 || qy >= SH) continue;
          const qx = Math.round(px); if (qx < 0 || qx >= SW) continue;
          const k = qy * SW + qx; if (A[k] <= 0 || wv <= D[k]) continue;
          const cov = Math.max(0, Math.min(1, hw + 0.5 - Math.abs(oy))) * 0.85;
          R[k] += (ln.color[0] - R[k]) * cov; G[k] += (ln.color[1] - G[k]) * cov; B[k] += (ln.color[2] - B[k]) * cov;
        }
      }
    }
  }
  // zprůměrování nadvzorkování
  const rgba = new Uint8ClampedArray(w * h * 4), depth = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, wmax = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const k = (y * ss + sy) * SW + x * ss + sx, al = A[k]; if (al <= 0) continue;
      r += R[k] * al; g += G[k] * al; b += B[k] * al; a += al; if (D[k] > wmax) wmax = D[k];
    }
    const o2 = (y * w + x) * 4;
    if (a > 0) { rgba[o2] = toSrgb8(r / a); rgba[o2 + 1] = toSrgb8(g / a); rgba[o2 + 2] = toSrgb8(b / a); rgba[o2 + 3] = Math.round((a / (ss * ss)) * 255); }
    depth[y * w + x] = wmax > 0 ? 1 / wmax : Infinity;
  }
  return { x0, y0, w, h, rgba, depth, tris: opaque.length + glass.length };
}
const toSrgb8 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);

/** Barva trojúhelníku: polokoule obloha/sníh + měkké klíčové světlo + odlesk + svit. */
function shadeTri(m: Material, n: V3, L: Light, eg: number): V3 {
  const up = n[1] * 0.5 + 0.5;
  const amb: V3 = [L.ground[0] + (L.sky[0] - L.ground[0]) * up, L.ground[1] + (L.sky[1] - L.ground[1]) * up, L.ground[2] + (L.sky[2] - L.ground[2]) * up];
  const d = Math.max(0, n[0] * L.dir[0] + n[1] * L.dir[1] + n[2] * L.dir[2]) * L.key;
  const s = (m.spec ?? 0) * Math.pow(Math.max(0, n[1] * 0.6 + d), 6) * 0.35;
  const e = (m.emit ?? 0) * eg, ec = m.emitColor ?? m.color;
  const c = m.color;
  return [
    c[0] * (amb[0] + d * 1.05) * (1 - e) + s + ec[0] * e * 1.05,
    c[1] * (amb[1] + d * 0.98) * (1 - e) + s * 0.95 + ec[1] * e * 1.05,
    c[2] * (amb[2] + d * 0.9) * (1 - e) + s * 0.85 + ec[2] * e * 1.05,
  ];
}

/** Model → svět pro vůz na trati: střed (X, Z) na temeni kolejnice, směr hd (X → cos, Z → sin). */
export function poseMatrix(X: number, Z: number, hd: number, H = 0, pitch = 0): M34 {
  const c = Math.cos(hd), s = Math.sin(hd), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // model x vpřed, y nahoru, z doleva → svět; náklon kolem příčné osy (předek nahoru = +)
  const P = new Float64Array([cp, -sp, 0, 0, sp, cp, 0, 0, 0, 0, 1, 0]);
  const Y = new Float64Array([c, 0, -s, X, 0, 1, 0, H, s, 0, c, Z]);
  return mul(Y, P);
}

/**
 * Osobní auta (Zasněžená ulice): nízkopolygonový 3D model z bočního profilu (sedan / hatchback / kombi)
 * – bok s vybráním podběhů nad koly, kapota, čelní a zadní sklo, střecha, kufr, nárazníky, světla,
 * blinkry; kola se otáčí podle ujeté dráhy. Sníh je po buňkách (střecha, kapota, kufr, skla, boky
 * dole), takže ometání ubírá jen tam, kde se smeták dotkl; tloušťka buňky = množství (0–1).
 * Model x vpřed, z doleva (od řidiče), h nahoru (m), počátek uprostřed na zemi.
 */
import type { Camera, World } from '../scene/camera';
import type { Vec2 } from '../math/vec';
import { place, box, drawFaces, shadeColor as shade, type Face, type V3 } from './lowpoly3d';
import { roundCorners } from '../math/smooth';

type Ctx = CanvasRenderingContext2D;
export type CarBody = 'sedan' | 'hatch' | 'wagon' | 'truck';
export interface CarLook { body: CarBody; color: string }
/**
 * Sedadlo řidiče (kořen postavy, lokálně x vpřed): 0,85 m za patou čelního skla – pánev pak asi 1,4–1,5 m
 * za přední nápravou jako u skutečných aut, volant ~0,33 m za patou skla, pedály ~0,25 m. Řidič vlevo (z > 0).
 */
export const seatX = (g: CarGeo) => g.wsBase[0] - 0.85;
export const SEAT_Z = 0.34;
/** sníh po buňkách (0 = čisto, 1 = plná vrstva) */
export interface CarSnow { roof: number[]; hood: number[]; trunk: number[]; ws: number[]; rw: number[]; winL: number[]; winR: number[]; lowL: number[]; lowR: number[] }
export const SNOW_CELLS: Record<keyof CarSnow, number> = { roof: 4, hood: 3, trunk: 2, ws: 3, rw: 2, winL: 4, winR: 4, lowL: 6, lowR: 6 };
export const newCarSnow = (k: number, low = 0): CarSnow => Object.fromEntries(Object.entries(SNOW_CELLS).map(([s, n]) => [s, new Array(n).fill(s.startsWith('low') ? low : s.startsWith('win') ? k * 0.75 : k)])) as unknown as CarSnow;

type P2 = [number, number];
/** profil (x, h): nos, přední hrana kapoty, pata čelního skla, vršek skla, konec střechy, pata zadního skla, konec kufru, záď */
export interface CarGeo { L: number; nose: P2; hoodF: P2; wsBase: P2; wsTop: P2; roofBack: P2; rwBase: P2; trunkEnd: P2; tail: P2; xf: number; xr: number; r: number; zB: number; zG: number; doors: 2 | 4 }
export function carGeo(body: CarBody): CarGeo {
  if (body === 'truck') return { L: 8.3, nose: [4.15, 0.62], hoodF: [3.4, 1.0], wsBase: [3.3, 1.85], wsTop: [3.05, 2.75], roofBack: [1.7, 2.8], rwBase: [1.6, 2.2], trunkEnd: [-3.6, 2.2], tail: [-4.1, 0.62], xf: 2.4, xr: -2.1, r: 0.52, zB: 1.25, zG: 1.2, doors: 2 };
  if (body === 'hatch') return { L: 3.8, nose: [1.9, 0.62], hoodF: [1.78, 0.78], wsBase: [0.75, 0.88], wsTop: [0.15, 1.42], roofBack: [-1.55, 1.4], rwBase: [-1.84, 0.95], trunkEnd: [-1.88, 0.92], tail: [-1.9, 0.62], xf: 1.15, xr: -1.15, r: 0.3, zB: 0.84, zG: 0.7, doors: 2 };
  if (body === 'wagon') return { L: 4.6, nose: [2.3, 0.62], hoodF: [2.18, 0.78], wsBase: [0.95, 0.86], wsTop: [0.35, 1.4], roofBack: [-2.05, 1.4], rwBase: [-2.25, 0.95], trunkEnd: [-2.28, 0.92], tail: [-2.3, 0.62], xf: 1.5, xr: -1.5, r: 0.31, zB: 0.87, zG: 0.72, doors: 4 };
  return { L: 4.3, nose: [2.15, 0.62], hoodF: [2.02, 0.78], wsBase: [0.85, 0.86], wsTop: [0.25, 1.4], roofBack: [-0.9, 1.42], rwBase: [-1.45, 0.9], trunkEnd: [-2.08, 0.86], tail: [-2.15, 0.62], xf: 1.38, xr: -1.38, r: 0.31, zB: 0.86, zG: 0.71, doors: 4 };
}

export interface CarDraw {
  dist: number; t: number; snow?: CarSnow;
  /** otevření dveří řidiče (0–1; řidič vlevo = z > 0) */ door?: number;
  /** blinkr: −1 vpravo, 1 vlevo, 0 vypnuto */ blink?: number; brake?: boolean; lights?: boolean;
  /** hromádky smetaného sněhu vedle auta */ pile?: { kerb: number; road: number };
  /** po karoserii (nastupující postava s ořezem) */ after?: () => void;
  /** kreslení postavy uvnitř (mezi vzdálenými a bližšími plochami) */ inside?: () => void;
  /** projíždějící auto bez postavy ze simulace: jednoduchý řidič (trup, ruce k volantu, hlava); číslo = vzhled */ dummy?: number;
  /** nastupující / vystupující postava: zařadí se mezi plochy auta podle své polohy (lokálně x, z, h) */ board?: { at: V3; draw: () => void };
}
const SNOW = '#f3eff6', SNOW_SH = '#dcd5e6', FROST = '#dfe6f2', SLUSH = '#cdc7d0', GLASS = '#3c4a63', DARKG = '#1c1c22', RIM = '#a7abb4', TIRE = '#1f1f23';

/** bod na lomené čáře profilu (a → b) v podílu f */
const lerp2 = (a: P2, b: P2, f: number): P2 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

// ------------------------------------------------------------------ tvar karoserie (průřezy podél délky)
/**
 * Odvozený tvar: vyhlazený horní obrys (osa vozu), linie oken (pás), šířka v půdorysu se zaoblenými
 * rohy a průřez v každé stanici – zaoblené rameno, kabina zúžená nahoru (sklon bočních skel), vypouklá
 * střecha a kapota. Z průřezů se skládají plochy (loft), sníh kopíruje stejný povrch.
 */
interface Shape {
  g: CarGeo; rc: number; cxF: number; cxR: number; stations: number[];
  top(x: number): number; belt(x: number): number; w(x: number): number;
  /** průřez: 6 bodů (z, h) od kraje ke středu */ sec(x: number): [number, number][];
  /** je x v prosklené části (mezi patou čelního a zadního skla) */ gh(x: number): boolean;
}
const shapeCache = new Map<CarBody, Shape>();
function interpX(pts: { x: number; y: number }[], x: number): number {
  // pts seřazené podle x vzestupně
  if (x <= pts[0].x) return pts[0].y;
  for (let i = 1; i < pts.length; i++) if (x <= pts[i].x) { const a = pts[i - 1], b = pts[i], f = (x - a.x) / Math.max(1e-9, b.x - a.x); return a.y + (b.y - a.y) * f; }
  return pts[pts.length - 1].y;
}
export function carShape(body: CarBody): Shape {
  let S = shapeCache.get(body); if (S) return S;
  const g = carGeo(body), mid = (a: P2, b: P2, dh: number) => ({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 + dh }), P = (p: P2) => ({ x: p[0], y: p[1] });
  // horní obrys: nos → kapota (mírně vypouklá) → čelní sklo → střecha (vypouklá) → zadní sklo → kufr → záď
  const key = [P(g.nose), P(g.hoodF), mid(g.hoodF, g.wsBase, 0.035), P(g.wsBase), P(g.wsTop), mid(g.wsTop, g.roofBack, 0.025), P(g.roofBack), P(g.rwBase), ...(g.trunkEnd[0] < g.rwBase[0] - 0.25 ? [mid(g.rwBase, g.trunkEnd, 0.015)] : []), P(g.trunkEnd), P(g.tail)];
  const prof = roundCorners(key, 0.16, 0.04).slice().sort((a, b) => a.x - b.x);
  const rc = Math.min(0.32, g.zB * 0.4), cxF = g.nose[0] - rc, cxR = g.tail[0] + rc;
  const top = (x: number) => interpX(prof, x);
  const belt = (x: number) => g.rwBase[1] + ((g.wsBase[1] - g.rwBase[1]) * (x - g.rwBase[0])) / (g.wsBase[0] - g.rwBase[0]);
  const w = (x: number) => x > cxF ? g.zB - rc + Math.sqrt(Math.max(0, rc * rc - (x - cxF) ** 2)) : x < cxR ? g.zB - rc + Math.sqrt(Math.max(0, rc * rc - (x - cxR) ** 2)) : g.zB;
  const gh = (x: number) => x > g.rwBase[0] + 1e-6 && x < g.wsBase[0] - 1e-6;
  const sec = (x: number): [number, number][] => {
    const W = w(x), t = top(x);
    if (gh(x)) {
      const b = belt(x), h = Math.max(0, t - b), zt = g.zG - 0.26 * Math.min(h, 0.6), k = Math.min(1, h / 0.3);
      return [[W, b - 0.09], [W - 0.05, b - 0.02], [g.zG, b], [zt, b + h * 0.93], [zt - 0.1 * k, b + h * 0.99], [0, t]];
    }
    const z2 = Math.min(g.zG, W - 0.1);
    return [[W, t - 0.09], [W - 0.05, t - 0.025], [z2, t - 0.012], [z2 * 0.66, t - 0.005], [z2 * 0.33, t - 0.0015], [0, t]];
  };
  // stanice: rohy v půdorysu, klíčové body obrysu, hrany oken a pravidelně po 0,2 m
  const xs: number[] = [];
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * Math.PI / 2; xs.push(cxF + rc * Math.cos(a), cxR - rc * Math.cos(a)); }
  for (const p of key) xs.push(p.x);
  for (let x = g.tail[0]; x < g.nose[0]; x += 0.2) xs.push(x);
  const xbB = doorX(g).xb - 0.05;
  xs.push(g.nose[0], g.tail[0], g.wsBase[0] - 0.002, g.rwBase[0] + 0.002, xbB - 0.05, xbB + 0.05, g.wsTop[0] - 0.06, g.rwBase[0] + 0.12);
  const stations = [...new Set(xs.filter((x) => x >= g.tail[0] - 1e-6 && x <= g.nose[0] + 1e-6).map((x) => Math.round(x * 1000) / 1000))].sort((a, b) => a - b)
    .filter((x, i, arr) => i === 0 || x - arr[i - 1] > 0.025);
  S = { g, rc, cxF, cxR, stations, top, belt, w, sec, gh };
  shapeCache.set(body, S); return S;
}
/** výška povrchu karoserie v bodě (x, |z|) podle průřezu */
function surfAt(S: Shape, x: number, z: number): number {
  const q = S.sec(x), az = Math.abs(z);
  for (let j = q.length - 1; j > 0; j--) { const a = q[j], b = q[j - 1]; if (az <= b[0]) { const f = (az - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[1] + (b[1] - a[1]) * f; } }
  return q[0][1];
}
const archH = (g: CarGeo, x: number) => { let h = 0.28; for (const xw of [g.xf, g.xr]) { const d = Math.abs(x - xw); if (d < 0.45) h = Math.max(h, g.r + Math.sqrt(0.45 * 0.45 - d * d)); } return h; };

export function carFaces(g: CarGeo, look: CarLook, d: CarDraw): Face[] {
  const S = carShape(look.body), F: Face[] = [], col = look.color, o: V3 = [0, 0, 0.62];
  const { zB } = g, rot = -d.dist / g.r, st = S.stations;
  // podběhy (tmavé vložky) a kola s disky
  for (const xw of [g.xf, g.xr]) for (const s of [1, -1]) {
    const arc: V3[] = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; arc.push([xw + Math.cos(a) * 0.43, s * (zB - 0.28), g.r + Math.sin(a) * 0.43]); }
    F.push({ pts: [...arc, [xw - 0.43, s * (zB - 0.28), 0.05], [xw + 0.43, s * (zB - 0.28), 0.05]], color: DARKG, noCull: true, bias: 0.25, stroke: false });
    F.push(...carWheel(xw, s, zB - 0.13, g.r, 0.21, rot));
  }
  const glassAt = (x: number, j: number) => {
    if (!S.gh(x) || j < 2) return false; // pod linkou okna (rameno karoserie) je vždy plech
    if (j === 2) return x < g.wsBase[0] - 0.1 && x > g.rwBase[0] + 0.12 && Math.abs(x - (doorX(g).xb - 0.05)) > 0.05; // boční skla až k sloupku A (i trojúhelník u zrcátka), sloupky A, B a C plechové
    return x > g.wsTop[0] || x < g.roofBack[0]; // čelní a zadní sklo, jinak střecha
  };
  // horní plášť (rameno, kabina, střecha, kapota, kufr) – pásy mezi průřezy
  for (let k = 0; k < st.length - 1; k++) {
    const x0 = st[k], x1 = st[k + 1], A = S.sec(x0), B = S.sec(x1), xm = (x0 + x1) / 2;
    for (let j = 0; j < 5; j++) {
      const gl = glassAt(xm, j), c = gl ? GLASS : col;
      // u sloupku A: spodní kus pruhu okna je plech dveří (úchyt zrcátka), prosklení až nad ním
      if (gl && j === 2 && xm > g.wsBase[0] - 0.4) {
        const fa = Math.min(1, 0.13 / Math.max(0.02, A[3][1] - A[2][1])), fb = Math.min(1, 0.13 / Math.max(0.02, B[3][1] - B[2][1]));
        const mA: [number, number] = [A[2][0] + (A[3][0] - A[2][0]) * fa, A[2][1] + (A[3][1] - A[2][1]) * fa], mB: [number, number] = [B[2][0] + (B[3][0] - B[2][0]) * fb, B[2][1] + (B[3][1] - B[2][1]) * fb];
        for (const s of [1, -1]) {
          F.push({ pts: [[x0, s * A[2][0], A[2][1]], [x1, s * B[2][0], B[2][1]], [x1, s * mB[0], mB[1]], [x0, s * mA[0], mA[1]]], color: col, o, stroke: false });
          if (fa < 1 || fb < 1) F.push({ pts: [[x0, s * mA[0], mA[1]], [x1, s * mB[0], mB[1]], [x1, s * B[3][0], B[3][1]], [x0, s * A[3][0], A[3][1]]], color: GLASS, o, stroke: false, alpha: d.inside || d.board ? 0.45 : 0.62, noCull: true, noSeam: true });
        }
        continue;
      }
      for (const s of [1, -1]) {
        F.push({ pts: [[x0, s * A[j][0], A[j][1]], [x1, s * B[j][0], B[j][1]], [x1, s * B[j + 1][0], B[j + 1][1]], [x0, s * A[j + 1][0], A[j + 1][1]]], color: c, o, stroke: false, ...(gl ? { alpha: d.inside || d.board ? 0.45 : 0.62, noCull: true, noSeam: true } : {}) }); // skla průsvitná – interiér je vidět
      }
    }
  }
  // vnitřek kabiny: obložení dveří zevnitř (u boků níže) – vnitřní strany plášťe se jinak neodrážejí
  // a skly by bylo vidět skrz auto na pozadí; střed „o“ leží vně, takže obložení je vidět jen na
  // vzdálené straně (zevnitř), na bližší ho zakryje karoserie
  const TRIM = '#2e2b2f';
  // boky: rovná část s výřezy podběhů (horní hrana = rameno), zaoblené rohy svislými pásy
  const hs = (x: number) => S.sec(x)[0][1];
  for (const s of [1, -1]) {
    const z = s * zB, pts: V3[] = [];
    const mids = st.filter((x) => x >= S.cxR - 1e-6 && x <= S.cxF + 1e-6);
    for (const x of [...mids].reverse()) pts.push([x, z, hs(x)]);
    // spodní hrana zezadu dopředu s oblouky podběhů
    const bot: V3[] = []; for (let x = S.cxR; x <= S.cxF + 1e-6; x += 0.05) bot.push([x, z, archH(g, x)]);
    bot.push([S.cxF, z, archH(g, S.cxF)]);
    pts.push(...bot);
    F.push({ pts, color: col, o, post: (Pj) => sideDetail(Pj, S, s, d, col) });
    // obložení boku zevnitř – dveře i zadní blatník u kufru (vidět skly na vzdálené straně)
    { const xa = Math.max(g.tail[0] + 0.15, g.rwBase[0] - 0.05), xbb = doorX(g).x0, ins: V3[] = []; /* celá kabina vč. zavazadlového prostoru */ for (let x = xa; x <= xbb + 1e-6; x += 0.1) ins.push([x, z * 0.985, hs(x) - 0.01]); for (let x = xbb; x >= xa - 1e-6; x -= 0.1) ins.push([x, z * 0.985, 0.4]); F.push({ pts: ins, color: TRIM, o: [0, s * (zB + 3), 0.6], stroke: false, bias: 0.02 }); }
    for (const [cx, dir] of [[S.cxF, 1], [S.cxR, -1]] as const) for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * Math.PI / 2, a1 = ((i + 1) / 4) * Math.PI / 2;
      const p0: [number, number] = [cx + dir * S.rc * Math.cos(a0), zB - S.rc + S.rc * Math.sin(a0)], p1: [number, number] = [cx + dir * S.rc * Math.cos(a1), zB - S.rc + S.rc * Math.sin(a1)];
      F.push({ pts: [[p0[0], s * p0[1], 0.3], [p1[0], s * p1[1], 0.3], [p1[0], s * p1[1], hs(p1[0])], [p0[0], s * p0[1], hs(p0[0])]], color: col, o, stroke: false });
    }
  }
  // čelo a záď (průřez v krajní stanici), nárazníky, maska, světla
  for (const [x, end] of [[g.nose[0], 1], [g.tail[0], -1]] as const) {
    const q = S.sec(x), half = g.zB - S.rc, pts: V3[] = [[x, -half, 0.3], [x, half, 0.3]];
    for (const p of q) pts.push([x, p[0], p[1]]);
    for (const p of [...q].reverse()) pts.push([x, -p[0], p[1]]);
    F.push({ pts, color: col, o, post: (Pj) => (end > 0 ? frontDetail(Pj, S, d) : rearDetail(Pj, S, d)) });
    const xb = x + end * 0.035;
    F.push({ pts: [[xb, -half - 0.06, 0.27], [xb, half + 0.06, 0.27], [xb, half + 0.06, 0.4], [xb, -half - 0.06, 0.4]], color: '#2c2c33', o, bias: -0.01 });
    F.push({ pts: [[x, -half - 0.06, 0.4], [xb, -half - 0.06, 0.4], [xb, half + 0.06, 0.4], [x, half + 0.06, 0.4]], color: '#3a3a42', o, stroke: false });
  }
  // zpětná zrcátka
  for (const s of [1, -1]) {
    const x = g.wsBase[0] - 0.12, b = g.wsBase[1];
    F.push(...box(x - 0.08, x + 0.02, s > 0 ? zB - 0.01 : -zB - 0.11, s > 0 ? zB + 0.11 : -zB + 0.01, b + 0.03, b + 0.11, col, col, { stroke: false }));
  }
  F.push(...interiorFaces(g, look));
  if (d.dummy !== undefined && !d.inside && !d.board) F.push(...dummyDriver(g, d.dummy));
  if (d.door && d.door > 0.01) F.push(...doorFaces(S, col, d.door));
  if (d.snow) F.push(...snowFaces(S, d.snow));
  if (d.board) { const b = d.board; F.push({ pts: [b.at, b.at, b.at], color: DARKG, noCull: true, post: () => b.draw() }); }
  if (d.inside) { const xi = (g.wsBase[0] + g.roofBack[0]) / 2; F.push({ pts: [[xi, 0.25, 0.9], [xi, 0.25, 0.9], [xi, 0.25, 0.9]], color: DARKG, noCull: true, post: () => d.inside!() }); }
  return F;
}

/**
 * Interiér: přední sedadla (sedák, sklopené opěradlo, opěrka hlavy), zadní lavice (u čtyřdveřových a
 * kombi), palubní deska s přístrojovým štítem, volant na sloupku a tmavá podlaha. Barva čalounění podle
 * barvy auta (světlé auto → béžové, jinak tmavé). Vidět je skly; dolní část zakryje bok karoserie.
 */
function interiorFaces(g: CarGeo, look: CarLook): Face[] {
  const F: Face[] = [], n = parseInt(look.color.slice(1), 16), lum = ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.55 + (n & 255) * 0.15;
  const UP = lum > 150 ? '#9c8a72' : '#3b3638', UP2 = lum > 150 ? '#8a7962' : '#312d2f', DASH = '#2a292d', zi = g.zB - 0.1, sx = seatX(g), hx = sx - 0.11;
  const seat = (xh: number, z: number, w: number, tall: number) => {
    // sedák (mírně skloněný dozadu), opěradlo sklopené ~22°, opěrka hlavy
    F.push(...box(xh - 0.06, xh + 0.42, z - w / 2, z + w / 2, 0.36, 0.5, UP2, UP, { stroke: false }));
    const b0 = xh - 0.06, bt = 0.12, rec = 0.38 * tall, top = 0.5 + 0.62 * tall, zz = [z - w / 2 + 0.02, z + w / 2 - 0.02];
    const P = (x: number, zq: number, h: number): V3 => [x, zq, h], o: V3 = [b0 - rec / 2 - bt / 2, z, (0.5 + top) / 2];
    const fr = [P(b0, zz[0], 0.48), P(b0 - rec, zz[0], top), P(b0 - rec, zz[1], top), P(b0, zz[1], 0.48)], bk = fr.map((q) => P(q[0] - bt, q[1], q[2]));
    F.push({ pts: fr, color: UP, o, stroke: false }, { pts: [...bk].reverse(), color: UP2, o, stroke: false });
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) F.push({ pts: [fr[a], fr[b], bk[b], bk[a]], color: UP2, o, stroke: false });
    if (tall > 0.9) F.push(...box(b0 - rec - 0.1, b0 - rec + 0.02, z - 0.13, z + 0.13, top + 0.04, top + 0.2, UP2, UP, { stroke: false }));
  };
  seat(hx, SEAT_Z, 0.5, 1); seat(hx, -SEAT_Z, 0.5, 1);
  if (g.doors === 4 || g.L > 4.4) seat(hx - 0.92, 0, 2 * zi - 0.1, 0.9); // zadní lavice
  // zavazadlový prostor: podlaha kufru a vnitřek pátých dveří / zadní stěny (bez nich je zadním oknem vidět skrz)
  const xr = Math.max(g.tail[0] + 0.12, g.rwBase[0] - 0.02), xs = hx - 0.92 - 0.2;
  if (xs > xr) {
    F.push({ pts: [[xs, zi, 0.52], [xr, zi, 0.52], [xr, -zi, 0.52], [xs, -zi, 0.52]], color: '#252328', noCull: true, stroke: false });
    F.push({ pts: [[xr, zi, 0.4], [xr, -zi, 0.4], [xr, -zi, g.rwBase[1] - 0.02], [xr, zi, g.rwBase[1] - 0.02]], color: UP2, noCull: true, stroke: false });
  }
  // podlaha, palubní deska (přístrojový štít nad volantem), volant na sloupku
  F.push({ pts: [[g.wsBase[0] - 0.1, zi, 0.3], [hx - 1.1, zi, 0.3], [hx - 1.1, -zi, 0.3], [g.wsBase[0] - 0.1, -zi, 0.3]], color: '#1e1d21', noCull: true, stroke: false, bias: 0.3 });
  const xd = g.wsBase[0];
  F.push(...box(xd - 0.36, xd - 0.02, -zi + 0.04, zi - 0.04, 0.62, g.wsBase[1] - 0.03, DASH, '#323136', { stroke: false }));
  F.push(...box(xd - 0.4, xd - 0.33, SEAT_Z - 0.17, SEAT_Z + 0.17, 0.82, 0.92, '#1d1c20', '#262529', { stroke: false }));
  const wc: V3 = [sx + 0.5, SEAT_Z, 0.97], R = 0.18, tilt = 0.45, ring: V3[] = [];
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, u = Math.cos(a) * R, v = Math.sin(a) * R; ring.push([wc[0] + v * Math.sin(tilt), wc[1] + u, wc[2] + v * Math.cos(tilt)]); }
  F.push({ pts: ring, color: '#18171b', noCull: true, stroke: false, post: (Pj) => {
    // věnec (tmavý obrys) a sloupek k palubní desce
    const ctx = CTX!; ctx.strokeStyle = '#111014'; ctx.lineWidth = Math.max(0.8, 0.035 * PPM); ctx.beginPath(); ring.forEach((q, i) => { const p = Pj(q); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.closePath(); ctx.stroke();
    const a = Pj(wc), b = Pj([xd - 0.3, SEAT_Z, 0.82]); ctx.lineWidth = Math.max(0.8, 0.05 * PPM); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  } });
  // volant se kreslí se středem kola (plocha věnce je průhledná výplní – jen tmavý obrys)
  F[F.length - 1].alpha = 0.25;
  // interiér se řadí vždy za bližší bok karoserie (jinak by malé plochy uvnitř „prosvítaly“ plechem)
  for (const f of F) f.bias = (f.bias ?? 0) + 0.5;
  return F;
}

const COATS = ['#2d3a55', '#4a2f33', '#3b4a3c', '#5b4a3a', '#2f2f36', '#6a5a48', '#3a3550'], HAIR = ['#2b211c', '#4a3526', '#7a5b3a', '#b9a38a', '#1f1c1b'], HATS = ['#8c2f2f', '#2f4f6f', '#d8d0c0', '#3e5a46'];
/** jednoduchý řidič projíždějícího auta: opřený trup v kabátě, ruce k volantu, hlava (vlasy / čepice) */
function dummyDriver(g: CarGeo, v: number): Face[] {
  const F: Face[] = [], sx = seatX(g), hx = sx - 0.11, z = SEAT_Z, coat = COATS[v % COATS.length], skin = ['#e8c4a8', '#d9ac8a', '#b98762', '#f0d2bc'][v % 4];
  const tP = (x: number, zz: number, h: number): V3 => [x, zz, h];
  // trup: opřený ~18° dozadu (od pánve k ramenům)
  const r0 = hx + 0.02, r1 = hx - 0.15, b = 0.17, sh = 1.08, o: V3 = [hx - 0.08, z, 0.8];
  const fr = [tP(r0 + 0.1, z - b, 0.55), tP(r1 + 0.1, z - b, sh), tP(r1 + 0.1, z + b, sh), tP(r0 + 0.1, z + b, 0.55)], bk = fr.map((q) => tP(q[0] - 0.2, q[1], q[2]));
  F.push({ pts: fr, color: coat, o, stroke: false }, { pts: [...bk].reverse(), color: coat, o, stroke: false });
  for (const [a, c] of [[0, 1], [1, 2], [2, 3], [3, 0]]) F.push({ pts: [fr[a], fr[c], bk[c], bk[a]], color: coat, o, stroke: false });
  // ruce k volantu (rameno → volant) jako tenké hranoly
  for (const s of [-1, 1]) F.push(...box(r1 + 0.02, sx + 0.44, z + s * 0.17 - 0.04, z + s * 0.17 + 0.04, 0.9, 0.98, coat, coat, { stroke: false }));
  // krk, hlava, vlasy nebo čepice
  F.push(...box(r1 - 0.02, r1 + 0.06, z - 0.05, z + 0.05, sh, sh + 0.06, skin, skin, { stroke: false }));
  F.push(...box(r1 - 0.06, r1 + 0.11, z - 0.08, z + 0.08, sh + 0.06, sh + 0.27, skin, skin, { stroke: false }));
  const hat = v % 3 === 0;
  F.push(...box(r1 - 0.08, r1 + 0.06, z - 0.09, z + 0.09, sh + (hat ? 0.2 : 0.22), sh + (hat ? 0.33 : 0.29), hat ? HATS[v % HATS.length] : HAIR[v % HAIR.length], hat ? HATS[v % HATS.length] : HAIR[v % HAIR.length], { stroke: false }));
  for (const f of F) f.bias = (f.bias ?? 0) + 0.5;
  return F;
}

/** kolo: běhoun, bok pneumatiky, disk s paprsky (otáčí se), střed */
function carWheel(xw: number, s: number, zc: number, r: number, w: number, rot: number): Face[] {
  const N = 16, F: Face[] = [], zo = s * (zc + w / 2), zi = s * (zc - w / 2), o: V3 = [xw, s * zc, r];
  const ring = (z: number, rr: number, ph = 0) => Array.from({ length: N }, (_, i) => { const a = rot + ph + (i / N) * Math.PI * 2; return [xw + Math.cos(a) * rr, z, r + Math.sin(a) * rr] as V3; });
  const A = ring(zi, r), B = ring(zo, r);
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; F.push({ pts: [A[i], A[j], B[j], B[i]], color: i % 2 ? TIRE : '#29282c', o, stroke: false }); }
  F.push({ pts: B, color: '#262529', o, stroke: false });
  const zr = zo + s * 0.006;
  F.push({ pts: ring(zr, r * 0.64), color: RIM, o, bias: -0.004, stroke: false, post: (Pj) => {
    const ctx = CTX!, c = Pj([xw, zr, r]);
    ctx.strokeStyle = 'rgba(60,62,70,0.85)'; ctx.lineWidth = Math.max(0.6, 0.03 * PPM);
    for (let i = 0; i < 5; i++) { const a = rot + (i / 5) * Math.PI * 2, e = Pj([xw + Math.cos(a) * r * 0.58, zr, r + Math.sin(a) * r * 0.58]); ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.stroke(); }
    const e0 = Pj([xw + r * 0.12, zr, r]); ctx.fillStyle = '#d8dbe2'; ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(0.8, Math.abs(e0.x - c.x)), 0, Math.PI * 2); ctx.fill();
  } });
  F.push({ pts: [...A].reverse(), color: TIRE, o, stroke: false });
  return F;
}

let CTX: Ctx | null = null, PPM = 50;
function line(P: (v: V3) => Vec2, a: V3, b: V3, color: string, w: number) { const ctx = CTX!; const p = P(a), q = P(b); ctx.strokeStyle = color; ctx.lineWidth = Math.max(0.6, w * PPM); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
function poly(P: (v: V3) => Vec2, pts: V3[], fill: string) { const ctx = CTX!; ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((v, i) => { const p = P(v); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.closePath(); ctx.fill(); }
const doorX = (g: CarGeo) => ({ x0: g.wsBase[0] - 0.05, xb: g.doors === 4 ? (g.wsTop[0] + g.roofBack[0]) / 2 + 0.05 : g.roofBack[0] + 0.25, x3: g.doors === 4 ? g.rwBase[0] + 0.14 : g.roofBack[0] + 0.25 });
/** spáry dveří, kliky, lesk na rameni, tmavý práh */
function sideDetail(P: (v: V3) => Vec2, S: Shape, s: number, d: CarDraw, col: string) {
  const g = S.g, z = s * g.zB * 1.002, hs = (x: number) => S.sec(x)[0][1], c = 'rgba(25,20,30,0.5)', { x0, xb, x3 } = doorX(g);
  for (const x of [x0, xb, x3]) line(P, [x, z, Math.max(0.34, archH(g, x) + 0.02)], [x, z, hs(x) - 0.005], c, 0.011);
  line(P, [x3, z, 0.34], [x0, z, 0.34], c, 0.009);
  for (const x of [xb - 0.18, ...(g.doors === 4 ? [x3 - 0.18] : [])]) line(P, [x, z, hs(x) - 0.1], [x + 0.13, z, hs(x) - 0.1], 'rgba(225,225,235,0.75)', 0.02);
  // lesk podél ramene a světlejší linka ve výšce kliky
  const ctx = CTX!; ctx.save(); ctx.globalAlpha = 0.22;
  for (let x = S.cxR + 0.05; x < S.cxF - 0.1; x += 0.25) line(P, [x, z, hs(x) - 0.015], [Math.min(S.cxF, x + 0.25), z, hs(Math.min(S.cxF, x + 0.25)) - 0.015], '#ffffff', 0.016);
  ctx.restore();
  // tmavý práh mezi koly
  poly(P, [[g.xr + 0.46, z, 0.28], [g.xf - 0.46, z, 0.28], [g.xf - 0.46, z, 0.36], [g.xr + 0.46, z, 0.36]], shade(col, 0.5));
  void d;
}
function lamp(P: (v: V3) => Vec2, at: V3, color: string, r: number, glow: number) {
  if (glow <= 0) return;
  const ctx = CTX!, p = P(at), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 6 * PPM);
  g.addColorStop(0, color.replace(/[\d.]+\)$/, `${(0.5 * glow).toFixed(2)})`)); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 6 * PPM, 0, Math.PI * 2); ctx.fill();
}
function frontDetail(P: (v: V3) => Vec2, S: Shape, d: CarDraw) {
  const g = S.g, x = g.nose[0] + 0.004, half = g.zB - S.rc, t = S.sec(g.nose[0])[0][1];
  poly(P, [[x, -0.3, 0.43], [x, 0.3, 0.43], [x, 0.27, Math.min(t - 0.03, 0.56)], [x, -0.27, Math.min(t - 0.03, 0.56)]], '#25252b'); // maska
  for (let i = -2; i <= 2; i++) line(P, [x, -0.26, 0.45 + (i + 2) * 0.022], [x, 0.26, 0.45 + (i + 2) * 0.022], 'rgba(120,120,130,0.45)', 0.006);
  const hl = d.lights ? '#fff6dc' : '#e4e0d6';
  for (const s of [1, -1]) {
    const za = s * (half - 0.01), zb = s * (half - 0.26);
    poly(P, [[x, za, 0.47], [x, zb, 0.47], [x, zb, Math.min(t - 0.02, 0.57)], [x, za, Math.min(t - 0.02, 0.6)]], hl);
    lamp(P, [x, (za + zb) / 2, 0.53], 'rgba(255,240,200,1)', 0.07, d.lights ? 1 : 0);
  }
  blinkers(P, S, d, x, 1);
}
function rearDetail(P: (v: V3) => Vec2, S: Shape, d: CarDraw) {
  const g = S.g, x = g.tail[0] - 0.004, half = g.zB - S.rc, t = S.sec(g.tail[0])[0][1];
  for (const s of [1, -1]) {
    const za = s * (half - 0.01), zb = s * (half - 0.24);
    poly(P, [[x, za, 0.45], [x, zb, 0.45], [x, zb, Math.min(t - 0.02, 0.58)], [x, za, Math.min(t - 0.02, 0.6)]], d.brake ? '#ff3a30' : '#a8222a');
    lamp(P, [x, (za + zb) / 2, 0.52], 'rgba(220,30,30,1)', 0.065, d.brake ? 1 : d.lights ? 0.35 : 0);
  }
  poly(P, [[x, -0.22, 0.43], [x, 0.22, 0.43], [x, 0.22, 0.54], [x, -0.22, 0.54]], 'rgba(235,232,215,0.9)'); // SPZ
  blinkers(P, S, d, x, -1);
}
function blinkers(P: (v: V3) => Vec2, S: Shape, d: CarDraw, x: number, end: number) {
  if (!d.blink) return;
  const on = Math.floor(d.t * 2.6) % 2 === 0; if (!on) return;
  const z = d.blink * (S.g.zB - S.rc - 0.04), ctx = CTX!, p = P([x, z, end > 0 ? 0.44 : 0.47]);
  ctx.fillStyle = 'rgba(255,170,40,1)'; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, 0.05 * PPM), 0, Math.PI * 2); ctx.fill();
  lamp(P, [x, z, end > 0 ? 0.44 : 0.47], 'rgba(255,165,40,1)', 0.05, 1);
}

/** otevřené dveře řidiče (vlevo, z > 0): tmavý otvor v boku a ve skle, dveřní panel natočený kolem pantu vpředu */
function doorFaces(S: Shape, col: string, open: number): Face[] {
  const g = S.g, zB = g.zB, { x0: xd0, xb: xd1 } = doorX(g);
  const hs = (x: number) => S.sec(x)[0][1], q2 = (x: number) => S.sec(x)[2], q3 = (x: number) => S.sec(x)[3];
  // tuhé otočení kolem pantu: zadní hrana jde ven, vnější plech se natáčí dopředu
  const th = open * 1.1, rot = (x: number, z: number, h: number): V3 => [xd0 - (xd0 - x) * Math.cos(th) + (z - zB) * Math.sin(th), zB + (xd0 - x) * Math.sin(th) + (z - zB) * Math.cos(th), h];
  const F: Face[] = [];
  F.push({ pts: [[xd0, zB + 0.004, 0.32], [xd1, zB + 0.004, 0.32], [xd1, zB + 0.004, hs(xd1)], [xd0, zB + 0.004, hs(xd0)]], color: '#1b1a22', noCull: true, bias: -0.04, stroke: false });
  F.push({ pts: [[xd0, q2(xd0)[0] + 0.004, q2(xd0)[1]], [xd1, q2(xd1)[0] + 0.004, q2(xd1)[1]], [xd1, q3(xd1)[0] + 0.004, q3(xd1)[1]], [xd0, q3(xd0)[0] + 0.004, q3(xd0)[1]]], color: '#22212a', noCull: true, bias: -0.04, stroke: false });
  F.push({ pts: [[xd0 - 0.5, zB - 0.05, 0.55], [xd1 + 0.05, zB - 0.05, 0.55], [xd1 + 0.05, zB - 0.05, 0.95], [xd0 - 0.5, zB - 0.05, 0.95]], color: '#5a3e34', noCull: true, bias: -0.06, stroke: false });
  F.push({ pts: [rot(xd0, zB, 0.32), rot(xd1, zB, 0.32), rot(xd1, zB, hs(xd1)), rot(xd0, zB, hs(xd0))], color: col, noCull: true, bias: -0.3 });
  F.push({ pts: [rot(xd0, zB, hs(xd0)), rot(xd1, zB, hs(xd1)), rot(xd1, q3(xd1)[0], q3(xd1)[1]), rot(xd0, q3(xd0)[0], q3(xd0)[1])], color: GLASS, alpha: 0.7, noCull: true, bias: -0.3 });
  return F;
}

/**
 * Sníh: souvislá zaoblená vrstva (peřina) na střeše, kapotě a kufru, která kopíruje povrch karoserie.
 * Tloušťka se mezi buňkami plynule mění (ometená buňka = čistý lak, okraj se svažuje), přes hrany
 * přečnívá převislý lem, povrch je mírně zvlněný. Skla: námraza / sníh po buňkách, boky dole břečka.
 */
function snowFaces(S: Shape, sn: CarSnow): Face[] {
  const g = S.g, F: Face[] = [], o: V3 = [0, 0, 0.5], TH = 0.17;
  /** tloušťka (0–1) v podílu f oblasti: lineárně mezi středy buněk */
  const cellT = (arr: number[], f: number) => {
    const n = arr.length, u = Math.max(0, Math.min(n - 1, f * n - 0.5)), i = Math.floor(u), k = u - i;
    return arr[i] * (1 - k) + arr[Math.min(n - 1, i + 1)] * k;
  };
  const noise = (x: number, z: number) => 1 + 0.06 * Math.sin(x * 11.3 + z * 7.1) + 0.035 * Math.sin(x * 29.7 - z * 17.3);
  /** oblast: od a do b (x), buňky, okraj sněhu v průřezu (index bodu) */
  const blanket = (arr: number[], xa: number, xb: number, edgeIdx: number) => {
    const n = Math.max(3, Math.ceil(Math.abs(xb - xa) / 0.08)), lat = [-1.05, -0.95, -0.75, -0.45, -0.15, 0.15, 0.45, 0.75, 0.95, 1.05];
    const rows: { x: number; T: number; pts: V3[] }[] = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n, x = xa + (xb - xa) * f, L = Math.abs(xb - xa);
      const taper = Math.min(1, Math.min(f, 1 - f) * L / 0.06);
      const T = cellT(arr, f) * (0.45 + 0.55 * taper);
      const zE = S.sec(x)[edgeIdx][0];
      const pts = lat.map((u) => {
        const z = u * zE, au = Math.abs(u), base = surfAt(S, x, Math.min(Math.abs(z), zE));
        const p = au <= 0.95 ? 1 - Math.pow(au / 0.95, 4) * 0.4 : 0.18; // zaoblený okraj, lem přečnívá a visí
        const h = base + TH * T * p * noise(x, z) + (au > 0.95 ? -0.015 * T : 0.004);
        return [x, z, h] as V3;
      });
      rows.push({ x, T, pts });
    }
    // podélné pásy po úsecích se stejnou krytostí (tenký zbytek po ometení = průsvitný poprašek) –
    // jeden mnohoúhelník na pás, bez švů mezi dlaždicemi
    const level = (i: number) => { const T = Math.max(rows[i].T, rows[i + 1].T); return T < 0.015 ? 0 : Math.min(10, Math.ceil((0.12 + T * 3.6) * 10)); };
    let i0 = 0;
    while (i0 < rows.length - 1) {
      const q = level(i0); let i1 = i0 + 1; while (i1 < rows.length - 1 && level(i1) === q) i1++;
      if (q > 0 && q < 10) {
        // poprašek: jedna průsvitná plocha přes celou šířku (překryvy pásů by dělaly světlé čáry)
        const a: V3[] = [], b: V3[] = [];
        for (let i = i0; i <= i1; i++) { a.push(rows[i].pts[1]); b.push(rows[i].pts[lat.length - 2]); }
        F.push({ pts: [...a, ...b.reverse()], color: SNOW, o, bias: -0.5, lit: 0.3, alpha: q / 10, stroke: false, noSeam: true });
      } else if (q > 0) for (let j = 0; j < lat.length - 1; j++) {
        const edge = j === 0 || j === lat.length - 2, a: V3[] = [], b: V3[] = [];
        for (let i = i0; i <= i1; i++) { a.push(rows[i].pts[j]); b.push(rows[i].pts[j + 1]); }
        F.push({ pts: [...a, ...b.reverse()], color: edge ? SNOW_SH : SNOW, o, stroke: false, bias: -0.5, lit: 0.3, alpha: q >= 10 ? undefined : q / 10 });
      }
      i0 = i1;
    }
    // čela vrstvy (začátek a konec oblasti)
    for (const R of [rows[0], rows[rows.length - 1]]) {
      if (R.T < 0.05) continue;
      const bot = R.pts.map((p) => [p[0], p[1], surfAt(S, p[0], Math.min(Math.abs(p[1]), S.sec(p[0])[edgeIdx][0])) - 0.005] as V3);
      F.push({ pts: [...R.pts, ...bot.reverse()], color: SNOW_SH, o, stroke: false, bias: -0.5, lit: 0.4 });
    }
  };
  blanket(sn.roof, g.wsTop[0] + 0.02, g.roofBack[0] - 0.02, 4);
  blanket(sn.hood, g.wsBase[0] + 0.02, g.hoodF[0] - 0.02, 1);
  blanket(sn.trunk, g.rwBase[0] - 0.02, g.trunkEnd[0] + 0.02, 1);
  // čelní a zadní sklo: námraza → sníh (průsvitné → neprůhledné), po buňkách s plynulým přechodem
  const glass = (arr: number[], xa: number, xb: number) => {
    const n = Math.max(3, Math.ceil(Math.abs(xb - xa) / 0.09)), lat = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
    for (let i = 0; i < n; i++) {
      const f0 = i / n, f1 = (i + 1) / n, t = (cellT(arr, f0) + cellT(arr, f1)) / 2; if (t < 0.03) continue;
      const x0 = xa + (xb - xa) * f0, x1 = xa + (xb - xa) * f1, e0 = S.sec(x0)[4][0], e1 = S.sec(x1)[4][0];
      const P = (x: number, e: number, u: number): V3 => [x, u * e, surfAt(S, x, Math.abs(u * e)) + 0.006 + 0.03 * t * (1 - Math.abs(u) * 0.5)];
      F.push({ pts: [...lat.map((u) => P(x0, e0, u)), ...[...lat].reverse().map((u) => P(x1, e1, u))], color: t > 0.6 ? SNOW : FROST, alpha: Math.min(0.96, 0.22 + 0.8 * t), o, stroke: false, bias: -0.3, lit: 0.3 });
    }
  };
  glass(sn.ws, g.wsBase[0] - 0.01, g.wsTop[0] + 0.01);
  glass(sn.rw, g.roofBack[0] - 0.01, g.rwBase[0] + 0.01);
  // boční okna: sníh / námraza od spodní hrany okna nahoru
  const sideWin = (arr: number[], s: number) => {
    const xa = g.rwBase[0] + 0.12, xb = g.wsTop[0] - 0.06, nc = arr.length;
    for (let c = 0; c < nc; c++) {
      const t = arr[c]; if (t < 0.03) continue;
      const fr = Math.min(1, 0.3 + 0.7 * t), top: V3[] = [], bot: V3[] = [];
      const ca = g.rwBase[0] + ((g.wsBase[0] - g.rwBase[0]) * c) / nc, cb = g.rwBase[0] + ((g.wsBase[0] - g.rwBase[0]) * (c + 1)) / nc;
      const x0 = Math.max(xa, ca), x1 = Math.min(xb, cb); if (x1 - x0 < 0.02) continue;
      for (let k = 0; k <= 4; k++) {
        const x = x0 + ((x1 - x0) * k) / 4, q = S.sec(x), u = fr * (0.9 + 0.1 * Math.sin(x * 23 + s));
        if (Math.abs(x - (doorX(g).xb - 0.05)) < 0.05) continue;
        bot.push([x, s * (q[2][0] + 0.006), q[2][1]]);
        top.push([x, s * (q[2][0] + (q[3][0] - q[2][0]) * u + 0.006), q[2][1] + (q[3][1] - q[2][1]) * u]);
      }
      if (bot.length < 2) continue;
      F.push({ pts: [...bot, ...top.reverse()], color: t > 0.6 ? SNOW : FROST, alpha: Math.min(0.95, 0.3 + 0.7 * t), o, stroke: false, bias: -0.3, lit: 0.4 });
    }
  };
  sideWin(sn.winL, 1); sideWin(sn.winR, -1);
  // břečka na spodních bocích (odstřik od shrnováku): zubatý horní okraj, nad podběhy se stáčí
  const low = (arr: number[], s: number) => {
    const z = s * (g.zB + 0.006), x0 = S.cxR, x1 = S.cxF, n = 48;
    let run: { top: V3[]; bot: V3[]; t: number } | null = null;
    const flush = () => { if (run && run.top.length > 1) F.push({ pts: [...run.bot, ...run.top.reverse()], color: SLUSH, alpha: Math.min(0.9, 0.35 + 0.55 * run.t / run.top.length), o, stroke: false, bias: -0.2, lit: 0.5 }); run = null; };
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, f = (x - g.tail[0]) / g.L, t = cellT(arr, f), hb = archH(g, x);
      const ht = 0.3 + (0.1 + 0.32 * t) * (0.7 + 0.3 * Math.sin(x * 23) * Math.sin(x * 7.7 + 1));
      if (t < 0.04 || ht <= hb + 0.015) { flush(); continue; }
      run ??= { top: [], bot: [], t: 0 };
      run.bot.push([x, z, hb]); run.top.push([x, z, ht]); run.t += t;
    }
    flush();
  };
  low(sn.lowL, 1); low(sn.lowR, -1);
  return F;
}

/** Nakreslí auto. P = střed na zemi (svět), hd = směr (rad, svět), kS = měřítko modelu (postavy). */
export function drawCar(ctx: Ctx, cam: Camera, P: World, hd: number, kS: number, ppm: number, look: CarLook, d: CarDraw) {
  CTX = ctx; PPM = ppm;
  const g = carGeo(look.body), pl = place(cam, P, hd, kS);
  // měkký stín pod autem
  const sh = [[-g.L / 2 - 0.1, -g.zB - 0.15], [g.L / 2 + 0.1, -g.zB - 0.15], [g.L / 2 + 0.1, g.zB + 0.1], [-g.L / 2 - 0.1, g.zB + 0.1]].map(([x, z]) => pl.proj([x, z, 0]));
  ctx.save(); ctx.fillStyle = 'rgba(20,25,50,0.35)'; ctx.filter = `blur(${Math.max(1, 0.12 * ppm).toFixed(1)}px)`;
  ctx.beginPath(); sh.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill(); ctx.restore();
  // hromádky smetaného sněhu vedle auta (na zemi u chodníku / u silnice)
  for (const [side, amt] of [[-1, d.pile?.kerb ?? 0], [1, d.pile?.road ?? 0]] as const) {
    if (amt < 0.03) continue;
    for (let i = 0; i < 4; i++) {
      const x = -g.L * 0.3 + (g.L * 0.6 * i) / 3, r = (0.12 + 0.1 * amt) * (0.8 + 0.25 * Math.sin(i * 2.3)), c0 = pl.proj([x, side * (g.zB + 0.32), 0]), c1 = pl.proj([x + r, side * (g.zB + 0.32), 0]), top = pl.proj([x, side * (g.zB + 0.32), r * 0.8 * amt + 0.04]);
      const rx = Math.max(1.5, Math.abs(c1.x - c0.x)), ry = Math.max(1, c0.y - top.y);
      ctx.fillStyle = 'rgba(150,150,190,0.35)'; ctx.beginPath(); ctx.ellipse(c0.x, c0.y - ry * 0.25, rx * 1.1, ry * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ece8f0'; ctx.beginPath(); ctx.ellipse(c0.x, c0.y - ry * 0.5, rx, ry * 0.65, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  drawFaces(ctx, cam, pl, carFaces(g, look, d), ppm, { X: 0.2, Z: 0.6, H: 0.9 });
  if (d.after) d.after();
  // světla rozsvícená za jízdy: kužel na vozovku před autem
  if (d.lights) {
    const a = pl.proj([g.nose[0] + 0.3, 0, 0]), b = pl.proj([g.nose[0] + 4, 0, 0]);
    const gr = ctx.createLinearGradient(a.x, a.y, b.x, b.y); gr.addColorStop(0, 'rgba(255,235,190,0.22)'); gr.addColorStop(1, 'rgba(255,235,190,0)');
    const c1 = pl.proj([g.nose[0] + 0.2, -g.zB, 0]), c2 = pl.proj([g.nose[0] + 4, -g.zB - 0.8, 0]), c3 = pl.proj([g.nose[0] + 4, g.zB + 0.8, 0]), c4 = pl.proj([g.nose[0] + 0.2, g.zB, 0]);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c4.x, c4.y); ctx.closePath(); ctx.fill();
  }
}
export const CAR_COLORS = ['#8c2f2f', '#2f4f6f', '#3e5a46', '#c9b48a', '#5a5a62', '#6b4a3a', '#7a6a9a', '#b0a89a'];

/**
 * Procedurální 3D model historické dvounápravové tramvaje (Vánoční město, linka 3).
 *
 * Rozměry (m): délka 9,0, šířka 2,25, střecha 3,2; rozvor 3,2, kola ⌀ 0,7, rozchod 1,0.
 * Počátek TramRoot = temeno kolejnice uprostřed rozvoru. Osa x vpřed (+x = čelo s řidičem a
 * rozsvíceným reflektorem), y nahoru, z doleva (z > 0 = levý bok).
 *
 * Uzly: TramRoot → Body (skříň, okna s hloubkou, plošiny, schůdky, madla, zábradlí, čela),
 * Roof (oblouk střechy, světlík), SnowCaps (sníh jen na vodorovných plochách), Bogie (rám, pera,
 * ložiska, nápravy) → Wheel_FL/FR/RL/RR, Door_{Left,Right}_{Front,Rear} (dvě křídla A/B se sklápějí
 * dovnitř plošiny), Collector (lyra), Interior (lavice, příčky, kontrolér, světla, cestující),
 * Driver, Headlamp, TailLights, Sign (cedule „3“).
 * Materiály: tmavě vínový spodek, krémový pás oken, šedozelená střecha, dřevěné rámy, mosaz.
 */
import { MB, node, translate, rotY, rotZ, rotX, mul, type Material, type Node3, type V3, type M34 } from './mesh';

export const TRAM = {
  length: 9.0, width: 2.25, roof: 3.2, wheelbase: 3.2, wheelR: 0.35, gauge: 1.0,
  floorY: 0.82, stepY: 0.44, hw: 1.125, xs: 3.85, xe: 4.5,
  /** výška troleje nad temenem kolejnice (dosah lyry) */ wireH: 5.2,
  /** dveře na plošinách: rozsah x (přední; zadní zrcadlově) */ door: [2.95, 3.75] as [number, number],
};

const M = {
  red: 0, cream: 1, roof: 2, wood: 3, brass: 4, glass: 5, iron: 6, steel: 7, inWood: 8, floor: 9, ceil: 10, bulb: 11,
  lens: 12, tail: 13, snow: 14, signPanel: 15, signInk: 16, coatNavy: 17, coatWine: 18, coatBrown: 19, coatGrey: 20, skin: 21,
  hat: 22, lensOff: 23, black: 24, ventGlass: 25, redDark: 26, scarf: 27, coatGreen: 28,
};
export const TRAM_MATERIALS: Material[] = [
  { name: 'Lak_vinovy', color: [0.47, 0.09, 0.11], spec: 0.35 },
  { name: 'Lak_kremovy', color: [0.88, 0.81, 0.64], spec: 0.25 },
  { name: 'Strecha_sedozelena', color: [0.40, 0.45, 0.40] },
  { name: 'Drevo_ramy', color: [0.38, 0.22, 0.12], spec: 0.15 },
  { name: 'Mosaz', color: [0.76, 0.58, 0.28], spec: 0.9, metal: 1 },
  { name: 'Sklo', color: [1.0, 0.86, 0.6], alpha: 0.42, emit: 0.42, emitColor: [1.0, 0.82, 0.5], spec: 0.5 },
  { name: 'Ocel_tmava', color: [0.12, 0.12, 0.13], spec: 0.2, metal: 1 },
  { name: 'Ocel_kola', color: [0.33, 0.33, 0.34], spec: 0.5, metal: 1 },
  { name: 'Interier_drevo', color: [0.55, 0.32, 0.16], emit: 0.3, emitColor: [0.72, 0.45, 0.22] },
  { name: 'Interier_podlaha', color: [0.3, 0.21, 0.14], emit: 0.18, emitColor: [0.45, 0.3, 0.16] },
  { name: 'Interier_strop', color: [0.95, 0.9, 0.74], emit: 0.4, emitColor: [1.0, 0.86, 0.6] },
  { name: 'Zarovka', color: [1.0, 0.9, 0.62], emit: 1 },
  { name: 'Reflektor', color: [1.0, 0.95, 0.82], emit: 1 },
  { name: 'Koncove_svetlo', color: [0.95, 0.12, 0.08], emit: 0.9 },
  { name: 'Snih', color: [0.95, 0.96, 0.99], spec: 0.1 },
  { name: 'Cedule', color: [0.99, 0.95, 0.82], emit: 0.85 },
  { name: 'Cedule_cislo', color: [0.07, 0.07, 0.07] },
  { name: 'Kabat_modry', color: [0.16, 0.18, 0.27], emit: 0.12, emitColor: [0.35, 0.28, 0.2] },
  { name: 'Kabat_vinovy', color: [0.36, 0.12, 0.12], emit: 0.12, emitColor: [0.4, 0.22, 0.14] },
  { name: 'Kabat_hnedy', color: [0.34, 0.24, 0.16], emit: 0.12, emitColor: [0.42, 0.28, 0.16] },
  { name: 'Kabat_sedy', color: [0.42, 0.42, 0.44], emit: 0.12, emitColor: [0.42, 0.34, 0.24] },
  { name: 'Plet', color: [0.86, 0.68, 0.55], emit: 0.22, emitColor: [0.9, 0.66, 0.45] },
  { name: 'Klobouk', color: [0.1, 0.09, 0.09] },
  { name: 'Reflektor_zhasnuty', color: [0.58, 0.58, 0.54], spec: 0.7 },
  { name: 'Guma_cerna', color: [0.05, 0.05, 0.05] },
  { name: 'Svetlik_sklo', color: [0.42, 0.33, 0.22], emit: 0.35, emitColor: [0.85, 0.62, 0.32] },
  { name: 'Lak_vinovy_tmavy', color: [0.3, 0.06, 0.07], spec: 0.2 },
  { name: 'Sala', color: [0.75, 0.62, 0.32], emit: 0.12 },
  { name: 'Kabat_zeleny', color: [0.2, 0.28, 0.22], emit: 0.12, emitColor: [0.38, 0.32, 0.2] },
];

/** polovina šířky skříně v místě x (rovné boky, eliptické čelo) */
export function halfW(x: number): number {
  const ax = Math.abs(x); if (ax <= TRAM.xs) return TRAM.hw;
  const t = Math.min(1, (ax - TRAM.xs) / (TRAM.xe - TRAM.xs)), p = 2.4;
  return TRAM.hw * Math.pow(Math.max(0, 1 - Math.pow(t, p)), 1 / p);
}

type OPt = { x: number; z: number; kind: 'side' | 'nose'; key: number; end?: 1 | -1 };
/** Obrys skříně v půdorysu (proti směru hodinových ručiček shora): levý bok, přední čelo, pravý bok, zadní čelo. */
function outline(): OPt[] {
  const { xs, xe, hw } = TRAM, L = xe - xs, p = 2.4, out: OPt[] = [];
  const brk = [-xs, -3.75, -2.95, -2.85, 2.85, 2.95, 3.75, xs];
  // okna salonu: 5 na bok
  const n = 5, pil = 0.12, wW = (5.4 - (n + 1) * pil) / n;
  for (let i = 0; i < n; i++) { const a = -2.7 + pil + i * (wW + pil); brk.push(a, a + wW); }
  brk.push(-2.7, 2.7);
  const xsL = [...new Set(brk.map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  const nose = (end: 1 | -1, ph: number) => {
    {
      const r = (ph * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
      const x = end * (xs + L * Math.sign(c) * Math.pow(Math.abs(c), 2 / p)), z = hw * Math.sign(s) * Math.pow(Math.abs(s), 2 / p) * (end === 1 ? 1 : -1);
      out.push({ x, z, kind: 'nose', key: ph, end });
    }
  };
  for (const x of xsL) out.push({ x, z: hw, kind: 'side', key: x });
  // přední čelo: φ 85 → −85 (zleva doprava); body na hranách oken čela
  const front = [80, 70, 60, 52, 50, 42, 34, 26, 18, 15, 8, 0, -8, -15, -18, -26, -34, -42, -50, -52, -60, -70, -80];
  for (const ph of front) nose(1, ph);
  for (const x of [...xsL].reverse()) out.push({ x, z: -hw, kind: 'side', key: x });
  for (const ph of front) nose(-1, ph);
  return out;
}
type Op = null | 'win' | 'door' | 'nwin';
function openingOf(a: OPt, b: OPt): Op {
  if (a.kind === 'side' && b.kind === 'side' && a.z === b.z) {
    const m = (a.x + b.x) / 2, am = Math.abs(m);
    if (am > TRAM.door[0] && am < TRAM.door[1]) return 'door';
    if (am < 2.7) { const n = 5, pil = 0.12, wW = (5.4 - (n + 1) * pil) / n, u = m + 2.7 - pil; const k = Math.floor(u / (wW + pil)); return u - k * (wW + pil) < wW && u > 0 ? 'win' : null; }
    return null;
  }
  if (a.kind === 'nose' && b.kind === 'nose' && a.end === b.end) {
    const m = Math.abs((a.key + b.key) / 2);
    return m < 15 || (m > 18 && m < 50) ? 'nwin' : null;
  }
  return null;
}

/** Vrstvy v pásech (y): spodek, lišta, sloupky okna, nadokenní pás. */
const Y = { skirt: 0.62, belt0: 1.42, belt1: 1.5, win0: 1.56, win1: 2.22, top: 2.3, letter: 2.55, ceil: 2.5 };

function buildBody(): { body: MB; inner: MB } {
  const b = new MB(), it = new MB();
  const O = outline(), n = O.length, t = 0.055;
  // normály obrysu (ven)
  const N = O.map((p, i) => { const a = O[(i - 1 + n) % n], c = O[(i + 1) % n], dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
  // směr ven musí mířit od osy: oprav znaménko podle polohy
  for (let i = 0; i < n; i++) { if (N[i][0] * O[i].x + N[i][1] * O[i].z * 3 < 0) { N[i][0] *= -1; N[i][1] *= -1; } }
  const P = (i: number, off: number): [number, number] => [O[i].x - N[i][0] * off, O[i].z - N[i][1] * off];
  const wallQ = (mb: MB, i: number, j: number, off: number, y0: number, y1: number, mat: number) => {
    const [ax, az] = P(i, off), [bx, bz] = P(j, off); mb.use(mat);
    const na: V3 = off > 0.03 ? [-N[i][0], 0, -N[i][1]] : [N[i][0], 0, N[i][1]], nb: V3 = off > 0.03 ? [-N[j][0], 0, -N[j][1]] : [N[j][0], 0, N[j][1]];
    const v0 = mb.vert([ax, y0, az], na), v1 = mb.vert([bx, y0, bz], nb), v2 = mb.vert([bx, y1, bz], nb), v3 = mb.vert([ax, y1, az], na);
    mb.tri(v0, v1, v2); mb.tri(v0, v2, v3);
  };
  const flat = (mb: MB, i: number, j: number, offA: number, offB: number, y: number, mat: number) => {
    const [a0, a1] = P(i, offA), [b0, b1] = P(j, offA), [c0, c1] = P(j, offB), [d0, d1] = P(i, offB);
    mb.use(mat).quad([a0, y, a1], [b0, y, b1], [c0, y, c1], [d0, y, d1]);
  };
  const vrev = (mb: MB, i: number, y0: number, y1: number, mat: number) => {
    const [a0, a1] = P(i, 0), [c0, c1] = P(i, t); mb.use(mat).quad([a0, y0, a1], [c0, y0, c1], [c0, y1, c1], [a0, y1, a1]);
  };
  const ops: Op[] = []; for (let i = 0; i < n; i++) ops.push(openingOf(O[i], O[(i + 1) % n]));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, op = ops[i], prev = ops[(i - 1 + n) % n];
    const isEnd = O[i].kind === 'nose' && O[j].kind === 'nose';
    // vnější plášť
    if (op !== 'door') {
      wallQ(b, i, j, 0, Y.skirt, Y.belt0, isEnd ? M.red : M.red);
      wallQ(b, i, j, -0.004, Y.belt0, Y.belt1, M.cream);
      if (op) { wallQ(b, i, j, 0, Y.belt1, Y.win0, M.cream); wallQ(b, i, j, 0, Y.win1, Y.top, M.cream); }
      else wallQ(b, i, j, 0, Y.belt1, Y.top, M.cream);
      // obložení spodku: tenké krémové linky (panely)
      wallQ(b, i, j, -0.006, 0.74, 0.765, M.cream); wallQ(b, i, j, -0.006, 1.32, 1.345, M.cream);
      wallQ(b, i, j, -0.003, Y.skirt, 0.66, M.redDark);
    } else {
      wallQ(b, i, j, 0, Y.win1, Y.top, M.cream);
    }
    wallQ(b, i, j, 0, Y.top, Y.letter, M.cream);
    wallQ(b, i, j, -0.005, Y.top + 0.02, Y.top + 0.035, M.red); // linka nad okny
    // vnitřní plášť (dřevo) – viditelný okny
    const y0in = TRAM.floorY;
    if (op === 'door') wallQ(it, i, j, t, Y.win1, Y.ceil, M.inWood);
    else if (op) { wallQ(it, i, j, t, y0in, Y.win0, M.inWood); wallQ(it, i, j, t, Y.win1, Y.ceil, M.inWood); }
    else wallQ(it, i, j, t, y0in, Y.ceil, M.inWood);
    // otvory: ostění, sklo, rámy
    if (op === 'win' || op === 'nwin') {
      flat(b, i, j, 0, t, Y.win0, M.cream); flat(b, i, j, 0, t, Y.win1, M.cream);
      wallQ(b, i, j, 0.03, Y.win0, Y.win1, M.glass);
      wallQ(b, i, j, 0.026, Y.win0, Y.win0 + 0.035, M.wood); wallQ(b, i, j, 0.026, Y.win1 - 0.035, Y.win1, M.wood);
      wallQ(b, i, j, 0.026, 2.0, 2.025, M.wood); // příčka horního výklopného dílu
    }
    if (op === 'door') { flat(b, i, j, 0, t, Y.win1, M.cream); }
    // svislá ostění na přechodu otvor ↔ stěna
    if ((op === 'win' || op === 'nwin') !== (prev === 'win' || prev === 'nwin') && op !== 'door' && prev !== 'door') {
      vrev(b, i, Y.win0, Y.win1, M.cream);
      // rám okna u ostění
      const [gx, gz] = P(i, 0.026), d = op ? 1 : -1, k = (i + d + n) % n; void k;
      b.use(M.wood).cyl([gx, Y.win0, gz], [gx, Y.win1, gz], 0.018, 4, false);
    }
    if ((op === 'door') !== (prev === 'door')) {
      vrev(b, i, TRAM.floorY, Y.win1, M.cream);
      vrev(b, i, Y.skirt, TRAM.floorY, M.redDark);
      // madla u dveří (mosaz) – vně, svisle
      const [hx, hz] = P(i, -0.05);
      b.use(M.brass).cyl([hx, 0.95, hz], [hx, 2.0, hz], 0.016, 6, true);
      b.use(M.brass).cyl([hx, 0.95, hz], [O[i].x, 0.95, O[i].z], 0.012, 4, false);
      b.use(M.brass).cyl([hx, 2.0, hz], [O[i].x, 2.0, O[i].z], 0.012, 4, false);
    }
  }
  // mosazná lišta pod okny a kolem čel (y 1.43)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; if (ops[i] === 'door') continue;
    const [ax, az] = P(i, -0.012), [bx, bz] = P(j, -0.012); b.use(M.brass).cyl([ax, Y.belt0 + 0.005, az], [bx, Y.belt0 + 0.005, bz], 0.011, 5, false);
  }
  // podlaha, spodek, strop
  const inner = O.map((_, i) => P(i, t)) as [number, number][];
  it.use(M.floor).cap(inner, TRAM.floorY, true);
  b.use(M.iron).cap(O.map((p) => [p.x, p.z] as [number, number]), Y.skirt, false);
  it.use(M.ceil).cap(inner, Y.ceil, false);
  // schůdky pod dveřmi (oba boky, obě plošiny) + šachta schodu
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const x0 = sx > 0 ? TRAM.door[0] : -TRAM.door[1], x1 = sx > 0 ? TRAM.door[1] : -TRAM.door[0], z = sz * TRAM.hw;
    b.use(M.iron).box(x0 + 0.02, x1 - 0.02, TRAM.stepY - 0.04, TRAM.stepY, sz > 0 ? z - 0.26 : z - 0.07, sz > 0 ? z + 0.07 : z + 0.26);
    b.use(M.black).box(x0 + 0.04, x1 - 0.04, TRAM.stepY, TRAM.stepY + 0.006, sz > 0 ? z - 0.2 : z - 0.04, sz > 0 ? z + 0.04 : z + 0.2); // pryžová stupnice
    b.use(M.redDark).quad([x0, TRAM.stepY, z - sz * 0.26], [x1, TRAM.stepY, z - sz * 0.26], [x1, TRAM.floorY, z - sz * 0.26], [x0, TRAM.floorY, z - sz * 0.26]);
    for (const xx of [x0, x1]) b.use(M.redDark).quad([xx, TRAM.stepY, z], [xx, TRAM.stepY, z - sz * 0.26], [xx, TRAM.floorY, z - sz * 0.26], [xx, TRAM.floorY, z]);
    // podlaha plošiny až ke dveřím
    b.use(M.floor).quad([x0, TRAM.floorY + 0.002, z - sz * 0.26], [x1, TRAM.floorY + 0.002, z - sz * 0.26], [x1, TRAM.floorY + 0.002, z - sz * 0.055], [x0, TRAM.floorY + 0.002, z - sz * 0.055]);
  }
  // ochranné mříže (lifeguard) a nárazníky na obou čelech
  for (const e of [1, -1]) {
    const xe = e * (TRAM.xe - 0.05);
    for (const y of [0.18, 0.25, 0.32]) b.use(M.wood).box(Math.min(xe - e * 0.06, xe + e * 0.05), Math.max(xe - e * 0.06, xe + e * 0.05), y, y + 0.025, -0.5, 0.5);
    for (const z of [-0.5, 0.5]) b.use(M.iron).box(Math.min(xe - e * 0.35, xe + e * 0.05), Math.max(xe - e * 0.35, xe + e * 0.05), 0.16, 0.36, z - 0.015, z + 0.015);
    b.use(M.iron).box(Math.min(e * TRAM.xe, e * (TRAM.xe + 0.12)), Math.max(e * TRAM.xe, e * (TRAM.xe + 0.12)), 0.5, 0.62, -0.12, 0.12); // spřáhlo
    b.use(M.iron).box(Math.min(e * (TRAM.xe - 0.45), e * (TRAM.xe - 0.08)), Math.max(e * (TRAM.xe - 0.45), e * (TRAM.xe - 0.08)), 0.42, Y.skirt, -0.5, 0.5); // čelní nosník
    // reflektor (pouzdro) na obou čelech – zadní zhasnutý
    b.use(M.redDark).cyl([e * (TRAM.xe - 0.02), 1.05, 0], [e * (TRAM.xe + 0.1), 1.05, 0], 0.125, 16, false, 0.12);
    b.use(M.brass).cyl([e * (TRAM.xe + 0.1), 1.05, 0], [e * (TRAM.xe + 0.12), 1.05, 0], 0.125, 16, false);
    if (e < 0) b.use(M.lensOff).cyl([e * (TRAM.xe + 0.1), 1.05, 0], [e * (TRAM.xe + 0.122), 1.05, 0], 0.1, 16, true);
    // číslo vozu na čele (krémová cedulka)
    b.use(M.cream).box(Math.min(e * TRAM.xe, e * (TRAM.xe + 0.012)), Math.max(e * TRAM.xe, e * (TRAM.xe + 0.012)), 0.72, 0.84, -0.32, -0.16);
  }
  return { body: b, inner: it };
}

function buildRoof(): { roof: MB; snow: MB } {
  const r = new MB(), s = new MB(), ov = 0.05;
  const xsN: number[] = []; for (let x = -TRAM.xe - ov; x <= TRAM.xe + ov + 1e-9; x += 0.15) xsN.push(Math.max(-TRAM.xe - ov, Math.min(TRAM.xe + ov, x)));
  xsN.push(TRAM.xe + ov);
  const NT = 14, prof = (t: number) => Y.letter + 0.4 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.2)), 0.55);
  const W = (x: number) => Math.max(0.001, halfW(Math.sign(x) * Math.max(0, Math.abs(x) - ov)) + ov);
  const hk = (x: number) => Math.sqrt(Math.min(1, W(x) / (TRAM.hw + ov)));
  const grid: number[][] = [];
  r.use(M.roof);
  for (const x of xsN) {
    const row: number[] = []; const w = W(x);
    const kx = hk(x);
    for (let k = 0; k <= NT; k++) { const t = -1 + (2 * k) / NT, y = Y.letter + (prof(t) - Y.letter) * kx, dy = -0.4 * 2.2 * 0.55 * Math.sign(t) * Math.pow(Math.abs(t), 1.2); row.push(r.vert([x, y, t * w], [0, 1, -dy * 0.3 * Math.sign(t) || 0])); }
    grid.push(row);
  }
  for (let i = 0; i + 1 < grid.length; i++) for (let k = 0; k < NT; k++) { r.tri(grid[i][k], grid[i + 1][k], grid[i + 1][k + 1]); r.tri(grid[i][k], grid[i + 1][k + 1], grid[i][k + 1]); }
  // okapová hrana
  const edge: [number, number][] = []; for (const x of xsN) edge.push([x, W(x)]); for (const x of [...xsN].reverse()) edge.push([x, -W(x)]);
  r.use(M.roof).wall(edge, Y.letter - 0.05, Y.letter, true);
  // světlík (lucerna) nad salonem
  const cx0 = -2.6, cx1 = 2.6, cz = 0.55, cy0 = 2.88, cy1 = 3.08;
  r.use(M.roof).box(cx0, cx1, cy0, cy1, -cz, cz, 't');
  for (let i = 0; i < 8; i++) { const a = cx0 + 0.25 + i * 0.6; for (const sz of [1, -1]) r.use(M.ventGlass).box(a, a + 0.38, cy0 + 0.05, cy1 - 0.04, sz > 0 ? cz : -cz - 0.004, sz > 0 ? cz + 0.004 : -cz); }
  r.use(M.roof);
  const cgrid: number[][] = [];
  for (let x = cx0; x <= cx1 + 1e-9; x += cx1 - cx0) { const row: number[] = []; for (let k = 0; k <= 8; k++) { const t = -1 + k / 4; row.push(r.vert([x, cy1 + 0.12 * (1 - t * t), t * (cz + 0.03)], [0, 1, -t * 0.4])); } cgrid.push(row); }
  for (let k = 0; k < 8; k++) { r.tri(cgrid[0][k], cgrid[1][k], cgrid[1][k + 1]); r.tri(cgrid[0][k], cgrid[1][k + 1], cgrid[0][k + 1]); }
  for (const x of [cx0, cx1]) { const pts: V3[] = []; for (let k = 0; k <= 8; k++) { const t = -1 + k / 4; pts.push([x, cy1 + 0.12 * (1 - t * t), t * (cz + 0.03)]); } for (let k = 0; k < 8; k++) r.triF([x, cy1, 0], pts[k], pts[k + 1]); }
  // sníh: hlavní oblouk střechy mimo světlík (nepravidelný okraj), světlík celý, cedule
  const noise = (x: number, k: number) => 0.5 + 0.5 * Math.sin(x * 7.3 + k * 1.7) * Math.cos(x * 3.1 - k * 0.6);
  s.use(M.snow);
  const lim = (x: number) => 0.62 + 0.18 * noise(x, 1);
  const sg: number[][] = [];
  for (const x of xsN) {
    const row: number[] = [], w = W(x), L = lim(x);
    for (let k = 0; k <= NT; k++) { const t = (-1 + (2 * k) / NT) * L; row.push(s.vert([x, Y.letter + (prof(t) - Y.letter) * hk(x) + 0.025 + 0.015 * noise(x * 2, k), t * w], [0, 1, 0])); }
    sg.push(row);
  }
  for (let i = 0; i + 1 < sg.length; i++) for (let k = 0; k < NT; k++) { s.tri(sg[i][k], sg[i + 1][k], sg[i + 1][k + 1]); s.tri(sg[i][k], sg[i + 1][k + 1], sg[i][k + 1]); }
  const cs: number[][] = [];
  for (let x = cx0 + 0.04; x <= cx1; x += 0.4) { const row: number[] = []; for (let k = 0; k <= 8; k++) { const t = (-1 + k / 4) * 0.95; row.push(s.vert([x, cy1 + 0.12 * (1 - t * t) + 0.03 + 0.012 * noise(x, k), t * (cz + 0.03)], [0, 1, 0])); } cs.push(row); }
  for (let i = 0; i + 1 < cs.length; i++) for (let k = 0; k < 8; k++) { s.tri(cs[i][k], cs[i + 1][k], cs[i + 1][k + 1]); s.tri(cs[i][k], cs[i + 1][k + 1], cs[i][k + 1]); }
  // sníh na střechách reflektorů a na schůdcích (jen vodorovné plochy)
  s.use(M.snow).box(TRAM.xe - 0.02, TRAM.xe + 0.1, 1.17, 1.19, -0.09, 0.09);
  s.use(M.snow).box(-TRAM.xe - 0.1, -TRAM.xe + 0.02, 1.17, 1.19, -0.09, 0.09);
  for (const e of [1, -1]) s.use(M.snow).box(Math.min(e * (TRAM.xe - 0.11), e * (TRAM.xe)), Math.max(e * (TRAM.xe - 0.11), e * (TRAM.xe)), 0.345, 0.36, -0.42, 0.42);
  return { roof: r, snow: s };
}

/** číslice „3“ z obdélníků na čelní ploše cedule (plocha x = x0, směr e) */
function digit3(mb: MB, x0: number, e: number, yc: number, h: number) {
  const w = h * 0.58, th = h * 0.17, z0 = -w / 2, z1 = w / 2, X0 = Math.min(x0, x0 + e * 0.006), X1 = Math.max(x0, x0 + e * 0.006);
  const zz = (a: number, b: number): [number, number] => (e > 0 ? [-b, -a] : [a, b]); // pohled zepředu: +z vlevo
  mb.use(M.signInk);
  const seg = (za: number, zb: number, ya: number, yb: number) => { const [p, q] = zz(za, zb); mb.box(X0, X1, ya, yb, p, q); };
  seg(z0, z1, yc + h / 2 - th, yc + h / 2); seg(z0 + w * 0.25, z1, yc - th / 2, yc + th / 2); seg(z0, z1, yc - h / 2, yc - h / 2 + th);
  seg(z1 - th, z1, yc - h / 2, yc + h / 2);
}

function buildSign(): MB {
  const s = new MB();
  for (const e of [1, -1]) {
    const xa = e * 3.62, xb = e * 4.02, X0 = Math.min(xa, xb), X1 = Math.max(xa, xb);
    s.use(M.wood).box(X0, X1, 2.86, 3.16, -0.36, 0.36);
    s.use(M.signPanel).box(Math.min(xb, xb + e * 0.006), Math.max(xb, xb + e * 0.006), 2.9, 3.12, -0.3, 0.3);
    digit3(s, xb + e * 0.006, e, 3.01, 0.17);
    for (const z of [-0.3, 0.3]) s.use(M.iron).box(X0 + 0.05, X0 + 0.08, 2.78, 2.86, z - 0.015, z + 0.015);
  }
  return s;
}

function buildBogie(): { frame: MB; wheel: (left: boolean) => MB } {
  const f = new MB(), wb = TRAM.wheelbase / 2, R = TRAM.wheelR;
  for (const sz of [1, -1]) {
    const z = sz * 0.68;
    f.use(M.iron).box(-2.15, 2.15, 0.44, 0.58, z - 0.04, z + 0.04);
    f.use(M.iron).box(-2.0, 2.0, 0.28, 0.33, z - 0.025, z + 0.025);
    for (const x of [-wb, wb]) {
      f.use(M.iron).box(x - 0.13, x + 0.13, 0.22, 0.5, z - 0.07, z + 0.07); // ložisková skříň
      for (let k = 0; k < 5; k++) { const L = 0.75 - k * 0.11, y = 0.6 + k * 0.022, c = 0.02 * (k + 1); f.use(M.steel).box(x - L / 2, x + L / 2, y + c * 0.3, y + 0.018 + c * 0.3, z - 0.045, z + 0.045); } // listová pera
      f.use(M.iron).box(x + sz * 0 - 0.05, x + 0.05, 0.3, 0.46, z - sz * 0.15 - 0.03, z - sz * 0.15 + 0.03);
      // brzdové špalky
      for (const d of [-1, 1]) f.use(M.iron).box(x + d * (R + 0.02) - 0.03, x + d * (R + 0.02) + 0.03, 0.18, 0.48, sz * 0.5 - 0.04, sz * 0.5 + 0.04);
    }
  }
  for (const x of [-wb, wb]) {
    f.use(M.steel).cyl([x, R, -0.72], [x, R, 0.72], 0.055, 10, true); // náprava
    f.use(M.iron).cyl([x - Math.sign(x) * 0.42, R + 0.02, -0.32], [x - Math.sign(x) * 0.42, R + 0.02, 0.32], 0.23, 16, true); // trakční motor
    f.use(M.iron).box(x - Math.sign(x) * 0.42 - 0.1, x - Math.sign(x) * 0.12, R - 0.05, R + 0.08, -0.12, 0.12);
  }
  f.use(M.iron).box(-0.12, 0.12, 0.44, 0.58, -0.68, 0.68); // příčník
  f.use(M.iron).box(-2.2, -2.08, 0.44, 0.58, -0.68, 0.68); f.use(M.iron).box(2.08, 2.2, 0.44, 0.58, -0.68, 0.68);
  const wheel = (left: boolean) => {
    const w = new MB(), s = left ? 1 : -1; // vnitřní strana (okolek) míří ke středu koleje
    w.T = rotX(Math.PI / 2); // osa lathe (y) → z
    // profil: [poloměr, osa] – osa po rotaci = −z? (rotX(π/2): y → z) ; okolek na vnitřní straně
    const a = (v: number) => v * -s; // vnitřní strana = −s·z → v lokálu lathe y = z
    w.use(M.steel).lathe([[0, a(-0.07)], [0.1, a(-0.07)], [0.1, a(-0.045)], [0.29, a(-0.04)], [0.3, a(-0.05)], [0.385, a(-0.05)], [0.385, a(-0.038)], [0.35, a(-0.02)], [R, a(0.055)], [0.3, a(0.055)], [0.29, a(0.035)], [0.1, a(0.03)], [0.1, a(0.065)], [0, a(0.065)]] as [number, number][], 28);
    // paprsky (žebra) na vnější straně – viditelné otáčení
    w.use(M.iron);
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2, c = Math.cos(ang), sn = Math.sin(ang);
      const p0: V3 = [c * 0.1, a(0.04), sn * 0.1], p1: V3 = [c * 0.29, a(0.04), sn * 0.29];
      w.cyl(p0, p1, 0.022, 5, false);
    }
    w.use(M.brass).cyl([0, a(0.065), 0], [0, a(0.085), 0], 0.06, 10, true); // víčko náboje
    return w;
  };
  return { frame: f, wheel };
}

/** místa stojících cestujících na přední plošině: x, |z| (od osy ke dveřím), natočení (rad, kladné = ke dveřím) */
export const TRAM_PAX: [number, number, number][] = [[3.35, 0.66, 1.3], [3.62, 0.3, 0.9], [3.08, 0.24, 0.6], [3.45, -0.12, 1.0]];

/** sedící / stojící postava (cestující, řidič) – jednoduchá silueta za sklem */
function figure(mb: MB, x: number, z: number, seatY: number, coat: number, facing: number, standing = false, hat = true) {
  mb.with(mul(translate(x, seatY, z), rotY(facing)), () => {
    if (standing) {
      mb.use(M.coatNavy).lathe([[0.0, 0], [0.16, 0.02], [0.2, 0.5], [0.19, 0.9], [0.17, 1.2], [0.08, 1.34], [0, 1.36]], 10);
      mb.use(M.skin).lathe([[0, 1.36], [0.07, 1.39], [0.095, 1.47], [0.08, 1.56], [0, 1.6]], 10);
      if (hat) { mb.use(M.hat).cyl([0, 1.55, 0], [0, 1.64, 0], 0.1, 10, true); mb.use(M.hat).cyl([0.06, 1.55, 0], [0.16, 1.55, 0], 0.08, 8, true, 0.04); }
      return;
    }
    mb.use(coat).box(-0.12, 0.3, -0.06, 0.1, -0.15, 0.15); // stehna
    mb.use(coat).box(0.24, 0.32, -0.44, -0.04, -0.13, 0.13); // lýtka
    mb.use(coat).lathe([[0.0, 0.0], [0.17, 0.02], [0.2, 0.2], [0.18, 0.5], [0.13, 0.62], [0.06, 0.66], [0, 0.67]], 10, [-0.03, 0, 0]);
    mb.use(M.skin).lathe([[0, 0.66], [0.07, 0.69], [0.095, 0.77], [0.08, 0.86], [0, 0.9]], 10, [-0.02, 0, 0]);
    if (hat) mb.use(M.hat).lathe([[0, 0.84], [0.15, 0.84], [0.15, 0.86], [0.09, 0.87], [0.09, 0.96], [0, 0.97]], 10, [-0.02, 0, 0]);
  });
}

function buildInterior(): { furn: MB; people: MB; driver: MB } {
  const f = new MB(), p = new MB(), d = new MB(), fl = TRAM.floorY, hw = TRAM.hw - 0.06;
  // podélné lavice v salonu
  for (const sz of [1, -1]) {
    const zi = sz * hw, zo = sz * (hw - 0.44);
    f.use(M.inWood).box(-2.75, 2.75, fl, fl + 0.43, Math.min(zi, zo), Math.max(zi, zo));
    f.use(M.wood).box(-2.75, 2.75, fl + 0.43, fl + 0.46, Math.min(zi, zo) - 0.01, Math.max(zi, zo) + 0.01);
    f.use(M.inWood).box(-2.75, 2.75, fl + 0.46, Y.win0 - 0.02, Math.min(zi, zi - sz * 0.07), Math.max(zi, zi - sz * 0.07)); // opěradlo
    // madla u stropu
    f.use(M.brass).cyl([-2.7, 2.28, sz * 0.62], [2.7, 2.28, sz * 0.62], 0.014, 5, false);
  }
  // příčky mezi salonem a plošinami (s dveřmi a sklem)
  for (const e of [1, -1]) {
    const x = e * 2.85, X0 = Math.min(x, x + e * 0.05), X1 = Math.max(x, x + e * 0.05);
    f.use(M.inWood).box(X0, X1, fl, Y.ceil, 0.42, hw); f.use(M.inWood).box(X0, X1, fl, Y.ceil, -hw, -0.42);
    f.use(M.inWood).box(X0, X1, 2.15, Y.ceil, -0.42, 0.42);
    f.use(M.glass).box(X0 + 0.01, X1 - 0.01, 1.4, 2.1, 0.45, hw - 0.05); f.use(M.glass).box(X0 + 0.01, X1 - 0.01, 1.4, 2.1, -hw + 0.05, -0.45);
    // zábradlí čela (uvnitř plošiny pod okny)
    f.use(M.brass).cyl([e * 4.1, 1.35, -0.7], [e * 4.1, 1.35, 0.7], 0.016, 6, false);
  }
  // stropní lampy (teplé)
  for (const x of [-1.8, 0, 1.8, 3.6, -3.6]) { f.use(M.brass).cyl([x, Y.ceil, 0], [x, Y.ceil - 0.06, 0], 0.03, 6, false); f.use(M.bulb).lathe([[0, Y.ceil - 0.18], [0.07, Y.ceil - 0.15], [0.08, Y.ceil - 0.1], [0.05, Y.ceil - 0.06], [0, Y.ceil - 0.06]], 10, [x, 0, 0]); }
  // kontrolér a ruční brzda na předním stanovišti (zadní stanoviště: kontrolér bez kliky)
  for (const e of [1, -1]) {
    const x = e * 4.18;
    f.use(M.iron).cyl([x, fl, 0.32], [x, fl + 0.95, 0.32], 0.13, 12, true);
    f.use(M.brass).cyl([x, fl + 0.95, 0.32], [x, fl + 0.99, 0.32], 0.135, 12, true);
    f.use(M.iron).cyl([x, fl, -0.32], [x, fl + 1.0, -0.32], 0.03, 6, true); // ruční brzda
    f.use(M.brass).cyl([x - 0.12, fl + 1.0, -0.32], [x + 0.12, fl + 1.0, -0.32], 0.02, 6, true);
  }
  f.use(M.brass).cyl([4.18, TRAM.floorY + 0.99, 0.32], [4.05, TRAM.floorY + 1.02, 0.22], 0.018, 6, true); // klika kontroléru (vpředu)
  // cestující (sedící podél lavic) – pevné rozmístění
  const seat = fl + 0.46, coats = [M.coatNavy, M.coatWine, M.coatBrown, M.coatGrey, M.coatGreen, M.coatNavy];
  const pass: [number, number, number, boolean][] = [[-2.1, 1, 0, true], [-0.9, 1, 1, false], [0.6, -1, 2, true], [1.7, -1, 3, true], [-1.6, -1, 4, false], [2.2, 1, 5, true]];
  for (const [x, sz, c, hat] of pass) figure(p, x, sz * (hw - 0.28), seat, coats[c], sz > 0 ? -Math.PI / 2 : Math.PI / 2, false, hat);
  figure(p, -3.35, 0.45, fl, M.coatBrown, 0, true, true); // stojící na zadní plošině
  // řidič (přední stanoviště, čelem vpřed)
  figure(d, 3.92, 0.05, fl, M.coatNavy, 0, true, true);
  d.use(M.coatNavy).box(3.95, 4.08, fl + 0.85, fl + 0.95, 0.12, 0.3); // ruka na kontroléru
  return { furn: f, people: p, driver: d };
}

function buildDoorLeaf(w: number, sz: number): MB {
  // křídlo v lokálu: pant v x = 0, šířka w ve směru +x, rovina z = 0; tloušťka dovnitř (−sz)
  const m = new MB(), y0 = TRAM.floorY + 0.02, y1 = Y.win1 - 0.02, th = 0.035, Z0 = Math.min(0, -sz * th), Z1 = Math.max(0, -sz * th);
  m.use(M.red).box(0.01, w - 0.01, y0, 1.45, Z0, Z1);
  m.use(M.cream).box(0.01, w - 0.01, 1.45, 1.52, Z0, Z1);
  m.use(M.wood).box(0.01, 0.06, 1.52, y1, Z0, Z1); m.use(M.wood).box(w - 0.06, w - 0.01, 1.52, y1, Z0, Z1); m.use(M.wood).box(0.01, w - 0.01, y1 - 0.05, y1, Z0, Z1);
  m.use(M.glass).box(0.06, w - 0.06, 1.52, y1 - 0.05, Z0 + 0.012, Z1 - 0.012);
  m.use(M.cream).box(0.05, w - 0.05, 0.95, 0.97, sz > 0 ? 0 : -0.004, sz > 0 ? 0.004 : 0);
  m.use(M.brass).cyl([w * 0.82, 1.1, sz * 0.03], [w * 0.82, 1.4, sz * 0.03], 0.012, 5, true);
  return m;
}

/** Postaví celý model. */
export function buildTram(): { root: Node3; mats: Material[]; doorPivots: Record<string, { x: number; z: number; sz: number; sx: number }> } {
  const { body, inner } = buildBody(), { roof, snow } = buildRoof(), sign = buildSign(), { frame, wheel } = buildBogie(), { furn, people, driver } = buildInterior();
  const lyre = new MB();
  // lyra: základna na světlíku, dvě ramena k ližině (sběrač se vleče za směrem jízdy)
  const base: V3 = [0.4, 3.2, 0], top: V3 = [-1.1, TRAM.wireH, 0];
  lyre.use(M.iron).box(0.15, 0.65, 3.2, 3.27, -0.35, 0.35);
  for (const sz of [1, -1]) lyre.use(M.iron).cyl([0.4, 3.27, sz * 0.32], [0.4, 3.4, sz * 0.28], 0.03, 6, true);
  lyre.use(M.iron).cyl([0.4, 3.4, -0.3], [0.4, 3.4, 0.3], 0.035, 8, true);
  for (const sz of [1, -1]) {
    const pts: V3[] = []; for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push([base[0] + (top[0] - base[0]) * u, 3.4 + (top[1] - 3.4) * u + Math.sin(u * Math.PI) * 0.06, sz * (0.3 - 0.18 * Math.sin(u * Math.PI) + 0.2 * u * u)]); }
    for (let k = 0; k < 6; k++) lyre.use(M.iron).cyl(pts[k], pts[k + 1], 0.016, 6, false);
  }
  lyre.use(M.brass).cyl([top[0], top[1] - 0.02, -0.55], [top[0], top[1] - 0.02, 0.55], 0.025, 8, true); // ližina
  lyre.use(M.iron).cyl([0.15, 3.32, 0], [-0.3, 3.32, 0], 0.03, 6, true); // pružinový válec
  const head = new MB(); head.use(M.lens).cyl([TRAM.xe + 0.1, 1.05, 0], [TRAM.xe + 0.124, 1.05, 0], 0.1, 16, true);
  const tail = new MB();
  for (const sz of [1, -1]) { const x = -(TRAM.xs + 0.4), z = sz * halfW(x) * 0.97; tail.use(M.tail).cyl([x, 0.98, z], [x - 0.07, 0.98, z + sz * 0.04], 0.045, 10, true); }
  const wb = TRAM.wheelbase / 2;
  const wheels = [['Wheel_FL', wb, 0.5, true], ['Wheel_FR', wb, -0.5, false], ['Wheel_RL', -wb, 0.5, true], ['Wheel_RR', -wb, -0.5, false]] as const;
  const doorPivots: Record<string, { x: number; z: number; sz: number; sx: number }> = {};
  const doors: Node3[] = [];
  for (const [side, sz] of [['Left', 1], ['Right', -1]] as const) for (const [end, e] of [['Front', 1], ['Rear', -1]] as const) {
    const xa = e > 0 ? TRAM.door[0] : -TRAM.door[1], xb = e > 0 ? TRAM.door[1] : -TRAM.door[0], w = (xb - xa) / 2, z = sz * (TRAM.hw - 0.012);
    const name = `Door_${side}_${end}`;
    const leafA = node(`${name}_A`, translate(xa, 0, z), buildDoorLeaf(w, sz).m);
    // křídlo B: pant na druhé hraně, zrcadlově (otočené o 180° kolem svislé osy)
    const mB = buildDoorLeaf(w, -sz).m;
    const leafB = node(`${name}_B`, mul(translate(xb, 0, z), rotY(Math.PI)), mB);
    doorPivots[`${name}_A`] = { x: xa, z, sz, sx: 1 }; doorPivots[`${name}_B`] = { x: xb, z, sz, sx: -1 };
    doors.push(node(name, translate(0, 0, 0), undefined, [leafA, leafB]));
  }
  // cestující na přední plošině u dveří (zobrazují se podle provozu: kdo vystoupí / kdo právě nastoupil);
  // místo 1 je hned za dveřmi (tam končí nástup a začíná výstup), další hlouběji v plošině
  const pax: Node3[] = [];
  const paxCoats = [M.coatWine, M.coatGreen, M.coatGrey, M.coatBrown];
  for (const [side, sz] of [['L', 1], ['R', -1]] as const) TRAM_PAX.forEach(([x, z, f], i) => {
    const mb = new MB(); figure(mb, x, sz * z, TRAM.floorY, paxCoats[i], sz * f, true, i % 2 === 0);
    pax.push(node(`Pax${side}_${i + 1}`, translate(0, 0, 0), mb.m));
  });
  const interior = node('Interior', translate(0, 0, 0), inner.m, [node('Furniture', translate(0, 0, 0), furn.m), node('Passengers', translate(0, 0, 0), people.m), ...pax]);
  interior.children[1].lodNear = true; interior.children[0].lodNear = true;
  const root = node('TramRoot', translate(0, 0, 0), undefined, [
    node('Body', translate(0, 0, 0), body.m, doors),
    node('Roof', translate(0, 0, 0), roof.m, [node('Sign', translate(0, 0, 0), sign.m)]),
    node('SnowCaps', translate(0, 0, 0), snow.m),
    node('Bogie', translate(0, 0, 0), frame.m, wheels.map(([n, x, z, left]) => node(n, translate(x, TRAM.wheelR, z), wheel(left).m))),
    node('Collector', translate(0, 0, 0), lyre.m),
    interior,
    node('Driver', translate(0, 0, 0), driver.m),
    node('Headlamp', translate(0, 0, 0), head.m),
    node('TailLights', translate(0, 0, 0), tail.m),
  ]);
  return { root, mats: TRAM_MATERIALS, doorPivots };
}

/** Stav pro dynamické uzly. door*: 0 zavřeno – 1 otevřeno; wheel: úhel (rad) = ujetá dráha / poloměr. */
export interface TramDynState { wheel: number; doorLeftFront?: number; doorLeftRear?: number; doorRightFront?: number; doorRightRear?: number }
export function tramDyn(pivots: Record<string, { x: number; z: number; sz: number; sx: number }>, s: TramDynState): Map<string, M34> {
  const m = new Map<string, M34>(), wb = TRAM.wheelbase / 2;
  for (const [n, x, z] of [['Wheel_FL', wb, 0.5], ['Wheel_FR', wb, -0.5], ['Wheel_RL', -wb, 0.5], ['Wheel_RR', -wb, -0.5]] as const) m.set(n, mul(translate(x, TRAM.wheelR, z), rotZ(-s.wheel)));
  const open: Record<string, number> = { Left_Front: s.doorLeftFront ?? 0, Left_Rear: s.doorLeftRear ?? 0, Right_Front: s.doorRightFront ?? 0, Right_Rear: s.doorRightRear ?? 0 };
  for (const [k, v] of Object.entries(open)) for (const ab of ['A', 'B']) {
    const p = pivots[`Door_${k}_${ab}`]; if (!p) continue;
    const e = v * v * (3 - 2 * v), ang = e * 1.45; // křídla se sklápějí dovnitř plošiny (~83°)
    // A: pant vlevo (x), otáčí se dovnitř (−sz·z); B je zrcadlo (otočené o π)
    const rot = rotY(p.sx > 0 ? p.sz * ang : Math.PI - p.sz * ang);
    m.set(`Door_${k}_${ab}`, mul(translate(p.x, 0, p.z), rot));
  }
  return m;
}

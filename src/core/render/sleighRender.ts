/**
 * Vánoční saně (low-poly 3D, promítané kamerou scény): skříň s labutím čelem a vysokým opěradlem,
 * kozlík pro kočího, lavice pro cestující s kostkovanou dekou, ližiny se zatočenou špičkou na
 * sloupcích, zlaté linky, volitelně chvojí s mašlí, zvonky a lucerna. Vrstvy jdou v pevném pořadí
 * (vzdálená ližina → vzdálený bok zevnitř → interiér → cestující → deka → bližší bok → bližší ližina),
 * takže postavy sedí uvnitř a bližší bok je zakryje od pasu dolů v obou směrech jízdy.
 */
import type { Camera } from '../scene/camera';
import type { Vec2 } from '../math/vec';
import { drawMesh, meshProjector, box, type MFace, type MeshPose, type V3 } from './mesh3d';

type Ctx = CanvasRenderingContext2D;
export const SLEIGH_STYLES = {
  wine: { body: '#7a2433', dark: '#4f1620', inner: '#a8303f', seat: '#5c1a25', trim: '#d8b25a' },
  green: { body: '#2f5a3e', dark: '#1d3a28', inner: '#8e2a33', seat: '#6a1f28', trim: '#d8b25a' },
} as const;
/** místa k sezení (model saní): kočí na kozlíku, dva cestující vzadu */
export const SEATS = { coachman: [0.3, 0.06, 0.34] as V3, passengers: [[-0.74, 0.21, 0.25], [-0.74, -0.21, 0.25]] as V3[] };
/** čep ojí a konce rozvory (model saní) */
export const SLEIGH_PIVOT: V3 = [0.98, 0.42, 0.66], SINGLETREE: V3 = [1.04, 0.3, 0.5];

/** boční profil skříně (x, h) – od zadního dolního rohu po obvodu */
const PROF: [number, number][] = [[-1.08, 0.34], [-1.12, 0.62], [-1.1, 0.88], [-1.02, 1.04], [-0.9, 1.07], [-0.8, 0.99], [-0.66, 0.8], [-0.4, 0.74], [0.0, 0.72], [0.3, 0.74], [0.52, 0.8], [0.7, 0.93], [0.84, 1.07], [0.92, 1.17], [0.99, 1.15], [0.98, 1.06], [0.9, 0.8], [0.84, 0.5], [0.78, 0.38], [0.5, 0.34]];
/** ližina (x, h) – od zadku po zatočenou špičku */
const RUN: [number, number][] = [[-1.16, 0.05], [-1.2, 0.0], [-0.6, 0.0], [0.4, 0.0], [0.86, 0.02], [1.08, 0.12], [1.22, 0.32], [1.2, 0.52], [1.1, 0.56], [1.04, 0.48]];
const ZS = 0.52, ZR = 0.48;

export interface SleighDraw {
  style: 'wine' | 'green'; decorations: boolean; gifts: boolean; t: number; ppm: number;
  /** +1 = levý bok (z > 0) je blíž kameře */ near: 1 | -1;
  /** cestující a kočí (kreslí se uvnitř): místo v modelu saní + kreslení */ riders: { seat: V3; draw: () => void }[];
  /** blanket over passengers' laps */ blanket: boolean; dusk?: number;
}

export function drawSleigh(ctx: Ctx, cam: Camera, m: MeshPose, o: SleighDraw) {
  const C = SLEIGH_STYLES[o.style], n = o.near, ppm = o.ppm;
  const { proj } = meshProjector(cam, m);
  const line = (pts: V3[], color: string, w: number, cap: CanvasLineCap = 'round') => { const q = pts.map(proj); ctx.strokeStyle = color; ctx.lineWidth = Math.max(0.6, w * ppm); ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); };
  // stín pod saněmi
  {
    const sh = [[-1.25, -0.6], [1.15, -0.55], [1.25, 0.55], [-1.25, 0.6]].map(([x, z]) => proj([x, z, 0]));
    ctx.save(); ctx.fillStyle = 'rgba(60,50,80,0.28)'; ctx.filter = `blur(${Math.max(1, 0.12 * ppm).toFixed(1)}px)`;
    ctx.beginPath(); sh.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  const runner = (z: number): MFace[] => {
    const out: MFace[] = [];
    // ližina: svislý pás (výška 4,5 cm) – dvojstranný, zlatá ocel
    for (let i = 0; i < RUN.length - 1; i++) { const [x0, h0] = RUN[i], [x1, h1] = RUN[i + 1]; out.push({ pts: [[x0, z, h0], [x1, z, h1], [x1, z, h1 + 0.045], [x0, z, h0 + 0.045]], color: '#b48a42', noCull: true, stroke: false }); }
    // sloupky ližiny ke skříni
    for (const x of [-0.85, -0.25, 0.4]) out.push(...box(x - 0.03, x + 0.03, z - 0.02, z + 0.02, 0.04, 0.36, C.dark));
    out.push({ pts: [[RUN[0][0], z, 0.05]], color: '#000', post: () => line(RUN.map(([x, h]) => [x, z, h + 0.02]), 'rgba(255,236,190,0.35)', 0.008) });
    return out;
  };
  const side = (z: number, inner: boolean): MFace => ({ pts: PROF.map(([x, h]) => [x, z, h] as V3), color: inner ? C.inner : C.body, noCull: true, stroke: true,
    post: inner ? undefined : () => {
      // zlatá linka pod horní hranou a ornament uprostřed bočnice
      const top = PROF.slice(5, 14).map(([x, h]) => [x, z * 1.005, h - 0.07] as V3); line(top, C.trim, 0.018);
      const cx = -0.2, ch = 0.52, sp: V3[] = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 3.2, r = 0.02 + 0.006 * a * 3; sp.push([cx + Math.cos(a) * r * 1.4, z * 1.005, ch + Math.sin(a) * r]); }
      line(sp, C.trim, 0.012); line(sp.map(([x, zz, h]) => [2 * cx - x + 0.55, zz, h] as V3), C.trim, 0.012);
      line([[-0.95, z * 1.005, 0.42], [0.72, z * 1.005, 0.42]], C.trim, 0.014);
      if (o.decorations) garland(z);
    } });
  const garland = (z: number) => {
    // chvojí podél horní hrany bočnice: zelené chomáče, červené bobule, mašle uprostřed
    const pts = PROF.slice(6, 13).map(([x, h]) => [x, z * 1.02, h + 0.01] as V3);
    const seg: V3[] = [];
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 4; j++) { const f = j / 4, a = pts[i], b = pts[i + 1]; seg.push([a[0] + (b[0] - a[0]) * f, a[1], a[2] + (b[2] - a[2]) * f - 0.03 * Math.sin(Math.PI * ((i * 4 + j) % 8) / 8)]); }
    for (const [i, v] of seg.entries()) {
      const p = proj(v), r = Math.max(1, 0.045 * ppm);
      ctx.fillStyle = i % 2 ? '#2f5b35' : '#3c6e40'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      if (i % 3 === 1) { ctx.fillStyle = '#c4262e'; ctx.beginPath(); ctx.arc(p.x + r * 0.4, p.y + r * 0.2, Math.max(0.6, 0.014 * ppm), 0, Math.PI * 2); ctx.fill(); }
    }
    const b = proj([0.0, z * 1.03, 0.66]), r = Math.max(1.2, 0.06 * ppm);
    ctx.fillStyle = '#c3242c';
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.quadraticCurveTo(b.x - r * 1.6, b.y - r * 1.1, b.x - r * 1.3, b.y + r * 0.6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.quadraticCurveTo(b.x + r * 1.6, b.y - r * 1.1, b.x + r * 1.3, b.y + r * 0.6); ctx.closePath(); ctx.fill();
    ctx.fillRect(b.x - r * 0.25, b.y - r * 0.25, r * 0.5, r * 0.5);
    ctx.strokeStyle = '#a81c24'; ctx.lineWidth = Math.max(0.8, 0.02 * ppm); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - r * 0.6, b.y + r * 1.6); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + r * 0.5, b.y + r * 1.7); ctx.stroke();
  };
  // skříň: zadní stěna, čelo, dno, okraje (víko nahoře chybí – je to otevřená skříň)
  const skin = (i0: number, i1: number, color: string): MFace[] => { const out: MFace[] = []; for (let i = i0; i < i1; i++) { const [x0, h0] = PROF[i], [x1, h1] = PROF[(i + 1) % PROF.length]; out.push({ pts: [[x0, -ZS, h0], [x1, -ZS, h1], [x1, ZS, h1], [x0, ZS, h0]], color, o: [-0.05, 0, 0.6], stroke: false }); } return out; };
  const back = skin(0, 5, C.body), front = skin(13, 19, C.body), bottom = skin(19, 20, C.dark);
  // vnitřek: dno, kozlík, lavice s opěradlem
  const interior: MFace[] = [
    { pts: [[-1.02, -ZS + 0.02, 0.4], [0.82, -ZS + 0.02, 0.4], [0.82, ZS - 0.02, 0.4], [-1.02, ZS - 0.02, 0.4]], color: '#3a2a26', noCull: true, stroke: false },
    ...box(0.16, 0.54, -ZS + 0.03, ZS - 0.03, 0.4, 0.8, C.dark, C.seat),
    ...box(0.14, 0.56, -ZS + 0.02, ZS - 0.02, 0.8, 0.86, C.seat),
    ...(o.gifts ? [] : box(-0.98, -0.48, -ZS + 0.03, ZS - 0.03, 0.4, 0.62, C.dark, C.seat)),
    ...(o.gifts ? [] : box(-1.0, -0.46, -ZS + 0.02, ZS - 0.02, 0.62, 0.68, C.seat)),
    { pts: [[-1.0, -ZS + 0.04, 0.68], [-1.0, ZS - 0.04, 0.68], [-1.04, ZS - 0.04, 1.0], [-1.04, -ZS + 0.04, 1.0]], color: C.seat, noCull: true, stroke: false },
    // vzdálený bok zevnitř (čalounění) – jen když je vidět
    { pts: PROF.map(([x, h]) => [x, -n * (ZS - 0.02), Math.min(h, 1.05)] as V3), color: C.inner, noCull: true, stroke: false },
  ];
  if (o.gifts) {
    const G: [number, number, number, number, string, string][] = [[-0.98, -0.62, -0.42, 0.02, '#2f6f4f', '#e8c45a'], [-0.95, -0.66, 0.04, 0.38, '#c13a3a', '#f2ead8'], [-0.9, -0.7, -0.3, 0.1, '#e9dfc8', '#c13a3a']];
    let h0 = 0.4;
    for (const [i, [x0, x1, z0, z1, c, rb]] of G.entries()) {
      const hh = i === 2 ? 0.2 : 0.26, hb = i === 2 ? 0.66 : h0;
      interior.push(...box(x0, x1, z0, z1, hb, hb + hh, c, c, { post: undefined }));
      const xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, ht = hb + hh + 0.002;
      interior.push({ pts: [[xm, zm, ht]], color: '#000', bias: -0.3, post: () => { line([[x0, zm, ht], [x1, zm, ht]], rb, 0.025); line([[xm, z0, ht], [xm, z1, ht]], rb, 0.025); const b = proj([xm, zm, ht + 0.03]); ctx.fillStyle = rb; ctx.beginPath(); ctx.ellipse(b.x, b.y, Math.max(1, 0.05 * ppm), Math.max(0.8, 0.03 * ppm), 0, 0, Math.PI * 2); ctx.fill(); } });
      void h0;
    }
    h0 = 0;
  }
  const riders: MFace[] = o.riders.map((r) => ({ pts: [r.seat], color: '#000', post: () => r.draw() }));
  const blanket: MFace[] = o.blanket && !o.gifts ? [
    { pts: [[-0.86, -ZS + 0.05, 0.74], [-0.42, -ZS + 0.05, 0.72], [-0.42, ZS - 0.05, 0.72], [-0.86, ZS - 0.05, 0.74]], color: '#8e2a2a', noCull: true, stroke: false },
    { pts: [[-0.42, -ZS + 0.05, 0.72], [-0.12, -ZS + 0.05, 0.42], [-0.12, ZS - 0.05, 0.42], [-0.42, ZS - 0.05, 0.72]], color: '#7d2424', noCull: true, stroke: false,
      post: () => { for (const z of [-0.3, -0.1, 0.1, 0.3]) line([[-0.86, z, 0.745], [-0.42, z, 0.725], [-0.12, z, 0.42]], 'rgba(232,206,140,0.55)', 0.012); for (const x of [-0.75, -0.6]) line([[x, -ZS + 0.05, 0.74], [x, ZS - 0.05, 0.74]], 'rgba(30,50,40,0.5)', 0.02); } },
  ] : [];
  const lantern: MFace[] = o.decorations ? [{ pts: [[0.82, n * 0.5, 1.4]], color: '#000', post: () => {
    line([[0.8, n * 0.5, 0.8], [0.8, n * 0.5, 1.36]], '#2a2224', 0.025);
    const q = proj([0.8, n * 0.5, 1.45]), w = 0.07 * ppm, h = 0.11 * ppm;
    const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 0.6 * ppm); g.addColorStop(0, `rgba(255,214,140,${(0.35 + 0.35 * (o.dusk ?? 0.5)).toFixed(3)})`); g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, 0.6 * ppm, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a2224'; ctx.fillRect(q.x - w / 2 - 1, q.y - h / 2 - 1, w + 2, h + 2);
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(q.x - w / 2, q.y - h / 2, w, h);
    ctx.fillStyle = '#2a2224'; ctx.beginPath(); ctx.moveTo(q.x - w * 0.7, q.y - h / 2); ctx.lineTo(q.x, q.y - h); ctx.lineTo(q.x + w * 0.7, q.y - h / 2); ctx.closePath(); ctx.fill();
  } }] : [];
  // zvonky na čele
  const bells: MFace[] = o.decorations ? [{ pts: [[0.95, 0, 1.0]], color: '#000', post: () => {
    for (let i = 0; i < 3; i++) { const sw = Math.sin(o.t * 5.3 + i * 1.7) * 0.015, q = proj([0.97, (i - 1) * 0.2, 0.98 + sw]); ctx.fillStyle = '#d9b44a'; ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1, 0.035 * ppm), 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,250,220,0.8)'; ctx.beginPath(); ctx.arc(q.x - 0.01 * ppm, q.y - 0.012 * ppm, Math.max(0.5, 0.01 * ppm), 0, Math.PI * 2); ctx.fill(); }
  } }] : [];
  // pořadí vrstev podle strany ke kameře
  drawMesh(ctx, cam, m, [
    runner(-n * ZR),
    [side(-n * ZS, true), ...back, ...front, ...bottom],
    interior,
    riders,
    blanket,
    [side(n * ZS, false), ...bells],
    runner(n * ZR),
    lantern,
  ], ppm);
}

/** Body uchycení na saních (svět) – čep ojí a konce rozvory pro postraňky. */
export function sleighPoints(cam: Camera, m: MeshPose) {
  const { world } = meshProjector(cam, m);
  return { pivot: (z: 1 | -1) => world([SLEIGH_PIVOT[0], z * SLEIGH_PIVOT[1], SLEIGH_PIVOT[2]]), single: (z: 1 | -1) => world([SINGLETREE[0], z * SINGLETREE[1], SINGLETREE[2]]), seat: (v: V3) => world(v) };
}
export type { Vec2 };

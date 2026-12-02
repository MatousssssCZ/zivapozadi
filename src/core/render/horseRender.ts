/**
 * Kůň v postroji – vektorová kresba z 3D kostry (horsePose): každý bod modelu se promítne kamerou
 * scény, takže perspektiva sedí v obou směrech jízdy bez zrcadlení. Pořadí vrstev podle hloubky:
 * vzdálené nohy → vzdálená oj a postraňek → trup, ocas, krk, hlava, hříva → postroj → bližší nohy →
 * bližší postraňek a oj → poutka → opratě.
 */
import type { Camera } from '../scene/camera';
import { toScreen } from '../scene/camera';
import type { Vec2 } from '../math/vec';
import type { HorsePose, W3 } from '../horse/rig';
import { NECK0, POLL, TUG, TRACE_HAME } from '../horse/rig';
import { TEAM } from '../horse/team';

type Ctx = CanvasRenderingContext2D;
export interface HorseLook { coat: string; shade: string; light: string; points: string; lower: string; hoof: string; mane: string; blaze: boolean }
export const HORSE_LOOKS: Record<'bay' | 'chestnut', HorseLook> = {
  bay: { coat: '#7b4a2b', shade: '#5a321c', light: '#a06a44', points: '#241a17', lower: '#2a201c', hoof: '#2e2724', mane: '#1f1714', blaze: false },
  chestnut: { coat: '#a65d2e', shade: '#7c401f', light: '#cc8650', points: '#8a4a24', lower: '#9a542a', hoof: '#4d3e33', mane: '#c4925a', blaze: true },
};
export interface HorseDrawOpts {
  t: number; ppm: number; look: HorseLook; near: 1 | -1; decorations: boolean;
  /** uši (rad, + = dopředu) vzdálené / bližší, mrknutí 0–1, švihnutí ocasem 0–1 */ ears: [number, number]; blink: number; swish: number;
  /** čep ojí na saních (svět), konce rozvory pro postraňky (svět) – podle strany z */ pivot: (z: 1 | -1) => W3; single: (z: 1 | -1) => W3;
  /** ruce kočího (obraz) – opratě končí v nich */ hands: Vec2[] | null;
  /** fáze dechu 0–1 (chřípí) */ breath: number;
}

const rot = (p: { x: number; y: number }, c: { x: number; y: number }, a: number) => { const s = Math.sin(a), k = Math.cos(a), x = p.x - c.x, y = p.y - c.y; return { x: c.x + x * k - y * s, y: c.y + x * s + y * k }; };

/** hladká uzavřená / otevřená křivka přes body (Catmull-Rom → Bézier) */
function smooth(ctx: Ctx, p: Vec2[], closed: boolean, start = true) {
  const n = p.length; if (n < 2) return;
  const at = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  if (start) ctx.moveTo(p[0].x, p[0].y); else ctx.lineTo(p[0].x, p[0].y);
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    ctx.bezierCurveTo(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y);
  }
  if (closed) ctx.closePath();
}

export function drawHorse(ctx: Ctx, cam: Camera, H: HorsePose, o: HorseDrawOpts) {
  const L = o.look, ppm = o.ppm, n = o.near;
  const S = (w: W3): Vec2 => toScreen(cam, { X: w.X, Z: w.Z }, w.H);
  const M = (u: number, z: number, h: number) => S(H.M(u, z, h));
  // krk a hlava: otočení kolem kořene krku, hlava navíc kolem týlu
  const nk = (u: number, h: number) => rot({ x: u, y: h }, NECK0, H.neck);
  const pollN = nk(POLL.x, POLL.y);
  const HS = 0.88; // hlava kratší a plnější vůči kostře (měřítko kolem týlu)
  const hdp = (u: number, h: number) => { const q = nk(POLL.x + (u - POLL.x) * HS, POLL.y + (h - POLL.y) * HS); return rot(q, pollN, H.head); };
  const N = (u: number, z: number, h: number) => { const q = nk(u, h); return M(q.x, z, q.y); };
  const Hd = (u: number, z: number, h: number) => { const q = hdp(u, h); return M(q.x, z, q.y); };
  const W = (u: number, z: number, h: number): W3 => H.M(u, z, h);
  const lw = (m: number) => Math.max(0.5, m * ppm);
  const stroke = (pts: Vec2[], color: string, w: number, sm = false) => { ctx.strokeStyle = color; ctx.lineWidth = lw(w); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); if (sm) smooth(ctx, pts, false); else pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); };
  const dot = (p: Vec2, r: number, color: string | CanvasGradient) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, r * ppm), 0, Math.PI * 2); ctx.fill(); };

  const top = M(0.3, 0, 1.6), bot = M(0.1, 0, 0.95);
  const grad = ctx.createLinearGradient(top.x, top.y, bot.x, bot.y);
  grad.addColorStop(0, L.light); grad.addColorStop(0.35, L.coat); grad.addColorStop(1, L.shade);
  // stín pod koněm
  {
    const sh = [[-0.95, -0.32], [0.9, -0.3], [1.0, 0.3], [-0.95, 0.32]].map(([u, z]) => toScreen(cam, { X: H.P.X + H.k * (u * H.f.X + z * H.l.X), Z: H.P.Z + H.k * (u * H.f.Z + z * H.l.Z) }));
    ctx.save(); ctx.fillStyle = 'rgba(60,50,80,0.26)'; ctx.filter = `blur(${Math.max(1, 0.12 * ppm).toFixed(1)}px)`;
    ctx.beginPath(); sh.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  // ---------------------------------------------------------------- pomocné: obrys končetiny
  const fs = { x: M(1, 0, 1.2).x - M(0, 0, 1.2).x, y: M(1, 0, 1.2).y - M(0, 0, 1.2).y }, sgn = fs.x >= 0 ? 1 : -1;
  const nrm = (v: Vec2) => { const d = Math.hypot(v.x, v.y) || 1; return { x: v.x / d, y: v.y / d }; };
  /** [článek, poloha 0–1, šířka vpředu, šířka vzadu] (m modelu) → přední a zadní obrys */
  type Spec = [number, number, number, number];
  const outline = (ch: Vec2[], spec: Spec[]) => {
    const F: Vec2[] = [], B: Vec2[] = [];
    for (const [si, t, f, b] of spec) {
      const a = ch[si], c = ch[Math.min(si + 1, ch.length - 1)], P = lerp(a, c, t);
      let d = nrm({ x: c.x - a.x, y: c.y - a.y });
      if (t === 0 && si > 0) { const e = nrm({ x: a.x - ch[si - 1].x, y: a.y - ch[si - 1].y }); d = nrm({ x: d.x + e.x, y: d.y + e.y }); }
      const q = sgn > 0 ? { x: d.y, y: -d.x } : { x: -d.y, y: d.x };
      F.push({ x: P.x + q.x * f * ppm, y: P.y + q.y * f * ppm }); B.push({ x: P.x - q.x * b * ppm, y: P.y - q.y * b * ppm });
    }
    return { F, B };
  };
  const fillPath = (pts: Vec2[], style: string | CanvasGradient) => { ctx.fillStyle = style; ctx.beginPath(); smooth(ctx, pts, true); ctx.fill(); };
  const line = (pts: Vec2[], color: string, w: number) => { ctx.strokeStyle = color; ctx.lineWidth = lw(w); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); smooth(ctx, pts, false); ctx.stroke(); };
  const DARK = (a: number) => `rgba(28,14,8,${a})`, LIGHT = (a: number) => `rgba(255,228,196,${a})`;

  // ---------------------------------------------------------------- nohy (obrys s anatomií)
  const FORE_SPEC: Spec[] = [[1, 0, 0.11, 0.17], [1, 0.5, 0.12, 0.19], [2, 0, 0.1, 0.13], [2, 0.12, 0.095, 0.088], [2, 0.35, 0.084, 0.07], [2, 0.7, 0.056, 0.043], [2, 0.92, 0.05, 0.048], [3, 0, 0.053, 0.06], [3, 0.13, 0.04, 0.049], [3, 0.32, 0.033, 0.045], [3, 0.82, 0.032, 0.044], [4, 0, 0.043, 0.064], [4, 0.35, 0.034, 0.037], [4, 0.8, 0.037, 0.037], [5, 0, 0.046, 0.045]];
  const HIND_SPEC: Spec[] = [[1, 0, 0.09, 0.22], [1, 0.2, 0.086, 0.16], [1, 0.45, 0.07, 0.1], [1, 0.75, 0.05, 0.062], [2, 0, 0.055, 0.088], [2, 0.12, 0.043, 0.052], [2, 0.4, 0.035, 0.05], [2, 0.85, 0.034, 0.048], [3, 0, 0.043, 0.065], [3, 0.4, 0.034, 0.037], [3, 0.8, 0.037, 0.037], [4, 0, 0.046, 0.045]];
  const leg = (i: number, far: boolean) => {
    const lg = H.legs[i], ch = lg.pts.map(S), dk = (c: string) => (far ? mix(c, '#2a2030', 0.3) : c);
    const zN = (lg.left ? 1 : -1) * 0.2;
    const spec = lg.fore ? FORE_SPEC : HIND_SPEC, { F, B } = outline(ch, spec);
    // horní uzávěr ve trupu (pleco / stehno navazuje na trup)
    const topF = lg.fore ? [M(0.5, zN, 1.5), M(0.64, zN, 1.36)] : [M(-0.46, zN, 1.42), M(-0.36, zN, 1.16)];
    const topB = lg.fore ? [M(0.3, zN, 1.22), M(0.3, zN, 1.45)] : [M(-0.86, zN, 1.12), M(-0.9, zN, 1.3), M(-0.84, zN, 1.42), M(-0.66, zN, 1.46)];
    const coat: string | CanvasGradient = far ? dk(L.shade) : grad;
    fillPath([...topF, ...F, ...B.slice().reverse(), ...topB], coat);
    // spodní část nohy v barvě „ponožek“ (hnědák: černé) – plynulý přechod nad zápěstím / hleznem
    const k0 = lg.fore ? 5 : 3, k1 = lg.fore ? 7 : 4, A = lerp(ch[lg.fore ? 2 : 1], ch[lg.fore ? 3 : 2], lg.fore ? 0.55 : 0.6), C = ch[lg.fore ? 3 : 2];
    const lg2 = ctx.createLinearGradient(A.x, A.y, C.x, C.y); lg2.addColorStop(0, rgba(dk(L.lower), 0)); lg2.addColorStop(1, rgba(dk(L.lower), 1));
    fillPath([...F.slice(k0), ...B.slice(k0).reverse()], lg2);
    void k1;
    if (!far) {
      // anatomické linky: šlachy na holeni, kloub, svaly
      const fi = lg.fore ? 9 : 6, fe = lg.fore ? 11 : 8;
      line([lerp(B[fi], F[fi], 0.3), lerp(B[fe - 1], F[fe - 1], 0.3)], LIGHT(0.1), 0.01); // šlacha
      line([lerp(B[fi - 1], F[fi - 1], 0.55), lerp(B[fi], F[fi], 0.7)], DARK(0.2), 0.008);
      if (lg.fore) {
        line([lerp(F[3], B[3], 0.15), lerp(F[5], B[5], 0.2)], LIGHT(0.14), 0.014); // přední hrana předloktí (natahovač)
        line([lerp(F[2], B[2], 0.62), lerp(F[4], B[4], 0.55)], DARK(0.16), 0.012); // rýha mezi svaly předloktí
        line([B[0], lerp(B[1], F[1], 0.1), lerp(B[2], F[2], 0.15)], DARK(0.18), 0.016); // trojhlavý sval
        line([lerp(F[0], B[0], 0.35), M(0.42, zN, 1.5)], DARK(0.14), 0.014); // hřeben lopatky
        dot(lerp(F[7], B[7], 0.5), 0.02, LIGHT(0.12)); // zápěstí
      } else {
        line([lerp(F[0], B[0], 0.25), M(-0.5, zN, 1.3), M(-0.52, zN, 1.44)], DARK(0.14), 0.016); // přední hrana stehna
        line([lerp(F[1], B[1], 0.85), M(-0.72, zN, 1.2), M(-0.74, zN, 1.44)], DARK(0.16), 0.016); // rýha zadních svalů stehna
        line([lerp(F[2], B[2], 0.88), lerp(F[4], B[4], 0.95)], LIGHT(0.14), 0.012); // Achillova šlacha
        dot(lerp(F[0], B[0], 0.12), 0.035, LIGHT(0.12)); // koleno
        dot(lerp(F[4], B[4], 0.75), 0.018, LIGHT(0.14)); // patní hrbol
      }
    }
    // rousy na spěnce (chomáček vzadu)
    const fe = lg.fore ? 11 : 8, Bf = B[fe], Bn = B[fe + 1];
    ctx.fillStyle = dk(L.points); ctx.beginPath(); ctx.moveTo(lerp(B[fe - 1], Bf, 0.6).x, lerp(B[fe - 1], Bf, 0.6).y); ctx.quadraticCurveTo(Bf.x + (Bf.x - F[fe].x) * 0.25, Bf.y + lw(0.03), Bn.x, Bn.y + lw(0.015)); ctx.lineTo(lerp(Bf, F[fe], 0.4).x, lerp(Bf, F[fe], 0.4).y); ctx.closePath(); ctx.fill();
    // kopyto: stěna ze korunky k zemi, korunkový lem, podkova
    const toe = S(lg.toe), heel = S(lg.heel), cf = F[F.length - 1], cb = B[B.length - 1];
    const hg = ctx.createLinearGradient(cf.x, cf.y, toe.x, toe.y); hg.addColorStop(0, dk(L.hoof)); hg.addColorStop(1, dk(mix(L.hoof, '#000000', 0.35)));
    ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(cb.x, cb.y); ctx.lineTo(cf.x, cf.y); ctx.quadraticCurveTo(lerp(cf, toe, 0.5).x + (toe.x - heel.x) * 0.06, lerp(cf, toe, 0.5).y, toe.x, toe.y); ctx.lineTo(heel.x, heel.y); ctx.quadraticCurveTo(lerp(cb, heel, 0.5).x - (toe.x - heel.x) * 0.08, lerp(cb, heel, 0.5).y, cb.x, cb.y); ctx.closePath(); ctx.fill();
    if (!far) line([lerp(cf, toe, 0.25), lerp(cf, toe, 0.85)], LIGHT(0.16), 0.008); // lesk stěny
    line([cb, lerp(cb, cf, 0.5), cf], dk(mix(L.lower, '#ffffff', 0.08)), 0.018); // korunka (chlupy)
    line([heel, toe], far ? 'rgba(120,120,128,0.6)' : 'rgba(176,178,186,0.9)', 0.012); // podkova
  };
  const farLegs = [0, 1, 2, 3].filter((i) => (H.legs[i].left ? 1 : -1) !== n), nearLegs = [0, 1, 2, 3].filter((i) => (H.legs[i].left ? 1 : -1) === n);
  // zadní nohy dřív než přední (přední jsou blíž hlavě – překryv u břicha nevadí)
  nearLegs.sort((a, b) => Number(H.legs[a].fore) - Number(H.legs[b].fore));
  farLegs.sort((a, b) => Number(H.legs[a].fore) - Number(H.legs[b].fore));

  // ---------------------------------------------------------------- oje a postraňky
  const shaft = (z: 1 | -1) => {
    const A = o.pivot(z), T = W(TUG[0], z * TUG[1], TUG[2]);
    const dx = T.X - A.X, dz = T.Z - A.Z, dh = T.H - A.H, d = Math.hypot(dx, dz, dh) || 1, Lt = (TEAM.shaftL + 0.55) * H.k;
    const tip: W3 = { X: A.X + (dx / d) * Lt, Z: A.Z + (dz / d) * Lt, H: A.H + (dh / d) * Lt + 0.05 * H.k };
    const mid: W3 = { X: (A.X + tip.X) / 2, Z: (A.Z + tip.Z) / 2, H: (A.H + tip.H) / 2 + 0.06 * H.k };
    stroke([S(A), S(mid), S(tip)], '#3a2420', 0.055, true);
    stroke([S(A), S(mid), S(tip)], 'rgba(255,220,200,0.18)', 0.015, true);
    dot(S(tip), 0.03, '#d8b25a');
  };
  const trace = (z: 1 | -1) => {
    const A = W(TRACE_HAME[0], z * TRACE_HAME[1], TRACE_HAME[2]), B = o.single(z);
    const m: W3 = { X: (A.X + B.X) / 2, Z: (A.Z + B.Z) / 2, H: (A.H + B.H) / 2 - 0.03 * H.k };
    stroke([S(A), S(m), S(B)], '#2b1d18', 0.035, true);
  };
  const tug = (z: 1 | -1) => { const T = S(W(TUG[0], z * (TUG[1] + 0.01), TUG[2])); ctx.strokeStyle = '#2b1d18'; ctx.lineWidth = lw(0.03); ctx.beginPath(); ctx.ellipse(T.x, T.y, lw(0.05), lw(0.06), 0, 0, Math.PI * 2); ctx.stroke(); stroke([S(W(0.12, z * 0.33, 1.4)), T], '#2b1d18', 0.035); };

  for (const i of farLegs) leg(i, true);
  shaft(-n as 1 | -1); trace(-n as 1 | -1);

  // ---------------------------------------------------------------- ocas (oháňka a prameny žíní)
  const tail = () => {
    const sw = o.swish, ph = o.t * 1.3;
    const at = (f: number, off: number) => {
      const z = (0.05 * Math.sin(ph + f * 1.5) + 0.22 * sw * Math.sin(o.t * 9 + f * 2)) * f ** 1.3 + off * 0.3 * f, back = 0.04 * f + 0.06 * sw * f;
      return M(-0.86 - 0.1 * Math.min(1, f * 3) - back + off * (0.03 + 0.16 * f), z, 1.48 - 0.82 * f - off * 0.03 * f);
    };
    // objem: obrys z krajních pramenů
    const left: Vec2[] = [], right: Vec2[] = [];
    for (let j = 0; j <= 10; j++) { const f = j / 10, w = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, f * 1.1)) ** 0.8 * (1 - 0.35 * f); left.push(at(f, -w)); right.push(at(f, w)); }
    ctx.fillStyle = L.mane; ctx.beginPath(); smooth(ctx, left, false); smooth(ctx, right.reverse(), false, false); ctx.closePath(); ctx.fill();
    // oháňka (krátká, osrstěná) u kořene
    // prameny: světlé i tmavé tahy
    for (let s = 0; s < 9; s++) {
      const off = -0.5 + s / 8, pts: Vec2[] = [];
      for (let j = 1; j <= 9; j++) pts.push(at(j / 10 * (0.85 + 0.15 * Math.sin(s * 2.7)), off * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, j / 9 * 1.1)))));
      line(pts, s % 2 ? LIGHT(0.12) : DARK(0.28), 0.008);
    }
  };

  // ---------------------------------------------------------------- trup
  const BODY: [number, number][] = [[0.3, 1.605], [0.2, 1.585], [0.02, 1.535], [-0.18, 1.52], [-0.36, 1.535], [-0.48, 1.565], [-0.58, 1.585], [-0.7, 1.565], [-0.8, 1.52], [-0.87, 1.45], [-0.915, 1.35], [-0.91, 1.25], [-0.86, 1.12], [-0.8, 1.02], [-0.68, 0.98], [-0.54, 1.0], [-0.44, 1.04], [-0.32, 1.0], [-0.1, 0.93], [0.12, 0.895], [0.3, 0.88], [0.4, 0.9], [0.52, 0.96], [0.66, 1.02], [0.76, 1.1], [0.83, 1.22], [0.84, 1.32], [0.65, 1.5], [0.45, 1.6]];
  const body = () => {
    fillPath(BODY.map(([u, h]) => M(u, 0, h)), grad);
    const z = n * 0.04;
    // objem: světlo na zádi, kyčli, plecích a hřbetě; stín pod břichem
    glow(M(-0.6, z, 1.36), 0.32, LIGHT(0.16)); glow(M(-0.47, z, 1.47), 0.1, LIGHT(0.14)); glow(M(0.5, z, 1.32), 0.24, LIGHT(0.12)); glow(M(0.0, z, 1.42), 0.28, LIGHT(0.07));
    const bl = ctx.createLinearGradient(M(0.1, z, 1.12).x, M(0.1, z, 1.12).y, M(0.1, z, 0.9).x, M(0.1, z, 0.9).y); bl.addColorStop(0, DARK(0)); bl.addColorStop(1, DARK(0.28));
    fillPath([M(-0.45, 0, 1.12), M(0.45, 0, 1.12), M(0.42, 0, 0.9), M(0.12, 0, 0.895), M(-0.1, 0, 0.93), M(-0.32, 0, 1.0), M(-0.44, 0, 1.04)], bl);
    // žebra (jemně), záhyb slabiny, hrana hřbetu
    for (const u of [-0.06, 0.04, 0.14]) line([M(u + 0.05, z, 1.3), M(u, z, 1.15), M(u - 0.04, z, 1.02)], DARK(0.07), 0.012);
    line([M(-0.44, z, 1.05), M(-0.4, z, 1.16), M(-0.42, z, 1.25)], DARK(0.18), 0.014); // slabina
    line([M(0.28, 0, 1.6), M(0.02, 0, 1.54), M(-0.36, 0, 1.54), M(-0.58, 0, 1.59), M(-0.78, 0, 1.53)], LIGHT(0.18), 0.012); // odlesk hřbetu
    line([M(0.76, z, 1.12), M(0.7, z, 1.2), M(0.72, z, 1.3)], DARK(0.14), 0.012); // prsní sval
  };
  const glow = (c: Vec2, r: number, col: string) => { const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, lw(r)); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,225,190,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, lw(r), 0, Math.PI * 2); ctx.fill(); };

  // ---------------------------------------------------------------- krk, hlava, uši, hříva
  const NECK: [number, number][] = [[0.26, 1.6], [0.42, 1.68], [0.58, 1.78], [0.74, 1.88], [0.88, 1.96], [0.985, 1.995], [1.04, 1.8], [1.03, 1.7], [0.98, 1.58], [0.92, 1.47], [0.87, 1.36], [0.84, 1.26], [0.7, 1.25], [0.5, 1.4]];
  const HEAD: [number, number][] = [[0.985, 2.0], [1.07, 1.995], [1.13, 1.95], [1.2, 1.85], [1.28, 1.72], [1.35, 1.6], [1.405, 1.505], [1.44, 1.455], [1.455, 1.42], [1.445, 1.385], [1.42, 1.37], [1.415, 1.355], [1.385, 1.335], [1.35, 1.348], [1.3, 1.385], [1.24, 1.43], [1.17, 1.475], [1.1, 1.515], [1.05, 1.575], [1.025, 1.66], [1.02, 1.76], [0.99, 1.9]];
  const neck = () => {
    const a = N(0.62, 0, 1.86), b = N(0.86, 0, 1.3), g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    g.addColorStop(0, L.light); g.addColorStop(0.45, L.coat); g.addColorStop(1, L.shade);
    fillPath(NECK.map(([u, h]) => N(u, 0, h)), g);
    const z = n * 0.02;
    line([N(0.92, z, 1.72), N(0.86, z, 1.55), N(0.8, z, 1.4)], DARK(0.18), 0.014); // jugulární žlábek
    line([N(0.5, z, 1.62), N(0.66, z, 1.7), N(0.84, z, 1.8)], LIGHT(0.12), 0.03); // šíjový sval
    glow(N(0.7, z, 1.62), 0.16, LIGHT(0.09));
  };
  const ear = (z: number, a: number, far: boolean) => {
    const c = { x: 1.005, y: 1.99 }, E = (u: number, h: number, k = 1) => { const p = rot(hdp(u, h), hdp(c.x, c.y), -a * k); return M(p.x, z, p.y); };
    fillPath([E(0.982, 1.99, 0), E(0.962, 2.07, 0.6), E(0.99, 2.175), E(1.03, 2.08, 0.6), E(1.035, 1.985, 0)], far ? L.shade : L.coat);
    if (!far) { fillPath([E(0.99, 2.0, 0.2), E(0.985, 2.07, 0.6), E(0.993, 2.14), E(1.016, 2.07, 0.6), E(1.02, 2.0, 0.2)], DARK(0.4)); line([E(0.985, 2.02, 0.3), E(0.99, 2.13)], 'rgba(230,205,180,0.35)', 0.006); }
  };
  const head = () => {
    const a = Hd(1.05, 0, 1.95), b = Hd(1.35, 0, 1.38), g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    g.addColorStop(0, L.light); g.addColorStop(0.4, L.coat); g.addColorStop(1, L.shade);
    fillPath(HEAD.map(([u, h]) => Hd(u, 0, h)), g);
    const z = n * 0.02;
    // čelist (velký kulatý sval), lícní hřeben, nosní kost, brada
    line([Hd(1.035, z, 1.78), Hd(1.06, z, 1.62), Hd(1.12, z, 1.56), Hd(1.24, z, 1.5)], DARK(0.22), 0.014);
    glow(Hd(1.11, z, 1.68), 0.1, LIGHT(0.14));
    line([Hd(1.13, z, 1.8), Hd(1.2, z, 1.72), Hd(1.27, z, 1.64)], LIGHT(0.18), 0.01);
    line([Hd(1.16, n * 0.05, 1.9), Hd(1.3, n * 0.05, 1.68), Hd(1.4, n * 0.04, 1.52)], LIGHT(0.14), 0.012);
    line([Hd(1.35, z, 1.36), Hd(1.385, z, 1.352)], DARK(0.3), 0.01); // brada
    // nozdra (tvar čárky; při výdechu rozšířená), pysky, tmavší / světlejší mulec
    glow(Hd(1.41, z, 1.42), 0.07, L.blaze ? 'rgba(80,50,40,0.25)' : 'rgba(150,110,80,0.28)');
    const ns0 = Hd(1.415, z, 1.49), ns1 = Hd(1.43, z, 1.455), ns2 = Hd(1.4, z, 1.44), wide = 0.006 * o.breath;
    ctx.fillStyle = 'rgba(22,10,8,0.85)'; ctx.beginPath(); ctx.moveTo(ns0.x, ns0.y); ctx.quadraticCurveTo(ns1.x + lw(0.012 + wide), ns1.y, ns2.x, ns2.y); ctx.quadraticCurveTo(ns1.x - lw(0.006 + wide), ns1.y - lw(0.004), ns0.x, ns0.y); ctx.fill();
    line([Hd(1.405, z, 1.5), Hd(1.435, z, 1.47)], LIGHT(0.2), 0.006);
    line([Hd(1.44, z, 1.395), Hd(1.415, z, 1.385), Hd(1.39, z, 1.38)], DARK(0.55), 0.007); // ústa
    if (L.blaze) fillPath([Hd(1.1, n * 0.02, 1.95), Hd(1.17, n * 0.03, 1.86), Hd(1.3, n * 0.03, 1.66), Hd(1.4, n * 0.03, 1.5), Hd(1.43, n * 0.02, 1.45), Hd(1.41, n * 0.02, 1.48), Hd(1.36, n * 0.02, 1.56), Hd(1.2, n * 0.02, 1.82), Hd(1.13, n * 0.02, 1.92)], 'rgba(245,236,224,0.92)');
    // oko: nadočnicový oblouk, víčko, duhovka, odlesk, řasy; mrknutí
    const e = Hd(1.125, z, 1.835), e0 = Hd(1.1, z, 1.845), e1 = Hd(1.152, z, 1.825), op = 1 - 0.92 * o.blink;
    line([Hd(1.08, z, 1.88), Hd(1.125, z, 1.885), Hd(1.165, z, 1.86)], LIGHT(0.2), 0.014); // nadočnicový oblouk
    ctx.fillStyle = '#140c0a'; ctx.beginPath(); ctx.moveTo(e0.x, e0.y); ctx.quadraticCurveTo(e.x, e.y - lw(0.022) * op, e1.x, e1.y); ctx.quadraticCurveTo(e.x, e.y + lw(0.014) * op, e0.x, e0.y); ctx.fill();
    if (o.blink < 0.5) { ctx.fillStyle = 'rgba(70,40,26,0.9)'; ctx.beginPath(); ctx.arc(e.x, e.y - lw(0.003), lw(0.009), 0, Math.PI * 2); ctx.fill(); dot({ x: e.x - lw(0.006), y: e.y - lw(0.008) }, 0.004, 'rgba(255,255,255,0.85)'); }
    line([e0, { x: e.x, y: e.y - lw(0.022) * op }, e1], DARK(0.55), 0.006); // horní víčko
    line([e1, { x: e1.x + (e1.x - e0.x) * 0.25, y: e1.y - lw(0.012) }], DARK(0.4), 0.004); // řasy
  };
  const mane = () => {
    const sway = 0.02 * Math.sin(H.phi * Math.PI * 4 + 0.8), w = (o.t * 0.7) % 1;
    const C: [number, number][] = [[0.3, 1.62], [0.38, 1.66], [0.46, 1.71], [0.54, 1.755], [0.62, 1.8], [0.7, 1.85], [0.78, 1.9], [0.86, 1.94], [0.93, 1.975], [0.975, 1.995]];
    // základ hřívy podél hřbetu krku (trochu nad ním – objem)
    const crest = C.map(([u, h]) => N(u, 0, h + 0.03)), base = C.map(([u, h], j) => N(u - 0.02 + sway, n * 0.07, h - 0.05 - 0.02 * Math.sin(j * 1.9)));
    ctx.fillStyle = L.mane; ctx.beginPath(); smooth(ctx, crest, false); smooth(ctx, base.slice().reverse(), false, false); ctx.closePath(); ctx.fill();
    // prameny visící na bližší stranu, různě dlouhé, špičky se zpožďují za pohybem krku
    for (let j = 0; j < C.length - 1; j++) for (let s = 0; s < 3; s++) {
      const f = (j + s / 3) / (C.length - 1), u = C[j][0] + (C[j + 1][0] - C[j][0]) * (s / 3), h = C[j][1] + (C[j + 1][1] - C[j][1]) * (s / 3);
      const len = 0.07 + 0.045 * Math.abs(Math.sin(j * 2.3 + s * 1.7)) - (f < 0.1 ? 0.03 : 0), lag = sway * 1.6 + 0.008 * Math.sin(w * 6.28 + j);
      const p0 = N(u, 0, h + 0.02), p1 = N(u - 0.015 + lag * 0.5, n * 0.06, h - len * 0.5), p2 = N(u - 0.03 + lag, n * 0.09, h - len);
      ctx.fillStyle = L.mane; ctx.beginPath(); ctx.moveTo(p0.x - lw(0.012), p0.y); ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y); ctx.quadraticCurveTo(p1.x + lw(0.02), p1.y, p0.x + lw(0.014), p0.y); ctx.fill();
      if (s === 1) line([p0, p1, p2], LIGHT(0.1), 0.004);
    }
    // ofina mezi ušima, přes čelo
    for (let s = 0; s < 4; s++) { const a = Hd(1.0 + s * 0.012, n * 0.03, 2.0), b = Hd(1.05 + s * 0.012, n * 0.04, 1.96 - s * 0.01), c = Hd(1.07 + s * 0.014, n * 0.05, 1.905 - s * 0.006); ctx.fillStyle = L.mane; ctx.beginPath(); ctx.moveTo(a.x - lw(0.012), a.y); ctx.quadraticCurveTo(b.x, b.y, c.x, c.y); ctx.quadraticCurveTo(b.x + lw(0.012), b.y, a.x + lw(0.012), a.y); ctx.fill(); }
  };

  // ---------------------------------------------------------------- postroj
  const LEATHER = '#2b1d18', BRASS = '#d0a84c';
  const harness = () => {
    // chomout kolem kořene krku (otáčí se s krkem jen trochu) + kovové rozpínky (hames)
    const cn = (u: number, h: number) => { const q = rot({ x: u, y: h }, NECK0, H.neck * 0.35); return M(q.x, n * 0.05, q.y); };
    const ring = [cn(0.55, 1.72), cn(0.7, 1.62), cn(0.81, 1.45), cn(0.86, 1.28), cn(0.84, 1.13)];
    stroke(ring, LEATHER, 0.1, true);
    stroke(ring.map((p) => ({ x: p.x - lw(0.025) * n * 0, y: p.y })), '#6d4f36', 0.035, true);
    stroke([cn(0.58, 1.8), cn(0.72, 1.66), cn(0.83, 1.47), cn(0.88, 1.28), cn(0.86, 1.12)], BRASS, 0.02, true);
    dot(cn(0.57, 1.82), 0.022, BRASS);
    // sedélko na hřbetě s kroužky (terrety), podbřišník, poutka ojí
    ctx.fillStyle = LEATHER; ctx.beginPath(); smooth(ctx, [M(0.02, 0, 1.58), M(0.15, 0, 1.615), M(0.28, 0, 1.635), M(0.27, n * 0.3, 1.4), M(0.15, n * 0.31, 1.36), M(0.03, n * 0.3, 1.38)], true); ctx.fill();
    for (const u of [0.1, 0.2]) { const q = M(u, n * 0.04, 1.665); ctx.strokeStyle = BRASS; ctx.lineWidth = lw(0.012); ctx.beginPath(); ctx.ellipse(q.x, q.y, lw(0.022), lw(0.026), 0, 0, Math.PI * 2); ctx.stroke(); }
    stroke([M(0.17, n * 0.31, 1.38), M(0.2, n * 0.3, 1.15), M(0.24, n * 0.24, 0.97)], LEATHER, 0.06, true);
    // podocasník po hřbetě k ocasu a zádržka (breeching) kolem zádi s nákolním řemenem
    stroke([M(0.02, 0, 1.585), M(-0.3, 0, 1.56), M(-0.55, 0, 1.6), M(-0.8, 0, 1.53)], LEATHER, 0.025, true);
    stroke([M(-0.36, n * 0.29, 1.17), M(-0.6, n * 0.29, 1.2), M(-0.8, n * 0.25, 1.22), M(-0.9, n * 0.12, 1.2)], LEATHER, 0.045, true);
    stroke([M(-0.58, 0, 1.6), M(-0.6, n * 0.25, 1.4), M(-0.6, n * 0.29, 1.2)], LEATHER, 0.025, true);
    stroke([M(-0.36, n * 0.29, 1.17), M(-0.1, n * 0.33, 1.09), M(TUG[0], n * 0.35, 1.07)], LEATHER, 0.02, true);
    if (o.decorations) {
      // zvonky na řemeni přes plec (jemně se houpou)
      for (let j = 0; j < 5; j++) { const f = j / 4, sw = Math.sin(o.t * 6.1 + j) * 0.01; const q = M(0.5 - 0.1 * f + sw, n * 0.29, 1.5 - 0.35 * f); dot(q, 0.026, BRASS); dot({ x: q.x - lw(0.008), y: q.y - lw(0.009) }, 0.008, 'rgba(255,250,220,0.85)'); }
    }
    // uzdečka: temeník, čelenka, lícnice, nánosník, podhrdelník, udidlo
    stroke([Hd(1.0, n * 0.08, 1.985), Hd(1.06, n * 0.09, 1.88), Hd(1.2, n * 0.09, 1.66), Hd(1.37, n * 0.08, 1.45)], LEATHER, 0.02, true);
    stroke([Hd(1.05, n * 0.07, 1.97), Hd(1.12, n * 0.08, 1.95)], BRASS, 0.016);
    stroke([Hd(1.26, n * 0.06, 1.55), Hd(1.3, n * 0.05, 1.59), Hd(1.342, n * 0.02, 1.615)], LEATHER, 0.022, true);
    stroke([Hd(1.03, n * 0.08, 1.93), Hd(1.02, n * 0.06, 1.75), Hd(1.08, n * 0.03, 1.66)], LEATHER, 0.014, true);
    const bit = Hd(1.37, n * 0.08, 1.43); ctx.strokeStyle = BRASS; ctx.lineWidth = lw(0.01); ctx.beginPath(); ctx.arc(bit.x, bit.y, lw(0.026), 0, Math.PI * 2); ctx.stroke();
    if (o.decorations) { const pl = Hd(0.955, 0, 2.03); dot(pl, 0.05, '#c3242c'); dot({ x: pl.x - lw(0.015), y: pl.y - lw(0.018) }, 0.016, 'rgba(255,200,200,0.6)'); }
  };
  const reins = () => {
    for (const z of [-n, n] as (1 | -1)[]) {
      const bit = Hd(1.37, z * 0.08, 1.43), ter = M(z > 0 === n > 0 ? 0.2 : 0.1, z * 0.04, 1.67);
      stroke([bit, Hd(1.2, z * 0.12, 1.52), N(0.6, z * 0.16, 1.62), ter], '#3a2620', 0.012, true);
      const hand = o.hands?.[z === n ? 1 : 0] ?? o.hands?.[0];
      if (hand) { const m = { x: (ter.x + hand.x) / 2, y: Math.max(ter.y, hand.y) + lw(0.06) }; ctx.strokeStyle = '#3a2620'; ctx.lineWidth = lw(0.012); ctx.beginPath(); ctx.moveTo(ter.x, ter.y); ctx.quadraticCurveTo(m.x, m.y, hand.x, hand.y); ctx.stroke(); }
    }
  };

  // ---------------------------------------------------------------- pořadí
  ear(-n * 0.07, o.ears[0], true);
  body(); tail(); neck(); head();
  for (const i of nearLegs) leg(i, false);
  mane(); ear(n * 0.07, o.ears[1], false);
  harness();
  trace(n); shaft(n); tug(n);
  reins();
}

const lerp = (a: Vec2, b: Vec2, f: number): Vec2 => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
function rgba(c: string, a: number): string {
  if (c.startsWith('rgb(')) return c.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  const n = parseInt(c.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function mix(a: string, b: string, f: number): string {
  const p = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(',')})`;
}

/** Ladicí vrstva: kostra nohou, kontakty, body uchycení (náhled koně). */
export function drawHorseDebug(ctx: Ctx, cam: Camera, H: HorsePose, ppm: number, show: { skeleton?: boolean; contacts?: boolean; attach?: boolean; labels?: boolean }, stance: boolean[]) {
  const S = (w: W3): Vec2 => toScreen(cam, { X: w.X, Z: w.Z }, w.H);
  const ids = ['LH', 'LF', 'RH', 'RF'];
  ctx.save(); ctx.lineWidth = Math.max(1, 0.012 * ppm); ctx.font = `${Math.max(10, Math.round(0.09 * ppm))}px sans-serif`;
  H.legs.forEach((lg, i) => {
    const p = lg.pts.map(S);
    if (show.skeleton) { ctx.strokeStyle = lg.left ? '#33d1ff' : '#ff6bd6'; ctx.beginPath(); p.forEach((q, j) => (j ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); for (const q of p) { ctx.fillStyle = '#fff'; ctx.fillRect(q.x - 1.5, q.y - 1.5, 3, 3); } }
    const hoof = p[p.length - 1];
    if (show.contacts) { ctx.fillStyle = stance[i] ? '#2ee86b' : '#ffb020'; ctx.beginPath(); ctx.arc(hoof.x, hoof.y, Math.max(2.5, 0.03 * ppm), 0, Math.PI * 2); ctx.fill(); }
    if (show.labels) { ctx.fillStyle = stance[i] ? '#2ee86b' : '#ffb020'; ctx.fillText(`${ids[i]} ${stance[i] ? 'opora' : 'švih'}`, hoof.x + 4, hoof.y + 14 + (lg.fore ? 0 : 12)); }
  });
  if (show.attach) {
    for (const z of [1, -1]) {
      for (const [u, zz, h, c] of [[TUG[0], TUG[1], TUG[2], '#ffe14d'], [TRACE_HAME[0], TRACE_HAME[1], TRACE_HAME[2], '#ff8a3d'], [0.15, 0.04, 1.67, '#a0ff6b']] as [number, number, number, string][]) {
        const q = S(H.M(u, z * zz, h)); ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(q.x, q.y, 4, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Stopy ve sněhu: otisky kopyt (při došlapu) a dvě souvislé stopy ližin; časem zapadají (při sněžení rychleji). */
export function drawTeamTracks(ctx: Ctx, cam: Camera, prints: { X: number; Z: number; hd: number; t: number; fore: boolean }[], runners: { X: number; Z: number; t: number }[][], t: number, snowing: boolean, kAt: (P: { X: number; Z: number }) => number, ppmAt: (P: { X: number; Z: number }) => number) {
  const life = snowing ? 240 : 600;
  ctx.save();
  // ližiny: úseky s podobným stářím jednou cestou
  for (const R of runners) {
    let i = 0;
    while (i < R.length - 1) {
      const a0 = 1 - (t - R[i].t) / life; if (a0 <= 0.02) { i++; continue; }
      const q = Math.round(a0 * 8) / 8; let j = i + 1;
      while (j < R.length - 1 && Math.round((1 - (t - R[j].t) / life) * 8) / 8 === q) j++;
      const k = kAt(R[i]), ppm = ppmAt(R[i]);
      ctx.strokeStyle = `rgba(118,104,135,${(0.3 * q).toFixed(3)})`; ctx.lineWidth = Math.max(0.6, 0.05 * k * ppm); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); for (let m = i; m <= j; m++) { const p = toScreen(cam, R[m]); if (m === i) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); } ctx.stroke();
      ctx.strokeStyle = `rgba(255,250,252,${(0.22 * q).toFixed(3)})`; ctx.lineWidth = Math.max(0.4, 0.015 * k * ppm);
      ctx.beginPath(); for (let m = i; m <= j; m++) { const p = toScreen(cam, R[m]); if (m === i) ctx.moveTo(p.x, p.y - 0.6); else ctx.lineTo(p.x, p.y - 0.6); } ctx.stroke();
      i = j;
    }
  }
  // otisky kopyt: tmavší oválek s podkovou, světlý okraj
  for (const pr of prints) {
    const a = 1 - (t - pr.t) / life; if (a <= 0.02) continue;
    const k = kAt(pr), c = toScreen(cam, pr), f = toScreen(cam, { X: pr.X + Math.cos(pr.hd) * 0.07 * k, Z: pr.Z + Math.sin(pr.hd) * 0.07 * k }), s = toScreen(cam, { X: pr.X - Math.sin(pr.hd) * 0.065 * k, Z: pr.Z + Math.cos(pr.hd) * 0.065 * k });
    const rx = Math.max(0.8, Math.hypot(f.x - c.x, f.y - c.y)), ry = Math.max(0.5, Math.hypot(s.x - c.x, s.y - c.y)), ang = Math.atan2(f.y - c.y, f.x - c.x);
    ctx.fillStyle = `rgba(112,96,128,${(0.34 * a).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(c.x, c.y, rx, ry, ang, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(80,66,96,${(0.3 * a).toFixed(3)})`; ctx.lineWidth = Math.max(0.4, rx * 0.22); ctx.beginPath(); ctx.ellipse(c.x, c.y, rx * 0.72, ry * 0.72, ang, -Math.PI * 0.75, Math.PI * 0.75); ctx.stroke();
    ctx.fillStyle = `rgba(255,250,252,${(0.25 * a).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(c.x, c.y - ry * 0.7, rx * 0.9, ry * 0.35, ang, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

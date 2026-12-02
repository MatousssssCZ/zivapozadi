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
  const hdp = (u: number, h: number) => { const q = nk(u, h); return rot(q, pollN, H.head); };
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

  // ---------------------------------------------------------------- nohy
  const leg = (i: number, far: boolean) => {
    const lg = H.legs[i], p = lg.pts.map(S), dark = far ? 0.72 : 1;
    const col = (c: string) => (far ? mix(c, '#2a2030', 1 - dark) : c);
    const seg = (a: Vec2, b: Vec2, w0: number, w1: number, c: string | CanvasGradient) => {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, r0 = lw(w0) / 2, r1 = lw(w1) / 2;
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(a.x + nx * r0, a.y + ny * r0); ctx.lineTo(b.x + nx * r1, b.y + ny * r1); ctx.lineTo(b.x - nx * r1, b.y - ny * r1); ctx.lineTo(a.x - nx * r0, a.y - ny * r0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(a.x, a.y, r0, 0, Math.PI * 2); ctx.arc(b.x, b.y, r1, 0, Math.PI * 2); ctx.fill();
    };
    const coat: string | CanvasGradient = far ? col(L.coat) : grad, low = col(L.lower), hoofC = col(L.hoof);
    if (lg.fore) {
      // [kořen lopatky, rameno, loket, zápěstí, spěnka, korunka, kopyto]
      seg(p[1], p[2], 0.26, 0.2, coat); // paže (pod kůží trupu)
      seg(p[2], p[3], 0.19, 0.095, coat); // předloktí
      seg(p[3], p[4], 0.095, 0.085, low); // holeň (se šlachou)
      dot(p[3], 0.052, low); dot(p[4], 0.05, low);
      seg(p[4], p[5], 0.072, 0.075, low); // spěnka
      // šlacha: světlejší hrana vpředu předloktí
      if (!far) stroke([lerp(p[2], p[3], 0.1), lerp(p[2], p[3], 0.85)], 'rgba(255,220,190,0.12)', 0.02);
    } else {
      // [kyčel, koleno, hlezno, spěnka, korunka, kopyto]
      seg(p[0], p[1], 0.4, 0.26, coat); // stehno
      seg(p[1], p[2], 0.21, 0.095, coat); // bérec
      dot(p[2], 0.05, coat); // hlezno
      seg(p[2], p[3], 0.1, 0.085, low); dot(p[3], 0.05, low);
      seg(p[3], p[4], 0.072, 0.075, low);
      if (!far) stroke([lerp(p[1], p[2], 0.15), lerp(p[1], p[2], 0.9)], 'rgba(30,15,10,0.18)', 0.018);
    }
    // kopyto: pata, špička, korunka vpředu a vzadu
    const toe = S(lg.toe), heel = S(lg.heel), cor = p[p.length - 2];
    const up = { x: cor.x - (toe.x + heel.x) / 2, y: cor.y - (toe.y + heel.y) / 2 };
    ctx.fillStyle = hoofC; ctx.beginPath(); ctx.moveTo(heel.x, heel.y); ctx.lineTo(toe.x, toe.y);
    ctx.lineTo(toe.x + up.x * 0.85 - (toe.x - heel.x) * 0.25, toe.y + up.y * 0.85 - (toe.y - heel.y) * 0.25); ctx.lineTo(heel.x + up.x * 0.95 + (toe.x - heel.x) * 0.05, heel.y + up.y * 0.95 + (toe.y - heel.y) * 0.05); ctx.closePath(); ctx.fill();
    // rousy nad kopytem (tmavé chomáčky vzadu spěnky)
    const fet = p[p.length - 3];
    ctx.fillStyle = col(L.points); ctx.beginPath(); ctx.ellipse(fet.x + (heel.x - toe.x) * 0.25, fet.y + lw(0.04), lw(0.035), lw(0.05), 0, 0, Math.PI * 2); ctx.fill();
  };
  const farLegs = [0, 1, 2, 3].filter((i) => (H.legs[i].left ? 1 : -1) !== n), nearLegs = [0, 1, 2, 3].filter((i) => (H.legs[i].left ? 1 : -1) === n);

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

  // ---------------------------------------------------------------- ocas
  const tail = () => {
    const sw = o.swish, ph = o.t * 1.3, pts: Vec2[] = [], wds: number[] = [];
    for (let j = 0; j <= 8; j++) {
      const f = j / 8, z = (0.05 * Math.sin(ph + f * 1.5) + 0.22 * sw * Math.sin(o.t * 9 + f * 2)) * f ** 1.3, back = 0.05 * f + 0.06 * sw * f;
      pts.push(M(-0.87 - 0.1 * Math.min(1, f * 3) - back, z, 1.47 - 0.8 * f));
      wds.push(0.08 + 0.17 * Math.sin(Math.PI * Math.min(1, f * 1.15)) - 0.04 * f);
    }
    const left: Vec2[] = [], right: Vec2[] = [];
    for (let j = 0; j < pts.length; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, r = lw(wds[j]) / 2; left.push({ x: pts[j].x - (dy / d) * r, y: pts[j].y + (dx / d) * r }); right.push({ x: pts[j].x + (dy / d) * r, y: pts[j].y - (dx / d) * r }); }
    ctx.fillStyle = L.mane; ctx.beginPath(); smooth(ctx, left, false); smooth(ctx, right.reverse(), false, false); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,220,0.13)'; ctx.lineWidth = lw(0.008);
    for (let s = -1; s <= 1; s++) { ctx.beginPath(); smooth(ctx, pts.slice(1).map((p, j) => ({ x: p.x + s * lw(0.025) * Math.sin(j), y: p.y })), false); ctx.stroke(); }
  };

  // ---------------------------------------------------------------- trup
  const BODY: [number, number][] = [[0.3, 1.6], [0.12, 1.555], [-0.1, 1.52], [-0.32, 1.53], [-0.52, 1.575], [-0.7, 1.555], [-0.83, 1.48], [-0.905, 1.36], [-0.895, 1.2], [-0.83, 1.05], [-0.74, 0.95], [-0.6, 0.91], [-0.47, 0.94], [-0.36, 0.97], [-0.15, 0.92], [0.12, 0.89], [0.3, 0.875], [0.42, 0.9], [0.56, 0.95], [0.7, 1.03], [0.8, 1.17], [0.83, 1.31], [0.62, 1.52]];
  const body = () => {
    ctx.fillStyle = grad; ctx.beginPath(); smooth(ctx, BODY.map(([u, h]) => M(u, 0, h)), true); ctx.fill();
    // objem: světlo na zádi a plecích, stín pod břichem a za plecí
    glow(M(-0.58, n * 0.25, 1.32), 0.3, 'rgba(255,225,190,0.18)');
    glow(M(0.52, n * 0.25, 1.3), 0.22, 'rgba(255,225,190,0.12)');
    ctx.strokeStyle = 'rgba(30,15,10,0.16)'; ctx.lineWidth = lw(0.02);
    ctx.beginPath(); smooth(ctx, [M(0.34, n * 0.25, 1.48), M(0.42, n * 0.27, 1.2), M(0.4, n * 0.26, 1.0)], false); ctx.stroke(); // za plecí
    ctx.beginPath(); smooth(ctx, [M(-0.36, n * 0.27, 1.42), M(-0.42, n * 0.29, 1.15), M(-0.45, n * 0.27, 1.0)], false); ctx.stroke(); // slabina
  };
  const glow = (c: Vec2, r: number, col: string) => { const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, lw(r)); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,225,190,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, lw(r), 0, Math.PI * 2); ctx.fill(); };

  // ---------------------------------------------------------------- krk, hlava, uši, hříva
  const NECK: [number, number][] = [[0.28, 1.6], [0.5, 1.73], [0.72, 1.87], [0.93, 1.98], [1.06, 1.72], [0.96, 1.52], [0.86, 1.36], [0.79, 1.2], [0.6, 1.3]];
  const HEAD: [number, number][] = [[0.97, 2.0], [1.08, 1.99], [1.19, 1.86], [1.31, 1.66], [1.4, 1.51], [1.445, 1.44], [1.43, 1.375], [1.36, 1.345], [1.29, 1.39], [1.17, 1.55], [1.06, 1.66], [0.97, 1.8]];
  const neck = () => {
    const g = ctx.createLinearGradient(N(0.6, 0, 1.85).x, N(0.6, 0, 1.85).y, N(0.85, 0, 1.3).x, N(0.85, 0, 1.3).y);
    g.addColorStop(0, L.light); g.addColorStop(0.5, L.coat); g.addColorStop(1, L.shade);
    ctx.fillStyle = g; ctx.beginPath(); smooth(ctx, NECK.map(([u, h]) => N(u, 0, h)), true); ctx.fill();
  };
  const ear = (z: number, a: number, far: boolean) => {
    const b0 = hdp(0.99, 1.985), b1 = hdp(1.05, 1.975), tipM = rot(hdp(0.995, 2.16), { x: (b0.x + b1.x) / 2, y: (b0.y + b1.y) / 2 }, -a);
    const mid = rot(hdp(0.975, 2.07), { x: (b0.x + b1.x) / 2, y: (b0.y + b1.y) / 2 }, -a * 0.6);
    ctx.fillStyle = far ? L.shade : L.coat; ctx.beginPath(); smooth(ctx, [M(b0.x, z, b0.y), M(mid.x, z, mid.y), M(tipM.x, z, tipM.y), M(b1.x, z, b1.y)], true); ctx.fill();
    if (!far) { const c = M((b0.x + b1.x + tipM.x) / 3, z, (b0.y + b1.y + tipM.y) / 3); dot(c, 0.012, 'rgba(40,20,15,0.35)'); }
  };
  const head = () => {
    ctx.fillStyle = L.coat; ctx.beginPath(); smooth(ctx, HEAD.map(([u, h]) => Hd(u, 0, h)), true); ctx.fill();
    // líc (lícní kost) a stín pod ní
    const ch = Hd(1.16, n * 0.08, 1.66); glow(ch, 0.11, 'rgba(255,225,190,0.12)');
    ctx.strokeStyle = 'rgba(30,15,10,0.22)'; ctx.lineWidth = lw(0.012); ctx.beginPath(); smooth(ctx, [Hd(1.05, n * 0.09, 1.78), Hd(1.1, n * 0.09, 1.62), Hd(1.22, n * 0.08, 1.52)], false); ctx.stroke();
    if (L.blaze) { ctx.fillStyle = 'rgba(245,236,224,0.92)'; ctx.beginPath(); smooth(ctx, [Hd(1.12, n * 0.02, 1.93), Hd(1.2, n * 0.03, 1.8), Hd(1.36, n * 0.03, 1.55), Hd(1.43, n * 0.02, 1.45), Hd(1.38, n * 0.02, 1.52), Hd(1.16, n * 0.02, 1.85)], true); ctx.fill(); }
    // chřípí (při výdechu rozšířené), ústa, oko s mrknutím
    const ns = Hd(1.405, n * 0.07, 1.46); ctx.fillStyle = 'rgba(25,12,10,0.75)'; ctx.beginPath(); ctx.ellipse(ns.x, ns.y, lw(0.018 + 0.008 * o.breath), lw(0.011 + 0.005 * o.breath), -0.6, 0, Math.PI * 2); ctx.fill();
    stroke([Hd(1.425, n * 0.06, 1.395), Hd(1.36, n * 0.07, 1.39)], 'rgba(25,12,10,0.55)', 0.008);
    const e = Hd(1.135, n * 0.085, 1.845), ex = lw(0.026), ey = lw(0.016) * (1 - 0.9 * o.blink);
    ctx.fillStyle = '#1a1110'; ctx.beginPath(); ctx.ellipse(e.x, e.y, ex, Math.max(0.4, ey), -0.35, 0, Math.PI * 2); ctx.fill();
    if (o.blink < 0.5) dot({ x: e.x - ex * 0.3, y: e.y - ey * 0.4 }, 0.006, 'rgba(255,255,255,0.8)');
    stroke([Hd(1.105, n * 0.085, 1.875), Hd(1.165, n * 0.085, 1.86)], 'rgba(30,15,10,0.35)', 0.008); // víčko
  };
  const mane = () => {
    const sway = 0.02 * Math.sin(H.phi * Math.PI * 4 + 0.8);
    const crest: Vec2[] = [], hang: Vec2[] = [];
    const C: [number, number][] = [[0.3, 1.62], [0.45, 1.7], [0.6, 1.79], [0.75, 1.88], [0.88, 1.95], [0.97, 2.0]];
    for (const [j, [u, h]] of C.entries()) {
      crest.push(N(u, 0, h + 0.025));
      const len = 0.065 + 0.025 * Math.sin(j * 2.3) + (j === 0 ? -0.04 : 0);
      hang.push(N(u - 0.02 + sway, n * 0.08, h - len));
    }
    ctx.fillStyle = L.mane; ctx.beginPath(); smooth(ctx, crest, false); for (let j = hang.length - 1; j >= 0; j--) { const a = hang[j], b = hang[Math.max(0, j - 1)]; ctx.lineTo(a.x, a.y); ctx.lineTo((a.x + b.x) / 2 + lw(0.015), (a.y + b.y) / 2 - lw(0.03)); } ctx.closePath(); ctx.fill();
    // ofina mezi ušima
    const fl0 = Hd(1.03, n * 0.03, 1.99), fl1 = Hd(1.12, n * 0.05, 1.9); ctx.fillStyle = L.mane; ctx.beginPath(); ctx.moveTo(fl0.x, fl0.y); ctx.quadraticCurveTo(fl1.x + lw(0.02), fl1.y - lw(0.02), fl1.x, fl1.y + lw(0.02)); ctx.lineTo(Hd(1.0, 0, 1.94).x, Hd(1.0, 0, 1.94).y); ctx.closePath(); ctx.fill();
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
    stroke([Hd(1.3, n * 0.09, 1.6), Hd(1.36, n * 0.06, 1.64), Hd(1.41, n * 0.02, 1.58)], LEATHER, 0.02, true);
    stroke([Hd(1.03, n * 0.08, 1.93), Hd(1.02, n * 0.06, 1.75), Hd(1.08, n * 0.03, 1.66)], LEATHER, 0.014, true);
    const bit = Hd(1.37, n * 0.08, 1.43); ctx.strokeStyle = BRASS; ctx.lineWidth = lw(0.01); ctx.beginPath(); ctx.arc(bit.x, bit.y, lw(0.026), 0, Math.PI * 2); ctx.stroke();
    if (o.decorations) { const pl = Hd(1.0, 0, 2.06); dot(pl, 0.05, '#c3242c'); dot({ x: pl.x - lw(0.015), y: pl.y - lw(0.018) }, 0.016, 'rgba(255,200,200,0.6)'); }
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
  body(); tail(); neck(); head(); mane(); ear(n * 0.07, o.ears[1], false);
  harness();
  for (const i of nearLegs) leg(i, false);
  trace(n); shaft(n); tug(n);
  reins();
}

const lerp = (a: Vec2, b: Vec2, f: number): Vec2 => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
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

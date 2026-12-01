/**
 * Útulnost – vzduch (etapa D): opar v dálce, pára z dechu kolemjdoucích, třpyt vloček ve světle lamp
 * a velké měkké vločky těsně před kamerou (druhá vrstva sněžení). Čisté funkce času a semínka.
 */
import type { ProjectFile } from '../model/types';
import { hashNoise } from '../math/rng';
import { duskAt, cozyIntensity } from '../cozy/cozy';
import { windIntegral } from '../sim/environment';

type Ctx = CanvasRenderingContext2D;
export type LightPt = { x: number; y: number; R: number; g: number };
const idn = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export const airOn = (p: ProjectFile, k: 'snowLayers' | 'flakeGlow' | 'breath') => !!p.cozy && p.cozy.enabled !== false && !!p.cozy.air?.[k];

/**
 * Opar v dálce: světlý namodralý závoj nejsilnější těsně nad obzorem (pata vzdálených domů, yFar)
 * a slábnoucí k obloze i k popředí; dvě pomalu plující mlžné lavice. Kreslí se na pozadí, pod postavy.
 */
export function drawHaze(ctx: Ctx, p: ProjectFile, t: number) {
  const c = p.cozy, hz = c && c.enabled !== false ? c.air?.haze ?? 0 : 0; if (hz <= 0) return;
  const W = p.scene.width, H = p.scene.height, d = p.scene.depth, yh = d.enabled ? d.yFar : H * 0.5;
  const dusk = duskAt(c, t), I = cozyIntensity(c) / 0.6;
  const col = (a: number) => `rgba(${Math.round(222 - 60 * dusk)},${Math.round(230 - 50 * dusk)},${Math.round(246 - 20 * dusk)},${Math.max(0, a).toFixed(3)})`;
  const A = 0.3 * hz * I;
  const g = ctx.createLinearGradient(0, 0, 0, yh + H * 0.12);
  g.addColorStop(0, col(0)); g.addColorStop(0.45, col(A * 0.35)); g.addColorStop(0.86, col(A)); g.addColorStop(1, col(0));
  ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, 0, W, yh + H * 0.12);
  // mlžné lavice podél obzoru (velmi pomalý posun, smyčka přes šířku)
  for (let k = 0; k < 2; k++) {
    const sp = 4 + 3 * k, w = W * (0.55 + 0.2 * k), x = ((hashNoise(p.seed, 16001, k) * W + t * sp) % (W + w)) - w / 2, y = yh - H * (0.02 + 0.05 * k);
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.12);
    const r = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2); r.addColorStop(0, col(A * 0.6)); r.addColorStop(1, col(0));
    ctx.fillStyle = r; ctx.beginPath(); ctx.arc(0, 0, w / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

/**
 * Pára z dechu (mráz): každá venkovní postava vydechne zhruba každé 3–5 s krátký obláček od úst ve
 * směru pohledu; obláček zůstává ve vzduchu (postava z něj odchází), stoupá, roste a vítr ho unáší.
 * `mouth` = poloha úst v obraze, `sc` = měřítko postavy, `dir` = −1 / +1 (směr pohledu v obraze),
 * `vx` = rychlost postavy v obraze (px/s, vodorovně).
 */
export function drawBreath(ctx: Ctx, p: ProjectFile, id: string, mouth: { x: number; y: number }, sc: number, dir: number, vx: number, t: number) {
  const h = idn(id), P = 3 + 2 * hashNoise(h % 100003, 16101), ph = hashNoise(h % 100003, 16102) * P, age = (t + ph) % P, life = 1.5;
  if (age > life) return;
  const u = age / life, k = 1 - Math.exp(-age * 2.4), I = cozyIntensity(p.cozy) / 0.6;
  const wind = p.scene.snowfall.wind, drift = (windIntegral(p.seed, t, !!p.scene.environment?.gusts) - windIntegral(p.seed, t - age, !!p.scene.environment?.gusts)) * wind * 22 * sc;
  const x = mouth.x - vx * age + dir * 12 * sc * k + drift, y = mouth.y - 5 * sc * age, r = (4 + 13 * Math.sqrt(u)) * sc;
  const a = 0.55 * I * Math.min(1, u / 0.1) * (1 - u) ** 1.1; if (a < 0.004) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(246,248,252,${a.toFixed(3)})`); g.addColorStop(0.6, `rgba(246,248,252,${(a * 0.45).toFixed(3)})`); g.addColorStop(1, 'rgba(246,248,252,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/** jas světla lamp v bodě (0–~1) */
function lightAt(L: LightPt[], x: number, y: number): number {
  let s = 0;
  for (const l of L) { const dx = (x - l.x) / l.R, dy = (y - l.y) / (l.R * 1.25); const d2 = dx * dx + dy * dy; if (d2 < 1) s += l.g * (1 - d2) * (1 - d2); }
  return s;
}

/** Třpyt vloček v kuželu lampy: vločka v dosahu světla se rozzáří teple (přičítání světla). */
export function flakeGlow(ctx: Ctx, L: LightPt[], x: number, y: number, size: number, I: number) {
  const b = lightAt(L, x, y); if (b < 0.03) return;
  const R = size * 4, a = Math.min(1, 1.1 * b * I);
  const g = ctx.createRadialGradient(x, y, 0, x, y, R);
  g.addColorStop(0, `rgba(255,236,190,${a.toFixed(3)})`); g.addColorStop(0.4, `rgba(255,214,150,${(a * 0.4).toFixed(3)})`); g.addColorStop(1, 'rgba(255,210,140,0)');
  const op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R); ctx.globalCompositeOperation = op;
}

/**
 * Velké měkké vločky těsně před kamerou (neostré, pomalé, řídké) – dodají hloubku: drobný sníh
 * v dálce, střední u lidí, velké rozmazané vločky v popředí.
 */
export function drawNearFlakes(ctx: Ctx, p: ProjectFile, t: number, L: LightPt[]) {
  const W = p.scene.width, H = p.scene.height, sf = p.scene.snowfall, n = Math.round(sf.density * 26), I = cozyIntensity(p.cozy) / 0.6;
  const WI = windIntegral(p.seed, t, !!p.scene.environment?.gusts);
  for (let i = 0; i < n; i++) {
    const r = 7 + hashNoise(p.seed, 16201, i) * 7, sp = 60 + hashNoise(p.seed, 16202, i) * 40;
    const y = ((hashNoise(p.seed, 16203, i) * (H + 80) + t * sp) % (H + 80)) - 40;
    let x = hashNoise(p.seed, 16204, i) * W + Math.sin(t * (0.25 + 0.3 * hashNoise(p.seed, 16205, i)) + i) * 30 + sf.wind * sp * WI * 1.3;
    x = ((x % (W + 60)) + W + 60) % (W + 60) - 30;
    const a = 0.16 * I * (0.7 + 0.3 * Math.sin(t * 0.8 + i * 1.7));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`); g.addColorStop(0.55, `rgba(255,255,255,${(a * 0.6).toFixed(3)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    if (L.length) flakeGlow(ctx, L, x, y, r * 0.5, I * 0.6);
  }
}

/**
 * Drobky před lavičkou krmícího člověka: s každým hodem (~4,6 s) přibudou 3 drobky v rozhozu, nejvýš 18;
 * světlé teplé tečky na zemi (velikost podle hloubky).
 */
export function drawCrumbs(ctx: Ctx, p: ProjectFile, agents: { id: string; visit?: { feed?: boolean; crumbs?: { x: number; y: number } | null } | null; anim: { sit?: { t: number; kind: string } | null } }[]) {
  for (const a of agents) {
    const c = a.visit?.feed ? a.visit.crumbs : null, s = a.anim.sit; if (!c || !s || s.kind !== 'feed' || s.t < 1.2) continue;
    const h = idn(a.id) % 100003, n = Math.min(18, 3 * (1 + Math.floor((s.t - 1.2) / 4.6))), k = p.scene.depth.enabled ? Math.max(0.3, (c.y - p.scene.depth.yFar) / (p.scene.depth.yNear - p.scene.depth.yFar)) : 1;
    const sc = 0.7 + 0.6 * k;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const ang = hashNoise(h, 16301, i) * Math.PI * 2, d = Math.sqrt(hashNoise(h, 16302, i)) * 38 * sc;
      const x = c.x + Math.cos(ang) * d, y = c.y + Math.sin(ang) * d * 0.35, r = (0.9 + 0.8 * hashNoise(h, 16303, i)) * sc;
      ctx.fillStyle = i % 3 ? 'rgba(214,176,120,0.95)' : 'rgba(236,206,150,0.95)';
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.2, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

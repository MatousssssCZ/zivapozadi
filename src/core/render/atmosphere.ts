/**
 * Útulnost – vzduch (etapa D): opar v dálce, pára z dechu kolemjdoucích, třpyt vloček ve světle lamp
 * a velké měkké vločky těsně před kamerou (druhá vrstva sněžení). Čisté funkce času a semínka.
 */
import type { ProjectFile } from '../model/types';
import { hashNoise } from '../math/rng';
import { duskAt, cozyIntensity } from '../cozy/cozy';
import { windIntegral } from '../sim/environment';
import { getCanvasFactory } from './rigRenderer';
import { cameraFor, toScreen, toWorld, Q } from '../scene/camera';
import { depthScaleAt } from '../scene/geometry';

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
export function drawBreath(ctx: Ctx, p: ProjectFile, id: string, mouth: { x: number; y: number }, sc: number, dir: number, vx: number, t: number, singing = false) {
  const h = idn(id), P = singing ? 1.5 + 0.7 * hashNoise(h % 100003, 16101) : 3 + 2 * hashNoise(h % 100003, 16101), ph = hashNoise(h % 100003, 16102) * P, age = (t + ph) % P, life = 1.5;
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

// ---------------------------------------------------------------- prostorová mlha
/**
 * Pás mlhy (opakovatelný vodorovně): alfa = svislý profil (u země hustá, nahoře měkce mizí s
 * nepravidelnou horní hranou) × vodorovné cáry (dvě oktávy periodického šumu). Počítá se jednou.
 */
let fogStrip: { c: unknown; w: number; h: number } | null = null;
function fogStripCanvas(seed: number): { c: unknown; w: number; h: number } | null {
  if (fogStrip) return fogStrip;
  const f = getCanvasFactory(); if (!f) return null;
  const w = 1024, h = 128, c = f(w, h) as unknown as { getContext(k: '2d'): Ctx }, x = c.getContext('2d'), id = x.createImageData(w, h), d = id.data;
  // periodický šum: součet sinů s celočíselnými frekvencemi (bez švu při opakování)
  const per = (u: number, base: number, oct: number) => { let s = 0, n = 0; for (let k = 1; k <= oct; k++) { const fr = base * k, a = 1 / k; s += a * Math.sin(2 * Math.PI * fr * u + hashNoise(seed, 16500 + base * 10 + k) * 6.283); n += a; } return s / n; };
  for (let i = 0; i < w; i++) {
    const u = i / w, wisp = 0.55 + 0.45 * per(u, 2, 4), edge = 0.62 + 0.25 * per(u, 3, 3); // hustota a výška horní hrany
    for (let j = 0; j < h; j++) {
      const v = 1 - j / (h - 1); // 0 = země (dole), 1 = horní okraj pásu
      const top = Math.max(0, Math.min(1, (edge - v) / 0.35)), prof = top * top * (3 - 2 * top);
      const fine = 0.8 + 0.2 * per(u + v * 0.15, 9, 2);
      const a = Math.max(0, prof * wisp * fine), k = (j * w + i) * 4;
      d[k] = 222; d[k + 1] = 228; d[k + 2] = 240; d[k + 3] = Math.round(255 * Math.min(1, a));
    }
  }
  x.putImageData(id, 0, 0);
  return (fogStrip = { c, w, h });
}

/**
 * Prostorová mlha: tenké přízemní vrstvy v různé hloubce (od blízka po obzor), zařazené mezi postavy
 * a objekty podle hloubky – co je dál, zahalí víc vrstev; nohy víc než hlavy (mlha se drží při zemi).
 * Cáry pomalu plují s větrem (každá vrstva jinou rychlostí). Kolem rozsvícených lamp se mlha rozzáří.
 */
export function fogItems(ctx: Ctx, p: ProjectFile, t: number, lights: LightPt[]): { key: number; tie: number; draw: () => void }[] {
  const fog = p.cozy && p.cozy.enabled !== false ? p.cozy.air?.fog ?? 0 : 0; if (fog <= 0.001) return [];
  const sc = p.scene, cam = cameraFor(sc), Wd = sc.width, Hd = sc.height;
  const zNear = toWorld(cam, { x: Wd / 2, y: Hd - 4 }).Z, zFar = toWorld(cam, { x: Wd / 2, y: (sc.depth.enabled ? sc.depth.yFar : Hd * 0.5) + 2 }).Z;
  if (!(zFar > zNear)) return [];
  const N = 6, out: { key: number; tie: number; draw: () => void }[] = [], I = cozyIntensity(p.cozy) / 0.6;
  const WI = windIntegral(p.seed, t, !!sc.environment?.gusts), wind = sc.snowfall.wind;
  for (let k = 0; k < N; k++) {
    // vrstvy geometricky v hloubce: první těsně za kamerou (slabá), poslední u paty vzdálených domů
    const f = (k + 0.5) / N, Z = zNear * 1.15 * Math.pow(zFar / (zNear * 1.15), f), g = toScreen(cam, { X: 0, Z });
    const ppm = depthScaleAt(sc.depth, g.y) / Q, hM = 1.1 + 1.6 * f; // výška pásu: blízko ~1 m, v dálce vyšší (zakryje i přízemí domů)
    const a = fog * I * (k === 0 ? 0.35 : 0.75) * (0.6 + 0.6 * f);
    out.push({ key: g.y, tie: -50 + k, draw: () => {
      const st = fogStripCanvas(p.seed); if (!st) return;
      const top = toScreen(cam, { X: 0, Z }, hM).y, bh = Math.max(4, g.y - top + 0.12 * hM * ppm), tileW = 28 * ppm; // cáry ~ 28 m na opakování
      const drift = (t * (0.25 + 0.15 * k) + wind * 6 * WI) * ppm + hashNoise(p.seed, 16600 + k) * tileW;
      ctx.save(); ctx.globalAlpha = Math.min(0.9, a);
      for (let x0 = -(((drift % tileW) + tileW) % tileW); x0 < Wd; x0 += tileW) {
        if (k % 2) { ctx.save(); ctx.translate(x0 + tileW, 0); ctx.scale(-1, 1); ctx.drawImage(st.c as CanvasImageSource, 0, 0, st.w, st.h, 0, g.y - bh + 0.12 * hM * ppm, tileW, bh); ctx.restore(); }
        else ctx.drawImage(st.c as CanvasImageSource, 0, 0, st.w, st.h, x0, g.y - bh + 0.12 * hM * ppm, tileW, bh);
      }
      ctx.restore();
      // světlo lamp rozptýlené v mlze (vrstva v hloubce lampy)
      if (lights.length) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const l of lights) {
          const R = l.R * 2.2, near = Math.abs(l.y + l.R * 2.5 - g.y) < Math.max(40, (g.y - top) * 1.2); if (!near) continue;
          const gr = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, R);
          gr.addColorStop(0, `rgba(255,214,160,${(0.07 * fog * I * l.g).toFixed(3)})`); gr.addColorStop(0.5, `rgba(255,200,140,${(0.025 * fog * I * l.g).toFixed(3)})`); gr.addColorStop(1, 'rgba(255,200,140,0)');
          ctx.fillStyle = gr; ctx.fillRect(l.x - R, l.y - R, 2 * R, 2 * R);
        }
        ctx.restore();
      }
    } });
  }
  return out;
}

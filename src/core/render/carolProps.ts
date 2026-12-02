/**
 * Rekvizity zpěváků koled (v lokálních souřadnicích postavy, 1 jednotka = Q m, y dolů, kořen na zemi):
 * otevřený zpěvník v obou rukou (desky, stránky s notovými linkami), lucerna na tyči s háčkem
 * (teplé světlo, záře, svit na zemi), mosazný zvonek. Navíc notičky stoupající nad zpívající skupinou
 * (ve scéně, jemné, zřídka) – zvuk ve videu není, notičky naznačí zpěv.
 */
import type { SkeletonPose } from '../anim/skeleton';
import { Q } from '../scene/camera';
import { hashNoise } from '../math/rng';

type Ctx = CanvasRenderingContext2D;
type V = { x: number; y: number };
const M = 1 / Q;
const OUT = 'rgba(40,30,30,0.6)';

/** otevřený zpěvník mezi dlaněmi (spodní hrana v dlaních – prsty přes okraj zůstanou vidět) */
function songbook(ctx: Ctx, P: SkeletonPose, t: number, turn: number) {
  const a = P.arms[0].end, b = P.arms[1].end, c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) };
  const back = /back/.test(P.view), side = P.view === 'side';
  const w = (side ? 0.13 : 0.24) * M, h = 0.17 * M, tilt = side ? 0 : (b.y - a.y) / Math.max(1, Math.abs(b.x - a.x)) * 0.5;
  ctx.save(); ctx.translate(c.x, c.y + 0.01 * M); ctx.rotate(tilt); ctx.lineJoin = 'round';
  // desky (tmavě červené, zlatý okraj); zezadu jen desky
  ctx.fillStyle = '#6e1f26'; ctx.beginPath(); ctx.moveTo(-w / 2 - 0.01 * M, 0.01 * M); ctx.lineTo(-w / 2 - 0.015 * M, -h - 0.01 * M); ctx.lineTo(w / 2 + 0.015 * M, -h - 0.01 * M); ctx.lineTo(w / 2 + 0.01 * M, 0.01 * M); ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 0.008 * M; ctx.stroke();
  if (!back) {
    // stránky: dvě mírně prohnuté plochy, notové linky
    for (const sx of [-1, 1]) {
      ctx.fillStyle = sx < 0 ? '#f3ecdc' : '#ebe3cf'; ctx.beginPath();
      ctx.moveTo(0, -0.004 * M); ctx.quadraticCurveTo(sx * w * 0.25, 0.012 * M, sx * w / 2, 0); ctx.lineTo(sx * w / 2, -h); ctx.quadraticCurveTo(sx * w * 0.25, -h + 0.012 * M, 0, -h - 0.004 * M); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70,60,60,0.45)'; ctx.lineWidth = 0.004 * M;
      for (let k = 0; k < 4; k++) { const y = -h * (0.2 + k * 0.2); ctx.beginPath(); ctx.moveTo(sx * w * 0.06, y); ctx.lineTo(sx * w * 0.44, y); ctx.stroke(); }
    }
    // otáčení listu (krátce po skončení sloky)
    if (turn > 0 && turn < 1) {
      const u = turn, x = Math.cos(Math.PI * u) * w / 2;
      ctx.fillStyle = 'rgba(248,242,228,0.95)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, -0.02 * M * Math.sin(Math.PI * u)); ctx.lineTo(x, -h - 0.02 * M * Math.sin(Math.PI * u)); ctx.lineTo(0, -h); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(70,60,60,0.3)'; ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(120,90,40,0.5)'; ctx.lineWidth = 0.006 * M; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.stroke();
  }
  ctx.restore();
}

/** lucerna na tyči: tyč z blízké ruky šikmo vzhůru, háček, zavěšená lucerna (mírně se houpe), světlo */
function lanternPole(ctx: Ctx, P: SkeletonPose, t: number, ph: number) {
  const hnd = P.arms[1].end, fx = Math.sign(P.fwd?.x ?? 1) || 1;
  const top: V = { x: hnd.x + fx * 0.14 * M, y: hnd.y - 0.95 * M }, bot: V = { x: hnd.x - fx * 0.03 * M, y: hnd.y + 0.28 * M };
  const hook: V = { x: top.x + fx * 0.16 * M, y: top.y + 0.02 * M };
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = '#3a2a1e'; ctx.lineWidth = 0.025 * M; ctx.beginPath(); ctx.moveTo(bot.x, bot.y); ctx.lineTo(top.x, top.y); ctx.quadraticCurveTo(top.x + fx * 0.12 * M, top.y - 0.07 * M, hook.x, hook.y); ctx.stroke();
  const sw = Math.sin(t * 1.3 + ph) * 0.12; // kyv lucerny
  ctx.translate(hook.x, hook.y); ctx.rotate(sw);
  const lw = 0.1 * M, lh = 0.16 * M, ly = 0.07 * M;
  ctx.strokeStyle = '#2a2420'; ctx.lineWidth = 0.008 * M; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, ly); ctx.stroke();
  // záře (přičítání světla) – kolísá jako plamen svíčky
  const fl = 0.85 + 0.1 * Math.sin(t * 9.1 + ph) + 0.05 * Math.sin(t * 23 + ph * 2);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, ly + lh * 0.55, 0, 0, ly + lh * 0.55, 0.75 * M);
  g.addColorStop(0, `rgba(255,205,120,${(0.42 * fl).toFixed(3)})`); g.addColorStop(0.35, `rgba(255,170,80,${(0.14 * fl).toFixed(3)})`); g.addColorStop(1, 'rgba(255,160,70,0)');
  ctx.fillStyle = g; ctx.fillRect(-0.75 * M, ly + lh * 0.55 - 0.75 * M, 1.5 * M, 1.5 * M); ctx.restore();
  // tělo lucerny: stříška, skla s plamenem, rámeček
  ctx.fillStyle = '#2a2622'; ctx.beginPath(); ctx.moveTo(-lw * 0.62, ly + lh * 0.12); ctx.lineTo(0, ly - lh * 0.12); ctx.lineTo(lw * 0.62, ly + lh * 0.12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = `rgba(255,${Math.round(200 + 30 * fl)},140,0.95)`; ctx.fillRect(-lw / 2, ly + lh * 0.12, lw, lh * 0.72);
  ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.ellipse(0, ly + lh * 0.55, lw * 0.12, lh * 0.18 * fl, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2a2622'; ctx.lineWidth = 0.012 * M; ctx.strokeRect(-lw / 2, ly + lh * 0.12, lw, lh * 0.72); ctx.beginPath(); ctx.moveTo(0, ly + lh * 0.12); ctx.lineTo(0, ly + lh * 0.84); ctx.stroke();
  ctx.fillStyle = '#2a2622'; ctx.fillRect(-lw * 0.6, ly + lh * 0.84, lw * 1.2, lh * 0.12);
  ctx.restore();
}

/** svit lucerny na zemi kolem nositele (pod postavou – kreslí se před ní) */
function lanternGround(ctx: Ctx, P: SkeletonPose, t: number, ph: number) {
  const fx = Math.sign(P.fwd?.x ?? 1) || 1, x = P.arms[1].end.x + fx * 0.3 * M, fl = 0.9 + 0.1 * Math.sin(t * 9.1 + ph);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, 0); ctx.scale(1, 0.25);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.2 * M); g.addColorStop(0, `rgba(255,190,110,${(0.22 * fl).toFixed(3)})`); g.addColorStop(1, 'rgba(255,180,100,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1.2 * M, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/** mosazný zvonek v blízké ruce (rukojeť, kalich, srdce); při zvonění se kmitá */
function bell(ctx: Ctx, P: SkeletonPose, ring: number) {
  const h = P.arms[1].end;
  ctx.save(); ctx.translate(h.x, h.y + 0.015 * M); ctx.rotate(Math.sin(ring * Math.PI * 6) * 0.45 * Math.min(1, ring * 4) * (1 - ring));
  ctx.fillStyle = '#5a3a24'; ctx.fillRect(-0.012 * M, -0.03 * M, 0.024 * M, 0.06 * M);
  ctx.fillStyle = '#d7a93c'; ctx.beginPath(); ctx.moveTo(-0.025 * M, 0.03 * M); ctx.quadraticCurveTo(-0.03 * M, 0.08 * M, -0.055 * M, 0.11 * M); ctx.lineTo(0.055 * M, 0.11 * M); ctx.quadraticCurveTo(0.03 * M, 0.08 * M, 0.025 * M, 0.03 * M); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(90,60,20,0.7)'; ctx.lineWidth = 0.006 * M; ctx.stroke();
  ctx.fillStyle = 'rgba(255,240,190,0.7)'; ctx.beginPath(); ctx.ellipse(-0.02 * M, 0.07 * M, 0.008 * M, 0.025 * M, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6a2a'; ctx.beginPath(); ctx.arc(0, 0.115 * M, 0.012 * M, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export interface CarolDrawState { role: 'book' | 'lantern' | 'bell'; t: number; ph: number; turn: number; ring: number }
/** rekvizita zpěváka: pass 'back' = před postavou (svit na zemi), 'front' = po postavě */
export function drawCarolProp(ctx: Ctx, P: SkeletonPose, s: CarolDrawState, pass: 'back' | 'front') {
  if (s.role === 'lantern') { if (pass === 'back') lanternGround(ctx, P, s.t, s.ph); else lanternPole(ctx, P, s.t, s.ph); }
  else if (pass === 'front') { if (s.role === 'book') songbook(ctx, P, s.t, s.turn); else bell(ctx, P, s.ring); }
}

/**
 * Notičky nad zpívající skupinou (ve scéně): občas (každé ~2,5 s jedna) vystoupá od úst zpěváka
 * notička, pomalu se kolébá vzhůru a rozplyne se. Velikost podle měřítka postavy.
 */
export function drawCarolNotes(ctx: Ctx, mouth: V, scale: number, t: number, seed: number) {
  const per = 2.6, life = 3.2;
  for (let k = 0; k < 2; k++) {
    const t0 = Math.floor((t - k * per) / per) * per + k * per, e = t - t0 - hashNoise(seed, 16900, Math.floor(t0)) * 0.8; if (e < 0 || e > life) continue;
    if (hashNoise(seed, 16901, Math.floor(t0)) < 0.45) continue; // ne každá
    const u = e / life, a = Math.min(1, u / 0.15) * (1 - u) * 0.75, two = hashNoise(seed, 16902, Math.floor(t0)) < 0.4;
    const x = mouth.x + (8 + 10 * u + 5 * Math.sin(e * 2.2)) * scale * (hashNoise(seed, 16903, Math.floor(t0)) < 0.5 ? -1 : 1), y = mouth.y - (12 + 38 * u) * scale, r = 2.2 * scale;
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#4a3a50'; ctx.strokeStyle = '#4a3a50'; ctx.lineWidth = Math.max(0.6, 0.7 * scale);
    for (let j = 0; j < (two ? 2 : 1); j++) {
      const xj = x + j * 4.5 * scale, yj = y + j * -1.2 * scale;
      ctx.beginPath(); ctx.ellipse(xj, yj, r, r * 0.75, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(xj + r * 0.9, yj); ctx.lineTo(xj + r * 0.9, yj - 7 * scale); ctx.stroke();
      if (!two) { ctx.beginPath(); ctx.moveTo(xj + r * 0.9, yj - 7 * scale); ctx.quadraticCurveTo(xj + r * 2.6, yj - 5 * scale, xj + r * 2.2, yj - 2.5 * scale); ctx.stroke(); }
    }
    if (two) { ctx.beginPath(); ctx.moveTo(x + r * 0.9, y - 7 * scale); ctx.lineTo(x + 4.5 * scale + r * 0.9, y - 8.2 * scale); ctx.lineWidth = Math.max(0.8, 1.3 * scale); ctx.stroke(); }
    ctx.restore();
  }
}

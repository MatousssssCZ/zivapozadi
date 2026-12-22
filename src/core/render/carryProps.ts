/**
 * Vektorové rekvizity chodců (složení davu): taška (látková, papírová, dvě), kelímek, batoh / brašna,
 * sáček s pečivem (bageta), dárek (malý pod paží, velká krabice), balík, květina v květináči / větvičky,
 * brusle na tkaničkách, stromek v síťce. Kreslí se v lokálních souřadnicích postavy (1 jednotka = Q m,
 * y dolů, kořen na zemi), polohy z kostry: ruce, lokty, ramena, pánev. Předměty u vzdálené ruky a
 * batoh při pohledu zepředu se kreslí před postavou (za ní), ostatní po ní – dlaň bližší ruky zůstane
 * vidět (ucho tašky končí pod dlaní). Siluety jsou čitelné i u vzdálené postavy (obrys, kontrast).
 */
import type { CarryState } from '../sim/carry';
import type { SkeletonPose } from '../anim/skeleton';
import { Q } from '../scene/camera';

type Ctx = CanvasRenderingContext2D;
type V = { x: number; y: number };
const M = 1 / Q; // jednotek postavy na metr
const OUT = 'rgba(40,32,36,0.55)';

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function fillOut(ctx: Ctx, fill: string, lw = 0.012 * M) { ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = lw; ctx.stroke(); }
/** zavěšená taška: ucha od dlaně dolů, tělo tašky pod nimi, natočení kolem dlaně (kyv) */
function hangingBag(ctx: Ctx, hand: V, ang: number, kind: 'cloth' | 'paper', tone: number) {
  ctx.save(); ctx.translate(hand.x, hand.y + 0.02 * M); ctx.rotate(ang);
  const w = (kind === 'cloth' ? 0.3 : 0.26) * M, h = (kind === 'cloth' ? 0.34 : 0.3) * M, top = 0.11 * M;
  ctx.lineCap = 'round';
  // ucha (látková: dlouhá popruhová, papírová: kroucená šňůrka)
  ctx.strokeStyle = kind === 'cloth' ? ['#c9b48f', '#8a6f8f', '#5e7a8c'][tone % 3] : '#7a5530'; ctx.lineWidth = (kind === 'cloth' ? 0.022 : 0.012) * M;
  ctx.beginPath(); ctx.moveTo(-0.01 * M, 0); ctx.quadraticCurveTo(-w * 0.42, top * 0.3, -w * 0.3, top); ctx.moveTo(0.01 * M, 0); ctx.quadraticCurveTo(w * 0.42, top * 0.3, w * 0.3, top); ctx.stroke();
  // tělo
  if (kind === 'cloth') {
    ctx.beginPath(); ctx.moveTo(-w / 2, top); ctx.lineTo(w / 2, top); ctx.quadraticCurveTo(w * 0.56, top + h * 0.6, w * 0.47, top + h); ctx.lineTo(-w * 0.47, top + h); ctx.quadraticCurveTo(-w * 0.56, top + h * 0.6, -w / 2, top); ctx.closePath();
    fillOut(ctx, ['#e8dcc2', '#b79ab7', '#8eaabb'][tone % 3]);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-w * 0.38, top + h * 0.12, w * 0.12, h * 0.7); // odlesk
    ctx.fillStyle = ['#b5523e', '#f2e6c8', '#c46b45'][tone % 3]; ctx.beginPath(); ctx.arc(0, top + h * 0.52, w * 0.16, 0, Math.PI * 2); ctx.fill(); // potisk
    // nákup nahoře (pórek, chléb)
    ctx.fillStyle = '#6f9a4a'; ctx.beginPath(); ctx.ellipse(w * 0.18, top - 0.02 * M, 0.025 * M, 0.07 * M, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c88a4a'; ctx.beginPath(); ctx.ellipse(-w * 0.12, top - 0.005 * M, 0.06 * M, 0.03 * M, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    rr(ctx, -w / 2, top, w, h, 0.01 * M); fillOut(ctx, '#b98a58');
    ctx.fillStyle = '#a5784a'; ctx.fillRect(-w / 2, top, w, 0.035 * M); // přeložený okraj
    ctx.fillStyle = 'rgba(255,240,210,0.22)'; ctx.fillRect(-w * 0.42, top + 0.05 * M, w * 0.1, h * 0.75);
    ctx.fillStyle = '#7d1f24'; ctx.font = `${0.06 * M}px serif`; ctx.textAlign = 'center'; ctx.fillText('❄', 0, top + h * 0.62);
  }
  ctx.restore();
}
function box(ctx: Ctx, c: V, w: number, h: number, fill: string, ribbon: string | null, tape = false, tilt = 0) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(tilt);
  // horní plocha (lehký pohled shora) a čelo
  ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(-w / 2 + 0.05 * M, -h / 2 - 0.05 * M); ctx.lineTo(w / 2 + 0.05 * M, -h / 2 - 0.05 * M); ctx.lineTo(w / 2, -h / 2); ctx.closePath();
  fillOut(ctx, shadeHex(fill, 1.15));
  rr(ctx, -w / 2, -h / 2, w, h, 0.008 * M); fillOut(ctx, fill);
  if (ribbon) {
    ctx.fillStyle = ribbon; ctx.fillRect(-0.018 * M, -h / 2, 0.036 * M, h); ctx.fillRect(-w / 2, -0.018 * M, w, 0.036 * M);
    ctx.beginPath(); ctx.ellipse(-0.04 * M, -h / 2 - 0.03 * M, 0.045 * M, 0.025 * M, -0.5, 0, Math.PI * 2); ctx.ellipse(0.04 * M, -h / 2 - 0.03 * M, 0.045 * M, 0.025 * M, 0.5, 0, Math.PI * 2); ctx.fill();
  }
  if (tape) { ctx.fillStyle = 'rgba(200,180,120,0.8)'; ctx.fillRect(-w / 2, -0.02 * M, w, 0.04 * M); ctx.fillStyle = '#f4f1e8'; ctx.fillRect(w * 0.08, h * 0.08, w * 0.28, h * 0.22); ctx.fillStyle = '#555'; ctx.fillRect(w * 0.11, h * 0.13, w * 0.2, 0.008 * M); ctx.fillRect(w * 0.11, h * 0.18, w * 0.14, 0.008 * M); }
  ctx.restore();
}
function shadeHex(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
/** náruč polen: 5–6 štípaných polen napříč před hrudí (čela polen s letokruhy k divákovi při pohledu zboku) */
export function drawLogs(ctx: Ctx, c: V, fx: number, v: number) {
  const n = v ? 6 : 5, L = 0.42 * M, r = 0.055 * M;
  ctx.save(); ctx.translate(c.x, c.y);
  for (let i = 0; i < n; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2, k = i < 3 ? i : i < 5 ? i - 3 : 0, cnt = row === 0 ? 3 : row === 1 ? 2 : 1;
    const x = (k - (cnt - 1) / 2) * r * 1.9 * (0.35 + 0.65 * Math.abs(fx)), y = -row * r * 1.6;
    const len = L * (1 - Math.abs(fx)) * 0.9 + r * 2;
    // tělo polena (kůra) – při bočním pohledu vidět čelo, zepředu délka
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(r, len / 2), r, 0, 0, Math.PI * 2); fillOut(ctx, ['#6b4a32', '#7a5536', '#5e412c'][i % 3], 0.01 * M);
    if (Math.abs(fx) > 0.4) { ctx.beginPath(); ctx.arc(x + Math.sign(fx) * Math.max(0, len / 2 - r) , y, r * 0.82, 0, Math.PI * 2); fillOut(ctx, '#d9b07a', 0.008 * M); ctx.strokeStyle = 'rgba(120,80,40,0.5)'; ctx.beginPath(); ctx.arc(x + Math.sign(fx) * Math.max(0, len / 2 - r), y, r * 0.4, 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.restore();
}
const mid = (a: V, b: V, k = 0.5): V => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** batoh / brašna: tělo trupu (pánev → krk) a strana zad podle pohledu */
function backpack(ctx: Ctx, P: SkeletonPose, v: number, pass: 'back' | 'front', adj: number) {
  const view = P.view, back = view === 'back' || view === 'back3q', front = view === 'front' || view === 'front3q';
  const tv = { x: P.neck.x - P.hip.x, y: P.neck.y - P.hip.y }, tl = Math.hypot(tv.x, tv.y) || 1, nx = -tv.y / tl; // normála (dopředu v bočním pohledu)
  if (v === 0) {
    // batoh na zádech: zepředu za tělem (vykukuje), zezadu a z boku navrch
    const drawBody = (front && pass === 'back') || (!front && pass === 'front');
    const fl = Math.hypot(P.fwd?.x ?? 1, P.fwd?.y ?? 0) || 1, fxl = (P.fwd?.x ?? 1) / fl; void nx;
    const c = { x: mid(P.hip, P.neck, 0.62).x - fxl * (view === 'side' ? 0.15 : 0.11) * M, y: mid(P.hip, P.neck, 0.62).y };
    if (drawBody) {
      const w = (view === 'side' ? 0.17 : 0.3) * M, h = 0.4 * M;
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(Math.atan2(tv.y, tv.x) + Math.PI / 2);
      rr(ctx, -w / 2, -h / 2, w, h, 0.06 * M); fillOut(ctx, ['#3f5d78', '#7a3b32'][0]);
      rr(ctx, -w * 0.38, h * 0.02, w * 0.76, h * 0.36, 0.04 * M); fillOut(ctx, '#34506a'); // přední kapsa
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(-w * 0.4, -h * 0.42, w * 0.12, h * 0.5);
      ctx.restore();
    }
    if (pass === 'front' && !back) {
      // popruhy přes ramena (zepředu / z boku)
      ctx.strokeStyle = '#2d4257'; ctx.lineWidth = 0.035 * M; ctx.lineCap = 'round';
      const s0 = { x: P.neck.x - 0.06 * M, y: P.neck.y + 0.02 * M }, s1 = { x: P.neck.x + 0.06 * M, y: P.neck.y + 0.02 * M };
      ctx.beginPath();
      if (view === 'side') { ctx.moveTo(P.neck.x + 0.02 * M, P.neck.y + 0.03 * M); ctx.quadraticCurveTo(P.neck.x + 0.06 * M + adj * 0.02 * M, mid(P.hip, P.neck, 0.6).y, P.neck.x - 0.02 * M, mid(P.hip, P.neck, 0.35).y); }
      else if (view === 'front') { ctx.moveTo(s0.x, s0.y); ctx.lineTo(s0.x - 0.02 * M, mid(P.hip, P.neck, 0.35).y); ctx.moveTo(s1.x, s1.y); ctx.lineTo(s1.x + 0.02 * M, mid(P.hip, P.neck, 0.35).y); }
      else { const sx = P.neck.x + 0.07 * M; ctx.moveTo(sx, P.neck.y + 0.01 * M); ctx.quadraticCurveTo(sx + 0.05 * M, mid(P.hip, P.neck, 0.7).y, sx + 0.03 * M, mid(P.hip, P.neck, 0.38).y); }
      ctx.stroke();
    }
    return;
  }
  // brašna přes rameno: popruh šikmo přes trup, taška u boku (blízká strana)
  if (pass !== 'front') return;
  const hipSide = { x: P.hip.x + (view === 'side' ? -0.02 : 0.14) * M, y: P.hip.y + 0.02 * M };
  ctx.strokeStyle = '#5a3a28'; ctx.lineWidth = 0.028 * M; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(P.neck.x - 0.08 * M, P.neck.y + 0.03 * M); ctx.lineTo(hipSide.x, hipSide.y - 0.12 * M); ctx.stroke();
  rr(ctx, hipSide.x - 0.15 * M, hipSide.y - 0.12 * M, 0.3 * M, 0.22 * M, 0.03 * M); fillOut(ctx, '#7b5236');
  ctx.beginPath(); ctx.moveTo(hipSide.x - 0.15 * M, hipSide.y - 0.12 * M); ctx.lineTo(hipSide.x + 0.15 * M, hipSide.y - 0.12 * M); ctx.lineTo(hipSide.x + 0.14 * M, hipSide.y - 0.02 * M); ctx.lineTo(hipSide.x - 0.14 * M, hipSide.y - 0.02 * M); ctx.closePath(); fillOut(ctx, '#6a4430');
  ctx.fillStyle = '#c9a85c'; ctx.fillRect(hipSide.x - 0.015 * M, hipSide.y - 0.04 * M, 0.03 * M, 0.025 * M);
}

/**
 * Kreslení rekvizity. pass 'back' = před postavou (za tělem: vzdálená ruka, batoh zepředu),
 * 'front' = po postavě (blízká ruka, krabice před trupem, popruhy). `drawCup` = stávající kelímek.
 */
export function drawCarry(ctx: Ctx, P: SkeletonPose, c: CarryState, pass: 'back' | 'front', t: number, drawCup: (x: number, y: number, tilt: number) => void) {
  const far = P.arms[0], near = P.arms[1], sw = (c.sw ?? 0), tone = Math.abs(c.v * 7 + 3);
  const side = P.view === 'side', frontish = P.view === 'front' || P.view === 'front3q';
  // směr vpřed v obraze (lokálně): fx = vodorovná složka (znaménko = kam postava jde), fk = zkrácení
  const fl = Math.hypot(P.fwd?.x ?? 1, P.fwd?.y ?? 0) || 1, fx = (P.fwd?.x ?? 1) / fl, fk = Math.abs(fx);
  const chest = (k: number, ahead: number): V => ({ x: P.hip.x + (P.neck.x - P.hip.x) * k + fx * ahead * M, y: P.hip.y + (P.neck.y - P.hip.y) * k });
  ctx.save(); ctx.lineJoin = 'round';
  switch (c.k) {
    case 'shopping':
      if (c.v === 2 && pass === 'back') hangingBag(ctx, far.end, -sw * 0.8, 'paper', tone + 1);
      if (pass === 'front') hangingBag(ctx, near.end, sw, c.v === 1 ? 'paper' : 'cloth', tone);
      break;
    case 'coffee': if (pass === 'front') { const sipT = c.sip !== undefined ? t - c.sip : 99, up = sipT < 1.6 ? Math.sin(Math.PI * Math.min(1, sipT / 1.6)) : 0; drawCup(near.end.x, near.end.y + 4, -0.5 * up); } break;
    case 'backpack': backpack(ctx, P, c.v, pass, c.adj !== undefined && t - c.adj < 1.4 ? 1 : 0); break;
    case 'bakery': if (pass === 'front') {
      // papírový sáček v ohbí lokte (u boku mezi loktem a trupem), u varianty 1 vyčnívá bageta šikmo vpřed nahoru
      const p = mid(near.joint, chest(0.45, 0.05), 0.5), w = 0.13 * M, h = 0.24 * M;
      if (c.v === 1) { ctx.save(); ctx.translate(p.x, p.y - h * 0.3); ctx.scale(fx >= 0 ? 1 : -1, 1); ctx.rotate(0.5); rr(ctx, -0.024 * M, -0.38 * M, 0.048 * M, 0.42 * M, 0.024 * M); fillOut(ctx, '#d39a52'); ctx.strokeStyle = 'rgba(120,70,30,0.6)'; ctx.lineWidth = 0.006 * M; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-0.016 * M, (-0.33 + i * 0.08) * M); ctx.lineTo(0.016 * M, (-0.3 + i * 0.08) * M); ctx.stroke(); } ctx.restore(); }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(fx >= 0 ? 0.12 : -0.12);
      ctx.beginPath(); ctx.moveTo(-w / 2, -h * 0.5); ctx.lineTo(-w * 0.2, -h * 0.58); ctx.lineTo(w * 0.15, -h * 0.5); ctx.lineTo(w / 2, -h * 0.56); ctx.lineTo(w * 0.55, h * 0.45); ctx.lineTo(-w * 0.55, h * 0.45); ctx.closePath(); fillOut(ctx, '#e2c79b');
      ctx.fillStyle = 'rgba(255,250,235,0.35)'; ctx.fillRect(-w * 0.42, -h * 0.4, w * 0.18, h * 0.78);
      ctx.fillStyle = '#9b3b2c'; ctx.fillRect(-w * 0.5, -h * 0.05, w, 0.018 * M); // páska pekárny
      ctx.restore();
    } break;
    case 'gift':
      if (c.v === 0 && pass === 'front') box(ctx, mid(near.joint, near.end, 0.35), 0.22 * M, 0.16 * M, '#b3262f', '#e8c45a', false, -0.1);
      if (c.v === 1 && pass === 'front') box(ctx, chest(0.3, 0.17 + 0.05 * fk), (0.3 + 0.12 * (1 - fk)) * M, 0.3 * M, '#2f6b48', '#c8343b');
      break;
    case 'wood': if (pass === ((P.view === 'back' || P.view === 'back3q') ? 'back' : 'front')) drawLogs(ctx, chest(0.22, 0.2 + 0.05 * fk), fx, c.v); break; // zezadu je náruč za tělem
    case 'parcel': if (pass === 'front') box(ctx, chest(0.25, 0.18 + 0.05 * fk), (0.32 + 0.14 * (1 - fk)) * M, 0.3 * M, '#b88d5a', null, true); break;
    case 'flowers':
      if (c.v === 0 && pass === 'front') {
        // květináč s vánoční hvězdou u hrudi (dnem dolů, listy nahoře)
        const p = mid(far.end, near.end); ctx.save(); ctx.translate(p.x, p.y);
        ctx.beginPath(); ctx.moveTo(-0.08 * M, -0.02 * M); ctx.lineTo(0.08 * M, -0.02 * M); ctx.lineTo(0.06 * M, 0.12 * M); ctx.lineTo(-0.06 * M, 0.12 * M); ctx.closePath(); fillOut(ctx, '#b8643c');
        for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.42; ctx.save(); ctx.translate(0, -0.04 * M); ctx.rotate(a + Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, -0.09 * M, 0.035 * M, 0.08 * M, 0, 0, Math.PI * 2); fillOut(ctx, i % 2 ? '#c4202e' : '#a8141f', 0.006 * M); ctx.restore(); }
        ctx.fillStyle = '#f1d36a'; ctx.beginPath(); ctx.arc(0, -0.05 * M, 0.018 * M, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      if (c.v === 1 && pass === 'front') {
        // větvičky pod paží: svazek šikmo dozadu nahoru
        const p = near.end; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(side ? -2.5 : -2.0);
        ctx.strokeStyle = '#6b4a34'; ctx.lineWidth = 0.012 * M; ctx.lineCap = 'round';
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-0.12 * M, 0); ctx.lineTo(0.5 * M, (i - 2.5) * 0.025 * M); ctx.stroke(); }
        ctx.strokeStyle = '#3f6a45'; ctx.lineWidth = 0.008 * M;
        for (let i = 0; i < 22; i++) { const x = (0.08 + (i % 11) * 0.04) * M, y = ((i % 6) - 2.5) * 0.025 * M; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.04 * M, y + (i % 2 ? 0.035 : -0.035) * M); ctx.stroke(); }
        ctx.fillStyle = '#c42a2a'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc((0.2 + i * 0.07) * M, ((i % 2) - 0.5) * 0.04 * M, 0.012 * M, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      break;
    case 'skates': if (pass === 'front') {
      // brusle na tkaničkách pod dlaní: výkyv s krátkým zpožděním (sw), čepele dole
      ctx.save(); ctx.translate(near.end.x, near.end.y + 0.02 * M); ctx.rotate(sw * 1.6);
      ctx.strokeStyle = '#f2efe6'; ctx.lineWidth = 0.006 * M; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-0.05 * M, 0.14 * M); ctx.moveTo(0, 0); ctx.lineTo(0.05 * M, 0.15 * M); ctx.stroke();
      for (const [dx, dy, rot] of [[-0.06, 0.14, 0.15], [0.05, 0.16, -0.1]] as const) {
        ctx.save(); ctx.translate(dx * M, dy * M); ctx.rotate(rot);
        ctx.beginPath(); ctx.moveTo(-0.04 * M, 0); ctx.lineTo(0.03 * M, 0); ctx.lineTo(0.035 * M, 0.14 * M); ctx.lineTo(0.12 * M, 0.17 * M); ctx.lineTo(0.12 * M, 0.21 * M); ctx.lineTo(-0.045 * M, 0.21 * M); ctx.closePath(); fillOut(ctx, '#f5f2ec');
        ctx.strokeStyle = '#9aa0a8'; ctx.lineWidth = 0.012 * M; ctx.beginPath(); ctx.moveTo(-0.06 * M, 0.25 * M); ctx.lineTo(0.14 * M, 0.25 * M); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } break;
    case 'tree': if (pass === 'front') {
      // stromek v síťce vodorovně pod paží: kmínek vpřed, špička vzad (podle směru chůze), zepředu zkrácený
      const p = { x: near.end.x, y: near.end.y + 0.01 * M }, dir = fx >= 0 ? 1 : -1, Lk = 0.35 + 0.65 * fk;
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(dir * Lk, 1); ctx.rotate(-0.06);
      ctx.fillStyle = '#6a4630'; ctx.fillRect(0.12 * M, -0.02 * M, 0.2 * M, 0.04 * M); // kmínek vpřed
      ctx.beginPath(); ctx.moveTo(0.14 * M, -0.13 * M); ctx.quadraticCurveTo(-0.4 * M, -0.11 * M, -1.0 * M, 0); ctx.quadraticCurveTo(-0.4 * M, 0.11 * M, 0.14 * M, 0.13 * M); ctx.closePath(); fillOut(ctx, '#2f5a3c');
      ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(235,235,225,0.6)'; ctx.lineWidth = 0.005 * M; // síťka (jen uvnitř obrysu)
      for (let i = -14; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(i * 0.07 * M, -0.15 * M); ctx.lineTo((i - 3) * 0.07 * M, 0.15 * M); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i * 0.07 * M, 0.15 * M); ctx.lineTo((i - 3) * 0.07 * M, -0.15 * M); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = 'rgba(240,244,250,0.55)'; ctx.beginPath(); ctx.ellipse(-0.4 * M, -0.07 * M, 0.3 * M, 0.025 * M, -0.04, 0, Math.PI * 2); ctx.fill(); // sníh na větvích
      ctx.restore();
    } break;
    default: break;
  }
  ctx.restore();
}

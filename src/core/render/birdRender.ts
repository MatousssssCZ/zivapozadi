/**
 * Kreslení ptáků z dodaných vektorových modelů (grafika/ptaci → birdModels.ts). Model míří doprava,
 * plátno 160 × 120, chodidla kolem y = 89. Díly se transformují kolem svých úchytů (data-pivot):
 * hlava (natočení, holubí „kývání“ = posun hlavy vůči tělu), ocas (sklon, rozevření), složená křídla
 * (protažení), letky (mávání: úhel a šířka plochy se mění v cyklu, vzdálená letka za tělem), nohy
 * (střídavý krok, odraz a pérování při skoku, přitažení v letu). Otočka na zemi neprobíhá okamžitým
 * převrácením: šířka se přes tříčtvrteční (zúžený) tvar plynule převrátí. Měřítko: délka zobák–ocas
 * v kresbě = referenční délka druhu × px na metr v místě ptáka.
 */
import { BIRD_MODELS, type BirdModel, type ModelPart } from '../birds/birdModels';
import type { Camera } from '../scene/camera';
import { toScreen, Q } from '../scene/camera';
import { depthScaleAt } from '../scene/geometry';
import type { ProjectFile } from '../model/types';

type Ctx = CanvasRenderingContext2D;
export interface BirdPose {
  /** 0 = na zemi / na posedu, 1 = v letu */ flight: number;
  /** fáze záběru křídel 0–1 (vlastní fáze jedince) a síla záběru (0 = klouzání) */ flap: number; flapAmp: number;
  /** protažení / pootevření složeného křídla 0–1 */ wingOpen: number;
  headRot: number; headDx: number; headDy: number;
  tailRot: number; tailSpread: number;
  legs: 'stand' | 'walk' | 'hop' | 'tuck' | 'perch'; legPh: number;
  /** sklon těla (rad, + = zobák dolů) */ pitch: number; crouch: number; fluff: number;
  /** otevřený zobák (zpěv) 0–1 */ beak: number;
  /** natočení: +1 doprava, −1 doleva, mezi tím otáčení (tříčtvrteční zúžení) */ turn: number;
  /** semeno v zobáku */ seed?: boolean;
  /** náklad v zobáku: stéblo (stavba hnízda), hmyz (krmení), bobule */ load?: 'straw' | 'insect' | 'berry' | null;
  /** vyvedené mládě: menší, kratší ocas, načepýřené */ juv?: boolean;
  /** pohled v letu: 'back' = odlet od kamery (zadní tříčtvrteční silueta) */ view?: 'side' | 'back';
  /** náklon v zatáčce (rorýs; −1…1) – zkrácení vzdáleného křídla */ bank?: number;
  /** otočení těla kolem úchytu chodidel (sýkora sbírá zespodu větve; rad) */ hang?: number;
}
export const BASE_POSE: BirdPose = { flight: 0, flap: 0, flapAmp: 0, wingOpen: 0, headRot: 0, headDx: 0, headDy: 0, tailRot: 0, tailSpread: 0, legs: 'stand', legPh: 0, pitch: 0, crouch: 0, fluff: 0, beak: 0, turn: 1 };

const pathCache = new Map<string, Path2D>();
const P2 = (d: string) => { let p = pathCache.get(d); if (!p) { p = new Path2D(d); pathCache.set(d, p); } return p; };
const FEET_Y = 89;

function drawPart(ctx: Ctx, part: ModelPart, lw: number) {
  for (const q of part.paths) {
    const p = P2(q.d);
    if (q.fill && q.fill !== 'none') { ctx.fillStyle = q.fill; ctx.fill(p); }
    if (q.stroke) { ctx.strokeStyle = q.stroke; ctx.lineWidth = Math.max(q.sw, lw); ctx.lineCap = (q.lc as CanvasLineCap) ?? 'butt'; ctx.lineJoin = 'round'; ctx.stroke(p); }
  }
}
function around(ctx: Ctx, pv: [number, number] | null, fn: () => void) {
  ctx.save(); if (pv) ctx.translate(pv[0], pv[1]); fn(); if (pv) ctx.translate(-pv[0], -pv[1]);
}

/**
 * Nakreslí ptáka: (x, y) = bod mezi chodidly v obraze (na zemi / na posedu; v letu těžiště pod tělem),
 * ppm = px na metr v místě ptáka, lenCm = referenční délka druhu.
 */
export function drawBird(ctx: Ctx, modelKey: string, x: number, y: number, ppm: number, lenCm: number, P: BirdPose, alpha = 1) {
  const m: BirdModel | undefined = BIRD_MODELS[modelKey]; if (!m) return;
  const [bx0, , bx1] = m.bbox, s = (ppm * lenCm / 100) / (bx1 - bx0), cx = (bx0 + bx1) / 2, cy = 62;
  const swift = modelKey.startsWith('swift'), flying = P.flight > 0.5 || swift;
  const tiny = s * (bx1 - bx0) < 9; // ve velké dálce jen tělo a dvě plochy křídel
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  // otočka: šířka se plynule zúží a převrátí (nikdy nulová – tříčtvrteční tvar)
  const sx = Math.sign(P.turn || 1) * Math.max(0.45, Math.abs(P.turn));
  if (P.hang) ctx.rotate(P.hang * Math.sign(P.turn || 1));
  const sj = P.juv ? 0.84 : 1;
  ctx.scale(s * sx * sj, s * sj);
  if (P.view === 'back' && flying && !swift) { drawBack(ctx, m, P, cx, cy, 1 / Math.max(0.1, s)); ctx.restore(); return; }
  ctx.translate(-cx, -(swift ? cy : FEET_Y));
  // přikrčení: tělo níž, nohy kratší (kořeny nohou u spodního obrysu těla)
  const dropY = P.crouch * 7;
  const lw = 1 / Math.max(0.1, s) * 0.6; // obrys min. ~0,6 px
  // sklon celého těla kolem těžiště
  ctx.translate(cx, cy); ctx.rotate(P.pitch); ctx.translate(-cx, -cy);
  // letka míří v kresbě nahoru a dozadu: +0,6 rad = horní poloha, −1,35 rad = dolní (pod tělem); klouzání ≈ vodorovně
  const flapA = (ph: number) => P.flapAmp * (-0.37 + 0.98 * Math.cos(ph * Math.PI * 2)) + (1 - P.flapAmp) * -0.75;
  for (const part of m.parts) {
    const id = part.id;
    if (id.startsWith('leg')) {
      if (swift || tiny) continue;
      const far = id === 'leg_far', ph = P.legPh + (far ? 0.5 : 0);
      around(ctx, part.pivot, () => {
        if (P.legs === 'tuck' || flying) { ctx.rotate(1.25); ctx.scale(0.75, 0.6); }
        else if (P.legs === 'walk') ctx.rotate(0.38 * Math.sin(ph * Math.PI * 2));
        else if (P.legs === 'hop') { const k = Math.sin(P.legPh * Math.PI); ctx.rotate(-0.25 * k); ctx.scale(1, 1 - 0.35 * k); }
        else if (P.legs === 'perch') { ctx.rotate(0.15); ctx.scale(1, 0.8); }
        ctx.translate(0, dropY * 0.5); ctx.scale(1, 1 - P.crouch * 0.4);
      });
      ctx.translate(part.pivot![0], part.pivot![1]); ctx.translate(-part.pivot![0], -part.pivot![1]);
      drawPart(ctx, part, lw); ctx.restore(); continue;
    }
    if (part.hidden && !(flying && id.startsWith('flight'))) continue;
    if (flying && !swift && id.startsWith('wing')) continue;
    if (!flying && id.startsWith('flight')) continue;
    ctx.save(); ctx.translate(0, dropY);
    if (id === 'head') around(ctx, part.pivot, () => { ctx.translate(P.headDx, P.headDy); ctx.rotate(P.headRot); });
    else if (id === 'tail') {
      // rozevřený ocas (brzdění, přistání, námluvy): dva pootočené vějíře pod hlavním tvarem
      if (P.tailSpread > 0.06 && part.pivot) for (const sgn of [-1, 1]) { ctx.save(); around(ctx, part.pivot, () => { ctx.rotate(P.tailRot + sgn * 0.2 * P.tailSpread); if (P.juv) ctx.scale(0.6, 1); }); ctx.globalAlpha *= 0.92; drawPart(ctx, part, lw); ctx.restore(); ctx.restore(); }
      around(ctx, part.pivot, () => { ctx.rotate(P.tailRot); ctx.scale(P.juv ? 0.6 : 1, 1 + 0.35 * P.tailSpread); });
    }
    else if (id === 'body' || id === 'body_extra') { ctx.translate(cx, cy); ctx.scale(1 + 0.06 * P.fluff, 1 + 0.1 * P.fluff); ctx.translate(-cx, -cy); }
    else if (id.startsWith('flight') || (swift && id.startsWith('wing'))) {
      const far = id.endsWith('far'), ph = P.flap + (far ? 0.04 : 0), a = flapA(ph);
      around(ctx, part.pivot, () => {
        if (swift) { ctx.rotate(far ? -a * 0.6 : a * 0.6); ctx.scale(far ? 1 - 0.5 * Math.abs(P.bank ?? 0) : 1, (0.75 + 0.25 * Math.abs(Math.cos(ph * Math.PI * 2))) * (far ? 1 - 0.35 * Math.max(0, P.bank ?? 0) : 1)); }
        else { ctx.rotate(a * (far ? 0.88 : 1)); ctx.scale(1, 0.7 + 0.3 * (0.5 - 0.5 * Math.cos(ph * Math.PI * 2))); } // ve spodním záběru rozvinutá plocha, při návratu přitažená
      });
    } else if (id.startsWith('wing')) around(ctx, part.pivot, () => { ctx.rotate(-0.5 * P.wingOpen + 0.04 * P.fluff); });
    drawPart(ctx, part, lw);
    if (id === 'head' && P.beak > 0.02) { ctx.fillStyle = '#2a2224'; ctx.beginPath(); ctx.moveTo(116, 46); ctx.lineTo(127, 47 + 4 * P.beak); ctx.lineTo(116, 49 + 2 * P.beak); ctx.closePath(); ctx.fill(); }
    if (id === 'head' && P.load === 'straw') { ctx.strokeStyle = '#c8ae6a'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(119, 47); ctx.quadraticCurveTo(128, 44, 140, 49); ctx.moveTo(122, 46.5); ctx.lineTo(113, 52); ctx.stroke(); }
    if (id === 'head' && P.load === 'insect') { ctx.fillStyle = '#4c5a2c'; ctx.beginPath(); ctx.ellipse(130, 47, 4.5, 1.8, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#7c8f3e'; ctx.beginPath(); ctx.ellipse(132, 46.4, 2, 0.9, 0.15, 0, Math.PI * 2); ctx.fill(); }
    if (id === 'head' && P.load === 'berry') { ctx.fillStyle = '#b3242c'; ctx.beginPath(); ctx.arc(130, 47.5, 3, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(129, 46.5, 0.9, 0, Math.PI * 2); ctx.fill(); }
    if (id === 'head' && P.seed) { ctx.fillStyle = '#3b3430'; ctx.beginPath(); ctx.ellipse(129, 46.5, 3.2, 1.8, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#e8e0cc'; ctx.fillRect(127.5, 46, 3, 0.6); }
    ctx.restore();
    if (id === 'head' && part.pivot) ctx.restore(); // around()
    else if ((id === 'tail' || id.startsWith('wing') || id.startsWith('flight')) && part.pivot) ctx.restore();
  }
  ctx.restore();
}

/**
 * Zadní tříčtvrteční silueta pro odlet od kamery: trup zezadu, rozevřený ocas k divákovi, hlava
 * překrytá trupem (zobák nevidět), oba kořeny křídel nad zády se střídavě zvedají a klesají.
 * Barvy z dílů modelu (trup, křídla, hlava). Souřadnice jsou jednotky modelu kolem (0, 0).
 */
function drawBack(ctx: Ctx, m: BirdModel, P: BirdPose, cx: number, cy: number, lw: number) {
  const col = (id: string, def: string) => m.parts.find((q) => q.id === id)?.paths[0]?.fill ?? def;
  const body = col('body', '#888'), wing = col('flight_near', col('wing_near', '#666')), wingF = col('flight_far', wing), head = col('head', '#555'), tail = col('tail', '#555');
  void cx; void cy;
  const a = P.flapAmp * Math.cos(P.flap * Math.PI * 2) * 0.9 - (1 - P.flapAmp) * 0.15; // + = křídla nahoře
  ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(30,30,35,0.35)'; ctx.lineWidth = lw * 0.8;
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 8, -6); ctx.rotate(-s * (0.25 + a));
    ctx.fillStyle = s < 0 ? wingF : wing; ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(s * 26, -16, s * 50, -6); ctx.lineTo(s * 46, 2); ctx.quadraticCurveTo(s * 24, 4, 0, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = tail; ctx.beginPath(); ctx.moveTo(-5, 12); ctx.lineTo(-14, 34); ctx.quadraticCurveTo(0, 38, 14, 34); ctx.lineTo(5, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, 12, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = head; ctx.beginPath(); ctx.ellipse(0, -15, 8, 7, 0, Math.PI, Math.PI * 2); ctx.fill();
}

/** Krmítko: vrstvy back / food (zásoba ořezem shora) / front / snow; (x, y) = úchyt (pivot) v obraze. */
export function drawFeeder(ctx: Ctx, type: string, x: number, y: number, unitsPerPx: number, fill: number, snow: boolean, swing: number, layer: 'back' | 'front', pivot: [number, number]) {
  const m = BIRD_MODELS['feeder_' + type]; if (!m) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(swing); ctx.scale(1 / unitsPerPx, 1 / unitsPerPx); ctx.translate(-pivot[0], -pivot[1]);
  for (const part of m.parts) {
    if (layer === 'back' && part.id !== 'back' && part.id !== 'food') continue;
    if (layer === 'front' && part.id !== 'front' && part.id !== 'snow') continue;
    if (part.id === 'snow' && !snow) continue;
    if (part.id === 'food') {
      if (fill <= 0.01) continue;
      // zásoba: ořez vrstvy od horního okraje (tubus), u košíku zmenšená koule, u domku řidší zrní
      ctx.save();
      if (type === 'tubus') { const top = 46 + (104 - 46) * (1 - fill); ctx.beginPath(); ctx.rect(0, top, 160, 160); ctx.clip(); }
      else if (type === 'domek') { ctx.globalAlpha *= Math.min(1, 0.25 + fill); }
      drawPart(ctx, type === 'kosik' && fill < 0.5 ? { ...part, paths: part.paths.slice(1) } : part, 1);
      ctx.restore(); continue;
    }
    drawPart(ctx, part, 1);
  }
  ctx.restore();
}

/** louže: mělká voda (lesk, odraz oblohy) nebo zamrzlá (světlý led s prasklinami); kruh ve světě promítnutý kamerou */
export function drawPuddle(ctx: Ctx, cam: Camera, W: { X: number; Z: number }, r: number, frozen: boolean, t: number) {
  const pts = Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2, rr = r * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5)); return toScreen(cam, { X: W.X + Math.cos(a) * rr * 1.25, Z: W.Z + Math.sin(a) * rr }); });
  ctx.save(); ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath();
  const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 });
  if (frozen) {
    ctx.fillStyle = 'rgba(214,228,240,0.85)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.clip(); ctx.strokeStyle = 'rgba(150,170,190,0.6)'; ctx.lineWidth = 0.8; const w = Math.abs(pts[0].x - pts[10].x);
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(c.x - w * 0.4 + i * w * 0.2, c.y - 4); ctx.lineTo(c.x - w * 0.3 + i * w * 0.22, c.y + 3); ctx.stroke(); }
  } else {
    const w = Math.abs(pts[0].x - pts[10].x), g = ctx.createLinearGradient(c.x - w / 2, c.y, c.x + w / 2, c.y);
    g.addColorStop(0, 'rgba(70,90,120,0.75)'); g.addColorStop(0.5, 'rgba(120,145,180,0.75)'); g.addColorStop(1, 'rgba(70,90,120,0.75)');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(60,55,60,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.clip(); ctx.strokeStyle = 'rgba(230,240,255,0.5)'; ctx.lineWidth = 1; const o = (t * 4) % 6;
    ctx.beginPath(); ctx.moveTo(c.x - w * 0.25 + o, c.y - 1); ctx.lineTo(c.x + w * 0.05 + o, c.y - 1); ctx.stroke(); // odlesk
  }
  ctx.restore();
}
/** list na zemi (u právě odhozeného oblouk vzduchem 0,3 s) */
export function drawLeaf(ctx: Ctx, cam: Camera, p: ProjectFile, L: { X: number; Z: number; rot: number; t0?: number; fX?: number; fZ?: number }, t: number) {
  let X = L.X, Z = L.Z, H = 0, rot = L.rot;
  if (L.t0 !== undefined && L.fX !== undefined && t < L.t0 + 0.32) { const u = Math.max(0, (t - L.t0) / 0.32); X = L.fX + (L.X - L.fX) * u; Z = L.fZ! + (L.Z - L.fZ!) * u; H = 0.1 * Math.sin(Math.PI * u); rot = L.rot - 1.6 * (1 - u); }
  const g = toScreen(cam, { X, Z }), k = depthScaleAt(p.scene.depth, g.y) / Q, y = g.y - H * k, s = 0.035 * k;
  ctx.save(); ctx.translate(g.x, y); ctx.rotate(rot); ctx.scale(1, 0.55);
  ctx.fillStyle = ['#b5652a', '#c98b32', '#8f4a26'][Math.abs(Math.round(L.rot * 3)) % 3]; ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s * 0.7, s, 0); ctx.quadraticCurveTo(0, s * 0.7, -s, 0); ctx.fill();
  ctx.strokeStyle = 'rgba(80,40,20,0.6)'; ctx.lineWidth = Math.max(0.5, s * 0.08); ctx.beginPath(); ctx.moveTo(-s * 1.2, 0); ctx.lineTo(s, 0); ctx.stroke();
  ctx.restore();
}
/** bobule na keři: shluk kolem posedu (konkrétní utržené plody chybí) */
export function drawBerries(ctx: Ctx, q: { x: number; y: number; id: string }, n: number, ppm: number) {
  const r = Math.max(1.1, 0.011 * ppm);
  let h = 0; for (let i = 0; i < q.id.length; i++) h = (h * 31 + q.id.charCodeAt(i)) >>> 0;
  for (let i = 0; i < n; i++) {
    const a = ((h >> (i * 3)) % 628) / 100 + i * 1.7, d = (0.02 + 0.03 * ((i * 7 + h) % 5) / 5) * ppm;
    const x = q.x + Math.cos(a) * d + (i % 2 ? 0.04 : -0.04) * ppm, y = q.y + 0.02 * ppm + Math.abs(Math.sin(a)) * d * 0.6;
    ctx.fillStyle = '#a8202a'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,220,0.55)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.35, 0, Math.PI * 2); ctx.fill();
  }
}
/** hnízdní místo: budka (dřevo, otvor, stříška), dutina / škvíra / otvor pod střechou (tmavý otvor); keř a římsa bez značky */
export function drawNestSite(ctx: Ctx, n: { x: number; y: number; kind: string }, ppm: number) {
  ctx.save();
  if (n.kind === 'box') {
    const w = 0.16 * ppm, hh = 0.24 * ppm, x = n.x, y = n.y + 0.03 * ppm; // otvor (bod hnízda) v horní třetině přední stěny
    ctx.fillStyle = '#7a5a3c'; ctx.fillRect(x - w / 2, y - hh * 0.3, w, hh);
    ctx.fillStyle = '#5c4129'; ctx.beginPath(); ctx.moveTo(x - w * 0.65, y - hh * 0.28); ctx.lineTo(x, y - hh * 0.5); ctx.lineTo(x + w * 0.65, y - hh * 0.28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1e1612'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, 0.017 * ppm), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(40,25,15,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(x - w / 2, y - hh * 0.3, w, hh);
  } else if (n.kind === 'cavity' || n.kind === 'crevice' || n.kind === 'roofhole') {
    ctx.fillStyle = 'rgba(25,18,20,0.85)'; ctx.beginPath();
    if (n.kind === 'crevice') ctx.ellipse(n.x, n.y + 0.01 * ppm, 0.03 * ppm, 0.012 * ppm, 0, 0, Math.PI * 2);
    else ctx.ellipse(n.x, n.y + 0.01 * ppm, Math.max(1.5, 0.022 * ppm), Math.max(1.2, 0.018 * ppm), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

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
  ctx.scale(s * sx, s);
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
    else if (id === 'tail') around(ctx, part.pivot, () => { ctx.rotate(P.tailRot); ctx.scale(1, 1 + 0.6 * P.tailSpread); });
    else if (id === 'body' || id === 'body_extra') { ctx.translate(cx, cy); ctx.scale(1 + 0.06 * P.fluff, 1 + 0.1 * P.fluff); ctx.translate(-cx, -cy); }
    else if (id.startsWith('flight') || (swift && id.startsWith('wing'))) {
      const far = id.endsWith('far'), ph = P.flap + (far ? 0.04 : 0), a = flapA(ph);
      around(ctx, part.pivot, () => {
        if (swift) { ctx.rotate(far ? -a * 0.6 : a * 0.6); ctx.scale(1, 0.75 + 0.25 * Math.abs(Math.cos(ph * Math.PI * 2))); }
        else { ctx.rotate(a * (far ? 0.88 : 1)); ctx.scale(1, 0.7 + 0.3 * (0.5 - 0.5 * Math.cos(ph * Math.PI * 2))); } // ve spodním záběru rozvinutá plocha, při návratu přitažená
      });
    } else if (id.startsWith('wing')) around(ctx, part.pivot, () => { ctx.rotate(-0.5 * P.wingOpen + 0.04 * P.fluff); });
    drawPart(ctx, part, lw);
    if (id === 'head' && P.beak > 0.02) { ctx.fillStyle = '#2a2224'; ctx.beginPath(); ctx.moveTo(116, 46); ctx.lineTo(127, 47 + 4 * P.beak); ctx.lineTo(116, 49 + 2 * P.beak); ctx.closePath(); ctx.fill(); }
    if (id === 'head' && P.seed) { ctx.fillStyle = '#3b3430'; ctx.beginPath(); ctx.ellipse(129, 46.5, 3.2, 1.8, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#e8e0cc'; ctx.fillRect(127.5, 46, 3, 0.6); }
    ctx.restore();
    if (id === 'head' && part.pivot) ctx.restore(); // around()
    else if ((id === 'tail' || id.startsWith('wing') || id.startsWith('flight')) && part.pivot) ctx.restore();
  }
  ctx.restore();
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

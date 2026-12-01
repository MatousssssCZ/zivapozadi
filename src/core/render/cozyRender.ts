/**
 * Kreslení útulnosti (cozy.ts): okna (zhasínání a rozsvěcení, svíčka, televize, rozmazané siluety za
 * záclonou – jen na skle podle masky teplých pixelů pozadí), teplá záře pod okny a výlohami na zemi,
 * stmívání (modrá hodina) s teplým zesílením oken, nerozsvícené lampy a světýlka na vánočním stromku.
 */
import type { ProjectFile, SceneObject, AssetEntry } from '../model/types';
import { cozyIntensity, duskAt, windowState, type CozyWindow } from '../cozy/cozy';
import { getCanvasFactory } from './rigRenderer';
import { hashNoise } from '../math/rng';
import { drawAnimal } from './animalRenderer';
import { depthScaleAt } from '../scene/geometry';
import { Q } from '../scene/camera';
import type { AnimalState } from '../sim/animals';

type Ctx = CanvasRenderingContext2D;
type Img = CanvasImageSource & { width: number; height: number };
type Cv = { width: number; height: number; getContext(k: '2d'): unknown };
const K = 2; // převzorkování masek (ostřejší při zoomu / exportu)

const maskCache = new Map<string, Cv | null>();
/** maska skla okna: alfa = „teplé svítící sklo“ v pozadí (kámen rámu zůstává mimo) */
function glassMask(bg: Img, p: ProjectFile, w: CozyWindow): Cv | null {
  const key = `${p.scene.backgroundAssetId}|${w.x},${w.y},${w.w},${w.h}`;
  if (maskCache.has(key)) return maskCache.get(key)!;
  const f = getCanvasFactory(); if (!f) return null;
  const sx = bg.width / p.scene.width, sy = bg.height / p.scene.height, W = Math.max(2, Math.round(w.w * K)), H = Math.max(2, Math.round(w.h * K));
  const c = f(W, H) as unknown as Cv, cx = c.getContext('2d') as Ctx;
  cx.drawImage(bg, w.x * sx, w.y * sy, w.w * sx, w.h * sy, 0, 0, W, H);
  const id = cx.getImageData(0, 0, W, H), d = id.data, cl = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  for (let i = 0; i < d.length; i += 4) {
    const R = d[i], G = d[i + 1], B = d[i + 2];
    const a = cl((R - B - 70) / 50) * cl((G - 120) / 40) * cl((165 - B) / 40) * cl((R - 175) / 40);
    d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(255 * a);
  }
  cx.putImageData(id, 0, 0);
  maskCache.set(key, c); return c;
}
/** maska tabule: světlé pixely okna (sklo i záclona), bez tmavých příček, rámu a květin na parapetu */
function paneMask(bg: Img, p: ProjectFile, w: CozyWindow): Cv | null {
  const key = `pane|${p.scene.backgroundAssetId}|${w.x},${w.y},${w.w},${w.h}`;
  if (maskCache.has(key)) return maskCache.get(key)!;
  const f = getCanvasFactory(); if (!f) return null;
  const sx = bg.width / p.scene.width, sy = bg.height / p.scene.height, W = Math.max(2, Math.round(w.w * K)), H = Math.max(2, Math.round(w.h * K));
  const c = f(W, H) as unknown as Cv, cx = c.getContext('2d') as Ctx;
  cx.drawImage(bg, w.x * sx, w.y * sy, w.w * sx, w.h * sy, 0, 0, W, H);
  const id = cx.getImageData(0, 0, W, H), d = id.data, cl = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  for (let i = 0; i < d.length; i += 4) {
    const R = d[i], G = d[i + 1], B = d[i + 2], L = 0.3 * R + 0.55 * G + 0.15 * B, green = G > R + 6 && G > B; // zeleň truhlíku zakryje kočku
    const a = green ? 0 : cl((L - 120) / 40);
    d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(255 * a);
  }
  cx.putImageData(id, 0, 0);
  maskCache.set(key, c); return c;
}
/** pomocná plátna podle velikosti (vlastní pro každou velikost okna – kresba nezávisí na tom, co se kreslilo předtím) */
const scratchBy = new Map<string, Cv>();
function scratch(W: number, H: number): { c: Cv; x: Ctx } | null {
  const f = getCanvasFactory(); if (!f) return null;
  let c = scratchBy.get(`${W}x${H}`); if (!c) { c = f(W, H) as unknown as Cv; scratchBy.set(`${W}x${H}`, c); }
  const x = c.getContext('2d') as Ctx; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.filter = 'none'; x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetX = 0; x.clearRect(0, 0, W, H); x.restore();
  return { c, x };
}
/** nakreslí obsah `paint` do pomocného plátna, ořízne maskou skla a složí do scény daným režimem */
function onGlass(ctx: Ctx, mask: Cv, w: CozyWindow, op: GlobalCompositeOperation, paint: (x: Ctx, W: number, H: number) => void, wholePane = false) {
  const W = mask.width, H = mask.height, s = scratch(W, H); if (!s) return;
  s.x.save(); paint(s.x, W, H); s.x.filter = 'none'; s.x.globalCompositeOperation = 'destination-in';
  // celá tabule (záclona i sklo, bez okraje rámu) – pro stín postavy za záclonou; jinak jen svítící sklo
  if (wholePane) { const ix = W * 0.08, iy = H * 0.05; s.x.fillStyle = '#fff'; s.x.fillRect(ix, iy, W - 2 * ix, H - 2 * iy); } else s.x.drawImage(mask as unknown as CanvasImageSource, 0, 0);
  s.x.restore();
  ctx.save(); ctx.globalCompositeOperation = op; ctx.drawImage(s.c as unknown as CanvasImageSource, 0, 0, W, H, w.x, w.y, w.w, w.h); ctx.restore();
}

/** okna: zhasnutí, svíčka, televize, silueta; v teplé záři při stmívání */
export function drawCozyWindows(ctx: Ctx, p: ProjectFile, bg: Img | null, t: number, reduced: boolean) {
  const c = p.cozy, I = cozyIntensity(c); if (!c || !I || !bg) return;
  for (const w of c.windows) {
    const st = windowState(c, p.seed, w, t), mask = glassMask(bg, p, w); if (!mask) continue;
    if (st.lit < 0.995) onGlass(ctx, mask, w, 'source-over', (x, W, H) => { x.fillStyle = `rgba(36,40,68,${(0.92 * (1 - st.lit)).toFixed(3)})`; x.fillRect(0, 0, W, H); });
    if (st.lit < 0.05) continue;
    if (!reduced && st.fx === 'candle') onGlass(ctx, mask, w, 'lighter', (x, W, H) => { const g = x.createRadialGradient(W * 0.5, H * 0.8, 0, W * 0.5, H * 0.8, Math.max(W, H)); g.addColorStop(0, `rgba(255,170,80,${(0.28 * I * st.fxV * st.lit).toFixed(3)})`); g.addColorStop(1, 'rgba(255,150,60,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); });
    if (!reduced && st.fx === 'tv') onGlass(ctx, mask, w, 'source-over', (x, W, H) => { x.fillStyle = `rgba(120,165,230,${(0.32 * I * st.fxV * st.lit).toFixed(3)})`; x.fillRect(0, 0, W, H); });
    if (st.sil && st.sil.a > 0.01) {
      const sl = st.sil;
      onGlass(ctx, mask, w, 'source-over', (x, W, H) => {
        // rozmazaná postava za záclonou: hlava a ramena, tmavě teplá, měkké okraje
        // rozostření přes stín tvaru posunutého mimo plátno (bez filtru – výsledek nezávisí na historii plátna)
        const off = W * 4 + H * 4;
        x.shadowColor = `rgba(70,40,30,${Math.min(0.7, 1.05 * I * sl.a).toFixed(3)})`; x.shadowBlur = Math.max(2, H * 0.09); x.shadowOffsetX = off; x.fillStyle = '#000';
        const cx = W * sl.x - off, top = H * (1 - sl.tall), hr = H * 0.13;
        x.beginPath(); x.ellipse(cx, top + hr, hr * 0.85, hr, 0, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.moveTo(cx - H * 0.3, H * 1.05); x.quadraticCurveTo(cx - H * 0.28, top + hr * 2.1, cx, top + hr * 2.0); x.quadraticCurveTo(cx + H * 0.28, top + hr * 2.1, cx + H * 0.3, H * 1.05); x.closePath(); x.fill();
        x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetX = 0;
      }, true);
    }
  }
}

/** po stmívání: svítící okna se znovu prosadí teplem (čím tmavší večer, tím víc září) */
export function drawDuskWindows(ctx: Ctx, p: ProjectFile, bg: Img | null, t: number) {
  const c = p.cozy, I = cozyIntensity(c), dusk = duskAt(c, t); if (!c || !I || !bg || dusk < 0.01) return;
  for (const w of c.windows) {
    const st = windowState(c, p.seed, w, t), mask = glassMask(bg, p, w); if (!mask || st.lit < 0.05) continue;
    onGlass(ctx, mask, w, 'lighter', (x, W, H) => { x.fillStyle = `rgba(255,185,105,${(0.5 * dusk * I * st.lit).toFixed(3)})`; x.fillRect(0, 0, W, H); });
  }
}

/** teplá záře z oken přízemí a výloh na zemi u fasády (měkká elipsa, přičítání světla) */
export function drawCozyGround(ctx: Ctx, p: ProjectFile, t: number) {
  const c = p.cozy, I = cozyIntensity(c); if (!c || !I || c.groundY === undefined) return;
  const gy = c.groundY, dusk = duskAt(c, t);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const w of c.windows) {
    const bottom = w.y + w.h; if (gy - bottom > (w.kind === 'shop' ? 160 : 110)) continue; // jen přízemí
    const st = windowState(c, p.seed, w, t); if (st.lit < 0.05) continue;
    const cx = w.x + w.w / 2, rx = w.w * (w.kind === 'shop' ? 1.0 : 1.3), ry = Math.max(10, w.w * (w.kind === 'shop' ? 0.35 : 0.28)), y = gy + ry * 0.55;
    const a = (w.kind === 'shop' ? 0.26 : 0.16) * I * st.lit * (1 + 0.6 * dusk) * (st.fx === 'candle' ? 0.9 + 0.2 * st.fxV : 1);
    const g = ctx.createRadialGradient(cx, y, 0, cx, y, rx);
    g.addColorStop(0, `rgba(255,190,110,${a.toFixed(3)})`); g.addColorStop(0.5, `rgba(255,170,90,${(a * 0.45).toFixed(3)})`); g.addColorStop(1, 'rgba(255,160,80,0)');
    ctx.save(); ctx.translate(cx, y); ctx.scale(1, ry / rx); ctx.translate(-cx, -y); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, y, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

/** stmívání: studený modrý závoj přes scénu (pod světly, která se pak přičtou zvlášť) */
export function drawDusk(ctx: Ctx, p: ProjectFile, t: number) {
  const mo = p.cozy && p.cozy.enabled !== false ? p.cozy.morning ?? 0 : 0;
  if (mo > 0.005) {
    // ranní světlo: chladně světlý závoj (obloha a horní část nejvíc), mírné vybělení barev
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const g = ctx.createLinearGradient(0, 0, 0, p.scene.height);
    g.addColorStop(0, `rgba(196,206,222,${(0.55 * mo).toFixed(3)})`); g.addColorStop(0.5, `rgba(186,192,204,${(0.3 * mo).toFixed(3)})`); g.addColorStop(1, `rgba(176,180,190,${(0.18 * mo).toFixed(3)})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, p.scene.width, p.scene.height);
    ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(128,128,128,${(0.22 * mo).toFixed(3)})`; ctx.fillRect(0, 0, p.scene.width, p.scene.height);
    ctx.restore();
  }
  const d = duskAt(p.cozy, t) * cozyIntensity(p.cozy) / 0.6; if (d < 0.005) return;
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createLinearGradient(0, 0, 0, p.scene.height);
  const k = Math.min(1, d);
  g.addColorStop(0, `rgba(${Math.round(255 - 120 * k)},${Math.round(255 - 95 * k)},${Math.round(255 - 35 * k)},1)`);
  g.addColorStop(1, `rgba(${Math.round(255 - 80 * k)},${Math.round(255 - 70 * k)},${Math.round(255 - 30 * k)},1)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, p.scene.width, p.scene.height); ctx.restore();
}

const PAL = ['#fff1c8', '#fff1c8', '#fff1c8', '#ffe6a8', '#ffc46b', '#ff6b55', '#ffd84a', '#fff1c8', '#ffb35c', '#b9d6ff'];
/**
 * Světýlka na vánočním stromku: každé světýlko svítí stále (teplé jádro a záře), jemně dýchá ve vlastní
 * fázi, shora dolů přebíhá pomalá světelná vlna, občas se jednotlivé zatřpytí. Kolem stromu měkká
 * záře a teplý odlesk na zemi u paty.
 */
export function drawTreeLights(ctx: Ctx, o: SceneObject, a: AssetEntry, r: { x: number; y: number; w: number; h: number }, t: number, intensity: number, reduced: boolean) {
  const pts = a.sparkle ?? []; if (!pts.length) return;
  const I = Math.max(0.25, intensity);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // záře kolem stromu a na zemi
  const cx = r.x + r.w / 2, cy = r.y + r.h * 0.58, br = 0.85 + 0.15 * Math.sin(t * 0.7);
  let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r.w * 0.75);
  g.addColorStop(0, `rgba(255,200,120,${(0.17 * I * br).toFixed(3)})`); g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - r.w, cy - r.w, r.w * 2, r.w * 2);
  ctx.save(); ctx.translate(cx, o.y); ctx.scale(1, 0.22); g = ctx.createRadialGradient(0, 0, 0, 0, 0, r.w * 0.7);
  g.addColorStop(0, `rgba(255,200,120,${(0.2 * I).toFixed(3)})`); g.addColorStop(1, 'rgba(255,190,110,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r.w * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  const R = Math.max(1.4, r.w * 0.0075);
  pts.forEach(([u, v], i) => {
    const col = PAL[Math.floor(hashNoise(11, i, 3) * PAL.length)], ph = hashNoise(11, i, 4) * 6.283, w = 0.4 + hashNoise(11, i, 5) * 0.6;
    const breath = reduced ? 0.85 : 0.72 + 0.18 * Math.sin(t * w + ph);
    const wave = reduced ? 0 : 0.28 * Math.max(0, Math.sin(2 * Math.PI * (0.16 * t - v * 1.3)));
    const s0 = Math.sin(t * w * 1.7 + ph) * 0.5 + Math.sin(t * w * 0.37 + ph * 1.7) * 0.5, tw = reduced ? 0 : Math.pow(Math.max(0, s0), 8) * 0.6;
    const b = Math.min(1.4, (breath + wave + tw) * I * 1.25);
    const x = r.x + (o.flipX ? 1 - u : u) * r.w, y = r.y + v * r.h;
    const gg = ctx.createRadialGradient(x, y, 0, x, y, R * 4.5);
    gg.addColorStop(0, hexA(col, Math.min(1, 0.7 * b))); gg.addColorStop(0.3, hexA(col, 0.28 * b)); gg.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, R * 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hexA(col, Math.min(1, 0.9 * b)); ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}
function hexA(hex: string, a: number) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, a).toFixed(3)})`; }

/** nerozsvícená lucerna: studené tmavé sklo přes malovanou záři (míra 1 − on) */
export function drawUnlitLamp(ctx: Ctx, x: number, y: number, rad: number, off: number) {
  if (off < 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, `rgba(58,64,92,${(0.85 * off).toFixed(3)})`); g.addColorStop(0.7, `rgba(58,64,92,${(0.6 * off).toFixed(3)})`); g.addColorStop(1, 'rgba(58,64,92,0)');
  ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

/**
 * Kočka za oknem: sedí na vnitřním parapetu rozsvíceného okna, proti světlu tmavší (silueta s barvou),
 * pomalu se rozhlíží, občas se olizuje (očista ~8 s z 50 s), ocas se pohupuje. Kreslí se jen na sklo
 * (za sklem: příčky, rám a květiny ji zakryjí). Čistá funkce času.
 */
export function drawWindowCats(ctx: Ctx, p: ProjectFile, bg: Img | null, t: number, sprite: (n: string) => unknown = () => null) {
  const c = p.cozy, I = cozyIntensity(c); if (!c?.cats?.length || !I || !bg) return;
  const ppm = depthScaleAt(p.scene.depth, c.groundY ?? p.scene.height * 0.5) / Q;
  c.cats.forEach((cat, i) => {
    const w = c.windows.find((x) => x.id === cat.window); if (!w) return;
    const st = windowState(c, p.seed, w, t); if (st.lit < 0.3) return;
    const mask = paneMask(bg, p, w); if (!mask) return;
    const P = 50, ph = (t + hashNoise(p.seed, 16401, i) * P) % P, groom = ph > 30 && ph < 38;
    const an = { id: `okno_kocka_${i}`, species: 'cat', ...(cat.breed ? { breed: cat.breed } : {}), pos: { x: 0, y: 0 }, facing: (cat.dir ?? 1) > 0 ? 0.35 : Math.PI - 0.35, speed: 0, dist: i * 3.1,
      mode: groom ? 'groom' : 'sit', since: t - (groom ? ph - 30 : ph), until: 0, walkLeft: 0, side: 1, hidden: false, headDown: 0, sit: 1,
      look: { x: Math.sin(t * 0.13 + i) * 2, y: -1 } } as unknown as AnimalState;
    // za sklem: příčky, rám a květiny na parapetu ji zakryjí (maska světlé tabule), měkké okraje,
    // tlumená proti světlu a přes ni slabý teplý odlesk skla; sedí na spodní hraně tabule (vnitřní parapet)
    onGlass(ctx, mask, w, 'source-over', (x, W, H) => {
      x.save(); x.filter = `blur(${(0.35 * K).toFixed(2)}px)`; x.globalAlpha = 0.88; x.translate(W * (cat.u ?? 0.5), H * 0.985); x.scale(K, K);
      drawAnimal(x, an, sprite as never, ppm, t);
      x.restore();
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(52,34,28,${(0.55 + 0.15 * st.lit).toFixed(3)})`; x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(255,214,150,0.16)'; x.fillRect(0, 0, W, H); // odlesk a teplé světlo skrz sklo
    });
  });
}

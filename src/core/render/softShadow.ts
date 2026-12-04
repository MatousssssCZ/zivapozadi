/**
 * Měkký stín mnohoúhelníku bez filtru rozmazání na hlavním plátně. `ctx.filter = blur()` na procesoru
 * (Skia CPU) rozmazává mezivrstvu přes celé plátno – každý stín stál desítky ms. Tady se mnohoúhelník
 * nakreslí do malého pomocného plátna (jen obdélník kolem stínu, v nižším rozlišení), tam se rozmaže
 * levně a výsledek se vloží zpět. Vzhled odpovídá (Gaussovo rozmazání o stejném poloměru).
 */
import type { Vec2 } from '../math/vec';
import { getCanvasFactory } from './rigRenderer';

type Ctx = CanvasRenderingContext2D;
let pool: { c: { width: number; height: number; getContext(t: '2d'): unknown } } | null = null;

export function softPolyShadow(ctx: Ctx, pts: Vec2[], color: string, blurPx: number) {
  const f = getCanvasFactory();
  const tr = (ctx as unknown as { getTransform?: () => { a: number; b: number; d: number; e: number; f: number } }).getTransform?.();
  if (!f || !tr || pts.length < 3) { // záloha: původní cesta s filtrem
    ctx.save(); ctx.fillStyle = color; ctx.filter = `blur(${blurPx.toFixed(1)}px)`; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill(); ctx.restore();
    return;
  }
  const k = Math.hypot(tr.a, tr.b) || 1; // px plátna na jednotku obrazu
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  // okraj na rozmazání (3σ), měřítko pomocného plátna: zmenšené, ať je rozmazání v něm nanejvýš ~2 px
  const m = (blurPx * 3) / k; x0 -= m; y0 -= m; x1 += m; y1 += m;
  const D = Math.max(1, blurPx / 2), s = k / D; // pomocné px na jednotku obrazu
  const w = Math.max(1, Math.ceil((x1 - x0) * s)), h = Math.max(1, Math.ceil((y1 - y0) * s));
  if (w * h > 1_500_000) { ctx.save(); ctx.fillStyle = color; ctx.filter = `blur(${blurPx.toFixed(1)}px)`; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill(); ctx.restore(); return; }
  if (!pool || pool.c.width < w || pool.c.height < h) pool = { c: f(Math.max(w, pool?.c.width ?? 0), Math.max(h, pool?.c.height ?? 0)) as never };
  const c = pool.c.getContext('2d') as Ctx;
  c.setTransform(1, 0, 0, 1, 0, 0); c.filter = 'none'; c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, w + 2, h + 2);
  c.filter = `blur(${(blurPx / D).toFixed(2)}px)`; // malé plátno ⇒ levné
  c.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
  c.fillStyle = color; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.fill();
  c.filter = 'none'; c.setTransform(1, 0, 0, 1, 0, 0);
  ctx.save(); ctx.imageSmoothingEnabled = true;
  ctx.drawImage(pool.c as unknown as CanvasImageSource, 0, 0, w, h, x0, y0, w / s, h / s);
  ctx.restore();
}

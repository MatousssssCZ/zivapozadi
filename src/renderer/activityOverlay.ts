/**
 * Zvýraznění na plátně: upravitelné trasy (skutečná zaoblená dráha, při výběru řídicí body s čísly)
 * a zóna působení vybrané činnosti. Kreslí se i bez „značek editoru“, pokud je trasa / činnost vybraná.
 */
import type { ProjectFile } from '../core/model/types';
import type { Vec2 } from '../core/math/vec';
import type { Selection } from './store';
import { roundCorners } from '../core/math/smooth';
import { editPaths, pathPts } from './editPaths';
import { sceneActivities } from './sceneActivities';

type Ctx = CanvasRenderingContext2D;
const line = (ctx: Ctx, pts: Vec2[], close = false) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); if (close) ctx.closePath(); };
function tag(ctx: Ctx, text: string, x: number, y: number, px: number, bg: string) {
  ctx.font = `${12 * px}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 8 * px;
  ctx.fillStyle = bg; ctx.fillRect(x - w / 2, y - 16 * px, w, 16 * px);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y - 8 * px);
}
function rgba(hex: string, a: number) {
  const h = hex.replace('#', ''), f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(f, 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function arrowAt(ctx: Ctx, pts: Vec2[], f: number, size: number, color: string) {
  if (pts.length < 2) return;
  const i = Math.max(1, Math.min(pts.length - 1, Math.round(f * (pts.length - 1)))), a = pts[i - 1], b = pts[i], ang = Math.atan2(b.y - a.y, b.x - a.x);
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(b.x + Math.cos(ang) * size, b.y + Math.sin(ang) * size);
  ctx.lineTo(b.x + Math.cos(ang + 2.5) * size, b.y + Math.sin(ang + 2.5) * size);
  ctx.lineTo(b.x + Math.cos(ang - 2.5) * size, b.y + Math.sin(ang - 2.5) * size); ctx.closePath(); ctx.fill();
}

/** všechny upravitelné trasy (se značkami editoru); vybraná trasa vždy */
export function drawEditPaths(ctx: Ctx, p: ProjectFile, sel: Selection, px: number, all: boolean) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const ep of editPaths(p)) {
    const raw = pathPts(p, ep.id); if (!raw || raw.length < (ep.style === 'points' ? 1 : 2)) continue;
    const on = sel?.kind === 'path' && sel.id === ep.id; if (!on && !all) continue;
    if (ep.style === 'points') {
      // posedy / krmítka: body (s čarou k zemi, je-li známá) a popisek u prvního
      raw.forEach((q, i) => { const g = (q as Vec2 & { gy?: number }).gy; if (g !== undefined && on) { ctx.strokeStyle = rgba(ep.color, 0.35); ctx.lineWidth = px; ctx.setLineDash([3 * px, 3 * px]); line(ctx, [q, { x: q.x, y: g }]); ctx.stroke(); ctx.setLineDash([]); }
        ctx.fillStyle = rgba(ep.color, on ? 0.95 : 0.7); ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = px; ctx.beginPath(); ctx.arc(q.x, q.y, (on ? 5 : 3.5) * px, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); if (on) tag(ctx, String(i + 1), q.x, q.y - 8 * px, px, 'rgba(20,24,40,0.7)'); });
      if (on || all) tag(ctx, `${ep.icon} ${ep.label}`, raw[0].x, raw[0].y - 14 * px, px, rgba(ep.color, 0.8));
      continue;
    }
    if (ep.style === 'poly') {
      line(ctx, raw, true); ctx.fillStyle = rgba(ep.color, on ? 0.18 : 0.08); ctx.fill(); ctx.strokeStyle = rgba(ep.color, on ? 0.95 : 0.5); ctx.lineWidth = (on ? 2.5 : 1.5) * px; ctx.setLineDash([8 * px, 5 * px]); ctx.stroke(); ctx.setLineDash([]);
      const c = raw.reduce((a, q) => ({ x: a.x + q.x / raw.length, y: a.y + q.y / raw.length }), { x: 0, y: 0 }); tag(ctx, `${ep.icon} ${ep.label}`, c.x, c.y, px, rgba(ep.color, 0.8));
      if (on) raw.forEach((q, i) => { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#333'; ctx.lineWidth = px; ctx.beginPath(); ctx.arc(q.x, q.y, 5 * px, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); tag(ctx, String(i + 1), q.x, q.y - 9 * px, px, 'rgba(20,24,40,0.7)'); });
      continue;
    }
    const curve = ep.round > 0 ? roundCorners(raw, ep.round, 4) : raw;
    if (on) { ctx.strokeStyle = rgba(ep.color, 0.45); ctx.lineWidth = 1.2 * px; ctx.setLineDash([4 * px, 4 * px]); line(ctx, raw); ctx.stroke(); }
    ctx.strokeStyle = rgba(ep.color, on ? 0.95 : 0.55); ctx.lineWidth = (on ? 3 : 2) * px; ctx.setLineDash([12 * px, 7 * px]);
    line(ctx, curve); ctx.stroke(); ctx.setLineDash([]);
    for (const f of [0.2, 0.5, 0.8]) arrowAt(ctx, curve, f, 7 * px, rgba(ep.color, 1));
    const mid = curve[Math.floor(curve.length / 2)];
    tag(ctx, `${ep.icon} ${ep.label}`, mid.x, mid.y - 12 * px, px, rgba(ep.color, 0.8));
    if (on) raw.forEach((q, i) => { ctx.fillStyle = i === 0 || i === raw.length - 1 ? '#ffe8c8' : '#ffffff'; ctx.strokeStyle = '#333'; ctx.lineWidth = px; ctx.beginPath(); ctx.arc(q.x, q.y, 6 * px, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); tag(ctx, String(i + 1), q.x, q.y - 10 * px, px, 'rgba(20,24,40,0.78)'); });
  }
  ctx.restore();
}

/** zóna působení vybrané činnosti: plochy vyplněné, trasy širokým pruhem, body kroužky */
export function drawActivityZone(ctx: Ctx, p: ProjectFile, sel: Selection, px: number) {
  if (sel?.kind !== 'activity') return;
  const a = sceneActivities(p).find((x) => x.id === sel.id); if (!a) return;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // ztmavení okolí, ať zóna vynikne
  ctx.fillStyle = 'rgba(10,12,25,0.28)'; ctx.fillRect(0, 0, p.scene.width, p.scene.height);
  for (const z of a.zones) {
    if (!z.pts.length) continue;
    if (z.dots) { for (const q of z.pts) { ctx.fillStyle = rgba(a.color, 0.9); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * px; ctx.beginPath(); ctx.arc(q.x, q.y, 7 * px, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); } }
    else if (z.closed) { line(ctx, z.pts, true); ctx.fillStyle = rgba(a.color, 0.28); ctx.fill(); ctx.strokeStyle = rgba(a.color, 1); ctx.lineWidth = 2.5 * px; ctx.stroke(); }
    else { line(ctx, z.pts); ctx.strokeStyle = rgba(a.color, 0.35); ctx.lineWidth = 14 * px; ctx.stroke(); ctx.strokeStyle = rgba(a.color, 1); ctx.lineWidth = 2.5 * px; ctx.stroke(); }
    if (z.label) {
      const c = z.closed ? z.pts.reduce((s, q) => ({ x: s.x + q.x / z.pts.length, y: s.y + q.y / z.pts.length }), { x: 0, y: 0 }) : z.pts[Math.floor(z.pts.length / 2)];
      tag(ctx, z.label, Math.max(40 * px, Math.min(p.scene.width - 40 * px, c.x)), c.y - 10 * px, px, rgba(a.color, 0.85));
    }
  }
  ctx.restore();
}

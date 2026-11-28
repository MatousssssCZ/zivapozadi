/**
 * Zaoblení lomené čáry: každý vnitřní vrchol se nahradí kvadratickým obloukem (řídicí bod = vrchol),
 * který začíná a končí na sousedních úsecích ve vzdálenosti d = min(r, půlka kratšího úseku).
 * Rovné úseky zůstávají rovné, body cesty se nemusí přesně projet – jen se „zakulatí“ rohy.
 * Krajní body zůstávají na místě (vstup/výstup mimo obraz se nemění).
 */
import type { Vec2 } from './vec';

export function roundCorners(pts: Vec2[], r: number, stepPx = 6): Vec2[] {
  if (pts.length < 3 || r <= 0) return pts.map((p) => ({ x: p.x, y: p.y }));
  const out: Vec2[] = [{ x: pts[0].x, y: pts[0].y }];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], v = pts[i], b = pts[i + 1];
    const l1 = Math.hypot(v.x - a.x, v.y - a.y), l2 = Math.hypot(b.x - v.x, b.y - v.y);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const d = Math.min(r, l1 / 2, l2 / 2);
    const A = { x: v.x + ((a.x - v.x) * d) / l1, y: v.y + ((a.y - v.y) * d) / l1 }, B = { x: v.x + ((b.x - v.x) * d) / l2, y: v.y + ((b.y - v.y) * d) / l2 };
    const n = Math.max(2, Math.ceil((2 * d) / stepPx));
    for (let j = 0; j <= n; j++) {
      const t = j / n, u = 1 - t;
      out.push({ x: u * u * A.x + 2 * u * t * v.x + t * t * B.x, y: u * u * A.y + 2 * u * t * v.y + t * t * B.y });
    }
  }
  const z = pts[pts.length - 1]; out.push({ x: z.x, y: z.y });
  return out;
}

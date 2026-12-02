/**
 * Trasa spřežení ve scéně: osa (svět, oblouková délka, zaoblené rohy jako u traktoru), měřítko modelu
 * v místě (velikost postav), test „mimo obraz“. Sdílí simulace, kresba i náhled.
 */
import type { SceneSettings } from '../model/types';
import { cameraFor, toScreen, Q, type Camera } from '../scene/camera';
import { depthScaleAt } from '../scene/geometry';
import { plowAxis, axisAt, type Axis } from '../sim/plow';
import { tractorScale } from '../render/tractor3d';
import type { HorseSleighConfig } from './team';
import type { GP } from './gait';

export interface TeamRoute { cam: Camera; ax: Axis; len: number; at: (s: number) => { P: GP; hd: number }; kAt: (P: GP) => number; ppmAt: (P: GP) => number; offscreen: (P: GP, r: number) => boolean }

const cache = new WeakMap<HorseSleighConfig, { key: string; r: TeamRoute }>();
export function teamRoute(scene: SceneSettings, cfg: HorseSleighConfig): TeamRoute {
  const key = `${scene.width}x${scene.height}|${JSON.stringify(scene.depth)}|${scene.fovDeg ?? 50}`;
  const c = cache.get(cfg); if (c && c.key === key) return c.r;
  const cam = cameraFor(scene), ax = plowAxis(cam, { path: cfg.path });
  const ppmAt = (P: GP) => depthScaleAt(scene.depth, toScreen(cam, P).y) / Q;
  const kAt = (P: GP) => tractorScale(cam, P, ppmAt(P));
  const offscreen = (P: GP, r: number) => { const p = toScreen(cam, P), m = r * ppmAt(P); return p.x < -m || p.x > scene.width + m; };
  const r: TeamRoute = { cam, ax, len: ax.len, at: (s) => axisAt(ax, s), kAt, ppmAt, offscreen };
  cache.set(cfg, { key, r });
  return r;
}

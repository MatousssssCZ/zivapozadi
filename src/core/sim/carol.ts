/**
 * Zpěváci koled: skupina stojí celou dobu na svém místě a zpívá. Rytmus (čistá funkce času):
 * sloka 38–50 s, pauza 8–12 s (otočí list ve zpěvníku, rozhlédnou se), pak další píseň. Zvonek dítěte
 * zazvoní v rytmu (každé ~2 doby během sloky). Hlasy (voice) mají mírně posunutou fázi pohupování.
 */
import { hashNoise } from '../math/rng';
import type { HandTarget } from '../anim/animator';

const W = (u: number, h: number, lat = 0): HandTarget => ({ u, h, lat });
export interface CarolPhase { singing: boolean; song: number; turn: number; ring: number; sway: number }

export function carolPhase(t: number, voice: number, seed: number): CarolPhase {
  // písně za sebou (sdílené celou skupinou – zpívají spolu)
  let s = 0, t0 = 2; // první píseň začne po 2 s
  for (;;) {
    const verse = 38 + 12 * hashNoise(seed, 16800, s), rest = 8 + 4 * hashNoise(seed, 16801, s);
    if (t < t0 + verse + rest || s > 5000) {
      const e = t - t0, singing = e >= 0 && e < verse;
      const turn = !singing && e >= verse ? Math.min(1, Math.max(0, (e - verse - 0.6 - voice * 0.3) / 0.8)) : 0;
      const beat = 0.62, b = e / beat, ring = singing && Math.floor(b) % 2 === 0 && hashNoise(seed, 16802, Math.floor(b)) < 0.55 ? b - Math.floor(b) : 0;
      const sway = singing ? Math.sin((e / (beat * 4)) * Math.PI * 2 + voice * 0.9) : 0;
      return { singing, song: s, turn: turn > 0 && turn < 1 ? turn : 0, ring, sway };
    }
    t0 += verse + rest; s++;
  }
}

/** cíle rukou podle role (zpěvník oběma rukama, lucerna v blízké ruce, zvonek v blízké ruce) */
export function carolHands(role: 'book' | 'lantern' | 'bell', ph: CarolPhase): [HandTarget | null, HandTarget | null] {
  const bob = 0.012 * ph.sway;
  if (role === 'book') return [W(0.3, 1.3 + bob, -0.1), W(0.32, 1.3 + bob, 0.1)];
  if (role === 'lantern') return [W(0.06, 0.98, -0.2), W(0.22, 1.28, 0.18)];
  const up = ph.ring > 0 ? 0.06 * Math.sin(Math.PI * Math.min(1, ph.ring * 2)) : 0;
  return [W(0.04, 0.98, -0.2), W(0.26, 1.18 + up, 0.16)];
}

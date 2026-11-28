/**
 * Upravitelné trasy ve scéně (body v obraze): traktor s radlicí, stopy epizod (běžkaři…), sáňky,
 * kočárek. Jednotné id (`plow`, `ep:<id>:<klíč>`, `sled`, `pram`) pro výběr, tažení bodů a panel.
 * `round` = zaoblení rohů (px), jak ho používá simulace – v editoru se kreslí skutečná dráha.
 */
import type { ProjectFile } from '../core/model/types';
import type { Vec2 } from '../core/math/vec';
import { PLOW_ROUND } from '../core/sim/plow';
import { SKI_ROUND } from '../core/sim/ep/ski';

export interface EditPath {
  id: string; label: string; icon: string; color: string; round: number;
  /** první a poslední bod mají být mimo záběr (vozidlo přijede a odjede) */ offscreenEnds: boolean;
  hint: string;
}
const EP_PATH: Record<string, { label: string; icon: string; color: string; round: number; hint: string }> = {
  'ski:track': { label: 'Stopa běžkařů', icon: '⛷', color: '#4fb3ff', round: SKI_ROUND, hint: 'Běžkař jede od bodu 1 k poslednímu (tam i zpět – stopu nakreslete jako smyčku s obratem). Rohy se zaoblí.' },
};

export function editPaths(p: ProjectFile): EditPath[] {
  const out: EditPath[] = [];
  if (p.plow) out.push({ id: 'plow', label: 'Trasa traktoru', icon: '🚜', color: '#ff962a', round: PLOW_ROUND, offscreenEnds: true, hint: 'Traktor jede od bodu 1 k poslednímu; radlice odhrnuje pás podél trasy. Rohy se plynule zaoblí.' });
  const seen = new Set<string>();
  for (const e of p.episodes ?? []) for (const k of Object.keys(e.paths ?? {})) {
    const d = EP_PATH[`${e.type}:${k}`] ?? { label: `Trasa ${e.id} (${k})`, icon: '〰', color: '#9ad', round: 0, hint: 'Body trasy epizody.' };
    // stejné body sdílí víc epizod (dva běžkaři po jedné stopě) – v seznamu jen jednou
    const key = JSON.stringify(e.paths![k]); const dup = seen.has(key); seen.add(key);
    if (!dup) out.push({ id: `ep:${e.id}:${k}`, label: d.label, icon: d.icon, color: d.color, round: d.round, offscreenEnds: false, hint: d.hint });
  }
  if (p.sled) out.push({ id: 'sled', label: 'Dráha saní', icon: '🛷', color: '#c9a0ff', round: 0, offscreenEnds: true, hint: 'Rodič táhne sáně od bodu 1 k poslednímu.' });
  if (p.pram) out.push({ id: 'pram', label: 'Trasa kočárku', icon: '👶', color: '#ff9ad0', round: 0, offscreenEnds: true, hint: 'Procházka s kočárkem od bodu 1 k poslednímu.' });
  return out;
}

/** body trasy (živé pole v projektu – lze měnit uvnitř store.edit) */
export function pathPts(p: ProjectFile, id: string): Vec2[] | undefined {
  if (id === 'plow') return p.plow?.path;
  if (id === 'sled') return p.sled?.path;
  if (id === 'pram') return p.pram?.path;
  const m = /^ep:(.+):([^:]+)$/.exec(id);
  if (m) return p.episodes?.find((e) => e.id === m[1])?.paths?.[m[2]];
  return undefined;
}

/**
 * Změna trasy epizody se promítne i do ostatních epizod se stejnou trasou (dva běžkaři po jedné stopě).
 * `fn` dostane pole bodů; volat uvnitř store.edit / store.live.
 */
export function mutatePath(p: ProjectFile, id: string, fn: (pts: Vec2[]) => void) {
  const pts = pathPts(p, id); if (!pts) return;
  const m = /^ep:(.+):([^:]+)$/.exec(id);
  const before = m ? JSON.stringify(pts) : '';
  fn(pts);
  if (m) for (const e of p.episodes ?? []) { const q = e.paths?.[m[2]]; if (e.id !== m[1] && q && JSON.stringify(q) === before) e.paths![m[2]] = pts.map((v) => ({ ...v })); }
}

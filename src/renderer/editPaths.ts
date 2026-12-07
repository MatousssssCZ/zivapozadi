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
  /** styl: lomená čára (výchozí), uzavřená plocha, samostatné body (posedy, krmítka) */ style?: 'line' | 'poly' | 'points';
  /** počet bodů se mění jinde (panel Ptáci) – v panelu trasy jen poloha */ fixed?: boolean;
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
  if (p.cozy?.windows.length) out.push({ id: 'cozy:windows', label: 'Okna (útulnost)', icon: '🪟', color: '#ffcf70', round: 0, offscreenEnds: false, style: 'points', fixed: true, hint: 'Levý horní roh každého okna; velikost a druh (okno / výloha) nastavíte v panelu Činnosti → Útulnost.' });
  if (p.birds) {
    const b = p.birds;
    out.push({ id: 'birds:perches', label: 'Posedy ptáků', icon: '🐦', color: '#ffb84d', round: 0, offscreenEnds: false, style: 'points', fixed: true, hint: 'Body, kde ptáci sedí (parapet, římsa, střecha, větev, keř, plot, lampa). Tažením se posune i bod země pod posedem. Druh, kapacitu a krytí upravíte v panelu Činnosti → Ptáci.' });
    b.grounds.forEach((g) => out.push({ id: `birds:ground:${g.id}`, label: `Země pro ptáky (${g.id})`, icon: '🌾', color: '#9ccf6a', round: 0, offscreenEnds: false, style: 'poly', fixed: true, hint: 'Plocha, kde ptáci hledají potravu; podklad a potravu nastavíte v panelu Ptáci.' }));
    if (b.sky) out.push({ id: 'birds:sky', label: 'Obloha (rorýsi)', icon: '☁', color: '#7fb6ff', round: 0, offscreenEnds: false, style: 'poly', fixed: true, hint: 'Prostor průletů rorýsů nad střechami.' });
    if (b.waters?.length) out.push({ id: 'birds:waters', label: 'Voda pro ptáky', icon: '💧', color: '#6fb4e8', round: 0, offscreenEnds: false, style: 'points', fixed: true, hint: 'Mělká voda (louže, okraj kašny) – bod na zemi. Zamrzlá louže pití vypne.' });
    if (b.nests?.length) out.push({ id: 'birds:nests', label: 'Hnízdní místa', icon: '🪺', color: '#c792ea', round: 0, offscreenEnds: false, style: 'points', fixed: true, hint: 'Škvíra, dutina, budka, keř, římsa nebo otvor pod střechou; tažením se posune i bod země pod ním.' });
    if (b.feeders?.length) out.push({ id: 'birds:feeders', label: 'Krmítka', icon: '🏠', color: '#e08a5a', round: 0, offscreenEnds: false, style: 'points', fixed: true, hint: 'Úchyt krmítka (u zavěšeného bod na větvi, u domku pata sloupku).' });
  }
  if (p.horseSleigh) out.push({ id: 'horse', label: 'Trasa koně se saněmi', icon: '🐴', color: '#e0b060', round: PLOW_ROUND, offscreenEnds: true, hint: 'Spřežení jede od bodu 1 k poslednímu (nebo obráceně podle nastavení směru). Začátek i konec musí být daleko mimo obraz.' });
  if (p.sled) out.push({ id: 'sled', label: 'Dráha saní', icon: '🛷', color: '#c9a0ff', round: 0, offscreenEnds: true, hint: 'Rodič táhne sáně od bodu 1 k poslednímu.' });
  if (p.pram) out.push({ id: 'pram', label: 'Trasa kočárku', icon: '👶', color: '#ff9ad0', round: 0, offscreenEnds: true, hint: 'Procházka s kočárkem od bodu 1 k poslednímu.' });
  return out;
}

/** Trasy, které lze odstranit i s tím, co po nich jezdí / chodí (spřežení, traktor, sáně, kočárek, běžkaři). */
export function removableLabel(p: ProjectFile, id: string): string | null {
  if (id === 'horse' && p.horseSleigh) return 'koně se saněmi (i kočího a cestující)';
  if (id === 'plow' && p.plow) return 'traktor s radlicí a jeho trasu';
  if (id === 'sled' && p.sled) return 'rodiče se sáněmi a jejich dráhu';
  if (id === 'pram' && p.pram) return 'procházku s kočárkem';
  if (/^ep:/.test(id) && pathPts(p, id)) return 'stopu i s běžkaři';
  return null;
}

/** body trasy (živé pole v projektu – lze měnit uvnitř store.edit) */
export function pathPts(p: ProjectFile, id: string): Vec2[] | undefined {
  if (id === 'plow') return p.plow?.path;
  if (id === 'horse') return p.horseSleigh?.path;
  if (id === 'sled') return p.sled?.path;
  if (id === 'pram') return p.pram?.path;
  if (id === 'cozy:windows') return p.cozy?.windows;
  if (id === 'birds:perches') return p.birds?.perches;
  if (id === 'birds:feeders') return p.birds?.feeders;
  if (id === 'birds:sky') return p.birds?.sky;
  if (id === 'birds:waters') return p.birds?.waters;
  if (id === 'birds:nests') return p.birds?.nests;
  if (id.startsWith('birds:ground:')) return p.birds?.grounds.find((g) => g.id === id.slice(13))?.poly;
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

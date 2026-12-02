/**
 * Předvolby nálady (útulnost, etapa F): jedním výběrem nastaví světlo, vzduch, sněžení, tempo a hustotu
 * davu. Počet lidí se mění poměrem vůči původní hodnotě scény (uložené při první volbě nálady), takže
 * opakované přepínání nálad nic „neujíždí“. Okna, kočky a lavičky zůstávají.
 */
import type { ProjectFile } from '../model/types';
import type { CozyConfig } from './cozy';

export type MoodId = 'calm' | 'market' | 'morning' | 'blizzard';
export const MOODS: { id: MoodId; label: string; desc: string }[] = [
  { id: 'calm', label: 'Klidný večer', desc: 'Modrá hodina, rozsvícená okna a lampy, lehké sněžení, lidé se často zastaví a sednou si, méně lidí.' },
  { id: 'market', label: 'Rušný trh', desc: 'Více lidí, svižnější chůze, méně zastavování, jen mírné stmívání, slabý opar.' },
  { id: 'morning', label: 'Ospalé ráno', desc: 'Bez stmívání, ztlumená okna, hustý ranní opar, málo lidí, pomalá chůze, téměř bez sněžení.' },
  { id: 'blizzard', label: 'Sněhová vánice', desc: 'Husté sněžení s poryvy větru, silný opar, lidé spěchají (málokdo se zastaví), vločky září u lamp.' },
];

interface Mood {
  cozy: Partial<CozyConfig> & { intensity: number };
  snow: { enabled: boolean; density: number; wind: number }; gusts: boolean; variableSnow: boolean;
  walkers: number; walkSpeed: number;
}
const M: Record<MoodId, Mood> = {
  calm: { cozy: { intensity: 0.7, offShare: 0, morning: 0, dusk: { enabled: true, seconds: 240, strength: 0.85 }, lampIgnite: true, air: { snowLayers: true, flakeGlow: true, breath: true, haze: 0.45, fog: 0.4 }, pace: { pauses: 0.55, sit: 0.3, feed: 0.6, slow: true, maxPauses: 3, gap: 3 } },
    snow: { enabled: true, density: 0.3, wind: 0.04 }, gusts: false, variableSnow: true, walkers: 0.8, walkSpeed: 0.9 },
  market: { cozy: { intensity: 0.6, offShare: 0, morning: 0, dusk: { enabled: true, seconds: 400, strength: 0.25 }, lampIgnite: true, air: { snowLayers: true, flakeGlow: true, breath: true, haze: 0.25, fog: 0.1 }, pace: { pauses: 0.15, sit: 0.12, feed: 0.4, slow: false, maxPauses: 1, gap: 8 } },
    snow: { enabled: true, density: 0.2, wind: 0.05 }, gusts: false, variableSnow: false, walkers: 1.4, walkSpeed: 1.05 },
  morning: { cozy: { intensity: 0.4, offShare: 0.55, morning: 0.8, dusk: { enabled: false, seconds: 300, strength: 0 }, lampIgnite: false, air: { snowLayers: true, flakeGlow: false, breath: true, haze: 0.9, fog: 0.75 }, pace: { pauses: 0.35, sit: 0.2, feed: 0.7, slow: true, maxPauses: 2, gap: 5 } },
    snow: { enabled: true, density: 0.12, wind: 0.02 }, gusts: false, variableSnow: false, walkers: 0.6, walkSpeed: 0.88 },
  blizzard: { cozy: { intensity: 0.65, offShare: 0.1, morning: 0, dusk: { enabled: true, seconds: 300, strength: 0.45 }, lampIgnite: true, air: { snowLayers: true, flakeGlow: true, breath: true, haze: 1, fog: 0.5 }, pace: { pauses: 0.08, sit: 0.03, feed: 0.1, slow: true, maxPauses: 1, gap: 10 } },
    snow: { enabled: true, density: 1.6, wind: 0.5 }, gusts: true, variableSnow: true, walkers: 0.75, walkSpeed: 1.0 },
};

/** Použije náladu na projekt (volat uvnitř store.edit). */
export function applyMood(p: ProjectFile, id: MoodId) {
  const m = M[id], c = p.cozy; if (!c) return;
  // výchozí hodnoty scény (jednou) – nálady jsou vůči nim
  c.moodBase ??= { cozy: structuredClone({ intensity: c.intensity, dusk: c.dusk, lampIgnite: c.lampIgnite, air: c.air, pace: c.pace, offShare: c.offShare ?? 0, morning: c.morning ?? 0 }), walkersN: p.crowd?.walkersN, walkers: p.crowd?.walkers, walkSpeed: p.crowd?.walkSpeed, snow: { ...p.scene.snowfall }, gusts: p.scene.environment?.gusts, variableSnow: p.scene.environment?.variableSnow };
  c.mood = id; c.enabled = true;
  c.intensity = m.cozy.intensity; c.dusk = { ...m.cozy.dusk }; c.lampIgnite = m.cozy.lampIgnite; c.offShare = m.cozy.offShare; c.morning = m.cozy.morning;
  c.air = { ...c.air, ...m.cozy.air };
  if (c.pace) c.pace = { ...c.pace, ...m.cozy.pace };
  p.scene.snowfall = { ...m.snow };
  if (p.scene.environment) { p.scene.environment.gusts = m.gusts; p.scene.environment.variableSnow = m.variableSnow; }
  const b = c.moodBase;
  if (b.walkersN !== undefined) p.crowd = { ...p.crowd, walkersN: Math.max(1, Math.round(b.walkersN * m.walkers)) };
  else p.crowd = { ...p.crowd, walkers: Math.min(1, (b.walkers ?? 1) * m.walkers) }; // scéna bez počtu: podíl dostupných postav (víc než všechny nejde)
  p.crowd = { ...p.crowd, walkSpeed: +((b.walkSpeed ?? 1) * m.walkSpeed).toFixed(2) };
}
/** Vrátí scénu na původní hodnoty (před první náladou). */
export function resetMood(p: ProjectFile) {
  const c = p.cozy, b = c?.moodBase; if (!c || !b) return;
  if (b.snow) p.scene.snowfall = { ...b.snow };
  if (p.scene.environment) { if (b.gusts !== undefined) p.scene.environment.gusts = b.gusts; if (b.variableSnow !== undefined) p.scene.environment.variableSnow = b.variableSnow; }
  p.crowd = { ...p.crowd, walkersN: b.walkersN, walkers: b.walkers, walkSpeed: b.walkSpeed };
  if (b.cozy) Object.assign(c, structuredClone(b.cozy));
  c.mood = undefined; c.moodBase = undefined;
}

// Živost scény („pořád se něco děje“): hlídač hluchých chvil.
//
// Výrazné události (pád, prvek na ledě, úklid sněhu, traktor, majitel u auta, sněhulák, koulovačka…)
// mají každá vlastní plánovač s dlouhými pauzami, takže se snadno sejdou dlouhé chvíle, kdy se nic
// neděje. Hlídač každou půlsekundu zjistí, co právě probíhá; když:
//   • neprobíhá nic výrazného déle než `idle` s, nebo
//   • nic nového nezačalo déle než `fresh` s,
// spustí další dostupnou událost scény. Střídá je (nejdéle nepoužitá má přednost) a každá má vlastní
// minimální odstup, aby se pád nebo trik neopakovaly pořád dokola. Plynulý provoz v pozadí (auta
// v pruhu, tramvaje, děti na svahu) se za výraznou událost nepočítá – ten běží i tak.
import { hashNoise } from '../math/rng';
import type { SimState } from './types';

export interface LiveConfig { /** zapnuto (výchozí ano) */ enabled?: boolean; /** nejdelší chvíle bez výrazné události (s) */ idle?: number; /** nejdelší chvíle bez nového začátku (s) */ fresh?: number }
export const LIVE_DEFAULT = { idle: 6, fresh: 30 };

export interface LiveKick { id: string; /** minimální odstup dvou spuštění téhož druhu (s) */ cooldown: number; run: () => boolean }
export interface LiveState { quietSince: number; lastStart: number; lastKick: number; prev: string[]; last: Record<string, number>; kicks: number; byKind: Record<string, number> }

export const newLiveState = (t: number): LiveState => ({ quietSince: t, lastStart: t, lastKick: -1e9, prev: [], last: {}, kicks: 0, byKind: {} });

/** Výrazné události, které právě probíhají (klíč nese identitu, aby šel poznat nový začátek). */
export function notableNow(s: SimState, t: number): string[] {
  const e: string[] = [];
  for (const x of s.sessions ?? []) e.push(`s:${x.type}:${x.id}`);
  for (const f of s.falls?.active ?? []) e.push(`pád:${f.id}`);
  if (s.rink?.event) e.push(`led:${s.rink.event.kind}:${s.rink.event.t0}`);
  const clr = [s.clearing, ...(s.clearings ?? [])];
  clr.forEach((c, i) => { if (c && !['offstage', 'hold', 'done'].includes(c.phase)) e.push(`úklid:${i}:${c.n}`); });
  if (s.plow?.phase === 'run') e.push(`traktor:${s.plow.n}`);
  if (s.street) {
    if (s.street.tow && s.street.tow.ph !== 'idle') e.push(`vyproštění:${s.street.tow.n}`);
    for (const j of s.street.jobs ?? []) e.push(`auto:${j.kind}:${j.car}`);
    for (const c of s.street.cars) if (c.body === 'truck') e.push(`shrnovák:${c.id}`);
  }
  if (s.sled?.phase === 'run') e.push(`sáňky:${s.sled.n}`);
  if (s.horse && s.horse.phase !== 'WAITING' && s.horse.phase !== 'EXITED') e.push(`kůň:${s.horse.n}`);
  for (const k of s.hill?.kids ?? []) if (k.ph === 'ride') e.push(`jízda:${k.id}:${k.n}`);
  if (s.tram && s.tram.phase !== 'wait') e.push(`tramvaj:${s.tram.runs}`);
  if (s.bakery && s.bakery.phase !== 'inside') e.push(`pekař:${s.bakery.runs}`);
  if (s.pram && s.pram.phase !== 'offstage') e.push(`kočárek:${s.pram.n}`);
  for (const [id, x] of Object.entries(s.episodes ?? {})) if (x.phase === 'run') e.push(`epizoda:${id}:${x.n}`);
  if (s.mitten && s.mitten.phase !== 'idle') e.push(`rukavice:${s.mitten.agentId ?? ''}`);
  if (s.flakes?.kidId && (s.flakes.until ?? t + 1) > t) e.push(`vločky:${s.flakes.n}`);
  return e;
}

/**
 * Krok hlídače (volá se každou půlsekundu). Vrací id spuštěné události, nebo null.
 * `seed` jen rozhoduje mezi rovnocennými kandidáty (deterministicky, bez zásahu do RNG postav).
 */
export function stepLiveliness(st: LiveState, t: number, now: string[], kicks: LiveKick[], cfg: { idle: number; fresh: number }, seed: number): string | null {
  const prev = new Set(st.prev);
  if (now.some((k) => !prev.has(k))) st.lastStart = t;
  if (now.length) st.quietSince = t;
  st.prev = now;
  const quiet = t - st.quietSince >= cfg.idle, stale = t - st.lastStart >= cfg.fresh;
  if (!(quiet || stale) || t - st.lastKick < 3 || t < 4) return null;
  // nejdéle nepoužitá událost má přednost; mezi rovnocennými rozhodne šum ze seedu
  const ready = kicks.filter((k) => t - (st.last[k.id] ?? -1e9) >= k.cooldown);
  ready.sort((a, b) => (st.last[a.id] ?? -1e9) - (st.last[b.id] ?? -1e9) || hashNoise(seed, 15100 + st.kicks, a.id.length * 7 + a.id.charCodeAt(0)) - hashNoise(seed, 15100 + st.kicks, b.id.length * 7 + b.id.charCodeAt(0)));
  for (const k of ready) {
    if (k.run()) {
      st.last[k.id] = t; st.lastKick = t; st.lastStart = t; st.quietSince = t; st.kicks++; st.byKind[k.id] = (st.byKind[k.id] ?? 0) + 1;
      return k.id;
    }
    // teď to nešlo (nikdo vhodný, zóna obsazená…): zkusit znovu nejdřív za 15 s
    st.last[k.id] = Math.max(st.last[k.id] ?? -1e9, t - k.cooldown + 15);
  }
  st.lastKick = t; // nic nešlo – další pokus nejdřív za 3 s
  return null;
}

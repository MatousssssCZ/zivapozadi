/** Panel „Kůň se saněmi“: zapnutí, četnost, rychlost, směr, vzhled koně a saní, posádka, ozdoby, zastávka, vrstvy, zvuk, seed. */
import { store, useSimTick } from '../store';
import { Row, NumField, Section, Check, Select } from './fields';
import type { ProjectFile } from '../../core/model/types';
import type { HorseSleighConfig } from '../../core/horse/team';
import { live, simAct } from './RightPanel';

const PHASE: Record<string, string> = { WAITING: 'stojí a čeká', PREPARE_START: 'chystá se k rozjezdu', STARTING: 'rozjíždí se', WALKING: 'jde krokem', STOPPING: 'zastavuje', SETTLING: 'srovnává nohy', EXITED: 'mimo scénu' };

export function HorseSleighProps({ p }: { p: ProjectFile }) {
  const c = p.horseSleigh!;
  useSimTick();
  const st = store.sim.sim?.state.horse, t = store.sim.sim?.time() ?? 0;
  const set = (label: string, fn: (x: HorseSleighConfig) => void) => live(`Kůň se saněmi: ${label}`, (d) => fn(d.horseSleigh!));
  const pair = (label: string, hint: string, key: 'firstDelay' | 'interval' | 'stopFor', def: [number, number], min: number) => {
    const v = c[key] ?? def;
    return (
      <Row label={label} hint={hint}>
        <NumField value={v[0]} min={min} step={5} onCommit={(x) => set(label, (d) => { const o = d[key] ?? def; d[key] = [Math.min(Math.max(min, x), o[1]), o[1]]; })} />
        <NumField value={v[1]} min={min} step={5} onCommit={(x) => set(label, (d) => { const o = d[key] ?? def; d[key] = [o[0], Math.max(x, o[0])]; })} />
      </Row>
    );
  };
  return (
    <Section title="Kůň se saněmi">
      <Check label="Zapnuto" value={c.enabled !== false} onChange={(v) => set('zapnuto', (d) => { d.enabled = v; })} />
      {pair('První průjezd od–do (s)', 'Po startu scény', 'firstDelay', [20, 45], 0)}
      {pair('Četnost: pauza od–do (s)', 'Výchozí jeden průjezd za 3–6 min; najednou jezdí vždy jen jedno spřežení', 'interval', [180, 360], 30)}
      <Row label="Rychlost chůze (m/s)" hint="Krok 0,6–1,0 m/s (výchozí 0,8)"><NumField value={c.speed ?? 0.8} min={0.6} max={1} step={0.05} onCommit={(v) => set('rychlost', (d) => { d.speed = Math.max(0.6, Math.min(1, v)); })} /></Row>
      <Row label="Směr"><Select value={c.direction ?? 'alternate'} options={[{ value: 'alternate', label: 'střídavě' }, { value: 'ltr', label: 'zleva doprava' }, { value: 'rtl', label: 'zprava doleva' }, { value: 'random', label: 'náhodně' }]} onChange={(v) => set('směr', (d) => { d.direction = v; })} /></Row>
      <Row label="Kůň"><Select value={c.horseAppearance ?? 'bay'} options={[{ value: 'bay', label: 'hnědák (černá hříva)' }, { value: 'chestnut', label: 'ryzák (lysina)' }]} onChange={(v) => set('kůň', (d) => { d.horseAppearance = v; })} /></Row>
      <Row label="Saně"><Select value={c.sleighStyle ?? 'wine'} options={[{ value: 'wine', label: 'vínové' }, { value: 'green', label: 'zelené' }]} onChange={(v) => set('saně', (d) => { d.sleighStyle = v; })} /></Row>
      <Row label="Posádka"><Select value={c.passengers ?? 'family'} options={[{ value: 'coachman', label: 'jen kočí' }, { value: 'family', label: 'kočí a cestující' }, { value: 'gifts', label: 'kočí a dárky' }]} onChange={(v) => set('posádka', (d) => { d.passengers = v; })} /></Row>
      <Check label="Ozdoby (zvonky, chvojí, mašle, lucerna)" value={c.decorations !== false} onChange={(v) => set('ozdoby', (d) => { d.decorations = v; })} />
      <Check label="Zastávka uprostřed záběru" value={!!c.pauseAtStop} onChange={(v) => set('zastávka', (d) => { d.pauseAtStop = v; })} />
      {c.pauseAtStop && <>
        <Row label="Místo zastávky (0–1 šířky trasy)"><NumField value={c.stopX ?? 0.5} min={0.15} max={0.85} step={0.05} onCommit={(v) => set('místo zastávky', (d) => { d.stopX = Math.max(0.15, Math.min(0.85, v)); })} /></Row>
        {pair('Délka zastávky od–do (s)', '', 'stopFor', [6, 10], 1)}
      </>}
      <Check label="Pára od chřípí" value={c.breath !== false} onChange={(v) => set('dech', (d) => { d.breath = v; })} />
      <Check label="Stopy kopyt a ližin" value={c.tracks !== false} onChange={(v) => set('stopy', (d) => { d.tracks = v; })} />
      <Check label="Odletující sníh od kopyt" value={c.snowParticles !== false} onChange={(v) => set('sníh', (d) => { d.snowParticles = v; })} />
      <Check label="Zvuk (kopyta, rolničky)" value={!!c.soundEnabled} onChange={(v) => set('zvuk', (d) => { d.soundEnabled = v; })} />
      {c.soundEnabled && <div className="muted small">Scéna zatím zvukové efekty nevytváří – volba je připravená pro budoucí zvukovou stopu.</div>}
      <Row label="Seed spřežení" hint="Prázdné = seed projektu (uši, ocas, gesta, pořadí průjezdů)"><NumField value={c.seed ?? p.seed} step={1} onCommit={(v) => set('seed', (d) => { d.seed = Math.round(v); })} /></Row>
      <div className="muted small">{!st ? 'Čeká na start simulace.' : st.phase === 'EXITED' ? (c.enabled === false ? 'Vypnuto.' : `Další průjezd za ${Math.max(0, Math.round(st.until - t))} s.`) : `Kůň ${PHASE[st.phase]}.`} Když stojí chodec v cestě, kůň zpomalí, zastaví (nohy se srovnají) a po uvolnění se znovu rozjede. Na horské silnici se střídá s traktorem.</div>
      <div className="actions"><button onClick={() => simAct((s) => s.sleighNow())}>Projet teď</button><button onClick={() => store.set({ selection: { kind: 'path', id: 'horse' } })}>Upravit trasu…</button></div>
    </Section>
  );
}

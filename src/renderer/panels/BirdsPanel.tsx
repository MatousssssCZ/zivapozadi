/**
 * Panel „Ptáci“: vrstva zapnuto / vypnuto, celková hustota a mezní počet, zastoupení druhů (posuvníky
 * 0–100, nula vyřadí; podíl mezi způsobilými a důvod nedostupnosti), velikost skupin a četnost příletů,
 * měsíc a denní doba, seznamy značek (posedy, plochy země, obloha, krmítka) a ladicí vynucení akcí.
 */
import { store, useSimTick } from '../store';
import { Row, NumField, Section, Check, Select } from './fields';
import type { ProjectFile } from '../../core/model/types';
import { SPECIES, SPECIES_LABEL, speciesBlocked, speciesWeight, targetCount, type BirdsConfig, type PerchKind, type SpeciesId } from '../../core/birds/birds';
import { live, simAct, upd } from './RightPanel';

const MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
const PERCH_LABEL: Record<PerchKind, string> = { ledge: 'parapet / římsa', roof: 'střecha / komín', branch: 'větev', hedge: 'keř (kryt)', fence: 'plot', lamp: 'lampa' };
const SURF_LABEL = { paving: 'dlažba', lawn: 'trávník', soil: 'hlína', snow: 'sníh', leaves: 'listí' } as const;

export function BirdsProps({ p }: { p: ProjectFile }) {
  useSimTick();
  const b = p.birds!, st = store.sim.sim?.state.birds, W = p.scene.width, H = p.scene.height;
  const setB = (label: string, fn: (x: BirdsConfig) => void, rebuild = false) => (rebuild ? upd : live)(label, (d) => { d.birds = { ...d.birds! }; fn(d.birds); });
  const ws = SPECIES.map((s) => (speciesBlocked(b, s) ? 0 : Math.max(0, b.species?.[s] ?? 50) * speciesWeight(b, s))), sum = ws.reduce((a, c) => a + c, 0);
  const counts = SPECIES.map((s) => st?.birds.filter((x) => x.sp === s && x.mode !== 'off').length ?? 0);
  return (
    <>
      <Section title="Nastavení">
        <Check label="Ptáci ve scéně" value={b.enabled !== false} onChange={(v) => setB('Ptáci zapnuto', (x) => { x.enabled = v; })} />
        <Row label="Celková hustota (×)" hint="Mění cílovou obsazenost; 0 = po odletu zůstane scéna prázdná"><NumField value={b.density ?? 1} min={0} max={3} step={0.1} onCommit={(v) => setB('Hustota ptáků', (x) => { x.density = v; })} /></Row>
        <Row label="Nejvíc jedinců naráz" hint="Počítá se v jedincích i při příletu celého hejna"><NumField value={b.max ?? 12} min={0} step={1} onCommit={(v) => setB('Mezní počet ptáků', (x) => { x.max = Math.round(v); })} /></Row>
        <div className="muted small">Cíl teď: {targetCount(p, b)} ptáků (podle hustoty, denní doby a sněžení); ve scéně {st?.birds.length ?? 0}.</div>
        <div className="crowd-mix"><div className="cm-title">Zastoupení druhů</div>
        {SPECIES.map((s, i) => { const why = speciesBlocked(b, s), v = b.species?.[s] ?? 50; return (
          <label key={s} className={`cm-row ${why ? 'off' : ''}`} title={why ?? `${SPECIES_LABEL[s]}: relativní zastoupení ${v}`}>
            <span className="cm-name">{SPECIES_LABEL[s]}</span>
            <input type="range" min={0} max={100} step={1} defaultValue={v} key={v} onPointerUp={(e) => setB(`Ptáci: ${SPECIES_LABEL[s]}`, (x) => { x.species = { ...(x.species ?? {}), [s]: Number((e.target as HTMLInputElement).value) }; })} />
            <span className="cm-val">{v}</span><span className="cm-pct">{why ? '—' : `${sum ? Math.round((ws[i] / sum) * 100) : 0} %`}</span>
            {why && <span className="cm-why">{why}</span>}
            {!why && <span className="cm-why" style={{ color: 'inherit', opacity: 0.6 }}>ve scéně {counts[i]}</span>}
          </label>
        ); })}</div>
        <Row label="Velikost skupin (×)" hint="Větší skupiny při stejném počtu jedinců = méně skupin"><NumField value={b.groupSize ?? 1} min={0.3} max={3} step={0.1} onCommit={(v) => setB('Velikost skupin', (x) => { x.groupSize = v; })} /></Row>
        <Row label="Četnost příletů a průletů (×)"><NumField value={b.flyby ?? 1} min={0.1} max={5} step={0.1} onCommit={(v) => setB('Četnost průletů', (x) => { x.flyby = v; })} /></Row>
        <Row label="Měsíc"><Select value={String(b.month ?? 12)} options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} onChange={(v) => setB('Měsíc', (x) => { x.month = Number(v); }, true)} /></Row>
        <Row label="Denní doba"><Select value={b.daytime ?? 'day'} options={[{ value: 'dawn', label: 'svítání' }, { value: 'day', label: 'den' }, { value: 'dusk', label: 'soumrak' }, { value: 'night', label: 'noc' }]} onChange={(v) => setB('Denní doba', (x) => { x.daytime = v as BirdsConfig['daytime']; }, true)} /></Row>
      </Section>
      <Section title={`Posedy (${b.perches.length})`}>
        <div className="muted small">Body táhněte na plátně (vybrat „Posedy ptáků“); bod země pod posedem se posune s ním (určuje hloubku a výšku).</div>
        {b.perches.map((q, i) => (
          <Row key={q.id} label={`${i + 1}. ${q.id}`}>
            <Select value={q.kind} options={(Object.keys(PERCH_LABEL) as PerchKind[]).map((k) => ({ value: k, label: PERCH_LABEL[k] }))} onChange={(v) => setB('Druh posedu', (x) => { x.perches = x.perches.map((r) => (r.id === q.id ? { ...r, kind: v as PerchKind } : r)); }, true)} />
            <NumField value={q.cap ?? 1} min={1} max={6} step={1} onCommit={(v) => setB('Kapacita posedu', (x) => { x.perches = x.perches.map((r) => (r.id === q.id ? { ...r, cap: Math.round(v) } : r)); }, true)} />
            <label className="check" title="Krytý (pod převisem) – v noci a při počasí přednost"><input type="checkbox" checked={!!q.covered} onChange={(e) => setB('Krytý posed', (x) => { x.perches = x.perches.map((r) => (r.id === q.id ? { ...r, covered: e.target.checked } : r)); }, true)} />kryt</label>
            <button className="icon" title="Odebrat posed" onClick={() => setB('Odebrání posedu', (x) => { x.perches = x.perches.filter((r) => r.id !== q.id); }, true)}>✕</button>
          </Row>
        ))}
        <div className="actions"><button onClick={() => setB('Přidání posedu', (x) => { const n = x.perches.length + 1; x.perches = [...x.perches, { id: `posed${n}_${Date.now() % 1000}`, x: W / 2, y: H * 0.5, gy: H * 0.55, kind: 'ledge', cap: 1 }]; }, true)}>＋ Posed</button>
          <button onClick={() => store.set({ selection: { kind: 'path', id: 'birds:perches' } })}>✎ Upravit na plátně</button></div>
      </Section>
      <Section title={`Plochy země (${b.grounds.length})`}>
        {b.grounds.map((g) => (
          <Row key={g.id} label={g.id}>
            <Select value={g.surface} options={(Object.keys(SURF_LABEL) as (keyof typeof SURF_LABEL)[]).map((k) => ({ value: k, label: SURF_LABEL[k] }))} onChange={(v) => setB('Podklad', (x) => { x.grounds = x.grounds.map((r) => (r.id === g.id ? { ...r, surface: v as typeof g.surface } : r)); }, true)} />
            <NumField value={g.food ?? 0.5} min={0} max={1} step={0.05} onCommit={(v) => setB('Potrava na ploše', (x) => { x.grounds = x.grounds.map((r) => (r.id === g.id ? { ...r, food: v } : r)); })} />
            <button className="icon" title="Upravit tvar na plátně" onClick={() => store.set({ selection: { kind: 'path', id: `birds:ground:${g.id}` } })}>✎</button>
            <button className="icon" title="Odebrat plochu" onClick={() => setB('Odebrání plochy', (x) => { x.grounds = x.grounds.filter((r) => r.id !== g.id); }, true)}>✕</button>
          </Row>
        ))}
        <div className="actions"><button onClick={() => setB('Přidání plochy země', (x) => { const id = `zem${x.grounds.length + 1}`, cx = W / 2, cy = H * 0.8; x.grounds = [...x.grounds, { id, surface: 'paving', food: 0.4, poly: [{ x: cx - 150, y: cy - 30 }, { x: cx + 150, y: cy - 30 }, { x: cx + 150, y: cy + 30 }, { x: cx - 150, y: cy + 30 }] }]; }, true)}>＋ Plocha země</button>
          {!b.sky && <button onClick={() => setB('Přidání oblohy', (x) => { x.sky = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H * 0.12 }, { x: 0, y: H * 0.12 }]; }, true)}>＋ Obloha (rorýsi)</button>}
          {b.sky && <button onClick={() => store.set({ selection: { kind: 'path', id: 'birds:sky' } })}>✎ Obloha</button>}</div>
      </Section>
      <Section title={`Krmítka (${b.feeders?.length ?? 0})`}>
        <div className="muted small">Samotné krmítko ptáky nevytváří – dostupní vrabci a koňadry ho mohou zvolit jako cíl. Zásoba v simulaci ubývá po porcích.</div>
        {(b.feeders ?? []).map((f) => { const fs = st?.feeders[f.id]; return (
          <Row key={f.id} label={f.id}>
            <Select value={f.type} options={[{ value: 'domek', label: 'domek na sloupku' }, { value: 'tubus', label: 'závěsný zásobník' }, { value: 'kosik', label: 'košík (lojové koule)' }]} onChange={(v) => setB('Typ krmítka', (x) => { x.feeders = (x.feeders ?? []).map((r) => (r.id === f.id ? { ...r, type: v as typeof f.type } : r)); }, true)} />
            <NumField value={Math.round((f.fill ?? 0.8) * 100)} min={0} max={100} step={5} onCommit={(v) => setB('Naplnění krmítka', (x) => { x.feeders = (x.feeders ?? []).map((r) => (r.id === f.id ? { ...r, fill: v / 100 } : r)); }, true)} />
            <span className="small muted">teď {fs ? Math.round(fs.fill * 100) : '–'} %</span>
            <button className="icon" title="Doplnit zásobu" onClick={() => { const s2 = store.sim.sim?.state.birds?.feeders[f.id]; if (s2) s2.fill = f.fill ?? 0.8; store.toast('info', 'Zásoba doplněna.', 1500); }}>⟳</button>
            <button className="icon" title="Odebrat krmítko" onClick={() => setB('Odebrání krmítka', (x) => { x.feeders = (x.feeders ?? []).filter((r) => r.id !== f.id); })}>✕</button>
          </Row>
        ); })}
        <div className="actions"><button onClick={() => setB('Přidání krmítka', (x) => { x.feeders = [...(x.feeders ?? []), { id: `krmitko${(x.feeders?.length ?? 0) + 1}`, type: 'domek', x: W / 2, y: H * 0.9, gy: H * 0.9, fill: 0.8 }]; }, true)}>＋ Krmítko</button>
          {(b.feeders?.length ?? 0) > 0 && <button onClick={() => store.set({ selection: { kind: 'path', id: 'birds:feeders' } })}>✎ Polohy</button>}</div>
      </Section>
      <Section title={`Voda (${b.waters?.length ?? 0}) a hnízda (${b.nests?.length ?? 0})`}>
        <Row label="Hnízdění v relaci" hint="Jedna fáze na celou relaci; auto = podle měsíce (březen–duben stavba, květen–červen krmení, červen–červenec vyvedená mláďata)"><Select value={b.nesting ?? 'auto'} options={[{ value: 'auto', label: 'podle měsíce' }, { value: 'off', label: 'vypnuto' }, { value: 'material', label: 'stavba (stébla)' }, { value: 'feeding', label: 'krmení mláďat' }, { value: 'fledged', label: 'vyvedená mláďata' }]} onChange={(v) => setB('Hnízdění', (x) => { x.nesting = v as BirdsConfig['nesting']; }, true)} /></Row>
        <Row label="Počasí pro ptáky" hint="Slabý déšť zpřístupní kosovi vlhkou půdu; silný déšť a vítr = méně přeletů, víc ptáků pod krytem"><Select value={b.weather ?? 'clear'} options={[{ value: 'clear', label: 'jasno / bez srážek' }, { value: 'drizzle', label: 'slabý déšť' }, { value: 'rain', label: 'silný déšť' }, { value: 'wind', label: 'nárazový vítr' }]} onChange={(v) => setB('Počasí pro ptáky', (x) => { x.weather = v as BirdsConfig['weather']; })} /></Row>
        {(b.waters ?? []).map((w) => (
          <Row key={w.id} label={`💧 ${w.id}`}>
            <label className="check" title="Zamrzlá louže – pití vypnuto (bez zaškrtnutí v zimě zamrzá automaticky)"><input type="checkbox" checked={w.frozen ?? ((b.month ?? 12) <= 2 || (b.month ?? 12) === 12)} onChange={(e) => setB('Zamrzlá louže', (x) => { x.waters = (x.waters ?? []).map((r) => (r.id === w.id ? { ...r, frozen: e.target.checked } : r)); })} />zamrzlá</label>
            <NumField value={w.r ?? 0.35} min={0.1} max={2} step={0.05} onCommit={(v) => setB('Velikost louže', (x) => { x.waters = (x.waters ?? []).map((r) => (r.id === w.id ? { ...r, r: v } : r)); })} />
            <button className="icon" title="Odebrat" onClick={() => setB('Odebrání vody', (x) => { x.waters = (x.waters ?? []).filter((r) => r.id !== w.id); }, true)}>✕</button>
          </Row>
        ))}
        {(b.nests ?? []).map((n) => (
          <Row key={n.id} label={`🪺 ${n.id}`}>
            <Select value={n.sp} options={SPECIES.map((s) => ({ value: s, label: SPECIES_LABEL[s] }))} onChange={(v) => setB('Druh u hnízda', (x) => { x.nests = (x.nests ?? []).map((r) => (r.id === n.id ? { ...r, sp: v as SpeciesId } : r)); }, true)} />
            <Select value={n.kind} options={[{ value: 'crevice', label: 'škvíra' }, { value: 'cavity', label: 'dutina' }, { value: 'box', label: 'budka' }, { value: 'bush', label: 'keř' }, { value: 'ledge', label: 'krytá římsa' }, { value: 'roofhole', label: 'otvor pod střechou' }]} onChange={(v) => setB('Typ hnízda', (x) => { x.nests = (x.nests ?? []).map((r) => (r.id === n.id ? { ...r, kind: v as typeof n.kind } : r)); }, true)} />
            <button className="icon" title="Odebrat" onClick={() => setB('Odebrání hnízda', (x) => { x.nests = (x.nests ?? []).filter((r) => r.id !== n.id); }, true)}>✕</button>
          </Row>
        ))}
        <div className="actions">
          <button onClick={() => setB('Přidání vody', (x) => { x.waters = [...(x.waters ?? []), { id: `voda${(x.waters?.length ?? 0) + 1}`, x: W / 2, y: H * 0.85, r: 0.35 }]; }, true)}>＋ Louže</button>
          <button onClick={() => setB('Přidání hnízda', (x) => { x.nests = [...(x.nests ?? []), { id: `hnizdo${(x.nests?.length ?? 0) + 1}`, x: W / 2, y: H * 0.4, gy: H * 0.5, sp: 'sparrow', kind: 'crevice' }]; }, true)}>＋ Hnízdo</button>
          {(b.waters?.length ?? 0) > 0 && <button onClick={() => store.set({ selection: { kind: 'path', id: 'birds:waters' } })}>✎ Voda</button>}
          {(b.nests?.length ?? 0) > 0 && <button onClick={() => store.set({ selection: { kind: 'path', id: 'birds:nests' } })}>✎ Hnízda</button>}
        </div>
      </Section>
      <Section title="Ladění – vynutit akci">
        <div className="actions">
          <button onClick={() => simAct((s) => s.birdNow('spawn'))}>Přílet skupiny</button>
          <button onClick={() => simAct((s) => s.birdNow('scare'))}>Vyrušit ptáky</button>
          <button onClick={() => simAct((s) => s.birdNow('feeder'))}>Ke krmítku</button>
          <button onClick={() => simAct((s) => s.birdNow('song'))}>Zpěv</button>
          <button onClick={() => simAct((s) => s.birdNow('swifts'))}>Rorýsi</button>
          <button onClick={() => simAct((s) => s.birdNow('nest'))}>Hnízdo</button>
          <button onClick={() => simAct((s) => s.birdNow('drink'))}>Pití</button>
          <button onClick={() => simAct((s) => s.birdNow('berry'))}>Bobule</button>
          <button onClick={() => simAct((s) => s.birdNow('leaf'))}>List</button>
          <button onClick={() => simAct((s) => s.birdNow('court'))}>Námluvy</button>
          <button onClick={() => simAct((s) => s.birdNow('hole'))}>Rorýs do otvoru</button>
        </div>
        <div className="muted small">V běžném přehrávání mohou celé minuty projít bez mimořádné události.</div>
      </Section>
    </>
  );
}
export type { SpeciesId };

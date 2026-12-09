/**
 * Panel „Činnosti ve scéně“: seznam všeho, co ve scéně běží (procházky, bobování, traktor, doprava,
 * úklid, epizody, zóny…). Po kliknutí se zobrazí všechna nastavení činnosti a na plátně se zvýrazní
 * její zóna působení (plochy, trasy, body). Upravitelné trasy se otevřou tlačítkem „Upravit trasu“.
 */
import { store, useEditor, useSimTick } from '../store';
import { Row, NumField, Section, Check, Select } from './fields';
import type { ProjectFile } from '../../core/model/types';
import { sceneActivities, type SceneActivity } from '../sceneActivities';
import { editPaths, pathPts, removableLabel } from '../editPaths';
import { removePathFeature } from '../ops';
import { ZoneProps, HillProps, PlowProps, live, simAct, upd } from './RightPanel';
import { CrowdMix } from './CrowdMix';
import { HorseSleighProps } from './HorseSleighPanel';
import { BirdsProps } from './BirdsPanel';
import { CozyProps, NEW_COZY } from './CozyPanel';

/** dvojice od–do (s) */
function Pair({ label, hint, v, def, min = 0, step = 5, onSet }: { label: string; hint?: string; v: [number, number] | undefined; def: [number, number]; min?: number; step?: number; onSet: (x: [number, number]) => void }) {
  const [a, b] = v ?? def;
  return (
    <Row label={label} hint={hint}>
      <NumField value={a} min={min} step={step} onCommit={(x) => onSet([Math.min(x, b), b])} />
      <NumField value={b} min={min} step={step} onCommit={(x) => onSet([a, Math.max(x, a)])} />
    </Row>
  );
}
const Num = ({ label, hint, v, min = 0, max, step = 1, onSet }: { label: string; hint?: string; v: number; min?: number; max?: number; step?: number; onSet: (x: number) => void }) => (
  <Row label={label} hint={hint}><NumField value={v} min={min} max={max} step={step} onCommit={onSet} /></Row>
);

export function ActivityList({ p }: { p: ProjectFile }) {
  const sel = useEditor((s) => s.selection);
  const list = sceneActivities(p);
  return (
    <Section title={`Činnosti ve scéně (${list.length})`}>
      <div className="muted small">Klikněte na činnost – zobrazí se její nastavení a na plátně se zvýrazní zóna působení.</div>
      <div className="activity-list">
        {list.map((a) => (
          <button key={a.id} className={`activity-item ${sel?.kind === 'activity' && sel.id === a.id ? 'sel' : ''}`} onClick={() => store.set({ selection: { kind: 'activity', id: a.id } })} title={a.desc}>
            <span className="ai-icon" style={{ background: a.color }}>{a.icon}</span><span className="ai-name">{a.name}</span>
          </button>
        ))}
      </div>
      {!p.birds && <div className="actions"><button onClick={() => upd('Přidání vrstvy ptáků', (d) => { d.birds = { enabled: true, density: 1, max: 12, month: 12, daytime: 'day', perches: [], grounds: [], feeders: [] }; })} title="Scéna zatím nemá značky pro ptáky – přidá se prázdná vrstva; posedy, plochy země a krmítka doplníte v panelu Ptáci">＋ Přidat ptáky</button></div>}
      {!p.cozy && <div className="actions"><button onClick={() => upd('Přidání útulnosti', (d) => { d.cozy = NEW_COZY(); })} title="Okna, záře, stmívání, rozsvěcení lamp a světýlka na stromku; okna pak najdete tlačítkem v panelu Útulnost">＋ Přidat útulnost</button></div>}
      <div className="actions"><button onClick={() => store.set({ activitiesOpen: false, selection: null })}>Zavřít seznam</button></div>
    </Section>
  );
}

function PathButtons({ p, a }: { p: ProjectFile; a: SceneActivity }) {
  // sdílená stopa (dva běžkaři po jedné stopě) je v editPaths jen jednou – najdi záznam se stejnými body
  const all = editPaths(p), key = (id: string) => JSON.stringify(pathPts(p, id) ?? null);
  const ids = [...new Set((a.paths ?? []).map((id) => (all.find((x) => x.id === id) ?? all.find((x) => key(x.id) === key(id)))?.id).filter((x): x is string => !!x))];
  if (!ids.length) return null;
  const rm = ids.find((id) => removableLabel(p, id));
  return <div className="actions">{ids.map((id) => { const e = all.find((x) => x.id === id)!; return <button key={id} onClick={() => store.set({ selection: { kind: 'path', id } })}>✎ Upravit trasu – {e.label.toLowerCase()}</button>; })}
    {rm && <button className="danger" onClick={() => { removePathFeature(rm); store.set({ selection: null, activitiesOpen: true }); }}>Odstranit {removableLabel(p, rm)}</button>}</div>;
}

export function ActivityProps({ p, id }: { p: ProjectFile; id: string }) {
  useSimTick();
  const a = sceneActivities(p).find((x) => x.id === id);
  const back = <div className="actions"><button onClick={() => store.set({ selection: null, activitiesOpen: true })}>← Seznam činností</button></div>;
  if (!a) return <Section title="Činnost">{back}<div className="muted small">Činnost už ve scéně není.</div></Section>;
  const head = (
    <Section title={`${a.icon} ${a.name}`}>
      {back}
      <p className="small">{a.desc}</p>
      <div className="muted small"><i className="sw" style={{ borderColor: a.color, display: 'inline-block', width: 12, height: 8, border: '2px solid', marginRight: 4 }} />Zóna působení je zvýrazněná na plátně{a.zones.length ? '' : ' (tato činnost nemá vymezenou plochu)'}.</div>
      <PathButtons p={p} a={a} />
    </Section>
  );
  let body: React.ReactNode = null;
  const st = p.street;
  switch (a.kind) {
    case 'crowd': {
      const c = p.crowd ?? {};
      const set = (label: string, fn: (q: NonNullable<ProjectFile['crowd']>) => void) => upd(label, (d) => { d.crowd = { ...(d.crowd ?? {}) }; fn(d.crowd); });
      body = (
        <Section title="Nastavení">
          <Num label="Chodci (počet osob)" hint="Bez horní hranice – chybějící postavy se doplní" v={c.walkersN ?? 0} onSet={(v) => set('Počet chodců', (q) => { q.walkersN = Math.round(v); })} />
          <Num label="Lidé se psem" v={c.dogs ?? 0} onSet={(v) => set('Počet psů', (q) => { q.dogs = Math.round(v); })} />
          <Num label="Kočky" v={c.cats ?? p.cats?.length ?? 0} onSet={(v) => set('Počet koček', (q) => { q.cats = Math.round(v); })} />
          {p.rink && <Num label="Bruslaři" v={c.skatersN ?? 0} onSet={(v) => set('Počet bruslařů', (q) => { q.skatersN = Math.round(v); })} />}
          <Num label="Rychlost chůze (×)" v={c.walkSpeed ?? 1} min={0.5} max={1.6} step={0.05} onSet={(v) => live('Rychlost chodců', (d) => { d.crowd = { ...(d.crowd ?? {}), walkSpeed: v }; })} />
          <div className="muted small">Trasy chůze se kreslí nástrojem „Trasa“ (body a spojnice).</div>
          <CrowdMix />
        </Section>
      );
      break;
    }
    case 'birds': body = <BirdsProps p={p} />; break;
    case 'cozy': body = <CozyProps p={p} />; break;
    case 'carol': body = (
      <Section title="Zpěváci">
        <div className="muted small">Polohu zpěváka posunete výběrem postavy na plátně; role, oblečení a směr pohledu jsou v jejích vlastnostech (pole „carol“). Zpěváky lze odebrat smazáním postav.</div>
        {p.characters.filter((c) => c.routine === 'caroler' && c.carol).map((c) => (
          <Row key={c.id} label={c.name}>
            <Select value={c.carol!.role} options={[{ value: 'book', label: 'zpěvník' }, { value: 'lantern', label: 'lucerna na tyči' }, { value: 'bell', label: 'zvonek' }]} onChange={(v) => upd('Role zpěváka', (d) => { const x = d.characters.find((q) => q.id === c.id)!; x.carol = { ...x.carol!, role: v as 'book' | 'lantern' | 'bell' }; })} />
          </Row>
        ))}
      </Section>
    ); break;
    case 'zone': body = <ZoneProps id={String(a.ref)} p={p} />; break;
    case 'hill': body = <HillProps p={p} />; break;
    case 'plow': body = <PlowProps p={p} />; break;
    case 'horse': body = <HorseSleighProps p={p} />; break;
    case 'episode': {
      const e = p.episodes!.find((x) => x.id === a.ref)!;
      const set = (label: string, fn: (x: typeof e) => void) => upd(label, (d) => fn(d.episodes!.find((x) => x.id === e.id)!));
      body = (
        <Section title="Nastavení">
          <Num label="První start (s)" hint="Za kolik sekund po startu scény" v={e.firstAt ?? 60} onSet={(v) => set('První start', (x) => { x.firstAt = Math.max(0, v); })} />
          <Pair label="Pauza mezi opakováními od–do (s)" v={e.interval} def={[60, 120]} onSet={(v) => set('Interval', (x) => { x.interval = v; })} />
          <Row label="Herci"><span className="small">{e.actors.map((id) => p.characters.find((c) => c.id === id)?.name ?? id).join(', ')}</span></Row>
          <div className="actions"><button onClick={() => simAct((s) => s.episodeNow(e.id))}>Spustit teď</button></div>
        </Section>
      );
      break;
    }
    case 'traffic': body = st && (
      <Section title="Nastavení">
        <Pair label="Mezery mezi auty od–do (s)" v={st.gap} def={[6, 24]} min={1} step={1} onSet={(v) => upd('Mezery aut', (d) => { d.street!.gap = v; })} />
        <Num label="Rychlost (m/s)" v={st.speed ?? 7.5} min={1} step={0.5} onSet={(v) => upd('Rychlost aut', (d) => { d.street!.speed = v; })} />
        <Num label="Podíl aut, která zaparkují (%)" v={Math.round((st.parkShare ?? 0.3) * 100)} min={0} max={100} step={5} onSet={(v) => upd('Parkování', (d) => { d.street!.parkShare = v / 100; })} />
        <Pair label="Odjezd zaparkovaného auta každých (s)" v={st.departEvery} def={[70, 150]} onSet={(v) => upd('Odjezdy', (d) => { d.street!.departEvery = v; })} />
        <Num label="Sníh na autech (×)" v={st.snowRate ?? 1} min={0} step={0.1} onSet={(v) => upd('Sníh na autech', (d) => { d.street!.snowRate = v; })} />
        <Num label="Sníh na vozovce na začátku (0–1)" v={st.roadSnow ?? 0.55} min={0} max={1} step={0.05} onSet={(v) => upd('Sníh na vozovce', (d) => { d.street!.roadSnow = v; })} />
        <div className="actions"><button onClick={() => simAct((s) => s.departNow())}>Ometání a odjezd teď</button></div>
      </Section>
    ); break;
    case 'truck': body = st?.plowTruck && (
      <Section title="Nastavení">
        <Num label="První průjezd (s)" v={st.plowTruck.first ?? 150} onSet={(v) => upd('Shrnovák: první průjezd', (d) => { d.street!.plowTruck = { ...d.street!.plowTruck, first: v }; })} />
        <Pair label="Interval od–do (s)" v={st.plowTruck.every} def={[240, 420]} onSet={(v) => upd('Shrnovák: interval', (d) => { d.street!.plowTruck = { ...d.street!.plowTruck, every: v }; })} />
        <Num label="Rychlost (m/s)" v={st.plowTruck.speed ?? 4.2} min={1} step={0.2} onSet={(v) => upd('Shrnovák: rychlost', (d) => { d.street!.plowTruck = { ...d.street!.plowTruck, speed: v }; })} />
        <div className="actions"><button onClick={() => simAct((s) => s.streetPlowNow())}>Projet teď</button></div>
      </Section>
    ); break;
    case 'tow': body = st?.tow && (
      <Section title="Nastavení">
        <Num label="První pokus (s)" v={st.tow.first ?? 420} onSet={(v) => upd('Vyproštění: první', (d) => { d.street!.tow!.first = v; })} />
        <Pair label="Interval od–do (s)" v={st.tow.every} def={[600, 900]} onSet={(v) => upd('Vyproštění: interval', (d) => { d.street!.tow!.every = v; })} />
        <div className="muted small">Událost začne jen při dost vysoké závěji (roste za sněžení).</div>
        <div className="actions"><button onClick={() => simAct((s) => s.towNow())}>Spustit teď</button></div>
      </Section>
    ); break;
    case 'clearing': {
      const i = Number(a.ref), single = !!p.clearing, get = (d: ProjectFile) => (single ? (i === 0 ? d.clearing! : d.clearings![i - 1]) : d.clearings![i]), c = get(p);
      body = (
        <Section title="Nastavení">
          <Num label="První úklid (s)" v={c.firstDelay ?? 0} onSet={(v) => upd('Úklid: první', (d) => { get(d).firstDelay = v; })} />
          <Pair label="Pauza mezi úklidy od–do (s)" v={c.repeat} def={[600, 1200]} onSet={(v) => upd('Úklid: pauza', (d) => { get(d).repeat = v; })} />
          <div className="actions"><button onClick={() => simAct((s) => s.clearingNow())}>Uklidit teď</button></div>
        </Section>
      );
      break;
    }
    case 'sled': body = (
      <Section title="Nastavení">
        <Num label="První jízda (s)" v={p.sled!.firstDelay ?? 0} onSet={(v) => upd('Sáně: první', (d) => { d.sled!.firstDelay = v; })} />
        <div className="actions"><button onClick={() => simAct((s) => s.sledNow())}>Spustit teď</button></div>
      </Section>
    ); break;
    case 'pram': body = (
      <Section title="Nastavení">
        <Num label="První příchod (s)" v={p.pram!.firstDelay ?? 0} onSet={(v) => upd('Kočárek: první', (d) => { d.pram!.firstDelay = v; })} />
        <Pair label="Interval od–do (s)" v={p.pram!.interval} def={[240, 480]} onSet={(v) => upd('Kočárek: interval', (d) => { d.pram!.interval = v; })} />
        <Num label="Zastavení u bodu č." v={p.pram!.stopAt + 1} min={1} max={p.pram!.path.length} onSet={(v) => upd('Kočárek: zastavení', (d) => { d.pram!.stopAt = Math.round(v) - 1; })} />
        <div className="actions"><button onClick={() => simAct((s) => s.pramNow())}>Spustit teď</button></div>
      </Section>
    ); break;
    case 'rink': {
      const ev = p.rink!.events ?? {};
      const rate = (label: string, key: 'fallRate' | 'jumpRate' | 'arabesqueRate') => <Num label={`${label} (×, 0 = vypnuto)`} v={ev[key] ?? 1} min={0} max={4} step={0.25} onSet={(v) => live(`Kluziště: ${label}`, (d) => { d.rink!.events = { ...(d.rink!.events ?? {}), [key]: v }; })} />;
      body = <Section title="Nastavení">{rate('Pády', 'fallRate')}{rate('Skoky', 'jumpRate')}{rate('Holubičky', 'arabesqueRate')}<Check label="Kreslit mantinel" value={p.rink!.boards !== false} onChange={(v) => upd('Mantinel', (d) => { d.rink!.boards = v; })} /></Section>;
      break;
    }
    case 'tram': body = (
      <Section title="Nastavení">
        <Pair label="Interval od–do (s)" v={p.tram!.interval} def={[120, 240]} onSet={(v) => upd('Tramvaj: interval', (d) => { d.tram!.interval = v; })} />
        <Num label="Cestovní rychlost (m/s)" v={p.tram!.cruise ?? 6} min={1} step={0.5} onSet={(v) => upd('Tramvaj: rychlost', (d) => { d.tram!.cruise = v; })} />
        <Num label="Zastávka (x)" v={p.tram!.stopX} step={10} onSet={(v) => upd('Tramvaj: zastávka', (d) => { d.tram!.stopX = v; })} />
        <div className="actions"><button onClick={() => simAct((s) => s.tramNow())}>Přijet teď</button></div>
      </Section>
    ); break;
    case 'tram3d': {
      const c = p.tram3d!, L = (d: ProjectFile, i: number) => d.tram3d!.lines[i];
      body = (
        <>
          <Section title="Provoz">
            <Num label="Nejvýš vozů naráz" v={c.maxActive ?? 2} min={1} max={4} onSet={(v) => upd('Tramvaje: max. vozů', (d) => { d.tram3d!.maxActive = Math.round(v); })} />
            <Num label="Rozjezd (m/s²)" v={c.accel ?? 0.42} min={0.1} max={1.5} step={0.02} onSet={(v) => upd('Tramvaje: rozjezd', (d) => { d.tram3d!.accel = v; })} />
            <Num label="Brzdění (m/s²)" v={c.decel ?? 0.45} min={0.1} max={1.5} step={0.02} onSet={(v) => upd('Tramvaje: brzdění', (d) => { d.tram3d!.decel = v; })} />
          </Section>
          {c.lines.map((l, i) => (
            <Section key={l.id} title={l.name}>
              <Check label="Jezdí" value={l.enabled !== false} onChange={(v) => upd(`${l.name}: jezdí`, (d) => { L(d, i).enabled = v; })} />
              <Num label="První příjezd (s)" v={l.firstAt} onSet={(v) => upd(`${l.name}: první příjezd`, (d) => { L(d, i).firstAt = v; })} />
              <Pair label="Interval od–do (s)" v={l.interval} def={[100, 160]} min={20} onSet={(v) => upd(`${l.name}: interval`, (d) => { L(d, i).interval = v; })} />
              <Pair label="Rychlost od–do (m/s)" v={l.cruise} def={[2.5, 4.5]} min={0.5} step={0.5} onSet={(v) => upd(`${l.name}: rychlost`, (d) => { L(d, i).cruise = v; })} />
              {l.stopS !== undefined && <>
                <Pair label="Pobyt v zastávce od–do (s)" v={l.dwell} def={[15, 25]} min={5} step={1} onSet={(v) => upd(`${l.name}: pobyt`, (d) => { L(d, i).dwell = v; })} />
                <Pair label="Vystupující od–do" v={l.alight} def={[1, 3]} step={1} onSet={(v) => upd(`${l.name}: výstup`, (d) => { L(d, i).alight = [Math.round(v[0]), Math.round(v[1])]; })} />
                <Pair label="Nastupující od–do" hint="nastoupí jen ti, kdo na zastávce čekají" v={l.board} def={[0, 3]} step={1} onSet={(v) => upd(`${l.name}: nástup`, (d) => { L(d, i).board = [Math.round(v[0]), Math.round(v[1])]; })} />
              </>}
              <div className="actions"><button onClick={() => simAct((s) => s.tram3dNow(l.id))}>Přijet teď</button></div>
            </Section>
          ))}
        </>
      );
      break;
    }
    case 'bakery': body = <Section title="Nastavení"><div className="actions"><button onClick={() => simAct((s) => s.bakerNow())}>Pekař vyjde teď</button></div></Section>; break;
  }
  return <>{head}{body}</>;
}

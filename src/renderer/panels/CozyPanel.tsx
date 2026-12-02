/**
 * Panel „Útulnost“: zapnutí a síla efektů, stmívání (modrá hodina), rozsvěcení lamp, světýlka na
 * stromku, siluety za záclonou, pata fasád (záře pod okny), seznam oken a jejich automatické nalezení
 * v obrázku pozadí (teplé svítící sklo).
 */
import { store } from '../store';
import { Row, NumField, Section, Check, Select } from './fields';
import type { ProjectFile } from '../../core/model/types';
import { detectWindows, type CozyConfig } from '../../core/cozy/cozy';
import { live, upd } from './RightPanel';
import { MOODS, applyMood, resetMood, type MoodId } from '../../core/cozy/moods';

export const NEW_COZY = (): CozyConfig => ({ enabled: true, intensity: 0.6, windows: [], dusk: { enabled: true, seconds: 300, strength: 0.5 }, lampIgnite: true, treeLights: true, silhouettes: true, air: { snowLayers: true, flakeGlow: true, breath: true, haze: 0.4, fog: 0.35 } });

function findWindows(p: ProjectFile) {
  const id = p.scene.backgroundAssetId, im = id ? (store.images.get(id) as (CanvasImageSource & { width: number; height: number }) | null | undefined) : null;
  if (!im) { store.toast('warn', 'Scéna nemá načtený obrázek pozadí.', 3500); return; }
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d')!; x.drawImage(im, 0, 0);
  const found = detectWindows(x.getImageData(0, 0, im.width, im.height).data, im.width, im.height, p.scene.width / im.width, p.scene.height / im.height);
  upd('Nalezení oken', (d) => {
    const keep = (d.cozy?.windows ?? []).filter((w) => !w.id.startsWith('o')); // ručně přidaná okna zůstanou
    const fresh = found.filter((w) => !keep.some((e) => w.x < e.x + e.w && e.x < w.x + w.w && w.y < e.y + e.h && e.y < w.y + w.h));
    d.cozy = { ...(d.cozy ?? NEW_COZY()), windows: [...fresh, ...keep] };
  });
  store.toast('info', `Nalezeno oken: ${found.length}`, 3000);
}

export function CozyProps({ p }: { p: ProjectFile }) {
  const c = p.cozy!, W = p.scene.width, H = p.scene.height;
  const set = (label: string, fn: (x: CozyConfig) => void) => live(label, (d) => { d.cozy = { ...d.cozy! }; fn(d.cozy); });
  const dusk = c.dusk ?? { enabled: false };
  return (
    <>
      <Section title="Nálada">
        <Row label="Předvolba" hint="Jedním výběrem nastaví světlo, stmívání, okna, vzduch, sněžení, tempo a počet lidí (vůči původní hodnotě scény)">
          <Select value={c.mood ?? ''} options={[{ value: '', label: '— vlastní —' }, ...MOODS.map((m) => ({ value: m.id, label: m.label }))]} onChange={(v) => { if (v) upd(`Nálada: ${MOODS.find((m) => m.id === v)?.label}`, (d) => applyMood(d, v as MoodId)); }} />
        </Row>
        {c.mood && <div className="muted small">{MOODS.find((m) => m.id === c.mood)?.desc}</div>}
        {c.moodBase && <div className="actions"><button onClick={() => upd('Původní nálada scény', (d) => resetMood(d))} title="Vrátí světlo, sněžení, tempo a počet lidí na hodnoty před první volbou nálady">↺ Původní nastavení scény</button></div>}
      </Section>
      <Section title="Nastavení">
        <Check label="Útulnost zapnuta" value={c.enabled !== false} onChange={(v) => set('Útulnost zapnuto', (x) => { x.enabled = v; })} />
        <Row label="Síla efektů (0–1)" hint="0,6 = jemné; ovlivní záři oken, svíčky, televize, siluety, stmívání i světýlka"><NumField value={c.intensity ?? 0.6} min={0} max={1} step={0.05} onCommit={(v) => set('Síla útulnosti', (x) => { x.intensity = v; })} /></Row>
        <Check label="Stmívání (modrá hodina)" value={dusk.enabled !== false && !!c.dusk} onChange={(v) => set('Stmívání', (x) => { x.dusk = { ...(x.dusk ?? { seconds: 300, strength: 0.5 }), enabled: v }; })} />
        {c.dusk && dusk.enabled !== false && <>
          <Row label="Délka stmívání (s)" hint="Za jak dlouho od začátku scény je stmívání plné; okna se během něj postupně rozsvěcují"><NumField value={dusk.seconds ?? 300} min={10} max={3600} step={10} onCommit={(v) => set('Délka stmívání', (x) => { x.dusk = { ...x.dusk!, seconds: v }; })} /></Row>
          <Row label="Síla stmívání (0–1)"><NumField value={dusk.strength ?? 0.5} min={0} max={1} step={0.05} onCommit={(v) => set('Síla stmívání', (x) => { x.dusk = { ...x.dusk!, strength: v }; })} /></Row>
        </>}
        <Check label="Lampy se na začátku rozsvítí (s bliknutím)" value={!!c.lampIgnite} onChange={(v) => set('Rozsvěcení lamp', (x) => { x.lampIgnite = v; })} />
        <Check label="Světýlka na vánočním stromku" value={c.treeLights !== false && !!c.treeLights} onChange={(v) => set('Světýlka na stromku', (x) => { x.treeLights = v; })} />
        <Check label="Rozmazané postavy za záclonou" value={c.silhouettes !== false} onChange={(v) => set('Siluety v oknech', (x) => { x.silhouettes = v; })} />
        <Row label="Pata fasád (y)" hint="Výška chodníku u domů – záře z oken přízemí a výloh dopadá sem; prázdné = bez záře na zemi"><NumField value={c.groundY ?? 0} min={0} max={H} step={1} onCommit={(v) => set('Pata fasád', (x) => { x.groundY = v > 0 ? v : undefined; })} /></Row>
        <div className="muted small">Světýlka se kreslí na stromech, jejichž obrázek má body světýlek (vlastnost „sparkle“ assetu).</div>
      </Section>
      <Section title="Vzduch">
        <Check label="Sníh ve dvou vrstvách (vzdálené vločky za lidmi, velké měkké vločky v popředí)" value={!!c.air?.snowLayers} onChange={(v) => set('Vrstvy sněžení', (x) => { x.air = { ...x.air, snowLayers: v }; })} />
        <Check label="Vločky se třpytí ve světle lamp" value={!!c.air?.flakeGlow} onChange={(v) => set('Třpyt vloček', (x) => { x.air = { ...x.air, flakeGlow: v }; })} />
        <Check label="Pára z dechu kolemjdoucích" value={!!c.air?.breath} onChange={(v) => set('Pára z dechu', (x) => { x.air = { ...x.air, breath: v }; })} />
        <Row label="Opar v dálce (0–1)" hint="Světlý závoj nad obzorem a pomalu plující mlžné lavice; 0 = vypnuto"><NumField value={c.air?.haze ?? 0} min={0} max={1} step={0.05} onCommit={(v) => set('Opar v dálce', (x) => { x.air = { ...x.air, haze: v }; })} /></Row>
        <Row label="Prostorová mlha (0–1)" hint="Přízemní vrstvy mlhy v hloubce mezi postavami a objekty – co je dál, zahalí víc; cáry plují s větrem, kolem lamp se rozzáří. 0 = vypnuto, ~0,35 = lehká"><NumField value={c.air?.fog ?? 0} min={0} max={1} step={0.05} onCommit={(v) => set('Prostorová mlha', (x) => { x.air = { ...x.air, fog: v }; })} /></Row>
        <div className="muted small">Vrstvy a třpyt se projeví jen při zapnutém sněžení.</div>
      </Section>
      <Section title="Vizuální jednota">
        <Row label="Sladění barev postav (0–1)" hint="Nádech barvy okolního pozadí a opar u vzdálených postav (nižší kontrast, světlejší a chladnější); 0 = vypnuto"><NumField value={c.unity?.grade ?? 0} min={0} max={1} step={0.05} onCommit={(v) => set('Sladění barev postav', (x) => { x.unity = { ...x.unity, grade: v }; })} /></Row>
        <Check label="Měkké kontaktní stíny" value={!!c.unity?.shadows} onChange={(v) => set('Měkké stíny', (x) => { x.unity = { ...x.unity, shadows: v }; })} />
        <Check label="Změkčit obrysy vzdálených postav" value={!!c.unity?.soft} onChange={(v) => set('Změkčení obrysů', (x) => { x.unity = { ...x.unity, soft: v }; })} />
      </Section>
      <Section title="Tempo a lavičky">
        <Check label="Klidné tempo (zastavení, lavičky, pomalejší chůze)" value={!!c.pace && c.pace.enabled !== false} onChange={(v) => upd('Tempo', (d) => { d.cozy = { ...d.cozy!, pace: { pauses: 0.4, feed: 0.5, sit: 0.2, slow: true, benches: [], ...(d.cozy!.pace ?? {}), enabled: v } }; })} />
        {c.pace && c.pace.enabled !== false && <>
          <Row label="Zastavení na trase (0–1)" hint="Šance, že se procházející po cestě zastaví (podívá se do okna, na strom, do sněžení)"><NumField value={c.pace.pauses ?? 0.4} min={0} max={1} step={0.05} onCommit={(v) => upd('Zastavení na trase', (d) => { d.cozy = { ...d.cozy!, pace: { ...d.cozy!.pace!, pauses: v } }; })} /></Row>
          <Row label="Zajít si sednout (0–1)"><NumField value={c.pace.sit ?? 0.2} min={0} max={1} step={0.05} onCommit={(v) => upd('Sednutí na lavičku', (d) => { d.cozy = { ...d.cozy!, pace: { ...d.cozy!.pace!, sit: v } }; })} /></Row>
          <Row label="Krmení ptáků z lavičky (0–1)" hint="Šance, že sedící rozhazuje drobky – holubi a vrabci se slétnou; jen s vrstvou ptáků"><NumField value={c.pace.feed ?? 0.5} min={0} max={1} step={0.05} onCommit={(v) => upd('Krmení ptáků', (d) => { d.cozy = { ...d.cozy!, pace: { ...d.cozy!.pace!, feed: v } }; })} /></Row>
          <Row label="Tichý režisér: nejvýš zastavených naráz" hint="Klidné chvilky se nekupí – scéna dýchá"><NumField value={c.pace.maxPauses ?? 2} min={1} max={6} step={1} onCommit={(v) => upd('Nejvýš zastavených naráz', (d) => { d.cozy = { ...d.cozy!, pace: { ...d.cozy!.pace!, maxPauses: Math.round(v) } }; })} /></Row>
          <Row label="Rozestup začátků zastavení (s)"><NumField value={c.pace.gap ?? 4} min={0} max={60} step={1} onCommit={(v) => upd('Rozestup zastavení', (d) => { d.cozy = { ...d.cozy!, pace: { ...d.cozy!.pace!, gap: v } }; })} /></Row>
          <Check label="Ve sněžení a za soumraku pomalejší chůze" value={!!c.pace.slow} onChange={(v) => upd('Pomalejší chůze', (d) => { d.cozy = { ...d.cozy!, pace: { ...d.cozy!.pace!, slow: v } }; })} />
          <Row label="Lavičky" hint="Objekty s místy k sezení (body „seat“); lavička kluziště se používá vždy">
            <Select value="" options={[{ value: '', label: `${(c.pace.benches ?? []).length} vybráno – přidat…` }, ...p.objects.filter((o) => o.interaction?.points.some((q) => q.kind === 'seat') && !(c.pace!.benches ?? []).includes(o.id) && o.id !== p.rink?.entry?.benchId).map((o) => ({ value: o.id, label: o.name }))]} onChange={(v) => v && upd('Lavička', (d) => { d.cozy = { ...d.cozy!, pace: { ...d.cozy!.pace!, benches: [...(d.cozy!.pace!.benches ?? []), v] } }; })} />
          </Row>
          {(c.pace.benches ?? []).map((id) => <Row key={id} label={p.objects.find((o) => o.id === id)?.name ?? id}><button className="icon" title="Odebrat lavičku" onClick={() => upd('Odebrání lavičky', (d) => { d.cozy = { ...d.cozy!, pace: { ...d.cozy!.pace!, benches: (d.cozy!.pace!.benches ?? []).filter((x) => x !== id) } }; })}>✕</button></Row>)}
        </>}
      </Section>
      <Section title={`Kočky za oknem (${c.cats?.length ?? 0})`}>
        <div className="muted small">Kočka sedí na vnitřním parapetu rozsvíceného okna (silueta proti světlu), rozhlíží se a občas se olizuje.</div>
        {(c.cats ?? []).map((k, i) => (
          <Row key={i} label={`${i + 1}.`}>
            <Select value={k.window} options={c.windows.filter((w) => w.kind === 'room').map((w) => ({ value: w.id, label: w.id }))} onChange={(v) => set('Okno kočky', (x) => { x.cats = (x.cats ?? []).map((q, j) => (j === i ? { ...q, window: v } : q)); })} />
            <NumField value={k.u ?? 0.5} min={0.1} max={0.9} step={0.05} onCommit={(v) => set('Poloha kočky', (x) => { x.cats = (x.cats ?? []).map((q, j) => (j === i ? { ...q, u: v } : q)); })} />
            <button className="icon" title="Otočit" onClick={() => set('Směr kočky', (x) => { x.cats = (x.cats ?? []).map((q, j) => (j === i ? { ...q, dir: (q.dir ?? 1) > 0 ? -1 : 1 } : q)); })}>⇄</button>
            <button className="icon" title="Odebrat kočku" onClick={() => set('Odebrání kočky', (x) => { x.cats = (x.cats ?? []).filter((_, j) => j !== i); })}>✕</button>
          </Row>
        ))}
        {c.windows.some((w) => w.kind === 'room') && <div className="actions"><button onClick={() => set('Přidání kočky', (x) => { const w = x.windows.find((q) => q.kind === 'room')!; x.cats = [...(x.cats ?? []), { window: w.id, u: 0.4, dir: 1 }]; })}>＋ Kočka</button></div>}
      </Section>
      <Section title={`Okna (${c.windows.length})`}>
        <div className="muted small">Okno = obdélník svítícího skla. Efekty se kreslí jen na teplé sklo v pozadí, rám zůstane. Na plátně se táhne levý horní roh.</div>
        <div className="actions">
          <button onClick={() => findWindows(p)} title="Najde v obrázku pozadí teplá svítící okna; ručně přidaná okna zůstanou">🔍 Najít okna automaticky</button>
          <button onClick={() => upd('Přidání okna', (d) => { d.cozy = { ...d.cozy!, windows: [...d.cozy!.windows, { id: `okno${Date.now() % 100000}`, x: W / 2 - 20, y: H * 0.4, w: 40, h: 60, kind: 'room' }] }; })}>＋ Okno</button>
          <button onClick={() => store.set({ selection: { kind: 'path', id: 'cozy:windows' } })}>✎ Upravit na plátně</button>
        </div>
        {c.windows.map((w, i) => (
          <Row key={w.id} label={`${i + 1}. ${w.id}`}>
            <Select value={w.kind} options={[{ value: 'room', label: 'okno' }, { value: 'shop', label: 'výloha' }]} onChange={(v) => set('Druh okna', (x) => { x.windows = x.windows.map((r) => (r.id === w.id ? { ...r, kind: v as 'room' | 'shop' } : r)); })} />
            <NumField value={w.w} min={4} max={600} step={1} onCommit={(v) => set('Šířka okna', (x) => { x.windows = x.windows.map((r) => (r.id === w.id ? { ...r, w: v } : r)); })} />
            <NumField value={w.h} min={4} max={400} step={1} onCommit={(v) => set('Výška okna', (x) => { x.windows = x.windows.map((r) => (r.id === w.id ? { ...r, h: v } : r)); })} />
            <button className="icon" title="Odebrat okno" onClick={() => upd('Odebrání okna', (d) => { d.cozy = { ...d.cozy!, windows: d.cozy!.windows.filter((r) => r.id !== w.id) }; })}>✕</button>
          </Row>
        ))}
      </Section>
    </>
  );
}

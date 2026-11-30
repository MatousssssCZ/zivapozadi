/**
 * Složení kolemjdoucích: posuvník relativní četnosti (0–100) pro každý typ chodce a vypočtený podíl
 * nově příchozích. Změna platí pro další příchozí (kdo už je v záběru, nese svou věc až do odchodu),
 * uloží se do nastavení davu scény. Nedostupný typ ukáže důvod a do podílů se nepočítá.
 */
import { useState } from 'react';
import { store, useEditor } from '../store';
import { CARRY_KINDS, CARRY_LABEL, CARRY_DEFAULT, carryWeights, carryShares, carryBlocked, type CarryKind } from '../../core/sim/carry';

export function CrowdMix({ compact = false }: { compact?: boolean }) {
  const p = useEditor((s) => s.project);
  const [drag, setDrag] = useState<{ k: CarryKind; v: number } | null>(null);
  if (!p) return null;
  const w = carryWeights(p), shown = drag ? { ...p, crowd: { ...(p.crowd ?? {}), mix: { ...w, [drag.k]: drag.v } } } : p;
  const { share, allZero } = carryShares(shown);
  const commit = (k: CarryKind, v: number) => { store.editLive('Složení kolemjdoucích', (q) => { q.crowd = { ...(q.crowd ?? {}), mix: { ...carryWeights(q), [k]: Math.round(v) } }; }); setDrag(null); };
  return (
    <div className={`crowd-mix ${compact ? 'compact' : ''}`}>
      <div className="cm-title">Složení kolemjdoucích</div>
      <div className="muted small">Posuvníky určují, jak často se jednotliví chodci objevují. Celkový počet lidí upravíš hustotou davu.</div>
      {CARRY_KINDS.map((k) => {
        const why = carryBlocked(p, k), v = drag?.k === k ? drag.v : w[k];
        return (
          <label key={k} className={`cm-row ${why ? 'off' : ''}`} title={why ?? `${CARRY_LABEL[k]}: relativní četnost ${v} (výchozí ${CARRY_DEFAULT[k]})`}>
            <span className="cm-name">{CARRY_LABEL[k]}</span>
            <input type="range" min={0} max={100} step={1} value={v} disabled={!!why}
              onChange={(e) => setDrag({ k, v: Number(e.target.value) })}
              onPointerUp={(e) => commit(k, Number((e.target as HTMLInputElement).value))}
              onKeyUp={(e) => commit(k, Number((e.target as HTMLInputElement).value))} />
            <span className="cm-val">{v}</span>
            <span className="cm-pct">{why ? '—' : `${Math.round(share[k] * 100)} %`}</span>
            {why && <span className="cm-why">{why}</span>}
          </label>
        );
      })}
      {allZero && <div className="small warn-text">Všechny váhy jsou nulové – přicházejí běžní chodci bez rekvizity.</div>}
      {(p.crowd?.walkersN ?? 1) === 0 && <div className="small warn-text">Hustota chodců je nulová – nikdo nepřichází.</div>}
      <div className="actions"><button onClick={() => store.editLive('Výchozí složení kolemjdoucích', (q) => { q.crowd = { ...(q.crowd ?? {}), mix: { ...CARRY_DEFAULT } }; })}>Obnovit výchozí složení</button></div>
    </div>
  );
}

/**
 * Náhled koně se saněmi (vývojový): neutrální pozadí, rychlost 1× / 0,5× / 0,25×, pauza a krokování
 * po snímcích, překážka v cestě (zastavení z libovolné fáze kroku), překryvy: kontakty, kostra,
 * dráhy kopyt, body uchycení, obálka spřežení a stav opora / švih pro LH, LF, RH, RF.
 */
import { useEffect, useRef, useState } from 'react';
import { createEmptyProject } from '../../core/model/defaults';
import { newTeamState, stepTeam, teamPoses, teamSecondary, routeAt, TEAM, type HorseSleighConfig, type TeamCtx, type TeamState } from '../../core/horse/team';
import { teamRoute } from '../../core/horse/route';
import { horsePose } from '../../core/horse/rig';
import { hoofOf, LEG_IDS } from '../../core/horse/gait';
import { drawHorse, drawHorseDebug, drawTeamTracks, HORSE_LOOKS } from '../../core/render/horseRender';
import { drawSleigh, sleighPoints } from '../../core/render/sleighRender';
import { toScreen } from '../../core/scene/camera';

const DT = 1 / 60;
const PHASE_CZ: Record<string, string> = { WAITING: 'čeká', PREPARE_START: 'příprava', STARTING: 'rozjezd', WALKING: 'chůze', STOPPING: 'zastavování', SETTLING: 'srovnání nohou', EXITED: 'odjel' };

export function HorseLab({ onBack }: { onBack: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [rate, setRate] = useState(0.25);
  const [paused, setPaused] = useState(false);
  const [zoom, setZoom] = useState(3);
  const [dir, setDir] = useState<'ltr' | 'rtl'>('ltr');
  const [look, setLook] = useState<'bay' | 'chestnut'>('bay');
  const [style, setStyle] = useState<'wine' | 'green'>('wine');
  const [ov, setOv] = useState({ contacts: true, skeleton: true, paths: true, attach: false, envelope: false, labels: true });
  const [block, setBlock] = useState(false);
  const S = useRef<{ ctx: TeamCtx | null; st: TeamState | null; t: number; acc: number; step: number; trail: { X: number; Z: number; H: number }[][]; info: string; obst: { X: number; Z: number } | null }>({ obst: null, ctx: null, st: null, t: 0, acc: 0, step: 0, trail: [[], [], [], []], info: '' });
  const live = useRef({ rate, paused, zoom, look, style, ov, block });
  live.current = { rate, paused, zoom, look, style, ov, block };
  const [, force] = useState(0);

  // nové spřežení při změně směru
  useEffect(() => {
    const p = createEmptyProject('náhled'); p.scene.depth = { enabled: true, yFar: 425, scaleFar: 0.27, yNear: 1080, scaleNear: 0.773 };
    const cfg: HorseSleighConfig = { path: [{ x: -600, y: 930 }, { x: 2600, y: 930 }], direction: dir, firstDelay: [0, 0], interval: [0, 0], speed: 0.8, decorations: true, passengers: 'coachman' };
    const r = teamRoute(p.scene, cfg), s = S.current;
    s.ctx = { t: 0, dt: DT, seed: 11, cfg, len: r.len, at: r.at, kAt: r.kAt, offscreen: () => false,
      blockers: () => {
        if (!live.current.block || !s.st || !s.ctx) { s.obst = null; return []; }
        if (!s.obst) { const { P, hd } = routeAt(s.ctx, s.st.dir, s.st.d), k = s.ctx.kAt(P); s.obst = { X: P.X + Math.cos(hd) * (TEAM.nose + 1.6) * k, Z: P.Z + Math.sin(hd) * (TEAM.nose + 1.6) * k }; }
        return [s.obst];
      },
      blocked: () => false, log: () => {} };
    s.st = newTeamState(s.ctx); s.t = 0; s.trail = [[], [], [], []];
    (s.ctx as { scene?: unknown }).scene = p.scene;
  }, [dir]);

  useEffect(() => {
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const s = S.current, L = live.current, c = cv.current; if (!c || !s.ctx || !s.st) return;
      let steps = 0;
      if (!L.paused) { s.acc += Math.min(0.1, (now - last) / 1000) * L.rate; steps = Math.floor(s.acc / DT); s.acc -= steps * DT; }
      if (s.step > 0) { steps += s.step; s.step = 0; }
      last = now;
      for (let i = 0; i < steps; i++) {
        s.t += DT; s.ctx.t = s.t; stepTeam(s.ctx, s.st);
        if (s.st.phase === 'EXITED') { s.st.until = s.t; s.st.prints = []; s.trail = [[], [], [], []]; }
        s.st.gait.legs.forEach((l, j) => { const tr = s.trail[j]; tr.push(hoofOf(l)); if (tr.length > 240) tr.shift(); });
      }
      const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      if (c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
      const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#d9d5dc'; g.fillRect(0, 0, c.width, c.height);
      const cfg = s.ctx.cfg, scene = (s.ctx as { scene?: import('../../core/model/types').SceneSettings }).scene!, rt = teamRoute(scene, cfg), cam = rt.cam, st = s.st;
      if (st.phase === 'EXITED') return;
      const ps = teamPoses(rt, st), sec = teamSecondary(st, s.t), hp = horsePose(ps.horse.P, ps.horse.hd, ps.horse.k, st.gait, s.t, sec.headUp);
      const hc = toScreen(cam, ps.horse.P), Z = L.zoom * dpr;
      g.setTransform(Z, 0, 0, Z, c.width / 2 - (hc.x - (st.dir > 0 ? 60 : -60)) * Z, c.height * 0.72 - hc.y * Z);
      // zem: čára trasy
      g.strokeStyle = 'rgba(120,110,130,0.35)'; g.lineWidth = 1 / L.zoom; g.beginPath(); g.moveTo(-1000, hc.y); g.lineTo(4000, hc.y); g.stroke();
      drawTeamTracks(g, cam, st.prints, st.runners, s.t, false, rt.kAt, rt.ppmAt);
      const l = { X: -Math.sin(ps.horse.hd), Z: Math.cos(ps.horse.hd) }, near: 1 | -1 = -(ps.horse.P.X * l.X + ps.horse.P.Z * l.Z) > 0 ? 1 : -1;
      const ppm = rt.ppmAt(ps.horse.P), sp = sleighPoints(cam, ps.sleigh);
      const handW = sp.seat([0.62, 0, 1.0]), hand = toScreen(cam, handW, handW.H);
      drawSleigh(g, cam, ps.sleigh, { style: L.style, decorations: true, gifts: false, t: s.t, ppm: rt.ppmAt(ps.sleigh.P), near, riders: [], blanket: false });
      drawHorse(g, cam, hp, { t: s.t, ppm, look: HORSE_LOOKS[L.look], near, decorations: true, ears: sec.ears, blink: sec.blink, swish: sec.swish, pivot: sp.pivot, single: sp.single, hands: [hand, hand], breath: 0 });
      if (s.obst) { const q = toScreen(cam, s.obst); g.fillStyle = '#e0303a'; g.fillRect(q.x - 3, q.y - 40, 6, 40); }
      if (L.ov.paths) s.trail.forEach((tr, j) => { g.strokeStyle = j % 2 ? 'rgba(255,120,40,0.8)' : 'rgba(40,160,255,0.8)'; g.lineWidth = 1.2 / L.zoom; g.beginPath(); tr.forEach((w, i) => { const q = toScreen(cam, w, w.H); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }); g.stroke(); });
      drawHorseDebug(g, cam, hp, ppm, { skeleton: L.ov.skeleton, contacts: L.ov.contacts, attach: L.ov.attach, labels: L.ov.labels }, st.gait.legs.map((x) => x.stance));
      if (L.ov.attach) for (const z of [1, -1] as const) for (const w of [sp.pivot(z), sp.single(z)]) { const q = toScreen(cam, w, w.H); g.strokeStyle = '#3df'; g.beginPath(); g.arc(q.x, q.y, 4 / L.zoom, 0, Math.PI * 2); g.stroke(); }
      if (L.ov.envelope) {
        const env = (P: { X: number; Z: number }, hd: number, k: number, b: number, f: number, h: number) => { const pts = [[b, -h], [f, -h], [f, h], [b, h]].map(([u, z]) => toScreen(cam, { X: P.X + k * (u * Math.cos(hd) - z * Math.sin(hd)), Z: P.Z + k * (u * Math.sin(hd) + z * Math.cos(hd)) })); g.strokeStyle = 'rgba(255,60,60,0.8)'; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.stroke(); };
        env(ps.horse.P, ps.horse.hd, ps.horse.k, -1.0, 2.2, 0.7); env(ps.sleigh.P, ps.sleigh.hd, ps.sleigh.k, -1.3, 1.3, 0.68);
      }
      const info = `${PHASE_CZ[st.phase]} · v ${(st.v / ps.horse.k).toFixed(2)} m/s · fáze ${((st.gait.phi % 1 + 1) % 1).toFixed(2)} · opora ${st.gait.legs.map((x, i) => `${LEG_IDS[i]}:${x.stance ? '■' : '□'}`).join(' ')}`;
      if (info !== s.info) { s.info = info; force((x) => x + 1); }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const chk = (k: keyof typeof ov, label: string) => <label className="check"><input type="checkbox" checked={ov[k]} onChange={(e) => setOv({ ...ov, [k]: e.target.checked })} /> {label}</label>;
  return (
    <div className="figure-lab">
      <div className="fl-side">
        <div className="fl-head"><h2>Kůň se saněmi</h2><button className="ghost" onClick={onBack} title="Zpět na postavy">✕</button></div>
        <label>Směr<div className="fl-row"><button className={dir === 'ltr' ? 'active' : ''} onClick={() => setDir('ltr')}>→</button><button className={dir === 'rtl' ? 'active' : ''} onClick={() => setDir('rtl')}>←</button></div></label>
        <label>Kůň<select value={look} onChange={(e) => setLook(e.target.value as 'bay' | 'chestnut')}><option value="bay">hnědák</option><option value="chestnut">ryzák</option></select></label>
        <label>Saně<select value={style} onChange={(e) => setStyle(e.target.value as 'wine' | 'green')}><option value="wine">vínové</option><option value="green">zelené</option></select></label>
        <div className="fl-row">
          <button onClick={() => setPaused(!paused)}>{paused ? '▶ Přehrát' : '⏸ Pauza'}</button>
          <button onClick={() => { setPaused(true); S.current.step = 1; }} title="Krok o 1 snímek (pozastaví)">⏭ Snímek</button>
          <button onClick={() => { setPaused(true); S.current.step = 6; }} title="Krok o 6 snímků">⏩ 6</button>
        </div>
        <div className="fl-row">{[1, 0.5, 0.25].map((r) => <button key={r} className={rate === r ? 'active' : ''} onClick={() => setRate(r)}>{r === 1 ? '1×' : `${r}×`}</button>)}</div>
        <div className="fl-row">{[1.5, 3, 5].map((z) => <button key={z} className={zoom === z ? 'active' : ''} onClick={() => setZoom(z)}>zoom {z}×</button>)}</div>
        <button className={block ? 'active' : ''} onClick={() => setBlock(!block)}>{block ? 'Odstranit překážku (rozjezd)' : 'Překážka v cestě (zastavit)'}</button>
        {chk('contacts', 'Kontakty kopyt')}{chk('skeleton', 'Kostra nohou')}{chk('paths', 'Dráhy kopyt')}{chk('attach', 'Body uchycení (oje, postraňky, opratě)')}{chk('envelope', 'Obálka spřežení')}{chk('labels', 'LH / LF / RH / RF – opora / švih')}
        <p className="muted small">{S.current.info}</p>
        <p className="muted small">Zelený kontakt = kopyto v opoře (musí stát na místě), oranžový = švih. Pořadí došlapů LH → LF → RH → RF, vždy aspoň dvě nohy na zemi.</p>
      </div>
      <canvas ref={cv} className="fl-canvas" />
    </div>
  );
}

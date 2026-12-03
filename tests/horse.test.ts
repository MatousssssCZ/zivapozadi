/**
 * Kůň se saněmi – akceptační testy ze zadání: pořadí došlapů, aspoň dvě opory, kotvy kopyt bez
 * klouzání, stálé délky článků a ojí, nezávislost na kroku simulace, zastavení v každé čtvrtině
 * cyklu (žádná noha nezamrzne ve vzduchu) a saně nikdy nenajedou do koně.
 */
import { describe, it, expect } from 'vitest';
import { createEmptyProject } from '../src/core/model/defaults';
import { newTeamState, stepTeam, routeAt, sleighFollow, TEAM, type HorseSleighConfig, type TeamCtx, type TeamState } from '../src/core/horse/team';
import { teamRoute } from '../src/core/horse/route';
import { horsePose, FORE, HIND } from '../src/core/horse/rig';
import { LEG_IDS, stanceCount, DUTY } from '../src/core/horse/gait';
import { TUG } from '../src/core/horse/rig';

function setup(dt = 1 / 60, path = [{ x: -600, y: 930 }, { x: 2600, y: 930 }], extra: Partial<HorseSleighConfig> = {}) {
  const p = createEmptyProject('test'); p.scene.depth = { enabled: true, yFar: 425, scaleFar: 0.27, yNear: 1080, scaleNear: 0.773 };
  const cfg: HorseSleighConfig = { path, direction: 'ltr', firstDelay: [0, 0], interval: [1000, 1000], speed: 0.8, ...extra };
  const r = teamRoute(p.scene, cfg);
  const block = { on: false, at: 1.0, P: null as null | { X: number; Z: number } };
  const ctx: TeamCtx = { t: 0, dt, seed: 5, cfg, len: r.len, at: r.at, kAt: r.kAt, offscreen: r.offscreen, blocked: () => false, log: () => {},
    blockers: () => {
      if (!block.on) { block.P = null; return []; }
      // překážka pevně ve světě (chodec stojí) – umístí se při zapnutí kousek před nos
      if (!block.P) { const { P, hd } = routeAt(ctx, st.dir, st.d), k = ctx.kAt(P); block.P = { X: P.X + Math.cos(hd) * (TEAM.nose + block.at) * k, Z: P.Z + Math.sin(hd) * (TEAM.nose + block.at) * k }; }
      return [block.P];
    } };
  const st: TeamState = newTeamState(ctx);
  let n = 0;
  const step = () => { n++; ctx.t = n * dt; stepTeam(ctx, st); };
  return { ctx, st, step, block, time: () => ctx.t, r };
}

/** kontrolní funkce volaná po každém kroku: opory, délky článků, kotvy, saně */
function checker(S: ReturnType<typeof setup>) {
  const anchors = new Map<number, { X: number; Z: number; toe: { X: number; Z: number; H: number } }>();
  let minSup = 4, maxErr = 0, maxLenErr = 0, maxDrift = 0, minGap = Infinity, maxShaftErr = 0;
  const run = () => {
    const { st, ctx } = S;
    if (st.phase === 'EXITED') return;
    minSup = Math.min(minSup, stanceCount(st.gait));
    const { P, hd } = routeAt(ctx, st.dir, st.d), k = ctx.kAt(P), hp = horsePose(P, hd, k, st.gait, ctx.t);
    hp.legs.forEach((L, i) => {
      maxErr = Math.max(maxErr, L.err);
      const m = L.m, d = (a: number, b: number) => Math.hypot(m[a].x - m[b].x, m[a].y - m[b].y);
      const lens = L.fore ? [[1, 2, FORE.hum], [2, 3, FORE.fore], [3, 4, FORE.cannon], [4, 5, FORE.pastern]] : [[0, 1, HIND.femur], [1, 2, HIND.tibia], [2, 3, HIND.cannon], [3, 4, HIND.pastern]];
      for (const [a, b, l] of lens) maxLenErr = Math.max(maxLenErr, Math.abs(d(a, b) - l));
      const lg = st.gait.legs[i];
      if (lg.stance) {
        const prev = anchors.get(i);
        // špička kopyta v opoře stojí (při odvalení se pata zvedá kolem špičky)
        if (prev && prev.X === lg.A.X && prev.Z === lg.A.Z) maxDrift = Math.max(maxDrift, Math.hypot(L.toe.X - prev.toe.X, L.toe.Z - prev.toe.Z, L.toe.H - prev.toe.H));
        else anchors.set(i, { X: lg.A.X, Z: lg.A.Z, toe: L.toe });
      } else anchors.delete(i);
    });
    // saně: přední ližina vždy za zádí koně
    const sk = ctx.kAt(routeAt(ctx, st.dir, st.sd).P);
    minGap = Math.min(minGap, (st.d - 0.95 * k) - (st.sd + 1.25 * sk));
    // oje: vzdálenost čep → poutko = délka ojí
    const T = { X: P.X + Math.cos(hd) * TUG[0] * k, Z: P.Z + Math.sin(hd) * TUG[0] * k }, s = routeAt(ctx, st.dir, st.sd), piv = { X: s.P.X + Math.cos(s.hd) * TEAM.pivot[0] * sk, Z: s.P.Z + Math.sin(s.hd) * TEAM.pivot[0] * sk };
    maxShaftErr = Math.max(maxShaftErr, Math.abs(Math.hypot(T.X - piv.X, T.Z - piv.Z) - TEAM.shaftL * k) / k);
  };
  return { run, get: () => ({ minSup, maxErr, maxLenErr, maxDrift, minGap, maxShaftErr }) };
}

describe('kůň se saněmi – krok', () => {
  it('pořadí došlapů LH → LF → RH → RF, aspoň dvě opory, kotvy a délky článků', () => {
    const S = setup(), C = checker(S), lands: string[] = [];
    for (let i = 0; i < 60 * 40; i++) { S.step(); for (const e of S.st.evts) if (e.kind === 'land') lands.push(LEG_IDS[e.leg]); C.run(); }
    const seq = lands.slice(4, 44).join(',');
    expect(seq).toBe(Array.from({ length: 10 }, () => 'LH,LF,RH,RF').join(','));
    const r = C.get();
    expect(r.minSup).toBeGreaterThanOrEqual(2);
    expect(r.maxErr).toBeLessThan(1e-4); // kopyto vždy tam, kam ho řízení posílá
    expect(r.maxLenErr).toBeLessThan(1e-6);
    expect(r.maxDrift).toBeLessThan(1e-9); // žádné klouzání v opoře
    expect(r.minGap).toBeGreaterThan(0.3);
    expect(r.maxShaftErr).toBeLessThan(1e-3);
  });

  it('podíl opory a délka kroku při 0,8 m/s odpovídají zadání', () => {
    const S = setup(); const lifts: number[] = [], landT: number[] = [], st0: number[] = [];
    for (let i = 0; i < 60 * 30; i++) { S.step(); for (const e of S.st.evts) if (e.leg === 0) (e.kind === 'lift' ? lifts : landT).push(S.time()); if (S.st.phase === 'WALKING' && S.time() > 12) st0.push(S.st.gait.legs[0].stance ? 1 : 0); }
    const T = (landT[landT.length - 1] - landT[landT.length - 4]) / 3;
    expect(T).toBeGreaterThan(1.5); expect(T).toBeLessThan(1.7); // doba cyklu ≈ 1,6 s
    const duty = st0.reduce((a, b) => a + b, 0) / st0.length;
    expect(Math.abs(duty - DUTY)).toBeLessThan(0.03);
  });

  it('nezávislost na kroku simulace (30 / 60 / 120 Hz)', () => {
    const res = [1 / 30, 1 / 60, 1 / 120].map((dt) => { const S = setup(dt), L: string[] = []; for (let i = 0; i < Math.round(25 / dt); i++) { S.step(); for (const e of S.st.evts) if (e.kind === 'land') L.push(LEG_IDS[e.leg]); } return { d: S.st.d, sd: S.st.sd, n: L.length, seq: L.slice(0, 24).join(',') }; });
    for (const r of res) {
      expect(Math.abs(r.d - res[1].d)).toBeLessThan(0.05);
      expect(Math.abs(r.sd - res[1].sd)).toBeLessThan(0.05);
      expect(Math.abs(r.n - res[1].n)).toBeLessThanOrEqual(1);
      expect(r.seq).toBe(res[1].seq);
    }
  });

  for (const q of [0, 1, 2, 3]) it(`zastavení v ${q + 1}. čtvrtině cyklu: nohy dokončí švih, srovnají se, pak znovu vyjede`, () => {
    const S = setup(), C = checker(S);
    // rozjezd, pak počkat na danou čtvrtinu fáze
    while (S.time() < 12) { S.step(); C.run(); }
    while (Math.floor(((S.st.gait.phi % 1) + 1) % 1 * 4) !== q) { S.step(); C.run(); }
    S.block.on = true; S.block.at = 1.0;
    let swingStart = new Map<number, number>(), maxSwing = 0;
    const t0 = S.time();
    while (S.time() < t0 + 12) {
      S.step(); C.run();
      S.st.gait.legs.forEach((l, i) => { if (!l.stance) { if (!swingStart.has(i)) swingStart.set(i, S.time()); maxSwing = Math.max(maxSwing, S.time() - swingStart.get(i)!); } else swingStart.delete(i); });
    }
    expect(S.st.phase).toBe('WAITING');
    expect(S.st.v).toBe(0);
    expect(S.st.gait.legs.every((l) => l.stance)).toBe(true); // žádná noha ve vzduchu
    expect(maxSwing).toBeLessThan(0.9);
    // po odstranění překážky se rozjede
    S.block.on = false; const d0 = S.st.d;
    for (let i = 0; i < 60 * 8; i++) { S.step(); C.run(); }
    expect(S.st.d - d0).toBeGreaterThan(1);
    const r = C.get();
    expect(r.minSup).toBeGreaterThanOrEqual(2);
    expect(r.maxDrift).toBeLessThan(1e-9);
    expect(r.minGap).toBeGreaterThan(0.3);
  });

  it('zatáčka: oje drží délku, saně nenajedou do koně, kopyta dosáhnou', () => {
    const S = setup(1 / 60, [{ x: -600, y: 960 }, { x: 500, y: 950 }, { x: 900, y: 880 }, { x: 1300, y: 850 }, { x: 2600, y: 860 }]), C = checker(S);
    for (let i = 0; i < 60 * 70; i++) { S.step(); C.run(); }
    const r = C.get();
    expect(r.maxShaftErr).toBeLessThan(1e-3);
    expect(r.minGap).toBeGreaterThan(0.2);
    expect(r.maxErr).toBeLessThan(1e-4);
    expect(r.minSup).toBeGreaterThanOrEqual(2);
  });

  it('průjezd začíná i končí mimo obraz a zastávka uprostřed funguje', () => {
    const S = setup(1 / 60, [{ x: -600, y: 930 }, { x: 2600, y: 930 }], { pauseAtStop: true, stopFor: [3, 3] });
    const phases: string[] = [];
    for (let i = 0; i < 60 * 150 && S.st.n === 0; i++) { S.step(); if (phases[phases.length - 1] !== S.st.phase) phases.push(S.st.phase); }
    expect(phases).toEqual(['PREPARE_START', 'STARTING', 'WALKING', 'STOPPING', 'SETTLING', 'WAITING', 'PREPARE_START', 'STARTING', 'WALKING', 'EXITED']);
    void sleighFollow;
  });

  it('plynulost: žádný kloub nohy nepřeskočí (rozjezd, chůze, zastavení, srovnání, znovurozjezd)', () => {
    const S = setup(); const hist: { x: number; y: number }[][][] = []; let maxAcc = 0;
    for (let i = 0; i < 60 * 50; i++) {
      S.block.on = (i > 60 * 15 && i < 60 * 25) || (i > 60 * 33 && i < 60 * 36);
      S.step();
      const { P, hd } = routeAt(S.ctx, S.st.dir, S.st.d), k = S.ctx.kAt(P), hp = horsePose(P, hd, k, S.st.gait, S.ctx.t);
      hist.push(hp.legs.map((L) => L.pts.map((w) => ({ x: (w.X - P.X) / k, y: w.H / k }))));
      if (hist.length > 3) hist.shift();
      if (hist.length === 3) { const [a, b, c] = hist; for (let l = 0; l < 4; l++) for (let j = 0; j < a[l].length; j++) maxAcc = Math.max(maxAcc, Math.hypot(c[l][j].x - 2 * b[l][j].x + a[l][j].x, c[l][j].y - 2 * b[l][j].y + a[l][j].y)); }
    }
    // druhá diference polohy kloubu za snímek (m modelu): přirozený vrchol ohybu ≈ 0,017; skok by byl ≥ 0,05
    expect(maxAcc).toBeLessThan(0.03);
  });
});

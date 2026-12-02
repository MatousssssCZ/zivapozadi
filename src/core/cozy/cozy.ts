/**
 * Útulnost scény (etapa A): „dýchající“ okna, teplá záře pod okny a výlohami, postupné stmívání
 * (modrá hodina) s rozsvěcením lamp a světýlka na vánočním stromku.
 * Vše je čistá funkce času a seedu (žádný stav simulace) – náhled i export dají stejný obraz.
 */
import { hashNoise } from '../math/rng';

export interface CozyWindow { id: string; x: number; y: number; w: number; h: number; /** room = obytné okno, shop = výloha / prosklené dveře */ kind: 'room' | 'shop' }
export interface CozyConfig {
  enabled?: boolean;
  /** síla všech efektů 0–1 (výchozí 0,6 = jemné) */ intensity?: number;
  windows: CozyWindow[];
  /** y paty fasád (záře pod okny přízemí dopadá na zem / chodník u fasády) */ groundY?: number;
  /** postupné stmívání: délka (s) a síla (0–1) */ dusk?: { enabled?: boolean; seconds?: number; strength?: number };
  /** lampy se na začátku postupně rozsvítí s krátkým bliknutím */ lampIgnite?: boolean;
  /** světýlka na vánočním stromku (stromy se body světýlek) */ treeLights?: boolean;
  /** siluety za záclonou */ silhouettes?: boolean;
  /** vzduch (etapa D): dvě vrstvy sněžení, třpyt vloček ve světle lamp, pára z dechu, opar v dálce */
  air?: { snowLayers?: boolean; flakeGlow?: boolean; breath?: boolean; haze?: number; /** prostorová přízemní mlha 0–1 (vrstvy v hloubce mezi postavami a objekty) */ fog?: number };
  /** tempo (etapa B): zastavení na trase, lavičky (krmení ptáků), pomalejší chůze ve sněhu a za soumraku */
  /** kočka za oknem na vnitřním parapetu (jen u rozsvíceného okna): okno, poloha v šířce 0–1, směr pohledu */
  cats?: { window: string; u?: number; dir?: 1 | -1; breed?: string }[];
  /** vizuální jednota (etapa E): barevné sladění postav s pozadím (0–1), měkké kontaktní stíny, změkčení vzdálených obrysů */
  unity?: { grade?: number; shadows?: boolean; soft?: boolean };
  /** podíl obytných oken, která celou dobu nesvítí (0–1; ráno většina lidí už odešla / ještě spí) */ offShare?: number;
  /** ranní světlo 0–1: světlý chladný závoj (hlavně obloha), nižší sytost */ morning?: number;
  /** zvolená nálada (etapa F) a původní hodnoty scény před první volbou */
  mood?: import('./moods').MoodId;
  moodBase?: { cozy?: Partial<CozyConfig>; walkersN?: number; walkers?: number; walkSpeed?: number; snow?: { enabled: boolean; density: number; wind: number }; gusts?: boolean; variableSnow?: boolean };
  pace?: { /** tichý režisér: nejvýš tolik zastavených naráz a rozestup jejich začátků (s) */ maxPauses?: number; gap?: number; enabled?: boolean; /** šance zastavit se při průchodu 0–1 */ pauses?: number; /** objekty laviček s místy k sezení (kromě lavičky kluziště) */ benches?: string[]; /** šance, že sedící krmí ptáky 0–1 */ feed?: number; /** šance zajít si sednout 0–1 */ sit?: number; slow?: boolean };
}
/** nastavení tempa, je-li zapnuté (jinak null – scéna se chová jako dřív) */
export const paceOf = (c?: CozyConfig) => (c && c.enabled !== false && c.pace && c.pace.enabled !== false ? c.pace : null);
export const cozyIntensity = (c?: CozyConfig) => (c && c.enabled !== false ? Math.max(0, Math.min(1, c.intensity ?? 0.6)) : 0);

const ss = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const idn = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** míra stmívání 0–1 v čase t */
export function duskAt(c: CozyConfig | undefined, t: number): number {
  if (!c || c.enabled === false || !c.dusk || c.dusk.enabled === false) return 0;
  return (c.dusk.strength ?? 0.5) * ss(t / Math.max(10, c.dusk.seconds ?? 300));
}

/** rozsvícení lampy (0–1): v čase 3–25 s s krátkým bliknutím (zap, vyp, zap); bez nastavení vždy 1 */
export function lampOn(c: CozyConfig | undefined, seed: number, key: string, t: number): number {
  if (c && c.enabled !== false && (c.morning ?? 0) > 0.5) return 0; // ráno lampy zhasnuté
  if (!c || c.enabled === false || !c.lampIgnite) return 1;
  const t0 = 3 + 22 * hashNoise(seed, 15001, idn(key) % 100000), d = t - t0;
  if (d < 0) return 0;
  if (d < 0.12) return 0.7; if (d < 0.3) return 0.1; if (d < 0.42) return 0.9; if (d < 0.55) return 0.35;
  return Math.min(1, 0.6 + 0.4 * ss((d - 0.55) / 0.8));
}

export type WinFx = 'none' | 'candle' | 'tv';
/** stav okna v čase t: lit (0 = zhasnuté, 1 = svítí), efekt a jeho jas, silueta (poloha 0–1 v šířce okna) */
export function windowState(c: CozyConfig, seed: number, w: CozyWindow, t: number) {
  const h = idn(w.id), r = (k: number, j = 0) => hashNoise(seed, 15100 + k, h % 1000003 + j);
  // efekt: svíčka (12 %), televize (8 %) – jen obytná okna
  const fx: WinFx = w.kind === 'room' ? (r(1) < 0.12 ? 'candle' : r(1) < 0.2 ? 'tv' : 'none') : 'none';
  let fxV = 0;
  if (fx === 'candle') fxV = 0.55 + 0.25 * Math.sin(t * 7.1 + h) * Math.sin(t * 2.3 + h * 0.7) + 0.2 * Math.sin(t * 13.7 + h * 1.3);
  if (fx === 'tv') { const k = Math.floor(t / (0.35 + 1.6 * r(2, Math.floor(t / 2)))); fxV = 0.35 + 0.65 * hashNoise(seed, 15200 + k, h % 1000003); }
  // rozsvícení během stmívání: část oken (18 %) je zpočátku tmavá a rozsvítí se v čase 15–80 % stmívání
  const dur = Math.max(10, c.dusk?.seconds ?? 300), dusk = c.dusk && c.dusk.enabled !== false;
  let lit = 1;
  if (w.kind === 'room' && (c.offShare ?? 0) > 0 && r(10) < (c.offShare ?? 0)) return { lit: 0, fx, fxV, sil: null };
  if (dusk && w.kind === 'room' && r(3) < 0.18) { const tOn = dur * (0.15 + 0.65 * r(4)); lit = ss((t - tOn) / 1.2); }
  // občasné zhasnutí na pár minut (segmenty 3–9 min, 15 %), nikdy hromadně
  if (w.kind === 'room') {
    const seg = 180 + 360 * r(5), k = Math.floor((t + r(6) * seg) / seg), off = k > 0 && hashNoise(seed, 15300 + k, h % 1000003) < 0.15 ? 1 : 0;
    const u = ((t + r(6) * seg) % seg) / 1.2, prev = k > 1 && hashNoise(seed, 15300 + k - 1, h % 1000003) < 0.15 ? 1 : 0;
    lit *= 1 - (prev + (off - prev) * ss(u));
  }
  // silueta za záclonou: události po 40–160 s, trvání 4–9 s; projde napříč, někdy se zastaví a vrátí
  let sil: { x: number; a: number; tall: number } | null = null;
  if (c.silhouettes !== false && w.kind === 'room' && w.h >= 14 && r(7) < 0.55) {
    const per = 40 + 120 * r(8), k = Math.floor((t + per * r(9)) / per), e = (t + per * r(9)) - k * per, dur2 = 4 + 5 * hashNoise(seed, 15400 + k, h % 1000003);
    if (e < dur2 && k > 0) {
      const u = e / dur2, back = hashNoise(seed, 15500 + k, h % 1000003) < 0.35, dir = hashNoise(seed, 15600 + k, h % 1000003) < 0.5 ? 1 : -1;
      const p = back ? (u < 0.5 ? ss(u / 0.5) * 0.55 : 0.55 * (1 - ss((u - 0.5) / 0.5))) : ss(u);
      const x = dir > 0 ? -0.35 + 1.7 * p : 1.35 - 1.7 * p;
      sil = { x, a: Math.min(1, e / 0.6, (dur2 - e) / 0.6) * lit, tall: 0.72 + 0.2 * hashNoise(seed, 15700 + k, h % 1000003) };
    }
  }
  return { lit, fx, fxV, sil };
}

/**
 * Nalezení svítících oken v obrázku pozadí (RGBA, velikost W × H): teplé svítící sklo (vysoké R a G,
 * nízké B), souvislé oblasti, sloučení blízkých částí (příčky rámu), vynechání drobností (světýlka,
 * girlandy) a obřích ploch. Výsledek v souřadnicích scény (sx, sy = scéna / obrázek).
 */
export function detectWindows(d: Uint8ClampedArray | Uint8Array, W: number, H: number, sx: number, sy: number): CozyWindow[] {
  const cl = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const m = new Uint8Array(W * H);
  for (let i = 0, p = 0; p < W * H; i += 4, p++) {
    const R = d[i], G = d[i + 1], B = d[i + 2];
    if (cl((R - B - 95) / 45) * cl((G - 145) / 35) * cl((145 - B) / 35) * cl((R - 200) / 30) > 0.35) m[p] = 1;
  }
  const lab = new Int32Array(W * H), boxes: number[][] = [], st: number[] = [];
  let n = 0;
  for (let p0 = 0; p0 < W * H; p0++) {
    if (!m[p0] || lab[p0]) continue;
    n++; lab[p0] = n; st.push(p0); let x0 = W, y0 = H, x1 = 0, y1 = 0, cnt = 0;
    while (st.length) {
      const p = st.pop()!, x = p % W, y = (p / W) | 0; cnt++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = n; st.push(p - 1); }
      if (x < W - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = n; st.push(p + 1); }
      if (y > 0 && m[p - W] && !lab[p - W]) { lab[p - W] = n; st.push(p - W); }
      if (y < H - 1 && m[p + W] && !lab[p + W]) { lab[p + W] = n; st.push(p + W); }
    }
    boxes.push([x0, y0, x1 + 1, y1 + 1, cnt]);
  }
  const g = Math.max(2, Math.round(6 / sx));
  const near = (p: number[], q: number[]) => !(p[2] + g < q[0] || q[2] + g < p[0] || p[3] + g < q[1] || q[3] + g < p[1]);
  for (let changed = true; changed;) {
    changed = false;
    outer: for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (near(boxes[i], boxes[j])) {
      const p = boxes[i], q = boxes[j]; boxes[i] = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3]), p[4] + q[4]]; boxes.splice(j, 1); changed = true; break outer;
    }
  }
  const out: CozyWindow[] = [], A = sx * sy;
  for (const [x0, y0, x1, y1, c] of boxes) {
    const bw = (x1 - x0) * sx, bh = (y1 - y0) * sy;
    if (c * A < 70 || bw < 9 || bh < 12 || bw > 420 || bh > 260) continue;
    if (c / ((x1 - x0) * (y1 - y0)) < 0.18) continue;
    out.push({ id: '', x: Math.round(x0 * sx), y: Math.round(y0 * sy), w: Math.round(bw), h: Math.round(bh), kind: bw * bh > 9000 && y1 * sy > 0.38 * H * sy ? 'shop' : 'room' });
  }
  out.sort((a, b) => Math.floor(a.y / 40) - Math.floor(b.y / 40) || a.x - b.x);
  out.forEach((w, i) => { w.id = `o${i + 1}`; });
  return out;
}

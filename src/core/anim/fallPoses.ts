/**
 * Pády (zadání „Pády chodců“): tři varianty pádu a zachycené uklouznutí jako klíčové pózy celého
 * těla v rovině chůze. Jednotky: délka nohy L (u = vpřed od výchozí polohy pánve, h = výška nad zemí,
 * lat = do strany), úhly ve stupních. Kostra mezi klíči interpoluje (smoothstep) a řeší končetiny IK –
 * chodidla, ruce, kolena a sed jsou kontaktní body (stojí, nebo kloužou podle příznaků klíče).
 *
 * Fáze: chůze → ztráta opory → pokus o vyrovnání → pád → dopad a usazení → pauza → vstávání →
 * oprášení → pokračování. Index 0/1 u chodidel a rukou = vzdálená/blízká strana (strana pádu se
 * zrcadlí výměnou indexů).
 */
export type FallVariant = 'back' | 'forward' | 'side' | 'saved';
export type FallPhase = 'loss' | 'recover' | 'fall' | 'impact' | 'pause' | 'getup' | 'brush' | 'done';
export const FALL_PHASE_LABEL: Record<FallPhase, string> = { loss: 'ztráta opory', recover: 'pokus o vyrovnání', fall: 'pád', impact: 'dopad a usazení', pause: 'pauza', getup: 'vstávání', brush: 'oprášení', done: 'pokračuje' };
export const FALL_LABEL: Record<FallVariant, string> = { back: 'uklouznutí dozadu do sedu', forward: 'zakopnutí dopředu na ruce a kolena', side: 'boční uklouznutí při otáčení', saved: 'zachycené uklouznutí' };

export interface P3 { u: number; h: number; lat?: number; th?: number }
/** Kontakty klíče: f0/f1 chodidla, h0/h1 ruce, k0/k1 kolena, s sed; přípona „~“ = klouže. */
export interface FallKey { t: number; ph: FallPhase; hip: P3; pitch: number; roll?: number; head: number; feet: [P3, P3]; hands: [P3, P3]; c: string[] }

const STAND_H = 1.04; // pánev ve stoje (výška kotníku 3 j. + 0,99 L při L = 62 j.)
const W = (u: number, h: number, lat = 0, th = 0): P3 => ({ u, h, lat, th });
const standFeet: [P3, P3] = [W(-0.05, 0), W(0.06, 0)];
const standHands: [P3, P3] = [W(-0.04, 1.0, -0.05), W(0.06, 1.0, 0.05)];

export const FALL_KEYS: Record<FallVariant, FallKey[]> = {
  back: [
    { t: 0, ph: 'loss', hip: W(0, STAND_H), pitch: 3, head: 0, feet: standFeet, hands: standHands, c: ['f0', 'f1'] },
    { t: 0.22, ph: 'loss', hip: W(0.02, 1.0), pitch: -6, head: -4, feet: [W(-0.06, 0), W(0.42, 0.02, 0, 18)], hands: [W(-0.18, 1.3, -0.2), W(0.22, 1.35, 0.2)], c: ['f0', 'f1~'] },
    { t: 0.5, ph: 'recover', hip: W(-0.04, 0.88), pitch: -14, head: -8, feet: [W(0.08, 0.04, 0, 10), W(0.62, 0.12, 0, 30)], hands: [W(-0.3, 1.6, -0.45), W(0.32, 1.65, 0.45)], c: ['f0~'] },
    { t: 0.85, ph: 'fall', hip: W(-0.18, 0.42), pitch: -26, head: 6, feet: [W(0.35, 0.14, 0, 25), W(0.75, 0.24, 0, 35)], hands: [W(-0.42, 0.42, -0.3), W(-0.32, 0.5, 0.3)], c: [] },
    { t: 1.08, ph: 'impact', hip: W(-0.24, 0.13), pitch: -22, head: 8, feet: [W(0.42, 0.0, 0, 12), W(0.7, 0.05, 0, 22)], hands: [W(-0.5, 0.02, -0.3), W(-0.4, 0.02, 0.3)], c: ['s', 'h0', 'h1', 'f0', 'f1'] },
    { t: 1.45, ph: 'impact', hip: W(-0.24, 0.12), pitch: -6, head: 2, feet: [W(0.38, 0, 0, 8), W(0.55, 0, 0, 10)], hands: [W(-0.42, 0, -0.32), W(-0.3, 0, 0.32)], c: ['s', 'h0', 'h1', 'f0', 'f1'] },
    { t: 2.9, ph: 'pause', hip: W(-0.23, 0.12), pitch: 2, head: -6, feet: [W(0.36, 0, 0, 8), W(0.5, 0, 0, 10)], hands: [W(-0.38, 0, -0.3), W(-0.28, 0, 0.3)], c: ['s', 'h0', 'h1', 'f0', 'f1'] },
    { t: 3.6, ph: 'getup', hip: W(-0.18, 0.13), pitch: 28, head: 6, feet: [W(0.05, 0, 0, 0), W(0.22, 0, 0, 0)], hands: [W(-0.05, 0, -0.3), W(0.12, 0.02, 0.3)], c: ['s', 'h0', 'h1', 'f0', 'f1'] },
    { t: 4.4, ph: 'getup', hip: W(-0.04, 0.48), pitch: 42, head: 10, feet: [W(-0.04, 0), W(0.12, 0)], hands: [W(0.16, 0.56, -0.12), W(0.22, 0.6, 0.12)], c: ['f0', 'f1', 'h0', 'h1'] },
    { t: 5.1, ph: 'getup', hip: W(-0.02, 0.86), pitch: 22, head: 4, feet: [W(-0.04, 0), W(0.1, 0)], hands: [W(0.12, 0.72, -0.1), W(0.16, 0.76, 0.1)], c: ['f0', 'f1'] },
    { t: 5.7, ph: 'brush', hip: W(0, STAND_H), pitch: 8, head: 8, feet: [W(-0.04, 0), W(0.08, 0)], hands: [W(-0.2, 0.9, -0.1), W(-0.18, 0.95, 0.12)], c: ['f0', 'f1'] },
    { t: 6.1, ph: 'brush', hip: W(0, STAND_H), pitch: 10, head: 10, feet: [W(-0.04, 0), W(0.08, 0)], hands: [W(-0.22, 0.78, -0.1), W(-0.2, 0.84, 0.12)], c: ['f0', 'f1'] },
    { t: 6.5, ph: 'brush', hip: W(0, STAND_H), pitch: 9, head: 8, feet: [W(-0.04, 0), W(0.08, 0)], hands: [W(-0.2, 0.92, -0.1), W(-0.18, 0.96, 0.12)], c: ['f0', 'f1'] },
    { t: 6.9, ph: 'brush', hip: W(0, STAND_H), pitch: 10, head: 10, feet: [W(-0.04, 0), W(0.08, 0)], hands: [W(-0.22, 0.8, -0.1), W(-0.2, 0.86, 0.12)], c: ['f0', 'f1'] },
    { t: 7.5, ph: 'done', hip: W(0, STAND_H), pitch: 3, head: 0, feet: standFeet, hands: standHands, c: ['f0', 'f1'] },
  ],
  forward: [
    { t: 0, ph: 'loss', hip: W(0, STAND_H), pitch: 3, head: 0, feet: standFeet, hands: standHands, c: ['f0', 'f1'] },
    { t: 0.22, ph: 'loss', hip: W(0.14, 0.98), pitch: 20, head: -6, feet: [W(-0.32, 0.06, 0, -25), W(0.36, 0)], hands: [W(0.28, 1.1, -0.15), W(0.34, 1.15, 0.15)], c: ['f1'] },
    { t: 0.5, ph: 'recover', hip: W(0.36, 0.86), pitch: 36, head: -12, feet: [W(0.62, 0.16, 0, 10), W(0.38, 0, 0, -10)], hands: [W(0.6, 0.95, -0.25), W(0.66, 1.0, 0.25)], c: ['f1'] },
    { t: 0.82, ph: 'fall', hip: W(0.46, 0.56), pitch: 62, head: -20, feet: [W(0.22, 0.12, 0, -30), W(0.42, 0.06, 0, -30)], hands: [W(0.95, 0.28, -0.22), W(0.9, 0.34, 0.22)], c: [] },
    { t: 1.02, ph: 'impact', hip: W(0.46, 0.5), pitch: 80, head: -24, feet: [W(-0.02, 0.06, 0, -70), W(-0.07, 0.06, 0, -70)], hands: [W(1.02, 0, -0.22), W(0.97, 0, 0.22)], c: ['h0', 'h1', 'k0', 'k1'] },
    { t: 1.35, ph: 'impact', hip: W(0.42, 0.48), pitch: 76, head: -30, feet: [W(-0.06, 0.06, 0, -70), W(-0.1, 0.06, 0, -70)], hands: [W(0.98, 0, -0.22), W(0.94, 0, 0.22)], c: ['h0', 'h1', 'k0', 'k1'] },
    { t: 2.6, ph: 'pause', hip: W(0.42, 0.48), pitch: 74, head: -18, feet: [W(-0.06, 0.06, 0, -70), W(-0.1, 0.06, 0, -70)], hands: [W(0.97, 0, -0.22), W(0.93, 0, 0.22)], c: ['h0', 'h1', 'k0', 'k1'] },
    { t: 3.3, ph: 'getup', hip: W(0.32, 0.56), pitch: 18, head: 0, feet: [W(-0.12, 0.06, 0, -70), W(0.5, 0)], hands: [W(0.5, 0.6, -0.1), W(0.55, 0.62, 0.12)], c: ['k0', 'f1'] },
    { t: 4.1, ph: 'getup', hip: W(0.32, 0.84), pitch: 26, head: 4, feet: [W(0.08, 0), W(0.5, 0)], hands: [W(0.5, 0.6, -0.08), W(0.53, 0.63, 0.1)], c: ['f0', 'f1', 'h1'] },
    { t: 4.8, ph: 'brush', hip: W(0.32, STAND_H), pitch: 6, head: 4, feet: [W(0.26, 0), W(0.4, 0)], hands: [W(0.46, 0.6, -0.1), W(0.5, 0.64, 0.1)], c: ['f0', 'f1'] },
    { t: 5.2, ph: 'brush', hip: W(0.32, 1.02), pitch: 28, head: 10, feet: [W(0.26, 0), W(0.4, 0)], hands: [W(0.5, 0.5, -0.08), W(0.54, 0.56, 0.1)], c: ['f0', 'f1'] },
    { t: 5.6, ph: 'brush', hip: W(0.32, 1.02), pitch: 28, head: 10, feet: [W(0.26, 0), W(0.4, 0)], hands: [W(0.52, 0.62, -0.08), W(0.55, 0.66, 0.1)], c: ['f0', 'f1'] },
    { t: 6.0, ph: 'brush', hip: W(0.32, STAND_H), pitch: 6, head: 4, feet: [W(0.26, 0), W(0.4, 0)], hands: [W(0.5, 1.1, -0.02), W(0.52, 1.12, 0.02)], c: ['f0', 'f1'] },
    { t: 6.6, ph: 'done', hip: W(0.32, STAND_H), pitch: 3, head: 0, feet: [W(0.27, 0), W(0.38, 0)], hands: [W(0.28, 1.0, -0.05), W(0.38, 1.0, 0.05)], c: ['f0', 'f1'] },
  ],
  side: [
    { t: 0, ph: 'loss', hip: W(0, STAND_H), pitch: 3, head: 0, feet: standFeet, hands: standHands, c: ['f0', 'f1'] },
    { t: 0.22, ph: 'loss', hip: W(0.02, 1.0, 0.06), pitch: 2, roll: 6, head: -4, feet: [W(-0.04, 0), W(0.08, 0.03, 0.3, 10)], hands: [W(-0.02, 1.25, -0.5), W(0.06, 1.3, 0.45)], c: ['f0', 'f1~'] },
    { t: 0.5, ph: 'recover', hip: W(0.02, 0.86, 0.16), pitch: 6, roll: 14, head: -8, feet: [W(-0.02, 0.06, 0.1), W(0.1, 0.06, 0.5, 10)], hands: [W(-0.04, 1.6, -0.7), W(0.06, 1.4, 0.6)], c: ['f0~'] },
    { t: 0.85, ph: 'fall', hip: W(0.0, 0.4, 0.36), pitch: 8, roll: 24, head: 4, feet: [W(0.14, 0.08, 0.2), W(0.24, 0.12, 0.45)], hands: [W(-0.05, 0.6, -0.2), W(0.04, 0.28, 0.72)], c: [] },
    { t: 1.08, ph: 'impact', hip: W(-0.02, 0.13, 0.36), pitch: 6, roll: 18, head: 6, feet: [W(0.3, 0, 0.1, 8), W(0.2, 0.0, 0.3, 8)], hands: [W(0.18, 0.2, -0.05), W(0.02, 0, 0.72)], c: ['s', 'h1', 'f0', 'f1'] },
    { t: 1.45, ph: 'impact', hip: W(-0.02, 0.12, 0.34), pitch: 4, roll: 12, head: 2, feet: [W(0.32, 0, 0.1, 8), W(0.22, 0, 0.28, 8)], hands: [W(0.2, 0.25, -0.05), W(0.0, 0, 0.66)], c: ['s', 'h1', 'f0', 'f1'] },
    { t: 2.9, ph: 'pause', hip: W(-0.02, 0.12, 0.34), pitch: 6, roll: 10, head: -6, feet: [W(0.32, 0, 0.1, 8), W(0.22, 0, 0.28, 8)], hands: [W(0.22, 0.28, -0.05), W(0.0, 0, 0.64)], c: ['s', 'h1', 'f0', 'f1'] },
    { t: 3.6, ph: 'getup', hip: W(0.04, 0.46, 0.2), pitch: 24, roll: 4, head: 4, feet: [W(-0.08, 0.06, 0.12, -70), W(0.36, 0, 0.18)], hands: [W(0.3, 0.55, 0.0), W(0.16, 0.02, 0.5)], c: ['k0', 'f1', 'h1'] },
    { t: 4.3, ph: 'getup', hip: W(0.06, 0.84, 0.08), pitch: 22, head: 4, feet: [W(0.02, 0, 0.05), W(0.34, 0, 0.12)], hands: [W(0.32, 0.6, -0.05), W(0.36, 0.64, 0.12)], c: ['f0', 'f1', 'h1'] },
    { t: 5.0, ph: 'brush', hip: W(0.08, STAND_H), pitch: 6, head: 6, feet: [W(0.02, 0), W(0.16, 0)], hands: [W(0.02, 0.9, -0.1), W(-0.02, 0.92, 0.3)], c: ['f0', 'f1'] },
    { t: 5.4, ph: 'brush', hip: W(0.08, STAND_H), pitch: 8, head: 10, feet: [W(0.02, 0), W(0.16, 0)], hands: [W(0.02, 0.9, -0.1), W(-0.04, 0.8, 0.32)], c: ['f0', 'f1'] },
    { t: 5.8, ph: 'brush', hip: W(0.08, STAND_H), pitch: 8, head: 10, feet: [W(0.02, 0), W(0.16, 0)], hands: [W(0.02, 0.9, -0.1), W(-0.02, 0.94, 0.3)], c: ['f0', 'f1'] },
    { t: 6.4, ph: 'done', hip: W(0.08, STAND_H), pitch: 3, head: 0, feet: [W(0.03, 0), W(0.14, 0)], hands: [W(0.04, 1.0, -0.05), W(0.14, 1.0, 0.05)], c: ['f0', 'f1'] },
  ],
  saved: [
    { t: 0, ph: 'loss', hip: W(0, STAND_H), pitch: 3, head: 0, feet: standFeet, hands: standHands, c: ['f0', 'f1'] },
    { t: 0.2, ph: 'loss', hip: W(0.02, 1.01), pitch: -4, head: -3, feet: [W(-0.06, 0), W(0.36, 0.02, 0, 15)], hands: [W(-0.15, 1.25, -0.25), W(0.2, 1.3, 0.25)], c: ['f0', 'f1~'] },
    { t: 0.45, ph: 'recover', hip: W(0.0, 0.92), pitch: -2, head: -6, feet: [W(-0.02, 0), W(0.3, 0.03, 0, 8)], hands: [W(-0.3, 1.5, -0.5), W(0.3, 1.5, 0.5)], c: ['f0', 'f1~'] },
    { t: 0.8, ph: 'recover', hip: W(0.04, 0.95), pitch: 10, head: 2, feet: [W(-0.02, 0), W(0.16, 0)], hands: [W(-0.12, 1.15, -0.3), W(0.18, 1.2, 0.3)], c: ['f0', 'f1'] },
    { t: 1.3, ph: 'pause', hip: W(0.05, 1.04), pitch: 5, head: 6, feet: [W(-0.02, 0), W(0.14, 0)], hands: [W(-0.04, 1.0, -0.06), W(0.1, 1.0, 0.06)], c: ['f0', 'f1'] },
    { t: 1.9, ph: 'done', hip: W(0.05, STAND_H), pitch: 3, head: 0, feet: [W(0.0, 0), W(0.11, 0)], hands: [W(0.01, 1.0, -0.05), W(0.11, 1.0, 0.05)], c: ['f0', 'f1'] },
  ],
};

export const fallDuration = (v: FallVariant) => FALL_KEYS[v][FALL_KEYS[v].length - 1].t;
/** Čas dopadu (stopa ve sněhu, reakce okolí) – první klíč fáze „impact“. */
export const fallImpactT = (v: FallVariant) => FALL_KEYS[v].find((k) => k.ph === 'impact')?.t ?? null;
/** Konečný posun pánve vpřed (L) – simulace o něj postavu posune, aby navázala bez skoku. */
export const fallEndShift = (v: FallVariant) => FALL_KEYS[v][FALL_KEYS[v].length - 1].hip.u;

const ss = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const lerpP = (a: P3, b: P3, k: number): P3 => ({ u: a.u + (b.u - a.u) * k, h: a.h + (b.h - a.h) * k, lat: (a.lat ?? 0) + ((b.lat ?? 0) - (a.lat ?? 0)) * k, th: (a.th ?? 0) + ((b.th ?? 0) - (a.th ?? 0)) * k });

/** Póza v čase t (s): interpolace sousedních klíčů; kontakty a fáze z klíče, ve kterém t leží. */
export function sampleFall(v: FallVariant, t: number): FallKey { return sampleKeys(FALL_KEYS[v], t); }
/** Interpolace libovolné řady klíčů (smoothstep mezi sousedními). */
export function sampleKeys(K: FallKey[], t: number): FallKey {
  if (t <= 0) return K[0];
  if (t >= K[K.length - 1].t) return K[K.length - 1];
  let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++;
  const a = K[i], b = K[i + 1], k = ss((t - a.t) / (b.t - a.t));
  return {
    t, ph: a.ph === b.ph ? a.ph : k < 0.5 ? a.ph : b.ph,
    hip: lerpP(a.hip, b.hip, k), pitch: a.pitch + (b.pitch - a.pitch) * k, roll: (a.roll ?? 0) + ((b.roll ?? 0) - (a.roll ?? 0)) * k, head: a.head + (b.head - a.head) * k,
    feet: [lerpP(a.feet[0], b.feet[0], k), lerpP(a.feet[1], b.feet[1], k)], hands: [lerpP(a.hands[0], b.hands[0], k), lerpP(a.hands[1], b.hands[1], k)],
    c: k < 0.5 ? a.c : b.c,
  };
}
/** Fáze v čase t (pro stav a reakce). */
export const fallPhaseAt = (v: FallVariant, t: number): FallPhase => sampleFall(v, t).ph;

/**
 * Sed na lavičce (odpočinek) a přezouvání bruslí: pánev na sedáku, chodidla vpředu na zemi.
 * `change`: předklon, jedna noha zvednutá, obě ruce u boty (šněrování), v polovině druhá noha.
 * Klíč je vůči bodu na zemi pod pánví (místo k sezení); prolíná se vahou (sednutí / vstávání).
 */
export function benchPose(kind: 'rest' | 'feed' | 'change' | 'kneel' | 'bend' | 'squat' | 'sled' | 'lift' | 'tuck' | 'angel' | 'climb' | 'ski' | 'drive' | 'reins' | 'ride', t: number, dur: number, r?: number, seatH?: number): FallKey {
  if (kind === 'ski') return skiPose(t, r ?? 0);
  if (kind === 'climb') return climbPose(t, r ?? 0);
  if (kind === 'angel') return sampleKeys(ANGEL_KEYS, t);
  if (kind === 'sled') return sledRidePose(t, r ?? 0, dur > 1.5e9); // (dur 2e9 = boby – nízký sed)
  if (kind === 'lift') return liftPose();
  if (kind === 'tuck') return tuckPose(t);
  if (kind === 'kneel' || kind === 'bend' || kind === 'squat') return workPose(kind, t, r);
  const SEAT = seatH ?? 0.56; // pánev na sedáku (0,45 m + stehna) v délkách nohy; vyšší sedák malované lavičky
  const base: FallKey = { t: 0, ph: 'pause', hip: W(-0.12, SEAT), pitch: -4, head: 4, feet: [W(0.38, 0, -0.1), W(0.44, 0, 0.1)], hands: [W(0.22, 0.6, -0.15), W(0.26, 0.6, 0.15)], c: ['s', 'f0', 'f1'] };
  if (kind === 'rest') { base.head = 4 + Math.sin(t * 0.4) * 3; return base; }
  if (kind === 'feed') {
    // krmení ptáků z lavičky: pohled dolů před sebe, blízká ruka každé ~4–5 s sáhne do sáčku na klíně,
    // zvedne se a švihem zápěstí rozhodí drobky před lavičku; mezi hody klidně sedí (r = fáze)
    const P = 4.6, u = (((t + (r ?? 0) * P) % P) + P) % P / 1.5, k = (q: number, a: number, b: number) => Math.max(0, Math.min(1, (q - a) / (b - a)));
    const s = (x: number) => x * x * (3 - 2 * x), lift = u < 1 ? s(k(u, 0.1, 0.45)) * (1 - s(k(u, 0.75, 1))) : 0, fl = u < 1 ? s(k(u, 0.45, 0.62)) * (1 - s(k(u, 0.62, 0.95))) : 0;
    const hands: [P3, P3] = [W(0.2, 0.6, -0.1), W(0.26 + 0.14 * lift + 0.22 * fl, 0.6 + 0.22 * lift - 0.1 * fl, 0.14)];
    return { ...base, pitch: 2 + 6 * lift, head: 16 + Math.sin(t * 0.7) * 4 - 4 * fl, hands };
  }
  if (kind === 'drive') {
    // řidič traktoru: sed, nohy vpředu na pedálech, obě ruce na volantu před hrudí; drobné pootáčení
    // volantem a pohled střídavě vpřed a k radlici (r = natočení volantu −1…1)
    const st = Math.sin(t * 0.9) * 0.6 + (r ?? 0), lk = Math.sin(t * 0.23) > 0.6 ? -10 : 2;
    return { t: 0, ph: 'pause', hip: W(-0.12, SEAT), pitch: 6, head: lk + Math.sin(t * 0.5) * 2, roll: st * 0.8, feet: [W(0.52, 0.06, -0.1), W(0.56, 0.06, 0.1)], hands: [W(0.5, 1.02 + st * 0.03, -0.14), W(0.52, 1.02 - st * 0.03, 0.14)], c: ['s'] };
  }
  if (kind === 'reins') {
    // kočí na kozlíku: sed, chodidla opřená vpředu, obě ruce s opratěmi nízko před tělem; ruce se
    // jemně pohupují s jízdou, občas lehce přitáhne (r = tah 0–1)
    const bob = Math.sin(t * 7.8) * 0.012, pull = r ?? 0;
    return { t: 0, ph: 'pause', hip: W(-0.12, SEAT), pitch: 4 - 6 * pull, head: 3 + Math.sin(t * 0.3) * 3, feet: [W(0.5, 0.02, -0.12), W(0.54, 0.04, 0.12)], hands: [W(0.44 - 0.1 * pull, 0.84 + bob, -0.1), W(0.46 - 0.1 * pull, 0.84 - bob, 0.1)], c: ['s'] };
  }
  if (kind === 'ride') {
    // cestující v saních: sed pod dekou, ruce v klíně; občas gesto (r > 0: blízká ruka ukazuje / mává)
    const g = Math.max(0, Math.min(1, r ?? 0)), wave = Math.sin(t * 9) * 0.04 * g;
    const hands: [P3, P3] = [W(0.24, 0.56, -0.12), W(0.26 + 0.3 * g, 0.56 + 0.62 * g + wave, 0.14 + 0.06 * g)];
    return { t: 0, ph: 'pause', hip: W(-0.12, SEAT), pitch: -2 + 3 * g, head: 2 + Math.sin(t * 0.37) * 6 - 6 * g, feet: [W(0.42, 0, -0.1), W(0.46, 0, 0.1)], hands, c: ['s', 'f0', 'f1'] };
  }
  const half = dur / 2, i = t < half ? 0 : 1, tt = (t % half) / half, up = Math.sin(Math.PI * Math.min(1, Math.max(0, (tt - 0.05) / 0.9)));
  const side = i === 0 ? -1 : 1, lace = Math.sin(t * 7) * 0.025 * up;
  const feet: [P3, P3] = [W(0.38, 0, -0.1), W(0.44, 0, 0.1)];
  feet[i] = W(0.3 - 0.06 * up, 0.24 * up, side * 0.08, -10 * up);
  return { ...base, pitch: 8 + 22 * up, head: 14 * up, feet,
    hands: [W(0.32 + lace, 0.3 + 0.32 * (1 - up), side * 0.08 - 0.06), W(0.36 - lace, 0.32 + 0.3 * (1 - up), side * 0.08 + 0.06)], c: i === 0 ? ['s', 'f1'] : ['s', 'f0'] };
}

/**
 * Práce u koule sněhuláka v dřepu: pánev nízko, kolena vpředu, trup jen mírně nakloněný, hlava sleduje
 * ruce. Ruce klidně uhlazují a uplácávají kouli (malé plynulé oblouky, střídavě), občas jedna ruka
 * nabere sníh u země a přiloží ho na kouli. `r` = poloměr koule (m) – určuje výšku rukou.
 */
export function workPose(kind: 'kneel' | 'bend' | 'squat', t: number, r = 0.2): FallKey {
  const Lm = 0.9, rb = r / Lm, reach = 0.3 / Lm + rb * 0.85; // střed koule před chodidly (délky nohy)
  const w = 2 * Math.PI * 0.55, a0 = Math.sin(w * t), a1 = Math.sin(w * t + Math.PI * 0.85);
  // nabírání sněhu: každých 5 s jedna ruka (střídavě) – dolů k zemi vedle koule, zpět ke kouli (2 s)
  const cyc = t % 5, which = Math.floor(t / 5) % 2, sc = cyc < 2 ? Math.sin((Math.PI * cyc) / 2) : 0, scoop = sc * sc * (3 - 2 * sc);
  const hb = Math.max(0.12, rb * 1.05); // výška rukou na kouli (spodní část – bok)
  const hand = (i: 0 | 1, ph: number): P3 => {
    const lat = (i ? 1 : -1) * (rb * 0.75 + 0.06);
    const on: P3 = W(reach - rb * 0.55 + 0.03 * ph, hb + 0.04 * Math.cos(ph * 2), lat * (1 - 0.15 * ph));
    if (i !== which || scoop <= 0) return on;
    const down: P3 = W(reach * 0.75, 0.02, lat * 1.5);
    return W(on.u + (down.u - on.u) * scoop, on.h + (down.h - on.h) * scoop, (on.lat ?? 0) + ((down.lat ?? 0) - (on.lat ?? 0)) * scoop);
  };
  return {
    t: 0, ph: 'pause', hip: W(-0.09, 0.5 + 0.01 * a0), pitch: 11 + 2 * a0 + 5 * scoop, head: -14 + 2 * a1, roll: 1.5 * a0,
    feet: [W(0.02, 0, -0.17), W(0.08, 0, 0.17)],
    hands: [hand(0, a0), hand(1, a1)], c: ['f0', 'f1'],
  };
}

/**
 * Jezdec sedící na saních: pánev na sedáku (výška saní), nohy natažené vpřed s mírně pokrčenými koleny,
 * paty na přední části saní, ruce drží boční hrany (madla). Trup se v tahu mírně zakloní (setrvačnost –
 * `r` = podélné zrychlení saní v m/s², kladné = rozjezd) a při dojíždění nakloní dopředu.
 */
export function sledRidePose(t: number, accel: number, low = false): FallKey {
  const lean = Math.max(-1, Math.min(1, accel / 1.2));
  const sway = Math.sin(t * 0.7) * 1.5;
  return {
    t: 0, ph: 'pause', hip: W(-0.06, low ? 0.26 : 0.5), pitch: -6 - 9 * lean + sway * 0.3, head: 6 + 4 * lean + sway, roll: sway * 0.4,
    // boby: sed nízko u dna, nohy natažené ve vaně (paty o zvednutou příď), ruce u madel v lemu
    feet: low ? [W(0.66, 0.14, -0.09, 18), W(0.72, 0.14, 0.09, 18)] : [W(0.62, 0.3, -0.09, 25), W(0.68, 0.3, 0.09, 25)],
    hands: low ? [W(0.22, 0.2, -0.26), W(0.26, 0.2, 0.26)] : [W(0.12, 0.38, -0.24), W(0.16, 0.38, 0.24)], c: ['s'],
  };
}

/**
 * Zvedání / pokládání nákladu (bedýnka): přidřep v kolenou a kyčlích, trup mírně vpřed, záda nejsou
 * ohnutá v pase; ruce u madel nízko před chodidly (náklad blízko těla).
 */
export function liftPose(): FallKey {
  return { t: 0, ph: 'pause', hip: W(-0.08, 0.66), pitch: 30, head: -12, feet: [W(-0.06, 0, -0.12), W(0.1, 0, 0.12)], hands: [W(0.36, 0.2, -0.2), W(0.38, 0.2, 0.2)], c: ['f0', 'f1'] };
}

/**
 * Úprava deky v kočárku (A17): předklon v kyčlích s pokrčenými koleny, ruce pod stříškou nad korbou;
 * jedna ruka drží okraj, druhá uhlazuje pomalými tahy (nejsou zrcadlové), hlava se dívá dovnitř.
 */
export function tuckPose(t: number): FallKey {
  const s = Math.sin(t * 2.1), q = Math.sin(t * 1.3 + 1);
  return { t: 0, ph: 'pause', hip: W(-0.12, 0.9), pitch: 34 + 2 * q, head: -16, feet: [W(-0.08, 0, -0.12), W(0.06, 0, 0.12)], hands: [W(0.5, 0.82, -0.12), W(0.52 + 0.06 * s, 0.8 + 0.02 * q, 0.06 + 0.05 * s)], c: ['f0', 'f1'] };
}

/**
 * Sněhový anděl (A07), dítě. Kořen = místo, kde stálo (u vpřed). Přidřep → sed (ruce za tělem jako
 * opora) → položení zad a hlavy → tři tahy (ruce po sněhu od boků přes rozpažení nad hlavu a zpět,
 * nohy roznožení / přinožení, mírně posunuté a s různou amplitudou) → chvilka v klidu → vstávání přes
 * sed a dřep (ruka k rodiči) → stoj. Délky v délkách nohy dítěte, časy v s.
 */
const ANGEL_T = { lie: 3.6, strokes: [4.6, 7.2, 9.9] as number[], still: 12.6, end: 18.4 };
export const ANGEL_TIMES = ANGEL_T;
const lieBase = (hands: [P3, P3], feet: [P3, P3], t: number, head = 2): FallKey => ({ t, ph: 'pause', hip: W(-0.32, 0.12), pitch: -86, head, feet, hands, c: ['s', 'f0', 'f1', 'h0', 'h1'] });
const SIDE: [P3, P3] = [W(-0.45, 0.04, -0.36), W(-0.45, 0.04, 0.36)], CLOSED: [P3, P3] = [W(0.55, 0.04, -0.09), W(0.55, 0.04, 0.09)];
function strokeKeys(t0: number, amp: number): FallKey[] {
  const out: [P3, P3] = [W(-1.12, 0.04, -0.88 * amp), W(-1.1, 0.04, 0.9 * amp)], up: [P3, P3] = [W(-1.75 * (0.92 + 0.08 * amp), 0.05, -0.32), W(-1.72 * (0.92 + 0.08 * amp), 0.05, 0.3)];
  const open: [P3, P3] = [W(0.5, 0.04, -0.42 * amp), W(0.5, 0.04, 0.4 * amp)];
  return [lieBase(out, open, t0 + 0.6), lieBase(up, open, t0 + 1.25), lieBase(out, open, t0 + 1.85), lieBase(SIDE, CLOSED, t0 + 2.55)];
}
export const ANGEL_KEYS: FallKey[] = [
  { t: 0, ph: 'pause', hip: W(0, 1.04), pitch: 3, head: 0, feet: [W(-0.05, 0), W(0.06, 0)], hands: [W(-0.04, 1.0, -0.05), W(0.06, 1.0, 0.05)], c: ['f0', 'f1'] },
  { t: 1.1, ph: 'pause', hip: W(-0.12, 0.58), pitch: 24, head: -6, feet: [W(0.0, 0, -0.1), W(0.1, 0, 0.1)], hands: [W(0.15, 0.5, -0.18), W(0.2, 0.52, 0.18)], c: ['f0', 'f1'] },
  { t: 2.2, ph: 'pause', hip: W(-0.3, 0.13), pitch: 8, head: 4, feet: [W(0.42, 0.02, -0.1), W(0.5, 0.02, 0.1)], hands: [W(-0.62, 0.02, -0.3), W(-0.6, 0.02, 0.3)], c: ['s', 'h0', 'h1', 'f0', 'f1'] },
  { t: 3.0, ph: 'pause', hip: W(-0.32, 0.12), pitch: -45, head: 10, feet: [W(0.52, 0.03, -0.09), W(0.56, 0.03, 0.09)], hands: [W(-0.7, 0.04, -0.34), W(-0.68, 0.04, 0.34)], c: ['s', 'h0', 'h1'] },
  lieBase(SIDE, CLOSED, ANGEL_T.lie),
  ...strokeKeys(ANGEL_T.strokes[0], 0.85), ...strokeKeys(ANGEL_T.strokes[1], 1.0), ...strokeKeys(ANGEL_T.strokes[2], 0.92),
  lieBase(SIDE, CLOSED, ANGEL_T.still, 6),
  // vstávání: sed s rukou nataženou k rodiči (blízká strana), přisunutí nohou pod tělo, dřep, stoj
  { t: 14.4, ph: 'getup', hip: W(-0.3, 0.13), pitch: 22, head: -4, feet: [W(0.4, 0.02, -0.1), W(0.45, 0.02, 0.1)], hands: [W(-0.55, 0.02, -0.3), W(0.15, 0.62, 0.28)], c: ['s', 'h0', 'f0', 'f1'] },
  { t: 15.6, ph: 'getup', hip: W(-0.18, 0.34), pitch: 34, head: -2, feet: [W(0.02, 0, -0.12), W(0.12, 0, 0.12)], hands: [W(0.0, 0.1, -0.25), W(0.12, 0.85, 0.3)], c: ['f0', 'f1', 'h0'] },
  { t: 16.9, ph: 'getup', hip: W(-0.06, 0.66), pitch: 22, head: 0, feet: [W(-0.02, 0, -0.1), W(0.1, 0, 0.1)], hands: [W(0.12, 0.5, -0.18), W(0.14, 0.95, 0.28)], c: ['f0', 'f1'] },
  { t: ANGEL_T.end, ph: 'done', hip: W(-0.02, 1.04), pitch: 4, head: 6, feet: [W(-0.05, 0), W(0.08, 0)], hands: [W(-0.04, 1.0, -0.05), W(0.06, 1.0, 0.05)], c: ['f0', 'f1'] },
];

/**
 * Stání / krok na štaflích (A12): kořen postavy je na aktuálním stupni (posun řídí epizoda), `lead` a
 * `trail` = výška blízké / vzdálené nohy vůči němu (délky nohy) – noha se zvedá přes hranu stupně,
 * pánev stoupá až po přenosu váhy. Trup mírně nakloněn ke štaflím.
 */
export function climbPose(lead: number, trail: number): FallKey {
  const hipH = STAND_H + Math.min(0, Math.min(lead, trail)) * 0.6 + Math.max(0, Math.max(lead, trail)) * 0.25;
  return { t: 0, ph: 'pause', hip: W(-0.02, hipH), pitch: 6, head: -4, feet: [W(-0.04, Math.max(trail, -0.6), -0.1), W(0.14, Math.max(lead, -0.6), 0.1)], hands: [W(0.18, 0.95, -0.16), W(0.2, 0.98, 0.16)], c: ['f0', 'f1'] };
}

/**
 * Běžky – střídavý běh (A01): fáze p ∈ [0,1) cyklu dvou odrazů, `amp` amplituda (0 = stoj, lyže
 * rovnoběžně). Nohy vpřed / vzad po lyžích (bota vázaná špičkou – u zadní nohy se zvedá pata),
 * paže křížově (levá noha vpřed ↔ pravá paže vpřed), trup se při odrazu mírně předkloní, kolena tlumí.
 */
export function skiPose(p: number, amp: number): FallKey {
  const s = Math.sin(2 * Math.PI * p), kickI = Math.max(0, Math.sin(2 * Math.PI * ((p % 0.5) / 0.5)));
  const u0 = 0.4 * amp * s, u1 = -u0; // 0 = vzdálená, 1 = blízká noha
  const heel = (u: number) => (u < 0 ? -32 * amp * Math.min(1, -u / (0.4 * Math.max(amp, 0.01))) : 0);
  const hand = (legU: number, side: number): P3 => W(-legU * 1.15 + 0.12, 0.82 + 0.12 * Math.max(0, -legU / 0.4) * amp, side);
  return {
    t: 0, ph: 'pause', hip: W(0.02 * amp, 0.96 - 0.04 * amp - 0.02 * kickI * amp), pitch: 6 + 10 * amp + 4 * kickI * amp, head: -4 * amp, roll: 2 * s * amp,
    feet: [W(u0, 0.0, -0.1, heel(u0)), W(u1, 0.0, 0.1, heel(u1))],
    hands: [hand(u1, -0.18), hand(u0, 0.18)], c: ['f0', 'f1'],
  };
}

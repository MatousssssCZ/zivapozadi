/**
 * Hierarchická 2D kostra postavy a její kinematika (klid, chůze, akce).
 * Společná pro všechny vykreslovací backendy (testovací postava i skládané malované díly) –
 * pohyb je jen JEDNA implementace, liší se jen tělesná šablona a vzhled.
 *
 * Souřadnice: lokální vůči kořeni (země mezi chodidly), osa y míří dolů (nahoru = záporné).
 */
import type { Vec2 } from '../math/vec';
import { clamp, smoothstep } from '../math/vec';
import { hashNoise } from '../math/rng';
import { meanPelvisHeight, sampleGait, strideLegLen, gaitEvents } from './gaitProfile';
import { footAt, restFeet, heelAtContact, type FootGeom } from './gaitKinematics';
import { ELDER_PROFILES, TIP_AHEAD } from './elderGait';
import { sampleFall, fallDuration, fallEndShift, benchPose, ANGEL_TIMES, type FallPhase } from './fallPoses';
import { heelRelOf, type AnimState } from './animator';
import type { Direction } from './manifest';
import { evalAll } from '../social/clips';

/** Pohledy postavy. Datový model počítá se všemi pěti; dostupnost určují podklady. */
export type ViewId = 'front' | 'side' | 'front3q' | 'back3q' | 'back';
export const ALL_VIEWS: ViewId[] = ['front', 'front3q', 'side', 'back3q', 'back'];
export const VIEW_LABELS: Record<ViewId, string> = { front: 'zepředu', front3q: 'šikmo zepředu', side: 'z boku', back3q: 'šikmo zezadu', back: 'zezadu' };

/** Směr pohybu (8 směrů) → požadovaný pohled + zda jde o zrcadlenou (levou) stranu. */
export function viewForDirection(d: Direction): { view: ViewId; mirror: boolean } {
  switch (d) {
    case 'E': return { view: 'side', mirror: false };
    case 'W': return { view: 'side', mirror: true };
    case 'SE': return { view: 'front3q', mirror: false };
    case 'SW': return { view: 'front3q', mirror: true };
    case 'NE': return { view: 'back3q', mirror: false };
    case 'NW': return { view: 'back3q', mirror: true };
    case 'S': return { view: 'front', mirror: false };
    case 'N': return { view: 'back', mirror: false };
  }
}

export interface SkeletonViewDef {
  /** Promítnutý směr chůze v obraze (krok vpřed). */
  forward: Vec2;
  /** Vzdálenost kyčlí / ramen od osy těla (průmět do obrazu). */
  hipSpread: number;
  shoulderSpread: number;
  /** Vodorovný posun hlavy vůči krku. */
  headOffsetX: number;
  /** Vodorovný posun ramen vůči ose (z boku mírně vpřed). */
  shoulderOffsetX: number;
  /** Na které straně obrazu (−1 vlevo, +1 vpravo) jsou končetiny blíž ke kameře. Výchozí +1. */
  nearSide?: number;
}

export interface SkeletonTemplate {
  id: string;
  label: string;
  /** Výška postavy v logických jednotkách při měřítku 1. */
  height: number;
  bones: {
    thigh: number; shin: number; ankleHeight: number;
    /** pánev → krk */ torso: number;
    /** krk → střed hlavy */ neck: number;
    /** ramena pod krkem */ shoulderDrop: number;
    upperArm: number; forearm: number;
  };
  views: Partial<Record<ViewId, SkeletonViewDef>>;
  gait: {
    /** Délka cyklu chůze (2 kroky) v jednotkách při měřítku 1 – kroky jsou sladěné s posunem. */
    strideLength: number;
    /** Podíl cyklu, kdy noha stojí na zemi (stojná fáze). */
    stanceFraction: number;
    stepLift: number;
    armSwing: number;
    /** Maximální pokles pánve při kroku. */
    maxDip: number;
    sway: number;
    lean: number;
  };
  idle: { breathe: number; headAmp: number; shiftAmp: number; shiftPeriod: number };
  /** Povolené rozsahy koordinovaných proporcí (násobky). */
  proportions: { height: [number, number]; build: [number, number] };
  /** Povolené rozsahy parametrů pohybu (individualita bez náhodného třesení). */
  motionRanges: Record<Exclude<keyof MotionParams, 'phase' | 'armLag' | 'armLR'>, [number, number]> & { armLag?: [number, number]; armLR?: [number, number] };
  /** Geometrie boty vůči kotníku (pata vzadu, opěrný bod přednoží vpředu) v jednotkách. */
  foot?: { heel: number; toe: number };
}

/** Individuální parametry pohybu postavy (omezené rozsahem šablony). */
export interface MotionParams {
  strideScale: number;
  /** zpoždění paže v % cyklu (−2…+4) */
  armLag?: number;
  /** poměr amplitudy levé/pravé paže (0,85–1,15) */
  armLR?: number;
  armSwing: number;
  bob: number;
  sway: number;
  idleTempo: number;
  lean: number;
  /** Rychlost chůze jako násobek výchozí. */
  speed: number;
  /** Fázový posun klidových pohybů (0–1), aby lidé nepůsobili synchronně. */
  phase: number;
}

export const DEFAULT_MOTION: MotionParams = { strideScale: 1, armSwing: 1, bob: 1, sway: 1, idleTempo: 1, lean: 1, speed: 1, phase: 0 };

export interface Limb {
  root: Vec2; joint: Vec2; end: Vec2;
  /** Perspektivní zkrácení/prodloužení horního a dolního segmentu (1 = délka kosti). */
  k1?: number; k2?: number;
}

export interface SkeletonPose {
  view: ViewId;
  mirror: boolean;
  root: Vec2;
  /** pánev (střed kyčlí) */ hip: Vec2;
  /** krk / střed ramen */ neck: Vec2;
  /** střed ramen (pro testovací postavu) */ shoulder: Vec2;
  /** střed hlavy */ head: Vec2;
  headTilt: number;
  /** úhel trupu (−π/2 = svisle nahoru) */ torsoAngle: number;
  legs: [Limb, Limb]; // [zadní, přední]
  arms: [Limb, Limb]; // [zadní, přední (drží předměty)]
  /** natočení chodidel (rad) – jen při přenosu nohy */
  feet: [number, number];
  /** zkrácení/prodloužení boty podél chodidla (3D promítnutí; 1 = malovaný pohled) */
  feetK?: [number, number];
  /** lopata: matice spritu → lokální souřadnice, úchopy (D-držadlo, násada), pracovní hrana, β */
  tool?: { M: [number, number, number, number, number, number]; grips: [Vec2, Vec2]; edge: Vec2; beta: number; reachOk: boolean; held: [boolean, boolean] };
  /** zápěstí přední ruky (úchop se dopočítá z dílu ruky) */ handR: Vec2;
  /** body paty obou bot (lokálně) – kotva při došlapu */ heelPts?: [Vec2, Vec2];
  /** naklonění drženého kelímku (rad, záporně = okrajem k ústům) */ cupTilt?: number;
  /** aktuální zaboření obou bot do sněhu (lokální jednotky) */ snowSink?: [number, number];
  /** hůl (senior B): hrot na zemi, úchop v ruce, horní konec rukojeti; ruka (index paže), směr vpřed */
  cane?: { tip: Vec2; grip: Vec2; top: Vec2; hand: 0 | 1; fwd: number; len: number; tipLift: number };
  /** směr vpřed po zemi v lokálních souřadnicích (jednotkový krok = délka nohy; pro rekvizity) */ fwd?: Vec2;
  /** pád: fáze a kontaktní body (lokálně; slide = klouže) */
  fall?: { ph: FallPhase; contacts: { p: Vec2; slide: boolean; kind: string }[]; /** posun pánve na konci (lokálně) */ end: Vec2 };
}

export function ik(root: Vec2, target: Vec2, l1: number, l2: number, bendSign: number): Limb {
  const dx = target.x - root.x, dy = target.y - root.y;
  let d = Math.hypot(dx, dy);
  const maxD = l1 + l2 - 0.01;
  let tx = target.x, ty = target.y;
  if (d > maxD) { tx = root.x + (dx / d) * maxD; ty = root.y + (dy / d) * maxD; d = maxD; }
  const a = Math.atan2(ty - root.y, tx - root.x);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * Math.max(d, 1e-6)), -1, 1);
  const ang = a + bendSign * Math.acos(cosA);
  const joint = { x: root.x + Math.cos(ang) * l1, y: root.y + Math.sin(ang) * l1 };
  return { root, joint, end: { x: tx, y: ty } };
}

/**
 * Noha ve 3D: koleno se řeší v rovině nohy (u = vodorovně vpřed ve směru chůze, v = svisle dolů)
 * ve skutečných délkách kostí a teprve pak se promítne stejně jako chodidlo (u → g·u v obraze).
 * Při šikmé chůzi (ke kameře / od ní) se tak ohyb kolena zkrátí do hloubky – koleno nevyskakuje
 * do strany. Kyčel i kotník zůstávají přesně; zbytek (boční posun) se rozloží podél nohy.
 */
export function legIK3D(H: Vec2, A: Vec2, u: number, g: Vec2, l1: number, l2: number): Limb {
  const d = { x: A.x - H.x, y: A.y - H.y };
  const v = d.y - g.y * u; // svislá složka (dolů)
  let D = Math.hypot(u, v);
  const maxD = l1 + l2 - 0.01;
  const k = D > maxD ? maxD / D : 1;
  const uu = u * k, vv = v * k; D = Math.min(D, maxD);
  const ang = Math.atan2(vv, uu) - Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * Math.max(D, 1e-6)), -1, 1)); // koleno vpřed
  const ku = Math.cos(ang) * l1, kv = Math.sin(ang) * l1;
  // promítnutí; zbytek (boční složka a případné zkrácení) rozložit úměrně podél nohy
  const t = l1 / (l1 + l2);
  const proj = (pu: number, pv: number) => ({ x: g.x * pu, y: pv + g.y * pu });
  // (přes plnou délku: kotník se zkrátí po noze jako u rovinného IK, nenatahuje se kost)
  const p0 = proj(u, v), res = { x: d.x - p0.x, y: d.y - p0.y };
  const pA = proj(uu, vv), pK = proj(ku, kv);
  const joint = { x: H.x + pK.x + res.x * t, y: H.y + pK.y + res.y * t };
  const end = { x: H.x + pA.x + res.x, y: H.y + pA.y + res.y };
  const k1 = Math.hypot(joint.x - H.x, joint.y - H.y) / l1, k2 = Math.hypot(end.x - joint.x, end.y - joint.y) / l2;
  return { root: H, joint, end, k1, k2 };
}

/**
 * Paže ve 3D pro cíle „vpřed“ (práce, chytání, ukazování dopředu): cíl v obraze se rozloží na složku
 * vpřed (u, podle promítnutí směru pohledu g) a svislou (v); loket se řeší v této rovině ve skutečných
 * délkách a míří DOLŮ (pod spojnici rameno–zápěstí), pak se promítne. Váha w plynule prolne s rovinným
 * řešením (začátek/konec gesta). Zápěstí zůstává přesně v cíli (pokud je dosažitelné).
 */
export function armIK3D(R: Vec2, A: Vec2, g: Vec2, l1: number, l2: number, w = 1, anatomical = false): Limb {
  const flat = ik(R, A, l1, l2, 1);
  const gx = Math.abs(g.x) > 0.3 ? g.x : Math.sign(g.x || 1) * 0.3;
  const d = { x: A.x - R.x, y: A.y - R.y };
  const u = d.x / gx, v = d.y - g.y * u;
  let D = Math.hypot(u, v);
  const maxD = l1 + l2 - 0.01, k = D > maxD ? maxD / D : 1;
  const uu = u * k, vv = v * k; D = Math.min(D, maxD);
  // dvě řešení v rovině paže; převládne to s loktem NÍŽ (v = dolů), v podobné výšce plynulé prolnutí
  // (loket se otáčí přes hloubku) – žádný přeskok, loket nikdy nad rukou visící dolů
  const base = Math.atan2(vv, uu), al = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * Math.max(D, 1e-6)), -1, 1));
  const e1 = { u: Math.cos(base + al) * l1, v: Math.sin(base + al) * l1 }, e2 = { u: Math.cos(base - al) * l1, v: Math.sin(base - al) * l1 };
  // anatomicky (nástroj v obou rukou): předloktí se při ohnutí stáčí vždy dopředu → loket míří dozadu
  // (řešení base + al); jinak převládne nižší loket (gesta)
  const c = anatomical ? 1 : clamp((e1.v - e2.v) / (0.3 * l1), -1, 1); // +1 = první řešení; mezi nimi otočení lokte do hloubky
  const cu = (e1.u + e2.u) / 2, cv = (e1.v + e2.v) / 2;
  const eu = cu + (e1.u - cu) * c, ev = cv + (e1.v - cv) * c;
  const joint3 = { x: R.x + gx * eu, y: R.y + ev + g.y * eu };
  const end = { x: R.x + gx * uu, y: R.y + vv + g.y * uu };
  // pohled téměř zepředu/zezadu (malá průmětová složka vpřed): rovinné řešení v obraze (průmět je
  // kratší než skutečná vzdálenost, takže zůstává dosažitelný); mezi nimi plynulý přechod
  w *= clamp((Math.abs(g.x) - 0.2) / 0.3, 0, 1);
  const joint = { x: flat.joint.x + (joint3.x - flat.joint.x) * w, y: flat.joint.y + (joint3.y - flat.joint.y) * w };
  const endB = { x: flat.end.x + (end.x - flat.end.x) * w, y: flat.end.y + (end.y - flat.end.y) * w };
  return { root: R, joint, end: endB, k1: Math.hypot(joint.x - R.x, joint.y - R.y) / l1, k2: Math.hypot(endB.x - joint.x, endB.y - joint.y) / l2 };
}

// ------------------------------------------------------------------ lopata (tuhý nástroj)
/** Geometrie spritu lopaty (px): D-držadlo, objímka listu (osa násady), obrys spodní části listu. */
export const SHOVEL_SPRITE = {
  G: { x: 50, y: 55 }, AX: { x: 525, y: 185 },
  /** dolní úchop na násadě (podíl od D-držadla k objímce) */ grip2: 0.47,
  hull: [{ x: 600, y: 362 }, { x: 650, y: 387 }, { x: 700, y: 375 }, { x: 750, y: 363 }, { x: 800, y: 352 }, { x: 840, y: 342 }, { x: 838, y: 250 }, { x: 760, y: 172 }, { x: 610, y: 225 }],
  /** střed oblasti listu s nákladem a hrana vysypání (px) */ load: { x: 735, y: 300 }, lip: { x: 835, y: 300 },
  /** délka od D-držadla k hraně listu (m) */ lengthM: 1.3,
};
const Qm = 1.75 / 130;
/**
 * Poloha lopaty: najde natočení β co nejblíž požadovanému, při kterém nejnižší bod listu leží v (u, h)
 * a obě ramena dosáhnou na své úchopy (≤ 95 % délky paže, v rovině chůze). Vrací afinní matici
 * sprite → lokální souřadnice postavy (promítnutí jako chodidla), úchopy, hranu a β.
 */
export function solveShovel(t: { u: number; h: number; beta: number; oneHand?: boolean }, g: Vec2, shoulders: [Vec2, Vec2], torsoAngle: number, fsg: number, armLen: number) {
  void torsoAngle; void fsg;
  const S = SHOVEL_SPRITE, k = (S.lengthM / Qm) / Math.hypot(S.hull[1].x - S.G.x, S.hull[1].y - S.G.y); // jednotek na px
  const U = t.u / Qm, H = t.h / Qm;
  // sprite (x vpřed, y dolů) → rovina chůze (u, h) s natočením β
  const toW = (p: Vec2, b: number) => { const x = p.x * k, y = -p.y * k; return { u: x * Math.cos(b) - y * Math.sin(b), h: x * Math.sin(b) + y * Math.cos(b) }; };
  const proj = (w: { u: number; h: number }) => ({ x: g.x * w.u, y: -w.h + g.y * w.u });
  // ramena v rovině chůze (vpřed odhad z předklonu trupu, výška z obrazu)
  const grip2 = { x: S.G.x + (S.AX.x - S.G.x) * S.grip2, y: S.G.y + (S.AX.y - S.G.y) * S.grip2 };
  const place = (b: number) => {
    const hw = S.hull.map((p) => toW(p, b));
    let lo = 0; for (let i = 1; i < hw.length; i++) if (hw[i].h < hw[lo].h) lo = i;
    const off = { u: U - hw[lo].u, h: H - hw[lo].h }; // posun tak, aby nejnižší bod listu ležel v (U, H)
    const at = (p: Vec2) => { const w = toW(p, b); return { u: w.u + off.u, h: w.h + off.h }; };
    return { b, off, at, gw: [at(S.G), at(grip2)], edge: { u: U, h: H } };
  };
  // dosah se ověřuje skutečným IK paže (stejným, jaké pak ruce použijí): dlaň musí dosednout na úchop
  // a paže nesmí být natažená přes 95 % (lokty nejsou trvale propnuté)
  const up = armLen * 24 / 45, fo = armLen - up;
  const cost = (pl: ReturnType<typeof place>) => {
    let c = Math.abs(pl.b - t.beta);
    pl.gw.forEach((q, i) => {
      if (t.oneHand && i === 0) return;
      const tg = proj(q), l = armIK3D(shoulders[i], tg, g, up, fo, 1);
      const err = Math.hypot(l.end.x - tg.x, l.end.y - tg.y), ext = Math.hypot(l.end.x - shoulders[i].x, l.end.y - shoulders[i].y) / (Math.abs(g.x) > 0.35 ? 1e9 : armLen);
      if (err > 0.15) c += 10 + err;
      if (ext > 0.95) c += 2 * (ext - 0.95);
    });
    return c;
  };
  let best = place(t.beta), bc = cost(best);
  for (let d = -0.5; d <= 0.9 + 1e-9; d += 0.025) { const pl = place(t.beta + d); const c = cost(pl); if (c < bc - 1e-9) { bc = c; best = pl; } }
  // afinní matice: lokální = P · R(β) · diag(k, −k) · sprite + posun
  const ex = toW({ x: 1, y: 0 }, best.b), ey = toW({ x: 0, y: 1 }, best.b);
  const o = proj(best.off), ax = proj(ex), ay = proj(ey);
  const M: [number, number, number, number, number, number] = [ax.x, ax.y, ay.x, ay.y, o.x, o.y];
  return { M, grips: [proj(best.gw[0]), proj(best.gw[1])] as [Vec2, Vec2], edge: proj(best.edge), beta: best.b, reachOk: bc < 10 };
}

/**
 * IK s lokťem otočeným kolem osy kořen–cíl do hloubky: c = cos(φ) ∈ [−1, 1] (±1 = obě rovinná řešení,
 * 0 = loket přímo ke kameře / od ní). V obraze se loket posouvá po kolmici přes střed kružnice
 * lokte – nikdy se „nezlomí“ dozadu; segmenty se jen perspektivně zkrátí (k1, k2).
 */
export function ikRot(root: Vec2, target: Vec2, l1: number, l2: number, c: number): Limb {
  const dx = target.x - root.x, dy = target.y - root.y;
  let d = Math.hypot(dx, dy);
  const maxD = l1 + l2 - 0.01;
  let tx = target.x, ty = target.y;
  if (d > maxD) { tx = root.x + (dx / d) * maxD; ty = root.y + (dy / d) * maxD; d = maxD; }
  const n = { x: (tx - root.x) / Math.max(d, 1e-6), y: (ty - root.y) / Math.max(d, 1e-6) };
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * Math.max(d, 1e-6)), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const perp = { x: -n.y, y: n.x }; // (+1 odpovídá ik(..., bendSign = +1))
  const joint = { x: root.x + n.x * a + perp.x * h * c, y: root.y + n.y * a + perp.y * h * c };
  return { root, joint, end: { x: tx, y: ty }, k1: Math.hypot(joint.x - root.x, joint.y - root.y) / l1, k2: Math.hypot(tx - joint.x, ty - joint.y) / l2 };
}

/**
 * IK s plynulým parametrem ohybu b ∈ [−1, 1]: ±1 jsou obě rovinná řešení, mezi nimi se loket
 * otáčí přes hloubku (nadloktí drží délku, předloktí se v obraze zkrátí – vrací k2).
 */
export function ikBlend(root: Vec2, target: Vec2, l1: number, l2: number, b: number): Limb {
  const full = ik(root, target, l1, l2, 1);
  const t = full.end;
  const d = Math.hypot(t.x - root.x, t.y - root.y);
  const a = Math.atan2(t.y - root.y, t.x - root.x);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * Math.max(d, 1e-6)), -1, 1);
  const ang = a + b * Math.acos(cosA);
  const joint = { x: root.x + Math.cos(ang) * l1, y: root.y + Math.sin(ang) * l1 };
  const k2 = Math.hypot(t.x - joint.x, t.y - joint.y) / l2;
  return { root, joint, end: t, k1: 1, k2 };
}

/** Plynulý přechod hodnoty mezi náhodnými cíli (deterministicky z času a seedu) – přenesení váhy. */
function weightShift(t: number, period: number, seed: number): number {
  const k = Math.floor(t / period);
  const local = t / period - k;
  const a = hashNoise(seed, k) * 2 - 1, b = hashNoise(seed, k + 1) * 2 - 1;
  // přesun proběhne během prvních 20 % periody, pak se drží
  return a + (b - a) * smoothstep(clamp((local - 0.8) / 0.2, 0, 1));
}

/**
 * Póza kostry. Vstupem je jen stav animátoru (časově řízený simulací), šablona a parametry pohybu.
 *
 * Chůze: každá noha má stojnou fázi, během níž se kotník vůči pánvi posouvá lineárně dozadu přesně
 * o dráhu, kterou tělo urazí (fáze cyklu = uražená dráha / délka cyklu) ⇒ stojná noha na zemi neklouže.
 */
export interface PoseOptions {
  /** Skutečný směr chůze v lokálních souřadnicích obrazu (jednotkový vektor; x vpřed). Bez něj směr podle pohledu. */
  ground?: Vec2;
  /** jak moc je chodidlo vidět z boku: |cos(směr chůze vůči kameře)| (1 = bokem, 0 = ke kameře / od ní) */
  footSide?: number;
  /** Opěrné body pat ve světě převedené do lokálních souřadnic (null = noha bez kotvy). */
  anchors?: [Anchor | null, Anchor | null];
  /** Zaboření boty do sněhu (lokální jednotky postavy; 0 = mimo sníh). */
  snowSink?: number;
  /** Hrot hole ve světě (lokálně) z kotvy při došlapu. */
  caneTip?: Vec2 | null;
  /** Sněhový anděl čelem k divákovi (leží nohama ke kameře) – vlastní póza v rovině obrazu. */
  angelFront?: boolean;
}
/** Kotva paty: poloha a směr chodidla na zemi (lokálně), uložené při došlapu. */
export interface Anchor { x: number; y: number; gx?: number; gy?: number }

export function skeletonPose(tpl: SkeletonTemplate, view: ViewId, mirror: boolean, a: AnimState, holding: boolean, motion: MotionParams, seed = 0, opts: PoseOptions = {}): SkeletonPose {
  const v0 = tpl.views[view] ?? tpl.views.side ?? Object.values(tpl.views)[0]!;
  // rozkročení kyčlí a „čelnost“ plynule podle skutečného natočení (ne skokem při přepnutí pohledu po 45°):
  // z boku úzké, v ¾ pohledu podle šablony, zepředu / zezadu nejširší – nohy při otáčení nepřeskočí
  let hipSpread = v0.hipSpread, frontK = view !== 'side' ? 1 : 0;
  if (opts.footSide !== undefined && view !== 'side' || (opts.footSide !== undefined && opts.ground)) {
    const toward = view === 'front3q' || view === 'front' || (view === 'side' && (opts.ground?.y ?? 0) >= 0);
    const q3 = tpl.views[toward ? 'front3q' : 'back3q']?.hipSpread ?? v0.hipSpread;
    const full = tpl.views[toward ? 'front' : 'back']?.hipSpread ?? q3 * 1.12, sideV = tpl.views.side?.hipSpread ?? q3 * 0.28;
    const aS = Math.acos(clamp(opts.footSide ?? 1, 0, 1)), q = Math.PI / 4;
    hipSpread = aS < q ? sideV + (q3 - sideV) * (aS / q) : q3 + (full - q3) * ((aS - q) / q);
    frontK = clamp(aS / q, 0, 1);
  }
  const v = hipSpread === v0.hipSpread ? v0 : { ...v0, hipSpread };
  const B = tpl.bones, G = tpl.gait, I = tpl.idle;
  const fx = v.forward.x, fy = v.forward.y;
  // promítnutí země: skutečný směr pohybu (opora pak ve scéně drží i v zatáčkách); jinak stylizovaný pohled
  const gfx = opts.ground ? opts.ground.x : fx, gfy = opts.ground ? opts.ground.y : fy * 0.35;
  const ns = v.nearSide ?? 1; // strana blízkých končetin
  const b = a.walkBlend;
  const ph = a.walkPhase;
  const legLen = B.thigh + B.shin;
  const restHipY = -(B.ankleHeight + legLen * 0.99);
  const tIdle = a.idleTime * motion.idleTempo + motion.phase * 10;
  // sociální vrstva (gesta, kývnutí, chlad) – cíle rukou, náklony hlavy/trupu, posun pánve
  const soc = evalAll(a.gestures);

  // --- nohy: kontaktně řízená chůze podle tabulek (gaitProfile.ts, gaitKinematics.ts)
  // u = vpřed od pánve, h = výška nad zemí; pevné jsou kontaktní body, kolena dopočítá IK.
  const T = B.thigh, Sh = B.shin, AH = B.ankleHeight, L = legLen;
  const geom: FootGeom = footGeomOf(tpl);
  const w = a.gaitW ?? 0;
  const S = a.stride ?? strideLegLen(0.9) * L * motion.strideScale;
  const DEG = Math.PI / 180;
  const q0 = ph, q1 = (ph + 0.5) % 1; // lokální fáze nohou (0 = vzdálená / referenční, 1 = blízká)
  const qs = [q0, q1];
  const rel = heelRelOf(a);
  const gaitFeet = [footAt(q0, S, w, geom, rel[0] ?? undefined), footAt(q1, S, w, geom, rel[1] ?? undefined)];
  const idleFeet: [number, number] = a.startRest ?? [0.03 * L, -0.03 * L];
  const sideX = (i: number) => (i === 0 ? -1 : 1) * ns;
  let feet: { u: number; h: number; theta: number }[];
  const settleShift: Vec2[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  let gaitH = (meanPelvisHeight(w) + sampleGait('pelvisVerticalLegLen', q0, w) * motion.bob) * L;
  const idleH = AH + L * 0.99;
  let pelvisH: number;
  if (a.settle) {
    // zastavení: kontaktní body zůstávají, boty se položí, švihová noha dokročí s malým obloukem
    const st = a.settle, tt = smoothstep(st.t);
    const fr0 = [footAt(st.phase, st.stride, st.w, geom, st.heelRel?.[0] ?? undefined), footAt(st.phase + 0.5, st.stride, st.w, geom, st.heelRel?.[1] ?? undefined)];
    // zastavení z pomalé chůze (b0 < 1): začít z pózy, která byla vidět (prolnuté s klidovým postojem) – ne z plného kroku
    const b0 = st.b0 ?? 1;
    const fr = b0 >= 1 ? fr0 : fr0.map((f, i) => (f.contact !== 'swing' ? f : { ...f, u: idleFeet[i] + (f.u - idleFeet[i]) * b0, h: AH + (f.h - AH) * b0, theta: f.theta * b0 })); // opřená noha drží (kotva)
    const rest = restFeet(st.phase, st.stride, st.w, geom, st.heelRel);
    // bota, která se přesouvá (švihová nebo přisouvaná zadní), se zvedne malým obloukem
    feet = fr.map((f, i) => ({ u: f.u + (rest[i] - f.u) * tt, h: f.h + (AH - f.h) * tt + (f.contact === 'swing' || Math.abs(rest[i] - f.u) > 0.08 * L ? Math.sin(Math.PI * tt) * 0.03 * L : 0), theta: f.theta * (1 - tt) }));
    // opřené nohy: navázat na světovou kotvu z chůze (rozdíl vůči odhadu z dráhy se během dokročení rozplyne)
    for (let i = 0; i < 2; i++) {
      const o = opts.anchors?.[i], hr = st.heelRel?.[i];
      if (o && hr != null && fr[i].contact !== 'swing') settleShift[i] = { x: (o.x - (sideX(i) * v.hipSpread + gfx * hr)) * (1 - tt), y: (o.y - gfy * hr) * (1 - tt) };
    }
    const hG = (meanPelvisHeight(st.w) + sampleGait('pelvisVerticalLegLen', st.phase, st.w) * motion.bob) * L, hFrozen = idleH + (hG - idleH) * b0;
    pelvisH = hFrozen + (idleH - hFrozen) * tt;
    gaitH = pelvisH;
  } else if (b < 1) {
    // rozejití / klid: z klidových poloh do chůze; zvedající se noha se odlehčí a vykročí obloukem
    feet = gaitFeet.map((f, i) => ({ u: idleFeet[i] + (f.u - idleFeet[i]) * b, h: AH + (f.h - AH) * b, theta: f.theta * b }));
    pelvisH = idleH + (gaitH - idleH) * b;
  } else { feet = gaitFeet.slice(); pelvisH = gaitH; }
  const restS = a.settle ? restFeet(a.settle.phase, a.settle.stride, a.settle.w, geom, a.settle.heelRel) : null;
  const idleCenter = restS ? (restS[0] + restS[1]) / 2 : (idleFeet[0] + idleFeet[1]) / 2;
  const centerShift = idleCenter * (1 - b) * (a.settle ? smoothstep(a.settle.t) : 1); // v klidu je pánev nad chodidly
  // pánev: boční posun, rotace (yaw) a obliquita jako malé posuny kyčlí (ne rotace obrázku)
  const front = view !== 'side';
  const lateral = sampleGait('pelvisLateralLegLen', q0, w) * L * motion.sway * b * frontK;
  const yaw = sampleGait('pelvisRotationDeg', q0, w) * DEG * b;
  const obl = sampleGait('pelvisObliquityDeg', q0, w) * DEG * b * (0.3 + 0.7 * frontK);
  const halfHip = 0.08 * L;
  const shiftIdle = weightShift(tIdle, I.shiftPeriod, seed) * I.shiftAmp * (1 - b) * (0.3 + 0.7 * frontK);
  const gScale = (B.upperArm + B.forearm) / 45; // tabulky gest jsou pro paži 24 + 21 j.
  // dřep (sociální vrstva): pánev dolů o až 30 % délky nohy – kolena se pokrčí (chodidla stojí)
  const tool = a.tool ?? null;
  const crouch = Math.max(soc?.crouch ? soc.crouch * (1 - b) : 0, tool ? tool.crouch * (1 - 0.45 * b) : 0);
  const hip = { x: -ns * lateral * 0.7 + shiftIdle + gfx * centerShift + (soc ? soc.pelvisX * gScale * (1 - b) : 0) - gfx * crouch * 0.07 * L, y: -pelvisH + gfy * centerShift + crouch * 0.3 * L };
  const hipRoots = [0, 1].map((i) => {
    const sgn = i === 0 ? 1 : -1; // referenční (pravá) = noha 0
    const fwd = sgn * halfHip * Math.sin(yaw) * (0.6 + 0.4 * frontK);
    return { x: hip.x + sideX(i) * v.hipSpread + gfx * fwd, y: hip.y - sgn * halfHip * Math.sin(obl) + gfy * fwd };
  });
  // dosah: opřená noha nesmí být natažená přes délku. Odvalující se noha nejdřív víc zvedne patu
  // (rotace boty kolem pevného přednoží), teprve pak se sníží pánev. Opora se nikdy neposouvá.
  const maxD = (T + Sh) * 0.9995;
  // Opřená noha s kotvou: chodidlo se počítá vůči kotvě paty (pevný bod ve světě), jinak vůči pánvi.
  const anchored = [0, 1].map((i) => !!opts.anchors?.[i] && !a.settle && b > 0);
  const isAnch = (i: number) => anchored[i] && gaitFeet[i].contact !== 'swing';
  const baseOf = (i: number): Vec2 => (isAnch(i) ? opts.anchors![i]! : { x: sideX(i) * v.hipSpread, y: 0 });
  // opřená bota leží na zemi ve směru, ve kterém došlápla (i když tělo mezitím zatáčí)
  const gOf = (i: number): Vec2 => { const o = opts.anchors?.[i]; return isAnch(i) && o && o.gx !== undefined ? { x: o.gx, y: o.gy! } : { x: gfx, y: gfy }; };
  // pojistka: kotva, která se od odhadu z dráhy vzdálí víc než o MIS (prudký úhyb, otočka), se k němu přitáhne
  const MIS = 0.2 * L;
  const anchorPull = [0, 1].map((i) => {
    const o = opts.anchors?.[i];
    if (!o || !anchored[i] || rel[i] == null) return { x: 0, y: 0 };
    const est = { x: gfx * rel[i]!, y: gfy * rel[i]! }; // bez strany kyčle – nemění se při převrácení pohledu
    const dx = o.x - est.x, dy = o.y - est.y, m = Math.hypot(dx, dy);
    return m > MIS ? { x: -dx * (1 - MIS / m), y: -dy * (1 - MIS / m) } : { x: 0, y: 0 };
  });
  const anchorAt = (i: number): Vec2 => { const o = opts.anchors![i]!; return { x: o.x + anchorPull[i].x, y: o.y + anchorPull[i].y }; };
  const ankleXY = (f: { u: number; h: number }, i: number) => { const o = isAnch(i) ? anchorAt(i) : baseOf(i), g = gOf(i); return { x: o.x + g.x * f.u, y: o.y - f.h + g.y * f.u }; };
  for (let i = 0; i < 2; i++) if (anchored[i] && gaitFeet[i].contact !== 'swing') { const f = footAt(qs[i], S, w, geom, 0); feet[i] = b < 1 ? { ...f, theta: f.theta * b } : f; }
  // poklus: švihová noha se zvedá výš (koleno vpřed a nahoru, pata k hýždi), pánev níž a víc pérování
  const run = (a.run ?? 0) * b;
  if (run > 0) {
    const ev0 = gaitEvents(w);
    for (let i = 0; i < 2; i++) if (gaitFeet[i].contact === 'swing') {
      const sw = clamp((qs[i] - ev0.toeOff) / Math.max(0.05, 1 - ev0.toeOff), 0, 1);
      feet[i] = { ...feet[i], h: feet[i].h + Math.sin(Math.PI * Math.pow(sw, 0.8)) * 0.24 * L * run };
    }
    pelvisH += (-0.045 + 0.035 * Math.cos(4 * Math.PI * q0)) * L * run; gaitH = pelvisH;
  }
  // Perspektiva hloubky: krok do hloubky posune chodidlo i svisle (výš = dál). Nohy se proto
  // počítají v „plochém“ prostoru (jako z boku) a výsledek se zkosí – noha se zkrátí/prodlouží
  // perspektivou, místo aby se ohnula v koleni jako na schodech.
  // Kamera scény promítá krok do hloubky jen nepatrně (K = h/Z ≈ 0,03–0,12), proto se noha už
  // nezkosuje ani nenatahuje (zadání C4: zkosení jako náhradu hloubky odstranit).
  const shear = 0;
  const flat = (p: Vec2, i: number): Vec2 => ({ x: p.x, y: p.y - shear * (p.x - hipRoots[i].x) });
  const unflat = (p: Vec2, i: number): Vec2 => ({ x: p.x, y: p.y + shear * (p.x - hipRoots[i].x) });
  const reachAdjust = (f: { u: number; h: number; theta: number }, i: number) => {
    // délka nohy v obraze i skutečná (3D, vodorovná složka ve směru chodidla) – stejné míry jako
    // při snižování pánve níže, aby se úprava paty a pokles pánve nepřebíjely skokem
    const reach = (ff: { u: number; h: number }) => {
      const q = flat(ankleXY(ff, i), i), dx = q.x - hipRoots[i].x, dy = q.y - hipRoots[i].y, g = gOf(i);
      const an = isAnch(i) && rel[i] != null ? rel[i]! + ff.u : ff.u, kk = clamp((Math.abs(g.x) - 0.45) / 0.35, 0, 1);
      const u = kk > 0 ? an + (dx / g.x - an) * kk : an, vv = dy - g.y * u;
      return Math.max(Math.hypot(dx, dy), Math.hypot(u, vv));
    };
    if (reach(f) <= maxD) return f;
    // přednoží (pevný bod) a natočení: A = toe + R(θ)·(−toe, AH)
    const toeU = f.u - (-geom.toe * Math.cos(f.theta) - geom.AH * Math.sin(f.theta));
    let lo = f.theta, hi = -1.45;
    const at = (th: number) => ({ u: toeU + (-geom.toe * Math.cos(th) - geom.AH * Math.sin(th)), h: -geom.toe * Math.sin(th) + geom.AH * Math.cos(th), theta: th });
    if (reach(at(hi)) > maxD) return at(hi);
    for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (reach(at(mid)) > maxD) lo = mid; else hi = mid; }
    return at(hi);
  };
  const swingShift: Vec2[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  // délka předání ve švihu (podíl švihu): zadní noha drží pánev a rovinu ještě chvíli po odlepení; při 0,3
  // to u rychlé kadence dětí byly ~3 snímky a pánev vyskočila (s ní koleno)
  const SWC = 0.5;
  const swingCarry = [0, 0]; // jak moc noha v začátku švihu ještě „drží“ pánev (plynulé narovnání)
  // váha úprav plné chůze (odvalení, přenos do švihu, zaboření): plynule podle prolnutí chůze – dřív
  // se zapínaly skokem při b ≥ 1, takže drobný pokles rychlosti (b 1 → 0,97) nohou cukl
  const kb = a.settle ? 0 : smoothstep(clamp((b - 0.3) / 0.7, 0, 1));
  // přenos roviny nohy do začátku švihu počítat vždy – dřív se při kb = 0 (zastavování) vynuloval skokem
  // a rovina nohy (gLeg) se otočila na jediný snímek („uskočené“ koleno)
  if (!a.settle) {
    const ev0 = gaitEvents(w);
    for (let i = 0; i < 2; i++) if (gaitFeet[i].contact === 'swing') { const sw = (qs[i] - ev0.toeOff) / (1 - ev0.toeOff); if (sw < SWC) swingCarry[i] = 1 - smoothstep(sw / SWC); }
  }
  if (kb > 0) {
    const ev = gaitEvents(w);
    for (let i = 0; i < 2; i++) {
      const g = gaitFeet[i];
      // špička: když noha nedosáhne, zvedne se pata víc (otočení boty kolem přednoží) – postupně během
      // ~12 % kroku po zvednutí paty; zbytek mezitím dorovná pánev (jinak při zvednutí paty skok pánve)
      if (g.contact === 'toe') {
        const ra = reachAdjust(feet[i], i), k = smoothstep((qs[i] - ev.heelRise) / 0.12);
        const f0 = feet[i];
        let tgt = ra;
        if (k < 1) {
          const toeU = f0.u - (-geom.toe * Math.cos(f0.theta) - geom.AH * Math.sin(f0.theta)), th = f0.theta + (ra.theta - f0.theta) * k;
          tgt = { u: toeU + (-geom.toe * Math.cos(th) - geom.AH * Math.sin(th)), h: -geom.toe * Math.sin(th) + geom.AH * Math.cos(th), theta: th };
        }
        feet[i] = kb >= 1 ? tgt : { u: f0.u + (tgt.u - f0.u) * kb, h: f0.h + (tgt.h - f0.h) * kb, theta: f0.theta + (tgt.theta - f0.theta) * kb };
      }
      else if (g.contact === 'swing') {
        // úpravu z konce odvalení plynule přenést do začátku švihu (žádné cuknutí při odlepení)
        const sw = (qs[i] - ev.toeOff) / (1 - ev.toeOff);
        if (sw < SWC) {
          const k0 = 1 - smoothstep(sw / SWC), k = k0 * kb;
          const f0 = footAt(ev.toeOff - 1e-6, S, w, geom, rel[i] ?? undefined);
          let f1 = reachAdjust(f0, i);
          if (anchored[i]) {
            // skutečný konec opory (z kotvy, včetně úpravy dosahu) → posun v obraze vůči odhadu z dráhy
            const oa = opts.anchors![i]!, o = anchorAt(i), ag = oa.gx !== undefined ? { x: oa.gx, y: oa.gy! } : { x: gfx, y: gfy };
            const at = (ff: { u: number; h: number }) => ({ x: o.x + ag.x * ff.u, y: o.y - ff.h + ag.y * ff.u });
            const reach = (ff: { u: number; h: number }) => { const q = flat(at(ff), i); return Math.hypot(q.x - hipRoots[i].x, q.y - hipRoots[i].y); };
            let fa: { u: number; h: number; theta: number } = footAt(ev.toeOff - 1e-6, S, w, geom, 0);
            if (reach(fa) > maxD) {
              const toeU = fa.u - (-geom.toe * Math.cos(fa.theta) - geom.AH * Math.sin(fa.theta));
              const rot = (th: number) => ({ u: toeU + (-geom.toe * Math.cos(th) - geom.AH * Math.sin(th)), h: -geom.toe * Math.sin(th) + geom.AH * Math.cos(th), theta: th });
              let lo = fa.theta, hi = -1.45;
              if (reach(rot(hi)) > maxD) fa = rot(hi);
              else { for (let n = 0; n < 24; n++) { const mid = (lo + hi) / 2; if (reach(rot(mid)) > maxD) lo = mid; else hi = mid; } fa = rot(hi); }
            }
            const pA = at(fa);
            const pE = { x: sideX(i) * v.hipSpread + gfx * f0.u, y: -f0.h + gfy * f0.u };
            swingShift[i] = { x: (pA.x - pE.x) * k, y: (pA.y - pE.y) * k };
            f1 = { ...f0, theta: fa.theta };
          }
          feet[i] = { u: feet[i].u + (f1.u - f0.u) * k, h: feet[i].h + (f1.h - f0.h) * k, theta: feet[i].theta + (f1.theta - f0.theta) * k };
        }
      }
    }
  }
  // sníh: zatížená bota se během ~0,11 fáze zaboří (pata i přednoží zůstanou v prohlubni),
  // švihová z ní plynule vyjde; pánev se sníží o průměr zatížených
  const sinkMax = opts.snowSink ?? 0;
  const sink = [0, 1].map((i) => {
    if (sinkMax <= 0) return 0;
    if (a.settle) return sinkMax;
    const g = gaitFeet[i];
    const walkS = g.contact !== 'swing' ? sinkMax * smoothstep(qs[i] / 0.08) : sinkMax * swingCarry[i];
    return sinkMax + (walkS - sinkMax) * kb;
  });
  const ankles: Vec2[] = feet.map((f, i) => {
    let p = ankleXY(f, i);
    return { x: p.x + swingShift[i].x + settleShift[i].x, y: p.y + swingShift[i].y + settleShift[i].y + sink[i] };
  });
  if (sinkMax > 0) { const avg = (sink[0] + sink[1]) / 2; hip.y += avg; for (const r of hipRoots) r.y += avg; }
  // dopředná složka nohy (jednotky, vodorovně ve směru chůze) – pro 3D řešení kolena
  // dopředná složka nohy v rovině kotvy: opřená noha i noha v prvních snímcích švihu (ještě „nese“ pánev)
  // počítá ve směru, ve kterém došlápla – po odrazu se rovina nemění skokem (jinak pánev na pár snímků
  // poklesla), švih pak přechází do aktuálního směru plynule s váhou swingCarry
  const gLeg = (i: number): Vec2 => {
    const o = opts.anchors?.[i];
    if (!o || o.gx === undefined || !anchored[i]) return gOf(i);
    if (isAnch(i)) return { x: o.gx, y: o.gy! };
    const k = swingCarry[i]; return k > 0 ? { x: gfx + (o.gx - gfx) * k, y: gfy + (o.gy! - gfy) * k } : gOf(i);
  };
  // (náhrada při chůzi ke kameře / od ní: u opřené nohy s kotvou je feet.u vůči kotvě paty, ne vůči
  // pánvi → přičíst polohu kotvy vůči pánvi; jinak noha 27 j. za tělem vypadala jako 14 j. před ním)
  const uPelvis = (i: number, u: number) => (isAnch(i) && rel[i] != null ? rel[i]! + u : u);
  // průmět v obraze dx / g.x je přesný jen při velkém |g.x|; u hranice (chůze šikmo ke kameře) dělení
  // malým číslem zvětší drobnou boční odchylku na desítky jednotek (dítě pak „sedlo“) → plynulý přechod
  // k hodnotě z kroku (pevný bod opory vůči pánvi)
  const legU = (i: number) => {
    const g = gLeg(i), dx = ankles[i].x - hipRoots[i].x, an = uPelvis(i, feet[i].u);
    const k = clamp((Math.abs(g.x) - 0.45) / 0.35, 0, 1);
    return k > 0 ? an + (dx / g.x - an) * k : an;
  };


  let lower = 0;
  for (let i = 0; i < 2; i++) {
    const w8 = a.settle || gaitFeet[i].contact !== 'swing' ? 1 : 1 + (swingCarry[i] - 1) * kb;
    if (w8 <= 0) continue;
    const fa = flat(ankles[i], i);
    const dx = fa.x - hipRoots[i].x, dy = fa.y - hipRoots[i].y; // dy > 0: kotník pod kyčlí
    if (dx * dx + dy * dy > maxD * maxD) lower = Math.max(lower, w8 * (dy - Math.sqrt(Math.max(0, maxD * maxD - dx * dx))));
    // skutečná (3D) délka nohy: vodorovná složka u se v šikmém pohledu v obraze zkracuje
    // měkce: nad 97 % délky se vzdálenost kyčel–kotník k 99,5 % blíží plynule (pánev o kousek níž, koleno
    // nepatrně pokrčené) – u plně natažené nohy jinak drobný pohyb pánve hodil kolenem o několik pixelů
    const u = legU(i), vv = dy - gLeg(i).y * u, D = Math.hypot(u, vv), Lm = T + Sh, ds = Lm * 0.97, de = Lm * 0.995 - ds;
    if (D > ds && vv > 0) { const Dk = ds + de * (1 - Math.exp(-(D - ds) / de)); lower = Math.max(lower, w8 * (vv - Math.sqrt(Math.max(0, Dk * Dk - u * u)))); }
  }
  if (lower > 0) { hip.y += lower; for (const r of hipRoots) r.y += lower; }
  const legs = [0, 1].map((i) => {
    if (!shear) return legIK3D(hipRoots[i], ankles[i], legU(i), gLeg(i), T, Sh);
    // posun z hloubky rozložit podél nohy podle polohy CHODIDLA (ne kolena): ohnuté koleno tak
    // neklesá k zemi a obě části nohy se zkrátí/prodlouží stejným dílem. Zkrácení nejvýš ±15 %
    // (jinak „gumové“ nohy) – zbytek vyrovná ohnutí kolena.
    const sFull = ankles[i].y - flat(ankles[i], i).y, tk = T / (T + Sh);
    let best: Limb | null = null;
    for (const f of [1, 0.75, 0.5, 0.25, 0]) {
      const sA = sFull * f, A = ankles[i];
      const l = ik(hipRoots[i], { x: A.x, y: A.y - sA }, T, Sh, -1);
      const joint = { x: l.joint.x, y: l.joint.y + sA * tk }, end = { x: l.end.x, y: l.end.y + sA };
      const k1 = Math.hypot(joint.x - l.root.x, joint.y - l.root.y) / T, k2 = Math.hypot(end.x - joint.x, end.y - joint.y) / Sh;
      best = { root: l.root, joint, end, k1, k2 };
      if (Math.max(k1, k2) <= 1.15 && Math.min(k1, k2) >= 0.85) break;
    }
    return best!;
  }) as [Limb, Limb];
  // bota ve 3D: natočení chodidla v rovině nohy (θ) promítnuté jako země (g); vůči malovanému
  // pohledu (nativní směr vpřed) se boty natočí a zkrátí/prodlouží podél chodidla – při chůzi
  // ke kameře se bota zkrátí, místo aby se jen točila v rovině obrazu
  // Malovaná bota odpovídá natočení pohledu (3/4 ≈ 35° od boku). Při chůzi nahoru/dolů obrazem se
  // směr chodidla do obrazu NEPŘENÁŠÍ jako otočení v rovině (bota by mířila svisle dolů/nahoru) – jen
  // se zkrátí do hloubky; sklon chodidla (došlap patou, odraz špičkou) se v rovině obrazu natočí jen
  // tolik, kolik je chodidlo vidět z boku (side = |cos| úhlu chůze vůči kameře).
  const side = opts.footSide ?? 1, side0 = Math.abs(fx) > 0.9 ? 1 : 0.82;
  const footProj = feet.map((f) => ({
    ang: -f.theta * clamp(side, 0.25, 1),
    k: clamp((side / side0) * Math.cos(f.theta) + (1 - side) * 0.2, 0.85, 1.12), // (víc zkrátit nejde – holínka by odkryla konec nohavice)
  }));
  const footAng = footProj.map((p) => p.ang);
  // body paty v lokálních souřadnicích (pro uložení kotvy při došlapu)
  const heelPts = ankles.map((A, i) => { const g = gOf(i), th = feet[i].theta, hu = -geom.heel * Math.cos(th) + geom.AH * Math.sin(th), hh = -geom.heel * Math.sin(th) - geom.AH * Math.cos(th); return { x: A.x + g.x * hu, y: A.y - hh + g.y * hu }; }) as [Vec2, Vec2];
  void qs;

  // --- trup, krk, hlava: předklon a jeho kmitání z tabulky, hlava stabilizovaná (absolutní pitch)
  const breathe = (0.5 + 0.5 * Math.sin((tIdle / 3.6) * Math.PI * 2)) * I.breathe;
  const fsg = Math.sign(fx || 1);
  const trunkPitch = (sampleGait('trunkPitchDeg', q0, w) + (motion.lean - 1) + 9 * (a.run ?? 0)) * DEG * b;
  const torsoAngle = -Math.PI / 2 + trunkPitch * fsg - shiftIdle * 0.004 - (soc ? soc.trunkDeg * DEG : 0) + (crouch * 0.42 + (tool ? tool.lean * 0.38 : 0)) * fsg * Math.max(0.45, Math.abs(fx)); // dřep / práce s nástrojem: trup vpřed (ve 3/4 pohledu se předklon ke kameře zkracuje)
  const neck = { x: hip.x + Math.cos(torsoAngle) * B.torso, y: hip.y + Math.sin(torsoAngle) * B.torso - breathe };
  const headTiltIdle = I.headAmp * (Math.sin(tIdle * 0.71 + motion.phase * 6.2) + 0.5 * Math.sin(tIdle * 1.37 + motion.phase * 3.1));
  const headPitch = sampleGait('headPitchDeg', q0, w) * DEG * b;
  let headTilt = headTiltIdle * (1 - b) + (headPitch - trunkPitch) * fsg; // odečíst orientaci rodiče
  if (soc) headTilt += -soc.headDeg * DEG + soc.trunkDeg * DEG * 0.5 - crouch * 0.25 * fsg; // hlava částečně kompenzuje trup (i předklon)
  if (a.speaking) {
    // mluvčí: drobný neperiodický pohyb hlavy (žádná ústa – jen náznak, do ±1,2°)
    const ts = a.idleTime;
    headTilt += (0.6 * Math.sin(ts * 3.1 + motion.phase * 5) + 0.4 * Math.sin(ts * 4.7 + 1.3) + 0.3 * Math.sin(ts * 1.9)) * 0.9 * DEG;
  }
  const head = { x: neck.x + v.headOffsetX, y: neck.y - B.neck };
  const shoulder = { x: neck.x + v.shoulderOffsetX, y: neck.y + B.shoulderDrop };

  // --- paže: tabulka ramene a lokte vůči stejnostranné noze (pravá paže vzadu při došlapu pravé nohy)
  const thoraxYaw = sampleGait('thoraxRotationDeg', q0, w) * DEG * b;
  const halfSh = Math.max(v.shoulderSpread, 0.1 * L);
  const armRoot = (i: number) => {
    const sgn = i === 0 ? 1 : -1;
    const fwd = sgn * halfSh * Math.sin(thoraxYaw) * (front ? 1 : 0.6);
    return { x: shoulder.x + sideX(i) * v.shoulderSpread + fx * fwd, y: shoulder.y + fy * fwd * 0.35 };
  };
  const lag = (motion.armLag ?? 0) / 100;
  const armFK = (i: number): Limb => {
    const root = armRoot(i);
    const q = qs[i] - lag;
    const rk = (a.run ?? 0) * b;
    const scale = motion.armSwing * (i === 0 ? motion.armLR ?? 1 : 2 - (motion.armLR ?? 1)) * (1 + 1.3 * rk);
    const sh = sampleGait('shoulderFlexDeg', q, w), shMean = -4;
    const shoulderFlex = (-2 + (shMean + (sh - shMean) * scale + 2) * b) * DEG;
    const elbow = (10 + (sampleGait('elbowFlexDeg', q, w) - 10) * b + 70 * rk) * DEG; // poklus: lokty pokrčené ~90°
    const out = v.shoulderSpread ? sideX(i) * 2.5 : 0;
    const vec = (t: number, len: number) => ({ x: Math.sin(t) * len * fx, y: Math.cos(t) * len + Math.sin(t) * len * fy * 0.4 });
    const ua = trunkPitch * fsg * 0 + shoulderFlex + trunkPitch; // absolutní úhel nadloktí (vpřed kladně)
    const e = vec(ua, B.upperArm), w2 = vec(ua + elbow, B.forearm);
    const joint = { x: root.x + e.x + out * 0.5, y: root.y + e.y };
    return { root, joint, end: { x: joint.x + w2.x + out * 0.5, y: joint.y + w2.y } };
  };
  const backRoot = armRoot(0), frontRoot = armRoot(1);
  const armBackFK = armFK(0), armFrontFK = armFK(1);
  const swingTarget = (root: Vec2, _r: number) => (root === frontRoot ? armFrontFK.end : armBackFK.end);
  let backTarget: Vec2 | null = null;
  const holdPos = { x: frontRoot.x + 13 * fx + (v.shoulderSpread ? 3 * ns : 0), y: hip.y - 4 };
  let frontTarget: Vec2 | null = holding ? holdPos : null;

  let cupTilt = 0, armShorten = 0;
  const act = a.action;
  if (act && act.clip !== null) {
    const t = act.duration > 0 ? act.time / act.duration : 1;
    switch (act.clip) {
      case 'talk': {
        const g = Math.sin((act.time / 0.7) * Math.PI * 2);
        backTarget = { x: backRoot.x + 12 * fx, y: shoulder.y + 22 + g * 5 };
        headTilt += g * 0.05;
        break;
      }
      case 'receive': {
        const reach = { x: frontRoot.x + 30 * fx, y: shoulder.y + 20 };
        const k = t < 0.55 ? smoothstep(t / 0.55) : 1 - smoothstep((t - 0.55) / 0.45);
        const rest = holding ? holdPos : swingTarget(frontRoot, 0);
        frontTarget = { x: rest.x + (reach.x - rest.x) * k, y: rest.y + (reach.y - rest.y) * k };
        break;
      }
      case 'drink': {
        // zvednout obloukem k ústům (0–30 %), naklonit a napít se (doušek ve 42 %), sklopit a pomalu spustit
        const raise = t < 0.3 ? smoothstep(t / 0.3) : t < 0.64 ? 1 : 1 - smoothstep((t - 0.64) / 0.36);
        const tip = t < 0.22 ? 0 : t < 0.36 ? smoothstep((t - 0.22) / 0.14) : t < 0.56 ? 1 : t < 0.68 ? 1 - smoothstep((t - 0.56) / 0.12) : 0;
        // ústa (rukavice drží kelímek pod okrajem; zezadu je kelímek schovaný před obličejem)
        const mouth = { x: head.x + (view === 'back3q' ? 16 : view === 'side' ? 14 : 13) * fx, y: head.y + (view === 'back3q' ? 15 : 17) };
        const arc = Math.sin(Math.PI * raise) * 5; // ruka jde obloukem kousek před tělem
        frontTarget = { x: holdPos.x + (mouth.x - holdPos.x) * raise + arc * fx, y: holdPos.y + (mouth.y - holdPos.y) * raise - tip * 1.5 };
        // zadání D01: hlava jen 1–2° (náznak), kelímek u úst nakloněný ~15° (max. 25°)
        headTilt += -(0.012 * raise + 0.02 * tip) * fsg;
        cupTilt = -(0.1 * raise + 0.17 * tip);
        // paže míří k obličeji dopředu (od/ke kameře) – perspektivně se zkrátí, místo aby trčel loket
        armShorten = (view === 'back3q' ? 0.42 : 0.12) * raise;
        break;
      }
      case 'lidDrop': {
        // druhá ruka: k okraji víka (0–28 %), zvednout víko (32–50 %), držet, zavřít (75–87 %), zpět
        const lerp = (p: Vec2, q: Vec2, k: number) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k });
        const reach = smoothstep(t / 0.28) * (1 - smoothstep((t - 0.87) / 0.13));
        const lift = t < 0.32 ? 0 : t < 0.5 ? smoothstep((t - 0.32) / 0.18) : t < 0.75 ? 1 : 1 - smoothstep((t - 0.75) / 0.12);
        const lidEdge = { x: backRoot.x + 26 * fx, y: hip.y - 4 }, lidUp = { x: backRoot.x + 15 * fx, y: shoulder.y - 1 };
        backTarget = lerp(armBackFK.end, lerp(lidEdge, lidUp, lift), reach);
        // ruka s kelímkem nad otvor (45–58 %), pustit (58 %), zpět
        const dk = t < 0.45 ? 0 : t < 0.58 ? smoothstep((t - 0.45) / 0.13) : t < 0.7 ? 1 : 1 - smoothstep((t - 0.7) / 0.15);
        const restF = holding ? holdPos : swingTarget(frontRoot, 0);
        frontTarget = lerp(restF, { x: frontRoot.x + 24 * fx, y: hip.y - 10 }, dk);
        headTilt += 0.06 * reach * fsg; // pohled dolů do koše
        break;
      }
      case 'drop': {
        const down = { x: frontRoot.x + 26 * fx, y: hip.y + 8 };
        const k = t < 0.5 ? smoothstep(t / 0.5) : 1 - smoothstep((t - 0.5) / 0.5);
        const rest = holding ? holdPos : swingTarget(frontRoot, 0);
        frontTarget = { x: rest.x + (down.x - rest.x) * k, y: rest.y + (down.y - rest.y) * k };
        break;
      }
    }
  }
  // loket vždy dolů/ven: zezadu (blízká ruka vpravo) je ohyb opačný
  const bend = 1;
  const ka = 1 - armShorten;
  const frontArm = (): Limb => { const l = ik(frontRoot, frontTarget!, B.upperArm * ka, B.forearm * ka, bend); return ka < 1 ? { ...l, k1: ka, k2: ka } : l; };
  // sociální gesta: cíl zápěstí ve vlastních souřadnicích paže (x ven od těla, y nahoru vůči ramenům)
  // se prolne se základní pózou (klid, chůze, držení kelímku nebo akce) podle obálky klipu
  if (soc && (soc.arms[0] || soc.arms[1])) {
    const roots = [backRoot, frontRoot];
    for (let i = 0; i < 2; i++) {
      const g = soc.arms[i];
      if (!g || g.w <= 0) continue;
      const dirX = g.fwd ? fx : v.shoulderSpread ? sideX(i) : fx; // práce: dopředu ve směru pohledu
      const base = i === 0 ? (backTarget ?? armBackFK.end) : (frontTarget ?? armFrontFK.end);
      const tgt = g.rel ? { x: base.x + dirX * g.p.x * gScale, y: base.y - g.p.y * gScale } : { x: roots[i].x + dirX * (g.p.x - 8.7) * gScale, y: shoulder.y - g.p.y * gScale };
      const t2 = { x: base.x + (tgt.x - base.x) * g.w, y: base.y + (tgt.y - base.y) * g.w };
      if (i === 0) backTarget = t2; else frontTarget = t2;
    }
  }
  const arms = [backTarget ? ik(backRoot, backTarget, B.upperArm, B.forearm, bend) : armBackFK, frontTarget ? frontArm() : armFrontFK] as [Limb, Limb];
  // pracovní/vpřed mířící gesta: loket ve 3D (rovina paže vpřed × výška, skutečné délky kostí),
  // pak promítnutí jako u nohou – ruka natažená ke kameře se zkrátí, loket se nezlomí do ostrého úhlu
  if (soc) for (let i = 0; i < 2; i++) {
    const g = soc.arms[i];
    if (!g || g.w <= 0 || !g.fwd || (i === 1 && armShorten > 0)) continue;
    const l = arms[i], gF = { x: fx, y: fy * 0.35 };
    arms[i] = armIK3D(l.root, l.end, gF, B.upperArm, B.forearm, g.w);
  }
  // gesto: loket míří dolů (ne „kuřecí křídlo“). Přechod mezi oběma větvemi IK je plynulý –
  // loket se otáčí přes hloubku, takže předloktí se v obraze perspektivně zkrátí (k2 < 1).
  // Paže na levé straně obrazu má při gestu ven loket ve výchozí větvi nahoře; s obálkou gesta
  // plynule přejde do druhé větve (loket dolů) – závisí jen na straně paže a váze, ne na
  // okamžitém cíli, takže se loket nepřeklápí uprostřed pohybu.
  // Gesta k tělu/hlavě/do strany: z obou řešení IK plynule převládne to s NIŽŠÍM loktem (rameno
  // nedovolí loket nad hlavou s předloktím visícím dolů). Když jsou obě podobně vysoko, loket se
  // otáčí přes hloubku (ikBlend zkrátí předloktí) – žádný přeskok. Váha gesta prolne s klidovou větví.
  if (soc) for (let i = 0; i < 2; i++) {
    const g = soc.arms[i];
    if (!g || g.w <= 0 || g.fwd || g.rel || (i === 1 && armShorten > 0)) continue;
    const l = arms[i];
    // loket ven od těla a dolů (pól paže; strana paže v obraze je v daném pohledu pevná → bez překlápění)
    const sx = v.shoulderSpread ? sideX(i) : (i === 0 ? -1 : 1) * Math.sign(fx || 1) * -1;
    const pole = { x: sx * 0.38, y: 0.92 };
    const jA = ikRot(l.root, l.end, B.upperArm, B.forearm, 1).joint, jB = ikRot(l.root, l.end, B.upperArm, B.forearm, -1).joint;
    const sA = (jA.x - l.root.x) * pole.x + (jA.y - l.root.y) * pole.y, sB = (jB.x - l.root.x) * pole.x + (jB.y - l.root.y) * pole.y;
    const pref = clamp((sA - sB) / (1.5 * B.upperArm), -1, 1); // +1: řešení +1 lépe odpovídá pólu
    const b = bend + (pref - bend) * g.w;
    arms[i] = ikRot(l.root, l.end, B.upperArm, B.forearm, b);
  }
  // hůl (senior B): hrot se pohybuje s podpíranou nohou (opora = noha na zemi, švih = švih nohy),
  // během opory stojí ve světě (kotva z animátoru). Délka hole je pevná, ruka drží rukojeť; náklon
  // hole vyplývá z polohy hrotu a ruky (ta jde s tělem) – žádné natahování paže ani hole.
  let caneOut: SkeletonPose['cane'];
  const el = a.elder;
  if (el && ELDER_PROFILES[el.p].cane && !tool) {
    const hI: 0 | 1 = (el.side === 'R') === !mirror ? 1 : 0, lI = 1 - hI;
    const ev = gaitEvents(w), qL = qs[lI], dNow = a.dist ?? 0;
    const hc = heelAtContact(S, w, geom) + geom.heel + TIP_AHEAD * L; // hrot při došlapu (vůči pánvi)
    const lat = sideX(hI) * Math.max(v.hipSpread * 1.8, v.shoulderSpread * 1.2);
    const at = (u: number, h = 0) => ({ x: lat + gfx * u, y: -h + gfy * u });
    // kotva hrotu ve scéně (přesná i v zatáčce); pojistka: kotva daleko od odhadu z dráhy (přesun
    // postavy mimo scénu, prudká otočka) se nepoužije
    // (měřeno od chodidel, ne od odhadu – ten se při přepnutí pohledu mění, kotva ve scéně ne)
    const ct0 = opts.caneTip ?? null, ct = ct0 && Math.abs(ct0.x) < 1.1 * L && Math.abs(ct0.y) < 0.6 * L ? ct0 : null;
    let tipW: Vec2, hW = 0;
    if (qL < ev.toeOff) tipW = ct ?? at(el.tip != null ? el.tip - dNow : hc - qL * S);
    else {
      const sw = (qL - ev.toeOff) / (1 - ev.toeOff), k = smoothstep(sw);
      const p0 = ct ?? at(el.tip != null ? el.tip - dNow : hc - qL * S); // start ve světě
      const p1 = at(hc + (1 - qL) * S); // kde hrot dopadne (současně s patou)
      hW = Math.sin(Math.PI * sw) * 0.06 * L;
      tipW = { x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k - hW };
    }
    const uIdle = (feet[0].u + feet[1].u) / 2 + 0.2 * L;
    const bb = a.settle ? 1 - smoothstep(a.settle.t) : b;
    const pI = at(uIdle);
    // opřený hrot s kotvou stojí i během rozejití a dokročení (prolíná se jen hrot ve vzduchu)
    const plantedXY = ct && qL < ev.toeOff ? ct : null;
    const tip = plantedXY ?? { x: pI.x + (tipW.x - pI.x) * bb, y: pI.y + (tipW.y - pI.y) * bb };
    const hT = plantedXY ? 0 : hW * bb, u = gfx ? (tip.x - lat) / gfx : uIdle;
    const shoulderH = AH + 0.99 * L + B.torso - B.shoulderDrop;
    const Lc = shoulderH - 0.86 * (B.upperArm + B.forearm); // pevná délka hole (≈ výška zápěstí)
    const root = arms[hI].root, armL = B.upperArm + B.forearm;
    const gripAt = (al: number) => ({ x: tip.x + gfx * Lc * Math.sin(al), y: tip.y - Lc * Math.cos(al) + gfy * Lc * Math.sin(al) });
    const HAND = 3.2; // zápěstí nad úchopem (pěst kolem rukojeti)
    const reachOf = (al: number) => { const g = gripAt(al); return Math.hypot(g.x - root.x, g.y - HAND - root.y); };
    // ruka jde s tělem kousek před pánví → náklon; když by na úchop nedosáhla, náklon se upraví
    const uHand = hip.x * gfx + 0.07 * L;
    let al = Math.asin(clamp((uHand - u) / Lc, -0.38, 0.5));
    if (reachOf(al) > armL * 0.97) {
      let best = al, bc = Infinity;
      for (let k = 0; k <= 60; k++) { const t = -0.7 + (1.4 * k) / 60, r = reachOf(t), c = Math.max(0, r - armL * 0.97) * 10 + Math.abs(t - al); if (c < bc) { bc = c; best = t; } }
      al = best;
    }
    let liftedBy = 0;
    // ani tak nedosáhne (krajní poloha při otočce): hůl se nadzvedne a přisune k ruce (hrot ve vzduchu),
    // nikdy mezera mezi rukou a rukojetí
    { const g = gripAt(al), w = { x: g.x, y: g.y - HAND }, dx = w.x - root.x, dy = w.y - root.y, dd = Math.hypot(dx, dy), lim = armL * 0.97;
      if (dd > lim) { const k = (dd - lim) / dd; tip.x -= dx * k; tip.y -= dy * k; liftedBy = Math.hypot(dx * k, dy * k); } }
    const grip = gripAt(al), top = gripAt(al + 0.0); top.y -= 2.2;
    arms[hI] = ik(root, { x: grip.x, y: grip.y - HAND }, B.upperArm, B.forearm, 1);
    caneOut = { tip, grip, top, hand: hI, fwd: Math.sign(gfx || fx || 1), len: Lc, tipLift: hT + liftedBy };
  }
  // nástroj (lopata): tuhý sprite, úchopy z něj, ruce na úchopy (3D IK); hlava míří k listu
  let toolOut: SkeletonPose['tool'];
  if (tool) {
    const gF = { x: gfx, y: gfy };
    // D-držadlo (horní úchop) drží ruka, jejíž rameno je v obraze vzadu (proti směru vpřed); dolní
    // úchop ta vpředu – paže se nikdy nekříží přes trup (v obou pohledech i se zrcadlením)
    const rear: 0 | 1 = backRoot.x <= frontRoot.x ? 0 : 1, fore: 0 | 1 = rear === 0 ? 1 : 0;
    const roots = [backRoot, frontRoot];
    const sol0 = solveShovel(tool, gF, [roots[rear], roots[fore]], torsoAngle, fsg, B.upperArm + B.forearm);
    const sol = { ...sol0, grips: (rear === 0 ? sol0.grips : [sol0.grips[1], sol0.grips[0]]) as [Vec2, Vec2] }; // úchopy podle paží
    const held: [boolean, boolean] = [false, false];
    for (const i of [fore, rear]) {
      if (tool.oneHand && i === rear) continue;
      const l = armIK3D(arms[i].root, sol.grips[i], gF, B.upperArm, B.forearm, 1, true);
      // nedosažitelný horní úchop (postava bokem, přechod do nesení): lopatu drží jen dolní ruka
      if (i === rear && Math.hypot(l.end.x - sol.grips[i].x, l.end.y - sol.grips[i].y) > 0.5) continue;
      arms[i] = l; held[i] = true;
    }
    toolOut = { ...sol, held };
    headTilt += -0.05 * fsg * (tool.h < 0.2 ? 1 : 0);
  }
  const out: SkeletonPose = { fwd: { x: gfx, y: gfy }, view, mirror, root: { x: 0, y: 0 }, hip, neck, shoulder, head, headTilt, torsoAngle, legs, arms, feet: [footAng[0], footAng[1]], feetK: [footProj[0].k, footProj[1].k], handR: arms[1].end, heelPts, cupTilt, snowSink: [sink[0], sink[1]], tool: toolOut, cane: caneOut };
  const kc: KeyCtx = { B, v, L, AH, gfx, gfy, fsg, ns, front, side: opts.footSide ?? 1, sideX };
  const handsLate = a.sit?.kind === 'climb' || !!a.sit?.key; // na štaflích: ruce (háček, vypínač) až po póze nohou
  if (a.hands && a.hands.w > 0 && !handsLate) applyHands(out, a.hands, kc);
  // bruslení: póza z cílů; pád na ledě se z ní prolne (pád se počítá až po ní)
  if (a.skate) applyKey(out, a.skate, 1, { swap: false, latS: 1, du: 0, signedLat: true, end: 0 }, kc);
  if (a.sit && a.sit.w > 0 && a.sit.kind === 'angel' && opts.angelFront) applyAngelFront(out, a.sit.t, a.sit.w, kc);
  else if (a.sit && a.sit.w > 0) applyKey(out, a.sit.key ?? benchPose(a.sit.kind, a.sit.t, a.sit.dur, a.sit.r, a.sit.h), a.sit.w, { swap: false, latS: 1, du: 0, signedLat: true, end: 0 }, kc);
  if (a.hands && a.hands.w > 0 && handsLate) applyHands(out, a.hands, kc);
  if (a.fall) applyFall(out, a.fall, kc);
  return out;
}

/**
 * Pád: póza celého těla z klíčů (fallPoses.ts) – pánev, trup, hlava, chodidla a ruce jako cíle,
 * končetiny IK (koleno ve 3D jako při chůzi). Na začátku se z běžné pózy prolne (0,2 s), na konci
 * zpět (0,35 s). Boční složka (lat) se promítá podle pohledu: zepředu/zezadu do šířky, z boku do hloubky.
 */
function applyFall(o: SkeletonPose, f: { v: import('./fallPoses').FallVariant; s: 1 | -1; t: number; du?: number }, c: KeyCtx) {
  const dur = fallDuration(f.v);
  const k = sampleFall(f.v, f.t);
  const w = smoothstep(f.t / 0.2) * (1 - smoothstep((f.t - (dur - 0.35)) / 0.35));
  applyKey(o, k, w, { swap: f.s < 0, latS: f.v === 'side' ? f.s : 1, du: f.du ?? 0, signedLat: false, end: fallEndShift(f.v) }, c);
}
/**
 * Cíle rukou (manipulace s předměty): ruka jde IK na bod v rovině chůze, paže se nikdy neprodlouží –
 * nedosažitelný cíl se zastaví na 97 % dosahu. Prolnutí váhou w z běžné pózy (bez skoku).
 */
function applyHands(o: SkeletonPose, hd: NonNullable<AnimState['hands']>, c: KeyCtx) {
  const { B, v, L, gfx, gfy, ns, front } = c;
  const kx = front ? ns * 0.75 : 0, ky = front ? 0.1 : 0.3, w = clamp(hd.w, 0, 1);
  const reach = (B.upperArm + B.forearm) * 0.97;
  const arms = [...o.arms] as [Limb, Limb];
  for (let i = 0; i < 2; i++) {
    const q = hd.t[i]; if (!q) continue;
    const lat = q.lat ?? 0, tg = q.local ?? { x: gfx * q.u * L + lat * L * kx, y: gfy * q.u * L - q.h * L + lat * ns * L * ky };
    const root = { x: o.shoulder.x + c.sideX(i) * v.shoulderSpread, y: o.shoulder.y };
    let T = { x: o.arms[i].end.x + (tg.x - o.arms[i].end.x) * w, y: o.arms[i].end.y + (tg.y - o.arms[i].end.y) * w };
    const dx = T.x - root.x, dy = T.y - root.y, dd = Math.hypot(dx, dy);
    if (dd > reach) T = { x: root.x + (dx / dd) * reach, y: root.y + (dy / dd) * reach };
    arms[i] = ik(root, T, B.upperArm, B.forearm, 1);
  }
  o.arms = arms; o.handR = arms[1].end;
}
type KeyCtx = { B: SkeletonTemplate['bones']; v: SkeletonViewDef; L: number; AH: number; gfx: number; gfy: number; fsg: number; ns: number; front: boolean; side: number; sideX: (i: number) => number };
/**
 * Póza celého těla z cílů (pánev, trup, hlava, chodidla, ruce v násobcích délky nohy vůči pánvi na
 * zemi) – pády i bruslení. Boční složka (lat) se promítá podle pohledu; `signedLat` = vzdálená strana
 * výš, blízká níž (bruslení), jinak obě stejně (pád do strany).
 */
function applyKey(o: SkeletonPose, k: import('./fallPoses').FallKey, w: number, opt: { swap: boolean; latS: number; du: number; signedLat: boolean; end: number }, c: KeyCtx) {
  const { B, v, L, AH, gfx, gfy, fsg, ns, front } = c;
  const DEG = Math.PI / 180;
  const swap = opt.swap, ix = (i: number) => (swap ? 1 - i : i);
  const latS = opt.latS;
  const kx = front ? ns * 0.75 : 0, ky = front ? 0.1 : 0.3; // boční osa v obraze
  const du = opt.du;
  const P = (q: { u: number; h: number; lat?: number }, base = 0) => { const lat = (q.lat ?? 0) * latS, qu = q.u - du; return { x: gfx * qu * L + lat * L * kx, y: gfy * qu * L - base - q.h * L + (opt.signedLat ? lat * ns : Math.abs(lat) * Math.sign(latS)) * L * ky }; };
  const mix = (a: Vec2, b: Vec2) => ({ x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w });
  const hip = mix(o.hip, P(k.hip));
  const ta = -Math.PI / 2 + k.pitch * DEG * fsg + (k.roll ?? 0) * DEG * (front ? ns * latS : 0);
  const torsoAngle = o.torsoAngle + (ta - o.torsoAngle) * w;
  const rot = (x: number, y: number) => { const r = torsoAngle + Math.PI / 2, cs = Math.cos(r), sn = Math.sin(r); return { x: x * cs - y * sn, y: x * sn + y * cs }; };
  const neck = { x: hip.x + Math.cos(torsoAngle) * B.torso, y: hip.y + Math.sin(torsoAngle) * B.torso };
  const ho = rot(v.headOffsetX, -B.neck), so = rot(v.shoulderOffsetX, B.shoulderDrop);
  const head = { x: neck.x + ho.x, y: neck.y + ho.y }, shoulder = { x: neck.x + so.x, y: neck.y + so.y };
  const g = { x: gfx, y: gfy };
  const legs = [0, 1].map((i) => {
    const q = k.feet[ix(i)], root = { x: hip.x + c.sideX(i) * v.hipSpread, y: hip.y };
    const A = mix(o.legs[i].end, P(q, AH));
    // dopředná složka: z obrazu (přesné při chůzi napříč) ↔ z klíče (ke kameře / od ní) – plynulý přechod, ne práh
    const an = (q.u - k.hip.u) * L, kk = clamp((Math.abs(gfx) - 0.45) / 0.35, 0, 1);
    const u = kk > 0 ? an + ((A.x - root.x) / gfx - an) * kk : an;
    return legIK3D(root, A, u, g, B.thigh, B.shin);
  }) as [Limb, Limb];
  const arms = [0, 1].map((i) => {
    const root = { x: shoulder.x + c.sideX(i) * v.shoulderSpread, y: shoulder.y };
    return ik(root, mix(o.arms[i].end, P(k.hands[ix(i)])), B.upperArm, B.forearm, 1);
  }) as [Limb, Limb];
  const fa = [0, 1].map((i) => o.feet[i] + (-(k.feet[ix(i)].th ?? 0) * DEG * clamp(c.side, 0.25, 1) * fsg - o.feet[i]) * w) as [number, number];
  // kontakty (ladění): chodidla, ruce, kolena, sed; „~“ = klouže
  const contacts: { p: Vec2; slide: boolean; kind: string }[] = [];
  for (const fl of k.c) {
    const slide = fl.endsWith('~'), id = fl.replace('~', ''), n = Number(id[1]);
    const j = id === 's' ? -1 : swap ? 1 - n : n;
    const p = id === 's' ? { x: hip.x, y: hip.y + 0.1 * L } : id[0] === 'f' ? legs[j].end : id[0] === 'h' ? arms[j].end : legs[j].joint;
    contacts.push({ p, slide, kind: id[0] });
  }
  Object.assign(o, { hip, neck, head, shoulder, torsoAngle, legs, arms, feet: fa, handR: arms[1].end, headTilt: o.headTilt + (-k.head * DEG * fsg - o.headTilt) * w, cane: undefined, fall: { ph: k.ph, contacts, end: { x: gfx * (opt.end - du) * L, y: gfy * (opt.end - du) * L } } });
}

/** Geometrie chůze ze šablony (výchozí bota podle zadání: pata 0,042 L, přednoží 0,113 L). */
export function footGeomOf(tpl: SkeletonTemplate): FootGeom {
  const L = tpl.bones.thigh + tpl.bones.shin;
  return { L, AH: tpl.bones.ankleHeight, heel: tpl.foot?.heel ?? 0.042 * L, toe: tpl.foot?.toe ?? 0.113 * L };
}

export function boneAngle(from: Vec2, to: Vec2): number { return Math.atan2(to.y - from.y, to.x - from.x); }

/**
 * Sněhový anděl zepředu: dítě leží na zádech nohama k divákovi, tělo míří do hloubky scény (na obrazovce
 * nahoru, perspektivně zkrácené – stylizovaný nadhled ilustrace). Paže se v tazích rozpažují v rovině
 * sněhu od boků přes vodorovnou polohu až nad hlavu, nohy se rozevírají do V. Lehnutí a vstávání jsou
 * plynulé prolnutí ze stoje (a zpět) přes podřep. Časování tahů = ANGEL_TIMES (otisk ve sněhu roste s nimi).
 */
function applyAngelFront(o: SkeletonPose, t: number, w0: number, c: KeyCtx) {
  const { B, L } = c, T = ANGEL_TIMES;
  const sm = (x: number) => { const q = clamp(x, 0, 1); return q * q * (3 - 2 * q); };
  // váha lehu: dolů 0,3–3,4 s, nahoru 14,2–17,8 s
  const lie = sm((t - 0.3) / 3.1) * (1 - sm((t - 14.2) / 3.6));
  // fáze tahu: 0 = paže u boků, 1 = nad hlavou; nohy roznožené během tahu
  let arm = 0, leg = 0;
  for (const [i, t0] of T.strokes.entries()) { const q = (t - t0) / 2.55; if (q > 0 && q < 1) { const amp = [0.85, 1, 0.92][i]; arm = Math.sin(Math.PI * q) * amp; leg = Math.min(1, Math.sin(Math.PI * q) * 1.6) * amp; } }
  const fz = 0.5; // zkrácení hloubky (stylizovaný nadhled)
  const hip = { x: 0, y: -0.1 * L }, tl = B.torso * fz * 0.95;
  const neck = { x: 0, y: hip.y - tl }, head = { x: 0, y: neck.y - B.neck * fz * 0.9 };
  const shoulder = { x: 0, y: neck.y + B.shoulderDrop * fz };
  const sw = (c.v.shoulderSpread || 6) * 1.25, hw = (c.v.hipSpread || 5) * 1.1, LL = B.thigh + B.shin, AL = B.upperArm + B.forearm;
  const straight = (root: Vec2, end: Vec2, l1: number, l2: number): Limb => { const d = Math.hypot(end.x - root.x, end.y - root.y), k = Math.min(1, d / (l1 + l2)), f = l1 / (l1 + l2); return { root, joint: { x: root.x + (end.x - root.x) * f, y: root.y + (end.y - root.y) * f }, end, k1: k, k2: k }; };
  const legs = [0, 1].map((i) => {
    const sd = c.sideX(i), root = { x: hip.x + sd * hw, y: hip.y };
    const spread = (0.1 + 0.32 * leg) * LL, end = { x: root.x + sd * spread, y: root.y + Math.sqrt(Math.max(0, LL * LL - spread * spread)) * fz * 0.9 };
    return straight(root, end, B.thigh, B.shin);
  }) as [Limb, Limb];
  const arms = [0, 1].map((i) => {
    const sd = c.sideX(i), root = { x: shoulder.x + sd * sw, y: shoulder.y };
    // úhel od „podél těla k nohám“ (0) přes vodorovně (π/2) po „nad hlavu“ (≈ 0,85 π); svislá složka zkrácená hloubkou
    const al = 0.12 * Math.PI + arm * 0.72 * Math.PI, R = AL * 0.95;
    const end = { x: root.x + sd * Math.sin(al) * R, y: root.y + Math.cos(al) * R * fz };
    return straight(root, end, B.upperArm, B.forearm);
  }) as [Limb, Limb];
  const w = clamp(w0, 0, 1) * lie;
  const mix = (a: Vec2, b: Vec2) => ({ x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w });
  const mixL = (a: Limb, b: Limb): Limb => ({ root: mix(a.root, b.root), joint: mix(a.joint, b.joint), end: mix(a.end, b.end), k1: (a.k1 ?? 1) + ((b.k1 ?? 1) - (a.k1 ?? 1)) * w, k2: (a.k2 ?? 1) + ((b.k2 ?? 1) - (a.k2 ?? 1)) * w });
  // přechod stoj ↔ leh přes podřep: kolena se pokrčí uprostřed přechodu (ne „propadnutí“ rovných nohou)
  const mid = Math.sin(Math.PI * w);
  const ls = o.legs.map((l, i) => { const m = mixL(l, legs[i]); if (mid > 0.05) { const kx = c.sideX(i) * 0.12 * L * mid; m.joint = { x: m.joint.x + kx, y: m.joint.y - 0.08 * L * mid }; } return m; }) as [Limb, Limb];
  Object.assign(o, {
    hip: mix(o.hip, hip), neck: mix(o.neck, neck), head: mix(o.head, head), shoulder: mix(o.shoulder, shoulder),
    torsoAngle: o.torsoAngle + (-Math.PI / 2 - o.torsoAngle) * w, headTilt: o.headTilt * (1 - w),
    legs: ls, arms: o.arms.map((l, i) => mixL(l, arms[i])) as [Limb, Limb],
    feet: [o.feet[0] * (1 - w), o.feet[1] * (1 - w)], feetK: [1 - 0.35 * w, 1 - 0.35 * w],
    fall: { ph: 'pause', contacts: w > 0.6 ? [{ p: hip, slide: false, kind: 's' }] : [], end: { x: 0, y: 0 } },
  });
  o.handR = o.arms[1].end;
}

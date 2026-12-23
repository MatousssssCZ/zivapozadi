import type { AgentState } from '../sim/types';
import type { CharacterManifest } from '../anim/manifest';
import { resolveDirection } from '../anim/manifest';
import { figurePose, TEST_FIGURE_TEMPLATE, type BaseDir } from '../anim/testFigure';
import type { GaitContext } from '../anim/animator';
import type { DepthSettings, SceneSettings } from '../model/types';
import { cameraFor, groundStepLocal, worldAngleOfScreen, Q, type Camera } from '../scene/camera';
import type { CharacterAppearance } from '../anim/partLibrary';
import { resolveView } from '../anim/partLibrary';
import { VIEW_FADE } from '../anim/animator';
import { gaitEvents } from '../anim/gaitProfile';
import { skeletonPose, viewForDirection, footGeomOf, type SkeletonPose, type ViewId, type PoseOptions, type Anchor } from '../anim/skeleton';
import { depthScaleAt } from '../scene/geometry';
import { assembleRig, scaledTemplate, type RigAssembly } from './rigRenderer';
import { accessoriesOf, type AccessorySpec } from './accessories';

/** Vektorové doplňky (čepice, šála, palčáky) místo malovaných – výchozí zapnuto. */
let vectorAccessories = true;
export function setVectorAccessories(on: boolean) { vectorAccessories = on; }
import type { Vec2 } from '../math/vec';
import { hashString } from '../math/rng';
import { ELDER_PROFILES } from '../anim/elderGait';
import { BLADE_H } from '../sim/rink';
import type { MotionParams, SkeletonTemplate } from '../anim/skeleton';
import { bodyOf, templateFor, type BodyProfile } from '../vector/body';
import { outfitById, outfitFor, carolOutfit, villageOutfit, type Outfit } from '../vector/outfit';
import { figureGeo } from '../vector/figure';
import type { FootGeom } from '../anim/gaitKinematics';

/** Vektorové postavy (tělo, oděv, hlava bez rastrových dílů) – kostra, činnosti a kontakty zůstávají společné. */
/** VEKTOR=1 (Node skripty, testy) zapne vektorové postavy ve všech scénách */
export const VECTOR_ENV = typeof process !== 'undefined' && !!process.env?.VEKTOR;
let vectorFigures = VECTOR_ENV;
export function setVectorFigures(on: boolean) { vectorFigures = on; }
export function vectorFiguresOn() { return vectorFigures; }
/** Vektorová těla s malovanou hlavou a obličejem (nastavení scény `paintedHeads`). */
let paintedHeads = false;
export function setPaintedHeads(on: boolean) { paintedHeads = on; }
export function paintedHeadsOn() { return paintedHeads; }
/** Dobové oblečení scény (`scene.period`) – nastaví simulace při vzniku, stejně jako malované hlavy. */
let outfitPeriod: string | undefined;
export function setOutfitPeriod(p: string | undefined) { outfitPeriod = p; }

/**
 * Pohlaví a věk podle malované hlavy (štítky knihovny): muži 01, 02, 05, 06, 09, 10; ženy 03, 04, 07,
 * 08, 11, 12; senioři 09–12; dětská hlava = dítě (pohlaví neurčené). Bez hlavy z knihovny → null.
 */
export function headIdentity(app: CharacterAppearance | undefined): { sex: 'm' | 'f' | null; age: 'adult' | 'senior' | 'child' } | null {
  const h = app?.variants?.head; if (!h) return null;
  if (/child/.test(h)) return { sex: null, age: 'child' };
  const m = /head_(\d+)/.exec(h); if (!m) return { sex: null, age: 'adult' };
  const n = Number(m[1]);
  return { sex: [1, 2, 5, 6, 9, 10].includes(n) ? 'm' : [3, 4, 7, 8, 11, 12].includes(n) ? 'f' : null, age: n >= 9 ? 'senior' : 'adult' };
}

/** Vektorový plán postavy: tělesný profil, outfit (stabilní ze seedu) a kostra podle profilu. */
export function vectorPlan(tpl: SkeletonTemplate & { id: string }, app: CharacterAppearance, routine?: string, carol?: { sex?: 'm' | 'f'; outfit?: string }): { body: BodyProfile; outfit: Outfit; tpl: SkeletonTemplate } {
  const child = /child/.test(tpl.id), hid = headIdentity(app);
  // s malovanou hlavou: věk a stavba podle hlavy (senior s šedivou hlavou nedostane mladý outfit)
  const age = child ? 'child' : paintedHeads && hid ? (hid.age === 'senior' ? 'senior' : 'adult') : app.seed % 7 === 0 ? 'senior' : 'adult';
  // zpěvák koled: dobové oblečení podle zadaného pohlaví (stavba těla s ním souhlasí)
  if (routine === 'caroler') { const of = carol?.outfit ? outfitById(carol.outfit) : undefined, sx = child ? undefined : (carol?.sex ?? of?.sex); const b = bodyOf(app.seed, child ? 'child' : of?.age === 'senior' ? 'senior' : 'adult', sx); return { body: b, outfit: of ?? carolOutfit(app.seed >> 3, child ? 'child' : 'adult', sx ?? b.sex), tpl: templateFor(tpl, b) }; }
  const body = bodyOf(app.seed, age, paintedHeads && hid?.sex ? hid.sex : undefined);
  // pracovní role (traktorista): pracovní mundúr místo náhodného oblečení
  if (routine === 'plow' && !child) { const w = outfitById('w_workwear'); if (w) return { body, outfit: w, tpl: templateFor(tpl, body) }; }
  // kočí: dlouhý kabát, cylindr a šála (dobový vzhled ke saním)
  if (routine === 'coachman' && !child) { const b = bodyOf(app.seed, age === 'senior' ? 'senior' : 'adult', 'm'); return { body: b, outfit: carolOutfit(app.seed >> 3, 'adult', 'm'), tpl: templateFor(tpl, b) }; }
  // oblečení podle pohlaví: z malované hlavy (malované hlavy), jinak ze stavby těla (vektorová hlava)
  // dobové děti: holky sukni a šátek, kluci kabátek / svetr (pohlaví ze stavby těla, jako u dospělých)
  const sex = child ? (outfitPeriod === 'village1930' ? body.sex : undefined) : paintedHeads && hid?.sex ? hid.sex : body.sex;
  return { body, outfit: outfitPeriod === 'village1930' ? villageOutfit(app.seed >> 3, age, sex) : outfitFor(app.seed >> 3, age, sex), tpl: templateFor(tpl, body) };
}

export interface CharacterVisual {
  x: number; y: number; scale: number; mirror: boolean;
  pose: SkeletonPose & { base?: BaseDir };
  /** Sestava malovaných dílů (backend `skeleton`). */
  rig?: RigAssembly;
  /** Úchopový bod přední ruky v lokálních souřadnicích. */
  grip: Vec2;
  /** Požadovaný a skutečně použitý pohled (náhrada je explicitní). */
  view?: { requested: ViewId; used: ViewId; substituted: boolean };
  warning?: string;
  /** Vektorová postava: tělo, outfit, geometrie chodidla. */
  vec?: { body: BodyProfile; outfit: Outfit; foot: FootGeom };
}

/** Pohybové parametry upravené profilem seniora (předklon, menší švih paží a pohupování). */
export function motionOf(agent: AgentState, m: MotionParams): MotionParams {
  const e = agent.anim.elder; if (!e) return m;
  const p = ELDER_PROFILES[e.p];
  return { ...m, lean: m.lean + p.leanDeg + e.dLean, armSwing: m.armSwing * p.armSwing, bob: m.bob * p.bob, sway: m.sway * 1.15 };
}

export interface CharacterLook { baseScale: number; appearance?: CharacterAppearance; routine?: string; carol?: { sex?: 'm' | 'f'; outfit?: string } }

/**
 * Jediný zdroj pravdy pro vizuální polohu postavy a jejích úchopových bodů
 * (používá simulace, náhled i export).
 */
export function characterVisual(agent: AgentState, m: CharacterManifest, look: CharacterLook, sceneOrDepth: DepthSettings | SceneSettings): CharacterVisual {
  // kamera scény (při samotném nastavení hloubky: šířka 1920 px, zorný úhel 50°)
  const scene: SceneSettings = 'depth' in sceneOrDepth ? sceneOrDepth : { width: 1920, height: 1080, depth: sceneOrDepth } as SceneSettings;
  const depth = scene.depth, cam = cameraFor(scene);
  const scale = look.baseScale * depthScaleAt(depth, agent.pos.y + (agent.lift ?? 0)); // svah: měřítko z hloubky terénu
  // vizuální kořen = poloha na trase + posun z rozestupů (simulace ho mění jen spolu s kroky)
  const x = agent.pos.x + (agent.off?.x ?? 0);
  const y = agent.pos.y + (agent.off?.y ?? 0);
  const lib = m.rigLibrary, app = look.appearance;
  if (m.backend === 'skeleton' && lib && app) {
    const tpl = lib.bodyTemplates.find((t) => t.id === app.bodyTemplate) ?? lib.bodyTemplates[0];
    // sněhový anděl: vždy čelem k divákovi (leží nohama ke kameře, rozpažuje do stran) – ne z profilu
    const angel = agent.anim.sit?.kind === 'angel';
    const req = angel ? { view: 'front' as ViewId, mirror: false } : viewForDirection(agent.anim.dir);
    const rv = { ...resolveView(tpl, req.view) };
    const vp = vectorFigures && look.routine !== 'baker' ? vectorPlan(scaledTemplate(tpl, app.proportions) as SkeletonTemplate & { id: string }, app, look.routine, look.carol) : null;
    const stpl = vp ? vp.tpl : scaledTemplate(tpl, app.proportions);
    const paintedView = rv.use; // malované díly (pomocná sestava: úchopy, kotvy) jen v ¾ pohledech
    if (vp && !paintedHeads && vp.tpl.views[req.view]) { rv.use = req.view; rv.substituted = false; } // vektorová postava má všechny pohledy
    const pose = skeletonPose(stpl, rv.use, req.mirror, agent.anim, agent.holding !== null && agent.holdingKind !== 'bag' && agent.holdingKind !== 'mitten' && agent.holdingKind !== 'shovel', motionOf(agent, app.motion), hashString(agent.id), { ...groundOptions(agent, x, y, scale, req.mirror, cam), snowSink: (agent.snowDepth ?? 0) > 0 && agent.anim ? (agent.snowDepth ?? 0) / Q : 0 });
    // zastavení / pokračování v chůzi: póza se krátce prolne z předchozího režimu (dokročení ↔ chůze)
    const mf = agent.anim.modeFade;
    if (mf && mf.age < VIEW_FADE && !angel) {
      const alt = mf.kind === 'toSettle' ? { ...agent.anim, settle: null, walkBlend: mf.wb } : { ...agent.anim, settle: mf.settle, walkBlend: mf.wb ?? agent.anim.walkBlend };
      const altAgent = { ...agent, anim: alt } as AgentState;
      const old = skeletonPose(stpl, rv.use, req.mirror, alt, agent.holding !== null && agent.holdingKind !== 'bag' && agent.holdingKind !== 'mitten' && agent.holdingKind !== 'shovel', motionOf(agent, app.motion), hashString(agent.id), { ...groundOptions(altAgent, x, y, scale, req.mirror, cam), snowSink: (agent.snowDepth ?? 0) > 0 && agent.anim ? (agent.snowDepth ?? 0) / Q : 0 });
      const k = mf.age / VIEW_FADE, s = k * k * (3 - 2 * k);
      // opřená noha (kotva ve světě) se neprolíná – stojí; prolne se jen švihová noha a trup
      const ev = gaitEvents(agent.anim.gaitW ?? 0), keep = [0, 1].map((i) => (mf.kind === 'fromSettle' && ((agent.anim.walkPhase + i * 0.5) % 1) < ev.toeOff ? { leg: structuredClone(pose.legs[i]), heel: pose.heelPts ? { ...pose.heelPts[i] } : null, foot: pose.feet[i] } : null));
      blendPose(pose as unknown as Record<string, unknown>, old as unknown as Record<string, unknown>, 1 - s, false, new Set());
      keep.forEach((kp, i) => { if (!kp) return; pose.legs[i] = kp.leg; if (kp.heel && pose.heelPts) pose.heelPts[i] = kp.heel; pose.feet[i] = kp.foot; });
    }
    // přepnutí pohledu při zatáčení: kostra se krátce prolne ze starého pohledu (nohy nepřeskočí)
    const vf = agent.anim.viewFrom, va = agent.anim.viewAge ?? VIEW_FADE;
    if (vf && !angel && va < VIEW_FADE) {
      const ro = viewForDirection(vf); let oldView = resolveView(tpl, ro.view).use; if (vp && !paintedHeads && vp.tpl.views[ro.view]) oldView = ro.view;
      const old = skeletonPose(stpl, oldView, ro.mirror, agent.anim, agent.holding !== null && agent.holdingKind !== 'bag' && agent.holdingKind !== 'mitten' && agent.holdingKind !== 'shovel', motionOf(agent, app.motion), hashString(agent.id), { ...groundOptions(agent, x, y, scale, ro.mirror, cam), snowSink: (agent.snowDepth ?? 0) > 0 && agent.anim ? (agent.snowDepth ?? 0) / Q : 0 });
      // ještě starší prolnutí (rychlé otáčení): stará póza sama prolnutá z předchozího pohledu
      const vp2 = agent.anim.viewPrev;
      if (vp2 && vp2.age < VIEW_FADE) {
        const r2 = viewForDirection(vp2.from); let v2 = resolveView(tpl, r2.view).use; if (vp && !paintedHeads && vp.tpl.views[r2.view]) v2 = r2.view;
        const old2 = skeletonPose(stpl, v2, r2.mirror, agent.anim, agent.holding !== null && agent.holdingKind !== 'bag' && agent.holdingKind !== 'mitten' && agent.holdingKind !== 'shovel', motionOf(agent, app.motion), hashString(agent.id), { ...groundOptions(agent, x, y, scale, r2.mirror, cam), snowSink: (agent.snowDepth ?? 0) > 0 && agent.anim ? (agent.snowDepth ?? 0) / Q : 0 });
        const k2 = vp2.age / VIEW_FADE, s2 = k2 * k2 * (3 - 2 * k2);
        blendPose(old as unknown as Record<string, unknown>, old2 as unknown as Record<string, unknown>, 1 - s2, r2.mirror !== ro.mirror, new Set());
      }
      const k = va / VIEW_FADE, s = k * k * (3 - 2 * k);
      blendPose(pose as unknown as Record<string, unknown>, old as unknown as Record<string, unknown>, 1 - s, ro.mirror !== req.mirror, new Set());
    }
    const vSpec = vp ? specOfOutfit(vp.outfit, app.seed) : null;
    const rig = assembleRig(lib, tpl, app, pose, paintedView, vSpec ?? (vectorAccessories && look.routine !== 'baker' ? accessoriesOf(app, /child/.test(tpl.id)) : null));
    // závěj přes spodek zabořené boty (kreslí se hned po botě; barvu dodá vykreslování z pozadí)
    // brusle: nůž pod podrážkou (pata → přednoží), výška držáku = BLADE_H délky nohy
    if (agent.anim.skate || agent.anim.bladesOn) {
      const g = footGeomOf(stpl), Lg = stpl.bones.thigh + stpl.bones.shin;
      rig.blades = [0, 1].map((i) => {
        const A = pose.legs[i].end, r = pose.feet[i], cs = Math.cos(r), sn = Math.sin(r);
        const P = (x: number, y: number) => ({ x: A.x + x * cs - y * sn, y: A.y + x * sn + y * cs });
        return { heel: P(-g.heel, g.AH), toe: P(g.toe, g.AH), drop: BLADE_H * Lg };
      }) as RigAssembly['blades'];
    }
    if (pose.snowSink) {
      const g = footGeomOf(stpl);
      rig.snowLips = [0, 1].map((i) => {
        const sk = pose.snowSink![i];
        if (sk < 0.05) return null;
        const A = pose.legs[i].end;
        // celá podrážka: od paty po špičku (s malým přesahem)
        return { x: A.x + (g.toe - g.heel) / 2, y: A.y + g.AH - sk, w: (g.heel + g.toe) * 1.12, h: Math.max(0.5, sk * 0.9), px: A.x, py: A.y, rot: pose.feet[i] };
      }) as RigAssembly['snowLips'];
    }
    if (vp) {
      // úchop: dlaň blízké ruky (vektorová ruka navazuje na předloktí)
      const a1 = pose.arms[1], d = { x: a1.end.x - a1.joint.x, y: a1.end.y - a1.joint.y }, dl = Math.hypot(d.x, d.y) || 1;
      rig.grip = { x: a1.end.x + (d.x / dl) * vp.body.hand * 0.55, y: a1.end.y + (d.y / dl) * vp.body.hand * 0.55 };
      // doplňky z outfitu (sladěné barvy); geometrie: hlava z malby (malované hlavy) nebo z vektorové hlavy,
      // krk, trup a ruce vždy z vektorového těla
      const vg = figureGeo(pose, vp.body, rv.use), pg = rig.acc?.geo;
      rig.acc = { spec: vSpec!, geo: paintedHeads && pg ? { ...pg, neck: vg.neck, torsoUp: vg.torsoUp, neckW: vg.neckW, hands: vg.hands, back: vg.back } : vg, order: rig.acc?.order ?? { hat: 0, scarf: 0, mitten: [0, 0] } };
    }
    return { x, y, scale, mirror: req.mirror, pose, rig, grip: rig.grip, view: { requested: req.view, used: rv.use, substituted: rv.substituted },
      warning: rig.missing.length ? `Chybí díly: ${rig.missing.join(', ')}` : undefined, vec: vp ? { body: vp.body, outfit: vp.outfit, foot: footGeomOf(stpl) } : undefined };
  }
  const rd = resolveDirection(m, agent.anim.dir);
  const base: BaseDir = rd.use === 'E' ? 'E' : rd.use === 'NE' ? 'NE' : 'SE';
  const mirror = rd.mirror !== (rd.use === 'W' || rd.use === 'SW' || rd.use === 'NW');
  const pose = figurePose(agent.anim, agent.holding !== null, { base, mirror });
  return { x, y, scale, mirror, pose, grip: pose.handR, warning: rd.warning };
}

/**
 * Promítnutý krok kamerou scény (lokálně, se zrcadlením): 1 jednotka chůze ve světovém směru → posun
 * v jednotkách postavy. Do strany ≈ (1, 0), do hloubky jen ≈ (0, −h/Z) – chůze po rovině, ne po schodech.
 * Pohled vždy odpovídá směru – pojistka proti chůzi „pozpátku“ (vodorovná složka aspoň 0,05).
 */
function groundVec(cam: Camera, at: Vec2, worldAngle: number, sx: number): Vec2 {
  const g = groundStepLocal(cam, at, worldAngle);
  return { x: Math.max(0.05, sx * g.x), y: g.y };
}

/**
 * Promítnutí země pro kostru: skutečný směr pohybu ve scéně (lokálně, se zrcadlením) a světové kotvy pat
 * převedené do lokálních souřadnic postavy.
 */
function groundOptions(agent: AgentState, x: number, y: number, scale: number, mirror: boolean, cam: Camera): PoseOptions {
  const sx = mirror ? -1 : 1;
  // anděl: směr těla ke kameře (dolů po obrazovce), ať leží podél hloubky scény
  const gh = agent.anim.sit?.kind === 'angel' ? worldAngleOfScreen(cam, agent.pos, Math.PI / 2) : agent.anim.ghVis ?? agent.groundHeading ?? worldAngleOfScreen(cam, agent.pos, agent.facing); // světový směr chůze (vyhlazený)
  const g0 = groundVec(cam, { x, y: y + (agent.lift ?? 0) }, gh, sx);
  // anděl: hloubka ležícího těla zesílená (čitelně leží, nohy k divákovi), ne jen reálné zkrácení
  const ground = g0;
  const an = agent.anim.anchors, xy = agent.anim.anchorsXY;
  const anchors = [0, 1].map((i) => {
    const k = an?.[i], p = xy?.[i];
    if (!(p && (agent.anim.settle || (k != null && p.key === k)))) return null;
    const out: Anchor = { x: sx * (p.x - x) / scale, y: (p.y - y) / scale };
    if (p.h !== undefined) { const g = groundVec(cam, p, p.h, sx); out.gx = g.x; out.gy = g.y; }
    return out;
  }) as [Anchor | null, Anchor | null];
  const e = agent.anim.elder, ct = e?.tipXY && e.tip != null && e.tipXY.key === e.tip ? { x: sx * (e.tipXY.x - x) / scale, y: (e.tipXY.y - y) / scale } : null;
  return { ground, anchors, footSide: Math.abs(Math.cos(gh)), caneTip: ct, angelFront: agent.anim.sit?.kind === 'angel' };
}

/** Údaje pro chůzi postavy (délka nohy, bota, individuální délka kroku) – stejné pro simulaci i náhled. */
export function gaitContextFor(m: CharacterManifest, look: CharacterLook): GaitContext {
  const lib = m.rigLibrary, app = look.appearance;
  if (m.backend === 'skeleton' && lib && app) {
    const tpl = lib.bodyTemplates.find((t) => t.id === app.bodyTemplate) ?? lib.bodyTemplates[0];
    const st0 = scaledTemplate(tpl, app.proportions);
    const st = vectorFigures && look.routine !== 'baker' ? vectorPlan(st0 as SkeletonTemplate & { id: string }, app, look.routine, look.carol).tpl : st0;
    return { legLen: st.bones.thigh + st.bones.shin, strideScale: app.motion.strideScale, foot: footGeomOf(st) };
  }
  const L = TEST_FIGURE_TEMPLATE.bones.thigh + TEST_FIGURE_TEMPLATE.bones.shin;
  return { legLen: L, strideScale: 1, foot: footGeomOf(TEST_FIGURE_TEMPLATE) };
}

export function localToScene(cv: CharacterVisual, p: Vec2): Vec2 {
  return { x: cv.x + (cv.mirror ? -p.x : p.x) * cv.scale, y: cv.y + p.y * cv.scale };
}

const shadeHexC = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0'); return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`; };
/** Doplňky (čepice, šála) z outfitu vektorové postavy – sladěné barvy, stabilní ze seedu. */
function specOfOutfit(of: Outfit, seed: number): AccessorySpec {
  const c = of.colors;
  return { cape: of.cape, hat: of.hat === 'fitted' ? 'beanie' : of.hat, hatColor: of.hat === 'tophat' ? '#211e24' : of.hat === 'kerchief' ? c.accent : of.hat === 'cap' ? shadeHexC(c.main, 0.6) : of.hat === 'bonnet' ? c.support : of.hat === 'fitted' ? c.support : c.accent, hatColor2: of.hat === 'tophat' || of.hat === 'bonnet' ? c.accent : of.hat === 'kerchief' ? c.support : c.support, hatStripes: (seed & 3) === 1, slouch: of.hat === 'fitted' ? 0 : ((seed >> 4) % 5) * 0.05,
    scarf: of.scarf, scarfColor: of.scarf === 'tube' ? c.support : c.accent, scarfColor2: c.support, scarfStripes: (seed & 4) === 4, tailLen: 0.9 + ((seed >> 6) % 4) * 0.1, mittens: false, mittenColor: c.accent, mittenCuff: c.support };
}

/** Prolne body kostry (na místě) se starou pózou vahou w; flip = starý pohled byl zrcadlený (x obráceně). Úhly jen bez zrcadlení. */
function blendPose(t: Record<string, unknown>, o: Record<string, unknown>, w: number, flip: boolean, seen: Set<unknown>): void {
  if (seen.has(t)) return; seen.add(t);
  for (const key of Object.keys(t)) {
    // zrcadlení mění, která ruka drží hůl / rekvizitu – ruce a hůl se při něm neprolínají (jen nohy a trup)
    if (flip && (key === 'arms' || key === 'handR' || key === 'cane' || key === 'tool')) continue;
    const tv = t[key] as unknown, ov = o?.[key] as unknown;
    if (ov === undefined || ov === null || tv === null) continue;
    if (typeof tv === 'number' && typeof ov === 'number') { if (!flip) t[key] = tv + (ov - tv) * w; continue; }
    if (typeof tv !== 'object' || typeof ov !== 'object') continue;
    const tp = tv as Record<string, unknown>, op = ov as Record<string, unknown>;
    if (typeof tp.x === 'number' && typeof tp.y === 'number' && typeof op.x === 'number' && typeof op.y === 'number' && !Array.isArray(tp)) {
      if (seen.has(tp)) continue; seen.add(tp);
      tp.x = (tp.x as number) + ((flip ? -(op.x as number) : (op.x as number)) - (tp.x as number)) * w; tp.y = (tp.y as number) + ((op.y as number) - (tp.y as number)) * w;
      continue;
    }
    blendPose(tp, op, w, flip, seen);
  }
}

/**
 * Seznam činností ve scéně (panel „Činnosti“): co v otevřené scéně běží, krátký popis, zóna působení
 * (plochy, trasy a body v obraze, které se po výběru zvýrazní na plátně) a odkazy na upravitelné trasy.
 * Nastavení každé činnosti kreslí RightPanel (ActivityProps) podle `kind`.
 */
import type { ProjectFile } from '../core/model/types';
import type { Vec2 } from '../core/math/vec';
import { cameraFor, toScreen } from '../core/scene/camera';
import { getActivity } from '../core/activities/registry';
import { roundCorners } from '../core/math/smooth';
import { PLOW_ROUND } from '../core/sim/plow';
import { SKI_ROUND } from '../core/sim/ep/ski';
import { lineAt, lineGeo } from '../core/sim/tram3d';

export type ActivityKind = 'carol' | 'cozy' | 'birds' | 'crowd' | 'zone' | 'episode' | 'hill' | 'plow' | 'horse' | 'traffic' | 'truck' | 'tow' | 'clearing' | 'sled' | 'pram' | 'rink' | 'tram' | 'tram3d' | 'bakery';
/** část zóny působení: plocha (closed) nebo trasa, případně body */
export interface ZoneShape { pts: Vec2[]; closed: boolean; label?: string; dots?: boolean }
export interface SceneActivity {
  id: string; kind: ActivityKind; icon: string; name: string; desc: string;
  /** odkaz do projektu (id zóny, epizody, index úseku úklidu) */ ref?: string | number;
  zones: ZoneShape[]; color: string;
  /** upravitelné trasy této činnosti (id pro editPaths) */ paths?: string[];
}

const EP_NAME: Record<string, [string, string, string]> = {
  ski: ['⛷', 'Běžkování', 'Běžkař projede stopu (tam po horní, zpět po dolní), uprostřed se občas zastaví a rozhlédne. Střídavě jistý běžkař a začátečník.'],
  fort: ['🏰', 'Stavba sněhové pevnosti', 'Děti staví ze sněhových cihel zeď pevnosti.'],
  lights: ['💡', 'Věšení světýlek', 'Pracovník na žebříku věší řetěz světýlek.'],
  decorate: ['🎄', 'Zdobení stromku', 'Postavy zdobí stromek ozdobami.'],
  treeLot: ['🌲', 'Prodej stromků', 'Prodavač vybírá a balí stromky zákazníkům.'],
};

function rect(cam: ReturnType<typeof cameraFor>, x0: number, x1: number, z0: number, z1: number): Vec2[] {
  return [toScreen(cam, { X: x0, Z: z0 }), toScreen(cam, { X: x1, Z: z0 }), toScreen(cam, { X: x1, Z: z1 }), toScreen(cam, { X: x0, Z: z1 })];
}
const disc = (c: Vec2, r: number): Vec2[] => Array.from({ length: 16 }, (_, i) => ({ x: c.x + Math.cos((i / 16) * Math.PI * 2) * r, y: c.y + Math.sin((i / 16) * Math.PI * 2) * r * 0.45 }));

export function sceneActivities(p: ProjectFile): SceneActivity[] {
  const cam = cameraFor(p.scene), W = p.scene.width, out: SceneActivity[] = [];
  // procházky (síť tras) – každá scéna s chodci
  if (p.characters.some((c) => c.routine === 'visitor')) {
    const nodes = new Map(p.nav.nodes.map((n) => [n.id, n]));
    const zones: ZoneShape[] = p.nav.edges.map((e) => { const a = nodes.get(e.a), b = nodes.get(e.b); return a && b ? ({ pts: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], closed: false } as ZoneShape) : null; }).filter((z): z is ZoneShape => z !== null);
    out.push({ id: 'crowd', kind: 'crowd', icon: '🚶', name: 'Procházky, psi a kočky', desc: 'Chodci (jednotlivci, páry, rodiny), lidé se psy a kočky. Chodí po síti tras (zvýrazněná), přicházejí a odcházejí mimo obraz, zastavují se u stánků a laviček, zdraví se.', zones, color: '#ffe14d' });
  }
  for (const z of p.zones) {
    const def = getActivity(z.activityType)?.definition;
    out.push({ id: `zone:${z.id}`, kind: 'zone', ref: z.id, icon: '◻', name: `${z.name}${def ? ` – ${def.label}` : ''}`, desc: def ? `Zóna činnosti „${def.label}“. Postavy sem chodí, rezervují si místa a činnost provádějí uvnitř zóny.` : 'Zóna činnosti.', zones: [{ pts: z.bounds, closed: true, label: z.name }], color: '#9a5ae6' });
  }
  for (const e of p.episodes ?? []) {
    const [icon, name, desc] = EP_NAME[e.type] ?? ['🎬', e.type, 'Scénická epizoda.'];
    const zones: ZoneShape[] = [];
    for (const [k, pts] of Object.entries(e.paths ?? {})) zones.push({ pts: e.type === 'ski' ? roundCorners(pts, SKI_ROUND, 4) : pts, closed: false, label: k === 'track' ? 'stopa' : k });
    const pts = Object.values(e.pts ?? {}); if (pts.length) zones.push({ pts, closed: false, dots: true });
    const actors = e.actors.map((id) => p.characters.find((c) => c.id === id)?.name ?? id).join(', ');
    out.push({ id: `ep:${e.id}`, kind: 'episode', ref: e.id, icon, name: `${name}${actors ? ` (${actors})` : ''}`, desc, zones, color: '#4fb3ff', paths: Object.keys(e.paths ?? {}).map((k) => `ep:${e.id}:${k}`) });
  }
  if (p.hill) {
    const h = p.hill, zones: ZoneShape[] = [...h.lanes.map((l, i) => ({ pts: l, closed: false, label: i === 0 ? 'dráhy' : undefined })), { pts: h.ascent, closed: false, label: 'výstup' }, { pts: h.queue, closed: false, dots: true, label: 'fronta' }];
    if (h.returnLine) zones.push({ pts: h.returnLine, closed: false, label: 'návrat' });
    if (h.entry) zones.push({ pts: h.entry, closed: false, label: 'příchod' });
    out.push({ id: 'hill', kind: 'hill', icon: '🛷', name: 'Bobování na svahu', desc: 'Děti jezdí na bobech každé po své dráze, vracejí se pěšky nebo během, nahoru po schodech; čekají ve frontě. Rychlejší předbíhají, děti přicházejí a odcházejí, rodiče přihlížejí.', zones, color: '#7fd1ff' });
  }
  if (p.horseSleigh) out.push({ id: 'horse', kind: 'horse', icon: '🐴', name: 'Kůň se saněmi', desc: 'Občas projede krokem spřežení s vánočními saněmi; kočí drží opratě, cestující se rozhlížejí. Ve sněhu zůstávají otisky kopyt a stopy ližin.', zones: [{ pts: roundCorners(p.horseSleigh.path, PLOW_ROUND), closed: false, label: 'trasa' }], color: '#e0b060', paths: ['horse'] });
  if (p.plow) out.push({ id: 'plow', kind: 'plow', icon: '🚜', name: 'Traktor s radlicí', desc: 'Občas projede po silnici; radlice odhrne pás sněhu k bližší krajnici, za ním zůstane val. Řídí ho traktorista v pracovním mundúru.', zones: [{ pts: roundCorners(p.plow.path, PLOW_ROUND), closed: false, label: 'trasa' }], color: '#ff962a', paths: ['plow'] });
  if (p.street) {
    const s = p.street, lanes: ZoneShape[] = s.lanes.map((l, i) => ({ pts: [{ x: 0, y: l.y }, { x: W, y: l.y }], closed: false, label: `pruh ${i + 1} ${l.dir > 0 ? '→' : '←'}` }));
    const parks: ZoneShape[] = s.parks.map((k, i) => ({ pts: [{ x: k.x0, y: k.y - 14 }, { x: k.x1, y: k.y - 14 }, { x: k.x1, y: k.y + 14 }, { x: k.x0, y: k.y + 14 }], closed: true, label: `parkování ${i + 1}` }));
    out.push({ id: 'traffic', kind: 'traffic', icon: '🚗', name: 'Doprava, parkování a ometání aut', desc: 'Pravostranný provoz v obou pruzích, auta zajíždějí na volná místa. Majitelé přicházejí, ometají sníh, nastupují a odjíždějí do mezery v provozu.', zones: [...lanes, ...parks], color: '#ffd04d' });
    if (s.plowTruck) out.push({ id: 'truck', kind: 'truck', icon: '🚛', name: 'Shrnovák s posypem', desc: 'Komunální vůz s radlicí a sypačem projede oběma pruhy; odhrne sníh z vozovky, posype a ostříká spodky zaparkovaných aut. U lidí zpomalí.', zones: lanes, color: '#ff8a3d' });
    if (s.tow) out.push({ id: 'tow', kind: 'tow', icon: '🪢', name: 'Zapadnutí a vyproštění', desc: 'Auto na bočním vjezdu uvízne v závěji, majitel zavolá traktor, ten ho na laně vytáhne; provoz v pruhu počká.', zones: [{ pts: s.tow.path, closed: false, label: 'vjezd' }], color: '#d77' });
  }
  const clr = [...(p.clearing ? [p.clearing] : []), ...(p.clearings ?? [])];
  clr.forEach((c, i) => {
    const w = c.work, worker = p.characters.find((x) => x.id === c.workerId)?.name ?? c.workerId;
    out.push({ id: `clearing:${i}`, kind: 'clearing', ref: i, icon: '🧹', name: `Úklid sněhu (${worker})`, desc: 'Pracovník přijde s lopatou, odhrne sníh z vyznačené plochy na hromadu a zase odejde; čeká na kolemjdoucí.', zones: [{ pts: rect(cam, w.x0, w.x1, w.z0, w.z1), closed: true, label: 'uklízená plocha' }, { pts: disc(toScreen(cam, c.pileAt), 14), closed: true, label: 'hromada' }], color: '#9fe' });
  });
  if (p.sled) out.push({ id: 'sled', kind: 'sled', icon: '🛷', name: 'Sáňky (rodič táhne dítě)', desc: 'Rodič táhne dítě na saních po dráze přes scénu.', zones: [{ pts: p.sled.path, closed: false, label: 'dráha' }], color: '#c9a0ff', paths: ['sled'] });
  if (p.pram) out.push({ id: 'pram', kind: 'pram', icon: '👶', name: 'Procházka s kočárkem', desc: 'Rodič veze kočárek, u lavičky zastaví a upraví deku.', zones: [{ pts: p.pram.path, closed: false, label: 'trasa' }, { pts: [p.pram.path[p.pram.stopAt]].filter(Boolean), closed: false, dots: true, label: 'zastavení' }], color: '#ff9ad0', paths: ['pram'] });
  if (p.rink) out.push({ id: 'rink', kind: 'rink', icon: '⛸', name: 'Bruslení', desc: 'Bruslaři různé zdatnosti jezdí po ledě, přezouvají se na lavičce; občas pád, skok nebo holubička.', zones: [{ pts: p.rink.ice, closed: true, label: 'led' }, { pts: [p.rink.gate], closed: false, dots: true, label: 'branka' }], color: '#8cf' });
  if (p.tram) out.push({ id: 'tram', kind: 'tram', icon: '🚋', name: 'Tramvaj', desc: 'Tramvaj přijede, zastaví v zastávce, lidé vystoupí a nastoupí, odjede.', zones: [{ pts: p.tram.track, closed: false, label: 'koleje' }, { pts: [{ x: p.tram.stopX, y: p.tram.track[0]?.y ?? 0 }], closed: false, dots: true, label: 'zastávka' }], color: '#f88' });
  if (p.tram3d) {
    const c = p.tram3d, zones: ZoneShape[] = [];
    for (const l of c.lines) {
      zones.push({ pts: l.track.map((q) => toScreen(cam, q)), closed: false, label: l.name });
      if (l.stopS !== undefined) zones.push({ pts: [toScreen(cam, lineAt(lineGeo(l), l.stopS))], closed: false, dots: true, label: 'zastávka' });
      for (const x of l.crossings ?? []) zones.push({ pts: [toScreen(cam, lineAt(lineGeo(l), x.s0)), toScreen(cam, lineAt(lineGeo(l), x.s1))], closed: false, label: 'přechod' });
    }
    if (c.waitSpots.length) zones.push({ pts: c.waitSpots, closed: false, dots: true, label: 'čekání' });
    (p.noWalk ?? []).forEach((poly, i) => zones.push({ pts: poly, closed: true, label: i === 0 ? 'vozovka – chodci jen po přechodu' : undefined }));
    out.push({ id: 'tram3d', kind: 'tram3d', icon: '🚋', name: `Tramvaje (${c.lines.filter((l) => l.enabled !== false).length}/${c.lines.length} linek)`, desc: 'Historické 3D tramvaje: linka se zastávkou přijede, zastaví, otevře dveře, cestující vystoupí a nastoupí, odjede; protisměr jen projíždí. U přechodu dávají chodcům přednost.', zones, color: '#ff6b6b' });
  }
  const carol = p.characters.filter((c) => c.routine === 'caroler' && c.carol);
  if (carol.length) out.push({ id: 'carol', kind: 'carol', icon: '🎶', name: `Zpěváci koled (${carol.length})`, desc: 'Skupina v dobovém oblečení (cylindry, čepce, peleríny) stojí celou dobu na místě a zpívá: zpěvníky, lucerna na tyči, zvonek. Písně 38–50 s, mezi nimi otočí list a rozhlédnou se. Kolemjdoucí do ~7 m se zastaví a poslouchají.', zones: [{ pts: carol.map((c) => ({ x: c.carol!.x, y: c.carol!.y })), closed: false, dots: true, label: 'zpěváci' }], color: '#d4a640' });
  if (p.cozy) {
    const c = p.cozy, zones: ZoneShape[] = c.windows.map((w, i) => ({ pts: [{ x: w.x, y: w.y }, { x: w.x + w.w, y: w.y }, { x: w.x + w.w, y: w.y + w.h }, { x: w.x, y: w.y + w.h }], closed: true, label: i === 0 ? 'okna' : undefined }));
    if (c.groundY !== undefined) zones.push({ pts: [{ x: 0, y: c.groundY }, { x: p.scene.width, y: c.groundY }], closed: false, label: 'pata fasád (záře z oken)' });
    out.push({ id: 'cozy', kind: 'cozy', icon: '🕯', name: `Útulnost${c.enabled === false ? ' (vypnuto)' : ''}`, desc: 'Dýchající okna (rozsvěcení a zhasínání, svíčka, televize, rozmazané postavy za záclonou), teplá záře pod okny a výlohami, postupné stmívání, rozsvícení lamp s bliknutím, světýlka na vánočním stromku; vzduch (vrstvy sněžení, třpyt vloček, pára z dechu, opar) a klidné tempo (zastavení na trase, lavičky s krmením ptáků, pomalejší chůze ve sněžení).', zones, color: '#ffcf70', paths: c.windows.length ? ['cozy:windows'] : [] });
  }
  if (p.birds) {
    const b = p.birds, zones: ZoneShape[] = [
      { pts: b.perches.map((q) => ({ x: q.x, y: q.y })), closed: false, dots: true, label: 'posedy' },
      ...b.grounds.map((g) => ({ pts: g.poly, closed: true, label: `země: ${g.surface === 'snow' ? 'sníh' : g.surface === 'paving' ? 'dlažba' : g.surface === 'lawn' ? 'trávník' : g.surface === 'soil' ? 'hlína' : 'listí'}` })),
      ...(b.sky ? [{ pts: b.sky, closed: true, label: 'obloha (rorýsi)' }] : []),
      ...(b.feeders?.length ? [{ pts: b.feeders.map((f) => ({ x: f.x, y: f.y })), closed: false, dots: true, label: 'krmítka' }] : []),
      ...(b.waters?.length ? [{ pts: b.waters.map((w) => ({ x: w.x, y: w.y })), closed: false, dots: true, label: 'voda' }] : []),
      ...(b.nests?.length ? [{ pts: b.nests.map((n) => ({ x: n.x, y: n.y })), closed: false, dots: true, label: 'hnízda' }] : []),
    ];
    out.push({ id: 'birds', kind: 'birds', icon: '🐦', name: `Ptáci${b.enabled === false ? ' (vypnuto)' : ''}`, desc: 'Holub, vrabec, kos, sýkora koňadra a rorýs: přílety skupin, hledání potravy na zemi, posedy, krmítka, zpěv za svítání a soumraku, reakce na lidi, psy, kočky a auta. Výskyt podle měsíce a denní doby.', zones, color: '#ffb84d', paths: ['birds:perches', 'birds:feeders', 'birds:waters', 'birds:nests', 'birds:sky', ...b.grounds.map((g) => `birds:ground:${g.id}`)] });
  }
  if (p.bakery) out.push({ id: 'bakery', kind: 'bakery', icon: '🥐', name: 'Pekař', desc: 'Pekař vynáší pečivo, obsluhuje a zavírá dveře pekařství.', zones: [], color: '#fc8' });
  return out;
}

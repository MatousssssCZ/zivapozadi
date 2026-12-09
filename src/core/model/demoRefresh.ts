/**
 * Aktualizace podkladů přibalené (demo) scény v uložené kopii uživatele: aplikace si demo při prvním
 * otevření zkopíruje (Dokumenty / prohlížeč) a dál pracuje s kopií. Když se v přibalené scéně změní
 * pozadí (nový obrázek), kopie ho při otevření převezme – ostatní úpravy uživatele zůstanou.
 * Vrací seznam souborů podkladů, které je potřeba do kopie doplnit (cesty v projektu), nebo null.
 */
import type { ProjectFile } from './types';

/**
 * Doplnění nových vrstev přibalené scény do uložené kopie: značky ptáků se převezmou, ale vrstva zůstane
 * vypnutá (starší scéna se otevře beze změny kompozice; ptáky zapne uživatel); útulnost a body světýlek
 * stromu se převezmou zapnuté. Vrací true při změně.
 */
export function refreshDemoLayers(user: ProjectFile, bundled: ProjectFile): boolean {
  let ch = refreshDemoRev(user, bundled);
  if (bundled.birds && !user.birds) { user.birds = { ...structuredClone(bundled.birds), enabled: false }; ch = true; }
  // útulnost (okna, stmívání, světýlka) se převezme zapnutá – nemění kompozici, jen světlo
  if (bundled.cozy && !user.cozy) { user.cozy = structuredClone(bundled.cozy); ch = true; }
  else if (bundled.cozy?.air && user.cozy && !user.cozy.air) { user.cozy.air = structuredClone(bundled.cozy.air); ch = true; } // vzduch (etapa D) do starší kopie
  // tempo (etapa B) do starší kopie s útulností; lavičky potřebují místa k sezení
  if (bundled.cozy?.pace && user.cozy && !user.cozy.pace) {
    user.cozy.pace = structuredClone(bundled.cozy.pace); ch = true;
    for (const id of user.cozy.pace.benches ?? []) { const u = user.objects.find((o) => o.id === id), b = bundled.objects.find((o) => o.id === id); if (u && b?.interaction && !u.interaction) u.interaction = structuredClone(b.interaction); }
  }
  if (bundled.cozy?.cats && user.cozy && !user.cozy.cats) { user.cozy.cats = structuredClone(bundled.cozy.cats); ch = true; } // kočky za oknem (etapa C)
  // výška sedáku laviček (seatH) z přibalené scény
  for (const u of user.objects) { const b = bundled.objects.find((o) => o.id === u.id); if (!u.interaction || !b?.interaction) continue; for (const q of u.interaction.points) { const bq = b.interaction.points.find((x) => x.id === q.id); if (bq?.seatH && q.seatH === undefined) { q.seatH = bq.seatH; ch = true; } } }
  if (bundled.cozy?.unity && user.cozy && !user.cozy.unity) { user.cozy.unity = structuredClone(bundled.cozy.unity); ch = true; } // vizuální jednota (etapa E)
  if (bundled.cozy?.air?.fog !== undefined && user.cozy?.air && user.cozy.air.fog === undefined) { user.cozy.air.fog = bundled.cozy.air.fog; ch = true; } // prostorová mlha
  // zpěváci koled (nové postavy přibalené scény) – do kopie, jen pokud tam ještě nejsou
  for (const c of bundled.characters) if (c.routine === 'caroler' && !user.characters.some((x) => x.id === c.id)) { user.characters.push(structuredClone(c)); ch = true; }
  // kůň se saněmi: spřežení a jeho posádka (kočí, cestující) – jen pokud kopie spřežení ještě nemá
  if (bundled.horseSleigh && !user.horseSleigh && !user.dismissed?.includes('horseSleigh')) {
    user.horseSleigh = structuredClone(bundled.horseSleigh); ch = true;
    for (const c of bundled.characters) if ((c.routine === 'coachman' || c.routine === 'sleigh') && !user.characters.some((x) => x.id === c.id)) user.characters.push(structuredClone(c));
  }
  // body světýlek u stejného obrázku stromu
  for (const a of user.assets) { const b = bundled.assets.find((x) => x.id === a.id); if (b?.sparkle?.length && !a.sparkle?.length) { a.sparkle = structuredClone(b.sparkle); ch = true; } }
  return ch;
}

export function refreshDemoBackground(user: ProjectFile, bundled: ProjectFile): string[] | null {
  const bid = bundled.scene.backgroundAssetId, uid = user.scene.backgroundAssetId;
  if (!bid || bid === uid) return null;
  const ba = bundled.assets.find((a) => a.id === bid); if (!ba) return null;
  const ua = uid ? user.assets.find((a) => a.id === uid) : undefined;
  // jen když uživatel pozadí sám nezměnil: jeho pozadí je některé z dřívějších pozadí této scény
  // (stejný základ názvu souboru, např. „pozadi-xxxx.png“) a v přibalené scéně už není
  const stem = (f: string) => f.replace(/^.*\//, '').replace(/-[0-9a-f]{8}(\.\w+)$/, '$1');
  if (ua && (stem(ua.file) !== stem(ba.file) || bundled.assets.some((a) => a.id === ua.id))) return null;
  if (!user.assets.some((a) => a.id === bid)) user.assets.push({ ...ba });
  user.scene.backgroundAssetId = bid;
  if (ua && !JSON.stringify({ ...user, assets: [] }).includes(ua.id)) user.assets = user.assets.filter((a) => a.id !== ua.id);
  return [ba.file];
}

/**
 * Novější revize přibalené scény (`demoRev`): do uložené kopie se převezme „stavba“ scény – trasy, tramvaje,
 * neprůchozí plochy, úklid a návštěvy obchodu – a doplní se nové objekty, podklady a postavy. Ostatní úpravy
 * uživatele (vzhled postav, hustota davu, nastavení scény) zůstanou. Postavám, jejichž výchozí uzel už v trase
 * není, se uzel vezme z přibalené scény. Vrací true při změně.
 */
export function refreshDemoRev(user: ProjectFile, bundled: ProjectFile): boolean {
  if ((bundled.demoRev ?? 0) <= (user.demoRev ?? 0)) return false;
  user.nav = structuredClone(bundled.nav);
  if (bundled.scene.maxWalkSlopeDeg !== undefined) user.scene.maxWalkSlopeDeg = bundled.scene.maxWalkSlopeDeg;
  for (const k of ['tram3d', 'noWalk', 'clearings', 'shopVisit'] as const) if (bundled[k] !== undefined) (user as unknown as Record<string, unknown>)[k] = structuredClone(bundled[k]);
  for (const a of bundled.assets) if (!user.assets.some((x) => x.id === a.id)) user.assets.push(structuredClone(a));
  for (const o of bundled.objects) if (!user.objects.some((x) => x.id === o.id)) user.objects.push(structuredClone(o));
  for (const c of bundled.characters) if (!user.characters.some((x) => x.id === c.id)) user.characters.push(structuredClone(c));
  const nodes = new Set(user.nav.nodes.map((n) => n.id)), first = user.nav.nodes.find((n) => n.portal)?.id ?? user.nav.nodes[0]?.id;
  for (const c of user.characters) {
    const b = bundled.characters.find((x) => x.id === c.id);
    if (b && b.routine !== c.routine) c.routine = b.routine; // např. pekař s lopatou místo koštěte
    if (c.startNodeId && !nodes.has(c.startNodeId)) c.startNodeId = b && nodes.has(b.startNodeId) ? b.startNodeId : first!;
  }
  user.demoRev = bundled.demoRev;
  return true;
}

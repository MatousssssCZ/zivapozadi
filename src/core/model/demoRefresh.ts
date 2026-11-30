/**
 * Aktualizace podkladů přibalené (demo) scény v uložené kopii uživatele: aplikace si demo při prvním
 * otevření zkopíruje (Dokumenty / prohlížeč) a dál pracuje s kopií. Když se v přibalené scéně změní
 * pozadí (nový obrázek), kopie ho při otevření převezme – ostatní úpravy uživatele zůstanou.
 * Vrací seznam souborů podkladů, které je potřeba do kopie doplnit (cesty v projektu), nebo null.
 */
import type { ProjectFile } from './types';

/**
 * Doplnění nových vrstev přibalené scény do uložené kopie: značky ptáků se převezmou, ale vrstva zůstane
 * vypnutá (starší scéna se otevře beze změny kompozice; ptáky zapne uživatel). Vrací true při změně.
 */
export function refreshDemoLayers(user: ProjectFile, bundled: ProjectFile): boolean {
  if (bundled.birds && !user.birds) { user.birds = { ...structuredClone(bundled.birds), enabled: false }; return true; }
  return false;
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

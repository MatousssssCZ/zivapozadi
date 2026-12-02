/**
 * Zpěváci koled na pastelových kluzištích: skupina pěti (muž s lucernou na tyči, tři se zpěvníky,
 * dítě se zvonkem) stojí celou dobu u plotu vpravo od vánočního stromu (vlevo od lampy), za hlavním chodníkem –
 * kolemjdoucí procházejí před nimi a občas se zastaví poslouchat.
 * `npx tsx scripts/carolers.ts` – doplní / přepíše zpěváky v uložených demo projektech kluzišť.
 */
import type { CharacterInstance, ProjectFile } from '../src/core/model/types';

const GROUP: { id: string; name: string; x: number; y: number; role: 'book' | 'lantern' | 'bell'; outfit: string; child?: boolean; dir: number }[] = [
  { id: 'kol_lucerna', name: 'Koledník s lucernou', x: 1108, y: 737, role: 'lantern', outfit: 'c_vic_m_green', dir: Math.PI / 2 - 0.55 },
  { id: 'kol_zpev1', name: 'Koledníce (vínová)', x: 1138, y: 733, role: 'book', outfit: 'c_vic_f_wine', dir: Math.PI / 2 - 0.25 },
  { id: 'kol_zpev2', name: 'Koledník (cylindr)', x: 1168, y: 735, role: 'book', outfit: 'c_vic_m_navy', dir: Math.PI / 2 + 0.15 },
  { id: 'kol_zpev3', name: 'Koledníce (zelená)', x: 1198, y: 738, role: 'book', outfit: 'c_vic_f_green', dir: Math.PI / 2 + 0.45 },
  { id: 'kol_dite', name: 'Dítě se zvonkem', x: 1155, y: 743, role: 'bell', outfit: 'c_vic_k_red', child: true, dir: Math.PI / 2 - 0.1 },
];

export function addPastelCarolers(p: ProjectFile) {
  p.characters = p.characters.filter((c) => c.routine !== 'caroler');
  const adult = p.characters.find((c) => c.routine === 'visitor' && !/kid|dite/.test(c.id) && c.appearance?.bodyTemplate?.startsWith('adult'));
  const kid = p.characters.find((c) => c.appearance?.bodyTemplate?.startsWith('child'));
  if (!adult || !kid) throw new Error('chybí vzor postavy');
  const node = p.nav.nodes.reduce((b, n) => (Math.hypot(n.x - 1150, n.y - 737) < Math.hypot(b.x - 1150, b.y - 737) ? n : b));
  GROUP.forEach((g, i) => {
    const src = g.child ? kid : adult, app = structuredClone(src.appearance!);
    app.seed = 700001 + i * 7919;
    const c: CharacterInstance = { ...structuredClone(src), id: g.id, name: g.name, startNodeId: node.id, routine: 'caroler', appearance: app, wander: false, companionId: undefined, pet: undefined, holdHands: undefined, skate: undefined, activities: {},
      carol: { x: g.x, y: g.y, role: g.role, dir: g.dir, voice: i, outfit: g.outfit } } as CharacterInstance;
    p.characters.push(c);
  });
}

if (process.argv[1]?.endsWith('carolers.ts')) {
  const fs = await import('node:fs/promises');
  for (const dir of ['demo/Pastelove-kluziste.zscena', 'demo/Pastelove-kluziste-2.zscena', 'demo/Pastelove-kluziste-3.zscena']) {
    const f = `${dir}/project.json`, p = JSON.parse(await fs.readFile(f, 'utf8'));
    addPastelCarolers(p); await fs.writeFile(f, JSON.stringify(p, null, 2)); console.log('zpěváci koled doplněni:', dir);
  }
}

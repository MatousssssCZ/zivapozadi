/**
 * Kůň se saněmi v demo scénách: Horské městečko (po silnici, vzdálenější pruh než traktor; traktor
 * a saně se na silnici střídají) a pastelová kluziště (podél promenády před kluzištěm – kůň zpomalí
 * nebo počká, když mu chodci stojí v cestě). Posádka: kočí (dobový kabát a cylindr) a dva cestující
 * (dospělý a dítě pod dekou).
 * `npx tsx scripts/horseSleigh.ts` – doplní / přepíše spřežení v uložených demo projektech.
 */
import type { CharacterInstance, ProjectFile } from '../src/core/model/types';
import type { HorseSleighConfig } from '../src/core/horse/team';

const PATHS: Record<'mountain' | 'pastel', [number, number][]> = {
  // osa silnice traktoru posunutá o ~2 m dál od kamery (vzdálenější pruh); začátek i konec daleko mimo obraz
  mountain: [[-520, 940], [300, 937], [800, 932], [1200, 923], [1600, 908], [1950, 890], [2460, 868]],
  // podél promenády mezi domy a kluzištěm (před zpěváky koled)
  pastel: [[-520, 764], [400, 765], [1000, 763], [1600, 766], [2460, 774]],
};

export function addHorseSleigh(p: ProjectFile, kind: 'mountain' | 'pastel') {
  p.characters = p.characters.filter((c) => c.routine !== 'coachman' && c.routine !== 'sleigh');
  const adults = p.characters.filter((c) => !c.pet && c.appearance?.bodyTemplate?.startsWith('adult') && c.routine !== 'caroler' && c.routine !== 'plow');
  const adult = adults.find((c) => c.routine === 'visitor') ?? adults[0];
  const kid = p.characters.find((c) => !c.pet && c.appearance?.bodyTemplate?.startsWith('child') && c.routine !== 'caroler');
  if (!adult) throw new Error('chybí vzor dospělé postavy');
  const node = p.nav.nodes[0];
  const mk = (src: CharacterInstance, id: string, name: string, routine: 'coachman' | 'sleigh', seed: number): CharacterInstance => {
    const app = structuredClone(src.appearance!); app.seed = seed;
    return { ...structuredClone(src), id, name, startNodeId: node.id, routine, appearance: app, wander: false, companionId: undefined, pet: undefined, holdHands: undefined, skate: undefined, carol: undefined, activities: {} } as CharacterInstance;
  };
  const crew = [mk(adult, 'ch_koci', 'Kočí Vojtěch', 'coachman', 810007), mk(adult, 'ch_sane_1', 'Cestující na saních', 'sleigh', 810143)];
  if (kid) crew.push(mk(kid, 'ch_sane_2', 'Dítě na saních', 'sleigh', 810287));
  p.characters.push(...crew);
  const cfg: HorseSleighConfig = {
    path: PATHS[kind].map(([x, y]) => ({ x, y })), enabled: true,
    // v minutovém videu přijede brzy; další průjezd za 3–6 min
    firstDelay: kind === 'mountain' ? [6, 14] : [10, 18], interval: [180, 360], maxConcurrent: 1, speed: 0.8,
    direction: 'alternate', horseAppearance: kind === 'mountain' ? 'bay' : 'chestnut', sleighStyle: kind === 'mountain' ? 'wine' : 'green',
    passengers: 'family', decorations: true, pauseAtStop: false, stopX: 0.5, stopFor: [6, 10], breath: true, tracks: true, snowParticles: true, soundEnabled: false,
    coachmanId: 'ch_koci', passengerIds: crew.slice(1).map((c) => c.id),
  };
  p.horseSleigh = cfg;
}

if (process.argv[1]?.endsWith('horseSleigh.ts')) {
  const fs = await import('node:fs/promises');
  for (const [dir, kind] of [['demo/Horske-mestecko.zscena', 'mountain'], ['demo/Pastelove-kluziste.zscena', 'pastel'], ['demo/Pastelove-kluziste-2.zscena', 'pastel'], ['demo/Pastelove-kluziste-3.zscena', 'pastel']] as const) {
    const f = `${dir}/project.json`, p = JSON.parse(await fs.readFile(f, 'utf8'));
    addHorseSleigh(p, kind); await fs.writeFile(f, JSON.stringify(p, null, 2)); console.log('kůň se saněmi doplněn:', dir);
  }
}

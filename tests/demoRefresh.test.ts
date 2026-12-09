import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { refreshDemoLayers } from '../src/core/model/demoRefresh';
import { migrateProject, validateProject } from '../src/core/model/validate';
import type { ProjectFile } from '../src/core/model/types';

describe('uložená kopie ukázkové scény převezme novou revizi', () => {
  it('Vánoční město: tramvaje, vozovka, levý keř, trasa za keřem', () => {
    const bundled = migrateProject(JSON.parse(fs.readFileSync('demo/Vanocni-mesto.zscena/project.json', 'utf8')));
    expect(bundled.demoRev).toBeGreaterThan(0);
    // stará kopie: bez tramvají, bez vozovky, bez keře, bez trasy k0–k3, postava na zaniklém uzlu
    const user = structuredClone(bundled) as ProjectFile;
    delete user.demoRev; delete user.tram3d; delete user.noWalk;
    user.objects = user.objects.filter((o) => o.id !== 'obj_porost_levy');
    user.assets = user.assets.filter((a) => !a.file.includes('porost-levy'));
    user.nav.nodes = user.nav.nodes.filter((n) => !n.id.startsWith('k')); user.nav.edges = user.nav.edges.filter((e) => !e.a.startsWith('k') && !e.b.startsWith('k'));
    user.nav.nodes.push({ id: 'l0', x: 10, y: 10, name: 'starý uzel', portal: true } as never);
    user.characters[0].startNodeId = 'l0';
    user.characters[0].name = 'Moje jméno';
    expect(refreshDemoLayers(user, bundled)).toBe(true);
    const after = user as ProjectFile;
    expect(after.tram3d?.lines.length).toBe(2);
    expect(after.noWalk?.length).toBe(2);
    expect(user.objects.some((o) => o.id === 'obj_porost_levy')).toBe(true);
    expect(user.nav.nodes.some((n) => n.id === 'k3')).toBe(true);
    expect(user.nav.nodes.some((n) => n.id === 'l0')).toBe(false);
    expect(user.characters[0].startNodeId).toBe(bundled.characters[0].startNodeId);
    expect(user.characters[0].name).toBe('Moje jméno'); // úpravy uživatele zůstanou
    expect(validateProject(user).filter((i) => i.level === 'error')).toEqual([]);
    // podruhé už nic
    expect(refreshDemoLayers(user, bundled)).toBe(false);
  });
});

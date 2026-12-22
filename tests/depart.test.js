// Départ devant la ville (world/depart.js) et déménagement des sauvegardes du temps de la petite île de départ,
// supprimée le 08/12/2026 (core/state.js, quitterAncienneIle) ; l'herbe ne blanchit que sous la neige tombée.
import { describe, it, expect } from 'vitest';
import { createDefaultState, migrate } from '../src/core/state.js';
import { DEPART, PORT, surAncienneIle } from '../src/world/depart.js';
import { GEN_VERSION } from '../src/world/islands/regions.js';
import { Inventory } from '../src/gameplay/Inventory.js';

const monde = { seed: 'coquille-azur-4821', name: 'Mon archipel', createdAt: 1, genVersion: GEN_VERSION };
const copie = (o) => JSON.parse(JSON.stringify(o));
const compte = (bag, id) => bag.reduce((n, s) => n + (s?.id === id ? s.n : 0), 0);

describe('nouvelle partie', () => {
  it('commence devant la ville, bateau au port', () => {
    const s = createDefaultState();
    expect([s.player.x, s.player.z]).toEqual([DEPART.x, DEPART.z]);
    expect(s.boat.x).toBe(null);
    expect(surAncienneIle(DEPART.x, DEPART.z)).toBe(false);
    expect(surAncienneIle(PORT.bateau.x, PORT.bateau.z)).toBe(false);
    // relue telle quelle : aucun déménagement
    const r = migrate(copie(s));
    expect(r.demenagement).toBeUndefined();
    expect([r.player.x, r.player.z]).toEqual([DEPART.x, DEPART.z]);
  });
});

describe('ancienne sauvegarde sur la petite île', () => {
  const ancienne = () => ({
    version: 2, world: monde, player: { name: 'Mochi', x: 3, y: 1.2, z: 9 }, shells: 137,
    inventory: { lanterne: 1 }, bag: [{ id: 'planche', n: 3 }],
    decor: [
      { id: 'a', type: 'lanterne', x: 4, z: 5, rot: 0 }, { id: 'b', type: 'etabli', x: -6, z: 2, rot: 1 },
      { id: 'c', type: 'banc', x: -100, z: -400, rot: 2 },
    ],
    planted: [{ id: 'p', kind: 'pin', x: 10, z: -8 }, { id: 'q', kind: 'pin', x: -120, z: -410 }],
    boat: { type: 'barque', owned: ['radeau', 'barque'], x: 12.9, z: 30.4, heading: 1 },
    harvest: { 'grande-ile': { 7: 1 } },
  });

  it('ramène le joueur devant la ville et le bateau au port, sans rien perdre', () => {
    const s = migrate(ancienne());
    expect([s.player.x, s.player.z, s.player.y]).toEqual([DEPART.x, DEPART.z, undefined]);
    expect(s.boat).toMatchObject({ type: 'barque', owned: ['radeau', 'barque'], x: null, z: null });
    expect(s.shells).toBe(137);
    expect(s.harvest).toEqual({ 'grande-ile': { 7: 1 } });
    // ce qui était posé sur l'île est rendu, le reste ne bouge pas
    expect(s.inventory).toEqual({ lanterne: 2 });
    expect(s.decor.map((d) => d.id)).toEqual(['c']);
    expect(s.planted.map((d) => d.id)).toEqual(['q']);
    expect([compte(s.bag, 'planche'), compte(s.bag, 'etabli'), compte(s.bag, 'pousse')]).toEqual([3, 1, 1]);
    expect(s.demenagement).toEqual({ joueur: true, decor: 2, pousses: 1 });
  });

  it('sac plein : l’atelier et l’arbre sont reposés près du départ', () => {
    const bag = Array.from({ length: new Inventory([]).slots.length }, () => ({ id: 'hache_bois', n: 1 }));
    const s = migrate({ ...ancienne(), bag });
    const etabli = s.decor.find((d) => d.id === 'b');
    const arbre = s.planted.find((d) => d.id === 'p');
    for (const o of [etabli, arbre]) expect(Math.hypot(o.x - DEPART.x, o.z - DEPART.z)).toBeLessThan(30);
    expect([etabli.x, etabli.z]).not.toEqual([arbre.x, arbre.z]);
    expect(compte(s.bag, 'hache_bois')).toBe(bag.length);
  });

  it('ne déménage qu’une fois : ensuite, nager en (0, 0) ne déplace plus rien', () => {
    const s = copie(migrate(ancienne()));
    Object.assign(s.player, { x: 5, z: 5 });
    const r = migrate(s);
    expect([r.player.x, r.player.z]).toEqual([5, 5]);
    expect(r.demenagement).toBeUndefined();
    expect(r.inventory).toEqual({ lanterne: 2 });
  });

  it('ailleurs dans l’archipel, le joueur reste où il est', () => {
    const s = migrate({ ...ancienne(), player: { name: 'Mochi', x: -320, z: -1960 }, decor: [], planted: [] });
    expect([s.player.x, s.player.z]).toEqual([-320, -1960]);
    expect(s.demenagement).toBeUndefined();
  });
});

describe('herbe verte en hiver', () => {
  it('la neige de saison ne blanchit pas l’herbe : seulement celle qui est tombée', async () => {
    const { installCanvasStub } = await import('./helpers/canvas.js');
    installCanvasStub();
    const { grassMaterial } = await import('../src/render/shaders/materials.js');
    const { paletteHerbe } = await import('../src/world/islands/biomes.js');
    const m = grassMaterial({ id: 1, palette: paletteHerbe('prairie') });
    expect(m.fragmentShader).toMatch(/matHerbe\s*=\s*1\.0/);
    expect(m.fragmentShader).toMatch(/mix\(uSnow, uNeigeTombee, min\(matHerbe \+ matTerre, 1\.0\)\)/);
    expect(m.uniforms.uNeigeTombee).toBeTruthy();
    // vert franc : le vert domine nettement le rouge et le bleu, au sol comme sur le brin
    const P = paletteHerbe('prairie');
    for (const c of [P.sol, P.milieu]) {
      expect(c[1]).toBeGreaterThan(c[0] * 1.1);
      expect(c[1]).toBeGreaterThan(c[2] * 1.6);
    }
  });
});

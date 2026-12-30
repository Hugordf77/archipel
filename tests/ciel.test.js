// Îles célestes : îles flottantes marchables (relief, maillage, arbres, sol à la hauteur du joueur).
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { ARCHIPEL } from '../src/world/archipel.js';
import { setIlesPosees, cielAt, cielContext, dessusAt, buildCielMesh, placeCiel, ruisseauDe, STRIDE } from '../src/world/ciel/relief.js';
import { groundAt, waterDepth, setGroundRef, addObstacle, removeObstacle, obstacleAt } from '../src/world/navigation.js';
import { KINDS } from '../src/world/islands/gen/kinds.js';
import CIEL_FICHIER from '../src/world/ciel.json';

// îles d'exemple (les cinq d'origine) : la mécanique (formule du relief, sol, arbres) sert encore à celles qu'on pose en mode Création
const ILES = [
  { id: 'ciel-grand-jardin', x: 768, z: -2376, r: 108, alt: 118, cascade: 2.4, arbres: [['arbre_cerisier', 1.2], ['arbre_pompon', 1], ['pin', 0.4]], seed: 214608618 },
  { id: 'ciel-pinede', x: 440, z: -2496, r: 84, alt: 152, cascade: 0.6, arbres: [['pin', 2], ['sapin_neige', 0.5]], seed: 27794190 },
  { id: 'ciel-belvedere', x: 640, z: -2640, r: 60, alt: 196, cascade: null, arbres: [['arbre_pompon', 0.9], ['erable', 0.5]], seed: 2951204749 },
  { id: 'ciel-ilot-vert', x: 544, z: -2248, r: 48, alt: 92, cascade: null, arbres: [['saule', 0.8], ['arbre_pompon', 0.6]], seed: 1785806023 },
  { id: 'ciel-cime', x: 960, z: -2600, r: 52, alt: 228, cascade: 4.1, arbres: [['erable', 1], ['arbre_cerisier', 0.6]], seed: 2772341849 },
];
beforeAll(() => setIlesPosees(ILES));
afterAll(() => setIlesPosees([]));

describe('îles célestes', () => {
  it('d’origine sont retirées du jeu (23/12/2026) : l’archipel sculpté les remplace', () => {
    expect(ARCHIPEL.ciel.length).toBe(0);
    expect(CIEL_FICHIER.iles.length).toBe(0);
  });

  it('ont un dessus vallonné au-dessus d’un dessous de roche qui pend dans le vide', () => {
    for (const c of ILES) {
      const s = cielAt(c.x, c.z);
      expect(s.ile).toBe(c);
      expect(Math.abs(s.top - c.alt - 3)).toBeLessThan(6);
      expect(c.alt - s.bottom).toBeGreaterThan(c.r * 0.6);
      expect(cielAt(c.x + c.r * 1.3, c.z)).toBe(null);
      // dessus praticable : pente douce au centre
      const k = cielContext(c);
      const sl = Math.abs(dessusAt(k, 4, 0) - dessusAt(k, -4, 0)) / 8;
      expect(sl).toBeLessThan(0.5);
    }
  });

  it('donnent un maillage fermé et sain (dessus tourné vers le ciel)', () => {
    const c = ILES[0];
    const m = buildCielMesh(c);
    for (const v of m.positions) expect(Number.isFinite(v)).toBe(true);
    for (const i of m.index) expect(i).toBeLessThan(m.positions.length / 3);
    // centre du dessus : normale vers le haut ; pointe du dessous : vers le bas
    expect(m.normals[1]).toBeGreaterThan(0.8);
    expect(m.normals[m.normals.length - 2]).toBeLessThan(-0.5);
  });

  it('portent arbres et décor sur le dessus, loin du bord et du ruisseau, toujours les mêmes', () => {
    for (const c of ILES) {
      const a = placeCiel(c);
      const b = placeCiel(c);
      expect(a.items).toEqual(b.items);
      expect(a.ids.length).toBeGreaterThan(5);
      const r = ruisseauDe(c);
      for (let k = 0; k < a.items.length; k += STRIDE) {
        expect(KINDS[a.items[k]]).toBeTruthy();
        const s = cielAt(c.x + a.items[k + 1], c.z + a.items[k + 3]);
        expect(s).not.toBe(null);
        expect(Math.abs(s.top - a.items[k + 2])).toBeLessThan(0.01);
        if (r) expect(r.near(a.items[k + 1], a.items[k + 3])).toBeGreaterThan(2.9);
      }
    }
    expect(ILES.filter((c) => ruisseauDe(c)).length).toBeGreaterThanOrEqual(2);
  });

  it('se marchent dessus, mais pas d’en dessous : le sol dépend de la hauteur du joueur', () => {
    const c = ILES[0];
    const top = cielAt(c.x, c.z).top;
    setGroundRef(top + 1);
    expect(groundAt(c.x, c.z).y).toBeCloseTo(top, 5);
    expect(waterDepth(c.x, c.z)).toBe(0);
    // juste au-delà du bord : le vide jusqu'à la mer
    expect(groundAt(c.x + c.r * 1.3, c.z).y).toBeLessThan(0);
    // en bateau dessous : la mer
    setGroundRef(0.5);
    expect(groundAt(c.x, c.z).y).toBeLessThan(0);
    expect(waterDepth(c.x, c.z)).toBeGreaterThan(1);
    // un arbre de l'île ne gêne que qui marche dessus
    const o = addObstacle({ x: c.x + 3, z: c.z, r: 0.6, ymin: c.alt - 12 });
    expect(obstacleAt(c.x + 3, c.z)).toBe(null);
    setGroundRef(top + 1);
    expect(obstacleAt(c.x + 3, c.z)).toBe(o);
    removeObstacle(o);
    setGroundRef(0);
  });
});

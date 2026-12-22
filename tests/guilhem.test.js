// Guilhem, protecteur du village (PNJ-052) : PNJ unique sculpté dans Blender (models/pnj/guilhem, entities/pnj/PnjSculpte.js)
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { B } from '../src/models/personnage/commun.js';
import { PnjSculpte, ALLURE_GUILHEM, materiauSculpte } from '../src/entities/pnj/PnjSculpte.js';
import { OS } from '../src/models/pnj/sculpte.js';
import { geometrieGuilhem, PAUPIERE, RESTE } from '../src/models/pnj/guilhem/maillage.js';
import { PRES } from '../src/models/pnj/guilhem/pieces.gen.js';
import { GENOME } from '../src/models/pnj/guilhem/genome.js';
import { BOURGS, SCULPTES } from '../src/world/pnj/Habitants.js';
import { metierDe, repliques } from '../src/world/pnj/dialogues.js';

const milieu = (nom, k) => (PRES[nom].lo[k] + PRES[nom].hi[k]) / 2;

describe('Guilhem (PNJ-052)', () => {
  it('tient son budget : 30 000 triangles de près, 900 au loin', () => {
    expect(new PnjSculpte(GENOME).triangles).toBeLessThanOrEqual(30000);
    expect(new PnjSculpte(GENOME, { lod: 1 }).triangles).toBeLessThanOrEqual(900);
  });

  it('mesure 1,70 m, pieds au sol', () => {
    for (const lod of [0, 1]) {
      const b = geometrieGuilhem(lod).boundingBox;
      expect(Math.abs(b.min.y)).toBeLessThan(0.012);
      expect(b.max.y).toBeGreaterThan(1.67);
      expect(b.max.y).toBeLessThan(1.73);
    }
  });

  it('porte chaque accessoire du bon côté (x > 0 : sa gauche)', () => {
    for (const nom of ['Epauliere', 'Dague', 'Poignet']) expect(milieu(nom, 0), nom).toBeLessThan(-0.1);
    for (const nom of ['Cape', 'Cheval', 'Bracelet']) expect(milieu(nom, 0), nom).toBeGreaterThan(0.1);
  });

  it('a des poids complets, sur des os du héros, et aucune normale nulle', () => {
    for (const lod of [0, 1]) {
      const g = geometrieGuilhem(lod);
      const { skinWeight: w, skinIndex: os, normal: n } = g.attributes;
      for (let i = 0; i < w.count; i++) {
        expect(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1)).toBeLessThan(1e-5);
        expect(Math.max(os.getX(i), os.getY(i), os.getZ(i), os.getW(i))).toBeLessThan(RESTE.length);
        expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 3);
      }
    }
  });

  it('cligne des yeux et tourne la tête vers le joueur, dans ses butées', () => {
    const p = new PnjSculpte(GENOME);
    let ferme = 0;
    for (let i = 0; i < 60 * 8; i++) {
      p.update(1 / 60, 0);
      ferme = Math.max(ferme, p.bones[OS.paupieres].rotation.x);
    }
    expect(ferme).toBeCloseTo(PAUPIERE.ouverte - PAUPIERE.fermee, 1);
    p.root.updateMatrixWorld(true);
    p.regarder(new THREE.Vector3(3, 1.5, 0.4));
    for (let i = 0; i < 120; i++) p.update(1 / 60, 0);
    expect(p.regard.lacet).toBeCloseTo(ALLURE_GUILHEM.lacet, 2);
    p.regarder(null);
    for (let i = 0; i < 180; i++) p.update(1 / 60, 0);
    expect(Math.abs(p.bones[B.HEAD].rotation.y)).toBeLessThan(0.06);
  });

  it('a seul le décor peint : la matière de Barnabé ne change pas', () => {
    expect(materiauSculpte('guilhem').defines).toHaveProperty('DECOR');
    expect(materiauSculpte('vieux-villageois').defines).not.toHaveProperty('DECOR');
  });

  it('habite le pré aux chênes, avec ses trois répliques', () => {
    expect(SCULPTES).toContain(GENOME);
    expect(GENOME.ile).toBe('plateau');
    expect(GENOME.bourg).toBe('pre');
    const pre = BOURGS.find((b) => b.id === 'pre');
    expect(Math.hypot(GENOME.place.x - pre.x, GENOME.place.z - pre.z)).toBeLessThan(pre.rayon);
    expect(metierDe(GENOME)).toBe('Protecteur du village');
    const h = { nom: GENOME.nom, genome: GENOME };
    const dits = [...repliques(h, { visite: 0 }), ...repliques(h, { visite: 1 })].join(' ');
    for (const mot of ['village', 'enfants', 'cheval']) expect(dits).toContain(mot);
  });
});

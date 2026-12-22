// Vieux villageois (PNJ-051) : PNJ unique sculpté dans Blender (models/pnj/vieux-villageois, entities/pnj/PnjSculpte.js)
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { B } from '../src/models/personnage/commun.js';
import { PnjSculpte, ALLURE } from '../src/entities/pnj/PnjSculpte.js';
import { geometrieVieuxVillageois, OS, PAUPIERE, RESTE } from '../src/models/pnj/vieux-villageois/maillage.js';
import { PRES } from '../src/models/pnj/vieux-villageois/pieces.gen.js';
import { GENOME } from '../src/models/pnj/vieux-villageois/genome.js';
import { BOURGS, SCULPTES } from '../src/world/pnj/Habitants.js';
import { GENOMES_NOMMES } from '../src/world/pnj/nommes.js';

const milieu = (nom, k) => (PRES[nom].lo[k] + PRES[nom].hi[k]) / 2;

describe('Vieux villageois (PNJ-051)', () => {
  it('tient son budget : 25 000 triangles de près, 900 au loin', () => {
    expect(new PnjSculpte(GENOME).triangles).toBeLessThanOrEqual(25000);
    expect(new PnjSculpte(GENOME, { lod: 1 }).triangles).toBeLessThanOrEqual(900);
  });

  it('mesure 1,35 m, pieds au sol', () => {
    for (const lod of [0, 1]) {
      const b = geometrieVieuxVillageois(lod).boundingBox;
      expect(Math.abs(b.min.y)).toBeLessThan(0.012);
      expect(b.max.y).toBeGreaterThan(1.33);
      expect(b.max.y).toBeLessThan(1.37);
    }
  });

  it('porte la sacoche et la broche à sa droite, la pièce cousue à sa gauche (x > 0 : sa gauche)', () => {
    expect(milieu('Sacoche', 0)).toBeLessThan(-0.15);
    expect(milieu('Broche', 0)).toBeLessThan(-0.02);
    expect(milieu('Piece', 0)).toBeGreaterThan(0.08);
  });

  it('a des poids complets, sur des os du héros', () => {
    for (const lod of [0, 1]) {
      const g = geometrieVieuxVillageois(lod);
      const w = g.attributes.skinWeight;
      const os = g.attributes.skinIndex;
      for (let i = 0; i < w.count; i++) {
        expect(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1)).toBeLessThan(1e-5);
        expect(Math.max(os.getX(i), os.getY(i), os.getZ(i), os.getW(i))).toBeLessThan(RESTE.length);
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
    expect(p.regarder(new THREE.Vector3(3, 1.2, 0.4))).toBeGreaterThan(1);
    for (let i = 0; i < 120; i++) p.update(1 / 60, 0);
    expect(p.regard.lacet).toBeCloseTo(ALLURE.lacet, 2);
    expect(p.bones[OS.oeilG].rotation.y).toBeGreaterThan(0.2);
    p.regarder(null);
    for (let i = 0; i < 180; i++) p.update(1 / 60, 0);
    expect(Math.abs(p.bones[B.HEAD].rotation.y)).toBeLessThan(0.06);
  });

  it('habite le pré aux chênes sous son nom, en plus des 20 PNJ nommés', () => {
    expect(SCULPTES).toContain(GENOME);
    expect(GENOME.ile).toBe('plateau');
    expect(GENOME.bourg).toBe('pre');
    const pre = BOURGS.find((b) => b.id === 'pre');
    expect(Math.hypot(GENOME.place.x - pre.x, GENOME.place.z - pre.z)).toBeLessThan(pre.rayon);
    expect(GENOMES_NOMMES.map((g) => g.nom)).not.toContain(GENOME.nom);
  });
});

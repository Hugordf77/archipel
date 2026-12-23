import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { couvert, herbeSousCouvert, BOITE } from '../src/world/sapins/couvert.js';
import { PLANTES } from '../src/world/sapins/sousbois.gen.js';
import { SousBois, REGLES, regleDe } from '../src/world/sapins/SousBois.js';
import { carteCouvert } from '../src/render/shaders/litiere.js';
import { COUCHE } from '../src/world/edition/terrain.js';
import { eauSous } from '../src/world/edition/eaux.js';
import { sentierPres } from '../src/world/chemins/sentiers.js';

const b = fs.readFileSync('public/modeles/sousbois.glb');
const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
const tri = Object.fromEntries(json.meshes.map((m) => [m.name, json.accessors[m.primitives[0].indices].count / 3]));
const toutes = Object.entries(PLANTES).flatMap(([nom, l]) => l.map((p) => [nom, ...p]));

describe('sous-bois : fichier', () => {
  it('tient son budget : 4 Mo, une matière, deux images', () => {
    expect(b.length).toBeLessThan(4e6);
    expect([json.materials.length, json.images.length]).toEqual([1, 2]);
  });
  it('pièces légères ; portraits de quatre triangles', () => {
    for (const [nom, n] of Object.entries(tri)) {
      if (nom.startsWith('loin_')) expect(n).toBe(4);
      else expect(n, nom).toBeLessThanOrEqual(/mousse|racine/.test(nom) ? 1200 : 900);
    }
  });
  it('chaque place a sa pièce, son portrait au besoin, et sa règle', () => {
    for (const nom of Object.keys(PLANTES)) {
      expect(tri[nom], nom).toBeGreaterThan(0);
      if (regleDe(nom).pres) expect(tri[`loin_${nom}`], nom).toBe(4);
    }
  });
});

describe('sous-bois : couvert et places', () => {
  it('nul hors du carré, plein au cœur ; l’herbe s’y efface', () => {
    const [x0, z0, x1, z1] = BOITE;
    for (const [x, z] of [[x0 - 1, z0], [x1 + 5, z1], [0, 0], [x0, z0]]) expect([couvert(x, z), herbeSousCouvert(x, z)]).toEqual([0, 1]);
    expect(couvert(38, 254)).toBeGreaterThan(0.9);
    expect(herbeSousCouvert(38, 254)).toBe(0);
  });
  it('carte du sol : couvert et ombres de contact', () => {
    const { data, w, h } = carteCouvert();
    expect(data.length).toBe(w * h * 2);
    expect(data.filter((v, i) => i % 2 && v > 60).length).toBeGreaterThan(500);
  });
  it('rien dans l’eau ni sur un sentier, tout sous le couvert ou en lisière', () => {
    for (const [nom, x, z] of toutes) {
      expect(eauSous(COUCHE.eaux, x, z, 0.4), nom).toBeFalsy();
      expect(sentierPres(x, z)?.d ?? 99, nom).toBeGreaterThan(2.2);
      expect(Math.max(Math.abs(x - 45), Math.abs(z - 255)), nom).toBeLessThan(24);
    }
  });
});

describe('sous-bois : pose', () => {
  it('suit la pente, attend le relief, et se repose quand il change', () => {
    const s = new SousBois({ plantes: { racine1: [[10, 10, 0, 1]], fougere0: [[12, 10, 0, 1]] } });
    const [r, f] = s.pieces;
    expect(s.poser(r, () => -Infinity)).toBe(false);
    const pente = (x) => 5 + x * 0.5;
    expect(s.poser(r, pente) && s.poser(f, pente)).toBe(true);
    const haut = (p) => new THREE.Vector3(0, 1, 0).transformDirection(p.matrice);
    expect(haut(r).angleTo(new THREE.Vector3(-0.5, 1, 0).normalize())).toBeLessThan(1e-3);
    expect(haut(f).y).toBeGreaterThan(0.98);
    s.reposer([0, 0, 11, 11]);
    expect([r.pose, f.pose]).toEqual([false, false]);
  });
  it('portée des règles : un portrait commence avant la fin', () => {
    for (const r of Object.values(REGLES)) if (r.pres) expect(r.pres).toBeLessThan(r.fin);
  });
});

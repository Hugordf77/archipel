// Nom du jeu en 3D : fichier du modèle et mouvement des feuilles
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ARRIVEE, arriver, CHUTE, emporter, ENVOL, fremir, planer, RAFALE, rafale, repousser } from '../src/ui/logoFeuilles.js';

const vide = () => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, e: 1 });
const N = 24;
const X = (i) => -1 + (2 * i) / (N - 1);
// plus grand saut d'une image à l'autre (60 par seconde)
function saut(f, duree) {
  let max = 0;
  let a = null;
  for (let t = 0; t <= duree; t += 1 / 60) {
    const o = f(t);
    if (a) max = Math.max(max, Math.hypot(o.x - a.x, o.y - a.y, o.z - a.z));
    a = { ...o };
  }
  return max;
}

describe('modèle du nom', () => {
  it('a ses pièces et reste léger', () => {
    const b = readFileSync(new URL('../public/modeles/logo.glb', import.meta.url));
    const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    const noms = j.nodes.map((n) => n.name);
    for (const n of ['or', 'tranche', 'socle', 'etoile']) expect(noms).toContain(n);
    const feuilles = j.nodes.filter((n) => n.name.startsWith('feuille_'));
    expect(feuilles.length).toBeGreaterThan(15);
    for (const f of feuilles) {
      expect(noms).toContain(f.name.replace('feuille', 'envers'));
      expect(f.extras.axe).toHaveLength(2);
    }
    const tri = j.meshes.reduce((s, m) => s + j.accessors[m.primitives[0].indices].count / 3, 0);
    expect(tri).toBeLessThan(90000);
    expect(b.length).toBeLessThan(3e6);
  });
});

describe('feuilles du nom', () => {
  it('arrivent de la gauche, hors de l’écran, et se posent exactement à leur place', () => {
    for (let i = 0; i < N; i++) {
      expect(arriver(i, X(i), 0, vide()).x).toBeLessThan(-2);
      const o = arriver(i, X(i), ARRIVEE + 4, vide());
      for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz']) expect(Math.abs(o[k]), k).toBeLessThan(1e-3);
      expect(o.e).toBe(1);
      expect(saut((t) => arriver(i, X(i), t, vide()), 5)).toBeLessThan(0.12);
    }
  });

  it('la rafale traverse le nom de gauche à droite, puis se calme', () => {
    const quand = (x) => {
      for (let t = 0; t < RAFALE; t += 0.01) if (rafale(t, x) > 0.3) return t;
      return Infinity;
    };
    expect(quand(-1)).toBeLessThan(quand(0));
    expect(quand(0)).toBeLessThan(quand(1));
    expect(rafale(RAFALE - 0.01, 1)).toBeLessThan(0.05);
    // sans vent, à peine un frisson
    expect(Math.abs(fremir(3, 12, 0, vide()).rz)).toBeLessThan(0.05);
  });

  it('une feuille détachée part de sa branche, tombe à droite, et une autre repousse', () => {
    for (let i = 0; i < N; i++) {
      const o = planer(i, 0, vide());
      expect(Math.hypot(o.x, o.y, o.z)).toBeLessThan(0.02);
      const f = planer(i, 1, vide());
      expect(f.x).toBeGreaterThan(3);
      expect(f.y).toBeLessThan(-0.5);
      expect(f.e).toBe(0);
      expect(saut((t) => planer(i, t / CHUTE, vide()), CHUTE)).toBeLessThan(0.05);
    }
    expect(repousser(0)).toBe(0);
    expect(repousser(10)).toBeCloseTo(1, 5);
  });

  it('la bourrasque du départ les emporte toutes avant que la partie commence', () => {
    for (let i = 0; i < N; i++) {
      expect(emporter(i, X(i), 0, vide())).toEqual(vide());
      expect(emporter(i, X(i), ENVOL + 0.6, vide()).x + X(i)).toBeGreaterThan(3);
    }
  });
});

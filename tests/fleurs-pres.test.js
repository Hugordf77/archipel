// Fleurs des prés (render/herbe/especes.js, modèle public/modeles/fleurs.glb) : nappes, accord entre le voile du sol
// (shaders/chunks.js, fleursPres) et les plantes, densités d'une tuile, budget du modèle
import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { ESPECES, NAPPES, SEMIS, HAUTEURS, PLEIN, densite, densitesEspeces, abondance, communaute, massif } from '../src/render/herbe/especes.js';
import { HERBE } from '../src/render/shaders/chunks.js';
import { CELL } from '../src/render/herbe/placement.js';

const GLB = 'public/modeles/fleurs.glb';
function json(fichier) {
  const b = readFileSync(fichier);
  const n = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
}

describe('fleurs des prés', () => {
  it('pas des fleurs partout : des prés fleuris séparés, une communauté par pré, des nappes', () => {
    let fleuri = 0;
    let nappe = 0;
    let n = 0;
    const par = ESPECES.map(() => 0);
    for (let x = -2500; x < 2500; x += 29) {
      for (let z = -2000; z < 2000; z += 29) {
        const d = ESPECES.map((_, s) => densite(s, x, z));
        d.forEach((v, s) => (par[s] += v > 0.5 ? 1 : 0));
        if (Math.max(...d) > 0.02) fleuri++;
        if (Math.max(...d) > 0.5) nappe++;
        n++;
      }
    }
    expect(fleuri / n).toBeGreaterThan(0.25); // des prés fleuris…
    expect(fleuri / n).toBeLessThan(0.55); // … et de grands prés d'herbe seule
    console.info(`fleuri ${(fleuri / n).toFixed(3)}, serré ${(nappe / n).toFixed(3)}, espèces ${par.map((k) => (k / n).toFixed(4)).join(' ')}`);
    // cœurs de massifs (6 % du monde ; 8 % au moins avant le 21/12/2026, quand les nappes étaient semées également)
    expect(nappe / n).toBeGreaterThan(0.045);
    expect(nappe / n).toBeLessThan(0.25);
    for (const k of par) expect(k / n).toBeGreaterThan(0.005); // chaque espèce a ses massifs
    // une communauté domine : marguerites et coquelicots ne poussent presque jamais ensemble
    let ensemble = 0;
    let rouge = 0;
    for (let x = -2500; x < 2500; x += 17) {
      for (let z = -2000; z < 2000; z += 17) {
        if (densite(0, x, z) > 0.3) {
          rouge++;
          if (densite(2, x, z) > 0.3) ensemble++;
        }
      }
    }
    expect(ensemble / rouge).toBeLessThan(0.02);
  });

  it('abondance, communautés et densités restent entre 0 et 1', () => {
    for (let k = 0; k < 400; k++) {
      const x = Math.sin(k * 12.9) * 3000;
      const z = Math.cos(k * 7.3) * 2000;
      expect(abondance(x, z)).toBeGreaterThanOrEqual(0);
      expect(abondance(x, z)).toBeLessThanOrEqual(1);
      const w = communaute(x, z);
      expect(w[0] + w[1] + w[2]).toBeCloseTo(1, 6);
      for (let s = 0; s < 5; s++) {
        expect(densite(s, x, z)).toBeGreaterThanOrEqual(0);
        expect(densite(s, x, z)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('le voile du sol au loin suit les mêmes nappes que les plantes', () => {
    const corps = HERBE.slice(HERBE.indexOf('vec3 fleursPres'));
    const appels = [...corps.slice(0, corps.indexOf('\n}')).matchAll(/especeNappe\(p, ([-\d.]+), ([-\d.]+), ([-\d.]+), ([-\d.]+)\)/g)];
    expect(appels).toHaveLength(5);
    const lus = appels.map((m) => m.slice(1).map(Number));
    NAPPES.forEach((N, s) => expect(lus).toContainEqual([N.L, N.seuil, N.d, SEMIS[s]]));
    // prés fleuris et communautés : mêmes nombres que abondance et communaute
    const pres = HERBE.slice(HERBE.indexOf('float presFleuris'), HERBE.indexOf('vec3 fleursPres'));
    const glsl = pres.match(/\d+\.\d+/g).map(Number);
    const js = (abondance.toString() + communaute.toString()).match(/\d+\.\d+|\d{3}/g).map(Number);
    for (const v of glsl.filter((v) => v !== 0 && v !== 1)) expect(js).toContain(v);
  });

  it('les fleurs se serrent en massifs, avec de l’herbe nue entre eux (mêmes massifs au sol)', () => {
    let vide = 0;
    let serre = 0;
    let n = 0;
    for (let x = -1500; x < 1500; x += 13) {
      for (let z = -1500; z < 1500; z += 13) {
        const m = massif(x, z);
        if (m < 0.1) vide++;
        if (m > 0.9) serre++;
        n++;
      }
    }
    expect(vide / n).toBeGreaterThan(0.2);
    expect(serre / n).toBeGreaterThan(0.2);
    const corps = HERBE.slice(HERBE.indexOf('float fleursMassif'), HERBE.indexOf('float presFleuris'));
    const nombres = (s) => [...new Set(s.match(/\d+\.\d+/g).map(Number))].sort((a, b) => a - b);
    expect(nombres(corps)).toEqual(nombres(massif.toString()));
  });

  it('les densités d’une tuile sont celles du centre de chaque cellule', () => {
    const n = 32;
    const D = densitesEspeces(-120, -790, n);
    expect(D).toHaveLength(n * n * 5);
    for (const [i, j, s] of [[0, 0, 0], [5, 17, 3], [31, 31, 4], [12, 3, 2]]) {
      expect(D[(j * n + i) * 5 + s]).toBe(Math.round(densite(s, -120 + (i + 0.5) * CELL, -790 + (j + 0.5) * CELL) * 255));
    }
  });

  it('le modèle : cinq plantes légères et leurs portraits, une seule image', () => {
    expect(statSync(GLB).size).toBeLessThan(600_000);
    const g = json(GLB);
    const noms = g.nodes.map((q) => q.name);
    for (const e of ESPECES) {
      expect(noms).toContain(e);
      expect(noms).toContain(`${e}_loin`);
    }
    expect(g.images).toHaveLength(1);
    for (const nd of g.nodes) {
      const prim = g.meshes[nd.mesh].primitives[0];
      const tri = g.accessors[prim.indices].count / 3;
      expect(tri).toBeLessThanOrEqual(nd.name.endsWith('_loin') ? 4 : 800);
      // hauteur du modèle = HAUTEURS (taille réglée en jeu d'après elle), à 3 cm près
      if (!nd.name.endsWith('_loin')) expect(g.accessors[prim.attributes.POSITION].max[1]).toBeCloseTo(HAUTEURS[ESPECES.indexOf(nd.name)], 1);
    }
    expect(PLEIN).toHaveLength(5);
  });
});

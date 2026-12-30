// Rivières et lacs du monde (scripts/monde/construire-rivieres.mjs, 22/12/2026) : l'eau descend toujours, rejoint la mer, un
// lac ou une autre rivière, et laisse au sec maisons et sentiers.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { COUCHE } from '../src/world/edition/terrain.js';
import { traceCours, niveauEaux, solEaux, eauSous, contourLac } from '../src/world/edition/eaux.js';
import { ruban } from '../src/world/env/coursEau.js';
import { tracerTout } from '../scripts/monde/rivieres.mjs';
import * as EAUX from '../src/world/edition/eaux.js';
import { creerEau } from '../src/world/edition/eauxDonnees.js';

const lire = (f) => JSON.parse(fs.readFileSync(new URL(`../src/world/${f}`, import.meta.url)));
const cours = COUCHE.eaux.filter((e) => /^(riv|exutoire)-/.test(e.id));
const lacs = COUCHE.eaux.filter((e) => /^lac-/.test(e.id));
const BORD = [-3200, -3500, 3300, 1500];

describe('réseau du monde', () => {
  it('coule vers l’aval, s’élargit, et finit dans la mer, un lac, une rivière ou au bord de la carte', () => {
    expect(cours.length).toBeGreaterThan(40);
    expect(lacs.length).toBeGreaterThanOrEqual(8);
    for (const e of cours) {
      const { P } = traceCours(e);
      for (let k = 1; k < P.length; k++) expect(P[k][2], e.id).toBeLessThanOrEqual(P[k - 1][2] + 1e-6);
      expect(e.l, e.id).toBeGreaterThanOrEqual(e.l0 ?? 1); // une chute n'a pas de source : même largeur partout
      const [x, z, y] = P[P.length - 1];
      const autres = COUCHE.eaux.filter((q) => q !== e);
      const bord = x - BORD[0] < 40 || z - BORD[1] < 40 || BORD[2] - x < 40 || BORD[3] - z < 40;
      expect(y < 0.3 || bord || !!eauSous(autres, x, z, 8), `${e.id} finit en ${x}, ${z}, à ${y} m`).toBe(true);
    }
  });

  it('chaque lac a une rivière qui en sort ou y entre', () => {
    for (const L of lacs) {
      const touche = cours.some((e) => {
        const { P } = traceCours(e);
        return P.some(([x, z]) => eauSous([L], x, z, 6));
      });
      expect(touche, L.id).toBe(true);
      expect(contourLac(L, 40).length).toBeGreaterThan(30);
    }
  });

  it('aucun lieu posé dans l’eau ; les sentiers passent à gué', () => {
    for (const p of lire('poses.json').poses) expect(niveauEaux(COUCHE.eaux, p.x, p.z), p.modele).toBe(0);
    for (const s of lire('sentiers.json').sentiers) {
      for (let k = 0; k < s.pts.length; k += 3) {
        const [x, z, y] = s.pts.slice(k, k + 3);
        const n = niveauEaux(COUCHE.eaux, x, z);
        if (n > 0) expect(n - solEaux(COUCHE.eaux, x, z, Math.max(y, n + 1)), `${s.id} en ${x}, ${z}`).toBeLessThan(0.7);
      }
    }
  });
});

describe('tracé', () => {
  it('même relief, même réseau ; la rivière suit la vallée et contourne ce qui gêne', () => {
    // vallée en V qui descend vers x = 1200, mer au-delà
    const sol = (x, z) => (x > 1200 ? -5 : 4 + (1200 - x) * 0.03 + Math.abs(z - 600) * 0.12);
    const faire = (gene) => tracerTout({ boite: [0, 0, 1400, 1200], sol, gene, pluie: () => 1, lacs: [], eauxLa: () => 0 }, { ...EAUX, creerEau });
    const libre = faire(() => 0).eaux;
    expect(libre).toEqual(faire(() => 0).eaux);
    expect(libre.length).toBeGreaterThan(0);
    const grand = libre.reduce((a, b) => (a.l > b.l ? a : b));
    const { P } = traceCours(grand);
    expect(P[P.length - 1][0]).toBeGreaterThan(1150);
    for (const [, z] of P.slice(P.length >> 1)) expect(Math.abs(z - 600)).toBeLessThan(130);
    const maison = (x, z) => (Math.hypot(x - 800, z - 600) < 40 ? 1 : 0);
    for (const e of faire(maison).eaux) for (const [x, z] of traceCours(e).P) expect(Math.hypot(x - 800, z - 600)).toBeGreaterThan(20);
  });
});

describe('ruban', () => {
  it('se découpe en morceaux jointifs, sens du courant porté par chaque sommet', () => {
    const P = Array.from({ length: 80 }, (_, k) => [k * 8, Math.sin(k / 9) * 30, 20 - k * 0.1]);
    const parts = ruban(P, P.map(() => 9), { morceaux: true });
    expect(parts.length).toBeGreaterThan(2);
    for (let i = 1; i < parts.length; i++) {
      const a = parts[i - 1].attributes.position;
      const b = parts[i].attributes.position;
      // dernière rangée de l'un = première de l'autre
      let c = 1;
      while (b.getY(c) === b.getY(0) && c < 13 && parts[i].attributes.uv.getX(c) > 0) c++;
      expect([b.getX(0), b.getZ(0)]).toEqual([a.getX(a.count - c), a.getZ(a.count - c)]);
    }
    const s = parts[1].attributes.aSens;
    for (let k = 0; k < s.count; k++) {
      expect(Math.hypot(s.getX(k), s.getY(k))).toBeCloseTo(1, 4);
      expect(s.getX(k)).toBeGreaterThan(0);
    }
  });
});

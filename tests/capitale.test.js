// Capitale céleste : son sol, ses murs et ses escaliers (world/ciel/capitale/sol.js), lus dans les fichiers du jeu.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CAPITALE, SolCapitale, lireMurs, lireSol } from '../src/world/ciel/capitale/sol.js';
import { cielAt, setIlesSculptees } from '../src/world/ciel/relief.js';
import { canStand, groundAt, obstacleAt, setBati, setGroundRef, waterDepth } from '../src/world/navigation.js';

const lire = (n) => {
  const b = zlib.gunzipSync(fs.readFileSync(`public/modeles/capitale/${n}.bin`));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const { x: X, z: Z, alt } = CAPITALE;
const TERRASSES = [24.9, 46.9, 71.9, 99.9, 130.9, 166.9].map((h) => alt + h);
const S = new SolCapitale();

beforeAll(() => {
  S.carte = lireSol(lire('sol'));
  S.murs = lireMurs(lire('murs'));
  setIlesSculptees([S]);
  setBati(S, 1);
});
afterAll(() => {
  setIlesSculptees([]);
  setBati(null, 1);
  setGroundRef(0);
});

describe('capitale céleste', () => {
  it('flotte au-dessus de la mer : on passe dessous, on se pose dessus', () => {
    const haut = cielAt(X + 250, Z, alt + 60);
    expect(haut.ile).toBe(CAPITALE);
    expect(haut.top).toBeGreaterThan(alt - 10);
    expect(haut.bottom).toBeLessThan(haut.top - 20);
    expect(cielAt(X, Z, 20)).toBe(null);
    setGroundRef(2);
    expect(waterDepth(X, Z)).toBeGreaterThan(5);
    expect(obstacleAt(X, Z, 0.4, null, 1)).toBe(null);
    expect(cielAt(X + 500, Z, 900)).toBe(null);
  });

  it('a six terrasses pavées, sèches et de plain-pied', () => {
    let m = 0;
    for (const y of TERRASSES) {
      let n = 0;
      setGroundRef(y + 1);
      for (let a = 0; a < 6.28; a += 0.02) for (let r = 40; r < 215; r += 3) {
        const [x, z] = [X + Math.cos(a) * r, Z - 25 + Math.sin(a) * r * 0.85];
        const g = groundAt(x, z, y);
        if (Math.abs(g.y - y) < 0.3 && !obstacleAt(x, z, 0.32, null, y)) {
          n++;
          expect(g.surface).toBe('stone');
          expect(waterDepth(x, z)).toBe(0);
        }
      }
      expect(n, `terrasse à ${y}`).toBeGreaterThan(60);
      m += n;
    }
    expect(m).toBeGreaterThan(1000);
  });

  it('ses remparts arrêtent qui est à leur pied, jamais un trou vers la mer', () => {
    for (let a = 0; a < 6.28; a += 0.05) for (let r = 60; r < 225; r += 1.5) {
      const [x, z] = [X + Math.cos(a) * r, Z - 25 + Math.sin(a) * r * 0.8];
      setGroundRef(TERRASSES[0] + 0.5);
      if (S.dessus(x, z) === null) continue;
      expect(groundAt(x, z).y).toBeGreaterThan(alt - 30);
    }
  });

  it('se monte à pied, du pré jusqu’au parvis du palais, par les grands escaliers', () => {
    // de proche en proche, avec les règles de marche du joueur (canStand, murs) : un pas de 0,5 m
    const pas = 0.5;
    const n = 1400;
    const vu = new Uint8Array(n * n);
    const depart = [X + 250, Z];
    const file = [[Math.round((depart[0] - X) / pas) + n / 2, Math.round((depart[1] - Z) / pas) + n / 2, groundAt(depart[0], depart[1], (setGroundRef(alt + 40), alt + 40)).y]];
    vu[file[0][1] * n + file[0][0]] = 1;
    const surface = TERRASSES.map(() => 0);
    for (let q = 0; q < file.length; q++) {
      const [i, j, y] = file[q];
      const k = TERRASSES.findIndex((t) => Math.abs(t - y) < 0.3);
      if (k >= 0) surface[k] += pas * pas;
      setGroundRef(y);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = (j + dj) * n + i + di;
        if (vu[c]) continue;
        const [x, z] = [X + (i + di - n / 2) * pas, Z + (j + dj - n / 2) * pas];
        if (S.dessus(x, z) === null || obstacleAt(x, z, 0.32, null, y) || !canStand(x, z, y, pas)) continue;
        vu[c] = 1;
        file.push([i + di, j + dj, groundAt(x, z, y).y]);
      }
    }
    TERRASSES.forEach((t, k) => expect(surface[k], `terrasse ${k + 1}`).toBeGreaterThan(3000));
  });
});

describe('eaux des îles célestes', () => {
  const eaux = JSON.parse(zlib.gunzipSync(fs.readFileSync('public/modeles/capitale/eaux.bin')).toString());

  it('chaque chute part d’un ruisseau posé sur le sol et descend sans remonter', () => {
    expect(eaux.capitale.length).toBeGreaterThan(10);
    for (const [type, liste] of Object.entries(eaux)) {
      expect(liste.length, type).toBeGreaterThan(2);
      for (const { r, l, h } of liste) {
        expect(l).toBeGreaterThan(1);
        expect(h).toBeGreaterThan(50);
        expect(r[0][5]).toBeLessThan(0);
        const chute = r.filter((q) => q[5] > 0);
        for (let i = 1; i < chute.length; i++) expect(chute[i][2][1]).toBeLessThan(chute[i - 1][2][1]);
      }
    }
    for (const { r } of eaux.capitale) for (const q of r.filter((p) => p[5] < -2)) {
      const [x, y, z] = q[2];
      const dessus = alt + y - cielAt(X + x, Z + z, alt + 60).top;
      expect(dessus).toBeGreaterThan(0); // jamais sous l'herbe, ni en l'air (le bord bosselé la porte jusqu'à 1,6 m)
      expect(dessus).toBeLessThan(2);
    }
  });
});

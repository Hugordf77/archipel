// Catalogue de matières (scripts/matieres) : les couches suivent les codes du jeu, les images et les sources existent.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOGUE } from '../src/render/catalogueMatieres.gen.js';
import { MATIERES } from '../src/render/builder.js';

describe('catalogue de matières', () => {
  it('range les couches dans l’ordre des codes 11 à 17, le verre en dernier', () => {
    const codes = { roche: 'rocheP', taille: 'tailleP', enduit: 'enduitP', chene: 'cheneP', ardoise: 'ardoiseP', fer: 'ferP', mortier: 'mortierP' };
    expect(CATALOGUE.map((m) => m.nom)).toEqual([...Object.keys(codes), 'verre']);
    CATALOGUE.slice(0, 7).forEach((m, i) => expect(MATIERES[codes[m.nom]]).toBe(11 + i));
  });
  it('donne à chaque matière une source, la même tuile qu’elle, et une couleur', () => {
    for (const m of CATALOGUE) {
      const src = readFileSync(`scripts/matieres/catalogue/${m.nom}.py`, 'utf8');
      const [, u, v] = src.match(/^TUILE = \(([\d.]+), ([\d.]+)\)/m);
      expect([+u, +v]).toEqual(m.tuile);
      expect(m.moyenne).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('a ses trois images', () => {
    for (const n of ['couleur', 'relief', 'creux']) expect(existsSync(`public/textures/matieres/catalogue-${n}.jpg`)).toBe(true);
  });
});

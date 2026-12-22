// Corps sculpté dans Blender (models/personnage/corps/sculpte.js et sculpte.gen.js) : données lisibles, poids
// complets sur le squelette, budget, et toutes les tenues du miroir se construisent.
import { describe, expect, it } from 'vitest';
import { installCanvasStub } from './helpers/canvas.js';
import PIECES from '../src/models/personnage/corps/sculpte.gen.js';
import { piece, teteGeometry } from '../src/models/personnage/corps/sculpte.js';
import { buildAvatarGeometry } from '../src/models/personnage/index.js';
import { defaultAvatar, piecesOf } from '../src/entities/character/avatar.js';

installCanvasStub();

const verifie = (g, nom) => {
  const { position, normal, skinWeight } = g.attributes;
  expect(position.array.every(Number.isFinite), `${nom} : positions`).toBe(true);
  expect(normal.array.every(Number.isFinite), `${nom} : normales`).toBe(true);
  if (!skinWeight) return;
  let pire = 0;
  for (let i = 0; i < skinWeight.count; i++) pire = Math.max(pire, Math.abs(skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i) - 1));
  expect(pire, `${nom} : poids`).toBeLessThan(1e-3);
};

describe('corps sculpté', () => {
  it('chaque pièce se lit : indices valides, sommets dans sa boîte, normales unitaires', () => {
    for (const [nom, { n, t, lo, hi }] of Object.entries(PIECES)) {
      const g = piece(nom);
      expect([g.pos.length, g.idx.length], nom).toEqual([n * 3, t * 3]);
      expect(g.idx.reduce((a, b) => Math.max(a, b), 0), nom).toBeLessThan(n);
      for (let i = 0; i < g.pos.length; i++) if (g.pos[i] < lo[i % 3] - 1e-5 || g.pos[i] > hi[i % 3] + 1e-5) throw new Error(`${nom} : sommet hors de la boîte`);
      let courtes = 0;
      for (let i = 0; i < n; i++) if (Math.abs(Math.hypot(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]) - 1) > 0.05) courtes++;
      expect(courtes, `${nom} : normales`).toBe(0);
    }
  });

  it('la tête et le look par défaut sont complets', () => {
    verifie(teteGeometry(), 'tête');
    verifie(buildAvatarGeometry(defaultAvatar()), 'look par défaut');
  });

  it('toutes les pièces du miroir se construisent avec ce corps', () => {
    for (const [champ, vide] of [['top', false], ['bottom', false], ['shoes', false], ['head', true], ['accessory', true], ['back', true]]) {
      for (const p of [...piecesOf(champ), ...(vide ? [null] : [])]) verifie(buildAvatarGeometry({ ...defaultAvatar(), [champ]: p }), `${champ} ${p}`);
    }
  });
});

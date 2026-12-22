// Son de la lame dans l'air (src/audio/sonLame.js) : il suit le geste (monte, culmine pendant la frappe, retombe), reste
// dans le registre d'une vraie lame, ne sature pas, se termine en silence, et varie d'une prise à l'autre.
import { describe, expect, it } from 'vitest';
import { COUPS_LAME, sonLame } from '../src/audio/sonLame.js';

const F = 24000;
const energie = (s, a, b) => {
  let e = 0;
  const i0 = Math.round(a * F);
  const i1 = Math.min(s.length, Math.round(b * F));
  for (let i = i0; i < i1; i++) e += s[i] * s[i];
  return e / Math.max(1, i1 - i0);
};
// hauteur moyenne : passages par zéro
const hauteur = (s, a, b) => {
  let n = 0;
  for (let i = Math.round(a * F) + 1; i < b * F; i++) if (s[i] > 0 !== s[i - 1] > 0) n++;
  return n / 2 / (b - a);
};

describe('son de la lame', () => {
  for (const coup of [1, 2, 3, 4, 5]) {
    it(`coup ${coup} : monte, culmine pendant la frappe, retombe en silence`, () => {
      const C = COUPS_LAME[coup];
      const s = sonLame(coup, 1, F);
      const fort = energie(s, C.sommet - 0.02, C.sommet + 0.03);
      expect(fort).toBeGreaterThan(energie(s, 0, 0.015) * 20);
      expect(fort).toBeGreaterThan(energie(s, C.sommet + C.chute * 2, C.sommet + C.chute * 2.5) * 20);
      expect(Math.abs(s[s.length - 1])).toBeLessThan(0.001);
      const crete = s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      expect(crete).toBeCloseTo(C.niveau, 3);
      const h = hauteur(s, C.sommet - 0.02, C.sommet + 0.03);
      expect(h).toBeGreaterThan(700);
      expect(h).toBeLessThan(5000);
    });
  }

  it('deux prises du même coup diffèrent, une même prise est identique', () => {
    const a = sonLame(1, 1, F);
    expect(sonLame(1, 1, F)).toEqual(a);
    expect(sonLame(1, 2, F)).not.toEqual(a);
  });
});

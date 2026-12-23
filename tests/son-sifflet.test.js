// Sifflet entre deux doigts : note qui monte, durée, niveau, échos (calcul pur, src/audio/sonSifflet.js)
import { describe, it, expect } from 'vitest';
import { CHANTS, hauteur, sonSifflet } from '../src/audio/sonSifflet.js';

const FE = 24000;
const force = (x, a, b) => {
  let s = 0;
  for (let i = Math.floor(a * FE); i < Math.floor(b * FE); i++) s += x[i] * x[i];
  return Math.sqrt(s / ((b - a) * FE));
};

describe('sifflet', () => {
  it('la note monte, dans l’étendue d’un sifflet entre les doigts', () => {
    for (const chant of Object.values(CHANTS)) {
      expect(hauteur(0.98, chant)).toBeGreaterThan(hauteur(0.02, chant) * 1.4);
      for (let u = 0; u <= 1; u += 0.02) {
        expect(hauteur(u, chant)).toBeGreaterThan(900);
        expect(hauteur(u, chant)).toBeLessThan(3600);
      }
    }
  });

  it('tient dans la durée demandée, sans saturer ni claquer au début et à la fin', () => {
    for (const tenue of [0.2, 0.3, 0.7]) {
      const { gauche, droite, note } = sonSifflet(tenue, 1, FE);
      expect(Math.abs(note - tenue)).toBeLessThan(0.12);
      let crete = 0;
      for (const x of [gauche, droite]) {
        for (const v of x) crete = Math.max(crete, Math.abs(v));
        expect(x.every(Number.isFinite)).toBe(true);
        expect(Math.abs(x[0])).toBeLessThan(0.002);
        expect(Math.abs(x.at(-1))).toBeLessThan(0.002);
      }
      expect(crete).toBeGreaterThan(0.1);
      expect(crete).toBeLessThan(0.16);
    }
  });

  it('un écho de plein air, bien plus faible que la note', () => {
    const { gauche, note } = sonSifflet(0.7, 1, FE);
    const fort = force(gauche, 0.3, note - 0.05);
    const echo = force(gauche, note + 0.08, note + 0.35);
    expect(echo).toBeGreaterThan(fort * 0.01);
    expect(echo).toBeLessThan(fort * 0.35);
  });

  it('même graine, même son ; autre graine, autre prise', () => {
    const a = sonSifflet(0.2, 1, FE).gauche;
    expect(sonSifflet(0.2, 1, FE).gauche).toEqual(a);
    expect(sonSifflet(0.2, 2, FE).gauche).not.toEqual(a);
  });
});

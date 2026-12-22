// Résolution adaptative (render/adaptation.js) et ombres des nuages (world/env/ombresNuages.js)
import { describe, it, expect } from 'vitest';
import { Adaptation } from '../src/render/adaptation.js';
import { forceOmbre, seuilOmbre } from '../src/world/env/ombresNuages.js';

// joue `s` secondes sur un écran à 60 Hz ; cout(echelle) : travail d'une image (ms). Une image prête en retard attend le
// balayage suivant : 16,7 ou 33,3 ms
const BALAYAGE = 1000 / 60;
let retard = 0;
function image(travail) {
  retard = Math.max(0, retard) + travail;
  const n = Math.max(1, Math.floor(retard / BALAYAGE));
  retard -= n * BALAYAGE;
  return n * BALAYAGE;
}
function jouer(A, e, s, cout, min = 0.65) {
  for (let t = 0; t < s; ) {
    const ms = image(cout(e));
    e = A.image(ms, e, min);
    t += ms / 1000;
  }
  return e;
}

describe('résolution adaptative', () => {
  it('redevient nette après un ralentissement passager, sur un écran à 60 Hz', () => {
    const A = new Adaptation();
    let e = jouer(A, 1, 20, (k) => 14 + 14 * k); // passage lourd
    expect(e).toBeLessThan(0.9);
    e = jouer(A, e, 60, () => 12); // jamais moins de 16,7 ms à 60 Hz
    expect(e).toBe(1);
  });
  it('un accroc isolé toutes les deux secondes ne floute pas l’image', () => {
    let k = 0;
    expect(jouer(new Adaptation(), 1, 60, () => (++k % 110 ? 12 : 60))).toBe(1);
  });
  it('trouve la résolution tenue sans osciller sans cesse', () => {
    const A = new Adaptation();
    const cout = (k) => 21 * k; // tenu jusqu'à 0,79
    let e = jouer(A, 1, 60, cout);
    let changes = 0;
    for (let t = 0; t < 300; ) {
      const ms = image(cout(e));
      t += ms / 1000;
      const n = A.image(ms, e, 0.65);
      if (n !== e) changes++;
      e = n;
    }
    expect(changes).toBeLessThan(16);
    expect(e).toBeGreaterThanOrEqual(0.69);
    expect(e).toBeLessThanOrEqual(0.9);
  });
  it('ne floute pas l’image quand la résolution n’est pas ce qui ralentit', () => {
    const e = jouer(new Adaptation(), 1, 40, () => 25);
    expect(e).toBe(1);
  });
  it('allège l’herbe avant la résolution, et ne descend pas sous le plancher', () => {
    const A = new Adaptation();
    let crans = 1;
    let e = 1;
    for (let k = 0; k < 130; k++) e = A.image(24, e, 0.65, () => crans-- > 0);
    expect(e).toBe(1);
    expect(jouer(new Adaptation(), 1, 60, (k) => 40 * k)).toBeGreaterThanOrEqual(0.65);
  });
});

describe('ombres des nuages', () => {
  const jour = { style: 1, nuit: 0, pluie: 0, hauteurSoleil: 0.8 };
  it('pleines par beau temps, nulles la nuit, sous la pluie, au ras de l’horizon et en style peint', () => {
    expect(forceOmbre(jour)).toBeGreaterThan(0.5);
    for (const k of [{ nuit: 1 }, { pluie: 1 }, { hauteurSoleil: 0 }, { style: 0 }]) expect(forceOmbre({ ...jour, ...k })).toBe(0);
  });
  it('plus d’ombre quand le ciel se couvre', () => {
    expect(seuilOmbre(0.33)).toBeLessThan(seuilOmbre(0.19));
  });
});

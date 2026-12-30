// Le guerrier buffle contre un joueur qui le découvre : quatorze essais de suite, huit joueurs. À part des autres duels (buffle-duel) pour
// que les deux tournent en même temps.
import { describe, it, expect, beforeAll } from 'vitest';
import { jouerDuel, modele, nouveauBuffle } from './aides/duel.js';

let B;
beforeAll(async () => {
  B = nouveauBuffle(await modele());
});

describe('duels', () => {
  it('le débutant perd d’abord, puis apprend', () => {
    let debut = 0;
    let fin = 0;
    const reste = [0, 0]; // vie laissée au buffle, par combat : les quatre premiers, les quatre derniers
    for (let k = 0; k < 8; k++) {
      const memoire = {};
      for (let i = 0; i < 14; i++) {
        const { gagne, pvBuffle } = jouerDuel(B, 'debutant', 1000 + k * 50 + i, { memoire, max: 180 });
        if (i < 4) debut += gagne;
        if (i > 9) fin += gagne;
        if (i < 4) reste[0] += pvBuffle / 32;
        if (i > 9) reste[1] += pvBuffle / 32;
      }
    }
    expect(debut).toBeLessThanOrEqual(6); // sur 32
    expect(fin).toBeGreaterThan(debut + 1);
    expect(reste[1]).toBeLessThan(reste[0] * 0.75);
  }, 240000);
});

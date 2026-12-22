// Nappes de fleurs blanches (render/herbe/fleurs.js) : couverture, accord entre le shader et son miroir, budget
import { describe, it, expect } from 'vitest';
import { nappe, cellulesFleuries, fleursGeometrie, FLEURS_PRESETS } from '../src/render/herbe/fleurs.js';
import { HERBE_PRESETS } from '../src/render/herbe/placement.js';
import { HERBE } from '../src/render/shaders/chunks.js';

describe('nappes de fleurs blanches', () => {
  it('des champs séparés : de 12 à 28 % des prés', () => {
    let s = 0;
    let n = 0;
    for (let x = -2500; x < 2500; x += 23) {
      for (let z = -2000; z < 2000; z += 23) {
        s += nappe(x, z);
        n++;
      }
    }
    expect(s / n).toBeGreaterThan(0.12);
    expect(s / n).toBeLessThan(0.28);
  });

  it('le shader et le miroir JavaScript ont les mêmes réglages', () => {
    const corps = HERBE.slice(HERBE.indexOf('float fleursNappe'));
    const glsl = corps.slice(0, corps.indexOf('\n}')).match(/\d+\.\d+/g).map(Number);
    const js = nappe.toString().match(/\d+\.\d+|\d{2,}/g).map(Number);
    // échelles, décalages, poids et seuils du shader se retrouvent tous dans le miroir (0 et 0,55 : sortie rapide)
    for (const v of glsl.filter((v) => v !== 0 && v !== 0.55)) expect(js).toContain(v);
  });

  it('les cellules gardées couvrent toutes les fleurs d’une tuile', () => {
    for (const [ox, oz] of [[160, -1000], [224, -1000], [-320, -1088]]) {
      const c = cellulesFleuries(ox, oz, 32);
      for (let z = 0.25; z < 64; z += 0.5) {
        for (let x = 0.25; x < 64; x += 0.5) {
          if (nappe(ox + x, oz + z) > 0.05) expect(c?.[Math.floor(z / 2) * 32 + Math.floor(x / 2)]).toBe(1);
        }
      }
    }
  });

  it('niveaux de détail : 60, 20 et 6 triangles au plus, mêmes anneaux que l’herbe', () => {
    expect([0, 1, 2].map((r) => fleursGeometrie(r).sommets / 3 <= [60, 20, 6][r])).toEqual([true, true, true]);
    expect(Object.keys(FLEURS_PRESETS)).toEqual(Object.keys(HERBE_PRESETS));
  });
});

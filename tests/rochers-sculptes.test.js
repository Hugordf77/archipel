// Rochers sculptés dans Blender (ROC-001, ROC-002 ; src/models/rochers/blocs/sculptes.js, écrit par
// scripts/modeles/rochers/blender/rochers.sh jeu) : budget, données saines, pied enfoui, matière du shader ROCHE gardée
import { describe, it, expect } from 'vitest';
import SCULPTES from '../src/models/rochers/blocs/sculptes.js';
import { rocher, rocherMousse } from '../src/models/rochers/blocs/index.js';

describe('rochers sculptés', () => {
  for (const [nom, fab] of [['rocher', rocher], ['rocher_mousse', rocherMousse]]) {
    it(`${nom} : sous 800 triangles, normales unitaires, occlusion claire, pied enfoui`, () => {
      const { p, n, ao } = SCULPTES[nom];
      expect(p.length % 9).toBe(0);
      expect(n).toHaveLength(p.length);
      expect(ao).toHaveLength(p.length / 3);
      expect(p.length / 9).toBeLessThanOrEqual(800);
      // occlusion : creux assombris, jamais noirs (couleur des sommets entre 0,72 et 1)
      expect(Math.min(...ao)).toBeGreaterThanOrEqual(72);
      expect(Math.max(...ao)).toBeLessThanOrEqual(100);
      const { solid } = fab();
      const pos = solid.attributes.position;
      const nor = solid.attributes.normal;
      let bas = Infinity;
      let haut = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        expect(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i))).toBeCloseTo(1, 2);
        bas = Math.min(bas, pos.getY(i));
        haut = Math.max(haut, pos.getY(i));
      }
      expect(bas).toBeLessThan(-0.1); // le bloc entre dans le sol : pas de rocher posé comme un galet
      expect(haut).toBeGreaterThan(0.7); // et dépasse l'herbe haute
      // attributs du Builder : le shader ROCHE teinte par instance, rien ne balance au vent
      for (const a of ['color', 'aId', 'aTint', 'aSway']) expect(solid.attributes[a]).toBeTruthy();
      expect(Math.max(...solid.attributes.aSway.array)).toBe(0);
    });
  }
});

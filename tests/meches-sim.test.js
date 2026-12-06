// Mèches simulées (entities/character/mechesSim.js) : au calme la coupe est celle du modèle ; en mouvement, les
// mèches traînent, gardent leur longueur, restent bornées à toute cadence et hors de la tête, puis reviennent.
import { describe, expect, it } from 'vitest';
import { NOEUDS, TENUS, SIM_MECHES, REGLAGES, creerMeches, pasMeches } from '../src/entities/character/mechesSim.js';

const Q = [0, 0, 0, 1];
const R = 0.2;
// une mèche par groupe, plantée sur une tête ronde de 20 cm et qui s'en écarte vers l'arrière
function chevelure() {
  const groupes = Object.keys(REGLAGES);
  const repos = [];
  groupes.forEach((_, m) => {
    const a = (m - 2) * 0.35;
    for (let i = 0; i < NOEUDS; i++) {
      const r = R + 0.004 + 0.02 * i;
      const b = 0.9 - 0.06 * i;
      repos.push(Math.sin(a) * Math.cos(b) * r, Math.sin(b) * r, -Math.cos(a) * Math.cos(b) * r);
    }
  });
  return creerMeches(repos, groupes, { ellipsoides: [{ c: [0, 0, 0], r: [R, R, R] }] });
}
const joue = (s, duree, fps, dep, vent = [0, 0, 0], q = () => Q) => {
  for (let i = 0; i < Math.round(duree * fps); i++) pasMeches(s, q(i / fps), dep(i / fps).map((v) => v / fps), vent, i / fps, 1 / fps);
  return s;
};
const ecart = (s) => {
  let e = 0;
  for (let i = 0; i < s.p.length; i += 3) e = Math.max(e, Math.hypot(s.p[i] - s.repos[i], s.p[i + 1] - s.repos[i + 1], s.p[i + 2] - s.repos[i + 2]));
  return e;
};
const immobile = () => [0, 0, 0];

describe('mèches simulées', () => {
  it('au calme, sans vent, la coupe ne bouge pas', () => {
    expect(ecart(joue(chevelure(), 2, 60, immobile))).toBeLessThan(1e-4);
  });

  it('à la course les mèches partent en arrière, puis reviennent à la coupe', () => {
    const s = joue(chevelure(), 1.5, 60, () => [0, 0, 5]);
    const pointe = (2 * NOEUDS + NOEUDS - 1) * 3 + 2;
    expect(s.p[pointe]).toBeLessThan(s.repos[pointe]);
    expect(ecart(s)).toBeGreaterThan(0.004);
    expect(ecart(joue(s, 4, 60, immobile))).toBeLessThan(1e-3);
  });

  it('secouées (tête qui tourne et qui saute), elles restent bornées, hors de la tête et plantées, à toute cadence', () => {
    for (const fps of [20, 60, 144]) {
      const s = chevelure();
      const q = (t) => [Math.sin(Math.sin(t * 9) * 0.6), 0, 0, Math.cos(Math.sin(t * 9) * 0.6)];
      joue(s, 3, fps, (t) => [Math.sin(t * 17) * 6, Math.cos(t * 13) * 6, Math.sin(t * 7) * 6], [4, 0, 2], q);
      expect(s.p.every(Number.isFinite)).toBe(true);
      for (let m = 0; m < s.nb; m++) {
        for (let i = 0; i < NOEUDS; i++) {
          const o = (m * NOEUDS + i) * 3;
          if (i < TENUS) expect(s.p[o]).toBe(s.repos[o]);
          else {
            expect(Math.hypot(s.p[o], s.p[o + 1], s.p[o + 2])).toBeGreaterThan(R - 1e-3);
            const l = Math.hypot(s.p[o] - s.p[o - 3], s.p[o + 1] - s.p[o - 2], s.p[o + 2] - s.p[o - 1]);
            expect(l / s.L[m * NOEUDS + i]).toBeGreaterThan(0.75);
            expect(l / s.L[m * NOEUDS + i]).toBeLessThan(1.25);
          }
        }
      }
    }
  });

  it('une téléportation recoiffe au lieu de fouetter', () => {
    const s = joue(chevelure(), 0.5, 60, () => [0, 0, 5]);
    pasMeches(s, Q, [SIM_MECHES.saut + 50, 0, 0], [0, 0, 0], 1, 1 / 60);
    expect(ecart(s)).toBe(0);
  });
});

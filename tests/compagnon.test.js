// Le cochon qui suit l'enfant (src/entities/fauna/compagnon.js)
import { beforeAll, describe, expect, it } from 'vitest';
import { creerCompagnon, suivre, SUIVRE } from '../src/entities/fauna/compagnon.js';
import { setGroundProvider, setWaterProvider } from '../src/world/navigation.js';

const joueur = (x = 0, y = 5, z = 0) => ({ pos: { x, y, z }, facing: 0 });
const vivre = (an, J, s, faire = () => {}) => { for (let t = 0; t < s; t += 1 / 60) { faire(1 / 60, t); suivre(an, 1 / 60, J, true); } };
const loin = (an, J) => Math.hypot(an.x - J.pos.x, an.z - J.pos.z);

describe('le cochon suit l’enfant', () => {
  beforeAll(() => {
    setGroundProvider(() => 5);
    setWaterProvider((x) => (x > 100 ? 8 : 0));
  });

  it('apparaît derrière lui, au sol, et ne bouge plus quand on s’arrête', () => {
    const [an, J] = [creerCompagnon({}), joueur()];
    vivre(an, J, 1);
    expect(an.z).toBeLessThan(-1);
    expect(an.y).toBe(5);
    vivre(an, J, 3);
    const { x, z } = an;
    vivre(an, J, 1);
    expect(Math.hypot(an.x - x, an.z - z)).toBeLessThan(0.02);
  });

  it('garde la distance en marche comme en course, sans traverser l’enfant ni sauter', () => {
    for (const v of [1.5, 5.4, 8]) {
      const [an, J] = [creerCompagnon({}), joueur()];
      vivre(an, J, 1);
      let saut = 0;
      let [px, pz] = [an.x, an.z];
      vivre(an, J, 12, (dt) => {
        saut = Math.max(saut, Math.hypot(an.x - px, an.z - pz));
        [px, pz] = [an.x, an.z];
        J.pos.z += v * dt;
      });
      expect(loin(an, J), `${v} m/s`).toBeGreaterThan(0.7);
      expect(loin(an, J), `${v} m/s`).toBeLessThan(9);
      expect(saut).toBeLessThan((SUIVRE.allure / 60) * 1.05);
    }
  });

  it('perdu, il revient derrière l’enfant ; jamais dans l’eau, ni pendant un vol', () => {
    const [an, J] = [creerCompagnon({}), joueur()];
    vivre(an, J, 1);
    J.pos.x = 60;
    suivre(an, 1 / 60, J, false);
    expect(loin(an, J)).toBeGreaterThan(50);
    suivre(an, 1 / 60, J, true);
    expect(loin(an, J)).toBeLessThan(3.5);
    vivre(an, J, 10, (dt) => { J.pos.x += 5 * dt; });
    expect(an.x).toBeLessThanOrEqual(100);
  });
});

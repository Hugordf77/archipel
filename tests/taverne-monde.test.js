// La taverne posée dans le monde ouvert (src/world/env/taverne.js) : terrain, murs et porte en coordonnées absolues.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { batirTaverne, BatiTaverne, LIEU } from '../src/world/env/taverne.js';
import { MAISON, PORTE, RUE, S, SOL } from '../src/essais/taverne/plan.js';
import { ILE_BY_ID } from '../src/world/islands/regions.js';
import { groundAt, setBati, setGroundProvider } from '../src/world/navigation.js';

const { batisse, ferme } = batirTaverne();
const M = new BatiTaverne(batisse);
const ile = ILE_BY_ID.get('grande-ile');
const pose = ile.poses.find((p) => p.t === 'taverne');
const COUR = pose.y;

describe('taverne dans le monde ouvert', () => {
  beforeAll(() => {
    setGroundProvider(() => COUR);
    setBati(M, 2);
  });
  afterAll(() => setBati(null, 2));

  it('la maison est posée au milieu de sa cour, un peu au-dessus du terrain', () => {
    expect(ile.x + pose.at[0]).toBe(LIEU.x - 2);
    expect(ile.z + pose.at[1]).toBe(LIEU.z + 6);
    expect(LIEU.y - COUR).toBeGreaterThan(0.02);
    expect(LIEU.y - COUR).toBeLessThan(0.1);
  });

  it('loin de la maison, elle ne répond jamais ; dans la cour, on marche sur le terrain', () => {
    for (const [x, z] of [[0, 0], [0, -718], [LIEU.x + 60, LIEU.z], [LIEU.x, LIEU.z + 60]]) {
      expect(M.sol(x, z, 22)).toBe(null);
      expect(M.mur(x, z, 0.3, 22)).toBe(null);
      const p = { x, z };
      M.pousser(p, 0.3, 22);
      expect(p).toEqual({ x, z });
    }
    expect(groundAt(LIEU.x + PORTE.x, LIEU.z + 15, COUR).y).toBe(COUR);
  });

  it('porte fermée, on bute ; enfoncée, on monte les marches et on entre', () => {
    const marcher = () => {
      const p = { x: LIEU.x + PORTE.x, y: COUR, z: LIEU.z + 12 };
      for (let i = 0; i < 400; i++) {
        p.z -= 0.05;
        M.pousser(p, 0.28, p.y);
        p.y = groundAt(p.x, p.z, p.y).y;
      }
      return p;
    };
    const dehors = marcher();
    expect(dehors.z - LIEU.z).toBeGreaterThan(S.z1);
    expect(dehors.y - LIEU.y).toBeCloseTo(SOL, 2);
    const [y0, y1] = [ferme.y0, ferme.y1];
    ferme.y0 = ferme.y1 = -60;
    const dedans = marcher();
    [ferme.y0, ferme.y1] = [y0, y1];
    expect(dedans.z - LIEU.z).toBeLessThan(S.z1 - 1.5);
    expect(dedans.y - LIEU.y).toBeCloseTo(SOL, 2);
  });

  it('pas d’herbe sous la maison, l’allée et les tables', () => {
    const nu = (x, z) => pose.nu.some(([dx, dz, l, p]) => Math.abs(x + 2 - dx) <= l / 2 && Math.abs(z - 6 - dz) <= p / 2);
    for (let x = S.xr; x <= S.x1; x += 0.5) for (let z = S.z0; z <= RUE; z += 0.5) expect(nu(x, z), `${x} ${z}`).toBe(true);
    for (let z = RUE; z < 34; z += 0.5) expect(nu(PORTE.x, z), `allée ${z}`).toBe(true);
    for (const t of MAISON.tables) expect(nu(t.x, t.z), `table ${t.x}`).toBe(true);
  });
});

// Château-cité en jeu : sols, escaliers, ponts et carte des murs (docs/chateau/CITE.md)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ESCALIERS, NIVEAUX, PONTS_CITE, PORTE, dansVille, solCite, surEscalier, versMonde } from '../src/world/cite/plan.js';
import { Batisse, lireMurs } from '../src/world/cite/murs.js';
import { addObstacles, addPlanchers, groundAt, obstacleAt, pushOut, removeObstacles, removePlanchers, setBati, setGroundProvider, setGroundRef } from '../src/world/navigation.js';
import { obstacles, plancher } from '../src/world/ponts/ponts.js';

const B = new Batisse();
const P = PONTS_CITE.map(plancher);
const O = PONTS_CITE.flatMap(obstacles);
beforeAll(() => {
  const b = zlib.gunzipSync(fs.readFileSync('public/modeles/cite/murs.bin'));
  B.murs = lireMurs(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  setBati(B);
  setGroundProvider(() => 70); // la vallée
  addPlanchers(P);
  addObstacles(O);
});
afterAll(() => {
  setBati(null);
  setGroundProvider(null);
  removePlanchers(P);
  removeObstacles(O);
});

// marche en ligne droite comme le joueur : le sol sous les pieds, sans mur ni marche de plus de 35 cm
function marcher(points, y) {
  for (let k = 1; k < points.length; k++) {
    const [[au, av], [bu, bv]] = [points[k - 1], points[k]];
    const n = Math.ceil(Math.hypot(bu - au, bv - av) / 0.2);
    for (let i = 1; i <= n; i++) {
      const [x, z] = versMonde(au + ((bu - au) * i) / n, av + ((bv - av) * i) / n);
      setGroundRef(y);
      if (obstacleAt(x, z, 0.3, null, y)) return `mur en ${(au + ((bu - au) * i) / n).toFixed(1)}, ${(av + ((bv - av) * i) / n).toFixed(1)}`;
      const g = groundAt(x, z, y).y;
      if (Math.abs(g - y) > 0.35) return `marche de ${(g - y).toFixed(1)} m en ${(au + ((bu - au) * i) / n).toFixed(1)}`;
      y = g;
    }
  }
  return y;
}

describe('château-cité', () => {
  it('on entre par le grand pont, et l’on passe dessous dans la vallée', () => {
    expect(marcher([[311, 12], [184, 10.7], [170, 10.7]], PORTE.y)).toBe(NIVEAUX[0]);
    const [x, z] = versMonde(248, 11.35);
    expect(groundAt(x, z, 70).y).toBe(70);
    expect(groundAt(x, z, 146.25).y).toBeCloseTo(146.25);
  });

  it('les deux escaliers mènent de la ville au palais, puis au donjon', () => {
    for (const [i, E] of ESCALIERS.entries()) {
      const chemin = [surEscalier(E, -1.5, 4.5), surEscalier(E, 38, 4.5), surEscalier(E, 38, -6)];
      expect(marcher(chemin, NIVEAUX[i]), E.nom).toBe(NIVEAUX[i + 1]);
    }
  });

  it('les murs arrêtent, repoussent dehors et portent qui atterrit dessus', () => {
    setGroundRef(146);
    const [x, z] = versMonde(170, 10.7);
    expect(obstacleAt(x, z, 0.3, null, 146)).toBeNull();
    const [mx, mz] = versMonde(-34, -100); // en pleine ville, puis vers le rempart du palais
    let bute = null;
    for (let d = 0; d < 30 && !bute; d += 0.1) bute = obstacleAt(mx, mz - d, 0.3, null, 146) ? d : null;
    expect(bute).not.toBeNull();
    const p = { x: mx, z: mz - bute };
    pushOut(p, 0.35, null, 146);
    expect(obstacleAt(p.x, p.z, 0.3, null, 146)).toBeNull();
    const [dx, dz] = versMonde(-34, -8);
    expect(groundAt(dx, dz, 400).y).toBeGreaterThan(260); // toit du donjon
    expect(solCite(-34, -8)).toBe(NIVEAUX[2]);
  });

  it('ni herbe ni fleurs dans l’enceinte', () => {
    expect(dansVille(...versMonde(0, -100))).toBe(true);
    expect(dansVille(...versMonde(250, 12))).toBe(false);
  });
});

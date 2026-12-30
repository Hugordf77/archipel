// Chênes des terres nouvelles (Atelier du monde) : semés par bosquets selon le biome, à partir de la couche
// d'édition seulement (mêmes places au rechargement). Module pur : une section de 512 m à la fois.
import { makeNoise, fbm } from '../../core/noise.js';
import { mulberry32 } from '../../core/random.js';
import { contexteMer, coteTerre, hauteurMer, hauteurMerPinceau, zoneMer } from '../islands/gen/mer.js';
import { SECTION, snowLine } from '../islands/gen/forme.js';
import { formeDe, repartir } from './silhouette.js';

const MAILLE = 32; // m entre deux places possibles
// part des places plantées au cœur d'un bosquet, par biome (déserts, laves : rien ou presque)
const PART = { prairie: 0.42, pins: 0.85, tropical: 0.5, glace: 0.3, champignons: 0.6, atoll: 0.25, volcan: 0.05, dunes: 0 };
const bosquets = makeNoise(0xc4e7e);

export function chenesDeSection(couche, i, j) {
  if (!couche.terres.size) return [];
  const c = contexteMer(couche);
  const out = [];
  for (let b = 0; b < SECTION / MAILLE; b++) {
    for (let a = 0; a < SECTION / MAILLE; a++) {
      const gx = i * SECTION + a * MAILLE;
      const gz = j * SECTION + b * MAILLE;
      const rng = mulberry32((Math.imul(gx / MAILLE, 0x9e3779b1) ^ Math.imul(gz / MAILLE, 0x85ebca6b) ^ 0x51ed) >>> 0);
      const x = gx + (0.15 + 0.7 * rng()) * MAILLE;
      const z = gz + (0.15 + 0.7 * rng()) * MAILLE;
      const tirage = rng();
      const rot = rng() * Math.PI * 2;
      const sc = 0.58 + rng() * 0.3;
      if (coteTerre(c, x, z) < 26) continue;
      const dense = fbm(bosquets, x / 210, z / 210, 2);
      if (dense < -0.05) continue;
      const biome = c.zones[zoneMer(c, x, z)].biome;
      if (tirage > (PART[biome] ?? 0.2) * Math.min(1, 0.25 + dense * 2)) continue;
      // jamais sur l'île d'à côté : ses arbres sont les siens
      if (hauteurMer(c, x, z).Li > -15) continue;
      const h = (dx, dz) => hauteurMerPinceau(c, x + dx, z + dz);
      const y = h(0, 0);
      if (y < 1.8 || y > Math.min(120, snowLine(z, biome))) continue;
      if (Math.hypot(h(4, 0) - h(-4, 0), h(0, 4) - h(0, -4)) / 8 > 0.42) continue;
      out.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, rot, sc, forme: formeDe(x, z) });
    }
  }
  return repartir(out);
}

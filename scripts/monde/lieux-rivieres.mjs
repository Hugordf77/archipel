// Lieux que l'eau doit contourner (0 libre à 1 interdit) et lacs voulus, pour rivieres.mjs. Mètres absolus, nord = −Z.
import fs from 'node:fs';
import { DEPART, VILLE, MOBILIER, GOLEM, RONDE_GOLEM, PORT } from '../../src/world/depart.js';
import { ARCHIPEL } from '../../src/world/archipel.js';
// place du château (src/world/env/chateau.js, qui charge Three.js : recopiée ici)
const CHATEAU = { x: -264, z: -1852 };

const lire = (f) => JSON.parse(fs.readFileSync(new URL(`../../src/world/${f}`, import.meta.url)));
const doux = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// [x, z, rayon interdit]
const RONDS = [[DEPART.x, DEPART.z, 60], [VILLE.x, VILLE.z, 90], [GOLEM.x, GOLEM.z, 40], [PORT.x, PORT.z, 60], [CHATEAU.x, CHATEAU.z, 150], [-20, -205, 60]];
for (const [x, z] of RONDE_GOLEM.points) RONDS.push([x, z, 45]);
for (const m of Object.values(MOBILIER)) if (m.x != null) RONDS.push([m.x, m.z, 25]);
for (const p of lire('poses.json').poses) RONDS.push([p.x, p.z, { BAT: 45, MON: 40, STR: 25, PLA: 40 }[p.modele.slice(0, 3)] ?? 18]);
for (const b of lire('bourgs.json').bourgs) RONDS.push([b.x, b.z, b.rayon + 35]);
for (const d of ARCHIPEL.islands) for (const p of d.poses || []) RONDS.push([d.x + p.x, d.z + p.z, (p.r || 12) + 30]);
for (const c of lire('chemins.json').calques) c.cases.forEach(([i, j], k) => k % 6 || RONDS.push([(i + 0.5) * c.taille, (j + 0.5) * c.taille, 14]));
const SENTIERS = lire('sentiers.json').sentiers.map((s) => s.pts);

const MAILLE = 64;
const cases = new Map();
const ranger = (x, z, r, f) => {
  for (let j = Math.floor((z - r) / MAILLE); j <= Math.floor((z + r) / MAILLE); j++) for (let i = Math.floor((x - r) / MAILLE); i <= Math.floor((x + r) / MAILLE); i++) {
    const k = `${i},${j}`;
    if (!cases.has(k)) cases.set(k, []);
    cases.get(k).push([x, z, r, f]);
  }
};
for (const [x, z, r] of RONDS) ranger(x, z, r * 1.5, 1);
// un sentier se traverse (gué), mais l'eau ne le suit pas
for (const P of SENTIERS) for (let k = 0; k < P.length; k += 6) ranger(P[k], P[k + 1], 22, 0.03);
// « aube » descend le même vallon que la rivière centrale : elle le croise une fois, puis reste à l'ouest
for (const P of SENTIERS) for (let k = 0; k < P.length; k += 3) if (P[k] > 392 && P[k] < 425 && P[k + 1] > -498 && P[k + 1] < -335) ranger(P[k], P[k + 1], 30, 0.9);

export function gene(x, z) {
  let g = 0;
  for (const [a, b, r, f] of cases.get(`${Math.floor(x / MAILLE)},${Math.floor(z / MAILLE)}`) || []) {
    const d = Math.hypot(x - a, z - b);
    if (d < r) g = Math.max(g, f * (1 - doux(r * 0.6, r, d)));
  }
  return g;
}

// lacs dans de vrais creux du relief, sur le trajet de l'eau
export const LACS = [
  { x: -2389, z: -185, r: 62, a: 1.5, rot: 0.3, p: 7 }, // sur le plateau des Cascades sacrées, au-dessus des chutes
  { x: -460, z: -2777, r: 105, a: 1.7, rot: 0.5, p: 11 },
  { x: -1162, z: -2099, r: 88, a: 1.5, rot: 2.2, p: 9 },
  { x: 594, z: -2725, r: 70, a: 1.6, rot: 1.1, p: 8 },
  { x: 795, z: -2265, r: 62, a: 1.4, rot: 2.6, p: 7 },
  { x: 1322, z: -1892, r: 66, a: 1.5, rot: 0.9, p: 8 },
  { x: -2863, z: -841, r: 90, a: 1.4, rot: 1.8, p: 10 },
  { x: 1023, z: 747, r: 50, a: 1.5, rot: 0.2, p: 6 },
  { x: -297, z: -1221, r: 52, a: 1.6, rot: 0.6, p: 5 },
];

// pluie : trois fois plus sur les hauteurs (torrents) ; aucune sur le volcan, terre brûlée
const VOLCAN = ARCHIPEL.islands.filter((d) => d.forme.sec);
export const pluie = (x, z, h) => (VOLCAN.some((d) => Math.hypot(x - d.x, z - d.z) < d.r) ? 0.02 : 1 + Math.min(2.5, Math.max(0, h - 30) / 70));

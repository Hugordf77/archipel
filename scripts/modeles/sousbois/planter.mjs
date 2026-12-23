// Couvert et places des plantes du sous-bois (src/world/sapins/sousbois.gen.js), déduits des sapins (places.js) : carré
// d'essai de 40 × 40 m au pied de la cascade. Chaque plante suit sa règle : mousse et racines au pied des troncs, fougères en
// groupes dans les trouées, myrtilliers en lisière, cônes sous les branches ; rien dans l'eau ni sur un sentier.
// Usage : node_modules/.bin/vite-node scripts/modeles/sousbois/planter.mjs   (déterministe)
import fs from 'node:fs';
import { makeNoise, fbm } from '../../../src/core/noise.js';
import { mulberry32 } from '../../../src/core/random.js';
import { COUCHE } from '../../../src/world/edition/terrain.js';
import { eauSous } from '../../../src/world/edition/eaux.js';
import { sentierPres } from '../../../src/world/chemins/sentiers.js';
import { PLACES } from '../../../src/world/sapins/places.js';

const CARRE = { x: 45, z: 255, cote: 40 };
const PAS = 0.5;
const bruit = makeNoise(0x3b07);
const alea = mulberry32(20261223);
const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const entre = (a, b) => a + (b - a) * alea();
const D = CARRE.cote / 2;
const arbres = PLACES.filter((p) => Math.abs(p[0] - CARRE.x) < D + 14 && Math.abs(p[1] - CARRE.z) < D + 14);
const libre = (x, z, r = 0.5) => !eauSous(COUCHE.eaux, x, z, r) && !(sentierPres(x, z)?.d < 2.2 + r);

// couvert : chaque sapin en étend un disque à sa taille ; le bord ondule sur 6 à 12 m
function valeur(x, z) {
  let s = 0;
  for (const [ax, az, , sc] of arbres) s += lisse(4 + 8 * sc, 0.5 + 2.5 * sc, Math.hypot(x - ax, z - az));
  const onde = fbm(bruit, x / 9, z / 9, 3) * 0.5 + bruit(x / 2.3, z / 2.3) * 0.12;
  // bord du carré d'essai, arrondi et mangé par le même bruit
  const b = D - Math.hypot(Math.max(0, Math.abs(x - CARRE.x) - D + 8), Math.max(0, Math.abs(z - CARRE.z) - D + 8)) - (D - 8);
  return lisse(0.12, 0.85, s * 0.9 + onde * 0.6) * lisse(0, 7, b + onde * 6) * (libre(x, z, 1.2) ? 1 : 0);
}
const W = CARRE.cote / PAS + 5;
const x0 = CARRE.x - ((W - 1) / 2) * PAS;
const z0 = CARRE.z - ((W - 1) / 2) * PAS;
const grille = new Uint8Array(W * W);
for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) if (i && j && i < W - 1 && j < W - 1) grille[j * W + i] = Math.round(255 * valeur(x0 + i * PAS, z0 + j * PAS));

const plantes = {};
const pris = []; // [x, z, rayon] : ce qui ne se recouvre pas
const tronc = (x, z) => arbres.reduce((d, a) => Math.min(d, Math.hypot(x - a[0], z - a[1]) - 0.42 * a[3]), 99);
const gene = (x, z, r) => pris.some((p) => Math.hypot(p[0] - x, p[1] - z) < p[2] + r);
function mettre(nom, x, z, cap, sc, r = 0) {
  if (!libre(x, z)) return false;
  (plantes[nom] ||= []).push([Math.round(x * 100) / 100, Math.round(z * 100) / 100, Math.round((((cap % 6.283) + 6.283) % 6.283) * 100) / 100, Math.round(sc * 100) / 100]);
  if (r) pris.push([x, z, r]);
  return true;
}
const auHasard = () => [CARRE.x + entre(-D, D), CARRE.z + entre(-D, D)];
const semer = (n, essais, f) => { for (let k = 0, e = 0; k < n && e < essais; e++) if (f(...auHasard())) k++; };

// racines : elles partent du tronc ; mousse au pied, surtout au nord (z négatif), et le long des racines
for (const [ax, az, , sc] of arbres) {
  if (valeur(ax, az) < 0.35) continue;
  const n = sc > 0.6 ? 3 + Math.floor(alea() * 2.4) : sc > 0.38 ? 2 : 0;
  const a0 = entre(0, 6.283);
  for (let k = 0; k < n; k++) {
    const a = a0 + (k * 6.283) / n + entre(-0.45, 0.45);
    const i = sc > 0.6 ? 1 + Math.floor(alea() * 3) : 0;
    const e = entre(0.8, 1.12) * (sc > 0.6 ? 0.75 + 0.35 * sc : 0.8);
    mettre(`racine${i}`, ax + Math.cos(a) * 0.36 * sc, az + Math.sin(a) * 0.36 * sc, -a, e);
  }
  for (let k = 0, m = Math.round(3 + 11 * sc); k < m; k++) {
    const a = -Math.PI / 2 + entre(-1.9, 1.9);
    const d = 0.42 * sc + entre(0.12, 1.5 + sc);
    const x = ax + Math.cos(a) * d;
    const z = az + Math.sin(a) * d;
    const i = Math.floor(alea() * 5);
    const r = [0.12, 0.2, 0.3, 0.35, 0.5][i];
    if (!gene(x, z, r * 0.7)) mettre(`mousse${i}`, x, z, entre(0, 6.283), entre(0.75, 1.3), r * 0.7);
  }
}
// nappes de mousse dans les creux humides
semer(230, 8000, (x, z) => {
  if (valeur(x, z) < 0.45 || bruit(x / 5, z / 5) < -0.08 || tronc(x, z) < 0.3) return false;
  const i = 1 + Math.floor(alea() * 4);
  const r = [0.12, 0.2, 0.3, 0.35, 0.5][i];
  return !gene(x, z, r * 0.6) && mettre(`mousse${i}`, x, z, entre(0, 6.283), entre(0.8, 1.45), r * 0.6);
});
// fougères : groupes de 3 à 7, là où la lumière entre un peu
semer(38, 4000, (cx, cz) => {
  const v = valeur(cx, cz);
  if (v < 0.3 || tronc(cx, cz) < 1 || gene(cx, cz, 1.6)) return false;
  const fanee = alea() < 0.25;
  for (let k = 0, n = 3 + Math.floor(alea() * 5); k < n; k++) {
    const a = k * 2.4 + entre(-0.5, 0.5);
    const d = k ? 0.45 + 0.42 * Math.sqrt(k) * entre(0.8, 1.3) : 0;
    const x = cx + Math.cos(a) * d;
    const z = cz + Math.sin(a) * d;
    if (tronc(x, z) < 0.6) continue;
    const i = fanee && k % 2 ? 3 : k === 0 ? 2 : alea() < 0.55 ? 1 : 0;
    mettre(`fougere${i}`, x, z, entre(0, 6.283), entre(0.8, 1.2), 0.22);
  }
  return true;
});
// myrtilliers : tapis en lisière et dans les trouées
semer(30, 3000, (cx, cz) => {
  const v = valeur(cx, cz);
  if (v < 0.12 || (v > 0.8 && bruit(cx / 4 + 9, cz / 4) < 0.1) || tronc(cx, cz) < 0.9 || gene(cx, cz, 0.9)) return false;
  for (let k = 0, n = 4 + Math.floor(alea() * 6); k < n; k++) {
    const a = k * 2.4 + entre(-0.6, 0.6);
    const d = 0.38 * Math.sqrt(k) * entre(0.85, 1.35);
    const x = cx + Math.cos(a) * d;
    const z = cz + Math.sin(a) * d;
    if (tronc(x, z) > 0.4) mettre(`myrtille${k < 2 ? 2 : Math.floor(alea() * 3)}`, x, z, entre(0, 6.283), entre(0.8, 1.2), 0.16);
  }
  return true;
});
for (const [nom, n, dmin, dmax] of [['cepe', 9, 0.8, 4], ['girolle', 12, 0.5, 3.5], ['amanite', 8, 0.6, 3]]) semer(n, 900, (x, z) => {
  const t = tronc(x, z);
  return valeur(x, z) > 0.35 && t > dmin && t < dmax && !gene(x, z, 0.18) && mettre(nom, x, z, entre(0, 6.283), entre(0.8, 1.15), 0.18);
});
// entre les groupes : jeunes fougères et brins de myrtillier isolés, pour que rien ne reste nu
semer(150, 6000, (x, z) => {
  if (valeur(x, z) < 0.35 || tronc(x, z) < 0.5 || gene(x, z, 0.4)) return false;
  const f = alea() < 0.4;
  return mettre(f ? `fougere${alea() < 0.3 ? 3 : 0}` : `myrtille${Math.floor(alea() * 2)}`, x, z, entre(0, 6.283), f ? entre(0.45, 0.75) : entre(0.6, 1), 0.3);
});
const cones = ['cone_ferme', 'cone_ouvert', 'cone_ouvert', 'cone_ronge'];
semer(280, 8000, (x, z) => valeur(x, z) > 0.4 && tronc(x, z) > 0.25 && tronc(x, z) < 4 && !gene(x, z, 0.04) && mettre(cones[Math.floor(alea() * 4)], x, z, entre(0, 6.283), entre(0.8, 1.15)));
semer(230, 8000, (x, z) => {
  const i = [0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 4][Math.floor(alea() * 11)];
  return valeur(x, z) > 0.32 && tronc(x, z) > 0.5 && !gene(x, z, 0.1) && mettre(`branche${i}`, x, z, entre(0, 6.283), entre(0.8, 1.2));
});

const noms = Object.keys(plantes).sort();
fs.writeFileSync('src/world/sapins/sousbois.gen.js', `// Généré par scripts/modeles/sousbois/planter.mjs : ne pas modifier à la main.
// COUVERT : grille du couvert (0 à 255), un point tous les \`pas\` mètres ; PLANTES : pièce de sousbois.glb → [x, z, cap, échelle]
export const COUVERT = { x0: ${x0}, z0: ${z0}, pas: ${PAS}, w: ${W}, h: ${W}, data: '${Buffer.from(grille).toString('base64')}' };
export const PLANTES = {\n${noms.map((n) => `  ${n}: ${JSON.stringify(plantes[n])},`).join('\n')}\n};\n`);
console.log(noms.reduce((s, n) => s + plantes[n].length, 0), 'pièces', Object.fromEntries(noms.map((n) => [n, plantes[n].length])));
for (let j = 0; j < W; j += 4) console.log([...grille.slice(j * W, j * W + W)].filter((_, i) => i % 2 === 0).map((v) => ' .:-=+*#%@'[Math.min(9, Math.floor(v / 25.6))]).join(''));

// Forêts, bosquets, fourrés et blocs de roche tout autour de la Grande Chaîne (23/12/2026, « rendre la zone en terrain
// extrêmement riche »). Écrit src/world/massif/places.js, d'après le relief posé par poser-massif.mjs : le relancer après lui.
//   sapins : grandes forêts des pentes, clairsemées vers le haut, petits sapins accrochés aux vires ;
//   chênes : bosquets de la plaine ; buissons : lisières, bords d'eau, pied des blocs ;
//   blocs  : éboulis sous les parois, chaos au pied des chutes, rochers des rives et des prés.
// Usage : node_modules/.bin/vite-node scripts/monde/planter-massif.mjs   (déterministe)
import fs from 'node:fs';
import { makeNoise, fbm } from '../../src/core/noise.js';
import { mulberry32 } from '../../src/core/random.js';
import { COUCHE } from '../../src/world/edition/terrain.js';
import { eauSous, solEaux } from '../../src/world/edition/eaux.js';
import { contexteMer, hauteurMer, hauteurMerPinceau } from '../../src/world/islands/gen/mer.js';
import { SECTION, snowLine } from '../../src/world/islands/gen/forme.js';
import { sentierPres, SENTIERS } from '../../src/world/chemins/sentiers.js';
import { chenesDeSection } from '../../src/world/chenes/neufs.js';
import { formeDe } from '../../src/world/chenes/silhouette.js';
import { PLACES as BOIS } from '../../src/world/sapins/places.js';
import { PLACES as CHENES, CLAIRIERE } from '../../src/world/chenes/places.js';
import { CONTOUR, CHUTE_NORD, CHUTE_SUD, dansPolygone } from './massif.mjs';

const BOITE = [-1010, 128, 1010, 1100];
const PAS = 4;
const W = (BOITE[2] - BOITE[0]) / PAS + 1;
const HT = (BOITE[3] - BOITE[1]) / PAS + 1;
const c = contexteMer(COUCHE);
const H = new Float32Array(W * HT);
for (let k = 0; k < H.length; k++) {
  const [x, z] = [BOITE[0] + (k % W) * PAS, BOITE[1] + Math.floor(k / W) * PAS];
  H[k] = hauteurMer(c, x, z).part < 0.999 ? -99 : solEaux(COUCHE.eaux, x, z, hauteurMerPinceau(c, x, z));
}
const lu = (i, j) => H[Math.max(0, Math.min(HT - 1, j)) * W + Math.max(0, Math.min(W - 1, i))];
const sol = (x, z) => {
  const [fi, fj] = [(x - BOITE[0]) / PAS, (z - BOITE[1]) / PAS];
  const [i, j] = [Math.floor(fi), Math.floor(fj)];
  const [u, v] = [fi - i, fj - j];
  return (lu(i, j) * (1 - u) + lu(i + 1, j) * u) * (1 - v) + (lu(i, j + 1) * (1 - u) + lu(i + 1, j + 1) * u) * v;
};
const pente = (x, z) => Math.hypot(sol(x + 3, z) - sol(x - 3, z), sol(x, z + 3) - sol(x, z - 3)) / 6;
// plus haute terre à moins de 34 m : une paroi au-dessus, d'où tombent les blocs
const dessus = (x, z) => {
  let m = 0;
  for (let k = 0; k < 12; k++) m = Math.max(m, sol(x + 34 * Math.cos(k * 0.5236), z + 34 * Math.sin(k * 0.5236)));
  return m - sol(x, z);
};

const n1 = makeNoise(0x3f0e);
const n2 = makeNoise(0x77b1);
const alea = mulberry32(20261223);
// places prises, rangées par cases de 12 m : [x, z, rayon]
const prises = new Map();
const cle = (i, j) => `${i},${j}`;
const prendre = (x, z, r) => {
  const k = cle(Math.floor(x / 12), Math.floor(z / 12));
  if (!prises.has(k)) prises.set(k, []);
  prises.get(k).push([x, z, r]);
};
const libre = (x, z, r) => {
  const [i, j] = [Math.floor(x / 12), Math.floor(z / 12)];
  for (let a = i - 2; a <= i + 2; a++) for (let b = j - 2; b <= j + 2; b++) for (const p of prises.get(cle(a, b)) || []) if (Math.hypot(p[0] - x, p[1] - z) < p[2] + r) return false;
  return true;
};
for (const [x, z, , sc] of BOIS) prendre(x, z, 2.4 + 2.6 * sc);
for (const [x, z] of [...CHENES, ...CLAIRIERE]) prendre(x, z, 7);
for (let j = -1; j <= 2; j++) for (let i = -3; i <= 2; i++) for (const a of chenesDeSection(COUCHE, i, j)) prendre(a.x, a.z, 7);
// belvédères et pied des chutes : la vue reste ouverte
const VUES = SENTIERS.flatMap((s) => (s.belvederes || []).map((b) => [b.x, b.z, 26]));
VUES.push([300, 770, 60], [320, 745, 60], [90, 330, 34], [92, 300, 26]);
const ouvert = (x, z) => VUES.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);

const auHasard = () => [BOITE[0] + 8 + alea() * (BOITE[2] - BOITE[0] - 16), BOITE[1] + 8 + alea() * (BOITE[3] - BOITE[1] - 16)];
const d1 = (v) => Math.round(v * 10) / 10;
const d2 = (v) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- blocs, d'abord : les arbres se rangent autour
const blocs = [];
const bloc = (x, z, t) => {
  if (sol(x, z) < 0.4 || sentierPres(x, z)?.d < 2.4 + t * 0.7 || !libre(x, z, t * 0.42) || eauSous(COUCHE.eaux, x, z, t > 1.6 ? 1 : 0)) return false;
  blocs.push([d1(x), d1(z), d2(alea() * 6.28), d2(t), d2(0.72 + alea() * 0.5), alea() < 0.45 ? 1 : 0]);
  prendre(x, z, t * 0.42);
  return true;
};
const taille = () => 0.9 + 6.2 * alea() ** 3.4;
// un gros bloc et ses éclats
const amas = (x, z, t) => {
  if (!bloc(x, z, t)) return;
  const n = Math.floor(alea() * 2.2 * t);
  for (let k = 0; k < n; k++) {
    const a = alea() * 6.28;
    const r = t * (0.7 + alea() * 1.1);
    bloc(x + r * Math.cos(a), z + r * Math.sin(a), t * (0.16 + 0.3 * alea()));
  }
};
for (const [L, n] of [[CHUTE_NORD, 60], [CHUTE_SUD, 50]]) {
  const [px, pz] = L.at(-1);
  for (let k = 0; k < n; k++) {
    const a = alea() * 6.28;
    const r = 10 + 34 * alea();
    const [x, z] = [px + r * Math.cos(a), pz + r * Math.sin(a)];
    if (pente(x, z) < 1.1) bloc(x, z, 1.2 + 4.6 * alea() ** 2);
  }
}
for (let k = 0; k < 15000 && blocs.length < 1500; k++) {
  const [x, z] = auHasard();
  const y = sol(x, z);
  const bord = dansPolygone(CONTOUR, x, z);
  if (y < 0.6 || y > 260 || bord < -300) continue;
  const p = pente(x, z);
  if (p > 0.85) continue;
  const eboulis = dessus(x, z) > 24 ? 0.85 : 0;
  const rive = eauSous(COUCHE.eaux, x, z, 9) ? 0.6 : 0;
  const pre = fbm(n2, x / 60, z / 60, 2) > 0.24 ? 0.4 : 0.025;
  if (alea() > Math.max(eboulis, rive, pre)) continue;
  amas(x, z, taille());
}

// ---------------------------------------------------------------- sapins
const sapins = [];
const foret = (x, z, y) => fbm(n1, x / 150, z / 150, 3) + 0.3 * (y > 14 && y < 150 ? 1 : y >= 150 ? 1 - (y - 150) / 60 : y / 14 - 0.6);
for (let k = 0; k < 160000 && sapins.length < 3600; k++) {
  const [x, z] = auHasard();
  const y = sol(x, z);
  const [h, r2, rot] = [alea(), alea(), alea()];
  if (y < 3 || y > snowLine(z) + 8 || dansPolygone(CONTOUR, x, z) < -290) continue;
  const f = foret(x, z, y);
  if (f < 0.2) continue;
  const p = pente(x, z);
  if (p > 0.95) continue;
  const coeur = Math.min(1, (f - 0.2) / 0.16);
  const petit = h < 0.16 + 0.5 * (1 - coeur) || p > 0.68;
  // plus haut, l'arbre reste plus petit
  const sc = (petit ? 0.26 + 0.26 * r2 : 0.64 + 0.4 * r2) * (1 - 0.35 * Math.max(0, (y - 90) / 120));
  if (ouvert(x, z) || !libre(x, z, 1.2 + 1.9 * sc) || eauSous(COUCHE.eaux, x, z, 7 + sc * 3) || sentierPres(x, z)?.d < 5.5 + sc * 1.5) continue;
  sapins.push([d1(x), d1(z), d2(rot * 6.28), d2(sc)]);
  prendre(x, z, 1.2 + 1.9 * sc);
}

// ---------------------------------------------------------------- chênes : bosquets de la plaine
const chenes = [];
let bosquet = 1;
const autres = [...CHENES, ...CLAIRIERE];
for (let k = 0; k < 4000 && chenes.length < 260; k++) {
  const [cx, cz] = auHasard();
  const y = sol(cx, cz);
  if (y < 3 || y > 48 || dansPolygone(CONTOUR, cx, cz) < -300 || foret(cx, cz, y) > 0.12) continue;
  // de vrais prés entre deux bosquets : 22 m au moins, comme dans le reste de la plaine (tests/chenes.test.js)
  if (autres.some((a) => Math.hypot(a[0] - cx, a[1] - cz) < 54)) continue;
  const groupe = [];
  const n = 4 + Math.floor(alea() * 8);
  for (let q = 0; q < n; q++) {
    const a = alea() * 6.28;
    const r = 6 + 24 * Math.sqrt(alea());
    const [x, z] = [cx + r * Math.cos(a), cz + r * Math.sin(a)];
    const sc = 0.55 + 0.32 * alea();
    if (sol(x, z) < 2.6 || pente(x, z) > 0.42 || ouvert(x, z) || !libre(x, z, 6.6) || eauSous(COUCHE.eaux, x, z, 6) || sentierPres(x, z)?.d < 6) continue;
    if (groupe.some((a) => Math.hypot(a[0] - x, a[1] - z) < 6)) continue;
    groupe.push([d1(x), d1(z), d2(alea() * 6.28), d2(sc), formeDe(d1(x), d1(z)), 1000 + bosquet]);
  }
  if (groupe.length < 3) continue;
  bosquet++;
  for (const a of groupe) prendre(a[0], a[1], 4.6);
  chenes.push(...groupe);
  autres.push(...groupe);
}

// ---------------------------------------------------------------- buissons : au pied des arbres, des blocs et de l'eau
const buissons = [];
const pieds = [...chenes.map((a) => [a[0], a[1], 3]), ...blocs.filter((b) => b[3] > 2).map((b) => [b[0], b[1], b[3] * 0.6]), ...sapins.filter((_, k) => k % 5 === 0).map((a) => [a[0], a[1], 3])];
for (let k = 0; k < 6000 && buissons.length < 800; k++) {
  const [px, pz, r0] = pieds[Math.floor(alea() * pieds.length)];
  const a = alea() * 6.28;
  const r = r0 + 2.4 * alea();
  const [x, z] = [px + r * Math.cos(a), pz + r * Math.sin(a)];
  if (sol(x, z) < 2.4 || sol(x, z) > 150 || pente(x, z) > 0.6 || eauSous(COUCHE.eaux, x, z, 2) || sentierPres(x, z)?.d < 3 || !libre(x, z, 0.3) && alea() < 0.5) continue;
  if (buissons.some((b) => Math.hypot(b[0] - x, b[1] - z) < 1.8)) continue;
  buissons.push([d1(x), d1(z), d2(alea() * 6.28), d2(0.6 + 0.7 * alea()), Math.floor(alea() * 3)]);
}

const liste = (nom, note, l) => `// ${note}\nexport const ${nom} = [\n${l.sort((a, b) => a[1] - b[1] || a[0] - b[0]).map((p) => `  [${p.join(', ')}],`).join('\n')}\n];\n`;
fs.writeFileSync('src/world/massif/places.js', `// Généré par scripts/monde/planter-massif.mjs : ne pas modifier à la main.\n${liste('SAPINS_MASSIF', '[x, z, cap, échelle] (1 : 18 m de haut)', sapins)}${liste('CHENES_MASSIF', '[x, z, cap, échelle, silhouette, bosquet] (1 : 12 m de haut)', chenes)}${liste('BUISSONS_MASSIF', '[x, z, cap, échelle, silhouette] (1 : 1,6 m de haut)', buissons)}${liste('BLOCS', '[x, z, cap, taille (m), hauteur relative, moussu]', blocs)}`);
console.log(sapins.length, 'sapins ;', chenes.length, 'chênes ;', buissons.length, 'buissons ;', blocs.length, 'blocs, dont', blocs.filter((b) => b[3] > 3).length, 'de plus de 3 m');
if (process.env.CARTE) fs.writeFileSync(process.env.CARTE, JSON.stringify({ sapins, chenes, buissons, blocs }));

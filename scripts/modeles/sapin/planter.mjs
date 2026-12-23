// Places des sapins (src/world/sapins/places.js) : bosquet d'essai au pied de la Grande Chaîne, de part et d'autre de la
// cascade (riv-24), en face de la Côte aux villages. Deux massifs serrés, plus hauts au bord de la trouée, bords irréguliers
// et jeunes sapins en lisière ; l'eau, les sentiers, les chênes et les pentes raides restent libres.
// Usage : node_modules/.bin/vite-node scripts/modeles/sapin/planter.mjs   (déterministe)
import fs from 'node:fs';
import { makeNoise, fbm } from '../../../src/core/noise.js';
import { mulberry32 } from '../../../src/core/random.js';
import { COUCHE } from '../../../src/world/edition/terrain.js';
import { eauSous, solEaux } from '../../../src/world/edition/eaux.js';
import { contexteMer, hauteurMerPinceau } from '../../../src/world/islands/gen/mer.js';
import { SECTION } from '../../../src/world/islands/gen/forme.js';
import { sentierPres } from '../../../src/world/chemins/sentiers.js';
import { chenesDeSection } from '../../../src/world/chenes/neufs.js';

// massifs : ellipses [x, z, rx, rz] ; cascade : [x, z] de son pied, la trouée part de là
const MASSIFS = [[18, 226, 52, 44], [186, 214, 74, 46], [-62, 212, 44, 34]];
const CASCADE = [96, 262];
const bruit = makeNoise(0x5a91);
const alea = mulberry32(20261222);
const c = contexteMer(COUCHE);
const sol = (x, z) => solEaux(COUCHE.eaux, x, z, hauteurMerPinceau(c, x, z));
const pente = (x, z) => Math.hypot(sol(x + 2, z) - sol(x - 2, z), sol(x, z + 2) - sol(x, z - 2)) / 4;
const chenes = [];
for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) chenes.push(...chenesDeSection(COUCHE, i, j));

const places = [];
const refus = {};
const non = (r) => (refus[r] = (refus[r] || 0) + 1);
for (let essai = 0; essai < 9000; essai++) {
  const m = MASSIFS[Math.floor(alea() * MASSIFS.length)];
  const t = alea() * Math.PI * 2;
  const k = Math.sqrt(alea()) * 1.25;
  const x = Math.round((m[0] + Math.cos(t) * k * m[2]) * 10) / 10;
  const z = Math.round((m[1] + Math.sin(t) * k * m[3]) * 10) / 10;
  const bord = k + fbm(bruit, x / 26, z / 26, 2) * 0.55; // 0 au cœur, 1 en lisière
  const h = alea();
  const r2 = alea();
  const rot = Math.round(alea() * 628) / 100;
  if (bord > 1) { non('lisière'); continue; }
  const jeune = bord > 0.72 ? h < 0.6 : h < 0.16;
  // les plus grands encadrent la chute
  const pres = Math.max(0, 1 - Math.hypot(x - CASCADE[0], z - CASCADE[1]) / 70);
  const sc = Math.round((jeune ? 0.26 + r2 * 0.26 : 0.68 + r2 * 0.3 + pres * 0.14) * 100) / 100;
  if (places.some((p) => Math.hypot(p[0] - x, p[1] - z) < 2.2 + 2.6 * (sc + p[3]))) { non('voisin'); continue; }
  if (eauSous(COUCHE.eaux, x, z, 7 + sc * 3)) { non('eau'); continue; }
  if (sentierPres(x, z)?.d < 5.5 + sc * 1.5) { non('sentier'); continue; }
  if (chenes.some((a) => Math.hypot(a.x - x, a.z - z) < 10)) { non('chêne'); continue; }
  if (sol(x, z) < 2.6 || pente(x, z) > 0.62) { non('pente'); continue; }
  places.push([x, z, rot, sc]);
}
places.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
fs.mkdirSync('src/world/sapins', { recursive: true });
fs.writeFileSync('src/world/sapins/places.js', `// Généré par scripts/modeles/sapin/planter.mjs : ne pas modifier à la main. [x, z, cap, échelle] (1 : 18 m de haut)\nexport const PLACES = [\n${places.map((p) => `  [${p.join(', ')}],`).join('\n')}\n];\n`);
console.log(places.length, 'sapins, dont', places.filter((p) => p[3] < 0.55).length, 'jeunes ; refus', refus, 'section', SECTION);
console.log('sol', places.slice(0, 5).map(([x, z]) => [x, z, Math.round(sol(x, z) * 10) / 10]));

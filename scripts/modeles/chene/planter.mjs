// Places des chênes et des buissons (src/world/chenes/places.js) autour du départ, dans l'herbe, hors de la ville, des
// maisons, des chemins, de l'eau, des pentes et des rochers. Depuis le 23/12/2026 : des bosquets serrés, de grands prés vides
// entre eux et quelques vieux arbres isolés, au lieu d'un arbre tous les 33 m ; buissons au pied des arbres et en fourrés.
// La ceinture du golem et les chênes à moins de GARDE m du départ sont relus tels quels (CEINTURE=1 : ceinture refaite).
// Usage : node_modules/.bin/vite-node scripts/modeles/chene/planter.mjs   (déterministe ; le relancer sur sa propre sortie
// ne change rien ; à refaire après un changement du relief ou des poses)
import fs from 'node:fs';
import { ILE_BY_ID } from '../../../src/world/islands/regions.js';
import { buildPlan } from '../../../src/world/islands/gen/plan.js';
import { Surface } from '../../../src/world/islands/gen/surface.js';
import { Z } from '../../../src/world/islands/gen/zones.js';
import { KINDS, KIND_RADIUS, STRIDE, SANS_MODELE } from '../../../src/world/islands/gen/kinds.js';
import { DEPART, VILLE, MOBILIER, GOLEM, RONDE_GOLEM } from '../../../src/world/depart.js';
import { Ronde } from '../../../src/entities/golem/marche.js';
import { COUCHE } from '../../../src/world/edition/terrain.js';
import { eauSous } from '../../../src/world/edition/eaux.js';
import { sentierPres } from '../../../src/world/chemins/sentiers.js';
import { SAPINS } from '../../../src/world/arbres.js';
import { formeDe } from '../../../src/world/chenes/silhouette.js';
import * as AVANT from '../../../src/world/chenes/places.js';

const RAYON = 420; // m autour du départ
const GARDE = 130; // m : autour du départ, les arbres restent où l'utilisateur les connaît
const BOSQUETS = 36;
const ENTRE = 42; // m entre les lisières de deux bosquets, au moins : les prés restent ouverts
const ISOLES = 44;
const TAILLE = [0.6, 0.84]; // 7 à 10 m de haut
// clairière du golem : ceinture serrée autour de sa ronde, en rangées à RANGEES m de son axe, un tronc tous les PAS m en
// quinconce ; mêmes tailles, les houppiers se touchent et l'endroit paraît isolé
const RANGEES = [20, 29, 38, 47];
const PAS = 9.5;
const HERBE = new Set([Z.PRAIRIE, Z.FLEURS, Z.VERGER, Z.FORET, Z.LISIERE, Z.CLAIRIERE, Z.MAQUIS, Z.ALPAGE]);
const lire = (f) => JSON.parse(fs.readFileSync(new URL(`../../../src/world/${f}`, import.meta.url)));

let g = 20261214;
const alea = () => {
  g = (g + 0x6d2b79f5) | 0;
  let t = Math.imul(g ^ (g >>> 15), 1 | g);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const ile = ILE_BY_ID.get('grande-ile');
const P = buildPlan(ile);
const S = new Surface(P);

// ce qui tient les arbres à l'écart : [x, z, rayon]
const gene = [[DEPART.x, DEPART.z, 15], [DEPART.x, DEPART.z + 26, 12], [GOLEM.x, GOLEM.z, 13], [VILLE.x, VILLE.z, 26]];
for (const m of Object.values(MOBILIER)) if (m.x != null) gene.push([m.x, m.z, 7]);
for (const [x, z] of MOBILIER.lanternes) gene.push([x, z, 6]);
// ronde du golem : ses bras passent à 9 m de son axe
const ronde = new Ronde(RONDE_GOLEM.points);
for (let s = 0; s < ronde.longueur; s += 3) gene.push([ronde.en(s).x, ronde.en(s).z, 16]);
// ce qui ne gêne que les chênes : la place du golem à l'arrivée, la vue sur la ville depuis le départ
// et de larges marges autour des maisons (la ceinture du golem s'en approche plus)
const geneChenes = [[GOLEM.x, GOLEM.z, 22], [VILLE.x, VILLE.z, 46]];
for (let z = DEPART.z; z > VILLE.z; z -= 8) geneChenes.push([(DEPART.x + VILLE.x) / 2, z, 15]);
const LARGE = { BAT: 24, STR: 9, MON: 14, ANI: 5, PNJ: 6, PER: 6 };
for (const p of lire('poses.json').poses) if (!p.modele.startsWith('ARB-')) {
  const r = LARGE[p.modele.slice(0, 3)] ?? 4;
  gene.push([p.x, p.z, r > 12 ? 15 : r]);
  if (r > 12) geneChenes.push([p.x, p.z, r]);
}
for (const b of lire('bourgs.json').bourgs) geneChenes.push([b.x, b.z, b.rayon + 12]);
for (const p of ile.poses || []) gene.push([ile.x + p.x, ile.z + p.z, (p.r || 12) + 10]);
for (const c of lire('chemins.json').calques) for (const [i, j] of c.cases) gene.push([(i + 0.5) * c.taille, (j + 0.5) * c.taille, 5]);
for (let k = 0; k < P.items.length; k += STRIDE) {
  const nom = KINDS[P.items[k]];
  const x = ile.x + P.items[k + 1];
  const z = ile.z + P.items[k + 3];
  if (!(nom in SANS_MODELE) && KIND_RADIUS[nom] && Math.hypot(x - DEPART.x, z - DEPART.z) < RAYON + 10) gene.push([x, z, KIND_RADIUS[nom] + 2]);
}

const refus = {};
const non = (r) => ((refus[r] = (refus[r] || 0) + 1), false);
function convient(x, z, marge = 0) {
  if (eauSous(COUCHE.eaux, x, z, 5 + marge)) return non('eau posée');
  if (sentierPres(x, z)?.d < 6 + marge) return non('sentier');
  if (gene.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r)) return non('gêne');
  const lx = x - ile.x;
  const lz = z - ile.z;
  const k = Math.round((lz + P.ext) / P.s) * P.n + Math.round((lx + P.ext) / P.s);
  if (!HERBE.has(P.Z[k])) return non('zone');
  let bas = Infinity;
  let haut = -Infinity;
  for (let a = 0; a < 8; a++) {
    for (const r of [1.5, 5]) {
      const h = S.height(lx + Math.cos((a * Math.PI) / 4) * r, lz + Math.sin((a * Math.PI) / 4) * r);
      if (r < 2 || a % 2 === 0) [bas, haut] = [Math.min(bas, h), Math.max(haut, h)];
    }
  }
  if (bas < 2) return non('eau');
  if (haut - bas > 2.6) return non('pente');
  for (const rv of P.rivers) for (let i = 0; i < rv.pts.length; i += 4) if (Math.hypot(rv.pts[i] - lx, rv.pts[i + 1] - lz) < rv.pts[i + 3] + 6) return non('rivière');
  return true;
}

const ceinture = process.env.CEINTURE ? [] : AVANT.CLAIRIERE.map((p) => [...p]);
{
  // contour : la ronde, repoussée vers l'extérieur
  const tour = [];
  for (let s = 0; s < ronde.longueur; s += 0.5) {
    const p = ronde.en(s);
    let nx = Math.cos(p.cap);
    let nz = -Math.sin(p.cap);
    if (nx * (p.x + 48) + nz * (p.z + 714) < 0) [nx, nz] = [-nx, -nz];
    tour.push([p.x, p.z, nx, nz]);
  }
  const entre = ([m, n]) => Math.round((m + alea() * (n - m)) * 100) / 100;
  if (process.env.CEINTURE) RANGEES.forEach((D, rang) => {
    // longueur parcourue sur le contour de cette rangée ; un demi-pas de décalage d'une rangée à l'autre
    const long = [0];
    for (let i = 1; i < tour.length; i++) long.push(long[i - 1] + Math.hypot(tour[i][0] + tour[i][2] * D - tour[i - 1][0] - tour[i - 1][2] * D, tour[i][1] + tour[i][3] * D - tour[i - 1][1] - tour[i - 1][3] * D));
    const n = Math.round(long.at(-1) / PAS);
    for (let k = 0; k < n; k++) {
      const but = ((k + (rang % 2) / 2) / n) * long.at(-1);
      const i0 = long.findIndex((l) => l >= but);
      // place prise (départ, chemin, maison) : on essaie tout près, sinon elle reste vide
      for (const [di, d] of [[0, 0], [0, 3], [6, 0], [-6, 0], [0, 6], [10, 4], [-10, 4], [0, -4], [0, 9], [14, 8], [-14, 8]]) {
        if (!rang && d < 0) continue;
        const [px, pz, nx, nz] = tour[(i0 + di + tour.length) % tour.length];
        const x = Math.round((px + nx * (D + d) + (alea() - 0.5) * 3) * 10) / 10;
        const z = Math.round((pz + nz * (D + d) + (alea() - 0.5) * 3) * 10) / 10;
        if (ceinture.some((p) => Math.hypot(p[0] - x, p[1] - z) < 7.5) || !convient(x, z)) continue;
        ceinture.push([x, z, Math.round(alea() * 628) / 100, entre(TAILLE), rang]);
        break;
      }
    }
    console.log('rangée', rang, ':', ceinture.filter((p) => p[4] === rang).length, 'sur', n);
  });
  // vu du milieu de la clairière, à hauteur d'homme : part de l'horizon cachée par les troncs, et plus grand trou
  const vu = new Array(720).fill(false);
  for (const [x, z, , sc] of ceinture) {
    const d = Math.hypot(x + 48, z + 714);
    const c = Math.atan2(x + 48, z + 714);
    const l = Math.asin((0.95 * sc) / d);
    for (let i = 0; i < 720; i++) if (Math.abs(Math.atan2(Math.sin((i * Math.PI) / 360 - c), Math.cos((i * Math.PI) / 360 - c))) < l) vu[i] = true;
  }
  console.log('horizon caché par les troncs :', Math.round((vu.filter(Boolean).length / 720) * 100), '%');
  let carte = '';
  for (let z = -830; z <= -600; z += 7) {
    for (let x = -150; x <= 70; x += 3.5) {
      const p = (l, r) => l.some((q) => Math.hypot(q[0] - x, q[1] - z) < r);
      carte += p(ceinture, 2.6) ? 'C' : p([[DEPART.x, DEPART.z]], 4) ? 'D' : p([[VILLE.x, VILLE.z]], 5) ? 'V' : p(tour, 3) ? '.' : convient(x, z) ? ' ' : '-';
    }
    carte += '\n';
  }
  if (process.env.CARTE) console.log(carte);
  for (const k in refus) delete refus[k];
  for (const [x, z] of ceinture) gene.push([x, z, 24]);
  gene.push(...geneChenes);
}

const dixieme = (v) => Math.round(v * 10) / 10;
const centieme = (v) => Math.round(v * 100) / 100;
const pres = (l, x, z, d) => l.some((p) => Math.hypot(p[0] - x, p[1] - z) < d);
const dep = (p) => Math.hypot(p[0] - DEPART.x, p[1] - DEPART.z);
const autour = () => {
  const t = alea() * Math.PI * 2;
  const r = Math.sqrt(alea()) * RAYON;
  return [dixieme(DEPART.x + Math.cos(t) * r), dixieme(DEPART.z + Math.sin(t) * r)];
};
g = 20261223;

// [x, z, cap, échelle, silhouette, bosquet (0 : isolé)]
const places = AVANT.PLACES.filter((p) => dep(p) < GARDE).map(([x, z, rot, sc]) => [x, z, rot, sc, formeDe(x, z), 0]);
const lies = places.length;
// arbres voisins d'une même silhouette : on évite
const forme = (x, z) => {
  const n = [0, 0, 0];
  for (const p of places) if (Math.hypot(p[0] - x, p[1] - z) < 16) n[p[4]]++;
  return [0, 1, 2].map((f) => [n[f] + alea() * 1.6, f]).sort((a, b) => a[0] - b[0])[0][1];
};

// bosquets : ellipse irrégulière, les plus gros arbres au milieu, de jeunes arbres en lisière
const bosquets = [];
for (let essai = 0; essai < 4000 && bosquets.length < BOSQUETS; essai++) {
  const [x, z] = autour();
  const grand = 9 + alea() ** 1.5 * 15;
  if (bosquets.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + grand + ENTRE) || pres(places, x, z, grand + 26)) continue;
  if (pres(ceinture, x, z, grand + 30) || dep([x, z]) < GARDE + grand * 1.4 || !convient(x, z, 3)) continue;
  const b = { x, z, r: grand, cap: alea() * Math.PI, plat: 0.55 + alea() * 0.35, k: alea() * 6 };
  const siens = [];
  const voulus = Math.round(4 + (grand * grand) / 23);
  for (let e = 0; e < 420 && siens.length < voulus; e++) {
    const t = alea() * Math.PI * 2;
    const q = Math.sqrt(alea());
    const l = q * grand * (1 + 0.22 * Math.sin(2 * t + b.k) + 0.14 * Math.sin(3 * t - b.k));
    const [u, v] = [Math.cos(t) * l, Math.sin(t) * l * b.plat];
    const px = dixieme(x + u * Math.cos(b.cap) - v * Math.sin(b.cap));
    const pz = dixieme(z + u * Math.sin(b.cap) + v * Math.cos(b.cap));
    const jeune = q > 0.6 && alea() < 0.45;
    const sc = centieme(jeune ? 0.42 + alea() * 0.14 : TAILLE[1] - q * 0.16 - alea() * 0.08);
    const ecart = jeune ? 5 : 7.2;
    if (siens.some((p) => Math.hypot(p[0] - px, p[1] - pz) < Math.min(ecart, p[3] < 0.57 ? 5 : 7.2)) || !convient(px, pz)) continue;
    siens.push([px, pz, centieme(alea() * 6.28), sc]);
  }
  if (siens.length < 3) continue;
  bosquets.push(b);
  for (const [px, pz, rot, sc] of siens) places.push([px, pz, rot, sc, forme(px, pz), bosquets.length]);
}
// vieux arbres isolés, seuls dans leur pré
let isoles = 0;
for (let essai = 0; essai < 9000 && isoles < ISOLES; essai++) {
  const [x, z] = autour();
  if (dep([x, z]) < GARDE || pres(places, x, z, 38) || !convient(x, z)) continue;
  places.push([x, z, centieme(alea() * 6.28), centieme(0.72 + alea() * 0.12), alea() < 0.6 ? 2 : 0, 0]);
  isoles++;
}

// buissons : au pied des arbres, côté dehors, puis en fourrés dans les prés
const fourres = [];
const buisson = (x, z, sc) => {
  [x, z] = [dixieme(x), dixieme(z)];
  if (pres(fourres, x, z, 1.5) || pres(places, x, z, 1.9) || pres(ceinture, x, z, 1.9) || SAPINS.some((a) => Math.hypot(a.x - x, a.z - z) < 4)) return false;
  if (dep([x, z]) < 24 || !convient(x, z, -2)) return false;
  fourres.push([x, z, centieme(alea() * 6.28), centieme(sc), alea() < 0.45 ? 1 : alea() < 0.6 ? 0 : 2]);
  return true;
};
for (const p of [...places]) {
  const b = bosquets[p[5] - 1];
  if (alea() > (b ? 0.62 : 0.55)) continue;
  const vers = b ? Math.atan2(p[1] - b.z, p[0] - b.x) + (alea() - 0.5) * 1.8 : alea() * 6.28;
  const n = 1 + Math.floor(alea() * 2.6);
  for (let k = 0; k < n; k++) {
    const t = vers + (k - (n - 1) / 2) * 0.75;
    const d = (2.1 + alea() * 1.8) * Math.max(0.75, p[3] / 0.7);
    buisson(p[0] + Math.cos(t) * d, p[1] + Math.sin(t) * d, 0.55 + alea() * 0.65);
  }
}
const pied = fourres.length;
let haies = 0;
for (let essai = 0; essai < 3000 && haies < 34; essai++) {
  const [x, z] = autour();
  if (dep([x, z]) < 60 || pres(places, x, z, 14) || pres(ceinture, x, z, 16) || pres(fourres, x, z, 26) || !convient(x, z)) continue;
  const n = 3 + Math.floor(alea() * 6);
  const cap = alea() * 6.28;
  let [px, pz, poses] = [x, z, 0];
  for (let k = 0; k < n; k++) {
    if (buisson(px, pz, 0.6 + alea() * 0.75)) poses++;
    const t = cap + (alea() - 0.5) * 2.4;
    px += Math.cos(t) * 2.1;
    pz += Math.sin(t) * 2.1;
  }
  if (poses) haies++;
}

const tri = (a, b) => dep(a) - dep(b);
places.sort(tri);
fourres.sort(tri);
const table = (l) => `[\n${l.map((p) => `  [${p.join(', ')}],`).join('\n')}\n]`;
fs.writeFileSync(
  new URL('../../../src/world/chenes/places.js', import.meta.url),
  `// Généré par scripts/modeles/chene/planter.mjs : ne pas modifier à la main. Du plus proche au plus loin du départ.
// chênes : [x, z, cap, échelle, silhouette, bosquet (0 : isolé)]
export const PLACES = ${table(places)};

// ceinture de la clairière du golem : [x, z, cap, échelle, rangée], 0 au bord de la clairière
export const CLAIRIERE = ${table(ceinture)};

// buissons : [x, z, cap, échelle, silhouette]
export const FOURRES = ${table(fourres)};
`,
);
console.log(ceinture.length, 'chênes autour de la clairière du golem');
console.log(places.length, 'chênes :', lies, 'gardés,', places.length - lies - isoles, 'en', bosquets.length, 'bosquets,', isoles, 'isolés ; refus', refus);
console.log(fourres.length, 'buissons :', pied, 'au pied des arbres,', fourres.length - pied, 'en', haies, 'fourrés');
if (process.env.CARTE) {
  let plan = '';
  for (let z = DEPART.z - RAYON; z <= DEPART.z + RAYON; z += 14) {
    for (let x = DEPART.x - RAYON; x <= DEPART.x + RAYON; x += 7) plan += pres(places, x, z, 5) ? 'C' : pres(ceinture, x, z, 5) ? 'c' : pres(fourres, x, z, 4) ? '*' : ' ';
    plan += '\n';
  }
  console.log(plan);
}

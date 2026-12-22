// Places des chênes (src/world/chenes/places.js) : semis régulier et irrégulier à la fois (distance minimale entre deux
// troncs) autour du départ, dans l'herbe, hors de la ville, des maisons, des chemins, de l'eau, des pentes et des rochers.
// Usage : node scripts/modeles/chene/planter.mjs   (déterministe ; relancer après un changement du relief ou des poses)
import fs from 'node:fs';
import { ILE_BY_ID } from '../../../src/world/islands/regions.js';
import { buildPlan } from '../../../src/world/islands/gen/plan.js';
import { Surface } from '../../../src/world/islands/gen/surface.js';
import { Z } from '../../../src/world/islands/gen/zones.js';
import { KINDS, KIND_RADIUS, STRIDE } from '../../../src/world/islands/gen/kinds.js';
import { DEPART, VILLE, MOBILIER, GOLEM, RONDE_GOLEM } from '../../../src/world/depart.js';
import { Ronde } from '../../../src/entities/golem/marche.js';
import { ESPECES_ARBRES } from '../../../src/world/arbres.js';

const RAYON = 420; // m autour du départ
const ECART = 33; // m entre deux troncs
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
  if (!ESPECES_ARBRES.has(nom) && KIND_RADIUS[nom] && Math.hypot(x - DEPART.x, z - DEPART.z) < RAYON + 10) gene.push([x, z, KIND_RADIUS[nom] + 2]);
}

const refus = {};
const non = (r) => ((refus[r] = (refus[r] || 0) + 1), false);
function convient(x, z) {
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

const ceinture = [];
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
  RANGEES.forEach((D, rang) => {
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

const places = [];
for (let essai = 0; essai < 30000; essai++) {
  const t = alea() * Math.PI * 2;
  const r = Math.sqrt(alea()) * RAYON;
  const x = Math.round((DEPART.x + Math.cos(t) * r) * 10) / 10;
  const z = Math.round((DEPART.z + Math.sin(t) * r) * 10) / 10;
  const rot = Math.round(alea() * 628) / 100;
  const sc = Math.round((TAILLE[0] + alea() * (TAILLE[1] - TAILLE[0])) * 100) / 100;
  if (places.some((p) => Math.hypot(p[0] - x, p[1] - z) < ECART) || !convient(x, z)) continue;
  places.push([x, z, rot, sc]);
}
places.sort((a, b) => Math.hypot(a[0] - DEPART.x, a[1] - DEPART.z) - Math.hypot(b[0] - DEPART.x, b[1] - DEPART.z));
fs.writeFileSync(
  new URL('../../../src/world/chenes/places.js', import.meta.url),
  `// Généré par scripts/modeles/chene/planter.mjs : ne pas modifier à la main. [x, z, cap, échelle], du plus proche au plus loin du départ\nexport const PLACES = [\n${places.map((p) => `  [${p.join(', ')}],`).join('\n')}\n];\n\n// ceinture de la clairière du golem ; en dernier : rangée, 0 au bord de la clairière\nexport const CLAIRIERE = [\n${ceinture.map((p) => `  [${p.join(', ')}],`).join('\n')}\n];\n`,
);
console.log(ceinture.length, 'chênes autour de la clairière du golem');
console.log(places.length, 'chênes ; refus', refus);
for (const q of [100, 200, 300, 420]) console.log(`à moins de ${q} m :`, places.filter((p) => Math.hypot(p[0] - DEPART.x, p[1] - DEPART.z) < q).length);

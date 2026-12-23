// Sentiers de montagne du jeu (src/world/sentiers.json, écrit par scripts/monde/construire.mjs) : où ils passent, à
// quelle distance on en est, et ce que la montagne permet hors sentier. Module pur (Worker de génération, jeu, tests).
//
// Fichier : { version: 1, sentiers: [{ id, nom, vers, l, pts: [x, z, y, …], belvederes: [{ nom, x, z, y }] }],
// massifs: [{ id, nom, contour: [[x, z], …] }] } ; mètres absolus, l : largeur de la terre battue.
//
// Règle de marche : dans un massif, hors du replat d'un sentier, on ne monte plus au-delà de MONTEE et on glisse dès
// GLISSE, même en poussant vers le haut. Le sentier devient le seul moyen d'atteindre les cols et les cimes.
import DONNEES from '../sentiers.json';
import { valeur } from '../edition/couche.js';
import { CHEMINS } from '../ponts/chemins.js';

export const SENTIERS = [...DONNEES.sentiers, ...CHEMINS]; // et les chemins du Grand Pont
export const MASSIFS = DONNEES.massifs;
export const REPLAT = 4.6; // demi-largeur (m) du replat taillé dans la pente (traceur.js, entailler)
export const MONTEE = 0.75; // pente (m/m) la plus raide que l'on monte hors sentier
export const GLISSE = (42 * Math.PI) / 180;
const VIDE = 0.95; // bord de sentier : au-delà de cette pente descendante, on ne sort pas en marchant

const CASE = 16;
const cle = (i, j) => i * 4096 + j;

function ranger(sentiers) {
  const cases = new Map();
  sentiers.forEach((s, q) => {
    for (let k = 0; k + 5 < s.pts.length; k += 3) {
      const [ax, az, , bx, bz] = s.pts.slice(k, k + 5);
      const i1 = Math.floor((Math.max(ax, bx) + CASE) / CASE);
      const j1 = Math.floor((Math.max(az, bz) + CASE) / CASE);
      for (let i = Math.floor((Math.min(ax, bx) - CASE) / CASE); i <= i1; i++) for (let j = Math.floor((Math.min(az, bz) - CASE) / CASE); j <= j1; j++) {
        const c = cle(i, j);
        if (!cases.has(c)) cases.set(c, []);
        cases.get(c).push(q, k);
      }
    }
  });
  return cases;
}
const CASES = ranger(SENTIERS);

// sentier le plus proche à moins de 16 m : { d (m, à l'axe), s, y (hauteur du replat) } ; null sinon
export function sentierPres(x, z) {
  const l = CASES.get(cle(Math.floor(x / CASE), Math.floor(z / CASE)));
  if (!l) return null;
  let d2 = CASE * CASE;
  let s = null;
  let y = 0;
  for (let a = 0; a < l.length; a += 2) {
    const p = SENTIERS[l[a]].pts;
    const k = l[a + 1];
    const dx = p[k + 3] - p[k];
    const dz = p[k + 4] - p[k + 1];
    const t = Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 1]) * dz) / (dx * dx + dz * dz || 1e-9)));
    const e = (x - p[k] - dx * t) ** 2 + (z - p[k + 1] - dz * t) ** 2;
    if (e < d2) {
      d2 = e;
      s = SENTIERS[l[a]];
      y = p[k + 2] + (p[k + 5] - p[k + 2]) * t;
    }
  }
  return s && { d: Math.sqrt(d2), s, y };
}

const BOITES = MASSIFS.map((m) => [Math.min(...m.contour.map((p) => p[0])), Math.min(...m.contour.map((p) => p[1])), Math.max(...m.contour.map((p) => p[0])), Math.max(...m.contour.map((p) => p[1]))]);
export function massifEn(x, z) {
  for (let q = 0; q < MASSIFS.length; q++) {
    const b = BOITES[q];
    if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
    const P = MASSIFS[q].contour;
    let dedans = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      if (P[i][1] > z !== P[j][1] > z && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) dedans = !dedans;
    }
    if (dedans) return MASSIFS[q];
  }
  return null;
}

export const surReplat = (x, z) => (sentierPres(x, z)?.d ?? Infinity) < REPLAT + 0.6;
// vrai là où la montagne impose de rejoindre un sentier
export const horsSentier = (x, z) => !!massifEn(x, z) && !surReplat(x, z);

// Un pas au sol de dist m, dénivelé dy, de (x0, z0) vers (x, z), est-il permis par la montagne ? sol(x, z) : hauteur.
// ux, uz : direction du pas
export function pasPermis(x0, z0, x, z, dy, dist, ux, uz, sol) {
  if (!massifEn(x, z)) return true;
  if (!surReplat(x, z)) {
    if (dy > 0.08) return dy / Math.max(dist, 1e-3) <= MONTEE;
    // bord du sentier : la marche ne jette pas dans le vide (un saut, oui)
    if (surReplat(x0, z0)) return sol(x, z) - sol(x + ux * 2, z + uz * 2) < VIDE * 2;
  }
  return true;
}

// chemins peints sur un plan centré en (ax, az), demi-côté ext : tronçons courts { w, kind: 'sentier', pts } en mètres
// du plan. Aucun si la couche d'édition n'a pas soulevé les cimes qu'ils rejoignent : sans la montagne, pas de sentier
const TRONCON = 12;
const CIMES = SENTIERS.flatMap((s) => s.belvederes);
const montagnes = (couche) => couche.carreaux.size > 0 && CIMES.some((b) => valeur(couche, b.x, b.z) > 20);
export function sentiersDuPlan(couche, ax, az, ext) {
  const out = [];
  if (!montagnes(couche)) return out;
  const m = ext + 8;
  for (const s of SENTIERS) {
    const n = s.pts.length / 3;
    for (let a = 0; a < n - 1; a += TRONCON) {
      const pts = [];
      let pres = false;
      for (let k = a; k <= Math.min(n - 1, a + TRONCON); k++) {
        const x = s.pts[k * 3] - ax;
        const z = s.pts[k * 3 + 1] - az;
        if (Math.abs(x) < m && Math.abs(z) < m) pres = true;
        pts.push(x, z);
      }
      if (pres) out.push({ w: s.l, kind: 'sentier', pts: Float32Array.from(pts) });
    }
  }
  return out;
}

// cases (pas s, n × n) sur le replat d'un sentier : relief fin réduit (gen/edition.js)
export function masqueSentiers(paths, n, s, ext, masque = null) {
  const M = masque || new Uint8Array(n * n);
  for (const { pts, kind } of paths) {
    if (kind !== 'sentier') continue;
    for (let k = 0; k < pts.length; k += 2) {
      const i = (pts[k] + ext) / s;
      const j = (pts[k + 1] + ext) / s;
      const r = (REPLAT + 1.5) / s;
      for (let b = Math.max(0, Math.floor(j - r)); b <= Math.min(n - 1, Math.ceil(j + r)); b++) for (let a = Math.max(0, Math.floor(i - r)); a <= Math.min(n - 1, Math.ceil(i + r)); a++) M[b * n + a] = 1;
    }
  }
  return M;
}

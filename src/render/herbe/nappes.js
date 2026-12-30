// Place des nappes de fleurs blanches (fleurs.js, fleursLoin.js) : miroir JavaScript de fleursNappe (shaders/chunks.js,
// HERBE). Module pur (ni THREE ni DOM) : lu aussi par le Worker de génération.
import { sentierPres } from '../../world/chemins/sentiers.js';
import { herbeSousCouvert } from '../../world/sapins/couvert.js';
import { CELL, hash12 } from './placement.js';
import { eauSous } from '../../world/edition/eaux.js';

export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// cour de la taverne (world/env/taverne.js), monde : elle a son jardin, aucune fleur des prés n'y pousse
export const courTaverne = (x, z) => x > 50 && x < 94 && z > -860 && z < -800;
export function vnoise(x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = (x - i) * (x - i) * (3 - 2 * (x - i));
  const v = (y - j) * (y - j) * (3 - 2 * (y - j));
  return (hash12(i, j) * (1 - u) + hash12(i + 1, j) * u) * (1 - v) + (hash12(i, j + 1) * (1 - u) + hash12(i + 1, j + 1) * u) * v;
}
// même calcul que fleursNappe (shaders/chunks.js) ; marge : abaisse le seuil (cellules gardées par prudence)
export function nappe(x, z, marge = 0) {
  if (courTaverne(x, z)) return 0;
  const a = vnoise(x / 105 + 31.3, z / 105 + 31.3) * 0.72 + vnoise(x / 31 - 12.7, z / 31 - 12.7) * 0.2 + vnoise(x / 4.3 + 6.1, z / 4.3 + 6.1) * 0.08;
  return smooth(0.63 - marge, 0.67 - marge, a);
}
// jaune d'or vif (GLSL), commun aux boutons d'or proches (especes.js) et lointains (fleursLoin.js) : au soleil, moins de
// lumière et plus de couleur (trop clair, l'étalonnage le tire vers le saumon) ; à l'ombre des nuages ou à contre-jour, plus
// chaud et plus clair (le bleu du ciel le tirait vers l'olive)
export const OR_VIF = /* glsl */ `
vec3 orVif(vec3 c) {
  float l = dot(c, vec3(0.3, 0.6, 0.1));
  float soleil = smoothstep(0.25, 0.9, l);
  c = max(mix(vec3(l), c, 1.9), vec3(0.0)) * mix(1.25, 0.63, soleil);
  return c * mix(vec3(1.22, 1.0, 1.0), vec3(1.0), soleil);
}
`;
// champs de boutons d'or (23/12/2026, demande de l'utilisateur : « de loin, plus fleuri, avec des fleurs jaunes, un truc
// vraiment vivant ») : longues coulées dorées de 40 à 150 m au bord effrangé, jamais dans les nappes blanches. Même calcul que
// fleursJaunes (shaders/chunks.js). De près, les boutons d'or modélisés (especes.js) ; au loin, fleursLoin.js
export function nappeJaune(x, z, marge = 0) {
  if (courTaverne(x, z)) return 0;
  const a = vnoise(x / 118 - 17.9, z / 118 - 17.9) * 0.6 + vnoise(x / 29 + 8.3, z / 29 + 8.3) * 0.26 + vnoise(x / 5.3 - 2.2, z / 5.3 - 2.2) * 0.14;
  const j = smooth(0.545 - marge, 0.635 - marge, a);
  return j > 0 ? j * (1 - nappe(x, z, 0.04 - marge)) : 0;
}
// cellules d'une tuile (n × n, origine absolue ox, oz) touchées par une nappe ; null s'il n'y en a aucune
export function cellulesFleuries(ox, oz, n) {
  const out = new Uint8Array(n * n);
  let total = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      if (nappe(ox + (i + 0.5) * CELL, oz + (j + 0.5) * CELL, 0.05) <= 0) continue;
      out[j * n + i] = 1;
      total++;
    }
  }
  return total ? out : null;
}

// FLEURS LOINTAINES : trois niveaux, de plus en plus espacés (pas, m) et vus de plus en plus loin. plage : distances (m)
// d'apparition puis de disparition (apparition du premier : la fin des anneaux d'herbe, réglée par la qualité) ;
// morceau : côté (m) des blocs de fleurs écartés d'un coup hors du champ ou de la plage
export const NIVEAUX_LOIN = [
  { pas: 0.9, morceau: 128, plage: [0, 0, 150, 178] },
  { pas: 2, morceau: 256, plage: [145, 173, 330, 375] },
  { pas: 4, morceau: 512, plage: [325, 370, 640, 750] },
];
export const LOIN_XZ = 530; // m : place codée sur 16 bits, de -LOIN_XZ à LOIN_XZ autour du centre de l'île ou section
export const LOIN_Y = 700;

// Fleurs d'une section, semées sur le relief à 4 m réellement dessiné (mesh : buildLOD1) : là où le sol est vert (ni
// chemin, ni roche, ni sable), peu pentu et hors de l'eau douce. Trame absolue : aucune couture entre sections.
// Renvoie une liste de { niveau, cx, cz, data } ; data : Int16 × 4 par fleur (x, y, z, tirage)
export function semerLoin(plan, mesh, x0, z0, eaux = []) {
  const { n, s, ext } = plan;
  const bord = Math.min(plan.core || ext, LOIN_XZ - 1);
  const { positions, normals, colors } = mesh;
  // part d'herbe de chaque sommet (même critère que « herbeuse », materials.js), négative dans l'eau douce
  const pre = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) {
    const g = colors[k * 3 + 1] - Math.max(colors[k * 3], colors[k * 3 + 2]);
    pre[k] = positions[k * 3 + 1] < 1.1 ? -9 : smooth(0.005, 0.05, g) * smooth(0.75, 0.9, normals[k * 3 + 1]);
    if (pre[k] > 0 && sentierPres(x0 + positions[k * 3], z0 + positions[k * 3 + 2])?.d < 3.6) pre[k] = -9;
    if (pre[k] > 0 && herbeSousCouvert(x0 + positions[k * 3], z0 + positions[k * 3 + 2]) < 0.6) pre[k] = -9;
  }
  for (const L of plan.lakes || []) for (const c of L.cells) pre[c] = -9;
  // tronçons de rivière par sommet voisin : la fleur est écartée selon sa distance réelle à l'eau
  const eau = new Map();
  for (const { pts } of plan.rivers || []) {
    for (let q = 0; q < pts.length - 4; q += 4) {
      const r = Math.max(pts[q + 3], pts[q + 7]) * 0.5 + 0.8;
      const T = [pts[q], pts[q + 1], pts[q + 4] - pts[q], pts[q + 5] - pts[q + 1], r];
      const i0 = Math.max(0, Math.floor((Math.min(T[0], T[0] + T[2]) - r + ext) / s));
      const i1 = Math.min(n - 1, Math.floor((Math.max(T[0], T[0] + T[2]) + r + ext) / s));
      const j0 = Math.max(0, Math.floor((Math.min(T[1], T[1] + T[3]) - r + ext) / s));
      const j1 = Math.min(n - 1, Math.floor((Math.max(T[1], T[1] + T[3]) + r + ext) / s));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const l = eau.get(j * n + i);
          if (l) l.push(T);
          else eau.set(j * n + i, [T]);
        }
      }
    }
  }
  const mouillee = (k, x, z) => (eaux.length > 0 && !!eauSous(eaux, x0 + x, z0 + z, 0.8)) || eau.get(k)?.some(([ax, az, dx, dz, r]) => {
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < r;
  });
  // mailles du relief touchées par une nappe : le tirage fin ne parcourt qu'elles
  const maille = new Uint8Array(n * n);
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const k = j * n + i;
      if (pre[k] + pre[k + 1] + pre[k + n] + pre[k + n + 1] > 0.5 && (nappe(x0 - ext + (i + 0.5) * s, z0 - ext + (j + 0.5) * s, 0.07) > 0 || nappeJaune(x0 - ext + (i + 0.5) * s, z0 - ext + (j + 0.5) * s, 0.07) > 0)) maille[k] = 1;
    }
  }
  const out = [];
  NIVEAUX_LOIN.forEach(({ pas, morceau }, niveau) => {
    const blocs = new Map();
    const i0 = Math.ceil((x0 - bord) / pas);
    const i1 = Math.ceil((x0 + bord) / pas);
    const j0 = Math.ceil((z0 - bord) / pas);
    const j1 = Math.ceil((z0 + bord) / pas);
    for (let j = j0; j < j1; j++) {
      const mj = Math.floor((j * pas - z0 + ext) / s);
      for (let i = i0; i < i1; i++) {
        if (!maille[mj * n + Math.floor((i * pas - x0 + ext) / s)]) continue;
        const h = hash12(i * 1.31 + niveau * 7.7, j * 1.31 - 3.1);
        const x = (i + 0.05 + 0.9 * h) * pas - x0;
        const z = (j + 0.05 + 0.9 * ((h * 37.7) % 1)) * pas - z0;
        const fi = (x + ext) / s;
        const fj = (z + ext) / s;
        const ci = Math.floor(fi);
        const cj = Math.floor(fj);
        const k = cj * n + ci;
        if (ci < 0 || cj < 0 || ci >= n - 1 || cj >= n - 1 || !maille[k]) continue;
        const seuil = 0.15 + 0.7 * ((h * 91.3) % 1);
        const blanche = nappe(x + x0, z + z0) >= seuil;
        if (!blanche && nappeJaune(x + x0, z + z0) < seuil) continue;
        const herbe = (pre[k] * (1 - fi + ci) + pre[k + 1] * (fi - ci)) * (1 - fj + cj) + (pre[k + n] * (1 - fi + ci) + pre[k + n + 1] * (fi - ci)) * (fj - cj);
        if (herbe < 0.5 || mouillee(k, x, z)) continue;
        // hauteur sur les triangles du maillage (diagonale b–d, comme gridIndex)
        const u = fi - ci;
        const v = fj - cj;
        const a = positions[k * 3 + 1];
        const b = positions[k * 3 + 4];
        const d = positions[(k + n) * 3 + 1];
        const e = positions[(k + n) * 3 + 4];
        const y = u + v <= 1 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v);
        const bx = Math.floor((x + bord) / morceau);
        const bz = Math.floor((z + bord) / morceau);
        const cle = bz * 64 + bx;
        let l = blocs.get(cle);
        if (!l) blocs.set(cle, (l = []));
        l.push(Math.round((x / LOIN_XZ) * 32767), Math.round((y / LOIN_Y) * 32767), Math.round((z / LOIN_XZ) * 32767), Math.round((0.01 + 0.99 * ((h * 53.9) % 1)) * 32767) * (blanche ? 1 : -1)); // tirage négatif : fleur jaune
      }
    }
    for (const l of blocs.values()) out.push({ niveau, data: Int16Array.from(l) });
  });
  return out;
}

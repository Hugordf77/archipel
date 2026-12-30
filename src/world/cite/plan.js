// Plan du château-cité en jeu (docs/chateau/CITE.md, étape 5) : sols, escaliers, porte et ponts où l'on marche. Module pur.
// Les murs viennent d'une carte calculée sur le dessin (murs.js, scripts/modeles/chateau/murs.mjs).
//
// Repère du château : u vers l'est, v vers le nord (m), origine en CITE ; altitudes du monde. Mêmes cotes que
// scripts/modeles/chateau/blender/cite_ville.py (contours : plan.json, dans le sens direct).
export const CITE = { x: -264, z: -1852 };
export const NIVEAUX = [146, 170, 194]; // ville basse, palais, donjon
export const T1 = [[-184, -38], [-140, -98], [-68, -128], [30, -130], [112, -106], [168, -54], [180, 18], [146, 70], [60, 98], [-66, 96], [-150, 72], [-176, 26]];
export const T2 = [[-122, -8], [-96, -56], [-42, -78], [42, -76], [102, -52], [122, -2], [108, 42], [58, 66], [-44, 66], [-106, 46]];
export const T3 = [[-98, 14], [-94, -24], [-62, -44], [-12, -44], [22, -28], [30, 12], [16, 44], [-88, 42]];
// porte de la ville : nu extérieur (u), axe (v), demi-largeur et longueur du passage
export const PORTE = { u: 184, v: 10.7, l: 3.5, p: 8, y: 146.25 };
// grands escaliers : le long d'un rempart, de a vers b ; pied à d0 m de a
const MARCHES = { long: 36, haut: 24, palier: 4, large: 6.4 };
export const ESCALIERS = [
  { nom: 'du palais', a: T2[1], b: T2[2], d0: 13.6, y: NIVEAUX[0] },
  { nom: 'du donjon', a: T3[2], b: T3[3], d0: 7.2, y: NIVEAUX[1] },
].map(({ a, b, d0, ...e }) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uv] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return { ...e, ...MARCHES, u: a[0] + ux * d0, v: a[1] + uv * d0, ux, uv };
});

export const versCite = (x, z) => [x - CITE.x, CITE.z - z];
export const versMonde = (u, v) => [CITE.x + u, CITE.z - v];
// point d'un escalier : s m depuis le pied, e m devant le rempart
export const surEscalier = (E, s, e) => [E.u + E.ux * s + E.uv * e, E.v + E.uv * s - E.ux * e];

export function dedans(P, u, v) {
  let k = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j];
    const [bx, by] = P[i];
    if (ay > v !== by > v && u < ax + ((v - ay) * (bx - ax)) / (by - ay)) k = !k;
  }
  return k;
}

// hauteur du sol bâti en (u, v), ou null hors de la cité
export function solCite(u, v) {
  if (u < -186 || u > 185 || v < -132 || v > 100) return null;
  if (Math.abs(v - PORTE.v) < PORTE.l && u > PORTE.u - PORTE.p - 0.6) return u < PORTE.u + 0.6 ? PORTE.y : null;
  for (const E of ESCALIERS) {
    const [du, dv] = [u - E.u, v - E.v];
    const s = du * E.ux + dv * E.uv;
    const e = du * E.uv - dv * E.ux;
    if (s > -0.3 && s < E.long + E.palier && e >= 0 && e < E.large) return E.y + E.haut * Math.max(0, Math.min(1, s / E.long));
  }
  if (!dedans(T1, u, v)) return null;
  if (!dedans(T2, u, v)) return NIVEAUX[0];
  return dedans(T3, u, v) ? NIVEAUX[2] : NIVEAUX[1];
}
// dans l'enceinte (x, z du monde) : ni herbe ni fleurs
export const dansVille = (x, z) => {
  const [u, v] = versCite(x, z);
  return Math.abs(u) < 186 && Math.abs(v) < 132 && dedans(T1, u, v);
};
export const toucheVille = (x0, z0, x1, z1) => x1 > CITE.x - 186 && x0 < CITE.x + 186 && z1 > CITE.z - 100 && z0 < CITE.z + 132;

// les deux ponts, au format de world/ponts/ponts.js (planchers et obstacles seulement : leur dessin est dans la cité)
function pont(id, nom, [au, av], [bu, bv], y, n) {
  const [A, B] = [versMonde(au, av), versMonde(bu, bv)];
  const long = Math.hypot(bu - au, bv - av);
  const l = long / n;
  const u = (i) => -long / 2 + i * l;
  return {
    id, nom, type: 'pierre', A: [...A, y], B: [...B, y], clef: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], haut: y, rond: 20, larg: 8.4,
    arches: Array.from({ length: n }, (_, i) => ({ u: u(i + 0.5), r: l / 2 - 2.4, yc: y - 20, yn: y - 20 })),
    piles: Array.from({ length: n - 1 }, (_, i) => ({ u: u(i + 1), l: 5, bec: y - 26 })),
    fond: [[-long / 2, y - 60], [long / 2, y - 60]],
  };
}
export const PONTS_CITE = [
  pont('pont-du-chateau', 'Le pont du Château', [PORTE.u, PORTE.v], [312, 12], PORTE.y, 6),
  pont('pont-de-la-poterne', 'Le pont de la Poterne', [148, -128], [240, -204], 113, 5),
];

// chutes d'eau : départ, direction, largeur (m), altitude du départ et du pied
export const CHUTES = [
  { id: 'cite-ouest', u: -131, v: -110.2, dir: [-0.765, -0.644], l: 6, y: 124, pied: 60 },
  { id: 'cite-sud', u: 64.5, v: -124.8, dir: [0.459, -0.888], l: 5, y: 124, pied: 60 },
];

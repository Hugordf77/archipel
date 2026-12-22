// Physique du château de Blender (docs/chateau/PLAN.md), posé en jeu le 20/12/2026 à la place du château v1 :
// variante v: 1 de chateau_fondations (la pose ; le dessin est public/modeles/chateau.glb, world/env/chateau.js).
// Données pures, sans import (lisibles par le Worker), au format de physique.js : obstacles [[x, z, r]] (r ≤ 4 m)
// et planchers { x0, z0, x1, z1, w, y0, y1 }, en mètres, repère du modèle : centre de la plate-forme à l'origine,
// sol de la plate-forme (pied du talus) à y = 0, portail vers +Z.
// Cotes reprises des volumes calés de l'étape 1 (captures/blender/chateau/etape1/calage.json) et des pièces
// (scripts/modeles/chateau/blender/pieces.py), en repère Blender (x, yb) : x = x, z = −yb, y = zb + PIED.

const PIED = 10; // le seuil du portail et la cour sont 10 m au-dessus du pied du talus
const TALUS = 2.2; // saillie du talus au pied des tours et des courtines
// tours d'angle (x, yb, rayon du fût) : portail, angles de la façade, arrière, fond ; symétriques en x
const TOURS = [[41.89, -30.48, 9.26], [57.89, -32.82, 6.0], [58.82, 29.13, 6.74], [33.86, 39.53, 8.89]];
// tours du second rang, debout dans la cour
const SECOND = [[26.05, -15.33, 5.22], [18.86, 33.45, 5.79]];
// frontispice : demi-largeur, faces avant et arrière (yb), demi-largeur du passage de la porte
const FRONT = { l: 18.93, y0: -38.81, y1: -26.15, porte: 4.6 };
// escalier d'approche : du pied (yb −60,9, zb −12) au palier devant la porte (yb −41,2 puis −38,8, zb 0), 10 m de large
const APPROCHE = { y0: -60.9, y1: -41.2, z0: -12, l: 5 };
// grand escalier : de la cour (yb −25,2) au perron du logis (yb −8,1 puis −6,5, zb 12,6), 12 m de large
const GRAND = { y0: -25.16, y1: -8.14, y2: -6.54, z1: 12.58, l: 6 };
// bloc du logis et du socle (cour haute), fermé
const BLOC = { l: 17.5, y0: -6.54, y1: 39.32 };
// enceinte (axe des tours), pour la cour
const ENCEINTE = [[-41.89, -30.48], [41.89, -30.48], [57.89, -32.82], [58.82, 29.13], [33.86, 39.53], [-33.86, 39.53],
  [-58.82, 29.13], [-57.89, -32.82]];

const Z = (yb) => -yb;
// obstacles en rangée le long d'un segment (repère Blender), cercles de rayon r tous les pas m
const rang = (x0, y0, x1, y1, r, pas = r * 1.4) => {
  const L = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.round(L / pas));
  return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, Z(y0 + ((y1 - y0) * i) / n), r]);
};
// disque plein de rayon R : anneaux de cercles de 3 m
const disque = (x, yb, R) => {
  const out = [];
  for (let a = R - 2.6; a > 0.5; a -= 4) {
    const n = Math.max(3, Math.ceil((2 * Math.PI * a) / 4));
    for (let i = 0; i < n; i++) out.push([x + Math.cos((i * 2 * Math.PI) / n) * a, Z(yb + Math.sin((i * 2 * Math.PI) / n) * a), 3]);
  }
  out.push([x, Z(yb), Math.min(R, 3)]);
  return out;
};
const sym = (f) => [-1, 1].flatMap((s) => f(s));

// étendue en x de l'enceinte à la hauteur yb (polygone convexe)
function largeur(yb) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < ENCEINTE.length; i++) {
    const [ax, ay] = ENCEINTE[i];
    const [bx, by] = ENCEINTE[(i + 1) % ENCEINTE.length];
    if ((ay - yb) * (by - yb) > 0 || ay === by) continue;
    const x = ax + ((bx - ax) * (yb - ay)) / (by - ay);
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  return [lo, hi];
}

const COURTINES = [[1, 2], [2, 3], [3, -3], [-3, -2], [-2, -1]];
const tour = (k) => {
  const [x, y] = TOURS[Math.abs(k) - 1];
  return [Math.sign(k) * x, y];
};

export default {
  obstacles: [
    ...sym((s) => TOURS.flatMap(([x, y, r]) => disque(s * x, y, r + TALUS))),
    ...sym((s) => SECOND.flatMap(([x, y, r]) => disque(s * x, y, r + 0.5))),
    // courtines : côtés, arrière ; puis du frontispice aux tours du portail
    ...COURTINES.flatMap(([a, b]) => rang(...tour(a), ...tour(b), 3)),
    ...sym((s) => rang(s * FRONT.l, -32.5, s * 41.89, -30.48, 3)),
    // frontispice : massif plein de part et d'autre du passage de la porte
    ...sym((s) => [FRONT.y0, -32.5, FRONT.y1].flatMap((y) => rang(s * FRONT.porte, y, s * FRONT.l, y, 2))),
    ...sym((s) => rang(s * FRONT.porte, FRONT.y0, s * FRONT.porte, FRONT.y1, 0.6)),
    // murets des escaliers
    ...sym((s) => rang(s * (APPROCHE.l + 0.4), APPROCHE.y0, s * (APPROCHE.l + 0.4), FRONT.y0, 0.5)),
    ...sym((s) => rang(s * (GRAND.l + 0.4), GRAND.y0, s * (GRAND.l + 0.4), GRAND.y2, 0.5)),
    // logis et socle : pourtour fermé (le grand escalier mène à sa porte)
    ...rang(-BLOC.l, BLOC.y0, -GRAND.l - 0.4, BLOC.y0, 1.2), ...rang(GRAND.l + 0.4, BLOC.y0, BLOC.l, BLOC.y0, 1.2),
    ...rang(-GRAND.l, BLOC.y0 - 0.6, GRAND.l, BLOC.y0 - 0.6, 0.6),
    ...sym((s) => rang(s * BLOC.l, BLOC.y0, s * BLOC.l, BLOC.y1, 1.2)),
    ...rang(-BLOC.l, BLOC.y1, BLOC.l, BLOC.y1, 1.2),
  ],
  planchers: [
    // escalier d'approche (monte vers −Z), palier et passage sous la porte
    { x0: 0, z0: Z(APPROCHE.y0), x1: 0, z1: Z(APPROCHE.y1), w: 2 * APPROCHE.l, y0: Math.max(0, APPROCHE.z0 + PIED), y1: PIED },
    { x0: 0, z0: Z(APPROCHE.y1), x1: 0, z1: Z(FRONT.y1 + 1), w: 2 * APPROCHE.l, y0: PIED, y1: PIED },
    // cour : bandes de 6 m dans l'enceinte
    ...Array.from({ length: 11 }, (_, i) => {
      const yb = FRONT.y1 + 3 + i * 6;
      const [lo, hi] = largeur(yb);
      return { x0: lo + 4, z0: Z(yb), x1: hi - 4, z1: Z(yb), w: 6.2, y0: PIED, y1: PIED };
    }),
    // grand escalier et perron du logis
    { x0: 0, z0: Z(GRAND.y0), x1: 0, z1: Z(GRAND.y1), w: 2 * GRAND.l, y0: PIED, y1: GRAND.z1 + PIED },
    { x0: 0, z0: Z(GRAND.y1), x1: 0, z1: Z(GRAND.y2), w: 2 * GRAND.l, y0: GRAND.z1 + PIED, y1: GRAND.z1 + PIED },
  ],
};

// Les navires médiévaux du fleuve (docs/navires-medievaux). Données et calculs purs : la route, qui navigue et qui mouille, les
// variantes, les contours. Le dessin est dans NaviresMedievaux.js et Sillages.js ; FlotteFleuve.js les fait vivre.
// Ils arrivent du large au sud-est, contournent l'îlot, passent devant le village et repartent au nord-ouest. À chaque bout ils
// se fondent dans la brume, puis réapparaissent à l'autre. Pour les retirer : active: false.
import { mulberry32 } from '../../core/random.js';

export const FLOTTE = {
  active: true, //         les navires du fleuve
  nombre: 40, //           en route, régulièrement espacés (route de 4,4 km : un tous les 109 m)
  vitesse: 3, //           m/s
  flanerie: 10, //         m : chacun prend un peu d'avance, puis de retard
  fondu: 120, //           m : longueur de la disparition, à chaque bout de la route
  voies: [0.1, 0.8, -0.75, 0.4, -0.3, -0.95, 0.65], // place en travers, en fraction de l'eau libre de chaque côté de la route
  echelle: [0.95, 1.06], // 1 = vraie grandeur : 32 m de coque, 36 m avec le beaupré
  flottaison: 2.1, //      m sous l'eau : quille et gouvernail
  houle: 0.1, //           m
  roulis: 0.022, //        rad
  tangage: 0.009, //       rad
  graine: 2212,
};

// milieu du fleuve, de l'amont (est) à l'aval (ouest) : [x, z, demi-largeur], lu par scripts/monde/construire-rivieres.mjs
export const AXE = [[1330, -490, 100], [1120, -345, 108], [960, -248, 116], [820, -186, 110], [600, -112, 98], [360, -66, 92], [180, -48, 90], [0, -48, 84], [-200, -60, 80], [-440, -95, 78]];

// La route : [x, z, écart permis de chaque côté pour le milieu d'un navire (m)]. Calculée sur les profondeurs du 23/12/2026, au plus
// loin des rives, du port, des manoirs et des mouillages, et par la grande arche du Grand Pont (ponts/ponts.js) en (-84, -45) ; tests/zones/navires-fleuve.test.js la vérifie sur le relief du jour
export const ROUTE = [
  [1893, 711, 36], [1896, 639, 34], [1892, 571, 29], [1877, 501, 29], [1851, 438, 33], [1812, 378, 35], [1768, 326, 30], [1715, 277, 28],
  [1657, 234, 28], [1599, 199, 28], [1533, 169, 27], [1469, 146, 25], [1399, 128, 21], [1329, 113, 19], [1261, 103, 16], [1190, 95, 15],
  [1130, 63, 15], [1077, 15, 14], [1037, -40, 9], [1037, -110, 9], [1065, -176, 12], [1064, -243, 13], [1025, -303, 10], [962, -323, 7],
  [891, -313, 7], [831, -274, 11], [776, -234, 17], [714, -197, 23], [653, -167, 28], [586, -140, 31], [521, -120, 34], [450, -103, 38],
  [379, -91, 33], [312, -83, 31], [240, -77, 27], [172, -74, 21], [100, -71, 15], [34, -54, 14], [-36, -42, 10], [-84, -45, 7.5], [-132, -50, 11],
  [-185, -57, 19], [-247, -68, 21], [-314, -76, 26], [-386, -83, 32], [-458, -90, 32], [-525, -97, 38], [-597, -108, 43], [-663, -123, 43],
  [-731, -147, 45], [-793, -175, 41], [-856, -211, 30], [-916, -251, 17], [-970, -292, 11], [-1023, -340, 11], [-1055, -400, 15], [-1076, -469, 28],
  [-1097, -538, 42], [-1118, -603, 45], [-1144, -670, 37], [-1169, -734, 25], [-1195, -801, 18], [-1211, -867, 17], [-1233, -936, 17],
];

// au mouillage, voiles serrées et ancre à l'eau, l'avant vers le courant : [x, z, cap]
export const MOUILLAGES = [[1300, -500, 2.16], [1455, -545, 1.9], [1165, -330, 2.25], [655, -80, 1.99], [240, -12, 1.65], [-235, -14, 1.4], [-600, -190, 1.42], [-1015, -600, 0.5]];

// eaux à laisser libres [x, z, rayon] : le port et son chenal, les deux manoirs posés dans l'eau, l'îlot du plateau
export const LIBRES = [[-8, -112, 48], [81, 2, 48], [940, -200, 62]];

// Trois gréements : en route, lion et voiles gonflées ou fleur de lys à demi roulée, l'un après l'autre ; au mouillage, toile nue
// serrée. Cinq bois : le même navire ne revient qu'un kilomètre plus loin.
const BOIS = [[1, 1, 1], [0.74, 0.7, 0.7], [1.16, 1.1, 0.98], [0.86, 0.9, 0.94], [1.08, 0.88, 0.78]]; // brun, sombre, blond, grisé, roux

// de l'arrière au bout du beaupré, et demi-largeur (m, avant échelle)
export const GABARIT = { arriere: 16.2, avant: 19.6, demi: 5.45 };
// demi-largeur [z, m] mesurée sur public/modeles/navire/navire.glb : à la ligne d'eau, et au plus large (plat-bord, étrave)
const EAU = [[-13, 0.9], [-10.5, 2.5], [-7.5, 3.95], [-4, 4.45], [0, 4.5], [4, 4.25], [7, 3.05], [9.5, 1.25], [10.7, 0.4]];
const LARGE = [[-16.2, 3.1], [-12, 4], [-9, 5.2], [-4, 5.45], [2, 5.4], [4, 5.2], [6, 4.7], [8, 4.2], [10, 3.1], [12, 2.1], [14, 1.35], [16.5, 0.5]];

// route adoucie (Catmull-Rom), un point tous les PAS mètres : [x, z, écart, travers x, travers z]
const PAS = 4;
const POINTS = (() => {
  const fin = [];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i + 1 < ROUTE.length; i++) {
    const [a, b, c, d] = [ROUTE[Math.max(0, i - 1)], ROUTE[i], ROUTE[i + 1], ROUTE[Math.min(ROUTE.length - 1, i + 2)]];
    for (let k = 0; k < 20; k++) fin.push([cr(a[0], b[0], c[0], d[0], k / 20), cr(a[1], b[1], c[1], d[1], k / 20), b[2] + (c[2] - b[2]) * (k / 20)]);
  }
  fin.push(ROUTE.at(-1));
  const out = [fin[0]];
  let reste = PAS;
  for (let i = 1; i < fin.length; i++) {
    const [a, b] = [fin[i - 1], fin[i]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let u = reste;
    for (; u <= l; u += PAS) out.push(a.map((v, k) => v + (b[k] - v) * (u / l)));
    reste = u - l;
  }
  return out.map(([x, z, e], i) => {
    const [a, b] = [out[Math.max(0, i - 1)], out[Math.min(out.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [x, z, e, -(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
})();
export const LONGUEUR = (POINTS.length - 1) * PAS; // m
export const BOUTS = [POINTS[0], POINTS.at(-1)].map(([x, z]) => [x, z]);

// point à s mètres du départ, sur la voie donnée ; au-delà des bouts, tout droit
function pointA(s, voie, out) {
  const i = Math.max(0, Math.min(POINTS.length - 2, Math.floor(s / PAS)));
  const t = s / PAS - i;
  const [a, b] = [POINTS[i], POINTS[i + 1]];
  const v = (k) => a[k] + (b[k] - a[k]) * t;
  const e = voie * (a[2] + (b[2] - a[2]) * Math.max(0, Math.min(1, t)));
  out[0] = v(0) + v(3) * e;
  out[1] = v(1) + v(4) * e;
  return out;
}

// Place un navire en route à l'instant t (s) : x, z, cap, fondu (0 : disparu, 1 : entier) et courbure de son chemin (rad/m)
const [_a, _b, _c] = [[], [], []];
export function naviguer(n, t) {
  if (n.mouille) return n;
  const s = (((n.s0 + t * FLOTTE.vitesse + FLOTTE.flanerie * Math.sin(t * 0.011 + n.phase)) % LONGUEUR) + LONGUEUR) % LONGUEUR;
  pointA(s, n.voie, _a);
  pointA(s + 10, n.voie, _b);
  pointA(s - 10, n.voie, _c);
  n.s = s;
  [n.x, n.z] = _a;
  // l'avant et l'arrière suivent tous deux la route
  n.cap = Math.atan2(_b[0] - _c[0], _b[1] - _c[1]);
  const d = Math.atan2(_b[0] - _a[0], _b[1] - _a[1]) - Math.atan2(_a[0] - _c[0], _a[1] - _c[1]);
  n.courbe = Math.atan2(Math.sin(d), Math.cos(d)) / 10;
  n.fondu = Math.max(0, Math.min(1, Math.min(s, LONGUEUR - s) / FLOTTE.fondu));
  return n;
}

// Les navires : { x, z, cap, ech, phase, port, teinte, fondu, courbe, mouille } ; cap : rotation autour de Y
export function placer(F = FLOTTE) {
  const rand = mulberry32(F.graine);
  const ech = () => F.echelle[0] + (F.echelle[1] - F.echelle[0]) * rand();
  const route = Array.from({ length: F.nombre }, (_, i) => naviguer({
    s0: ((i + 0.5) / F.nombre) * LONGUEUR, voie: F.voies[i % F.voies.length], ech: ech(), phase: rand() * 20, port: i % 2 ? 'roulee' : 'gonflee', teinte: BOIS[i % 5],
  }, 0));
  const ancre = MOUILLAGES.map(([x, z, cap], i) => ({ x, z, cap, ech: ech(), phase: rand() * 20, port: 'serree', teinte: BOIS[(i * 2 + 1) % 5], fondu: 1, courbe: 0, mouille: true }));
  return [...route, ...ancre];
}

// tenus à jour par FlotteFleuve : collisions et dessin lisent les mêmes places
export const NAVIRES = FLOTTE.active ? placer() : [];

// Cercles qui arrêtent un nageur le long de la coque (r ≤ 4 m : navigation.js), par paires là où elle est plus large
export function cercles(n) {
  const [s, c] = [Math.sin(n.cap), Math.cos(n.cap)];
  return EAU.flatMap(([dz, demi]) => {
    const r = Math.min(3.6, demi * n.ech);
    const e = demi * n.ech - r;
    return (e > 0.1 ? [-e, e] : [0]).map((d) => ({ x: n.x + s * dz * n.ech + c * d, z: n.z + c * dz * n.ech - s * d, r }));
  });
}

// demi-largeur au plus large à la distance z du milieu (0 hors de la coque)
function demiA(z) {
  for (let i = 1; i < LARGE.length; i++) {
    const [[a, la], [b, lb]] = [LARGE[i - 1], LARGE[i]];
    if (z >= a && z <= b) return la + ((lb - la) * (z - a)) / (b - a);
  }
  return 0;
}

// Un point est-il dans la coque d'un navire (marge en m) ? Arrête le bateau du joueur (Sailing.js)
export function dansNavire(x, z, marge = 0) {
  for (const n of NAVIRES) {
    const [dx, dz] = [x - n.x, z - n.z];
    if (dx * dx + dz * dz > 900) continue;
    const [s, c] = [Math.sin(n.cap), Math.cos(n.cap)];
    const [long, trav] = [(dx * s + dz * c) / n.ech, Math.abs(dx * c - dz * s) / n.ech];
    const m = marge / n.ech;
    const demi = demiA(Math.max(LARGE[0][0], Math.min(LARGE.at(-1)[0], long)));
    if (long > LARGE[0][0] - m && long < LARGE.at(-1)[0] + m && trav < demi + m) return true;
  }
  return false;
}

// Le navire touché en (x, z) avance : direction [x, z] par laquelle s'écarter, vers le bord le plus proche ; null hors des coques
export function ecarter(x, z, marge = 0) {
  if (!dansNavire(x, z, marge)) return null;
  const n = NAVIRES.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
  const [s, c] = [Math.sin(n.cap), Math.cos(n.cap)];
  const cote = (x - n.x) * c - (z - n.z) * s < 0 ? -1 : 1;
  return [cote * c, -cote * s];
}

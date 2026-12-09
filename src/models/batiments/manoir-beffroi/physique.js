// Physique : manoir au beffroi (BAT-025).
// Données pures (le seul import, kit/salle.js, est pur lui aussi) : obstacles [[x, z, r]] en mètres,
// dans le repère du modèle (pied à l'origine, façade vers +Z). Le constructeur lit ici les cotes du corps
// de logis, du beffroi, des tourelles, des pignons, de la galerie, de la cheminée, du perron et de la
// salle, pour que la forme et ses obstacles ne divergent pas. Salle visitable : la grande salle est du
// rez, derrière la porte d'entrée (le pied du beffroi, l'ouest du rez, l'étage et la galerie ne sont pas
// accessibles).
import { obstaclesSalle, planchersSalle } from '../../kit/salle.js';
import { panToit, deuxPans, jusque, auDessus } from '../../kit/escalade.js';

// corps de logis : longueur (X), profondeur (Z), dessus du soubassement, plancher de l'étage, sablière
// haute (égout), pente du toit en degrés
export const CORPS = { L: 11, P: 6, Y0: 0.55, YE: 3.1, YS: 5.7, PENTE: 45 };
// faîtage (au milieu : le toit est retroussé, ses bouts se relèvent)
export const YF = CORPS.YS + (CORPS.P / 2) * Math.tan((CORPS.PENTE * Math.PI) / 180);

// beffroi carré au milieu de la façade : centre x, côté c, face avant en z1 (saillie sur la façade),
// dos en z0, niveaux (étage du haut, haut des murs sous le pavillon), pente du pavillon, débord
export const TOUR = { x: 0, c: 3.5, z1: CORPS.P / 2 + 0.5, z0: 0, Y3: 8.0, YT: 10.2, PENTE: 58, deb: 0.45 };
export const zTour = (TOUR.z0 + TOUR.z1) / 2;

// tourelles rondes posées en diagonale sur deux angles du corps (avant droit, arrière gauche) : rayon du
// fût, rayon du pied de pierre (à fruit, jusqu'à y0), haut du fût sous la poivrière, rayon (égout) et
// hauteur de la poivrière
export const TOURELLE = { r: 1.35, rp: 1.52, y0: 1.15, ye: 6.5, rc: 1.78, hc: 4.2 };
export const TOURELLES = [[CORPS.L / 2, CORPS.P / 2], [-CORPS.L / 2, -CORPS.P / 2]];

// pignons sur rue (face +1 : façade, −1 : arrière) : centre x, demi-largeur, pente
export const PIGNONS = [
  { face: 1, x: -3.25, w: 1.25, pente: 55 },
  { face: 1, x: 3.0, w: 1.15, pente: 55 },
  { face: -1, x: -2.4, w: 1.4, pente: 55 },
];

// galerie de l'étage, en équerre : le long de la façade (de x0 à x1) et du pignon ouest (de z0 à z1),
// saillie ext sur le mur
export const GALERIE = { ext: 1.25, x0: -CORPS.L / 2, x1: CORPS.L / 2 - TOURELLE.r - 0.05, z0: -CORPS.P / 2 + TOURELLE.r + 0.05, z1: CORPS.P / 2 };

// porte d'entrée sous le pignon droit, perron de quatre marches entre deux murets
export const PERRON = { x: 3.0, marches: 4, giron: 0.36, larg: 1.5 };
// cheminée de pierre sur le pan arrière : centre, section, haut
export const CHEMINEE = { x: 2.3, z: -1.25, w: 0.95, d: 0.8, h: YF + 1.45 };

// salle du rez (kit/salle.js) : de la cloison contre le pied du beffroi (x0) au pignon est, sur toute la
// profondeur ; murs de 0,2 m, plafond sous le plancher de l'étage ; la tourelle d'angle avant entre dans
// le coin (renflement rond). Baies vues du dedans : vitres des fenêtres moins 2 cm de chaque côté, vitre
// claire du dedans (le verre lumineux du dehors est un simple plan) ; porte cintrée de l'entrée, gond à
// l'ouest, ouverte à 105°
const EP = 0.2;
const LUMIERE = '#fbe3b0';
const fen = (cote, u) => ({ cote, u, w: 0.57, v0: 1.415, v1: 2.185, vitre: LUMIERE });
export const SALLE = {
  x0: TOUR.c / 2 + 0.1, x1: CORPS.L / 2 - EP, z0: -CORPS.P / 2 + EP, z1: CORPS.P / 2 - EP, y0: CORPS.Y0, y1: CORPS.YE - 0.1,
  ext: { S: CORPS.P / 2, N: -CORPS.P / 2, E: CORPS.L / 2, O: TOUR.c / 2 },
  baies: [
    { cote: 'S', u: PERRON.x, w: 1.0, v0: CORPS.Y0, v1: CORPS.Y0 + 1.5, arc: true, porte: true },
    fen('E', 0.4), fen('E', -2.0), fen('N', 4.3), fen('N', 2.25),
  ],
  porte: { cote: 'S', u: PERRON.x, w: 1.0, gond: -1, plan: CORPS.P / 2 + 0.03, angle: (105 * Math.PI) / 180 },
};
// rayon des cercles de l'enceinte et de la porte fermée
export const RMUR = 0.3;

// atelier de l'horloger (meubles de la salle, index.js) : établi sous la fenêtre nord (milieu x, z, longueur,
// profondeur), étagère du mur ouest (de z0 à z1, profondeur), comtoise (z), vitrine du mur est (milieu z,
// longueur, profondeur), tabouret ; les deux coins du fond restent atteignables (tests/interieurs.test.js)
export const ATELIER = {
  etabli: { x: 3.95, z: SALLE.z0 + 0.28, l: 1.9, p: 0.56 },
  etagere: { z0: -2.25, z1: -0.97, p: 0.3 },
  comtoise: { z: -0.64 },
  vitrine: { z: 0.35, l: 1.6, p: 0.42 },
  tabouret: [3.6, -1.95],
};

const r2 = (v) => Math.round(v * 100) / 100;
// chaîne de cercles de rayon r de (x0, z0) à (x1, z1), espacés de pas au plus (sans trou si pas < r √2)
function chaine(x0, z0, x1, z1, r, pas) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / pas));
  return Array.from({ length: n + 1 }, (_, i) => [r2(x0 + ((x1 - x0) * i) / n), r2(z0 + ((z1 - z0) * i) / n), r]);
}

// murs : une enceinte de cercles de 0,3 m tous les 0,4 m, centrés dans l'épaisseur des moellons du
// soubassement, coupée au droit de la porte d'entrée (les cercles de la porte fermée et du vantail ouvert
// sont ajoutés par le jeu) ; la façade contourne la saillie du beffroi, les tourelles ont leur propre
// cercle ; la cloison ouest de la salle (contre le pied du beffroi) a sa chaîne (kit/salle.js)
function murs() {
  const [x, z] = [CORPS.L / 2 + 0.06, CORPS.P / 2 + 0.06];
  const rt = TOURELLE.r;
  const xt = TOUR.c / 2 + 0.06;
  const zt = TOUR.z1 + 0.06;
  return [
    ...chaine(-x, z, -xt, z, 0.3, 0.4), ...chaine(-xt, zt, xt, zt, 0.3, 0.4),
    // façade est du beffroi : coupée au droit de la porte d'entrée (le bord du cercle au bord de la baie)
    ...chaine(xt, z, PERRON.x - 0.5 - RMUR, z, RMUR, 0.4), ...chaine(PERRON.x + 0.5 + RMUR, z, x - rt, z, RMUR, 0.4),
    ...chaine(-xt, z + 0.2, -xt, zt - 0.2, 0.3, 0.4), ...chaine(xt, z + 0.2, xt, zt - 0.2, 0.3, 0.4),
    ...chaine(-x + rt, -z, x, -z, 0.3, 0.4),
    ...chaine(-x, -z + rt, -x, z - 0.4, 0.3, 0.4), ...chaine(x, -z + 0.4, x, z - rt, 0.3, 0.4),
  ];
}

// --- escalade (kit/escalade.js) : cotes du constructeur (index.js), jamais dans le maillage ---------------
const DEB = 0.45; // débord des égouts et des rives
const XT = CORPS.L / 2 + DEB;
const ZT = CORPS.P / 2 + DEB;
const COURBE = 0.5; // bouts du faîtage relevés
const dTuile = 0.06 * Math.SQRT2;
const yEgout = YF - ZT + dTuile;
const yRive = (z) => YF - Math.abs(z) + COURBE * (1 - Math.abs(z) / ZT) + dTuile;
const HMUR = 5; // murs et porte : jusque sous l'égout ; beffroi et tourelles sans limite
const HBAS = 2.7; // le reste : jusque sous la galerie
// beffroi et souche de cheminée au-dessus du toit
const surToit = auDessus(HMUR, [
  ...chaine(-1.65, 0.1, 1.65, 0.1, 0.5, 0.5), ...chaine(-1.65, 0.6, -1.65, TOUR.z1 - 0.4, 0.5, 0.5), ...chaine(1.65, 0.6, 1.65, TOUR.z1 - 0.4, 0.5, 0.5),
  [CHEMINEE.x, CHEMINEE.z, 0.52],
]);
export const ESCALADE = {
  hautPorte: HMUR,
  obstacles: surToit,
  murs: [
    // façade arrière : à droite du tonneau, et entre lui et le pignon
    { a: [1.9, -CORPS.P / 2], b: [5.15, -CORPS.P / 2], n: [0, -1], bas: 0, ya: yEgout, yb: yEgout, debord: DEB + 0.05, pente: 1 },
    { a: [-0.4, -CORPS.P / 2], b: [0.35, -CORPS.P / 2], n: [0, -1], bas: 0, ya: yEgout, yb: yEgout, debord: DEB + 0.05, pente: 1 },
    // pignon est, de part et d'autre du faîtage, jusqu'à la tourelle
    { a: [CORPS.L / 2, -2.7], b: [CORPS.L / 2, -0.15], n: [1, 0], bas: 0, ya: yRive(2.7), yb: yRive(0.15), debord: DEB + 0.05, pente: 0, sous: 0.25 },
    { a: [CORPS.L / 2, 0.15], b: [CORPS.L / 2, 0.85], n: [1, 0], bas: 0, ya: yRive(0.15), yb: yRive(0.85), debord: DEB + 0.05, pente: 0, sous: 0.25 },
  ],
  // toit du corps, pignons, plancher de la galerie (ouest, puis façade)
  toits: [
    ...deuxPans('x', 0, -XT, XT, ZT, YF, 1, { courbe: { c: [0, 0], demi: XT, k: COURBE } }),
    ...PIGNONS.flatMap(({ face, x, w, pente }) => {
      const k = Math.tan((pente * Math.PI) / 180);
      const y = CORPS.YS + w * k;
      const [a, b] = [face * (YF - y - 0.1), face * (CORPS.P / 2 + 0.35)];
      return deuxPans('z', x, Math.min(a, b), Math.max(a, b), w + 0.3, y + COURBE * (x / XT) ** 2 * ((y - CORPS.YS) / (YF - CORPS.YS)), k);
    }),
    panToit(GALERIE.x0, (GALERIE.z0 + GALERIE.z1 + GALERIE.ext) / 2, GALERIE.x0 - GALERIE.ext, (GALERIE.z0 + GALERIE.z1 + GALERIE.ext) / 2, GALERIE.z1 + GALERIE.ext - GALERIE.z0, 3.2, 0, { tuile: 0 }),
    panToit((GALERIE.x0 + GALERIE.x1) / 2, GALERIE.z1, (GALERIE.x0 + GALERIE.x1) / 2, GALERIE.z1 + GALERIE.ext, GALERIE.x1 - GALERIE.x0, 3.2, 0, { tuile: 0 }),
  ],
};

export default {
  salle: SALLE,
  escalade: ESCALADE,
  // planchers : salle et passage de la porte (kit/salle.js) ; perron : ses quatre marches de 14 cm, qui se
  // chevauchent de quelques centimètres (aucun trou entre deux marches) ; la troisième commence à 3,39 m, au
  // droit de sa contremarche (avant le 05/12/2026, à 3,31 m, son bout frôlait le pied de la porte)
  decks: () => [
    ...planchersSalle(SALLE),
    ...[[1.5, 4.03, 4.44], [1.42, 3.67, 4.1], [1.34, 3.39, 3.74], [1.26, 2.95, 3.41]].map(([w, za, zb], k) => ({
      x0: PERRON.x, z0: zb, x1: PERRON.x, z1: za, w, y0: (CORPS.Y0 / 4) * (k + 1), y1: (CORPS.Y0 / 4) * (k + 1),
    })),
  ],
  obstacles: () => {
    const zP = CORPS.P / 2;
    const { x: xp, marches, giron, larg } = PERRON;
    const dP = marches * giron;
    return [
      // le bas du beffroi monte jusqu'en haut
      ...murs().map((o) => (o[1] > 0 && Math.abs(o[0]) < TOUR.c / 2 + 0.1 ? o : [...o, HMUR])),
      ...jusque(HMUR, obstaclesSalle(SALLE, { r: 0.2, cotes: ['O'] })),
      // tourelles : pied de pierre à fruit et ses moellons en saillie
      ...TOURELLES.map(([x, z]) => [x, z, TOURELLE.rp + 0.1]),
      ...jusque(HBAS, [
      // murets du perron (ses quatre marches de 14 cm se montent)
      [xp - larg / 2 - 0.12, zP + 0.3, 0.16], [xp - larg / 2 - 0.12, zP + dP - 0.25, 0.16],
      [xp + larg / 2 + 0.12, zP + 0.3, 0.16], [xp + larg / 2 + 0.12, zP + dP - 0.25, 0.16],
      // abords : tonneaux, caisses, bûcher, banc sous la galerie
      [-4.6, zP + 0.55, 0.33], [-3.95, zP + 0.5, 0.33], [1.15, -zP - 0.5, 0.42], [-5.98, -1.2, 0.32], [-5.98, -0.8, 0.32], [-5.85, 1.05, 0.33],
      [-3.08, zP + 0.28, 0.22], [-2.42, zP + 0.28, 0.22],
      // atelier : établi, étagère, comtoise, vitrine, tabouret
      ...[3.25, 3.7, 4.2, 4.65].map((x) => [x, ATELIER.etabli.z, 0.27]),
      ...chaine(SALLE.x0 + 0.15, ATELIER.etagere.z0 + 0.12, SALLE.x0 + 0.15, ATELIER.etagere.z1 - 0.1, 0.17, 0.22),
      [SALLE.x0 + 0.17, ATELIER.comtoise.z, 0.2],
      ...chaine(SALLE.x1 - 0.21, ATELIER.vitrine.z - ATELIER.vitrine.l / 2 + 0.12, SALLE.x1 - 0.21, ATELIER.vitrine.z + ATELIER.vitrine.l / 2 - 0.12, 0.24, 0.3),
      [...ATELIER.tabouret, 0.16],
      ]),
    ];
  },
};

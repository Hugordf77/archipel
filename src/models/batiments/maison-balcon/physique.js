// Physique : maison au balcon (BAT-023).
// Données pures (le seul import, kit/salle.js, est pur lui aussi) : obstacles [[x, z, r]] en mètres,
// dans le repère du modèle (pied à l'origine, façade vers +Z). Le constructeur lit ici les cotes du corps
// de logis, du porche, de l'appentis, du balcon, de la cheminée et de la salle, pour que la forme et ses
// obstacles ne divergent pas. Rez-de-chaussée visitable : murs en chaînes de cercles coupées à la porte,
// planchers de la salle et du perron (le balcon et l'étage ne sont pas accessibles).
import { obstaclesSalle, planchersSalle } from '../../kit/salle.js';
import { panToit, deuxPans, jusque } from '../../kit/escalade.js';

// corps de logis : longueur (X), profondeur (Z), dessus du soubassement, plancher de l'étage, sablière
// haute (égout), pente du toit en degrés
export const CORPS = { L: 6, P: 4.8, Y0: 0.5, YE: 2.65, YS: 4.4, PENTE: 50 };
// faîtage (au milieu : le toit est creusé, ses bouts se relèvent)
export const YF = CORPS.YS + (CORPS.P / 2) * Math.tan((CORPS.PENTE * Math.PI) / 180);

// porche de façade : appentis de x0 à x1 (haut contre le mur, saillie ext), poteaux (x), coupé au droit
// de la porte (x : porte) par un petit pignon de demi-largeur wa
export const PORCHE = { x0: -3.42, x1: 1.4, haut: 3.35, ext: 1.55, poteaux: [-3.28, -0.42, 1.32], porte: 0.45, wa: 0.87 };
export const zPorche = CORPS.P / 2 + PORCHE.ext - 0.12;

// appentis contre le pignon ouest : étendue en Z, haut du pan contre le mur, saillie, poteaux (z)
export const APPENTIS = { sx: -1, z0: -2.4, z1: -0.25, haut: 3.05, ext: 1.4, poteaux: [-2.15, -0.5] };
export const poteauX = ({ sx, ext }) => sx * (CORPS.L / 2 + ext - 0.12);

// balcon de l'étage contre le pignon est : étendue en Z, saillie
export const BALCON = { z0: 0.45, z1: 2.4, ext: 1.0 };
// cheminée de pierre contre le pignon est : centre en Z, pied (w0 × d0, jusqu'à h0), fût (w1 × d1), haut
export const CHEMINEE = { z: -0.35, w0: 1.4, d0: 0.86, h0: 1.8, w1: 1.0, d1: 0.72, h: 8.25 };

// salle du rez (kit/salle.js) : murs de 0,2 m, plafond sous le plancher de l'étage ; baies vues du dedans
// (vitres des fenêtres moins 2 cm de chaque côté, vitre claire du dedans) ; porte cintrée de la façade,
// gond à l'ouest, ouverte à 105°
const EP = 0.2;
const CIEL = '#cfe1e6';
export const SALLE = {
  x0: -CORPS.L / 2 + EP, x1: CORPS.L / 2 - EP, z0: -CORPS.P / 2 + EP, z1: CORPS.P / 2 - EP, y0: CORPS.Y0, y1: CORPS.YE - 0.1,
  ext: { S: CORPS.P / 2, N: -CORPS.P / 2, E: CORPS.L / 2, O: -CORPS.L / 2 },
  baies: [
    { cote: 'S', u: PORCHE.porte, w: 1.0, v0: CORPS.Y0, v1: CORPS.Y0 + 1.35, arc: true, porte: true },
    { cote: 'S', u: -1.5, w: 0.7, v0: 1.21, v1: 2.03, vitre: CIEL },
    { cote: 'E', u: -1.85, w: 0.4, v0: 1.35, v1: 1.89, vitre: CIEL },
    { cote: 'O', u: 1.3, w: 0.6, v0: 1.235, v1: 2.005, vitre: CIEL },
  ],
  porte: { cote: 'S', u: PORCHE.porte, w: 1.0, gond: -1, plan: CORPS.P / 2 + 0.03, angle: (105 * Math.PI) / 180 },
  decal: 0.1,
};
// rayon des cercles des murs (axe au nu extérieur) : ils couvrent aussi le soubassement de moellons
export const RMUR = 0.3;

// --- escalade (kit/escalade.js) : cotes du constructeur (index.js), jamais dans le maillage ---------------
const DEB = 0.45; // débord des égouts et des rives
const XT = CORPS.L / 2 + DEB;
const ZT = CORPS.P / 2 + DEB;
const PENTE = Math.tan((CORPS.PENTE * Math.PI) / 180);
const COURBE = 0.42; // bouts du faîtage relevés
const T30 = Math.tan(Math.PI / 6);
const LUCARNE = { y: 7.025, yb: 6.2, d: 0.735, z: 1.45 }; // au-dessus de la porte
const dTuile = 0.06 * Math.hypot(1, PENTE);
const yEgout = YF - ZT * PENTE + dTuile;
const yRive = (z) => YF - Math.abs(z) * PENTE + COURBE * (1 - Math.abs(z) / ZT) + dTuile;
const HMUR = 3.6; // murs et porte : jusque sous l'égout
const HBAS = 2; // le reste : jusque sous le bas du porche et de l'appentis ; cheminée sans limite
export const ESCALADE = {
  hautPorte: HMUR,
  // devant de la lucarne, pour qui marche sur le toit
  obstacles: [[PORCHE.porte, LUCARNE.z - 0.45, 0.45, LUCARNE.yb, 4.5]],
  murs: [
    // façade arrière ; façade avant, à droite du porche
    { a: [-2.7, -CORPS.P / 2], b: [2.7, -CORPS.P / 2], n: [0, -1], bas: 0, ya: yEgout, yb: yEgout, debord: DEB + 0.05, pente: PENTE },
    { a: [1.85, CORPS.P / 2], b: [2.7, CORPS.P / 2], n: [0, 1], bas: 0, ya: yEgout, yb: yEgout, debord: DEB + 0.05, pente: PENTE },
    // pignon ouest, devant l'appentis ; pignon est, derrière la cheminée
    { a: [-CORPS.L / 2, 0.15], b: [-CORPS.L / 2, 2.1], n: [-1, 0], bas: 0, ya: yRive(0.15), yb: yRive(2.1), debord: DEB + 0.05, pente: 0, sous: 0.25 },
    { a: [CORPS.L / 2, -2.1], b: [CORPS.L / 2, -1.5], n: [1, 0], bas: 0, ya: yRive(2.1), yb: yRive(1.5), debord: DEB + 0.05, pente: 0, sous: 0.25 },
  ],
  // toit principal, lucarne, porche et son petit pignon, appentis, plancher du balcon
  toits: [
    ...deuxPans('x', 0, -XT, XT, ZT, YF, PENTE, { courbe: { c: [0, 0], demi: XT, k: COURBE } }),
    ...deuxPans('z', PORCHE.porte, 0.1, LUCARNE.z + 0.22, LUCARNE.d, LUCARNE.y, 1),
    panToit((PORCHE.x0 + PORCHE.x1) / 2, CORPS.P / 2, (PORCHE.x0 + PORCHE.x1) / 2, CORPS.P / 2 + PORCHE.ext + 0.12, PORCHE.x1 - PORCHE.x0, PORCHE.haut, T30),
    ...deuxPans('z', PORCHE.porte, CORPS.P / 2, CORPS.P / 2 + PORCHE.ext + 0.15, PORCHE.wa + 0.12, 3.4, 0.95 / PORCHE.wa),
    panToit(-CORPS.L / 2, (APPENTIS.z0 + APPENTIS.z1) / 2, -CORPS.L / 2 - APPENTIS.ext - 0.15, (APPENTIS.z0 + APPENTIS.z1) / 2, APPENTIS.z1 - APPENTIS.z0, APPENTIS.haut, T30),
    panToit(CORPS.L / 2, (BALCON.z0 + BALCON.z1) / 2, CORPS.L / 2 + BALCON.ext, (BALCON.z0 + BALCON.z1) / 2, BALCON.z1 - BALCON.z0, CORPS.YE + 0.1, 0, { tuile: 0 }),
  ],
};

// murs : cercles le long de l'axe des murs (salle, kit/salle.js), coupés au droit de la porte (les
// cercles de la porte fermée et du vantail ouvert sont ajoutés par le jeu)
export default {
  salle: SALLE,
  escalade: ESCALADE,
  // planchers : salle et passage de la porte (kit/salle.js) ; perron : ses trois marches de 17 cm, qui se
  // chevauchent de quelques centimètres (aucun trou entre deux marches)
  decks: () => [
    ...planchersSalle(SALLE),
    ...[[1.6, 3.05, 3.43], [1.48, 2.7, 3.1], [1.36, 2.38, 2.75]].map(([w, za, zb], k) => ({
      x0: PORCHE.porte, z0: zb, x1: PORCHE.porte, z1: za, w, y0: (CORPS.Y0 / 3) * (k + 1), y1: (CORPS.Y0 / 3) * (k + 1),
    })),
  ],
  obstacles: () => {
    const xo = poteauX(APPENTIS);
    const xc = CORPS.L / 2 + CHEMINEE.d0 / 2;
    const zp = PORCHE.porte;
    return [
      ...jusque(HMUR, obstaclesSalle(SALLE, { r: RMUR })),
      // cheminée de pierre contre le pignon est
      [xc, CHEMINEE.z - 0.38, 0.45], [xc, CHEMINEE.z + 0.38, 0.45],
      ...jusque(HBAS, [
      // porche : poteaux, joues de pierre du perron (ses trois marches de 17 cm se montent), tonneau et seau
      ...PORCHE.poteaux.map((x) => [x, zPorche, 0.17]),
      [zp - 0.86, CORPS.P / 2 + 0.25, 0.16], [zp - 0.86, CORPS.P / 2 + 0.62, 0.16],
      [zp + 0.86, CORPS.P / 2 + 0.25, 0.16], [zp + 0.86, CORPS.P / 2 + 0.62, 0.16],
      [-2.72, CORPS.P / 2 + 0.48, 0.33], [-2.2, CORPS.P / 2 + 0.34, 0.2],
      // appentis ouest : poteaux, tonneau
      ...APPENTIS.poteaux.map((z) => [xo, z, 0.18]), [-3.62, -1.7, 0.33],
      ]),
    ];
  },
};

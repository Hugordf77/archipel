// Maison d'essai (tests seulement, absente du jeu) : physique de l'ancienne maison à colombages BAT-022, retirée le 23/12/2026.
// Données pures (imports purs eux aussi : kit/salle.js, kit/escalade.js) : obstacles [[x, z, r, haut?]] en mètres,
// dans le repère du modèle (pied à l'origine, façade vers +Z). Le constructeur lit ici les cotes du corps
// de logis et de la salle, pour que la forme et ses obstacles ne divergent pas. Rez-de-chaussée
// visitable : murs en chaînes de cercles coupées à la porte, planchers de la salle et du perron.
import { obstaclesSalle, planchersSalle } from '../../src/models/kit/salle.js';
import { panToit, deuxPans, jusque } from '../../src/models/kit/escalade.js';

// corps de logis : longueur (X), profondeur (Z), dessus du soubassement, sablière haute, faîtage
export const CORPS = { L: 6, P: 4.6, Y0: 0.55, YS: 3.0, YF: 5.3 };

// salle du rez (kit/salle.js) : murs de 0,2 m, plafond sous la sablière ; baies vues du dedans (vitres
// des fenêtres moins 2 cm de chaque côté) ; porte cintrée de la façade, gond à l'ouest, ouverte à 105°
const EP = 0.2;
export const SALLE = {
  x0: -CORPS.L / 2 + EP, x1: CORPS.L / 2 - EP, z0: -CORPS.P / 2 + EP, z1: CORPS.P / 2 - EP, y0: CORPS.Y0, y1: 2.85,
  ext: { S: CORPS.P / 2, N: -CORPS.P / 2, E: CORPS.L / 2, O: -CORPS.L / 2 },
  baies: [
    { cote: 'S', u: 0, w: 1.06, v0: CORPS.Y0, v1: 1.92, arc: true, porte: true },
    { cote: 'S', u: -1.95, w: 0.7, v0: 1.43, v1: 2.21 },
    { cote: 'S', u: 1.95, w: 0.7, v0: 1.43, v1: 2.21 },
    { cote: 'N', u: -1.48, w: 0.66, v0: 1.43, v1: 2.21 },
    { cote: 'O', u: 0, w: 0.7, v0: 1.43, v1: 2.21 },
    { cote: 'E', u: -1.5, w: 0.58, v0: 1.44, v1: 2.2 },
  ],
  porte: { cote: 'S', u: 0, w: 1.06, gond: -1, plan: CORPS.P / 2, angle: (105 * Math.PI) / 180 },
  decal: 0.12,
};
// rayon des cercles des murs (axe au milieu de l'épaisseur) : ils couvrent aussi le soubassement saillant
export const RMUR = 0.32;

// appentis contre les pignons (sx : −1 ouest, +1 est) : étendue en Z, haut du pan contre le mur, saillie,
// poteaux (z) ; les poteaux sont à 0,12 m en retrait du bord du pan
export const APPENTIS = {
  ouest: { sx: -1, z0: -2.4, z1: -0.1, haut: 2.95, ext: 1.6, poteaux: [-2.15, -0.35] },
  est: { sx: 1, z0: -2.4, z1: -0.72, haut: 2.75, ext: 1.35, poteaux: [-2.15, -0.9] },
};
export const poteauX = ({ sx, ext }) => sx * (CORPS.L / 2 + ext - 0.12);

const r2 = (v) => Math.round(v * 100) / 100;
// chaîne de cercles de rayon r de (x0, z0) à (x1, z1), espacés de pas au plus (sans trou si pas < r √2)
function chaine(x0, z0, x1, z1, r, pas) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / pas));
  return Array.from({ length: n + 1 }, (_, i) => [r2(x0 + ((x1 - x0) * i) / n), r2(z0 + ((z1 - z0) * i) / n), r]);
}

// --- escalade (murs, bords de toit, toits) : cotes du constructeur (index.js), jamais dans le maillage ------
// Dessus des tuiles : les rangs en dents de scie sortent de 2,5 à 9 cm du plan du pan (mesuré le long de n)
const TUILE = 0.06;
const DEB = 0.42; // débord des égouts
const XT = CORPS.L / 2 + 0.4; // rives du toit principal
const RUE = { w: 1.7, y: 5.75, z0: -0.62, z1: CORPS.P / 2 + 0.56, deb: 0.35 }; // toit du pignon sur rue
const AUVENT = { w: 1.12, haut: 3.2, pente: 0.65, z0: CORPS.P / 2, z1: CORPS.P / 2 + 0.95 };
// dessus du toit principal à la profondeur z
const yToit = (z) => CORPS.YF - Math.abs(z) + TUILE * Math.SQRT2;
// hauteurs (m) sous lesquelles les obstacles comptent : murs et portes jusque sous l'égout, le reste (tonneaux,
// caisses, clôtures, poteaux) jusque sous le bas des appentis ; la cheminée dépasse du toit : sans limite
const HMUR = 2.4;
const HBAS = 1.85;

export const ESCALADE = {
  hautPorte: HMUR,
  // Pans de mur grimpables : segment a → b au nu du mur [x, z], normale n vers le dehors, bas, dessus du bord du
  // toit au droit de a et de b (ya, yb), débord (du nu au bout des tuiles), pente du toit depuis le bord vers
  // l'intérieur. Le corps tient entre a et b (marges comprises) : ni appentis, ni cheminée, ni auvent.
  murs: [
    // façade arrière, sous l'égout
    { a: [-2.7, -CORPS.P / 2], b: [2.7, -CORPS.P / 2], n: [0, -1], bas: 0, ya: yToit(CORPS.P / 2 + DEB), yb: yToit(CORPS.P / 2 + DEB), debord: DEB + 0.05, pente: 1 },
    // façade avant, de part et d'autre du pignon sur rue (derrière les clôtures : en sautant par-dessus)
    ...[-1, 1].map((s) => ({ a: [s * 2.4, CORPS.P / 2], b: [s * 2.85, CORPS.P / 2], n: [0, 1], bas: 0, ya: yToit(CORPS.P / 2 + DEB), yb: yToit(CORPS.P / 2 + DEB), debord: DEB + 0.05, pente: 1, portee: 0.85 })),
    // pignon ouest, devant l'appentis ; pignon est, entre la cheminée et la lanterne : le bord suit la rive, à 45°
    { a: [-CORPS.L / 2, 0.25], b: [-CORPS.L / 2, 2], n: [-1, 0], bas: 0, ya: yToit(0.25), yb: yToit(2), debord: 0.45, pente: 0, sous: 0.25 },
    { a: [CORPS.L / 2, 0.95], b: [CORPS.L / 2, 1.15], n: [1, 0], bas: 0, ya: yToit(0.95), yb: yToit(1.15), debord: 0.45, pente: 0, sous: 0.25 },
  ],
  // toit principal, pignon sur rue, auvent de la porte, appentis
  toits: [
    ...deuxPans('x', 0, -XT, XT, CORPS.P / 2 + DEB, CORPS.YF, 1),
    ...deuxPans('z', 0, RUE.z0, RUE.z1, RUE.w + RUE.deb, RUE.y, (RUE.y - CORPS.YS) / RUE.w),
    ...deuxPans('z', 0, AUVENT.z0, AUVENT.z1, AUVENT.w, AUVENT.haut, AUVENT.pente),
    ...Object.values(APPENTIS).map(({ sx, z0, z1, haut, ext }) => panToit((sx * CORPS.L) / 2, (z0 + z1) / 2, sx * (CORPS.L / 2 + ext + 0.15), (z0 + z1) / 2, z1 - z0, haut, Math.tan(Math.PI / 6))),
  ],
};

// murs : cercles de 0,24 m le long de l'axe des murs (salle, kit/salle.js), coupés au droit de la porte
// (les cercles de la porte fermée et du vantail ouvert sont ajoutés par le jeu) ; puis cheminée,
// appentis, tonneaux, caisses et clôtures
export default {
  salle: SALLE,
  escalade: ESCALADE,
  // planchers : salle et passage de la porte (kit/salle.js) ; perron : ses deux marches de 19 cm et le
  // seuil de pierre, qui se chevauchent de quelques centimètres (le joueur monte seul une marche de moins de
  // 0,4 m sur un plancher ; aucun trou entre deux marches)
  decks: () => [
    ...planchersSalle(SALLE),
    { x0: 0, z0: CORPS.P / 2 + 0.98, x1: 0, z1: CORPS.P / 2 + 0.52, w: 1.7, y0: 0.19, y1: 0.19 },
    { x0: 0, z0: CORPS.P / 2 + 0.57, x1: 0, z1: CORPS.P / 2 + 0.15, w: 1.45, y0: 0.375, y1: 0.375 },
    { x0: 0, z0: CORPS.P / 2 + 0.2, x1: 0, z1: CORPS.P / 2 - 0.02, w: 1.1, y0: CORPS.Y0, y1: CORPS.Y0 },
  ],
  obstacles: () => {
    const [xo, xe] = [poteauX(APPENTIS.ouest), poteauX(APPENTIS.est)];
    return [
      ...jusque(HMUR, obstaclesSalle(SALLE, { r: RMUR })),
      // cheminée de pierre contre le pignon est
      [3.4, -0.25, 0.42], [3.4, 0.25, 0.42],
      ...jusque(HBAS, [
      // tonneaux et caisses de la façade (le perron, de deux marches de 19 cm, se monte)
      [-1.32, 2.98, 0.33], [-0.95, 2.72, 0.26], [1.08, 2.78, 0.3], [3.38, 2.2, 0.33],
      // appentis ouest : poteaux et garde-corps, lanterne pendue, tonneau, caisse
      ...chaine(xo, -2.15, xo, -1.25, 0.18, 0.3), [xo, -0.35, 0.18], [xo, -0.62, 0.18], [-3.62, -1.72, 0.33], [-3.5, -0.8, 0.3],
      // appentis est : poteaux, aisseliers et lanterne, tonneau, caisse
      ...chaine(xe, -2.15, xe, -0.9, 0.2, 0.3), [3.62, -1.82, 0.33], [3.62, -1.08, 0.28],
      // clôtures de la façade : à gauche en équerre, à droite droite
      ...chaine(-1.75, 2.9, -3.9, 2.9, 0.18, 0.3), ...chaine(-3.9, 2.6, -3.9, 1.3, 0.18, 0.3), ...chaine(1.75, 2.9, 3.0, 2.9, 0.18, 0.3),
      ]),
    ];
  },
};

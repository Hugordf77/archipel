// Physique : maison à colombages (BAT-022).
// Données pures (le seul import, kit/salle.js, est pur lui aussi) : obstacles [[x, z, r]] en mètres,
// dans le repère du modèle (pied à l'origine, façade vers +Z). Le constructeur lit ici les cotes du corps
// de logis et de la salle, pour que la forme et ses obstacles ne divergent pas. Rez-de-chaussée
// visitable : murs en chaînes de cercles coupées à la porte, planchers de la salle et du perron.
import { obstaclesSalle, planchersSalle } from '../../kit/salle.js';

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

// murs : cercles de 0,24 m le long de l'axe des murs (salle, kit/salle.js), coupés au droit de la porte
// (les cercles de la porte fermée et du vantail ouvert sont ajoutés par le jeu) ; puis cheminée,
// appentis, tonneaux, caisses et clôtures
export default {
  salle: SALLE,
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
      ...obstaclesSalle(SALLE, { r: RMUR }),
      // cheminée de pierre contre le pignon est
      [3.4, -0.25, 0.42], [3.4, 0.25, 0.42],
      // tonneaux et caisses de la façade (le perron, de deux marches de 19 cm, se monte)
      [-1.32, 2.98, 0.33], [-0.95, 2.72, 0.26], [1.08, 2.78, 0.3], [3.38, 2.2, 0.33],
      // appentis ouest : poteaux et garde-corps, lanterne pendue, tonneau, caisse
      ...chaine(xo, -2.15, xo, -1.25, 0.18, 0.3), [xo, -0.35, 0.18], [xo, -0.62, 0.18], [-3.62, -1.72, 0.33], [-3.5, -0.8, 0.3],
      // appentis est : poteaux, aisseliers et lanterne, tonneau, caisse
      ...chaine(xe, -2.15, xe, -0.9, 0.2, 0.3), [3.62, -1.82, 0.33], [3.62, -1.08, 0.28],
      // clôtures de la façade : à gauche en équerre, à droite droite
      ...chaine(-1.75, 2.9, -3.9, 2.9, 0.18, 0.3), ...chaine(-3.9, 2.6, -3.9, 1.3, 0.18, 0.3), ...chaine(1.75, 2.9, 3.0, 2.9, 0.18, 0.3),
    ];
  },
};

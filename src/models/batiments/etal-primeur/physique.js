// Physique : étal du primeur (BAT-026).
// Données pures, sans import (lisibles par le Worker) : obstacles [[x, z, r]] en mètres, dans le
// repère du modèle (pied à l'origine, face des clients vers +Z). Le constructeur lit ici les cotes du
// comptoir, des poteaux et de l'auvent, pour que la forme et ses obstacles ne divergent pas.

// comptoir : largeur (X), profondeur (Z), centre en Z, hauteur du plateau
export const COMPTOIR = { L: 2.4, P: 0.78, z: 0.24, h: 0.94 };
// poteaux : x (±), z avant et arrière, hauteurs avant et arrière (l'auvent penche vers les clients)
export const POTEAUX = { x: 1.22, zav: 0.98, zar: -0.72, hav: 2.22, har: 2.56 };
// auvent rayé : débords devant et derrière, nombre de bandes, flèche du creux
export const AUVENT = { av: 0.2, ar: 0.16, bandes: 8, creux: 0.06 };

// chaîne de cercles le long du comptoir (pas 0,62 < r √2 : sans trou), un cercle par poteau, un pour les
// cagettes, le sac et l'ardoise posés autour ; tresse d'ail et lanterne pendent à 1,7 m : on passe dessous
const r2 = (v) => Math.round(v * 100) / 100;
const comptoir = [-1.5, -0.5, 0.5, 1.5].map((k) => [r2(k * 0.62), COMPTOIR.z, 0.48]);
const poteaux = [POTEAUX.zav, POTEAUX.zar].flatMap((z) => [-1, 1].map((sx) => [sx * POTEAUX.x, z, 0.12]));
export default {
  obstacles: [...comptoir, ...poteaux, [-1.62, 0.28, 0.32], [1.6, 0.42, 0.3], [0.98, 1.42, 0.25]],
};

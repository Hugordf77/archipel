// Physique : fontaine de la place (STR-029).
// Données pures, sans import (lisibles par le Worker) : obstacles [[x, z, r]] en mètres, dans le
// repère du modèle (pied à l'origine, face vers +Z). Le constructeur lit ici les cotes du bassin et des
// vasques, pour que la forme et ses obstacles ne divergent pas.

// bassin octogonal : rayon du mur extérieur (aux sommets), rayon intérieur, dessus de la margelle, plan
// d'eau ; marche tout autour (rayon, hauteur)
export const BASSIN = { R: 1.5, ri: 1.22, haut: 0.74, eau: 0.58, marche: 1.78, hm: 0.12 };
// grande vasque (festonnée) et petite vasque : bas, bord (y), rayon au bord, nombre de festons
export const VASQUE = { bas: 1.22, bord: 1.56, r: 0.95, festons: 6 };
export const COUPE = { bas: 2.08, bord: 2.32, r: 0.5, festons: 6 };
// épi et jet : haut de l'épi, haut du jet
export const EPI = { haut: 2.6, jet: 2.9 };

// le bassin entier : on ne marche pas dans l'eau ; la marche reste libre (on en fait le tour)
export default { obstacles: [[0, 0, BASSIN.R + 0.02]] };

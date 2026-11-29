// Physique : lampadaire du village (STR-028).
// Données pures, sans import (lisibles par le Worker) : obstacles [[x, z, r]] en mètres, dans le
// repère du modèle (pied à l'origine, face vers +Z). Le constructeur lit ici les cotes du socle, du fût
// et de la lanterne, pour que la forme et ses obstacles ne divergent pas.

// socle de pierre octogonal : rayon (aux sommets de l'octogone) et hauteur
export const SOCLE = { r: 0.4, h: 0.62 };
// fût de fonte : pied tourné de SOCLE.h à pied, colonne jusqu'à haut, rayon de la colonne
export const FUT = { pied: 1.25, haut: 2.78, r: 0.065 };
// lanterne hexagonale : plateau (y0), verre (de y0 à y1, rayons bas et haut), toit (jusqu'à y2)
export const LANTERNE = { y0: 2.98, y1: 3.42, rb: 0.15, rh: 0.22, y2: 3.72 };
// centre de la lumière (halo), au cœur du verre
export const LUMIERE = [0, (LANTERNE.y0 + LANTERNE.y1) / 2 + 0.02, 0];

// un cercle au socle : le fût et la lanterne sont au-dessus, dans son aplomb
export default { obstacles: [[0, 0, SOCLE.r + 0.02]] };

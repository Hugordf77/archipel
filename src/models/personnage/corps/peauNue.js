// Peau à découvert sous un t-shirt.
// Cou : celui du modèle est fait pour disparaître dans l'écharpe ou le col roulé ; à découvert, il se
// voyait comme un tube (retour du 21/12/2026). Solide, un peu creusé sous la mâchoire, évasé vers les épaules, avec les deux muscles qui
// descendent de derrière les oreilles au creux du col, et l'ombre du menton. Mètres affichés.
import { B } from '../commun.js';
import { volume, poser, surTable } from './tshirtAmple.js';

// [y, demi-largeur, demi-profondeur, centre en z]
const FORME = [
  [1.13, 0.0495, 0.047, -0.0175], [1.108, 0.0485, 0.0465, -0.0165], [1.082, 0.0472, 0.0455, -0.015], [1.055, 0.0475, 0.0455, -0.0125],
  [1.03, 0.0505, 0.0465, -0.01], [1.008, 0.0575, 0.0495, -0.008], [0.988, 0.068, 0.0535, -0.006], [0.965, 0.082, 0.057, -0.004],
];
const lisse = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const ecart = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); // angle depuis le devant

function relief(a, y) {
  const muscle = 0.3 + 1.45 * lisse(0.99, 1.115, y);
  const g = (v, l) => Math.exp(-((v / l) ** 2));
  return 0.0021 * g(ecart(a) - muscle, 0.27) - 0.0024 * g(ecart(a), 0.24) * g(y - 1.0, 0.016);
}

export function couNu(P, peau, { os, id, mat, poids }) {
  poser(P.on(os, id, mat, poids), volume({
    point: (u, a, v) => {
      const [y, rx, rz, cz] = surTable(FORME, u);
      const d = relief(a, y);
      return v.set((rx + d) * Math.sin(a), y, cz + (rz + d) * Math.cos(a));
    },
    us: Array.from({ length: 17 }, (_, i) => (i / 16) * (FORME.length - 1)),
    clarte: (u, a) => {
      const y = surTable(FORME, u)[0];
      const devant = 0.5 + 0.5 * Math.cos(a);
      return (1 - 0.34 * lisse(1.035, 1.085, y) * (0.45 + 0.55 * devant)) * (1 - 0.3 * lisse(1.015, 0.985, y));
    },
    cotes: 40,
  }), peau, true);
}

// Poignet : la main du modèle s'arrête à un bord effrangé, que cachait le revers du pull ; l'avant-bras s'évase pour le
// recouvrir et rentre dans la paume. [y, demi-largeur, demi-profondeur, centre en z]
export const POIGNET = [
  [0.715, 0.0335, 0.0335, 0.002], [0.69, 0.0345, 0.0355, 0.003], [0.665, 0.0365, 0.0405, 0.005], [0.645, 0.0395, 0.0465, 0.0075],
  [0.63, 0.0395, 0.0465, 0.009], [0.612, 0.034, 0.037, 0.01], [0.6, 0.022, 0.024, 0.01],
];
export function poignetNu(P, peau, { sx, id, mat }) {
  const [avant, main] = sx < 0 ? [B.FORE_L, B.HAND_L] : [B.FORE_R, B.HAND_R];
  const poids = { nom: `poignet${sx}`, f: (x, y) => { const t = lisse(0.735, 0.675, y); return [[avant, 1 - t], [main, t]]; } }; // y de dessin
  poser(P.on(avant, id, mat, poids), volume({
    point: (u, a, v) => {
      const [y, rx, rz, cz] = surTable(POIGNET, u);
      return v.set(sx * (0.157 + rx * Math.sin(a)), y, cz + rz * Math.cos(a));
    },
    us: Array.from({ length: 13 }, (_, i) => i / 2), miroir: sx, cotes: 24,
  }), peau, true);
}

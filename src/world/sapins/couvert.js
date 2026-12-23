// Couvert de la forêt de sapins : 0 dehors, 1 sous les arbres. Une seule grille, calculée avec les places des plantes
// (scripts/modeles/sousbois/planter.mjs), sert au sol (render/shaders/litiere.js), à l'herbe et aux fleurs qui s'effacent.
// Module pur : lu aussi par le Worker de génération.
import { COUVERT } from './sousbois.gen.js';

export const PAS = COUVERT.pas; // m
export const BOITE = [COUVERT.x0, COUVERT.z0, COUVERT.x0 + (COUVERT.w - 1) * PAS, COUVERT.z0 + (COUVERT.h - 1) * PAS];
export const GRILLE = Uint8Array.from(atob(COUVERT.data), (c) => c.charCodeAt(0));
const { w: W, h: H } = COUVERT;

export function couvert(x, z) {
  const u = (x - BOITE[0]) / PAS;
  const v = (z - BOITE[1]) / PAS;
  if (!(u >= 0 && v >= 0 && u < W - 1 && v < H - 1)) return 0;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const k = j * W + i;
  const a = GRILLE[k] + (GRILLE[k + 1] - GRILLE[k]) * (u - i);
  const b = GRILLE[k + W] + (GRILLE[k + W + 1] - GRILLE[k + W]) * (u - i);
  return (a + (b - a) * (v - j)) / 255;
}

// part d'herbe gardée : pleine jusqu'à la lisière, plus rien sous les arbres
export function herbeSousCouvert(x, z) {
  const c = couvert(x, z);
  if (c <= 0.12) return 1;
  const t = Math.min(1, (c - 0.12) / 0.4);
  return 1 - t * t * (3 - 2 * t);
}

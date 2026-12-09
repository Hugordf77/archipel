// Vieux villageois (PNJ-051), sculpté dans Blender (scripts/modeles/pnj/vieux-villageois/blender/ : vv_tete, vv_poils,
// vv_corps, vv_habits, puis vv_exporte qui écrit ./pieces.gen.js). Lecture des pièces : ../sculpte.js.
import { geometrieSculptee, OS, reste } from '../sculpte.js';
import { LOIN, PAUPIERE, PRES, REST } from './pieces.gen.js';

export { OS, PAUPIERE };
export const RESTE = reste(REST);
export const HAUTEUR = 1.353;

// masse de contour de chaque pièce (l'encre ne trace que les frontières entre masses)
const MASSE = {
  Tete: 'head', Paupieres: 'head', Yeux: 'head', Cheveux: 'hair', Barbe: 'hair', FondCheveux: 'hair', FondBarbe: 'hair', Mains: 'limb', Pantalon: 'limb',
  Cape: 'trim', Capuche: 'trim', Ceinture: 'trim', Lanieres: 'trim', Trous: 'trim', Sacoche: 'trim', Bandes: 'trim', Boucle: 'trim', Broche: 'trim', Bouton: 'trim', Semelles: 'trim', Piece: 'trim', Fil: 'trim',
};

// Géométrie partagée (lod 0 : de près, 1 : au loin), construite une fois
const cache = new Map();
export function geometrieVieuxVillageois(lod = 0) {
  if (!cache.has(lod)) cache.set(lod, geometrieSculptee(lod ? LOIN : PRES, 51, MASSE));
  return cache.get(lod);
}

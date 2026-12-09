// Guilhem (PNJ-052), sculpté dans Blender (scripts/modeles/pnj/guilhem/blender/ : gu_tete, gu_poils, gu_corps, gu_habits,
// puis gu_exporte qui écrit ./pieces.gen.js). Lecture des pièces : ../sculpte.js.
import { geometrieSculptee, reste } from '../sculpte.js';
import { LOIN, PAUPIERE, PRES, REST } from './pieces.gen.js';

export { PAUPIERE };
export const RESTE = reste(REST);
export const HAUTEUR = 1.7;

// masse de contour de chaque pièce (l'encre ne trace que les frontières entre masses)
const MASSE = {
  Tete: 'head', Paupieres: 'head', Yeux: 'head', Cheveux: 'hair', FondCheveux: 'hair', Barbe: 'head', Sourcils: 'head', Cils: 'head', Mains: 'limb', Pantalon: 'limb',
  Cape: 'trim', Epauliere: 'trim', Bourrelets: 'trim', Rivets: 'trim', Sangle: 'trim', Brassards: 'trim', Lacages: 'trim', Bracelet: 'trim', Ceintures: 'trim', Lanieres: 'trim',
  Boucle: 'trim', Dague: 'trim', Fourreau: 'trim', Attache: 'trim', Cheval: 'trim', Selle: 'trim', Broches: 'trim', Chaines: 'trim', Bottes: 'trim', ReversBottes: 'trim',
  SanglesBottes: 'trim', BouclesBottes: 'trim', Semelles: 'trim',
};

// Géométrie partagée (lod 0 : de près, 1 : au loin), construite une fois
const cache = new Map();
export function geometrieGuilhem(lod = 0) {
  if (!cache.has(lod)) cache.set(lod, geometrieSculptee(lod ? LOIN : PRES, 52, MASSE));
  return cache.get(lod);
}

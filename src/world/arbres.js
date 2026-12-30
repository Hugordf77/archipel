// Arbres du monde (14/12/2026, demande de l'utilisateur) : les anciens arbres ont quitté la carte, de vieux chênes
// sculptés sous Blender (chenes/Chenes.js) sont plantés autour du départ, puis des sapins (sapins/Sapins.js).
// Le 23/12/2026, les anciens modèles de végétation ont été supprimés (docs/menage-catalogue) : les plans des îles et les
// sauvegardes gardent ces espèces, sansArbres les ôte avant le jeu.
// Module pur (Worker, jeu, tests).
import { KINDS, SANS_MODELE, STRIDE } from './islands/gen/kinds.js';
import { PLACES, CLAIRIERE, FOURRES } from './chenes/places.js';
import { formeDe, repartir } from './chenes/silhouette.js';
import { DEPART } from './depart.js';
import { PLACES as PLACES_SAPINS } from './sapins/places.js';
import { BUISSONS_MASSIF, CHENES_MASSIF, SAPINS_MASSIF } from './massif/places.js';

// végétation { items, ids } (format des îles) sans les espèces qui n'ont pas de modèle ; ids facultatif
export function sansArbres({ items, ids }) {
  const gardes = [];
  for (let k = 0; k < items.length; k += STRIDE) if (!Object.hasOwn(SANS_MODELE, KINDS[items[k]])) gardes.push(k / STRIDE);
  const out = new items.constructor(gardes.length * STRIDE);
  gardes.forEach((i, j) => out.set(items.subarray(i * STRIDE, (i + 1) * STRIDE), j * STRIDE));
  return { items: out, ids: ids && ids.constructor.from(gardes, (i) => ids[i]) };
}

// chênes : places calculées par scripts/modeles/chene/planter.mjs ; cap et échelle (1 : 12 m de haut)
// forme : sculpture (chenes/formes.js), choisie par repartir selon la place et les voisins ; bosquet : son numéro, 0 pour un
// arbre isolé. Autour du départ, le vieux chêne d'origine : l'utilisateur connaît ces arbres et l'écran-titre s'y adosse
const AUTOUR = 130; // m
const pres = (a) => a.fond === undefined && Math.hypot(a.x - DEPART.x, a.z - DEPART.z) < AUTOUR;
// CLAIRIERE : ceinture serrée autour de la ronde du golem ; fond : rangée, 0 au bord de la clairière
export const CHENES_CLAIRIERE = repartir(CLAIRIERE.map(([x, z, rot, sc, fond]) => ({ x, z, rot, sc, fond, forme: formeDe(x, z) })));
// *_MASSIF : bosquets, fourrés et forêts autour de la Grande Chaîne (scripts/monde/planter-massif.mjs)
export const CHENES = [
  ...repartir([...PLACES, ...CHENES_MASSIF].map(([x, z, rot, sc, forme, bosquet]) => ({ x, z, rot, sc, forme, bosquet, serre: bosquet ? 0.7 : 0 })), pres),
  ...CHENES_CLAIRIERE,
];

// buissons (chenes/buissons.js) au pied des chênes et en fourrés, du même semis (échelle 1 : 1,6 m de haut)
export const BUISSONS = [...FOURRES, ...BUISSONS_MASSIF].map(([x, z, rot, sc, forme]) => ({ x, z, rot, sc, forme }));

// grands sapins (sapins/Sapins.js) : places calculées par scripts/modeles/sapin/planter.mjs (échelle 1 : 18 m de haut)
export const SAPINS = [...PLACES_SAPINS, ...SAPINS_MASSIF].map(([x, z, rot, sc]) => ({ x, z, rot, sc }));

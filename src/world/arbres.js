// Arbres du monde (14/12/2026, demande de l'utilisateur) : tous les anciens arbres sont retirés de la carte, de vieux
// chênes sculptés sous Blender (chenes/Chenes.js) sont plantés autour du départ. Rien n'est effacé : les plans des
// îles, poses.json et les sauvegardes gardent leurs arbres ; ANCIENS_ARBRES = true les fait revenir.
// Module pur (Worker, jeu, tests).
import { KINDS, STRIDE } from './islands/gen/kinds.js';
import { PLACES, CLAIRIERE } from './chenes/places.js';

export const ANCIENS_ARBRES = false;

// espèces retirées ; restent les cactus, les champignons géants et le bois mort
export const ESPECES_ARBRES = new Set([
  'arbre_pompon', 'arbre_fruitier', 'arbre_cerisier', 'pin', 'pin_givre', 'sapin_neige', 'palmier', 'bouleau', 'saule', 'erable',
  'bambou', 'fougere_arbo',
]);

// buissons, retirés aussi (même jour, même principe : rien n'est effacé, true les fait revenir)
export const BUISSONS = false;
export const ESPECES_BUISSONS = new Set(['arbuste', 'buisson_baies', 'buisson_fleuri']);
const POSES_BUISSONS = new Set(['PLA-001', 'PLA-002', 'PLA-003']);

// végétation { items, ids } (format des îles) sans les espèces retirées ; ids facultatif
export function sansArbres({ items, ids }, anciens = ANCIENS_ARBRES, buissons = BUISSONS) {
  if (anciens && buissons) return { items, ids };
  const retiree = (nom) => (!anciens && ESPECES_ARBRES.has(nom)) || (!buissons && ESPECES_BUISSONS.has(nom));
  const gardes = [];
  for (let k = 0; k < items.length; k += STRIDE) if (!retiree(KINDS[items[k]])) gardes.push(k / STRIDE);
  const out = new items.constructor(gardes.length * STRIDE);
  gardes.forEach((i, j) => out.set(items.subarray(i * STRIDE, (i + 1) * STRIDE), j * STRIDE));
  return { items: out, ids: ids && ids.constructor.from(gardes, (i) => ids[i]) };
}

// arbre (ARB-…) ou buisson posé en mode Création, caché au chargement
export const arbrePoseRetire = (p, anciens = ANCIENS_ARBRES, buissons = BUISSONS) =>
  (!anciens && /^ARB-/.test(p.modele)) || (!buissons && POSES_BUISSONS.has(p.modele));

// chênes : places calculées par scripts/modeles/chene/planter.mjs ; cap et échelle (1 : 12 m de haut)
// CLAIRIERE : ceinture serrée autour de la ronde du golem ; fond : rangée, 0 au bord de la clairière
export const CHENES_CLAIRIERE = CLAIRIERE.map(([x, z, rot, sc, fond]) => ({ x, z, rot, sc, fond }));
export const CHENES = [...PLACES.map(([x, z, rot, sc]) => ({ x, z, rot, sc })), ...CHENES_CLAIRIERE];

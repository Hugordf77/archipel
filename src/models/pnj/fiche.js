// Fabrique des fiches PNJ du catalogue : un PNJ complet (entities/pnj/Pnj.js) qui porte la pièce présentée,
// sur un mannequin neutre (adulte, tenue crème et cuir), animé au repos. Variantes communes : détaillée,
// allégée (au loin), sur un enfant, sur un aîné. La classe Pnj est passée par une fonction (classe()), lue à la
// construction seulement : ce module reste hors du cycle Pnj → assemble → dossiers des pièces → fiche (comme
// perso(() => Character) pour le héros).
import { composerGenome } from '../../entities/pnj/genome.js';
import { BUDGET_PNJ, BUDGET_IMPOSTEUR, VARIANTES } from './kit.js';

export { BUDGET_PNJ, BUDGET_IMPOSTEUR, VARIANTES };

// Mannequin des fiches : un adulte moyen, tenue neutre (t-shirt crème, pantalon cuir clair, bottines)
export const MANNEQUIN = {
  nom: 'Mannequin', ile: 'cote', age: 'adulte', corpulence: 'moyenne', taille: 1, carnation: 2,
  yeux: { forme: 'amande', iris: 'noisette', taille: 1, ecart: 0 }, sourcils: 'fins', bouche: 'sourire',
  peau: { rides: 0, taches: 0, joues: 0.5 }, pilosite: { barbe: 'aucune' }, cheveux: { coupe: 'court', couleur: 'châtain' },
  metier: 'villageois', demarche: { allure: 1, bras: 1, voute: 0 },
  tenue: {
    haut: { cle: 'tshirt', couleur: '#f6ead2', couleur2: '#e6d4bd' },
    bas: { cle: 'pantalon', couleur: '#c9a27a', couleur2: '#b98a5a' },
    chaussures: { cle: 'bottines', couleur: '#9c6644', couleur2: '#f6ead2' },
    couvreChef: null, main: null, visage: null,
  },
  signature: { couche: 'haut' },
};

// génome du mannequin habillé de `fixe` (tenue fusionnée couche par couche), à l'âge demandé
export function genomeMannequin(fixe = {}, age = 'adulte') {
  const tenue = { ...MANNEQUIN.tenue, ...(fixe.tenue || {}) };
  if (fixe.tenue?.robe) Object.assign(tenue, { haut: null, bas: null });
  const g = { ...MANNEQUIN, ...fixe, tenue, age };
  if (age === 'enfant' || age === 'ado') g.pilosite = { barbe: 'aucune' };
  if (age === 'aine') Object.assign(g, { peau: { ...g.peau, rides: 2 }, cheveux: { ...g.cheveux, couleur: 'gris' }, demarche: { ...g.demarche, voute: 0.8, allure: 0.85, bras: 0.7 } });
  return composerGenome(4242, g);
}

// fabrique : fixe (génome partiel du mannequin, ou fonction des paramètres q de la variante)
export function pnjFiche(fixe, ref, classe) {
  return {
    ref, usedIn: ['PNJ des villes (chantier PNJ, à venir)'], tags: ['PNJ', 'animé'], budget: BUDGET_PNJ, status: 'brouillon',
    build(q = {}) {
      const g = genomeMannequin(typeof fixe === 'function' ? fixe(q) : fixe, q.age || 'adulte');
      const p = new (classe())(g, { lod: q.lod ?? 0 });
      return { object3d: p.root, anim: (dt) => p.update(dt, q.marche ? 1.1 : 0), pnj: p };
    },
  };
}

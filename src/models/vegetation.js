// Végétation et ressources des îles générées : table espèce → constructeur, un dossier par espèce ou par
// famille (plantes, rochers). Chaque constructeur renvoie, en coordonnées locales (pied à
// l'origine) : { solid?, clumps?, crowns?, grass?, glow?, shadow? }
//   solid  : géométrie fusionnée (Builder) — tronc, fruits, rochers…
//   clumps : touffes de billboards (feuillages peints)
//   crowns : sphères d'ombre portée [x, y, z, r, aplatissement]
//   grass  : rendu spécial (herbe)
// L'encombrement de chaque espèce est dans le physique.js de son dossier (world/islands/gen/kinds.js).
import * as THREE from 'three';
import { buildClumpGeometry } from '../render/foliage.js';
import { tuftGeometry } from '../render/grass.js';
import { TABLES } from './kit/tables.js';
import { rocher, rocherMousse } from './rochers/blocs/index.js';
import { herbe } from './plantes/herbe/index.js';

// teintes posées par instance : les rochers et filons prennent la roche du biome,
// les champignons une couleur de chapeau
export const ROCKY = new Set(['rocher', 'rocher_mousse', 'filon_cuivre', 'filon_fer', 'obsidienne']);
export const CAP_COLORS = ['#e9a3c4', '#f2b8a0', '#c7b2e6', '#9fdcc8', '#f6d27a'].map((c) => new THREE.Color(c));

// espèce (world/islands/gen/kinds.js) → constructeur ; les espèces sans modèle (SANS_MODELE de kinds.js) rendent {}
const BUILDERS = { rocher, rocher_mousse: rocherMousse, herbe };
export const aUnModele = (kind) => Object.hasOwn(BUILDERS, kind);

const modelCache = new Map();
export function kindModel(kind) {
  let m = modelCache.get(kind);
  if (m) return m;
  m = BUILDERS[kind] ? BUILDERS[kind]() : {};
  if (m.clumps) m.clumpGeo = buildClumpGeometry(m.clumps, kind.length * 7 + 3);
  if (m.grass) m.grassGeo = tuftGeometry();
  modelCache.set(kind, m);
  return m;
}

// inscription au relais des tables (assemblage d'une espèce seule : catalogue, tests)
TABLES.vegetation = { kindModel, ROCKY, CAP_COLORS };

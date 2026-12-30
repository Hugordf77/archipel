// Famille de chênes (23/12/2026, demande de l'utilisateur) : le vieux chêne du départ et cinq sculptures nées d'un tirage au
// hasard, choisies parmi les plus belles (scripts/modeles/chene/blender/famille). Elles remplacent les trois silhouettes
// tirées d'un même arbre par déformation. Une sculpture par fichier ; les feuilles partagent l'atlas de chene.glb.
// Module pur (Worker, jeu, tests).
import { PIEDS } from './pieds.js';

// rang : a.forme. tronc : [x, z, rayon] du cercle qui arrête le joueur ; pied : étendue des racines (échelle 1)
export const FORMES = [
  { nom: 'rond', fichier: 'modeles/chene.glb', tronc: [0, 0, 1.15], pied: 1.5 },
  { nom: 'tors', fichier: 'modeles/chenes/tors.glb', ...PIEDS.tors }, // le tronc s'enroule sur lui-même
  { nom: 'fourche', fichier: 'modeles/chenes/fourche.glb', ...PIEDS.fourche }, // deux troncs ouverts en V, large houppier
  { nom: 'penché', fichier: 'modeles/chenes/penche.glb', ...PIEDS.penche }, // penché, le houppier rejeté d'un côté
  { nom: 'coudé', fichier: 'modeles/chenes/coude.glb', ...PIEDS.coude }, // petit, tronc coudé
  { nom: 'étagé', fichier: 'modeles/chenes/etage.glb', ...PIEDS.etage }, // le plus haut, feuillage en étages
];

// Animaux : API que le jeu importe. SPECIES réunit les espèces de la faune des îles qui ont un modèle, une par dossier
// (les 21 autres, peu réalistes, ont été retirées le 23/12/2026 : docs/menage-catalogue ; les points d'apparition d'une
// espèce absente d'ici restent vides). Chaque pièce d'une espèce :
// { geo, pivot [x, y, z], anim, side, phase, parent? } ; le jeu les instancie (IslandFauna), et remplace de près la bête
// par son modèle sculpté (entities/fauna/BetesModeles.js). Le pelage est teinté par animal (tint 1, sommets clairs
// multipliés par la couleur de la robe) ; yeux, museau, sabots et cornes ne le sont pas. graze : angle de
// broutage (rad) de la tête, ou du cou s'il y en a un ; nod : angle de la tête portée par le cou ;
// muzzle : bout du museau dans le repère de la tête ; top : haut de la tête (m, avant l'échelle).
import { espece as mouton } from './mouton/index.js';
import { espece as vache } from './vache/index.js';
import { espece as cochon } from './cochon/index.js';

export const SPECIES = { mouton, vache, cochon };

export { buildHibou } from './hibou/index.js';

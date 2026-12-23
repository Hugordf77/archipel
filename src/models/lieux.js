// Lieux des îles générées : table type → constructeur, un dossier par modèle ou par famille. Chaque
// constructeur reçoit l'élément p du plan d'île ({ t, x, z, rot, v, … }) et un hasard reproductible tiré de
// sa position ; il renvoie, en coordonnées locales (pied à l'origine, face vers +Z) :
//   { solid: Builder, glow?: Builder, anim?: [{ builder, pivot, axis, speed }], wheel?: Builder, light?,
//     obstacles: [[x, z, r]], decks: [{ x0, z0, x1, z1, w, y0, y1, sag }] }
// Obstacles et planchers viennent du physique.js de chaque dossier.
import * as THREE from 'three';
import { mulberry32 } from '../core/random.js';
import { TABLES } from './kit/tables.js';
import { manoirTourelles } from './batiments/manoir-tourelles/index.js';
import { manoirBeffroi } from './batiments/manoir-beffroi/index.js';
import { moulin } from './batiments/moulin/index.js';
import { moulinEau } from './batiments/moulin-eau/index.js';
import { moulinTour } from './batiments/moulin-tour/index.js';
import { navireCoque } from './batiments/navire-coque/index.js';
import { navireMoulin } from './batiments/navire-moulin/index.js';
import { navireMat } from './batiments/navire-mat/index.js';
import { dirigeable } from './bateaux/dirigeable/index.js';
import { ruines } from './monuments/ruines/index.js';
import { muretEffondre } from './monuments/muret-effondre/index.js';
import { ruinesAlternative } from './monuments/ruines-alternative/index.js';
import { chateauFondations } from './monuments/chateau-sommet/index.js';

// type de lieu (champ t du plan d'île) → constructeur (p, hasard) ; un type sans modèle (anciens modèles retirés le
// 23/12/2026, docs/menage-catalogue) ne dessine rien : partModel rend null
const LIEUX = {
  // bâtiments
  manoir_tourelles: manoirTourelles, manoir_beffroi: manoirBeffroi, moulin, moulin_eau: moulinEau, moulin_tour: moulinTour,
  navire_coque: navireCoque, navire_moulin: navireMoulin, navire_mat: navireMat,
  // ruines et monuments
  ruines, muret_effondre: muretEffondre, ruines_alternative: ruinesAlternative, chateau_fondations: chateauFondations,
  // ciel
  dirigeable,
};
export const TYPES_DE_LIEUX = Object.keys(LIEUX);

// sens des rotations : 'face' (rotation.y = rot), 'dirz' (+Z vers l'angle rot), 'dirx' (+X vers l'angle rot)
const DIRZ = new Set(['moulin', 'moulin_tour', 'ruines_alternative', 'chateau_fondations', 'navire_coque', 'navire_moulin', 'navire_mat', 'dirigeable']);
const DIRX = new Set(['moulin_eau', 'muret_effondre']);
export function rotY(t, rot) {
  if (DIRZ.has(t)) return Math.PI / 2 - rot;
  if (DIRX.has(t)) return -rot;
  return rot;
}

// élément → modèle local
export function partModel(p) {
  const rng = mulberry32(Math.round(p.x * 31 + p.z * 17) >>> 0);
  return Object.hasOwn(LIEUX, p.t) ? LIEUX[p.t](p, rng) : null;
}

// les moulins sont partagés en blanc : toit (marqueur de teinte 1) et murs (0,5)
// prennent ici la couleur de l'élément, sommets [i0, i1) des tampons color / aTint
const _cr = new THREE.Color();
const _cw = new THREE.Color();
export function recolorPart(p, C, T, i0, i1) {
  if (p.t !== 'moulin') return;
  _cr.set(p.color || '#ffffff');
  _cw.set(p.wall || '#ffffff');
  for (let i = i0; i < i1; i++) {
    const c = T[i] > 0.75 ? _cr : T[i] > 0.25 ? _cw : null;
    if (!c) continue;
    C[i * 3] *= c.r;
    C[i * 3 + 1] *= c.g;
    C[i * 3 + 2] *= c.b;
  }
}

// inscription au relais des tables (assemblage d'un lieu seul : catalogue, tests)
TABLES.lieux = { partModel, recolorPart };

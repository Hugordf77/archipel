// Cavalier assis sur l'aigle, à califourchon à la base du cou, devant les ailes : pose du corps (calcul pur), puis jambes et mains
// posées sur les plumes par cinématique inverse. La racine du personnage est sur la selle, tournée comme l'oiseau (AirRide.js) :
// tout est donné dans ce repère (x à gauche, y au-dessus des plumes, z vers la tête de l'oiseau).
import * as THREE from 'three';
import { BODY_Y_K, reachHand, solveLeg } from '../locomotion/rig.js';

export const SELLE = { y: 0.7, z: 0.93 }; // m : place du cavalier dans le repère de l'aigle, sur le dessus des plumes
const ASSISE = 0.565; // m : du bas des pieds, debout, au creux du bassin (les plumes s'enfoncent un peu)
const CHEVILLE = [0.44, -0.2, 0.17]; // sur l'épaule de l'oiseau, de chaque côté du cou
const MAIN = [0.15, 0.19, 0.36]; // dans les plumes du cou
const _but = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * Pose du corps. e : { phase, force (0 à 1, battement), tangage (> 0 : bec vers le bas), roulis, allure (0 à 1), regard, pique (0 à 1) }.
 * À chaque abaissement des ailes, l'oiseau le soulève : il se tasse et se penche, puis se redresse à la remontée.
 */
export function cavalierPose(T, e) {
  const force = clamp(e.force, 0, 1);
  const coup = Math.cos(e.phase - 0.35) * force; // un peu après l'oiseau
  const tangage = clamp(e.tangage, -0.7, 0.7);
  T.bodyY = (-ASSISE - 0.022 * Math.max(0, coup) + 0.02 * Math.max(0, -coup)) / BODY_Y_K;
  T.sy = 1 - 0.02 * coup;
  // le buste reste à peu près d'aplomb quand l'oiseau pique ou se cabre, et se couche avec la vitesse
  // en plein piqué, il s'aplatit sur le cou
  const pique = e.pique || 0;
  T.torsoX = 0.2 + 0.2 * Math.min(1, e.allure) - 0.55 * tangage * (1 - pique) + 0.42 * pique + 0.075 * coup;
  T.torsoZ = -e.roulis * 0.3;
  T.neckX = -T.torsoX * 0.3;
  T.headX = -T.torsoX * 0.45 - tangage * 0.2 * (1 - pique) - 0.05 * coup;
  T.neckZ = -e.roulis * 0.15;
  T.headZ = -e.roulis * 0.3;
  T.headY = clamp(e.regard, -0.6, 0.6) * 0.8;
  T.thighL = T.thighR = -1.25;
  T.shinL = T.shinR = 0.9;
  T.ecart = 0.8;
  T.armLX = T.armRX = -0.95;
  T.armLZ = -0.1;
  T.armRZ = 0.1;
  T.foreL = T.foreR = -0.5;
}

/** Pieds sur les épaules de l'oiseau et mains dans les plumes du cou ; w : 0 (pas encore assis) à 1. Rend ce qui manque (m). */
export function cavalierOs(rig, j, w) {
  let manque = 0;
  for (const s of [1, -1]) {
    manque = Math.max(manque, solveLeg(rig, s, _but.set(s * CHEVILLE[0], CHEVILLE[1], CHEVILLE[2]), s * 0.75, s * 0.5, 0.45, w));
    manque = Math.max(manque, reachHand(rig, j, s, _but.set(s * MAIN[0], MAIN[1], MAIN[2]), w));
  }
  return manque;
}

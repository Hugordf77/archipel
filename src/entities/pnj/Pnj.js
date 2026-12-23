// Ce que tous les PNJ partagent : articulations au repos, butées du regard, calcul du regard vers un point. Leur corps
// est sculpté sous Blender (PnjSculpte.js). Les PNJ composés de pièces ont été retirés le 23/12/2026
// (docs/menage-catalogue) ; leurs noms, métiers et répliques sont gardés (world/pnj, genome.js, catalogue.js).
import * as THREE from 'three';
import { B } from '../../models/personnage/commun.js';

// articulations au repos (mêmes clés et valeurs que Character.js, BASE)
export const BASE = {
  bodyY: 0, lean: 0, bodyRoll: 0, sx: 1, sy: 1, hipsY: 0, hipsZ: 0, torsoX: 0, torsoY: 0, torsoZ: 0,
  neckX: 0, neckY: 0, neckZ: 0,
  headX: 0, headY: 0, headZ: 0,
  armLX: 0, armLZ: -0.2, armRX: 0, armRZ: 0.2, foreL: -0.15, foreR: -0.15,
  wristLX: 0, wristLZ: 0, wristRX: 0, wristRZ: 0,
  thighL: 0, thighR: 0, shinL: 0, shinR: 0, footL: 0, footR: 0,
};

// Regard : butées du lacet (gauche-droite) et du tangage (haut-bas) de la tête, part du lacet prise par le
// cou, vitesse de rotation (1/s, amortissement exponentiel)
export const REGARD = { lacet: 1.15, tangage: 0.45, cou: 0.35, vitesse: 5 };
const _t = new THREE.Vector3();
const _c = new THREE.Vector3();

// Regarde un point du monde (x, y, z : la tête de quelqu'un), ou plus rien (null) : la tête et le cou de p
// tournent vers lui dans leurs butées (REGARD) ; renvoie le lacet voulu dans le repère du PNJ (rad), que
// l'appelant peut combler en tournant le corps. Le PNJ doit être à jour dans la scène (matrixWorld).
export function viser(p, cible) {
  const v = p.regardVoulu;
  if (!cible) {
    v.actif = false;
    v.lacet = 0;
    v.tangage = 0;
    return 0;
  }
  const tete = p.bones[B.NECK].getWorldPosition(_t);
  const local = p.root.worldToLocal(_c.copy(cible));
  const base = p.root.worldToLocal(tete);
  const dx = local.x - base.x;
  const dz = local.z - base.z;
  const lacet = Math.atan2(dx, dz);
  const d = Math.hypot(dx, dz);
  v.actif = true;
  v.lacet = THREE.MathUtils.clamp(lacet, -REGARD.lacet, REGARD.lacet);
  // tangage > 0 : la tête penche vers l'avant (regarde plus bas)
  v.tangage = THREE.MathUtils.clamp(-Math.atan2(local.y - base.y - 0.12, Math.max(d, 0.3)), -REGARD.tangage, REGARD.tangage);
  return lacet;
}

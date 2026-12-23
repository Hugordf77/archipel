// Siffler entre ses doigts : amène le bout de l'index et du majeur (côté x > 0) entre les lèvres, par cinématique inverse.
// THREE sans DOM ni maillage : Character.js et les tests partagent ce calcul. La main tourne autour du poignet, qui reste
// dans la manche ; l'épaule monte un peu vers le visage. Poids et minutage : chutePose.js (gesteSifflet).
import * as THREE from 'three';
import { B, GABARIT, PARENT, REST } from '../../models/personnage/commun.js';
import MAIN from '../../models/personnage/corps/mainSifflet.gen.js';
import { boneToBody } from './rig.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const local = (os) => v3(...REST[os].map((v, i) => v - REST[PARENT[os]][i]));

// bouche dans le repère de l'os de la tête : la tête y est réduite (GABARIT.tete) ; pli des lèvres, en mètres affichés
const T = GABARIT.tete ?? [1, 1, 1];
export const LEVRES = v3(0, (1.1075 - REST[B.HEAD][1]) / T[1], 0.151 / T[2]);
export const SIFFLE = {
  // direction des doigts, vers la bouche, dans le repère du visage : vers le milieu (−x), vers le haut, vers l'arrière
  doigts: v3(-0.67, 0.49, -0.56).normalize(),
  // dos de la main : dehors, vers le haut et l'avant
  dos: v3(0.3, 0.06, 0.95).normalize(),
  dans: 0.012, // m : bout des doigts au-delà des lèvres, dans leur axe : ils les croisent au milieu de la bouche
  bas: -0.0028, // m : hauteur par rapport au pli des lèvres
  recul: 0.06, // m : d'où les doigts arrivent, dans leur axe
  epaule: v3(-0.012, 0.028, 0.012), // m : l'épaule se hausse
  coude: v3(0.93, 0.2, 0.3).normalize(), // où pointe le coude (repère du buste)
};

// repère de la main (os HAND_R, axes de la pose de liaison) : poignet, bout des deux doigts, axe des doigts
const O = v3(...REST[B.HAND_R]);
const POIGNET = v3(0, 0.07, 0);
const milieu = (i) => v3(...MAIN.doigts[0][i]).add(v3(...MAIN.doigts[1][i])).multiplyScalar(0.5).sub(O);
const AXE = milieu(3).sub(milieu(1)).normalize();
const BOUT = milieu(3).addScaledVector(AXE, 0.0079);
const base = (d, axe, out) => {
  // d : dos, redressé à l'équerre de l'axe
  const x = d.clone().addScaledVector(axe, -d.dot(axe)).normalize();
  return out.makeBasis(x, axe, v3().crossVectors(x, axe));
};
const MAIN_INV = base(v3(1, 0, 0), AXE, new THREE.Matrix4()).transpose();

const HAUT = local(B.FORE_R).length(); // épaule → coude
const BAS = local(B.HAND_R).length() - POIGNET.y; // coude → poignet
const EPAULE = local(B.ARM_R);
const PAUME = local(B.HAND_R);

const _tete = new THREE.Matrix4();
const _torse = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _q = [0, 1, 2].map(() => new THREE.Quaternion());
const _qt = new THREE.Quaternion();
const _qm = new THREE.Quaternion();
const _bout = v3();
const _f = v3();
const _d = v3();
const _w = v3();
const _p = v3();
const _x = v3();
const _y = v3();
const _z = v3();
const OS = [B.ARM_R, B.FORE_R, B.HAND_R];

/**
 * geste : { bras, entre } (0 à 1). Rend l'écart (m) entre le poignet voulu et celui atteint, et le pli du poignet (rad).
 * Les os du bras portent déjà la pose animée ; leur place est rendue par lacher().
 */
export function siffler(rig, { bras, entre }, out = {}) {
  const bones = rig.bones;
  OS.forEach((b, i) => _q[i].copy(bones[b].quaternion));
  boneToBody(rig, B.HEAD, _tete);
  _bout.copy(LEVRES);
  _bout.y += SIFFLE.bas / T[1];
  _bout.applyMatrix4(_tete);
  // (directions : l'échelle de la tête ne compte pas)
  _qt.setFromRotationMatrix(_m.extractRotation(_tete));
  _f.copy(SIFFLE.doigts).applyQuaternion(_qt);
  _d.copy(SIFFLE.dos).applyQuaternion(_qt);
  _bout.addScaledVector(_f, SIFFLE.dans - SIFFLE.recul * (1 - entre));
  base(_d, _f, _m).multiply(MAIN_INV);
  _qm.setFromRotationMatrix(_m); // main voulue (repère du corps)
  _p.copy(BOUT).applyQuaternion(_qm);
  _w.copy(POIGNET).applyQuaternion(_qm).sub(_p).add(_bout); // poignet voulu

  // bras, dans le repère du buste
  bones[B.ARM_R].position.copy(EPAULE).addScaledVector(SIFFLE.epaule, bras);
  boneToBody(rig, PARENT[B.ARM_R], _torse).invert();
  _w.applyMatrix4(_torse).sub(bones[B.ARM_R].position);
  const D0 = _w.length();
  const D = clamp(D0, Math.abs(HAUT - BAS) + 0.004, (HAUT + BAS) * 0.995);
  _w.normalize();
  _p.copy(SIFFLE.coude).addScaledVector(_w, -SIFFLE.coude.dot(_w)).normalize();
  const cosA = clamp((HAUT * HAUT + D * D - BAS * BAS) / (2 * HAUT * D), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  _y.copy(_w).multiplyScalar(-cosA).addScaledVector(_p, -sinA);
  _z.copy(_w).multiplyScalar(sinA).addScaledVector(_p, -cosA);
  bones[B.ARM_R].quaternion.setFromRotationMatrix(_m.makeBasis(_x.crossVectors(_y, _z), _y, _z));
  const pli = Math.PI - Math.acos(clamp((HAUT * HAUT + BAS * BAS - D * D) / (2 * HAUT * BAS), -1, 1));
  bones[B.FORE_R].quaternion.setFromAxisAngle(_x.set(1, 0, 0), -pli);
  // main : du repère du corps à celui de l'avant-bras
  _qt.setFromRotationMatrix(_m.extractRotation(_torse));
  bones[B.HAND_R].quaternion.copy(bones[B.FORE_R].quaternion).invert().multiply(_x4.copy(bones[B.ARM_R].quaternion).invert()).multiply(_qt).multiply(_qm);
  out.ecart = Math.abs(D0 - D);
  out.poignet = Math.PI - _y.set(0, -1, 0).angleTo(_z.copy(POIGNET).applyQuaternion(bones[B.HAND_R].quaternion));

  // mêlé à la pose animée, puis la main reste attachée à son poignet
  OS.forEach((b, i) => bones[b].quaternion.copy(_x4.copy(_q[i]).slerp(bones[b].quaternion, bras)));
  bones[B.HAND_R].position.copy(PAUME).add(POIGNET).sub(_z.copy(POIGNET).applyQuaternion(bones[B.HAND_R].quaternion));
  return out;
}
const _x4 = new THREE.Quaternion();

/** Rend l'épaule et la main à leur place de repos. */
export function lacher(rig) {
  rig.bones[B.ARM_R].position.copy(EPAULE);
  rig.bones[B.HAND_R].position.copy(PAUME);
}

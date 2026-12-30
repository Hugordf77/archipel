// Squelette du personnage côté animation : application des articulations aux os, pivot de
// l'inclinaison sous le pied intérieur, et cinématique inverse du bras (main au sol, mains sur
// un tronc).
// Utilise THREE (matrices) mais ni le DOM ni le maillage : Character.js et les tests partagent
// exactement le même calcul.
//
// Repère du personnage (racine aux pieds, avant = +z). Attention au nommage des os : ARM_L,
// FORE_L, HAND_L sont du côté x < 0, ARM_R… du côté x > 0. Une inclinaison positive (virage
// à gauche, même signe que omega) penche le corps vers +x : la main intérieure est HAND_R.
import * as THREE from 'three';
import { B, PARENT, REST, GABARIT } from '../../models/personnage/commun.js';
import { BODY_Y_K } from '../../models/personnage/gabarit.js';

export { BODY_Y_K };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

// rayon de la main (sphère étirée de 5 % en hauteur, centrée sur l'os de la main ; gabarit)
export const HAND_RADIUS = GABARIT.main;
// la main effleure le sol sans s'y poser : 1,2 cm de jour sous la paume visé
export const HAND_BRUSH_GAP = 0.012;
// demi-écart des pieds : pivot de l'inclinaison sous le pied intérieur
export const FOOT_HALF_GAP = Math.abs(REST[B.FOOT_R][0]);

const ARM = {
  [1]: { arm: B.ARM_R, fore: B.FORE_R, hand: B.HAND_R, kx: 'armRX', kz: 'armRZ', kf: 'foreR', kwx: 'wristRX', kwz: 'wristRZ' },
  [-1]: { arm: B.ARM_L, fore: B.FORE_L, hand: B.HAND_L, kx: 'armLX', kz: 'armLZ', kf: 'foreL', kwx: 'wristLX', kwz: 'wristLZ' },
};
// longueurs : épaule → coude, coude → centre de la main
const UPPER = REST[B.ARM_R][1] - REST[B.FORE_R][1];
const LOWER = REST[B.FORE_R][1] - REST[B.HAND_R][1];

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();

// Pose les articulations j sur le corps et les os. À pied (footPivot), le corps pivote sous le
// pied intérieur (côté où il penche) au lieu du centre des pieds : ce pied ne s'enfonce pas.
export function applyJoints(body, bones, j, liftCur = 0, footPivot = false) {
  // (bodyYaw : le corps tourné sur ses appuis, en avance sur le cap ; dérapage et demi-tour)
  _e.set(j.lean, j.bodyYaw || 0, j.bodyRoll, 'YXZ');
  _q.setFromEuler(_e);
  // pivot P = (px, 0, 0) ; position = P − R·P, plus le rebond vertical
  const px = !footPivot ? 0 : j.bodyRoll < 0 ? FOOT_HALF_GAP : j.bodyRoll > 0 ? -FOOT_HALF_GAP : 0;
  const share = clamp(Math.abs(j.bodyRoll) / 0.12, 0, 1); // transition douce autour de zéro
  _p.set(px * share, 0, 0).applyQuaternion(_q);
  // (bodyX, bodyZ : bassin porté au-dessus de la jambe d'appui, au repos ; repos.js)
  body.position.set(px * share - _p.x + (j.bodyX || 0), j.bodyY * BODY_Y_K - liftCur - _p.y, -_p.z + (j.bodyZ || 0));
  body.rotation.copy(_e);
  _e.order = 'XYZ';
  body.scale.set(j.sx, j.sy, j.sx);
  bones[B.HIPS].rotation.set(0, (j.hipsY || 0) - j.torsoY * 0.4, j.hipsZ);
  bones[B.TORSO].rotation.set(j.torsoX, j.torsoY, j.torsoZ - j.hipsZ * 0.7);
  bones[B.NECK].rotation.set(j.neckX, j.neckY, j.neckZ);
  bones[B.HEAD].rotation.set(j.headX, j.headY, j.headZ);
  bones[B.ARM_L].rotation.set(j.armLX, 0, j.armLZ);
  bones[B.FORE_L].rotation.set(j.foreL, 0, 0);
  bones[B.HAND_L].rotation.set(j.wristLX, 0, j.wristLZ);
  bones[B.ARM_R].rotation.set(j.armRX, 0, j.armRZ);
  bones[B.FORE_R].rotation.set(j.foreR, 0, 0);
  bones[B.HAND_R].rotation.set(j.wristRX, 0, j.wristRZ);
  // (ecart : jambes ouvertes, chute libre ; chutePose.js)
  bones[B.THIGH_L].rotation.set(j.thighL, 0, -j.hipsZ - (j.ecart || 0) - (j.ecartL || 0));
  bones[B.SHIN_L].rotation.set(j.shinL, 0, 0);
  bones[B.FOOT_L].rotation.set(j.footL, 0, 0);
  bones[B.THIGH_R].rotation.set(j.thighR, 0, -j.hipsZ + (j.ecart || 0) + (j.ecartR || 0));
  bones[B.SHIN_R].rotation.set(j.shinR, 0, 0);
  bones[B.FOOT_R].rotation.set(j.footR, 0, 0);
}

// Matrice os → racine du personnage (spin · corps · maillage · chaîne d'os), sans passer par
// la scène : la racine est aux pieds, orientée selon le cap.
const _chain = [];
export function boneToRoot(rig, bone, out) {
  _chain.length = 0;
  for (let i = bone; i >= 0; i = PARENT[i]) _chain.push(i);
  rig.spin.updateMatrix();
  rig.body.updateMatrix();
  out.multiplyMatrices(rig.spin.matrix, rig.body.matrix);
  if (rig.mesh) {
    rig.mesh.updateMatrix();
    out.multiply(rig.mesh.matrix);
  }
  for (let k = _chain.length - 1; k >= 0; k--) {
    const b = rig.bones[_chain[k]];
    b.updateMatrix();
    out.multiply(b.matrix);
  }
  return out;
}

const _mParent = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _mA = new THREE.Matrix4();
const _mB = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _d = new THREE.Vector3();
const _h = new THREE.Vector3();
const _ax = new THREE.Vector3();
const _c = new THREE.Vector3();
const _u = new THREE.Vector3();
const _x2 = new THREE.Vector3();
const _qIk = new THREE.Quaternion();
const _qAnim = new THREE.Quaternion();
const FORWARD = new THREE.Vector3(0, 0, 1);

// Position (repère racine) de l'épaule du côté demandé.
export function shoulderInRoot(rig, side, out) {
  boneToRoot(rig, ARM[side].arm, _mParent);
  return out.setFromMatrixPosition(_mParent);
}

// Cinématique inverse à deux segments : amène le centre de la main du côté `side` (+1 : os R,
// x > 0 ; −1 : os L) vers `target` (repère racine), mélangée à la pose animée par `w` (0 à 1).
// Le coude plie vers l'avant (charnière en x, comme l'animation). Rend la distance restante
// entre la main et la cible (0 si atteinte, quelques millimètres bras presque tendu).
// hinge : 'avant' (défaut, main vers le sol) prend pour charnière avant × direction de la cible ;
// 'cote' (bras levés : grimpe, poirier) prend l'axe x du buste projeté perpendiculairement à la
// direction, qui ne se retourne pas quand la cible passe au-dessus de l'épaule. memo (vecteur gardé
// par le personnage, nul au départ) : la charnière précédente, tirée à chaque appel vers la préférée
// en proportion de la netteté de celle-ci ; quand la cible passe à côté de l'épaule (direction ≈ x,
// préférée dégénérée), la charnière ne bascule pas d'un coup.
const HINGE_PULL = 0.25;
const _pm = new THREE.Vector3();
export function reachHand(rig, j, side, target, w, hinge = 'avant', memo = null) {
  const S = ARM[side];
  if (w <= 1e-4) return 0;
  const bones = rig.bones;
  // repère du parent du bras (torse) → racine
  boneToRoot(rig, PARENT[S.arm], _mParent);
  _inv.copy(_mParent).invert();
  _d.copy(target).applyMatrix4(_inv);
  _s.copy(bones[S.arm].position);
  _d.sub(_s); // épaule → cible, dans le repère du torse (échelle du corps comprise)
  const D = _d.length();
  const a = UPPER;
  const b = LOWER;
  // extension adoucie près du bras tendu (sinon le coude claque) : au-delà de 94 % de la
  // longueur, la distance atteinte tend vers la longueur sans l'atteindre
  const L = a + b;
  const d0 = L * 0.94;
  const Ds = D <= d0 ? D : d0 + (L - d0) * (1 - Math.exp(-(D - d0) / (L - d0)));
  const Dc = clamp(Ds, Math.abs(a - b) + 1e-4, L - 1e-4);
  // pli du coude (0 : bras tendu)
  const cosIn = clamp((a * a + b * b - Dc * Dc) / (2 * a * b), -1, 1);
  const phi = Math.PI - Math.acos(cosIn);
  // main dans le repère du bras (coude plié vers l'avant autour de x) : (0, hy, hz)
  const hy = -a - b * Math.cos(phi);
  const hz = b * Math.sin(phi);
  // Rotation de l'épaule qui envoie cette main sur la cible, la charnière du coude restant
  // perpendiculaire à l'avant du torse (le coude pointe vers l'arrière) :
  // repère local [x, ĥ, x × ĥ] → repère visé [x', û, x' × û], avec x' = avant × û.
  _h.set(0, hy, hz).normalize();
  _ax.set(1, 0, 0);
  _c.crossVectors(_ax, _h);
  _mA.makeBasis(_ax, _h, _c);
  _u.copy(_d).normalize();
  if (hinge === 'cote') {
    _x2.set(1, 0, 0).addScaledVector(_u, -_u.x);
    if (memo && memo.lengthSq() > 0.25) {
      _pm.copy(memo).addScaledVector(_u, -memo.dot(_u));
      _x2.multiplyScalar(HINGE_PULL).addScaledVector(_pm, 1 - HINGE_PULL);
    }
  } else _x2.crossVectors(FORWARD, _u);
  if (_x2.lengthSq() < 1e-8) _x2.set(1, 0, 0);
  _x2.normalize();
  if (memo) memo.copy(_x2);
  _c.crossVectors(_x2, _u);
  _mB.makeBasis(_x2, _u, _c);
  _mA.transpose();
  _mB.multiply(_mA);
  _qIk.setFromRotationMatrix(_mB);
  _qAnim.setFromEuler(_e.set(j[S.kx], 0, j[S.kz]));
  bones[S.arm].quaternion.copy(_qAnim).slerp(_qIk, w);
  const lerpA = (from, to) => from + wrap(to - from) * w;
  bones[S.fore].rotation.set(lerpA(j[S.kf], -phi), 0, 0);
  // poignet presque droit : la paume regarde le sol
  bones[S.hand].rotation.set(lerpA(j[S.kwx], 0), 0, lerpA(j[S.kwz], 0));
  return Math.max(0, D - Dc) * w;
}

// Centre de la main (repère racine) du côté demandé, après pose et cinématique inverse.
export function handInRoot(rig, side, out) {
  boneToRoot(rig, ARM[side].hand, _mParent);
  return out.setFromMatrixPosition(_mParent);
}

// ---------------------------------------------------------------------------
// Épée et appuis (combatPose.js) : directions et points donnés dans le repère du corps avant le tour du salto
// (racine du personnage quand spin est au repos).
const LEG = {
  [1]: { thigh: B.THIGH_R, shin: B.SHIN_R, foot: B.FOOT_R },
  [-1]: { thigh: B.THIGH_L, shin: B.SHIN_L, foot: B.FOOT_L },
};
const restOffset = (bone) => new THREE.Vector3(REST[bone][0] - REST[PARENT[bone]][0], REST[bone][1] - REST[PARENT[bone]][1], REST[bone][2] - REST[PARENT[bone]][2]);
export const ANKLE = REST[B.FOOT_R][1]; // hauteur de la cheville, pied à plat
export const ARM_LENGTH = UPPER + LOWER;
const BALL = 0.085; // m : de la cheville à l'avant du pied, où pivote un talon qui se lève

// Matrice os → repère du corps avant le tour (comme boneToRoot sans spin)
export function boneToBody(rig, bone, out) {
  _chain.length = 0;
  for (let i = bone; i >= 0; i = PARENT[i]) _chain.push(i);
  rig.body.updateMatrix();
  out.copy(rig.body.matrix);
  if (rig.mesh) {
    rig.mesh.updateMatrix();
    out.multiply(rig.mesh.matrix);
  }
  for (let k = _chain.length - 1; k >= 0; k--) {
    const b = rig.bones[_chain[k]];
    b.updateMatrix();
    out.multiply(b.matrix);
  }
  return out;
}

const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const basisQuat = (x, y, z, out) => out.setFromRotationMatrix(_m2.makeBasis(x, y, z));

// Épaule (repère du corps avant le tour)
export function shoulderInBody(rig, side, out) {
  return out.setFromMatrixPosition(boneToBody(rig, ARM[side].arm, _m1));
}

// Amène la main du côté `side` en `target`, coude du côté de `pole` (directions du repère du corps)
export function solveArm(rig, side, target, pole) {
  const S = ARM[side];
  const bones = rig.bones;
  boneToBody(rig, PARENT[S.arm], _m1).invert();
  const d = _v1.copy(target).applyMatrix4(_m1).sub(bones[S.arm].position);
  const p = _v2.copy(pole).transformDirection(_m1);
  const D = clamp(d.length(), Math.abs(UPPER - LOWER) + 0.02, ARM_LENGTH * 0.997);
  d.normalize();
  p.addScaledVector(d, -p.dot(d));
  if (p.lengthSq() < 1e-6) p.set(0, -1, 0).addScaledVector(d, d.y);
  p.normalize();
  const cosA = clamp((UPPER * UPPER + D * D - LOWER * LOWER) / (2 * UPPER * D), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  // bras : −y vers le coude, +z du côté où l'avant-bras se replie
  const y = _v3.copy(d).multiplyScalar(-cosA).addScaledVector(p, -sinA);
  const z = _v4.copy(d).multiplyScalar(sinA).addScaledVector(p, -cosA);
  basisQuat(_v5.crossVectors(y, z), y, z, bones[S.arm].quaternion);
  const cosIn = clamp((UPPER * UPPER + LOWER * LOWER - D * D) / (2 * UPPER * LOWER), -1, 1);
  bones[S.fore].rotation.set(-(Math.PI - Math.acos(cosIn)), 0, 0);
  bones[S.hand].quaternion.identity();
}

// Poing tourné vers la lame (dir : de la poignée à la pointe ; lead : sens où vont les doigts), borné au
// poignet : pli `pli` et torsion `torsion` au plus ; le reste, la poignée le prend dans le poing.
export function solveHand(rig, side, dir, lead, pli = 0.65, torsion = 1.2) {
  const S = ARM[side];
  boneToBody(rig, S.fore, _m1).invert();
  const z = _v1.copy(dir).transformDirection(_m1);
  const y = _v2.copy(lead).transformDirection(_m1).negate();
  y.addScaledVector(z, -y.dot(z));
  if (y.lengthSq() < 1e-6) return;
  y.normalize();
  basisQuat(_v3.crossVectors(y, z), y, z, _q1);
  // torsion autour de l'avant-bras (y), puis pli
  const tw = 2 * Math.atan2(_q1.y, _q1.w);
  const a = clamp(wrap(tw), -torsion, torsion);
  _q2.set(0, Math.sin(wrap(tw) / 2), 0, Math.cos(wrap(tw) / 2));
  _q3.copy(_q1).multiply(_q2.invert()); // pli seul
  if (_q3.w < 0) _q3.set(-_q3.x, -_q3.y, -_q3.z, -_q3.w);
  const bend = 2 * Math.acos(clamp(_q3.w, -1, 1));
  _q2.identity().slerp(_q3, bend > pli ? pli / bend : 1);
  rig.bones[S.hand].quaternion.copy(_q2).multiply(_q3.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)));
}

const A_LEG = { [1]: restOffset(B.SHIN_R), [-1]: restOffset(B.SHIN_L) };
const B_LEG = { [1]: restOffset(B.FOOT_R), [-1]: restOffset(B.FOOT_L) };
export const LEG_LENGTH = A_LEG[1].length() + B_LEG[1].length();

// Cheville visée pour un pied posé en (x, y, z) du repère du personnage (à plat : cheville à ANKLE au-dessus),
// talon levé de `talon` rad autour de l'avant du pied
export function ankleTarget(f, talon, out) {
  const up = ANKLE * Math.cos(talon) + BALL * Math.sin(talon);
  const fwd = BALL * (1 - Math.cos(talon)) + ANKLE * Math.sin(talon);
  return out.set(f.lx + Math.sin(f.lyaw) * fwd, f.ly + up, f.lz + Math.cos(f.lyaw) * fwd);
}

// Hanche (repère du corps avant le tour)
export function hipInBody(rig, side, out) {
  return out.setFromMatrixPosition(boneToBody(rig, LEG[side].thigh, _m1));
}

// Amène la cheville en `ankle`, genou vers le cap `yaw`, pied tourné de `footYaw` et penché de `pitch` (talon levé
// > 0) et roulé de `roll` ; kneeUp : genou visé au-dessus de l'horizontale (rad ; assis, jambes devant soi) ; mélangé à la
// pose des os par w. Rend ce qui manque pour atteindre la cible (m).
export function solveLeg(rig, side, ankle, kneeYaw, footYaw, pitch, w, roll = 0, kneeUp = 0) {
  if (w <= 1e-4) return 0;
  const L = LEG[side];
  const bones = rig.bones;
  const A = A_LEG[side];
  const E = B_LEG[side];
  boneToBody(rig, PARENT[L.thigh], _m1).invert();
  const d = _v1.copy(ankle).applyMatrix4(_m1).sub(bones[L.thigh].position);
  const D = d.length();
  const P = A.y * E.y + A.z * E.z;
  const Q = A.z * E.y - A.y * E.z;
  const R = Math.hypot(P, Q);
  const k = ((D * D - A.lengthSq() - E.lengthSq()) / 2 - A.x * E.x) / R;
  const knee = Math.max(0.02, Math.atan2(Q, P) + Math.acos(clamp(k, -1, 1)));
  const c = Math.cos(knee);
  const s = Math.sin(knee);
  const e = _v2.set(A.x + E.x, A.y + E.y * c - E.z * s, A.z + E.y * s + E.z * c).normalize();
  d.normalize();
  const fwd = _v3.set(Math.sin(kneeYaw) * Math.cos(kneeUp), Math.sin(kneeUp), Math.cos(kneeYaw) * Math.cos(kneeUp)).transformDirection(_m1);
  const h = _v4.crossVectors(fwd, d);
  if (h.lengthSq() < 1e-6) h.set(1, 0, 0);
  h.normalize();
  basisQuat(h, d, _v5.crossVectors(h, d), _q1);
  const lx = _v4.set(1, 0, 0).addScaledVector(e, -e.x).normalize();
  basisQuat(lx, e, _v5.crossVectors(lx, e), _q2);
  _q1.multiply(_q2.invert());
  bones[L.thigh].quaternion.slerp(_q1, w);
  _q1.set(Math.sin(knee / 2), 0, 0, Math.cos(knee / 2));
  bones[L.shin].quaternion.slerp(_q1, w);
  // pied à plat (ou talon levé) dans le repère du personnage
  boneToBody(rig, L.shin, _m1);
  _m1.decompose(_v1, _q2, _v2);
  _q1.setFromEuler(_e.set(pitch, footYaw, roll, 'YXZ'));
  _e.order = 'XYZ';
  bones[L.foot].quaternion.slerp(_q2.invert().multiply(_q1), w);
  return Math.max(0, D - LEG_LENGTH);
}

// Squelette minimal pour les tests (même hiérarchie et mêmes positions que Character.js).
export function buildRig() {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  const body = new THREE.Group();
  const mesh = new THREE.Object3D();
  root.add(spin);
  spin.add(body);
  body.add(mesh);
  const bones = REST.map(() => new THREE.Bone());
  bones.forEach((bone, i) => {
    const parent = PARENT[i] < 0 ? [0, 0, 0] : REST[PARENT[i]];
    bone.position.set(REST[i][0] - parent[0], REST[i][1] - parent[1], REST[i][2] - parent[2]);
    (PARENT[i] < 0 ? mesh : bones[PARENT[i]]).add(bone);
  });
  return { root, spin, body, mesh, bones };
}

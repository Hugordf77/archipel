// Instants d'un battement, avec les poses du jeu (poseAigle.js, cavalier.js), pour vol.py : node vol.mjs <sortie.json>
// Le cavalier est un mannequin : positions de ses os dans le repère du jeu.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { poseAigle, portance } from '../../../../src/entities/aigle/poseAigle.js';
import { SELLE, cavalierOs, cavalierPose } from '../../../../src/entities/aigle/cavalier.js';
import { applyJoints, buildRig } from '../../../../src/entities/locomotion/rig.js';
import { B } from '../../../../src/models/personnage/commun.js';

const BASE = { bodyX: 0, bodyZ: 0, lean: 0, bodyRoll: 0, sx: 1, sy: 1, hipsY: 0, hipsZ: 0, torsoY: 0, neckY: 0, wristLX: 0, wristLZ: 0, wristRX: 0, wristRZ: 0, footL: 0, footR: 0 };
const MEMBRES = [['HIPS', 'TORSO', 0.12], ['TORSO', 'NECK', 0.12], ['HEAD', 'HEAD', 0.2], ...['L', 'R'].flatMap((c) => [[`ARM_${c}`, `FORE_${c}`, 0.045], [`FORE_${c}`, `HAND_${c}`, 0.045], [`THIGH_${c}`, `SHIN_${c}`, 0.07], [`SHIN_${c}`, `FOOT_${c}`, 0.055], [`FOOT_${c}`, `FOOT_${c}`, 0.075]])];
const instants = [];
const ajoute = (nom, e, vue) => {
  const { souleve, cabre } = portance(e.phase, e.ampleur);
  const tangage = (e.tangage || 0) + cabre;
  const os = {};
  for (const [n, v] of Object.entries(poseAigle({ ...e, tangage }))) if (typeof v !== 'number') {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0], v[1], v[2], 'YXZ'));
    os[n] = [q.w, q.x, q.y, q.z];
  }
  const rig = buildRig();
  const T = { ...BASE };
  cavalierPose(T, { phase: e.phase, force: e.ampleur / 0.8, tangage, roulis: e.virage || 0, allure: e.pique ? 1 : 0.5, regard: e.regard || 0, pique: e.pique || 0 });
  applyJoints(rig.body, rig.bones, T);
  cavalierOs(rig, T, 1);
  rig.root.updateMatrixWorld(true);
  const p = (n) => { const v = new THREE.Vector3().setFromMatrixPosition(rig.bones[B[n]].matrixWorld); if (n === 'HEAD') v.y += 0.2; return [v.x, v.y + SELLE.y, v.z + SELLE.z]; };
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tangage, 0, e.virage || 0, 'YXZ'));
  instants.push({ nom, vue, os, souleve, corps: [q.w, q.x, q.y, q.z], membres: MEMBRES.map(([a, b, r]) => [p(a), p(b), r]) });
};
for (let i = 0; i < 8; i++) ajoute(`battement ${i + 1}`, { phase: (1.5 + i / 4) * Math.PI, ampleur: 0.75 }, 'cote');
const bas = { phase: 2 * Math.PI, ampleur: 0.75 };
ajoute('assise', bas, 'assise');
ajoute('assise face', bas, 'assise_face');
ajoute('virage', { phase: 0, ampleur: 0, virage: 0.5, eventail: 0.4, regard: -0.3 }, 'arriere');
const pique = { phase: 0, ampleur: 0, repli: 1, tangage: 1.12, pique: 1 };
ajoute('piqué', pique, 'cote');
ajoute('piqué, dessus', pique, 'dessus');
ajoute('piqué, assise', pique, 'assise');
ajoute('redressement', { phase: 0, ampleur: 0, repli: 0.45, leve: 0.65, eventail: 0.9, tangage: 0.5, pique: 0.1 }, 'arriere');
ajoute('lancé', { phase: 0, ampleur: 0, repli: 0.3 }, 'arriere');
writeFileSync(process.argv[2], JSON.stringify(instants));

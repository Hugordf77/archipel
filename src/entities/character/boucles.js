// Anneaux d'oreille portés par le joueur (models/personnage/accessoires/bijoux.js) : chacun pend au lobe comme un petit
// pendule, poussé par les mouvements de la tête ; il se balance à la course et au saut, et se calme à l'arrêt.
import * as THREE from 'three';
import { B, GABARIT } from '../../models/personnage/commun.js';
import { ANNEAU, anneauGeometry } from '../../models/personnage/accessoires/bijoux.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { boneToRoot } from '../locomotion/rig.js';
import { Matrices, maillageMatrices, versTete } from './persoModele.js';

export const BALANCE = {
  L: 0.03, // longueur du pendule (m) : un peu plus que l'anneau, pour un balancement lisible
  g: 9.8,
  frein: 7, // (1/s)
  max: 0.95, // plus grand écart à la verticale de la tête (rad)
};
const PAS = 1 / 240;
const BAS = new THREE.Vector3(0, -1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _d = new THREE.Vector3();

// un pas du pendule : a, point d'accroche ; p, v : bout et sa vitesse (monde)
export function balancer(p, v, a, dt) {
  v.y -= BALANCE.g * dt;
  v.multiplyScalar(Math.max(0, 1 - BALANCE.frein * dt));
  _s.copy(p);
  p.addScaledVector(v, dt).sub(a).setLength(BALANCE.L).add(a);
  v.subVectors(p, _s).divideScalar(dt);
}

export class Boucles {
  // cotes : [1] une oreille (la gauche du joueur), [1, -1] les deux
  constructor(ch, couleur, metal, cotes) {
    this.ch = ch;
    this.mat = toonMaterial({ vertexColors: true, aId: true, outline: 0.5, rim: 0.9, pigment: 0, character: true, plis: true });
    this.geo = anneauGeometry(couleur, metal);
    this.matrices = new Matrices(1);
    const e = GABARIT.tete ?? [1, 1, 1];
    this.liste = cotes.map((sx) => {
      const mesh = maillageMatrices(this.geo, this.mat, this.matrices);
      mesh.name = 'anneau';
      mesh.scale.set(1 / e[0], 1 / e[1], 1 / e[2]);
      const [x, y, z] = ANNEAU.lobe;
      mesh.position.set(...versTete([sx * x, y, z]).pos);
      ch.bones[B.HEAD].add(mesh);
      return { sx, mesh, p: new THREE.Vector3(), v: new THREE.Vector3(), avant: new THREE.Vector3(), pret: false, lacet: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sx * ANNEAU.lacet) };
    });
    for (const b of this.liste) b.mesh.quaternion.copy(b.lacet);
  }

  update(dt) {
    if (!(dt > 0)) return;
    const { root } = this.ch;
    boneToRoot(this.ch._rig, B.HEAD, _m);
    _m.premultiply(_mr.compose(root.position, root.quaternion, UN));
    _m.decompose(_a, _q, _s);
    const inverse = _q.invert();
    for (const b of this.liste) {
      _a.copy(b.mesh.position).applyMatrix4(_m);
      if (!b.pret || dt > 0.2 || _a.distanceToSquared(b.avant) > 4) {
        b.p.copy(_a).addScaledVector(BAS, BALANCE.L);
        b.v.set(0, 0, 0);
        b.avant.copy(_a);
        b.pret = true;
      }
      const n = Math.max(1, Math.ceil(dt / PAS));
      for (let i = 1; i <= n; i++) balancer(b.p, b.v, _d.lerpVectors(b.avant, _a, i / n), dt / n);
      b.avant.copy(_a);
      // direction dans le repère de la tête ; jamais dans la joue, jamais au-delà de la butée
      _d.subVectors(b.p, _a).applyQuaternion(inverse).normalize();
      if (_d.x * b.sx < 0) _d.x *= 0.15;
      const angle = _d.normalize().angleTo(BAS);
      if (angle > BALANCE.max) _d.lerp(BAS, 1 - BALANCE.max / angle).normalize();
      b.mesh.quaternion.setFromUnitVectors(BAS, _d).multiply(b.lacet);
    }
  }

  dispose() {
    for (const b of this.liste) b.mesh.parent?.remove(b.mesh);
    this.geo.dispose();
    this.mat.dispose();
    this.matrices.dispose();
  }
}
const _mr = new THREE.Matrix4();
const UN = new THREE.Vector3(1, 1, 1);

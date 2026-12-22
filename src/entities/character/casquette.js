// La casquette portée par le joueur (models/personnage/accessoires/casquette.js) : posée sur la tête, elle a sa propre
// inertie. À l'arrêt et à la marche elle ne bouge presque pas ; à la course elle décolle d'un centimètre environ à chaque
// foulée, visière la première ; à la réception d'un saut, un peu plus. Demande du 21/12/2026 : « quand je cours, je veux
// que la casquette saute légèrement ».
import * as THREE from 'three';
import { LAYER_SHADOW } from '../../core/globals.js';
import { B, GABARIT } from '../../models/personnage/commun.js';
import { casquetteGeometry } from '../../models/personnage/accessoires/casquette.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { boneToRoot } from '../locomotion/rig.js';
import { Matrices, maillageMatrices, versTete } from './persoModele.js';

// Réglé sur le mouvement mesuré en jeu : à la course la tête monte et descend de 5 cm, 3,1 fois par seconde.
export const SAUT = {
  part: 0.6, // part des à-coups de la tête que la casquette ne suit pas
  poids: 6.5, // rappel constant vers la tête (m/s²)
  raideur: 240, // et rappel qui grandit avec l'écart (1/s²)
  frein: 7, // (1/s)
  rebond: 0.18, // vitesse rendue en retombant
  max: 0.018, // m, jamais plus haut : au-delà, on verrait le crâne nu sous la visière
  bascule: 5.5, // rad par m d'écart : la visière se lève plus que le front
};
const PAS = 1 / 240;
// charnière : le bord, sur le front (mètres affichés)
const CHARNIERE = [0, 1.285, 0.17];

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();

export class Casquette {
  constructor(ch, couleur) {
    this.ch = ch;
    const g = casquetteGeometry(couleur);
    const q = versTete(g.attributes.position.array, g.attributes.normal.array);
    g.attributes.position.array.set(q.pos);
    g.attributes.normal.array.set(q.nor);
    this.mat = toonMaterial({ vertexColors: true, aId: true, outline: 0.5, rim: 0.8, pigment: 0.35, character: true, plis: true });
    this.matrices = new Matrices(1);
    this.mesh = maillageMatrices(g, this.mat, this.matrices);
    this.mesh.name = 'casquette';
    this.mesh.layers.enable(LAYER_SHADOW);
    this.pivot = new THREE.Vector3(...versTete(CHARNIERE).pos);
    ch.bones[B.HEAD].add(this.mesh);
    this.h = 0; // écart à la tête (m)
    this.v = 0;
    this.y = null; // hauteur et vitesse de la tête à l'image d'avant
    this.vy = 0;
    this.racine = new THREE.Vector3();
  }

  update(dt) {
    if (!(dt > 0)) return;
    const { ch } = this;
    const rp = ch.root.position;
    _v.setFromMatrixPosition(boneToRoot(ch._rig, B.HEAD, _m)).applyQuaternion(ch.root.quaternion);
    const y = rp.y + _v.y;
    // première image, téléportation, longue pause : elle repart posée
    if (this.y === null || dt > 0.2 || rp.distanceToSquared(this.racine) > 4) {
      this.h = this.v = this.vy = 0;
    } else {
      const vy = (y - this.y) / dt;
      this.pousser(vy - this.vy, dt);
      this.vy = vy;
    }
    this.y = y;
    this.racine.copy(rp);
    this.poser();
  }

  // dv : changement de vitesse verticale de la tête pendant dt (m/s), réparti sur les petits pas
  pousser(dv, dt) {
    const n = Math.max(1, Math.ceil(dt / PAS));
    const d = dt / n;
    for (let i = 0; i < n; i++) {
      this.v -= (dv / n) * SAUT.part;
      this.v += (-SAUT.poids - SAUT.raideur * this.h - SAUT.frein * this.v) * d;
      this.h += this.v * d;
      if (this.h <= 0) {
        this.h = 0;
        this.v = this.v < -0.12 ? -this.v * SAUT.rebond : 0;
      } else if (this.h > SAUT.max) {
        this.h = SAUT.max;
        this.v = Math.min(0, this.v);
      }
    }
  }

  poser() {
    const m = this.mesh;
    const r = this.h * SAUT.bascule;
    m.rotation.set(r, 0, 0);
    // tourne autour du bord du front, et monte d'une petite part de l'écart
    _v.copy(this.pivot).applyEuler(m.rotation);
    m.position.copy(this.pivot).sub(_v);
    m.position.y += (this.h * 0.55) / (GABARIT.tete?.[1] ?? 1);
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.matrices.dispose();
  }
}

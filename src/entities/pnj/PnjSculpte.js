// PNJ sculpté (PNJ-051 Vieux villageois, PNJ-052 Guilhem) : même interface que Pnj (root, prop, regarder, update, figer,
// dispose), mêmes os et mêmes poses que le héros, mais un corps, un visage et des vêtements d'un seul maillage venu de
// Blender (models/pnj/vieux-villageois, models/pnj/guilhem ; genome.modele dit lequel, MODELES). Les paupières et les yeux sont des os : clignements sans texture, et les yeux
// partent vers le joueur avant la tête. lod : 0 détaillé, 1 au loin.
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { B, PARENT } from '../../models/personnage/commun.js';
import { OS } from '../../models/pnj/sculpte.js';
import * as VIEUX from '../../models/pnj/vieux-villageois/maillage.js';
import * as GUILHEM from '../../models/pnj/guilhem/maillage.js';
import { applyJoints } from '../locomotion/rig.js';
import { locomotionPose, strideLength, advanceGaitPhase } from '../locomotion/pose.js';
import { mulberry32 } from '../../core/random.js';
import { BASE, Pnj, REGARD } from './Pnj.js';

// Réglages du Vieux villageois : écart des bras en plus de la pose du héros (ventre rond, mains hors de la tunique et
// de la sacoche), part des mouvements gardée (jambes courtes), butée de la tête (la barbe ne passe pas dans la cape),
// menton relevé quand la tête tourne, butées des yeux (rad)
export const ALLURE = { ecart: 0.2, bras: 0.62, jambes: 0.8, corps: 0.6, lacet: 0.8, tangage: 0.22, leve: 0.1, oeil: 0.34, oeilV: 0.2 };
// Guilhem : corps d'adulte, bras écartés du manteau, de la dague et du cheval de bois ; le haut col arrête la tête plus tôt ;
// pans : part du pas suivie par le bas du manteau (SKIRT), balancement de la demi-cape (SCARF)
export const ALLURE_GUILHEM = { ecart: 0.12, bras: 0.6, jambes: 0.8, corps: 0.8, lacet: 0.75, tangage: 0.18, leve: 0.06, oeil: 0.3, oeilV: 0.18, pans: 0.3, cape: 0.05 };

// foulée : longueur des jambes sur celle du héros
const MODELES = {
  'vieux-villageois': { geometrie: VIEUX.geometrieVieuxVillageois, RESTE: VIEUX.RESTE, PAUPIERE: VIEUX.PAUPIERE, hauteur: VIEUX.HAUTEUR, foulee: 0.72, allure: ALLURE, materiau: {} },
  guilhem: { geometrie: GUILHEM.geometrieGuilhem, RESTE: GUILHEM.RESTE, PAUPIERE: GUILHEM.PAUPIERE, hauteur: GUILHEM.HAUTEUR, foulee: 1.12, allure: ALLURE_GUILHEM, materiau: { broderie: 0x8fa9bf }, decor: 'guilhem-decor' },
};
// décor peint (broderies, surpiqûres, gaufrage) : une image de public/textures/pnj, neutre (aucun fil, à plat) avant son
// arrivée et hors du navigateur
function decorPeint(nom) {
  const t = new THREE.DataTexture(new Uint8Array([0, 128, 0, 255]), 1, 1);
  t.needsUpdate = true;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return t;
  const image = new THREE.TextureLoader().load(`${import.meta.env?.BASE_URL || '/'}textures/pnj/${nom}.png`, () => {
    for (const m of MATERIAUX.values()) if (m.uniforms.uDecor?.value === t) m.uniforms.uDecor.value = image;
    t.dispose();
  });
  image.colorSpace = THREE.NoColorSpace;
  image.anisotropy = 8;
  return t;
}
// jointures où la maille se plisse : os, parent, os suivant (axe), enfant (materials.js, PLIS)
const JOINTURES = [
  [B.FORE_L, B.ARM_L, B.HAND_L, -1], [B.FORE_R, B.ARM_R, B.HAND_R, -1], [B.ARM_L, -1, B.FORE_L, B.FORE_L], [B.ARM_R, -1, B.FORE_R, B.FORE_R],
  [B.THIGH_L, B.HIPS, B.SHIN_L, B.SHIN_L], [B.THIGH_R, B.HIPS, B.SHIN_R, B.SHIN_R], [B.SHIN_L, B.THIGH_L, B.FOOT_L, -1], [B.SHIN_R, B.THIGH_R, B.FOOT_R, -1],
];

// matériau d'un modèle, construit une fois (ses jointures sont les siennes)
const MATERIAUX = new Map();
export function materiauSculpte(nom = 'vieux-villageois') {
  if (MATERIAUX.has(nom)) return MATERIAUX.get(nom);
  const { RESTE, materiau, decor } = MODELES[nom];
  const mat = toonMaterial({ vertexColors: true, aId: true, outline: 0.35, rim: 1.1, pigment: 0.2, character: true, plis: true, sculpte: true, ...materiau, ...(decor && { decor: decorPeint(decor) }) });
  MATERIAUX.set(nom, mat);
  const u = mat.uniforms;
  const axe = new THREE.Vector3();
  for (const [os, parent, suivant, enfant] of JOINTURES) {
    const p = RESTE[os];
    const q = RESTE[suivant];
    u.uPliOs.value[os].set(p[0], p[1], p[2], parent);
    axe.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    u.uPliAxe.value[os].set(axe.x, axe.y, axe.z, enfant);
  }
  return mat;
}

const { clamp } = THREE.MathUtils;

export class PnjSculpte {
  constructor(genome, { lod = 0 } = {}) {
    this.genome = genome;
    this.lod = lod;
    this.modele = MODELES[genome.modele];
    const { RESTE } = this.modele;
    this.prop = { hauteur: this.modele.hauteur, foulee: this.modele.foulee };
    this.root = new THREE.Group();
    this.root.name = `pnj ${genome.nom || 'sculpté'}`;
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.bones = RESTE.map(() => new THREE.Bone());
    const geo = this.modele.geometrie(lod);
    this.mesh = new THREE.SkinnedMesh(geo, materiauSculpte(genome.modele));
    this.bones.forEach((b, i) => {
      const p = PARENT[i] < 0 ? [0, 0, 0] : RESTE[PARENT[i]];
      b.position.set(RESTE[i][0] - p[0], RESTE[i][1] - p[1], RESTE[i][2] - p[2]);
      (PARENT[i] < 0 ? this.mesh : this.bones[PARENT[i]]).add(b);
    });
    this.skeleton = new THREE.Skeleton(this.bones);
    this.mesh.bind(this.skeleton);
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(LAYER_SHADOW);
    this.body.add(this.mesh);
    this.triangles = geo.index.count / 3;
    const r = mulberry32((genome.graine ?? 51) + 7);
    this.decalage = r() * 10;
    this.phase = r() * Math.PI * 2;
    this.t = 0;
    this.cligne = 2 + r() * 3;
    this.paupiere = 0; // 0 ouverte, 1 fermée
    this.X = {};
    this.j = { ...BASE };
    this.regardVoulu = { lacet: 0, tangage: 0, actif: false };
    this.regard = { lacet: 0, tangage: 0 };
    this.yeux = { lacet: 0, tangage: 0 };
    this.pose(0);
  }

  // pose à la vitesse v (m/s d'un adulte), au temps et à la phase courants
  pose(v) {
    const { allure: A, PAUPIERE } = this.modele;
    const T = Object.assign(this.j, BASE);
    locomotionPose({ state: 'PNJ', v, vLat: 0, phase: this.phase, now: this.t + this.decalage, aLong: 0, handW: 0, bank: 0 }, T, this.X);
    const d = this.genome.demarche ?? { bras: 1 };
    T.armLX *= d.bras * A.bras;
    T.armRX *= d.bras * A.bras;
    T.armLZ -= A.ecart;
    T.armRZ += A.ecart;
    for (const k of ['thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR']) T[k] *= A.jambes;
    T.bodyY *= A.corps;
    const rg = this.regard;
    T.neckY += rg.lacet * REGARD.cou;
    T.headY += rg.lacet * (1 - REGARD.cou);
    T.headX += rg.tangage - A.leve * Math.min(1, Math.abs(rg.lacet) / A.lacet) ** 2;
    applyJoints(this.body, this.bones, T);
    if (A.pans) {
      // le bas du manteau suit en partie la cuisse qui recule, la cape se balance à contretemps des épaules
      this.bones[B.SKIRT].rotation.x = A.pans * Math.max(T.thighL, T.thighR, 0) * 0.6;
      this.bones[B.SCARF].rotation.set(A.cape * Math.min(v, 1.5) + 0.25 * A.cape * Math.sin(2 * this.phase), 0, 0.6 * A.cape * Math.sin(this.phase) * Math.min(v, 1));
    }
    this.bones[OS.paupieres].rotation.x = this.paupiere * (PAUPIERE.ouverte - PAUPIERE.fermee);
    for (const os of [OS.oeilG, OS.oeilD]) this.bones[os].rotation.set(this.yeux.tangage, this.yeux.lacet, 0, 'YXZ');
    return T;
  }

  // Regarde un point du monde, ou plus rien (null) : mêmes règles que Pnj, aux butées de ce corps
  regarder(cible) {
    const lacet = Pnj.prototype.regarder.call(this, cible);
    const v = this.regardVoulu;
    const A = this.modele.allure;
    v.vise = cible ? v.lacet : 0;
    v.viseV = cible ? v.tangage : 0;
    v.lacet = clamp(v.lacet, -A.lacet, A.lacet);
    v.tangage = clamp(v.tangage, -REGARD.tangage, A.tangage);
    return lacet;
  }

  update(dt, vitesse = 0) {
    this.t += dt;
    const A = this.modele.allure;
    const rg = this.regard;
    const w = this.regardVoulu;
    const k = 1 - Math.exp(-REGARD.vitesse * dt);
    rg.lacet += (w.lacet - rg.lacet) * k;
    rg.tangage += (w.tangage - rg.tangage) * k;
    // les yeux comblent ce que la tête n'a pas encore tourné, trois fois plus vite qu'elle
    const ky = 1 - Math.exp(-3 * REGARD.vitesse * dt);
    this.yeux.lacet += (clamp((w.vise ?? 0) - rg.lacet, -A.oeil, A.oeil) - this.yeux.lacet) * ky;
    this.yeux.tangage += (clamp((w.viseV ?? 0) - rg.tangage, -A.oeilV, A.oeilV) - this.yeux.tangage) * ky;
    const v = vitesse * (this.genome.demarche?.allure ?? 1);
    if (v > 0) this.phase = advanceGaitPhase(this.phase, v * dt, strideLength(v));
    // clignements : 0,16 s toutes les 2 à 5 s, la paupière descend puis remonte
    this.cligne -= dt;
    if (this.cligne <= 0) this.cligne = 2 + ((this.t * 7.13 + this.decalage) % 3);
    this.paupiere = this.cligne < 0.16 ? Math.min(1, 1.6 * Math.sin((Math.PI * this.cligne) / 0.16)) : 0;
    this.pose(v);
  }

  // pose figée (captures)
  figer(phase, t = 0, vitesse = 1.1) {
    this.phase = phase;
    this.t = t;
    this.decalage = 0;
    this.pose(vitesse);
  }

  // géométries et matériau sont partagés : rien à libérer que le squelette
  dispose() {
    this.skeleton.dispose();
  }
}

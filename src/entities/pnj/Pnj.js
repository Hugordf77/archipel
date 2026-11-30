// Un PNJ : maillage skinné sur l'ossature du héros (mêmes os, même hiérarchie), aux proportions de son âge
// et de sa corpulence (ossature.js), visage peint (visage.js) sur la calotte sculptée du héros, animé par
// les mêmes poses que le héros (locomotion/pose.js, rig.js applyJoints) : marche et repos, balancement des
// bras de sa démarche, dos voûté, bras qui porte un accessoire, jupe qui suit la jambe avancée, clignements.
// Sans physique de tissu ni de cheveux (réservée au héros). lod : 0 détaillé, 1 allégé (au loin).
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { B, PARENT, REST, GABARIT } from '../../models/personnage/commun.js';
import { visageGeometry } from '../../models/personnage/tete.js';
import { FACE } from '../character/face.js';
import { applyJoints } from '../locomotion/rig.js';
import { locomotionPose, strideLength, advanceGaitPhase } from '../locomotion/pose.js';
import { construireGeometrie, poseAccessoire, contexte } from '../../models/pnj/assemble.js';
import { proportions, remapper, VOUTE } from './ossature.js';
import { texturePnj, relacherVisage, casesVisage } from './visage.js';
import { mulberry32 } from '../../core/random.js';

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

// matériau commun à tous les PNJ (couleurs par sommet ; l'encre suit l'identifiant de contour, aId)
let MATERIAU = null;
export function materiauPnj() {
  MATERIAU ??= toonMaterial({ vertexColors: true, aId: true, outline: 0.5, rim: 1.25, pigment: 0.35, character: true });
  return MATERIAU;
}
// calotte du visage par version (partagée)
const VISAGES = new Map();
function geometrieVisage(lod) {
  if (!VISAGES.has(lod)) VISAGES.set(lod, visageGeometry({ PHI: FACE.PHI, TOP: FACE.TOP, BOT: FACE.BOT, ATLAS_R: 0.28, NX: lod ? 6 : 12, NY: lod ? 5 : 10 }));
  return VISAGES.get(lod);
}
const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

export class Pnj {
  constructor(genome, { lod = 0 } = {}) {
    this.genome = genome;
    this.lod = lod;
    this.prop = proportions(genome);
    this.root = new THREE.Group();
    this.root.name = `pnj ${genome.nom || genome.graine}`;
    this.body = new THREE.Group();
    this.root.add(this.body);
    // squelette : pivots des proportions (positions locales au parent)
    const P = this.prop.P;
    this.bones = REST.map(() => new THREE.Bone());
    this.bones.forEach((b, i) => {
      const p = PARENT[i];
      b.position.set(P[i][0] - (p < 0 ? 0 : P[p][0]), P[i][1] - (p < 0 ? 0 : P[p][1]), P[i][2] - (p < 0 ? 0 : P[p][2]));
    });
    this.parCouche = {};
    const geo = remapper(construireGeometrie(genome, lod, this.parCouche), this.prop);
    this.mesh = new THREE.SkinnedMesh(geo, materiauPnj());
    this.bones.forEach((b, i) => (PARENT[i] < 0 ? this.mesh : this.bones[PARENT[i]]).add(b));
    this.skeleton = new THREE.Skeleton(this.bones);
    this.mesh.bind(this.skeleton);
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(LAYER_SHADOW);
    this.body.add(this.mesh);
    // visage : calotte sculptée du héros, à l'échelle de la tête, texture peinte des traits du génome
    const { texture, cle } = texturePnj(genome);
    this.cleVisage = cle;
    const ctx = contexte(genome, lod);
    this.faceMat = toonMaterial({ color: ctx.peau, id: ctx.ids.head, rim: 1.25, pigment: 0.2, outline: 0, face: texture, character: true });
    this.cases = { ouverts: casesVisage(false), fermes: casesVisage(true) };
    this.faceMat.uniforms.uEyeCell.value.copy(this.cases.ouverts.yeux);
    this.faceMat.uniforms.uMouthCell.value.copy(this.cases.ouverts.bouche);
    this.face = new THREE.Mesh(geometrieVisage(lod), this.faceMat);
    const k = this.prop.tete;
    this.face.position.set(0, (GABARIT.HC - REST[B.HEAD][1]) * k, 0);
    this.face.scale.setScalar(k);
    this.bones[B.HEAD].add(this.face);
    this.triangles = tris(geo) + tris(this.face.geometry);
    this.parCouche.visagePeint = tris(this.face.geometry);
    // animation
    const r = mulberry32(genome.graine + 7);
    this.decalage = r() * 10;
    this.phase = r() * Math.PI * 2;
    this.t = 0;
    this.cligne = 2 + r() * 3;
    this.ferme = false;
    this.poseMain = poseAccessoire(genome);
    this.X = {};
    this.j = { ...BASE };
    // regard : angles voulus (lacet, tangage ; rad, repère du PNJ) et angles courants, amortis
    this.regardVoulu = { lacet: 0, tangage: 0, actif: false };
    this.regard = { lacet: 0, tangage: 0 };
    this.pose(0);
  }

  // pose à la vitesse v (m/s d'un adulte), au temps et à la phase courants
  pose(v) {
    const d = this.genome.demarche;
    const T = Object.assign(this.j, BASE);
    locomotionPose({ state: 'PNJ', v, vLat: 0, phase: this.phase, now: this.t + this.decalage, aLong: 0, handW: 0, bank: 0 }, T, this.X);
    T.armLX *= d.bras;
    T.armRX *= d.bras;
    if (this.poseMain) {
      T.armRX *= this.poseMain.swing ?? 1;
      T.foreR += this.poseMain.foreR ?? 0;
    }
    // regard : le cou prend un tiers du lacet, la tête le reste et le tangage
    const rg = this.regard;
    T.neckY += rg.lacet * REGARD.cou;
    T.headY += rg.lacet * (1 - REGARD.cou);
    T.headX += rg.tangage;
    const vo = this.prop.voute;
    T.torsoX += vo * VOUTE.torse;
    T.neckX += vo * VOUTE.cou;
    T.headX += vo * VOUTE.tete;
    T.bodyY *= this.prop.kc;
    applyJoints(this.body, this.bones, T);
    // jupe et pans de manteau : suivent un peu la jambe avancée
    this.bones[B.SKIRT].rotation.set(Math.min(T.thighL, T.thighR, 0) * 0.45, 0, 0);
    return T;
  }

  // Regarde un point du monde (x, y, z : la tête de quelqu'un), ou plus rien (null) : la tête et le cou
  // tournent vers lui dans leurs butées (REGARD) ; renvoie le lacet voulu dans le repère du PNJ (rad), que
  // l'appelant peut combler en tournant le corps. Le PNJ doit être à jour dans la scène (matrixWorld).
  regarder(cible) {
    const v = this.regardVoulu;
    if (!cible) {
      v.actif = false;
      v.lacet = 0;
      v.tangage = 0;
      return 0;
    }
    const tete = this.bones[B.NECK].getWorldPosition(_t);
    const local = this.root.worldToLocal(_c.copy(cible));
    const base = this.root.worldToLocal(tete);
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

  // vitesse : m/s de la marche (1,1 : pas tranquille), multipliée par l'allure du génome
  update(dt, vitesse = 0) {
    this.t += dt;
    // la tête rejoint le regard voulu en douceur (et revient devant quand il n'y a plus rien à regarder)
    const k = 1 - Math.exp(-REGARD.vitesse * dt);
    this.regard.lacet += (this.regardVoulu.lacet - this.regard.lacet) * k;
    this.regard.tangage += (this.regardVoulu.tangage - this.regard.tangage) * k;
    const v = vitesse * this.genome.demarche.allure;
    if (v > 0) this.phase = advanceGaitPhase(this.phase, v * dt, strideLength(v));
    // clignements : 0,12 s toutes les 2 à 5 s
    this.cligne -= dt;
    const ferme = this.cligne > 0 && this.cligne < 0.12;
    if (this.cligne <= 0) this.cligne = 2 + ((this.t * 7.13 + this.decalage) % 3);
    if (ferme !== this.ferme) {
      this.ferme = ferme;
      this.faceMat.uniforms.uEyeCell.value.copy((ferme ? this.cases.fermes : this.cases.ouverts).yeux);
    }
    this.pose(v);
  }

  // pose figée (captures : la même pour tous les PNJ d'une planche)
  figer(phase, t = 0, vitesse = 1.1) {
    this.phase = phase;
    this.t = t;
    this.decalage = 0;
    this.pose(vitesse);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.faceMat.dispose();
    relacherVisage(this.cleVisage);
  }
}

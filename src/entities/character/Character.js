import { ESQUIVES } from '../locomotion/motor.js';
import { blesserSol } from '../locomotion/blesse.js';
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW, U } from '../../core/globals.js';
import { SMOKE_VERT, SMOKE_FRAG } from '../../render/shaders/fumee.js';
import { defaultAvatar, sanitizeAvatar, SKINS, HAIR_COLORS, CLOTH_COLORS, BIJOU_COLORS, METAUX } from './avatar.js';
import { FaceAtlas, faceGeometry, EXPRESSIONS, BLINKABLE, EYE, cellUV } from './face.js';
import { Repos } from '../locomotion/repos.js';
import { creerVirage, pasVirage } from '../locomotion/virage.js';
import { PasPoses } from '../locomotion/pasPoses.js';
import { locomotionPose, LOCO_FAMILY, GRIMPE_FAMILIES, murHandTarget, FAMILY_HALFLIFE, COMBAT_FAMILIES, createArmDynamics, stepArmDynamics, handWeightTarget, BANK_MAX, climbRootFrame, axisInRoot, climbHandTarget, perchHandTarget, trunkChord, CLIMB, CLIMB_GAP, climbRenderFrame } from '../locomotion/pose.js';
import { H as MOTOR_STEP } from '../locomotion/motor.js';
import { chutePose, chocPose, gesteSifflet } from '../locomotion/chutePose.js';
import { siffler, lacher } from '../locomotion/sifflet.js';
import { MainSifflet } from './mainSifflet.js';
import { adosseOs, adossePose } from '../locomotion/adosse.js';
import { cavalierPose, cavalierOs } from '../aigle/cavalier.js';
import { applyJoints, reachHand, shoulderInRoot, handInRoot, boneToRoot, HAND_RADIUS, HAND_BRUSH_GAP } from '../locomotion/rig.js';
import { RESSORT, PAN, SAC, JUPE, VENT, GROUPES, hairSpring, stepHair, hairAngles, stepRebond } from './cheveux.js';
import { VisageJoueur } from './visageJoueur.js';
import { VisageMobile } from './visageMobile.js';
import { EcharpeTissu } from './echarpeTissu.js';
import { Casquette } from './casquette.js';
import { Boucles } from './boucles.js';
import { JupeTissu } from './jupeTissu.js';
import { EpeeEnMain } from './epeeEnMain.js';
import { equiperEpee } from './epeeModele.js';
import { equiperSimple } from './hacheModele.js';

// Tenue des armes rangées sur le dos, dans leur place (repère de l'épée : longueur selon −Y depuis la poignée).
// La hache : tête en haut au-dessus de l'épaule, manche vers le bas (18/12/2026, « la position des armes sur le dos
// doit être esthétique »).
export const DOS_ARMES = {
  hache: { rz: Math.PI, x: 0.07, y: -0.4, z: 0 },
  // le bouclier à plat sur le dos, par-dessus les armes croisées ; leurs poignées dépassent aux épaules
  bouclier: { x: 0, y: 0.03, z: -0.012 },
};
// avec le sac (GABARIT.epeeSac, os BAG), quand la tenue diffère : le bouclier plus bas, centré sur le sac
export const DOS_ARMES_SAC = { bouclier: { x: -0.05, y: -0.13, z: -0.01 } };
// tenue en main quand elle diffère du modèle (repère de la main : l'arme vers −Y) : le bouclier face en avant, fil du
// bois debout ; remonté vers la main, car le groupe est décalé de la prise de l'épée (EPEE.prise) : le poing tient la poignée,
// un peu vers l'extérieur (z, le long de la poignée) pour que la jambe ne traverse pas le bord
export const MAIN_ARMES = { bouclier: { rx: -Math.PI / 2, rz: Math.PI / 2, x: -0.035, y: 0.125, z: 0.07 } };
import { CheveuxVivants } from './cheveuxVivants.js';
import { PERSO } from './reglagesPerso.js';
import { chargerPerso, modelePerso, corpsModele, teteModele, matiereModele, teinteModele } from './persoModele.js';
import { CheveuxModele } from './chevelureModele.js';
import { donneesMeches } from '../../models/personnage/coupes/index.js';
import { NB_MECHES } from '../../render/shaders/cheveux.js';
import { B, PARENT, REST, ID, tint, HAIR_STYLES, buildAvatarGeometry, GABARIT, TETE_K, versReel, DYN_PANS, DYN_SAC, DYN_JUPE } from '../../models/personnage/index.js';
import { crayonGeometry } from '../../models/personnage/index.js';
import { teteGeometry, peauJoueur } from '../../models/personnage/corps/sculpte.js';
export { HAIR_STYLES };

// Joueur humain, rond et peint, aux proportions du gabarit (models/personnage/gabarit.js) : héros 2.0
// (5 têtes, 1,58 m sans les cheveux) ou chibi 1.0 (≈ 1,45 m, tête = 40 % de la hauteur).
// Tout le corps, vêtements et cheveux compris, est UN SkinnedMesh à liaison
// rigide (chaque pièce suit un seul os) ; le visage est une calotte texturée
// accrochée à l'os de la tête. Animation 100 % procédurale.

const damp = (k, dt) => 1 - Math.exp(-k * dt);

// ---------------------------------------------------------------------------
// Petites bouffées de poussière peintes quand on court
// ---------------------------------------------------------------------------
function buildDust(n, lit = '#fffaf0', shade = '#c4a47c') {
  const geo = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  const fade = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aFade', fade);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(n).map(() => Math.random() * 10), 1));
  const mat = new THREE.ShaderMaterial({
    name: 'poussiere',
    glslVersion: THREE.GLSL3,
    // dessus plus clair et ombre plus chaude que le sable : la bouffée se lit sur le chemin
    uniforms: { ...U, uCloudLit: { value: new THREE.Color(lit) }, uCloudShade: { value: new THREE.Color(shade) } },
    vertexShader: SMOKE_VERT,
    fragmentShader: SMOKE_FRAG,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.visible = false;
  mesh.userData.fade = fade;
  return mesh;
}

// Réserve de bouffées réutilisées (aucune allocation) : poussière des pas, traînée de
// dérapage, anneau d'atterrissage, roulade ; une seconde réserve claire pour l'écume,
// le souffle et la sueur. Coordonnées de scène (absolues − ORIGIN).
class PuffPool {
  constructor(n, lit, shade) {
    this.mesh = buildDust(n, lit, shade);
    this.fade = this.mesh.userData.fade;
    this.items = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s: 0.2, grow: 0.3, drag: 2, grav: 0, alive: false }));
    this.next = 0;
    this._m = new THREE.Matrix4();
  }

  spawn(x, y, z, o = {}) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    it.alive = true;
    it.x = x;
    it.y = y;
    it.z = z;
    it.vx = o.vx ?? 0;
    it.vy = o.vy ?? 0.35;
    it.vz = o.vz ?? 0;
    it.t = 0;
    it.life = o.life ?? 0.6;
    it.s = o.size ?? 0.18;
    it.grow = o.grow ?? 0.3;
    it.drag = o.drag ?? 2.5;
    it.grav = o.grav ?? 0;
  }

  update(dt) {
    let n = 0;
    const m = this._m;
    for (const it of this.items) {
      if (!it.alive) continue;
      it.t += dt;
      if (it.t >= it.life) {
        it.alive = false;
        continue;
      }
      const k = Math.exp(-it.drag * dt);
      it.vx *= k;
      it.vz *= k;
      it.vy = it.vy * k - it.grav * dt;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.z += it.vz * dt;
      const u = it.t / it.life;
      const size = it.s + u * it.grow;
      m.makeScale(size, size, size).setPosition(it.x, it.y, it.z);
      this.mesh.setMatrixAt(n, m);
      this.fade.setX(n, Math.min(1, Math.sin(Math.min(1, u * 1.6) * Math.PI) * (1 - u) * 1.5));
      n++;
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.fade.needsUpdate = true;
    }
  }
}

const BASE = {
  bodyX: 0, bodyY: 0, bodyZ: 0, lean: 0, bodyRoll: 0, bodyYaw: 0, sx: 1, sy: 1, hipsY: 0, hipsZ: 0, torsoX: 0, torsoY: 0, torsoZ: 0,
  neckX: 0, neckY: 0, neckZ: 0,
  headX: 0, headY: 0, headZ: 0,
  armLX: 0, armLZ: -0.2, armRX: 0, armRZ: 0.2, foreL: -0.15, foreR: -0.15,
  wristLX: 0, wristLZ: 0, wristRX: 0, wristRZ: 0,
  thighL: 0, thighR: 0, shinL: 0, shinR: 0, footL: 0, footR: 0, ecart: 0, ecartL: 0, ecartR: 0,
};
const _crown = new THREE.Vector3();
const HAUT = new THREE.Vector3(0, 1, 0);
const CHEVILLES = 0.16; // m : où une main se referme sur ses bottes
// Jointures qui plient le tissu (materials.js, PLIS) : [os, son parent (−1 : pas de pli à son pivot), os
// suivant le long du membre (axe), enfant dont la jointure plie aussi cet os (−1 : aucun)] ; taille (le bas
// du buste), coudes, hanches, genoux. Pas l'épaule : sur le dôme de la manche bouffante, les plis se
// mêlaient aux rayures du pull en hachures
const PLI_JOINTURES = [
  [B.TORSO, B.HIPS, B.NECK, -1],
  [B.ARM_L, -1, B.FORE_L, B.FORE_L],
  [B.ARM_R, -1, B.FORE_R, B.FORE_R],
  [B.FORE_L, B.ARM_L, B.HAND_L, -1],
  [B.FORE_R, B.ARM_R, B.HAND_R, -1],
  [B.THIGH_L, B.HIPS, B.SHIN_L, B.SHIN_L],
  [B.THIGH_R, B.HIPS, B.SHIN_R, B.SHIN_R],
  [B.SHIN_L, B.THIGH_L, B.FOOT_L, -1],
  [B.SHIN_R, B.THIGH_R, B.FOOT_R, -1],
];
const _pliAxe = new THREE.Vector3();
const OS_CHEVEUX = [B.HAIR_A, B.HAIR_B, B.HAIR_C, B.HAIR_D];
// point du torse où l'écharpe et le sac mesurent l'accélération (repère de l'os du torse : entre le nœud
// de l'écharpe et le haut du sac)
const CLOTH_POINT = new THREE.Vector3(0.06, versReel(B.TORSO, [0, 1.0, 0])[1] - REST[B.TORSO][1], -0.08);
// grimpe : durée (s) du glissement des cibles des mains à l'accroche et entre tronc et poirier
const CLIMB_BLEND = 0.25;
// grimpe : durée (s) du retour des mains à l'animation, une fois revenues à leur pose en quittant le tronc
const CLIMB_RELEASE = 0.12;
// grimpe : vitesse de rotation maximale (rad/s) des os des bras, et ces os
const ARM_RATE = 30;
const ARM_BONES = [B.ARM_L, B.FORE_L, B.HAND_L, B.ARM_R, B.FORE_R, B.HAND_R];
// poirier : durée (s) de la bascule par-dessus les mains, à l'aller et au retour
const PERCH_FLIP = 0.4;

export class Character {
  constructor(avatar = defaultAvatar()) {
    this.id = ID.body;
    this.root = new THREE.Group();
    this.root.name = 'personnage';
    this.body = new THREE.Group();
    // pivot de roulade : tourne autour du centre du corps (voir locomotion/pose.js)
    this.spin = new THREE.Group();
    this.root.add(this.spin);
    this.spin.add(this.body);
    // Épée portée dans le dos (modèle : epeeModele.js), indépendante des os et de l'inventaire.
    // Elle suit le corps pendant la marche et les roulades sans modifier le modèle catalogue.
    this.backSword = new THREE.Group();
    this.backSword.name = 'épée de dos';
    this.backSword.position.set(...GABARIT.epee.p);
    this.backSword.rotation.z = GABARIT.epee.rz;
    // une arme par groupe, une seule visible (porterArme, choix de la roulette : gameplay/armes.js) ; l'épée par défaut
    this.adosse = { u: 0, pente: 0.35, assise: 0 }; // pose « adosse » (écran-titre)
    this.armes = { epee: new THREE.Group(), hache: new THREE.Group(), bouclier: new THREE.Group() };
    this.armes.hache.visible = false;
    this.armes.bouclier.visible = false;
    for (const g of Object.values(this.armes)) this.backSword.add(g);
    // trois places sur le dos (placeSword) : chaque arme portée garde la sienne ; l'arme tenue est dans backSword,
    // posé sur sa place tant qu'elle n'est pas tirée (porterArme)
    this.fourreaux = [0, 1, 2].map((i) => Object.assign(new THREE.Group(), { name: `arme de dos ${i + 1}` }));
    this.placeTenue = 0;
    equiperEpee(this.armes.epee);
    equiperSimple(this.armes.hache, 'hache');
    equiperSimple(this.armes.bouclier, 'bouclier');
    // contour « doux » : l'encre suit les frontières entre masses, pas chaque mèche
    this.mat = toonMaterial({ vertexColors: true, aId: true, outline: 0.5, rim: 1.25, pigment: 0.35, character: true, cheveux: true, plis: true });
    // mèches guides de la coupe (shaders/cheveux.js : tangente, brins) et bascule du détail (reglagesPerso.js)
    this.mat.uniforms.uMeches = { value: Array.from({ length: NB_MECHES * 4 }, () => new THREE.Vector4()) };
    this.mat.uniforms.uCheveuxDetail = { value: PERSO.cheveux };

    // squelette
    this.bones = REST.map(() => new THREE.Bone());
    this.restLocal = REST.map(() => new THREE.Vector3());
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.mat);
    this.bones.forEach((b, i) => (PARENT[i] < 0 ? this.mesh : this.bones[PARENT[i]]).add(b));
    // Accrochée au torse plutôt qu'au pivot global : elle suit ses inclinaisons et reste
    // plaquée au dos malgré les poses et les mouvements du personnage.
    this.bones[B.TORSO].add(this.backSword);
    this.skeleton = new THREE.Skeleton(this.bones);
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(LAYER_SHADOW);
    this.body.add(this.mesh);

    // main droite : ce qu'on tient (arrosoir, crayon)
    this.hand = new THREE.Object3D();
    this.hand.position.set(0, 0, 0.008);
    this.bones[B.HAND_R].add(this.hand);

    // visage
    // (aventurier : toute la tête est ce maillage, sculptée dans Blender, models/personnage/corps/sculpte.js ; chibi :
    // calotte peinte posée sur le crâne)
    const sculpte = GABARIT.nom !== 'chibi';
    this.atlas = sculpte ? new VisageJoueur() : new FaceAtlas();
    this.modele = null; // modèle renforcé porté en ce moment (persoModele.js)
    this.niveau = 0; // sa finesse : 0 près, 1 loin
    this.poserTete();
    this.eyeCell = -1;
    this.mouthCell = -1;
    this.expression = 'neutre';

    this.dustPool = new PuffPool(64, '#fffaf0', '#c4a47c');
    this.foamPool = new PuffPool(48, '#ffffff', '#b9d8ec');
    this.dust = this.dustPool.mesh;
    this.foam = this.foamPool.mesh;
    this._m = new THREE.Matrix4();
    this._v = new THREE.Vector3();

    // état d'animation
    this.pose = 'idle';
    this.previousPose = 'idle';
    this.poseTime = 0;
    this.phase = 0;
    this.speed = 0;
    this.speedAccel = 0;
    this.blinkT = 2;
    this.held = null;
    this.squashImpulse = 0;
    this.idleTime = 0;
    this.nextFidget = 0; // au-delà de 1e8 : ni regard ni geste au repos (séries de rendu)
    this.lastStep = 0;
    this.sleepy = false;
    this.clothSprings = {
      hairA: hairSpring(),
      hairB: hairSpring(),
      hairC: hairSpring(),
      hairD: hairSpring(),
      skirt: hairSpring(),
      scarf: { x: 0, vx: 0, y: 0, vy: 0, z: 0, vz: 0 },
      // pans de l'écharpe (os SCARF, SCARF_B) et sac à dos (os BAG ; ty : rebond vertical)
      panA: hairSpring(),
      panB: hairSpring(),
      sac: hairSpring(),
    };
    this.springs = [this.clothSprings.hairA, this.clothSprings.hairB, this.clothSprings.hairC, this.clothSprings.hairD];
    // poussée filtrée de chaque groupe de mèches (retard des pointes sur les racines, cheveux.js GROUPES)
    this.hairPushF = { a: [0, 0, 0], b: [0, 0, 0], c: [0, 0, 0], d: [0, 0, 0] };
    this.prevHeadY = 0;
    // cheveux (hairPush) : racine et sommet du crâne autour d'elle à l'image précédente, leurs vitesses,
    // accélération lissée (state : 0 = à placer, 1 = vitesses à prendre, 2 = en route), orientation de
    // la tête, poussée
    const v3 = () => new THREE.Vector3();
    const inertie = () => ({
      state: 0, p: v3(), prev: v3(), rootPrev: v3(), vr: v3(), vr1: v3(), vo: v3(), vo1: v3(), acc: v3(), a: v3(), w: v3(),
      q: new THREE.Quaternion(), s: v3(), m: new THREE.Matrix4(), push: [0, 0, 0], al: v3(), wl: v3(),
    });
    this._hairDyn = inertie();
    // écharpe et sac : même mesure, au torse (point entre le nœud et le haut du sac)
    this._clothDyn = inertie();
    this._prevPos = null;
    this._estVel = new THREE.Vector3();
    this.j = { ...BASE };
    // transitions de locomotion : écart à effacer (inertialisation) et vitesses des articulations
    this.jv = Object.fromEntries(Object.keys(BASE).map((k) => [k, 0]));
    this.off = Object.fromEntries(Object.keys(BASE).map((k) => [k, 0]));
    this.offV = Object.fromEntries(Object.keys(BASE).map((k) => [k, 0]));
    this.fam = null;
    this.famW = 14;
    this.spinCur = 0;
    this.spinY = this.spinZ = 0; // culbute sur les deux autres axes (projeté en l'air)
    this.liftCur = 0;
    this.lp = { now: 0, startT: 1, breath: 0 };
    this.lx = { spin: 0, lift: 0, expr: null };
    this.moving = false;
    this.startT = 1;
    this.breath = 0;
    this.mal = this.malW = 0; // douleur voulue (gameplay/Vie.js) et montrée, 0 à 1 (locomotion/blesse.js)
    // bras vivants (ressorts secondaires) et main au sol (poids mélangé, côté, cible)
    this.armDyn = createArmDynamics();
    this.armOut = { armLX: 0, armLZ: 0, armRX: 0, armRZ: 0 };
    this.handW = 0;
    this.handSide = 0;
    this.handRise = 0;
    this.handGap = 0;
    this._rig = { spin: this.spin, body: this.body, mesh: this.mesh, bones: this.bones };
    this._mBouche = new THREE.Matrix4();
    this._sifflet = { bras: 0, doigts: 0, entre: 0, ecart: 0, poignet: 0 }; // geste du sifflet (chutePose.js, sifflet.js)
    // pose de repos : appui, respiration, regard, gestes (locomotion/repos.js)
    // course et virages : le corps se tourne en chaîne (virage.js), les pieds se plantent (pasPoses.js)
    this.virage = creerVirage();
    this.pas = new PasPoses(this._rig);
    this.repos = GABARIT.nom === 'chibi' ? null : new Repos(this._rig);
    this.pas.repos = this.repos;
    this._shoulder = new THREE.Vector3();
    this._handTarget = new THREE.Vector3();
    this.handContact = new THREE.Vector3();
    this.handContactOk = false;
    // grimpe : poids des mains sur l'écorce, glissade (bras et jambes serrés), temps depuis l'accroche,
    // repère de la racine sur le tronc et dernières cibles des mains (repère racine)
    this.climbW = 0;
    this.vyPose = 0;
    this.slideW = 0;
    this.grabT = 1;
    this.climbFam = null;
    this.climbGap = 0;
    this.perchSpin = false;
    this.flipT = 0;
    this.enSalto = false; // salto dans le vide en cours (locomotion/salto.js)
    this.tourReste = 0; // rad : tour interrompu qui finit de se résorber, ajouté à celui de la pose
    this._climbFrame = {};
    this._climbAxis = {};
    this._climbTgt = { [1]: new THREE.Vector3(), [-1]: new THREE.Vector3() };
    this._climbFrom = { [1]: new THREE.Vector3(), [-1]: new THREE.Vector3() };
    this._climbTo = new THREE.Vector3();
    // orientation des os des bras à l'image précédente (vitesse bornée sur le tronc)
    this._armQ = [];
    for (const bi of ARM_BONES) this._armQ[bi] = new THREE.Quaternion();
    this._armQOk = false;
    // charnière du coude de chaque bras sur le tronc (repère du buste), gardée d'une image à l'autre
    this._climbHinge = { [1]: new THREE.Vector3(), [-1]: new THREE.Vector3() };
    this.climbSrc = null;
    this.climbBlendT = 1;
    this.blendByFlip = false;
    this._chord = [0, 1, 0];
    this._renderPos = null;
    this._renderFacing = undefined;
    // épée en main, gestes de combat et appuis des pieds (epeeEnMain.js)
    this.epee = new EpeeEnMain(this);
    this._axisAt = (ds, o) => axisInRoot(this._climbFrame, ds, o);

    this.setAvatar(avatar);
    if (sculpte) {
      // finesse selon la taille à l'écran : le moteur de rendu appelle update avec sa caméra, comme pour un THREE.LOD
      const lod = new THREE.Object3D();
      lod.isLOD = true;
      lod.autoUpdate = true;
      lod.update = (camera) => this.choisirFinesse(camera);
      this.body.add(lod);
      // le modèle renforcé arrive un peu après : la tenue est alors refaite avec lui
      if (!modelePerso()) chargerPerso().then((m) => m && PERSO.modele > 0 && this.setAvatar(this.avatar));
    }
  }

  // Tête et visage mobile ; modele : le modèle renforcé, ou null (tête de secours, ou calotte peinte du chibi)
  poserTete(modele = null) {
    const sculpte = GABARIT.nom !== 'chibi';
    if (this.face) {
      this.face.parent.remove(this.face);
      for (const g of this.tetes) g.dispose();
      this.face.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    }
    const commun = { id: ID.head, rim: 1.25, face: this.atlas.texture, character: true, vertexColors: sculpte, fentes: sculpte };
    this.faceMat = modele ? matiereModele(modele, 'tete', { ...commun, side: THREE.FrontSide }) : toonMaterial({ color: '#ffffff', pigment: 0.2, outline: sculpte ? 0.5 : 0, ...commun });
    this.tetes = modele ? [0, 1].map((n) => teteModele(modele, n)) : [sculpte ? teteGeometry() : faceGeometry()];
    this.face = new THREE.Mesh(this.tetes[0], this.faceMat);
    if (sculpte) this.face.layers.enable(LAYER_SHADOW);
    this.face.position.set(0, GABARIT.HC - REST[B.HEAD][1], 0);
    this.bones[B.HEAD].add(this.face);
    // visage mobile : peau animée par des muscles ; yeux, sourcils et bouche en volume
    this.visage = sculpte ? new VisageMobile(this.face.geometry) : null;
    if (this.visage) {
      this.visage.percer(this.faceMat);
      this.face.add(this.visage.group);
    }
  }

  // Corps et vêtements du modèle renforcé : un second maillage sur le même squelette ; this.mesh garde le reste (sac,
  // autres tenues, accessoires)
  poserCorps(modele) {
    for (const g of this.corpsGeo ?? []) g.dispose();
    this.corpsGeo = null;
    if (!modele) {
      if (this.corps) this.corps.visible = false;
      return;
    }
    this.defauts ??= new Map(buildAvatarGeometry(defaultAvatar(), true).userData.pieces.map((q) => [q.nom, q]));
    this.corpsGeo = [0, 1].map((n) => corpsModele(modele, this.mesh.geometry.userData.pieces, this.defauts, n));
    if (!this.corps) {
      const mat = matiereModele(modele, 'corps', { aId: true, plis: true });
      for (const u of ['uPliOs', 'uPliAxe', 'uPeau']) mat.uniforms[u] = this.mat.uniforms[u];
      this.corps = new THREE.SkinnedMesh(this.corpsGeo[0], mat);
      this.corps.name = 'corps';
      this.corps.frustumCulled = false;
      this.corps.layers.enable(LAYER_SHADOW);
      this.body.add(this.corps);
    }
    this.corps.visible = true;
    this.corps.geometry = this.corpsGeo[0];
    const mains = this.mesh.geometry.userData.pieces.filter((q) => q.nom === 'Mains').pop();
    if (mains) {
      this.mainSifflet ??= new MainSifflet(this, modele);
      this.mainSifflet.habiller(mains, this.defauts.get('Mains') ?? mains);
      this.mainSifflet.cacherPoing();
    }
    // une pièce du look par défaut manque : ce qu'elle cachait est rendu à la lumière
    const portees = new Set(this.mesh.geometry.userData.pieces.map((q) => q.nom));
    this.corps.material.uniforms.uJour.value = [...this.defauts.keys()].every((nom) => portees.has(nom)) ? 0 : 0.45;
  }

  // version proche ou lointaine du modèle, selon la taille du personnage à l'écran (14 m environ en jeu) ; la carte
  // d'ombre prend celle de l'image
  choisirFinesse(camera) {
    if (!this.modele || !camera.isPerspectiveCamera) return;
    const e = this.root.matrixWorld.elements;
    const c = camera.matrixWorld.elements;
    const d = Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]) * Math.tan((camera.fov * Math.PI) / 360);
    this.finesse(d > (this.niveau ? 5.2 : 5.8) ? 1 : 0);
  }

  finesse(niveau) {
    if (niveau === this.niveau) return;
    this.niveau = niveau;
    this.corps.geometry = this.corpsGeo[niveau];
    this.face.geometry = this.tetes[niveau];
    this.visage.finesse(niveau);
    this.cheveux?.finesse?.(niveau);
    this.echarpe?.sculptes?.finesse(niveau);
  }

  // Reconstruit le maillage pour une nouvelle apparence (mesure dans lastBuildMs)
  setAvatar(raw) {
    const t0 = performance.now();
    const av = sanitizeAvatar(raw);
    const modele = GABARIT.nom !== 'chibi' ? modelePerso() : null;
    if (this.modele) this.finesse(0);
    if (modele !== this.modele) this.poserTete(modele);
    this.modele = modele;
    const style = HAIR_STYLES[av.hair];
    // os des cheveux posés par la coupe (positions de dessin), portés au squelette
    REST[B.HAIR_A] = versReel(B.HAIR_A, style.a);
    REST[B.HAIR_B] = versReel(B.HAIR_B, style.b);
    REST[B.HAIR_C] = versReel(B.HAIR_C, style.c ?? style.a);
    REST[B.HAIR_D] = versReel(B.HAIR_D, style.d ?? style.a);
    REST.forEach((p, i) => {
      const parent = PARENT[i] < 0 ? [0, 0, 0] : REST[PARENT[i]];
      this.restLocal[i].set(p[0] - parent[0], p[1] - parent[1], p[2] - parent[2]);
    });
    // brins et reflet des cheveux : calotte de la coupe (repère de dessin) portée au squelette ; une coupe
    // sans calotte (gabarit chibi) garde ses cheveux unis
    const cu = this.mat.uniforms;
    // plis des vêtements : la peau (sa couleur) n'en a pas ; jointures qui plient le tissu (pivot, parent,
    // axe vers le bas du membre, enfant : materials.js, PLIS)
    const defaut = defaultAvatar();
    const peau = modele ? `#${teinteModele(modele.teintes.Tete[0], peauJoueur(SKINS[av.skin]), peauJoueur(SKINS[defaut.skin])).getHexString()}`
      : GABARIT.nom === 'chibi' ? SKINS[av.skin] : peauJoueur(SKINS[av.skin]);
    cu.uPeau.value.set(peau);
    for (const [os, parent, suivant, enfant] of PLI_JOINTURES) {
      const p = REST[os];
      const q = REST[suivant];
      cu.uPliOs.value[os].set(p[0], p[1], p[2], parent);
      _pliAxe.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      cu.uPliAxe.value[os].set(_pliAxe.x, _pliAxe.y, _pliAxe.z, enfant);
    }
    cu.uCheveux.value = style.cap ? 1 : 0;
    if (style.cap) {
      cu.uCapC.value.fromArray(versReel(B.HEAD, style.cap.c));
      cu.uCapR.value.fromArray(style.cap.r);
      donneesMeches().forEach((v, i) => cu.uMeches.value[i].fromArray(v));
    }
    const old = this.mesh.geometry;
    this.mesh.geometry = buildAvatarGeometry(av, !!modele);
    old.dispose();
    this.poserCorps(modele);
    this.rebind();
    this.faceMat.uniforms.uColor.value.set(peau);
    this.visage?.regler({ forme: av.eyes, peau, poil: tint(HAIR_COLORS[av.hairColor], 0.78) });
    this.atlas.draw({ eyes: av.eyes, brow: tint(HAIR_COLORS[av.hairColor], 0.78) });
    // écharpe en vrai tissu (echarpeTissu.js) : ses pans sont des rubans simulés (aventurier)
    this.echarpe?.dispose();
    this.echarpe = GABARIT.nom !== 'chibi' && av.accessory === 'echarpe' ? new EcharpeTissu(this, av, modele) : null;
    // mèches simulées une à une (cheveuxVivants.js) : une coupe à mèches guides seulement (aventurier)
    this.cheveux?.dispose();
    this.avatarBob = !!av.head; // haut de la tête couvert (bob ou casquette)
    if (modele) this.faceMat.uniforms.uJour.value = this.avatarBob ? 0.9 : 0; // front sous la frange coupée
    this.cheveux = null;
    if (modele) {
      this.cheveux = new CheveuxModele(this, modele, { couleur: HAIR_COLORS[av.hairColor], defaut: HAIR_COLORS[defaut.hairColor], chapeau: av.head });
      this.bones[B.HEAD].add(this.cheveux.mesh);
    } else if (style.cap) this.cheveux = new CheveuxVivants(this);
    // casquette : une pièce à part, qui saute un peu à la course (casquette.js)
    this.casquette?.dispose();
    // anneaux d'oreille : de petits pendules (boucles.js)
    this.boucles?.dispose();
    this.boucles = GABARIT.nom !== 'chibi' && av.ears ? new Boucles(this, BIJOU_COLORS[av.earsColor], av.earsColor < METAUX, av.ears === 'anneau' ? [1] : [1, -1]) : null;
    this.casquette = GABARIT.nom !== 'chibi' && av.head === 'casquette' ? new Casquette(this, CLOTH_COLORS[av.headColor]) : null;
    this.avatar = av;
    // jupe et robe en vrai tissu (jupeTissu.js ; bascule tissus, reglagesPerso.js)
    this.majJupe(true);
    this.placeSword(av);
    this.lastBuildMs = performance.now() - t0;
    return av;
  }

  // Jupe ou robe simulée (jupeTissu.js) : créée quand l'avatar en porte une et que la bascule tissus est active
  // (aventurier seulement) ; sinon la jupe dessinée sur son pendule. neuf : le maillage vient d'être reconstruit
  majJupe(neuf = false) {
    const porte = this.avatar?.top === 'robe' || this.avatar?.bottom === 'jupe';
    const veut = porte && GABARIT.nom !== 'chibi' && PERSO.tissus > 0;
    if (this.jupe && (neuf || !veut)) {
      this.jupe.dispose();
      this.jupe = null;
    }
    if (veut && !this.jupe) this.jupe = new JupeTissu(this);
  }

  // Recalcule la pose de liaison (les os des cheveux changent selon la coupe)
  rebind() {
    // (écharpe et jupe en tissu réduisent leurs os à presque rien : lier dans cet état étirerait les sommets voisins)
    const saved = this.bones.map((b) => [b.quaternion.clone(), b.scale.clone()]);
    this.bones.forEach((b, i) => {
      b.position.copy(this.restLocal[i]);
      b.quaternion.identity();
      b.scale.setScalar(1);
    });
    this.mesh.bind(this.skeleton);
    this.corps?.bind(this.skeleton, this.mesh.bindMatrix);
    this.mainSifflet?.lier(this.mesh.bindMatrix);
    this.bones.forEach((b, i) => {
      b.quaternion.copy(saved[i][0]);
      b.scale.copy(saved[i][1]);
    });
    // tête à la taille du gabarit (planche du 06/12/2026) : liée à sa taille de dessin, puis réduite par son os
    // (crâne, visage, coupe et filaments ensemble)
    if (GABARIT.tete) this.bones[B.HEAD].scale.fromArray(GABARIT.tete);
  }

  setPose(name) {
    if (this.pose === name) return;
    if (this.pose === 'study' && this.held === this._pencil) this.holdItem(null);
    this.previousPose = this.pose;
    this.pose = name;
    this.poseTime = 0;
    if (name === 'study' && !this.held) this.holdItem(this.pencil());
  }

  // Épée de dos : sur le sac quand il est porté (GABARIT.epeeSac, os BAG : elle rebondit avec lui), sinon
  // sur le torse (GABARIT.epee). Épée en main : on change seulement l'endroit où elle sera rangée.
  placeSword(av = this.avatar) {
    const surSac = av?.back === 'sac' && GABARIT.epeeSac;
    const e = surSac ? GABARIT.epeeSac : GABARIT.epee;
    const parent = this.bones[surSac ? B.BAG : B.TORSO];
    // places : 0 la diagonale de l'épée, 1 la diagonale inverse (en croix), 2 droite au milieu ; un peu plus loin du
    // dos à chaque rang, pour ne pas se traverser
    const places = [[e.p[0], e.rz, e.ry || 0, 0], [-e.p[0], -e.rz, -(e.ry || 0), -0.028], [0, 0, 0, -0.05]];
    this.fourreaux?.forEach((f, i) => {
      const [x, rz, ry, dz] = places[i];
      f.parent?.remove(f);
      parent.add(f);
      f.position.set(x, e.p[1], e.p[2] + dz);
      f.rotation.set(e.rx || 0, ry, rz);
    });
    if (this.armes) this.orienterArmes();
    const [px, prz, pry, pdz] = places[this.placeTenue ?? 0];
    const home = { parent, position: new THREE.Vector3(px, e.p[1], e.p[2] + pdz), rotation: new THREE.Euler(e.rx || 0, pry, prz), scale: new THREE.Vector3(1, 1, 1) };
    if (this._swordHome) {
      Object.assign(this._swordHome, home);
      return;
    }
    this.backSword.parent?.remove(this.backSword);
    home.parent.add(this.backSword);
    this.backSword.position.copy(home.position);
    this.backSword.rotation.copy(home.rotation);
  }

  // Armes portées (gameplay/armes.js, rangementDos) : chacune à sa place sur le dos ; l'arme tenue dans le groupe qui
  // passe en main (backSword), posé sur sa place ; les armes non portées cachées
  porterArme({ actif, portees = [] }) {
    for (const [k, g] of Object.entries(this.armes)) {
      const i = portees.indexOf(k);
      const lieu = k === actif ? this.backSword : i >= 0 ? this.fourreaux[i] : null;
      g.visible = !!lieu;
      if (lieu && g.parent !== lieu) lieu.add(g);
    }
    // l'arme tenue se range à sa propre place
    this.placeTenue = Math.max(0, portees.indexOf(actif));
    this.placeSword();
    this.orienterArmes();
  }

  // Au dos, chaque arme a sa tenue (DOS_ARMES : la hache tête en haut, manche vers le bas) ; en main, celle du modèle
  orienterArmes() {
    for (const [k, g] of Object.entries(this.armes)) {
      const sac = this.avatar?.back === 'sac' && GABARIT.epeeSac;
      const d = g.parent === this.backSword && this._swordHome ? MAIN_ARMES[k] : (sac && DOS_ARMES_SAC[k]) || DOS_ARMES[k];
      g.rotation.set(d?.rx ?? 0, d?.ry ?? 0, d?.rz ?? 0);
      g.position.set(d?.x ?? 0, d?.y ?? 0, d?.z ?? 0);
    }
  }

  drawSword() {
    if (this._swordHome) return;
    this._swordHome = {
      parent: this.backSword.parent,
      position: this.backSword.position.clone(),
      rotation: this.backSword.rotation.clone(),
      scale: this.backSword.scale.clone(),
      held: this.held,
      heldVisible: this.held?.visible,
    };
    if (this.held) this.held.visible = false;
    this._swordHome.parent.remove(this.backSword);
    this.hand.add(this.backSword);
    this.backSword.position.set(0, -0.015, 0.02);
    this.backSword.rotation.set(-Math.PI / 2, 0, 0);
    this.orienterArmes();
  }

  stowSword() {
    const home = this._swordHome;
    if (!home) return;
    this.backSword.parent?.remove(this.backSword);
    home.parent.add(this.backSword);
    this.backSword.position.copy(home.position);
    this.backSword.rotation.copy(home.rotation);
    this.backSword.scale.copy(home.scale);
    if (home.held) home.held.visible = home.heldVisible;
    this._swordHome = null;
    this.orienterArmes();
  }

  // place d'un os par rapport aux pieds, axes du monde (caméra de la scène de l'oiseau)
  placeOs(os, cap, out) {
    boneToRoot(this._rig, os, this._mBouche);
    return out.setFromMatrixPosition(this._mBouche).applyAxisAngle(HAUT, cap);
  }

  // deux doigts à la bouche pour appeler l'aigle ; scene : appelOiseau.js, ou null
  siffler(scene) {
    const S = gesteSifflet(scene, this._sifflet);
    if (S.bras > 0) {
      siffler(this._rig, S, S);
      this.blinkT = Math.max(this.blinkT, 0.3); // pas de clignement en plein sifflet
    } else if (this._siffle) lacher(this._rig);
    this._siffle = S.bras > 0;
    // le poing s'ouvre en route : les deux mains se ressemblent quand l'une prend la place de l'autre
    this.mainSifflet?.montrer(S.bras > 0.2 && !!this.corps?.visible);
    if (this.mainSifflet?.mesh.visible) this.mainSifflet.plier(S.doigts);
  }

  // petit rebond squash & stretch (interactions, joie)
  bounce(amount = 1) {
    this.squashImpulse = amount;
  }

  holdItem(obj) {
    if (this.held) this.hand.remove(this.held);
    this.held = obj;
    if (obj) this.hand.add(obj);
  }

  pencil() {
    if (!this._pencil) {
      this._pencil = new THREE.Mesh(crayonGeometry(ID.limb), toonMaterial({ vertexColors: true, id: ID.limb, rim: 0.8 }));
      this._pencil.position.set(0.0, -0.025, 0.045);
      this._pencil.rotation.set(0.55, 0, 0.2);
    }
    return this._pencil;
  }

  spawnDust(side) {
    this.root.updateMatrixWorld();
    const p = this.root.localToWorld(this._v.set(side * Math.abs(REST[B.FOOT_R][0]), 0.04, -0.08));
    this.dustPool.spawn(p.x, p.y, p.z, { size: 0.16 * (0.7 + Math.random() * 0.4), life: 0.55 + Math.random() * 0.15, vy: 0.4 });
  }

  // coup reçu : tout le corps s'allume de rouge, puis s'éteint (force de 0 à 1)
  rougir(force) {
    if (!this.lueurs) {
      const vus = new Set();
      this.root.traverse((o) => {
        for (const m of [o.material].flat()) if (m?.uniforms?.uEmissive) vus.add(m.uniforms.uEmissive);
      });
      this.lueurs = [...vus].map((u) => ({ u, repos: u.value.clone() }));
    }
    this.rougeK = Math.max(this.rougeK || 0, force);
  }

  updateRouge(dt) {
    if (!this.rougeK) return;
    this.rougeK = this.rougeK < 0.01 ? 0 : this.rougeK * Math.exp(-3.2 * dt);
    for (const { u, repos } of this.lueurs) {
      u.value.copy(repos);
      u.value.r += 0.85 * this.rougeK;
      u.value.g += 0.03 * this.rougeK;
      u.value.b += 0.04 * this.rougeK;
    }
  }

  updateDust(dt) {
    this.updateRouge(dt);
    this.dustPool.update(dt);
    this.foamPool.update(dt);
  }

  update(dt, speed01 = 0, motion = null) {
    // détail des mèches guides (bascule cheveux, reglagesPerso.js ; shaders/cheveux.js)
    this.mat.uniforms.uCheveuxDetail.value = PERSO.cheveux;
    this.poseTime += dt;
    const t = this.poseTime;
    const now = performance.now() / 1000;
    const speedDelta = dt > 1e-4 ? (speed01 - this.speed) / dt : 0;
    this.speed += (speed01 - this.speed) * damp(10, dt);
    const sp = this.speed;
    this.speedAccel += (speedDelta - this.speedAccel) * damp(8, dt);
    const turnRate = THREE.MathUtils.clamp(motion?.turnRate || 0, -5, 5);
    const T = { ...BASE };
    const breathe = Math.sin(now * ((Math.PI * 2) / 3));
    let expr = this.sleepy ? 'somnolent' : 'neutre';
    const walk = Math.min(1, sp * 1.4);
    let repos = false; // debout et immobile

    const L = motion?.loco;
    // position et cap rendus (Player, interpolés entre les pas du moteur) : la grimpe s'y cale
    this._renderPos = motion?.pos || null;
    this._renderFacing = motion?.facing;
    const useLoco = !!L && (this.pose === 'walk' || this.pose === 'run' || this.pose === 'idle');
    if (!useLoco) {
      this.handW = Math.max(0, this.handW - dt * 8);
      this.climbW = Math.max(0, this.climbW - dt * 8);
    }
    if (useLoco) {
      expr = this.locoPose(T, L, dt, now) || expr;
      repos = this.idleTime > 0 && !L.swim;
    }
    else switch (this.pose) {
      case 'walk':
      case 'run':
      case 'idle': {
        const running = this.pose === 'run';
        const run = running ? THREE.MathUtils.smoothstep(t, 0, 0.22) : THREE.MathUtils.smoothstep(sp, 0.96, 1.12);
        const startAccent = running && t < 0.26 ? Math.sin((t / 0.26) * Math.PI) : 0;
        const brake = !running && this.previousPose === 'run' ? Math.exp(-t * 5.5) : 0;
        // Cadence liée à la vitesse réelle : environ 2,5 pas/s en marche et 3,8 en course.
        this.phase += dt * (running
          ? 8.8 + THREE.MathUtils.clamp(sp, 0, 1.15) * 3
          : 2.6 + sp * 7.2 + run * 1.2);
        const s = Math.sin(this.phase);
        // En course, le bassin absorbe chaque impact et le torse reste plus stable.
        T.bodyY = Math.abs(s) * (0.04 + 0.018 * run) * walk;
        T.sy = 1 + Math.cos(this.phase * 2) * (0.018 + 0.012 * run) * walk;
        T.lean = (0.09 + 0.13 * run) * walk + THREE.MathUtils.clamp(this.speedAccel * 0.035, -0.07, 0.07);
        T.bodyRoll = THREE.MathUtils.clamp(-turnRate * sp * 0.022, -0.1, 0.1);
        T.hipsZ = s * (0.025 + 0.018 * run) * walk;
        // Foulée plus ample en course, avec une flexion du genou pendant le retour du pied.
        T.thighL = s * (0.5 + 0.28 * run) * walk;
        T.thighR = -T.thighL;
        T.shinL = Math.max(0, s) * (0.72 + 0.38 * run) * walk;
        T.shinR = Math.max(0, -s) * (0.72 + 0.38 * run) * walk;
        // Les bras contrebalancent franchement les jambes et restent pliés pendant le sprint.
        T.armLX = -s * (0.58 + 0.32 * run) * walk;
        T.armRX = -T.armLX;
        T.armLZ = -0.2 + 0.04 * run - 0.035 * walk;
        T.armRZ = 0.2 - 0.04 * run + 0.035 * walk;
        T.foreL = -(0.18 + 0.22 * walk + 0.62 * run + Math.max(0, -s) * 0.14 * run);
        T.foreR = -(0.18 + 0.22 * walk + 0.62 * run + Math.max(0, s) * 0.14 * run);
        T.torsoY = -s * (0.09 + 0.08 * run) * walk;
        T.torsoZ = -s * 0.025 * run * walk - T.bodyRoll * 0.55;
        T.neckX = -T.lean * 0.16;
        T.neckZ = -T.bodyRoll * 0.2;
        T.headX = -T.lean * 0.42 + Math.sin(this.phase * 2) * 0.012 * walk;
        T.headZ = -T.bodyRoll * 0.55 + s * 0.018 * walk;
        // La cheville prolonge la ligne du tibia puis relève les orteils au retour.
        T.footL = (-Math.max(0, s) * 0.16 + Math.max(0, -s) * 0.2) * walk;
        T.footR = (-Math.max(0, -s) * 0.16 + Math.max(0, s) * 0.2) * walk;
        T.wristLX = -0.04 - Math.max(0, s) * 0.05 * run;
        T.wristRX = -0.04 - Math.max(0, -s) * 0.05 * run;
        // Départ comprimé, puis le torse et les bras prennent leur rythme.
        T.bodyY -= startAccent * 0.025 + brake * 0.018;
        T.torsoX += startAccent * 0.08 - brake * 0.11;
        T.armLX += startAccent * 0.16 + brake * 0.12;
        T.armRX += startAccent * 0.16 + brake * 0.12;
        // Le regard reste porté vers l'avant pendant la course.
        if (run > 0.3) expr = 'content';
        // poussière à chaque pas de course
        const step = Math.floor(this.phase / Math.PI);
        if (step !== this.lastStep) {
          this.lastStep = step;
          if (run > 0.5) this.spawnDust(step % 2 ? 1 : -1);
        }
        if (walk < 0.05 && this.pose === 'idle') {
          this.idleTime += dt;
          repos = true;
        } else this.idleTime = 0;
        break;
      }
      case 'sit':
      case 'study': {
        T.bodyY = -0.39;
        T.sy = 1 + breathe * 0.012;
        T.thighL = T.thighR = -1.45;
        T.shinL = 1.35 + Math.sin(t * 1.3) * 0.08;
        T.shinR = 1.35 + Math.sin(t * 1.3 + 1.5) * 0.08;
        if (this.pose === 'study') {
          // écrit, tourne les pages, s'étire de temps en temps (cycle de 26 s)
          const cycle = t % 26;
          expr = 'concentre';
          T.torsoX = 0.2;
          T.headX = 0.3 + Math.sin(t * 0.9) * 0.05;
          T.headZ = Math.sin(t * 0.37) * 0.06;
          T.armRX = -1.25 + Math.sin(t * 7.5) * 0.05;
          T.foreR = -0.5 + Math.sin(t * 5.1) * 0.08;
          T.armRZ = 0.12;
          T.armLX = -1.15;
          T.foreL = -0.45;
          T.armLZ = -0.12;
          const flip = cycle % 9;
          if (flip > 8.2) {
            const k = Math.sin(((flip - 8.2) / 0.8) * Math.PI);
            T.armLZ = -0.12 + k * 0.7;
            T.foreL = -0.45 - k * 0.4;
          }
          if (cycle > 22 && cycle < 25) {
            const k = Math.sin(((cycle - 22) / 3) * Math.PI);
            const L = THREE.MathUtils.lerp;
            T.armLX = L(T.armLX, -2.9, k);
            T.armRX = L(T.armRX, -2.9, k);
            T.foreL = L(T.foreL, -0.1, k);
            T.foreR = L(T.foreR, -0.1, k);
            T.armLZ = L(T.armLZ, -0.3, k);
            T.armRZ = L(T.armRZ, 0.3, k);
            T.headX = L(T.headX, -0.35, k);
            T.torsoX = L(T.torsoX, -0.12, k);
            T.sy += k * 0.05;
            if (k > 0.2) expr = 'baillement';
          }
        } else {
          // assis sur le banc : mains sur les genoux, pieds qui se balancent
          expr = 'content';
          T.armLX = T.armRX = -0.55;
          T.foreL = T.foreR = -0.55;
          T.armLZ = -0.15;
          T.armRZ = 0.15;
          T.headX = Math.sin(t * 0.5) * 0.05;
          T.headY = Math.sin(t * 0.23) * 0.3;
          T.shinL += Math.sin(t * 1.6) * 0.18;
          T.shinR += Math.sin(t * 1.6 + 2.2) * 0.18;
        }
        break;
      }
      case 'glide': {
        // assis à califourchon sur l'aigle, il suit ses coups d'aile (aigle/cavalier.js)
        const airRide = motion?.airRide ?? null;
        cavalierPose(T, airRide?.assise ?? { phase: 0, force: 0, tangage: 0, roulis: 0, allure: 0, regard: 0 });
        expr = 'content';
        // l'oiseau vient de le rattraper : il encaisse, genoux pliés, puis s'assied
        if (airRide?.impact > 0) {
          chocPose(T, airRide.impact);
          expr = airRide.impact > 0.55 ? 'effort' : 'joie';
        }
        break;
      }
      case 'freefall': {
        // chute libre et scène d'appel de l'oiseau (locomotion/chutePose.js)
        const vol = motion?.airRide ?? null;
        expr = chutePose(T, { t: now, vy: vol ? vol.velocity.y : -30, bank: vol ? vol.bankAngle : 0, pique: !!motion?.diving, scene: vol?.appel ?? null });
        break;
      }
      case 'dangle': {
        // assis au bord du ponton, les pieds qui se balancent dans le vide
        expr = 'content';
        T.bodyY = -0.59;
        T.thighL = T.thighR = -1.5;
        T.shinL = 1.2 + Math.sin(t * 2.2) * 0.35;
        T.shinR = 1.2 - Math.sin(t * 2.2) * 0.35;
        T.armLX = T.armRX = 0.35;
        T.foreL = T.foreR = -0.2;
        T.armLZ = -0.45;
        T.armRZ = 0.45;
        T.torsoX = -0.12;
        T.headX = -0.12;
        T.headY = Math.sin(t * 0.3) * 0.4;
        T.sy = 1 + breathe * 0.012;
        break;
      }
      case 'adosse': {
        // écran-titre : assis contre un arbre, puis il se relève (locomotion/adosse.js)
        expr = adossePose(T, this.adosse, t);
        break;
      }
      case 'water': {
        expr = 'content';
        T.lean = 0.1;
        T.armRX = -1.0;
        T.foreR = -0.35;
        T.armRZ = 0.22;
        T.armLX = -0.2;
        T.headX = 0.25;
        T.sy = 1 + Math.sin(t * 6) * 0.02;
        if (this.held) this.held.rotation.x = THREE.MathUtils.lerp(this.held.rotation.x, 0.9, damp(4, dt));
        break;
      }
      case 'pickup': {
        // accroupi, surpris, puis bras levés tout content
        if (t < 0.3) {
          const k = Math.sin((t / 0.3) * Math.PI * 0.5);
          expr = 'surpris';
          T.bodyY = -0.16 * k;
          T.thighL = T.thighR = -0.9 * k;
          T.shinL = T.shinR = 1.3 * k;
          T.torsoX = 0.45 * k;
          T.armLX = T.armRX = -0.9 * k;
          T.sy = 1 - 0.08 * k;
          T.sx = 1 + 0.06 * k;
        } else {
          const k = Math.min(1, (t - 0.3) / 0.25);
          expr = 'joie';
          T.bodyY = Math.sin(Math.min(1, (t - 0.3) / 0.4) * Math.PI) * 0.16;
          T.sy = 1 + 0.07 * Math.sin(k * Math.PI);
          T.armLX = T.armRX = -2.8 * k;
          T.foreL = T.foreR = -0.2;
          T.armLZ = -0.25;
          T.armRZ = 0.25;
          T.headX = -0.25 * k;
        }
        break;
      }
      case 'steer':
      case 'row': {
        // assis à la poupe : main sur la barre (voilier) ou rames qui tirent (radeau, barque)
        expr = 'content';
        T.bodyY = -0.39;
        T.thighL = T.thighR = -1.45;
        T.shinL = T.shinR = 1.3;
        T.sy = 1 + breathe * 0.012;
        if (this.pose === 'row') {
          const r = Math.sin(t * 3.2);
          T.torsoX = 0.12 + r * 0.16;
          T.armLX = T.armRX = -1.25 + r * 0.45;
          T.foreL = T.foreR = -0.55 - r * 0.25;
          T.armLZ = -0.32;
          T.armRZ = 0.32;
          T.headX = -r * 0.08;
        } else {
          T.armRX = -0.85 + Math.sin(t * 0.9) * 0.06;
          T.foreR = -0.6;
          T.armRZ = 0.25;
          T.armLX = -0.3;
          T.foreL = -0.4;
          T.armLZ = -0.35;
          T.headY = Math.sin(t * 0.21) * 0.45;
          T.headX = -0.06;
        }
        break;
      }
      case 'swim': {
        // brasse tranquille, la tête hors de l'eau
        expr = 'content';
        const s = Math.sin(t * 3.4);
        const c2 = Math.cos(t * 3.4);
        T.lean = 0.55;
        T.headX = -0.5;
        T.armLX = -1.9 + s * 0.6;
        T.armRX = -1.9 + s * 0.6;
        T.armLZ = -0.5 - c2 * 0.45;
        T.armRZ = 0.5 + c2 * 0.45;
        T.foreL = T.foreR = -0.3 - Math.max(0, -s) * 0.6;
        T.thighL = 0.35 + Math.sin(t * 6.8) * 0.3;
        T.thighR = 0.35 - Math.sin(t * 6.8) * 0.3;
        T.shinL = T.shinR = 0.5;
        T.footL = Math.sin(t * 6.8 + 0.8) * 0.16;
        T.footR = -Math.sin(t * 6.8 + 0.8) * 0.16;
        T.sy = 1 + Math.sin(t * 3.4) * 0.015;
        break;
      }
      case 'chop':
      case 'mine': {
        // élan au-dessus de l'épaule puis frappe (cycle de 0,7 s)
        expr = 'concentre';
        const k = (t % 0.7) / 0.7;
        const up = k < 0.55 ? Math.sin((k / 0.55) * Math.PI * 0.5) : 1 - Math.pow((k - 0.55) / 0.45, 0.6);
        const high = this.pose === 'mine' ? 1 : 0.75;
        T.armRX = -0.6 - up * 2.1 * high;
        T.armLX = -0.5 - up * 1.8 * high;
        T.armRZ = 0.15;
        T.armLZ = -0.15;
        T.foreR = T.foreL = -0.35;
        T.torsoX = 0.25 - up * 0.35;
        T.torsoY = this.pose === 'chop' ? 0.35 - up * 0.5 : 0;
        T.thighL = -0.25;
        T.shinL = 0.3;
        T.thighR = 0.2;
        T.headX = 0.15 - up * 0.1;
        T.sy = 1 - (1 - up) * 0.03;
        break;
      }
      case 'dig': {
        expr = 'concentre';
        const k = Math.sin(t * 4.2);
        T.lean = 0.25;
        T.torsoX = 0.35 + k * 0.15;
        T.armRX = T.armLX = -0.9 - k * 0.35;
        T.foreR = T.foreL = -0.6;
        T.armRZ = 0.1;
        T.armLZ = -0.1;
        T.thighL = -0.35;
        T.shinL = 0.5;
        T.headX = 0.3;
        break;
      }
      case 'fish': {
        // canne tenue devant soi ; légère tension quand ça mord
        expr = this.bite ? 'surpris' : 'content';
        const pull = this.bite ? Math.sin(t * 14) * 0.08 : 0;
        T.armRX = -1.0 + pull;
        T.armLX = -0.95 + pull;
        T.foreR = T.foreL = -0.45;
        T.armRZ = 0.1;
        T.armLZ = -0.1;
        T.torsoX = this.bite ? -0.1 : 0.05;
        T.headX = 0.12;
        T.sy = 1 + breathe * 0.012;
        break;
      }
      case 'build': {
        expr = 'concentre';
        const k = Math.abs(Math.sin(t * 7));
        T.armRX = -1.6 + k * 0.9;
        T.foreR = -0.7;
        T.armLX = -0.8;
        T.foreL = -0.5;
        T.torsoX = 0.2;
        T.headX = 0.2;
        break;
      }
      case 'carry': {
        T.armLX = T.armRX = -1.15;
        T.foreL = T.foreR = -0.5;
        T.armLZ = -0.1;
        T.armRZ = 0.1;
        break;
      }
      case 'celebrate': {
        expr = 'joieOuverte';
        const hop = Math.abs(Math.sin(t * 6));
        T.bodyY = hop * 0.22;
        T.sy = 1 + (hop - 0.5) * 0.14;
        T.sx = 1 - (hop - 0.5) * 0.07;
        T.armLX = -2.7 + Math.sin(t * 12) * 0.2;
        T.armRX = -2.7 - Math.sin(t * 12) * 0.2;
        T.armLZ = -0.45;
        T.armRZ = 0.45;
        T.foreL = T.foreR = -0.25;
        T.thighL = T.thighR = -0.3 * hop;
        T.shinL = T.shinR = 0.6 * hop;
        T.headX = -0.2;
        break;
      }
      default:
        break;
    }

    // repos : appui, respiration, regard et petits gestes (locomotion/repos.js)
    if (this.repos) {
      this.repos.pose(T, dt, {
        actif: repos,
        mainsLibres: !this.epee.sortie && this.epee.rangeT < 0 && !this.held && !this.sleepy,
        essouffle: this.breath,
        soupir: Math.max(0, this.visage?.poitrine || 0),
        fige: this.nextFidget > 1e8,
      });
      expr = (repos && this.repos.expr) || expr;
      if (this.repos.cligne) this.blinkT = Math.min(this.blinkT, 0);
    }

    // impulsion de rebond
    if (this.squashImpulse > 0.001) {
      const k = this.squashImpulse;
      T.sy *= 1 - Math.sin(k * Math.PI) * 0.12;
      T.sx *= 1 + Math.sin(k * Math.PI) * 0.08;
      this.squashImpulse = Math.max(0, this.squashImpulse - dt * 3);
    }

    const j = this.j;
    const idt0 = 1 / Math.max(dt, 1e-4);
    if (useLoco) {
      // changement de famille de pose : l'écart s'efface par un ressort critique ;
      // au sein d'une famille, la pose (déjà continue) est appliquée telle quelle
      const fam = LOCO_FAMILY[L.state] || 'sol';
      // (chaque coup d'un enchaînement compte comme un changement)
      const geste = COMBAT_FAMILIES.has(fam) ? L.coupId : 0;
      if (fam !== this.fam || geste !== this.geste) {
        this.fam = fam;
        this.geste = geste;
        this.famW = 1.678 / (FAMILY_HALFLIFE[fam] || 0.12);
        for (const key in T) {
          this.off[key] = j[key] - T[key];
          this.offV[key] = 0;
        }
      }
      const w = this.famW;
      const e = Math.exp(-w * dt);
      for (const key in T) {
        const x0 = this.off[key];
        const v0 = this.offV[key];
        const a1 = v0 + w * x0;
        this.off[key] = (x0 + a1 * dt) * e;
        this.offV[key] = (v0 - w * a1 * dt) * e;
        const nj = T[key] + this.off[key];
        this.jv[key] = (nj - j[key]) * idt0;
        j[key] = nj;
      }
    } else {
      this.fam = null;
      // (scène de l'oiseau : gestes plus vifs)
      const k = damp(motion?.airRide?.appel || motion?.airRide?.impact > 0 ? 20 : 14, dt);
      for (const key in T) {
        const nj = j[key] + (T[key] - j[key]) * k;
        this.jv[key] = (nj - j[key]) * idt0;
        j[key] = nj;
      }
    }
    // roulade : rotation autour du centre du corps ; hors roulade, retour par le plus court
    const X = this.lx;
    const perch = useLoco && LOCO_FAMILY[L.state] === 'perch';
    const projete = useLoco && L.state === 'TRIP' && L.projete;
    const tourne = useLoco && (LOCO_FAMILY[L.state] === 'roll' || ESQUIVES.has(L.state));
    const saute = useLoco && LOCO_FAMILY[L.state] === 'air' && L.saltoU > 0;
    if (projete) this.tourReste = 0;
    else if (saute !== this.enSalto) {
      // coupé en plein tour (eau, prise, oiseau, attaque) : passé le quart, il se finit vers l'avant
      const a = ((this.spinCur % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      this.tourReste = a > Math.PI / 2 ? a - Math.PI * 2 : a;
      this.flipT = 0;
    }
    this.enSalto = saute;
    if (projete) {
      // culbute sur trois axes, qui change de sens à chaque rebond
      const a = L.projAlea * Math.PI * 2;
      const n = L.projete;
      const r = 1 - 0.14 * (n - 1);
      this.spinCur += (12 * (n % 2 ? 1 : -1) + 5 * Math.sin(L.t * 3.1 + a)) * r * dt;
      this.spinY += 8 * Math.sin(L.t * 2.3 + a * 2 + n) * r * dt;
      this.spinZ += 9 * Math.cos(L.t * 2.9 + a * 3 + n * 2) * r * dt;
      this.flipT = 0;
      this.perchSpin = false;
    } else if (saute || this.tourReste) {
      // salto dans le vide : le tour de la pose, plus ce qui restait d'une roulade ou d'un tour interrompu
      this.tourReste = Math.abs(this.tourReste) < 0.01 ? 0 : this.tourReste - Math.sign(this.tourReste) * Math.min(Math.abs(this.tourReste) * damp(13, dt), 15 * dt);
      this.spinCur = (saute || tourne ? X.spin : 0) + this.tourReste;
      this.flipT = 0;
      this.perchSpin = false;
    } else if (tourne) {
      this.spinCur = X.spin;
      this.spinY = X.spinY || 0;
      this.spinZ = X.spinZ || 0;
      this.flipT = 0;
      this.perchSpin = false;
    } else if (perch || this.flipT > 0) {
      // poirier : le corps bascule par-dessus les mains en PERCH_FLIP s, lisse aux deux bouts, et
      // revient de même (saut du sommet, redescente)
      this.flipT = THREE.MathUtils.clamp(this.flipT + (perch ? dt : -dt) / PERCH_FLIP, 0, 1);
      this.spinCur = Math.PI * THREE.MathUtils.smoothstep(this.flipT, 0, 1);
      this.perchSpin = this.flipT > 0;
    } else if (this.spinCur !== 0) {
      let d = this.spinCur % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      this.spinCur = Math.abs(d) < 0.01 ? 0 : d * Math.exp(-26 * dt);
    }
    if (!projete && !tourne && (this.spinY || this.spinZ)) {
      const rendre = (v) => {
        const d = Math.atan2(Math.sin(v), Math.cos(v));
        return Math.abs(d) < 0.01 ? 0 : d * Math.exp(-22 * dt);
      };
      this.spinY = rendre(this.spinY);
      this.spinZ = rendre(this.spinZ);
    }
    const liftT = useLoco ? X.lift : 0;
    // poirier : le pivot est posé d'emblée à hauteur de poitrine et y reste jusqu'au retour complet de
    // la bascule (sans rotation, la hauteur du pivot ne déplace rien) ; ailleurs, il suit la pose
    if (this.perchSpin) this.liftCur = CLIMB.perchLift;
    // salto : pivot posé d'emblée (sans rotation, sa hauteur ne déplace rien)
    else if ((useLoco && ESQUIVES.has(L.state)) || saute) this.liftCur = liftT;
    else if (this.tourReste) this.liftCur = Math.max(this.liftCur, liftT);
    else this.liftCur += (liftT - this.liftCur) * damp(30, dt);
    this.spin.position.y = this.liftCur;
    if (tourne) this.ordre = X.ordre;
    else if (!this.spinCur && !this.spinY && !this.spinZ) this.ordre = 'XYZ';
    this.spin.rotation.set(this.spinCur, this.spinY, this.spinZ, this.ordre || 'XYZ');

    const bn = this.bones;
    // à pied, l'inclinaison pivote sous le pied intérieur (locomotion/rig.js) ; sur un tronc, aux pieds
    const onTrunk = useLoco && GRIMPE_FAMILIES.has(LOCO_FAMILY[L.state]);
    applyJoints(this.body, bn, j, this.liftCur, useLoco && !onTrunk);
    if (this.repos) {
      const sol = useLoco && !L.swim ? L.sol : null;
      this.repos.os(dt, { sol, pos: motion?.pos || this.root.position, cap: motion?.facing ?? this.root.rotation.y });
    }
    // pieds plantés pendant la marche et la course (après le repos : au départ, ils partent de là où il les tient)
    this.pas.os(dt, useLoco ? L : null, motion?.pos || this.root.position, motion?.facing ?? this.root.rotation.y, j, this.virage);
    // mains, lame et pieds des coups et des esquives
    this.epee.update(dt, useLoco ? L : null, X, motion?.pos || this.root.position, motion?.facing ?? this.root.rotation.y);
    // sifflet : deux doigts entre les lèvres (scène de l'oiseau, chutePose.js)
    this.siffler(this.pose === 'freefall' ? motion?.airRide?.appel : null);
    if (this.pose === 'adosse') adosseOs(this._rig, j, this.adosse);
    // en selle : jambes de part et d'autre du cou, mains dans les plumes (il s'assied après le choc)
    if (this.pose === 'glide' && motion?.airRide) cavalierOs(this._rig, j, 1 - THREE.MathUtils.smoothstep(motion.airRide.impact, 0.1, 0.75));
    // main au sol : le bras intérieur va chercher le sol sous l'épaule (cinématique inverse) ;
    // la hauteur du sol vient de la sonde de Player (handRise), pour suivre le relief
    this.handGap = 0;
    this.handContactOk = false;
    const side = this.handSide || (L?.handDown ? L.handSide : 0);
    if (useLoco && side && (this.handW > 1e-3 || L.handDown)) {
      const sh = shoulderInRoot(this._rig, side, this._shoulder);
      this._handTarget.set(sh.x, this.handRise + HAND_RADIUS * j.sy + HAND_BRUSH_GAP, sh.z + 0.04);
      // point de contact au sol (repère du personnage), lu par les retours (poussière)
      this.handContact.set(this._handTarget.x, this.handRise, this._handTarget.z);
      this.handContactOk = true;
      if (this.handW > 1e-3) this.handGap = reachHand(this._rig, j, side, this._handTarget, this.handW);
    }
    // grimpe : les mains tiennent l'écorce (cibles du cycle, sur la vraie courbe de l'axe), ou le
    // sommet au poirier. À l'accroche, la cible glisse en CLIMB_BLEND s depuis la main ; entre tronc
    // et poirier, au rythme de la bascule ; en quittant le tronc, vers la main de la pose animée, puis
    // les mains sont rendues à l'animation (un fondu de poids basculerait d'un coup quand les deux
    // rotations du bras s'opposent). Pendant ces changements, les os des bras tournent au plus à
    // ARM_RATE : aux bascules, le bras ne claque jamais d'une image à l'autre.
    this.climbGap = 0;
    const climbFam = useLoco ? LOCO_FAMILY[L.state] : null;
    const src = climbFam === 'perch' ? 'perch' : climbFam === 'climb' && L.trunk ? 'climb'
      // bâtiments : mains sur le mur, puis sur le bord tant qu'il est au-dessus de la taille
      : L?.mur && climbFam === 'mur' ? 'mur' : L?.mur && (climbFam === 'bord' || (climbFam === 'hisse' && L.murH > 0.6)) ? 'bord' : null;
    if (src || (useLoco && this.climbW > 1e-3)) {
      const handR = HAND_RADIUS * j.sy;
      // repère de la racine : telle que rendue (position de Player), sinon sa place sur le tronc
      if (src === 'climb') {
        if (this._renderPos) climbRenderFrame(L.trunk.pts, this.lp.climbS, this._renderPos, this._renderFacing ?? L.heading, this._climbFrame);
        else climbRootFrame(L.trunk.pts, L.climbS, L.heading, this._climbFrame);
      }
      if (src !== this.climbSrc) {
        for (const sd of [1, -1]) {
          if (this.climbSrc) this._climbFrom[sd].copy(this._climbTgt[sd]);
          else handInRoot(this._rig, sd, this._climbFrom[sd]);
        }
        this.climbBlendT = 0;
        // entre tronc et poirier, les cibles suivent la bascule du corps (sinon, hors de portée)
        this.blendByFlip = !!src && (src === 'perch' || this.climbSrc === 'perch');
        this.climbSrc = src;
      }
      this.climbBlendT += dt;
      const flip = THREE.MathUtils.smoothstep(this.flipT, 0, 1);
      const k = this.blendByFlip ? (src === 'perch' ? flip : 1 - flip) : THREE.MathUtils.smoothstep(this.climbBlendT, 0, CLIMB_BLEND);
      // poids : pris à l'accroche (locoPose), rendu à l'animation une fois la main revenue à sa pose
      if (!src && k >= 1) this.climbW = Math.max(0, this.climbW - dt / CLIMB_RELEASE);
      for (const sd of [1, -1]) {
        const tgt = this._climbTgt[sd];
        if (src === 'perch') perchHandTarget(sd, handR, this._climbTo);
        else if (src === 'mur' || src === 'bord') murHandTarget(this.lp, sd, handR, this._climbTo);
        else if (src === 'climb') climbHandTarget(this.lp, sd, this._axisAt, handR, this._climbTo);
        else handInRoot(this._rig, sd, this._climbTo);
        tgt.copy(this._climbFrom[sd]).lerp(this._climbTo, k);
        if (this.climbW > 1e-3) this.climbGap = Math.max(this.climbGap, reachHand(this._rig, j, sd, tgt, this.climbW, 'cote', this._climbHinge[sd]));
      }
      // pendant un changement de prise (glissement, bascule, lâcher), vitesse de rotation bornée des
      // os des bras depuis l'image précédente ; en prise, les mains restent exactement sur l'écorce
      const changing = k < 1 || !src || (this.flipT > 0 && this.flipT < 1);
      const step = ARM_RATE * dt;
      for (const bi of ARM_BONES) {
        const q = this.bones[bi].quaternion;
        const prev = this._armQ[bi];
        // un bras encore en retard à la fin du changement (bras long, bascule rapide) finit de rattraper
        // sa cible à la même vitesse au lieu de claquer
        if (this._armQOk && (changing || prev.angleTo(q) > step)) q.copy(prev.rotateTowards(q, step));
        prev.copy(q);
      }
      this._armQOk = true;
    } else this._armQOk = false;
    if (!src && this.climbW <= 1e-3) {
      this.climbW = 0;
      this.climbSrc = null;
      this._climbHinge[1].set(0, 0, 0);
      this._climbHinge[-1].set(0, 0, 0);
    }

    // -------------------------------------------------------------------------
    // Dynamique physique 3D des cheveux et des vêtements au vent
    // -------------------------------------------------------------------------
    const idt = 1 / Math.max(dt, 1e-4);
    const vYaw = (j.headY - this.prevHeadY) * idt;
    this.prevHeadY = j.headY;

    // Vitesse mondiale du personnage (fournie par motion.vel ou estimée par déplacement)
    if (!this._prevPos) this._prevPos = new THREE.Vector3().copy(this.root.position);
    const estVel = this._estVel;
    if (motion?.vel) {
      estVel.copy(motion.vel);
    } else if (dt > 1e-4) {
      estVel.set(
        (this.root.position.x - this._prevPos.x) * idt,
        (this.root.position.y - this._prevPos.y) * idt,
        (this.root.position.z - this._prevPos.z) * idt
      );
    }
    this._prevPos.copy(this.root.position);

    // Direction et force du vent atmosphérique mondial
    const wDir = U.uWindDir?.value || { x: 0.8, y: 0.35 };
    const wBase = U.uWindStrength?.value ?? 1.0;

    // Simulation multi-fréquence de rafales et micro-turbulences
    const slowGust = Math.sin(now * 0.75) * 0.35 + Math.sin(now * 2.1 + 1.2) * 0.2;
    const microTurb = Math.sin(now * 6.3 + 0.4) * 0.15 + Math.sin(now * 13.5) * 0.08;
    const gustMult = Math.max(0.1, wBase * (1.0 + slowGust + microTurb));

    // en m/s : brise de VENT.brise par temps calme (cheveux.js), plus en tempête, avec les rafales ; le chibi
    // (gardé pour comparer) garde l'échelle d'origine (≈ 1 m/s)
    const brise = GABARIT.nom === 'chibi' ? 1 : VENT.brise;
    const worldWindX = wDir.x * gustMult * brise;
    const worldWindZ = wDir.y * gustMult * brise;

    // Vent relatif (headwind = opposé au déplacement)
    const headwindX = -estVel.x;
    const headwindY = -estVel.y;
    const headwindZ = -estVel.z;

    // Vent total effectif ressenti par le corps
    const totalWindX = worldWindX + headwindX;
    const totalWindY = headwindY; // En chute libre ou saut, puissant vent vertical
    const totalWindZ = worldWindZ + headwindZ;

    // Projection dans le repère local du personnage (orienté par facing)
    const facing = motion?.facing ?? this.root.rotation.y;
    const cosF = Math.cos(facing);
    const sinF = Math.sin(facing);

    const localWindX = totalWindX * cosF - totalWindZ * sinF; // gauche(-) / droite(+)
    const localWindZ = -(totalWindX * sinF + totalWindZ * cosF); // arrière(+) / avant(-)
    const localWindY = totalWindY; // ascendant(+)

    const airSpeed = Math.hypot(totalWindX, totalWindY, totalWindZ);
    // inertie de l'écharpe : au freinage elle part en avant, à l'accélération elle traîne
    const accF = THREE.MathUtils.clamp(motion?.loco?.aLong ?? motion?.loco?.accF ?? 0, -30, 30);
    const accL = THREE.MathUtils.clamp(motion?.loco?.aLat ?? (motion?.loco?.omega || 0) * (motion?.loco?.v || 0), -15, 15);

    // 1. CHEVEUX : le dessus (HAIR_A), la nuque (HAIR_B) et les côtés (HAIR_C, si la coupe en a) sont des
    // pendules raides fixés à la tête (cheveux.js), poussés par l'accélération réelle du crâne et par le
    // vent ressenti, dans le repère de la tête : ils suivent la course, l'appel et la réception d'un saut,
    // la roulade, l'arrêt brusque
    // Chaque groupe a ses réglages (GROUPES : dessus et épi raides, nuque lourde, frange légère), sa poussée
    // filtrée (les pointes suivent après les racines) et son battement au vent ressenti, à sa phase
    // Depuis le 06/12/2026, les mèches de l'aventurier sont simulées une à une (cheveuxVivants.js) et les os
    // restent droits ; les groupes à ressort servent à la coupe du chibi et à la bascule `meches` coupée
    const hairDyn = HAIR_STYLES[this.avatar?.hair]?.dyn;
    const simule = this.cheveux && PERSO.meches > 0;
    if (simule) {
      for (const os of OS_CHEVEUX) bn[os].quaternion.identity();
      this.cheveux.update(dt, now, [worldWindX, 0, worldWindZ], motion?.vel);
    } else this.cheveux?.rendre();
    this.casquette?.update(dt);
    this.boucles?.update(dt);
    if (hairDyn && !simule) {
      this.hairPush(dt, totalWindX, totalWindY, totalWindZ, motion?.vel);
      const H = this._hairDyn;
      const yawRate = turnRate + vYaw;
      for (const [g, key, bone] of [['a', 'hairA', B.HAIR_A], ['b', 'hairB', B.HAIR_B], ['c', 'hairC', B.HAIR_C], ['d', 'hairD', B.HAIR_D]]) {
        const d = hairDyn[g];
        if (!d) continue;
        const R = GROUPES[g];
        const pf = this.hairPushF[g];
        const kf = R.retard > 0 ? 1 - Math.exp(-dt / R.retard) : 1;
        const bat = Math.min(R.bat.max, airSpeed * R.bat.k);
        const t = now * R.bat.w + R.bat.ph;
        const cible = [
          H.wl.x * R.vent - H.al.x + Math.sin(t) * bat,
          H.wl.y * R.vent - H.al.y + Math.cos(t * 0.83 + 1.3) * bat * 0.6,
          H.wl.z * R.vent - H.al.z + Math.sin(t * 0.71 + 2.1) * bat * 0.4,
        ];
        for (let i = 0; i < 3; i++) pf[i] += (cible[i] - pf[i]) * kf;
        const a = hairAngles(stepHair(this.clothSprings[key], d, pf, dt, yawRate, R), d, R);
        bn[bone].rotation.set(a.x, a.y, a.z);
      }
    }

    // 2. VÊTEMENTS : JUPE ET ROBE (B.SKIRT). Chibi : ressort d'origine ; aventurier : plus bas (§ 3), même
    // physique que les cheveux
    if (bn[B.SKIRT] && GABARIT.nom === 'chibi') {
      const s = this.clothSprings.skirt;
      const clothFlutter = Math.sin(now * (11 + airSpeed * 0.5)) * Math.min(0.12, 0.01 + airSpeed * 0.015);
      const clothWave = Math.sin(this.phase) * 0.07 * walk;

      // Pitch : traînée aérodynamique vers l'arrière, soulèvement en chute libre
      const targetSkirtX = THREE.MathUtils.clamp(
        localWindZ * 0.045 + localWindY * 0.02 + clothFlutter,
        -0.45, 0.8
      );
      // Roll : vent latéral, balancement de la marche et roulis de bassin
      const targetSkirtZ = THREE.MathUtils.clamp(
        -localWindX * 0.045 + clothWave - j.hipsZ * 0.4,
        -0.55, 0.55
      );

      // Ressort tissu (plus dense que les cheveux)
      const skirtStiff = 95;
      const skirtDamp = 9.5;
      s.vx += ((targetSkirtX - s.x) * skirtStiff - s.vx * skirtDamp) * dt;
      s.x += s.vx * dt;
      s.vz += ((targetSkirtZ - s.z) * skirtStiff - s.vz * skirtDamp) * dt;
      s.z += s.vz * dt;

      bn[B.SKIRT].rotation.set(s.x, 0, s.z);
    }

    // 3. VÊTEMENTS : ÉCHARPE ET SAC
    if (GABARIT.nom === 'chibi') {
      // chibi (gardé pour comparer) : un seul pan, sur l'os SCARF, ressort d'origine
      const s = this.clothSprings.scarf;
      // Ondulation fluide en ruban
      const scarfFlutter = Math.sin(now * 15.5 + 1.1) * Math.min(0.22, 0.04 + airSpeed * 0.035);
      const scarfFlutterZ = Math.cos(now * 13.0) * Math.min(0.16, 0.03 + airSpeed * 0.02);

      // L'écharpe est ultra-légère et flotte intensément au vent
      const targetScarfX = THREE.MathUtils.clamp(
        localWindZ * 0.085 + Math.max(0, localWindY) * 0.03 + scarfFlutter + accF * 0.035,
        -0.6, 1.45
      );
      const targetScarfZ = THREE.MathUtils.clamp(
        -localWindX * 0.085 - turnRate * 0.07 + scarfFlutterZ + accL * 0.05,
        -0.95, 0.95
      );

      const scarfStiff = 60;
      const scarfDamp = 6.0;
      s.vx += ((targetScarfX - s.x) * scarfStiff - s.vx * scarfDamp) * dt;
      s.x += s.vx * dt;
      s.vz += ((targetScarfZ - s.z) * scarfStiff - s.vz * scarfDamp) * dt;
      s.z += s.vz * dt;

      bn[B.SCARF].rotation.set(s.x, 0, s.z);
    } else {
      // aventurier : les deux pans de l'écharpe (SCARF, SCARF_B) et le sac (BAG) sont des pendules fixés
      // au torse (cheveux.js, réglages PAN et SAC), poussés par l'accélération du torse et par le vent
      // ressenti, dans le repère du torse : les pans traînent derrière à la course et flottent au saut, le
      // sac rebondit un peu à la foulée et à la réception ; tous bornés par leurs butées (DYN_PANS, DYN_SAC)
      // jupe et robe (SKIRT) : pendule fixé au bassin (cheveux.js, JUPE ; DYN_JUPE de models/personnage/corps/),
      // poussé de même, avec un battement au vent ; le balancement de la marche et le roulis du bassin s'y
      // ajoutent, bornés
      const pans = this.avatar?.accessory === 'echarpe';
      const sac = this.avatar?.back === 'sac';
      const jupe = this.avatar?.top === 'robe' || this.avatar?.bottom === 'jupe';
      if (pans || sac || jupe) {
        const C = this._clothDyn;
        this.inertia(C, B.TORSO, CLOTH_POINT, dt, totalWindX, totalWindY, totalWindZ, motion?.vel);
        const f = C.push;
        // bascule tissus (reglagesPerso.js) : la jupe simulée naît ou disparaît sans reconstruire le maillage
        if (jupe && (PERSO.tissus > 0) !== !!this.jupe) this.majJupe();
        if (jupe && this.jupe) {
          // jupe et robe en vrai tissu : cage simulée, épinglée au bassin, hors des jambes (jupeTissu.js)
          this.jupe.update(dt, now, [worldWindX, 0, worldWindZ]);
        } else if (jupe) {
          const bat = Math.min(JUPE.bat.max, airSpeed * JUPE.bat.k);
          const t = now * JUPE.bat.w + JUPE.bat.ph;
          f[0] = C.wl.x * JUPE.vent - C.al.x + Math.sin(t) * bat;
          f[1] = C.wl.y * JUPE.vent - C.al.y;
          f[2] = C.wl.z * JUPE.vent - C.al.z + Math.cos(t * 0.77) * bat * 0.6;
          const a = hairAngles(stepHair(this.clothSprings.skirt, DYN_JUPE, f, dt, turnRate, JUPE), DYN_JUPE, JUPE);
          const roulis = THREE.MathUtils.clamp(a.z + Math.sin(this.phase) * 0.07 * walk - j.hipsZ * 0.4, -DYN_JUPE.z, DYN_JUPE.z);
          bn[B.SKIRT].rotation.set(a.x, a.y, roulis);
        }
        if (pans && this.echarpe) {
          // pans en vrai tissu : gravité, inertie du nœud, vent du monde avec ses rafales (echarpeTissu.js)
          this.echarpe.update(dt, now, [worldWindX, 0, worldWindZ]);
        } else if (pans) {
          // le tissu bat au vent ressenti (le long de la face plate des pans, surtout en roulis) ; vent en m/s
          // depuis le 21/11/2026 : battement de 0,25 par m/s (0,8 avant, pour un vent du monde d'≈ 1)
          const bat = Math.min(5, airSpeed * 0.25);
          DYN_PANS.forEach((d, i) => {
            const ph = i * 1.7;
            f[0] = C.wl.x * PAN.vent - C.al.x + Math.sin(now * (11.3 + i * 1.9) + ph) * bat;
            f[1] = C.wl.y * PAN.vent - C.al.y + Math.cos(now * (9.1 + i * 1.3) + ph) * bat * 0.5;
            f[2] = C.wl.z * PAN.vent - C.al.z;
            const a = hairAngles(stepHair(this.clothSprings[i ? 'panB' : 'panA'], d, f, dt, turnRate, PAN), d, PAN);
            bn[d.os].rotation.set(a.x, a.y, a.z);
          });
        }
        if (sac) {
          f[0] = C.wl.x * SAC.vent - C.al.x;
          f[1] = C.wl.y * SAC.vent - C.al.y;
          f[2] = C.wl.z * SAC.vent - C.al.z;
          const s = this.clothSprings.sac;
          const a = hairAngles(stepHair(s, DYN_SAC, f, dt, 0, SAC), DYN_SAC, SAC);
          bn[B.BAG].rotation.set(a.x, 0, a.z);
          bn[B.BAG].position.copy(this.restLocal[B.BAG]);
          bn[B.BAG].position.y += stepRebond(s, f[1], dt, SAC);
        }
      }
    }

    // visage : expression + clignement toutes les 2 à 5 s
    this.blinkT -= dt;
    const [eye0, mouth] = EXPRESSIONS[expr];
    if (this.visage) {
      // visage mobile (expressions.js) : la paupière descend, les muscles passent d'une expression à l'autre
      if (this.blinkT < 0) {
        this.blinkT = Math.random() < 0.15 ? 0.26 : 2 + Math.random() * 3; // parfois deux clignements de suite
        if (BLINKABLE.has(eye0)) this.visage.yeux.cligner();
      }
      const cap = this.bones[B.HEAD].rotation.y;
      const tourne = dt > 0 ? (cap - (this._capTete ?? cap)) / dt : 0;
      this._capTete = cap;
      this.visage.update(dt, expr, { souffle: this.breath, calme: this.idleTime > 1 && !this.repos?.geste, tourne });
    } else {
      // visage peint (chibi) : une case d'yeux, une case de bouche
      if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 3;
      const eye = this.blinkT < 0.12 && BLINKABLE.has(eye0) ? EYE.fermes : eye0;
      if (eye !== this.eyeCell) {
        cellUV(eye, this.faceMat.uniforms.uEyeCell.value);
        this.eyeCell = eye;
      }
      if (mouth !== this.mouthCell) {
        cellUV(mouth, this.faceMat.uniforms.uMouthCell.value);
        this.mouthCell = mouth;
      }
    }
    this.expression = expr;
    this.updateDust(dt);
  }

  // Poussée ressentie par les cheveux (m/s², repère de la tête) : inertie du crâne qui accélère et vent
  // ressenti (wx, wy, wz : vent du monde + vent de course). L'accélération du crâne est celle de la
  // racine, prise sur la vitesse du moteur (vel : une seule dérivée, sans les dents de scie des pas
  // fixes), plus une part de celle du sommet du crâne autour de la racine (la pose : foulée, saut,
  // roulade), lissées (RESSORT, cheveux.js). Une téléportation ou une image très longue repart de zéro.
  hairPush(dt, wx, wy, wz, vel = null) {
    const H = this._hairDyn;
    // sommet du crâne, dans le repère de l'os de la tête
    _crown.set(0, GABARIT.HC + 0.25 * TETE_K - REST[B.HEAD][1], -0.05 * TETE_K);
    this.inertia(H, B.HEAD, _crown, dt, wx, wy, wz, vel);
    H.push[0] = H.wl.x * RESSORT.vent - H.al.x;
    H.push[1] = H.wl.y * RESSORT.vent - H.al.y;
    H.push[2] = H.wl.z * RESSORT.vent - H.al.z;
    return H.push;
  }

  // Mesure, pour un os et un point porté par lui (repère de l'os), l'accélération lissée du point (celle de
  // la racine plus RESSORT.pose de celle du point autour de la racine, H.a, axes du monde) et la rend dans
  // le repère de l'os (H.al), avec le vent ressenti (H.wl ; wx, wy, wz : axes du monde)
  inertia(H, bone, point, dt, wx, wy, wz, vel = null) {
    const rp = this.root.position;
    boneToRoot(this._rig, bone, H.m);
    H.m.decompose(H.p, H.q, H.s);
    H.q.premultiply(this.root.quaternion);
    // point autour de la racine, en axes du monde
    H.p.copy(point).applyMatrix4(H.m).applyQuaternion(this.root.quaternion);
    if (H.state === 0 || dt > 0.1 || rp.distanceToSquared(H.rootPrev) > 4) {
      H.state = 1;
      H.a.set(0, 0, 0);
    } else if (dt > 1e-4) {
      if (vel) H.vr1.copy(vel);
      else H.vr1.subVectors(rp, H.rootPrev).divideScalar(dt);
      H.vo1.subVectors(H.p, H.prev).divideScalar(dt);
      if (H.state === 2) {
        H.acc.subVectors(H.vo1, H.vo).multiplyScalar(RESSORT.pose).add(H.vr1).sub(H.vr).divideScalar(dt).clampLength(0, 80);
        H.a.lerp(H.acc, 1 - Math.exp(-dt / RESSORT.lissage));
      }
      H.vr.copy(H.vr1);
      H.vo.copy(H.vo1);
      H.state = 2;
    }
    H.prev.copy(H.p);
    H.rootPrev.copy(rp);
    H.q.invert();
    H.al.copy(H.a).applyQuaternion(H.q);
    H.wl.set(wx, wy, wz).applyQuaternion(H.q);
    return H;
  }

  // Locomotion pilotée par le moteur : pose pure (locomotion/pose.js) + regard qui flâne,
  // essoufflement après un long sprint
  // pendu par les chevilles au point A (absolu) ; q : attitude du corps dans le monde ; cap : celui du moteur, où il sera jeté
  pendre(A, q, cap) {
    const r = this.root;
    const l = this.liftCur;
    r.rotation.y = cap;
    this.ordre = 'XYZ';
    this.spin.rotation.order = 'XYZ';
    this.spin.quaternion.setFromAxisAngle(HAUT, -cap).multiply(q);
    this.spin.position.y = l;
    // la chute qui suit repart de cette attitude
    this.spinCur = this.spin.rotation.x;
    this.spinY = this.spin.rotation.y;
    this.spinZ = this.spin.rotation.z;
    _crown.set(0, CHEVILLES - l, 0).applyQuaternion(q);
    r.position.set(A.x - _crown.x, A.y - _crown.y - l, A.z - _crown.z);
  }

  locoPose(T, L, dt, now) {
    const speed = Math.hypot(L.v, L.vLat);
    if (speed > 0.3 && !this.moving) {
      this.moving = true;
      this.startT = 0;
    } else if (speed < 0.1) this.moving = false;
    this.startT += dt;
    if (L.state === 'SPRINT') this.breath = Math.max(this.breath, Math.min(1, L.sprintTime / 4));
    else this.breath = Math.max(0, this.breath - dt / 2.5);
    // main au sol : le poids monte vite au contact et redescend un peu plus doucement ; le côté
    // reste celui du dernier contact pendant que la main se relève
    const handT = handWeightTarget(L);
    this.handW += (handT - this.handW) * damp(handT > this.handW ? 24 : 14, dt);
    if (L.handDown && L.handSide) this.handSide = L.handSide;
    if (Number.isFinite(L.handRise)) this.handRise += (L.handRise - this.handRise) * damp(30, dt);
    // grimpe : mains sur l'écorce (poids), glissade, temps depuis l'accroche (pas au retour du sommet)
    const famNow = LOCO_FAMILY[L.state] || 'sol';
    const trunkFam = GRIMPE_FAMILIES.has(famNow) && !(famNow === 'hisse' && L.murH <= 0.6);
    const prevFam = this.climbFam;
    if ((famNow === 'climb' || famNow === 'mur') && !GRIMPE_FAMILIES.has(prevFam)) this.grabT = 0;
    else this.grabT += dt;
    this.climbFam = famNow;
    // les mains prennent l'écorce vite ; le lâcher se règle avec les cibles (update)
    if (trunkFam) this.climbW += (1 - this.climbW) * damp(20, dt);
    const slideT = famNow === 'climb' && L.sliding ? 1 : 0;
    this.slideW += (slideT - this.slideW) * damp(12, dt);
    const p = this.lp;
    Object.assign(p, L);
    p.now = now;
    p.startT = this.startT;
    this.malW += ((this.mal || 0) - this.malW) * damp((this.mal || 0) > this.malW ? 5 : 1.6, dt);
    p.mal = this.malW < 0.005 ? 0 : this.malW;
    p.breath = this.breath;
    p.handW = this.handW;
    p.slideW = this.slideW;
    p.grabT = this.grabT;
    // en l'air, la pose lit une vitesse verticale lissée : le saut relâché tôt (jumpCut) la coupe de
    // moitié d'un pas à l'autre, et l'écrasement comme les bras sauteraient avec elle
    // (au décollage, le changement de famille lisse déjà la pose : on part de la vraie vitesse)
    if (famNow === 'air' && prevFam === 'air') {
      this.vyPose += ((L.vy || 0) - this.vyPose) * damp(30, dt);
      p.vy = this.vyPose;
    } else this.vyPose = L.vy || 0;
    // Le moteur avance au pas fixe (1/120 s) et rend l'état de fin de pas ; le rendu (position
    // interpolée) en est à la part interp du pas : l'abscisse et l'arc reculent d'autant, sinon la pose
    // avance par à-coups au-delà de 120 Hz.
    if ((famNow === 'climb' || famNow === 'mur' || famNow === 'bord') && Number.isFinite(L.interp)) {
      const late = (1 - L.interp) * MOTOR_STEP;
      p.climbS = L.climbS - (L.climbSpeed || 0) * late;
      p.climbArc = L.climbArc + (L.climbTurn || 0) * ((L.trunkR || 0) + CLIMB_GAP) * late;
    }
    // sur un tronc courbe, le corps suit la corde de l'axe des pieds aux mains
    p.bodyTangent = famNow === 'climb' && L.trunk ? trunkChord(L.trunk.pts, p.climbS, this._chord) : null;
    p.virage = pasVirage(this.virage, L, dt, BANK_MAX);
    this.phase = L.phase;
    locomotionPose(p, T, this.lx);
    // bras vivants : retard des bras sur l'accélération, à-coups à la réception et au contact
    const dyn = stepArmDynamics(this.armDyn, p, dt, this.armOut);
    const fam = LOCO_FAMILY[L.state] || 'sol';
    if (fam === 'sol' || fam === 'land' || fam === 'air') {
      T.armLX += dyn.armLX;
      T.armRX += dyn.armRX;
      T.armLZ += dyn.armLZ;
      T.armRZ += dyn.armRZ;
    }
    if (fam === 'sol' || fam === 'land') blesserSol(T, p);
    let expr = this.lx.expr;
    if (p.mal > 0.35 && (!expr || expr === 'neutre' || expr === 'content')) expr = 'effortSouffle';
    // au repos (locomotion/repos.js) : appui, respiration, regard, petits gestes
    if (L.state === 'IDLE' && speed < 0.1) {
      this.idleTime += dt;
      // soupir (expressions.js) : la poitrine se remplit (repos.js), puis la tête retombe
      T.headX -= 0.11 * (this.visage?.poitrine || 0);
    } else this.idleTime = 0;
    return expr;
  }
}

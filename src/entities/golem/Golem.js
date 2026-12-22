// Golem de pierre : sculpté sous Blender (scripts/modeles/golem/blender, d'après la planche de l'utilisateur),
// allégé et cuit par jeu.py, articulé par rig.py (39 os) en public/modeles/golem.glb. Gardien de l'entrée de la
// ville : il fait sa ronde à pas lourds (marche.js), s'arrête, respire et suit le joueur du regard.
//
// Trois maillages : golem_corps (pierre et mousse, textures cuites : toonMaterial, option cartes), golem_plantes
// (lierre, fougère, fleurs et brins, couleurs par sommet) et golem_loin (silhouette : seule dessinée de loin, et
// seule à porter l'ombre, de près comme de loin). Face à +Z dans le fichier, comme les autres modèles du jeu.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { groundAt, solCharge, addObstacles, removeObstacles } from '../../world/navigation.js';
import { Marche, MARCHE, CHEVILLES } from './marche.js';
import { REVERS, IMPACT, FIN, poseRevers, tranchant } from './revers.js';

export const HAUTEUR = 3.99; // m, dans le fichier (sommet du crâne)
export const LOIN = 220; // m : au-delà, la silhouette seule
const PORTEE = 1600; // m : au-delà, rien

// pieds, repère du fichier (m) : seule partie à hauteur d'homme (le bas des poings passe au-dessus des têtes)
export const PIEDS = [
  { x: -0.7, z: 0.38, r: 0.5 },
  { x: -0.7, z: -0.28, r: 0.5 },
  { x: 0.78, z: 0.38, r: 0.54 },
  { x: 0.78, z: -0.28, r: 0.54 },
];

// regard : jusqu'à `portee` mètres, la tête se tourne vers le joueur, lentement ; passé `dos`, elle revient de face
export const REGARD = { portee: 70, lacet: 0.8, dos: 1.95, bas: 0.26, haut: 0.15, vitesse: 0.75, accel: 1.6 };
const LEVEE = 0.3; // la tête se dégage du torse en se penchant (m par radian, repère du fichier) : le menton reste visible
const YEUX = 1.3; // m : on le regarde au visage, pas aux pieds

// lacet (vers sa gauche, +X) et tangage (vers le bas) de la tête pour une cible { x, y, z } vue depuis elle, repère du
// golem ; distance : mètres réels
export function viseeGolem({ x, y, z }, distance) {
  const lacet = Math.atan2(x, z);
  if (distance > REGARD.portee || Math.abs(lacet) > REGARD.dos) return { lacet: 0, tangage: 0 };
  return {
    lacet: THREE.MathUtils.clamp(lacet, -REGARD.lacet, REGARD.lacet),
    tangage: THREE.MathUtils.clamp(Math.atan2(-y, Math.hypot(x, z)), -REGARD.haut, REGARD.bas),
  };
}

// repos : angles (radians) de chaque os à l'instant t (s), autour des axes du golem : x, vers l'avant pour le torse et
// vers l'arrière pour un bras qui pend ; y, vers sa gauche ; z, roulis. Rien sous le bassin : les pieds ne glissent pas.
const SOUFFLE = 6.5; // s, une respiration
const GESTE = 23; // s, d'un roulement d'épaules au suivant
const DUREE_GESTE = 5.5; // s
const DOIGTS = ['pouce', 'index', 'majeur', 'annulaire', 'petit'];
export function poseRepos(t) {
  const onde = (periode, retard = 0) => Math.sin(((t - retard) / periode) * Math.PI * 2);
  const g = (t + GESTE / 2) % GESTE;
  // le geste monte et redescend en douceur, vitesse nulle aux deux bouts
  const geste = g < DUREE_GESTE ? Math.sin((g / DUREE_GESTE) * Math.PI) ** 2 : 0;
  const s = onde(SOUFFLE);
  const pose = {
    torse: [-0.008 * s, 0.022 * onde(17), 0.01 * onde(13, 2)],
    poitrine: [-0.022 * s - 0.035 * geste, 0.014 * onde(17, 1.2), 0],
  };
  for (const [c, sens, retard] of [['D', -1, 0], ['G', 1, 1.7]]) {
    // l'épaule se soulève avec le souffle ; bras, avant-bras et main suivent, chacun en retard sur le précédent
    pose[`epaule_${c}`] = [-0.05 * geste, 0, sens * (0.018 * onde(SOUFFLE, 0.3) + 0.05 * geste)];
    pose[`bras_${c}`] = [0.05 * onde(9.5, retard) + 0.05 * geste, 0, sens * (0.02 * onde(SOUFFLE, 0.6) + 0.03 * geste)];
    pose[`avant_bras_${c}`] = [0.05 * onde(9.5, retard + 0.9) - 0.16 * geste, 0, 0];
    pose[`main_${c}`] = [0.045 * onde(9.5, retard + 1.6) - 0.06 * geste, 0, 0];
    DOIGTS.forEach((d, i) => {
      const pli = 0.04 * onde(7.5, retard + i * 0.35) + 0.13 * geste;
      pose[`${d}1_${c}`] = [pli, 0, 0];
      pose[`${d}2_${c}`] = [pli * 0.8, 0, 0];
    });
  }
  return pose;
}

// obstacles ronds du golem posé en { x, z, rot, hauteur }
export function obstaclesGolem({ x, z, rot = 0, hauteur }) {
  const k = hauteur / HAUTEUR;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return PIEDS.map((p) => ({ x: x + (p.x * c + p.z * s) * k, z: z + (-p.x * s + p.z * c) * k, r: p.r * k }));
}

// hauteur de pose : le point le plus bas sous les pieds, pour qu'aucun talon ne flotte sur la pente
export function solSousPieds(pose, sol = (x, z) => groundAt(x, z).y) {
  let y = Infinity;
  for (const o of obstaclesGolem(pose)) {
    for (let a = 0; a < 8; a++) y = Math.min(y, sol(o.x + Math.cos((a * Math.PI) / 4) * o.r * 0.9, o.z + Math.sin((a * Math.PI) / 4) * o.r * 0.9));
  }
  return y;
}

const HAUT = new THREE.Vector3(0, 1, 0);
const AXES = [['lacet', 'vLacet'], ['tangage', 'vTangage']];
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _tronc = new THREE.Quaternion();
const _bassin = new THREE.Quaternion();
const _qc = new THREE.Quaternion();
const _qt = new THREE.Quaternion();
const _inv = new THREE.Quaternion();
const _hanche = new THREE.Vector3();
const _cheville = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _genou = new THREE.Vector3();
const _epaule = new THREE.Vector3();
const _but = new THREE.Vector3();
const _pli = new THREE.Vector3();
const _tronc2 = new THREE.Quaternion();
const COTES = ['D', 'G'];
const POING = 0.28; // m : du poignet au milieu du poing (repère du fichier)
const RAYON_POING = 0.45;

// pierres d'articulation : la marche écarte la cuisse du bassin et découvre l'intérieur, jamais sculpté ; une pierre
// cachée au repos remplit le creux (centre et rayons, repère du golem ; une par cuisse, une au bassin)
const ROTULES = [
  { os: 'cuisse_D', c: [-0.35, 1.68, 0.0], r: [0.3, 0.3, 0.44] },
  { os: 'cuisse_G', c: [0.46, 1.64, 0.0], r: [0.28, 0.32, 0.42] },
  { os: 'bassin', c: [-0.3, 1.84, 0.03], r: [0.25, 0.32, 0.42] },
  { os: 'bassin', c: [0.32, 1.84, 0.03], r: [0.25, 0.32, 0.42] },
];
function rotuleGeo(graine) {
  const g = new THREE.IcosahedronGeometry(1, 5);
  const p = g.attributes.position;
  const couleur = new Float32Array(p.count * 3);
  const onde = (x, y, z, f) => Math.sin(x * f + graine) * Math.sin(y * f * 1.3 + graine * 2) * Math.sin(z * f * 0.9 - graine);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const b = onde(x, y, z, 3.1) * 0.6 + onde(z, x, y, 7.7) * 0.3 + onde(y, z, x, 17) * 0.15;
    // facettes : la boule se carre un peu, comme les autres blocs
    const m = (Math.abs(x) ** 4 + Math.abs(y) ** 4 + Math.abs(z) ** 4) ** -0.25;
    const e = 0.55 + 0.45 * m + b * 0.06;
    p.setXYZ(i, x * e, y * e, z * e);
    const v = 0.82 + b * 0.5;
    couleur.set([0.36 * v, 0.3 * v, 0.24 * v], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(couleur, 3));
  g.computeVertexNormals();
  return g;
}

const AVANT = new THREE.Vector3(0, 0, 1);
// genou d'une jambe de longueurs a et b entre la hanche et la cheville (repère du golem), plié vers l'avant ; sert aussi
// au coude, avec son propre sens de pli
export function plierGenou(hanche, cheville, a, b, out = new THREE.Vector3(), sens = AVANT) {
  _dir.subVectors(cheville, hanche);
  const d = THREE.MathUtils.clamp(_dir.length(), Math.abs(a - b) + 1e-3, (a + b) * 0.9995);
  _dir.normalize();
  const le = (a * a - b * b + d * d) / (2 * d);
  const haut = Math.sqrt(Math.max(0, a * a - le * le));
  // sens du pli, redressé à angle droit de la jambe
  out.copy(sens).addScaledVector(_dir, -_dir.dot(sens)).normalize().multiplyScalar(haut);
  return out.addScaledVector(_dir, le).add(hanche);
}

export class Golem {
  constructor({ root = null } = {}) {
    this.root = root;
    this.objet = new THREE.Group();
    this.objet.name = 'golem';
    this.obstacles = [];
    this.charge = false;
    this.os = {};
    this.temps = 0;
    this.regard = { lacet: 0, tangage: 0, vLacet: 0, vTangage: 0 };
    this.marche = null;
    this.choc = { y: 0, v: 0 };
    this.revers = null; // coup en cours : { t, cote, sens, ang, rayon, touche, main }
    this.repit = 0;
    this.geste = null; // poseRevers de l'image
    this.evenements = []; // pas et levées de l'image, vidés par l'appelant (Game)
  }

  // pose : { x, z, rot (0 : face à +Z), hauteur (m) } ; à appeler une fois le relief chargé
  poser(pose) {
    this.pose = pose;
    removeObstacles(this.obstacles);
    this.obstacles = obstaclesGolem(pose);
    addObstacles(this.obstacles);
    this.objet.position.set(pose.x, solSousPieds(pose), pose.z);
    this.objet.rotation.y = pose.rot || 0;
    this.objet.scale.setScalar(pose.hauteur / HAUTEUR);
    return this;
  }

  // fait sa ronde { points, haltes } (world/depart.js) ; commence dès que le relief est chargé sous le départ
  suivre(ronde, sol = (x, z) => (solCharge(x, z) ? groundAt(x, z).y : NaN)) {
    this.ronde = ronde;
    this.sol = sol;
    this.marche = null;
    return this;
  }

  async charger(url = `${import.meta.env.BASE_URL}modeles/golem.glb`) {
    this.installer(await new GLTFLoader().loadAsync(url));
    return this;
  }

  installer(gltf) {
    const parNom = {};
    gltf.scene.traverse((o) => {
      if (o.isMesh) parNom[o.name] = o;
    });
    const { golem_corps: corps, golem_plantes: plantes, golem_loin: loin } = parNom;
    const m = corps.material;
    const cartes = { couleur: m.map, relief: m.normalMap, masques: m.emissiveMap };
    for (const t of Object.values(cartes)) {
      if (!t) continue;
      // le toonMaterial travaille sur les valeurs sRVB telles quelles
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
    const pierre = toonMaterial({ cartes, color: new THREE.Color(1.3, 1.33, 1.38), outline: 0.35, rim: 0.8, pigment: 0.3, rough: 0.88 });
    corps.material = loin.material = pierre;
    // COLOR_0 du glTF est en RVBA : le toonMaterial lit une couleur RVB
    const c = plantes.geometry.getAttribute('color');
    if (c.itemSize === 4) {
      const rvb = new Float32Array(c.count * 3);
      for (let i = 0; i < c.count; i++) rvb.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
      plantes.geometry.setAttribute('color', new THREE.BufferAttribute(rvb, 3));
    }
    plantes.material = toonMaterial({ vertexColors: true, color: new THREE.Color(1.15, 1.15, 1.15), outline: 0, rim: 0.5, pigment: 0.3, side: THREE.DoubleSide, rough: 0.85 });
    // les trois maillages partagent un seul squelette
    const squelette = corps.skeleton;
    plantes.bind(squelette, plantes.bindMatrix);
    loin.bind(squelette, loin.bindMatrix);
    // l'ombre vient de la silhouette légère, sur son seul calque
    const ombre = new THREE.SkinnedMesh(loin.geometry, pierre);
    ombre.name = 'golem_ombre';
    ombre.layers.set(LAYER_SHADOW);
    ombre.bind(squelette, loin.bindMatrix);
    loin.parent.add(ombre);
    // sphère fixe et large : three la recalculerait sommet par sommet à travers les os
    for (const o of [corps, plantes, loin, ombre]) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, HAUTEUR / 2, 0), HAUTEUR * 0.85);
    Object.assign(this, { corps, plantes, loin, ombre });
    for (const b of squelette.bones) this.os[b.name] = b;
    const armature = corps.parent;
    armature.updateMatrixWorld(true);
    const tete = this.os.tete;
    const versModele = armature.matrixWorld.clone().invert();
    this.cou = new THREE.Vector3().setFromMatrixPosition(tete.matrixWorld).applyMatrix4(versModele);
    this.tetePlace = tete.position.clone();
    // orientations au repos, pour tourner autour des axes du golem et non de ceux de chaque os
    this.repos = {};
    for (const b of squelette.bones) {
      if (!b.parent.isBone) continue;
      const parent = new THREE.Quaternion().setFromRotationMatrix(_m.multiplyMatrices(versModele, b.parent.matrixWorld));
      this.repos[b.name] = { avant: parent.clone().invert(), apres: parent.clone().multiply(b.quaternion) };
    }
    // jambes au repos, repère du golem
    const place = (nom) => new THREE.Vector3().setFromMatrixPosition(this.os[nom].matrixWorld).applyMatrix4(versModele);
    this.bassin = place('bassin');
    this.jambes = {};
    for (const c of COTES) {
      const [hanche, genou, cheville] = ['cuisse', 'tibia', 'pied'].map((n) => place(`${n}_${c}`));
      const cuisse = genou.clone().sub(hanche);
      const tibia = cheville.clone().sub(genou);
      this.jambes[c] = { hanche, a: cuisse.length(), b: tibia.length(), cuisse: cuisse.normalize(), tibia: tibia.normalize() };
    }
    const rotule = toonMaterial({ vertexColors: true, outline: 0.2, rim: 0.4, pigment: 0.4, rough: 0.9 });
    this.rotules = ROTULES.map(({ os, c, r }, i) => {
      const o = new THREE.Mesh(rotuleGeo(i * 1.7 + 1), rotule);
      o.name = 'golem_rotule';
      // dans l'os, mais exprimée dans le repère du golem au repos
      o.matrixAutoUpdate = false;
      o.matrix.copy(this.os[os].matrixWorld).invert().multiply(armature.matrixWorld)
        .multiply(_m.compose(_v.set(...c), _q.identity(), new THREE.Vector3(...r)));
      this.os[os].add(o);
      return o;
    });
    // bras au repos : de l'épaule au coude, du coude au milieu du poing
    const REP = ['bassin', 'torse', 'poitrine', 'epaule', 'bras', 'avant_bras', 'main'];
    this.bras = {};
    for (const c of COTES) {
      const p = Object.fromEntries(REP.map((n, i) => [n, place(i < 3 ? n : `${n}_${c}`)]));
      p.poing = p.main.clone().add(_v.set(0, -POING, 0.05));
      const bras = p.avant_bras.clone().sub(p.bras);
      const avant = p.poing.clone().sub(p.avant_bras);
      this.bras[c] = { p, a: bras.length(), b: avant.length(), bras: bras.normalize(), avant: avant.normalize() };
    }
    this.objet.add(armature);
    if (this.root) this.root.add(this.objet);
    this.charge = true;
    this.update({ x: this.objet.position.x, z: this.objet.position.z });
  }

  // niveau de détail et regard, selon la place { x, y, z } du joueur
  // touchable : le joueur peut recevoir un coup (à pied, en jeu, pas déjà à terre)
  update({ x, y = 0, z }, dt = 0, touchable = false) {
    if (!this.charge) return;
    if (dt > 0 && this.ronde) this.avancer({ x, y, z }, Math.min(dt, 0.1), touchable);
    const d = Math.hypot(x - this.objet.position.x, z - this.objet.position.z);
    this.objet.visible = d < PORTEE;
    const pres = d < LOIN;
    this.corps.visible = this.plantes.visible = pres;
    for (const o of this.rotules || []) o.visible = pres;
    this.loin.visible = !pres;
    if ((pres || (this.marche && d < PORTEE)) && dt > 0 && this.os.tete) {
      this.respirer(dt);
      if (this.marche) this.jamber();
      if (this.geste) this.frapper({ x, y, z }, touchable);
      this.regarder(x, y + YEUX, z, d, dt);
    }
  }

  // tourne un os de q, exprimé dans les axes du golem
  orienter(nom, q) {
    const { avant, apres } = this.repos[nom];
    this.os[nom].quaternion.copy(avant).multiply(q).multiply(apres);
  }

  respirer(dt) {
    this.temps += dt;
    const pose = poseRepos(this.temps);
    _tronc.identity();
    if (this.marche) this.balancer(pose);
    this.angles = pose;
    for (const nom in pose) {
      _q.setFromEuler(_e.set(...pose[nom], 'YXZ'));
      this.orienter(nom, _q);
    }
    // dans l'ordre des os, du bassin au cou
    for (const nom of ['bassin', 'torse', 'poitrine']) if (pose[nom]) _tronc.multiply(_q.setFromEuler(_e.set(...pose[nom], 'YXZ')));
    // la tête défait le mouvement du tronc : le regard ne tangue pas avec le souffle ; pendant un coup, elle suit à moitié
    _tronc.invert();
    if (this.geste) _tronc.slerp(_q.identity(), 0.55 * this.geste.tient);
  }

  // ronde : avance la marche, garde un obstacle sous chaque pied posé, place le corps entre les deux pieds
  avancer(joueur, dt, touchable = false) {
    const k = this.objet.scale.x;
    if (!this.marche) {
      const m = new Marche({ ...this.ronde, k, sol: this.sol });
      if (!m.pret) return;
      this.marche = m;
      this.libre = {};
      removeObstacles(this.obstacles);
      this.parPied = {};
      for (const c of COTES) this.bloquer(c, m.pieds[c]);
      this.hauteur = null;
    }
    const m = this.marche;
    m.evenements.length = 0;
    const vise = this.viser(joueur, dt, touchable);
    m.avancer(dt, joueur, vise);
    // un pied levé ne bloque plus ; il bloque sa place d'arrivée avant de s'abattre
    if (m.pas) this.bloquer(m.pas.cote, m.pas.u < 0.12 ? m.pas.de : m.pas.u < 0.6 ? null : m.pas.vers);
    for (const e of m.evenements) {
      if (e.type === 'pas') this.choc.v -= 0.9;
      this.evenements.push(e);
    }
    // après un choc, la masse s'enfonce et remonte, ressort lent et amorti
    const w = 8;
    this.choc.v += (-w * w * this.choc.y - 2 * 0.42 * w * this.choc.v) * dt;
    this.choc.y += this.choc.v * dt;

    const p = { D: m.pied('D'), G: m.pied('G') };
    const corps = m.corps();
    const c = Math.cos(corps.cap);
    const s = Math.sin(corps.cap);
    // le poids passe sur le pied qui porte
    const porte = (p.D.leve > 0 ? 1 : p.G.leve > 0 ? -1 : 0) * MARCHE.balance * k;
    this.appui = (this.appui || 0) + (porte - (this.appui || 0)) * Math.min(1, dt * 2.6);
    // pendant le revers, tout le corps va vers la cible
    const av = this.geste ? this.geste.avance * k : 0;
    const dir = corps.cap + (this.revers ? this.revers.sens * this.revers.ang * 0.7 : 0);
    const x = corps.x + c * this.appui + Math.sin(dir) * av;
    const z = corps.z - s * this.appui + Math.cos(dir) * av;
    // assez bas pour que chaque jambe atteigne sa cheville
    let limite = Infinity;
    const y = (p.D.y + p.G.y - (p.D.leve + p.G.leve) * MARCHE.levee * k) / 2 - MARCHE.flexion * k * m.allure - (this.geste?.accroupi || 0) * k;
    // avance du pied gauche sur le droit, de -1 à 1 : bras et épaules répondent à l'opposé
    this.foulee = THREE.MathUtils.clamp((p.G.s - p.D.s) / m.pasM, -1, 1);
    for (const cote of COTES) {
      const { a, b } = this.jambes[cote];
      const hanche = this.placeHanche(cote);
      const basculee = _cheville.set(0, CHEVILLES[cote][1], 0).applyQuaternion(p[cote].q);
      const dx = p[cote].x + basculee.x * k - (x + (hanche.x * c + hanche.z * s) * k);
      const dz = p[cote].z + basculee.z * k - (z + (-hanche.x * s + hanche.z * c) * k);
      const portee = (a + b) * 0.992 * k;
      limite = Math.min(limite, p[cote].y + (basculee.y - hanche.y) * k + Math.sqrt(Math.max(0, portee * portee - dx * dx - dz * dz)));
    }
    this.hauteur = this.hauteur === null ? Math.min(y, limite) : Math.min(limite, this.hauteur + (Math.min(y, limite) - this.hauteur) * Math.min(1, dt * (this.geste ? 14 : 7)));
    this.objet.position.set(x, this.hauteur + Math.min(0, this.choc.y) * 0.8 * k, z);
    this.objet.rotation.y = corps.cap;
    this.pose = { ...this.pose, x, z, rot: corps.cap };
    this.pas = p;
  }

  // hanche (repère du golem) une fois le bassin tourné : voir balancer ; rend _hanche
  placeHanche(cote) {
    _bassin.setFromEuler(_e.set(...this.bassinMarche(), 'YXZ'));
    return _hanche.copy(this.jambes[cote].hanche).sub(this.bassin).applyQuaternion(_bassin).add(this.bassin);
  }

  bassinMarche() {
    const g = this.geste;
    const [px, pz] = g ? this.verser(g.penche * 0.42, g.lacetB) : [0, 0];
    return [px, -0.06 * this.foulee + (g ? g.lacetB * this.revers.sens : 0), 0.2 * ((this.appui || 0) / this.objet.scale.x) + pz];
  }

  // pencher de `angle` vers la cible, pour un os déjà tourné de `lacet` : part vers l'avant (x) et de côté (z)
  verser(angle, lacet) {
    const a = this.revers.ang - lacet;
    return [angle * Math.cos(a), -this.revers.sens * angle * Math.sin(a)];
  }

  // décide du revers et le fait avancer ; vrai : les pieds restent où ils sont
  viser(joueur, dt, touchable) {
    this.repit = Math.max(0, this.repit - dt);
    const o = this.objet.position;
    const k = this.objet.scale.x;
    const dx = joueur.x - o.x;
    const dz = joueur.z - o.z;
    const d = Math.hypot(dx, dz);
    const ang = Math.atan2(Math.sin(Math.atan2(dx, dz) - this.objet.rotation.y), Math.cos(Math.atan2(dx, dz) - this.objet.rotation.y));
    const pas = this.marche.pas;
    const proche = touchable && d < REVERS.portee && Math.abs(ang) < REVERS.dos && Math.abs((joueur.y ?? o.y) - o.y) < 9;
    if (!this.revers) {
      this.geste = null;
      if (!proche || this.repit > 0) return false;
      // le pied en l'air se pose pendant l'élan
      if (pas && pas.u < 0.45) return true;
      const sens = ang >= 0 ? 1 : -1;
      this.revers = { t: 0, cote: sens > 0 ? 'G' : 'D', sens, ang: Math.abs(ang), rayon: d / k, touche: false, main: null, bas: 0 };
      this.evenements.push({ type: 'arme', x: o.x, y: o.y + 10, z: o.z });
    }
    const r = this.revers;
    const avant = r.t;
    r.t += dt;
    if (r.t < REVERS.elan) {
      // il suit sa proie tant que le bras se charge, du même côté
      const a = Math.min(REVERS.dos, Math.max(-0.5, ang * r.sens));
      const l = Math.min(1, dt * 6);
      if (Math.abs(ang) < 2.6) r.ang += (a - r.ang) * l;
      r.rayon += (d / k - r.rayon) * l;
      // proie plus basse (+) ou plus haute (−) que ses pieds, sur une pente
      r.bas += (Math.max(-1, Math.min(1, (Math.min(this.pas.D.y, this.pas.G.y) - (joueur.y ?? 0)) / k)) - r.bas) * l;
    }
    const passe = (t) => avant < t && r.t >= t;
    if (passe(REVERS.elan + REVERS.tenue)) this.evenements.push({ type: 'siffle', x: o.x, y: o.y + 4, z: o.z });
    if (passe(IMPACT)) this.choc.v -= 0.5;
    if (r.t >= FIN) {
      this.revers = this.geste = null;
      this.repit = REVERS.repos;
      return false;
    }
    this.geste = poseRevers(r.t, r.ang, r.rayon, r.bas);
    return true;
  }

  // bras du revers : le poing va où le geste le veut, le coude suit ; touche le joueur sur son passage
  frapper(joueur, touchable) {
    const g = this.geste;
    const r = this.revers;
    const k = this.objet.scale.x;
    const b = this.bras[r.cote];
    // place de l'épaule, d'os en os
    _tronc2.identity();
    _epaule.copy(b.p.bassin);
    const chaine = ['bassin', 'torse', 'poitrine', `epaule_${r.cote}`];
    const rep = [b.p.bassin, b.p.torse, b.p.poitrine, b.p.epaule, b.p.bras];
    chaine.forEach((nom, i) => {
      if (this.angles[nom]) _tronc2.multiply(_q.setFromEuler(_e.set(...this.angles[nom], 'YXZ')));
      _epaule.add(_v.subVectors(rep[i + 1], rep[i]).applyQuaternion(_tronc2));
    });
    // but du poing, repère du golem (le sol est au pied : le corps accroupi l'a rapproché)
    const sol = (Math.min(this.pas.D.y, this.pas.G.y) - this.objet.position.y) / k;
    _but.set(Math.sin(g.ang) * g.rayon * r.sens, sol + g.haut, Math.cos(g.ang) * g.rayon);
    _pli.set(r.sens * 0.8, 0.5, -0.6);
    plierGenou(_epaule, _but, b.a, b.b, _genou, _pli);
    // main hors de portée : au plus près
    _dir.subVectors(_but, _genou).normalize();
    _but.copy(_genou).addScaledVector(_dir, b.b);
    _qc.setFromUnitVectors(b.bras, _v.subVectors(_genou, _epaule).normalize());
    _qt.setFromUnitVectors(b.avant, _dir);
    const meler = (nom, q) => {
      const [x, y, z] = this.angles[nom];
      this.orienter(nom, _q.setFromEuler(_e.set(x, y, z, 'YXZ')).slerp(q, g.tient));
    };
    meler(`avant_bras_${r.cote}`, _qc.clone().invert().multiply(_qt));
    meler(`bras_${r.cote}`, _tronc2.clone().invert().multiply(_qc));

    // poing dans le monde, et son trajet depuis l'image d'avant
    const main = _but.clone().multiplyScalar(k).applyAxisAngle(HAUT, this.objet.rotation.y).add(this.objet.position);
    const avant = r.main || main;
    r.main = main;
    if (!touchable || r.touche || !tranchant(r.t)) return;
    const sx = main.x - avant.x;
    const sz = main.z - avant.z;
    const u = THREE.MathUtils.clamp(((joueur.x - avant.x) * sx + (joueur.z - avant.z) * sz) / (sx * sx + sz * sz || 1), 0, 1);
    const ex = joueur.x - (avant.x + sx * u);
    const ez = joueur.z - (avant.z + sz * u);
    if (Math.hypot(ex, ez) > RAYON_POING * k + REVERS.souffle || Math.abs(joueur.y + 0.6 - main.y) > RAYON_POING * k + REVERS.souffleHaut) return;
    r.touche = true;
    // emporté dans le sens du bras, et vers l'extérieur
    const o = this.objet.position;
    const d = Math.hypot(joueur.x - o.x, joueur.z - o.z) || 1;
    const rx = (joueur.x - o.x) / d;
    const rz = (joueur.z - o.z) / d;
    const dx = rx * 0.85 + rz * r.sens * 0.7;
    const dz = rz * 0.85 - rx * r.sens * 0.7;
    const n = Math.hypot(dx, dz);
    this.evenements.push({ type: 'touche', x: joueur.x, y: joueur.y, z: joueur.z, dirX: dx / n, dirZ: dz / n });
  }

  bloquer(cote, pied) {
    if (this.libre[cote] === pied) return;
    this.libre[cote] = pied;
    removeObstacles(this.parPied[cote] || []);
    this.parPied[cote] = pied ? obstaclesGolem({ x: pied.x, z: pied.z, rot: pied.cap, hauteur: this.objet.scale.x * HAUTEUR }).slice(...(cote === 'D' ? [0, 2] : [2, 4])) : [];
    // places des obstacles données depuis le milieu du golem : ramenées à la cheville
    const [cx, , cz] = CHEVILLES[cote];
    const c = Math.cos(pied?.cap || 0);
    const s = Math.sin(pied?.cap || 0);
    for (const o of this.parPied[cote]) {
      o.x -= (cx * c + cz * s) * this.objet.scale.x;
      o.z -= (-cx * s + cz * c) * this.objet.scale.x;
    }
    addObstacles(this.parPied[cote]);
    this.obstacles = COTES.flatMap((n) => this.parPied[n] || []);
  }

  // haut du corps en marche : torse penché, épaules et bras à l'opposé des jambes, secousse à chaque choc
  balancer(pose) {
    const a = this.marche.allure;
    const f = this.foulee;
    const choc = this.choc.y;
    pose.bassin = this.bassinMarche();
    const roulis = pose.bassin[2];
    const plus = (nom, x, y = 0, z = 0) => {
      const p = (pose[nom] ||= [0, 0, 0]);
      p[0] += x;
      p[1] += y;
      p[2] += z;
    };
    plus('torse', 0.07 * a - 0.5 * choc, 0.07 * f, -0.5 * roulis);
    const g = this.geste;
    if (g) {
      const { sens, cote } = this.revers;
      const [tx, tz] = this.verser(g.penche * 0.34, g.lacetB + g.lacetT * 0.55);
      const [px, pz] = this.verser(g.penche * 0.24, g.lacetB + g.lacetT);
      plus('torse', tx, g.lacetT * 0.55 * sens, tz);
      plus('poitrine', px, g.lacetT * 0.45 * sens, pz);
      // l'autre bras part en arrière pour l'équilibre, le poing se ferme
      plus(`bras_${cote === 'G' ? 'D' : 'G'}`, 0.5 * g.penche - 0.2 * g.tient * (1 - g.penche));
      for (const d of DOIGTS) for (const n of ['1', '2']) plus(`${d}${n}_${cote}`, 0.3 * g.poing);
    }
    plus('poitrine', 0.03 * a - 0.4 * choc, 0.06 * f, -0.5 * roulis);
    for (const [c, sens] of [['D', -1], ['G', 1]]) {
      plus(`bras_${c}`, sens * 0.26 * f - 0.1 * choc, 0, sens * 0.04 * a);
      plus(`avant_bras_${c}`, -0.1 * a + sens * 0.1 * f + 0.35 * choc);
      plus(`main_${c}`, 0.3 * choc);
    }
  }

  // jambes : chaque cheville va où la marche l'a posée, le genou plie vers l'avant
  jamber() {
    const k = this.objet.scale.x;
    _inv.setFromAxisAngle(HAUT, -this.objet.rotation.y);
    for (const c of COTES) {
      const j = this.jambes[c];
      const p = this.pas[c];
      this.placeHanche(c);
      // pied : orientation du sol, bascule du talon puis de la pointe, dans les axes du golem
      const pied = _q.copy(_inv).multiply(p.q).multiply(_qc.setFromAxisAngle(_v.set(1, 0, 0), p.plat));
      _cheville.set(p.x, p.y, p.z).sub(this.objet.position).applyQuaternion(_inv).divideScalar(k);
      _cheville.add(_v.set(0, CHEVILLES[c][1], 0).applyQuaternion(pied));
      plierGenou(_hanche, _cheville, j.a, j.b, _genou);
      const cuisse = _qc.setFromUnitVectors(j.cuisse, _dir.subVectors(_genou, _hanche).normalize());
      const tibia = _qt.setFromUnitVectors(j.tibia, _dir.subVectors(_cheville, _genou).normalize());
      this.orienter(`pied_${c}`, tibia.clone().invert().multiply(pied));
      this.orienter(`tibia_${c}`, cuisse.clone().invert().multiply(tibia));
      this.orienter(`cuisse_${c}`, _bassin.clone().invert().multiply(cuisse));
    }
  }

  // la tête pèse des tonnes : elle prend son élan, plafonne et se pose sans dépasser
  regarder(x, y, z, distance, dt) {
    _v.set(x, y, z).sub(this.objet.position).applyAxisAngle(HAUT, -this.objet.rotation.y).divideScalar(this.objet.scale.x).sub(this.cou);
    const vise = viseeGolem(_v, distance);
    const r = this.regard;
    const pas = Math.min(dt, 0.1);
    for (const [axe, v] of AXES) {
      const voulue = THREE.MathUtils.clamp((vise[axe] - r[axe]) * 2, -REGARD.vitesse, REGARD.vitesse);
      r[v] += THREE.MathUtils.clamp(voulue - r[v], -REGARD.accel * pas, REGARD.accel * pas);
      r[axe] += r[v] * pas;
    }
    _q.setFromEuler(_e.set(r.tangage, r.lacet, 0, 'YXZ')).premultiply(_tronc);
    this.orienter('tete', _q);
    const { avant } = this.repos.tete;
    this.os.tete.position.copy(_v.set(0, 1, 0.5).multiplyScalar(LEVEE * Math.max(r.tangage, 0)).applyQuaternion(avant)).add(this.tetePlace);
  }
}

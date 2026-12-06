// Cheval d'essai : modèle Meshy dont le rig et les animations sont repris par
// scripts/modeles/cheval/preparer.py (poids de peau corrigés, galop redressé, pas, trot, repos et broute
// dérivés), exporté en GLB sous public/modeles/cheval.glb avec ses mesures dans cheval.gen.json.
//
// Dessiné au toonMaterial du jeu (couleurs par sommet cuites depuis la texture, courbure du monde, encre,
// brouillard), comme les PNJ ; animé par un AnimationMixer dont la vitesse de lecture suit la vitesse
// réelle (sabots sans glissement). Il erre dans un pré : repos, broute, marche au pas, trotte, galope
// parfois, suit le relief, évite l'eau et les obstacles, s'écarte d'un joueur qui arrive en courant,
// tourne la tête vers lui quand il est calme, et se laisse caresser.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { groundAt, waterDepth, blockedByObstacle } from '../../world/navigation.js';
import META from './cheval.gen.json';

// garrot du modèle : 0,95 unité → 1,38 m (le personnage mesure 1,54 m ; à 1,6 le cheval écrasait la scène)
export const ECHELLE = 1.45;
// vitesse visée (m/s) et virage maximal (rad/s) de chaque allure
export const ALLURES = {
  repos: { v: 0, virage: 0 },
  broute: { v: 0, virage: 0 },
  pas: { v: 1.35, virage: 1.3 },
  trot: { v: 3.6, virage: 1.7 },
  galop: { v: 10.5, virage: 1.0 },
};
export const CLIPS = ['repos', 'broute', 'pas', 'trot', 'galop'];
const DEMI_LONG = (META.longueur * ECHELLE) / 2 - 0.25; // centre → sabots avant (ou arrière)

// vitesse d'un clip à l'échelle du jeu, pour une lecture à 1 (m/s)
export const vitesseClip = (nom) => (META.vitesses[nom] || 0) * ECHELLE;

// vitesse de lecture qui garde les sabots collés au sol à la vitesse v
export function lecture(nom, v) {
  const vc = vitesseClip(nom);
  if (!vc) return 1;
  return Math.min(1.6, Math.max(0.35, v / vc));
}

const NAV = {
  sol: (x, z) => groundAt(x, z).y,
  eau: (x, z) => waterDepth(x, z),
  obstacle: (x, z, r) => blockedByObstacle(x, z, r),
};

const damp = (k, dt) => 1 - Math.exp(-k * dt);
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Cheval {
  constructor({ root = null, nav = NAV, rand = Math.random } = {}) {
    this.root = root;
    this.nav = nav;
    this.rand = rand;
    this.pos = new THREE.Vector3();
    this.cap = 0; // 0 : vers +Z
    this.v = 0;
    this.tangage = 0;
    this.etat = 'repos';
    this.allure = 'repos';
    this.minuteur = 2;
    this.cible = null;
    this.pre = { x: 0, z: 0, r: 16 };
    this.regard = 0;
    this.regardVoulu = 0;
    this.charge = false;
    this.objet = null;
    this.mixer = null;
    this.actions = {};
    this.clip = null;
    // ancre de l'invite « Caresser » et point d'approche (objets suivis par Interactions)
    this.ancre = new THREE.Vector3();
    this.approche = { x: 0, z: 0 };
  }

  // ------------------------------------------------------------------------------------------------
  // Terrain
  // ------------------------------------------------------------------------------------------------
  libre(x, z) {
    const n = this.nav;
    if (n.eau(x, z) > 0.12) return false;
    if (n.sol(x, z) < 0.3) return false; // plage mouillée, mer
    return !n.obstacle(x, z, 0.7);
  }

  // un pré : centre libre dont presque tout le disque de rayon r l'est aussi
  static prePres(x0, z0, { nav = NAV, r = 12 } = {}) {
    const c = new Cheval({ nav });
    let best = null;
    for (const d of [8, 12, 16, 20, 26, 32, 40]) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const x = x0 + Math.sin(a) * d;
        const z = z0 + Math.cos(a) * d;
        if (!c.libre(x, z)) continue;
        let ok = 0;
        let n = 0;
        for (let i = 1; i <= 2; i++) {
          for (let j = 0; j < 8; j++) {
            const b = (j / 8) * Math.PI * 2;
            n++;
            if (c.libre(x + Math.sin(b) * r * i * 0.5, z + Math.cos(b) * r * i * 0.5)) ok++;
          }
        }
        if (!best || ok > best.ok) best = { x, z, r, ok };
        if (ok === n) return best;
      }
    }
    return best;
  }

  placer(x, z, cap = 0) {
    this.pos.set(x, this.nav.sol(x, z), z);
    this.cap = cap;
    this.pre.x = x;
    this.pre.z = z;
    this.v = 0;
    this.decider('repos');
    this.poser(0);
  }

  // ------------------------------------------------------------------------------------------------
  // Décisions
  // ------------------------------------------------------------------------------------------------
  pointDuPre(dMin) {
    const { x, z, r } = this.pre;
    for (let i = 0; i < 24; i++) {
      const a = this.rand() * Math.PI * 2;
      const d = Math.sqrt(this.rand()) * r;
      const px = x + Math.sin(a) * d;
      const pz = z + Math.cos(a) * d;
      if (Math.hypot(px - this.pos.x, pz - this.pos.z) < dMin) continue;
      if (this.libre(px, pz)) return { x: px, z: pz };
    }
    return { x, z };
  }

  decider(force = null) {
    const r = this.rand();
    const etat = force ?? (r < 0.22 ? 'repos' : r < 0.47 ? 'broute' : 'aller');
    this.etat = etat;
    this.cible = null;
    if (etat === 'repos') {
      this.allure = 'repos';
      this.minuteur = 3 + this.rand() * 5;
    } else if (etat === 'broute') {
      this.allure = 'broute';
      this.minuteur = 6 + this.rand() * 8;
    } else {
      const q = this.rand();
      this.allure = q < 0.7 ? 'pas' : q < 0.9 ? 'trot' : 'galop';
      this.cible = this.pointDuPre(this.allure === 'galop' ? this.pre.r * 0.8 : this.allure === 'trot' ? 6 : 3);
      this.minuteur = 30;
    }
  }

  // un joueur qui arrive en courant fait détaler le cheval à l'opposé
  fuir(joueur) {
    const dx = this.pos.x - joueur.pos.x;
    const dz = this.pos.z - joueur.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const loin = 7 + this.rand() * 5;
    let cx = this.pos.x + (dx / d) * loin;
    let cz = this.pos.z + (dz / d) * loin;
    if (!this.libre(cx, cz)) ({ x: cx, z: cz } = this.pointDuPre(6));
    this.etat = 'fuite';
    this.allure = d < 2.2 ? 'galop' : 'trot';
    this.cible = { x: cx, z: cz };
    this.minuteur = 5;
  }

  caresser(joueur) {
    this.decider('repos');
    this.minuteur = 6;
    if (joueur) this.regardVoulu = this.angleVers(joueur.pos.x, joueur.pos.z);
  }

  angleVers(x, z) {
    return angle(Math.atan2(x - this.pos.x, z - this.pos.z) - this.cap);
  }

  // ------------------------------------------------------------------------------------------------
  // Mise à jour
  // ------------------------------------------------------------------------------------------------
  update(dt, joueur = null) {
    if (dt <= 0) return;
    const dJ = joueur ? Math.hypot(joueur.pos.x - this.pos.x, joueur.pos.z - this.pos.z) : Infinity;
    if (joueur && dJ > 220) {
      // trop loin : ni pensée ni dessin
      if (this.objet) this.objet.visible = false;
      return;
    }
    // réactions au joueur
    if (joueur && this.etat !== 'fuite' && dJ < 4 && (joueur.actualSpeed || 0) > 5.5) this.fuir(joueur);
    const calme = this.etat === 'repos' || this.etat === 'broute';
    this.regardVoulu = joueur && dJ < 7 && calme ? this.angleVers(joueur.pos.x, joueur.pos.z) : 0;
    if (this.etat === 'broute' && joueur && dJ < 3.5) this.decider('repos');

    this.minuteur -= dt;
    const A = ALLURES[this.allure];
    let vVoulue = A.v;
    if (this.cible) {
      const dx = this.cible.x - this.pos.x;
      const dz = this.cible.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      const ecart = angle(Math.atan2(dx, dz) - this.cap);
      const tourne = Math.max(-A.virage * dt, Math.min(A.virage * dt, ecart));
      this.cap = angle(this.cap + tourne);
      // ralentit dans les virages serrés et à l'arrivée
      vVoulue *= Math.max(0.25, Math.cos(Math.min(Math.abs(ecart), Math.PI / 2)));
      const freinage = Math.max(1.5, (this.v * this.v) / 6);
      if (d < freinage) vVoulue = Math.min(vVoulue, Math.max(0.6, d * 0.8));
      if (d < 1.2) {
        this.v = Math.min(this.v, 1);
        this.decider(this.rand() < 0.5 ? 'repos' : 'broute');
        vVoulue = 0;
      }
    } else vVoulue = 0;
    if (this.minuteur <= 0) this.decider();

    const acc = vVoulue > this.v ? (this.allure === 'galop' ? 1.2 : 2.2) : 3;
    this.v += (vVoulue - this.v) * damp(acc, dt);
    if (this.v < 0.02 && vVoulue === 0) this.v = 0;

    if (this.v > 0) {
      const sx = Math.sin(this.cap);
      const sz = Math.cos(this.cap);
      const nx = this.pos.x + sx * this.v * dt;
      const nz = this.pos.z + sz * this.v * dt;
      if (this.libre(nx + sx * DEMI_LONG, nz + sz * DEMI_LONG) && this.libre(nx, nz)) {
        this.pos.x = nx;
        this.pos.z = nz;
      } else {
        // eau, mer ou obstacle devant : s'arrête et repart ailleurs
        this.v = 0;
        this.cible = this.pointDuPre(3);
        if (this.etat === 'fuite') this.etat = 'aller';
      }
    }
    this.poser(dt);
    this.animer(dt);
  }

  // hauteur et tangage d'après le sol sous les sabots avant et arrière
  poser(dt) {
    const sx = Math.sin(this.cap) * DEMI_LONG;
    const sz = Math.cos(this.cap) * DEMI_LONG;
    const yf = this.nav.sol(this.pos.x + sx, this.pos.z + sz);
    const yb = this.nav.sol(this.pos.x - sx, this.pos.z - sz);
    const yc = this.nav.sol(this.pos.x, this.pos.z);
    const y = (yc + (yf + yb) / 2) / 2;
    const t = Math.atan2(yf - yb, DEMI_LONG * 2);
    const k = dt > 0 ? damp(10, dt) : 1;
    this.pos.y += (y - this.pos.y) * k;
    this.tangage += (t - this.tangage) * k;
    this.ancre.set(this.pos.x, this.pos.y + 0.9, this.pos.z);
    this.approche.x = this.pos.x;
    this.approche.z = this.pos.z;
  }

  // ------------------------------------------------------------------------------------------------
  // Modèle
  // ------------------------------------------------------------------------------------------------
  async charger(url = `${import.meta.env.BASE_URL}modeles/cheval.glb`) {
    const gltf = await new GLTFLoader().loadAsync(url);
    this.installer(gltf);
    return this;
  }

  installer(gltf) {
    const objet = new THREE.Group();
    objet.name = 'cheval';
    objet.rotation.order = 'YXZ';
    const modele = gltf.scene;
    modele.scale.setScalar(ECHELLE);
    objet.add(modele);
    const mat = toonMaterial({ vertexColors: true, outline: 0.5, rim: 1.25, pigment: 0.35, character: true });
    modele.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      // COLOR_0 du glTF est en RVBA : le toonMaterial lit une couleur RVB
      const c = o.geometry.getAttribute('color');
      if (c && c.itemSize === 4) {
        const rgb = new Float32Array(c.count * 3);
        for (let i = 0; i < c.count; i++) {
          rgb[i * 3] = c.getX(i);
          rgb[i * 3 + 1] = c.getY(i);
          rgb[i * 3 + 2] = c.getZ(i);
        }
        o.geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      }
      o.material = mat;
      o.frustumCulled = false;
      o.layers.enable(LAYER_SHADOW);
      this.maillage = o;
    });
    this.os = {};
    modele.traverse((o) => {
      if (o.isBone) this.os[o.name] = o;
    });
    this.mixer = new THREE.AnimationMixer(modele);
    for (const clip of gltf.animations) this.actions[clip.name] = this.mixer.clipAction(clip);
    this.objet = objet;
    if (this.root) this.root.add(objet);
    this.charge = true;
    this.clip = null;
    this.animer(0);
    return objet;
  }

  animer(dt) {
    if (!this.objet) return;
    this.objet.visible = true;
    this.objet.position.copy(this.pos);
    this.objet.rotation.set(-this.tangage, this.cap, 0);
    // clip : l'allure en mouvement, repos à l'arrêt (sauf broute)
    let nom = this.allure;
    if (nom !== 'broute' && this.v < 0.25) nom = 'repos';
    else if (nom === 'repos' && this.v >= 0.25) nom = 'pas';
    if (nom !== this.clip) {
      const suivante = this.actions[nom];
      const fondu = nom === 'broute' || this.clip === 'broute' ? 0.9 : 0.35;
      if (suivante) {
        suivante.reset().setEffectiveWeight(1).fadeIn(this.clip ? fondu : 0).play();
        if (this.clip && this.actions[this.clip]) this.actions[this.clip].fadeOut(fondu);
      }
      this.clip = nom;
    }
    const a = this.actions[nom];
    if (a) a.timeScale = nom === 'pas' || nom === 'trot' || nom === 'galop' ? lecture(nom, this.v) : 1;
    this.mixer.update(dt);
    this.tournerTete(dt);
  }

  // la tête et le haut du cou se tournent vers le joueur (après le mixer, autour de la verticale)
  tournerTete(dt) {
    const v = Math.max(-0.9, Math.min(0.9, this.regardVoulu));
    this.regard += (v - this.regard) * (dt > 0 ? damp(3, dt) : 1);
    if (Math.abs(this.regard) < 1e-3) return;
    this.objet.updateMatrixWorld(true);
    for (const [nom, part] of [['neck2', 0.25], ['neck_05', 0.35], ['head', 0.4]]) {
      const b = this.os[nom];
      if (!b || !b.parent) continue;
      const qp = b.parent.getWorldQuaternion(_q).invert();
      const axe = _axe.set(0, 1, 0).applyQuaternion(qp).normalize();
      b.quaternion.premultiply(_r.setFromAxisAngle(axe, this.regard * part));
      b.updateMatrixWorld(true);
    }
  }
}

const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _axe = new THREE.Vector3();

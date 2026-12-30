// Verrouillage de l'ennemi : dès que le combat commence, le personnage et la caméra se calent sur lui, sans bouton. En garde, en esquive
// et en frappant, le personnage lui fait face (motor.js, I.vise) et la caméra reste derrière lui, l'ennemi au milieu de l'image
// (CameraRig, duel.ferme). S'il s'enfuit en lui tournant le dos, tout se relâche : on voit où l'on court. Un point clair marque la prise.
import * as THREE from 'three';
import { ORIGIN } from '../core/globals.js';
import { h } from '../ui/dom.js';

const PREND = 13; // m
const LACHE = 17;
const COUP = 6; // m : les coups partent vers lui
const PORTEE = 7.5; // m : au-delà, son coup ne le concerne pas encore
const RESTE = 1.4; // s : la prise reste ferme après le dernier geste de combat
const FUITE = 3.6; // m/s en s'éloignant
const GESTES = new Set(['GUARD', 'SLASH', 'LEAP', 'SLAM', 'DODGE', 'FLIP', 'PASSE', 'APPUI', 'EXPLOIT']);

export class Verrou {
  constructor() {
    this.pris = false;
    this.ferme = 0; // 0 à 1 : à quel point la caméra tient l'ennemi
    this.cap = 0;
    this.d = Infinity;
    this.geste = 9; // s depuis le dernier geste de combat
    this.fuit = 0;
    this.v = new THREE.Vector3();
    this.menace = 0; // le coup qui arrive : 1 large, 2 tombant (buffle/gestes.js, menaceDe)
    this.proie = { x: 0, z: 0, cap: 0, d: Infinity, libre: false, pont: null, hache: null };
    this.p = [0, 0, 0];
  }

  // P : le joueur { pos, vel, loco } ; b : l'ennemi { x, z, enCombat } ; permis : à pied, rien d'ouvert
  update(P, b, dt, permis = true) {
    this.d = b ? Math.hypot(b.x - P.pos.x, b.z - P.pos.z) : Infinity;
    this.pris = !!permis && !!b?.enCombat && this.d < (this.pris ? LACHE : PREND);
    const combat = GESTES.has(P.loco.state);
    this.geste = combat ? 0 : this.geste + dt;
    let but = 0;
    if (this.pris) {
      const n = this.d || 1;
      this.cap = Math.atan2(b.x - P.pos.x, b.z - P.pos.z);
      const q = this.proie;
      q.x = b.x;
      q.z = b.z;
      q.cap = b.cap;
      q.d = this.d;
      q.libre = b.ouvert !== false; // il ne charge pas, il n'est pas en l'air
      const eloigne = -(P.vel.x * (b.x - P.pos.x) + P.vel.z * (b.z - P.pos.z)) / n;
      this.fuit = !combat && eloigne > FUITE ? this.fuit + dt : 0;
      but = this.fuit > 0.25 ? 0 : this.geste < RESTE ? 1 : 0.45;
    } else this.fuit = 0;
    this.ferme += (but - this.ferme) * (1 - Math.exp(-(but > this.ferme ? 7 : 3) * dt));
    return this;
  }

  // la caméra ne doit pas ramener l'image sur lui
  get lache() {
    return this.fuit > 0.25;
  }

  // ce qu'en sait le moteur du personnage
  dire(I) {
    I.vise = this.pris ? this.cap : undefined;
    I.viseCoup = this.pris && this.d < COUP;
    I.proie = this.pris ? this.proie : null;
    I.menace = this.pris && this.d < PORTEE ? this.menace : 0;
  }

  // le point clair posé sur son poitrail ; après la caméra de l'image
  marquer(b, camera, parent) {
    const oui = this.pris && !this.cache && this.ferme > 0.6 && !!b.objet?.visible;
    if (!this.el) {
      if (!oui) return;
      parent.append((this.el = h('div', { class: 'verrou', 'aria-hidden': 'true' })));
    }
    if (oui) {
      b.poitrail(this.p);
      const v = this.v.set(this.p[0] - ORIGIN.x, this.p[1] - ORIGIN.y, this.p[2] - ORIGIN.z).project(camera);
      if (v.z < 1) this.el.style.transform = `translate(${((v.x * 0.5 + 0.5) * window.innerWidth).toFixed(1)}px, ${((0.5 - v.y * 0.5) * window.innerHeight).toFixed(1)}px)`;
    }
    // sa hache est à prendre : le point grandit et passe à l'or, c'est maintenant (△)
    const appel = oui && !!(this.proie.pont || this.proie.hache);
    if (appel !== this.appel) {
      this.el.classList.toggle('appel', (this.appel = appel));
      if (appel) this.el.dataset.touche = this.touche; // la touche des techniques, à la manette ou au clavier
    }
    if (oui !== this.vu) this.el.classList.toggle('on', (this.vu = oui));
  }
}

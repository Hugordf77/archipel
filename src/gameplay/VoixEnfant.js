// L'enfant parle tout haut face au golem : quand il l'aperçoit, quand il hésite, pendant le combat. Les textes et leur
// choix sont dans repliques.js ; ici, les bons moments, la voix (AudioEngine.parler), la bouche et le sous-titre.
// Les moments viennent des événements du golem (Game les transmet) et de ce qu'on voit de lui à chaque image.
import * as THREE from 'three';
import { ORIGIN } from '../core/globals.js';
import { ChoixRepliques } from './repliques.js';
import VOIX from './voixEnfant.json';

export const MOMENTS = {
  charge: 130, // m du golem : on prépare les voix
  voit: 42, // m : il le découvre, s'il est dans l'image…
  regarde: 1.5, // …depuis s
  hesite: 24, // m : il hésite s'il reste là…
  hesiteApres: 7, // …s, sans coup ni réplique
  esquive: 0.75, // s après le sifflement du bras : s'il n'a rien reçu, il l'a évité
  esquiveLoin: 22, // m : plus loin, il n'a rien esquivé
  releve: 0.35, // s au sol avant de se plaindre
  lame: 0.35, // m autour du pied du golem : l'épée l'a heurté
};
const M = MOMENTS;
const AU_SOL = new Set(['FALLEN', 'GETUP']);
// s de lecture d'un sous-titre, même quand la voix est plus courte
export const lecture = (texte, duree) => Math.max(duree + 0.6, 1.1 + texte.length * 0.045);

export class VoixEnfant {
  constructor(game, { hasard = Math.random } = {}) {
    this.game = game;
    this.choix = new ChoixRepliques(Object.fromEntries(Object.entries(VOIX).map(([id, v]) => [id, v.duree])), { hasard });
    this.t = 0;
    this.finTexte = 0;
    this.pres = 0; // s passées près du golem, au calme
    this.regarde = 0; // s à le voir
    this.voulu = null; // réplique à placer dès que possible : { evenement, fin }
    this.coup = null; // revers en cours : s depuis le sifflement
    this.plainte = false; // touché : il le dira une fois au sol
    this.sol = 0;
    this.decouvert = false;
  }

  // à dire dès qu'il peut (après un cri, après un silence), ou jamais si l'occasion est passée ; evenement : clé de TABLE
  dire(evenement, pendant = 1.5) {
    this.voulu = this.tenter(evenement) ? null : { evenement, fin: this.t + pendant };
  }

  // dit quelque chose sur cet événement, si c'est le moment ; rend la réplique ou null
  tenter(evenement) {
    const g = this.game;
    if (g.audio?.ready && g.audio.voixEnCours) return null; // il crie (épée)
    const r = this.choix.demander(evenement, this.t);
    if (!r) return null;
    this.pres = 0;
    this.voulu = null;
    this.placer(true);
    g.audio?.parler?.(r.ligne.id);
    g.ui?.sousTitre?.montrer(r.ligne);
    this.finTexte = this.t + lecture(r.ligne.fr, r.duree);
    return r;
  }

  // la voix sort de sa bouche : place et sens, vus de la caméra
  placer(net = false) {
    const { audio, camera, character, rig } = this.game;
    if (!audio?.placerVoix || !camera || !character?.visage) return;
    const p = (this._p ??= new THREE.Vector3());
    const s = (this._s ??= new THREE.Vector3());
    character.visage.placeBouche(p, s);
    camera.updateMatrixWorld();
    p.applyMatrix4(camera.matrixWorldInverse);
    s.transformDirection(camera.matrixWorldInverse);
    audio.placerVoix({ x: p.x, y: p.y, z: p.z, dx: s.x, dy: s.y, dz: s.z }, !!rig?.salle, net);
  }

  taire() {
    this.choix.couper(this.t);
    this.voulu = null;
    this.game.audio?.taire?.();
    this.game.character?.visage?.parler(null);
    this.finTexte = 0;
    this.game.ui?.sousTitre?.cacher();
  }

  // événement du golem (Golem.evenements) ; recu : le coup a porté
  golem(e, recu = false) {
    if (e.type === 'arme') this.dire('arme', 0.5);
    else if (e.type === 'siffle') this.coup = 0;
    else if (e.type === 'touche' && recu) {
      // le cri du choc prend la place des mots
      this.taire();
      this.coup = null;
      this.plainte = true;
      this.sol = 0;
    }
  }

  // le golem est-il dans l'image ?
  vu(o) {
    const c = this.game.camera;
    const m = c?.matrixWorld?.elements;
    if (!m) return true;
    const dx = o.x - ORIGIN.x - m[12];
    const dz = o.z - ORIGIN.z - m[14];
    return (-dx * m[8] - dz * m[10]) / (Math.hypot(dx, dz) * Math.hypot(m[8], m[10]) || 1) > 0.8;
  }

  // la lame passe-t-elle dans un pied du golem ?
  heurte(golem) {
    const c = this.game.combat;
    const p = c?.active && c.avant?.ok ? c.avant.pointe : null;
    return !!p && golem.obstacles.some((o) => Math.hypot(p[0] - o.x, p[2] - o.z) < o.r + M.lame) && p[1] < golem.objet.position.y + 4;
  }

  update(dt) {
    const g = this.game;
    const golem = g.golem;
    this.t += dt;
    const r = this.choix.a(this.t);
    const visage = g.character?.visage;
    if (g.audio?.parole) this.placer(); // il bouge et la caméra aussi
    if (r) visage?.parler(Number(VOIX[r.ligne.id]?.bouche[Math.floor((this.t - r.debut) * 20)] || 0) / 9, r.ligne.humeur);
    else visage?.parler(null);
    if (this.finTexte && this.t >= this.finTexte) {
      this.finTexte = 0;
      g.ui?.sousTitre?.cacher();
    }

    if (!golem?.charge || !g.vie?.active || g.vie.ko) {
      this.pres = this.regarde = 0;
      this.coup = this.voulu = null;
      this.plainte = false;
      if (r && !g.vie?.active) this.taire();
      return;
    }
    const P = g.player;
    const o = golem.objet.position;
    const d = Math.hypot(P.pos.x - o.x, P.pos.z - o.z);
    if (d < M.charge) g.audio?.chargerVoix?.(Object.keys(VOIX));

    if (this.voulu && (this.t > this.voulu.fin || this.tenter(this.voulu.evenement))) this.voulu = null;

    if (this.plainte) {
      if (AU_SOL.has(P.loco.state)) this.sol += dt;
      else if (this.sol > 0) this.plainte = false; // déjà debout : trop tard
      if (this.plainte && this.sol > M.releve && this.tenter('touche')) this.plainte = false;
      return;
    }
    if (this.coup !== null) {
      this.coup += dt;
      if (this.coup > M.esquive) {
        this.coup = null;
        if (d < M.esquiveLoin) this.dire('esquive');
      }
      return;
    }
    if (golem.revers) {
      this.pres = 0;
      return;
    }
    if (g.ui?.panelOpen) return;
    if (this.heurte(golem)) {
      this.dire('pierre');
      return;
    }
    this.regarde = d < M.voit && this.vu(o) ? this.regarde + dt : 0;
    if (this.regarde > M.regarde && this.tenter('decouverte')) this.decouvert = true;
    this.pres = this.decouvert && d < M.hesite && !r ? this.pres + dt : 0;
    if (this.pres > M.hesiteApres) this.tenter('hesitation');
  }
}

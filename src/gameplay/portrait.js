// Gros plan au ralenti : quand le duel dure et qu'un coup puissant s'arme, la caméra saute devant le visage du joueur et sa lame, le temps se
// retient, la lame traverse l'image, puis le plan se rouvre juste avant le choc. Rare, et jamais quand l'ennemi va frapper : une image
// volée ne doit rien coûter. « Caméra stable » le coupe.
import * as THREE from 'three';
import { ORIGIN } from '../core/globals.js';
import { coupN, poidsDe } from '../entities/locomotion/motor.js';
import { B } from '../models/personnage/index.js';

export const PORTRAIT = {
  attente: 12, // s de duel avant le premier
  repos: 15, // s entre deux
  coups: 5, // coups portés entre deux
  duree: 0.85, // s vraies, à l'écran
  portee: 2.9, // m : au-delà, le coup ne toucherait pas
  marge: 0.4, // s avant le prochain coup de l'ennemi
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// temps de jeu (s) qui reste avant de rouvrir le plan, si ce geste est un coup puissant encore à l'élan ; 0 sinon
export function elanPuissant(m) {
  const T = m.T;
  if (m.state === 'SLASH' && poidsDe(m.coup) >= 4) {
    const C = coupN(T, m.coup);
    const fin = C.elan + C.frappe * 0.3;
    return m.t < C.elan * 0.5 ? fin - m.t : 0;
  }
  // la lame levée, au sommet d'un saut
  if (m.state === 'LEAP' && m.leapOn && m.vy <= 0.5 && m.tti < 0.45 && m.tti > T.sautFrappe + 0.06) return m.tti - T.sautFrappe * 0.7;
  return 0;
}
// l'ennemi laisse-t-il ce temps-là ? g : son geste
export const laisse = (g, marge = PORTRAIT.marge) => !g || !g.actif || g.t > g.actif[1] || g.actif[0] - g.t > marge;

const _t = new THREE.Vector3();
const _b = new THREE.Vector3();
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();

export class Portrait {
  constructor(game) {
    this.game = game;
    this.duel = 0; // s de ce duel
    this.depuis = 99; // s depuis le dernier
    this.portes = 0; // coups portés depuis le dernier
    this.actif = false;
    this.reste = 0; // s de jeu
    this.k = 1; // vitesse du monde
    this.ecran = 0; // s vraies depuis le début du plan
    this.sort = 0; // s vraies : le temps reprend sa vitesse
  }

  // un coup a porté (gameplay/Combat.js)
  porte() {
    this.portes++;
  }

  rythme(brut) {
    if (this.actif) {
      this.ecran += brut;
      return this.k;
    }
    if (this.sort <= 0) return 1;
    this.sort -= brut;
    return 1 - (1 - this.k) * clamp(this.sort / 0.16, 0, 1) * 0.6;
  }

  update(dt) {
    const g = this.game;
    const m = g.player.motor;
    const b = g.buffle;
    const duel = !!b?.enCombat && !!g.verrou?.pris;
    this.duel = duel ? this.duel + dt : b?.enCombat ? this.duel : 0;
    this.depuis += dt;
    if (this.actif) {
      if (!m.gel) this.reste -= dt;
      // coupé net s'il est touché, s'il change de geste, ou si un panneau s'ouvre
      if (this.reste <= 0 || m.coupId !== this.geste || !duel || g.ui?.panelOpen || this.ecran > 1.6) this.fin();
      return;
    }
    if (!duel || this.duel < PORTRAIT.attente || this.depuis < PORTRAIT.repos || this.portes < PORTRAIT.coups) return;
    if (!g.locoFx?.shakeOn || g.ui?.panelOpen || g.verrou.d > PORTRAIT.portee || b.cerveau.etat === 'mort') return;
    const t = elanPuissant(m);
    if (t && laisse(b.cerveau.geste) && !b.tirs?.actifs && !b.vol?.vif) this.debut(t, m);
  }

  debut(t, m) {
    const g = this.game;
    this.actif = true;
    this.reste = t;
    this.k = clamp(t / PORTRAIT.duree, 0.14, 0.4);
    this.geste = m.coupId;
    this.depuis = this.ecran = this.portes = 0;
    this.cote = 0;
    g.verrou.cache = true;
    g.audio?.suspens?.(PORTRAIT.duree);
    g.pad?.rumble?.(0.1, 0.3, PORTRAIT.duree * 1000);
  }

  fin() {
    this.actif = false;
    this.sort = 0.16;
    this.game.verrou.cache = false;
  }

  // après la caméra de l'image : la remplace, le temps du plan
  cadrer(camera) {
    if (this.game.moments?.cadrer(camera) || !this.actif) return;
    const g = this.game;
    const c = g.character;
    const tete = c.bones[B.HEAD];
    tete.updateWorldMatrix(true, false);
    _t.setFromMatrixPosition(tete.matrixWorld);
    _t.y += 0.12;
    const cap = g.player.facing;
    const lame = c.epee.segment(_b, _p);
    if (lame) for (const v of [_b, _p]) v.set(v.x - ORIGIN.x, v.y - ORIGIN.y, v.z - ORIGIN.z);
    if (!this.cote) {
      // du côté où la lame est armée ; et jamais dans le corps de l'ennemi : plus de côté s'il est tout près
      const lat = lame ? (_p.x - _t.x) * Math.cos(cap) - (_p.z - _t.z) * Math.sin(cap) : 1;
      this.cote = lat < 0 ? -1 : 1;
      const e = g.buffle;
      this.angle = [0.6, 0.85, 1.1, 1.35].find((a) => {
        const q = cap + this.cote * a;
        return Math.hypot(_t.x + Math.sin(q) * 1.1 - (e.x - ORIGIN.x), _t.z + Math.cos(q) * 1.1 - (e.z - ORIGIN.z)) > 1.15;
      }) ?? 1.5;
    }
    const u = clamp(this.ecran / PORTRAIT.duree, 0, 1);
    const a = cap + this.cote * (this.angle + 0.1 * u);
    const d = 1.16 - 0.2 * u; // elle avance sur lui
    // le regard tient le visage, et glisse un peu vers la lame
    _v.copy(_t);
    if (lame) {
      _p.lerp(_b, 0.45).sub(_t).multiplyScalar(0.3).clampLength(0, 0.17);
      _v.add(_p);
    }
    camera.position.set(_t.x + Math.sin(a) * d, _t.y - 0.1 + 0.06 * u, _t.z + Math.cos(a) * d);
    camera.up.set(0, 1, 0);
    camera.lookAt(_v);
    camera.rotation.z += this.cote * 0.07;
    camera.fov = 38 - 5 * u;
    camera.near = 0.1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}

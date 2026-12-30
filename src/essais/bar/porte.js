// La vieille porte du bar (24/12/2026, demande de l'utilisateur : « une veille porte en bois et en peut l'enfoncer et tout le monde nous
// regarde »). Deux coups de pied (E, ou le bouton d'action de la manette) ou une charge en courant. Au premier coup elle tremble et les têtes
// se tournent ; au second elle saute : éclats de bois, poussière dans le soleil, ralenti, et le bar se tait (Vie.enfoncee).
// Le modèle vient de Blender (porte, porte_cadre dans objets.py) ; sans lui, un simple panneau blanc.
import * as THREE from 'three';
import { LAYER_SHADOW, U } from '../../core/globals.js';
import { CURVE, NOISE, STYLE } from '../../render/shaders/chunks.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { B } from '../../models/personnage/commun.js';
import { ouvrir, POUSSIERE } from './jour.js';
import { COTES, SOL } from './plan.js';

const P = COTES.portes.entree;
const L = 1.55; // m : largeur du vantail (objets.py, PORTE_L)
const H = 2.31;
const Z = COTES.salle.z1 + 0.11; // plan du vantail, dans l'épaisseur du mur
const X = P.a - L / 2; // charnières
export const GRAND = 1.9; // rad : ouverte en grand, contre la joue du tambour
const COUP = { arme: 0.27, choc: 0.34, tient: 0.5, fin: 0.86, recul: 0.66 }; // s ; recul : m entre le joueur et la porte
const CHARGE = 3.6; // m/s : plus vite, il l'enfonce d'un coup d'épaule
const PORTEE = 2.4; // m : d'où l'on peut frapper
const { clamp, smoothstep } = THREE.MathUtils;
const hasard = (a, b) => a + Math.random() * (b - a);

export const volumePorte = () => ({ piece: 'porte', x0: P.a - P.l / 2, x1: P.a + P.l / 2, y0: SOL, y1: SOL + P.h, z0: Z - 0.05, z1: Z + 0.05 });
// le vantail ouvert, en quatre petites boîtes ; loin sous terre tant qu'il est fermé
export const volumesVantail = () => [0, 1, 2, 3].map(() => ({ piece: 'porte', x0: 0, x1: 0.1, y0: -60, y1: -59, z0: 0, z1: 0.1, fin: true }));

export class Porte {
  // ferme, vantail : les volumes ci-dessus, déjà donnés à la bâtisse
  constructor({ scene, ferme, vantail }) {
    Object.assign(this, { scene, ferme, vantail });
    this.pivot = new THREE.Group();
    this.pivot.position.set(X, SOL, Z);
    this.corps = new THREE.Mesh(new THREE.BoxGeometry(L, H, 0.05).translate(L / 2, H / 2, 0), toonMaterial({ color: 0xffffff, rough: 1, rim: 0, pigment: 0 }));
    this.corps.name = 'porte';
    this.corps.layers.enable(LAYER_SHADOW);
    this.pivot.add(this.corps);
    this.eclats = new Eclats(scene);
    this.nuage = new Nuage(scene);
    scene.add(this.pivot);
    this.temps = 1; // ralenti du choc
    this.refermer();
  }

  // { porte: { geo, mat }, porte_cadre: … } (objets.js)
  habiller({ porte, porte_cadre: cadre }) {
    this.corps.geometry.dispose();
    this.corps.geometry = porte.geo;
    this.corps.material = porte.mat;
    porte.mat.uniforms?.uColor?.value.set(0.80, 0.75, 0.78); // bois grisé par la pluie : il se détache du mur
    const m = new THREE.Mesh(cadre.geo, cadre.mat);
    m.name = 'porte-cadre';
    m.position.copy(this.pivot.position).y -= 0.013; // le linteau recouvre le haut du vantail
    m.layers.enable(LAYER_SHADOW);
    this.scene.add(m);
  }

  refermer() {
    this.coups = 0;
    this.angle = this.vitesse = this.penche = 0;
    this.enfoncee = this.claquee = false;
    this.geste = null;
    this.epaule = 0;
    this.lent = 0;
    this.temps = 1;
    POUSSIERE.value = 0;
    Object.assign(this.ferme, volumePorte());
    for (const v of this.vantail) [v.y0, v.y1] = [-60, -59];
    this.eclats.vider();
    this.nuage.vider();
    this.poser();
  }

  poser() {
    this.pivot.rotation.set(0, this.angle, -this.penche, 'YXZ');
    ouvrir('entree', this.enfoncee ? clamp((this.angle - 0.05) / 1.25, 0, 1) : 0);
  }

  // le joueur peut-il frapper ? (devant la porte, côté rue)
  aPortee(pos) {
    return !this.enfoncee && !this.geste && Math.abs(pos.x - P.a) < 1.15 && pos.z > Z && pos.z - Z < PORTEE;
  }

  frapper(joueur) {
    if (!this.aPortee(joueur.pos)) return false;
    this.geste = { t: 0, de: joueur.pos.clone(), choc: false };
    joueur.playAction('porte', COUP.fin);
    joueur.faceTowards(joueur.pos.x, joueur.pos.z - 1);
    return true;
  }

  choc(force, monde) {
    this.coups += force;
    const cede = this.coups >= 2;
    const s = new THREE.Vector3(X + L - 0.12, SOL + 1.06, Z); // la serrure
    monde.rig?.shake(cede ? 0.16 : 0.07);
    this.arret = 0.07; // l'image se fige un instant à l'impact
    if (!cede) {
      this.vitesse = 1.5;
      this.eclats.lancer(12, s, { dehors: 1 });
      this.poussiere(9, 0.4);
      monde.vie?.ebranlee();
      monde.discussion?.voir?.(2.2);
      return;
    }
    this.enfoncee = true;
    this.vitesse = 11;
    this.lent = 0.55;
    POUSSIERE.value = 2.4;
    this.ferme.y0 = this.ferme.y1 = -60;
    this.eclats.lancer(46, s, { dehors: -1 });
    this.eclats.lancer(16, new THREE.Vector3(X + 0.05, SOL + 1.98, Z), { dehors: -1 });
    this.poussiere(34, 1);
    monde.vie?.enfoncee();
    monde.discussion?.voir?.(6);
  }

  // n bouffées ; k : force
  poussiere(n, k) {
    for (let i = 0; i < n; i++) {
      const haut = i % 3 === 0 ? H * Math.random() : 0.15 + 0.2 * Math.random();
      this.nuage.souffler(X + Math.random() * L, SOL + haut, Z + hasard(-0.2, 0.15), { vx: hasard(-0.7, 0.7) * k, vy: hasard(0.05, 0.4), vz: hasard(-2.2, 0.9) * k, taille: hasard(0.25, 0.55), croit: hasard(0.5, 1.1) * k, vie: hasard(1.6, 3.6) * (0.5 + 0.5 * k) });
    }
  }

  // avant Player.update ; dt déjà ralenti
  avant(dt, joueur, monde) {
    const { pos } = joueur;
    const g = this.geste;
    if (g) {
      g.t += dt;
      // il se cale devant la porte pendant l'élan
      const k = smoothstep(g.t, 0, COUP.arme);
      pos.x = g.de.x + (clamp(g.de.x, P.a - 0.35, P.a + 0.45) - g.de.x) * k;
      pos.z = g.de.z + (Z + COUP.recul - g.de.z) * k;
      pos.y = Math.max(pos.y, g.t > 0.1 && pos.z < COTES.salle.z1 + COTES.mur + 1.05 ? SOL : pos.y);
      if (!g.choc && g.t >= COUP.choc) {
        g.choc = true;
        this.choc(1, monde);
      }
      if (g.t >= COUP.fin) this.geste = null;
    } else if (!this.enfoncee && joueur.actualSpeed > CHARGE && Math.abs(pos.x - P.a) < 0.75 && pos.z > Z && pos.z - Z < 0.85 && Math.cos(joueur.facing) < -0.7) {
      this.epaule = 1;
      this.choc(2, monde);
    }
  }

  // après Player.update : le geste s'ajoute à la pose du corps
  apres(joueur) {
    const b = joueur.character.bones;
    const g = this.geste;
    if (g) {
      const { t } = g;
      const arme = smoothstep(t, 0, COUP.arme) * (1 - smoothstep(t, COUP.arme, COUP.choc));
      const pied = smoothstep(t, COUP.arme, COUP.choc) * (1 - smoothstep(t, COUP.tient, COUP.fin));
      const tout = Math.max(arme, pied);
      b[B.THIGH_R].rotation.x += -1.75 * arme - 1.5 * pied;
      b[B.SHIN_R].rotation.x += 1.9 * arme + 0.12 * pied;
      b[B.FOOT_R].rotation.x += -0.35 * pied;
      b[B.THIGH_L].rotation.x += 0.16 * pied - 0.12 * arme;
      b[B.SHIN_L].rotation.x += 0.22 * arme;
      b[B.TORSO].rotation.x += 0.16 * arme - 0.36 * pied;
      b[B.TORSO].rotation.y += 0.28 * pied;
      b[B.HEAD].rotation.x += 0.24 * pied;
      b[B.ARM_L].rotation.x += -0.7 * tout;
      b[B.ARM_R].rotation.x += 0.75 * tout;
      b[B.ARM_L].rotation.z -= 0.45 * tout;
      b[B.ARM_R].rotation.z += 0.45 * tout;
      b[B.FORE_L].rotation.x += -1.1 * tout;
      b[B.FORE_R].rotation.x += -0.9 * tout;
    } else if (this.epaule > 0.01) {
      const k = this.epaule;
      b[B.TORSO].rotation.y += 0.75 * k;
      b[B.TORSO].rotation.x += 0.22 * k;
      b[B.HEAD].rotation.y -= 0.5 * k;
      b[B.ARM_L].rotation.x += -0.5 * k;
      b[B.FORE_L].rotation.x += -1.5 * k;
    }
  }

  // vitesse du monde : arrêt sur l'image du choc, puis ralenti qui s'efface
  rythme(brut) {
    if (this.arret > 0) {
      this.arret -= brut;
      return 0.04;
    }
    if (this.lent > 0) {
      this.lent -= brut;
      return 0.3 + 0.7 * (1 - clamp(this.lent / 0.55, 0, 1)) ** 2;
    }
    return 1;
  }

  update(dt) {
    this.epaule *= Math.exp(-4 * dt);
    this.eclats.update(dt);
    this.nuage.update(dt);
    if (this.enfoncee) {
      POUSSIERE.value *= Math.exp(-0.4 * dt);
      this.penche += (0.017 - this.penche) * Math.min(1, dt * 6); // le gond du haut a lâché : elle pend
      this.angle += this.vitesse * dt;
      this.vitesse *= Math.exp(-(this.claquee ? 2.6 : 0.7) * dt); // après le mur, les gonds rouillés la freinent
      if (this.angle > GRAND) {
        this.angle = GRAND;
        this.claquee = true;
        this.vitesse = Math.abs(this.vitesse) < 0.4 ? 0 : -0.13 * this.vitesse;
      }
      this.vantail.forEach((v, i) => {
        const r = ((i + 0.5) / 4) * L;
        const [x, z] = [X + r * Math.cos(this.angle), Z - r * Math.sin(this.angle)];
        [v.x0, v.x1, v.y0, v.y1, v.z0, v.z1] = [x - 0.07, x + 0.07, SOL, SOL + H, z - 0.2, z + 0.2];
      });
    } else {
      // ébranlée : elle vibre, puis reste un peu enfoncée
      const repos = this.coups ? 0.022 : 0;
      this.vitesse += ((repos - this.angle) * 900 - this.vitesse * 16) * dt;
      this.angle = clamp(this.angle + this.vitesse * dt, 0, 0.09);
      this.penche = this.coups ? 0.005 : 0;
    }
    this.poser();
    return Math.abs(this.vitesse) > 0.01; // elle bouge : l'ombre est à refaire
  }
}

// Éclats de bois : volent, rebondissent, restent par terre
class Eclats {
  constructor(scene, n = 90) {
    const g = new THREE.CylinderGeometry(0.1, 1, 1, 4, 1).scale(0.011, 0.15, 0.006); // esquille effilée
    this.lot = new THREE.InstancedMesh(g, toonMaterial({ color: 0xb08a5c, rough: 0.9, rim: 0, pigment: 0 }), n);
    this.lot.frustumCulled = false;
    this.lot.name = 'porte-eclats';
    this.lot.layers.enable(LAYER_SHADOW);
    this.l = Array.from({ length: n }, () => ({ vif: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), axe: new THREE.Vector3(), w: 0, s: new THREE.Vector3(1, 1, 1) }));
    this.suivant = 0;
    this.tombes = []; // là où un éclat vient de toucher le sol (sons.js)
    scene.add(this.lot);
    this.vider();
  }

  vider() {
    for (const e of this.l) e.vif = false;
    this.tombes.length = 0;
    this.lot.count = 0;
  }

  lancer(n, p, { dehors }) {
    for (let i = 0; i < n; i++) {
      const e = this.l[this.suivant];
      this.suivant = (this.suivant + 1) % this.l.length;
      e.vif = true;
      e.p.copy(p).add(_v.set(hasard(-0.12, 0.08), hasard(-0.35, 0.35), dehors * 0.06));
      e.v.set(hasard(-1.6, 1.6), hasard(0.2, 3.4), dehors * hasard(1.2, dehors < 0 ? 6 : 2.6));
      e.q.random();
      e.axe.randomDirection();
      e.w = hasard(6, 24);
      const k = Math.random() ** 2;
      e.s.set(hasard(0.5, 1.6) + k, 0.25 + k * 1.5, hasard(0.6, 1.8));
    }
  }

  update(dt) {
    let n = 0;
    for (const e of this.l) {
      if (!e.vif) continue;
      if (e.w) {
        e.v.y -= 9.8 * dt;
        e.p.addScaledVector(e.v, dt);
        e.q.premultiply(_q.setFromAxisAngle(e.axe, e.w * dt));
        const dehors = e.p.z > COTES.salle.z1 + COTES.mur + 1.1;
        const sol = (dehors ? 0 : SOL) + 0.008;
        if (e.p.y < sol) {
          e.p.y = sol;
          if (this.tombes.length < 20 && e.v.y < -1) this.tombes.push(e.p.clone());
          e.v.set(e.v.x * 0.5, -e.v.y * 0.3, e.v.z * 0.5);
          e.w *= 0.45;
          if (Math.abs(e.v.y) < 0.35) {
            // à plat : la longueur se couche
            e.w = 0;
            _v.set(0, 1, 0).applyQuaternion(e.q).setY(0);
            if (_v.lengthSq() < 0.01) _v.set(1, 0, 0);
            e.q.setFromUnitVectors(_haut, _v.normalize());
          }
        }
      }
      this.lot.setMatrixAt(n++, _m.compose(e.p, e.q, e.s));
    }
    this.lot.count = n;
    if (n) this.lot.instanceMatrix.needsUpdate = true;
  }
}

// Poussière : grands voiles flous et légers, tournés vers la caméra, qui gonflent, ralentissent et s'effacent
class Nuage {
  constructor(scene, n = 60) {
    const plan = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = plan.index;
    geo.setAttribute('position', plan.attributes.position);
    this.voile = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); // opacité, graine
    geo.setAttribute('aVoile', this.voile);
    this.lot = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      name: 'porte-poussiere', glslVersion: THREE.GLSL3, uniforms: { ...U }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
${CURVE}
attribute vec2 aVoile;
varying vec2 vUv;
varying vec2 vVoile;
varying float vJour;
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec4 mv = viewMatrix * applyCurve(wp);
  mv.xy += position.xy * length(instanceMatrix[0].xyz);
  vUv = position.xy * 2.0;
  vVoile = aVoile;
  vJour = mix(0.3, 1.0, smoothstep(${(COTES.salle.z1 - 1.6).toFixed(2)}, ${(COTES.salle.z1 + 0.5).toFixed(2)}, wp.z)); // la salle est plus sombre
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
${NOISE}
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
varying vec2 vUv;
varying vec2 vVoile;
varying float vJour;
void main() {
  float d = length(vUv);
  float n = vnoise(vUv * 1.3 + vVoile.y) * 0.6 + vnoise(vUv * 3.1 - vVoile.y) * 0.4;
  float a = pow(max(0.0, 1.0 - d), 1.4) * smoothstep(0.2, 0.75, n + 0.25 * (1.0 - d));
  outColor = vec4(sortieStyle(vec3(0.80, 0.69, 0.54) * vJour), a * vVoile.x);
  outNormal = vec4(0.0);
}` }), n);
    this.lot.frustumCulled = false;
    this.lot.renderOrder = 8;
    this.lot.name = 'porte-poussiere';
    this.l = Array.from({ length: n }, () => ({ t: 1, vie: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), taille: 1, croit: 1, graine: Math.random() * 20 }));
    this.suivant = 0;
    scene.add(this.lot);
    this.vider();
  }

  vider() {
    for (const b of this.l) b.t = b.vie;
    this.lot.count = 0;
    this.lot.visible = false;
  }

  souffler(x, y, z, { vx, vy, vz, taille, croit, vie }) {
    const b = this.l[this.suivant];
    this.suivant = (this.suivant + 1) % this.l.length;
    b.p.set(x, y, z);
    b.v.set(vx, vy, vz);
    Object.assign(b, { t: 0, taille, croit, vie });
  }

  update(dt) {
    let n = 0;
    for (const b of this.l) {
      if ((b.t += dt) >= b.vie) continue;
      b.v.multiplyScalar(Math.exp(-2 * dt));
      b.p.addScaledVector(b.v, dt);
      b.p.y += 0.03 * dt;
      const u = b.t / b.vie;
      this.lot.setMatrixAt(n, _m.makeScale(1, 1, 1).multiplyScalar(b.taille + b.croit * Math.sqrt(u)).setPosition(b.p));
      this.voile.setXY(n++, 0.34 * Math.min(1, u * 14) * (1 - u) ** 1.5, b.graine);
    }
    this.lot.count = n;
    this.lot.visible = n > 0;
    if (n) this.lot.instanceMatrix.needsUpdate = this.voile.needsUpdate = true;
  }
}
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _haut = new THREE.Vector3(0, 1, 0);

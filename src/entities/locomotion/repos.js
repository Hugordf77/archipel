// POSE DE REPOS VIVANTE (21/12/2026) : ce que fait un corps debout qui attend.
//   appui       : le poids est sur une jambe (bassin au-dessus d'elle, hanche haute), l'autre genou se relâche ; les
//                 épaules penchent à l'opposé du bassin. Toutes les 5 à 11 s, il change de jambe, et le pied libéré se
//                 replace souvent d'un petit pas ;
//   pieds       : posés sur le sol (pente comprise) par cinématique inverse : le bassin bouge, eux non ;
//   respiration : la poitrine se gonfle, les épaules montent, puis une pause ; le reste du corps ne s'étire pas ;
//   regard      : des coups d'œil (vite, puis tenus), droit devant une fois sur deux ; le buste suit un peu ;
//   gestes      : une occupation toutes les 7 à 15 s, jamais deux fois la même ; les mains touchent leur cible.
// Ni DOM ni maillage : Character.js et tests/repos.test.js partagent le même calcul. Côtés : +1 = os R (x > 0).
//   pose(T, dt, ctx) : avant applyJoints, complète les articulations T ;
//   os(dt, ctx)      : après applyJoints, poitrine, mains et jambes.
import * as THREE from 'three';
import { B, REST } from '../../models/personnage/commun.js';
import { ankleTarget, boneToBody, hipInBody, solveArm, solveLeg, LEG_LENGTH } from './rig.js';

export const REPOS = {
  entree: 4.5, sortie: 16, // 1/s : la pose s'installe doucement, et rend le corps aussitôt qu'il part
  change: [5, 11], // s entre deux changements de jambe
  bassin: 0.62, // part du chemin entre les deux pieds que le bassin fait vers la jambe d'appui
  hanche: 0.12, vrille: 0.1, epaules: 0.05, // rad : bassin penché, bassin tourné, épaules à l'opposé
  souffle: 3.9, // s par respiration
  poitrine: [0.018, 0.012, 0.04], epauleY: 0.008, // gonflement (x, y, z) et montée des épaules (m)
  premier: [6, 9], entre: [7, 15], // s avant le premier geste, puis entre deux
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lisse = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// 0 → 1 entre a et b, tenu, puis 1 → 0 entre c et d
const porte = (t, a, b, c, d) => lisse(a, b, t) * (1 - lisse(c, d, t));
// départ et arrivée sans à-coup (secousse minimale) : un geste du corps, pas une interpolation
const souple = (u) => u * u * u * (10 + u * (6 * u - 15));

const BRAS = { 1: [B.ARM_R, B.FORE_R, B.HAND_R], [-1]: [B.ARM_L, B.FORE_L, B.HAND_L] };
const HX = REST[B.THIGH_R][0]; // demi-écart des hanches

// Gestes : dur (s), bras (il faut les mains libres), expr, et joue(t, G) qui remplit G :
//   G.T : articulations en plus ; G.regard : [cap, hauteur] imposés (rad), poids G.tient
//   G.mains[±1] : { os, p, pole, w } : point visé dans le repère d'un os ; G.pied : { z, y, talon } du pied libre
export const GESTES = {
  // resserre les bretelles de son sac : les deux mains au torse, un petit sursaut pour caler la charge
  bretelles: {
    dur: 3.4, bras: true, poids: 3,
    joue(t, G) {
      const w = porte(t, 0.05, 0.85, 2.45, 3.35);
      const tire = porte(t, 0.8, 1.05, 1.9, 2.4);
      for (const k of [1, -1]) G.main(k, B.TORSO, [k * 0.082, 0.232 - 0.035 * tire, 0.15], [k * 0.9, -1, -0.25], w);
      const cale = Math.sin(clamp((t - 0.95) / 0.85, 0, 1) * Math.PI) ** 2;
      G.T.bodyY = -0.04 * cale;
      G.T.torsoX = -0.07 * tire + 0.05 * cale;
      G.T.headX = 0.16 * porte(t, 0.2, 0.6, 0.9, 1.4) - 0.05 * tire;
      G.epaules = 0.012 * tire;
    },
  },
  // la main en visière, il scrute le lointain d'un bord à l'autre
  horizon: {
    dur: 5, bras: true, poids: 3, expr: 'concentre',
    joue(t, G) {
      const w = porte(t, 0.05, 0.9, 4.0, 4.95);
      G.main(G.cote, B.HEAD, [G.cote * 0.19, 0.215, 0.13], [G.cote, 0.1, 0.25], w);
      G.T.torsoX = 0.09 * w;
      G.T.headZ = -0.13 * G.cote * w;
      G.tient = w;
      G.regard = [G.cote * (0.42 - 0.95 * souple(clamp((t - 1.1) / 2.5, 0, 1))), 0.02];
      G.epaules = 0.018 * w;
    },
  },
  // se gratte la nuque, la tête un peu baissée
  nuque: {
    dur: 3.5, bras: true, poids: 2, expr: 'pensif',
    joue(t, G) {
      const w = porte(t, 0.05, 0.85, 2.6, 3.45);
      const frotte = Math.sin(t * 15) * porte(t, 0.7, 0.9, 2.1, 2.5);
      G.main(G.cote, B.HEAD, [G.cote * (0.1 + 0.012 * frotte), 0.07 + 0.022 * frotte, -0.215], [G.cote, 0.35, 0.25], w);
      G.T.headX = 0.17 * w;
      G.T.headZ = 0.13 * G.cote * w + 0.008 * frotte;
      G.T.torsoZ = -0.04 * G.cote * w;
      G.tient = w * 0.8;
      G.regard = [-0.25 * G.cote, 0.05];
    },
  },
  // s'étire de tout son long : les bras montent, le dos se creuse, les talons décollent, puis tout retombe
  etire: {
    dur: 4.4, bras: true, poids: 2, expr: 'baillement',
    joue(t, G) {
      const w = porte(t, 0.1, 1.15, 2.7, 3.7);
      const haut = porte(t, 0.9, 1.7, 2.5, 3.0);
      for (const k of [1, -1]) G.main(k, B.TORSO, [k * (0.33 + 0.02 * haut), 0.4 + 0.1 * haut, 0.06 - 0.08 * haut], [k, -0.3, -0.5], w);
      G.T.torsoX = -0.15 * haut + 0.09 * porte(t, 3.0, 3.4, 3.6, 4.3);
      G.T.headX = -0.24 * haut + 0.12 * porte(t, 3.0, 3.4, 3.6, 4.3);
      G.T.torsoZ = 0.09 * G.cote * haut * Math.sin(clamp((t - 1.5) / 1.2, 0, 1) * Math.PI);
      G.T.bodyY = 0.05 * haut - 0.022 * porte(t, 2.9, 3.2, 3.4, 4.2);
      G.talons = 0.42 * haut;
      G.epaules = 0.024 * haut;
      G.gonfle = 0.9 * haut;
      G.tient = w;
      G.regard = [0, 0];
    },
  },
  // du bout du pied, il fouille le sol devant lui
  pied: {
    dur: 4, bras: false, poids: 2, expr: 'pensif',
    joue(t, G) {
      const w = porte(t, 0.1, 0.6, 3.2, 3.9);
      G.pied = { w, x: 0.018 * Math.sin(t * 4.2), z: 0.05 + 0.045 * Math.sin(t * 5.1), y: 0.006, talon: 0.42 };
      G.T.headX = 0.3 * w;
      G.T.torsoX = 0.05 * w;
      G.tient = w;
      G.regard = [-0.16 * G.appui, 0.08];
    },
  },
  // les poings sur les hanches, il contemple
  hanches: {
    dur: 6.5, bras: true, poids: 3, expr: 'content',
    joue(t, G) {
      const w = porte(t, 0.05, 0.9, 5.5, 6.45);
      for (const k of [1, -1]) G.main(k, B.HIPS, [k * 0.182, 0.045, 0.035], [k, 0.05, -0.55], w);
      G.T.torsoX = -0.055 * w;
      G.T.headX = -0.05 * w;
      G.gonfle = 0.35 * w;
      G.epaules = 0.005 * w;
    },
  },
  // roule les épaules et délie la nuque d'un côté puis de l'autre
  epaules: {
    dur: 3.4, bras: false, poids: 2,
    joue(t, G) {
      const w = porte(t, 0.05, 0.4, 2.7, 3.3);
      const a = clamp((t - 0.2) / 1.5, 0, 1) * Math.PI * 2;
      G.epaules = 0.02 * w * (1 - Math.cos(a)) * 0.5;
      G.T.torsoX = -0.05 * w * Math.sin(a);
      G.T.neckZ = 0.17 * G.cote * Math.sin(clamp((t - 1.3) / 1.6, 0, 1) * Math.PI * 2) * w;
      G.T.headZ = G.T.neckZ * 0.7;
      G.T.armLZ = -0.07 * w;
      G.T.armRZ = 0.07 * w;
      G.tient = w * 0.7;
      G.regard = [0, 0.03];
    },
  },
};
const NOMS = Object.keys(GESTES);

const v3 = () => new THREE.Vector3();
const _m = new THREE.Matrix4();
const _t = v3();
const _p = v3();
const _h = v3();
const _q = new THREE.Quaternion();
const AVANT = [0, 1, 2].map(() => new THREE.Quaternion());

export class Repos {
  constructor(rig, hasard = Math.random) {
    this.rig = rig;
    this.hasard = hasard;
    this.w = 0;
    this.t = 0;
    // hauteur des épaules dans le torse (squelette de référence : les os ne sont pas encore placés ici)
    this.epaule = { 1: REST[B.ARM_R][1] - REST[B.TORSO][1], [-1]: REST[B.ARM_L][1] - REST[B.TORSO][1] };
    this.expr = null;
    this.reprendre();
  }

  entre([a, b]) {
    return a + (b - a) * this.hasard();
  }

  // nouvelle attente : les pieds partent de là où la marche les laisse, sous les hanches
  reprendre() {
    this.cote = this.hasard() < 0.5 ? 1 : -1;
    this.s = this.vs = this.s2 = 0; // appui (−1 à 1), sa vitesse, et les épaules qui suivent
    this.attente = this.entre(REPOS.change);
    this.phase = 0;
    this.gonfle = 0;
    this.drop = 0;
    this.pieds = {};
    for (const k of [1, -1]) this.pieds[k] = { lx: k * HX, lz: REST[B.FOOT_R][2], ly: 0, lyaw: 0, u: 1, de: null, a: null, talon: 0 };
    this.pasDans = 0.35;
    this.regard = { cap: 0, haut: 0, de: [0, 0], a: [0, 0], u: 1, dur: 0.4, tenu: 1.2 };
    this.cligne = false;
    this.geste = null;
    this.dernier = null;
    this.prochain = this.entre(REPOS.premier);
    this.G = this.vide();
  }

  vide() {
    const G = { T: {}, mains: {}, regard: null, tient: 0, epaules: 0, talons: 0, gonfle: 0, pied: null, cote: 1, appui: this.cote };
    G.main = (k, os, p, pole, w) => (G.mains[k] = { os, p, pole, w });
    return G;
  }

  lancer(nom, cote = this.hasard() < 0.65 ? 1 : -1) {
    this.geste = { nom, t: 0, cote };
    this.dernier = nom;
  }

  // ctx : { actif : debout et immobile ; mainsLibres ; essouffle (0 à 1) ; soupir (0 à 1, visage) ; fige : ni regard
  // ni geste (séries de rendu) }
  pose(T, dt, { actif, mainsLibres = true, essouffle = 0, soupir = 0, fige = false }) {
    if (actif && this.w < 1e-3) this.reprendre();
    this.w += ((actif ? 1 : 0) - this.w) * (1 - Math.exp(-(actif ? REPOS.entree : REPOS.sortie) * dt));
    this.expr = null;
    this.cligne = false;
    if (!actif && this.w < 2e-3) {
      this.w = 0;
      this.geste = null;
      return;
    }
    const w = this.w;
    this.t += dt;
    const t = this.t;

    // --- appui ---
    if (fige) {
      this.cote = 1;
      this.pasDans = -1;
    } else if (actif && !this.geste) this.attente -= dt;
    if (this.attente < 0) {
      this.cote = -this.cote;
      this.attente = this.entre(REPOS.change);
      this.pasDans = this.hasard() < 0.7 ? 0.75 : -1;
    }
    const raideur = 3.6;
    this.vs += (raideur * raideur * (this.cote - this.s) - 2 * raideur * this.vs) * dt;
    this.s += this.vs * dt;
    this.s2 += (this.s - this.s2) * (1 - Math.exp(-3.2 * dt));
    const s = this.s;
    const s2 = this.s2;
    // le pied libéré se replace
    if (this.pasDans > 0 && (this.pasDans -= dt) <= 0) {
      const f = this.pieds[-this.cote];
      const o = this.pieds[this.cote];
      const devant = this.hasard() < 0.7;
      f.de = [f.lx, f.lz, f.lyaw];
      f.a = [
        -this.cote * (0.1 + 0.024 * this.hasard()),
        clamp(o.lz + (devant ? 0.05 + 0.03 * this.hasard() : -0.045), -0.03, 0.095),
        -this.cote * (Math.abs(o.lyaw) > 0.28 ? 0.16 : 0.26 + 0.2 * this.hasard()),
      ];
      f.u = 0;
    }
    for (const k of [1, -1]) {
      const f = this.pieds[k];
      if (f.u < 1) {
        f.u = Math.min(1, f.u + dt / 0.46);
        const e = souple(f.u);
        f.lx = f.de[0] + (f.a[0] - f.de[0]) * e;
        f.lz = f.de[1] + (f.a[1] - f.de[1]) * e;
        f.lyaw = f.de[2] + (f.a[2] - f.de[2]) * e;
        f.ly = 0.028 * Math.sin(Math.PI * e);
      } else f.ly = 0;
    }

    // --- geste ---
    if (fige) this.geste = null;
    else if (actif && !this.geste && (this.prochain -= dt) < 0) {
      const noms = NOMS.filter((n) => n !== this.dernier && (mainsLibres || !GESTES[n].bras));
      let r = this.hasard() * noms.reduce((a, n) => a + GESTES[n].poids, 0);
      this.lancer(noms.find((n) => (r -= GESTES[n].poids) <= 0) || noms[0]);
    }
    const G = (this.G = this.vide());
    if (this.geste) {
      const g = this.geste;
      const D = GESTES[g.nom];
      g.t += dt;
      G.cote = g.cote;
      D.joue(g.t, G);
      if (D.expr && g.t > 0.35 && g.t < D.dur - 0.6) this.expr = D.expr;
      if (D.bras && !mainsLibres) G.mains = {};
      if (g.t >= D.dur) {
        this.geste = null;
        this.prochain = this.entre(REPOS.entre);
      }
    }

    // --- respiration : inspiration, expiration plus longue, pause ; plus vite et plus fort essoufflé ---
    this.phase = (this.phase + dt / (REPOS.souffle * (1 - 0.72 * essouffle))) % 1;
    const ph = this.phase;
    const air = ph < 0.38 ? souple(ph / 0.38) : 1 - souple(clamp((ph - 0.4) / 0.46, 0, 1));
    this.gonfle = (air * (1 + 0.9 * essouffle) + 0.9 * soupir + G.gonfle) * w;

    // --- regard ---
    const R = this.regard;
    if (fige) Object.assign(R, { cap: 0, haut: 0, u: 1, a: [0, 0], tenu: 1 });
    if (R.u < 1) {
      R.u = Math.min(1, R.u + dt / R.dur);
      const e = souple(R.u);
      R.cap = R.de[0] + (R.a[0] - R.de[0]) * e;
      R.haut = R.de[1] + (R.a[1] - R.de[1]) * e;
    } else if ((R.tenu -= dt) < 0) {
      const h = this.hasard();
      const sens = this.hasard() < 0.5 ? 1 : -1;
      const but = h < 0.45 ? 0.12 * this.hasard() : h < 0.82 ? 0.25 + 0.3 * this.hasard() : 0.6 + 0.3 * this.hasard();
      R.de = [R.cap, R.haut];
      R.a = [sens * but, (this.hasard() - 0.55) * 0.22];
      const d = Math.abs(R.a[0] - R.cap);
      R.dur = 0.34 + 0.42 * d;
      R.tenu = 1 + 3.6 * this.hasard() * (but > 0.55 ? 0.5 : 1);
      R.u = 0;
      this.cligne = d > 0.45; // on cligne en tournant franchement la tête
    }
    const cap = R.cap * (1 - G.tient) + (G.regard ? G.regard[0] : 0) * G.tient;
    const haut = R.haut * (1 - G.tient) + (G.regard ? G.regard[1] : 0) * G.tient;

    // --- articulations ---
    // petites corrections d'équilibre : jamais immobile, jamais régulier
    const osc = (a, b, c) => Math.sin(t * a + c) * 0.6 + Math.sin(t * b + c * 2.3) * 0.4;
    const P = this.pieds;
    const part = (1 + s * REPOS.bassin) / 2;
    const add = (n, v) => (T[n] = (T[n] || 0) + v * w);
    // attache des bras à la gravité : ils pendent, quelle que soit la pente des épaules
    const roulis = -REPOS.epaules * s2;
    add('bodyX', P[1].lx * part + P[-1].lx * (1 - part) + 0.0035 * osc(0.9, 1.7, 0.4));
    add('bodyZ', (P[1].lz * part + P[-1].lz * (1 - part) - REST[B.FOOT_R][2]) * 0.7 + 0.003 * osc(0.7, 1.3, 2.1));
    add('hipsZ', REPOS.hanche * s);
    add('hipsY', REPOS.vrille * s);
    add('torsoY', -REPOS.vrille * 0.75 * s2 + 0.17 * cap + 0.01 * osc(0.5, 1.1, 1.2));
    add('torsoZ', -(REPOS.hanche * 0.3) * s + roulis + 0.006 * osc(0.6, 1.4, 3.3));
    add('torsoX', 0.022 - 0.022 * this.gonfle);
    add('neckY', 0.3 * cap);
    add('headY', 0.55 * cap);
    add('neckZ', -roulis * 0.55);
    add('headZ', -roulis * 0.75 + 0.045 * cap * 0.5 + 0.012 * osc(0.4, 0.9, 0.9));
    add('neckX', 0.02 + 0.3 * haut);
    add('headX', 0.7 * haut - 0.014 * this.gonfle);
    for (const k of [1, -1]) {
      const n = k > 0 ? 'R' : 'L';
      const libre = (1 - k * s2) / 2; // 1 : du côté de la jambe relâchée
      add(`arm${n}X`, 0.05 - 0.13 * libre - 0.3 * this.vs * 0.05 * k + 0.012 * osc(0.8, 1.5, k));
      add(`arm${n}Z`, -roulis + k * (0.03 * (1 - libre) + 0.014 * this.gonfle) + 0.008 * osc(0.7, 1.2, 2 + k));
      add(`fore${n}`, -0.06 - 0.17 * libre + 0.012 * osc(0.6, 1.3, 4 + k));
      add(`wrist${n}X`, -0.1 - 0.06 * libre);
    }
    for (const n in G.T) add(n, G.T[n]);
  }

  // après applyJoints. sol(x, z) : hauteur du sol sous un point du monde, comptée depuis les pieds ; pos, cap : racine
  os(dt, { sol = null, pos = null, cap = 0 } = {}) {
    const { bones, body, spin } = this.rig;
    const w = this.w;
    const buste = bones[B.TORSO];
    if (w === 0) {
      if (this.pose_) {
        buste.scale.set(1, 1, 1);
        for (const k of [1, -1]) bones[BRAS[k][0]].position.y = this.epaule[k];
        this.pose_ = false;
      }
      return;
    }
    this.pose_ = true;
    const G = this.G;
    const [gx, gy, gz] = REPOS.poitrine;
    buste.scale.set(1 + gx * this.gonfle, 1 + gy * this.gonfle, 1 + gz * this.gonfle);
    for (const k of [1, -1]) bones[BRAS[k][0]].position.y = this.epaule[k] + REPOS.epauleY * this.gonfle + G.epaules * w;

    // --- jambes : pieds au sol, le bassin descend juste assez pour que les deux tiennent ---
    const c = Math.cos(cap);
    const n = Math.sin(cap);
    const h = (x, z) => (sol && pos ? clamp(sol(pos.x + c * x + n * z, pos.z - n * x + c * z), -0.3, 0.3) : 0);
    const max = LEG_LENGTH * 0.994;
    let drop = -1;
    for (const k of [1, -1]) {
      const f = this.pieds[k];
      const libre = k === -this.cote ? 1 : 0;
      const g = libre && G.pied ? G.pied : null;
      const x = f.lx + (g ? g.x * g.w : 0);
      const z = f.lz + (g ? g.z * g.w : 0);
      const y = h(x, z);
      const fx = Math.sin(f.lyaw) * 0.08;
      const fz = Math.cos(f.lyaw) * 0.08;
      f.pente = -Math.atan(clamp((h(x + fx, z + fz) - h(x - fx, z - fz)) / 0.16, -0.6, 0.6));
      f.leve = G.talons + (g ? g.talon * g.w : 0) + (f.u < 1 ? 0.3 * Math.sin(Math.PI * f.u) : 0);
      const but = f.but || (f.but = v3());
      ankleTarget({ lx: x, ly: y + f.ly + (g ? g.y * g.w : 0), lz: z, lyaw: f.lyaw }, f.leve, but);
      but.y -= spin.position.y;
      hipInBody(this.rig, k, _h);
      const r = Math.min(Math.hypot(but.x - _h.x, but.z - _h.z), max * 0.95);
      drop = Math.max(drop, _h.y - but.y - Math.sqrt(max * max - r * r));
    }
    // en montée comme en descente : le pied le plus bas commande
    drop = clamp(drop, -0.05, 0.24);
    this.drop += (drop - this.drop) * (1 - Math.exp(-22 * dt));
    body.position.y -= this.drop * w;
    const hanches = bones[B.HIPS].rotation.y;
    for (const k of [1, -1]) {
      const f = this.pieds[k];
      solveLeg(this.rig, k, f.but, f.lyaw * 0.7 + hanches * 0.3 + k * 0.05, f.lyaw, f.leve + f.pente, w);
    }

    // --- mains des gestes : du bras qui pend au point visé, le coude du bon côté ---
    for (const k of [1, -1]) {
      const M = G.mains[k];
      const p = M ? M.w * w : 0;
      if (p < 1e-3) continue;
      const os = BRAS[k];
      os.forEach((b, i) => AVANT[i].copy(bones[b].quaternion));
      boneToBody(this.rig, M.os, _m);
      _t.fromArray(M.p).applyMatrix4(_m);
      _p.fromArray(M.pole).normalize();
      solveArm(this.rig, k, _t, _p);
      os.forEach((b, i) => bones[b].quaternion.slerpQuaternions(AVANT[i], _q.copy(bones[b].quaternion), p));
    }
  }
}

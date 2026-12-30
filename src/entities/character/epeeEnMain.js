// Épée en main et appuis : après la pose des os (applyJoints), amène les mains, la lame et les pieds là où les
// poses clés de combatPose.js les veulent, tire et range l'épée, et lisse chaque changement de geste (l'écart
// avec l'image précédente s'efface par un ressort critique, sans jamais figer la cible).
import { piedCourse, tenueCourse } from '../locomotion/exploits.js';
import * as THREE from 'three';
import { Coude } from '../combat/membre.js';
import { B } from '../../models/personnage/index.js';
import { LOCO_FAMILY, GRIMPE_FAMILIES, FAMILY_HALFLIFE, COMBAT_FAMILIES } from '../locomotion/pose.js';
import { creerAppuis, pasAppuis, direction } from '../locomotion/combatPose.js';
import { EPEE, hauteurEpee } from './epeeModele.js';
import { boneToBody, boneToRoot, shoulderInBody, solveArm, solveHand, solveLeg, ankleTarget, hipInBody, ARM_LENGTH, LEG_LENGTH, ANKLE } from '../locomotion/rig.js';

const { clamp, smoothstep } = THREE.MathUtils;
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const BRAS = [B.ARM_L, B.FORE_L, B.HAND_L, B.ARM_R, B.FORE_R, B.HAND_R];
const PIEDS = { [1]: B.FOOT_R, [-1]: B.FOOT_L };
// Épée (repère de son groupe, epeeModele.js) : pointe, talon de la lame, prise au milieu de la poignée, seconde main
// (sur le pommeau d'ambre : la poignée est courte)
export const LAME = { pointe: hauteurEpee(0.8326), talon: hauteurEpee(0.168), prise: EPEE.prise, seconde: hauteurEpee(-0.095) };
// lâcher la garde : les bras et la lame reviennent à l'animation en douceur (s, demi-vie)
const RETOUR = 0.09;
// ranger : durée du geste et moment où l'épée rejoint le dos (s)
const RANGER = { duree: 0.5, pose: 0.25 };

const v3 = () => new THREE.Vector3();
const quat = () => new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _s = v3();
const _t = v3();
const _p = v3();
const _x = v3();
const _y = v3();
const _z = v3();
const _b = v3();
const _w = v3();
const _lead = v3();
const _q = quat();
const _q2 = quat();
const _id = quat();
const _dir = [0, 0, 0];
const COUDE = { [1]: v3().set(0.7, -0.62, -0.35), [-1]: v3().set(-0.7, -0.62, -0.35) };
const COUDE_HAUT = { [1]: v3().set(0.95, -0.2, 0.1), [-1]: v3().set(-0.95, -0.2, 0.1) };
const COUDE_DOS = v3().set(0.7, 0.6, 0.3);

// part d'écart restante après t secondes (ressort critique, demi-vie h)
const reste = (t, h) => {
  const w = 1.678 / h;
  return (1 + w * t) * Math.exp(-w * t);
};

export class EpeeEnMain {
  constructor(character) {
    this.c = character;
    this.rig = character._rig;
    this.appuis = creerAppuis();
    this.sortie = false; // épée en main
    this.rangeT = -1; // geste de rangement en cours (s)
    this.cle = 'fk';
    this.t = 9;
    this.h = 0.05;
    this.prec = BRAS.map(quat);
    this.ecart = BRAS.map(quat);
    this.precOk = false;
    this.coudes = { [1]: new Coude(), [-1]: new Coude() };
    this.dt = 0;
    // épée dans le repère du corps : dernière image, écart à effacer
    this.p = v3();
    this.q = quat();
    this.dp = v3();
    this.dq = quat();
    this.tE = 9;
    this.hE = 0.03;
    this.baisse = 0;
    this._mesure = (k, out) => {
      boneToRoot(this.rig, PIEDS[k], _m);
      out[0] = _m.elements[12];
      out[1] = _m.elements[13] - ANKLE;
      out[2] = _m.elements[14];
      return out;
    };
  }

  tirer() {
    if (this.sortie) return;
    this.lireEpee();
    this.c.drawSword();
    this.sortie = true;
    this.rangeT = -1;
    this.nouvelEcart = true;
    this.hE = 0.022;
  }

  // range tout de suite (siège, bateau, vol, nage, tronc, action)
  ranger() {
    this.rangeT = -1;
    this.tE = 9;
    this.nouvelEcart = false;
    if (!this.sortie && !this.c._swordHome) return;
    this.c.stowSword();
    this.sortie = false;
  }

  // épée telle que rendue, dans le repère du corps
  lireEpee() {
    const e = this.c.backSword;
    const os = this.rig.bones.indexOf(e.parent);
    boneToBody(this.rig, os >= 0 ? os : B.HAND_R, _m);
    if (os < 0) {
      e.parent.updateMatrix();
      _m.multiply(e.parent.matrix);
    }
    e.updateMatrix();
    _m.multiply(e.matrix).decompose(this.p, this.q, _s);
  }

  // talon et pointe de la lame, en coordonnées absolues (repère de root.position) ; faux si l'épée est au dos
  segment(base, pointe) {
    if (!this.sortie) return false;
    const c = this.c;
    c.spin.updateMatrix();
    c.root.updateMatrix();
    _m.multiplyMatrices(c.root.matrix, c.spin.matrix);
    base.set(0, LAME.talon, 0).applyQuaternion(this.q).add(this.p).applyMatrix4(_m);
    pointe.set(0, LAME.pointe, 0).applyQuaternion(this.q).add(this.p).applyMatrix4(_m);
    return true;
  }

  update(dt, L, X, pos, cap) {
    const c = this.c;
    const rig = this.rig;
    if (!L) {
      this.ranger();
      this.appuis.actif = false;
      this.appuis.poids = this.baisse = 0;
      this.cle = 'fk';
      this.t = 9;
      this.precOk = false;
      return;
    }
    const fam = LOCO_FAMILY[L.state] || 'sol';
    const combat = COMBAT_FAMILIES.has(fam);
    this.dt = dt;
    if (!combat) for (const k of [1, -1]) this.coudes[k].oublier();
    if (L.swim || GRIMPE_FAMILIES.has(fam)) this.ranger();
    else if (L.epee || (combat && fam !== 'esquive' && fam !== 'salto')) {
      this.rangeT = -1;
      this.tirer();
    } else if (this.sortie && this.rangeT < 0 && !combat) this.rangeT = 0;

    this.pieds(dt, L, pos, cap, fam);

    // --- bras ---
    const A = X.arme;
    const ranger = this.rangeT >= 0;
    if (ranger) {
      this.rangeT += dt;
      if (this.rangeT >= RANGER.pose && this.sortie) {
        // (p et q gardent l'épée de l'image précédente : les os du bras, eux, viennent d'être reposés)
        c.stowSword();
        this.sortie = false;
        this.nouvelEcart = true;
        this.hE = 0.035;
      }
      if (this.rangeT >= RANGER.duree) this.rangeT = -1;
    }
    const cle = combat ? `${fam}${L.coupId}` : 'fk';
    if (combat) {
      for (const k of [1, -1]) this.viser(k, k > 0 ? A.main : A.libre, A.deux);
      _b.fromArray(A.lame);
    } else if (ranger) this.gesteRanger();
    if (this.sortie) {
      if (!combat && !ranger) this.port(L);
      this.poing(combat ? A.axe : null);
      if (combat && A.deux > 0.01) this.secondeMain(A);
    }
    if (cle !== this.cle) {
      // geste changé : l'écart avec les bras de l'image précédente s'efface
      this.cle = cle;
      this.h = combat ? FAMILY_HALFLIFE[fam] : RETOUR;
      this.t = 0;
      if (this.precOk) BRAS.forEach((b, i) => this.ecart[i].copy(this.prec[i]).multiply(_q.copy(rig.bones[b].quaternion).invert()));
      else this.t = 9;
    }
    this.t += dt;
    const r = this.t < this.h * 7 ? reste(this.t, this.h) : 0;
    BRAS.forEach((b, i) => {
      const q = rig.bones[b].quaternion;
      if (r > 1e-3) q.premultiply(_q.copy(_id).slerp(this.ecart[i], r));
      this.prec[i].copy(q);
    });
    this.precOk = true;
    this.epee(dt, cle);
  }

  // cheville trop basse : relevée au ras du sol, la jambe suit
  horsTerre(k, genou, hop) {
    const m = this._bas || (this._bas = [0, 0, 0]);
    this._mesure(k, m);
    const manque = -hop - m[1];
    if (manque <= 0) return;
    const rig = this.rig;
    const pied = rig.bones[PIEDS[k]].quaternion;
    _q2.copy(pied);
    _t.set(m[0], m[1] + ANKLE + manque - rig.spin.position.y, m[2]).applyQuaternion(_q.copy(rig.spin.quaternion).invert());
    solveLeg(rig, k, _t, genou, 0, 0, 1);
    pied.copy(_q2);
  }

  // main du côté k vers son point (direction et portée depuis l'épaule)
  viser(k, dir, deux) {
    shoulderInBody(this.rig, k, _s);
    _t.fromArray(dir).multiplyScalar(ARM_LENGTH).add(_s);
    _p.copy(COUDE[k]).lerp(COUDE_HAUT[k], deux);
    this.coude(k);
    solveArm(this.rig, k, _t, _p);
  }

  // côté où plie le coude (_p) pour une main en _t et une épaule en _s : il tourne autour du bras, sans sauter
  coude(k) {
    const m = this.coudes[k];
    _y.subVectors(_t, _s).normalize();
    m.suivre(_y, _p, this.dt, _x);
    m.garder(_y, _x);
    _p.copy(_x);
  }

  // orientation de l'épée (repère du corps) pour une lame _b et un axe de coup ; rend aussi _lead (sens des doigts)
  orienter(axe, out) {
    _w.set(1, 0, 0);
    if (axe) _w.fromArray(axe);
    _lead.crossVectors(_w, _b);
    if (_lead.lengthSq() < 0.02) _lead.set(0, -1, 0).addScaledVector(_b, _b.y);
    _lead.normalize();
    _y.copy(_b).negate();
    _x.copy(_lead);
    _z.crossVectors(_x, _y);
    out.setFromRotationMatrix(_m2.makeBasis(_x, _y, _z));
    // les deux tranchants se valent : le plus proche de l'image précédente
    if (Math.abs(out.dot(this.q)) < Math.abs(_q2.copy(out).multiply(DEMI).dot(this.q))) out.copy(_q2);
    return out;
  }

  poing(axe) {
    this.orienter(axe, this.qCible || (this.qCible = quat()));
    solveHand(this.rig, 1, _b, _lead);
  }

  // saut vertical : l'autre main vient sous la première, sur la poignée
  secondeMain(A) {
    boneToBody(this.rig, B.HAND_R, _m);
    _t.setFromMatrixPosition(_m).addScaledVector(_b, -(LAME.seconde - LAME.prise));
    shoulderInBody(this.rig, -1, _s);
    _x.fromArray(A.libre).multiplyScalar(ARM_LENGTH).add(_s);
    _x.lerp(_t, A.deux);
    _p.copy(COUDE[-1]).lerp(COUDE_HAUT[-1], A.deux);
    solveArm(this.rig, -1, _x, _p);
    solveHand(this.rig, -1, _b, _lead);
  }

  // épée en main hors d'un geste : le bras garde l'animation, la lame pend devant, pointe basse et vers l'extérieur
  port(L) {
    const v = clamp(Math.hypot(L.v, L.vLat) / 5, 0, 1);
    direction(24 + 50 * v, -30 - 8 * v, _dir);
    _b.fromArray(_dir);
    boneToBody(this.rig, B.FORE_R, _m);
    _z.set(0, 0, 1).transformDirection(_m);
    _b.addScaledVector(_z, 0.35).normalize();
  }

  // geste de rangement : la main passe par-dessus l'épaule jusqu'à la poignée dans le dos
  gesteRanger() {
    const t = this.rangeT;
    const w = smoothstep(t, 0, 0.16) * (1 - smoothstep(t, RANGER.pose + 0.02, RANGER.duree));
    const u = smoothstep(t, 0.04, RANGER.pose);
    const bn = this.rig.bones;
    for (let i = 3; i < 6; i++) ARM0[i].copy(bn[BRAS[i]].quaternion);
    shoulderInBody(this.rig, 1, _s);
    direction(60 + 100 * u, -40 + 92 * u, _dir);
    _t.fromArray(_dir).multiplyScalar(ARM_LENGTH * (0.86 - 0.12 * u)).add(_s);
    _p.copy(COUDE[1]).lerp(COUDE_DOS, u);
    solveArm(this.rig, 1, _t, _p);
    for (let i = 3; i < 6; i++) bn[BRAS[i]].quaternion.slerpQuaternions(ARM0[i], _q.copy(bn[BRAS[i]].quaternion), w);
    // la pointe passe derrière par l'extérieur et finit vers le bas, le long du dos
    direction(70 + 110 * u, -35 - 45 * u * u * u, _dir);
    _b.fromArray(_dir);
  }

  // place l'épée : dans le poing, ou au dos le temps que l'écart s'efface
  epee(dt, cle) {
    const c = this.c;
    const e = c.backSword;
    const change = this.sortie && cle !== this.cleE;
    this.cleE = cle;
    if (!this.sortie && !this.nouvelEcart && this.tE > this.hE * 7) return;
    const P = this.pVise || (this.pVise = v3());
    const Q = this.qVise || (this.qVise = quat());
    if (this.sortie) {
      boneToBody(this.rig, B.HAND_R, _m);
      Q.copy(this.qCible);
      P.set(0, -LAME.prise, 0).applyQuaternion(Q).add(_t.set(0, 0, 0.004).applyMatrix4(_m));
    } else {
      c.placeSword();
      const os = this.rig.bones.indexOf(e.parent);
      boneToBody(this.rig, os, _m);
      e.updateMatrix();
      _m2.multiplyMatrices(_m, e.matrix).decompose(P, Q, _s);
    }
    if (this.nouvelEcart || change) {
      // (épée déjà en main : seule son orientation garde un écart, la poignée ne quitte pas le poing)
      if (this.nouvelEcart) this.dp.copy(this.p).sub(P);
      else {
        this.dp.set(0, 0, 0);
        this.hE = this.h;
      }
      // un demi-tour autour de la lame ne se voit pas : on part du plus proche
      if (Math.abs(Q.dot(this.q)) < Math.abs(Q.dot(_q.copy(this.q).multiply(DEMI)))) this.q.copy(_q);
      if (Q.dot(this.q) < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
      this.dq.copy(this.q).multiply(_q.copy(Q).invert());
      this.tE = 0;
      this.nouvelEcart = false;
    }
    this.tE += dt;
    const r = this.tE < this.hE * 7 ? reste(this.tE, this.hE) : 0;
    this.q.copy(_id).slerp(this.dq, r).multiply(Q);
    if (this.sortie) {
      boneToBody(this.rig, B.HAND_R, _m);
      this.p.set(0, -LAME.prise, 0).applyQuaternion(this.q).add(_t.set(0, 0, 0.004).applyMatrix4(_m)).addScaledVector(this.dp, r);
      // repère de la main
      c.hand.updateMatrix();
      _m.multiply(c.hand.matrix);
    } else {
      this.p.copy(P).addScaledVector(this.dp, r);
      boneToBody(this.rig, this.rig.bones.indexOf(e.parent), _m);
      if (r === 0) return;
    }
    _m2.compose(this.p, this.q, _s.set(1, 1, 1));
    _m2.premultiply(_m.invert()).decompose(e.position, e.quaternion, _s);
  }

  // il court sur la hampe de l'ennemi : chaque pied planté là où elle est, à cette image (locomotion/exploits.js)
  surHampe(L, pos, cap) {
    const rig = this.rig;
    const w = tenueCourse(L.t);
    const c = Math.cos(cap);
    const s = Math.sin(cap);
    let drop = 0;
    this.appuis.actif = false;
    this.appuis.poids = 0;
    for (const k of [1, -1]) {
      const f = piedCourse(L.t, k, L.course, this['h' + k] || (this['h' + k] = { x: 0, z: 0, h: 0, lx: 0, ly: 0, lz: 0, lyaw: 0, sol: false }));
      const dx = f.x - pos.x;
      const dz = f.z - pos.z;
      f.lx = c * dx - s * dz + 0.035 * k; // l'un devant l'autre, comme sur une poutre
      f.lz = s * dx + c * dz;
      f.ly = f.h - (L.hop || 0);
      f.lyaw = 0.1 * k;
      f.talon = f.sol ? smoothstep(-f.lz, 0.05, 0.3) * 0.7 : 0.35;
      const t = this['t' + k] || (this['t' + k] = v3());
      ankleTarget(f, f.talon, t);
      t.y -= rig.spin.position.y;
      t.applyQuaternion(_q.copy(rig.spin.quaternion).invert());
      hipInBody(rig, k, _s);
      const max = LEG_LENGTH * 0.985;
      const h = Math.min(Math.hypot(t.x - _s.x, t.z - _s.z), max * 0.98);
      if (f.sol) drop = Math.max(drop, _s.y - t.y - Math.sqrt(max * max - h * h));
    }
    this.baisse = clamp(drop, 0, 0.3) * w;
    rig.body.position.y -= this.baisse;
    for (const k of [1, -1]) {
      const f = this['h' + k];
      solveLeg(rig, k, this['t' + k], k * 0.12, f.lyaw, f.talon, w);
    }
  }

  // --- pieds : posés dans le monde, jambes pliées en conséquence ---
  pieds(dt, L, pos, cap, fam) {
    const A = this.appuis;
    const rig = this.rig;
    if (!A.actif && A.poids === 0 && !COMBAT_FAMILIES.has(fam)) {
      this.baisse = 0;
      return;
    }
    const R = this.R || (this.R = { x: 0, z: 0, cap: 0 });
    R.x = pos.x;
    R.z = pos.z;
    R.cap = cap;
    if (L.state === 'EXPLOIT' && L.course && tenueCourse(L.t) > 0) return this.surHampe(L, pos, cap);
    pasAppuis(A, L, R, dt, this._mesure, L.sol);
    const w = A.poids;
    if (w <= 1e-3) return;
    const c = Math.cos(cap);
    const s = Math.sin(cap);
    let drop = 0;
    for (const k of [1, -1]) {
      const f = A[k];
      // talon qui se lève quand le pied reste loin derrière, ou pendant le pas
      const loin = smoothstep(-f.lz * Math.cos(f.lyaw) + Math.abs(f.lx) * 0.4, 0.12, 0.42) * 0.75;
      const vol = f.sol ? 0 : Math.sin(Math.PI * f.u) * 0.35;
      f.talon = (f.talon || 0) + (Math.max(loin, vol) - (f.talon || 0)) * damp(35, dt);
      const t = this['t' + k] || (this['t' + k] = v3());
      ankleTarget(f, f.talon, t);
      // repère du corps : sous le pivot du tour (salto)
      t.y -= rig.spin.position.y;
      // … et encore penché, au départ et à la fin d'un tour
      t.applyQuaternion(_q.copy(rig.spin.quaternion).invert());
      // pente sous le pied
      f.pente = 0;
      if (f.sol && L.sol) {
        const a = cap + f.lyaw;
        const wx = pos.x + c * f.lx + s * f.lz;
        const wz = pos.z - s * f.lx + c * f.lz;
        f.pente = -Math.atan(clamp((L.sol(wx + Math.sin(a) * 0.1, wz + Math.cos(a) * 0.1) - L.sol(wx, wz)) / 0.1, -0.7, 0.7));
      }
      hipInBody(rig, k, _s);
      const max = LEG_LENGTH * 0.985;
      const h = Math.min(Math.hypot(t.x - _s.x, t.z - _s.z), max * 0.98);
      // (un pied en l'air ne tire le bassin qu'en arrivant au sol)
      const tire = f.leve ? 0 : f.sol ? 1 : f.u * f.u * f.u;
      // (avant de toucher : ce qu'il faudra au sol)
      drop = Math.max(drop, (_s.y - t.y - (L.hop || 0) - Math.sqrt(max * max - h * h)) * tire);
    }
    // le bassin descend juste assez pour que les deux pieds tiennent leur place
    this.baisse += ((A.actif ? clamp(drop, 0, 0.22) : 0) - this.baisse) * damp(45, dt);
    rig.body.position.y -= Math.max(this.baisse, 0) * w;
    const hips = rig.bones[B.HIPS].rotation.y;
    for (const k of [1, -1]) {
      const f = A[k];
      const genou = f.lyaw * 0.55 + hips * 0.25 + k * 0.1;
      solveLeg(rig, k, this['t' + k], genou, f.lyaw, f.talon + f.pente, w * f.part);
      // entre l'appui et la figure, une jambe ne passe pas sous terre : le genou plie
      if (w < 0.999 && !f.leve && (fam === 'esquive' || fam === 'salto' || fam === 'passe' || fam === 'appui' || fam === 'exploit') && (L.hop || 0) < 0.12) this.horsTerre(k, genou, L.hop || 0);
    }
  }
}
const DEMI = quat().set(0, 1, 0, 0);
const ARM0 = BRAS.map(quat);

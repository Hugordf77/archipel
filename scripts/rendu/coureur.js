// Le squelette du personnage sans maillage, posé exactement comme Character.update (pose, raccords de famille, os, pieds)
// pour mesurer la course hors du navigateur.
import * as THREE from 'three';
import { locomotionPose, LOCO_FAMILY, COMBAT_FAMILIES, FAMILY_HALFLIFE, createArmDynamics, stepArmDynamics, handWeightTarget } from '../../src/entities/locomotion/pose.js';
import { buildRig, applyJoints, boneToRoot } from '../../src/entities/locomotion/rig.js';
import { creerVirage, pasVirage } from '../../src/entities/locomotion/virage.js';
import { PasPoses } from '../../src/entities/locomotion/pasPoses.js';
import { GABARIT } from '../../src/models/personnage/gabarit.js';
import { B, REST } from '../../src/models/personnage/commun.js';

const BASE = {
  bodyY: 0, bodyX: 0, bodyZ: 0, lean: 0, bodyRoll: 0, bodyYaw: 0, sx: 1, sy: 1, hipsY: 0, hipsZ: 0, torsoX: 0, torsoY: 0, torsoZ: 0,
  neckX: 0, neckY: 0, neckZ: 0, headX: 0, headY: 0, headZ: 0, armLX: 0, armLZ: -0.2, armRX: 0, armRZ: 0.2,
  foreL: -0.15, foreR: -0.15, wristLX: 0, wristLZ: 0, wristRX: 0, wristRZ: 0,
  thighL: 0, thighR: 0, shinL: 0, shinR: 0, footL: 0, footR: 0,
};
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const K = GABARIT.corps ?? 1;
const OS = { 1: B.FOOT_R, [-1]: B.FOOT_L };
// talon, milieu, pointe de la semelle (repère de l'os du pied)
const PTS = [-0.085 * K, 0.03 * K, 0.165 * K].map((z) => [0, -REST[B.FOOT_R][1], z]);

export class Coureur {
  constructor() {
    this.rig = buildRig();
    this.pas = new PasPoses(this.rig);
    this.virage = creerVirage();
    this.j = { ...BASE };
    this.off = {};
    this.offV = {};
    this.fam = null;
    this.arm = createArmDynamics();
    this.out = {};
    this.X = {};
    this.startT = 1;
    this.moving = false;
    this.handW = 0;
    this.lp = {};
    this.prec = null;
    this.now = 0;
  }

  // une image : pose appliquée ; rend les pieds dans le monde
  image(p, dt) {
    const L = p.loco;
    this.now += dt;
    const speed = Math.hypot(L.v, L.vLat);
    if (speed > 0.3 && !this.moving) { this.moving = true; this.startT = 0; } else if (speed < 0.1) this.moving = false;
    this.startT += dt;
    this.handW += (handWeightTarget(L) - this.handW) * damp(20, dt);
    const T = { ...BASE };
    Object.assign(this.lp, L, { now: this.now, startT: this.startT, breath: 0, handW: this.handW, virage: pasVirage(this.virage, L, dt) });
    locomotionPose(this.lp, T, this.X);
    const d = stepArmDynamics(this.arm, this.lp, dt, this.out);
    for (const n of ['armLX', 'armRX', 'armLZ', 'armRZ']) T[n] += d[n];
    const fam = LOCO_FAMILY[L.state] || 'sol';
    if (fam !== this.fam) {
      this.fam = fam;
      this.famW = 1.678 / (FAMILY_HALFLIFE[fam] || 0.12);
      for (const n in T) { this.off[n] = this.prec ? this.j[n] - T[n] : 0; this.offV[n] = 0; }
    }
    const w = this.famW;
    const e = Math.exp(-w * dt);
    let saut = 0, quel = '';
    for (const n in T) {
      const x0 = this.off[n], a1 = this.offV[n] + w * x0;
      this.off[n] = (x0 + a1 * dt) * e;
      this.offV[n] = (this.offV[n] - w * a1 * dt) * e;
      const nj = T[n] + this.off[n];
      if (this.prec && !/^(body[XYZ]|s[xy])$/.test(n) && Math.abs(nj - this.j[n]) > saut) { saut = Math.abs(nj - this.j[n]); quel = n; }
      this.j[n] = nj;
    }
    applyJoints(this.rig.body, this.rig.bones, this.j, 0, true);
    this.pas.os(dt, L, p.pos, p.facing, this.j, this.virage);
    const pieds = {};
    const M = new THREE.Matrix4();
    const c = Math.cos(p.facing), s = Math.sin(p.facing);
    for (const k of [1, -1]) {
      boneToRoot(this.rig, OS[k], M);
      const pts = PTS.map((q) => {
        const v = new THREE.Vector3(...q).applyMatrix4(M);
        const x = p.pos.x + c * v.x + s * v.z, z = p.pos.z - s * v.x + c * v.z;
        return { x, z, h: v.y - L.sol(x, z) };
      });
      const i = pts[0].h < pts[2].h - 0.004 ? 0 : pts[2].h < pts[0].h - 0.004 ? 2 : 1;
      const bas = Math.min(...pts.map((q) => q.h));
      const cap = Math.atan2(pts[2].x - pts[0].x, pts[2].z - pts[0].z);
      const o = { pts, bas, cap, touche: bas < 0.012, glisse: null, tourne: 0 };
      const a = this.prec?.[k];
      if (a && a.touche && o.touche) {
        o.glisse = Math.hypot(pts[i].x - a.pts[i].x, pts[i].z - a.pts[i].z) / dt;
        o.tourne = Math.atan2(Math.sin(cap - a.cap), Math.cos(cap - a.cap));
      }
      pieds[k] = o;
    }
    // fluidité des os réels : plus grande rotation en une image, et plus grand changement de cette rotation
    let vite = 0, acoup = 0, os = '';
    const Q = this.rig.bones.map((b) => b.quaternion.clone());
    if (this.Q) {
      const D = Q.map((q, i) => q.clone().multiply(this.Q[i].clone().invert()));
      for (const [n, i] of Object.entries(B)) {
        const a = 2 * Math.acos(Math.min(1, Math.abs(D[i].w)));
        vite = Math.max(vite, a);
        if (this.D) {
          const d = this.D[i].angleTo(D[i]);
          if (d > acoup) { acoup = d; os = n; }
        }
      }
      this.D = D;
    }
    this.Q = Q;
    this.prec = pieds;
    return { pieds, saut, quel, vite, acoup, os, hanche: this.rig.body.position.y };
  }
}

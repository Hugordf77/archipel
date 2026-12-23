import * as THREE from 'three';
import { GABARIT } from '../models/personnage/gabarit.js';
import { U, ORIGIN } from '../core/globals.js';
import { computeHorizonDip } from '../world/env/sky.js';

const damp = (k, dt) => 1 - Math.exp(-k * dt);

const wrapAngle = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
// écart d'azimut caméra / personnage sur un tronc (rad) : trois quarts, jamais derrière le tronc
const CLIMB_MIN = 0.45;
const CLIMB_MAX = 1.15;
// sur le tronc : caméra plus basse (rad), recul (part de la distance), visée relevée (m) ; au sommet
const CLIMB_PITCH = -0.16;
const CLIMB_BACK = 0.12;
const CLIMB_LOOK = 0.9;
const TOP_PITCH = -0.06;
const TOP_LOOK = 0.4;

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// Caméra à la troisième personne : suit une cible, ou tourne lentement
// autour d'un point en mode « contemplation » (pendant les sessions de focus).
// distances (m) que R2 parcourt à pied
export const DISTANCES = [10, 17, 25];

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3(0, 1, 4);
    this.focus = this.target.clone();
    this.followVelocity = new THREE.Vector3();
    this.followSpeed = 0;
    this.followWater = false;
    this._leadTarget = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0.58;
    this.distance = 17;
    this.cur = { yaw: 0, pitch: 0.58, distance: 17 };
    this.mode = 'follow';
    this.orbit = { center: new THREE.Vector3(), t: 0, baseYaw: 0 };
    // visée au-dessus des pieds : le haut du buste du personnage (gabarit)
    this.lookOffset = new THREE.Vector3(0, GABARIT.visee, 0);
    // minPitch négatif : la caméra descend au ras du sol et lève les yeux (regarder les îles du ciel)
    this.limits = { minDist: 8, maxDist: 30, minPitch: -0.6, maxPitch: 1.15 };
    this.forward = new THREE.Vector2(0, -1);
    this.followRate = 5;
    this.groundFn = null; // (x, z) => hauteur du sol, pour éviter le relief
    this.occPitch = 0;
    this.occDist = 1;
    this.tilt = 0;
    // champ de vision élargi au sprint (degrés, suivi par un ressort) et secousses
    this.fovBase = null;
    this.fovKick = 0;
    this.fovCur = 0;
    this.shakeAmp = 0;
    this.shakeT = 0;
    this.grondeAmp = 0;
    this.grondeT = 0;
    this.ventAmp = 0; // vent de la vitesse (projeté en l'air) : 0 à 1
    this.ventCur = 0;
    this.ventT = 0;
    this.ventRoulis = 0;
    // cadrage demandé par l'action, à redire à chaque image : 'menace' (géant qui arme son coup) ou 'envol'
    this.cadre = null;
    // plan de cinéma (scène de l'oiseau, AirRide.js), à garder tant qu'il dure : { yaw, pitch, dist, roulis, champ, vif,
    // point, vel, sol, leve (regard au-dessus du point, m) } ; yaw continu, point visé en coordonnées absolues ; mélange 0 → 1
    this.scene = null;
    this.sceneK = 0;
    this.sceneRoulis = 0;
    this.chuteVy = 0; // chute libre pilotée : vitesse verticale à suivre sans retard, à redire à chaque image
    this.sceneV = [0, 0, 0]; // vitesses de l'angle, de la hauteur et de la distance (ressort)
    this.menaceK = 0;
    this.menacePart = 1;
    this.envolK = 0;
    this.bobY = 0;
    this.bobV = 0;
    this.sway = 0;
    this.swayV = 0;
    // grimpe : la caméra tourne avec le personnage autour du tronc (azimut θ du corps), recule un
    // peu et vise plus haut ; mélange 0 → 1 (transition douce à l'accroche et au saut)
    this.climbTheta = null;
    this.climbTop = false;
    this.climbK = 0;
    this.climbTopK = 0;
    // salle d'un bâtiment visitable où se tient le joueur (Poses.salleA, posée par Game à chaque image) :
    // la caméra s'y rapproche et reste entre les murs, sous le plafond ; mélange 0 → 1
    this.salle = null;
    this._salle = null;
    this.salleK = 0;
  }

  // distance maximale de la visée à la caméra, le long du rayon (yaw, pitch), avant de sortir de la salle
  // s (marges : 0,22 m des murs, 0,12 m du plafond)
  distSalle(s, yaw, pitch) {
    const S = s.S;
    const cp = Math.cos(pitch);
    const f = this.focus;
    const [ox, oz] = s.R.loc(f.x, f.z);
    const [ex, ez] = s.R.loc(f.x + Math.sin(yaw) * cp, f.z + Math.cos(yaw) * cp);
    const o = [ox, f.y - s.y, oz];
    const d = [ex - ox, Math.sin(pitch), ez - oz];
    const lo = [S.x0 + 0.22, S.y0 + 0.3, S.z0 + 0.22];
    const hi = [S.x1 - 0.22, S.y1 - 0.12, S.z1 - 0.22];
    let t = Infinity;
    for (let i = 0; i < 3; i++) {
      if (d[i] > 1e-6) t = Math.min(t, (hi[i] - o[i]) / d[i]);
      else if (d[i] < -1e-6) t = Math.min(t, (lo[i] - o[i]) / d[i]);
    }
    return Math.max(0.9, t);
  }

  // Appelé à chaque image : on = sur un tronc, theta = azimut du corps autour de l'axe (le
  // personnage regarde le tronc : la caméra derrière lui est à l'azimut θ), top = au sommet.
  // La caméra suit θ en gardant l'écart choisi par le joueur, de trois quarts (entre CLIMB_MIN et
  // CLIMB_MAX de part et d'autre), jamais derrière le tronc.
  climbFollow(on, theta = 0, top = false) {
    // seulement en suivi : un cadrage fixe (contemplation, portrait, vue de capture) garde son angle
    if (!on || this.mode !== 'follow') {
      this.climbTheta = null;
      this.climbTop = false;
      return;
    }
    const prev = this.climbTheta;
    if (prev !== null) this.yaw += wrapAngle(theta - prev);
    const off = wrapAngle(this.yaw - theta);
    const side = off >= 0 ? 1 : -1;
    // à l'accroche, on se met de trois quarts ; ensuite, seul l'écart maximal est tenu
    if (prev === null && Math.abs(off) < CLIMB_MIN) this.yaw = theta + side * CLIMB_MIN;
    else if (Math.abs(off) > CLIMB_MAX) this.yaw = theta + side * CLIMB_MAX;
    this.climbTheta = theta;
    this.climbTop = top;
  }

  shake(amount) {
    this.shakeAmp = Math.max(this.shakeAmp, amount);
  }

  // sol qui gronde (pas du golem) : plus lent et plus long qu'un choc ; amount en mètres
  gronder(amount) {
    this.grondeAmp = Math.max(this.grondeAmp, amount);
  }

  // vent qui secoue l'image : à redire à chaque image (0 à 1), retombe seul
  souffler(amount) {
    this.ventAmp = Math.max(this.ventAmp, amount);
  }

  // balancement d'un pas : la caméra plonge à peine et penche du côté du pied (≈ amount mètres)
  bob(amount, side = 0) {
    this.bobV -= amount * 40;
    this.swayV += side * amount * 18;
  }

  // Le segment cible → caméra traverse-t-il le relief ?
  blocked(yaw, pitch, distance) {
    if (!this.groundFn) return false;
    const f = this.focus;
    const cp = Math.cos(pitch);
    const cx = f.x + Math.sin(yaw) * cp * distance;
    const cy = f.y + Math.sin(pitch) * distance;
    const cz = f.z + Math.cos(yaw) * cp * distance;
    const ly = f.y + this.lookOffset.y;
    for (let i = 2; i <= 16; i++) {
      const t = i / 16;
      const x = f.x + (cx - f.x) * t;
      const z = f.z + (cz - f.z) * t;
      const y = ly + (cy - ly) * t;
      if (y < this.groundFn(x, z) + 0.55) return true;
    }
    return false;
  }

  contemplate(center, startYaw = this.cur.yaw) {
    this.mode = 'contemplate';
    this.orbit.center.copy(center);
    this.orbit.t = 0;
    this.orbit.baseYaw = startYaw;
  }

  follow() {
    this.mode = 'follow';
  }

  rotate(dYaw, dPitch) {
    this.yaw += dYaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dPitch, this.limits.minPitch, this.limits.maxPitch);
  }

  // R2 à pied : près, normal, loin, à tour de rôle (depuis une distance libre, la suivante plus loin)
  cycleZoom() {
    this.distance = DISTANCES.find((d) => d > this.distance + 0.5) ?? DISTANCES[0];
    return this.distance;
  }

  zoom(factor) {
    this.distance = THREE.MathUtils.clamp(this.distance * factor, this.limits.minDist, this.limits.maxDist);
  }

  update(dt) {
    let rate = this.followRate;
    if (this.mode === 'contemplate') {
      const o = this.orbit;
      o.t += dt;
      // lent travelling circulaire, respiration de la hauteur et de la distance
      this.yaw = o.baseYaw + o.t * 0.035;
      this.pitch = 0.42 + Math.sin(o.t * 0.045) * 0.07;
      this.distance = 15.5 + Math.sin(o.t * 0.06 + 1.0) * 2.5;
      this.target.copy(o.center);
      rate = 0.8;
    }
    const k = damp(rate, dt);
    this._leadTarget.copy(this.target);
    if (this.mode === 'follow') {
      // Une légère anticipation aide à lire le terrain sans faire pivoter la caméra.
      const lead = this.followWater ? 0.14 : 0.22;
      this._leadTarget.x += this.followVelocity.x * lead;
      this._leadTarget.z += this.followVelocity.z * lead;
    }
    const S = this.mode === 'follow' ? this.scene : null;
    this.sceneK += ((S ? 1 : 0) - this.sceneK) * damp(S ? 12 : 3, dt);
    if (S) {
      // la visée avance avec le joueur (aucun retard à pleine vitesse) et rejoint le point voulu
      // angle, hauteur et distance sur un ressort critique : la caméra part et change de plan sans secousse
      const w = S.vif * 1.7;
      const e = Math.exp(-w * dt);
      const versLa = (cle, but, i) => {
        const x = this.cur[cle] - but;
        const a = this.sceneV[i] + w * x;
        this.cur[cle] = but + (x + a * dt) * e;
        this.sceneV[i] = (this.sceneV[i] - w * a * dt) * e;
      };
      this.focus.addScaledVector(S.vel, dt).lerp(S.point, damp(S.vif * 1.6, dt));
      versLa('yaw', S.yaw, 0);
      versLa('pitch', S.pitch, 1);
      versLa('distance', S.dist, 2);
    } else {
      this.sceneV.fill(0);
      this.focus.y += this.chuteVy * dt;
      this.focus.lerp(this._leadTarget, k);
      this.cur.yaw = lerpAngle(this.cur.yaw, this.yaw, damp(rate * 1.2, dt));
      this.cur.pitch += (this.pitch - this.cur.pitch) * damp(rate, dt);
      this.cur.distance += (this.distance - this.cur.distance) * damp(rate, dt);
    }
    this.chuteVy = 0;
    this.sceneRoulis += ((S ? S.roulis : 0) - this.sceneRoulis) * damp(5, dt);

    // grimpe : mélange doux vers la caméra du tronc (et retour au saut)
    const climbOn = this.mode === 'follow' && this.climbTheta !== null;
    this.climbK += ((climbOn ? 1 : 0) - this.climbK) * damp(climbOn ? 3.5 : 2.5, dt);
    const ck = this.climbK;
    this.climbTopK += ((this.climbTop ? 1 : 0) - this.climbTopK) * damp(3, dt);
    const tk = this.climbTopK;
    const climbPitch = ck * (CLIMB_PITCH + (TOP_PITCH - CLIMB_PITCH) * tk);
    const climbLook = ck * (CLIMB_LOOK + (TOP_LOOK - CLIMB_LOOK) * tk);
    // évitement du relief : on relève d'abord l'angle, puis on se rapproche
    let extra = 0;
    let distMul = 1;
    // regard vers le haut (angle sous l'horizon) : pas d'évitement par l'angle, la caméra reste au
    // ras du sol (plus bas) et vise au-dessus du personnage
    const low = this.cur.pitch < 0.12;
    if (this.groundFn && !low) {
      const p0 = this.cur.pitch + climbPitch;
      while (extra < 0.75 && this.blocked(this.cur.yaw, p0 + extra, this.cur.distance)) extra += 0.05;
      while (distMul > 0.45 && this.blocked(this.cur.yaw, p0 + extra, this.cur.distance * distMul)) distMul -= 0.05;
    }
    this.occPitch += (extra - this.occPitch) * damp(extra > this.occPitch ? 9 : 1.8, dt);
    this.occDist += (distMul - this.occDist) * damp(distMul < this.occDist ? 9 : 1.8, dt);
    const yaw = this.cur.yaw;
    let pitch = low ? Math.max(-0.6, this.cur.pitch + climbPitch) : Math.max(0.12, Math.min(1.3, this.cur.pitch + this.occPitch + climbPitch));
    // dans une salle : regard plus à l'horizontale
    if (this.salle) this._salle = this.salle;
    this.salleK += ((this.salle ? 1 : 0) - this.salleK) * damp(this.salle ? 6 : 3, dt);
    if (!this.salle && this.salleK < 0.003) this._salle = null;
    const sk = this._salle ? this.salleK : 0;
    if (sk) pitch += (Math.min(pitch, 0.32) - pitch) * sk;
    // part du regard vers le haut (0 à l'horizon, 1 tout en bas) : la caméra se rapproche
    const up = low ? Math.min(1, (0.12 - pitch) / 0.72) : 0;
    const speedZoom = this.mode === 'follow' && !this.followWater ? Math.min(1.8, this.followSpeed * 0.12) : 0;
    let distance = (this.cur.distance + speedZoom) * this.occDist * (1 + CLIMB_BACK * ck) * (1 - 0.5 * up);
    if (sk) distance += (Math.min(distance, this.distSalle(this._salle, yaw, pitch)) - distance) * sk;
    // géant qui arme son coup : on recule et on descend pour le voir en entier ; envol : on colle au corps
    const suivi = this.mode === 'follow' && !this.salle;
    this.menaceK += ((suivi && this.cadre === 'menace' ? 1 : 0) - this.menaceK) * damp(this.cadre === 'menace' ? 3.2 : 1.6, dt);
    this.envolK += ((suivi && this.cadre === 'envol' ? 1 : 0) - this.envolK) * damp(this.cadre === 'envol' ? 5 : 1.6, dt);
    this.cadre = null;
    if (this.menaceK > 0.001 && !low) {
      const p = pitch + (Math.min(pitch, 0.16) - pitch) * this.menaceK;
      const d = distance + (Math.max(distance, 19) - distance) * this.menaceK;
      // jamais dans le relief : on s'arrête au plus loin possible
      let part = 1;
      while (part > 0 && this.blocked(yaw, pitch + (p - pitch) * part, distance + (d - distance) * part)) part -= 0.1;
      part = Math.max(0, part);
      this.menacePart += (part - this.menacePart) * damp(part < this.menacePart ? 9 : 3, dt);
      pitch += (p - pitch) * this.menacePart;
      distance += (d - distance) * this.menacePart;
    }
    if (this.envolK > 0.001) distance += (Math.min(distance, 6.5) - distance) * this.envolK;
    // plan de cinéma : l'angle et la distance demandés, sans correction
    const nk = 1 - this.sceneK;
    if (this.sceneK > 0.001) {
      pitch += (this.cur.pitch - pitch) * this.sceneK;
      distance += (this.cur.distance - distance) * this.sceneK;
    }
    const cp = Math.cos(pitch);
    // la cible est en coordonnées absolues ; la caméra vit en coordonnées locales
    const fx = this.focus.x - ORIGIN.x;
    const fz = this.focus.z - ORIGIN.z;
    this.camera.position.set(
      fx + Math.sin(yaw) * cp * distance,
      this.focus.y + Math.sin(pitch) * distance,
      fz + Math.cos(yaw) * cp * distance,
    );
    if (S?.sol) {
      const gy = S.sol(this.focus.x + Math.sin(yaw) * cp * distance, this.focus.z + Math.cos(yaw) * cp * distance) + 0.45;
      if (this.camera.position.y < gy) this.camera.position.y = gy;
    }
    // au ras du sol ou de la mer, jamais dessous
    if (low && this.groundFn) {
      const gy = Math.max(0, this.groundFn(this.focus.x + Math.sin(yaw) * cp * distance, this.focus.z + Math.cos(yaw) * cp * distance)) + 0.6;
      if (this.camera.position.y < gy) this.camera.position.y = gy;
    }
    // secousse brève (atterrissage lourd, rebond, dérapage) qui s'amortit
    if (this.shakeAmp > 0.0005) {
      this.shakeT += dt;
      const a = this.shakeAmp;
      this.camera.position.x += Math.sin(this.shakeT * 61) * a;
      this.camera.position.y += Math.sin(this.shakeT * 47 + 1.3) * a;
      this.camera.position.z += Math.sin(this.shakeT * 53 + 2.1) * a;
      this.shakeAmp *= Math.exp(-9 * dt);
    } else this.shakeAmp = 0;
    if (this.grondeAmp > 0.0005) {
      this.grondeT += dt;
      const a = this.grondeAmp;
      this.camera.position.x += Math.sin(this.grondeT * 37) * a * 0.6;
      this.camera.position.y += (Math.sin(this.grondeT * 43 + 0.7) + 0.5 * Math.sin(this.grondeT * 71)) * a;
      this.camera.position.z += Math.sin(this.grondeT * 31 + 2.1) * a * 0.6;
      this.grondeAmp *= Math.exp(-3.6 * dt);
    } else this.grondeAmp = 0;
    // vent : tremblement serré, dont la force va et vient par rafales
    this.ventCur += (this.ventAmp - this.ventCur) * damp(this.ventAmp > this.ventCur ? 14 : 5, dt);
    this.ventAmp = 0;
    this.ventRoulis = 0;
    if (this.ventCur > 0.002) {
      this.ventT += dt;
      const t = this.ventT;
      const a = this.ventCur * (0.65 + 0.35 * Math.sin(t * 9) * Math.sin(t * 5.3 + 1));
      this.camera.position.x += (Math.sin(t * 73) + 0.6 * Math.sin(t * 41 + 1)) * a * 0.09;
      this.camera.position.y += (Math.sin(t * 89 + 2) + 0.6 * Math.sin(t * 53)) * a * 0.11;
      this.camera.position.z += (Math.sin(t * 67 + 4) + 0.6 * Math.sin(t * 37 + 2)) * a * 0.09;
      this.ventRoulis = (Math.sin(t * 59) * 0.012 + Math.sin(t * 6.5) * 0.05) * a;
    }
    // balancement des pas : ressort un peu sous-amorti (petit rebond), invisible au repos
    const bw = 22;
    this.bobV += (-bw * bw * this.bobY - 2 * 0.55 * bw * this.bobV) * dt;
    this.bobY += this.bobV * dt;
    this.swayV += (-bw * bw * this.sway - 2 * 0.6 * bw * this.swayV) * dt;
    this.sway += this.swayV * dt;
    if (Math.abs(this.bobY) + Math.abs(this.sway) > 1e-5) {
      this.camera.position.y += this.bobY;
      this.camera.position.x += Math.cos(yaw) * this.sway;
      this.camera.position.z -= Math.sin(yaw) * this.sway;
    }
    if (this.fovBase === null) this.fovBase = this.camera.fov;
    this.fovCur += ((S ? S.champ : this.fovKick) - this.fovCur) * damp(S ? 9 : 4, dt);
    const fov = this.fovBase + this.fovCur;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(fx + this.lookOffset.x, this.focus.y + (this.lookOffset.y + climbLook + up * distance * 0.12) * nk + (S?.leve || 0) * this.sceneK + this.menaceK * 3.5, fz + this.lookOffset.z);
    const roulis = this.tilt + this.ventRoulis + this.sceneRoulis;
    if (roulis) this.camera.rotation.z += roulis;
    this.camera.updateMatrixWorld();

    // monde courbé : origine sur la cible, direction = avant de la caméra
    this.forward.set(-Math.sin(yaw), -Math.cos(yaw));
    U.uCurveOrigin.value.set(fx, this.focus.y, fz);
    U.uCurveDir.value.copy(this.forward);
    U.uHorizonDip.value = computeHorizonDip(this.camera, U.uCurveOrigin.value, this.forward, U.uCurvature.value);
  }
}

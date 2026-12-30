// Un membre qui se souvient de l'image précédente : le coude ne saute pas d'un côté à l'autre quand le bras passe tout
// près de la direction où il doit plier, et l'os ne se retourne pas sur lui-même quand il pointe à l'opposé de son
// repos. Loin de ces deux cas, la pose voulue est rendue telle quelle.
import * as THREE from 'three';

const VITE = 22; // rattrapage de la pose voulue (1/s)
const TOUR = 26; // tour le plus rapide autour du membre (rad/s)

const _t = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();

const doux = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const pas = (ecart, poids, dt) => {
  const p = ecart * (1 - Math.exp(-VITE * poids * dt));
  return Math.min(TOUR * dt, Math.max(-TOUR * dt, p));
};

// côté où plie un coude
export class Coude {
  constructor() {
    this.d = new THREE.Vector3();
    this.p = new THREE.Vector3();
    this.vif = false;
  }

  oublier() {
    this.vif = false;
  }

  // d : direction du membre (unitaire) ; sens : côté voulu ; out : côté rendu, perpendiculaire à d
  suivre(d, sens, dt, out) {
    const l = sens.length() || 1;
    out.copy(sens).addScaledVector(d, -d.dot(sens));
    const poids = out.length() / l; // 0 : le côté voulu n'a plus de sens
    if (poids < 1e-4) {
      if (!this.vif) return out.set(0, -1, 0).addScaledVector(d, d.y).normalize();
      out.copy(this.p);
    }
    out.normalize();
    if (!this.vif) return out;
    // côté de l'image précédente, porté par le mouvement du membre
    _t.copy(this.p).applyQuaternion(_q.setFromUnitVectors(this.d, d));
    _t.addScaledVector(d, -d.dot(_t)).normalize();
    const ecart = Math.atan2(_c.crossVectors(_t, out).dot(d), _t.dot(out));
    return out.copy(_t).applyQuaternion(_q.setFromAxisAngle(d, pas(ecart, doux(0.02, 0.5, poids), dt)));
  }

  garder(d, p) {
    this.d.copy(d);
    this.p.copy(p);
    this.vif = true;
  }
}

// tour d'un os sur lui-même
export class Os {
  constructor() {
    this.d = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.vif = false;
  }

  // repos : direction de l'os au repos ; d : direction voulue (unitaires)
  suivre(repos, d, dt, out) {
    out.setFromUnitVectors(repos, d);
    if (!this.vif) return out;
    _q.setFromUnitVectors(this.d, d).multiply(this.q);
    _r.copy(out).multiply(out.copy(_q).invert());
    let ecart = 2 * Math.atan2(_r.x * d.x + _r.y * d.y + _r.z * d.z, _r.w);
    if (ecart > Math.PI) ecart -= 2 * Math.PI;
    else if (ecart < -Math.PI) ecart += 2 * Math.PI;
    const poids = doux(0.02, 0.5, 1 + repos.dot(d));
    return out.setFromAxisAngle(d, pas(ecart, poids, dt)).multiply(_q).normalize();
  }

  garder(d, q) {
    this.d.copy(d);
    this.q.copy(q);
    this.vif = true;
  }
}

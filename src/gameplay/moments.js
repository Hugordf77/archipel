// Les grands moments du duel : ce que l'ennemi offre (sa hache plantée, sa hache en vol, sa dernière seconde), ce qu'il subit pendant
// que le joueur joue son exploit (locomotion/exploits.js), les étincelles, le ralenti et le plan rapproché du coup final.
import * as THREE from 'three';
import { ORIGIN } from '../core/globals.js';
import { COURSE, FINAL, piedCourse, TOUPIE, tourToupie } from '../entities/locomotion/exploits.js';
import { exploit, freezeMotor, projeterMotor } from '../entities/locomotion/motor.js';
import { corpsTenu, FRACAS } from '../entities/combat/fracas.js';
import { chocEpee } from '../entities/combat/choc.js';
import { B } from '../models/personnage/index.js';

const FORTS = { tranche: 1.6, renvoi: 2 }; // × un coup sauté
const PRES_HAMPE = 4.2; // m : de là, il peut bondir sur la hampe
const ATTRAPE = 0.34; // s avant qu'elle ne passe sur lui
const lisse = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const HAUT = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();

export class Moments {
  constructor(game) {
    this.game = game;
    this.X = {};
    this.S = { x: 0, y: 0, z: 0, tour: 0, dp: 0 };
    this.p = [0, 0, 0];
    this.croise = 0;
    this.scene = false;
  }

  // avant le moteur de l'image suivante : ce que le bouton des techniques peut saisir
  offrir() {
    const g = this.game;
    const b = g.buffle;
    const m = g.player.motor;
    const q = g.verrou.proie;
    q.pont = q.hache = null;
    b.cerveau.sursis = false;
    if (!g.verrou.pris || m.state === 'EXPLOIT') return;
    const P = g.player.pos;
    const X = this.X;
    X.cap = Math.atan2(b.x - P.x, b.z - P.z);
    if (b.vol?.vif) {
      if (!b.saisie && !b.renvoi && b.arriveHache(P) < ATTRAPE) q.hache = X;
      return;
    }
    const pont = b.pont();
    // la hache vient de se planter : le temps se retient, assez pour la voir et choisir
    if (!pont) this.plantee = false;
    else if (!this.plantee && b.cerveau.geste?.coince > 0) {
      this.plantee = true;
      if (Math.hypot(pont.xa - P.x, pont.za - P.z) < PRES_HAMPE + 1) {
        g.effetsBuffle.ralentir(0.45, 0.45);
        g.audio?.toucheEpee?.(2);
      }
    }
    // à quelle hauteur de la hampe il est : à côté d'elle, il saute dessus là où il se trouve, sans revenir jusqu'au fer
    const lx = pont ? pont.xb - pont.xa : 1;
    const lz = pont ? pont.zb - pont.za : 0;
    const u = pont ? Math.min(0.15, Math.max(0, ((P.x - pont.xa) * lx + (P.z - pont.za) * lz) / (lx * lx + lz * lz) - 0.15)) : 0;
    if (pont && Math.hypot(pont.xa + lx * u - P.x, pont.za + lz * u - P.z) < PRES_HAMPE) {
      X.debut = u;
      Object.assign(X, pont);
      const l = Math.hypot(b.x - pont.xa, b.z - pont.za) || 1;
      X.cap = Math.atan2(b.x - pont.xa, b.z - pont.za);
      X.xf = b.x + ((b.x - pont.xa) / l) * 2.4;
      X.zf = b.z + ((b.z - pont.za) / l) * 2.4;
      q.pont = X;
    }
    // le coup qui devrait l'achever ouvre le coup final
    b.cerveau.sursis = m.state === 'SLASH' && m.grounded && g.verrou.d < 3 && !b.survole && g.locoFx?.shakeOn !== false;
  }

  // une image, après l'ennemi
  update(dt) {
    const g = this.game;
    const b = g.buffle;
    const m = g.player.motor;
    for (const o of m.ordres.splice(0)) this.ordre(o);
    const n = m.state === 'EXPLOIT' ? m.figure : -1;
    if (b.saisie && n !== 1) b.lacherSaisie(0.5); // il a lâché prise
    if (n === 0 && m.t < COURSE.epaule) this.suivreHampe(m.X);
    if (n === 1 && b.saisie) this.tenir(m);
    if (b.renvoi?.fini) this.renvoye();
    if (n === 2 && m.t < FINAL.perce) this.bloquer(dt, m);
    if (m.state === 'PRIS') this.fracasser(m);
    this.offrir();
  }

  // sa main s'est refermée sur les chevilles du joueur. Faux s'il lui échappe (esquive)
  attraper() {
    const g = this.game;
    const P = g.player;
    const b = g.buffle;
    if (g.vie?.ko || !P.attraper()) return false;
    b.cerveau.subir('fracas');
    this.pris = { x: P.motor.x, y: P.motor.y, z: P.motor.z, fait: 0 };
    return true;
  }

  // il pend à cette main, que chaque image vient de placer : le corps la suit, le moteur attend devant l'ennemi (la caméra aussi)
  fracasser(m) {
    const g = this.game;
    const b = g.buffle;
    const S = this.pris;
    const G = b.cerveau.geste;
    const tient = S && G?.nom === 'fracas';
    const t = tient ? G.t : 9;
    const s = Math.sin(b.cap);
    const c = Math.cos(b.cap);
    const o = b.partie('main', this.p);
    const sol = b.sol(b.x + s * 1.2, b.z + c * 1.2);
    const d = corpsTenu(Math.min(t, 2.26), o[1] - sol, (this._d ||= [0, 1, 0]));
    _b.set(d[0] * c + d[2] * s, d[1], d[2] * c - d[0] * s);
    _q.setFromUnitVectors(HAUT, _b).multiply(_r.setFromAxisAngle(HAUT, b.cap + Math.PI));
    const k = tient ? Math.min(1, t / FRACAS.prise) : 1;
    _a.set(o[0], o[1], o[2]);
    if (k < 1) _a.lerp(_c.set(S.x, S.y + 0.16, S.z), 1 - k * k * (3 - 2 * k));
    m.x = m.px = b.x + s * 1.2;
    m.z = m.pz = b.z + c * 1.2;
    m.y = m.py = sol;
    m.heading = m.pHeading = b.cap;
    m.grounded = true;
    g.character.pendre(_a, _q, b.cap);
    for (const L = FRACAS.ordres; S && S.fait < L.length && t >= L[S.fait][0]; ) {
      const [, quoi, n] = L[S.fait++];
      if (quoi === 'jette') break;
      // où son corps vient de s'écraser
      const x = _a.x + _b.x * 0.8;
      const z = _a.z + _b.z * 0.8;
      this.ecraser(x, b.sol(x, z), z, quoi, n);
    }
    if (tient && t < 2.26) return;
    // lâché : la chute repart d'où il est
    const r = g.character.root.position;
    m.x = m.px = r.x;
    m.z = m.pz = r.z;
    m.y = m.py = Math.max(sol + 0.05, r.y);
    const fort = tient ? 1 : 0.2;
    projeterMotor(m, s, c, FRACAS.jet.v * fort, FRACAS.jet.vy * fort + 1, Math.random());
    g.vie?.projete(m.y, 0);
    g.audio?.buffleSiffle?.(1, 0, 1);
    this.pris = null;
  }

  // son corps frappe le sol : la terre saute, tout tremble, le bras marque l'arrêt
  ecraser(x, y, z, quoi, n) {
    const g = this.game;
    const b = g.buffle;
    const fort = quoi === 'fracas' ? 1 : quoi === 'choc' ? 0.7 : 0.35;
    b.gel = Math.max(b.gel, 0.05 + 0.09 * fort);
    if (quoi !== 'fauche') g.locoFx.buffle({ type: 'sol', x, y, z });
    else g.audio?.buffleImpact?.(0.7, 0, 0.4);
    g.locoFx.crier?.(quoi === 'fracas' ? 5 : 3, 0.03);
    g.locoFx.rumble(0.5 + 0.5 * fort, 0.6 + 0.4 * fort, 180 + 160 * fort);
    g.effetsBuffle.mottes(x, y, z, g.effetsBuffle.sol(x, z, y).matiere, Math.round(50 * fort), 0.4 + 0.6 * fort);
    g.islands?.herbe?.cut(x, z, 1.1 + 0.6 * fort);
    if (quoi === 'fracas') g.effetsBuffle.ralentir(0.55, 0.35);
    g.vie?.blesser(n);
  }

  // la hampe bouge sous lui : le chemin est relu à chaque image
  suivreHampe(X) {
    Object.assign(X, this.game.buffle.hampeMonde(X.debut || 0));
    X.capH = Math.atan2(X.xb - X.xa, X.zb - X.za);
  }

  // un pied frappe la hampe : des étincelles, un choc sourd
  foulee(m) {
    const g = this.game;
    let n = 0;
    while (n < 3 && m.t >= COURSE.pas[n + 1] - 1e-6) n++;
    const f = piedCourse(m.t, n % 2 ? -1 : 1, m.X, (this._f ||= { x: 0, z: 0, h: 0, sol: false }));
    const y = m.y + f.h;
    g.effetsBuffle.hache.gerbe(f.x, y, f.z, 14, 0.35, -Math.sin(m.heading), -Math.cos(m.heading), g.buffle.y);
    g.audio?.buffleImpact?.(0.35, 0, 0.3);
    g.locoFx.rumble(0.25, 0.45, 60);
    if (g.locoFx.shakeOn) g.rig?.bob?.(0.03, 0);
  }

  // il reçoit le coup qui aurait dû le tuer : leurs lames se bloquent
  final() {
    const g = this.game;
    const b = g.buffle;
    const P = g.player.pos;
    const cap = Math.atan2(b.x - P.x, b.z - P.z);
    const X = Object.assign(this.X, { cap, xf: b.x + Math.sin(cap) * 1.9, zf: b.z + Math.cos(cap) * 1.9 });
    exploit(g.player.motor, 2, X);
    // à longueur de bras : il ne se bat ni dans son ventre, ni de loin
    X.xs = b.x - Math.sin(cap) * 1.3;
    X.zs = b.z - Math.cos(cap) * 1.3;
    g.effetsBuffle.ralentir(0.5, 0.35);
    g.audio?.suspens?.(1);
  }

  ordre(o) {
    const g = this.game;
    const b = g.buffle;
    const m = g.player.motor;
    if (o === 'course') {
      b.cerveau.subir('chevauche');
      g.effetsBuffle.feu.souffle = 0.22; // il traverse les flammes du choc : elles se couchent sur son passage
    } else if (o === 'pas') this.foulee(m);
    else if (o === 'haut') {
      g.effetsBuffle.ralentir(0.8, 0.3);
      g.audio?.suspens?.(0.6);
    } else if (o === 'tranche') this.frapper(FORTS.tranche);
    else if (o === 'prend') {
      b.saisir();
      this.tenir(m);
      g.audio?.toucheEpee?.(3, true);
      g.locoFx.rumble(0.6, 0.7, 160);
      if (g.locoFx.shakeOn) g.rig?.bob?.(0.1, 0);
    } else if (o === 'lache') {
      b.renvoyer(m.heading);
      g.locoFx.crier?.(4, 0);
      g.locoFx.rumble(0.7, 0.9, 200);
      g.audio?.esquive?.(true);
    } else if (o === 'perce') {
      g.effetsBuffle.ralentir(1.5, 0.3);
      g.locoFx.crier?.(4, 0);
    } else if (o === 'entaille') this.eclat(1.4);
    else if (o === 'acheve') this.frapper(1);
  }

  // la lame passe sur lui : le vrai coup, avec ses effets et son arrêt
  frapper(fort, d = null) {
    const g = this.game;
    const b = g.buffle;
    const m = g.player.motor;
    const p = (d || b.poitrail(this.p)).slice();
    b.cerveau.posture = 0;
    const r = b.recevoir({ coup: 5, point: p, fort });
    freezeMotor(m, chocEpee(5, r).gel);
    g.portrait?.porte();
    g.locoFx.touche(p, 5, r);
  }

  eclat(k) {
    const g = this.game;
    const b = g.buffle;
    const p = b.poitrail(this.p);
    g.effetsBuffle.hache.gerbe(p[0], p[1] - 0.4, p[2], Math.round(70 * k), 0.8 * k, Math.sin(b.cap), Math.cos(b.cap), b.y);
    g.audio?.toucheEpee?.(5, true);
    freezeMotor(g.player.motor, 0.1);
    b.bousculer(-Math.sin(b.cap), -Math.cos(b.cap), 0.5);
    if (g.locoFx.shakeOn) g.locoFx.shake(0.12);
  }

  // la hache tourne au bout de ses bras : elle dessine un disque, un peu relevé d'un côté
  tenir(m) {
    const a = m.heading + tourToupie(m.t);
    const S = this.S;
    const P = this.game.player.pos;
    S.tour = a;
    S.dp = 0.1 + 0.1 * Math.sin(a - m.heading);
    S.x = P.x + Math.sin(a) * TOUPIE.loin;
    S.y = P.y + 0.82 + Math.sin(S.dp) * TOUPIE.loin;
    S.z = P.z + Math.cos(a) * TOUPIE.loin;
    this.game.buffle.saisie = S;
  }

  renvoye() {
    const g = this.game;
    const b = g.buffle;
    const p = b.poitrail(this.p);
    b.finRenvoi();
    g.effetsBuffle.hache.gerbe(p[0], p[1], p[2], 110, 1.1, -Math.sin(b.cap), -Math.cos(b.cap), b.y);
    this.frapper(FORTS.renvoi, p);
    g.effetsBuffle.ralentir(0.8, 0.28);
  }

  // fer contre fer : les étincelles pleuvent, tout vibre
  bloquer(dt, m) {
    const g = this.game;
    this.croise -= dt;
    if (this.croise > 0) return;
    this.croise = 0.055;
    const p = this.contact(_a);
    const k = 0.4 + 0.6 * (m.t / FINAL.perce);
    g.effetsBuffle.hache.gerbe(p.x, p.y, p.z, Math.round(16 * k + 5), 0.45 * k + 0.15, 0, 0, g.buffle.y);
    g.locoFx.rumble(0.25 * k, 0.5 * k, 70);
  }

  // le milieu de la lame du joueur
  contact(out) {
    const c = this.game.character;
    if (c.epee.segment(_b, _c)) return out.copy(_b).lerp(_c, 0.55);
    const P = this.game.player.pos;
    return out.set(P.x, P.y + 1.2, P.z);
  }

  // la caméra de la course : elle quitte sa place, rase le sol à côté de la hampe, court avec lui, puis passe dessous pendant le salto
  suivreCourse(camera, m) {
    const g = this.game;
    const t = m.t;
    const fin = COURSE.epaule + COURSE.vol;
    const w = lisse(0.1, 0.4, t) * (1 - lisse(fin - 0.3, fin + 0.12, t));
    if (w <= 0) return;
    const P = g.player.pos;
    const cap = m.X.cap;
    const b = g.buffle;
    // de l'arrière quart au flanc, puis au dos de l'ennemi ; du côté où elle est déjà
    if (t < 0.12 || !this.flanc) this.flanc = (camera.position.x + ORIGIN.x - P.x) * Math.cos(cap) - (camera.position.z + ORIGIN.z - P.z) * Math.sin(cap) >= 0 ? 1 : -1;
    const a = cap + Math.PI + this.flanc * -(0.75 + 1.15 * lisse(0.3, 1.0, t) + 0.55 * lisse(1.0, 1.7, t));
    const l = 4 + 0.7 * lisse(0.9, 1.4, t);
    const haut = lisse(0.5, 1.0, t);
    _a.set(P.x - ORIGIN.x, P.y - ORIGIN.y + 0.4 + 0.45 * haut, P.z - ORIGIN.z);
    _b.set(b.x - ORIGIN.x, b.y - ORIGIN.y + 1.3 + 0.9 * haut, b.z - ORIGIN.z);
    _c.copy(_a).lerp(_b, 0.3 + 0.15 * haut);
    _b.set(_a.x + Math.sin(a) * l, b.y - ORIGIN.y + 0.55 + 0.5 * (1 - haut), _a.z + Math.cos(a) * l);
    _q.copy(camera.quaternion);
    camera.position.lerp(_b, w);
    camera.up.set(0, 1, 0);
    camera.lookAt(_c);
    camera.rotation.z += this.flanc * 0.07 * w;
    camera.quaternion.slerpQuaternions(_q, _r.copy(camera.quaternion), w);
    camera.fov += (56 - camera.fov) * w;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  // la caméra du coup final (après celle de l'image) : leurs deux visages de profil, puis le passage vu de bas. Rend vrai si elle l'a prise
  cadrer(camera) {
    const g = this.game;
    const m = g.player.motor;
    const b = g.buffle;
    const oui = m.state === 'EXPLOIT' && m.figure === 2 && g.locoFx?.shakeOn !== false && !g.ui?.panelOpen;
    if (oui !== this.scene) {
      this.scene = oui;
      g.verrou.cache = oui;
    }
    if (!oui) {
      if (m.state === 'EXPLOIT' && m.figure === 0 && g.locoFx?.shakeOn !== false && !g.ui?.panelOpen) this.suivreCourse(camera, m);
      return false;
    }
    const cap = m.X.cap;
    const cx = Math.cos(cap);
    const cz = -Math.sin(cap);
    camera.up.set(0, 1, 0);
    if (m.t < FINAL.perce) {
      const u = m.t / FINAL.perce;
      const t = g.character.bones[B.HEAD];
      t.updateWorldMatrix(true, false);
      _a.setFromMatrixPosition(t.matrixWorld);
      const q = b.mufle(this.p);
      _b.set(q[0] - ORIGIN.x, q[1] - ORIGIN.y, q[2] - ORIGIN.z);
      _c.copy(_a).lerp(_b, 0.5);
      const l = Math.max(2.3, _a.distanceTo(_b) * 2.1) - 0.3 * u;
      _c.y += 0.14;
      camera.position.set(_c.x + cx * l - Math.sin(cap) * 0.5, _c.y - 0.16, _c.z + cz * l - Math.cos(cap) * 0.5);
      camera.lookAt(_c);
      camera.rotation.z += 0.06 - 0.04 * u;
      camera.fov = 44 - 4 * u;
    } else {
      const u = Math.min(1, (m.t - FINAL.perce) / 1.3);
      const x = b.x - ORIGIN.x + Math.sin(cap) * 0.9;
      const z = b.z - ORIGIN.z + Math.cos(cap) * 0.9;
      const y = b.y - ORIGIN.y;
      const l = 4.3 - 0.4 * u;
      const a = 0.5 + 0.3 * u;
      camera.position.set(x + (cx * Math.cos(a) + Math.sin(cap) * Math.sin(a)) * l, y + 0.5, z + (cz * Math.cos(a) + Math.cos(cap) * Math.sin(a)) * l);
      camera.lookAt(x, y + 1.25, z);
      camera.rotation.z -= 0.05;
      camera.fov = 44;
    }
    camera.near = 0.1;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return true;
  }
}

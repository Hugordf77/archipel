// Mannequins d'essai du monde blanc : des boules et des cylindres, provisoires, en attendant de vrais PNJ. Assis ou debout ; les
// mains vont où on le demande (bras et jambes pliés par le calcul), le buste se penche juste assez pour atteindre.
// Toutes les formes identiques sont dessinées en un seul passage (Formes).
import * as THREE from 'three';
import { LAYER_SHADOW } from '../../core/globals.js';
import { toonMaterial } from '../../render/shaders/materials.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, damp } = THREE.MathUtils;
// mesures (m), à la taille de Guilhem : 1,70 m debout
export const M = { dos: 0.5, epaule: 0.2, bras: 0.29, avant: 0.27, cuisse: 0.42, tibia: 0.44, tete: 0.105, hanche: 0.926, cheville: 0.07 };
export const PORTEE = M.bras + M.avant;

// une forme : position, rotation et échelle, dans le repère de son mannequin (ou du monde) ; Formes les écrit d'un coup
// une géométrie, ou { geo, mat } pour un objet qui a sa matière (objets.js)
export class Formes {
  constructor(scene, geometries, max = 420) {
    this.lots = Object.entries(geometries).map(([nom, geo]) => {
      const mesh = new THREE.InstancedMesh(geo.geo ?? geo, geo.mat ?? toonMaterial({ color: 0xffffff, rough: 1, rim: 0, pigment: 0 }), max);
      mesh.name = `formes-${nom}`;
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.layers.enable(LAYER_SHADOW);
      scene.add(mesh);
      return { nom, mesh, l: [], max };
    });
  }

  piece(nom, teinte = 0xffffff, base = null) {
    const lot = this.lots.find((l) => l.nom === nom);
    if (lot.l.length >= lot.max) throw new Error(`Formes « ${nom} » : plus de place`);
    const p = { position: V(), quaternion: new THREE.Quaternion(), scale: V(1, 1, 1), base };
    lot.mesh.setColorAt(lot.l.length, _c.set(teinte));
    lot.l.push(p);
    lot.mesh.count = lot.l.length;
    return p;
  }

  maj() {
    for (const { mesh, l } of this.lots) {
      l.forEach((p, i) => {
        _m.compose(p.position, p.quaternion, p.scale);
        if (p.base) _m.premultiply(p.base);
        mesh.setMatrixAt(i, _m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
export const geometriesMannequin = () => ({ boule: new THREE.SphereGeometry(1, 20, 14), tige: new THREE.CylinderGeometry(1, 1, 1, 14, 1, true) });

const HAUT = V(0, 1, 0);
const _a = V();
function tendre(m, p, q) {
  const L = p.distanceTo(q);
  m.tige.position.addVectors(p, q).multiplyScalar(0.5);
  m.tige.scale.set(m.r, L, m.r);
  m.tige.quaternion.setFromUnitVectors(HAUT, _a.subVectors(q, p).divideScalar(L || 1));
  m.bout.position.copy(q);
  m.debut?.position.copy(p);
}
const _u = V();
const _z = V(0, 0, 1);
const _q = new THREE.Quaternion();
const _n = V();
// articulation entre p et q (q ramené à portée), pliée du côté « vers »
function plier(p, q, l1, l2, vers, milieu, bout) {
  const L = clamp(p.distanceTo(q), 0.08, l1 + l2 - 1e-3);
  _u.subVectors(q, p).normalize();
  const k = clamp((l1 * l1 - l2 * l2 + L * L) / (2 * L), -l1, l1);
  _n.copy(vers).addScaledVector(_u, -vers.dot(_u)).normalize();
  milieu.copy(p).addScaledVector(_u, k).addScaledVector(_n, Math.sqrt(Math.max(0, l1 * l1 - k * k)));
  bout.copy(p).addScaledVector(_u, L);
}
const [_h, _d, _co, _t, _e, _k, _g, _x, _b1, _b2] = Array.from({ length: 10 }, () => V());

// Repère du mannequin : pieds à l'origine, il regarde vers +z (main droite en −x). gestes(), dans le repère du monde :
//   droite, gauche : { p, ferme } (ferme : la main y est tout de suite ; sinon elle y va en douceur), ou null (repos)
//   vise : point regardé, ou null (droit devant) ; menton : la main gauche au menton ; penche : buste (rad)
export class Mannequin {
  constructor(formes, { x, y, z, cap = 0, assise = null, pieds = M.cheville, repos = null, teinte = 0xffffff, buste = teinte, tablier = null, graine = 0, vieux = false }) {
    this.base = new THREE.Matrix4();
    this.inverse = new THREE.Matrix4();
    this.pos = V(x, y, z);
    this.cap = cap;
    this.assise = assise;
    this.pieds = pieds;
    this.repos = repos;
    this.gestes = { droite: null, gauche: null, vise: null, menton: false, penche: 0 };
    const f = (nom, t, sx, sy = sx, sz = sx) => {
      const p = formes.piece(nom, t, this.base);
      p.scale.set(sx, sy, sz);
      return p;
    };
    const membre = (r, t = teinte, tete = false) => ({ r, tige: f('tige', t, 1), bout: f('boule', t, r), debut: tete ? f('boule', t, r * 1.12) : null });
    this.tete = f('boule', teinte, M.tete * 0.86, M.tete * 1.1, M.tete);
    this.nez = f('boule', teinte, 0.018, 0.024, 0.024);
    this.cou = membre(0.042);
    this.buste = f('boule', buste, 0.2, 0.3, 0.125);
    this.bassin = assise === null ? f('boule', buste, 0.158, 0.13, 0.115) : f('boule', buste, 0.175, 0.12, 0.15);
    if (tablier !== null) this.tablier = [f('boule', tablier, 0.15, 0.24, 0.1), f('boule', tablier, 0.165, 0.3, 0.1)];
    // un vieux bon vivant : béret de travers, moustache et favoris gris, bon ventre ; [forme, place dans le repère de la tête, inclinaison]
    if (vieux) {
      const T = M.tete;
      this.coiffe = [
        [f('boule', 0x3a2c26, T * 1.22, T * 0.36, T * 1.2), V(0.018, T * 0.86, -0.012), -0.2],
        [f('boule', 0x3a2c26, 0.011, 0.016, 0.011), V(0.04, T * 1.22, -0.012), 0],
        ...[-1, 1].flatMap((c) => [
          [f('boule', 0x8f8a82, 0.037, 0.014, 0.016), V(c * 0.028, -0.042, T * 0.93), c * -0.35],
          [f('boule', 0x8f8a82, 0.02, 0.008, 0.01), V(c * 0.036, 0.034, T * 0.93), c * 0.25],
          [f('boule', 0x8f8a82, 0.017, 0.05, 0.034), V(c * T * 0.82, -0.005, -0.01), 0],
        ]),
      ];
      this.ventre = f('boule', buste, 0.195, 0.19, 0.16);
    }
    this.bras = [-1, 1].map((c) => ({ c, haut: membre(0.047, buste, true), avant: membre(0.038), main: f('boule', teinte, 0.036, 0.03, 0.052), ici: null, poignet: V() }));
    this.jambes = [-1, 1].map((c) => ({ c, haut: membre(0.07), bas: membre(0.054), pied: f('boule', teinte, 0.045, 0.045, 0.11) }));
    this.t = graine * 3.7;
    this.penche = 0.05;
    this.phase = 0;
    this.pas = 0; // 0 immobile, 1 marche
    this.regard = null;
    this.vitesse = 0;
    // humeur : rire (0 à 1), balancement sur la musique, pas de danse (par seconde), roulis du buste (rad), rebond (m)
    this.rire = 0;
    this.rit = 0;
    this.rythme = 0;
    this.temps = 0;
    this.cadence = 0;
    this.roulis = 0;
    this.saut = 0;
    // tord : 1, le buste se tourne aussi vers ce que l'on regarde (vrille, rad)
    this.tord = 0;
    this.vrille = 0;
    this.placer();
  }

  placer() {
    this.base.makeRotationY(this.cap).setPosition(this.pos);
    this.inverse.copy(this.base).invert();
  }

  monde(x, y, z, v = V()) {
    return v.set(x, y, z).applyMatrix4(this.base);
  }

  // main (monde) de la droite (-1) ou de la gauche (1)
  mainMonde(c = -1, v = V()) {
    return v.copy(this.bras[c < 0 ? 0 : 1].poignet).applyMatrix4(this.base);
  }

  teteMonde(v = V()) {
    return v.copy(this.tete.position).applyMatrix4(this.base);
  }

  bouche(v = V()) {
    return v.set(0, -0.045, M.tete + 0.05).applyQuaternion(this.tete.quaternion).add(this.tete.position).applyMatrix4(this.base);
  }

  update(dt) {
    this.t += dt;
    this.placer();
    const G = this.gestes;
    const assis = this.assise !== null;
    this.pas = damp(this.pas, this.vitesse > 0.05 ? 1 : this.cadence ? 0.5 : 0, 8, dt);
    this.rit = damp(this.rit, this.rire, 6, dt);
    this.phase += (this.vitesse / 1.15 + this.cadence) * dt * Math.PI * 2;
    const [s, c] = [Math.sin(this.phase), Math.cos(this.phase)];
    const hy = assis ? this.assise + 0.09 : M.hanche - this.pas * (0.02 + 0.02 * Math.abs(s)) + this.saut;
    const hanche = _h.set(0, hy, 0);
    const souffle = Math.sin(this.t * 1.5) * 0.004 + this.rit * Math.sin(this.t * 21) * 0.01; // le rire secoue les épaules
    const r = this.roulis + this.rythme * 0.045 * Math.sin(this.temps * Math.PI);
    const [sr, cr] = [Math.sin(r), Math.cos(r)];
    let versLui = 0;
    if (this.tord && G.vise) {
      _x.copy(G.vise).applyMatrix4(this.inverse);
      versLui = Math.atan2(_x.x, _x.z);
      // droit derrière : il garde le côté par lequel il a commencé à se retourner
      const cote = Math.sign(versLui) || 1;
      if (Math.abs(versLui) > 2.2 && this.cote && cote !== this.cote) versLui += this.cote * Math.PI * 2;
      else this.cote = cote;
    }
    this.vrille = damp(this.vrille, clamp(versLui, -0.85, 0.85) * this.tord, 5, dt);
    const [sv, cv] = [Math.sin(this.vrille), Math.cos(this.vrille)];
    const epaule = (a, k, v) => v.set(sr * Math.cos(a) * M.dos + k * M.epaule * cr * cv, hy + cr * Math.cos(a) * M.dos - k * M.epaule * sr + souffle, Math.sin(a) * M.dos - k * M.epaule * sv);
    const cibles = this.bras.map((b) => {
      const g = b.c < 0 ? G.droite : G.gauche;
      return g ? { p: g.p.clone().applyMatrix4(this.inverse), ferme: g.ferme } : null;
    });
    // se pencher juste assez pour que les mains arrivent
    let but = (assis ? 0.08 : 0.02) + G.penche + (G.menton ? 0.16 : 0) + 0.02 * Math.sin(this.t * 0.4) + this.pas * 0.05 - 0.17 * this.rit;
    cibles.forEach((g, i) => {
      if (!g) return;
      const loin = (x) => epaule(x, this.bras[i].c, _e).distanceTo(g.p);
      while (but < 1.1 && loin(but) > PORTEE * 0.96 && loin(but + 0.02) < loin(but)) but += 0.02; // inutile de se coucher pour rien
    });
    this.penche = damp(this.penche, but, cibles.some((g) => g?.ferme) ? 18 : 3, dt);
    const a = this.penche;
    const dir = _d.set(sr * Math.cos(a), cr * Math.cos(a), Math.sin(a));
    this.bassin.position.copy(hanche);
    this.buste.position.copy(hanche).addScaledVector(dir, 0.29);
    this.buste.quaternion.setFromEuler(_eul.set(a, this.vrille, -r, 'ZXY'));
    if (this.tablier) {
      this.tablier[0].position.copy(this.buste.position).add(_x.set(0, -0.06, 0.045));
      this.tablier[0].quaternion.copy(this.buste.quaternion);
      this.tablier[1].position.set(0, hy - 0.12, 0.085);
    }
    const cou = _co.copy(hanche).addScaledVector(dir, M.dos + 0.02);
    const tete = _t.copy(cou).addScaledVector(dir, 0.13).add(_x.set(0, 0.03 + souffle, 0.03));
    tendre(this.cou, cou, tete);
    this.tete.position.copy(tete);
    // regard : lacet et tangage bornés, comme un cou
    const w = G.vise ? _x.copy(G.vise).applyMatrix4(this.inverse).sub(tete) : _x.set(0, -0.08, 1);
    const lacet = clamp(this.tord ? versLui : Math.atan2(w.x, w.z), this.vrille - 1.25, this.vrille + 1.25);
    const tangage = clamp(-Math.atan2(w.y + 0.06, Math.hypot(w.x, w.z)), -0.5, 0.85);
    this.regard ??= { l: lacet, t: tangage };
    this.regard.l = damp(this.regard.l, lacet, 5, dt);
    this.regard.t = damp(this.regard.t, tangage, 5, dt);
    this.tete.quaternion.setFromEuler(_eul.set(this.regard.t - 0.36 * this.rit + this.rythme * 0.06 * Math.max(0, Math.cos(this.temps * Math.PI * 2)), this.regard.l, -r * 0.6, 'YXZ'));
    for (const [p, ou, z] of this.coiffe ?? []) {
      p.position.copy(ou).applyQuaternion(this.tete.quaternion).add(tete);
      p.quaternion.copy(this.tete.quaternion).multiply(_q.setFromAxisAngle(_z, z));
    }
    this.ventre?.position.copy(hanche).addScaledVector(dir, 0.15).add(_x.set(0, 0, 0.055));
    this.nez.position.copy(_x.set(0, -0.012, M.tete).applyQuaternion(this.tete.quaternion).add(tete));
    this.bras.forEach((b, i) => {
      const g = cibles[i];
      const ep = epaule(a, b.c, _e);
      if (g) _g.copy(g.p);
      else if (b.c > 0 && G.menton) _g.copy(tete).add(_x.set(0.03, -0.15, 0.08));
      else if (this.repos) _g.set(b.c * 0.2, this.repos.y, this.repos.z);
      else if (assis) _g.set(b.c * 0.13, hy + 0.09, 0.27); // sur les cuisses
      else _g.set(b.c * 0.25, hy - 0.03, 0.05 + b.c * s * 0.2 * this.pas); // le long du corps, en balancier
      if (!b.ici) b.ici = _g.clone();
      else if (g?.ferme) b.ici.copy(_g);
      else {
        // en douceur, jamais plus vite que 4,5 m/s
        const d = b.ici.distanceTo(_g);
        b.ici.lerp(_g, Math.min(1 - Math.exp((g || assis ? -6 : -10) * dt), (4.5 * dt) / (d || 1)));
      }
      plier(ep, b.ici, M.bras, M.avant, _x.set(b.c * 0.6, -1, -0.3), _k, b.poignet);
      tendre(b.haut, ep, _k);
      tendre(b.avant, _k, b.poignet);
      b.main.position.copy(b.poignet).addScaledVector(_u, 0.02);
      b.main.quaternion.setFromUnitVectors(_b1.set(0, 0, 1), _u);
    });
    for (const j of this.jambes) {
      const p = _b1.set(j.c * 0.09, hy, 0);
      const pied = assis ? _b2.set(j.c * 0.12, this.pieds + (j.c < 0 ? this.rythme * 0.022 * Math.max(0, Math.sin(this.temps * Math.PI * 2)) : 0), M.cuisse - 0.06) : _b2.set(j.c * 0.1, M.cheville + Math.max(0, j.c * c) * 0.09 * this.pas, j.c * s * 0.24 * this.pas);
      plier(p, pied, M.cuisse, M.tibia, _x.set(0, assis ? 1 : 0, 1), _k, _g);
      tendre(j.haut, p, _k);
      tendre(j.bas, _k, _g);
      j.pied.position.set(_g.x, _g.y - 0.025, _g.z + 0.05);
    }
  }
}
const _eul = new THREE.Euler(0, 0, 0, 'YXZ');

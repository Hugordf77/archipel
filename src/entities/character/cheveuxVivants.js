// Cheveux vivants du joueur (06/12/2026) : les mèches affichées de la coupe PER-026 suivent leurs courbes guides
// simulées (mechesSim.js), comme un « groom » d'Unreal. Les sommets des mèches sont déplacés sur le processeur,
// dans la pose de liaison du maillage : l'image, l'encre et l'ombre portée (qui a son propre matériau) bougent
// ensemble. Au calme, les sommets sont exactement ceux du modèle : la coupe ne change pas.
// Les os des cheveux (HAIR_A à HAIR_D) restent droits tant que la simulation tourne ; bascule `meches`
// (reglagesPerso.js) : 0 rend les ressorts par groupe d'avant (cheveux.js).
import * as THREE from 'three';
import { creerMeches, pasMeches, poserBoule, NOEUDS } from './mechesSim.js';
import { Filaments, filsCoupe } from './filaments.js';
import { PERSO } from './reglagesPerso.js';
import { boneToRoot } from '../locomotion/rig.js';
import { B, REST, HC, GABARIT, versReel } from '../../models/personnage/index.js';
import { MECHES_LISTE, MECHE_CODE, CAP, NUQUE, mechePoint, mecheTangente, donneesMeches } from '../../models/personnage/coupes/index.js';

const PART_POSE = 0.5; // part du mouvement de la pose (foulée, hochement) ressentie, comme cheveux.js RESSORT.pose
const PEAU = 0.01; // m : demi-épaisseur des mèches, ajoutée au crâne

const _v = new THREE.Vector3();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _mT = new THREE.Matrix4();
const _mI = new THREE.Matrix4();
const AXES = ['x', 'y', 'z'];
// lames sous les filaments : part gardée de leur section, et de leur couleur (sous-couche à l'ombre des cheveux)
const SOUS = { section: 0.72, ton: 0.62 };

// volumes de la tête, fixes dans son repère (origine au pivot)
function volumesTete() {
  const F = GABARIT.FACE;
  const loc = (p) => versReel(B.HEAD, p).map((v, i) => v - REST[B.HEAD][i]);
  const o = F.forme?.oreille;
  const out = [
    { c: loc([0, HC, 0]), r: [F.R * F.SX + PEAU, F.R * F.SY + PEAU, F.R + PEAU] },
    { c: loc(CAP.c), r: CAP.r },
    { c: loc(NUQUE.c), r: NUQUE.r },
  ];
  if (o) for (const s of [-1, 1]) out.push({ c: loc([s * o.x * F.R * F.SX, HC + o.y, o.z]), r: [o.r * 0.55, o.r, o.r * 0.8] }); // (tete.js, oreilles)
  return out;
}

// boules du corps : os, centre (dessin), rayon
const CORPS = [
  [B.TORSO, [0, 0.9, 0], 0.145],
  [B.TORSO, [0, 1.0, 0], 0.13],
  [B.TORSO, [0.16, 1.02, 0], 0.07],
  [B.TORSO, [-0.16, 1.02, 0], 0.07],
  [B.NECK, [0, 1.09, 0], 0.075],
];

// Mèches simulées dans le repère de la tête : ce que la tête et le corps leur font sentir (commun à la coupe dessinée,
// ci-dessous, et à celle du modèle renforcé, chevelureModele.js)
export class ChevelureSimulee {
  // repos : nœuds des mèches (repère de l'os HEAD, NOEUDS par mèche) ; groupes : leur groupe (mechesSim.js)
  preparer(ch, repos, groupes) {
    this.ch = ch;
    this.corps = CORPS.map(([os, c, r]) => {
      const p = versReel(os, c);
      return { os, c: p.map((v, k) => v - REST[os][k]), repos: p.map((v, k) => v - REST[B.HEAD][k]), r: (r * GABARIT.corps) / (GABARIT.tete?.[1] ?? 1) };
    });
    this.sim = creerMeches(repos, groupes, {
      ellipsoides: volumesTete(),
      boules: this.corps.map((b) => ({ c: b.repos, r: b.r })),
    });
    this.tete = new THREE.Vector3();
    this.racine = new THREE.Vector3();
    this.mTete = new THREE.Matrix4();
    this.qTete = [0, 0, 0, 1];
    this.dep = [0, 0, 0];
    this.vu = false;
    this.actif = true;
  }

  // dt (s), temps (s), vent du monde [x, y, z] (m/s), vel : vitesse du moteur (m/s, monde), si elle est connue
  avancer(dt, temps, vent, vel = null) {
    const ch = this.ch;
    const rp = ch.root.position;
    const rq = ch.root.quaternion;
    this.actif = true;
    boneToRoot(ch._rig, B.HEAD, this.mTete).decompose(_p, _q, _s);
    _q.premultiply(rq);
    _p.applyQuaternion(rq);
    // première image ou téléportation : tout à la coiffure
    if (!this.vu || rp.distanceToSquared(this.racine) > 4) {
      this.sim.pret = false;
      this.vu = true;
      this.tete.copy(_p);
      this.racine.copy(rp);
    }
    // déplacement ressenti : la racine (vitesse du moteur, sans les à-coups de l'interpolation) et une part de
    // la pose
    for (let k = 0; k < 3; k++) {
      const a = AXES[k];
      this.dep[k] = (vel ? vel[a] * dt : rp[a] - this.racine[a]) + (_p[a] - this.tete[a]) * PART_POSE;
    }
    this.tete.copy(_p);
    this.racine.copy(rp);
    _q.toArray(this.qTete);
    _mI.copy(this.mTete).invert();
    let os = -1;
    for (let i = 0; i < this.corps.length; i++) {
      const b = this.corps[i];
      if (b.os !== os) {
        boneToRoot(ch._rig, b.os, _mT);
        _mT.premultiply(_mI);
        os = b.os;
      }
      _v.fromArray(b.c).applyMatrix4(_mT);
      poserBoule(this.sim, i, _v.x, _v.y, _v.z);
    }
    pasMeches(this.sim, this.qTete, this.dep, vent, temps, dt);
  }

  // vitesse de l'air ressentie par la tête (m/s)
  air(vent, dt) {
    const i = dt > 1e-4 ? 1 / dt : 0;
    return Math.hypot(vent[0] - this.dep[0] * i, vent[1] - this.dep[1] * i, vent[2] - this.dep[2] * i);
  }
}

export class CheveuxVivants extends ChevelureSimulee {
  // ch : le personnage, sa géométrie déjà construite (mesh.geometry, pose de liaison)
  constructor(ch) {
    super();
    const g = ch.mesh.geometry;
    this.geo = g;
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const sw = g.attributes.aSway.array;
    const meche = (i) => Math.floor(sw[i] - MECHE_CODE.base + MECHE_CODE.eps);

    // mèches présentes (sous le bob, seules les mèches couchées le sont), dans l'ordre de la coupe
    const presentes = new Set();
    for (let i = 0; i < pos.count; i++) if (sw[i] >= MECHE_CODE.base) presentes.add(meche(i));
    this.liste = [...presentes].sort((a, b) => a - b);
    const local = new Map(this.liste.map((m, i) => [m, i]));

    // le maillage n'est pas indexé : chaque sommet est calculé une fois, puis recopié
    const uniques = new Map();
    const table = new Map();
    const sommets = []; // sommet du maillage, sommet unique
    const base = [];
    const normales = [];
    const anneau = [];
    this.anneaux = [];
    this.min = Infinity;
    this.max = -1;
    for (let i = 0; i < pos.count; i++) {
      if (sw[i] < MECHE_CODE.base) continue;
      const m = meche(i);
      const t = Math.max(0, sw[i] - MECHE_CODE.base - m);
      const x = [pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i)];
      const cle = `${m}|${x.map((v) => v.toFixed(5)).join()}`;
      let u = uniques.get(cle);
      if (u === undefined) {
        uniques.set(cle, (u = anneau.length));
        anneau.push(this.anneau(table, m, local.get(m), t));
        base.push(x[0], x[1], x[2]);
        normales.push(x[3], x[4], x[5]);
      }
      sommets.push(i, u);
      this.min = Math.min(this.min, i);
      this.max = Math.max(this.max, i);
    }
    this.sommets = Int32Array.from(sommets);
    this.uAnneau = Int32Array.from(anneau);
    this.uBase = Float32Array.from(base);
    this.uN = Float32Array.from(normales);
    this.uP2 = Float32Array.from(base);
    this.uN2 = Float32Array.from(normales);
    // par anneau : rotation (matrice 3 × 3) et centre déplacé
    this.rot = new Float32Array(this.anneaux.length * 9);
    this.cen = new Float32Array(this.anneaux.length * 3);

    const repos = [];
    for (const m of this.liste) {
      for (let i = 0; i < NOEUDS; i++) {
        const p = versReel(B.HEAD, mechePoint(MECHES_LISTE[m].s, i / (NOEUDS - 1)).toArray());
        for (let k = 0; k < 3; k++) repos.push(p[k] - REST[B.HEAD][k]);
      }
    }
    this.preparer(ch, repos, this.liste.map((m) => MECHES_LISTE[m].groupe));
    this.donnees = donneesMeches();
    pos.setUsage(THREE.DynamicDrawUsage);
    nor.setUsage(THREE.DynamicDrawUsage);
    this.fils = null;
  }

  // filaments (filaments.js ; bascule `fils`) : créés à la première image où ils sont demandés
  majFils() {
    const veut = PERSO.fils > 0;
    if (veut && !this.fils) this.fils = new Filaments(this.ch, filsCoupe(this.ch, this.sim, this.liste));
    if (this.fils) this.fils.mesh.visible = veut;
    this.ch.mat.uniforms.uSousFils.value = veut ? SOUS.ton : 1;
    return veut;
  }

  // anneau (mèche, t) : centre et tangente de repos, place entre les nœuds
  anneau(table, m, loc, t) {
    const cle = `${m}|${t.toFixed(4)}`;
    let a = table.get(cle);
    if (a === undefined) {
      const { s } = MECHES_LISTE[m];
      const x = Math.min(NOEUDS - 1 - 1e-6, t * (NOEUDS - 1));
      const h = 1e-3;
      table.set(cle, (a = this.anneaux.length));
      this.anneaux.push({
        o: loc * NOEUDS,
        i: Math.floor(x),
        f: x - Math.floor(x),
        c: versReel(B.HEAD, mechePoint(s, t).toArray()),
        T: mecheTangente(s, t).toArray(),
        // vitesse de parcours de la courbe (m par unité de t)
        v: mechePoint(s, t + h).distanceTo(mechePoint(s, t - h)) / (2 * h),
      });
    }
    return a;
  }

  update(dt, temps, vent, vel = null) {
    this.avancer(dt, temps, vent, vel);
    const fils = this.majFils();
    this.poser(fils ? SOUS.section : 1);
    if (fils) this.fils.update(this.sim.p, this.air(vent, dt), dt);
  }

  // porte les nœuds simulés aux sommets affichés et aux mèches guides du shader (sens des brins) ; k : part gardée
  // de la section des lames
  poser(k1 = 1) {
    const { p, repos } = this.sim;
    const E = NOEUDS - 1;
    const R = this.rot;
    const C = this.cen;
    for (let a = 0; a < this.anneaux.length; a++) {
      const A = this.anneaux[a];
      const { i, f } = A;
      const o1 = (A.o + i) * 3;
      const f2 = f * f;
      const f3 = f2 * f;
      let tx = 0;
      let ty = 0;
      let tz = 0;
      for (let k = 0; k < 3; k++) {
        // écart des nœuds à la coiffure, interpolé (Catmull-Rom) : valeur et dérivée le long de la mèche
        const o = o1 + k;
        const d1 = p[o] - repos[o];
        const d2 = p[o + 3] - repos[o + 3];
        const d0 = i > 0 ? p[o - 3] - repos[o - 3] : 0;
        const d3 = i + 2 <= E ? p[o + 6] - repos[o + 6] : 2 * d2 - d1;
        const c1 = (d2 - d0) / 2;
        const c2 = d0 - 2.5 * d1 + 2 * d2 - 0.5 * d3;
        const c3 = (d3 - d0) / 2 + 1.5 * (d1 - d2);
        C[a * 3 + k] = A.c[k] + d1 + c1 * f + c2 * f2 + c3 * f3;
        const T = A.T[k] * A.v + (c1 + 2 * c2 * f + 3 * c3 * f2) * E;
        if (k === 0) tx = T;
        else if (k === 1) ty = T;
        else tz = T;
      }
      const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      tx /= l;
      ty /= l;
      tz /= l;
      // rotation la plus courte de la tangente de repos vers la nouvelle
      const [sx, sy, sz] = A.T;
      const c = sx * tx + sy * ty + sz * tz;
      const wx = sy * tz - sz * ty;
      const wy = sz * tx - sx * tz;
      const wz = sx * ty - sy * tx;
      const h = 1 / Math.max(0.05, 1 + c);
      const r = a * 9;
      R[r] = c + wx * wx * h;
      R[r + 1] = wx * wy * h - wz;
      R[r + 2] = wx * wz * h + wy;
      R[r + 3] = wx * wy * h + wz;
      R[r + 4] = c + wy * wy * h;
      R[r + 5] = wy * wz * h - wx;
      R[r + 6] = wx * wz * h - wy;
      R[r + 7] = wy * wz * h + wx;
      R[r + 8] = c + wz * wz * h;
    }
    const { uAnneau, uBase, uN, uP2, uN2 } = this;
    for (let u = 0; u < uAnneau.length; u++) {
      const a = uAnneau[u];
      const c = this.anneaux[a].c;
      const o = u * 3;
      const x = (uBase[o] - c[0]) * k1;
      const y = (uBase[o + 1] - c[1]) * k1;
      const z = (uBase[o + 2] - c[2]) * k1;
      for (let k = 0; k < 3; k++) {
        const j = a * 9 + k * 3;
        uP2[o + k] = C[a * 3 + k] + R[j] * x + R[j + 1] * y + R[j + 2] * z;
        uN2[o + k] = R[j] * uN[o] + R[j + 1] * uN[o + 1] + R[j + 2] * uN[o + 2];
      }
    }
    this.ecrire(uP2, uN2);
    this.guides(true);
  }

  // écrit les sommets uniques dans le maillage et n'envoie à la carte graphique que la plage des mèches
  ecrire(P, N) {
    const { sommets } = this;
    const pos = this.geo.attributes.position;
    const nor = this.geo.attributes.normal;
    const pa = pos.array;
    const na = nor.array;
    for (let i = 0; i < sommets.length; i += 2) {
      const a = sommets[i] * 3;
      const b = sommets[i + 1] * 3;
      pa[a] = P[b];
      pa[a + 1] = P[b + 1];
      pa[a + 2] = P[b + 2];
      na[a] = N[b];
      na[a + 1] = N[b + 1];
      na[a + 2] = N[b + 2];
    }
    for (const at of [pos, nor]) {
      at.clearUpdateRanges();
      at.addUpdateRange(this.min * 3, (this.max - this.min + 1) * 3);
      at.needsUpdate = true;
    }
  }

  // Sens des brins (uMeches, shaders/cheveux.js) : la tangente du shader est axe · L + x · 6k t(1 − t) − z · 2b t.
  // La dérivée de l'écart, nulle au pied, s'y ajoute dans les deux derniers termes : valeurs à mi-longueur et à
  // la pointe.
  guides(vivant) {
    const cible = this.ch.mat.uniforms.uMeches.value;
    const { p, repos } = this.sim;
    const E = NOEUDS - 1;
    const mi = E >> 1;
    for (let loc = 0; loc < this.liste.length; loc++) {
      const m = this.liste[loc];
      const m1 = this.donnees[m * 4 + 1];
      const m2 = this.donnees[m * 4 + 2];
      const u1 = cible[m * 4 + 1].fromArray(m1);
      const u2 = cible[m * 4 + 2].fromArray(m2);
      if (!vivant) continue;
      const o = loc * NOEUDS * 3;
      const ecart = (i, k) => p[o + i * 3 + k] - repos[o + i * 3 + k];
      for (let k = 0; k < 3; k++) {
        const bout = (ecart(E, k) - ecart(E - 1, k)) * E;
        const milieu = ((ecart(mi + 1, k) - ecart(mi - 1, k)) * E) / 2;
        u1[AXES[k]] += ((milieu - bout / 2) * 4) / (6 * m1[3]);
        u2[AXES[k]] -= bout / (2 * m2[3]);
      }
    }
  }

  // rend les mèches du modèle (bascule coupée) ; la simulation repartira de la coiffure
  rendre() {
    if (!this.actif) return;
    this.actif = false;
    this.vu = false;
    this.ecrire(this.uBase, this.uN);
    this.guides(false);
    if (this.fils) this.fils.mesh.visible = false;
    this.ch.mat.uniforms.uSousFils.value = 1;
  }

  dispose() {
    this.fils?.dispose();
    this.fils = null;
  }
}

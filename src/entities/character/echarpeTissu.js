// Écharpe en vrai tissu (personnage aventurier) : les deux pans, autrefois des plaques rigides sur des os à
// ressort (cheveux.js, PAN), deviennent des rubans simulés (tissu.js) : épinglés au nœud, ils tombent sous
// leur poids, se plient, battent et claquent au vent, traînent à la course, glissent sur le dos, l'épaule
// et le sac. Forme de repos : celle des pans dessinés (models/personnage/corps/index.js, PANS), portée au
// squelette ; les pans rigides du maillage sont repliés dans le nœud (os SCARF et SCARF_B à l'échelle nulle).
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { creerRuban, pasTissu } from './tissu.js';
import { FACE } from './face.js';
import { CLOTH_COLORS, defaultAvatar } from './avatar.js';
import { PansModele } from './pansModele.js';
import { B, ID, HC, GABARIT, versReel, tint, VOLUMES } from '../../models/personnage/index.js';
import { MAT } from '../../models/personnage/commun.js';

const LIGNES = 9; // le long du pan (la première est épinglée dans le nœud)
const COLONNES = 3; // en travers : les bords et le milieu (le pan peut se creuser et se plier en long)

// Forme de repos d'un pan (repère de dessin), même construction que panFlottant : du pivot vers dir sur L,
// un peu bombé et vrillé, de plus en plus large ; bout en deux pointes (les bords dépassent, le milieu
// recule : l'encoche)
function reposPan(pivot, { dir, L, w, pointes, vrille }) {
  const d = new THREE.Vector3(...dir).normalize();
  const nr0 = new THREE.Vector3(0, 0, -1).addScaledVector(d, d.z).normalize();
  const P0 = new THREE.Vector3(...pivot);
  const out = [];
  for (let i = 0; i < LIGNES; i++) {
    const t = i / (LIGNES - 1);
    const nr = nr0.clone().applyAxisAngle(d, vrille * t);
    const wv = new THREE.Vector3().crossVectors(d, nr).normalize();
    const c = P0.clone().addScaledVector(d, L * t).addScaledVector(nr, 0.012 * Math.sin(Math.PI * t)).addScaledVector(wv, 0.012 * t * t);
    const W = w * (0.35 + 0.65 * Math.sqrt(t));
    for (let k = 0; k < COLONNES; k++) {
      const s = k - 1;
      const p = c.clone().addScaledVector(wv, s * W);
      if (i === LIGNES - 1) p.addScaledVector(d, s === 0 ? -0.006 : pointes[s < 0 ? 0 : 1]);
      out.push(p.x, p.y, p.z);
    }
  }
  return out;
}

// Étoffe affichée : la trame simulée (9 × 3) est lissée en une nappe plus fine, plissée en long depuis la bague de cuir
// (planche du 06/12/2026), bordée de franges. Pour chaque sommet : douze particules et leurs parts.
const NL = 22; // rangs le long du pan
const NC = 13; // en travers
const FRANGES = 13;
const L_FRANGE = 0.024; // m
const lisse = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function trame() {
  const os = new Uint16Array(NL * NC * 12);
  const part = new Float32Array(NL * NC * 12);
  for (let l = 0; l < NL; l++) {
    const x = (l / (NL - 1)) * (LIGNES - 1);
    const i = Math.min(LIGNES - 2, Math.floor(x));
    const f = x - i;
    // Catmull-Rom le long, parabole en travers
    const wl = [(-f + 2 * f * f - f ** 3) / 2, (2 - 5 * f * f + 3 * f ** 3) / 2, (f + 4 * f * f - 3 * f ** 3) / 2, (-f * f + f ** 3) / 2];
    for (let c = 0; c < NC; c++) {
      const s = -1 + (2 * c) / (NC - 1);
      const wc = [(s * (s - 1)) / 2, 1 - s * s, (s * (s + 1)) / 2];
      for (let a = 0; a < 4; a++) {
        const li = Math.min(LIGNES - 1, Math.max(0, i - 1 + a));
        for (let b = 0; b < COLONNES; b++) {
          const k = (l * NC + c) * 12 + a * 3 + b;
          os[k] = li * COLONNES + b;
          part[k] = wl[a] * wc[b];
        }
      }
    }
  }
  return { os, part };
}
const TRAME = trame();
// hauteur du pli (−1 à 1) et profondeur des plis (m) à la place (s en travers, t le long) du pan g
const pli = (s, t, g) => Math.cos(s * 8.5 + 0.8 * Math.sin(3 * t) + g);
const profondeur = (t) => (0.003 + 0.0065 * lisse(0, 0.3, t)) * (1 - 0.45 * t);

// géométrie d'un pan : nappe, puis franges (un ruban de deux tronçons chacune)
function etoffe(g, L, w) {
  const n = NL * NC + FRANGES * 5;
  const geo = new THREE.BufferGeometry();
  const dyn = () => new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', dyn());
  geo.setAttribute('normal', dyn());
  const repos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const idx = [];
  for (let l = 0; l < NL; l++) {
    for (let c = 0; c < NC; c++) {
      const i = l * NC + c;
      const s = -1 + (2 * c) / (NC - 1);
      const t = l / (NL - 1);
      repos.set([s * w, t * L, 0], i * 3);
      // creux des plis et sortie de la bague plus sombres
      col.fill(1 - 0.16 * (1 - Math.abs(pli(s, t, g))) * (1 - t) - 0.3 * lisse(0.16, 0, t), i * 3, i * 3 + 3);
      if (l < NL - 1 && c < NC - 1) idx.push(i, i + NC, i + 1, i + 1, i + NC, i + NC + 1);
    }
  }
  for (let k = 0; k < FRANGES; k++) {
    const o = NL * NC + k * 5;
    for (let j = 0; j < 5; j++) {
      repos.set([(-1 + (2 * k) / (FRANGES - 1)) * w + (j % 2) * 0.003, L + 0.01 * (j >> 1), 0], (o + j) * 3);
      col.fill(0.94, (o + j) * 3, (o + j) * 3 + 3);
    }
    idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3, o + 2, o + 4, o + 3);
  }
  geo.setAttribute('aRepos', new THREE.BufferAttribute(repos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(n).fill(-MAT.laine), 1));
  geo.setIndex(idx);
  return geo;
}

// pose l'étoffe sur la trame simulée
function drape(geo, ruban, g) {
  const p = geo.attributes.position.array;
  const nr = geo.attributes.normal.array;
  const { os, part } = TRAME;
  for (let i = 0; i < NL * NC; i++) {
    let x = 0, y = 0, z = 0, u = 0, v = 0, w = 0;
    for (let k = i * 12; k < i * 12 + 12; k++) {
      const o = os[k] * 3;
      const f = part[k];
      x += ruban.p[o] * f;
      y += ruban.p[o + 1] * f;
      z += ruban.p[o + 2] * f;
      u += ruban.nrm[o] * f;
      v += ruban.nrm[o + 1] * f;
      w += ruban.nrm[o + 2] * f;
    }
    const t = Math.floor(i / NC) / (NL - 1);
    const h = (profondeur(t) * pli(-1 + (2 * (i % NC)) / (NC - 1), t, g)) / (Math.hypot(u, v, w) || 1);
    p[i * 3] = x + u * h;
    p[i * 3 + 1] = y + v * h;
    p[i * 3 + 2] = z + w * h;
  }
  // franges : elles prolongent le bord, chacune un peu de travers, et retombent
  const bord = (NL - 1) * NC;
  for (let k = 0; k < FRANGES; k++) {
    const a = bord + Math.round((k * (NC - 1)) / (FRANGES - 1));
    const b = k < FRANGES - 1 ? a + 1 : a - 1;
    const e = k < FRANGES - 1 ? 1 : -1;
    const o = (NL * NC + k * 5) * 3;
    const d = [0, 1, 2].map((j) => p[a * 3 + j] - p[(a - NC) * 3 + j]);
    const c = [0, 1, 2].map((j) => (p[b * 3 + j] - p[a * 3 + j]) * e);
    const ld = L_FRANGE / (Math.hypot(...d) || 1);
    const lc = 0.0022 / (Math.hypot(...c) || 1);
    const biais = Math.sin(k * 2.4 + g) * 1.6;
    const long = 0.85 + 0.25 * Math.sin(k * 5.1 + g * 3);
    for (let j = 0; j < 3; j++) {
      const bas = j === 1 ? -0.004 : 0;
      const m = p[a * 3 + j] + d[j] * ld * 0.5 * long + c[j] * lc * biais * 0.5 + bas * 0.3;
      const f = p[a * 3 + j] + d[j] * ld * long + c[j] * lc * biais + bas;
      p[o + j] = p[a * 3 + j] - c[j] * lc;
      p[o + 3 + j] = p[a * 3 + j] + c[j] * lc;
      p[o + 6 + j] = m - c[j] * lc * 0.8;
      p[o + 9 + j] = m + c[j] * lc * 0.8;
      p[o + 12 + j] = f;
    }
  }
  // normales de la nappe plissée ; les franges prennent celle du bord
  for (let l = 0; l < NL; l++) {
    for (let c = 0; c < NC; c++) {
      const i = l * NC + c;
      const G = (l * NC + Math.max(c - 1, 0)) * 3;
      const D = (l * NC + Math.min(c + 1, NC - 1)) * 3;
      const H = (Math.max(l - 1, 0) * NC + c) * 3;
      const K = (Math.min(l + 1, NL - 1) * NC + c) * 3;
      const ux = p[D] - p[G], uy = p[D + 1] - p[G + 1], uz = p[D + 2] - p[G + 2];
      const vx = p[K] - p[H], vy = p[K + 1] - p[H + 1], vz = p[K + 2] - p[H + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      const q = Math.hypot(x, y, z) || 1;
      nr[i * 3] = x / q;
      nr[i * 3 + 1] = y / q;
      nr[i * 3 + 2] = z / q;
    }
  }
  for (let k = 0; k < FRANGES; k++) {
    const a = (bord + Math.round((k * (NC - 1)) / (FRANGES - 1))) * 3;
    for (let j = 0; j < 5; j++) for (let m = 0; m < 3; m++) nr[(NL * NC + k * 5 + j) * 3 + m] = nr[a + m];
  }
  geo.attributes.position.needsUpdate = true;
  geo.attributes.normal.needsUpdate = true;
}

const _v = new THREE.Vector3();

export class EcharpeTissu {
  // ch : le personnage (mesh, bones, root) ; av : son apparence (couleur de l'accessoire, sac) ; modele : le modèle
  // renforcé (persoModele.js), dont les pans sculptés suivent alors la trame simulée ; sinon l'étoffe dessinée ci-dessus
  constructor(ch, av, modele = null) {
    this.ch = ch;
    this.sac = av.back === 'sac';
    const R = GABARIT.dessin.REST;
    const ac = CLOTH_COLORS[av.accessoryColor];
    const { PANS, SAC } = VOLUMES;
    this.sculptes = modele && new PansModele(modele, ac, CLOTH_COLORS[defaultAvatar().accessoryColor]);
    this.pans = PANS.map((pan, i) => {
      if (modele) return { os: pan.os, ruban: creerRuban(modele.pans[i], LIGNES, COLONNES), mesh: this.sculptes.mesh };
      const repos = reposPan(R[pan.os], pan);
      for (let j = 0; j < repos.length; j += 3) {
        const r = versReel(pan.os, [repos[j], repos[j + 1], repos[j + 2]]);
        repos[j] = r[0];
        repos[j + 1] = r[1];
        repos[j + 2] = r[2];
      }
      const ruban = creerRuban(repos, LIGNES, COLONNES);
      const geo = etoffe(i + 1, pan.L * GABARIT.corps, pan.w * GABARIT.corps);
      // mêmes ids d'encre que les pans dessinés (corps/index.js, ENC.pan), lumière et netteté du joueur
      const mat = toonMaterial({ color: i ? tint(ac, 0.93) : ac, id: i ? ID.body : ID.head, outline: 0.5, rim: 1.25, pigment: 0.35, character: true, plis: true, vertexColors: true, side: THREE.DoubleSide });
      mat.defines.TISSU_LIBRE = ''; // motif de la laine posé à plat sur l'étoffe (aRepos)
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `echarpe-pan-${i}`;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.layers.enable(LAYER_SHADOW);
      return { os: pan.os, ruban, mesh };
    });
    // sphères du corps (repère de dessin, par os) : torse en trois boules, épaules, tête ; sac s'il est porté
    const S = (os, p, r) => ({ os, c: versReel(os, p), r: r * (os === B.HEAD ? GABARIT.tete?.[1] ?? 1 : GABARIT.corps) });
    this.spheres = [
      S(B.TORSO, [0, 0.82, 0], 0.16),
      S(B.TORSO, [0, 0.92, 0], 0.16),
      S(B.TORSO, [0, 1.0, 0], 0.14),
      S(B.TORSO, [0.17, 1.03, 0], 0.075),
      S(B.TORSO, [-0.17, 1.03, 0], 0.075),
      S(B.HEAD, [0, HC, 0], FACE.R * 1.08),
    ];
    if (this.sac) {
      this.spheres.push(S(B.BAG, [0.06, SAC.c[1], SAC.c[2]], 0.095), S(B.BAG, [-0.06, SAC.c[1], SAC.c[2]], 0.095), S(B.BAG, [0, SAC.c[1] + 0.07, SAC.c[2] + 0.01], 0.085));
    }
    this._mats = new Map();
    this._sph = this.spheres.map(() => [0, 0, 0, 0]);
  }

  // repère de liaison → monde pour un os (le calcul de l'habillage, fait ici sur le processeur)
  matrice(os) {
    const mesh = this.ch.mesh;
    const sk = mesh.skeleton;
    let m = this._mats.get(os);
    if (!m) this._mats.set(os, (m = new THREE.Matrix4()));
    return m.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse).multiply(sk.bones[os].matrixWorld).multiply(sk.boneInverses[os]).multiply(mesh.bindMatrix);
  }

  // dt (s), temps (s), vent du monde [x, y, z] (m/s)
  update(dt, temps, vent) {
    const ch = this.ch;
    // les maillages vont dans la scène (repère du monde), au premier passage où le personnage y est ; hors
    // de toute scène (tests, catalogue avant affichage), le tissu avance quand même
    if (!this.pans[0].mesh.parent) {
      let top = ch.root;
      while (top.parent) top = top.parent;
      if (top !== ch.root) for (const p of this.pans) top.add(p.mesh);
    }
    // pans dessinés repliés dans le nœud (remplacés par les rubans)
    for (const p of this.pans) ch.bones[p.os].scale.setScalar(1e-4);
    ch.root.updateMatrixWorld(true);
    this.spheres.forEach((s, i) => {
      _v.fromArray(s.c).applyMatrix4(this.matrice(s.os));
      const o = this._sph[i];
      o[0] = _v.x;
      o[1] = _v.y;
      o[2] = _v.z;
      o[3] = s.r;
    });
    const M = this.matrice(B.TORSO).elements;
    for (const [i, p] of this.pans.entries()) {
      pasTissu(p.ruban, { M, vent, temps, spheres: this._sph, dt });
      if (this.sculptes) this.sculptes.poser(i, p.ruban.p);
      else drape(p.mesh.geometry, p.ruban, p.os === B.SCARF ? 1 : 2);
    }
  }

  // retire les rubans et rend les pans dessinés
  dispose() {
    if (this.sculptes) {
      this.sculptes.dispose();
      for (const p of this.pans) this.ch.bones[p.os].scale.setScalar(1);
      return;
    }
    for (const p of this.pans) {
      p.mesh.parent?.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      this.ch.bones[p.os].scale.setScalar(1);
    }
  }
}

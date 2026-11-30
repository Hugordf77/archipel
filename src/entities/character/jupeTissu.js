// Jupe et robe en vrai tissu (chantier « cheveux et vêtements vivants », étape B1, 28/11/2026 ; bascule
// pipeline.settings.tissus, reglagesPerso.js). Avant : un cône rigide (profil tourné) sur l'os SKIRT, monté sur
// un pendule (cheveux.js, JUPE). Maintenant :
//   - une cage de 5 lignes × 12 colonnes de particules en anneau (tissuSim.js), la ligne de la taille épinglée
//     au bassin, les autres rappelées doucement vers la forme de la jupe (elle garde sa coupe trapèze), avec
//     gravité, vent du monde et inertie (elle traîne à la course, se soulève au saut, tourne en retard au
//     demi-tour) ;
//   - collisions sur des capsules des jambes (cuisses, tibias), rayons mesurés sur le maillage : jamais de jupe
//     dans les jambes ;
//   - le maillage dessiné reprend les sommets de la jupe du personnage (couleurs, plis modelés, encre, matières),
//     chacun posé dans le repère local de la cage (le long, en travers, hors de la surface) : la forme et les
//     plis suivent le tissu ; les plis modelés se creusent là où la cage se tasse (plis dynamiques) ;
//   - la jupe rigide d'origine est repliée dans le bassin (os SKIRT à l'échelle nulle, comme les pans dessinés
//     de l'écharpe).
// Pas d'allocation par image : tableaux et matrices créés une fois.
import * as THREE from 'three';
import { LAYER_SHADOW } from '../../core/globals.js';
import { creerTissu, poserCapsule, pasTissuSim } from './tissuSim.js';
import { B, REST } from '../../models/personnage/index.js';

export const CAGE = { lignes: 5, colonnes: 12, rappel: [0, 0.07, 0.04, 0.028, 0.02], gainPli: 2.5 };
// capsules des jambes : [os, os du bout du segment]
const JAMBES = [[B.THIGH_L, B.SHIN_L], [B.SHIN_L, B.FOOT_L], [B.THIGH_R, B.SHIN_R], [B.SHIN_R, B.FOOT_R]];
const TAU = Math.PI * 2;

// distance d'un point au segment [a, b] (tableaux [x, y, z])
function distSegment(px, py, pz, a, b) {
  const ex = b[0] - a[0];
  const ey = b[1] - a[1];
  const ez = b[2] - a[2];
  const s = Math.min(1, Math.max(0, ((px - a[0]) * ex + (py - a[1]) * ey + (pz - a[2]) * ez) / (ex * ex + ey * ey + ez * ez || 1e-9)));
  return Math.hypot(px - a[0] - ex * s, py - a[1] - ey * s, pz - a[2] - ez * s);
}

export class JupeTissu {
  // ch : le personnage (mesh, bones, mat), dont le maillage vient d'être construit avec une jupe ou une robe
  constructor(ch) {
    this.ch = ch;
    const g = ch.mesh.geometry;
    const pos = g.attributes.position;
    const si = g.attributes.skinIndex;
    // triangles de la jupe (les trois sommets sur l'os SKIRT ; géométrie sans index)
    const tris = [];
    for (let i = 0; i + 2 < pos.count; i += 3) {
      if (si.getX(i) === B.SKIRT && si.getX(i + 1) === B.SKIRT && si.getX(i + 2) === B.SKIRT) tris.push(i);
    }
    const nv = tris.length * 3;
    this.nv = nv;
    const geo = new THREE.BufferGeometry();
    const copie = (nom, k) => {
      const src = g.attributes[nom];
      const out = new Float32Array(nv * k);
      tris.forEach((i0, t) => {
        for (let v = 0; v < 3; v++) for (let c = 0; c < k; c++) out[(t * 3 + v) * k + c] = src.array[(i0 + v) * k + c];
      });
      return out;
    };
    const repos = copie('position', 3);
    this.reposV = repos;
    geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(repos), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(copie('normal', 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (const [nom, k] of [['color', 3], ['aId', 1], ['aTint', 1], ['aSway', 1]]) if (g.attributes[nom]) geo.setAttribute(nom, new THREE.BufferAttribute(copie(nom, k), k));
    // même matériau que le corps (lumière, encre, tricot ou jean) ; sans habillage : programme sans squelette
    this.mesh = new THREE.Mesh(geo, ch.mat);
    this.mesh.name = 'jupe-tissu';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.layers.enable(LAYER_SHADOW);

    // --- cage : anneaux de la taille à l'ourlet, autour de l'axe de l'os SKIRT ---
    const [px, , pz] = REST[B.SKIRT];
    let yHaut = -Infinity;
    let yBas = Infinity;
    for (let i = 0; i < nv; i++) {
      yHaut = Math.max(yHaut, repos[i * 3 + 1]);
      yBas = Math.min(yBas, repos[i * 3 + 1]);
    }
    const { lignes: NL, colonnes: NC } = CAGE;
    this.yHaut = yHaut;
    this.yBas = yBas;
    const pasY = (yHaut - yBas) / (NL - 1);
    const angle = (i) => Math.atan2(repos[i * 3] - px, repos[i * 3 + 2] - pz);
    const rayon = (i) => Math.hypot(repos[i * 3] - px, repos[i * 3 + 2] - pz);
    // rayon lisse de la jupe à l'angle a et la hauteur y : moyenne des sommets voisins sur une période des godets
    // (± 30°), une demi-maille en hauteur
    const rLisse = (a, y, dy = pasY * 0.5) => {
      let s = 0;
      let n = 0;
      for (let i = 0; i < nv; i++) {
        const da = Math.atan2(Math.sin(angle(i) - a), Math.cos(angle(i) - a));
        if (Math.abs(da) > Math.PI / 6 || Math.abs(repos[i * 3 + 1] - y) > dy) continue;
        s += rayon(i);
        n++;
      }
      return n ? s / n : dy < pasY * 2 ? rLisse(a, y, dy * 2) : 0.15;
    };
    const cage = [];
    this.rNoeud = new Float32Array(NL * NC);
    for (let l = 0; l < NL; l++) {
      const y = yHaut - l * pasY;
      for (let c = 0; c < NC; c++) {
        const a = (c / NC) * TAU;
        const r = rLisse(a, y);
        this.rNoeud[l * NC + c] = r;
        cage.push(px + Math.sin(a) * r, y, pz + Math.cos(a) * r);
      }
    }
    // capsules des jambes (repère de liaison) : rayon mesuré sur les sommets de l'os (80e centile), borné pour
    // qu'aucune particule de la cage au repos n'y soit (sinon rappel et collision se battraient : tremblement)
    this.capsules = JAMBES.map(([os, bout]) => {
      const a = REST[os];
      const b = REST[bout];
      const d = [];
      for (let i = 0; i < pos.count; i++) if (si.getX(i) === os) d.push(distSegment(pos.getX(i), pos.getY(i), pos.getZ(i), a, b));
      d.sort((x, y) => x - y);
      let r = d.length ? d[Math.floor(d.length * 0.8)] : 0.06;
      for (let k = NC; k < cage.length / 3; k++) r = Math.min(r, distSegment(cage[k * 3], cage[k * 3 + 1], cage[k * 3 + 2], a, b) - 0.012);
      return { os, a, b, r: Math.max(0.02, r) };
    });
    this.tissu = creerTissu(cage, NL, NC, { anneau: true, rappel: CAGE.rappel, capsules: this.capsules.length });

    // --- chaque sommet dans le repère local de la cage au repos ---
    // place : colonne c0, part fc vers c0 + 1 ; ligne l0, part fl vers l0 + 1 ; écart (le long de l'anneau,
    // vers le bas, hors de la surface) ; pli : part de l'écart qui vient des plis modelés
    this.c0 = new Uint16Array(nv);
    this.fc = new Float32Array(nv);
    this.l0 = new Uint16Array(nv);
    this.fl = new Float32Array(nv);
    this.oT = new Float32Array(nv);
    this.oD = new Float32Array(nv);
    this.oN = new Float32Array(nv);
    this.pli = new Float32Array(nv);
    this.fT = new Float32Array(NL * NC * 3);
    this.fD = new Float32Array(NL * NC * 3);
    this.fN = new Float32Array(NL * NC * 3);
    this.cadres(Float32Array.from(cage));
    const P = new Float32Array(3);
    const T = new Float32Array(3);
    const D = new Float32Array(3);
    const N = new Float32Array(3);
    for (let i = 0; i < nv; i++) {
      let a = angle(i);
      if (a < 0) a += TAU;
      const cf = (a / TAU) * NC;
      this.c0[i] = Math.floor(cf) % NC;
      this.fc[i] = cf - Math.floor(cf);
      const lf = Math.min(NL - 1 - 1e-6, Math.max(0, (yHaut - repos[i * 3 + 1]) / pasY));
      this.l0[i] = Math.min(NL - 2, Math.floor(lf));
      this.fl[i] = lf - this.l0[i];
      this.interp(i, cage, P, T, D, N);
      const ox = repos[i * 3] - P[0];
      const oy = repos[i * 3 + 1] - P[1];
      const oz = repos[i * 3 + 2] - P[2];
      this.oT[i] = ox * T[0] + oy * T[1] + oz * T[2];
      this.oD[i] = ox * D[0] + oy * D[1] + oz * D[2];
      this.oN[i] = ox * N[0] + oy * N[1] + oz * N[2];
      // pli modelé : écart au rayon lisse (godets), creusé par la compression
      this.pli[i] = rayon(i) - this.bilin(this.rNoeud, i);
    }
    // normales lissées : sommets confondus (couture du profil tourné, triangles voisins) réunis
    const cle = new Map();
    this.uniq = new Uint32Array(nv);
    for (let i = 0; i < nv; i++) {
      const k = `${repos[i * 3].toFixed(5)},${repos[i * 3 + 1].toFixed(5)},${repos[i * 3 + 2].toFixed(5)}`;
      let u = cle.get(k);
      if (u === undefined) cle.set(k, (u = cle.size));
      this.uniq[i] = u;
    }
    this.nAcc = new Float32Array(cle.size * 3);
    // matrices et vecteurs (pas d'allocation par image)
    this._M = new THREE.Matrix4();
    this._Mb = new THREE.Matrix4();
    this._inv = new THREE.Matrix4();
    this._v = new THREE.Vector3();
    this._w = new THREE.Vector3();
    this._P = P;
    this._T = T;
    this._D = D;
    this._N = N;
    this._vent = [0, 0, 0];
  }

  // valeur interpolée d'un tableau par nœud (lignes × colonnes) au sommet i
  bilin(tab, i) {
    const NC = CAGE.colonnes;
    const c0 = this.c0[i];
    const c1 = (c0 + 1) % NC;
    const l0 = this.l0[i];
    const fc = this.fc[i];
    const fl = this.fl[i];
    const a = tab[l0 * NC + c0] * (1 - fc) + tab[l0 * NC + c1] * fc;
    const b = tab[(l0 + 1) * NC + c0] * (1 - fc) + tab[(l0 + 1) * NC + c1] * fc;
    return a * (1 - fl) + b * fl;
  }

  // repère de chaque nœud de la cage p (positions [x, y, z] à la suite) : T le long de l'anneau, N hors de la
  // surface (D × T), D vers le bas (T × N)
  cadres(p) {
    const { lignes: NL, colonnes: NC } = CAGE;
    const { fT, fD, fN } = this;
    for (let l = 0; l < NL; l++) {
      for (let c = 0; c < NC; c++) {
        const i = (l * NC + c) * 3;
        const g = (l * NC + ((c + NC - 1) % NC)) * 3;
        const d = (l * NC + ((c + 1) % NC)) * 3;
        const h = (Math.max(l - 1, 0) * NC + c) * 3;
        const b = (Math.min(l + 1, NL - 1) * NC + c) * 3;
        let tx = p[d] - p[g];
        let ty = p[d + 1] - p[g + 1];
        let tz = p[d + 2] - p[g + 2];
        const L = Math.hypot(tx, ty, tz) || 1;
        tx /= L;
        ty /= L;
        tz /= L;
        const dx = p[b] - p[h];
        const dy = p[b + 1] - p[h + 1];
        const dz = p[b + 2] - p[h + 2];
        let nx = dy * tz - dz * ty;
        let ny = dz * tx - dx * tz;
        let nz = dx * ty - dy * tx;
        const Ln = Math.hypot(nx, ny, nz) || 1;
        nx /= Ln;
        ny /= Ln;
        nz /= Ln;
        fT[i] = tx;
        fT[i + 1] = ty;
        fT[i + 2] = tz;
        fN[i] = nx;
        fN[i + 1] = ny;
        fN[i + 2] = nz;
        fD[i] = ty * nz - tz * ny;
        fD[i + 1] = tz * nx - tx * nz;
        fD[i + 2] = tx * ny - ty * nx;
      }
    }
  }

  // point et repère de la cage p au sommet i (P, T, D, N : tableaux de 3)
  interp(i, p, P, T, D, N) {
    const NC = CAGE.colonnes;
    const c0 = this.c0[i];
    const c1 = (c0 + 1) % NC;
    const l0 = this.l0[i];
    const fc = this.fc[i];
    const fl = this.fl[i];
    const w00 = (1 - fc) * (1 - fl);
    const w01 = fc * (1 - fl);
    const w10 = (1 - fc) * fl;
    const w11 = fc * fl;
    const a = (l0 * NC + c0) * 3;
    const b = (l0 * NC + c1) * 3;
    const c = ((l0 + 1) * NC + c0) * 3;
    const d = ((l0 + 1) * NC + c1) * 3;
    for (let k = 0; k < 3; k++) {
      P[k] = p[a + k] * w00 + p[b + k] * w01 + p[c + k] * w10 + p[d + k] * w11;
      T[k] = this.fT[a + k] * w00 + this.fT[b + k] * w01 + this.fT[c + k] * w10 + this.fT[d + k] * w11;
      D[k] = this.fD[a + k] * w00 + this.fD[b + k] * w01 + this.fD[c + k] * w10 + this.fD[d + k] * w11;
      N[k] = this.fN[a + k] * w00 + this.fN[b + k] * w01 + this.fN[c + k] * w10 + this.fN[d + k] * w11;
    }
  }

  // repère de liaison → monde pour un os (l'habillage, fait ici sur le processeur ; comme echarpeTissu.js)
  matrice(os, out) {
    const mesh = this.ch.mesh;
    const sk = mesh.skeleton;
    return out.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse).multiply(sk.bones[os].matrixWorld).multiply(sk.boneInverses[os]).multiply(mesh.bindMatrix);
  }

  // dt (s), temps (s), vent du monde [x, y, z] (m/s)
  update(dt, temps, vent) {
    const ch = this.ch;
    if (!this.mesh.parent && ch.mesh.parent) ch.mesh.parent.add(this.mesh);
    // jupe rigide repliée dans le bassin (os SKIRT à l'échelle nulle, sans bascule)
    const os = ch.bones[B.SKIRT];
    os.rotation.set(0, 0, 0);
    os.scale.setScalar(1e-4);
    ch.root.updateMatrixWorld(true);
    // capsules des jambes (monde)
    const v = this._v;
    const w = this._w;
    for (let k = 0; k < this.capsules.length; k++) {
      const c = this.capsules[k];
      this.matrice(c.os, this._Mb);
      v.fromArray(c.a).applyMatrix4(this._Mb);
      w.fromArray(c.b).applyMatrix4(this._Mb);
      poserCapsule(this.tissu, k, v.x, v.y, v.z, w.x, w.y, w.z, c.r);
    }
    // la cage : taille épinglée au bassin (la jupe y est fixée, sans bascule propre)
    this._vent[0] = vent[0];
    this._vent[1] = vent[1];
    this._vent[2] = vent[2];
    pasTissuSim(this.tissu, this.matrice(B.HIPS, this._M).elements, this._vent, temps, dt);
    this.dessiner();
  }

  // pose les sommets dessinés sur la cage (repère local du maillage du personnage), plis creusés par la
  // compression, puis les normales lissées
  dessiner() {
    const ch = this.ch;
    const p = this.tissu.p;
    this.cadres(p);
    this.mesh.matrix.copy(ch.mesh.matrix);
    this.mesh.matrixWorldNeedsUpdate = true;
    const inv = this._inv.copy(ch.mesh.matrixWorld).invert().elements;
    const pa = this.mesh.geometry.attributes.position;
    const out = pa.array;
    const { _P: P, _T: T, _D: D, _N: N } = this;
    const comp = this.tissu.compression;
    const NC = CAGE.colonnes;
    const NL = CAGE.lignes;
    for (let i = 0; i < this.nv; i++) {
      this.interp(i, p, P, T, D, N);
      const c0 = this.c0[i];
      const cc = comp[c0] * (1 - this.fc[i]) + comp[(c0 + 1) % NC] * this.fc[i];
      // les plis ne se creusent que vers l'ourlet
      const bas = (this.l0[i] + this.fl[i]) / (NL - 1);
      const on = this.oN[i] + this.pli[i] * CAGE.gainPli * Math.max(0, cc) * bas;
      P[0] += T[0] * this.oT[i] + D[0] * this.oD[i] + N[0] * on;
      P[1] += T[1] * this.oT[i] + D[1] * this.oD[i] + N[1] * on;
      P[2] += T[2] * this.oT[i] + D[2] * this.oD[i] + N[2] * on;
      // entre deux colonnes de la cage (≈ 9 cm à l'ourlet), une jambe peut passer : le sommet dessiné est
      // lui aussi poussé hors des capsules (aucune surface visible dans le corps)
      this.horsJambes(P);
      const x = P[0];
      const y = P[1];
      const z = P[2];
      out[i * 3] = inv[0] * x + inv[4] * y + inv[8] * z + inv[12];
      out[i * 3 + 1] = inv[1] * x + inv[5] * y + inv[9] * z + inv[13];
      out[i * 3 + 2] = inv[2] * x + inv[6] * y + inv[10] * z + inv[14];
    }
    pa.needsUpdate = true;
    // normales : somme des normales des faces (pondérées par l'aire) par sommet réuni
    const acc = this.nAcc;
    acc.fill(0);
    for (let t = 0; t < this.nv; t += 3) {
      const a = t * 3;
      const b = a + 3;
      const c = a + 6;
      const ux = out[b] - out[a];
      const uy = out[b + 1] - out[a + 1];
      const uz = out[b + 2] - out[a + 2];
      const vx = out[c] - out[a];
      const vy = out[c + 1] - out[a + 1];
      const vz = out[c + 2] - out[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) {
        const u = this.uniq[t + k] * 3;
        acc[u] += nx;
        acc[u + 1] += ny;
        acc[u + 2] += nz;
      }
    }
    const na = this.mesh.geometry.attributes.normal;
    const nn = na.array;
    for (let i = 0; i < this.nv; i++) {
      const u = this.uniq[i] * 3;
      const L = Math.hypot(acc[u], acc[u + 1], acc[u + 2]) || 1;
      nn[i * 3] = acc[u] / L;
      nn[i * 3 + 1] = acc[u + 1] / L;
      nn[i * 3 + 2] = acc[u + 2] / L;
    }
    na.needsUpdate = true;
  }

  // pousse le point P (monde, tableau de 3) hors des capsules des jambes (rayon + marge du solveur)
  horsJambes(P) {
    const t = this.tissu;
    const caps = t.caps;
    const marge = t.R.marge;
    for (let k = 0; k < t.nCaps; k++) {
      const o = k * 7;
      const ax = caps[o];
      const ay = caps[o + 1];
      const az = caps[o + 2];
      const ex = caps[o + 3] - ax;
      const ey = caps[o + 4] - ay;
      const ez = caps[o + 5] - az;
      const rr = caps[o + 6] + marge;
      const s = Math.min(1, Math.max(0, ((P[0] - ax) * ex + (P[1] - ay) * ey + (P[2] - az) * ez) / (ex * ex + ey * ey + ez * ez || 1e-9)));
      const cx = ax + ex * s;
      const cy = ay + ey * s;
      const cz = az + ez * s;
      const dx = P[0] - cx;
      const dy = P[1] - cy;
      const dz = P[2] - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= rr * rr) continue;
      const f = rr / (Math.sqrt(d2) || 1e-6);
      P[0] = cx + dx * f;
      P[1] = cy + dy * f;
      P[2] = cz + dz * f;
    }
  }

  // retire le tissu et rend la jupe dessinée
  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.ch.bones[B.SKIRT].scale.setScalar(1);
  }
}

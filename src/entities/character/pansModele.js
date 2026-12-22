// Pans d'écharpe du modèle renforcé (persoModele.js), portés par les rubans simulés d'echarpeTissu.js : chaque
// particule de la trame (9 × 3 par pan) tient un petit repère (en travers, le long, dessus) ; un sommet suit les quatre
// repères qui l'encadrent, avec ses plis et ses franges tels que sculptés. Matrices écrites dans le repère du monde.
import * as THREE from 'three';
import { LAYER_SHADOW } from '../../core/globals.js';
import { ID, MAT } from '../../models/personnage/commun.js';
import { matiereModele, teinteModele, Matrices, maillageMatrices } from './persoModele.js';

const LIGNES = 9;
const COLONNES = 3;
const N = LIGNES * COLONNES;

// repère de la particule i de la trame p (3 nombres par particule) : M, colonnes travers, dessus, long, place
function repere(p, i, M) {
  const l = Math.floor(i / COLONNES);
  const c = i % COLONNES;
  const a = (l * COLONNES + Math.min(c + 1, COLONNES - 1)) * 3;
  const b = (l * COLONNES + Math.max(c - 1, 0)) * 3;
  const bas = (Math.min(l + 1, LIGNES - 1) * COLONNES + c) * 3;
  const haut = (Math.max(l - 1, 0) * COLONNES + c) * 3;
  let vx = p[bas] - p[haut], vy = p[bas + 1] - p[haut + 1], vz = p[bas + 2] - p[haut + 2];
  let q = 1 / (Math.sqrt(vx * vx + vy * vy + vz * vz) || 1);
  vx *= q; vy *= q; vz *= q;
  const ux = p[a] - p[b], uy = p[a + 1] - p[b + 1], uz = p[a + 2] - p[b + 2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  q = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
  nx *= q; ny *= q; nz *= q;
  return M.set(
    vy * nz - vz * ny, nx, vx, p[i * 3],
    vz * nx - vx * nz, ny, vy, p[i * 3 + 1],
    vx * ny - vy * nx, nz, vz, p[i * 3 + 2],
    0, 0, 0, 1,
  );
}

export class PansModele {
  // couleur, defaut : laine choisie au miroir et couleur du look par défaut
  constructor(modele, couleur, defaut) {
    this.repos = modele.pans;
    this.matrices = new Matrices(N * 2);
    this.inverses = this.repos.map((p) => Array.from({ length: N }, (_, i) => repere(p, i, new THREE.Matrix4()).invert()));
    const teinte = teinteModele(modele.teintes.Pans[0], couleur, defaut);
    this.geometries = modele.niveaux.map((pieces) => this.geometrie(pieces.get('Pans'), teinte));
    this.mat = matiereModele(modele, 'corps', { aId: true, plis: true });
    this.mesh = maillageMatrices(this.geometries[0], this.mat, this.matrices);
    this.mesh.name = 'echarpe-pans';
    this.mesh.matrixAutoUpdate = false;
    this.mesh.layers.enable(LAYER_SHADOW);
    this._M = new THREE.Matrix4();
  }

  geometrie(g, teinte) {
    const n = g.pos.length / 3;
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const id = new Float32Array(n);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const [pan, s, t] = [g.pan[i * 3], g.pan[i * 3 + 1], g.pan[i * 3 + 2]];
      const x = Math.min(COLONNES - 1 - 1e-4, Math.max(0, (s + 1) * 0.5 * (COLONNES - 1)));
      const y = Math.min(LIGNES - 1 - 1e-4, Math.max(0, t * (LIGNES - 1)));
      const [cx, cy] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [x - cx, y - cy];
      const o = Math.round(pan) * N + cy * COLONNES + cx;
      si.set([o, o + 1, o + COLONNES, o + COLONNES + 1], i * 4);
      sw.set([(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], i * 4);
      // mêmes ids d'encre que les pans dessinés (corps/index.js, ENC.pan)
      id[i] = pan > 0.5 ? ID.body : ID.head;
      teinte.toArray(col, i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3));
    geo.setAttribute('aCarte', new THREE.BufferAttribute(g.uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSeconde', geo.attributes.color);
    geo.setAttribute('aId', new THREE.BufferAttribute(id, 1));
    geo.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(n).fill(-MAT.laine), 1));
    geo.setAttribute('aMetal', new THREE.BufferAttribute(new Float32Array(n), 1));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
    return geo;
  }

  // p : particules du ruban simulé du pan g (monde)
  poser(g, p) {
    for (let i = 0; i < N; i++) repere(p, i, this._M).multiply(this.inverses[g][i]).toArray(this.matrices.boneMatrices, (g * N + i) * 16);
    this.matrices.envoyer();
  }

  finesse(niveau) {
    this.mesh.geometry = this.geometries[niveau];
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    for (const g of this.geometries) g.dispose();
    this.mat.dispose();
    this.matrices.dispose();
  }
}

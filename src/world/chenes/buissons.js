// Buissons des prés (23/12/2026) : noisetiers et ronciers au pied des chênes et en fourrés. Pas de fichier à eux : un nuage
// de feuilles calculé ici, posé avec l'atlas du chêne et le moteur des arbres (Chenes.js). Hauteur : 1,6 m à l'échelle 1.
import * as THREE from 'three';
import { toonMaterial, feuilleMaterial } from '../../render/shaders/materials.js';
import { mulberry32 } from '../../core/random.js';
import { cartesFeuilles } from './Chenes.js';

export const HAUTEUR = 1.6; // m, à l'échelle 1
const TAILLE_MAX = 0.19; // m : taille d'une feuille codée 1
const FEUILLES = 2400;
export const NIVEAUX = [
  { nom: 'pres', part: 1, taille: 1, fin: 16, tiges: true },
  { nom: 'moyen', part: 0.3, taille: 1.75, fin: 45, tiges: true },
  { nom: 'loin', part: 0.06, taille: 3.8, fin: 150 },
  { nom: 'horizon', part: 0.018, taille: 7, fin: Infinity },
];
const OMBRES = [{ part: 0.1, taille: 3, fin: 40 }, { part: 0.03, taille: 5, fin: 120 }];

// masses de chaque silhouette : [x, y, z, rayon, aplatissement]
export const MASSES = [
  // noisetier : une touffe ronde et ses rejets
  [[0, 0.78, 0, 0.72, 1.05], [0.5, 0.55, 0.2, 0.5, 0.95], [-0.42, 0.6, -0.3, 0.52, 1], [-0.1, 0.5, 0.52, 0.46, 0.9]],
  // roncier : bas et large
  [[0, 0.42, 0, 0.66, 0.78], [0.72, 0.34, -0.12, 0.54, 0.75], [-0.7, 0.36, 0.2, 0.56, 0.78], [0.2, 0.32, 0.6, 0.48, 0.75], [-0.25, 0.3, -0.6, 0.46, 0.75]],
  // sureau : plus haut, deux têtes
  [[0.12, 1.02, 0.05, 0.6, 1.05], [-0.36, 0.72, -0.12, 0.56, 1.05], [0.4, 0.5, 0.3, 0.46, 0.95], [-0.1, 0.42, 0.42, 0.42, 0.9]],
];

// un point par feuille, comme dans chene.glb (place, orientation, teinte et forme, normale du houppier et taille)
export function nuage(f, n = FEUILLES) {
  const alea = mulberry32(0xb015 + f * 977);
  const M = MASSES[f];
  const total = M.reduce((s, m) => s + m[3] ** 2, 0);
  const pos = new Float32Array(n * 3);
  const ori = new Float32Array(n * 4);
  const tei = new Uint8Array(n * 4);
  const cou = new Float32Array(n * 4);
  const d = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Vector3();
  const [X, Y, Z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const base = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < n; ) {
    let t = alea() * total;
    const m = M.find((e) => (t -= e[3] ** 2) <= 0) || M[0];
    d.set(alea() * 2 - 1, alea() * 2 - 1, alea() * 2 - 1);
    const l = d.length();
    if (l > 1 || l < 0.05) continue;
    d.multiplyScalar(1 / l);
    // surtout en surface ; quelques-unes en dedans bouchent les jours
    const k = 1 - alea() ** 2.2 * 0.5 + (alea() - 0.5) * 0.16;
    p.set(m[0] + d.x * m[3] * k, m[1] + d.y * m[3] * m[4] * k, m[2] + d.z * m[3] * k);
    if (p.y < 0.06) continue;
    // cachée au fond d'une autre masse : inutile
    if (M.some((o) => o !== m && c.set(p.x - o[0], (p.y - o[1]) / o[4], p.z - o[2]).length() < o[3] * 0.62)) continue;
    p.toArray(pos, i * 3);
    Z.set(d.x + (alea() - 0.5) * 0.9, d.y * 0.7 + 0.5 + (alea() - 0.5) * 0.7, d.z + (alea() - 0.5) * 0.9).normalize();
    Y.set(d.x * 0.6 + (alea() - 0.5) * 1.4, (alea() - 0.6) * 1.2, d.z * 0.6 + (alea() - 0.5) * 1.4);
    Y.addScaledVector(Z, -Y.dot(Z)).normalize();
    X.crossVectors(Y, Z);
    q.setFromRotationMatrix(base.makeBasis(X, Y, Z)).toArray(ori, i * 4);
    // plus sombre en bas et en dedans, jeunes pousses claires au sommet
    const clair = (0.62 + 0.42 * Math.min(1, p.y / (HAUTEUR * 0.8))) * (0.72 + 0.28 * k) * (0.88 + alea() * 0.24);
    const jaune = alea();
    tei.set([(98 + jaune * 34) * clair, (134 + jaune * 12) * clair, (62 + jaune * 8) * clair, Math.floor(alea() * 6)], i * 4);
    c.set(d.x, d.y * 0.8 + 0.35, d.z).normalize();
    cou.set([c.x, c.y, c.z, 0.42 + alea() * 0.3], i * 4);
    i++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('_orient', new THREE.BufferAttribute(ori, 4));
  g.setAttribute('_teinte', new THREE.BufferAttribute(tei, 4));
  g.setAttribute('_couronne', new THREE.BufferAttribute(cou, 4));
  return g;
}

// tiges : baguettes à trois pans, en gerbe depuis la souche
export function tiges(f) {
  const alea = mulberry32(0x7196 + f);
  const pos = [];
  const nor = [];
  for (const [x, y, z, r] of MASSES[f]) {
    for (let k = 0; k < 4; k++) {
      const a = [(alea() - 0.5) * 0.24, -0.08, (alea() - 0.5) * 0.24];
      const b = [x + (alea() - 0.5) * r * 1.3, y + r * 0.5 * alea(), z + (alea() - 0.5) * r * 1.3];
      const e = 0.016 + alea() * 0.012;
      for (let i = 0; i < 3; i++) {
        const [u, v] = [i, i + 1].map((j) => [Math.cos((j * Math.PI * 2) / 3), Math.sin((j * Math.PI * 2) / 3)]);
        const s = (o, w, l) => pos.push(o[0] + w[0] * l, o[1], o[2] + w[1] * l);
        s(a, u, e); s(b, u, e * 0.35); s(a, v, e);
        s(a, v, e); s(b, u, e * 0.35); s(b, v, e * 0.35);
        for (const w of [u, u, v, v, u, v]) nor.push(w[0], 0, w[1]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

const memo = (faire) => {
  const m = [];
  return (f) => (m[f] ||= faire(f));
};
const nuages = memo(nuage);
const gerbes = memo(tiges);
const cartes = (n, f) => cartesFeuilles(nuages(f), n, { tailleMax: TAILLE_MAX });

export const BUISSON = {
  nom: 'buisson', source: 'chene', niveaux: NIVEAUX, ombres: OMBRES, formes: MASSES.length, portee: 480,
  tronc: 0.55, pied: 0.5, centre: 0.7, rayon: 1.7, sentier: 1.6, petits: true,
  matieres: (_cartes, atlas) => ({
    tiges: toonMaterial({ color: new THREE.Color(0.3, 0.24, 0.17), outline: 0, rim: 0.3, pigment: 0.3, rough: 0.92 }),
    feuilles: feuilleMaterial({ leafTex: atlas, lod: null, famille: false, wind: 0.035, flutter: 0.14, cire: 0.25, rim: 0.3, vitrail: 0.75 }),
  }),
  niveau: (n, _geo, mats, f) => [...(n.tiges ? [[gerbes(f), mats.tiges]] : []), [cartes(n, f), mats.feuilles]],
  ombre: (n, _geo, mats, f) => [[cartes(n, f), mats.tiges]],
};

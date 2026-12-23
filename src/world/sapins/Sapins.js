// Grands sapins : sculptés sous Blender (scripts/modeles/sapin/blender), photographiés et cuits par jeu.sh en
// public/modeles/sapin.glb. Places : SAPINS (world/arbres.js). Le moteur est celui des chênes (pose au sol, niveaux, ombres,
// obstacles) ; seul change ce que l'on dessine : de près une carte par rameau, puis une bande par branche, enfin trois
// photos croisées de l'arbre entier, qui gardent sa pointe et ne coûtent que 24 triangles.
import * as THREE from 'three';
import { Chenes, cartesFeuilles } from '../chenes/Chenes.js';
import { toonMaterial, feuilleMaterial, prepasseFeuille } from '../../render/shaders/materials.js';

export const HAUTEUR = 18; // m, à l'échelle 1
export const RAYON = 0.42; // m : tronc et haut des racines

// jusqu'à `fin` mètres ; part, taille : rameaux gardés et leur grandissement
// pres : 11 m jusqu'au 23/12/2026 ; 9 m rend le coût des plantes du sous-bois (−0,65 ms sur le versant), même image
export const NIVEAUX = [
  { nom: 'pres', part: 1, taille: 1, fin: 9, tronc: 'sapin_tronc', bois: true },
  { nom: 'moyen', part: 0.36, taille: 1.5, fin: 27, tronc: 'sapin_tronc', bois: true },
  { nom: 'loin', palmes: true, fin: 110, tronc: 'sapin_loin' },
  { nom: 'horizon', fin: Infinity },
];
const OMBRES = [{ fin: 26 }, { fin: 190, simple: true }];

// carte d'un rameau (jeu_glb.py, cartes.py : CARTE, TALON), pliée en toit, la pointe tombante
const CARTE = [[-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([a, b]) => ({
  p: new THREE.Vector3(a * 0.56, b * 1.12 - 0.04, -Math.abs(a) * 0.1 - b * 0.14),
  n: new THREE.Vector3(a * 0.35, 0.12, 1).normalize(),
  u: (a + 1) / 2,
  v: b,
}));
// rangée des rameaux de l'atlas : quatre cases de 512 pixels, un pixel de marge
const placer = (f) => [(f * 512 + 1) / 2048, 1 / 1024, 510 / 2048, 510 / 1024];

// attributs que le matériau des feuilles attend, à partir de ceux du fichier ; haut : balancement selon la hauteur
export function enFeuilles(geo, haut = false) {
  const g = new THREE.BufferGeometry();
  const { position, normal, uv, color, _ancre, _couronne } = geo.attributes;
  const n = position.count;
  for (const [nom, a] of Object.entries({ position, normal, uv, color, aAncre: _ancre, aNorC: _couronne })) g.setAttribute(nom, a);
  const alea = new Uint8Array(n * 2);
  const sway = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    // une seule phase par branche : tirée de son attache
    const h = Math.abs(Math.sin(_ancre.getX(i) * 12.9 + _ancre.getY(i) * 78.2 + _ancre.getZ(i) * 37.7) * 43758.5) % 1;
    if (!haut) alea.set([h * 255, (h * 1739) % 255], i * 2);
    sway[i] = haut ? 140 * Math.max(0, Math.min(1, position.getY(i) / HAUTEUR)) : 140;
  }
  g.setAttribute('aFeuille', new THREE.BufferAttribute(alea, 2, true));
  g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1, true));
  g.setIndex(geo.index);
  g.computeBoundingSphere();
  return g;
}

// ombre lointaine : quatre cônes empilés, un peu plus étroits que l'arbre (28 triangles)
function etages() {
  const p = [];
  for (const [y0, y1, r] of [[2.2, 8, 1.9], [5.8, 11.2, 1.5], [9.4, 14.2, 1.05], [12.6, 17, 0.6]]) {
    for (let i = 0; i < 7; i++) {
      const [a, b] = [i, i + 1].map((k) => (k / 7) * Math.PI * 2);
      p.push(0, y1, 0, Math.cos(b) * r, y0, Math.sin(b) * r, Math.cos(a) * r, y0, Math.sin(a) * r);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

const SAPIN = {
  nom: 'sapin', fichier: 'modeles/sapin.glb', niveaux: NIVEAUX, ombres: OMBRES, tronc: RAYON, pied: 0.7, centre: 9, rayon: 10, sentier: 4, petits: true,
  matieres: (cartes, atlas) => ({
    ecorce: toonMaterial({ cartes, outline: 0.3, rim: 0.5, pigment: 0.25, rough: 0.93 }),
    bois: toonMaterial({ color: new THREE.Color(0.3, 0.25, 0.21), outline: 0, rim: 0.3, pigment: 0.3, rough: 0.92 }),
    feuilles: feuilleMaterial({ leafTex: atlas, lod: null, famille: false, photo: true, wind: 0.035, flutter: 0.035, vitrail: 0.95, rim: 0.35 }),
    arbre: feuilleMaterial({ leafTex: atlas, lod: null, famille: false, photo: 'arbre', wind: 0.035, flutter: 0, vitrail: 0.4, rim: 0.2 }),
  }),
  niveau: (n, geo, mats) => {
    if (!n.tronc) return [[enFeuilles(geo('sapin_horizon'), true), mats.arbre]];
    return [
      [geo(n.tronc), mats.ecorce],
      ...(n.bois ? [[geo('sapin_bois'), mats.bois]] : []),
      [n.palmes ? enFeuilles(geo('sapin_palmes')) : cartesFeuilles(geo('sapin_rameaux'), n, { carte: CARTE, placer, tailleMax: 1.3 }), mats.feuilles],
    ];
  },
  ombre: (n, geo, mats) => [[n.simple ? etages() : geo('sapin_ombre'), mats.ecorce], ...(n.simple ? [] : [[geo('sapin_loin'), mats.ecorce]])],
};

// allègement du 22/12/2026, vu en jeu et mesuré au cœur du bois : 8,3 ms → 6,0 ms dans la même série ; false pour comparer
const PREPASSE = true;

export class Sapins extends Chenes {
  constructor({ prepasse = PREPASSE, ...o } = {}) {
    super({ ...o, espece: SAPIN });
    this.prepasse = prepasse;
    this.prepasses = []; // [prépasse, maillage] : mêmes cartes, mêmes places
  }

  // branches de près : leur profondeur d'abord, leur lumière ensuite (prepasseFeuille). L'horizon, trois photos par
  // arbre, se superpose trop peu pour y gagner
  installer(gltf) {
    super.installer(gltf);
    if (!this.prepasse) return;
    const pre = new Map();
    this.niveaux.forEach((l, i) => {
      // du plus proche au plus lointain : ce qui est caché est écarté plus tôt
      for (const m of l.meshes) m.renderOrder = i - this.niveaux.length;
      const m = l.meshes.at(-1);
      if (l.nom === 'horizon') return;
      if (!pre.has(m.material)) pre.set(m.material, prepasseFeuille(m.material));
      const p = new THREE.InstancedMesh(m.geometry, pre.get(m.material), 0);
      p.name = `${m.name}-prepasse`;
      p.frustumCulled = false;
      p.matrixAutoUpdate = false;
      p.renderOrder = m.renderOrder - this.niveaux.length;
      this.objet.add(p);
      this.prepasses.push([p, m]);
    });
  }

  update(...a) {
    super.update(...a);
    for (const [p, m] of this.prepasses) {
      p.instanceMatrix = m.instanceMatrix;
      p.instanceColor = m.instanceColor;
      p.count = m.count;
    }
  }
}

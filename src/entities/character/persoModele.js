// Modèle renforcé du joueur (PER-001, 14/12/2026) : sculpté, déplié et cuit dans Blender
// (scripts/modeles/personnage/blender/ : finitions, cuisson, pour_le_jeu.py). Deux finesses, mêmes pièces et mêmes
// textures : public/modeles/perso.glb (57 000 triangles) et perso_loin.glb (13 000, sans images).
// Le corps garde son squelette, sa pose de liaison, ses poids et ses tenues : models/personnage/corps/sculpte.js dit
// quelles pièces porter, de quelle couleur et sur quels os ; ici, on les prend dans le fichier au lieu de
// sculpte.gen.js, qui reste la version de secours (fichier absent, tests, bascule `modele` coupée).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { B, GABARIT, MAT } from '../../models/personnage/commun.js';
import { CADRE_VISAGE } from '../../models/personnage/corps/sculpte.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { PERSO } from './reglagesPerso.js';

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const aff = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const _a = new THREE.Color();
const _b = new THREE.Color();

// Teinte d'une pièce : celle de Blender, pour la couleur du look par défaut ; une autre couleur choisie au miroir la
// décale d'autant (en lumière linéaire, où se multiplient teinte et carte).
export function teinteModele(reference, couleur, defaut) {
  const r = new THREE.Color(reference);
  if (couleur === defaut) return r;
  _a.set(couleur);
  _b.set(defaut);
  for (const k of ['r', 'g', 'b']) r[k] = aff(Math.min(1, (lin(r[k]) * lin(_a[k])) / Math.max(0.004, lin(_b[k]))));
  return r;
}

// pièces d'un fichier : tableaux bruts par nom, en mètres affichés
function lirePieces(gltf) {
  const pieces = new Map();
  let cartes = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.applyMatrix4(o.matrixWorld);
    const at = (nom) => g.attributes[nom]?.array ?? null;
    pieces.set(o.name.split('.')[0], { pos: at('position'), nor: at('normal'), uv: at('uv'), idx: g.index.array, meche: at('_meche'), pan: at('_pan'), atlas: o.material.name.split('.')[0].replace('perso_', '') });
    if (o.material.map) (cartes ??= {})[o.material.name.split('.')[0].replace('perso_', '')] = { couleur: o.material.map, relief: o.material.normalMap, masques: o.material.emissiveMap };
  });
  for (const c of Object.values(cartes ?? {})) {
    for (const t of Object.values(c)) {
      // le toonMaterial travaille sur les valeurs telles quelles
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
  }
  return { pieces, cartes };
}

let donnees = null;
let chargement = null;
export function chargerPerso() {
  if (!import.meta.env || import.meta.env.MODE === 'test') return Promise.resolve(null); // scripts et tests sans navigateur
  const loader = new GLTFLoader();
  const url = (nom) => `${import.meta.env.BASE_URL}modeles/${nom}.glb`;
  chargement ??= Promise.all(['perso', 'perso_loin'].map((n) => loader.loadAsync(url(n)))).then(([pres, loin]) => {
    const a = lirePieces(pres);
    donnees = { niveaux: [a.pieces, lirePieces(loin).pieces], cartes: a.cartes, ...pres.parser.json.asset.extras };
    return donnees;
  }).catch((e) => {
    chargement = null;
    console.error('personnage : modèle illisible, version de secours', e);
    return null;
  });
  return chargement;
}
// données du modèle s'il est chargé et demandé (bascule `modele`), sinon null
export const modelePerso = () => (PERSO.modele > 0 ? donnees : null);

// ---- corps ----------------------------------------------------------------------------------------------------------
const METAL = new Set([MAT.laiton]);

// Fusionne des pièces sur le squelette. liste : ce que sculpte.js aurait posé, { nom, os, id, mat, poids, garde, couleur,
// couleur2 } ; defauts : les couleurs des mêmes pièces dans le look par défaut. niveau : 0 près, 1 loin.
export function corpsModele(modele, liste, defauts, niveau) {
  const K = GABARIT.corps;
  const pieces = modele.niveaux[niveau];
  const morceaux = [];
  let n = 0;
  let t = 0;
  for (const q of liste) {
    const g = pieces.get(q.nom);
    if (!g) continue;
    const { pos, idx } = g;
    const place = new Int32Array(pos.length / 3).fill(-1);
    const sommets = [];
    const tri = [];
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
      const m = (k) => (pos[a + k] + pos[b + k] + pos[c + k]) / 3;
      if (q.garde && !q.garde(m(0), m(1), m(2))) continue;
      for (let k = 0; k < 3; k++) {
        const s = idx[i + k];
        if (place[s] < 0) {
          place[s] = sommets.length;
          sommets.push(s);
        }
        tri.push(place[s]);
      }
    }
    if (!tri.length) continue;
    morceaux.push({ q, g, sommets, tri });
    n += sommets.length;
    t += tri.length;
  }
  // la main droite en dernier : la main du sifflet prend sa place (mainSifflet.js)
  const droite = (m) => m.q.nom === 'Mains' && m.q.poids.nom === `rigide${B.HAND_R}`;
  morceaux.sort((a, b) => droite(a) - droite(b));
  const sansMain = t - morceaux.filter(droite).reduce((s, m) => s + m.tri.length, 0);
  const A = { position: 3, normal: 3, color: 3, aSeconde: 3, aCarte: 2, aId: 1, aSway: 1, aMetal: 1, skinWeight: 4 };
  const T = Object.fromEntries(Object.entries(A).map(([nom, k]) => [nom, new Float32Array(n * k)]));
  const si = new Uint16Array(n * 4);
  const idx = n > 65535 ? new Uint32Array(t) : new Uint16Array(t);
  let o = 0;
  let it = 0;
  for (const { q, g, sommets, tri } of morceaux) {
    const [r1, r2] = modele.teintes[q.nom];
    const d = defauts.get(q.nom) ?? q;
    // uni : la couleur choisie telle quelle, pour que torse et manches s'accordent
    const c1 = q.uni ? new THREE.Color(q.couleur) : teinteModele(r1, q.couleur, d.couleur);
    const c2 = q.uni ? c1 : teinteModele(r2, q.couleur2, d.couleur2);
    for (const s of sommets) {
      const [x, y, z] = [g.pos[s * 3], g.pos[s * 3 + 1], g.pos[s * 3 + 2]];
      T.position.set([x, y, z], o * 3);
      T.normal.set([g.nor[s * 3], g.nor[s * 3 + 1], g.nor[s * 3 + 2]], o * 3);
      c1.toArray(T.color, o * 3);
      c2.toArray(T.aSeconde, o * 3);
      // + 2 en x : pièce « nue », sans relief ni ombres cuites ; + 2 en y : sans les coutures du pull non plus
      // (materials.js, CARTES_PERSO)
      T.aCarte[o * 2] = g.uv[s * 2] + (q.nu ? 2 : 0);
      T.aCarte[o * 2 + 1] = g.uv[s * 2 + 1] + (q.nu && q.uni ? 2 : 0);
      T.aId[o] = q.id;
      T.aSway[o] = -Number(q.mat);
      T.aMetal[o] = METAL.has(q.mat) ? 0.7 : 0;
      // l'os le plus fort en premier (le shader des plis le lit)
      q.poids.f(x / K, y / K, z / K).filter((p) => p[1] > 0).sort((a, b) => b[1] - a[1]).forEach(([os, w], k) => {
        si[o * 4 + k] = os;
        T.skinWeight[o * 4 + k] = w;
      });
      o++;
    }
    const base = o - sommets.length;
    for (const v of tri) idx[it++] = base + v;
  }
  const geo = new THREE.BufferGeometry();
  for (const [nom, k] of Object.entries(A)) geo.setAttribute(nom, new THREE.BufferAttribute(T[nom], k));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.userData.sansMain = sansMain;
  return geo;
}

// ---- tête -----------------------------------------------------------------------------------------------------------
// position et normale affichées → repère de l'os HEAD (lié à sa taille de dessin, puis réduit à GABARIT.tete)
export function versTete(pos, nor = null) {
  const p = GABARIT.REST[B.HEAD];
  const e = GABARIT.tete;
  const P = new Float32Array(pos.length);
  const N = nor && new Float32Array(nor.length);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k++) P[i + k] = (pos[i + k] - p[k]) / e[k];
    if (nor) v.set(nor[i] * e[0], nor[i + 1] * e[1], nor[i + 2] * e[2]).normalize().toArray(N, i);
  }
  return { pos: P, nor: N };
}

// même montage que teteGeometry (sculpte.js) : uv = cadre du visage (fentes, muscles, fard), aCarte = place dans l'atlas
export function teteModele(modele, niveau) {
  const g = modele.niveaux[niveau].get('Tete');
  const n = g.pos.length / 3;
  const { pos, nor } = versTete(g.pos, g.nor);
  const dy = GABARIT.HC - GABARIT.REST[B.HEAD][1];
  const uv = new Float32Array(n * 2);
  const { x: X, y0, y1 } = CADRE_VISAGE;
  const borne = (v) => Math.min(1, Math.max(0, v));
  for (let i = 0; i < n; i++) {
    pos[i * 3 + 1] -= dy;
    const [x, y, z] = [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]];
    uv[i * 2] = z < 0.035 ? (x > 0 ? 1 : 0) : borne((x + X) / (2 * X));
    uv[i * 2 + 1] = borne((y - y0) / (y1 - y0));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aCarte', new THREE.BufferAttribute(g.uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  geo.setAttribute('aSeconde', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
  return geo;
}

// matière commune aux pièces du modèle ; atlas : 'corps', 'tete' ou 'cheveux'
export const matiereModele = (modele, atlas, o = {}) => toonMaterial({ vertexColors: true, outline: 0.5, rim: 1.25, pigment: 0.15, character: true, cartesPerso: modele.cartes[atlas], side: THREE.DoubleSide, ...o });

// ---- squelettes de matrices ------------------------------------------------------------------------------------------
// Squelette sans os à animer : celui qui s'en sert écrit lui-même les matrices (mèches, étoffe), puis appelle envoyer().
// La carte graphique déplace les sommets ; l'image, l'encre et l'ombre portée bougent ensemble.
export class Matrices extends THREE.Skeleton {
  constructor(n) {
    super(Array.from({ length: n }, () => new THREE.Bone()));
    for (let i = 0; i < n; i++) this.boneMatrices.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], i * 16);
  }

  update() {} // rien à calculer depuis des os

  envoyer() {
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}

// maillage habillé par ces matrices, données dans son propre repère
export function maillageMatrices(geometrie, matiere, matrices) {
  const m = new THREE.SkinnedMesh(geometrie, matiere);
  m.bindMode = THREE.DetachedBindMode;
  m.bind(matrices, new THREE.Matrix4());
  m.frustumCulled = false;
  return m;
}

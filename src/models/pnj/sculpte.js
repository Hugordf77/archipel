// PNJ sculptés dans Blender (PNJ-051 Vieux villageois, PNJ-052 Guilhem) : lit les pièces d'un module pieces.gen.js et les
// réunit en une seule géométrie skinnée sur les os du héros (personnage/commun.js, B), aux places de ce PNJ.
// Données d'une pièce : n sommets, t triangles, matière m, boîte lo…hi (mètres affichés, pose de liaison : bras à la
// verticale), d en base64 : positions (u16 × 3 dans la boîte), indices (u16 × 3), fil (i16 × 2, centièmes), normales
// (i8 × 3), couleur (u8 × 3, sRGB), occlusion (u8), os (u8 × 4), poids (u8 × 4).
import * as THREE from 'three';
import { B, PARENT } from '../personnage/commun.js';
import { idsPnj } from './kit.js';

// os sans cheveux animés, repris pour le visage : paupières (un seul axe pour les deux yeux) et globes
export const OS = { paupieres: B.HAIR_A, oeilG: B.HAIR_B, oeilD: B.HAIR_C };

// positions de repos absolues (pieds en 0) ; un os que ce PNJ n'a pas (écharpe, sac, frange) se range sur son parent
export const reste = (REST) => PARENT.map((_, i) => {
  let k = i;
  while (!REST[k]) k = PARENT[k];
  return REST[k];
});

function lire({ n, t, lo, hi, d }) {
  const brut = Uint8Array.from(atob(d), (c) => c.charCodeAt(0)).buffer;
  let o = 0;
  const bloc = (T, k) => {
    const a = new T(brut, o, k);
    o += a.byteLength;
    return a;
  };
  const q = bloc(Uint16Array, n * 3);
  const idx = bloc(Uint16Array, t * 3);
  const fil = bloc(Int16Array, n * 2);
  const nor = bloc(Int8Array, n * 3);
  const col = bloc(Uint8Array, n * 3);
  const ao = bloc(Uint8Array, n);
  const os = bloc(Uint8Array, n * 4);
  const poids = bloc(Uint8Array, n * 4);
  return { pos: Float32Array.from(q, (v, i) => lo[i % 3] + (v / 65535) * (hi[i % 3] - lo[i % 3])), idx, fil, nor, col, ao, os, poids };
}

// Géométrie d'une version ({ nom: pièce }) ; numero : celui de la fiche (identifiants de contour), masse : masse de
// contour de chaque pièce (l'encre ne trace que les frontières entre masses ; « body » par défaut)
export function geometrieSculptee(version, numero, masse) {
  const pieces = Object.entries(version);
  const n = pieces.reduce((s, [, p]) => s + p.n, 0);
  const t = pieces.reduce((s, [, p]) => s + p.t, 0);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const fil = new Float32Array(n * 2);
  const ombre = new Float32Array(n);
  const aId = new Float32Array(n);
  const mat = new Float32Array(n);
  const os = new Uint16Array(n * 4);
  const poids = new Float32Array(n * 4);
  const idx = new Uint16Array(t * 3);
  const ids = idsPnj(numero);
  const c = new THREE.Color();
  let v = 0;
  let k = 0;
  for (const [nom, p] of pieces) {
    const g = lire(p);
    pos.set(g.pos, v * 3);
    for (let i = 0; i < p.n; i++) {
      const [x, y, z] = [g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]];
      const l = Math.hypot(x, y, z) || 1;
      nor.set([x / l, y / l, z / l], (v + i) * 3);
      c.setRGB(g.col[i * 3] / 255, g.col[i * 3 + 1] / 255, g.col[i * 3 + 2] / 255, THREE.SRGBColorSpace).toArray(col, (v + i) * 3);
      ombre[v + i] = g.ao[i] / 255;
    }
    for (let i = 0; i < p.n * 2; i++) fil[v * 2 + i] = g.fil[i] / 100;
    for (let i = 0; i < p.n * 4; i++) poids[v * 4 + i] = g.poids[i] / 255;
    os.set(g.os, v * 4);
    aId.fill(ids[masse[nom] ?? 'body'], v, v + p.n);
    mat.fill(-p.m, v, v + p.n);
    for (let i = 0; i < p.t * 3; i++) idx[k + i] = g.idx[i] + v;
    v += p.n;
    k += p.t * 3;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aFil', new THREE.BufferAttribute(fil, 2));
  geo.setAttribute('aOmbre', new THREE.BufferAttribute(ombre, 1));
  geo.setAttribute('aId', new THREE.BufferAttribute(aId, 1));
  geo.setAttribute('aSway', new THREE.BufferAttribute(mat, 1)); // −code de matière (materials.js, PLIS et SCULPTE)
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(os, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(poids, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// Personnage joueur : squelette (os, parents, positions de repos), identifiants de contour, teintes et
// assemblage des pièces par os, en un seul maillage à liaison rigide (une pièce = un os). Le squelette,
// l'animation et les poses vivent dans entities/character/Character.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Builder } from '../../render/builder.js';
import { CHAR_IDS } from '../../core/globals.js';
import { GABARIT, versReel, versDessin } from './gabarit.js';

export { GABARIT, TETE_K, NAGE, versReel, versDessin } from './gabarit.js';
// centre du crâne, dans les positions de dessin des pièces (corps/, coupes/, tete.js) ; celui du squelette
// (corps réduit) est GABARIT.HC
export const HC = GABARIT.dessin.HC;
export const CREAM = '#f6ead2';
const JOINT_BLEND_RADIUS = 0.055;

export const B = { HIPS: 0, TORSO: 1, HEAD: 2, ARM_L: 3, FORE_L: 4, ARM_R: 5, FORE_R: 6, THIGH_L: 7, SHIN_L: 8, THIGH_R: 9, SHIN_R: 10, HAIR_A: 11, HAIR_B: 12, NECK: 13, HAND_L: 14, HAND_R: 15, FOOT_L: 16, FOOT_R: 17, SKIRT: 18, SCARF: 19, HAIR_C: 20, SCARF_B: 21, BAG: 22, HAIR_D: 23 };
// (SCARF et SCARF_B : les deux pans de l'écharpe ; BAG : le sac à dos, sur le torse ; HAIR_D : la frange)
export const PARENT = [-1, 0, B.NECK, 1, 3, 1, 5, 0, 7, 0, 9, 2, 2, 1, B.FORE_L, B.FORE_R, B.SHIN_L, B.SHIN_R, B.HIPS, B.TORSO, B.HEAD, B.TORSO, B.TORSO, B.HEAD];
// positions de repos absolues du squelette (repère du personnage, pieds en 0 ; corps réduit du gabarit,
// gabarit.js) ; copie modifiable : la coupe pose les os des cheveux (Character.setAvatar, versReel)
export const REST = GABARIT.REST.map((p) => [...p]);

export const ID = CHAR_IDS;
// boîte arrondie économe (1 segment d'arrondi : ~100 triangles au lieu de ~600)
export const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, Math.min(w, h, d) * 0.49));

export const tint = (hex, k) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
export const mixHex = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

// Matières des pièces du joueur (06/12/2026) : code posé par pièce (aSway = −code ; les cheveux n'utilisent pas les
// valeurs négatives), lu par le shader (render/shaders/materials.js, MATIÈRES DU JOUEUR). 1 : tissu souple dont la
// matière se lit à la couleur (tenues d'avant la planche) ; jean, tricot et laine se plient aux jointures.
export const MAT = Object.freeze({ tissu: 1, jean: 2, tricot: 3, laine: 4, cuir: 5, peau: 6, laiton: 7, gomme: 8, fil: 9 });

// géométrie d'un triangle nul, avec les attributs du personnage
function vide() {
  const g = new THREE.BufferGeometry();
  for (const [nom, k] of [['position', 3], ['normal', 3], ['color', 3], ['aId', 1], ['aTint', 1], ['aSway', 1], ['skinWeight', 4]]) g.setAttribute(nom, new THREE.Float32BufferAttribute(new Float32Array(3 * k), k));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(12), 4));
  g.attributes.skinWeight.array.set([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  return g;
}

// Pièces regroupées par os, puis fusionnées avec leurs poids de peau
export class Parts {
  // modele : liste où noter les pièces prises dans le modèle renforcé (corps/sculpte.js, pose), sinon null
  constructor(modele = null) {
    this.by = new Map();
    this.modele = modele;
  }

  // un Builder par (os, masse) : l'id de contour suit la masse. tissu : pièces de tissu souple (pull,
  // manches, salopette, jupe), qui se plient aux jointures (materials.js, PLIS ; marquées aSway −1, que les
  // cheveux n'utilisent pas sous 0,5) ; le sac, les bottes, la ceinture, la bavette restent lisses. tissu peut
  // aussi être un code de MAT. poids : { nom, f(x, y, z) → [[os, part], …] } (positions de dessin, quatre os au
  // plus, parts de somme 1) pour une pièce continue sur plusieurs os (jambe, manche) ; sinon liaison à l'os, un
  // peu mêlée aux jointures
  on(bone, id = ID.body, tissu = false, poids = null) {
    const key = `${bone}|${id}${tissu ? `|${tissu}` : ''}${poids ? `|${poids.nom}` : ''}`;
    let b = this.by.get(key);
    if (!b) {
      b = new Builder(id);
      b.bone = bone;
      b.tissu = tissu;
      b.poids = poids;
      b.modele = this.modele;
      this.by.set(key, b);
    }
    return b;
  }

  build() {
    const geos = [];
    for (const builder of this.by.values()) {
      const bone = builder.bone;
      const g = builder.build();
      if (!g.attributes.position) continue;
      if (builder.tissu) g.attributes.aSway.array.fill(-Number(builder.tissu));
      const n = g.attributes.position.count;
      const si = new Uint16Array(n * 4);
      const sw = new Float32Array(n * 4);
      // les pièces sont dessinées dans les positions de dessin : pivots des jointures dans ce repère
      const neighbors = [];
      if (PARENT[bone] >= 0) neighbors.push({ bone: PARENT[bone], pivot: versDessin(bone, REST[bone]) });
      for (let child = 0; child < PARENT.length; child++) {
        if (PARENT[child] === bone) neighbors.push({ bone: child, pivot: versDessin(child, REST[child]) });
      }
      const pos = g.attributes.position;
      for (let i = 0; i < n; i++) {
        if (builder.poids) {
          // l'os le plus fort en premier (le shader des plis le lit)
          const parts = builder.poids.f(pos.getX(i), pos.getY(i), pos.getZ(i)).filter((q) => q[1] > 0).sort((a, b) => b[1] - a[1]);
          parts.forEach(([os, w], k) => {
            si[i * 4 + k] = os;
            sw[i * 4 + k] = w;
          });
          continue;
        }
        si[i * 4] = bone;
        let neighborWeight = 0;
        let neighborBone = bone;
        let nearestSq = JOINT_BLEND_RADIUS * JOINT_BLEND_RADIUS;
        for (const neighbor of neighbors) {
          const dx = pos.getX(i) - neighbor.pivot[0];
          const dy = pos.getY(i) - neighbor.pivot[1];
          const dz = pos.getZ(i) - neighbor.pivot[2];
          const distanceSq = dx * dx + dy * dy + dz * dz;
          if (distanceSq < nearestSq) {
            nearestSq = distanceSq;
            neighborBone = neighbor.bone;
          }
        }
        if (neighborBone !== bone) {
          const blend = 1 - THREE.MathUtils.smoothstep(Math.sqrt(nearestSq), 0, JOINT_BLEND_RADIUS);
          neighborWeight = blend * 0.5;
          si[i * 4 + 1] = neighborBone;
        }
        sw[i * 4] = 1 - neighborWeight;
        sw[i * 4 + 1] = neighborWeight;
      }
      // puis portées aux positions du squelette (corps réduit, tête descendue avec le cou)
      if (GABARIT.corps !== 1) {
        for (let i = 0; i < n; i++) pos.setXYZ(i, ...versReel(bone, [pos.getX(i), pos.getY(i), pos.getZ(i)]));
        g.computeBoundingSphere();
      }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      geos.push(g);
    }
    if (!geos.length) return vide(); // tout est dans le modèle renforcé
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    return merged;
  }
}

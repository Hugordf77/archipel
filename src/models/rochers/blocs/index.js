// Rochers (ROC-001) et rochers moussus (ROC-002) : la roche prend la couleur du biome (par instance).
// Depuis le 21/12/2026, blocs de granit sculptés dans Blender (scripts/modeles/rochers/blender/rochers.py, données
// sculptes.js : triangles à plat, millimètres) : plans de fracture, fissures, encoches, éclat et cailloux au pied.
// La couleur des sommets porte l'occlusion ambiante calculée dans Blender (creux et pied plus sombres) ; la matière
// (teinte, grain, lichen, mousse) reste peinte par le shader ROCHE (render/shaders/materials.js).
import * as THREE from 'three';
import { Builder } from '../../../render/builder.js';
import { fiche, kind } from '../../kit/fiches.js';
import SCULPTES from './sculptes.js';

// géométrie d'un bloc sculpté, aux attributs du Builder (couleur = occlusion, aId, aTint, aSway)
function sculpte(nom, id) {
  const { p, n, ao } = SCULPTES[nom];
  const k = ao.length;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p, (v) => v / 1000), 3));
  const nor = Float32Array.from(n, (v) => v / 1000);
  for (let i = 0; i < k; i++) {
    const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1;
    nor[i * 3] /= l;
    nor[i * 3 + 1] /= l;
    nor[i * 3 + 2] /= l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const col = new Float32Array(k * 3);
  for (let i = 0; i < k; i++) col.fill(ao[i] / 100, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aId', new THREE.BufferAttribute(new Float32Array(k).fill(id), 1));
  g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(k).fill(1), 1));
  g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(k), 1));
  return g;
}

export function rocher() {
  const b = new Builder();
  b.addBuilt(sculpte('rocher', b.defaultId));
  return { solid: b.build(), shadow: true };
}

export function rocherMousse() {
  const b = new Builder();
  b.addBuilt(sculpte('rocher_mousse', b.defaultId));
  return { solid: b.build(), shadow: true };
}

export default [
  fiche('ROC-001', 'rocher', 'Rocher', kind('rocher'), { params: { roche: 'color' }, tags: ['minable'] }),
  fiche('ROC-002', 'rocher-moussu', 'Rocher moussu', kind('rocher_mousse'), { params: { roche: 'color' }, tags: ['minable'] }),
];

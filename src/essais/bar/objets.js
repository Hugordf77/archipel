// Objets réalistes du bar d'essai (24/12/2026), faits dans Blender (scripts/modeles/bar/blender) : tables, chaise, tabourets,
// échiquier et pièces, cible, fléchette, pinte. Trois lots partagent chacun trois images cuites ; un nœud par objet, aux cotes de
// mobilier.js. Sans eux (tests, fichier illisible), le bar garde ses formes blanches.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { matiereCuite } from './matieres.js';
import { geometriePinte, matierePinte } from './pinte.js';

// { chaise: { geo, mat }, table: …, P0: …, pinte: … }
export async function chargerObjets(blanc = false, base = import.meta.env.BASE_URL) {
  const chargeur = new GLTFLoader();
  const objets = {};
  const lots = await Promise.all(['tables', 'sieges', 'jeux', 'pinte', 'porte'].map((n) => chargeur.loadAsync(`${base}modeles/bar/${n}.glb`)));
  for (const { scene } of lots) {
    scene.updateMatrixWorld(true);
    let mat = null;
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.map) mat ??= matiereCuite(o.material.map, o.material.normalMap, o.material.roughnessMap);
      objets[o.name] = { geo: o.geometry.clone().applyMatrix4(o.matrixWorld), mat };
    });
  }
  for (const [nom, { geo }] of Object.entries(objets)) if (/^[PTCFDR][01]$/.test(nom)) geo.rotateY(Math.PI); // l'avant des pièces vers −z, comme les formes d'echecs.js
  objets.pinte = { geo: mergeGeometries(geometriePinte(objets.verre.geo, objets.mousse.geo)), mat: matierePinte(blanc) };
  delete objets.verre;
  delete objets.mousse;
  return objets;
}

// un objet immobile à plusieurs places [{ x, y, z, cap, echelle }], en un seul dessin
export function semer(scene, { geo, mat }, places, nom) {
  const lot = new THREE.InstancedMesh(geo, mat, places.length);
  const [m, q, haut] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)];
  places.forEach((p, i) => lot.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(haut, p.cap ?? 0), new THREE.Vector3().setScalar(p.echelle ?? 1))));
  lot.name = nom;
  lot.layers.enable(LAYER_SHADOW);
  scene.add(lot);
  return lot;
}

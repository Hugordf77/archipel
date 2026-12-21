// Épée du joueur lue depuis le fichier livré, sans les images (pas de navigateur ici).
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { placerEpee } from '../../src/entities/character/epeeModele.js';

export function lireGlb(nom = 'epee') {
  const b = fs.readFileSync(path.resolve(`public/modeles/${nom}.glb`));
  const n = b.readUInt32LE(12);
  return { poids: b.length, json: JSON.parse(b.toString('utf8', 20, 20 + n)), bin: b.subarray(28 + n) };
}

// géométrie (positions) dans le repère du groupe de l'épée
export async function geometrieEpee(nom) {
  const { json, bin } = lireGlb(nom);
  const a = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
  const v = json.bufferViews[a.bufferView];
  const debut = (v.byteOffset || 0) + (a.byteOffset || 0);
  const pos = new Float32Array(a.count * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = bin.readFloatLE(debut + i * 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return placerEpee(g);
}

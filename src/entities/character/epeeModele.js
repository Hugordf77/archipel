// Épée du joueur : lame d'acier prise dans les racines, pommeau d'ambre. Sculptée et cuite dans Blender
// (scripts/modeles/epee/blender, version jeu : jeu.sh), une seule matière à textures cuites. Deux finesses :
// public/modeles/epee.glb (12 000 triangles au plus) et epee_loin.glb (1 500 au plus).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';

// Dans le fichier : pointe vers +Y, oiseau vers +Z, origine au milieu de la poignée, 1 m de long.
// Dans le groupe de l'épée (Character.backSword) : pointe vers −Y (epeeEnMain.js, LAME), oiseau vers −Z, c'est-à-dire
// vers l'extérieur quand elle est au dos. Grande épée : 0,9 m pour un joueur d'environ 1,6 m ; un peu plus large et épaisse
// que le modèle (carrure), sinon elle paraît grêle à la distance de jeu.
export const EPEE = { longueur: 0.9, carrure: 1.12, prise: 0.183, loin: 14 };
// hauteurs du modèle (1 m) ramenées dans le groupe : h compté depuis le milieu de la poignée, vers la pointe
export const hauteurEpee = (h) => EPEE.prise - h * EPEE.longueur;

// géométrie du fichier amenée dans le repère du groupe
export function placerEpee(geometrie) {
  return geometrie.rotateX(Math.PI).scale(EPEE.carrure, EPEE.longueur, EPEE.carrure).translate(0, EPEE.prise, 0);
}

function finesse(gltf) {
  let source = null;
  gltf.scene.traverse((o) => {
    if (o.isMesh) source = o;
  });
  const m = source.material;
  const cartes = { couleur: m.map, relief: m.normalMap, masques: m.roughnessMap, lumiere: m.emissiveMap };
  for (const t of Object.values(cartes)) {
    // le toonMaterial travaille sur les valeurs sRVB telles quelles
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
  return { geometrie: placerEpee(source.geometry), matiere: toonMaterial({ cartes, outline: 0.35, rim: 0.5, pigment: 0 }) };
}

let chargement = null;
function charger() {
  const url = (nom) => `${import.meta.env.BASE_URL}modeles/${nom}.glb`;
  const loader = new GLTFLoader();
  chargement ??= Promise.all(['epee', 'epee_loin'].map(async (nom) => finesse(await loader.loadAsync(url(nom)))));
  return chargement;
}

// Met l'épée dans le groupe du personnage dès qu'elle est chargée (une seule fois pour tous les personnages).
export async function equiperEpee(groupe) {
  if (import.meta.env.MODE === 'test') return; // tests sans navigateur
  try {
    const lod = new THREE.LOD();
    lod.name = 'épée';
    (await charger()).forEach(({ geometrie, matiere }, i) => {
      const mesh = new THREE.Mesh(geometrie, matiere);
      mesh.layers.enable(LAYER_SHADOW);
      lod.addLevel(mesh, i * EPEE.loin, 0.1);
    });
    groupe.add(lod);
  } catch (e) {
    chargement = null;
    console.error('épée du joueur : modèle illisible', e);
  }
}

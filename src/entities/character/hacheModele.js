// Hache du joueur (18/12/2026, faite vite pour le changement d'arme de la roulette) : double tranchant, manche de
// bois, poignée de cuir. Modélisée par script dans Blender (scripts/modeles/hache/blender/hache.py) :
// public/modeles/hache.glb, sans textures, une matière par partie (bois, cuir, fer, acier).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';

// Dans le fichier : tête vers +Y, tranchants selon ±X, origine au milieu de la poignée, 1 m de long. Dans le groupe
// de l'arme (Character.backSword, repère de l'épée) : tête vers −Y, là où l'épée a sa pointe.
export const HACHE = { longueur: 0.74, carrure: 0.88 };

// Bouclier (scripts/modeles/bouclier/blender/bouclier.py) : chêne procédural (bois.py) et fer forgé, cuits en textures
// (couleur, relief, occlusion + rugosité + métal ; 21/12/2026). Disque dans XY, face bombée vers +Z ;
// tourné pour que sa face regarde vers −Z, l'extérieur quand il est au dos. Sa tenue au dos et en main :
// Character.js, DOS_ARMES et MAIN_ARMES.
const PLACEMENTS = {
  hache: (g) => g.rotateX(Math.PI).scale(HACHE.carrure, HACHE.longueur, HACHE.carrure),
  bouclier: (g) => g.rotateY(Math.PI).scale(0.86, 0.86, 0.86),
};

// textures cuites d'une partie, au format des cartes du toonMaterial (comme l'épée) ; rien n'y brille tout seul
let noir = null;
function cartesDe(m) {
  if (!m.map) return null;
  noir ??= new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  noir.needsUpdate = true;
  for (const t of [m.map, m.normalMap, m.roughnessMap]) {
    t.colorSpace = THREE.NoColorSpace; // valeurs sRVB telles quelles
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
  return { couleur: m.map, relief: m.normalMap, masques: m.roughnessMap, lumiere: noir };
}

const chargements = {};
function charger(nom) {
  chargements[nom] ??= new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}modeles/${nom}.glb`).then((gltf) => {
    const parties = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = PLACEMENTS[nom](o.geometry.clone().applyMatrix4(o.matrixWorld));
      // le toonMaterial lit des couleurs d'affichage (sRVB) ; le glTF les donne linéaires (gestion des couleurs coupée)
      const cartes = cartesDe(o.material);
      parties.push({ g, mat: toonMaterial({ ...(cartes && { cartes }), color: o.material.color.clone().convertLinearToSRGB().getHex(), outline: 0.35, rim: 0.5, pigment: 0 }) });
    });
    return parties;
  });
  return chargements[nom];
}

// Met un modèle simple (hache, bouclier) dans le groupe donné dès qu'il est chargé
export async function equiperSimple(groupe, nom) {
  if (import.meta.env.MODE === 'test') return; // tests sans navigateur
  try {
    for (const { g, mat } of await charger(nom)) {
      const m = new THREE.Mesh(g, mat);
      m.layers.enable(LAYER_SHADOW);
      m.name = nom;
      groupe.add(m);
    }
  } catch (e) {
    delete chargements[nom];
    console.error(`${nom} du joueur : modèle illisible`, e);
  }
}
export const equiperHache = (groupe) => equiperSimple(groupe, 'hache');

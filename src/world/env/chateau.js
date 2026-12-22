// CHÂTEAU DU SOMMET (MON-015), repère central du monde ouvert (demande de l'utilisateur, 24/11/2026 : « qu'il
// soit le point central de l'open world, visible de la montagne »). Les lieux des îles ne sont dessinés qu'à
// moins de 600 m (LOD1, IslandManager) : le château est donc dessiné ici, en permanence, au sommet du
// Sommet givré ; la pose de l'île (archipel.js, v: 1) ne garde que l'aplanissement, les obstacles et les
// planchers (models/monuments/chateau-sommet/physique.js).
// Depuis le 20/12/2026 (demande de l'utilisateur : « on pose la première version dans le monde à la place de
// l'ancien ») le dessin est le château de Blender (docs/chateau/PLAN.md), en version provisoire :
// public/modeles/chateau.glb, 150 000 triangles, six matières plates remplacées ici par les matières peintes du
// jeu (scripts/modeles/chateau/blender/jeu_provisoire.py). L'étape 7 du plan le remplacera (textures cuites,
// version lointaine). Repère du glb : y = 0 au pied du talus (le sol de la plate-forme), portail vers +Z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ORIGIN, LAYER_SHADOW, nextId } from '../../core/globals.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { rotY } from '../../models/lieux.js';

// position absolue du centre de la plate-forme (île Grande Île en (−4, −1164) + pose (−260, −688)), hauteur
// de la plate-forme aplanie relevée en jeu le 24/11/2026 (en attendant le plan de l'île, qui la donne
// exactement : update), orientation de la pose
export const CHATEAU = { x: -264, z: -1852, y: 193.09, rot: 1.21 };

// les matériaux du jeu travaillent sur les valeurs sRVB telles quelles
const brut = (h) => {
  const n = parseInt(h.slice(1), 16);
  return new THREE.Color().setRGB(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
// teintes relevées sur l'image de référence (étape 5 du plan : pierre crème rosé, ardoise bleu nuit), multipliées
// par la couleur des sommets (famille de chaque pièce, coulures, pied encrassé, occlusion cuite) ; passe « saveur »
// du 20/12/2026 : ardoise plus sombre et plus bleue pour que la silhouette tranche sur le ciel, or plus vif
const TEINTES = {
  CHA_pierre: { color: '#fcfaf6', outline: 0.6, rim: 0.8 }, // murs blancs (demandes du 20/12 : « je veux les murs du château blanc »)
  CHA_ardoise: { color: '#4a5a96', outline: 0.7, rim: 0.6 },
  CHA_or: { color: '#f0bd4c', outline: 0.3, rim: 1.2 },
  CHA_tissu: { color: '#b8242c', outline: 0.4, rim: 0.6 },
  CHA_bois_fer: { color: '#5e3e27', outline: 0.4, rim: 0.5 },
  CHA_verre: { color: '#2a1c14', emissive: '#ffb04a', emissiveNight: true, outline: 0, rim: 0.3 },
  CHA_neige: { color: '#e6efff', outline: 0.3, rim: 0.9 }, // un rien bleutée, pour se détacher de la pierre blanche
  CHA_vegetal: { color: '#344d24', outline: 0.2, rim: 0.4 },
};

// part de la brume et de la perspective aérienne gardée sur le château (20/12/2026 : « qu'est-ce qu'il manque pour que
// le château soit imposant » ; à 1 km, la brume le grisait autant que la montagne)
const BRUME = 0.55;

export class Chateau {
  constructor(scene, url = `${import.meta.env.BASE_URL}modeles/chateau.glb`) {
    this.mesh = new THREE.Group();
    this.mesh.name = 'chateau-sommet';
    this.mesh.rotation.y = rotY('chateau_fondations', CHATEAU.rot);
    scene.add(this.mesh);
    this.update();
    this.pret = new GLTFLoader().loadAsync(url).then((g) => this.installer(g)).catch((e) => console.warn('château :', e));
  }

  installer(gltf) {
    const mats = {};
    const mat = (nom) => {
      if (!mats[nom]) {
        const t = TEINTES[nom] ?? TEINTES.CHA_pierre;
        mats[nom] = toonMaterial({ ...t, color: brut(t.color), vertexColors: true, brume: BRUME, ...(t.emissive ? { emissive: brut(t.emissive) } : {}), id: nextId() });
      }
      return mats[nom];
    };
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      // couleur par sommet en trois composantes (le glTF la donne en RVBA, le shader du jeu l'attend en RVB) ;
      // sans couleur (ancien export), blanc : le matériau lirait du noir
      const c = o.geometry.attributes.color;
      const n = o.geometry.attributes.position.count;
      const rvb = new Float32Array(n * 3).fill(1);
      if (c) for (let i = 0; i < n; i++) rvb.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
      o.geometry.setAttribute('color', new THREE.BufferAttribute(rvb, 3));
      o.material = mat(o.material?.name);
      o.layers.enable(LAYER_SHADOW);
    });
    this.mesh.add(gltf.scene);
    this.charge = true;
  }

  // suit l'origine flottante (le monde est décalé pour garder des coordonnées locales petites) ; dès que
  // le plan de la section qui porte la pose est chargé, prend la hauteur exacte de la plate-forme
  update(islands) {
    if (!this.cale && islands) {
      for (const e of islands.entries.values()) {
        const poi = e.plan?.pois?.find((p) => p.type === 'chateau_fondations');
        if (poi) {
          this.y = poi.y;
          this.cale = true;
          break;
        }
      }
    }
    this.mesh.position.set(CHATEAU.x - ORIGIN.x, (this.y ?? CHATEAU.y) - ORIGIN.y, CHATEAU.z - ORIGIN.z);
  }
}

// Aigle géant, monture du vol (ANI-028) : sculpté sous Blender (scripts/modeles/aigle/blender), articulé par 27 os. Deux maillages :
// corps (petites plumes cuites en textures) et plumes en volume (ailes, queue, nuque, épaules), plus une version légère, seule à porter
// l'ombre et seule dessinée de loin. Tant que le fichier n'est pas chargé, l'ancien oiseau simple tient la place.
// Mouvements : poseAigle.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { buildAlbatros } from '../../models/animals/albatros.js';
import { ETAT_VOL, clignement, poseAigle } from './poseAigle.js';

export const LOIN = 75; // m de la caméra : au-delà, la version légère
const AXE = [0.712, 0, -0.702]; // en travers de l'œil gauche (jeu.py)
const _e = new THREE.Euler();
const _axe = new THREE.Vector3();

export class Aigle {
  constructor() {
    this.objet = new THREE.Group();
    this.objet.name = 'grand-oiseau-monture';
    this.simple = buildAlbatros();
    this.objet.add(this.simple);
    this.os = null;
    this.etat = { ...ETAT_VOL };
    this.pose = {};
    this.textures = [];
    this.pret = false;
    this.demande = null;
  }

  charger(base = import.meta.env.BASE_URL) {
    this.demande ??= (async () => {
      const dossier = `${base}modeles/aigle/`;
      const tl = new THREE.TextureLoader();
      const noms = ['corps', 'plumes'].flatMap((p) => ['couleur', 'relief', 'masques'].map((n) => [p, n]));
      const [gltf, ...t] = await Promise.all([new GLTFLoader().loadAsync(`${dossier}aigle.glb`), ...noms.map(([p, n]) => tl.loadAsync(`${dossier}${p}_${n}.webp`))]);
      const cartes = { corps: {}, plumes: {} };
      t.forEach((x, i) => {
        x.flipY = false;
        x.colorSpace = THREE.NoColorSpace; // le toonMaterial travaille sur les valeurs sRVB telles quelles
        x.anisotropy = 8;
        cartes[noms[i][0]][noms[i][1]] = x;
      });
      this.textures = t;
      this.installer(gltf.scene, cartes);
    })().catch((e) => console.warn('[aigle]', e));
    return this.demande;
  }

  installer(modele, cartes) {
    // pas de robe à teindre : une carte d'un seul point
    const robe = new THREE.DataTexture(new Uint8Array([0, 128, 0, 255]), 1, 1);
    robe.needsUpdate = true;
    const matiere = (p, o) => toonMaterial({ cartes: { ...cartes[p], robe }, rim: 0.7, pigment: 0.1, outline: 0.25, ...o });
    const mat = { corps: matiere('corps'), plumes: matiere('plumes', { vertexColors: true }) };
    this.os = {};
    this.pres = [];
    this.loin = [];
    const peaux = [];
    modele.traverse((o) => {
      if (o.isBone) this.os[o.name] = o;
      if (o.isSkinnedMesh) peaux.push(o);
    });
    for (const o of peaux) {
      // teinte de chaque plume : le shader attend trois valeurs, Blender en écrit quatre
      const c = o.geometry.attributes.color;
      if (c?.itemSize === 4) {
        const rvb = new Uint8Array(c.count * 3);
        for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) rvb[i * 3 + k] = Math.round(c.getComponent(i, k) * 255);
        o.geometry.setAttribute('color', new THREE.BufferAttribute(rvb, 3, true));
      }
      o.material = mat[o.name.includes('plumes') ? 'plumes' : 'corps'];
      (o.name.endsWith('_loin') ? this.loin : this.pres).push(o);
      // sphère fixe : three la recalculerait sommet par sommet à travers les os
      o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
    }
    for (const o of this.loin.slice()) {
      const ombre = new THREE.SkinnedMesh(o.geometry, o.material);
      ombre.bind(o.skeleton, o.bindMatrix);
      ombre.layers.set(LAYER_SHADOW);
      ombre.boundingSphere = o.boundingSphere;
      o.parent.add(ombre);
    }
    this.simple.removeFromParent();
    this.objet.add(modele);
    this.pret = true;
    this.niveau(0);
    this.poser();
  }

  niveau(distance) {
    if (!this.pret) return;
    const loin = distance > LOIN;
    for (const o of this.pres) o.visible = !loin;
    for (const o of this.loin) o.visible = loin;
  }

  // change l'état donné (le reste ne bouge pas) et applique la pose
  poser(etat) {
    Object.assign(this.etat, etat);
    const e = this.etat;
    if (!this.pret) return this.poserSimple(e);
    e.cligne = clignement(e.temps);
    const pose = poseAigle(e, this.pose);
    for (const nom in pose) {
      const os = this.os[nom];
      if (!os) continue;
      const a = pose[nom];
      if (typeof a === 'number') {
        const s = nom.endsWith('G') ? 1 : -1;
        os.quaternion.setFromAxisAngle(_axe.set(AXE[0], s * AXE[1], s * AXE[2]).normalize(), a);
      } else os.quaternion.setFromEuler(_e.set(a[0], a[1], a[2], 'YXZ'));
    }
  }

  poserSimple(e) {
    const { wings, neck } = this.simple.userData;
    const haut = e.leve - Math.sin(e.phase) * e.ampleur;
    for (const [i, s] of [[0, -1], [1, 1]]) wings[i].rotation.set(0, s * 1.05 * e.repli, s * haut);
    neck.rotation.set(-e.tangage * 0.5, e.regard, 0);
  }
}

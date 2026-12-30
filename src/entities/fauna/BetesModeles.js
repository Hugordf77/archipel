// Bêtes sculptées sous Blender (scripts/modeles/vache/blender, scripts/modeles/animaux/blender) : le dessin des animaux du catalogue,
// plus crédible de près. Un maillage à squelette par bête proche, textures partagées par espèce, taches ou laine teintées par la robe ;
// IslandFauna garde le comportement et dessine les bêtes lointaines avec les pièces d'origine. La toison du mouton est une vraie
// fourrure : la peau de laine est répétée en couches (coques) qui découpent la matière faite brin par brin (laine.webp). Mouvements :
// betesLogique.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { SPECIES } from '../../models/animaux/index.js';
import { PROFILS, avancerVue, creerVue, ecartAngle, poseBete } from './betesLogique.js';

export const NIVEAUX = { pres: 13, loin: 62, marge: 3, chargement: 110 }; // m du joueur
export const COQUES = [{ dist: 7, n: 18 }, { dist: 24, n: 9 }]; // couches de laine selon la distance
const MAX = 12; // bêtes à squelette à la fois
const LAINE = { mouton: true };
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _axe = new THREE.Vector3();

// Peau de laine répétée n fois, de la pointe vers la peau : les couches du dessus, dessinées d'abord, cachent celles du dessous
export function enCoques(geo, n) {
  const g = new THREE.BufferGeometry();
  const nv = geo.attributes.position.count;
  for (const nom of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
    const a = geo.attributes[nom];
    const t = new a.array.constructor(a.array.length * n);
    for (let i = 0; i < n; i++) t.set(a.array, i * a.array.length);
    g.setAttribute(nom, new THREE.BufferAttribute(t, a.itemSize, a.normalized));
  }
  const c = new Float32Array(nv * n);
  const src = geo.index.array;
  const idx = new Uint32Array(src.length * n);
  for (let i = 0; i < n; i++) {
    c.fill(1 - (i / (n - 1)) * 0.92, i * nv, (i + 1) * nv);
    for (let k = 0; k < src.length; k++) idx[i * src.length + k] = src[k] + i * nv;
  }
  g.setAttribute('aCoque', new THREE.BufferAttribute(c, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

class Espece {
  constructor(sp) {
    this.sp = sp;
    this.profil = PROFILS[sp];
    this.libres = [];
    this.pret = false;
    this.demande = null;
  }

  charger(base = import.meta.env.BASE_URL) {
    this.demande ??= (async () => {
      const dossier = `${base}modeles/${this.sp}/`;
      const tl = new THREE.TextureLoader();
      const noms = ['couleur', 'relief', 'masques', 'robe', ...(LAINE[this.sp] ? ['laine'] : [])];
      const [gltf, ...t] = await Promise.all([new GLTFLoader().loadAsync(`${dossier}${this.sp}.glb`), ...noms.map((n) => tl.loadAsync(`${dossier}${n}.webp`))]);
      const cartes = {};
      t.forEach((x, i) => {
        x.flipY = noms[i] === 'laine';
        x.colorSpace = THREE.NoColorSpace; // le toonMaterial travaille sur les valeurs sRVB telles quelles
        x.anisotropy = 8;
        if (noms[i] === 'laine') x.wrapS = x.wrapT = THREE.RepeatWrapping;
        cartes[noms[i]] = x;
      });
      this.installer(gltf, cartes);
    })().catch((e) => console.warn(`[${this.sp}]`, e));
    return this.demande;
  }

  installer(gltf, { laine, ...cartes }) {
    this.modele = gltf.scene;
    const matiere = (c, o) => SPECIES[this.sp].coats.map(([, teinte]) => {
      const m = toonMaterial({ cartes: c, rim: 0.7, pigment: 0.15, ...o });
      m.uniforms.uRobe.value.set(teinte).convertLinearToSRGB();
      return m;
    });
    this.matieres = matiere(cartes, { outline: 0.25 });
    let peau = null;
    gltf.scene.traverse((o) => { if (o.name === 'bete_poil') peau = o; });
    if (laine && peau) {
      this.poils = matiere({ ...cartes, laine }, { outline: 0 });
      this.coques = COQUES.map(({ n }) => enCoques(peau.geometry, n));
    }
    this.pret = true;
  }

  creer(root) {
    const objet = clone(this.modele);
    const v = { objet, os: {}, repos: {}, places: {}, coques: [] };
    let peau = null;
    objet.traverse((o) => {
      if (o.isBone) {
        v.os[o.name] = o;
        v.repos[o.name] = o.quaternion.clone();
        v.places[o.name] = o.position.clone();
      }
      if (!o.isSkinnedMesh) return;
      if (o.name === 'bete_poil') peau = o;
      else v[/_loin$/.test(o.name) ? 'loin' : 'pres'] = o;
    });
    const jumeau = (geo, m) => {
      const o = new THREE.SkinnedMesh(geo, m);
      o.bind(v.loin.skeleton, v.loin.bindMatrix);
      v.loin.parent.add(o);
      return o;
    };
    // l'ombre vient de la version légère, sur son seul calque
    v.ombre = jumeau(v.loin.geometry, this.matieres[0]);
    v.ombre.layers.set(LAYER_SHADOW);
    if (this.coques) v.coques = this.coques.map((g) => jumeau(g, this.poils[0]));
    peau?.removeFromParent();
    // sphère fixe : three la recalculerait sommet par sommet à travers les os
    for (const o of [v.pres, v.loin, v.ombre, ...v.coques]) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.55, 0), 1.2);
    objet.scale.setScalar(this.profil.echelle);
    root.add(objet);
    return v;
  }

  habiller(v, robe) {
    const i = this.matieres[robe] ? robe : 0;
    v.pres.material = v.loin.material = v.ombre.material = this.matieres[i];
    for (const c of v.coques) c.material = this.poils[i];
  }
}

export class Betes {
  constructor({ root, sol }) {
    this.root = root;
    this.sol = sol;
    this.especes = Object.fromEntries(Object.keys(PROFILS).map((sp) => [sp, new Espece(sp)]));
    this.vues = new Map(); // animal → { objet, os, pres, loin, coques, etat, vu }
  }

  debut() {
    for (const v of this.vues.values()) v.vu = false;
  }

  // dessine l'animal avec son modèle ; faux : à dessiner autrement (autre espèce, trop loin, modèle pas encore chargé)
  montrer(an, dt, dist, joueur) {
    const E = this.especes[an.sp];
    if (!E) return false;
    if (dist < NIVEAUX.chargement && !E.pret) E.charger();
    if (!E.pret) return false;
    let v = this.vues.get(an);
    if (dist > NIVEAUX.loin + (v ? NIVEAUX.marge : 0)) return false;
    if (!v) {
      if (this.vues.size >= MAX) return false;
      v = E.libres.pop() || E.creer(this.root);
      v.etat = creerVue(an.seed, an.sp);
      Object.assign(v, { x: an.x, z: an.z, tangage: 0, proche: false });
      E.habiller(v, an.coat);
      v.objet.visible = true;
      this.vues.set(an, v);
    }
    v.vu = true;
    v.proche = dist < NIVEAUX.pres + (v.proche ? NIVEAUX.marge : 0);
    v.pres.visible = v.proche;
    v.loin.visible = !v.proche;
    const k = COQUES.findIndex((c) => dist < c.dist);
    v.coques.forEach((c, i) => { c.visible = i === k; });
    if (dt > 0) {
      const { echelle, tete, essieux } = E.profil;
      const vitesse = Math.hypot(an.x - v.x, an.z - v.z) / dt;
      const dx = joueur.x - an.x;
      const dz = joueur.z - an.z;
      avancerVue(v.etat, Math.min(dt, 0.1), {
        // le cochon qui suit l'enfant galope : pattes bornées à cinq foulées par seconde
        vitesse: an.suit ? Math.min(vitesse, 1.5) : vitesse < 4 ? vitesse : 0,
        dort: an.state === 'sleep',
        calin: an.petT > 0,
        joueur: { d: dist, lacet: ecartAngle(Math.atan2(dx, dz) - an.heading), tangage: -Math.atan2((joueur.y ?? an.y) + 1.2 - (an.y + tete), Math.max(0.6, dist)) },
      });
      v.x = an.x;
      v.z = an.z;
      // le corps suit la pente, entre les sabots de devant et ceux de derrière
      const l = (essieux * echelle) / 2;
      const s = Math.sin(an.heading) * l;
      const c = Math.cos(an.heading) * l;
      const a = this.sol(an.x + s, an.z + c, an.y);
      const b = this.sol(an.x - s, an.z - c, an.y);
      const pente = !(an.suit && Math.abs((a + b) / 2 - an.y) > 0.2) && a !== null && b !== null ? Math.max(-0.35, Math.min(0.35, Math.atan2(b - a, 2 * l))) : 0;
      v.tangage += (pente - v.tangage) * (1 - Math.exp(-6 * dt));
    }
    this.poser(v, an);
    return true;
  }

  poser(v, an) {
    const pose = poseBete(v.etat);
    const { echelle, oeil } = v.etat.bete;
    v.objet.position.set(an.x, an.y + pose.dy * echelle + (an.bond || 0), an.z);
    v.objet.rotation.set(v.tangage, an.heading, 0, 'YXZ');
    for (const nom of ['cou2', 'tete']) v.os[nom].position.copy(v.places[nom]).multiplyScalar(pose.etire);
    for (const nom in pose) {
      const os = v.os[nom];
      if (!os) continue;
      const a = pose[nom];
      if (typeof a === 'number') {
        // paupière : tourne autour de l'axe en travers de l'œil ; à droite, son image dans le miroir
        const s = nom.endsWith('G') ? 1 : -1;
        _q.setFromAxisAngle(_axe.set(oeil.axe[0], s * oeil.axe[1], s * oeil.axe[2]), a * oeil.ferme);
      } else _q.setFromEuler(_e.set(a[0], a[1], a[2], 'YXZ'));
      os.quaternion.copy(_q).multiply(v.repos[nom]);
    }
  }

  fin() {
    for (const [an, v] of this.vues) {
      if (v.vu) continue;
      v.objet.visible = false;
      this.vues.delete(an);
      this.especes[an.sp].libres.push(v);
    }
  }
}

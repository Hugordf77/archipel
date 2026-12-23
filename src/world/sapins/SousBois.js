// Plantes et débris du bois de sapins : mousses, racines, fougères, myrtilliers, champignons, cônes et branches, modelés sous
// Blender (scripts/modeles/sousbois) et rangés dans public/modeles/sousbois.glb. Places : PLANTES (sousbois.gen.js, calculées
// par planter.mjs). Un dessin par pièce (InstancedMesh), avec les seules pièces proches que voit la caméra ; au loin, fougères
// et myrtilliers deviennent deux portraits croisés, le reste rentre dans le sol.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { sousboisMaterial } from '../../render/shaders/sousbois.js';
import { groundAt, solCharge } from '../navigation.js';
import { PLANTES } from './sousbois.gen.js';

// fin : portée (m) ; portrait : au-delà de `pres` m, deux plans croisés ; plat : couchée sur la pente
export const REGLES = {
  mousse: { fin: 36, plat: true },
  racine: { fin: 42, plat: true },
  fougere: { fin: 58, pres: 13, plat: false },
  myrtille: { fin: 50, pres: 12, plat: false },
  branche: { fin: 28, plat: true },
  cepe: { fin: 26, plat: false },
  girolle: { fin: 24, plat: false },
  amanite: { fin: 28, plat: false },
  cone_: { fin: 18, plat: true },
};
export const regleDe = (nom) => REGLES[Object.keys(REGLES).find((k) => nom.startsWith(k))];
const MARGE = 1.5; // m : hystérésis entre une plante et son portrait
const PORTEE = Math.max(...Object.values(REGLES).map((r) => r.fin));

const Y = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Quaternion();
const _n = new THREE.Vector3();
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const LONGUEURS = [0.8, 1.5, 1.6, 2.2]; // m : racines, du tronc à la pointe (scripts/modeles/sousbois/blender/mesures.py)
const champ = new THREE.Frustum();
const boule = new THREE.Sphere();
const solReel = (x, z) => (solCharge(x, z) ? groundAt(x, z).y : -Infinity);

export class SousBois {
  constructor({ root = null, plantes = PLANTES, pousseurs } = {}) {
    this.objet = new THREE.Group();
    this.objet.name = 'sous-bois';
    root?.add(this.objet);
    this.pousseurs = pousseurs;
    this.pieces = Object.entries(plantes).flatMap(([nom, l]) => l.map(([x, z, rot, sc]) => ({ nom, regle: regleDe(nom), x, z, rot, sc, pose: false, loin: false })));
    const xs = this.pieces.map((p) => p.x);
    const zs = this.pieces.map((p) => p.z);
    this.boite = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    this.lots = new Map(); // nom de maillage → { mesh, liste, avant, centre, rayon }
    this.charge = false;
    this.tour = 0;
  }

  async charger(url = `${import.meta.env.BASE_URL}modeles/sousbois.glb`) {
    this.installer(await new GLTFLoader().loadAsync(url));
    return this;
  }

  installer(gltf) {
    const M = {};
    gltf.scene.traverse((o) => { if (o.geometry) M[o.name] = o; });
    const src = Object.values(M)[0].material;
    for (const t of [src.map, src.normalMap]) {
      if (!t) continue;
      t.colorSpace = THREE.NoColorSpace; // les matériaux du jeu travaillent sur les valeurs sRVB telles quelles
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
    const mats = new Map();
    const matiere = (fin) => {
      if (!mats.has(fin)) mats.set(fin, sousboisMaterial({ couleur: src.map, relief: src.normalMap, fin, pousseurs: this.pousseurs }));
      return mats.get(fin);
    };
    const nombre = {};
    for (const p of this.pieces) nombre[p.nom] = (nombre[p.nom] || 0) + 1;
    for (const [nom, n] of Object.entries(nombre)) for (const cle of regleDe(nom).pres ? [nom, `loin_${nom}`] : [nom]) {
      const g = M[cle].geometry;
      if (!g.attributes.aTeinte) g.setAttribute('aTeinte', g.attributes.color);
      g.deleteAttribute('color');
      g.computeBoundingSphere();
      const o = new THREE.InstancedMesh(g, matiere(regleDe(nom).fin), n);
      o.name = `sousbois-${cle}`;
      o.count = 0;
      o.frustumCulled = false; // tri fait ici (update)
      o.matrixAutoUpdate = false;
      o.renderOrder = -1; // avant le terrain : le sol caché dessous n'est pas éclairé pour rien
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
      this.objet.add(o);
      this.lots.set(cle, { mesh: o, liste: [], avant: [], centre: g.boundingSphere.center.y, rayon: g.boundingSphere.radius });
    }
    this.charge = true;
  }

  // au sol, penchée avec lui si elle est couchée ; faux tant que le relief n'est pas là
  poser(p, sol = solReel) {
    const y = sol(p.x, p.z);
    if (!Number.isFinite(y)) return false;
    const d = 0.25;
    const [a, b, c, e] = [sol(p.x - d, p.z), sol(p.x + d, p.z), sol(p.x, p.z - d), sol(p.x, p.z + d)];
    if (![a, b, c, e].every(Number.isFinite)) return false;
    _n.set(a - b, 2 * d, c - e).normalize();
    if (!p.regle.plat) _n.lerp(Y, 0.75).normalize();
    _q.setFromUnitVectors(Y, _n).multiply(_p.setFromAxisAngle(Y, p.rot));
    if (p.nom.startsWith('racine')) {
      // la corde va du tronc au point où la racine replonge : le bout ne décolle pas d'une pente qui se creuse
      const L = LONGUEURS[+p.nom.at(-1)] * p.sc;
      const [cx, cz] = [Math.cos(p.rot) * L, -Math.sin(p.rot) * L];
      const bout = sol(p.x + cx, p.z + cz);
      if (!Number.isFinite(bout)) return false;
      _x.set(cx, bout - y, cz).normalize();
      _z.crossVectors(_x, _n).normalize();
      _q.setFromRotationMatrix(_m.makeBasis(_x, _n.crossVectors(_z, _x), _z));
    }
    p.y = y;
    // une plante droite s'enfonce un peu du côté bas de la pente
    const bas = p.regle.plat ? 0 : Math.max(0, y - Math.min(a, b, c, e)) * 0.25;
    p.matrice = new THREE.Matrix4().compose(new THREE.Vector3(p.x, y - bas, p.z), _q, new THREE.Vector3().setScalar(p.sc));
    const h = (k) => Math.abs(Math.sin(p.x * 12.9898 + p.z * 78.233 + k) * 43758.5453) % 1;
    const clair = 0.86 + h(0) * 0.24;
    p.teinte = [clair * (0.95 + h(1) * 0.12), clair, clair * (0.92 + h(2) * 0.12)];
    p.pose = true;
    return true;
  }

  reposer([x0, z0, x1, z1]) {
    for (const p of this.pieces) if (p.pose && p.x > x0 - 2 && p.x < x1 + 2 && p.z > z0 - 2 && p.z < z1 + 2) p.pose = false;
    this.sale = true;
  }

  poserAttente() {
    const n = this.pieces.length;
    const t0 = performance.now();
    for (let k = 0; k < n; k++) {
      const p = this.pieces[this.tour++ % n];
      if (p.pose) continue;
      if (!this.poser(p)) break; // relief absent : inutile d'insister cette image
      this.sale = true;
      if (performance.now() - t0 > 0.4) break;
    }
    this.tour %= n;
  }

  update({ x, z }, camera = null) {
    if (!this.charge) return;
    const [x0, z0, x1, z1] = this.boite;
    this.objet.visible = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < PORTEE;
    if (!this.objet.visible) return;
    this.poserAttente();
    for (const l of this.lots.values()) [l.avant, l.liste] = [l.liste, l.avant];
    for (const l of this.lots.values()) l.liste.length = 0;
    if (camera) champ.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.objet.matrixWorld));
    for (const p of this.pieces) {
      if (!p.pose) continue;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > p.regle.fin) continue;
      p.loin = !!p.regle.pres && d > p.regle.pres + (p.loin ? -MARGE : MARGE);
      const l = this.lots.get(p.loin ? `loin_${p.nom}` : p.nom);
      boule.center.set(p.x, p.y + l.centre * p.sc, p.z);
      boule.radius = l.rayon * p.sc * 1.2 + 0.3;
      if (!camera || champ.intersectsSphere(boule)) l.liste.push(p);
    }
    for (const l of this.lots.values()) {
      if (!this.sale && l.liste.length === l.avant.length && l.liste.every((p, i) => p === l.avant[i])) continue;
      l.mesh.count = l.liste.length;
      l.liste.forEach((p, i) => {
        l.mesh.setMatrixAt(i, p.matrice);
        l.mesh.instanceColor.array.set(p.teinte, i * 3);
      });
      l.mesh.instanceMatrix.needsUpdate = l.mesh.instanceColor.needsUpdate = true;
    }
    this.sale = false;
  }
}

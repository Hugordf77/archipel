// Vieux chênes : sculptés sous Blender (scripts/modeles/chene/blender, d'après l'image de l'utilisateur), allégés et cuits
// par jeu.sh en public/modeles/chene.glb, et cinq sculptures sœurs (formes.js), chacune dans son fichier. Places : CHENES (world/arbres.js).
//
// Le fichier porte le tronc (textures cuites : toonMaterial, option cartes), sa version lointaine, les rameaux (tubes) et
// un point par feuille (place, orientation, teinte, forme). Chaque point devient ici une carte pliée du matériau des
// feuilles (feuilleMaterial). Les feuilles du fichier sont mélangées : les premières suffisent à un houppier allégé, en
// cartes plus grandes. Un seul dessin (InstancedMesh) par maillage et par niveau, avec les seuls arbres que voit la caméra.
import { massifEn, sentierPres } from '../chemins/sentiers.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { toonMaterial, feuilleMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW, U } from '../../core/globals.js';
import { chenesDeSection } from './neufs.js';
import { FORMES } from './formes.js';
import { SECTION } from '../islands/gen/forme.js';
import { TAILLE_T } from '../edition/terres.js';
import { COUCHE } from '../edition/terrain.js';
import { eauSous } from '../edition/eaux.js';
import { groundAt, solCharge, addObstacles, removeObstacles } from '../navigation.js';

// Le même moteur porte les sapins (world/sapins/Sapins.js) : `espece` donne le fichier, les niveaux et les mesures de l'arbre.
export const HAUTEUR = 12; // m, à l'échelle 1
export const RAYON = FORMES[0].tronc[2]; // m : le tronc et le haut des racines arrêtent le joueur
const TAILLE_MAX = 0.32; // m : taille d'une feuille codée 1 dans le fichier
const SOUS_MER = -1; // m : aucun arbre ne pousse sous ce niveau
const PORTEE = 3000; // m : au-delà, rien (1 400 jusqu'au 17/12/2026)
const ESSAIS_MIN = 8; // arbres essayés par image au moins, puis jusqu'à TEMPS_POSE ms
const TEMPS_POSE = 0.4;
const MARGE = 4; // m : hystérésis entre deux niveaux
// part des feuilles et grandissement des cartes, par niveau ; jusqu'à `fin` mètres
export const NIVEAUX = [
  { nom: 'pres', part: 1, taille: 1, fin: 28, tronc: 'chene_tronc', rameaux: true },
  { nom: 'moyen', part: 0.3, taille: 1.65, fin: 75, tronc: 'chene_tronc' },
  { nom: 'loin', part: 0.09, taille: 3.5, fin: 190, tronc: 'chene_loin' },
  { nom: 'horizon', part: 0.035, taille: 5.6, fin: 650, tronc: 'chene_loin' },
  // vue étendue : moins de quinze pixels de haut, quelques grandes cartes sans tronc (il serait plus fin qu'un pixel)
  { nom: 'large', part: 0.009, taille: 11, fin: Infinity, tronc: null },
];
// ombres : la passe ignore la découpe, d'où des cartes un peu plus petites ; jusqu'à `fin` mètres (cartes d'ombre du Pipeline)
const OMBRES = [
  { part: 0.14, taille: 1.7, fin: 45 },
  { part: 0.035, taille: 3.2, fin: 190 },
];

// case de l'atlas (3 × 2) couverte par une carte, en longueurs de feuille (jeu_glb.py : LARG, HAUT)
const LARG = 0.8;
const HAUT = 1.14;
export const CARTE = [[-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([a, b]) => ({
  p: new THREE.Vector3((a * LARG) / 2, b * HAUT, Math.abs(a) * 0.12 - b * 0.12),
  n: new THREE.Vector3(-a * 0.3, 0.1, 1).normalize(),
  u: (a + 1) / 2,
  v: b,
}));
const FACES = [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4];

// cartes des `part` premières feuilles du nuage de points du fichier
// carte : ses six coins ; placer : case de l'atlas d'une forme, en [u, v, largeur, hauteur]
const CASE = (forme) => [((forme % 3) * 341) / 1024, Math.floor(forme / 3) / 2, 340 / 1024, 1 / 2];
export function cartesFeuilles(points, { part = 1, taille = 1 } = {}, { carte = CARTE, placer = CASE, tailleMax = TAILLE_MAX } = {}) {
  const { position, _orient: orient, _teinte: teinte, _couronne: couronne } = points.attributes;
  const n = Math.max(1, Math.round(position.count * part));
  const N = n * 6;
  const pos = new Float32Array(N * 3);
  const anc = new Float32Array(N * 3);
  const uv = new Float32Array(N * 2);
  const nor = new Int8Array(N * 3);
  const norC = new Int8Array(N * 3);
  const col = new Uint8Array(N * 3);
  const alea = new Uint8Array(N * 2);
  const index = new Uint32Array(n * 12);
  const q = new THREE.Quaternion();
  const a = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    a.fromBufferAttribute(position, i);
    q.fromBufferAttribute(orient, i).normalize();
    const s = couronne.getW(i) * tailleMax * taille;
    const [cu, cv, cl, ch] = placer(teinte.getW(i));
    for (let c = 0; c < 6; c++) {
      const k = i * 6 + c;
      const m = carte[c];
      v.copy(m.p).multiplyScalar(s).applyQuaternion(q).add(a).toArray(pos, k * 3);
      a.toArray(anc, k * 3);
      v.copy(m.n).applyQuaternion(q);
      nor.set([v.x * 127, v.y * 127, v.z * 127], k * 3);
      norC.set([couronne.getX(i) * 127, couronne.getY(i) * 127, couronne.getZ(i) * 127], k * 3);
      uv[k * 2] = cu + m.u * cl;
      uv[k * 2 + 1] = cv + (1 - m.v) * ch;
      col.set([teinte.getX(i), teinte.getY(i), teinte.getZ(i)], k * 3);
      // frémissement propre à chaque feuille
      alea.set([(i * 97) & 255, (i * 57) & 255], k * 2);
    }
    for (let f = 0; f < 12; f++) index[i * 12 + f] = i * 6 + FACES[f];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  g.setAttribute('aAncre', new THREE.BufferAttribute(anc, 3));
  g.setAttribute('aNorC', new THREE.BufferAttribute(norC, 3, true));
  g.setAttribute('aFeuille', new THREE.BufferAttribute(alea, 2, true));
  g.setAttribute('aSway', new THREE.BufferAttribute(new Uint8Array(N).fill(140), 1, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}

const Y = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const champ = new THREE.Frustum();
const boule = new THREE.Sphere();
const CARTE_FINE = 60; // m : arbres rangés en tête des ombres (carte fine : ± 34 m, et leur houppier)

// Passe d'ombre (22/12/2026, cadence) : la carte fine ne couvre que ± 34 m, et les 130 autres chênes y étaient dessinés
// pour rien (un demi-million de triangles par image). Juste avant le dessin, on s'arrête au dernier arbre que voit la
// caméra de la carte : la même ombre. update() range les arbres proches en tête, pour que ce dernier vienne tôt
export function limiterOmbre(o) {
  let plein = 0;
  o.onBeforeRender = (_r, _s, cam) => {
    plein = o.count;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    champ.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(o.matrixWorld));
    let n = plein;
    while (n > 0) {
      o.getMatrixAt(n - 1, _m);
      if (champ.intersectsSphere(boule.copy(o.geometry.boundingSphere).applyMatrix4(_m))) break;
      n--;
    }
    o.count = n;
  };
  o.onAfterRender = () => {
    o.count = plein;
  };
}

// niveau de détail à la distance d (m), avec une marge autour du niveau courant
export function niveauPour(d, courant = -1, niveaux = NIVEAUX) {
  for (let i = 0; i < niveaux.length; i++) if (d < niveaux[i].fin + (i === courant ? MARGE : 0)) return i;
  return niveaux.length - 1;
}

// centre, rayon : sphère qui tient l'arbre (m, à l'échelle 1) ; tronc : ce qui arrête le joueur ;
// petits : les jeunes arbres perdent leur détail de plus près ; matieres et pieces :
// matériaux, et maillages [géométrie, matériau] d'un niveau ou d'une ombre, tirés du fichier ;
// formes : silhouettes (a.forme), chacune avec ses maillages ; source : préfixe des pièces du fichier s'il n'est pas le nom ;
// portee : distance où l'espèce disparaît ; mesures : fichier, tronc et pied propres à chaque silhouette ; ecorce : le
// matériau du tronc d'un fichier (les autres sont communs)
const ecorce = (cartes) => toonMaterial({ cartes, outline: 0.35, rim: 0.6, pigment: 0.3, rough: 0.92 });
const CHENE = {
  nom: 'chene', fichier: 'modeles/chene.glb', niveaux: NIVEAUX, ombres: OMBRES, centre: 6, rayon: 11, sentier: 3,
  matieres: (cartes, atlas) => ({
    ecorce: ecorce(cartes),
    rameaux: toonMaterial({ color: new THREE.Color(0.33, 0.27, 0.21), outline: 0, rim: 0.4, pigment: 0.3, rough: 0.9 }),
    feuilles: feuilleMaterial({ leafTex: atlas, lod: null, famille: false, wind: 0.05, flutter: 0.16, cire: 0.7 }),
  }),
  formes: FORMES.length, mesures: FORMES, ecorce,
  niveau: (n, geo, mats) => [...(n.tronc ? [[geo(n.tronc), mats.ecorce]] : []), ...(n.rameaux ? [[geo('chene_rameaux'), mats.rameaux]] : []), [cartesFeuilles(geo('chene_feuilles'), n), mats.feuilles]],
  ombre: (n, geo, mats) => [[geo('chene_loin'), mats.ecorce], [cartesFeuilles(geo('chene_feuilles'), n), mats.ecorce]],
};

// pièces d'un fichier par nom ; places sur 16 bits, à l'échelle du nœud (famille/alleger.py) : remises en mètres
function pieces(gltf) {
  const M = {};
  gltf.scene.traverse((o) => {
    if (!o.geometry) return;
    M[o.name] = o;
    const p = o.geometry.attributes.position;
    if (o.scale.x === 1 || !p) return;
    const q = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) q.set([p.getX(i) * o.scale.x, p.getY(i) * o.scale.y, p.getZ(i) * o.scale.z], i * 3);
    o.geometry.setAttribute('position', new THREE.BufferAttribute(q, 3));
    o.geometry.boundingBox = o.geometry.boundingSphere = null;
    o.scale.setScalar(1);
  });
  return M;
}

export class Chenes {
  // arbres : [{ x, z, rot, sc, fond, forme, serre }] ; serre : dans un bosquet, le détail s'arrête plus tôt (voisins devant)
  constructor({ root = null, arbres = [], espece = CHENE } = {}) {
    this.espece = espece;
    this.objet = new THREE.Group();
    this.objet.name = `${espece.nom}s`;
    root?.add(this.objet);
    this.arbres = arbres.map((a) => ({ rot: 0, sc: 1, ...a, pose: false, niveau: -1 }));
    this.fixes = this.arbres;
    // chênes des terres nouvelles (neufs.js), par section de la mer : clé → arbres
    this.neufs = new Map();
    this.aSemer = new Map(); // sections à (re)semer : clé → [couche, i, j]
    this.obstacles = [];
    this.charge = false;
    this.compagnons = []; // autres espèces, reposées en même temps (Game : sapins)
    this.heritiers = []; // espèces dessinées avec le même fichier (buissons), installées avec lui
    this.tour = 0; // prochain arbre à essayer de poser
    this.lots = [];
  }

  async charger(url = `${import.meta.env.BASE_URL}${this.espece.fichier}`) {
    const lire = (u) => new GLTFLoader().loadAsync(u);
    // une sculpture qui manque ne retire pas ses arbres : ils prennent la forme du chêne d'origine
    const autres = (this.espece.mesures || []).slice(1).map((m) => lire(`${import.meta.env.BASE_URL}${m.fichier}`).catch((e) => console.warn('[chenes]', m.fichier, e)));
    const gltf = await lire(url);
    this.installer(gltf, await Promise.all(autres));
    for (const c of this.heritiers) c.installer(gltf);
    return this;
  }

  // autres : fichiers des silhouettes 1, 2… (espece.mesures)
  installer(gltf, autres = []) {
    const E = this.espece;
    const M = pieces(gltf);
    const source = E.source || E.nom;
    const cartesDe = (P) => {
      const m = P[`${source}_tronc`].material;
      return { couleur: m.map, relief: m.normalMap, masques: m.emissiveMap };
    };
    const cartes = cartesDe(M);
    const soeurs = autres.map((g) => g && pieces(g));
    const atlas = Object.values(M).find((o) => o.material.alphaTest || o.name === `${source}_feuilles`).material.map;
    for (const t of [cartes, ...soeurs.map((P) => (P ? cartesDe(P) : {}))].flatMap((c) => Object.values(c)).concat(atlas)) {
      if (!t) continue;
      // les matériaux du jeu travaillent sur les valeurs sRVB telles quelles
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
    const mats = E.matieres(cartes, atlas);
    // pièces et matériaux d'une silhouette
    const geo = (f) => (nom) => (soeurs[f - 1] || M)[nom].geometry;
    const matsDe = [mats, ...soeurs.map((P) => (P ? { ...mats, ecorce: E.ecorce(cartesDe(P)) } : mats))];
    // lots : un groupe de maillages par niveau, puis par ombre ; `liste` : ses arbres du moment
    const lot = (nom, f, paires, calque) => {
      const l = { nom, forme: f, liste: [], meshes: [] };
      const places = this.places(f);
      for (const [g, mat] of paires) {
        const o = new THREE.InstancedMesh(g, mat, places);
        o.name = `${E.nom}-${nom}`;
        o.count = 0;
        o.visible = false;
        // tri fait ici (update) ; les matrices bougent : ni sphère englobante ni tri de three
        o.frustumCulled = false;
        o.matrixAutoUpdate = false;
        o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (mat.name === 'feuille') o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(places * 3), 3).setUsage(THREE.DynamicDrawUsage);
        if (calque != null) {
          o.layers.set(calque);
          limiterOmbre(o);
        }
        this.objet.add(o);
        l.meshes.push(o);
      }
      this.lots.push(l);
      return l;
    };
    // silhouettes à la suite : le lot du niveau i de la silhouette f est au rang f × (nombre de niveaux) + i
    this.formes = Math.min(E.formes || 1, 1 + Math.max(0, ...this.arbres.map((a) => a.forme || 0)));
    const parForme = (faire) => Array.from({ length: this.formes }, (_, f) => faire(f, f ? `-${f}` : '')).flat();
    this.niveaux = parForme((f, s) => E.niveaux.map((n) => lot(n.nom + s, f, E.niveau(n, geo(f), matsDe[f] || mats, f))));
    this.ombres = parForme((f, s) => E.ombres.map((n, i) => lot(`ombre-${i}${s}`, f, E.ombre(n, geo(f), matsDe[f] || mats, f), LAYER_SHADOW)));
    this.charge = true;
  }

  // pose au point le plus bas sous les racines : aucune ne flotte sur la pente. Faux tant que le relief n'est pas là
  poser(a, sol = (x, z) => (solCharge(x, z) ? groundAt(x, z).y : -Infinity)) {
    let y = Infinity;
    const { tronc, pied } = this.espece.mesures?.[a.forme || 0] || this.espece;
    const r = pied * a.sc;
    // relief absent dès le premier point : inutile de lire les autres (des milliers d'arbres attendent le leur)
    for (let i = 0; i < 8 && y !== -Infinity; i++) y = Math.min(y, sol(a.x + Math.cos((i * Math.PI) / 4) * r, a.z + Math.sin((i * Math.PI) / 4) * r));
    // sol sous la mer : une section de mer voisine est arrivée avant l'île et répond par son fond (23/12/2026 : des bosquets
    // entiers restaient enterrés à − 16 m, invisibles mais solides). L'arbre attend le vrai relief
    if (!Number.isFinite(y) || y < SOUS_MER) return false;
    a.y = y;
    a.pose = true;
    // dans un lac ou un cours d'eau de l'Atelier : ni arbre ni obstacle, tant que l'eau est là
    a.noye = !!COUCHE.eaux.length && !!eauSous(COUCHE.eaux, a.x, a.z, 1.5);
    // sentier ou forte pente de montagne : pas d'arbre non plus
    if (!a.noye && massifEn(a.x, a.z)) a.noye = groundAt(a.x, a.z).y - y > r * 1.1;
    if (!a.noye) a.noye = sentierPres(a.x, a.z)?.d < this.espece.sentier + a.sc;
    if (a.noye) return true;
    a.matrice = new THREE.Matrix4().compose(new THREE.Vector3(a.x, y, a.z), new THREE.Quaternion().setFromAxisAngle(Y, a.rot), new THREE.Vector3().setScalar(a.sc));
    // un vert un peu différent d'un arbre à l'autre, toujours le même pour une place donnée
    const h = (k) => Math.abs(Math.sin(a.x * 12.9898 + a.z * 78.233 + k) * 43758.5453) % 1;
    const clair = 0.88 + h(0) * 0.2;
    a.teinte = [clair * (0.94 + h(1) * 0.16), clair, clair * (0.9 + h(2) * 0.12)];
    // tronc penché : son cercle n'est pas au milieu des racines
    const [tx, tz, tr] = Array.isArray(tronc) ? tronc : [0, 0, tronc];
    const [c, s] = [Math.cos(a.rot) * a.sc, Math.sin(a.rot) * a.sc];
    const o = { x: a.x + tx * c + tz * s, z: a.z - tx * s + tz * c, r: tr * a.sc };
    this.obstacles.push(o);
    a.obstacle = o;
    addObstacles([o]);
    return true;
  }

  // arbres de chaque silhouette
  compter() {
    const n = new Array(this.formes).fill(0);
    for (const a of this.arbres) n[Math.min(a.forme || 0, this.formes - 1)]++;
    return n;
  }

  // places réservées dans les tampons d'instances d'une silhouette : au moins une par arbre
  places(f) {
    this.reserves ||= this.compter().map((n) => Math.max(1, n));
    return this.reserves[f];
  }

  // sections de la mer à semer (neufs.js) : celles que touche la boîte absolue, ou toutes (chargement) ; quelques-unes
  // par image (update)
  semerZone(couche, boite = null) {
    const ajouter = (i, j) => this.aSemer.set(`${i},${j}`, [couche, i, j]);
    if (boite) {
      const [i0, j0, i1, j1] = boite.map((v) => Math.floor(v / SECTION));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) ajouter(i, j);
      return;
    }
    const n = TAILLE_T / SECTION;
    for (const cle of couche.terres.keys()) {
      const [ti, tj] = cle.split(',').map(Number);
      for (let j = tj * n; j < (tj + 1) * n; j++) for (let i = ti * n; i < (ti + 1) * n; i++) ajouter(i, j);
    }
  }

  // chênes d'une section de terre nouvelle (Atelier du monde), à la place de ceux qu'elle avait
  semer(cle, arbres) {
    const vieux = this.neufs.get(cle) || [];
    if (!vieux.length && !arbres.length) return;
    const partis = new Set(vieux.map((a) => a.obstacle).filter(Boolean));
    if (partis.size) {
      removeObstacles([...partis]);
      this.obstacles = this.obstacles.filter((o) => !partis.has(o));
    }
    if (arbres.length) this.neufs.set(cle, arbres.map((a) => ({ ...a, pose: false, niveau: -1 })));
    else this.neufs.delete(cle);
    this.arbres = [...this.fixes, ...[...this.neufs.values()].flat()];
    this.sale = true;
    if (!this.charge) return;
    // tampons trop petits : refaits avec de la marge
    const petites = this.compter().map((n, f) => n > this.reserves[f] && (this.reserves[f] = Math.ceil(n * 1.4) + 50));
    for (const l of this.lots) {
      const places = petites[l.forme];
      if (places) for (const o of l.meshes) {
        o.dispose();
        o.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(places * 16), 16).setUsage(THREE.DynamicDrawUsage);
        if (o.instanceColor) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(places * 3), 3).setUsage(THREE.DynamicDrawUsage);
        o.count = 0;
      }
    }
  }

  // relief changé (Atelier du monde) dans la boîte absolue [x0, z0, x1, z1] : chênes reposés au sol
  reposer([x0, z0, x1, z1]) {
    for (const c of this.compagnons) c.reposer([x0, z0, x1, z1]);
    for (const a of this.arbres) {
      if (!a.pose || a.x < x0 - 3 || a.x > x1 + 3 || a.z < z0 - 3 || a.z > z1 + 3) continue;
      if (a.obstacle) {
        removeObstacles([a.obstacle]);
        this.obstacles = this.obstacles.filter((o) => o !== a.obstacle);
        a.obstacle = null;
      }
      a.pose = false;
      this.poser(a);
      this.sale = true;
    }
  }

  retirer() {
    removeObstacles(this.obstacles);
    this.obstacles = [];
    for (const a of this.arbres) a.pose = false;
    this.objet.removeFromParent();
  }

  // pose les arbres dont le relief vient d'arriver : quelques-uns par image, à tour de rôle. Tous à la fois, toutes les
  // 0,4 s (jusqu'au 22/12/2026), 1 900 arbres en attente bloquaient l'image plus de 100 ms
  poserAttente(x, z) {
    const n = this.arbres.length;
    const t0 = performance.now();
    let essais = 0;
    for (let k = 0; k < n; k++) {
      if (this.tour >= n) this.tour = 0;
      const a = this.arbres[this.tour++];
      if (a.pose || Math.hypot(x - a.x, z - a.z) > (this.espece.portee || PORTEE)) continue;
      this.poser(a);
      if (++essais >= ESSAIS_MIN && performance.now() - t0 > TEMPS_POSE) break;
    }
  }

  // range les arbres par niveau selon la place { x, z } du joueur ; avec une caméra, ceux qu'elle ne voit pas sont sautés
  update({ x, z }, dt = 0, camera = null) {
    if (!this.charge) return;
    if (this.aSemer.size) {
      const t0 = performance.now();
      for (const [k, [couche, i, j]] of this.aSemer) {
        this.aSemer.delete(k);
        this.semer(k, chenesDeSection(couche, i, j));
        if (performance.now() - t0 > 2) break;
      }
    }
    for (const l of this.lots) [l.avant, l.liste] = [l.liste, []];
    if (camera) champ.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.objet.matrixWorld));
    this.poserAttente(x, z);
    // ombres : arbres proches (vus de l'astre) en tête de liste, voir limiterOmbre
    const s = U.uSunDir.value;
    const h = Math.hypot(s.x, s.z) || 1;
    const { niveaux, ombres, centre, rayon, petits, portee = PORTEE } = this.espece;
    const loins = this.ombres.map(() => []);
    for (const a of this.arbres) {
      if (!a.pose || a.noye) continue;
      const d = Math.hypot(x - a.x, z - a.z);
      if (d > portee) continue;
      const f = Math.min(a.forme || 0, this.formes - 1);
      // un grand arbre garde son détail de plus loin
      // (fond : rangée derrière d'autres arbres, qui la cachent à moitié)
      const vu = (d * (1 + 0.45 * (a.fond || 0) + (a.serre || 0))) / (petits ? Math.sqrt(a.sc) : Math.max(1, Math.sqrt(a.sc)));
      a.niveau = niveauPour(vu, a.niveau, niveaux);
      // sphère large : caméra de l'image d'avant, courbure du monde et vent
      boule.center.set(a.x, a.y + centre * a.sc - d * d * 2e-6, a.z);
      boule.radius = rayon * Math.max(1, a.sc) + d * 0.04;
      if (!camera || champ.intersectsSphere(boule)) this.niveaux[f * niveaux.length + a.niveau].liste.push(a);
      let o = ombres.findIndex((n) => vu < n.fin);
      if (o < 0) continue;
      o += f * ombres.length;
      const le = ((a.x - x) * s.x + (a.z - z) * s.z) / h;
      const travers = ((a.x - x) * s.z - (a.z - z) * s.x) / h;
      (Math.max(Math.abs(travers), Math.abs(le * s.y)) < CARTE_FINE ? this.ombres[o].liste : loins[o]).push(a);
    }
    loins.forEach((l, o) => this.ombres[o].liste.push(...l));
    for (const l of this.lots) {
      if (!this.sale && l.liste.length === l.avant.length && l.liste.every((a, i) => a === l.avant[i])) continue;
      for (const m of l.meshes) {
        m.count = l.liste.length;
        m.visible = m.count > 0;
        l.liste.forEach((a, i) => {
          m.setMatrixAt(i, a.matrice);
          if (m.instanceColor) m.instanceColor.array.set(a.teinte, i * 3);
        });
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
    this.sale = false;
  }
}

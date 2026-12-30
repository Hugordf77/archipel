// La salle de la taverne (25/12/2026, demande de l'utilisateur : « je veux que tu refasses entièrement la pièce selon la photo »), d'après
// docs/taverne/reference.webp. Tout est construit dans Blender (scripts/modeles/taverne/blender) : salle.glb, un maillage par matière ;
// temoins.glb et tissus.glb, les pièces répétées, posées ici d'après salle.json.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { matiereCuite } from '../bar/matieres.js';
import { PLAN, SOL } from './plan.js';
import { avantBrume, brancherLueurs, chargerLueurs, vaciller } from './lueurs.js';
import { cieux, etincelles, feuAtre, flammes, halos, matiereVerre, percerCire, rayons } from './feux.js';

const VERRE = -0.31; // cœur de la flamme sous l'anneau de la lanterne
const MECHE = { bougie: 0.104, bougie_haute: 0.134, bougie_basse: 0.062 };
export const ATRE = { x: -8.02, y: 0.70 + SOL, z: -3.45 };

function ardoises() {
  const c = document.createElement('canvas');
  [c.width, c.height] = [1536, 512];
  const g = c.getContext('2d');
  g.fillStyle = '#26262b';
  g.fillRect(0, 0, 1536, 512);
  for (let i = 0; i < 260; i++) { // craie mal effacée
    g.fillStyle = `rgba(190,185,195,${0.006 + 0.016 * ((i * 0.618) % 1)})`;
    g.fillRect(((i * 611) % 1536) - 80, (i * 197) % 512, 90 + ((i * 53) % 190), 5 + ((i * 7) % 20));
  }
  g.fillStyle = '#eadfca';
  g.textAlign = 'center';
  const police = (n) => { g.font = `${n}px "Chalkduster", "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive`; };
  const ecrire = (x, L) => L.forEach(([t, n, y]) => { police(n); g.fillText(t, x, y, 690); });
  ecrire(384, [['Au Lys Couronné', 78, 118], ['Potage du jour', 52, 222], ['Rôti et pain noir', 52, 306], ['Tarte aux pommes', 52, 390]]);
  ecrire(1152, [['Bières et cidres', 74, 118], ['Brune des moines .. 2', 48, 220], ['Cidre du verger ... 2', 48, 300], ['Hydromel .......... 3', 48, 380], ['Lait chaud ........ 1', 48, 460]]);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  return t;
}
const uni = (r, v, b = 255) => {
  const t = new THREE.DataTexture(new Uint8Array([r, v, b, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};

const lues = new Map();
export function lecteur(base) {
  const ch = new THREE.TextureLoader();
  const lire = (chemin, repete) => {
    if (lues.has(chemin)) return lues.get(chemin); // la salle et la maison partagent leurs images
    const t = ch.load(base + chemin);
    lues.set(chemin, t);
    if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    else t.flipY = false;
    return t;
  };
  const tuile = (nom, couleur, force = 1, plus = {}) => matiereCuite(...['couleur', 'relief', 'masques'].map((k) => lire(`textures/matieres/interieur/${nom}-${k}.jpg`, true)), { vertexColors: true, color: new THREE.Color(...couleur), ...plus }, force);
  return { lire, tuile };
}

function matieres(base) {
  const { lire, tuile } = lecteur(base);
  const M = {
    bois: tuile('bois_taverne', [1.46, 1.44, 1.60], 0.85),
    pierre: tuile('taille', [1.16, 1.20, 1.38], 1.0),
    dalle: tuile('taille', [1.24, 1.22, 1.30], 0.9),
    fer: tuile('fer', [0.95, 0.92, 0.92]),
    tissu: matiereCuite(...['couleur', 'relief', 'masques'].map((k) => lire(`modeles/taverne/tissus-${k}.jpg`)), { vertexColors: true, color: new THREE.Color(1.15, 1.15, 1.2) }),
    ardoise: matiereCuite(ardoises(), uni(128, 128), uni(255, 205, 0), {}),
    uni: toonMaterial({ color: 0xffffff, vertexColors: true, rough: 0.38, rim: 0, pigment: 0, outline: 0.2 }),
    verre: toonMaterial({ color: 0xffffff, vertexColors: true, rough: 0.12, rim: 0, pigment: 0, outline: 0.1 }),
    feuille: toonMaterial({ color: 0xffffff, vertexColors: true, rough: 0.62, rim: 0, pigment: 0, outline: 0.1, side: THREE.DoubleSide }),
    braise: toonMaterial({ color: 0xffffff, vertexColors: true, rough: 0.9, rim: 0, pigment: 0, outline: 0 }),
    ombre: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
  };
  // le verre laisse passer les lumières de derrière : cœur plus clair, vu de face
  M.verre.userData.apres = '  /* bouteille */\n';
  avantBrume(M.verre, '  /* bouteille */\n  { float fB = clamp(dot(N, V), 0.0, 1.0); col += versLin(albedo) * vec3(1.0, 0.62, 0.30) * fB * fB * 0.55; }\n');
  M.braise.userData.apres = '  /* braise */\n';
  const temps = /uniform float uTime;/.test(M.braise.fragmentShader.slice(0, M.braise.fragmentShader.indexOf('#ifdef'))) ? '' : 'uniform float uTime;';
  avantBrume(M.braise, '  /* braise */\n  { float pB = 0.75 + 0.25 * sin(uTime * 1.7 + vWorldPos.x * 23.0 + vWorldPos.z * 31.0); col = versLin(albedo) * smoothstep(0.25, 0.9, albedo.r) * 4.2 * pB + col * 0.3; gAmbiant = 0.0; }\n', temps);
  return M;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Vector3();
const _p = new THREE.Vector3();
const HAUT = new THREE.Vector3(0, 1, 0);
function semer(groupe, nom, { geo, mat }, places, ombre = true) {
  const lot = new THREE.InstancedMesh(geo, mat, places.length);
  places.forEach(([x, y, z, cap = 0, k = 1], i) => lot.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(HAUT, cap), _e.setScalar(k))));
  lot.name = nom;
  lot.frustumCulled = false; // une seule boîte pour toute la salle n'écarterait jamais rien
  if (ombre) lot.layers.enable(LAYER_SHADOW);
  groupe.add(lot);
  return lot;
}

// place dans l'image, rangée sur deux octets (maillage.py)
export function deplier(m) {
  const t = m.geometry.attributes.uv;
  if (!t) return;
  const [u, v, k] = m.userData.uv;
  m.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(t.count * 2).map((_, i) => t.array[i] / 65535 * k + (i % 2 ? v : u)), 2));
}

// lanternes, bougies, tabourets, tonneaux… : une pièce, plusieurs places ; avec leurs verres, flammes et halos
export function poser(groupe, o, poses, feux = []) {
  const meches = [];
  for (const [nom, places] of Object.entries(poses)) {
    if (!places.length) continue;
    if (!o[nom]) throw new Error(`taverne : « ${nom} » absent des fichiers`);
    if (MECHE[nom]) {
      semer(groupe, nom, { geo: o[nom].geo, mat: o.cire }, places);
      for (const [x, y, z, , k] of places) {
        meches.push([x, y + MECHE[nom] * k, z, 0, k * 1.35]);
        feux.push([x, y + (MECHE[nom] + 0.03) * k, z, 0, 0.36 * k]);
      }
    } else semer(groupe, nom, o[nom], places, nom !== 'chainon');
  }
  const lanternes = poses.lanterne ?? [];
  for (const [x, y, z, , k = 1] of lanternes) feux.push([x, y + VERRE * k, z, 0, 0.8 * k]);
  // verres des lanternes : une seule géométrie, chacun avec la place de sa flamme
  const verre = new THREE.Mesh(mergeGeometries(lanternes.map(([x, y, z, cap, k = 1]) => {
    const g = o.lanterne_verre.geo.clone().scale(k, k, k).rotateY(cap).translate(x, y, z);
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal'].includes(a)) g.deleteAttribute(a);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [x, y + VERRE * k, z][i % 3]), 3));
    return g;
  })), matiereVerre());
  verre.name = 'verres';
  groupe.add(verre);
  if (meches.length) semer(groupe, 'flammes', flammes(), meches, false);
  const h = semer(groupe, 'halos', halos(), feux, false);
  h.renderOrder = 4;
  return feux;
}

export async function monterSalle(scene, dirSoleil, base = import.meta.env.BASE_URL) {
  const ch = new GLTFLoader();
  const [salle, temoins, tissus] = await Promise.all([...['salle', 'temoins', 'tissus'].map((n) => ch.loadAsync(`${base}modeles/taverne/${n}.glb`)), chargerLueurs(base)]);
  const groupe = new THREE.Group();
  groupe.name = 'taverne';
  const M = matieres(base);
  salle.scene.updateMatrixWorld(true);
  for (const m of [...salle.scene.children]) {
    const nom = m.name.split('~')[0]; // une matière lourde vient en plusieurs morceaux
    if (!M[nom]) throw new Error(`taverne : matière « ${m.name} » inconnue`);
    m.material = M[nom];
    m.position.y += SOL;
    deplier(m);
    if (nom === 'ombre') {
      // la carte d'ombre ne dessine que les faces tournées vers le soleil : murs et toit ont donc les deux
      const i = Array.from(m.geometry.index.array);
      const dos = i.map((_, k) => i[k - (k % 3) + (2 - (k % 3))]);
      m.geometry.setIndex([...i, ...dos]);
      m.layers.set(LAYER_SHADOW);
    }
    else if (['bois', 'pierre', 'feuille', 'tissu'].includes(nom)) m.layers.enable(LAYER_SHADOW);
    groupe.add(m);
  }
  // pièces répétées
  const o = {};
  for (const { scene: s } of [temoins, tissus]) {
    s.updateMatrixWorld(true);
    let mat = null;
    s.traverse((m) => {
      if (!m.isMesh) return;
      const c = m.material;
      if (c.map) mat ??= matiereCuite(c.map, c.normalMap, c.roughnessMap);
      o[m.name] = { geo: m.geometry.clone().applyMatrix4(m.matrixWorld), mat, t: c.map && [c.map, c.normalMap, c.roughnessMap] };
    });
  }
  o.cire = percerCire(matiereCuite(...o.bougie.t, { vertexColors: true }));
  for (const [nom, h] of Object.entries(MECHE)) {
    const P = o[nom].geo.attributes.position;
    o[nom].geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 3).map((_, i) => 0.8 + 0.2 * Math.min(1, Math.max(0, P.getY(Math.floor(i / 3)) / h))), 3));
  }
  const feux = poser(groupe, o, PLAN.poses, [[ATRE.x + 0.4, ATRE.y + 0.42, ATRE.z, 0, 1.7]]); // x, y, z, _, taille du halo
  groupe.add(cieux(PLAN.fenetres), feuAtre(ATRE), etincelles(ATRE), rayons(PLAN.fenetres, dirSoleil));
  scene.add(groupe);
  brancherLueurs(scene);
  return { groupe, matieres: M, pieces: o, feux, vaciller };
}

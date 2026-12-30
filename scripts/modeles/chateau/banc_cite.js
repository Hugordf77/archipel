// Banc du château-cité (/scripts/modeles/chateau/banc_cite.html, serveur « ile ») : la version légère du morceau témoin sous le rendu et
// le soleil du jeu, sans charger le monde ni la partie. window.__cite : vue(nom), niveau(n), heure(h), capture(nom), comparer().
import '../../../src/app/setup.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Pipeline } from '../../../src/render/Pipeline.js';
import { toonMaterial } from '../../../src/render/shaders/materials.js';
import { U, LAYER_SHADOW } from '../../../src/core/globals.js';
import { DayCycle } from '../../../src/world/env/daycycle.js';
import { prepareUniforms } from '../../../catalogue/scene.js';
import { chargerCite } from './cite_rendu.js';

const canvas = document.getElementById('vue');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipeline = new Pipeline(renderer);
pipeline.settings.quality = 'high';
const camera = new THREE.PerspectiveCamera(40, 1, 0.2, 3000);
const controls = new OrbitControls(camera, canvas);
const cycle = new DayCycle();
const scene = new THREE.Scene();
scene.background = new THREE.Color();
const monde = new THREE.Group(); // tourné pour que le soleil du jeu vienne du même côté que sous Blender
scene.add(monde);
const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2).translate(0, -6.2, 0), toonMaterial({ color: '#7d8f4c' }));
sol.receiveShadow = true;
monde.add(sol);
const { niveaux, mats } = await chargerCite(new URLSearchParams(location.search).get('dossier') ?? '/captures/blender/cite/leger/jeu/');
for (const l of Object.values(niveaux)) monde.add(...l);
let restant = 0;
const peindre = (n = 3) => { restant = Math.max(restant, n); };
controls.addEventListener('change', () => peindre(2));
const etat = { niv: 0, h: 15, vue: 'ensemble' };

// mêmes cadrages que cite_temoin.py : cible, direction, distance (repère Blender), focale sur 36 mm
const VUES = { ensemble: [[13, 0, 19], [0.34, -1, 0.13], 72, 33], arcades: [[13.5, -1, 9.5], [0.62, -1, -0.1], 21, 28], rue: [[14.5, 8, 21.6], [1, -0.3, 0.06], 17.5, 22], maisons: [[18, 9, 24.5], [0.35, -1, 0.28], 25, 28], loin: [[14, 0, 18], [0.34, -1, 0.1], 260, 33] };
const jeu = ([x, y, z]) => new THREE.Vector3(x, z, -y);
function vue(nom = etat.vue) {
  etat.vue = nom;
  const [c, d, dist, f] = VUES[nom];
  monde.updateMatrixWorld();
  controls.target.copy(jeu(c)).applyMatrix4(monde.matrixWorld);
  camera.position.copy(jeu(d).normalize().multiplyScalar(dist).add(jeu(c))).applyMatrix4(monde.matrixWorld);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(18 / f / camera.aspect));
  camera.updateProjectionMatrix();
  controls.update();
  pipeline.shadowCenter.copy(controls.target);
  pipeline.forceShadow = true;
  peindre();
}
function niveau(n) {
  etat.niv = n;
  for (const [k, l] of Object.entries(niveaux)) for (const m of l) m.visible = +k === n;
  pipeline.forceShadow = true;
  peindre();
}
function heure(h) {
  etat.h = cycle.override = h;
  prepareUniforms();
  cycle.update(0);
  scene.background.copy(U.uSkyHorizon.value).lerp(U.uSkyTop.value, 0.45);
  const s = U.uSunDir.value;
  monde.rotation.y = Math.atan2(s.x, s.z) - Math.atan2(-0.62, 0.62);
  vue();
}
function taille(l = innerWidth, h = innerHeight) {
  pipeline.setSize(l, h);
  camera.aspect = l / h;
  vue();
}
async function capture(nom) {
  pipeline.forceShadow = true;
  for (let i = 0; i < 3; i++) pipeline.render(scene, camera, null);
  await fetch(`/__capture?name=${encodeURIComponent(nom)}`, { method: 'POST', body: pipeline.capture(scene, camera, null) });
  return nom;
}
// durée d'une image, attendue jusqu'au bout (lecture d'un pixel)
const gl = renderer.getContext();
const px = new Uint8Array(4);
function image() {
  const t = performance.now();
  pipeline.forceShadow = true;
  pipeline.render(scene, camera, null);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return performance.now() - t;
}
// compare vide, trente morceaux (près, loin, dix près et vingt loin) et le château actuel ; les cas alternent image par image, sinon la
// dérive de la machine fausse tout. Rend par cas [quart bas, médiane, quart haut] en ms, ombres refaites à chaque image.
async function comparer(noms = ['loin', 'ensemble'], tours = 24) {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const g = (await new GLTFLoader().loadAsync('/modeles/chateau.glb')).scene;
  const blanc = toonMaterial({ color: '#fcfaf6' });
  const actuel = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => { if (o.isMesh) { o.material = blanc; o.layers.enable(LAYER_SHADOW); o.castShadow = o.receiveShadow = true; actuel.push(o); } });
  const copies = (l, de, a) => {
    const o = [];
    for (let i = de; i < a; i++) for (const m of l) {
      const k = m.clone();
      k.layers.mask = m.layers.mask;
      if (i) k.position.set((((i - 1) % 6) - 2.5) * 62, 0, -30 - Math.floor((i - 1) / 6) * 34);
      o.push(k);
    }
    return o;
  };
  const cas = { vide: [], pres: copies(niveaux[0], 0, 30), loin: copies(niveaux[1], 0, 30), mixte: [...copies(niveaux[0], 0, 10), ...copies(niveaux[1], 10, 30)], actuel: [g] };
  const triangles = {};
  for (const k in cas) {
    cas[k].forEach((m) => { m.visible = true; });
    triangles[k] = (k === 'actuel' ? actuel : cas[k]).reduce((t, m) => t + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
  }
  const base = Object.values(niveaux).flat();
  base.forEach((m) => monde.remove(m));
  const res = { triangles, taille: [canvas.width, canvas.height] };
  for (const v of noms) {
    vue(v);
    const t = Object.fromEntries(Object.keys(cas).map((k) => [k, []]));
    for (let i = 0; i < tours; i++) for (const k in cas) {
      cas[k].forEach((m) => monde.add(m));
      image();
      t[k].push(image());
      cas[k].forEach((m) => monde.remove(m));
    }
    res[v] = Object.fromEntries(Object.entries(t).map(([k, l]) => { l.sort((a, b) => a - b); return [k, [0.25, 0.5, 0.75].map((q) => +l[Math.floor(l.length * q)].toFixed(1))]; }));
  }
  base.forEach((m) => monde.add(m));
  niveau(etat.niv);
  return res;
}
addEventListener('resize', () => taille());
niveau(0);
taille();
heure(15);
(function boucle() {
  requestAnimationFrame(boucle);
  if (restant-- > 0) pipeline.render(scene, camera, null);
  else restant = 0;
})();
window.__cite = { vue, niveau, heure, taille, capture, comparer, etat, mats, scene, camera, pipeline, pret: true };

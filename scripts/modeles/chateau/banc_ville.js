// Banc de la cité entière (/scripts/modeles/chateau/banc_ville.html, serveur « ile ») : la cité sur le relief prévu, sous le rendu et le
// soleil du jeu, sans charger le monde ni la partie. window.__ville : vue(nom), heure(h), capture(nom), comparer().
import '../../../src/app/setup.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Pipeline } from '../../../src/render/Pipeline.js';
import { toonMaterial } from '../../../src/render/shaders/materials.js';
import { U, LAYER_SHADOW } from '../../../src/core/globals.js';
import { FAL_U } from '../../../src/render/shaders/roche.js';
import { DayCycle } from '../../../src/world/env/daycycle.js';
import { prepareUniforms } from '../../../catalogue/scene.js';
import { Cite } from './cite_rendu.js';

const DOSSIER = new URLSearchParams(location.search).get('dossier') ?? '/captures/blender/cite/leger/jeu/';
const canvas = document.getElementById('vue');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipeline = new Pipeline(renderer);
pipeline.settings.quality = 'high';
const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 5000);
const controls = new OrbitControls(camera, canvas);
const cycle = new DayCycle();
FAL_U.uFalaises.value.x = 1; // roche des montagnes, comme en jeu
const scene = new THREE.Scene();
scene.background = new THREE.Color();
const monde = new THREE.Group(); // tourné pour choisir le côté du soleil
scene.add(monde);
const cite = await new Cite().charger(DOSSIER);
monde.add(cite.objet);

// relief prévu (cite.py), teinté par sommet ; arbres sommaires : le jeu y mettra ses vrais chênes et sapins
const brut = await (await fetch(`${DOSSIER}relief.bin`)).arrayBuffer();
const [nx, ny, x0, y0, pas] = new Float32Array(brut, 0, 5);
const H = new Float32Array(brut, 20, nx * ny);
const C = new Uint8Array(brut, 20 + 4 * nx * ny);
{
  const g = new THREE.PlaneGeometry(1, 1, nx - 1, ny - 1);
  const p = g.attributes.position;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) p.setXYZ(j * nx + i, x0 + i * pas, H[j * nx + i], -(y0 + j * pas));
  const idx = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + 1, a + nx + 1, a, a + nx + 1, a + nx); }
  g.setIndex(idx);
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(C), 3, true));
  g.computeVertexNormals();
  const sol = new THREE.Mesh(g, cite.mats.cite_roche);
  sol.position.y = -0.4;
  sol.receiveShadow = true;
  monde.add(sol);
}

let restant = 0;
const peindre = (n = 3) => { restant = Math.max(restant, n); };
controls.addEventListener('change', () => peindre(2));
const etat = { h: 15, vue: 'face' };
// œil et cible dans le repère de Blender, angle vertical (mêmes cadrages que cite.py)
const VUES = {
  face: [[60, -640, 190], [10, 0, 190], 30], troisquarts: [[-430, -470, 260], [30, -6, 180], 34], pont: [[470, -400, 200], [110, -10, 170], 36],
  village: [[264, -1200, 62], [40, 0, 170], 38], oiseau: [[-210, -330, 420], [10, 0, 170], 38],
  // là où l'on joue : à un kilomètre, sur le plateau, et à deux
  loin: [[226, -993, 100], [0, 0, 215], 38], tresloin: [[260, -1990, 110], [0, 0, 200], 38],
  pied: [[70, -250, 128], [-10, 0, 215], 60], ville: [[-100, -150, 190], [-34, 0, 205], 55], rue: [[52, -98, 149], [10, -88, 152], 62], tablier: [[300, 12, 149.5], [100, 12, 170], 50], arches: [[250, -110, 105], [215, 12, 110], 55], roche: [[70, -215, 110], [40, -120, 118], 50], donjon: [[-70, -95, 232], [-34, 8, 262], 60],
};
const jeu = ([x, y, z]) => new THREE.Vector3(x, z, -y);
function vue(nom = etat.vue) {
  etat.vue = nom;
  const [o, c, f] = VUES[nom];
  monde.updateMatrixWorld();
  controls.target.copy(jeu(c)).applyMatrix4(monde.matrixWorld);
  camera.position.copy(jeu(o)).applyMatrix4(monde.matrixWorld);
  camera.fov = f;
  camera.updateProjectionMatrix();
  controls.update();
  peindre();
}
function heure(h, angle = -0.8) {
  etat.h = cycle.override = h;
  prepareUniforms();
  cycle.update(0);
  scene.background.copy(U.uSkyHorizon.value).lerp(U.uSkyTop.value, 0.45);
  const s = U.uSunDir.value;
  monde.rotation.y = Math.atan2(s.x, s.z) - angle;
  vue();
}
function image() {
  const d = camera.getWorldDirection(new THREE.Vector3());
  pipeline.shadowCenter.copy(camera.position).addScaledVector(d, Math.min(60, camera.position.distanceTo(controls.target)));
  cite.update(camera, pipeline.shadowCenter, renderer);
  pipeline.forceShadow = true;
  pipeline.render(scene, camera, null);
}
function taille(l = innerWidth, h = innerHeight) {
  pipeline.setSize(l, h);
  camera.aspect = l / h;
  vue();
}
async function capture(nom) {
  for (let i = 0; i < 3; i++) image();
  await fetch(`/__capture?name=${encodeURIComponent(nom)}`, { method: 'POST', body: pipeline.capture(scene, camera, null) });
  return [nom, Math.round(cite.triangles)];
}
const gl = renderer.getContext();
const px = new Uint8Array(4);
const chrono = () => {
  const t = performance.now();
  image();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return performance.now() - t;
};
// durée d'une image : relief seul, avec la cité, avec le château actuel. Les cas alternent, sinon la dérive de la machine fausse tout
async function comparer(noms = ['face', 'pied', 'ville', 'donjon'], tours = 20) {
  const g = (await new GLTFLoader().loadAsync('/modeles/chateau.glb')).scene;
  const blanc = toonMaterial({ color: '#fcfaf6', vertexColors: false });
  g.traverse((o) => { if (o.isMesh) { o.material = blanc; o.layers.enable(LAYER_SHADOW); } });
  g.position.y = 146;
  const cas = { relief: [], cite: [cite.objet], actuel: [g] };
  monde.remove(cite.objet);
  const res = { taille: [canvas.width, canvas.height] };
  for (const v of noms) {
    vue(v);
    const t = Object.fromEntries(Object.keys(cas).map((k) => [k, []]));
    for (let i = 0; i < tours; i++) for (const k in cas) {
      cas[k].forEach((m) => monde.add(m));
      chrono();
      t[k].push(chrono());
      cas[k].forEach((m) => monde.remove(m));
    }
    res[v] = Object.fromEntries(Object.entries(t).map(([k, l]) => { l.sort((a, b) => a - b); return [k, [0.25, 0.5, 0.75].map((q) => +l[Math.floor(l.length * q)].toFixed(1))]; }));
    monde.add(cite.objet);
    image();
    res[v].triangles = Math.round(cite.triangles);
    res[v].dessins = cite.objet.children.filter((o) => o.visible).length;
    monde.remove(cite.objet);
  }
  monde.add(cite.objet);
  vue();
  return res;
}
addEventListener('resize', () => taille());
taille();
heure(15);
(function boucle() {
  requestAnimationFrame(boucle);
  if (restant-- > 0) image();
  else restant = 0;
})();
window.__ville = { vue, heure, taille, capture, comparer, etat, cite, scene, camera, pipeline, VUES };

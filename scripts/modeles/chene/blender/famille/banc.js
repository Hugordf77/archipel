// Banc des chênes (npm run dev, /scripts/modeles/chene/blender/famille/banc.html?arbres=h83,h68) : les arbres du dossier
// captures/blender/chene/famille/jeu à côté du chêne actuel, avec les matériaux, les niveaux de détail et le soleil du jeu.
// window.__chenes : { voir({ x, y, dist, biais, pitch }), niveau(i), heure(h), capture(nom), places, infos }
import '/src/app/setup.js'; // en premier : couleurs telles quelles, comme le jeu
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Pipeline } from '/src/render/Pipeline.js';
import { toonMaterial, feuilleMaterial } from '/src/render/shaders/materials.js';
import { U, LAYER_SHADOW } from '/src/core/globals.js';
import { DayCycle } from '/src/world/env/daycycle.js';
import { prepareUniforms } from '/catalogue/scene.js';
import { NIVEAUX, cartesFeuilles } from '/src/world/chenes/Chenes.js';

const ECHELLE = 0.78;
const ECART = 13;
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('vue'), antialias: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipeline = new Pipeline(renderer);
pipeline.settings.quality = 'high';
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 900);
const cycle = new DayCycle();
const scene = new THREE.Scene();
scene.background = new THREE.Color();
const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), toonMaterial({ color: '#75824f' }));
sol.receiveShadow = true;
const repere = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.06, 4, 12).translate(0, 0.75, 0), toonMaterial({ color: '#d8803c' }));
scene.add(sol);

const charge = (url) => new GLTFLoader().loadAsync(url);
const noms = (new URL(location.href).searchParams.get('arbres') || 'h83').split(',');
const actuel = await charge('/public/modeles/chene.glb');
const pieces = (gltf) => {
  const m = {};
  gltf.scene.traverse((o) => { if (o.geometry) m[o.name] = o; });
  return m;
};
const texture = (t) => {
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};
const atlas = texture(pieces(actuel).chene_feuilles.material.map);
const feuilles = feuilleMaterial({ leafTex: atlas, lod: null, famille: false, wind: 0.05, flutter: 0.16, cire: 0.7 });
const rameaux = toonMaterial({ color: new THREE.Color(0.33, 0.27, 0.21), outline: 0, rim: 0.4, pigment: 0.3, rough: 0.9 });
const arbres = [];
const places = {};
const infos = {};
for (const [i, nom] of ['actuel', ...noms].entries()) {
  const M = pieces(nom === 'actuel' ? actuel : await charge(`/captures/blender/chene/famille/jeu/${nom}.glb?${Date.now()}`));
  const m = M.chene_tronc.material;
  const ecorce = toonMaterial({ cartes: { couleur: texture(m.map), relief: texture(m.normalMap), masques: texture(m.emissiveMap) }, outline: 0.35, rim: 0.6, pigment: 0.3, rough: 0.92 });
  const groupe = new THREE.Group();
  groupe.position.x = places[nom] = i * ECART;
  groupe.scale.setScalar(ECHELLE);
  groupe.niveaux = NIVEAUX.map((n) => {
    const g = new THREE.Group();
    const met = (geo, mat) => {
      const o = new THREE.Mesh(geo, mat);
      o.frustumCulled = false;
      o.layers.enable(LAYER_SHADOW);
      g.add(o);
    };
    if (n.tronc) met(M[n.tronc].geometry, ecorce);
    if (n.rameaux) met(M.chene_rameaux.geometry, rameaux);
    met(cartesFeuilles(M.chene_feuilles.geometry, n), feuilles);
    groupe.add(g);
    return g;
  });
  infos[nom] = groupe.niveaux.map((g) => g.children.reduce((s, o) => s + o.geometry.index.count / 3, 0));
  const r = repere.clone();
  r.position.set(i * ECART - 2.4, 0, 2);
  r.layers.enable(LAYER_SHADOW);
  scene.add(groupe, r);
  arbres.push(groupe);
}
const niveau = (k) => arbres.forEach((a) => a.niveaux.forEach((g, i) => { g.visible = i === k; }));
function heure(h) {
  cycle.override = h;
  prepareUniforms();
  cycle.update(0);
  scene.background.copy(U.uSkyHorizon.value).lerp(U.uSkyTop.value, 0.3);
}
function voir({ x = 0, y = 4, dist = 22, biais = 0, pitch = 0.05, l = 1100, h = 1000 } = {}) {
  renderer.setPixelRatio(1);
  pipeline.setSize(l, h);
  camera.aspect = l / h;
  camera.updateProjectionMatrix();
  camera.position.set(Math.sin(biais) * Math.cos(pitch), Math.sin(pitch), Math.cos(biais) * Math.cos(pitch)).multiplyScalar(dist).add(new THREE.Vector3(x, y, 0));
  camera.lookAt(x, y, 0);
  pipeline.shadowCenter.set(x, 1, 0);
}
async function capture(nom) {
  heure(cycle.override);
  for (let i = 0; i < 3; i++) {
    pipeline.forceShadow = true;
    pipeline.render(scene, camera, null);
  }
  await fetch(`/__capture?name=${encodeURIComponent(nom)}`, { method: 'POST', body: pipeline.capture(scene, camera, null) });
  return nom;
}
niveau(0);
heure(12.5);
voir();
window.__chenes = { voir, niveau, heure, capture, places, infos, pipeline };
document.title = 'pret';

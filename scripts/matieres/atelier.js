// Atelier des maisons (atelier.html, npm run dev) : un bâtiment seul, sous le rendu et le soleil du jeu, sans charger le
// monde ; vues de la planche, version de près ou de loin, heure. Une correction recharge cette page, pas la partie en cours.
// window.__atelier : { voir(vue, options), version(v), heure(h), capture(nom), camera, cible }
import '../../src/app/setup.js'; // en premier : couleurs telles quelles, comme le jeu
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Pipeline } from '../../src/render/Pipeline.js';
import { toonMaterial } from '../../src/render/shaders/materials.js';
import { matieresTextures } from '../../src/render/textures.js';
import { MAT } from '../../src/models/kit/materials.js';
import { U, LAYER_SHADOW } from '../../src/core/globals.js';
import { DayCycle } from '../../src/world/env/daycycle.js';
import { prepareUniforms } from '../../catalogue/scene.js';
import { manoirTourelles } from '../../src/models/batiments/manoir-tourelles/index.js';

const canvas = document.getElementById('vue');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipeline = new Pipeline(renderer);
pipeline.settings.quality = 'high';
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 500);
const controls = new OrbitControls(camera, canvas);
controls.minDistance = 1;
controls.maxDistance = 90;
const cycle = new DayCycle();
const scene = new THREE.Scene();
scene.background = new THREE.Color();
const sol = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), toonMaterial({ color: '#7c7f58' }));
sol.receiveShadow = true;
scene.add(sol);
function monter(v) {
  const groupe = new THREE.Group();
  const { solid, glow } = manoirTourelles({ v });
  for (const [bld, mat, ombre] of [[solid, MAT.struct, true], [glow, MAT.structGlow, false]]) {
    const m = new THREE.Mesh(bld.build(), toonMaterial(mat));
    m.castShadow = ombre;
    m.receiveShadow = true;
    m.frustumCulled = false;
    if (ombre) m.layers.enable(LAYER_SHADOW);
    groupe.add(m);
  }
  scene.add(groupe);
  return groupe;
}
const versions = [monter(0), monter(1)];
pipeline.shadowCenter.set(0, 5, 0);

let restant = 0;
const redessine = (n = 3) => { restant = Math.max(restant, n); };
controls.addEventListener('change', () => redessine(2));
function taille() {
  pipeline.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  redessine();
}
addEventListener('resize', taille);
function lumiere() {
  prepareUniforms();
  cycle.update(0);
  scene.background.copy(U.uSkyHorizon.value).lerp(U.uSkyTop.value, 0.3);
  pipeline.forceShadow = true;
}
// azimut, hauteur visée, distance, élévation, cible (x, z)
export const VUES = {
  'Trois quarts': [0.62, 7.2, 46, 0.12], Façade: [0, 7.6, 46, 0.03], Droite: [Math.PI / 2, 7.6, 46, 0.03], Arrière: [Math.PI, 7.6, 46, 0.03], Gauche: [-Math.PI / 2, 7.6, 46, 0.03],
  'Arrière gauche': [Math.PI + 0.7, 7.2, 46, 0.12], Portail: [0.25, 2.3, 13, 0.02, 0, 4], Tourelle: [0.75, 10.2, 17, -0.05, 4.8, 3.1], Pignon: [0.1, 8.6, 15, 0, -0.3, 4], Pierre: [1.35, 2, 9, 0, 4.8, -1.5],
};
const etat = { vue: 'Trois quarts', v: 0 };
function voir(nom = etat.vue, o = {}) {
  etat.vue = nom;
  const [az, haut, dist, el, x = 0, z = 0] = VUES[nom] || o.v;
  const large = Math.max(1, 0.95 / camera.aspect);
  controls.target.set(x, haut, z);
  camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist * large).add(controls.target);
  camera.position.y = Math.max(0.3, camera.position.y);
  controls.update();
  peindre();
}
function version(v) {
  etat.v = v;
  versions.forEach((m, k) => { m.visible = k === v; });
  pipeline.forceShadow = true;
  peindre();
}
function heure(h) { cycle.override = h; lumiere(); peindre(); }
async function capture(nom) {
  lumiere();
  pipeline.render(scene, camera, null);
  await fetch(`/__capture?name=${encodeURIComponent(nom)}`, { method: 'POST', body: pipeline.capture(scene, camera, null) });
  return 'ok';
}

const barre = document.getElementById('barre');
const bouton = (texte, fait, actif) => {
  const b = document.createElement('button');
  b.textContent = texte;
  b.onclick = fait;
  b.actif = actif;
  barre.append(b);
};
for (const v of Object.keys(VUES)) bouton(v, () => voir(v), () => etat.vue === v);
bouton('De près', () => version(0), () => etat.v === 0);
bouton('De loin', () => version(1), () => etat.v === 1);
const l = document.createElement('label');
l.innerHTML = 'Heure <input type="range" min="6" max="23" step="0.25" value="11" />';
l.firstElementChild.oninput = (e) => heure(+e.target.value);
barre.append(l);
function peindre() {
  for (const b of barre.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.actif()));
  redessine();
}
taille();
heure(11);
version(0);
voir();
(function boucle() {
  requestAnimationFrame(boucle);
  if (restant-- > 0) pipeline.render(scene, camera, null);
  else restant = 0;
})();
const pret = () => matieresTextures().pret;
const attente = setInterval(() => { redessine(); if (pret()) clearInterval(attente); }, 300);
window.__atelier = { voir, version, heure, capture, pret, pipeline, scene, camera, controls, etat };
if (import.meta.hot) import.meta.hot.accept(() => location.reload());

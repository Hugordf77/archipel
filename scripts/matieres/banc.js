// Banc des matières (matieres.html, npm run dev) : les panneaux d'échantillons sous le rendu et le soleil du jeu, sans
// charger le monde. Barre du bas : un panneau de près, l'ancienne ou la nouvelle matière, l'heure.
// window.__banc : { voir(i, { dist, biais, haut, pitch }), matieres(apres), heure(h), capture(nom) }
import '../../src/app/setup.js'; // en premier : couleurs telles quelles, comme le jeu
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Pipeline } from '../../src/render/Pipeline.js';
import { toonMaterial } from '../../src/render/shaders/materials.js';
import { matieresTextures } from '../../src/render/textures.js';
import { U, LAYER_SHADOW } from '../../src/core/globals.js';
import { DayCycle } from '../../src/world/env/daycycle.js';
import { prepareUniforms } from '../../catalogue/scene.js';
import { banc, NOMS, placeX } from './echantillons.js';

const canvas = document.getElementById('vue');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const pipeline = new Pipeline(renderer);
pipeline.settings.quality = 'high';
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 500);
const controls = new OrbitControls(camera, canvas);
controls.minDistance = 0.4;
controls.maxDistance = 40;
const cycle = new DayCycle();
const scene = new THREE.Scene();
scene.background = new THREE.Color();
const sol = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), toonMaterial({ color: '#7c7a5c' }));
sol.receiveShadow = true;
const rangs = [banc(false), banc(true)];
scene.add(sol, ...rangs);
for (const m of rangs) m.layers.enable(LAYER_SHADOW);
pipeline.shadowCenter.set(0, 1, 0);

let restant = 0; // images à dessiner : la page ne calcule rien quand rien ne bouge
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
const etat = { i: null, apres: true, h: 12.5 };
function matieres(apres) {
  etat.apres = apres;
  rangs.forEach((m, k) => { m.visible = !!k === apres; });
  pipeline.forceShadow = true;
  peindre();
}
function heure(h) {
  etat.h = cycle.override = h;
  lumiere();
  peindre();
}
function voir(i = null, { dist = i === null ? 15 : 4.4, biais = 0, haut = 1.1, pitch = 0.03 } = {}) {
  etat.i = i;
  const large = Math.max(1, 1.25 / camera.aspect); // écran étroit : on recule
  controls.target.set(i === null ? 0 : placeX(i), haut, 0);
  camera.position.set(Math.sin(biais) * Math.cos(pitch), Math.sin(pitch), Math.cos(biais) * Math.cos(pitch)).multiplyScalar(dist * large).add(controls.target);
  controls.update();
  peindre();
}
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
bouton('Tout', () => voir(), () => etat.i === null);
NOMS.forEach((n, i) => bouton(n, () => voir(i), () => etat.i === i));
bouton('Avant', () => matieres(false), () => !etat.apres);
bouton('Après', () => matieres(true), () => etat.apres);
const l = document.createElement('label');
l.innerHTML = 'Heure <input type="range" min="6" max="23" step="0.25" value="12.5" />';
l.firstElementChild.oninput = (e) => heure(+e.target.value);
barre.append(l);
function peindre() {
  for (const b of barre.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.actif()));
  redessine();
}

taille();
heure(12.5);
matieres(true);
voir();
(function boucle() {
  requestAnimationFrame(boucle);
  if (restant-- > 0) pipeline.render(scene, camera, null);
  else restant = 0;
})();
// les textures arrivent après les panneaux
const attente = setInterval(() => { redessine(); if (matieresTextures(true).pret && matieresTextures(false).pret) clearInterval(attente); }, 300);
window.__banc = { voir, matieres, heure, capture, pipeline, scene, camera, etat, pret: () => matieresTextures(true).pret && matieresTextures(false).pret };

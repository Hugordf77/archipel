// Planches de la course et des virages : le vrai Player et le vrai personnage rejouent un parcours (parcours_course.js)
// sur un sol quadrillé de 0,5 m, photographiés image par image. À lancer dans /catalogue.html, jamais dans l'onglet où
// l'on joue :
//   const S = await import('/scripts/rendu/course.js');
//   await S.planche('course-avant-serre', 'serre', { de: 1.5, pas: 0.06, n: 10, vues: ['profil', 'dos'] });
import * as THREE from 'three';
import { U, ORIGIN } from '../../src/core/globals.js';
import { Pipeline } from '../../src/render/Pipeline.js';
import { toonMaterial } from '../../src/render/shaders/materials.js';
import { Character } from '../../src/entities/character/Character.js';
import { defaultAvatar } from '../../src/entities/character/avatar.js';
import { rejouer, PARCOURS, X0, Z0, SOL } from './parcours_course.js';

// angle de la caméra autour du cap du coureur (0 : de face)
const VUES = { face: 0.15, profil: Math.PI / 2, dos: Math.PI - 0.15, 'trois quarts': 2.4 };
let S = null;

export async function scene() {
  if (S) return S;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const pipeline = new Pipeline(renderer);
  pipeline.settings.quality = 'high';
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x8fa5b5);
  const sol = new THREE.Group();
  const N = 56;
  const g = new THREE.PlaneGeometry(N / 2, N / 2, N, N).rotateX(-Math.PI / 2).toNonIndexed();
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length / 9; i++) {
    const q = Math.floor(i / 2);
    const clair = (q % N) + Math.floor(q / N);
    for (let k = 0; k < 9; k++) col[i * 9 + k] = [0.5, 0.55, 0.42][k % 3] * (clair % 2 ? 1.12 : 0.86);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sol.add(new THREE.Mesh(g, toonMaterial({ vertexColors: true })));
  sc.add(sol);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  const c = new Character(defaultAvatar());
  sc.add(c.root);
  U.uCurvature.value = 0;
  U.uFogRange.value.set(500, 600);
  U.uNight.value = 0;
  U.uSunDir.value.set(-0.45, 0.75, 0.55).normalize();
  await new Promise((r) => setTimeout(r, 5000)); // modèle, sac et cheveux chargés
  c.update(1 / 60, 0, null);
  S = { renderer, pipeline, sc, camera, c, sol };
  return S;
}

export async function planche(nom, parcours, { de = PARCOURS[parcours].de, pas = 0.05, n = 10, vues = ['profil', 'dos'], W = 200, H = 270, d = 4.3, fixe = true } = {}) {
  const { renderer, pipeline, sc, camera, c, sol } = await scene();
  pipeline.setSize(W, H);
  U.uShadowMap.value = pipeline.shadow.rt.depthTexture;
  U.uShadowMap2.value ||= U.uShadowMap.value;
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  sol.position.set(X0 + 0, SOL, Z0 + 12);
  sol.rotation.x = -Math.atan(PARCOURS[parcours].pente || 0);
  if (PARCOURS[parcours].pente) sol.position.y = SOL + PARCOURS[parcours].pente * 12;
  const cv = document.createElement('canvas');
  cv.width = W * n;
  cv.height = H * vues.length;
  const x = cv.getContext('2d');
  let i = 0;
  let cap0 = null;
  rejouer(parcours, (p, t) => {
    if (i >= n || t < de + i * pas - 1e-6) return;
    // fixe : la caméra garde le cap du début de la planche (on voit le corps tourner)
    cap0 ??= p.facing;
    const cap = fixe ? cap0 : p.facing;
    vues.forEach((v, l) => {
      const a = cap + (VUES[v] ?? v);
      camera.position.set(p.pos.x + Math.sin(a) * d, p.pos.y + 1.15, p.pos.z + Math.cos(a) * d);
      camera.lookAt(p.pos.x, p.pos.y + 0.72, p.pos.z);
      pipeline.shadowCenter.set(p.pos.x, p.pos.y + 0.8, p.pos.z);
      U.uCurveOrigin.value.copy(p.pos);
      for (let k = 0; k < 2; k++) pipeline.render(sc, camera);
      x.drawImage(renderer.domElement, i * W, l * H, W, H);
      x.fillStyle = '#fff';
      x.font = '13px sans-serif';
      x.fillText(`${v} ${(t - de).toFixed(2)} s ${p.loco.state} ${p.actualSpeed.toFixed(1)} m/s`, i * W + 5, l * H + 15);
    });
    i++;
  }, { personnage: c });
  await fetch(`/__capture?name=${nom}`, { method: 'POST', body: cv.toDataURL('image/png') });
  return { nom, images: i, origine: [ORIGIN.x, ORIGIN.z] };
}

// Coût d'une image du personnage, sans rendu : médiane (ms) de Character.update sur un parcours
export async function cout(parcours = 'cercle') {
  const { c } = await scene();
  const l = [];
  const u = c.update;
  c.update = function (...a) {
    const t0 = performance.now();
    u.apply(this, a);
    l.push(performance.now() - t0);
  };
  for (let i = 0; i < 6; i++) rejouer(parcours, null, { personnage: c });
  delete c.update;
  l.sort((a, b) => a - b);
  return { median: l[l.length >> 1], p95: l[Math.floor(l.length * 0.95)], n: l.length };
}

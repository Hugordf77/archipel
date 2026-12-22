// Planches de la pose de repos (entities/locomotion/repos.js), hors du monde : le personnage seul, lumière de studio,
// temps avancé à la main. À lancer dans /catalogue.html (jamais dans l'onglet où l'on joue) :
//   const S = await import('/scripts/rendu/repos.js');
//   await S.planche('repos-gestes', S.casesGestes());   // écrit captures/repos-gestes.png
import * as THREE from 'three';
import { U } from '../../src/core/globals.js';
import { Pipeline } from '../../src/render/Pipeline.js';
import { toonMaterial } from '../../src/render/shaders/materials.js';
import { Character } from '../../src/entities/character/Character.js';
import { defaultAvatar } from '../../src/entities/character/avatar.js';
import { GESTES } from '../../src/entities/locomotion/repos.js';

let S = null;
export async function scene() {
  if (S) return S;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  // rendu du jeu (lumière réaliste, ombres), comme la fiche du catalogue
  const pipeline = new Pipeline(renderer);
  pipeline.settings.quality = 'high';
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x8fa5b5);
  const rond = new THREE.CircleGeometry(1.6, 48).rotateX(-Math.PI / 2);
  rond.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rond.attributes.position.count * 3).map((_, i) => [0.5, 0.55, 0.42][i % 3]), 3));
  sc.add(new THREE.Mesh(rond, toonMaterial({ vertexColors: true })));
  const camera = new THREE.PerspectiveCamera(24, 0.62, 0.1, 30);
  const c = new Character(defaultAvatar());
  sc.add(c.root);
  U.uCurvature.value = 0;
  U.uFogRange.value.set(500, 600);
  U.uNight.value = 0;
  U.uSunDir.value.set(-0.45, 0.75, 0.55).normalize();
  let g = 5;
  c.repos.hasard = () => (g = (g * 16807) % 2147483647) / 2147483647;
  await new Promise((r) => setTimeout(r, 4000)); // modèle, sac et cheveux chargés
  c.update(1 / 60, 0, null);
  S = { renderer, pipeline, sc, camera, c };
  return S;
}

export const avancer = (c, s) => {
  for (let i = 0; i < Math.round(s * 60); i++) c.update(1 / 60, 0, null);
};

// cases : [{ s : secondes à avancer, yaw : angle de vue (0 = de face), t : légende, fait(c), pres : cadrage serré }]
export async function planche(nom, cases, { W = 420, H = 660, col = 6 } = {}) {
  const { renderer, pipeline, sc, camera, c } = await scene();
  pipeline.setSize(W, H);
  U.uShadowMap.value = pipeline.shadow.rt.depthTexture;
  U.uShadowMap2.value ||= U.uShadowMap.value;
  pipeline.shadowCenter.set(0, 0.8, 0);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  const cv = document.createElement('canvas');
  cv.width = W * Math.min(col, cases.length);
  cv.height = H * Math.ceil(cases.length / col);
  const x = cv.getContext('2d');
  cases.forEach((k, i) => {
    k.fait?.(c);
    avancer(c, k.s || 0);
    const a = k.yaw || 0;
    const d = k.pres ? 2.2 : 4.6;
    const y = k.y ?? (k.pres ? 1.1 : 0.8); // hauteur visée ; d : recul
    camera.position.set(Math.sin(a) * (k.d || d), y + (k.pres ? 0.1 : 0.25), Math.cos(a) * (k.d || d));
    camera.lookAt(0, y, 0);
    for (let n = 0; n < 2; n++) pipeline.render(sc, camera);
    x.drawImage(renderer.domElement, (i % col) * W, Math.floor(i / col) * H, W, H);
    x.fillStyle = '#fff';
    x.font = '22px sans-serif';
    x.fillText(k.t || '', (i % col) * W + 10, Math.floor(i / col) * H + 28);
  });
  await fetch(`/__capture?name=${nom}`, { method: 'POST', body: cv.toDataURL('image/png') });
}

const sansGeste = (c) => {
  c.repos.geste = null;
  c.repos.prochain = 1e9;
};

// change la tenue du personnage de la scène : habiller({ head: 'casquette', top: 'tshirt', topColor: NOIR… })
export async function habiller(tenue) {
  const { c } = await scene();
  c.setAvatar({ ...defaultAvatar(), ...tenue });
}
// la tenue sous plusieurs angles, puis la tête et le buste de près
export const casesTenue = () => [
  { s: 1, t: 'face', yaw: 0, fait: sansGeste },
  { t: 'trois quarts', yaw: 0.7 },
  { t: 'profil', yaw: Math.PI / 2 },
  { t: 'dos', yaw: Math.PI - 0.35 },
  ...[0.15, 0.9, 1.6, 2.6, 3.6].map((yaw) => ({ t: 'de près', yaw, pres: true })),
];


// une jambe puis l'autre, vues de tous les côtés
export const casesAppui = () => [
  { s: 0.02, t: 'début', fait: sansGeste },
  { s: 4, t: 'appui, face', yaw: 0, fait: (c) => { c.repos.attente = 1e9; } },
  { t: 'trois quarts', yaw: 0.7 },
  { t: 'dos', yaw: Math.PI },
  { t: 'profil', yaw: Math.PI / 2 },
  { s: 3.5, t: 'autre jambe', yaw: 0, fait: (c) => { c.repos.attente = -1; } },
];

// chaque geste : à l'aller, au milieu, et vu d'un autre côté
export const casesGestes = () => Object.keys(GESTES).flatMap((n) => {
  const d = GESTES[n].dur;
  return [
    { s: 0.45, t: n, yaw: 0.35, fait: (c) => { sansGeste(c); avancer(c, 2); c.repos.lancer(n, 1); } },
    { s: d * 0.45 - 0.45, t: 'milieu', yaw: 0.35 },
    { t: 'autre côté', yaw: n === 'nuque' ? 2.4 : -0.8 },
  ];
});

// le t-shirt pendant tous les gestes, de face et de dos : épaules et emmanchures, bras baissés, pliés, levés
export const casesEpaules = () => {
  const v = (yaw, t, o = {}) => ({ yaw, t, pres: true, d: 2.2, y: 0.95, ...o });
  const lance = (n) => (c) => { sansGeste(c); avancer(c, 2.5); c.repos.lancer(n, 1); avancer(c, GESTES[n].dur * 0.45); };
  return [v(0.1, 'face', { s: 1, fait: sansGeste }), v(2.6, 'dos'), ...Object.keys(GESTES).flatMap((n) => [v(0.4, n, { fait: lance(n) }), v(2.6, `${n}, dos`)]), v(1.5, 'profil', { fait: (c) => { sansGeste(c); avancer(c, 3); } }), v(0.8, 'trois quarts')];
};

// la course sur place (pose de course du personnage), pour juger vêtements, casquette et anneaux en mouvement ; rend aussi
// leurs plus grands écarts : casquette (mm), anneaux (degrés)
export async function course(nom, tenue) {
  const { c } = await scene();
  await habiller(tenue);
  sansGeste(c);
  avancer(c, 1);
  const repos = c.boucles?.liste.map((b) => b.mesh.quaternion.clone()) ?? [];
  const max = { casquette: 0, anneaux: 0 };
  const courir = (s) => {
    for (let i = 0; i < Math.round(s * 60); i++) {
      c.update(1 / 60, 1, null);
      max.casquette = Math.max(max.casquette, (c.casquette?.h ?? 0) * 1000);
      c.boucles?.liste.forEach((b, k) => { max.anneaux = Math.max(max.anneaux, (b.mesh.quaternion.angleTo(repos[k]) * 180) / Math.PI); });
    }
  };
  c.setPose('run');
  courir(1.5);
  const v = (yaw, t, s) => ({ yaw, t, pres: true, d: 3.2, y: 0.75, fait: () => courir(s) });
  await planche(nom, [v(1.57, 'course, profil', 0), v(1.57, 'suite', 0.08), v(1.57, 'suite', 0.08), v(1.57, 'suite', 0.08), v(0.5, 'face', 0.05), v(0.5, 'face', 0.12), v(2.7, 'dos', 0.05), v(2.7, 'dos', 0.12)], { W: 480, H: 560, col: 4 });
  c.setPose('idle');
  avancer(c, 3);
  return { ...max, fin: (c.casquette?.h ?? 0) * 1000 };
}

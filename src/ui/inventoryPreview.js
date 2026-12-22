// Aperçu du personnage dans l'inventaire : un second personnage, rendu dans un petit
// canevas à part pendant que le jeu est en pause. Le moteur de rendu est créé une
// seule fois puis réutilisé (pas un contexte WebGL par ouverture).
import * as THREE from 'three';
import { GABARIT } from '../models/personnage/gabarit.js';
import { U } from '../core/globals.js';
import { Character } from '../entities/character/Character.js';
import { REALISTE } from '../render/Pipeline.js';
import { FS_VERT, ETALONNAGE } from '../render/shaders/post.js';

let shared = null;

// En rendu réaliste, les matières donnent une lumière linéaire et rangent leur part d'ombre dans la transparence : sans
// l'étape finale du jeu, l'aperçu était troué partout où il y a de l'ombre. Fond effacé à VIDE : la transparence
// lue après le lissage des bords dit quelle part du pixel est couverte.
const VIDE = -8;
const FINAL_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform float uExposure;
uniform float uPunch;
uniform float uContraste;
uniform float uSaturation;
varying vec2 vUv;
${ETALONNAGE}
void main() {
  vec4 s = texture2D(tScene, vUv);
  float part = clamp((s.a - ${VIDE.toFixed(1)}) / ${(-VIDE).toFixed(1)}, 0.0, 1.0);
  vec3 col = max(s.rgb / max(part, 0.02), vec3(0.0)) * uExposure;
  col = 0.18 * pow(col / 0.18 + 1e-6, vec3(uContraste));
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = versSRGB(agx(max(lum + (col - lum) * uSaturation, vec3(0.0))));
  gl_FragColor = vec4(col * part, part);
}
`;

function etapeFinale() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const mat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: FINAL_FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: rt.texture },
      uExposure: { value: REALISTE.exposition[0] },
      uPunch: { value: 0.5 },
      uContraste: { value: REALISTE.contraste },
      uSaturation: { value: REALISTE.saturation },
    },
  });
  mat.blending = THREE.NoBlending;
  const scene = new THREE.Scene();
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  plan.frustumCulled = false;
  scene.add(plan);
  return { rt, scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
}

function dessiner(p) {
  const r = p.renderer;
  if (U.uStyle.value < 0.5) {
    r.setClearColor(0x000000, 0);
    r.render(p.scene, p.camera);
    return;
  }
  p.final ??= etapeFinale();
  const { rt, scene, camera } = p.final;
  r.getDrawingBufferSize(_taille);
  if (rt.width !== _taille.x || rt.height !== _taille.y) rt.setSize(_taille.x, _taille.y);
  r.setRenderTarget(rt);
  r.setClearColor(0x000000, VIDE);
  r.render(p.scene, p.camera);
  r.setRenderTarget(null);
  r.setClearColor(0x000000, 0);
  r.render(scene, camera);
}
const _taille = new THREE.Vector2();

function build(avatar) {
  const canvas = document.createElement('canvas');
  canvas.className = 'inv2-preview-canvas';
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  // même convention de sortie que le jeu (les matériaux écrivent déjà la couleur finale)
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 0.8, 0.1, 30);
  camera.position.set(0, GABARIT.apercu.cam, 4.6);
  camera.lookAt(0, GABARIT.apercu.vise, 0);
  const character = new Character(avatar);
  scene.add(character.root);
  return { canvas, renderer, scene, camera, character, yaw: 0.35, animOk: true, avatarKey: '' };
}

// Lumière de studio le temps d'un rendu : ni courbure, ni ombre portée, ni brouillard, ni nuit
const STUDIO = {
  uCurvature: 0,
  uShadowOn: 0,
  uFogRange: new THREE.Vector2(500, 600),
  uNight: 0,
  uSnow: 0,
  uWet: 0,
  uSunDir: new THREE.Vector3(-0.45, 0.75, 0.55).normalize(),
  uSunColor: new THREE.Color(1, 0.97, 0.88),
  uSkyAmbient: new THREE.Color(0.75, 0.85, 0.95),
  uGroundAmbient: new THREE.Color(0.85, 0.8, 0.7),
  uSunI: REALISTE.soleil[0],
  uSkyI: REALISTE.ciel[0],
  uSolI: REALISTE.sol[0],
};
function withStudio(fn) {
  const garde = Object.keys(STUDIO).map((k) => [k, U[k].value?.clone ? U[k].value.clone() : U[k].value]);
  const mettre = (k, v) => {
    if (U[k].value?.copy) U[k].value.copy(v);
    else U[k].value = v;
  };
  for (const [k, v] of Object.entries(STUDIO)) mettre(k, v);
  try {
    fn();
  } finally {
    for (const [k, v] of garde) mettre(k, v);
  }
}

export function characterPreview(avatar) {
  if (!shared) shared = build(avatar);
  const p = shared;
  const key = JSON.stringify(avatar);
  if (key !== p.avatarKey) {
    p.character.setAvatar(avatar);
    p.avatarKey = key;
  }
  p.character.setPose('idle');
  return {
    canvas: p.canvas,
    // taille en pixels CSS du cadre qui l'accueille
    resize(w, h) {
      if (w < 2 || h < 2) return;
      p.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      p.renderer.setSize(w, h, false);
      p.camera.aspect = w / h;
      p.camera.updateProjectionMatrix();
    },
    rotate(d) {
      p.yaw += d;
    },
    render(dt) {
      p.character.root.rotation.y = p.yaw;
      // respiration et clignements ; si l'animation échoue hors du monde, on garde la pose
      if (p.animOk) {
        try {
          p.character.update(dt, 0, null);
        } catch (e) {
          p.animOk = false;
          console.warn('Aperçu du personnage : animation désactivée', e);
        }
      }
      withStudio(() => dessiner(p));
    },
  };
}

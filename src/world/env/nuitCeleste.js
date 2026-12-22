import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { NOISE } from '../../render/shaders/chunks.js';
import { FS_VERT } from '../../render/shaders/post.js';

// LA NUIT CÉLESTE (17/12/2026, demande de l'utilisateur : « rends les nuits ultra belles avec des aurores boréales,
// des galaxies »).
//   Aurores  des rideaux de lumière entre deux altitudes, traversés par le regard. Le ciel entier est calculé dans une
//            petite carte (azimut × hauteur), une bande par image, fondue dans ce qu'elle contenait déjà : le grain
//            disparaît, le coût est faible et ne dépend pas de la taille de l'écran. Le dôme (sky.js) et la mer
//            (water.js) lisent la même carte : l'aurore se reflète.
//   Galaxies trois portraits (spirale, spirale barrée, galaxie vue par la tranche) calculés une fois au chargement,
//            posés sur la voûte par sky.js selon le catalogue de voute.js.

// lecture de la carte (dôme, mer) : direction en espace ciel, y vers le haut ; hauteur resserrée vers l'horizon
export const AURORE_LIRE = /* glsl */ `
uniform sampler2D uAurTex;
uniform float uAurore;
vec3 lireAurore(vec3 d) {
  float el = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  return texture(uAurTex, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, pow(el, 0.66667))).rgb;
}
`;

// par qualité : carte (largeur × hauteur), pas dans l'épaisseur, bandes (une seule calculée par image : la carte
// entière coûtait près du tiers de l'image, 17/12/2026)
export const QUALITE_AURORES = {
  low: { l: 768, h: 192, pas: 14, bandes: 12 },
  medium: { l: 1024, h: 256, pas: 18, bandes: 8 },
  high: { l: 1280, h: 320, pas: 22, bandes: 8 },
};

// L'aurore vient avec la nuit noire et s'éteint avant l'aube ; la pluie la cache ; elle respire lentement, sans
// jamais disparaître (0 à 1)
export function forceAurore(nuit, pluie, t) {
  const n = THREE.MathUtils.smoothstep(nuit, 0.72, 0.98);
  const souffle = 0.8 + 0.13 * Math.sin(t * 0.043) + 0.07 * Math.sin(t * 0.117 + 1.7);
  return n * Math.max(0, 1 - pluie * 1.3) * souffle;
}

const AURORE_FRAG = /* glsl */ `
${NOISE}
varying vec2 vUv;
uniform float uT;
uniform float uGrain;
uniform float uPoids;
// rideaux : lignes de niveau d'un bruit lent et tordu ; rend la lumière du pied du rideau à cet endroit du plan
float rideaux(vec2 p) {
  vec2 w = vec2(vnoise(p * 0.55 + vec2(uT * 0.012, 3.1)), vnoise(p * 0.55 + vec2(7.7, -uT * 0.010))) - 0.5;
  vec2 q = p + w * 1.9;
  // petits plis qui courent le long du rideau
  q += (vec2(vnoise(q * 2.6 + uT * 0.06), vnoise(q * 2.6 + 31.0 - uT * 0.05)) - 0.5) * 0.32;
  float n = vnoise(q * vec2(0.42, 0.8) + vec2(uT * 0.006, 0.0)) - 0.5;
  float m = vnoise(q * vec2(0.36, 0.66) + vec2(19.0, uT * 0.005)) - 0.5;
  // bord net d'un côté, traîne douce de l'autre
  float a = exp(-n * n * (n > 0.0 ? 800.0 : 220.0));
  float b = exp(-m * m * (m > 0.0 ? 320.0 : 950.0)) * 0.7;
  // par endroits seulement : de grands pans de ciel restent aux étoiles
  float pans = smoothstep(0.3, 0.62, vnoise(p * 0.33 + vec2(-uT * 0.008, 11.0)));
  // rayons : stries fines, plus ou moins vives, qui glissent
  float rais = vnoise(q * 9.0 + vec2(uT * 0.35, -uT * 0.22)) * 0.65 + vnoise(q * 23.0 - uT * 0.5) * 0.35;
  return (a + b) * mix(0.22, 1.0, pans) * mix(0.3, 1.5, rais * rais * 1.6);
}
void main() {
  float az = (vUv.x - 0.5) * 6.2831853;
  float el = pow(vUv.y, 1.5) * 1.5707963;
  vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  const float R = 11.0;
  float jit = fract(hash12(gl_FragCoord.xy) + uGrain);
  vec3 col = vec3(0.0);
  for (int i = 0; i < PAS; i++) {
    float t = (float(i) + jit) / float(PAS);
    t *= t;
    float h = 1.0 + 1.5 * t;
    // distance jusqu'à cette altitude au-dessus d'une planète ronde : l'horizon reste à distance finie
    float s = sqrt(R * R * d.y * d.y + 2.0 * R * h + h * h) - R * d.y;
    float lum = rideaux(d.xz * s * 1.25);
    // pied net, long voile qui s'éteint vers le haut
    float haut = smoothstep(0.0, 0.05, t) * exp(-t * 3.4);
    vec3 c = mix(vec3(0.42, 1.0, 0.36), vec3(0.06, 0.95, 0.62), smoothstep(0.04, 0.22, t));
    c = mix(c, vec3(0.1, 0.42, 1.0), smoothstep(0.2, 0.46, t) * 0.75);
    c = mix(c, vec3(0.78, 0.18, 0.95), smoothstep(0.34, 0.85, t));
    // liseré rose sous les rideaux les plus vifs
    c = mix(vec3(1.0, 0.22, 0.5), c, smoothstep(0.015, 0.06, t));
    // pas inégaux (t au carré) : chacun pèse selon sa longueur
    col += c * lum * haut * 2.0 * sqrt(t) * min(s, 3.4);
  }
  col *= 1.15 / float(PAS);
  // plus vive au nord, jamais absente ailleurs
  col *= mix(0.6, 1.1, smoothstep(-0.75, 0.6, -d.z));
  // au-dessus de la tête, le regard enfile les rideaux : on les allège, les étoiles et les galaxies y restent
  col *= mix(1.0, 0.5, smoothstep(0.6, 1.2, el));
  // fondu par la carte graphique (opacité) dans ce que la bande contenait déjà
  gl_FragColor = vec4(col, uPoids);
}
`;

const GALAXIES_FRAG = /* glsl */ `
${NOISE}
varying vec2 vUv;
float fb(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 6; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; }
  return s;
}
// étoiles irrésolues, du grain fin aux amas ronds
float semis(vec2 p, float n, float k) {
  vec2 c = floor(p * n);
  float h = hash12(c + k);
  vec2 o = fract(p * n) - 0.5 - (vec2(hash12(c + k + 3.0), hash12(c + k + 9.0)) - 0.5) * 0.5;
  return step(0.8, h) * smoothstep(0.26, 0.0, length(o)) * (h - 0.8) * 5.0;
}
vec3 spirale(vec2 p, float barre) {
  float r = length(p);
  float a = atan(p.y, p.x);
  // deux grands bras et deux plus pâles, enroulés en spirale logarithmique
  float tour = a - log(max(r, 0.02)) * (barre > 0.5 ? 2.5 : 3.1);
  float ondule = (fb(p * 5.0 + barre * 9.0) - 0.5) * 1.5;
  float g = cos(tour * 2.0 + ondule);
  float bras = pow(g * 0.5 + 0.5, 2.6);
  float fins = pow(cos(tour * 2.0 + 2.1 + ondule * 1.6) * 0.5 + 0.5, 4.0) * 0.45;
  float disque = exp(-r * 4.2) * smoothstep(1.0, 0.55, r);
  float depart = smoothstep(0.06, 0.24, r);
  float nuees = fb(p * 11.0 + 3.0);
  // poussière : le bord intérieur des bras
  float pouss = pow(cos(tour * 2.0 + ondule - 0.95) * 0.5 + 0.5, 7.0) * smoothstep(0.36, 0.6, fb(p * 14.0 + 20.0)) * depart;
  vec3 col = vec3(0.34, 0.52, 1.0) * disque * (bras + fins) * depart * (0.35 + 1.5 * nuees) * 4.6;
  col += vec3(0.62, 0.56, 0.95) * disque * 0.55;
  // nurseries d'étoiles, roses, au fil des bras
  col += vec3(1.0, 0.22, 0.48) * disque * pow(bras, 3.0) * depart * smoothstep(0.56, 0.74, fb(p * 17.0 + 40.0)) * 5.0;
  col += vec3(0.8, 0.88, 1.0) * (semis(p, 70.0, 1.0) + semis(p, 34.0, 2.0)) * disque * (0.25 + bras) * 3.2;
  if (barre > 0.5) {
    float b = exp(-pow(abs(p.y + p.x * 0.12) / 0.045, 2.0)) * smoothstep(0.3, 0.1, abs(p.x));
    col += vec3(1.0, 0.78, 0.5) * b * 0.9;
  }
  col *= 1.0 - 0.82 * pouss;
  // coeur doré
  col += vec3(1.0, 0.74, 0.44) * exp(-r * r * 90.0) * 1.5 + vec3(1.0, 0.66, 0.46) * exp(-r * 11.0) * 0.75;
  return col * smoothstep(1.0, 0.7, r);
}
vec3 tranche(vec2 p) {
  float r = length(p * vec2(1.0, 4.5));
  float e = 0.03 + 0.012 * (1.0 - abs(p.x));
  float disque = exp(-abs(p.y) / e) * smoothstep(0.95, 0.1, abs(p.x));
  vec3 col = mix(vec3(1.0, 0.8, 0.56), vec3(0.42, 0.6, 1.0), smoothstep(0.1, 0.65, abs(p.x))) * disque * (0.5 + 0.9 * fb(p * vec2(9.0, 24.0)));
  col += vec3(1.0, 0.8, 0.54) * exp(-length(p * vec2(1.0, 1.6)) * 12.0) * 1.8;
  col += vec3(0.8, 0.88, 1.0) * semis(p, 60.0, 5.0) * disque * 2.0;
  float y = p.y + 0.006 + (fb(p * 8.0) - 0.5) * 0.03;
  col *= 1.0 - 0.88 * exp(-y * y / 0.00016) * smoothstep(0.9, 0.5, abs(p.x));
  return col * smoothstep(1.0, 0.6, r * 0.5 + abs(p.x) * 0.5);
}
void main() {
  float i = floor(vUv.x * 3.0);
  vec2 p = vec2(fract(vUv.x * 3.0), vUv.y) * 2.0 - 1.0;
  vec3 c = i < 0.5 ? spirale(p, 0.0) : i < 1.5 ? spirale(p * mat2(0.8, 0.6, -0.6, 0.8), 1.0) : tranche(p);
  // rien au bord de la tuile : les niveaux réduits ne débordent pas sur la voisine
  vec2 b = smoothstep(vec2(1.0), vec2(0.86), abs(p));
  gl_FragColor = vec4(c * b.x * b.y, 1.0);
}
`;

const CAM = new THREE.Camera();
const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
TRI.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));

function passe(name, fragmentShader, uniforms, defines = {}) {
  const mat = new THREE.ShaderMaterial({ name, vertexShader: FS_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false });
  const m = new THREE.Mesh(TRI, mat);
  m.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(m);
  return { mat, scene };
}

// portraits des galaxies : une fois, au chargement (3 tuiles de 512)
export function peindreGalaxies(r) {
  const rt = new THREE.WebGLRenderTarget(1536, 512, {
    depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  });
  const p = passe('galaxies', GALAXIES_FRAG, {});
  const avant = r.getRenderTarget();
  r.setRenderTarget(rt);
  r.render(p.scene, CAM);
  r.setRenderTarget(avant);
  p.mat.dispose();
  return rt;
}

export class Aurores {
  constructor() {
    this.force = 0;
    this.t = Math.random() * 4000; // chaque partie a son aurore
    this.frais = 0; // images depuis l'allumage : la carte se construit vite au début
  }

  // avance le temps, règle la force et teinte la lumière du ciel : le paysage prend un peu de la couleur de l'aurore
  update(dt) {
    this.t += dt;
    this.force = forceAurore(U.uNight.value, U.uRain.value, this.t);
    const f = this.force * U.uAurores.value;
    U.uAurore.value = f;
    if (f <= 0) return;
    const onde = 0.5 + 0.5 * Math.sin(this.t * 0.09);
    _c.setRGB(0.2 + 0.12 * onde, 0.62 - 0.1 * onde, 0.62 + 0.1 * onde);
    U.uSkyAmbient.value.lerp(_c, 0.34 * f);
    U.uRimColor.value.lerp(_c.setRGB(0.5, 1, 0.85), 0.35 * f);
  }

  taille(nom) {
    const q = QUALITE_AURORES[nom] || QUALITE_AURORES.medium;
    if (this.q === q) return;
    this.q = q;
    this.rt?.dispose();
    this.rt = new THREE.WebGLRenderTarget(q.l, q.h, { depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt.texture.wrapS = THREE.RepeatWrapping;
    this.rt.scissorTest = true;
    this.p?.mat.dispose();
    this.p = passe('aurores', AURORE_FRAG, { uT: { value: 0 }, uGrain: { value: 0 }, uPoids: { value: 1 } }, { PAS: q.pas });
    this.p.mat.transparent = true;
    this.frais = 0;
    U.uAurTex.value = this.rt.texture;
  }

  // une bande de la carte par image (rien le jour) ; à l'allumage, la carte entière d'un coup
  rendre(r, qualite) {
    if (U.uAurore.value <= 0.002) { this.frais = 0; return; }
    this.taille(qualite);
    const { l, h, bandes } = this.q;
    const u = this.p.mat.uniforms;
    const tour = Math.floor(this.frais / bandes);
    const large = l / bandes;
    if (this.frais === 0) this.rt.scissor.set(0, 0, l, h);
    else this.rt.scissor.set((this.frais % bandes) * large, 0, large, h);
    u.uT.value = this.t;
    u.uGrain.value = (tour * 0.61803) % 1;
    u.uPoids.value = Math.max(0.16, 1 / (tour + 1));
    this.frais++;
    const avant = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    r.render(this.p.scene, CAM);
    r.setRenderTarget(avant);
  }
}
const _c = new THREE.Color();

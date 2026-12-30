// Tout ce qui brille dans la taverne : verre des lanternes, flammes des bougies, feu de l'âtre et ses étincelles, halos, rayons des
// fenêtres. Ce sont des matières lumineuses : la lumière qu'elles donnent à la salle est dans lueurs.js.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { STYLE } from '../../render/shaders/chunks.js';
import { avantBrume, L } from './lueurs.js';

const sortie = /* glsl */ `
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;`;
export const BRUIT = /* glsl */ `
float hT(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float nT(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hT(i), hT(i + vec2(1, 0)), f.x), mix(hT(i + vec2(0, 1)), hT(i + vec2(1, 1)), f.x), f.y); }`;
export const matiereFeu = (name, vertexShader, fragmentShader, blending, uniforms = {}) => new THREE.ShaderMaterial({
  name, glslVersion: THREE.GLSL3, uniforms: { ...U, ...uniforms }, vertexShader, fragmentShader: `${sortie}\n${fragmentShader}`, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide,
});

// Verre ambré : cœur clair derrière la vitre, bords orangés. La couleur des sommets porte la place de la flamme (m)
export function matiereVerre() {
  const m = toonMaterial({ color: 0x6a4a24, vertexColors: true, rough: 0.22, rim: 0, pigment: 0, outline: 0.2 });
  m.name = 'verre ambré';
  m.userData.lueurs = true; // il brille de lui-même
  const s = m.fragmentShader;
  const temps = /uniform float uTime;/.test(s.slice(0, s.indexOf('#ifdef'))) ? '' : 'uniform float uTime;';
  m.uniforms.uTaverne = L.uTaverne;
  return avantBrume(m, /* glsl */ `
  {
    vec3 aV = vWorldPos - uTaverne;
    vec3 dV = aV - vColor;
    dV -= V * dot(dV, V);
    float vie = 1.0 + 0.07 * sin(uTime * 7.1 + vColor.x * 9.0) + 0.05 * sin(uTime * 12.7 + vColor.z * 5.0);
    float coeur = exp(-dot(dV * dV, vec3(1.0, 0.42, 1.0)) * 420.0 / vie);
    vec2 pV = vec2(atan(aV.x - vColor.x, aV.z - vColor.z) * 3.0, aV.y * 9.0);
    float trouble = vnoise(pV * vec2(2.4, 1.0)) * 0.6 + vnoise(pV * vec2(6.0, 2.6) + 7.0) * 0.4;
    float l = clamp(coeur * 0.95 + (trouble - 0.5) * 0.30 + 0.10, 0.0, 1.0);
    vec3 cV = mix(vec3(0.92, 0.40, 0.09), vec3(1.0, 0.63, 0.20), smoothstep(0.0, 0.35, l));
    cV = mix(cV, vec3(1.0, 0.94, 0.70), smoothstep(0.30, 0.95, l));
    col = versLin(cV) * (0.55 + l * 2.1) * vie;
    gAmbiant = 0.0;
  }
`, `${temps}
uniform vec3 uTaverne;`);
}

// Cire : le haut de la bougie laisse passer la flamme. Rouge des sommets : 0,8 en bas, 1 près de la mèche
export function percerCire(m) {
  m.userData.apres = '  /* cire */\n';
  return avantBrume(m, `  /* cire */
  { float hC = clamp((vColor.r - 0.8) / 0.2, 0.0, 1.0); col += versLin(albedo) * vec3(1.0, 0.50, 0.16) * (hC * hC * hC * 1.7 + 0.16); }
`);
}

const FLAMME = 0.066;
export function flammes() {
  const P = [[0, 0], [0.006, 0.006], [0.0098, 0.013], [0.0106, 0.02], [0.0092, 0.033], [0.0066, 0.044], [0.0034, 0.056], [0, FLAMME]];
  const geo = new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  return { geo, mat: matiereFeu('flamme', /* glsl */ `
uniform float uTime;
varying vec3 vN;
varying vec3 vVue;
varying float vH;
void main() {
  vec3 c = instanceMatrix[3].xyz;
  float g = c.x * 13.0 + c.z * 7.0 + c.y * 29.0;
  float h = position.y / ${FLAMME.toFixed(3)};
  float vie = 1.0 + 0.10 * sin(uTime * 8.3 + g) + 0.06 * sin(uTime * 17.0 + g * 1.7);
  vec3 p = position * vec3(1.0, vie, 1.0);
  p.x += h * h * 0.0048 * (sin(uTime * 3.1 + g) + 0.5 * sin(uTime * 9.7 + g * 2.0 - h * 4.0));
  p.z += h * h * 0.0048 * (cos(uTime * 2.6 + g * 1.3) + 0.5 * sin(uTime * 8.9 + g - h * 4.0));
  vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vN = normalize(mat3(instanceMatrix) * normal);
  vVue = normalize(cameraPosition - wp.xyz);
  vH = h;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`, /* glsl */ `
varying vec3 vN;
varying vec3 vVue;
varying float vH;
void main() {
  float f = abs(dot(normalize(vN), normalize(vVue)));
  vec3 c = mix(vec3(1.0, 0.42, 0.07), vec3(1.0, 0.80, 0.36), smoothstep(0.15, 0.75, f) * smoothstep(1.05, 0.35, vH));
  c = mix(c, vec3(1.0, 0.95, 0.72), smoothstep(0.55, 1.0, f) * smoothstep(0.75, 0.25, vH) * smoothstep(0.02, 0.2, vH));
  c = mix(vec3(0.24, 0.30, 0.75), c, smoothstep(0.0, 0.16, vH));
  float a = smoothstep(0.05, 0.42, f) * mix(0.25, 1.0, smoothstep(0.0, 0.18, vH));
  outColor = vec4(c * c * 4.2, a);
  outNormal = vec4(0.0);
}`, THREE.NormalBlending) };
}

// Halo : doré, très doux, sans bord visible ; tiré vers l'œil pour ne pas couper le mur
export function halos() {
  const uHalo = { value: 1 };
  const mat = matiereFeu('halo', /* glsl */ `
varying vec2 vUv2;
void main() {
  vec4 mv = viewMatrix * modelMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  float r = length(instanceMatrix[0].xyz);
  float k = 1.0 - min(0.3, 0.4 * r / length(mv.xyz)); // même taille à l'écran, plus près
  mv.xyz *= k;
  mv.xy += position.xy * r * 2.0 * k;
  vUv2 = position.xy * 2.0;
  gl_Position = projectionMatrix * mv;
}`, /* glsl */ `
uniform float uHalo;
varying vec2 vUv2;
void main() {
  float d = dot(vUv2, vUv2);
  float a = (exp(-d * 9.0) * 0.6 + exp(-d * 3.6) * 0.4 - 0.011) * smoothstep(1.0, 0.6, d);
  outColor = vec4(vec3(1.0, 0.40, 0.17) * 0.20 * uHalo, max(a, 0.0));
  outNormal = vec4(0.0);
}`, THREE.AdditiveBlending, { uHalo });
  return { geo: new THREE.PlaneGeometry(1, 1), mat };
}

// Feu de l'âtre : trois nappes de flammes l'une derrière l'autre, qui montent, se déchirent et se tordent chacune à son rythme
export function feuAtre({ x, y, z, l = 1.2, h = 1.34 }) {
  const n = 4;
  const geo = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0);
  const mat = matiereFeu('feu', /* glsl */ `
varying vec2 vP;
varying float vG;
void main() {
  vec3 c = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
  vec3 e = cameraPosition - c;
  vec2 d = normalize(vec2(-e.z, e.x) + vec2(1e-4, 0.0));
  float w = length(instanceMatrix[0].xyz), h = length(instanceMatrix[1].xyz);
  vec3 wp = c + vec3(-d.x, 0.0, -d.y) * position.x * w + vec3(0.0, position.y * h, 0.0);
  vP = vec2(position.x * 2.0, position.y);
  vG = float(gl_InstanceID);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`, /* glsl */ `
uniform float uTime;
varying vec2 vP;
varying float vG;
${BRUIT}
void main() {
  float t = uTime * (1.0 + vG * 0.11) + vG * 17.0;
  float y = vP.y;
  // tout ondule de plus en plus vers le haut
  float x = vP.x + (nT(vec2(vP.x * 1.4 + vG, y * 2.1 - t * 1.5)) - 0.5) * 0.85 * smoothstep(0.05, 0.9, y)
                 + (nT(vec2(vP.x * 3.5 - vG, y * 4.6 - t * 2.7)) - 0.5) * 0.30 * y;
  float somme = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = float(i) - 2.0;
    float g = vG * 3.7 + k * 5.1;
    float haut = (0.62 + 0.36 * nT(vec2(t * 0.95 + g, g))) * (1.0 - 0.16 * abs(k));
    float cx = k * 0.27 + (nT(vec2(t * 0.5, g + 2.0)) - 0.5) * 0.22;
    float q = y / haut;
    // ventre rond en bas, pointe fine qui se courbe
    float larg = 0.30 * (1.0 - smoothstep(0.12, 1.0, q)) + 0.02;
    float d = (x - cx) / larg;
    somme += exp(-d * d * 1.6) * smoothstep(1.02, 0.55, q);
  }
  float rong = nT(vec2(x * 3.2, y * 2.6 - t * 2.3)) * 0.6 + nT(vec2(x * 7.5, y * 5.6 - t * 4.0)) * 0.4;
  float f = somme * smoothstep(1.02, 0.62, abs(vP.x)) - rong * (0.25 + 0.80 * y) - 0.06;
  if (f <= 0.0) discard;
  vec3 c = mix(vec3(0.80, 0.09, 0.010), vec3(1.0, 0.30, 0.030), smoothstep(0.0, 0.18, f));
  c = mix(c, vec3(1.0, 0.52, 0.085), smoothstep(0.14, 0.45, f));
  c = mix(c, vec3(1.0, 0.74, 0.22), smoothstep(0.50, 1.15, f) * smoothstep(0.85, 0.2, y));
  float a = smoothstep(0.0, 0.13, f) * smoothstep(0.0, 0.05, y);
  outColor = vec4(c * 1.45, a * 0.88);
  outNormal = vec4(0.0);
}`, THREE.NormalBlending);
  const m = new THREE.InstancedMesh(geo, mat, n);
  const M = new THREE.Matrix4();
  for (let i = 0; i < n; i++) m.setMatrixAt(i, M.makeScale(l * (1 - 0.10 * i), h * [1, 0.82, 0.92, 0.6][i], 1).setPosition(x - 0.16 + i * 0.13, y, z + [0, 0.12, -0.14, 0.04][i]));
  m.name = 'feu';
  m.renderOrder = 5; // devant son halo, qui le délavait
  m.frustumCulled = false;
  return m;
}

// Étincelles qui montent dans l'âtre et s'éteignent
export function etincelles({ x, y, z }, n = 26) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => ((i * 0.618034) % 1)), 3));
  const m = new THREE.Points(g, matiereFeu('etincelles', /* glsl */ `
uniform float uTime;
varying float vA;
void main() {
  float d = position.x * 3.0 + 1.6;
  float t = fract(uTime / d + position.y * 7.0);
  float tour = floor(uTime / d + position.y * 7.0);
  float g = fract(sin(tour * 12.9 + position.z * 78.2) * 43758.5);
  vec3 p = vec3(${x.toFixed(3)}, ${(y + 0.15).toFixed(3)}, ${z.toFixed(3)});
  p += vec3((g - 0.2) * 0.35 * t + 0.05, t * (0.55 + 0.45 * g), (fract(g * 7.0) - 0.5) * 0.85 + 0.09 * sin(t * 9.0 + g * 6.3));
  vA = sin(3.1416 * t) * step(0.35, g);
  vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(16.0 / -mv.z, 1.5, 6.0);
}`, /* glsl */ `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  outColor = vec4(vec3(1.0, 0.46, 0.10) * 5.0, smoothstep(0.5, 0.1, d) * vA);
  outNormal = vec4(0.0);
}`, THREE.AdditiveBlending));
  m.name = 'etincelles';
  m.frustumCulled = false;
  return m;
}

// Rayons dans l'air : un prisme par fenêtre, le long du soleil (ou, sans soleil direct, la clarté bleue qui tombe d'une baie).
// L'entrée et la sortie du regard sont calculées exactement ; les bords s'adoucissent en s'éloignant de la vitre
export const uRayons = { value: 1 };
export function rayons(fenetres, dirSoleil) {
  const groupe = new THREE.Group();
  groupe.name = 'rayons';
  const D = new THREE.Vector3();
  for (const w of fenetres) {
    const N = new THREE.Vector3(...w.n);
    const T = new THREE.Vector3(...w.t);
    const C = new THREE.Vector3(...w.c).addScaledVector(N, 0.36);
    D.copy(dirSoleil).multiplyScalar(-1);
    const direct = D.dot(N) > 0.3;
    if (!direct) D.copy(N).multiplyScalar(0.8).add(new THREE.Vector3(0, -0.75, 0)).normalize();
    const [l, h, long] = [w.l * 0.46, w.h * 0.44, Math.min(direct ? 11 : 5.5, (C.y - w.h * 0.3) / Math.max(-D.y, 0.1))];
    if (C.y < 3 || long < 1) continue;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.copy(C).addScaledVector(T, p.getX(i) * 2 * l * 1.5).addScaledVector(D, (p.getZ(i) + 0.5) * long);
      v.y += p.getY(i) * 2 * h * 1.25;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, matiereFeu('rayon', /* glsl */ `
varying vec3 vW;
void main() { vW = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`, /* glsl */ `
uniform vec3 uC, uT, uD, uTon, uTaverne;
uniform vec4 uM; // demi-largeur, demi-hauteur, longueur, force
uniform float uRayons;
uniform float uTime;
varying vec3 vW;
${BRUIT}
void main() {
  vec3 n = normalize(cross(uT, vec3(0.0, 1.0, 0.0)));
  float kn = dot(uD, n);
  vec3 oeil = cameraPosition - uTaverne; // tout le calcul se fait dans le repère de la maison
  vec3 o = oeil - uC;
  vec3 d = vW - oeil;
  float L = length(d);
  d /= L;
  // coordonnées du prisme, linéaires le long du regard : s le long du rayon, a en largeur, b en hauteur
  vec3 P0, P1;
  P0.x = dot(o, n) / kn; P1.x = dot(d, n) / kn;
  P0.y = dot(o, uT) - P0.x * dot(uD, uT); P1.y = dot(d, uT) - P1.x * dot(uD, uT);
  P0.z = o.y - P0.x * uD.y; P1.z = d.y - P1.x * uD.y;
  vec3 lo = vec3(0.0, -uM.x * 1.5, -uM.y * 1.25), hi = vec3(uM.z, uM.x * 1.5, uM.y * 1.25);
  vec3 a = (lo - P0) / P1, b = (hi - P0) / P1;
  vec3 mi = min(a, b), ma = max(a, b);
  float t0 = max(max(mi.x, mi.y), max(mi.z, 0.0)), t1 = min(ma.x, min(ma.y, ma.z));
  if (t1 <= t0) discard;
  float s = 0.0, pas = (t1 - t0) / 7.0;
  for (int i = 0; i < 7; i++) {
    vec3 q = P0 + P1 * (t0 + (float(i) + 0.5) * pas);
    float k = q.x / uM.z;
    float bd = 0.10 + 0.40 * k;
    float e = smoothstep(uM.x * 1.5, uM.x * (1.5 - bd * 1.5), abs(q.y)) * smoothstep(uM.y * 1.25, uM.y * (1.25 - bd * 1.25), abs(q.z));
    e *= 0.72 + 0.28 * smoothstep(0.02, 0.10, abs(q.y)) ; // ombre du meneau
    s += e * pow(1.0 - k, 1.3) * smoothstep(0.0, 0.06, k);
  }
  float air = 0.8 + 0.4 * nT(vW.xy * 0.7 + uTime * 0.05);
  outColor = vec4(uTon * uM.w * uRayons * air, 1.0 - exp(-s * pas * 0.42));
  outNormal = vec4(0.0);
}`, THREE.AdditiveBlending, {
      uRayons, uTaverne: L.uTaverne, uC: { value: C.clone() }, uT: { value: T.clone() }, uD: { value: D.clone() },
      uTon: { value: direct ? new THREE.Color(1.0, 0.74, 0.50) : new THREE.Color(0.42, 0.46, 1.0) }, uM: { value: new THREE.Vector4(l, h, long, direct ? 0.13 : 0.26) },
    }));
    m.material.side = THREE.FrontSide;
    m.frustumCulled = false;
    m.renderOrder = 3;
    groupe.add(m);
  }
  return groupe;
}

// Ciel derrière chaque fenêtre : bleu profond en haut, pâle en bas, nuages ronds qui glissent lentement. Le vrai ciel du jeu, à cette heure
// basse, était presque blanc à travers les plombs ; l'image montre un beau bleu
export function cieux(fenetres) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const m = new THREE.InstancedMesh(geo, matiereFeu('ciel', /* glsl */ `
varying vec2 vC;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vC = uv;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`, /* glsl */ `
uniform float uNight;
uniform float uTime;
varying vec2 vC;
varying vec3 vW;
${BRUIT}
void main() {
  // direction du regard : le ciel est loin, il glisse derrière la fenêtre quand on marche
  vec3 d = normalize(vW - cameraPosition);
  vec2 p = d.xz / (abs(d.y) + 0.45) * 2.2 + uTime * 0.006;
  float n = nT(p * 1.3) * 0.5 + nT(p * 2.9 + 3.0) * 0.3 + nT(p * 6.1 + 9.0) * 0.2;
  float nuage = smoothstep(0.50, 0.68, n);
  vec3 c = mix(vec3(0.40, 0.62, 0.92), vec3(0.10, 0.30, 0.74), smoothstep(0.0, 0.75, d.y + 0.05));
  c = mix(c, vec3(0.90, 0.86, 0.92), nuage * 0.8);
  c *= mix(vec3(1.0), vec3(0.05, 0.07, 0.16), uNight); // la nuit du monde ouvert
  outColor = vec4(c * 1.35, 1.0);
  outNormal = vec4(0.0);
}`, THREE.NormalBlending), fenetres.length);
  m.material.transparent = false;
  m.material.side = THREE.FrontSide; // de la rue, on voit la salle à travers la vitre
  m.material.depthWrite = true;
  const [M, q, z] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 0, 1)];
  fenetres.forEach((w, i) => {
    const n = new THREE.Vector3(...w.n);
    m.setMatrixAt(i, M.compose(new THREE.Vector3(...w.c).addScaledVector(n, -0.32), q.setFromUnitVectors(z, n), new THREE.Vector3(w.l * 2.1, w.h * 1.7, 1)));
  });
  m.name = 'ciel des fenêtres';
  m.frustumCulled = false;
  return m;
}

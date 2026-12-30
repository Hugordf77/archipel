// Ce qui bouge autour de la taverne : fumée des cheminées, papillons au-dessus des massifs, pétales qui tombent des pommiers.
// Tout est calculé par la carte graphique à partir de l'heure : rien à mettre à jour à chaque image.
import * as THREE from 'three';
import { BRUIT, matiereFeu } from './feux.js';
import { S } from './plan.js';

const instances = (geo, n, attributs) => {
  const g = new THREE.InstancedBufferGeometry().copy(geo);
  g.instanceCount = n;
  for (const [nom, t, k] of attributs) g.setAttribute(nom, new THREE.InstancedBufferAttribute(new Float32Array(t), k));
  return g;
};
const maille = (nom, geo, mat, ordre = 0) => Object.assign(new THREE.Mesh(geo, mat), { name: nom, frustumCulled: false, renderOrder: ordre });
const opaque = (m) => Object.assign(m, { transparent: false, depthWrite: true });
const HASARD = /* glsl */ `
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
// contre l'œil, une aile ou un pétale ferait une grosse tache floue : il s'efface
float loin(vec3 p) { return smoothstep(0.9, 2.2, distance(p, cameraPosition)); }`;

// Fumée : des bouffées rondes qui montent, grossissent, se déchirent et dérivent avec le vent
function fumee(bouches, n = 13) {
  const A = bouches.flatMap(([x, y, z], j) => Array.from({ length: n }, (_, i) => [x, y, z, (i + j * 0.5) / n]).flat());
  return maille('fumée', instances(new THREE.PlaneGeometry(1, 1), n * bouches.length, [['aA', A, 4]]), matiereFeu('fumée', /* glsl */ `
uniform float uTime;
attribute vec4 aA;
varying vec2 vP;
varying vec2 vT; // âge, graine
${HASARD}
void main() {
  float t = fract(uTime / 9.5 + aA.w);
  float g = h1(floor(uTime / 9.5 + aA.w) + aA.w * 31.0);
  vec3 c = aA.xyz + vec3(2.6 * t * t + 0.25 * sin(t * 6.0 + g * 6.3), 4.6 * t - 0.9 * t * t, 0.9 * t * t + 0.2 * cos(t * 5.0 + g * 9.0));
  float r = mix(0.50, 2.1, sqrt(t)) * (0.85 + 0.3 * g);
  float a = g * 6.3 + t * 0.8;
  vP = position.xy * 2.0;
  vT = vec2(t, g);
  vec4 mv = viewMatrix * modelMatrix * vec4(c, 1.0);
  mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * r;
  gl_Position = projectionMatrix * mv;
}`, /* glsl */ `
varying vec2 vP;
varying vec2 vT;
${BRUIT}
void main() {
  float n = nT(vP * 1.6 + vT.y * 40.0) * 0.6 + nT(vP * 3.7 + vT.y * 90.0 - vT.x * 2.0) * 0.4;
  float d = length(vP) + (n - 0.5) * 0.75;
  float a = smoothstep(0.86, 0.10, d) * smoothstep(0.0, 0.10, vT.x) * smoothstep(1.0, 0.30, vT.x) * 0.42;
  outColor = vec4(mix(vec3(0.62, 0.62, 0.70), vec3(0.98, 0.96, 0.94), smoothstep(0.35, 0.65, n)), a);
  outNormal = vec4(0.0);
}`, THREE.NormalBlending), 4);
}

// Papillons : deux paires d'ailes qui battent par à-coups, un vol qui hésite au-dessus d'un massif
function papillons(places) {
  const F = [[[0, 0.10], [0.55, 0.92], [1.0, 0.74], [0.82, 0.08]], [[0, 0.04], [0.76, 0.0], [0.70, -0.62], [0.22, -0.58]]];
  const [P, V] = [[], []];
  for (const s of [-1, 1]) for (const [k, q] of F.entries()) for (const i of [0, 1, 2, 0, 2, 3]) {
    P.push(s * q[i][0], 0, q[i][1]);
    V.push(k, i === 0 ? 0 : 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2));
  const C = [[1.0, 0.62, 0.10], [0.98, 0.95, 0.88], [0.24, 0.48, 0.95], [1.0, 0.86, 0.24], [0.96, 0.42, 0.52]];
  const g = instances(geo, places.length, [['aA', places.flatMap(([x, y, z], i) => [x, y, z, i]), 4], ['aC', places.flatMap((_, i) => C[(i * 3) % 5]), 3]]);
  return maille('papillons', g, opaque(matiereFeu('papillons', /* glsl */ `
uniform float uTime;
attribute vec4 aA;
attribute vec3 aC;
varying vec3 vC;
varying vec3 vL;
${HASARD}
vec3 vol(float t, float g) {
  return vec3(sin(t * 0.61 + g) * 1.1 + sin(t * 1.37 + g * 2.0) * 0.45, 0.42 + 0.30 * sin(t * 0.83 + g * 3.0) + 0.07 * sin(t * 7.3 + g), cos(t * 0.53 + g * 1.7) * 1.1 + cos(t * 1.19 + g) * 0.4);
}
void main() {
  float g = aA.w * 2.4;
  float t = uTime * 0.8 + g * 7.0;
  vec3 p = vol(t, g), d = vol(t + 0.08, g) - p;
  float b = 0.15 + 1.15 * abs(sin(uTime * (11.0 + 4.0 * h1(aA.w)) + g)) * (0.35 + 0.65 * smoothstep(-0.5, 0.1, sin(t * 1.7)));
  vec3 q = vec3(position.x * cos(b), abs(position.x) * sin(b), position.z) * 0.062;
  vec2 f = normalize(d.xz + vec2(1e-4));
  q = vec3(f.y * q.x + f.x * q.z, q.y, -f.x * q.x + f.y * q.z);
  vC = aC * mix(1.0, 0.82, uv.x);
  vL = vec3(abs(position.x), position.z, uv.y);
  p += aA.xyz;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p + q * loin(p), 1.0);
}`, /* glsl */ `
varying vec3 vC;
varying vec3 vL;
void main() {
  float bord = smoothstep(0.62, 0.80, vL.x) + smoothstep(0.09, 0.05, vL.x);
  vec3 c = mix(vC * vC, vec3(0.05, 0.03, 0.03), clamp(bord, 0.0, 1.0) * 0.85);
  outColor = vec4(c, 1.0);
  outNormal = vec4(0.0);
}`, THREE.NoBlending)));
}

// Pétales : ils se détachent de la ramure, planent en tournant, touchent l'herbe
function petales(sources, n = 46) {
  const A = sources.flatMap(([x, z, r, h]) => Array.from({ length: n }, () => [x, z, r, h]).flat());
  const C = sources.flatMap(([, , , , c]) => Array.from({ length: n }, () => c).flat());
  const geo = new THREE.CircleGeometry(0.036, 5).scale(1, 1.35, 1);
  return maille('pétales', instances(geo, n * sources.length, [['aA', A, 4], ['aC', C, 3]]), opaque(matiereFeu('pétales', /* glsl */ `
uniform float uTime;
attribute vec4 aA;
attribute vec3 aC;
varying vec3 vC;
${HASARD}
void main() {
  float i = float(gl_InstanceID);
  float d = 8.0 + 6.0 * h1(i);
  float t = fract(uTime / d + h1(i + 0.3));
  float a = h1(i + 0.7) * 6.283, r = sqrt(h1(i + 0.9)) * aA.z;
  vec3 p = vec3(aA.x + cos(a) * r + 2.4 * t * t, aA.w * (0.72 + 0.28 * h1(i + 0.5)) * (1.0 - t) + 0.02, aA.y + sin(a) * r + 0.8 * t * t);
  p.xz += vec2(sin(uTime * 1.3 + i), cos(uTime * 1.1 + i * 1.7)) * 0.22 * min(1.0, t * 4.0);
  float u = uTime * (1.2 + h1(i + 0.2)) + i, v = uTime * 0.9 + i * 2.0;
  vec3 q = position;
  q.yz = mat2(cos(u), sin(u), -sin(u), cos(u)) * q.yz;
  q.xz = mat2(cos(v), sin(v), -sin(v), cos(v)) * q.xz;
  vC = aC * (0.80 + 0.20 * abs(cos(u)));
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p + q * loin(p), 1.0);
}`, /* glsl */ `
varying vec3 vC;
void main() {
  outColor = vec4(vC * vC, 1.0);
  outNormal = vec4(0.0);
}`, THREE.NoBlending)));
}

// plantes : les places de dehors.json. Cheminées et pommiers : mêmes places que dans dehors.py (souche) et parure.py (arbre)
export function vivant(plantes, sol) {
  const fleurs = ['lavande', 'hortensia_bleu', 'hortensia_rose', 'hortensia_blanc', 'pre_cosmos', 'pre_lupin'].flatMap((n) => plantes[n] ?? []);
  const places = Array.from({ length: 28 }, (_, i) => fleurs[Math.floor(((i * 0.618034) % 1) * fleurs.length)]).filter(Boolean);
  const [rose, blanc] = [[1.0, 0.74, 0.82], [1.0, 0.95, 0.93]];
  const g = new THREE.Group();
  g.name = 'vivant';
  g.add(
    fumee([[S.x0 - 1.225, 16.4 + sol, -3.45], [S.x1 + 1.15, 15.7 + sol, -10.85]]),
    papillons(places),
    petales([[15.6, 10.6, 3.0, 5.4, rose], [-18.6, 11.4, 3.1, 5.6, blanc], [-20.5, -8.5, 3.2, 5.8, rose], [14.6, -14.5, 2.9, 5.2, blanc]]),
  );
  return g;
}

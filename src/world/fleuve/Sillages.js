// Sillages des navires en route : une nappe d'écume posée sur les vagues, de l'étrave à 60 m derrière la poupe. L'écume reste en
// place dans l'eau pendant que le navire avance. Un seul tracé pour toute la flotte ; rien pour les navires au mouillage.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { CURVE, STYLE } from '../../render/shaders/chunks.js';
import { GLSL_VAGUES } from '../env/vagues.js';
import { waterMaterial } from '../env/water.js';

const PORTEE = 420; // m : au-delà, le sillage ne se voit plus
const LONG = 88; // m, depuis l'étrave (z = 11,5 dans le repère du navire)

const VERT = /* glsl */ `
${CURVE}
${GLSL_VAGUES}
uniform float uMerAmp;
uniform float uWindStrength;
attribute vec2 aSillage; // force, courbure du chemin (rad/m)
varying vec2 vP;     // travers, distance derrière l'étrave (m)
varying float vBord; // demi-largeur du V (m)
varying vec2 vMonde;
varying float vForce;
void main() {
  float d = position.y * ${LONG.toFixed(1)};
  vBord = 4.9 * smoothstep(-2.0, 10.0, d) + max(d - 10.0, 0.0) * 0.17;
  vP = vec2(position.x * (vBord + 2.5), d);
  float q = max(d - 11.5, 0.0);
  vec4 pl = vec4(vP.x + aSillage.y * q * q * 0.5, 0.0, 11.5 - d, 1.0);
  vec4 mo = instanceMatrix * pl;
  vMonde = mo.xz;
  vForce = aSillage.x;
  vec4 wp = modelMatrix * mo;
  wp.y = houle(wp.xz, 2.0, 1.0e6).x * uMerAmp * (0.82 + uWindStrength * 0.28);
  wp.y += 0.06 + 0.0012 * distance(wp.xyz, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * applyCurve(wp);
}
`;
const FRAG = /* glsl */ `
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
uniform vec3 uSunColor;
uniform float uNight;
varying vec2 vP;
varying float vBord;
varying vec2 vMonde;
varying float vForce;
float hS(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(12.9898, 78.233))) * 43758.5453); }
float bS(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hS(i), hS(i + vec2(1.0, 0.0)), f.x), mix(hS(i + vec2(0.0, 1.0)), hS(i + 1.0), f.x), f.y);
}
void main() {
  float x = abs(vP.x);
  float d = vP.y;
  // les deux bras du V, serrés à l'étrave, puis larges et pâles
  float l = 0.35 + d * 0.02;
  float ecart = (x - vBord) / l;
  float bras = exp(-ecart * ecart) * exp(-d / 26.0) * smoothstep(0.0, 2.0, d);
  // eau brassée derrière la poupe
  float e = d - 24.0;
  float remous = smoothstep(0.0, 3.0, e) * exp(-max(e, 0.0) / 24.0) * (1.0 - smoothstep(0.55, 1.0, x / (2.6 + max(e, 0.0) * 0.05)));
  float k = max(bras * 0.85, remous * 0.62);
  float n = bS(vMonde * 1.1) * 0.4 + bS(vMonde * 3.1 + 7.0) * 0.34 + bS(vMonde * 7.3) * 0.26;
  float a = smoothstep(0.6, 1.2, n + k * 0.75) * smoothstep(0.0, 0.5, k) * vForce * (1.0 - smoothstep(${(LONG - 20).toFixed(1)}, ${LONG.toFixed(1)}, d));
  if (a < 0.01) discard;
  vec3 col = mix(vec3(1.0, 0.99, 0.95), uSunColor, 0.2) * mix(1.0, 0.5, uNight);
  outColor = vec4(sortieStyle(col), a * 0.8);
  outNormal = vec4(0.0);
}
`;

function nappe(nx = 12, nz = 44) {
  const p = [];
  const ix = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) p.push((i / nx) * 2 - 1, j / nz, 0);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i;
    ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  return g;
}

export class Sillages {
  constructor({ root, max }) {
    this.max = max;
    this.valeurs = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    const g = nappe();
    g.setAttribute('aSillage', this.valeurs);
    const { uOndes, uMerAmp } = waterMaterial().uniforms; // les vagues de l'instant, tenues à jour par water.js
    const mat = new THREE.ShaderMaterial({ name: 'sillage-navires', glslVersion: THREE.GLSL3, uniforms: { ...U, uOndes, uMerAmp }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.m = new THREE.InstancedMesh(g, mat, max);
    this.m.name = 'sillages-navires';
    this.m.frustumCulled = false;
    this.m.renderOrder = 41; // après l'eau
    this.m.count = 0;
    this.m.visible = false;
    root.add(this.m);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._y = new THREE.Vector3(0, 1, 0);
  }

  // navires : [{ n (navires.js), d (m du joueur) }] ; allure : 1 en route, 0 à l'arrêt
  update(navires, allure = 1) {
    const { m } = this;
    m.count = 0;
    if (allure > 0) for (const { n, d } of navires) {
      if (n.mouille || d > PORTEE || m.count >= this.max) continue;
      this._m.compose(this._p.set(n.x, 0, n.z), this._q.setFromAxisAngle(this._y, n.cap), this._e.setScalar(n.ech));
      m.setMatrixAt(m.count, this._m);
      this.valeurs.setXY(m.count, allure * n.fondu ** 2 * Math.min(1, (PORTEE - d) / 120), n.courbe);
      m.count++;
    }
    m.visible = m.count > 0;
    if (!m.visible) return;
    m.instanceMatrix.needsUpdate = true;
    this.valeurs.needsUpdate = true;
  }
}

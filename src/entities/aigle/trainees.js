// Traînées blanches au bout des ailes de l'aigle (piqué, redressement, grande vitesse) : deux rubans tournés vers la caméra, qui
// suivent le chemin des plumes et s'effacent. Réserve fixe, un seul appel de dessin, rien quand la force est nulle. AirRide.js l'anime.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { CURVE, STYLE } from '../../render/shaders/chunks.js';

const N = 44; // points par ruban
const PAS = 0.7; // m : au moins entre deux points
const VERT = /* glsl */ `
${CURVE}
attribute vec3 aSens;  // direction du ruban
attribute vec3 aRuban; // côté (-1 ou 1), clarté, largeur (m)
varying float vCote;
varying float vA;
void main() {
  vec4 mc = viewMatrix * applyCurve(modelMatrix * vec4(position, 1.0));
  vec3 d = (viewMatrix * vec4(aSens, 0.0)).xyz;
  vec3 larg = normalize(cross(d, normalize(mc.xyz)) + vec3(1e-5));
  mc.xyz += larg * aRuban.x * aRuban.z;
  vCote = aRuban.x;
  vA = aRuban.y * smoothstep(0.8, 3.0, -mc.z);
  gl_Position = projectionMatrix * mc;
}
`;
const FRAG = /* glsl */ `
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
varying float vCote;
varying float vA;
void main() {
  float a = 1.0 - vCote * vCote;
  outColor = vec4(sortieStyle(vec3(1.0, 0.99, 0.96)), a * vA * 0.55);
  outNormal = vec4(0.0);
}
`;
const _d = new THREE.Vector3();

export class TraineesAiles {
  constructor() {
    const geo = new THREE.BufferGeometry();
    this.a = {};
    for (const nom of ['position', 'aSens', 'aRuban']) {
      this.a[nom] = new THREE.BufferAttribute(new Float32Array(2 * N * 2 * 3), 3);
      this.a[nom].setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(nom, this.a[nom]);
    }
    const idx = [];
    for (let r = 0; r < 2; r++) for (let i = 0; i < N - 1; i++) {
      const k = (r * N + i) * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    geo.setIndex(idx);
    // points de chaque ruban, du plus récent au plus ancien : place, force, âge (s)
    this.rubans = [0, 1].map(() => Array.from({ length: N }, () => ({ p: new THREE.Vector3(), f: 0, t: 0 })));
    this.actif = false;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      name: 'traînées des ailes', glslVersion: THREE.GLSL3, uniforms: { ...U }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
  }

  /** bouts : [Vector3, Vector3] ou null, places des bouts d'ailes ; force : 0 à 1. */
  update(dt, bouts, force) {
    if (!bouts || (force < 0.02 && !this.actif)) {
      this.actif = false;
      this.mesh.visible = false;
      return;
    }
    if (!this.actif) for (const [r, L] of this.rubans.entries()) for (const q of L) { q.p.copy(bouts[r]); q.f = 0; q.t = 9; }
    let reste = force;
    for (const [r, L] of this.rubans.entries()) {
      for (const q of L) q.t += dt;
      // la tête suit l'aile ; un point est laissé derrière dès qu'elle a assez avancé
      if (L[1].p.distanceTo(bouts[r]) > PAS || L[1].t > 0.05) L.unshift(L.pop());
      Object.assign(L[0], { f: force, t: 0 });
      L[0].p.copy(bouts[r]);
      for (let i = 0; i < N; i++) {
        const q = L[i];
        const a = L[Math.max(0, i - 1)].p;
        const b = L[Math.min(N - 1, i + 1)].p;
        _d.subVectors(a, b);
        if (_d.lengthSq() < 1e-8) _d.set(0, 0, 1);
        _d.normalize();
        const u = i / (N - 1);
        const clarte = q.f * (1 - u) * Math.max(0, 1 - q.t / 1.1) * Math.min(1, i / 2);
        const large = 0.05 + 0.16 * u + 0.1 * q.t;
        reste = Math.max(reste, clarte);
        for (let c = 0; c < 2; c++) {
          const k = (r * N + i) * 2 + c;
          this.a.position.setXYZ(k, q.p.x, q.p.y, q.p.z);
          this.a.aSens.setXYZ(k, _d.x, _d.y, _d.z);
          this.a.aRuban.setXYZ(k, c ? 1 : -1, clarte, large);
        }
      }
    }
    for (const nom in this.a) this.a[nom].needsUpdate = true;
    this.actif = reste > 0.01;
    this.mesh.visible = this.actif;
  }
}

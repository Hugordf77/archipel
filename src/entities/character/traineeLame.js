// Traînée de la lame : ruban court et clair tendu entre les positions récentes de l'épée (arcLame.js), qui
// s'efface du talon vers la pointe et de la queue vers la tête. Aucune allocation en jeu.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { CURVE, STYLE } from '../../render/shaders/chunks.js';

const N = 72; // échantillons gardés
const VIE = 0.13; // s

const VERT = /* glsl */ `
${CURVE}
attribute vec2 aBande; // x : 0 au talon, 1 à la pointe ; y : fraîcheur (1 = maintenant)
varying vec2 vBande;
void main() {
  vBande = aBande;
  gl_Position = projectionMatrix * viewMatrix * applyCurve(modelMatrix * vec4(position, 1.0));
}
`;
const FRAG = /* glsl */ `
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
uniform vec3 uClair;
uniform vec3 uBord;
uniform float uForce;
varying vec2 vBande;
void main() {
  float f = clamp(vBande.y, 0.0, 1.0);
  // plein vers la pointe, effilé en vieillissant
  float a = smoothstep(1.0 - f * 1.05, 1.0, vBande.x + 0.12 * f) * f;
  vec3 col = mix(uBord, uClair, smoothstep(0.25, 0.95, vBande.x * f));
  outColor = vec4(sortieStyle(col), clamp(a * uForce, 0.0, 0.9));
  outNormal = vec4(0.0);
}
`;

export class TraineeLame {
  constructor() {
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.bande = new THREE.BufferAttribute(new Float32Array(N * 4), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('aBande', this.bande);
    const idx = [];
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      name: 'trainee-lame',
      glslVersion: THREE.GLSL3,
      uniforms: { ...U, uClair: { value: new THREE.Color('#ffffff') }, uBord: { value: new THREE.Color('#bfe6f2') }, uForce: { value: 0.85 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'traînée de la lame';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    // visible, vide, aux premières images : le programme se prépare avant le premier coup, sans à-coup
    this.chauffe = 3;
    this.pts = Array.from({ length: N }, () => ({ b: [0, 0, 0], p: [0, 0, 0], age: 9 }));
    this.n = 0; // échantillons vivants, du plus ancien au plus récent
  }

  vider() {
    this.n = 0;
    this.mesh.visible = false;
  }

  // ajoute un arc balayé pendant les dt dernières secondes ; force : 0 à 1
  ajouter(arc, dt) {
    for (const s of arc) {
      if (this.n === N) this.pts.push(this.pts.shift());
      else this.n++;
      const e = this.pts[this.n - 1];
      for (let i = 0; i < 3; i++) {
        e.b[i] = s.base[i] + (s.pointe[i] - s.base[i]) * 0.25;
        e.p[i] = s.pointe[i];
      }
      e.age = (1 - s.u) * dt;
    }
  }

  vieillir(dt) {
    for (let i = 0; i < this.n; i++) this.pts[i].age += dt;
    let k = 0;
    while (k < this.n && this.pts[k].age >= VIE) k++;
    if (k) {
      this.pts.push(...this.pts.splice(0, k));
      this.n -= k;
    }
  }

  // ref : position de référence absolue (le joueur), pour des sommets petits et précis
  dessiner(ref) {
    const m = this.mesh;
    m.visible = this.n > 1 || this.chauffe-- > 0;
    if (this.n < 2) {
      m.geometry.setDrawRange(0, 0);
      return;
    }
    m.position.copy(ref);
    for (let i = 0; i < this.n; i++) {
      const e = this.pts[i];
      const f = 1 - e.age / VIE;
      this.pos.setXYZ(i * 2, e.b[0] - ref.x, e.b[1] - ref.y, e.b[2] - ref.z);
      this.pos.setXYZ(i * 2 + 1, e.p[0] - ref.x, e.p[1] - ref.y, e.p[2] - ref.z);
      this.bande.setXY(i * 2, 0, f);
      this.bande.setXY(i * 2 + 1, 1, f);
    }
    this.pos.needsUpdate = this.bande.needsUpdate = true;
    m.geometry.setDrawRange(0, (this.n - 1) * 6);
  }
}

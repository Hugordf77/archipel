// Traits de vent de la chute libre : filets clairs qui remontent autour du joueur, étirés le long de la vitesse et
// tournés vers la caméra. Un seul appel de dessin, réserve fixe, rien quand le vent est nul (AirRide.js, vent).
import * as THREE from 'three';
import { U } from '../core/globals.js';
import { CURVE, STYLE } from '../render/shaders/chunks.js';

const N = 46;
const PORTEE = 13; // m : demi-longueur du couloir autour du joueur

const VERT = /* glsl */ `
${CURVE}
attribute vec4 aTrait; // angle, rayon (m), départ (0 à 1), longueur (m)
uniform vec3 uCentre;
uniform vec3 uSens;    // d'où vient le vent → où il va (unitaire)
uniform float uAvance;
uniform float uForce;
varying vec2 vUv;
varying float vA;
void main() {
  vec3 a = normalize(abs(uSens.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : cross(uSens, vec3(0.0, 1.0, 0.0)));
  vec3 b = cross(uSens, a);
  float s = fract(aTrait.z + uAvance / ${(PORTEE * 2).toFixed(1)});
  vec3 c = uCentre + (a * cos(aTrait.x) + b * sin(aTrait.x)) * aTrait.y + uSens * (s * 2.0 - 1.0) * ${PORTEE.toFixed(1)};
  vec4 mc = viewMatrix * applyCurve(modelMatrix * vec4(c, 1.0));
  vec3 d = (viewMatrix * vec4(uSens, 0.0)).xyz;
  vec3 larg = normalize(cross(d, normalize(mc.xyz)) + vec3(1e-5));
  mc.xyz += d * position.x * aTrait.w * (0.5 + uForce) + larg * position.y * (0.018 + 0.0016 * -mc.z);
  vUv = position.xy + 0.5;
  // naît et meurt en fondu, pâlit tout près de l'objectif
  vA = smoothstep(0.0, 0.25, s) * smoothstep(1.0, 0.75, s) * smoothstep(0.6, 2.2, -mc.z) * uForce;
  gl_Position = projectionMatrix * mc;
}
`;
const FRAG = /* glsl */ `
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
varying vec2 vUv;
varying float vA;
void main() {
  float a = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.5, vUv.y) * smoothstep(0.0, 0.7, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
  outColor = vec4(sortieStyle(vec3(1.0, 0.99, 0.96)), a * vA * 0.6);
  outNormal = vec4(0.0);
}
`;

export class TraitsVent {
  constructor() {
    const geo = new THREE.InstancedBufferGeometry();
    const plan = new THREE.PlaneGeometry(1, 1);
    geo.index = plan.index;
    geo.setAttribute('position', plan.attributes.position);
    const t = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) t.set([i * 2.39996, 1.5 + 5.5 * Math.sqrt((i * 0.618) % 1), (i * 0.377) % 1, 1.2 + 2.6 * ((i * 0.733) % 1)], i * 4);
    geo.setAttribute('aTrait', new THREE.InstancedBufferAttribute(t, 4));
    geo.instanceCount = N;
    this.u = { uCentre: { value: new THREE.Vector3() }, uSens: { value: new THREE.Vector3(0, 1, 0) }, uAvance: { value: 0 }, uForce: { value: 0 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      name: 'traits de vent', glslVersion: THREE.GLSL3, uniforms: { ...U, ...this.u }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
  }

  /** centre : le joueur ; vel : sa vitesse (m/s) ; force : 0 à 1. */
  update(dt, centre, vel, force) {
    const F = this.u.uForce;
    F.value += (force - F.value) * (1 - Math.exp(-9 * dt));
    this.mesh.visible = F.value > 0.01;
    if (!this.mesh.visible) return;
    const v = vel.length();
    this.u.uCentre.value.copy(centre);
    if (v > 1) this.u.uSens.value.lerp(_sens.copy(vel).divideScalar(-v), 1 - Math.exp(-8 * dt)).normalize();
    this.u.uAvance.value = (this.u.uAvance.value + Math.min(90, v * 1.7) * dt) % (PORTEE * 2);
  }
}
const _sens = new THREE.Vector3();

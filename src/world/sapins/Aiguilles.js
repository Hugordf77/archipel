// Aiguilles qui se détachent des sapins et tombent en tournant : rares, seulement sous le couvert (airBois.js). Tout le
// mouvement est dans le shader ; même calque et même test de profondeur que la poussière (world/env/particules.js).
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { SHADOW } from '../../render/shaders/chunks.js';
import './airBois.js';

const N = 320;
const BOITE = [18, 8, 18]; // m, repliée autour de la caméra

const vert = /* glsl */ `
attribute vec2 aCoin;
attribute vec4 aGraine;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform vec3 uWorldOffset;
uniform vec2 uRes;
uniform sampler2D uBoisSol;
uniform vec4 uBoisBoite;
varying vec3 vPos;
varying float vForce;
varying float vAlea;
void main() {
  vec3 B = vec3(${BOITE.map((v) => v.toFixed(1)).join(', ')});
  float a = aGraine.w;
  vec3 cam = cameraPosition + uWorldOffset;
  // chute lente, en vrille large ; le vent la porte
  float t = uTime + a * 90.0;
  float w = mix(1.1, 2.2, fract(a * 7.3));
  vec3 d = vec3(uWindDir.x, 0.0, uWindDir.y) * t * (0.12 + 0.3 * uWindStrength);
  d += vec3(sin(t * w), 0.0, cos(t * w * 0.83)) * 0.22;
  d.y = -t * mix(0.45, 0.75, fract(a * 3.7)) + sin(t * w * 1.7) * 0.05;
  vec3 wA = cam + (fract((aGraine.xyz * B + d - cam) / B + 0.5) - 0.5) * B;
  vPos = wA - uWorldOffset;
  vAlea = a;
  vec2 q = (wA.xz - uBoisBoite.xy) * uBoisBoite.zw;
  vec2 sol = q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 ? texture2D(uBoisSol, q).rg : vec2(0.0);
  float dist = length(vPos - cameraPosition);
  vForce = smoothstep(0.35, 0.7, sol.g) * smoothstep(0.02, 0.2, wA.y - sol.r) * smoothstep(0.7, 1.6, dist) * (1.0 - smoothstep(6.5, 9.0, dist));
  // aiguille de 2,5 à 4 cm qui tourne sur elle-même
  vec3 axe = normalize(vec3(sin(t * w * 1.3 + a * 20.0), 0.7 * sin(t * w * 0.9), cos(t * w * 1.1 + a * 9.0)));
  float demi = mix(0.0125, 0.020, fract(a * 5.1));
  vec4 p0 = projectionMatrix * viewMatrix * vec4(vPos - axe * demi, 1.0);
  vec4 p1 = projectionMatrix * viewMatrix * vec4(vPos + axe * demi, 1.0);
  if (vForce < 0.004 || p0.w < 0.1 || p1.w < 0.1) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 e = (p1.xy / p1.w - p0.xy / p0.w) * uRes;
  vec2 n = length(e) > 1e-3 ? normalize(vec2(-e.y, e.x)) : vec2(1.0, 0.0);
  float px = 0.0026 / dist * projectionMatrix[1][1] * uRes.y;
  vForce *= clamp(px, 0.6, 1.0);
  vec4 p = aCoin.x < 0.0 ? p0 : p1;
  p.xy += n * aCoin.y * max(px, 1.4) / uRes * p.w;
  gl_Position = p;
}
`;
const frag = /* glsl */ `
${SHADOW}
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform vec3 uSunColor;
uniform float uNight;
uniform vec3 uBoisAir;
varying vec3 vPos;
varying float vForce;
varying float vAlea;
out vec4 fragColor;
void main() {
  if (gl_FragCoord.z > texture(tDepth, gl_FragCoord.xy / uRes).r) discard;
  float sh = sampleShadow(vPos, vec3(0.0, 1.0, 0.0));
  vec3 c = mix(vec3(0.45, 0.29, 0.13), vec3(0.40, 0.42, 0.16), step(0.7, fract(vAlea * 11.3)));
  c *= mix(vec3(0.55), uSunColor * 1.7, sh) * (1.0 - 0.8 * uNight);
  float a = vForce * uBoisAir.z;
  if (a < 0.01) discard;
  fragColor = vec4(c * a, a);
}
`;

export class Aiguilles {
  constructor(calque) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    geo.setAttribute('aCoin', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    let s = 11;
    const g = Float32Array.from({ length: N * 4 }, () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646);
    geo.setAttribute('aGraine', new THREE.InstancedBufferAttribute(g, 4));
    geo.instanceCount = N;
    this.material = new THREE.ShaderMaterial({
      name: 'aiguilles', glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag,
      uniforms: { ...U, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'aiguilles';
    calque.add(this.mesh);
  }

  update(pipeline, dedans) {
    this.mesh.visible = dedans && !!pipeline.sceneRT;
    if (!this.mesh.visible) return;
    this.material.uniforms.tDepth.value = pipeline.sceneRT.depthTexture;
    this.material.uniforms.uRes.value.set(pipeline.W, pipeline.H);
  }
}

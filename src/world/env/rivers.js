// Eau douce des îles générées : rivières (rubans qui suivent leur niveau, donc des
// cascades là où il chute), lacs (shader d'eau au niveau du lac), écume au pied des chutes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { U } from '../../core/globals.js';
import { NOISE, CURVE, TOON, MRT_OUT, STYLE } from '../../render/shaders/chunks.js';
import { waterMaterial, planEau, WATER_PHYSICS } from './water.js';
import { ruban } from './coursEau.js';
import { OPTIQUE } from './optiqueEau.js';

// ancienne rivière : encore celle des rigoles des rues, et de l'ancienne eau (settings.eau = 0)
const riverVert = /* glsl */ `
${CURVE}
attribute vec2 aFlow; // x : distance le long du lit (m), y : pente (chute par mètre)
attribute float aDemi; // demi-largeur (m) des cours d'eau de l'Atelier (eauxPosees.js) ; 0 si absent
varying float vAmple;
varying vec3 vWorldPos;
varying vec2 vUv;
varying float vSlope;
varying float vViewDist;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vUv = vec2(uv.x, aFlow.x);
  vSlope = aFlow.y;
  // au-delà de 9 m de large, l'écume de rive et les rides gardent leur taille en mètres
  vAmple = max(1.0, aDemi / 4.5);
  vec4 mv = viewMatrix * applyCurve(wp);
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const riverFrag = /* glsl */ `
${NOISE}
${TOON}
${MRT_OUT}
uniform float uTime;
uniform vec3 uWaterShallow;
uniform vec3 uWaterDeep;
// uSkyHorizon : déclaré par TOON
uniform vec3 uWorldOffset;
varying vec3 vWorldPos;
varying vec2 vUv;
varying float vSlope;
varying float vAmple;
varying float vViewDist;
void main() {
  float across = abs(vUv.x - 0.5) * 2.0;
  float fall = smoothstep(0.25, 0.7, vSlope);
  float speed = 0.6 + vSlope * 6.0;
  float n1 = vnoise(vec2(vUv.x * 4.0 * vAmple, vUv.y * 0.35 - uTime * speed));
  float n2 = vnoise(vec2(vUv.x * 9.0 * vAmple + 3.0, vUv.y * 0.9 - uTime * speed * 1.4));
  vec3 col = mix(uWaterShallow, uWaterDeep, (1.0 - across) * 0.55 + n1 * 0.15);
  col = mix(col, mix(uSkyHorizon, vec3(1.0), 0.4), smoothstep(0.55, 0.8, n2) * 0.25);
  // berges et chutes : écume blanche
  vec3 foamCol = mix(vec3(1.0, 0.99, 0.95), uSunColor, 0.2) * mix(1.0, 0.7, uNight);
  float foam = smoothstep(0.72, 0.98, 1.0 - (1.0 - across) * vAmple + (n1 - 0.5) * 0.3);
  foam = max(foam, fall * (0.55 + 0.45 * smoothstep(0.35, 0.7, n2)));
  col = mix(col, foamCol, clamp(foam, 0.0, 1.0) * 0.85);
  col *= mix(uShadowTint * 1.25, uSunColor, 0.75);
  col = applyFog(col, vViewDist, vWorldPos);
  writeGBuffer(col, vec3(0.0, 1.0, 0.0), 0.0, 0.0);
}
`;

let riverMat = null;
export function riverMaterial() {
  riverMat ||= waterMaterial({ waveAmp: WATER_PHYSICS.pondWaveAmplitude * 0.5, foam: 0.6, etang: true, cours: [riverVert, riverFrag] });
  return riverMat;
}

// rigoles des rues (world/decor/Habillage.js) : la même eau qui court, teintes d'eau de ruelle (grise,
// un peu verte, plus sombre au fond)
let rigoleMat = null;
export function rigoleMaterial() {
  rigoleMat ||= new THREE.ShaderMaterial({
    name: 'rigole',
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, uWaterShallow: { value: new THREE.Color('#8a968a') }, uWaterDeep: { value: new THREE.Color('#3f4c45') } },
    vertexShader: riverVert,
    fragmentShader: riverFrag,
    side: THREE.DoubleSide,
  });
  return rigoleMat;
}

// rubans de toutes les rivières d'une île (coordonnées locales à l'île)
export function buildRivers(rivers) {
  const parts = [];
  for (const { pts: p } of rivers) {
    const m = p.length / 4;
    if (m < 2) continue;
    const P = Array.from({ length: m }, (_, i) => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]]);
    parts.push(ruban(P, P.map((_, i) => p[i * 4 + 3] / 2), { arrondi: false }));
  }
  if (!parts.length) return null;
  const mesh = planEau(parts.length > 1 ? mergeGeometries(parts) : parts[0], riverMaterial());
  mesh.geometry.computeBoundingSphere();
  mesh.name = 'rivieres';
  return mesh;
}

// un lac : cellules de 4 m (débordant d'une cellule, le relief cache le surplus)
export function buildLake(lake, plan) {
  const { n, s, ext } = plan;
  // clip : cases dessinées [i0, j0, i1, j1] (sections des grandes îles : leur carré seulement)
  const [i0, j0, i1, j1] = lake.clip || [0, 0, n - 1, n - 1];
  const cells = new Set();
  for (const c of lake.cells) {
    const i = c % n;
    const j = (c - i) / n;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (i + di < i0 || i + di > i1 || j + dj < j0 || j + dj > j1) continue;
        cells.add((j + dj) * n + (i + di));
      }
    }
  }
  if (!cells.size) return null;
  const pos = [];
  const idx = [];
  let v = 0;
  for (const c of cells) {
    const i = c % n;
    const j = (c - i) / n;
    const x = -ext + i * s - s / 2;
    const z = -ext + j * s - s / 2;
    pos.push(x, 0, z, x + s, 0, z, x, 0, z + s, x + s, 0, z + s);
    idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    v += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const mesh = planEau(g, waterMaterial({ level: lake.level, waveAmp: WATER_PHYSICS.pondWaveAmplitude, foam: 0.85, etang: true, maille: [s, 0] }));
  mesh.name = 'lac';
  return mesh;
}

// écume au pied des cascades : nappes posées à plat, en dentelle (texture de l'eau) qui s'écarte de la chute et se défait vers
// les bords (jusqu'au 23/12/2026 : des disques presque pleins, en gros carrés)
const FOAM_VERT = /* glsl */ `
${CURVE}
uniform float uTime;
attribute float aSeed;
varying vec2 vUv;
varying float vSeed;
varying vec2 vTaille;
void main() {
  vTaille = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
  float pulse = 1.0 + 0.15 * sin(uTime * 3.0 + aSeed * 6.0);
  vec4 wp = modelMatrix * instanceMatrix * vec4(position.x * pulse, 0.0, position.y * pulse, 1.0);
  vUv = position.xy + 0.5;
  vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * applyCurve(wp);
}
`;
const FOAM_FRAG = /* glsl */ `
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
uniform float uTime;
uniform float uNight;
uniform sampler2D uEcume;
varying vec2 vUv;
varying float vSeed;
varying vec2 vTaille;
void main() {
  vec2 q = vUv - 0.5;
  float d = length(q) * 2.0;
  // deux lectures qui s'écartent du centre, fondues l'une dans l'autre
  vec2 m = q * vTaille;
  float f = fract(uTime * 0.35 + vSeed);
  float g = fract(f + 0.5);
  float w = abs(1.0 - 2.0 * f);
  vec2 k = vec2(vSeed * 7.0, vSeed * 3.0);
  float e1 = mix(texture(uEcume, m * (1.25 - 0.5 * f) / 2.1 + k).r, texture(uEcume, m * (1.25 - 0.5 * g) / 2.1 - k).r, w);
  float e2 = texture(uEcume, m.yx / 0.8 + k + uTime * vec2(0.03, -0.02)).r;
  float dent = mix(e1, e2, 0.42);
  float part = smoothstep(1.0, 0.1, d) * 0.82;
  float a = smoothstep(1.02 - part, 1.25 - part * 0.75, dent + 0.06) * smoothstep(1.0, 0.7, d);
  // rendu réaliste : couleur passée en HDR (STYLE, chunks.js)
  outColor = vec4(sortieStyle(vec3(1.0, 0.99, 0.96) * mix(1.0, 0.7, uNight)), a * 0.78);
  outNormal = vec4(0.0);
}
`;
export function buildFallFoam(falls) {
  if (!falls.length) return null;
  const geo = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  const seeds = new Float32Array(falls.length * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  const mat = new THREE.ShaderMaterial({ name: 'ecume-cascade', glslVersion: THREE.GLSL3, uniforms: { ...U, uEcume: OPTIQUE.uEcume }, vertexShader: FOAM_VERT, fragmentShader: FOAM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, falls.length * 3);
  const m = new THREE.Matrix4();
  falls.forEach((f, i) => {
    const dl = Math.hypot(f.dx, f.dz) || 1;
    for (let k = 0; k < 3; k++) {
      const s = (f.w || 3) * (1.2 + k * 0.5);
      m.makeScale(s, 1, s).setPosition(f.x + (f.dx / dl) * (2 + k * 1.5), f.bottom + 0.08, f.z + (f.dz / dl) * (2 + k * 1.5));
      mesh.setMatrixAt(i * 3 + k, m);
    }
  });
  mesh.renderOrder = 6;
  mesh.computeBoundingSphere();
  mesh.name = 'ecume-cascades';
  return mesh;
}

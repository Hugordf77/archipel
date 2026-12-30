// Cascade d'une île du ciel posée (IlesPosees.js) : nappe d'eau qui sort du bord à plat puis tombe en
// s'élargissant (profilChute de posees.js), filets qui défilent, eau bleutée qui blanchit en tombant ; en
// bas, selon le réglage : écume à plat (buildFallFoam de rivers.js) et embruns si l'eau touche la mer ou le
// sol, ou nuage de brume là où la nappe se défait dans le vide. Courbure du monde appliquée (CURVE).
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { NOISE, CURVE, STYLE } from '../../render/shaders/chunks.js';
import { buildFallFoam } from '../env/rivers.js';
import { profilChute } from './posees.js';

const NAPPE_VERT = /* glsl */ `
${CURVE}
attribute float aV;
attribute float aT;
varying vec2 vUv;
varying float vV;
varying float vT;
void main() {
  vUv = uv;
  vV = aV;
  vT = aT;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * applyCurve(wp);
}
`;
const NAPPE_FRAG = /* glsl */ `
${STYLE}
${NOISE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
uniform float uTime;
uniform float uNight;
uniform float uDebit;
uniform float uLarg;
uniform float uFin;
varying vec2 vUv;
varying float vV;
varying float vT;
void main() {
  float vit = 1.4 + uDebit * 1.2;
  float f1 = vnoise(vec2(vUv.x * uLarg * 1.3, vV * 0.07 - uTime * vit));
  float f2 = vnoise(vec2(vUv.x * uLarg * 3.7 + 7.0, vV * 0.22 - uTime * vit * 1.7));
  // bords effilochés, plus larges à mesure que la nappe s'ouvre
  float bord = smoothstep(0.0, 0.1 + 0.1 * vT + f2 * 0.08, vUv.x) * smoothstep(1.0, 0.9 - 0.1 * vT - f2 * 0.08, vUv.x);
  float a = bord * (0.38 + 0.45 * f1 + 0.25 * f2) * (0.75 + 0.25 * min(uDebit, 1.5));
  a *= 1.0 - smoothstep(uFin, 1.0, vT + (f1 - 0.5) * 0.12);
  vec3 eau = vec3(0.68, 0.87, 0.93);
  vec3 blanc = vec3(0.97, 0.99, 1.0);
  vec3 col = mix(eau, blanc, clamp(vT * 1.3 + 0.15 + (f2 - 0.5) * 0.5, 0.0, 1.0));
  col *= mix(vec3(1.0), vec3(0.13, 0.2, 0.34), uNight); // la nuit, bleutée : elle ne luit pas
  outColor = vec4(sortieStyle(col), clamp(a, 0.0, 0.95));
  outNormal = vec4(0.0);
}
`;

// bouffées (brume, embruns) : billboards doux qui montent, gonflent et s'effacent en boucle
const BRUME_VERT = /* glsl */ `
${CURVE}
uniform float uTime;
uniform float uTaille;
uniform float uMonte;
attribute vec3 aOff;
attribute float aSeed;
varying vec2 vUv;
varying float vA;
varying float vSeed;
void main() {
  float ph = fract(uTime * 0.06 * (0.7 + aSeed * 0.6) + aSeed * 7.31);
  vec3 c = aOff + vec3(sin(aSeed * 40.0) * ph * uTaille * 0.5, ph * uTaille * uMonte, cos(aSeed * 23.0) * ph * uTaille * 0.5);
  vec4 wp = modelMatrix * vec4(c, 1.0);
  vec4 mv = viewMatrix * applyCurve(wp);
  float s = uTaille * (0.55 + 0.75 * ph) * (0.8 + 0.4 * fract(aSeed * 13.1));
  mv.xy += position.xy * s;
  vUv = position.xy + 0.5;
  vA = sin(ph * 3.14159);
  vSeed = aSeed;
  gl_Position = projectionMatrix * mv;
}
`;
const BRUME_FRAG = /* glsl */ `
${STYLE}
${NOISE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
uniform float uNight;
uniform float uOpac;
varying vec2 vUv;
varying float vA;
varying float vSeed;
void main() {
  vec2 q = vUv - 0.5;
  float n = vnoise(vUv * 3.0 + vSeed * 17.0);
  float a = smoothstep(1.0, 0.15, length(q) * 2.0 + (n - 0.5) * 0.5) * vA * uOpac;
  outColor = vec4(sortieStyle(vec3(0.96, 0.98, 1.0) * mix(vec3(1.0), vec3(0.16, 0.24, 0.4), uNight)), a);
  outNormal = vec4(0.0);
}
`;

function nappe(ch, c) {
  const prof = profilChute(ch.h, c.debit);
  const n = prof.length - 1;
  const COLS = 5;
  const dx = Math.cos(ch.dir);
  const dz = Math.sin(ch.dir);
  const pos = [];
  const uv = [];
  const av = [];
  const at = [];
  const idx = [];
  let long = 0;
  for (let i = 0; i <= n; i++) {
    const [avance, chute] = prof[i];
    if (i) long += Math.hypot(avance - prof[i - 1][0], chute - prof[i - 1][1]);
    const t = i / n;
    const w = c.largeur * (1 + 0.5 * t);
    for (let j = 0; j <= COLS; j++) {
      const u = j / COLS;
      const s = (u - 0.5) * w;
      const bombe = Math.sin(u * Math.PI) * 0.12 * c.largeur * (0.3 + t);
      const a = avance + 0.4 + bombe;
      pos.push(ch.x + dx * a - dz * s, ch.y - chute, ch.z + dz * a + dx * s);
      uv.push(u, t);
      av.push(long);
      at.push(t);
      if (i < n && j < COLS) {
        const k = i * (COLS + 1) + j;
        idx.push(k, k + COLS + 1, k + 1, k + 1, k + COLS + 1, k + COLS + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aV', new THREE.Float32BufferAttribute(av, 1));
  geo.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    name: 'cascade-ciel',
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, uDebit: { value: c.debit }, uLarg: { value: c.largeur }, uFin: { value: ch.touche ? 0.96 : c.bas === 'brume' ? 0.55 : 0.7 } },
    vertexShader: NAPPE_VERT,
    fragmentShader: NAPPE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'cascade-ciel';
  m.renderOrder = 2;
  const fin = prof[n];
  return { mesh: m, fin: { x: ch.x + dx * (fin[0] + 0.4), y: ch.y - fin[1], z: ch.z + dz * (fin[0] + 0.4) }, tris: idx.length / 3 };
}

function bouffees(centre, n, etendue, taille, monte, opac, graine) {
  const geo = new THREE.InstancedBufferGeometry();
  const plan = new THREE.PlaneGeometry(1, 1);
  geo.index = plan.index;
  geo.setAttribute('position', plan.attributes.position);
  const off = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  let s = (graine % 2147483646) + 1;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * etendue.r;
    off[i * 3] = centre.x + Math.cos(a) * r;
    off[i * 3 + 1] = centre.y + (rnd() - 0.5) * etendue.h;
    off[i * 3 + 2] = centre.z + Math.sin(a) * r;
    seed[i] = rnd();
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    name: 'brume-cascade',
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, uTaille: { value: taille }, uMonte: { value: monte }, uOpac: { value: opac } },
    vertexShader: BRUME_VERT,
    fragmentShader: BRUME_FRAG,
    transparent: true,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'brume-cascade';
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}

// ch : chuteDe (coordonnées locales à l'île, y absolu) ; c : cascade (données) ; graine : entier
export function buildCascade(ch, c, graine = 1) {
  const g = new THREE.Group();
  g.name = `cascade-${c.id}`;
  const N = nappe(ch, c);
  g.add(N.mesh);
  let tris = N.tris;
  const W = c.largeur;
  if (ch.touche && c.bas === 'ecume') {
    const f = buildFallFoam([{ x: N.fin.x, z: N.fin.z, dx: Math.cos(ch.dir), dz: Math.sin(ch.dir), w: W * 1.2, bottom: ch.sol }]);
    if (f) {
      f.renderOrder = 4;
      g.add(f);
      tris += 6;
    }
    g.add(bouffees({ x: N.fin.x, y: ch.sol + W * 0.4, z: N.fin.z }, 12, { r: W * 0.9, h: W * 0.4 }, W * 1.1 + 2, 0.9, 0.55 * Math.min(1.2, c.debit), graine));
    tris += 24;
  } else if (c.bas === 'brume' || (c.bas === 'ecume' && !ch.touche)) {
    // la nappe se défait : nuage de brume sur son dernier tiers
    const large = W * 1.6 + ch.h * 0.06;
    g.add(bouffees({ x: N.fin.x, y: N.fin.y + ch.h * 0.12, z: N.fin.z }, 18, { r: large * 0.7, h: ch.h * 0.25 + 4 }, large, 0.35, 0.6, graine));
    tris += 36;
  }
  g.userData.tris = tris;
  return g;
}

export function disposeCascade(g) {
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    o.material.dispose();
  });
}

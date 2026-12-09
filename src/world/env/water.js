import * as THREE from 'three';
import { U, nextId } from '../../core/globals.js';
import { NOISE, CURVE, TOON, MRT_OUT } from '../../render/shaders/chunks.js';
import { waterLevelAt } from '../navigation.js';

// Paramètres partagés entre l'océan dessiné et les objets qui flottent.
export const WATER_PHYSICS = Object.freeze({
  calmWaveAmplitude: 0.18,
  stormWaveAmplitude: 0.46,
  pondWaveAmplitude: 0.025,
  shoreFadeDepth: 2.5,
  rainRoughness: 0.34,
});

let seaAmplitude = WATER_PHYSICS.calmWaveAmplitude;
let ocean = null;

// Le shader d'eau et le gameplay partagent uTime, le vent et cette même
// fonction de vague. Les coordonnées fournies sont absolues (origine flottante).
export function waveHeightAt(
  x,
  z,
  depth = 16,
  time = U.uTime.value,
  windX = U.uWindDir.value.x,
  windZ = U.uWindDir.value.y,
  windStrength = U.uWindStrength.value,
  amplitude = seaAmplitude,
) {
  const dx = windX + 0.0001;
  const dz = windZ + 0.0001;
  const invLen = 1 / Math.hypot(dx, dz);
  const dirX = dx * invLen;
  const dirZ = dz * invLen;
  const along = x * dirX + z * dirZ;
  const across = x * -dirZ + z * dirX;
  const wave = Math.sin(along * 0.32 + time * (0.75 + windStrength * 0.35)) * 0.5
    + Math.sin(across * 0.41 - time * 0.65 + along * 0.13) * 0.4
    + Math.sin((along + across) * 0.9 + time * 1.9) * 0.15;
  const shore = THREE.MathUtils.clamp(depth / WATER_PHYSICS.shoreFadeDepth, 0, 1);
  const shoreFade = shore * shore * (3 - 2 * shore);
  return wave * amplitude * (0.25 + 0.75 * shoreFade) * (0.82 + windStrength * 0.28);
}

export function waterSurfaceAt(x, z, depth = 16) {
  // lacs et rivières des îles générées : eau calme à leur propre niveau
  const fresh = waterLevelAt(x, z);
  if (fresh > 0.01) return fresh + waveHeightAt(x, z, depth, U.uTime.value, U.uWindDir.value.x, U.uWindDir.value.y, U.uWindStrength.value, WATER_PHYSICS.pondWaveAmplitude);
  return waveHeightAt(x, z, depth);
}

// Pluie et vent renforcent progressivement la houle, avec une amplitude
// plafonnée pour garder un contrôle stable et une mer lisible.
export function setSeaConditions(windStrength = 1, rain = 0, storm = false) {
  const severity = Math.max(storm ? 1 : 0, THREE.MathUtils.clamp((windStrength - 1) / 0.8, 0, 1), THREE.MathUtils.clamp(rain, 0, 1) * WATER_PHYSICS.rainRoughness);
  seaAmplitude = THREE.MathUtils.lerp(WATER_PHYSICS.calmWaveAmplitude, WATER_PHYSICS.stormWaveAmplitude, severity);
  if (ocean) ocean.material.uniforms.uWaveAmp.value = seaAmplitude;
  return seaAmplitude;
}

// ---------------------------------------------------------------------------
// Shader d'eau : dégradé de profondeur, écume animée, reflets peints, vagues
// ---------------------------------------------------------------------------
// Relief sous l'eau : îles générées (fenêtre autour du joueur, recalculée par le Worker). Coordonnées locales.
const HEIGHT_FN = /* glsl */ `
uniform sampler2D uDepthTex;
uniform vec4 uDepthBounds;
float terrainH(vec2 p) {
  float h = -16.0;
  vec2 uv = (p - uDepthBounds.xy) / uDepthBounds.zw;
  if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) h = max(h, texture(uDepthTex, uv).r);
  return h;
}
`;

const waterVert = /* glsl */ `
${CURVE}
${HEIGHT_FN}
uniform float uTime;
uniform float uLevel;
uniform float uWaveAmp;
uniform vec2 uWindDir;
uniform float uWindStrength;
varying vec3 vWorldPos;
varying float vViewDist;
varying float vWave;
float waveH(vec2 p, float t) {
  vec2 d = normalize(uWindDir + vec2(0.0001));
  float along = dot(p, d);
  float across = dot(p, vec2(-d.y, d.x));
  return sin(along * 0.32 + t * (0.75 + uWindStrength * 0.35)) * 0.5
       + sin(across * 0.41 - t * 0.65 + along * 0.13) * 0.4
       + sin((along + across) * 0.9 + t * 1.9) * 0.15;
}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float depth = uLevel - terrainH(wp.xz);
  float amp = uWaveAmp * (0.25 + 0.75 * smoothstep(0.0, 2.5, depth)) * (0.82 + uWindStrength * 0.28);
  float w = waveH(wp.xz + uWorldOffset.xz, uTime);
  wp.y = uLevel + w * amp;
  vWave = w;
  vWorldPos = wp.xyz;
  vec4 mv = viewMatrix * applyCurve(wp);
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const waterFrag = /* glsl */ `
${NOISE}
${TOON}
${MRT_OUT}
${HEIGHT_FN}
uniform float uTime;
uniform float uLevel;
uniform vec2 uFlow;
uniform float uFoamAmt;
uniform vec3 uWaterShallow;
uniform vec3 uWaterDeep;
uniform vec3 uSandColor;
// uSkyHorizon et uSkyTop : déclarés par TOON
uniform vec3 uMoonDir;
uniform float uRain;
uniform vec3 uWorldOffset;
varying vec3 vWorldPos;
varying float vViewDist;
varying float vWave;

float ripples(vec2 p, float t) {
  // petits cercles de pluie
  vec2 cell = floor(p * 1.4);
  vec2 f = fract(p * 1.4) - 0.5;
  float h = hash12(cell);
  float ph = fract(t * 0.9 + h);
  vec2 o = vec2(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5;
  float d = length(f - o * 0.5);
  float ring = smoothstep(0.05, 0.0, abs(d - ph * 0.45)) * (1.0 - ph);
  return ring * step(0.35, h);
}

void main() {
  float t = uTime;
  float depth = uLevel - terrainH(vWorldPos.xz);
  // position absolue pour les motifs (continue quand l'origine se recentre)
  vec2 p = vWorldPos.xz + uWorldOffset.xz;
  vec2 fp = p - uFlow * t;

  // normale peinte : bruit lent + vagues
  float n1 = vnoise(fp * 0.7 + vec2(t * 0.05, t * 0.03));
  float n2 = vnoise(fp * 0.7 + vec2(5.2, 1.3) - vec2(t * 0.04, -t * 0.02));
  vec3 N = normalize(vec3((n1 - 0.5) * 0.5, 1.0, (n2 - 0.5) * 0.5));
  vec3 V = normalize(cameraPosition - vWorldPos);

  // couleur selon la profondeur, avec des bandes irrégulières comme au pinceau
  float dN = depth + (fbm(p * 0.22 + t * 0.015) - 0.5) * 0.8;
  vec3 col = mix(uWaterShallow, uWaterDeep, smoothstep(0.3, 4.5, dN));
  // bande turquoise intermédiaire
  col = mix(col, mix(uWaterShallow, vec3(0.6, 1.0, 0.92), 0.25), smoothstep(1.2, 0.5, abs(dN - 1.0)) * 0.25);
  // eau très peu profonde : le sable transparaît
  vec3 sandUnder = mix(uSandColor, uWaterShallow, 0.4);
  col = mix(sandUnder, col, smoothstep(0.0, 0.75, dN));

  // éclairage doux
  float ndl = dot(N, uSunDir) * 0.5 + 0.5;
  col *= mix(uShadowTint * 1.25, uSunColor, smoothstep(0.35, 0.6, ndl) * 0.6 + 0.4);

  // reflet du ciel (Fresnel) + touches de lumière peintes
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col = mix(col, mix(uSkyHorizon, uSkyTop, 0.25), fres * 0.5);
  vec3 R = reflect(-V, N);
  float dabs = smoothstep(0.55, 0.7, vnoise(fp * vec2(1.1, 4.0) + vec2(t * 0.35, 0.0)));
  float glint = pow(max(dot(R, uSunDir), 0.0), 24.0) * dabs;
  col += uSunColor * glint * 0.75 * (1.0 - uNight);
  float moonGlint = pow(max(dot(R, uMoonDir), 0.0), 30.0) * dabs;
  col += vec3(0.75, 0.85, 1.0) * moonGlint * 0.5 * uNight;

  // crêtes des vagues au large : petits traits blancs
  float crest = smoothstep(0.8, 0.86, vnoise(p * vec2(0.45, 1.5) + vec2(t * 0.22, -t * 0.08)));
  crest *= smoothstep(2.5, 6.0, depth) * smoothstep(0.1, 0.5, vWave);
  vec3 foamCol = mix(vec3(1.0, 0.99, 0.95), uSunColor, 0.25) * mix(1.0, 0.7, uNight);
  col = mix(col, foamCol, crest * 0.45);

  // écume du rivage : liseré + bandes qui avancent vers la plage
  float wob = (vnoise(p * 1.6 + t * 0.25) - 0.5) * 0.22;
  float edge = smoothstep(0.3, 0.06, depth + wob);
  float bands = sin(depth * 6.5 - t * 1.5 + vnoise(p * 0.7) * 3.0);
  float bandFoam = smoothstep(0.72, 0.9, bands) * smoothstep(1.5, 0.35, depth)
                 * smoothstep(0.3, 0.5, vnoise(p * 2.0 + vec2(t * 0.3, 0.0)));
  float foam = max(edge, bandFoam) * uFoamAmt;
  col = mix(col, foamCol, foam * 0.92);

  // pluie
  if (uRain > 0.01) {
    col = mix(col, foamCol, ripples(p, t) * uRain * 0.5);
  }

  col = applyFog(col, vViewDist, vWorldPos);
  writeGBuffer(col, vec3(0.0, 1.0, 0.0), 0.0, 0.0);
}
`;

export function waterMaterial({ level = 0, waveAmp = 0.1, flow = [0, 0], foam = 1 } = {}) {
  return new THREE.ShaderMaterial({
    name: 'water',
    glslVersion: THREE.GLSL3,
    uniforms: {
      ...U,
      uLevel: { value: level },
      uWaveAmp: { value: waveAmp },
      uFlow: { value: new THREE.Vector2(flow[0], flow[1]) },
      uFoamAmt: { value: foam },
    },
    vertexShader: waterVert,
    fragmentShader: waterFrag,
  });
}

// Océan : disque radial qui suit le joueur, dense au centre, lâche vers l'horizon
export function buildOcean() {
  const radii = [];
  for (let r = 0; r <= 44; r += 0.9) radii.push(r);
  let r = 44;
  while (r < 4500) {
    r *= 1.075;
    radii.push(r);
  }
  const seg = 192;
  const verts = [];
  const idx = [];
  verts.push(0, 0, 0);
  for (let i = 1; i < radii.length; i++) {
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      verts.push(Math.cos(a) * radii[i], 0, Math.sin(a) * radii[i]);
    }
  }
  for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s);
  for (let i = 1; i < radii.length - 1; i++) {
    const a0 = 1 + (i - 1) * seg;
    const a1 = 1 + i * seg;
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      idx.push(a0 + s, a0 + s1, a1 + s);
      idx.push(a0 + s1, a1 + s1, a1 + s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(verts.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, waterMaterial({ waveAmp: seaAmplitude }));
  mesh.name = 'ocean';
  mesh.frustumCulled = false;
  ocean = mesh;
  return mesh;
}

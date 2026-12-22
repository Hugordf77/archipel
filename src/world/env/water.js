import * as THREE from 'three';
import { U, nextId } from '../../core/globals.js';
import { AURORE_LIRE } from './nuitCeleste.js';
import { NOISE, CURVE, TOON, MRT_OUT } from '../../render/shaders/chunks.js';
import { waterLevelAt } from '../navigation.js';
import { VUE } from './portee.js';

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
${AURORE_LIRE}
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
  // au large (passé 350 à 650 m), rides, traits blancs et éclats font moins d'un pixel : leur moyenne suffit. La mer
  // lointaine ne coûte presque rien et ne grésille plus (17/12/2026, vue étendue)
  float finE = 1.0 - smoothstep(350.0, 650.0, vViewDist);
  vec3 N = vec3(0.0, 1.0, 0.0);
  if (finE > 0.0) {
    float n1 = vnoise(fp * 0.7 + vec2(t * 0.05, t * 0.03));
    float n2 = vnoise(fp * 0.7 + vec2(5.2, 1.3) - vec2(t * 0.04, -t * 0.02));
    N = normalize(vec3((n1 - 0.5) * 0.5 * finE, 1.0, (n2 - 0.5) * 0.5 * finE));
  }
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
  float dabs = finE > 0.0 ? mix(0.3, smoothstep(0.55, 0.7, vnoise(fp * vec2(1.1, 4.0) + vec2(t * 0.35, 0.0))), finE) : 0.3;
  float glint = pow(max(dot(R, uSunDir), 0.0), 24.0) * dabs;
  col += uSunColor * glint * 0.75 * (1.0 - uNight);
  float moonGlint = pow(max(dot(R, uMoonDir), 0.0), 30.0) * dabs;
  col += vec3(0.75, 0.85, 1.0) * moonGlint * 0.5 * uNight;

  // crêtes des vagues au large : petits traits blancs
  float crest = finE > 0.0 ? mix(0.06, smoothstep(0.8, 0.86, vnoise(p * vec2(0.45, 1.5) + vec2(t * 0.22, -t * 0.08))), finE) : 0.06;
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
  // éclats du soleil sur l'eau (réaliste, HDR : le halo les fait briller) : des facettes tirées au sort, qui
  // s'allument un instant quand leur pente renvoie le soleil vers l'œil ; seulement dans le chemin de lumière
  // CHEMIN DE LUNE (17/12/2026, demande de l'utilisateur : « les reflets de la lune plus explicites le soir ») : une
  // colonne de lumière de l'œil à l'horizon, sous la lune ; étroite au loin, elle s'élargit et se brise vers l'œil
  float luneVue = smoothstep(0.25, 0.75, uNight) * (1.0 - uRain);
  float lune = 0.0;
  if (luneVue > 0.0) {
    vec2 vers = -normalize(V.xz + 1e-5);
    vec2 axeL = normalize(uMoonDir.xz);
    float ecart = atan(vers.x * axeL.y - vers.y * axeL.x, dot(vers, axeL));
    float rideL = finE > 0.0 ? (vnoise(fp * vec2(0.5, 1.5) + vec2(t * 0.25, t * 0.18)) - 0.5) * finE : 0.0;
    float large = 0.05 + 0.13 * clamp(V.y * 1.6, 0.0, 1.0);
    ecart += rideL * large * 2.2;
    lune = exp(-ecart * ecart / (large * large)) + 0.22 * exp(-ecart * ecart / (large * large * 9.0));
    // regard qui plonge : l'eau ne renvoie plus la lune, trop basse
    lune *= smoothstep(0.85, 0.12, V.y) * luneVue;
    // vaguelettes : lames claires couchées en travers du regard, serrées au loin
    float lames = 0.5;
    if (finE > 0.0) {
      vec2 qL = vec2(dot(fp, vec2(-axeL.y, axeL.x)) * 0.55, dot(fp, axeL) * 1.9);
      lames = mix(0.5, smoothstep(0.42, 0.72, vnoise(qL + vec2(t * 0.2, -t * 0.55)) * 0.6 + vnoise(qL * 2.3 + vec2(-t * 0.3, t * 0.8)) * 0.4), finE);
    }
    vec3 argent = vec3(0.66, 0.8, 1.0) * lune * (0.1 + 0.75 * lames) * (1.0 - foam * 0.6);
    outColor.rgb += uStyle > 0.5 ? argent * 0.85 : argent * 0.5;
  }
  // facettes qui scintillent : soleil le jour ; la nuit, la lune, et quelques étoiles qui se mirent
  float chemin = uStyle > 0.5 ? pow(max(dot(R, uSunDir), 0.0), 10.0) * (1.0 - uNight) * (1.0 - uRain) + min(lune, 1.0) * 0.8 + 0.04 * luneVue : 0.0;
  // aurore boréale dans l'eau : le ciel renvoyé par des pentes douces, étiré vers l'œil par les vagues
  if (uAurore > 0.004) {
    float ride = finE > 0.0 ? (vnoise(fp * vec2(0.9, 2.6) + vec2(t * 0.3, -t * 0.2)) - 0.5) * finE : 0.0;
    vec3 Rm = normalize(vec3(R.x + ride * 0.16, max(R.y, 0.0) + 0.1 + ride * 0.22, R.z));
    vec3 aur = lireAurore(Rm) * 1.5;
    float miroir = 0.24 + 1.0 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
    aur *= uAurore * miroir * (1.0 - foam * 0.7) * (1.0 + ride * 0.9) * exp(-vViewDist / 2600.0);
    outColor.rgb += uStyle > 0.5 ? aur : sqrt(aur) * 0.4;
  }
  if (chemin > 0.01) {
    // facettes plus grandes au loin : jamais plus petites que le pixel
    float pas = exp2(floor(log2(max(vViewDist, 10.0) / 10.0))) * 0.3;
    vec2 q = fp / pas;
    vec2 c = floor(q);
    float h = hash12(c);
    float vie = fract(h * 13.7 + t * (0.35 + 0.5 * fract(h * 7.1)));
    vec2 o = fract(q) - 0.5 - (vec2(fract(h * 31.3), fract(h * 57.1)) - 0.5) * 0.5;
    float point = smoothstep(0.24, 0.05, length(o)) * smoothstep(0.0, 0.25, vie) * smoothstep(0.5, 0.25, vie);
    float allume = step(1.0 - 0.5 * chemin, fract(h * 91.7));
    outColor.rgb += mix(versLin(uSunColor) * 7.0, vec3(0.75, 0.88, 1.15) * mix(1.5, 4.5, min(lune, 1.0)), uNight) * point * allume * (1.0 - foam) * exp(-vViewDist / 900.0);
  }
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
  while (r < VUE.mer) {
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

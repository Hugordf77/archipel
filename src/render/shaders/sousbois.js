// Matériau des pièces du sous-bois (public/modeles/sousbois.glb, world/sapins/SousBois.js) : une seule image de couleur et de
// découpe, une de relief (pente, ombre des creux). aTeinte : teinte (0,5 : la photo telle quelle) et souplesse, qui dit aussi
// ce qui est feuillage : il plie au vent, se couche sous les pas et laisse passer la lumière.
import * as THREE from 'three';
import { U, nextId } from '../../core/globals.js';
import { NOISE, CURVE, WIND, SHADOW, TOON, MRT_OUT } from './chunks.js';

const vert = /* glsl */ `
${CURVE}
${WIND}
attribute vec4 aTeinte;
uniform vec3 uPlayerPos;
uniform vec4 uPushers[8];
uniform float uFin;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec4 vTeinte;
varying float vViewDist;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec3 pied = m[3].xyz;
  // en bout de portée, la pièce rentre dans le sol au lieu de disparaître
  float fondu = 1.0 - smoothstep(0.8 * uFin, uFin, distance(pied.xz, uPlayerPos.xz));
  vec4 wp = m * vec4(position * vec3(1.0, fondu, 1.0), 1.0);
  wp.y -= (1.0 - fondu) * 0.03;
  float s = aTeinte.a;
  if (s > 0.0) {
    float haut = length(wp.xyz - pied);
    vec2 pousse = vec2(0.0);
    float couche = 0.0;
    for (int k = 0; k < 8; k++) {
      vec4 P = uPushers[k];
      if (P.z <= 0.0) continue;
      vec2 d = mix(pied.xz, wp.xz, 0.5) - P.xy;
      float f = smoothstep(P.z + 0.35, 0.1, length(d)) * P.w;
      pousse += normalize(d + 0.0001) * f;
      couche = max(couche, f);
    }
    wp.xz += pousse * s * haut * 0.55;
    wp.y -= couche * s * haut * 0.45;
    wp.xyz += windOffset(wp.xyz, 0.05 * s * s, pied.x * 0.7 + pied.z * 0.3 + position.x * 3.0);
  }
  vNormalW = normalize(mat3(m) * normal);
  vTeinte = vec4(aTeinte.rgb * instanceColor, s);
  vUv = uv;
  vWorldPos = wp.xyz;
  vec4 mv = viewMatrix * applyCurve(wp);
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const frag = /* glsl */ `
${NOISE}
${SHADOW}
${TOON}
${MRT_OUT}
uniform sampler2D uCouleur;
uniform sampler2D uReliefTex;
uniform float uId;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying vec4 vTeinte;
varying float vViewDist;
void main() {
  vec4 t = texture(uCouleur, vUv);
  vec2 px = vUv * vec2(textureSize(uCouleur, 0));
  float niv = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
  if (t.a * (1.0 + niv * 0.25) < 0.5) discard;
  vec3 r = texture(uReliefTex, vUv).rgb;
  vec3 N = normalize(vNormalW);
  // repère de l'image, tiré des dérivées : la pente cuite s'ajoute à la normale du maillage
  vec3 px3 = dFdx(vWorldPos);
  vec3 py3 = dFdy(vWorldPos);
  vec2 ux = dFdx(vUv);
  vec2 uy = dFdy(vUv);
  float det = ux.x * uy.y - uy.x * ux.y;
  vec3 T = (px3 * uy.y - py3 * ux.y) * sign(det);
  vec3 B = (py3 * ux.x - px3 * uy.x) * sign(det);
  float l = max(max(dot(T, T), dot(B, B)), 1e-20);
  vec2 g = (r.rg * 2.0 - 1.0) * (1.0 - smoothstep(10.0, 30.0, vViewDist));
  float souple = smoothstep(0.0, 0.1, vTeinte.a);
  N = normalize(N + (T * g.x + B * g.y) / sqrt(l) * mix(0.9, 0.55, souple));
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 albedo = vTeinte.rgb * 2.0 * pow(t.rgb, vec3(0.88)) * mix(0.42, 1.0, r.b);
  float sh = sampleShadow(vWorldPos + vec3(0.0, 0.05, 0.0), vec3(0.0, 1.0, 0.0));
  sh = max(sh, 0.15); // comme la litière
  matRough = mix(0.86, 0.68, souple);
  matSpec = mix(0.35, 0.4, souple);
  matNeige = 0.0; // sous les branches
  gHaut = vWorldPos.y - uSolRef;
  gEclat = 0.4;
  vec3 col = toonShade(albedo, N, V, sh, 0.2);
  // feuillage à contre-jour
  if (souple > 0.0) {
    float sss = pow(max(dot(V, normalize(-uSunDir + N * 0.3)), 0.0), 2.4) * mix(0.15, 1.0, sh) * (1.0 - uNight) * souple;
    if (gLineaire > 0.5) col += versLin(albedo) * versLin(uSunColor) * uSunI * sss * 0.4;
    else col += albedo * uSunColor * sss * 0.4;
  }
  col += lanternLight(albedo, vWorldPos, N);
  col += eclairRouge(albedo, vWorldPos, N);
  col = applyFog(col, vViewDist, vWorldPos);
  writeGBuffer(col, N, uId, 0.0);
}
`;

const AUCUN = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) };

// une matière par portée (fin, m) ; mêmes images et même programme
export function sousboisMaterial({ couleur, relief, fin, pousseurs = AUCUN, id = nextId() }) {
  return new THREE.ShaderMaterial({
    name: 'sousbois',
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, uCouleur: { value: couleur }, uReliefTex: { value: relief }, uFin: { value: fin }, uId: { value: id }, uPushers: pousseurs },
    vertexShader: vert,
    fragmentShader: frag,
    side: THREE.DoubleSide,
  });
}

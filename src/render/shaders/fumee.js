// Bouffées peintes en panneaux tournés vers la caméra, au bord irrégulier (poussière des pas et des
// atterrissages : entities/character/Character.js) ; aFade et aSeed par instance
import { NOISE, CURVE, STYLE } from './chunks.js';

export const SMOKE_VERT = /* glsl */ `
${CURVE}
attribute float aFade;
attribute float aSeed;
varying vec2 vUv;
varying float vFade;
varying float vSeed;
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float sc = length(instanceMatrix[0].xyz);
  vec4 mv = viewMatrix * applyCurve(wp);
  mv.xy += position.xy * sc;
  vUv = position.xy + 0.5;
  vFade = aFade;
  vSeed = aSeed;
  gl_Position = projectionMatrix * mv;
}
`;
export const SMOKE_FRAG = /* glsl */ `
${NOISE}
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uTime;
varying vec2 vUv;
varying float vFade;
varying float vSeed;
void main() {
  // bouffée ronde au bord irrégulier, comme une touche de gouache diluée
  float n = vnoise(vUv * 3.5 + vSeed) * 0.6 + vnoise(vUv * 7.0 - vSeed) * 0.4;
  float d = length(vUv - 0.5) * 2.0 + (n - 0.5) * 0.45;
  float a = smoothstep(1.0, 0.6, d);
  vec3 col = mix(uCloudShade, uCloudLit, smoothstep(0.15, 0.85, vUv.y + (n - 0.5) * 0.3));
  // rendu réaliste : couleur passée en HDR (STYLE, chunks.js)
  outColor = vec4(sortieStyle(col), a * vFade * 0.75);
  outNormal = vec4(0.0);
}
`;

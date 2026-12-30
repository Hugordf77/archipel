// FLOU DU LOINTAIN (17/12/2026, vue étendue) : le décor s'adoucit avec la distance, comme dans l'air ou dans un
// objectif, et le premier plan reste net. Deux images réduites de la scène, presque gratuites :
//   FLOU_PRE_FRAG   demi-résolution : seuls les pixels lointains et le ciel y entrent, pesés par leur distance (pas
//                   le premier plan) ; couleur prémultipliée par ce poids, rangé dans l'alpha ;
//   FLOU_BAS_FRAG   quart de résolution : tente de neuf lectures sur la première ;
//   FLOU_LIRE       composition : net → demi → quart selon la distance. Divisée par son poids, la couleur floue ne
//                   contient que du lointain : aucun halo autour du joueur ou d'un arbre proche. Le ciel reste net
//                   (étoiles, nuages), sauf au bord d'une crête lointaine, qui fond dans l'air.
// La profondeur est lue par zVue (shaders/contact.js : tDepth, uPlans).

// part de flou à la distance z (m) ; le ciel (au bout du plan lointain) n'en a pas
const PART = /* glsl */ `
uniform vec2 uFlouPlage; // début, plein effet (m)
bool estCiel(float z) { return z > uPlans.y * 0.985; }
float partFlou(float z) {
  if (estCiel(z)) return 0.0;
  float t = clamp((z - uFlouPlage.x) / (uFlouPlage.y - uFlouPlage.x), 0.0, 1.0);
  return sqrt(t);
}
`;

export const FLOU_PRE_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform sampler2D tDepth;
uniform vec2 uPlans; // near, far
uniform vec2 uTexel; // texel de la scène
varying vec2 vUv;
float zVue(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return uPlans.x * uPlans.y / (uPlans.y - d * (uPlans.y - uPlans.x));
}
${PART}
vec4 lire(vec2 o) {
  vec2 uv = vUv + o * uTexel;
  float z = zVue(uv);
  float w = estCiel(z) ? 1.0 : smoothstep(0.0, 0.12, partFlou(z));
  // un éclat isolé ne doit pas baver
  return vec4(min(texture2D(tSrc, uv).rgb, vec3(6.0)) * w, w);
}
void main() {
  gl_FragColor = (lire(vec2(-1.0, -1.0)) + lire(vec2(1.0, -1.0)) + lire(vec2(-1.0, 1.0)) + lire(vec2(1.0, 1.0))) * 0.25;
}
`;

export const FLOU_BAS_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel; // texel de la source
varying vec2 vUv;
void main() {
  vec2 a = uTexel * 1.6;
  vec4 c = texture2D(tSrc, vUv) * 4.0;
  c += (texture2D(tSrc, vUv + vec2(a.x, 0.0)) + texture2D(tSrc, vUv - vec2(a.x, 0.0)) + texture2D(tSrc, vUv + vec2(0.0, a.y)) + texture2D(tSrc, vUv - vec2(0.0, a.y))) * 2.0;
  c += texture2D(tSrc, vUv + a) + texture2D(tSrc, vUv - a) + texture2D(tSrc, vUv + vec2(a.x, -a.y)) + texture2D(tSrc, vUv + vec2(-a.x, a.y));
  gl_FragColor = c / 16.0;
}
`;

// à inclure après OCCLUSION_LIRE (zVue, tDepth, uPlans)
export const FLOU_LIRE = /* glsl */ `
${PART}
uniform sampler2D tFlou1;
uniform sampler2D tFlou2;
uniform float uFlou; // force (0 : coupé)
uniform vec4 uNet; // repère gardé net (château du Sommet) : centre dans le repère de la caméra, rayon (m)
uniform vec4 uNet2; // second repère (capitale céleste)
uniform vec4 uNord; // large du nord-est, où il n'y a que l'archipel céleste : m au-delà de sa limite (repère de la caméra)
uniform vec2 uVueTan; // demi-ouverture de la caméra (tangentes)
uniform vec2 uFlouTexel; // texel de la demi-résolution
// flou à un point de l'image : nul autour du repère, bord fondu
float partVue(vec2 uv, float z) {
  float p = partFlou(z);
  if (p <= 0.0) return p;
  vec3 v = vec3((uv * 2.0 - 1.0) * uVueTan * z, -z);
  if (uNet2.w > 0.0) p *= smoothstep(0.6, 1.0, distance(v, uNet2.xyz) / uNet2.w);
  p *= 1.0 - smoothstep(0.0, 200.0, dot(v, uNord.xyz) + uNord.w);
  if (uNet.w <= 0.0) return p;
  return p * smoothstep(0.6, 1.0, distance(v, uNet.xyz) / uNet.w);
}
float partVue(vec2 uv) { return partVue(uv, zVue(uv)); }
vec3 flouLointain(vec3 col, vec2 uv) {
  float z = zVue(uv);
  float p = partVue(uv, z) * uFlou;
  if (estCiel(z)) {
    // flou du relief voisin : nul en plein ciel et au bord d'un objet proche
    vec2 o = uFlouTexel * 2.5;
    p = partVue(uv - vec2(0.0, o.y)) + partVue(uv - vec2(0.0, o.y * 2.0));
    p += partVue(uv - vec2(o.x, o.y * 0.5)) + partVue(uv + vec2(o.x, -o.y * 0.5));
    p *= 0.35 * uFlou;
  }
  if (p <= 0.0) return col;
  vec4 b = texture2D(tFlou2, uv);
  vec4 a = texture2D(tFlou1, uv);
  vec3 ca = a.a > 0.02 ? a.rgb / a.a : col;
  vec3 cb = b.a > 0.02 ? b.rgb / b.a : ca;
  return p < 0.5 ? mix(col, ca, p * 2.0) : mix(ca, cb, min(p * 2.0 - 1.0, 1.0));
}
`;

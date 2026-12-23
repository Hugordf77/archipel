// Rendu réaliste, étape 2 (06/12/2026) : occlusion ambiante d'écran, lissage des bords, mise à l'échelle nette.
//
//   OCCLUSION_FRAG       ombres de contact, à la demi-résolution, d'après la profondeur et les normales du
//                        G-buffer : sous les balcons et les avant-toits, derrière les poutres, au pied des murs
//                        et des personnages. N_OCC lectures en spirale dans un rayon uRayon (m), tournées d'un
//                        pixel à l'autre ; sortie : r = lumière ambiante reçue (0 à 1), g = profondeur (m).
//   OCCLUSION_FLOU_FRAG  flou séparable qui s'arrête aux changements de profondeur (retire le grain).
//   OCCLUSION_LIRE       lecture à pleine résolution (composition) : les quatre texels voisins, pesés par leur
//                        profondeur ; l'ombre d'un objet ne déborde pas sur ce qui est loin derrière.
//   LISSAGE_FRAG         anticrénelage (FXAA) sur l'image finale encodée en sRGB.
//   NETTETE_FRAG         de la résolution de rendu à celle de l'écran : bicubique (Catmull-Rom, cinq lectures),
//                        puis accentuation bornée par les voisins (pas de liseré).
//
// L'occlusion n'assombrit que la lumière ambiante : eclaire (chunks.js) range la part ambiante de chaque pixel
// dans l'alpha du tampon couleur (1 - part) ; une face en plein soleil garde sa lumière.

// au-delà (m) : plus d'occlusion, fondu sur le dernier tiers
export const OCCLUSION_LOIN = 110;

export const PROFONDEUR = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uPlans; // near, far
float zVue(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return uPlans.x * uPlans.y / (uPlans.y - d * (uPlans.y - uPlans.x));
}
`;

export const OCCLUSION_FRAG = /* glsl */ `
${PROFONDEUR}
uniform sampler2D tNormal;
uniform vec2 uTan;    // tangentes des demi-angles de vue
uniform float uRayon; // rayon (m)
uniform float uForce;
varying vec2 vUv;
vec3 posVue(vec2 uv) {
  float z = zVue(uv);
  return vec3((uv * 2.0 - 1.0) * uTan * z, -z);
}
void main() {
  vec3 P = posVue(vUv);
  float z = -P.z;
  if (z > ${OCCLUSION_LOIN.toFixed(1)}) {
    gl_FragColor = vec4(1.0, z, 0.0, 1.0);
    return;
  }
  vec3 N;
  N.xy = texture2D(tNormal, vUv).xy * 2.0 - 1.0;
  N.z = sqrt(max(0.0, 1.0 - dot(N.xy, N.xy)));
  // rotation propre au pixel (bruit à gradient entrelacé)
  float a0 = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // rayon à l'écran : borné de près (lectures trop écartées) ; en dessous d'un texel, plus rien à lire
  vec2 ru = min(vec2(uRayon) / (2.0 * uTan * z), vec2(0.09 * uTan.y / uTan.x, 0.09));
  float r2 = uRayon * uRayon;
  float biais = 0.012 + z * 0.0012;
  float occ = 0.0;
  for (int i = 0; i < N_OCC; i++) {
    float k = (float(i) + 0.5) / float(N_OCC);
    float a = a0 + float(i) * 2.3999632;
    // plus de lectures près du point : l'ombre de contact avant la grande
    vec2 uv = vUv + vec2(cos(a), sin(a)) * ru * k * sqrt(k);
    vec3 v = posVue(clamp(uv, 0.001, 0.999)) - P;
    float vv = dot(v, v);
    float f = max(0.0, 1.0 - vv / r2);
    occ += f * max(0.0, dot(v, N) - biais) / sqrt(vv + 1e-4);
  }
  float ao = max(0.0, 1.0 - occ * uForce / float(N_OCC));
  ao = mix(ao, 1.0, smoothstep(${(OCCLUSION_LOIN * 0.65).toFixed(1)}, ${OCCLUSION_LOIN.toFixed(1)}, z));
  gl_FragColor = vec4(ao, z, 0.0, 1.0);
}
`;

export const OCCLUSION_FLOU_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb; // r : à lisser, g : profondeur, b : à lisser aussi (brume du bois, 0 ailleurs)
  vec2 s = c.rb * 0.28;
  float p = 0.28;
  // tolérance large : sur un sol vu en biais, la profondeur change d'un texel à l'autre (joints en pointillés)
  float tol = 1.0 / (0.06 + c.g * 0.028);
  for (int i = 1; i <= 3; i++) {
    float w0 = i == 1 ? 0.22 : i == 2 ? 0.11 : 0.05;
    for (int k = -1; k <= 1; k += 2) {
      vec3 q = texture2D(tSrc, vUv + uDir * float(i * k)).rgb;
      float w = w0 * max(0.0, 1.0 - abs(q.g - c.g) * tol);
      s += q.rb * w;
      p += w;
    }
  }
  gl_FragColor = vec4(s.x / p, c.g, s.y / p, 1.0);
}
`;

export const OCCLUSION_LIRE = /* glsl */ `
${PROFONDEUR}
uniform sampler2D tOcclusion;
uniform vec2 uOccTexel;
uniform float uOcclusion;
float lireOcclusion(vec2 uv) {
  float z = zVue(uv);
  if (z > ${OCCLUSION_LOIN.toFixed(1)}) return 1.0;
  vec2 p = uv / uOccTexel - 0.5;
  vec2 b = floor(p);
  vec2 f = p - b;
  float tol = 1.0 / (0.05 + z * 0.02);
  float s = 0.0;
  float w = 0.0;
  for (int j = 0; j < 2; j++) {
    for (int i = 0; i < 2; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 q = texture2D(tOcclusion, (b + o + 0.5) * uOccTexel).rg;
      vec2 m = mix(1.0 - f, f, o);
      // à profondeur voisine, vrai bilinéaire ; un objet devant un fond lointain ne compte presque plus
      float d = (q.g - z) * tol;
      float k = (m.x * m.y + 0.001) / (0.05 + d * d);
      s += q.r * k;
      w += k;
    }
  }
  return s / w;
}
`;

export const LISSAGE_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float L(vec2 o) { return luma(texture2D(tSrc, vUv + o * uTexel).rgb); }
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb;
  float m = luma(c);
  float n = L(vec2(0.0, 1.0));
  float s = L(vec2(0.0, -1.0));
  float e = L(vec2(1.0, 0.0));
  float w = L(vec2(-1.0, 0.0));
  float mx = max(m, max(max(n, s), max(e, w)));
  float mn = min(m, min(min(n, s), min(e, w)));
  float ecart = mx - mn;
  if (ecart < max(0.04, mx * 0.11)) {
    gl_FragColor = vec4(c, 1.0);
    return;
  }
  float ne = L(vec2(1.0, 1.0));
  float nw = L(vec2(-1.0, 1.0));
  float se = L(vec2(1.0, -1.0));
  float sw = L(vec2(-1.0, -1.0));
  // bord horizontal ou vertical
  float h = abs(nw + sw - 2.0 * w) + 2.0 * abs(n + s - 2.0 * m) + abs(ne + se - 2.0 * e);
  float v = abs(nw + ne - 2.0 * n) + 2.0 * abs(w + e - 2.0 * m) + abs(sw + se - 2.0 * s);
  bool horiz = h >= v;
  float l1 = horiz ? s : w;
  float l2 = horiz ? n : e;
  float g1 = abs(l1 - m);
  float g2 = abs(l2 - m);
  float pas = horiz ? uTexel.y : uTexel.x;
  float g = 0.25 * max(g1, g2);
  float bord;
  if (g1 >= g2) {
    pas = -pas;
    bord = 0.5 * (l1 + m);
  } else bord = 0.5 * (l2 + m);
  vec2 uv0 = vUv + (horiz ? vec2(0.0, pas * 0.5) : vec2(pas * 0.5, 0.0));
  vec2 d = horiz ? vec2(uTexel.x, 0.0) : vec2(0.0, uTexel.y);
  // bouts du bord, cherchés des deux côtés
  vec2 a = uv0;
  vec2 b = uv0;
  float ea = 0.0;
  float eb = 0.0;
  bool fa = false;
  bool fb = false;
  for (int i = 0; i < 9; i++) {
    float q = i < 4 ? 1.0 : i < 7 ? 2.0 : 4.0;
    if (!fa) {
      a -= d * q;
      ea = luma(texture2D(tSrc, a).rgb) - bord;
      fa = abs(ea) >= g;
    }
    if (!fb) {
      b += d * q;
      eb = luma(texture2D(tSrc, b).rgb) - bord;
      fb = abs(eb) >= g;
    }
    if (fa && fb) break;
  }
  float da = horiz ? vUv.x - a.x : vUv.y - a.y;
  float db = horiz ? b.x - vUv.x : b.y - vUv.y;
  float dm = min(da, db);
  bool bon = ((da < db ? ea : eb) < 0.0) != (m - bord < 0.0);
  float k = bon ? 0.5 - dm / (da + db) : 0.0;
  // détail plus fin que le pixel (poutres et tuiles au loin)
  float moy = (2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0;
  float fin = smoothstep(0.0, 1.0, clamp(abs(moy - m) / ecart, 0.0, 1.0));
  k = max(k, fin * fin * 0.6);
  vec2 uv = vUv + (horiz ? vec2(0.0, k * pas) : vec2(k * pas, 0.0));
  gl_FragColor = vec4(texture2D(tSrc, uv).rgb, 1.0);
}
`;

export const NETTETE_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel; // texel de l'image source
uniform float uZoom; // 1 : source plus petite que l'écran (bicubique)
uniform float uAccent;
varying vec2 vUv;
vec3 T(vec2 uv) { return texture2D(tSrc, uv).rgb; }
void main() {
  vec3 n = T(vUv + vec2(0.0, uTexel.y));
  vec3 s = T(vUv - vec2(0.0, uTexel.y));
  vec3 e = T(vUv + vec2(uTexel.x, 0.0));
  vec3 w = T(vUv - vec2(uTexel.x, 0.0));
  vec3 c;
  if (uZoom > 0.5) {
    vec2 p = vUv / uTexel;
    vec2 p1 = floor(p - 0.5) + 0.5;
    vec2 f = p - p1;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
    vec2 w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2;
    vec2 t0 = (p1 - 1.0) * uTexel;
    vec2 t3 = (p1 + 2.0) * uTexel;
    vec2 t12 = (p1 + w2 / w12) * uTexel;
    float a = w12.x * w0.y;
    float b = w0.x * w12.y;
    float m = w12.x * w12.y;
    float d = w3.x * w12.y;
    float g = w12.x * w3.y;
    c = (T(vec2(t12.x, t0.y)) * a + T(vec2(t0.x, t12.y)) * b + T(t12) * m + T(vec2(t3.x, t12.y)) * d + T(vec2(t12.x, t3.y)) * g) / (a + b + m + d + g);
  } else c = T(vUv);
  vec3 mn = min(c, min(min(n, s), min(e, w)));
  vec3 mx = max(c, max(max(n, s), max(e, w)));
  // accentuation plus faible sur les contrastes déjà forts (bords), bornée par les voisins
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-3), 0.0, 1.0));
  vec3 r = c + (c - (n + s + e + w) * 0.25) * uAccent * amp;
  gl_FragColor = vec4(clamp(r, mn - 0.02, mx + 0.02), 1.0);
}
`;

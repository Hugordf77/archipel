// Shaders de post-process « peinture » :
//   1. tenseur de structure (orientation locale des contours de couleur)
//   2. flou gaussien séparable du tenseur
//   3. Kuwahara anisotrope (8 secteurs, poids polynomiaux — Kyprianidis 2011)
//      ou Kuwahara classique 4 quadrants (qualité basse)
//   4. composition : contours encrés (profondeur + normales + id), tremblement,
//      grain de papier, granulation des pigments, étalonnage doux

import { NOISE } from './chunks.js';
import { OCCLUSION_LIRE } from './contact.js';
import { FLOU_LIRE } from './flouLointain.js';
import { LUMIERE_LIRE } from './lumiere.js';

export const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const TENSOR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel; // texel de la résolution « peinture »
varying vec2 vUv;
vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
void main() {
  vec3 gx = (
    -1.0 * s(vec2(-1, -1)) - 2.0 * s(vec2(-1, 0)) - 1.0 * s(vec2(-1, 1)) +
     1.0 * s(vec2( 1, -1)) + 2.0 * s(vec2( 1, 0)) + 1.0 * s(vec2( 1, 1))
  ) / 4.0;
  vec3 gy = (
    -1.0 * s(vec2(-1, -1)) - 2.0 * s(vec2(0, -1)) - 1.0 * s(vec2(1, -1)) +
     1.0 * s(vec2(-1,  1)) + 2.0 * s(vec2(0,  1)) + 1.0 * s(vec2(1,  1))
  ) / 4.0;
  gl_FragColor = vec4(dot(gx, gx), dot(gy, gy), dot(gx, gy), 1.0);
}
`;

export const BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uDir; // direction * texel
varying vec2 vUv;
void main() {
  // gaussienne sigma ~2, 9 échantillons
  float w[5];
  w[0] = 0.2270270270; w[1] = 0.1945945946; w[2] = 0.1216216216; w[3] = 0.0540540541; w[4] = 0.0162162162;
  vec4 c = texture2D(tSrc, vUv) * w[0];
  for (int i = 1; i < 5; i++) {
    c += texture2D(tSrc, vUv + uDir * float(i)) * w[i];
    c += texture2D(tSrc, vUv - uDir * float(i)) * w[i];
  }
  gl_FragColor = c;
}
`;

export const KUWAHARA_ANISO_FRAG = /* glsl */ `
${NOISE}
uniform sampler2D tSrc;
uniform float uBrush;
uniform sampler2D tTensor;
uniform vec2 uTexel;
uniform float uRadius;
uniform float uHardness;
uniform float uSharpness;
uniform float uAlpha;
varying vec2 vUv;

// Poids d'un secteur : moyenne pondérée par l'inverse de la variance
vec4 sectorWeight(vec4 m, vec3 s) {
  float n = max(m.w, 1e-5);
  vec3 mean = m.rgb / n;
  vec3 v = abs(s / n - mean * mean);
  float sigma2 = v.r + v.g + v.b;
  float w = 1.0 / (1.0 + pow(uHardness * 1000.0 * sigma2, 0.5 * uSharpness));
  return vec4(mean * w, w);
}

void main() {
  // orientation et anisotropie depuis le tenseur lissé
  vec3 g = texture2D(tTensor, vUv).xyz;
  float disc = sqrt(max(g.y * g.y - 2.0 * g.x * g.y + g.x * g.x + 4.0 * g.z * g.z, 0.0));
  float l1 = 0.5 * (g.y + g.x + disc);
  float l2 = 0.5 * (g.y + g.x - disc);
  vec2 v = vec2(l1 - g.x, -g.z);
  vec2 t = length(v) > 0.0 ? normalize(v) : vec2(0.0, 1.0);
  float phi = -atan(t.y, t.x);
  float A = (l1 + l2 > 0.0) ? (l1 - l2) / (l1 + l2) : 0.0;

  float a = uRadius * clamp((uAlpha + A) / uAlpha, 0.1, 2.0);
  float b = uRadius * clamp(uAlpha / (uAlpha + A), 0.1, 2.0);
  float cp = cos(phi);
  float sp = sin(phi);
  mat2 R = mat2(cp, -sp, sp, cp);
  mat2 S = mat2(0.5 / a, 0.0, 0.0, 0.5 / b);
  mat2 SR = S * R;
  // le noyau est borné par KR (constante de compilation) : la boucle se déroule,
  // ce qui est bien plus rapide que des bornes dynamiques sur ANGLE/Metal
  a = min(a, float(KR));
  b = min(b, float(KR));
  S = mat2(0.5 / a, 0.0, 0.0, 0.5 / b);
  SR = S * R;

  float zeta = 2.0 / uRadius;
  float zeroCross = 0.58;
  float sinZ = sin(zeroCross);
  float eta = (zeta + cos(zeroCross)) / (sinZ * sinZ);

  // 8 accumulateurs explicites (pas de tableaux indexés : bien plus rapide sur GPU)
  vec4 m0 = vec4(0.0), m1 = vec4(0.0), m2 = vec4(0.0), m3 = vec4(0.0);
  vec4 m4 = vec4(0.0), m5 = vec4(0.0), m6 = vec4(0.0), m7 = vec4(0.0);
  vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
  vec3 s4 = vec3(0.0), s5 = vec3(0.0), s6 = vec3(0.0), s7 = vec3(0.0);

  for (int j = -KR; j <= KR; j++) {
    for (int i = -KR; i <= KR; i++) {
      vec2 vv = SR * vec2(float(i), float(j));
      float r2 = dot(vv, vv);
      if (r2 > 0.25) continue;
      vec3 c = texture2D(tSrc, vUv + vec2(float(i), float(j)) * uTexel).rgb;
      vec3 cc = c * c;
      float vxx = zeta - eta * vv.x * vv.x;
      float vyy = zeta - eta * vv.y * vv.y;
      float w0 = max(0.0, vv.y + vxx); w0 *= w0;
      float w2 = max(0.0, -vv.x + vyy); w2 *= w2;
      float w4 = max(0.0, -vv.y + vxx); w4 *= w4;
      float w6 = max(0.0, vv.x + vyy); w6 *= w6;
      vec2 v2 = 0.70710678 * vec2(vv.x - vv.y, vv.x + vv.y);
      vxx = zeta - eta * v2.x * v2.x;
      vyy = zeta - eta * v2.y * v2.y;
      float w1 = max(0.0, v2.y + vxx); w1 *= w1;
      float w3 = max(0.0, -v2.x + vyy); w3 *= w3;
      float w5 = max(0.0, -v2.y + vxx); w5 *= w5;
      float w7 = max(0.0, v2.x + vyy); w7 *= w7;
      float gw = exp(-3.125 * r2) / max(w0 + w1 + w2 + w3 + w4 + w5 + w6 + w7, 1e-5);
      w0 *= gw; w1 *= gw; w2 *= gw; w3 *= gw; w4 *= gw; w5 *= gw; w6 *= gw; w7 *= gw;
      m0 += vec4(c * w0, w0); s0 += cc * w0;
      m1 += vec4(c * w1, w1); s1 += cc * w1;
      m2 += vec4(c * w2, w2); s2 += cc * w2;
      m3 += vec4(c * w3, w3); s3 += cc * w3;
      m4 += vec4(c * w4, w4); s4 += cc * w4;
      m5 += vec4(c * w5, w5); s5 += cc * w5;
      m6 += vec4(c * w6, w6); s6 += cc * w6;
      m7 += vec4(c * w7, w7); s7 += cc * w7;
    }
  }
  vec4 o = sectorWeight(m0, s0) + sectorWeight(m1, s1) + sectorWeight(m2, s2) + sectorWeight(m3, s3)
         + sectorWeight(m4, s4) + sectorWeight(m5, s5) + sectorWeight(m6, s6) + sectorWeight(m7, s7);
  vec3 col = o.rgb / max(o.w, 1e-30);
  // traînées de pinceau orientées le long des formes (plus marquées là où l'image est anisotrope)
  vec2 p = vUv / uTexel;
  vec2 rp = vec2(cp * p.x - sp * p.y, sp * p.x + cp * p.y);
  float streak = vnoise(rp * vec2(0.07, 0.6)) * 0.6 + vnoise(rp * vec2(0.15, 1.3)) * 0.4;
  col *= 1.0 + (streak - 0.5) * uBrush * (0.05 + 0.07 * A);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const KUWAHARA_SIMPLE_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uRadius;
varying vec2 vUv;
void main() {
  const int r = KR;
  vec3 mean[4];
  vec3 sq[4];
  float n[4];
  for (int k = 0; k < 4; k++) { mean[k] = vec3(0.0); sq[k] = vec3(0.0); n[k] = 0.0; }
  for (int j = -r; j <= r; j++) {
    for (int i = -r; i <= r; i++) {
      vec3 c = texture2D(tSrc, vUv + vec2(float(i), float(j)) * uTexel).rgb;
      if (i <= 0 && j <= 0) { mean[0] += c; sq[0] += c * c; n[0] += 1.0; }
      if (i >= 0 && j <= 0) { mean[1] += c; sq[1] += c * c; n[1] += 1.0; }
      if (i <= 0 && j >= 0) { mean[2] += c; sq[2] += c * c; n[2] += 1.0; }
      if (i >= 0 && j >= 0) { mean[3] += c; sq[3] += c * c; n[3] += 1.0; }
    }
  }
  float best = 1e9;
  vec3 col = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    vec3 m = mean[k] / n[k];
    vec3 v = abs(sq[k] / n[k] - m * m);
    float sig = v.r + v.g + v.b;
    if (sig < best) { best = sig; col = m; }
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

// Passe « astre » (quart de résolution) : les rayons du soleil, en flou radial vers l'astre (d'après les
// rayons de l'utilisateur, moteur.js). La source est le fond de ciel (là où rien n'a écrit la profondeur)
// autour de l'astre ; marcher vers lui depuis chaque pixel et moyenner cette source fait des traînées
// lumineuses, coupées par tout ce qui se tient entre les deux (troncs, feuillages, relief, nuages) : les
// rayons passent entre les feuilles. R : rayons ; G : source au pixel (sert à mesurer la part visible de
// l'astre, lue à sa place par la composition) ; B : fond de ciel au pixel.
export const ASTRE_FRAG = /* glsl */ `
${NOISE}
uniform sampler2D tDepth;
uniform sampler2D tScene; // alpha, sur le ciel : 1 - opacité des nuages (sky.js)
uniform vec2 uSoleil;   // place de l'astre à l'écran (uv), éventuellement hors du cadre
uniform float uAspect;  // largeur / hauteur
uniform float uRayon;   // étendue de la source autour de l'astre (en hauteur d'écran)
varying vec2 vUv;
float source(vec2 uv) {
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
  float ciel = step(0.99999, texture2D(tDepth, uv).r);
  vec2 dv = (uv - uSoleil) * vec2(uAspect, 1.0);
  return ciel * texture2D(tScene, uv).a * exp(-dot(dv, dv) / (uRayon * uRayon));
}
void main() {
  const int N = 28;
  vec2 pas = (uSoleil - vUv) / float(N);
  // départ décalé d'une fraction de pas par pixel : pas de marches dans les rayons
  vec2 uv = vUv + pas * hash12(gl_FragCoord.xy);
  float acc = 0.0;
  float w = 1.0;
  float ws = 0.0;
  for (int i = 0; i < N; i++) {
    acc += source(uv) * w;
    ws += w;
    w *= 0.975;
    uv += pas;
  }
  // exposition : la moyenne le long du trajet est faible loin de l'astre ; les traînées doivent porter
  gl_FragColor = vec4(min(acc / ws * 2.4, 1.0), source(vUv), step(0.99999, texture2D(tDepth, vUv).r), 1.0);
}
`;

// air remué par la lame (Pipeline.rendreAir) : décalage de lecture de l'image ; uAir 0 : aucun coup en cours
const AIR_REMUE = /* glsl */ `
uniform sampler2D tAir;
uniform float uAir;
vec2 airRemue(vec2 uv) {
  if (uAir <= 0.0) return vec2(0.0);
  vec2 d = (texture2D(tAir, uv).rg * 255.0 - 128.0) / 127.0;
  return abs(d.x) + abs(d.y) < 0.012 ? vec2(0.0) : d * uAir * vec2(0.6, 1.0);
}
`;

export const COMPOSITE_FRAG = /* glsl */ `
${NOISE}
${AIR_REMUE}
uniform sampler2D tAstre;
uniform vec2 uSoleil;
uniform vec3 uAstreCol;
uniform vec2 uAstre;    // force des rayons, force du voile (0 : astre hors de vue, nuit, pluie)
uniform float uAspect;
uniform sampler2D tPaint;
uniform sampler2D tScene;
uniform sampler2D tNormal;
uniform sampler2D tDepth;
uniform sampler2D tPaper;
uniform float uCharId;
uniform vec2 uResolution;
uniform float uTime;
uniform float uNear;
uniform float uFar;
uniform float uOutline;
uniform float uOutlineWidth;
uniform vec3 uInk;
uniform float uPaper;
uniform float uWobble;
// netteté : bouillonnement du trait (0 = trait stable), accent des aplats, finesse du papier
uniform float uBoil;
uniform float uSharp;
uniform vec2 uPaintTexel;
uniform float uGrainScale;
uniform float uGrade;
uniform float uFocusDim;
uniform float uPool;
// étalonnage par heure (daycycle.js) et sa force (0 = étalonnage fixe seul)
uniform vec3 uGradeLow;
uniform vec3 uGradeHigh;
uniform vec3 uGradeLift;
uniform vec2 uGradeCS;
uniform float uHourGrade;
varying vec2 vUv;

// courbe douce : contraste autour de 0,5 sur la luminance (teinte conservée), épaule qui ne brûle
// pas les pastels, tons partagés ombres / hautes lumières, saturation, plancher teinté (jamais noir)
vec3 hourGrade(vec3 col) {
  float l = max(dot(col, vec3(0.299, 0.587, 0.114)), 1e-4);
  float lc = clamp(0.55 + (l - 0.55) * uGradeCS.x, 0.0, 1.2);
  // pied de courbe : les sombres (cheveux, encre) ne s'écrasent pas vers le noir
  lc = max(lc, l * 0.72);
  lc = lc > 0.86 ? 0.86 + 0.14 * (1.0 - exp(-(lc - 0.86) / 0.14)) : lc;
  vec3 c = col * (lc / l);
  c *= mix(uGradeLow, uGradeHigh, smoothstep(0.12, 0.8, lc));
  float l2 = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l2), c, uGradeCS.y);
  c = clamp(c, 0.0, 1.0);
  return uGradeLift + c * (1.0 - uGradeLift);
}

float linDepth(vec2 uv) {
  float z = texture2D(tDepth, uv).r;
  return uNear * uFar / (uFar - z * (uFar - uNear));
}

vec3 decodeN(vec2 e) {
  vec2 a = e * 2.0 - 1.0;
  return vec3(a, sqrt(max(0.0, 1.0 - dot(a, a))));
}

float edgeAt(float d0, vec4 n0, vec2 uv) {
  float d1 = linDepth(uv);
  vec4 n1 = texture2D(tNormal, uv);
  bool sameId = abs(n0.b - n1.b) < 0.002;
  float rel = (d1 - d0) / d0;
  // silhouette : le voisin est nettement plus loin
  float sil = smoothstep(0.05, 0.14, rel);
  if (sameId && n0.a < 0.75) sil = 0.0;
  // frontière entre deux objets (seulement côté objet le plus proche)
  float idE = (!sameId && rel > -0.015) ? 1.0 : 0.0;
  // pli de surface sur un même objet dur
  float crease = 0.0;
  if (sameId && n0.a > 0.75) crease = smoothstep(0.3, 0.6, 1.0 - dot(decodeN(n0.xy), decodeN(n1.xy)));
  return max(max(sil, idE * 0.85), crease * 0.55);
}

void main() {
  vec2 px = 1.0 / uResolution;
  float boil = floor(uTime * 5.0);
  // léger tremblement « papier » de la peinture (statique)
  vec2 pd = vec2(vnoise(vUv * vec2(70.0, 40.0)), vnoise(vUv * vec2(70.0, 40.0) + 7.3)) - 0.5;
  vec2 puv0 = vUv + pd * px * 2.2 * uWobble + airRemue(vUv);
  vec3 col = texture2D(tPaint, puv0).rgb;
  // aplats nets : la peinture, calculée en basse résolution puis étirée, est renforcée par un accent
  // adaptatif (CAS) à l'échelle d'un texel de peinture, borné aux couleurs voisines (jamais de halo)
  if (uSharp > 0.0) {
    vec2 o = uPaintTexel;
    vec3 a = texture2D(tPaint, puv0 + vec2(o.x, 0.0)).rgb;
    vec3 b = texture2D(tPaint, puv0 - vec2(o.x, 0.0)).rgb;
    vec3 c = texture2D(tPaint, puv0 + vec2(0.0, o.y)).rgb;
    vec3 d = texture2D(tPaint, puv0 - vec2(0.0, o.y)).rgb;
    vec3 mn = min(min(min(a, b), min(c, d)), col);
    vec3 mx = max(max(max(a, b), max(c, d)), col);
    // moins d'accent là où le contraste local est déjà fort (pas de crénelage)
    float amp = clamp(1.0 - (mx.g - mn.g) * 2.5, 0.2, 1.0);
    col = clamp(col + (col - (a + b + c + d) * 0.25) * uSharp * amp, mn, mx);
  }
  // le joueur échappe en partie à la peinture : visage net sur un décor peint ; les détails fins du ciel
  // (étoiles, étoile filante) aussi : le dôme (id 0) les marque dans l'alpha des normales, sous 0,2
  vec4 nC = texture2D(tNormal, vUv);
  float isChar = step(uCharId - 0.002, nC.b);
  float cielNet = nC.b < 0.001 ? clamp(nC.a * 5.0, 0.0, 1.0) : 0.0;
  col = mix(col, texture2D(tScene, vUv).rgb, max(isChar * 0.65, cielNet));
  // accumulation de pigment aux frontières des aplats (effet aquarelle/gouache)
  if (uPool > 0.0) {
    vec2 o = px * 2.5;
    vec3 nb = texture2D(tPaint, puv0 + vec2(o.x, 0.0)).rgb + texture2D(tPaint, puv0 - vec2(o.x, 0.0)).rgb
            + texture2D(tPaint, puv0 + vec2(0.0, o.y)).rgb + texture2D(tPaint, puv0 - vec2(0.0, o.y)).rgb;
    nb *= 0.25;
    float diff = length(nb - col);
    float darker = step(dot(col, vec3(0.333)), dot(nb, vec3(0.333)) + 0.01);
    col *= 1.0 - smoothstep(0.02, 0.16, diff) * uPool * mix(0.06, 0.16, darker);
  }

  // ---- contours encrés ----
  // trait stable (uBoil = 0 : la variation « à la main » est figée sur l'écran, le trait ne bout plus)
  if (uOutline > 0.0) {
    float bo = boil * uBoil;
    vec2 lw = vec2(vnoise(vUv * vec2(26.0, 15.0) + bo * 3.1), vnoise(vUv * vec2(26.0, 15.0) + bo * 1.7 + 5.0)) - 0.5;
    vec2 luv = vUv + lw * px * 2.6 * uWobble * mix(0.45, 1.0, uBoil);
    vec4 n0 = texture2D(tNormal, luv);
    if (n0.a > 0.25) {
      float d0 = linDepth(luv);
      float width = uOutlineWidth * (0.82 + 0.36 * vnoise(vUv * vec2(12.0, 7.0) + bo * 0.37)) * clamp(14.0 / d0, 0.55, 1.5);
      if (n0.a < 0.75) width *= 0.8;
      // contour du joueur un peu plus appuyé
      if (n0.b > uCharId - 0.002) width *= 1.25;
      // jamais sous un pixel : les silhouettes lointaines restent continues
      width = max(width, 1.0);
      // huit voisins (croix et diagonales) : le maximum donne le trait, la moyenne sa couverture ;
      // bord du trait adouci (anticrénelage), cœur plein
      float c1 = edgeAt(d0, n0, luv + vec2( 1.0,  0.0) * px * width);
      float c2 = edgeAt(d0, n0, luv + vec2(-1.0,  0.0) * px * width);
      float c3 = edgeAt(d0, n0, luv + vec2( 0.0,  1.0) * px * width);
      float c4 = edgeAt(d0, n0, luv + vec2( 0.0, -1.0) * px * width);
      float w7 = width * 0.7071;
      float g1 = edgeAt(d0, n0, luv + vec2( 1.0,  1.0) * px * w7);
      float g2 = edgeAt(d0, n0, luv + vec2(-1.0,  1.0) * px * w7);
      float g3 = edgeAt(d0, n0, luv + vec2( 1.0, -1.0) * px * w7);
      float g4 = edgeAt(d0, n0, luv + vec2(-1.0, -1.0) * px * w7);
      float eMax = max(max(max(c1, c2), max(c3, c4)), max(max(g1, g2), max(g3, g4)));
      float eMoy = (c1 + c2 + c3 + c4 + g1 + g2 + g3 + g4) * 0.125;
      float e = eMax * smoothstep(0.0, 0.2, eMoy);
      // encre teintée par la couleur de l'objet, plus sombre et saturée
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 sat = mix(vec3(l), col, 1.35);
      vec3 ink = sat * uInk;
      float fade = smoothstep(260.0, 70.0, d0);
      col = mix(col, ink, e * uOutline * mix(0.45, 0.88, fade));
    }
  }

  // ---- lumière de l'astre : rayons (occultés) et voile autour de lui ----
  // fondu « écran » (jamais au-delà du blanc) ; le disque lui-même, gardé net, n'est pas voilé : il reste
  // le seul blanc franc. Le voile se règle sur la part visible de l'astre (derrière un tronc, il s'éteint).
  // Le ciel a déjà ses halos (sky.js) : rayons et voile y sont discrets, et pèsent surtout sur ce qui se
  // dresse devant l'astre (feuillages, troncs, relief), où ils font les traînées et le contre-jour.
  if (uAstre.x + uAstre.y > 0.0) {
    vec3 a = texture2D(tAstre, vUv).rgb;
    float vis = texture2D(tAstre, clamp(uSoleil, 0.0, 1.0)).g;
    float r = length((vUv - uSoleil) * vec2(uAspect, 1.0));
    float voile = (exp(-r * 4.0) * 0.6 + exp(-r * 14.0) * 0.4) * vis;
    float surCiel = mix(1.0, 0.3, a.b);
    vec3 lum = uAstreCol * (a.r * uAstre.x + voile * uAstre.y) * surCiel * (1.0 - cielNet);
    col = 1.0 - (1.0 - col) * (1.0 - clamp(lum, 0.0, 1.0));
  }

  // ---- grain de papier & granulation ----
  // papier serré (texture lue 2,5 fois plus fine : plus de taches de 100 à 200 px), plus léger, et grain
  // imprimé d'un pixel, fixe ; la granulation des pigments ne touche que les tons moyens et sombres
  vec2 puv = gl_FragCoord.xy / 512.0 * uGrainScale;
  float paper = texture2D(tPaper, puv).r;
  float paper2 = texture2D(tPaper, puv * 0.37 + 0.31).r;
  col *= mix(1.0, 1.0 + (paper - 0.5) * 0.11, uPaper);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, col * col * 1.12, (1.0 - paper2) * 0.13 * uPaper * (1.0 - lum));
  col += (hash12(gl_FragCoord.xy) - 0.5) * 0.022 * uPaper;

  // ---- étalonnage : saturation douce, ombres lavande, vignette chaude ----
  float lum2 = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(lum2), col, 1.0 + 0.16 * uGrade);
  col += vec3(0.025, 0.008, 0.045) * smoothstep(0.55, 0.0, lum2) * uGrade;
  float vig = smoothstep(0.45, 1.05, length((vUv - 0.5) * vec2(1.25, 1.0)));
  col = mix(col, col * vec3(0.86, 0.8, 0.86), vig * 0.55 * uGrade);
  // étalonnage par heure
  col = mix(col, hourGrade(col), uHourGrade);
  // mode concentration : léger voile
  col = mix(col, col * 0.75 + vec3(0.04, 0.03, 0.06), uFocusDim);
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------------------------------
// COMPOSITION RÉALISTE (Pipeline.settings.style = 'realiste', étape 1 du rendu réaliste, 28/11/2026)
// ---------------------------------------------------------------------------------------------------
// La scène arrive en lumière linéaire HDR (cible RGBA16F) : lumière de l'astre (rayons occultés, voile)
// ajoutée en HDR, exposition, tonemapping (uTonemap : 0 = AgX, 1 = ACES, 2 = neutre Khronos), encodage
// sRGB, vignette légère et tramage d'un demi-niveau (pas de bandes dans le ciel). Ni peinture, ni encre,
// ni papier. Les constantes d'AgX et d'ACES sont celles du cœur de three r170
// (ShaderChunk.tonemapping_pars_fragment) ; AgX y gagne un « look » réglable (uPunch : puissance et
// saturation, comme le look « Punchy » de Blender), appliqué dans l'espace logarithmique d'AgX.
// HALO (06/12/2026, « effet tapant du soleil, saturation de lumière ») : bloom HDR du rendu réaliste, en filtre
// double (dual Kawase, M. Bjørge, SIGGRAPH 2015). Pré-filtre à la demi-résolution : quatre lectures (moyenne
// de seize texels, pas de scintillement des petits éclats), exposition, seuil doux sur le canal le plus fort
// (pré-filtre au quart de la résolution depuis le 06/12/2026 ; seul ce qui dépasse le blanc s'épanche : éclats du soleil sur le verre et le métal, ciel autour de l'astre,
// murs en plein soleil) et un voile léger de tout le reste (l'air lumineux d'un jour clair) ; puis cinq
// descentes de moitié et des remontées en tente qui ajoutent chaque niveau (halo serré et halo large).
export const HALO_PRE_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uExposure;
uniform float uSeuil;
uniform float uVoile;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c = clamp(c * 0.25 * uExposure, vec3(0.0), vec3(48.0));
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(uSeuil * 0.7, uSeuil * 1.6, l);
  gl_FragColor = vec4(c * (k + uVoile), 1.0);
}
`;
export const HALO_BAS_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}
`;
// remontée : tente sur le niveau plus petit (tSrc, uTexel : demi-texel de ce niveau), plus le niveau courant
export const HALO_HAUT_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform sampler2D tBase;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-2.0, 0.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(2.0, 0.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(0.0, -2.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0.0, 2.0)).rgb;
  c += (texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb) * 2.0;
  c += (texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb) * 2.0;
  gl_FragColor = vec4(c / 12.0 + texture2D(tBase, vUv).rgb, 1.0);
}
`;

// tonemapping et encodage sRGB, partagés avec l'aperçu de l'inventaire (ui/inventoryPreview.js) ; demande uPunch
export const ETALONNAGE = /* glsl */ `
const mat3 REC2020_VERS_SRGB = mat3(
  vec3(1.6605, -0.1246, -0.0182),
  vec3(-0.5876, 1.1329, -0.1006),
  vec3(-0.0728, -0.0083, 1.1187)
);
const mat3 SRGB_VERS_REC2020 = mat3(
  vec3(0.6274, 0.0691, 0.0164),
  vec3(0.3293, 0.9195, 0.0880),
  vec3(0.0433, 0.0113, 0.8956)
);
vec3 agxContraste(vec3 x) {
  vec3 x2 = x * x;
  vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 agx(vec3 c) {
  const mat3 entree = mat3(
    vec3(0.856627153315983, 0.137318972929847, 0.11189821299995),
    vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903),
    vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859)
  );
  const mat3 sortie = mat3(
    vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826),
    vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294),
    vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405)
  );
  const float minEv = -12.47393;
  const float maxEv = 4.026069;
  c = entree * (SRGB_VERS_REC2020 * c);
  c = clamp((log2(max(c, vec3(1e-10))) - minEv) / (maxEv - minEv), 0.0, 1.0);
  c = agxContraste(c);
  // look : puissance (contraste) et saturation, dans l'espace d'AgX
  vec3 p = pow(max(c, vec3(0.0)), vec3(1.0 + 0.35 * uPunch));
  float l = dot(p, vec3(0.2126, 0.7152, 0.0722));
  c = l + (1.0 + 0.4 * uPunch) * (p - l);
  c = sortie * c;
  c = pow(max(c, vec3(0.0)), vec3(2.2));
  return clamp(REC2020_VERS_SRGB * c, 0.0, 1.0);
}
vec3 rrtOdt(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 c) {
  const mat3 entree = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 sortie = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  return clamp(sortie * rrtOdt(entree * (c / 0.6)), 0.0, 1.0);
}
// neutre (Khronos PBR Neutral) : couleurs de base rendues fidèlement jusqu'à 0,76, puis épaule
vec3 neutre(vec3 c) {
  const float debut = 0.8 - 0.04;
  const float desat = 0.15;
  float x = min(c.r, min(c.g, c.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
  c -= off;
  float pic = max(c.r, max(c.g, c.b));
  if (pic < debut) return c;
  float d = 1.0 - debut;
  float np = 1.0 - d * d / (pic + d - debut);
  c *= np / pic;
  float g = 1.0 - 1.0 / (desat * (pic - np) + 1.0);
  return mix(c, vec3(np), g);
}
vec3 versSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
`;

export const COMPOSITE_REEL_FRAG = /* glsl */ `
${NOISE}
${AIR_REMUE}
${OCCLUSION_LIRE}
${FLOU_LIRE}
uniform sampler2D tScene;
uniform sampler2D tAstre;
uniform vec2 uSoleil;
uniform vec3 uAstreCol;
uniform vec2 uAstre;
uniform float uAspect;
${LUMIERE_LIRE}
uniform float uExposure;
uniform float uTonemap;
uniform float uPunch;
uniform float uVignette;
uniform float uFocusDim;
// halo (HALO_*) : somme des niveaux, déjà exposée, divisée par six ; uHalo : force (0 : coupé)
uniform sampler2D tHalo;
uniform float uHalo;
// look de base (avant le tonemapping, en lumière) : contraste autour du gris moyen (0,18, en espace
// logarithmique) et saturation à luminance constante ; l'étalonnage complet vient à l'étape 3
uniform float uContraste;
uniform float uSaturation;
// flou cinétique (25/12/2026) : uTourneVue passe du regard de cette image à celui d'avant ; uCinetique : tangentes du champ, force,
// distance de l'enfant (lui et ce qui est devant restent nets)
uniform mat3 uTourneVue;
uniform vec4 uCinetique;
varying vec2 vUv;

${ETALONNAGE}
void main() {
  vec4 sc = texture2D(tScene, vUv + airRemue(vUv));
  vec3 col = sc.rgb;
  if (uCinetique.z > 0.0 && zVue(vUv) > uCinetique.w) {
    vec3 dA = uTourneVue * vec3((vUv * 2.0 - 1.0) * uCinetique.xy, -1.0);
    vec2 pas = (dA.xy / max(-dA.z, 0.1) / uCinetique.xy * 0.5 + 0.5 - vUv) * uCinetique.z;
    float lp = length(pas);
    pas *= min(1.0, 0.018 / max(lp, 1e-5));
    if (lp > 0.0008) {
      float n = 1.0, h = hash12(gl_FragCoord.xy) - 0.5;
      for (int i = 0; i < 9; i++) {
        vec2 q = clamp(vUv + pas * ((float(i) + 0.5 + h) / 9.0 - 0.5), 0.001, 0.999);
        if (zVue(q) < uCinetique.w) continue;
        col += min(texture2D(tScene, q).rgb, vec3(8.0));
        n += 1.0;
      }
      col /= n;
    }
  }
  // ombres de contact : sur la part ambiante (alpha du tampon couleur), à peine sur le soleil ; dans un creux, la
  // lumière rebondit sur la matière même : l'ombre garde sa couleur au lieu de virer au gris
  if (uOcclusion > 0.0) {
    float ao = mix(1.0, lireOcclusion(vUv), uOcclusion);
    vec3 teinte = col / max(max(col.r, max(col.g, col.b)), 1e-4);
    vec3 aoC = ao + (1.0 - ao) * ao * 0.6 * teinte;
    col *= mix(vec3(1.0), aoC, sc.a >= 0.999 ? 0.0 : 0.12 + 0.88 * (1.0 - sc.a));
  }
  // lumière renvoyée par les surfaces voisines, sur la matière du point (sa teinte), surtout à l'ombre
  float volume = 0.0;
  float brume = 0.0;
  if (uRebond + uVolumeCol.r > 0.0) {
    vec3 rebond;
    lireLumiere(vUv, volume, rebond, brume);
    vec3 matiere = col / max(max(col.r, max(col.g, col.b)), 1e-4);
    if (sc.a < 0.999) col += rebond * (0.25 + 0.75 * matiere) * uRebond * (1.15 - sc.a);
  }
  // flou du lointain (shaders/flouLointain.js)
  if (uFlou > 0.0) col = flouLointain(col, vUv);
  // lumière de l'astre : rayons (occultés par le décor) et voile, ajoutés en lumière ; discrets sur le
  // ciel (il a ses halos), francs sur ce qui se dresse devant l'astre
  if (uAstre.x + uAstre.y > 0.0) {
    vec3 a = texture2D(tAstre, vUv).rgb;
    float vis = texture2D(tAstre, clamp(uSoleil, 0.0, 1.0)).g;
    float r = length((vUv - uSoleil) * vec2(uAspect, 1.0));
    float voile = (exp(-r * 4.0) * 0.6 + exp(-r * 14.0) * 0.4) * vis;
    col += uAstreCol * (a.r * uAstre.x + voile * uAstre.y) * mix(1.0, 0.3, a.b);
  }
  // faisceaux de l'air ; discrets sur le ciel, qui a déjà sa lumière
  bool auCiel = zVue(vUv) > uPlans.y * 0.985;
  col = mix(col, uBrumeCol, brume);
  col = max(col + uVolumeCol * volume * (auCiel ? 0.35 : 1.0), col * 0.55);
  if (uEclats > 0.0) {
    float vu = soleilVisible(uSoleil, uAspect);
    // face au soleil l'œil se ferme un peu : le ciel autour du disque n'est plus un grand blanc, l'étoile s'y lit
    vec2 dS = (vUv - uSoleil) * vec2(uAspect, 1.0);
    if (auCiel) col *= 1.0 - 0.5 * min(uEclats, 1.0) * vu * exp(-dot(dS, dS) * 5.0);
    col += eclatsSoleil(vUv, uSoleil, uAspect, vu) * uAstreCol * uEclats;
  }
  col = max(col * uExposure, vec3(0.0));
  if (uHalo > 0.0) col += texture2D(tHalo, vUv).rgb * (uHalo / 6.0);
  col = 0.18 * pow(col / 0.18 + 1e-6, vec3(uContraste));
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(lum + (col - lum) * uSaturation, vec3(0.0));
  col = uTonemap < 0.5 ? agx(col) : uTonemap < 1.5 ? aces(col) : neutre(col);
  // vignette légère (en lumière, avant l'encodage)
  float vig = smoothstep(0.5, 1.15, length((vUv - 0.5) * vec2(1.2, 1.0)));
  col *= 1.0 - 0.28 * vig * uVignette;
  col = versSRGB(col);
  // pas de couleur « pure » : au-delà de 0,78, la saturation affichée (TSV) est comprimée en douceur vers
  // 0,84 (porte « saturation max » du banc, 0,85), teinte et canal le plus fort gardés
  {
    float mx = max(col.r, max(col.g, col.b));
    float sv = mx > 1e-4 ? (mx - min(col.r, min(col.g, col.b))) / mx : 0.0;
    if (sv > 0.78) col = mx - (mx - col) * ((0.78 + 0.06 * (1.0 - exp(-(sv - 0.78) / 0.06))) / sv);
  }
  col = mix(col, col * 0.75 + vec3(0.04, 0.03, 0.06), uFocusDim);
  col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

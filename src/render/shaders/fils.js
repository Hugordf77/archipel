// Filaments des cheveux du joueur (06/12/2026 ; demande : « un effet poil brosse où tu vois des petits filaments
// de cheveux »). Shader de sommet seulement : le fragment est celui du toon (materials.js, blocs CHARACTER et
// CHEVEUX), avec la bascule FILS qui donne aux reflets leur force de vrais brins (shaders/cheveux.js).
// Un filament est un ruban instancié, tourné vers la caméra : une courbe de quatre points dans la coiffure au repos
// (entities/character/filaments.js), portée par sa mèche guide simulée (uGuides : NOEUDS points au repos puis
// NOEUDS points du moment, une rangée par mèche). Un ruban ne descend jamais sous une largeur d'un pixel environ :
// de loin, moins de filaments, plus larges (Filaments.avantRendu).
// Un cheveu suit sa mèche avec son propre retard (colonnes 14 à 20 : la mèche en retard) : ils s'ouvrent en éventail quand
// la tête bouge, et se rejoignent au calme. DUVET : ruban plus large, fondu d'un bord à l'autre (cheveux fous, flous).
import { CURVE } from './chunks.js';
import { NB_MECHES } from './cheveux.js';

export const FILS_VERT = /* glsl */ `
${CURVE}
#define NB_MECHES ${NB_MECHES}
uniform highp sampler2D uGuides;
uniform float uPixel;    // taille d'un pixel à 1 m de la caméra (m)
uniform float uEpais;    // facteur de largeur (moins de filaments : plus larges)
uniform float uAgite;    // frémissement des pointes (m)
uniform float uTime;
uniform vec3 uCapC;
uniform vec3 uCapR;
attribute vec4 aP0;      // point 0 (repère de la tête), mèche guide
attribute vec4 aP1;      // point 1, place du pied sur la guide
attribute vec4 aP2;      // point 2, place de la pointe sur la guide
attribute vec4 aP3;      // point 3, demi-largeur (m)
attribute vec4 aNor;     // dehors du volume au repos, aléa
attribute vec4 aTeinte;  // couleur, aléa
varying vec3 vPosP;
varying vec3 vNorP;
varying vec3 vCapL;
varying vec3 vBrinT;
varying float vCheveu;
varying vec3 vBrinL;
varying vec3 vNorB;
varying vec3 vPosB;
varying vec4 vMeche;
varying float vDetail;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vColor;
varying float vViewDist;
#ifdef DUVET
varying vec3 vRuban; // en travers (−1 à 1), le long (0 à 1), part du pixel couverte
#endif
vec3 noeud(int m, int i) { return texelFetch(uGuides, ivec2(i, m), 0).xyz; }
// courbe guide m en t (Catmull-Rom sur 7 nœuds) : o = 0 au repos, 7 maintenant
void guide(int m, int o, float t, out vec3 P, out vec3 D) {
  float x = clamp(t, 0.0, 1.0) * 6.0;
  int i = int(min(floor(x), 5.0));
  float f = x - float(i);
  vec3 b = noeud(m, o + i);
  vec3 c = noeud(m, o + i + 1);
  vec3 a = i > 0 ? noeud(m, o + i - 1) : 2.0 * b - c;
  vec3 d = i < 5 ? noeud(m, o + i + 2) : 2.0 * c - b;
  vec3 c1 = (c - a) * 0.5;
  vec3 c2 = a - 2.5 * b + 2.0 * c - 0.5 * d;
  vec3 c3 = (d - a) * 0.5 + 1.5 * (b - c);
  P = b + f * (c1 + f * (c2 + f * c3));
  D = c1 + f * (2.0 * c2 + 3.0 * f * c3);
  P += D * max(t - 1.0, 0.0) * 6.0;
  D = normalize(D);
}
// v tourné par la rotation la plus courte de a vers b
vec3 porte(vec3 a, vec3 b, vec3 v) {
  float c = dot(a, b);
  vec3 w = cross(a, b);
  return v * c + cross(w, v) + w * dot(w, v) / max(1.0 + c, 0.05);
}
void main() {
  float s = position.y;
  float s2 = s * s;
  vec4 b = vec4((1.0 - s) * (2.0 - 3.0 * s) * (1.0 - 3.0 * s), 9.0 * s * (1.0 - s) * (2.0 - 3.0 * s), 9.0 * s * (1.0 - s) * (3.0 * s - 1.0), s * (2.0 - 3.0 * s) * (1.0 - 3.0 * s)) * 0.5;
  vec4 db = vec4(-11.0 + 36.0 * s - 27.0 * s2, 9.0 * (9.0 * s2 - 10.0 * s + 2.0), 9.0 * (-9.0 * s2 + 8.0 * s - 1.0), 27.0 * s2 - 18.0 * s + 2.0) * 0.5;
  vec3 p = aP0.xyz * b.x + aP1.xyz * b.y + aP2.xyz * b.z + aP3.xyz * b.w;
  vec3 T = normalize(aP0.xyz * db.x + aP1.xyz * db.y + aP2.xyz * db.z + aP3.xyz * db.w);
  int m = int(aP0.w + 0.5);
  float t = mix(aP1.w, aP2.w, s);
  vec3 c0;
  vec3 t0;
  vec3 c1;
  vec3 t1;
  guide(m, 0, t, c0, t0);
  guide(m, 7, t, c1, t1);
  vec3 c2;
  vec3 t2;
  guide(m, 14, t, c2, t2);
  // son retard et sa souplesse, à lui
  float lent = fract(aNor.w * 7.31 + aTeinte.w * 3.17);
  c1 = mix(c1, c2, lent);
  t1 = normalize(mix(t1, t2, lent));
  c1 += (c1 - c0) * (fract(aNor.w * 13.7) - 0.4) * 0.3 * s;
  vec3 q = c1 + porte(t0, t1, p - c0);
  T = porte(t0, t1, T);
  vec3 n = normalize(porte(t0, t1, aNor.xyz));
  // frémissement propre à chaque filament, aux pointes
  float ph = aNor.w * 40.0;
  q += (n * sin(uTime * (9.0 + aTeinte.w * 6.0) + ph) + cross(T, n) * sin(uTime * (7.0 + aNor.w * 5.0) + ph * 1.7)) * uAgite * s2;
  vec4 wp = modelMatrix * vec4(q, 1.0);
  vec3 Tw = normalize(mat3(modelMatrix) * T);
  vec3 V = cameraPosition - wp.xyz;
  float dist = length(V);
  vec3 cote = normalize(cross(Tw, V) + vec3(1e-6));
  // largeur : pleine au pied, effilée à la pointe ; jamais sous un pixel environ
  float w = aP3.w * uEpais * (1.0 - 0.8 * smoothstep(0.45, 1.0, s));
  w = max(w, uPixel * dist * 0.62); // plus fin, il se casserait en pointillés sur le ciel
  #ifdef DUVET
  // flou : le ruban déborde le cheveu (au moins 1,6 pixel de part et d'autre) et s'efface d'autant
  float flou = max(w * 2.2, uPixel * dist * 1.6);
  vRuban = vec3(position.x, s, clamp(aP3.w * 2.4 / flou, 0.22, 1.0));
  w = flou;
  #endif
  wp.xyz += cote * position.x * w;
  vec3 Nw = normalize(mat3(modelMatrix) * n);
  vWorldPos = wp.xyz;
  // ruban bombé : la normale tourne d'un bord à l'autre ; toujours un peu vers l'œil
  vNormalW = normalize(Nw + cote * position.x * 0.45);
  vColor = aTeinte.rgb;
  vPosP = q;
  vNorP = n;
  vPosB = q;
  vNorB = n;
  vCapL = vec3(1.5);
  vBrinL = T;
  vBrinT = Tw;
  vCheveu = 3.0;
  vDetail = 1.0;
  vMeche = vec4(aTeinte.w * 2.0 - 1.0, t, float(m), 1.0);
  vec4 mv = viewMatrix * applyCurve(wp);
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

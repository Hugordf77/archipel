import * as THREE from 'three';
import { U, ORIGIN } from '../../core/globals.js';
import { FS_VERT } from '../../render/shaders/post.js';

// NUAGES EN VOLUME (15/12/2026, demande de l'utilisateur : « arrêter les nuages carton »).
// Une couche de cumulus (bruits de Perlin et de Worley en 3D, d'après Schneider, SIGGRAPH 2015) traversée par
// la lumière du soleil ou de la lune, sous des voiles de haute altitude. Marcher dans le volume à chaque image
// et pour chaque pixel coûterait trop : le ciel entier est calculé dans une carte (azimut × hauteur), par
// tuiles, quelques-unes par image. Le dôme (sky.js) lit deux cartes : la précédente et la dernière finie, fondues
// pendant que la troisième se calcule, et les décale selon le vent et le trajet de la caméra depuis leur tracé ;
// il y ajoute le grain fin des bords à la résolution de l'écran.
// La carte ne garde que des parts de lumière, jamais de couleur : l'heure et la météo colorent en direct.
//   R : soleil direct, V : soleil diffusé dans la masse, B : lumière du ciel, A : opacité (racines carrées,
//   parts déjà multipliées par l'opacité).
// La couche reste toujours au-dessus du joueur : en montant, la caméra s'en approche sans jamais l'atteindre.

export const COUCHE = {
  base: 1150, // dessous des cumulus (m)
  haut: 2700, // sommet des plus hauts (m)
  milieu: 1650, // altitude qui sert à décaler la carte entre deux tracés
  rayon: 420000, // rayon de la voûte : les nuages lointains descendent jusqu'à l'horizon
  plafondCamera: 540, // hauteur que la caméra n'atteint jamais dans le calcul (m)
  vent: 11, // dérive (m/s)
};

// par qualité : carte (largeur × hauteur), pas de marche, images pour refaire la carte, fin (lecture bicubique
// et grain des bords dans le dôme)
export const QUALITE_NUAGES = {
  low: { l: 2048, h: 512, pas: 44, images: 150, fin: 0 },
  medium: { l: 3072, h: 768, pas: 56, images: 170, fin: 1 },
  high: { l: 4096, h: 1024, pas: 64, images: 190, fin: 1 },
};
// tuiles calculées dans une petite cible puis recopiées : écrire droit dans la carte la ferait recharger en entier à
// chaque image par les puces graphiques à tuiles (Apple, téléphones)
const TUILES_X = 16;
const TUILES_Y = 8;
const TUILES = TUILES_X * TUILES_Y;
// carte refaite en quelques images quand l'heure, le lieu ou le temps saute
const IMAGES_HATE = 14;
// averse qui arrive ou s'en va : plus vite que le rythme normal, sans à-coup
const IMAGES_AVERSE = 75;

// hauteur de caméra vue par les nuages : fidèle en bas, plafonnée en montant
export const hauteurVue = (y) => COUCHE.plafondCamera * (1 - Math.exp(-Math.max(y, 0) / COUCHE.plafondCamera));
// part du ciel couverte : beau temps épars, ciel bouché sous la pluie ; varie lentement d'une heure à l'autre
export function couverture(temps, pluie) {
  const humeur = 0.5 + 0.5 * Math.sin(temps / 310) * Math.cos(temps / 530 + 1.3);
  return THREE.MathUtils.lerp(0.19 + 0.14 * humeur, 1, THREE.MathUtils.clamp(pluie, 0, 1) ** 0.6);
}

// --- bruits 3D périodiques ------------------------------------------------------------------------
const BRUIT_3D = /* glsl */ `
vec3 h33(ivec3 p, int per) {
  p = ((p % per) + per) % per;
  uvec3 v = uvec3(p) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v) * (1.0 / 4294967295.0);
}
float worley(vec3 p, int per) {
  p *= float(per);
  ivec3 c = ivec3(floor(p));
  vec3 f = fract(p);
  float m = 1.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 o = vec3(float(i), float(j), float(k));
    vec3 d = o + h33(c + ivec3(i, j, k), per) - f;
    m = min(m, dot(d, d));
  }
  return 1.0 - sqrt(m);
}
float grad(ivec3 c, vec3 f, int per) { return dot(h33(c, per) * 2.0 - 1.0, f); }
float coin(ivec3 c, vec3 f, ivec3 o, int per) { return grad(c + o, f - vec3(o), per); }
float perlin(vec3 p, int per) {
  p *= float(per);
  ivec3 c = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(coin(c, f, ivec3(0, 0, 0), per), coin(c, f, ivec3(1, 0, 0), per), u.x),
        mix(coin(c, f, ivec3(0, 1, 0), per), coin(c, f, ivec3(1, 1, 0), per), u.x), u.y),
    mix(mix(coin(c, f, ivec3(0, 0, 1), per), coin(c, f, ivec3(1, 0, 1), per), u.x),
        mix(coin(c, f, ivec3(0, 1, 1), per), coin(c, f, ivec3(1, 1, 1), per), u.x), u.y), u.z);
}
float perlinFbm(vec3 p, int per) {
  float s = 0.0;
  float a = 1.0;
  float t = 0.0;
  for (int i = 0; i < 5; i++) { s += a * perlin(p, per); t += a; a *= 0.55; per *= 2; }
  return clamp(s / t * 1.35 + 0.5, 0.0, 1.0);
}
float worleyFbm(vec3 p, int per) {
  return worley(p, per) * 0.625 + worley(p, per * 2) * 0.25 + worley(p, per * 4) * 0.125;
}
`;

const FORME_FRAG = /* glsl */ `
${BRUIT_3D}
uniform float uZ;
varying vec2 vUv;
void main() {
  vec3 p = vec3(vUv, uZ);
  float w = worleyFbm(p, 4);
  // Perlin-Worley : masses reliées (Perlin) gonflées en bourgeons (Worley)
  float pw = clamp(mix(w, 1.0, perlinFbm(p, 4)), 0.0, 1.0);
  gl_FragColor = vec4(pw, w, worleyFbm(p, 8), worleyFbm(p, 14));
}
`;
const DETAIL_FRAG = /* glsl */ `
${BRUIT_3D}
uniform float uZ;
varying vec2 vUv;
void main() {
  vec3 p = vec3(vUv, uZ);
  gl_FragColor = vec4(worleyFbm(p, 3), worleyFbm(p, 6), perlinFbm(p, 4), 1.0);
}
`;

// --- géométrie commune à la carte et au dôme --------------------------------------------------------
const CARTE = /* glsl */ `
const float NU_R = ${COUCHE.rayon.toFixed(1)};
const float NU_MILIEU = ${COUCHE.milieu.toFixed(1)};
// distance à la coquille d'altitude H, depuis la hauteur hc, le long d'un rayon de pente (sinus) s
float nuDist(float s, float hc, float H) {
  float b = (NU_R + hc) * s;
  return sqrt(max(b * b + (H - hc) * (2.0 * NU_R + H + hc), 0.0)) - b;
}
// direction (espace ciel) ↔ carte : azimut, racine de la hauteur (plus de finesse près de l'horizon)
vec2 nuUV(vec3 d) {
  return vec2(atan(d.z, d.x) / 6.2831853 + 0.5, sqrt(clamp(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, 0.0, 1.0)));
}
vec3 nuDir(vec2 uv) {
  float az = (uv.x - 0.5) * 6.2831853;
  float el = uv.y * uv.y * 1.5707963;
  return vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
}
`;

export const NUAGES_CARTE = CARTE; // lue aussi par les reflets de l'eau (optiqueEau.js)
export const NUAGES_VUS = { u: null }; // réglages des derniers nuages dessinés

// --- la carte : marche dans le volume ----------------------------------------------------------------
const CARTE_FRAG = /* glsl */ `
precision highp sampler3D;
${CARTE}
uniform sampler3D tForme;
uniform sampler3D tDetail;
uniform vec3 uCam;        // position absolue (x, z) et hauteur vue par les nuages (y)
uniform vec2 uDerive;     // vent accumulé (m)
uniform float uEvol;      // lente transformation des formes
uniform vec3 uLum;        // direction de la lumière (soleil ou lune, espace ciel)
uniform float uCouv;
uniform float uOrage;
uniform vec4 uTuile;      // place de la tuile dans la carte : origine et taille (parts de la carte)
uniform vec2 uCoin;       // son origine en pixels (tirage au hasard continu d'une tuile à l'autre)
varying vec2 vUv;
const float BASE = ${COUCHE.base.toFixed(1)};
const float HAUT = ${COUCHE.haut.toFixed(1)};

float part(float v, float a, float b) { return clamp((v - a) / (b - a), 0.0, 1.0); }
float alea(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// altitude d'un point au-dessus de la mer courbe
float altitude(vec3 p) {
  vec2 r = p.xz - uCam.xz;
  return p.y + dot(r, r) / (2.0 * NU_R);
}
// temps local : x couverture, y développement vertical (petits cumulus épars, quelques tours)
vec2 meteo(vec2 q) {
  float a = texture(tForme, vec3(q / 21000.0, 0.31)).r;
  float b = texture(tForme, vec3(q.yx / 9000.0 + 0.4, 0.77)).g;
  float beau = 1.0 - uOrage;
  float c = clamp(uCouv + (a - 0.75) * 1.1 * beau + (b - 0.45) * 0.75 * beau, 0.0, 1.0);
  return vec2(c, clamp(mix(0.3 + 1.1 * smoothstep(0.25, 0.75, c) * b, 0.2 + 1.1 * b * a, uOrage), 0.25, 1.0));
}
float densite(vec3 p, float alt, vec2 m, bool fin) {
  float h = (alt - BASE) / (HAUT - BASE);
  if (h <= 0.0 || h >= m.y || m.x <= 0.01) return 0.0;
  // dessous plat et net, flancs pleins, sommet arrondi
  float prof = smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(m.y * 0.4, m.y, h));
  vec3 q = vec3(p.x + uDerive.x, alt, p.z + uDerive.y);
  // le vent est plus fort en haut : les sommets penchent
  q.xz += vec2(0.85, 0.5) * h * 260.0;
  vec4 n = texture(tForme, q / 4600.0 + vec3(0.0, uEvol, 0.0));
  // les bruits de Worley vivent entre 0,2 et 0,7 : étirés, ils sculptent vraiment la masse
  float w = part(n.g * 0.5 + n.b * 0.3 + n.a * 0.2, 0.2, 0.7);
  float b = part(n.r, (1.0 - w) * 0.62, 1.0);
  float d = part(b * prof, 1.0 - m.x, 1.0);
  if (d <= 0.0) return 0.0;
  if (fin) {
    vec3 e = texture(tDetail, q / 940.0 + uEvol * 3.0).rgb;
    vec3 f = texture(tDetail, q / 290.0).rgb;
    float ero = part(e.r * 0.45 + e.g * 0.25 + f.r * 0.2 + f.g * 0.1, 0.22, 0.68);
    // en bas, des lambeaux ; en haut, des bourgeons
    ero = mix(ero, 1.0 - ero, smoothstep(0.04, 0.22, h));
    d = part(d, ero * mix(0.46, 0.25, uOrage), 1.0);
  }
  // flancs francs : la densité monte vite sous la surface
  return min(d * 2.6, 1.0) * mix(0.6, 1.3, h);
}
// opacité optique vers la lumière : six lectures de plus en plus espacées
float versLumiere(vec3 p, vec2 m) {
  float s = 0.0;
  float t = 0.0;
  float dt = 42.0;
  for (int i = 0; i < 6; i++) {
    vec3 q = p + uLum * (t + dt * 0.5);
    s += densite(q, altitude(q), m, i < 2) * dt;
    t += dt;
    dt *= 1.75;
  }
  return s;
}
// voiles de haute altitude : fibres étirées dans le vent, tordues par un bruit lent
float voiles(vec2 p) {
  const vec2 v = vec2(0.86, 0.51);
  vec2 q = vec2(dot(p, v), dot(p, vec2(-v.y, v.x))) / 1000.0;
  vec2 tord = texture(tForme, vec3(q / 60.0, 0.12)).rg - vec2(0.7, 0.5);
  q += tord * vec2(2.0, 3.5);
  // plaques larges et rares, qui s'effilent en fibres
  float masse = smoothstep(0.68, 0.96, texture(tForme, vec3(q * vec2(0.016, 0.034), 0.63)).r);
  float f = texture(tForme, vec3(q * vec2(0.035, 0.17), 0.2)).r * 0.45
    + texture(tForme, vec3(q * vec2(0.05, 0.42), 0.45)).r * 0.33
    + texture(tForme, vec3(q * vec2(0.11, 1.05), 0.9)).g * 0.22;
  return masse * smoothstep(0.5, 0.95, f);
}

void main() {
  vec3 d = nuDir(uTuile.xy + vUv * uTuile.zw);
  vec2 px = gl_FragCoord.xy + uCoin;
  float s = d.y;
  vec3 o = uCam;
  float t0 = nuDist(s, o.y, BASE);
  float t1 = nuDist(s, o.y, HAUT);
  vec3 acc = vec3(0.0);
  float trans = 1.0;
  // au ras de l'horizon, la couche se voit par la tranche : marche bornée, pas plus longs au loin
  float lim = min(t1, t0 + 14000.0);
  float pas = max((lim - t0) / float(PAS), 26.0 + t0 * 0.0035);
  // grands pas dans le vide ; dès qu'une masse est touchée, retour d'un pas puis pas fins
  float grand = pas * 1.6;
  pas *= 0.55;
  float t = t0 + grand * alea(px);
  int vide = 99;
  for (int i = 0; i < PAS * 2; i++) {
    if (t > lim || trans < 0.015) break;
    vec3 p = o + d * t;
    float alt = altitude(p);
    vec2 m = meteo(p.xz + uDerive);
    if (vide > 5) {
      if (densite(p, alt, m, false) > 0.0) {
        t = max(t - grand, t0) + pas * alea(px.yx + 3.0);
        vide = 0;
      } else t += grand;
      continue;
    }
    float den = densite(p, alt, m, true);
    if (den > 0.0) {
      vide = 0;
      float h = clamp((alt - BASE) / (HAUT - BASE), 0.0, 1.0);
      float ext = den * 0.032;
      float tau = versLumiere(p, m) * 0.024;
      float direct = exp(-tau * 1.1);
      // diffusion multiple approchée : la lumière entre plus loin qu'en ligne droite
      float diffus = 0.6 * exp(-tau * 0.28) + 0.4 * exp(-tau * 0.07);
      // bord mince un peu plus sombre : la masse se lit (effet « poudre »)
      float poudre = 1.0 - 0.45 * exp(-den * 9.0);
      // ciel : le dessus en reçoit beaucoup, le dessous presque rien
      float ciel = mix(0.28, 1.0, smoothstep(0.0, 0.55, h / m.y));
      float a = 1.0 - exp(-ext * pas);
      acc += trans * a * vec3(direct * poudre, diffus, ciel);
      trans *= 1.0 - a;
    } else vide++;
    t += pas;
  }
  float alpha = 1.0 - trans;
  // derrière : les voiles, posés sur la surface qui sert au décalage de la carte
  float v = voiles(o.xz + d.xz * nuDist(s, o.y, NU_MILIEU) + uDerive) * smoothstep(0.03, 0.2, s) * 0.55 * (1.0 - uOrage);
  // part du ciel nulle : c'est à cela que le dôme reconnaît un voile (pas de grain)
  acc += vec3(0.95, 1.0, 0.0) * v * trans;
  alpha += v * trans;
  gl_FragColor = sqrt(clamp(vec4(acc, alpha), 0.0, 1.0)) + (alea(px + 7.0) - 0.5) / 255.0;
}
`;

// --- lecture par le dôme ---------------------------------------------------------------------------------
// lireNuages(d) : parts de lumière et opacité dans la direction d (espace ciel), bords affinés
export const NUAGES_LIRE = /* glsl */ `
precision highp sampler3D;
${CARTE}
uniform sampler2D uNuA;       // carte précédente
uniform sampler2D uNuB;       // dernière carte finie
uniform float uNuFondu;       // passage de l'une à l'autre (0 à 1)
uniform vec3 uNuDepA;         // trajet de la caméra et du vent depuis le tracé de chacune (m)
uniform vec3 uNuDepB;
uniform vec3 uNuPos;          // caméra absolue, vent compris (grain fin ancré au ciel) ; y : hauteur vue
uniform sampler3D uNuDetail;
uniform float uNuFin;         // lecture bicubique et grain fin
uniform float uNuForce;       // 0 : pas de nuages
// bicubique (B-spline) en quatre lectures bilinéaires : la carte agrandie ne montre pas ses texels
vec4 nuBicubique(sampler2D t, vec2 uv) {
  vec2 taille = vec2(textureSize(t, 0));
  vec2 p = uv * taille - 0.5;
  vec2 f = fract(p);
  p -= f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 a = (p - 0.5 + w1 / g0) / taille;
  vec2 b = (p + 1.5 + w3 / g1) / taille;
  return (texture(t, a) * g0.x + texture(t, vec2(b.x, a.y)) * g1.x) * g0.y
       + (texture(t, vec2(a.x, b.y)) * g0.x + texture(t, b) * g1.x) * g1.y;
}
vec4 nuCarte(sampler2D t, vec3 P) {
  vec2 uv = nuUV(normalize(P));
  vec4 c = uNuFin > 0.5 ? mix(nuBicubique(t, uv), texture(t, uv), 0.45) : texture(t, uv);
  return c * c;
}
vec4 lireNuages(vec3 d) {
  if (uNuForce <= 0.0 || d.y < -0.02) return vec4(0.0);
  d.y = max(d.y, 0.0005);
  float D = nuDist(d.y, uNuPos.y, NU_MILIEU);
  vec3 P = d * D;
  vec4 c = nuCarte(uNuB, P + uNuDepB);
  if (uNuFondu < 0.999) c = mix(nuCarte(uNuA, P + uNuDepA), c, uNuFondu);
  if (c.a < 0.004) return vec4(0.0);
  // grain fin : les bords se déchirent, la masse garde du relief ; s'efface au loin (plus petit qu'un pixel)
  float masse = smoothstep(0.04, 0.2, c.b / c.a);
  if (uNuFin > 0.5 && masse > 0.0) {
    vec3 q = vec3(uNuPos.x + P.x, P.y * 2.0, uNuPos.z + P.z);
    float loin = exp(-D / 9000.0);
    float g = texture(uNuDetail, q / 610.0).r * 0.6 + mix(0.2, texture(uNuDetail, q / 190.0 + 0.3).g * 0.4, loin);
    g = (g - 0.45) * 2.6 * masse;
    // part du cumulus seule (elle a du ciel) : le voile derrière lui reste entier
    float ac = min(c.a, c.b * 1.8);
    float a = clamp(c.a - clamp(g * ac * (1.0 - c.a) * 2.4 * (0.35 + 0.65 * loin), -1.0, ac), 0.0, 1.0);
    c.rgb *= a / max(c.a, 1e-3) * (1.0 - g * 0.26 * loin);
    c.a = a;
  }
  return c * uNuForce;
}
`;

// --- passes ------------------------------------------------------------------------------------------
const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
TRI.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const CAM = new THREE.Camera();

class Passe {
  constructor(fragmentShader, uniforms, defines = {}) {
    this.mat = new THREE.ShaderMaterial({ name: 'nuages', vertexShader: FS_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false });
    const m = new THREE.Mesh(TRI, this.mat);
    m.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(m);
  }

  rendre(r, cible, couche = 0) {
    r.setRenderTarget(cible, couche);
    r.render(this.scene, CAM);
  }
}

function bruit3D(r, n, frag) {
  const rt = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false });
  const t = rt.texture;
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.generateMipmaps = false;
  const p = new Passe(frag, { uZ: { value: 0 } });
  for (let k = 0; k < n; k++) {
    p.mat.uniforms.uZ.value = (k + 0.5) / n;
    p.rendre(r, rt, k);
  }
  p.mat.dispose();
  return rt;
}

// la lumière des nuages : le soleil jusqu'à la fin du crépuscule (il les éclaire encore par en dessous), puis la lune
const _l = new THREE.Vector3();
export function lumiereNuages(soleil, lune, out = _l) {
  if (soleil.y > -0.1) return out.set(soleil.x, Math.max(soleil.y, -0.01), soleil.z).normalize();
  return out.set(lune.x, Math.max(lune.y, 0.2), lune.z).normalize();
}

export class Nuages {
  constructor() {
    // uniformes lus par le dôme (NUAGES_LIRE)
    this.u = {
      uNuA: { value: null },
      uNuB: { value: null },
      uNuFondu: { value: 1 },
      uNuDepA: { value: new THREE.Vector3() },
      uNuDepB: { value: new THREE.Vector3() },
      uNuPos: { value: new THREE.Vector3() },
      uNuDetail: { value: null },
      uNuFin: { value: 1 },
      uNuForce: { value: 0 },
    };
    this.cartes = null; // [précédente, affichée, en cours]
    this.tuile = 0;
    this.hate = 0; // images restantes au rythme pressé, et images par carte à ce rythme
    this.rythme = IMAGES_HATE;
    this.fonduDe = 0; // fondu atteint au début de la carte en cours
    this.reste = 0;
    this.cam = new THREE.Vector3();
    this.derive = new THREE.Vector2();
    this.axe = U.uWindDir.value.clone().normalize();
  }

  // bruits 3D : une fois, au chargement
  preparer(r) {
    if (this.forme) return;
    this.forme = bruit3D(r, 128, FORME_FRAG);
    this.detail = bruit3D(r, 48, DETAIL_FRAG);
    this.u.uNuDetail.value = this.detail.texture;
    this.passe = new Passe(CARTE_FRAG, {
      tForme: { value: this.forme.texture },
      tDetail: { value: this.detail.texture },
      uCam: { value: new THREE.Vector3() },
      uDerive: { value: new THREE.Vector2() },
      uEvol: { value: 0 },
      uLum: { value: new THREE.Vector3(0, 1, 0) },
      uCouv: { value: 0.4 },
      uOrage: { value: 0 },
      uTuile: { value: new THREE.Vector4(0, 0, 1 / TUILES_X, 1 / TUILES_Y) },
      uCoin: { value: new THREE.Vector2() },
    }, { PAS: 64 });
  }

  taille(r, nom) {
    const q = QUALITE_NUAGES[nom] || QUALITE_NUAGES.medium;
    if (this.q === q) return;
    this.q = q;
    this.cartes?.forEach((c) => c.rt.dispose());
    this.cartes = [0, 1, 2].map(() => {
      const rt = new THREE.WebGLRenderTarget(q.l, q.h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      rt.texture.wrapS = THREE.RepeatWrapping;
      r.initRenderTarget(rt);
      return { rt, cam: new THREE.Vector3(), derive: new THREE.Vector2(), lum: new THREE.Vector3(), pluie: 0 };
    });
    this.petite?.dispose();
    this.petite = new THREE.WebGLRenderTarget(q.l / TUILES_X, q.h / TUILES_Y, { depthBuffer: false, generateMipmaps: false });
    if (this.passe.mat.defines.PAS !== q.pas) {
      this.passe.mat.defines.PAS = q.pas;
      this.passe.mat.needsUpdate = true;
    }
    this.u.uNuFin.value = q.fin;
    this.pret = false;
  }

  // état du ciel à cet instant : caméra absolue, vent, lumière, couverture
  lireEtat(camera) {
    const t = U.uCloudRot.value; // temps de dérive (Sky.update)
    this.cam.set(camera.position.x + ORIGIN.x, hauteurVue(camera.position.y + ORIGIN.y), camera.position.z + ORIGIN.z);
    // les motifs sont lus en reculant contre le vent : ils avancent avec lui
    this.derive.copy(this.axe).multiplyScalar(-t * COUCHE.vent);
    this.lum = lumiereNuages(U.uSunSkyDir.value, U.uMoonDir.value);
    this.pluie = U.uRain.value;
    // nuit claire (17/12/2026) : moins de nuages, pour l'aurore et les galaxies ; l'averse reste entière
    this.couv = couverture(t, this.pluie) - 0.06 * THREE.MathUtils.smoothstep(U.uNight.value, 0.6, 0.95) * (1 - this.pluie);
  }

  commencer() {
    const c = this.cartes[2];
    c.cam.copy(this.cam);
    c.derive.copy(this.derive);
    c.lum.copy(this.lum);
    c.pluie = this.pluie;
    const u = this.passe.mat.uniforms;
    u.uCam.value.copy(c.cam);
    u.uDerive.value.copy(c.derive);
    u.uLum.value.copy(c.lum);
    u.uCouv.value = this.couv;
    u.uOrage.value = this.pluie;
    u.uEvol.value = U.uCloudRot.value * 0.00035;
    this.tuile = 0;
  }

  // n tuiles de la carte en cours ; à la dernière, elle devient la carte affichée
  tuiles(r, n) {
    const c = this.cartes[2];
    const tl = this.q.l / TUILES_X;
    const th = this.q.h / TUILES_Y;
    const gl = r.getContext();
    const cible = r.properties.get(c.rt.texture).__webglTexture;
    const u = this.passe.mat.uniforms;
    for (const fin = Math.min(TUILES, this.tuile + n); this.tuile < fin; this.tuile++) {
      const x = this.tuile % TUILES_X;
      const y = Math.floor(this.tuile / TUILES_X);
      u.uTuile.value.x = x / TUILES_X;
      u.uTuile.value.y = y / TUILES_Y;
      u.uCoin.value.set(x * tl, y * th);
      this.passe.rendre(r, this.petite);
      r.state.activeTexture(gl.TEXTURE0);
      r.state.bindTexture(gl.TEXTURE_2D, cible);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x * tl, y * th, 0, 0, tl, th);
      r.state.unbindTexture();
    }
    if (this.tuile < TUILES) return;
    this.cartes = [this.cartes[1], c, this.cartes[0]];
    this.seule = false;
    this.fonduDe = 0;
    this.commencer();
  }

  // ce qui périme une carte : un saut (heure, téléportation) ou l'averse ; rend le rythme de la reprise, 0 sinon
  perimee(c) {
    if (c.lum.dot(this.lum) < 0.9986 || c.derive.distanceTo(this.derive) > 600
      || Math.hypot(c.cam.x - this.cam.x, c.cam.z - this.cam.z) > 700) return IMAGES_HATE;
    return Math.abs(c.pluie - this.pluie) > 0.15 ? IMAGES_AVERSE : 0;
  }

  // une image : quelques tuiles, puis les décalages du moment ; qualite : low | medium | high ; force : 0 à 1
  rendre(r, camera, qualite, force = 1) {
    NUAGES_VUS.u = this.u;
    this.u.uNuForce.value = this.forme ? force : 0;
    if (!this.forme || force <= 0) return;
    const vx = this.cam.x;
    const vz = this.cam.z;
    this.lireEtat(camera);
    this.taille(r, qualite);
    const presse = this.pret ? this.perimee(this.cartes[2]) : 0;
    if (!this.pret) {
      // première carte : tout de suite, seule (pas de fondu)
      this.commencer();
      this.tuiles(r, TUILES);
      this.seule = true;
      this.pret = true;
    } else if (presse && (this.hate === 0 || presse < this.rythme)) {
      // deux cartes rapides : la nouvelle, puis le temps du fondu ; le fondu engagé continue d'où il en est
      this.fonduDe = this.fondu();
      this.commencer();
      this.rythme = presse;
      this.hate = 2 * presse;
    }
    // en vol rapide, la carte se refait plus souvent
    const trajet = Math.min(1, Math.hypot(this.cam.x - vx, this.cam.z - vz));
    this.reste += TUILES / (this.hate > 0 ? this.rythme : this.q.images / (1 + trajet));
    this.hate = Math.max(0, this.hate - 1);
    const n = Math.floor(this.reste);
    this.reste -= n;
    if (n > 0) this.tuiles(r, n);
    this.decaler();
  }

  fondu() {
    return this.seule ? 1 : this.fonduDe + (1 - this.fonduDe) * Math.min(1, this.tuile / TUILES);
  }

  decaler() {
    const u = this.u;
    const [a, b] = this.cartes;
    u.uNuA.value = a.rt.texture;
    u.uNuB.value = b.rt.texture;
    u.uNuFondu.value = this.fondu();
    const dep = (c, v) => v.set(this.cam.x - c.cam.x + this.derive.x - c.derive.x, this.cam.y - c.cam.y, this.cam.z - c.cam.z + this.derive.y - c.derive.y);
    dep(a, u.uNuDepA.value);
    dep(b, u.uNuDepB.value);
    u.uNuPos.value.set(this.cam.x + this.derive.x, this.cam.y, this.cam.z + this.derive.y);
  }

  // captures et bancs : la carte de l'état présent, entière et sans fondu, à la prochaine image
  refaire() {
    this.pret = false;
  }
}

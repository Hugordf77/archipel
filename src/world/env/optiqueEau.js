// OPTIQUE DE L'EAU (22/12/2026, étape 2 de la refonte) : ce qu'on voit à travers la surface et dessus. Morceaux GLSL de water.js.
//   fond : l'image déjà dessinée (copieScene.js), lue là où le rayon dévié par la surface touche le fond ;
//   absorption (Beer-Lambert) : le rouge s'éteint en 2 m, le vert et le bleu bien plus loin ; l'eau rend un peu de lumière ;
//   reflets : le décor visible à l'écran (marche courte dans la profondeur), sinon le ciel et ses nuages ;
//   soleil : taches de lumière au fond (caustiques cuites par Blender) et rayons dans l'eau, selon l'heure et le temps ;
//   Fresnel moyen et éclat du soleil selon la rugosité (Bruneton et al., 2010) : la mer lointaine n'est pas un miroir.
// Tout est calculé en lumière linéaire. uFond = 0 (qualité basse, vues à part) : sol marin dessiné partout, ciel seul en reflet.
import * as THREE from 'three';
import { NUAGES_CARTE } from './nuages.js';
import { GLSL_TACHES, taches } from './rides.js';

export const OPTIQUE = {
  uFond: { value: 0 },
  uFondCam: { value: new THREE.Vector4(-1, -0.1, 1, 1) },
  uEcume: { value: null },
  uBruit: { value: null },
  uTaches: { value: taches() },
  uRayons: { value: 6 },
  uReflets: { value: 1 },
  uNuB: { value: null },
  uNuDepB: { value: new THREE.Vector3() },
  uNuPos: { value: new THREE.Vector3() },
  uNuForce: { value: 0 },
};

// texture grise de public/textures/eau ; une valeur unie en attendant l'image (et dans les tests)
function texture(u, nom, valeur) {
  const vide = new THREE.DataTexture(new Uint8Array([valeur, valeur, valeur, 255]), 1, 1);
  vide.needsUpdate = true;
  u.value = vide;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return;
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  new THREE.TextureLoader().load(`${base}textures/eau/${nom}.webp`, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    u.value = t;
  }, undefined, () => console.warn(`eau : image absente (public/textures/eau/${nom}.webp)`));
}
texture(OPTIQUE.uEcume, 'ecume', 0);
texture(OPTIQUE.uBruit, 'bruit', 128);

// caméra → lecture de la profondeur et place d'un point à l'écran
export function reglerCamera(camera) {
  const p = camera.projectionMatrix.elements;
  OPTIQUE.uFondCam.value.set(p[10], p[14], 1 / p[0], 1 / p[5]);
}

export const GLSL_OPTIQUE = /* glsl */ `
uniform sampler2D uFondImage;
uniform highp sampler2D uFondProf;
uniform vec2 uFondTaille;
uniform vec4 uFondCam;
uniform float uFond;
uniform float uReflets;     // pas de la marche des reflets (0 : ciel seul)
uniform sampler2D uEcume;
uniform sampler2D uBruit;
uniform sampler2D uNuB;
uniform vec3 uNuDepB;
uniform vec3 uNuPos;
uniform float uNuForce;
${NUAGES_CARTE}
${GLSL_TACHES}
uniform float uRayons;      // pas des rayons du soleil dans l'eau (0 : aucun)

// couleur d'affichage → lumière linéaire de la scène, dans les deux styles
vec3 lum(vec3 c) { return uStyle > 0.5 ? versHDR(c) : versLin(c); }
vec3 affiche(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
vec3 imageFond(vec2 uv) {
  vec3 c = textureLod(uFondImage, uv, 0.0).rgb;
  return uStyle > 0.5 ? c : versLin(c);
}
float profVue(vec2 uv) { return uFondCam.y / (textureLod(uFondProf, uv, 0.0).r * 2.0 - 1.0 + uFondCam.x); }
// hauteur gagnée (monde) par mètre de profondeur, à cette place de l'écran ; la courbure du monde, commune à la surface et au
// fond, s'annule
float montee(vec2 uv) { return dot(vec3((uv * 2.0 - 1.0) * uFondCam.zw, -1.0), viewMatrix[1].xyz); }
vec2 place(vec3 v) { return v.xy / (max(-v.z, 0.01) * uFondCam.zw) * 0.5 + 0.5; }
// bruit doux (0 à 1, à parts égales), carreau de c m ; pixel : taille d'un pixel sur l'eau (m)
float bruitE(vec2 q, float c, float pixel) { return textureLod(uBruit, q / c, log2(pixel * 256.0 / c)).r; }
float bordEcran(vec2 uv) {
  vec2 e = smoothstep(vec2(0.0), vec2(0.06), uv) * smoothstep(vec2(1.0), vec2(0.94), uv);
  return e.x * e.y;
}

// FOND : couleur de ce qui est sous l'eau (rgb) et hauteur d'eau au-dessus (m, a). v : point de la surface et r : rayon dévié
// (repère de la caméra), rUp : sa pente dans le monde ; sol : hauteur d'eau jusqu'au sol marin
vec4 lireFond(vec3 v, vec3 r, float rUp, float dist, float sol, out float contact) {
  vec2 uv = gl_FragCoord.xy / uFondTaille;
  float m0 = montee(uv);
  float d = profVue(uv);
  float ep = d > 6000.0 ? 40.0 : max((dist - d) * m0, 0.0);
  contact = ep;
  // rien avant le sol marin, que le shader dessine lui-même : l'image ne sert pas
  if (ep > sol + 1.0 && sol > 1.4) return vec4(0.0, 0.0, 0.0, ep);
  // place du fond vu par le rayon dévié ; un objet devant l'eau ne déteint pas dessus
  vec2 uv1 = place(v + r * (min(ep, 12.0) / max(-rUp, 0.35)));
  uv1 = mix(uv, uv1, bordEcran(uv1));
  float d1 = profVue(uv1);
  if (d1 > dist + 0.02) {
    float ep1 = d1 > 6000.0 ? 40.0 : dist * m0 - d1 * montee(uv1);
    if (ep1 > 0.0) { uv = uv1; ep = ep1; }
  }
  return vec4(imageFond(uv), ep);
}

// CIEL renvoyé : air de l'horizon au zénith, nuages de la carte du ciel ; flou : étalement (rugosité, part de carte),
// nuages : 0 quand le reflet est trop faible pour les montrer
vec3 cielReflet(vec3 R, float flou, float nuages) {
  float y = max(R.y, 0.004);
  // même air que le ciel réaliste (airReel, sky.js), sans l'embrasement de l'astre
  vec3 f = 1.0 - exp(-mix(vec3(0.085, 0.14, 0.32), vec3(0.11), uNight) * (1.0 / (y + 0.06) - 0.94));
  vec3 c = mix(versLin(uSkyTop) * mix(vec3(0.36, 0.42, 0.62), vec3(0.44, 0.47, 0.37), uNight), versLin(uSkyHorizon) * mix(0.9, 0.7, uNight), f);
  if (uNuForce * nuages > 0.0) {
    vec3 d = normalize(vec3(R.x, y, R.z));
    vec2 uv = nuUV(normalize(d * nuDist(d.y, uNuPos.y, NU_MILIEU) + uNuDepB));
    // quatre lectures écartées : un bord de nuage ne se répète pas en traits nets d'une ride à l'autre
    vec2 e = vec2(0.22 / max(length(d.xz), 0.25), 0.5) * flou;
    vec4 n = textureLod(uNuB, uv + e, 0.0) + textureLod(uNuB, uv - e, 0.0)
           + textureLod(uNuB, uv + vec2(e.x, -e.y), 0.0) + textureLod(uNuB, uv + vec2(-e.x, e.y), 0.0);
    n *= 0.25;
    n *= n * uNuForce;
    vec3 sol = versLin(uSunColor) * mix(1.0, 0.1, uNight) * (1.0 - 0.5 * uRain);
    vec3 nu = sol * (n.r * 0.8 + n.g * 0.5) + mix(versLin(uSkyAmbient), versLin(uSkyTop), 0.45) * n.b * mix(0.6, 0.28, uNight);
    c = mix(c, c * (1.0 - n.a) + nu, exp(-0.06 / y) * nuages);
  }
  return c;
}

// SOL MARIN : le relief n'est maillé que jusqu'à 1,5 m sous la mer ; plus bas, le fond est dessiné ici, d'après la carte des
// hauteurs : sable ridé, herbiers, roches. q : point absolu (m), h : profondeur (m), fin : détails (0 au loin), soleil : lumière
// directe reçue (taches et ombres, 1 en moyenne)
vec3 solMarin(vec2 q, float h, float pixel, float fin, float soleil) {
  vec3 sable = vec3(0.44, 0.37, 0.26);
  vec3 a = sable * 0.94;
  float relief = 0.0;
  if (fin > 0.0) {
    float g = bruitE(q, 97.0, pixel);
    float m = bruitE(q.yx + 7.0, 13.0, pixel);
    float d = bruitE(q, 3.1, pixel);
    // rides de sable, invisibles quand elles sont plus fines que le pixel
    relief = sin(dot(q, vec2(0.82, 0.57)) * 7.5 + m * 5.0 + g * 9.0) * smoothstep(0.2, 0.6, m) * smoothstep(0.35, 0.08, pixel);
    a = sable * (0.84 + 0.18 * m + 0.05 * d + 0.05 * relief);
    float herbier = smoothstep(0.60, 0.68, g + (m - 0.5) * 0.18 + (d - 0.5) * 0.10) * smoothstep(2.4, 3.6, h);
    a = mix(a, vec3(0.05, 0.085, 0.035) * (0.5 + 1.0 * d), herbier * 0.88);
    float bloc = bruitE(q + 31.0, 41.0, pixel) + (m - 0.5) * 0.12 + (d - 0.5) * 0.08;
    float roche = smoothstep(0.86, 0.93, bloc) * smoothstep(1.4, 2.2, h);
    a = mix(a, vec3(0.16, 0.15, 0.125) * (0.35 + 1.1 * d), roche * 0.9);
    a = mix(sable * mix(1.0, 0.6, smoothstep(2.0, 5.0, h)), a, fin);
    relief *= (1.0 - max(herbier, roche)) * fin;
  }
  float jour = max(uSunDir.y + relief * 0.07 * (uSunDir.x + uSunDir.z), 0.0);
  return a * (versLin(uSunColor) * uSunI * jour * soleil + versLin(uSkyAmbient) * uSkyI);
}

// tirage fixe par pixel (0 à 1), bien réparti entre voisins
float grainEcran() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }

// ombre portée sur le fond : une lecture (déjà adoucie par la carte), l'eau brouille le reste
float ombreFond(vec3 wp) {
  vec4 a = uShadowMatrix * vec4(wp, 1.0);
  vec3 c = a.xyz / a.w;
  if (max(abs(c.x - 0.5), abs(c.y - 0.5)) < 0.48 && c.z < 1.0) return texture(uShadowMap, vec3(c.xy, c.z - 0.0012));
  a = uShadowMatrix2 * vec4(wp, 1.0);
  c = a.xyz / a.w;
  float e = max(abs(c.x - 0.5), abs(c.y - 0.5));
  if (e > 0.5 || c.z > 1.0) return 1.0;
  return mix(1.0, texture(uShadowMap2, vec3(c.xy, c.z - 0.0009)), smoothstep(0.5, 0.4, e));
}

// TACHES : lumière au fond en q (m, absolu) sous h m d'eau ; Ls : direction du soleil dans l'eau. Presque rien au ras de la
// surface, nettes de 1 à 4 m, floues plus bas
float lumiereFond(vec2 q, float h, vec3 Ls, float t, float pixel, float grain) {
  vec2 e = q + Ls.xz / Ls.y * h;
  float flou = max(log2(pixel * 85.0), log2(1.0 + max(h - 1.5, 0.0) * 0.55));
  float a = nappeTaches(e, 5.0, 0.6, t, flou);
  float b = nappeTachesVite(e + 17.3, 7.9, 0.05, t * 0.8, flou - 0.6, grain);
  // les deux nappes se croisent : les filets ne se répètent pas de carreau en carreau
  return mix(1.0, a * (0.4 + 0.6 * b), 0.62 * smoothstep(0.02, 0.9, h));
}

// RAYONS : lumière que l'eau renvoie le long du regard, plus forte sous les vagues qui concentrent le soleil. P : surface
// (absolu), Rt : regard dévié, h : hauteur d'eau (m). Rend l'écart à la moyenne (0 : eau uniforme)
float rayonsSoleil(vec2 P, vec3 Rt, float h, vec3 Ls, float t, float pixel, float grain) {
  float L = min(h, 7.0) / max(-Rt.y, 0.3);
  float pas = L / uRayons;
  // départ décalé d'un pixel à l'autre : pas de tranches visibles
  float s = pas * grain;
  float somme = 0.0;
  float poids = 0.0;
  float flou = max(log2(pixel * 26.0), 1.9);
  for (float i = 0.0; i < uRayons; i++) {
    float d = -Rt.y * s;
    vec2 e = P + Rt.xz * s + Ls.xz / Ls.y * d;
    float w = exp(-0.16 * (s + d));
    somme += w * (nappeTachesVite(e, 17.0, 0.6, t * 0.54, flou, fract(grain + i * 0.618)) - 1.0) * smoothstep(0.0, 0.8, d);
    poids += w;
    s += pas;
  }
  // faisceaux inégaux d'un endroit à l'autre : le carreau ne se voit pas se répéter
  return somme / max(poids, 1e-3) * smoothstep(0.3, 0.7, bruitE(P + Ls.xz * t * 0.4, 61.0, pixel)) * 1.3;
}

// DÉCOR renvoyé : le rayon avance par bonds de plus en plus longs, jusqu'à passer derrière ce que montre l'écran. v : point de
// la surface et r : rayon (repère de la caméra), rUp : sa pente dans le monde
vec4 decorReflet(vec3 v, vec3 r, float rUp, float dist) {
  float t = 0.35 + dist * 0.012;
  float avant = 0.0;
  float raison = uReflets > 12.0 ? 1.6 : 2.3;
  for (float i = 0.0; i < uReflets; i++) {
    vec3 e = v + r * t;
    vec2 uv = place(e);
    if (e.z > -0.1 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float s = profVue(uv);
    // derrière un objet mince ou plus proche que l'eau : le rayon passe, il continue
    if (-e.z > s && -e.z - s < (t - avant) * 1.1 + 0.4 && s > dist * 0.6) {
      float a = avant;
      float b = t;
      for (int k = 0; k < 3; k++) {
        float m = 0.5 * (a + b);
        e = v + r * m;
        if (-e.z > profVue(place(e))) b = m; else a = m;
      }
      uv = place(v + r * b);
      // sous la surface : c'est le fond, pas un reflet
      float haut = profVue(uv) * montee(uv) - dist * montee(gl_FragCoord.xy / uFondTaille);
      return vec4(min(imageFond(uv), vec3(1.6)), 0.75 * bordEcran(uv) * smoothstep(-0.05, 0.1, haut));
    }
    avant = t;
    t *= raison;
  }
  return vec4(0.0);
}
`;

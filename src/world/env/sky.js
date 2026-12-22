import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { NOISE, MRT_OUT } from '../../render/shaders/chunks.js';
import { FS_VERT } from '../../render/shaders/post.js';
import { genererVoute, versVoute, ETOILES_COULEURS, GALAXIES } from './voute.js';
import { Aurores, AURORE_LIRE, peindreGalaxies } from './nuitCeleste.js';
import { Nuages, NUAGES_LIRE } from './nuages.js';
import { majOmbresNuages } from './ombresNuages.js';

// LE CIEL : un dôme (air, astres, étoiles) et les nuages en volume (nuages.js), lus et colorés dans le même shader.
// Deux airs selon le style de rendu : peint (dégradé brossé, couleurs d'affichage) et réaliste (lumière linéaire
// HDR : diffusion selon l'épaisseur d'air traversée, soleil éblouissant, lune en relief).

// Le monde courbé fait plonger l'horizon sous l'horizontale. Le ciel est donc
// exprimé dans un « espace ciel » relevé de uHorizonDip : l'horizon peint
// coïncide toujours avec le bord du rouleau, quel que soit l'angle de caméra.
const SKY_SPACE = /* glsl */ `
uniform float uHorizonDip;
vec3 toSkySpace(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0)) + uHorizonDip;
  vec2 hz = normalize(d.xz + vec2(1e-5));
  return vec3(hz.x * cos(el), sin(el), hz.y * cos(el));
}
`;

// ---------------------------------------------------------------------------
// Dôme céleste : air, soleil, lune, étoiles, nuages
// ---------------------------------------------------------------------------
const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w * 0.99999;
}
`;

const skyFrag = /* glsl */ `
${NOISE}
${MRT_OUT}
${SKY_SPACE}
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunGlow;
uniform vec3 uSunSkyDir;
uniform vec3 uMoonDir;
uniform float uStars;
uniform float uNight;
uniform float uTime;
uniform float uRain;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform vec3 uCloudShade;
${NUAGES_LIRE}
// éclairs rouges de la tornade (tornade.js) : lueur du ciel dans sa direction
uniform float uEclair;
uniform vec3 uEclairPos;
// voûte nocturne (lot « ciel » : voute, vie, nettete)
uniform float uVoute;
uniform float uVie;
uniform float uNettete;
uniform sampler2D uVouteTex;
uniform mat3 uVouteRot;
uniform float uVouteGraine;
uniform float uPxAngle;
uniform vec3 uEtCol[3];
uniform vec4 uBerger;
uniform vec3 uFilA;
uniform vec3 uFilB;
uniform vec2 uFilT;
// grandes galaxies (voute.js, portraits de nuitCeleste.js) : deux axes tangents divisés par le rayon, portrait et force
#define GALAXIES ${GALAXIES.length}
uniform sampler2D uGalTex;
uniform vec3 uGalD[GALAXIES];
uniform vec3 uGalX[GALAXIES];
uniform vec3 uGalY[GALAXIES];
uniform vec2 uGalP[GALAXIES];
${AURORE_LIRE}
varying vec3 vDir;

vec3 galaxies(vec3 v) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < GALAXIES; i++) {
    if (dot(v, uGalD[i]) < 0.9) continue;
    vec2 q = vec2(dot(v, uGalX[i]), dot(v, uGalY[i]));
    if (max(abs(q.x), abs(q.y)) >= 1.0) continue;
    // niveau réduit choisi à la main : un pixel du ciel couvre tant de points du portrait
    float lod = max(log2(256.0 * uPxAngle * length(uGalX[i])), 0.0);
    c += textureLod(uGalTex, vec2((q.x * 0.5 + 0.5 + uGalP[i].x) / 3.0, q.y * 0.5 + 0.5), lod).rgb * uGalP[i].y;
  }
  return c;
}

// Une couche d'étoiles : au plus une étoile par cellule d'une grille posée sur la sphère de rayon n,
// gardée seulement si elle tombe loin des bords de sa cellule (jamais coupée). Rayon en pixels (taille
// d'un pixel : uPxAngle), apparition par éclat quand uStars monte (heure bleue), touche à 4 branches pour
// les plus brillantes. Renvoie la couleur prémultipliée et son opacité ; masque : détail à garder net.
vec4 etoiles(vec3 v, float n, float proba, float densite, float rMax, float bMin, float h, inout float masque) {
  vec3 cell = floor(v * n);
  float g = uVouteGraine;
  if (hash13(cell + g) > proba * densite) return vec4(0.0);
  vec3 sp = vec3(hash13(cell + 1.7 + g), hash13(cell + 3.1 + g), hash13(cell + 5.3 + g)) * 0.5 + 0.25;
  vec3 sd = normalize(cell + sp);
  vec3 q = sd * n - cell;
  if (any(lessThan(q, vec3(0.2))) || any(greaterThan(q, vec3(0.8)))) return vec4(0.0);
  // beaucoup d'étoiles faibles, quelques brillantes
  float b = mix(bMin, 1.0, pow(hash13(cell + 7.9 + g), 2.5));
  float seuil = (1.0 - b) * 0.85;
  float vis = smoothstep(seuil, seuil + 0.2, uStars);
  if (vis <= 0.0) return vec4(0.0);
  float marge = 0.2 / (n * uPxAngle);
  float r = min(mix(0.5, rMax, b) * mix(1.0, 0.62, uStyle), marge - 0.9);
  vec3 o = v - sd;
  float dpx = length(o) / uPxAngle;
  float s = smoothstep(r + 0.9, max(r - 0.7, 0.0), dpx);
  // branches : en peint seulement, une vraie étoile n'en a pas
  if (b > 0.75 && marge > 3.0 && uStyle < 0.5) {
    vec3 t1 = normalize(cross(sd, abs(sd.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec2 p = vec2(dot(o, t1), dot(o, cross(sd, t1))) / uPxAngle;
    float L = min(r * 3.2, marge - 0.5);
    float br = max(exp(-p.y * p.y * 1.6) * smoothstep(L, 0.0, abs(p.x)), exp(-p.x * p.x * 1.6) * smoothstep(L, 0.0, abs(p.y)));
    s = max(s, br * smoothstep(0.75, 1.0, b) * 0.8);
  }
  // scintillement doux, plus fort près de l'horizon
  float ph = hash13(cell + 11.3 + g) * 6.2831;
  float amp = uVie * mix(0.5, 0.15, smoothstep(0.0, 0.35, h));
  float tw = 1.0 + amp * (0.6 * sin(uTime * (1.7 + b * 2.6) + ph) + 0.4 * sin(uTime * 4.7 + ph * 3.0));
  float c = hash13(cell + 13.7 + g);
  vec3 tint = c < 0.4 ? uEtCol[0] : c < 0.82 ? uEtCol[1] : uEtCol[2];
  float a = clamp(s * vis * (0.4 + 0.75 * b) * tw, 0.0, 1.0);
  masque = max(masque, a);
  return vec4(tint * a, a);
}

// AIR PEINT : dégradé brossé en couleurs d'affichage, grand disque, croissant de lune
vec3 airPeint(vec3 d, inout float masque) {
  float h = d.y;
  float az = atan(d.z, d.x);
  // traits horizontaux comme des coups de brosse
  float stroke = fbm(vec2(az * 2.5, h * 9.0) + vec2(uTime * 0.004, 0.0));
  float stroke2 = vnoise(vec2(az * 9.0, h * 40.0));
  float hh = h + (stroke - 0.5) * 0.06 + (stroke2 - 0.5) * 0.012;
  // DÉGRADÉ EN PROFONDEUR (23/11) : horizon lumineux, bleu du milieu, zénith plus profond et plus saturé ;
  // une bande à peine cyan au-dessus de l'horizon ; le ciel s'éclaircit du côté du soleil et se creuse à
  // l'opposé (diffusion) ; avant, le bleu du haut était atteint dès 12° et tout le reste était un aplat
  float jourS = 1.0 - uNight;
  vec3 zenith = mix(uSkyTop, uSkyTop * uSkyTop * 1.25, 0.45 * jourS);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(smoothstep(-0.01, 0.3, hh), 0.75));
  col = mix(col, zenith, smoothstep(0.22, 0.95, hh));
  col = mix(col, col * vec3(0.95, 1.03, 1.05), smoothstep(0.02, 0.1, hh) * smoothstep(0.38, 0.12, hh) * 0.7 * jourS);
  float sd = dot(d, uSunSkyDir);
  col *= 1.0 + (0.07 * smoothstep(0.2, 1.0, sd) - 0.06 * smoothstep(0.0, -0.9, sd) * smoothstep(0.0, 0.5, hh)) * jourS;
  // bande chaude du côté du soleil près de l'horizon
  float sunAmt = max(dot(d, uSunSkyDir), 0.0);
  float horizonBand = smoothstep(0.16, -0.01, hh);
  col = mix(col, uSunGlow, horizonBand * pow(sunAmt, 1.5) * 0.6 * (1.0 - uNight * 0.8));
  // L'ASTRE (d'après le ciel de l'utilisateur, ciel.js) : le rendu est en 8 bits, rien ne dépasse le blanc ;
  // le disque est donc le seul blanc franc du ciel, et tout ce qui l'entoure reste en dessous, plus chaud et
  // plus saturé (halo serré, puis halo large) : c'est l'écart qui le fait briller. Bas sur l'horizon, il
  // rougit et ses halos s'élargissent. Les rayons et le voile sont ajoutés après la peinture (post.js).
  float jour = (1.0 - uNight) * (1.0 - uRain * 0.8);
  float soleilBas = smoothstep(0.45, 0.0, uSunSkyDir.y);
  vec3 astre = mix(vec3(1.0, 0.95, 0.84), uSunGlow * vec3(1.05, 0.88, 0.72) + vec3(0.05, 0.02, 0.0), soleilBas * 0.85);
  // halos : mêlés au ciel (et non ajoutés : ils ne montent jamais au blanc), saturés et plus chauds que le
  // disque. Large : l'air chargé de lumière sur des dizaines de degrés ; serré : la couronne.
  vec3 haloCol = mix(uSunGlow, astre, 0.35) * vec3(1.0, 0.94, 0.86);
  float lhc = dot(haloCol, vec3(0.299, 0.587, 0.114));
  haloCol *= min(1.0, 0.8 / max(lhc, 1e-3));
  col = mix(col, haloCol, clamp(pow(sunAmt, mix(12.0, 6.0, soleilBas)) * mix(0.42, 0.6, soleilBas), 0.0, 1.0) * jour);
  col = mix(col, haloCol * 1.04, clamp(pow(sunAmt, mix(220.0, 130.0, soleilBas)) * 0.9, 0.0, 1.0) * jour);
  // disque net (bord anticrénelé au pixel près), blanc au cœur, assombri et réchauffé vers le bord
  float ang = acos(clamp(dot(d, uSunSkyDir), -1.0, 1.0));
  const float RAYON_SOLEIL = 0.036;
  float disc = smoothstep(RAYON_SOLEIL + uPxAngle * 1.2, RAYON_SOLEIL - uPxAngle * 1.2, ang) * jour;
  vec3 coeur = mix(vec3(1.0, 0.995, 0.97), astre, soleilBas * 0.35);
  vec3 discCol = mix(coeur, coeur * vec3(1.0, 0.93, 0.84), smoothstep(0.45, 1.0, ang / RAYON_SOLEIL) * 0.55);
  col = mix(col, discCol, disc);
  // gardé net après la peinture, comme les étoiles (alpha des normales, repris par la composition)
  masque = max(masque, disc);
  // lune (croissant)
  float moonAmt = dot(d, uMoonDir);
  float moon = smoothstep(0.99955, 0.9997, moonAmt);
  vec3 offs = normalize(uMoonDir + vec3(0.009, 0.006, 0.0));
  float bite = smoothstep(0.99955, 0.9997, dot(d, offs));
  col = mix(col, vec3(1.0, 0.97, 0.86), moon * (1.0 - bite * 0.9) * uNight);
  return col + vec3(0.6, 0.7, 1.0) * pow(max(moonAmt, 0.0), 80.0) * 0.3 * uNight;
}

// épaisseur d'air traversée selon la hauteur (Kasten et Young) : 1 au zénith, 38 à l'horizon
float masseAir(float h) {
  float e = max(asin(clamp(h, -1.0, 1.0)), 0.0);
  return 1.0 / (sin(e) + 0.50572 * pow(e * 57.29578 + 6.07995, -1.6364));
}
float henyey(float c, float g) { return (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * c, 1e-4), 1.5); }
float soleilBas() { return smoothstep(0.42, -0.02, uSunSkyDir.y); }

// AIR RÉALISTE (lumière linéaire) : du zénith (air mince, bleu profond) à l'horizon (air épais, presque blanc) selon
// l'épaisseur traversée. Le jour, le bleu se charge le premier, puis le vert, puis le rouge ; au crépuscule, la
// lumière arrive déjà rougie : l'ordre s'inverse et donne l'orange, le pêche, le mauve puis le bleu.
vec3 airReel(vec3 d) {
  float jour = 1.0 - uNight;
  float bas = soleilBas();
  float creux = 1.0 - uRain * 0.75;
  float m = masseAir(d.y);
  vec3 beta = mix(vec3(0.085, 0.14, 0.32), vec3(0.11, 0.08, 0.07), bas * creux);
  vec3 f = 1.0 - exp(-beta * (m - 1.0));
  vec3 zenith = versLin(uSkyTop) * mix(mix(vec3(0.36, 0.4, 0.6), vec3(0.34, 0.48, 0.66), bas), vec3(0.44, 0.47, 0.37), uNight);
  vec3 horizon = versLin(uSkyHorizon) * mix(mix(vec3(0.9, 0.9, 1.04), vec3(0.95), bas), vec3(0.72, 0.7, 0.6), uNight);
  // côté de l'astre : l'horizon s'embrase ; à l'opposé : bande rosée (ceinture de Vénus) sur l'ombre bleue de la Terre
  float az = dot(normalize(d.xz + 1e-5), normalize(uSunSkyDir.xz + 1e-5));
  float tw = bas * creux * smoothstep(0.95, 0.35, uNight);
  horizon = mix(horizon, versLin(uSunGlow) * vec3(1.25, 0.95, 0.7), tw * pow(az * 0.5 + 0.5, 3.0) * 0.85);
  float anti = tw * smoothstep(0.1, -0.9, az);
  vec3 gris = vec3(dot(horizon, vec3(0.3333)));
  horizon = mix(horizon, gris * vec3(1.15, 0.82, 1.0), anti * 0.6);
  vec3 col = mix(zenith, horizon, f);
  col = mix(col, gris * vec3(0.5, 0.58, 0.95), anti * smoothstep(0.09, 0.0, d.y) * smoothstep(0.12, -0.02, uSunSkyDir.y) * 0.7);
  // brume éclairée autour du soleil : diffusion vers l'avant, plus forte quand l'air est épais
  float c = dot(d, uSunSkyDir);
  float hg = henyey(c, 0.76) * 0.028 + henyey(c, 0.93) * 0.0035;
  vec3 teinte = mix(versLin(uSunColor), versLin(uSunGlow), 0.25 + 0.65 * bas);
  col += teinte * hg * mix(0.35, 1.0, 1.0 - exp(-0.25 * m)) * mix(0.75, 1.1, bas) * smoothstep(0.9, 0.2, uNight) * (1.0 - uRain * 0.85);
  return col;
}

// le soleil : petit disque bien plus clair que le blanc (le halo de la composition l'épanouit), rougi par l'air
vec3 soleilReel(vec3 d) {
  const float R = 0.0135;
  float a = length(d - uSunSkyDir);
  float disque = smoothstep(R + uPxAngle, R - uPxAngle, a);
  if (disque <= 0.0) return vec3(0.0);
  float mu = sqrt(max(1.0 - (a * a) / (R * R), 0.0));
  vec3 ext = exp(-vec3(0.008, 0.034, 0.1) * (masseAir(uSunSkyDir.y) - 1.0));
  return ext * (0.45 + 0.55 * mu) * 22.0 * disque * smoothstep(0.85, 0.4, uNight) * (1.0 - uRain);
}

// la lune : une boule éclairée de côté, mers sombres, cratères, lumière cendrée sur la part d'ombre
vec4 luneReelle(vec3 d) {
  const float R = 0.021;
  vec3 dr = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir));
  vec3 ha = cross(uMoonDir, dr);
  vec2 p = vec2(dot(d, dr), dot(d, ha)) / R;
  float r = length(p);
  if (dot(d, uMoonDir) < 0.9 || r > 1.1) return vec4(0.0);
  float bord = smoothstep(1.0 + uPxAngle / R, 1.0 - uPxAngle / R, r);
  vec3 n = vec3(p, sqrt(max(1.0 - r * r, 0.0)));
  vec2 q = n.xy * (1.0 + 0.35 * (1.0 - n.z));
  float mers = smoothstep(0.44, 0.62, fbm(q * 1.7 + vec2(3.1, 8.4)));
  float grain = fbm(q * 7.0 + 20.0);
  float lit = smoothstep(-0.03, 0.4, dot(n, normalize(vec3(0.72, 0.28, 0.5))) + (grain - 0.45) * 0.12);
  float alb = mix(1.0, 0.5, mers) * (0.78 + 0.45 * grain);
  vec3 col = vec3(1.0, 0.95, 0.85) * alb * lit * 0.8 + vec3(0.02, 0.03, 0.055);
  return vec4(col, bord);
}

// NUAGES : les parts de lumière de la carte prennent la couleur de l'heure (linéaire, multipliées par l'opacité)
vec3 couleurNuages(vec4 n, vec3 d, vec3 air) {
  float bas = soleilBas();
  bool lune = uSunSkyDir.y <= -0.1;
  float nuit = smoothstep(0.35, 0.9, uNight);
  vec3 sol = mix(versLin(uSunColor), versLin(uSunGlow) * vec3(1.1, 1.1, 0.9), bas * 0.8);
  sol *= mix(1.0, 0.28, smoothstep(0.05, 0.55, uNight));
  if (lune) sol = vec3(0.07, 0.09, 0.15);
  float c = dot(d, lune ? uMoonDir : uSunSkyDir);
  // phase : bords argentés vers l'astre, masse plus claire soleil dans le dos
  float ph = min(henyey(c, 0.78) * 0.45 + henyey(c, -0.25) * 0.55, 7.0);
  vec3 ciel = mix(versLin(uSkyAmbient), versLin(uSkyTop), 0.45) * mix(0.6, 0.28, nuit);
  // averse : plus de bleu ni de soleil, une masse grise plus claire là où elle s'amincit
  ciel = mix(ciel, vec3(dot(ciel, vec3(0.3333))) * vec3(0.94, 1.0, 1.08), uRain * 0.9);
  // l'aurore éclaire les nuages par en dessus et au travers
  if (uAurore > 0.004) ciel += lireAurore(normalize(vec3(d.x, max(d.y, 0.0) + 0.22, d.z))) * uAurore * 0.16;
  vec3 col = sol * (n.r * (0.35 + 0.6 * ph) * (1.0 - uRain * 0.6) + n.g * mix(0.48, 0.66, uRain)) + ciel * n.b;
  col *= mix(vec3(1.0), vec3(0.66, 0.69, 0.74), uRain);
  // au loin, la couche se fond dans l'air
  float D = nuDist(max(d.y, 0.0005), uNuPos.y, NU_MILIEU);
  return mix(col, air * n.a, 1.0 - exp(-D / 30000.0));
}
vec3 versAffichage(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

// une étoile s'ajoute à la lumière du ciel en réaliste, se pose dessus en peint
vec3 poserEtoile(vec3 col, vec4 e, float bas) {
  return uStyle > 0.5 ? col + e.rgb * e.rgb * bas * 1.1 : col * (1.0 - e.a * bas) + e.rgb * bas;
}

void main() {
  float masque = 0.0;
  vec3 d = toSkySpace(normalize(vDir));
  float h = d.y;
  bool reel = uStyle > 0.5;
  float moonAmt = dot(d, uMoonDir);
  vec3 air = airReel(d);
  vec3 col = reel ? air : airPeint(d, masque);
  // voûte : voie lactée et nébuleuses (carte précalculée, peinte avec le reste), étoiles nettes
  if (uVoute > 0.5 && uStars > 0.01 && h > -0.02) {
    vec3 v = uVouteRot * d;
    vec4 carte = texture(uVouteTex, vec2(atan(v.z, v.x) / 6.2831853 + 0.5, asin(clamp(v.y, -1.0, 1.0)) / 3.1415927 + 0.5));
    // la lune et le bas du ciel pâlissent la voie lactée
    float lune = 1.0 - 0.6 * pow(max(moonAmt, 0.0), 6.0);
    float voile = uStars * smoothstep(0.0, 0.16, h) * lune;
    col += (reel ? carte.rgb * carte.rgb * 1.5 : carte.rgb * 0.8) * voile;
    vec3 gal = galaxies(v);
    col += (reel ? gal * 0.36 : gal * 0.5) * voile;
    float densite = mix(0.35, 4.0, carte.a);
    float bas = smoothstep(0.0, 0.06, h);
    vec4 e = etoiles(v, 120.0, 0.1, densite, 0.9, 0.0, h, masque);
    col = poserEtoile(col, e, bas);
    e = etoiles(v, 50.0, 0.12, densite, 1.6, 0.25, h, masque);
    col = poserEtoile(col, e, bas);
    e = etoiles(v, 22.0, 0.14, min(densite, 1.5), 2.4, 0.55, h, masque);
    col = poserEtoile(col, e, bas);
    masque *= bas;
  }
  // étoile du berger : planète brillante au-dessus du soleil couché (ou levant)
  float berger = uBerger.w * uVie;
  if (berger > 0.0) {
    float dpx = length(d - uBerger.xyz) / uPxAngle;
    float a = (smoothstep(3.2, 1.6, dpx) + exp(-dpx * 0.18) * 0.22) * berger;
    col = mix(col, vec3(1.0, 0.97, 0.9), clamp(a, 0.0, 1.0));
    masque = max(masque, smoothstep(3.2, 1.6, dpx) * berger);
  }
  // étoile filante : tête claire, traînée peinte qui s'affine (uFilT : avancée, intensité)
  if (uFilT.y > 0.0 && h > 0.0) {
    vec3 nf = normalize(cross(uFilA, uFilB));
    float tot = acos(clamp(dot(uFilA, uFilB), -1.0, 1.0));
    vec3 pr = normalize(d - nf * dot(d, nf));
    float sf = atan(dot(cross(uFilA, pr), nf), dot(uFilA, pr)) / tot;
    float tete = min(uFilT.x, 1.0);
    float queue = uFilT.x - 0.45;
    float le = clamp((sf - queue) / max(tete - queue, 1e-3), 0.0, 1.0) * step(queue, sf) * step(sf, tete);
    float w = mix(0.3, 1.3, le);
    float a = le * le * smoothstep(w + 0.9, 0.0, abs(dot(d, nf)) / uPxAngle) * uFilT.y;
    col = mix(col, vec3(1.0, 0.96, 0.88), a);
    masque = max(masque, a);
  }
  // étoiles d'avant la voûte (voute = 0)
  if (uVoute < 0.5 && uStars > 0.01 && h > 0.0) {
    vec3 p = d * 160.0;
    vec3 cell = floor(p);
    vec3 f = fract(p);
    float hs = hash13(cell);
    if (hs > 0.972) {
      vec3 sp = vec3(hash13(cell + 1.7), hash13(cell + 3.1), hash13(cell + 5.3)) * 0.6 + 0.2;
      float s = smoothstep(0.18, 0.0, length(f - sp));
      float tw = 0.6 + 0.4 * sin(uTime * (1.5 + hs * 3.0) + hs * 50.0);
      float st = s * tw * uStars * smoothstep(0.0, 0.05, h);
      col += vec3(1.0, 0.95, 0.85) * st;
      masque = max(masque, min(st, 1.0));
    }
  }
  vec3 astre = vec3(0.0);
  // astres du rendu réaliste (l'air peint porte déjà les siens)
  if (reel) {
    vec4 lu = luneReelle(d);
    float vis = smoothstep(0.25, 0.8, uNight);
    col = mix(col, max(col, lu.rgb * 1.7), lu.a * vis);
    col += vec3(0.5, 0.62, 0.95) * (pow(max(moonAmt, 0.0), 900.0) * 0.3 + pow(max(moonAmt, 0.0), 60.0) * 0.075) * uNight * (1.0 - uRain);
    astre = soleilReel(d);
  }
  // aurore boréale : devant les étoiles, derrière les nuages ; l'air épais de l'horizon l'affaiblit
  if (uAurore > 0.004 && h > 0.0) {
    vec3 aur = lireAurore(d) * uAurore * smoothstep(0.0, 0.1, h);
    col += reel ? aur : sqrt(aur) * 0.6;
  }
  // nuages devant les astres : une masse épaisse les cache, un voile les laisse passer
  vec4 n = lireNuages(d);
  // nuit claire : les voiles se dissipent, seules les masses passent devant le ciel
  n *= mix(1.0, smoothstep(0.12, 0.85, n.a) * 0.94, smoothstep(0.5, 0.95, uNight) * (1.0 - uRain));
  if (n.a > 0.0) {
    vec3 cn = couleurNuages(n, d, air);
    col = reel ? col * (1.0 - n.a) + cn : mix(col, mix(versAffichage(cn / n.a * 0.95), uCloudShade, smoothstep(0.35, 0.9, uNight) * 0.5), n.a);
    masque *= (1.0 - n.a) * (1.0 - n.a);
    // opacité gardée dans l'alpha du tampon couleur : les rayons de l'astre (ASTRE_FRAG) s'y éteignent
    gAmbiant = n.a;
    float p = 1.0 - n.a;
    astre *= p * p * p;
  }
  col += astre;
  // lueur rouge des éclairs de la tornade : large halo dans sa direction, plus fort près de l'horizon
  if (uEclair > 0.001) {
    float vE = max(dot(normalize(vDir), normalize(uEclairPos - cameraPosition)), 0.0);
    col += (reel ? vec3(1.0, 0.03, 0.015) : vec3(1.0, 0.15, 0.1)) * uEclair * (pow(vE, 10.0) * 0.45 + pow(vE, 60.0) * 0.5);
  }
  // sous l'horizon : brume marine
  col = mix(col, reel ? airReel(vec3(d.x, 0.0, d.z)) : uSkyHorizon * vec3(0.94, 0.97, 1.0), smoothstep(0.0, -0.05, h));
  // tramage d'un quart de niveau : pas de paliers dans les grands dégradés (en réaliste, la composition s'en charge)
  if (reel) {
    gLineaire = 1.0;
    col *= uHdrCiel;
  } else col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  // détails fins marqués dans l'alpha des normales (≤ 0,2 : sous le seuil des contours) ; la composition
  // les reprend nets, après la peinture
  writeGBuffer(col, -normalize(vDir), 0.0, clamp(masque, 0.0, 1.0) * 0.2 * uNettete);
}
`;

// ---------------------------------------------------------------------------
// Carte de la voûte, calculée une fois au chargement (équirectangulaire, espace voûte) : RGB = lueur
// de la voie lactée, des nébuleuses et des amas (à ajouter au ciel), A = densité d'étoiles
// ---------------------------------------------------------------------------
const VOUTE_FRAG = /* glsl */ `
${NOISE}
uniform vec3 uGal;
uniform vec3 uGalC;
uniform vec3 uBruit;
uniform vec4 uNeb[5];
uniform vec3 uNebCol[5];
uniform vec4 uAmas[6];
varying vec2 vUv;
float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm3(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise3(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return s;
}
void main() {
  float lon = (vUv.x - 0.5) * 6.2831853;
  float lat = (vUv.y - 0.5) * 3.1415927;
  vec3 v = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  // bande galactique ondulée, plus large et plus claire vers le centre
  float g = dot(v, uGal) + (fbm3(v * 3.0 + uBruit) - 0.5) * 0.12;
  float coeur = pow(max(dot(v, uGalC), 0.0), 3.0);
  float largeur = 0.12 + 0.1 * coeur;
  float bande = exp(-g * g / (largeur * largeur));
  float nuees = fbm3(v * 9.0 + uBruit.yzx);
  float fines = fbm3(v * 30.0 + uBruit.zxy);
  float lueur = bande * (0.2 + 1.5 * nuees * nuees + 0.55 * (fines - 0.4)) * (0.62 + 0.9 * coeur);
  // bandes de poussière : filaments sombres le long du milieu de l'arche
  float poussiere = exp(-pow((g - 0.025 * coeur) / 0.055, 2.0)) * smoothstep(0.34, 0.56, fbm3(v * 7.0 + uBruit.zxy) + (fines - 0.5) * 0.35);
  lueur *= 1.0 - 0.86 * poussiere;
  // bras bleus, coeur doré, bords violets ; nurseries roses semées le long de la bande
  vec3 teinteL = mix(mix(vec3(0.5, 0.66, 1.0), vec3(0.72, 0.5, 1.0), smoothstep(0.03, 0.16, abs(g))), vec3(1.0, 0.76, 0.58), coeur * smoothstep(0.2, 0.0, abs(g)));
  vec3 col = max(lueur, 0.0) * teinteL * 0.95;
  col += vec3(1.0, 0.3, 0.58) * bande * smoothstep(0.58, 0.74, fbm3(v * 13.0 + uBruit.yxz)) * 0.55 * (1.0 - 0.6 * poussiere);
  // nébuleuses pastel : nuées bosselées
  for (int i = 0; i < 5; i++) {
    float dd = 1.0 - dot(v, uNeb[i].xyz);
    float r = uNeb[i].w;
    float f = exp(-dd * 2.0 / (r * r));
    float forme = smoothstep(0.25, 0.75, fbm3(v * 16.0 + float(i) * 7.3 + uBruit));
    col += uNebCol[i] * f * (0.25 + forme) * 0.22;
  }
  float densite = 0.3 + 1.6 * bande * (0.4 + nuees) * (1.0 - 0.7 * poussiere);
  // amas : beaucoup d'étoiles serrées, lueur douce
  for (int i = 0; i < 6; i++) {
    float dd = 1.0 - dot(v, uAmas[i].xyz);
    float f = exp(-dd * 2.0 / (uAmas[i].w * uAmas[i].w));
    densite += f * 3.5;
    col += vec3(0.86, 0.88, 1.0) * f * 0.12;
  }
  gl_FragColor = vec4(col, clamp(densite / 4.0, 0.0, 1.0));
}
`;

// Prépare la carte de la voûte (une passe de shader dans une cible de 2048 × 1024)
function preparerVoute(renderer, voute) {
  const rt = new THREE.WebGLRenderTarget(2048, 1024, { depthBuffer: false, generateMipmaps: false });
  rt.texture.wrapS = THREE.RepeatWrapping;
  rt.texture.minFilter = THREE.LinearFilter;
  rt.texture.magFilter = THREE.LinearFilter;
  const v3 = (a) => new THREE.Vector3(...a);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uGal: { value: v3(voute.galaxie) },
      uGalC: { value: v3(voute.centre) },
      uBruit: { value: v3(voute.bruit) },
      uNeb: { value: voute.nebuleuses.map((n) => new THREE.Vector4(...n.dir, n.rayon)) },
      uNebCol: { value: voute.nebuleuses.map((n) => new THREE.Color(n.couleur).multiplyScalar(n.force)) },
      uAmas: { value: voute.amas.map((a) => new THREE.Vector4(...a.dir, a.rayon)) },
    },
    vertexShader: FS_VERT,
    fragmentShader: VOUTE_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(prev);
  mat.dispose();
  quad.geometry.dispose();
  return rt;
}

// repère d'une galaxie sur la voûte : centre, axes tangents divisés par le rayon (le petit axe aussi par
// l'inclinaison), portrait et force
function axesGalaxie(g) {
  const d = new THREE.Vector3(...versVoute(g.az, g.el));
  const haut = new THREE.Vector3(...versVoute(g.az, g.el + 1)).sub(d);
  haut.addScaledVector(d, -haut.dot(d)).normalize();
  const cote = new THREE.Vector3().crossVectors(haut, d);
  const t = THREE.MathUtils.degToRad(g.tour);
  const r = Math.sin(THREE.MathUtils.degToRad(g.rayon));
  const x = cote.clone().multiplyScalar(Math.cos(t)).addScaledVector(haut, Math.sin(t));
  const y = haut.clone().multiplyScalar(Math.cos(t)).addScaledVector(cote, -Math.sin(t));
  return { d, x: x.divideScalar(r), y: y.divideScalar(r * g.incl), p: new THREE.Vector2(g.portrait, g.force) };
}

export class Sky {
  constructor() {
    this.group = new THREE.Group();
    const geo = new THREE.SphereGeometry(900, 48, 24);
    // nuages en volume : calculés par le pipeline au début de chaque image (Pipeline.nuages)
    this.nuages = new Nuages();
    this.voute = genererVoute();
    this.aurores = new Aurores();
    const gal = GALAXIES.map(axesGalaxie);
    const mat = new THREE.ShaderMaterial({
      name: 'sky',
      glslVersion: THREE.GLSL3,
      uniforms: {
        ...U,
        ...this.nuages.u,
        uVouteTex: { value: null },
        uVouteRot: { value: new THREE.Matrix3() },
        uVouteGraine: { value: this.voute.etoiles },
        uPxAngle: { value: 0.001 },
        uEtCol: { value: ETOILES_COULEURS.map((c) => new THREE.Color(c)) },
        uFilA: { value: new THREE.Vector3(1, 0, 0) },
        uFilB: { value: new THREE.Vector3(0, 1, 0) },
        uFilT: { value: new THREE.Vector2(0, 0) },
        uGalTex: { value: null },
        uGalD: { value: gal.map((x) => x.d) },
        uGalX: { value: gal.map((x) => x.x) },
        uGalY: { value: gal.map((x) => x.y) },
        uGalP: { value: gal.map((x) => x.p) },
      },
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);
    // repère du pôle céleste : est (a) et point haut de l'équateur céleste au sud (c)
    const p = new THREE.Vector3(...this.voute.pole);
    this.pole = p;
    this.poleA = new THREE.Vector3().crossVectors(p, new THREE.Vector3(0, 1, 0)).normalize();
    this.poleC = new THREE.Vector3().crossVectors(this.poleA, p);
    this.filante = { t: -1, dur: 1, attente: 8 + Math.random() * 20 };
  }

  // carte de la voûte et bruits des nuages : une fois, au chargement (renderer prêt)
  prepare(renderer) {
    if (this.vouteRT) return;
    const avant = renderer.getRenderTarget();
    this.nuages.preparer(renderer);
    renderer.setRenderTarget(avant);
    this.vouteRT = preparerVoute(renderer, this.voute);
    this.dome.material.uniforms.uVouteTex.value = this.vouteRT.texture;
    this.galaxiesRT = peindreGalaxies(renderer);
    this.dome.material.uniforms.uGalTex.value = this.galaxiesRT.texture;
  }

  // la voûte tourne autour du pôle céleste au fil des heures (un tour par jour canonique)
  tourneVoute(heure) {
    const th = (heure / 24) * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    const a = this.poleA;
    const b = this.poleC;
    const p = this.pole;
    const e1 = [a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s];
    const e3 = [-a.x * s + b.x * c, -a.y * s + b.y * c, -a.z * s + b.z * c];
    this.dome.material.uniforms.uVouteRot.value.set(...e1, p.x, p.y, p.z, ...e3);
  }

  // étoile filante rare (une toutes les 8 à 26 s), seulement la nuit et avec le réglage « vie »
  filantes(dt) {
    const f = this.filante;
    const u = this.dome.material.uniforms;
    if (f.t < 0) {
      f.attente -= dt;
      if (f.attente > 0 || U.uStars.value < 0.5 || U.uVie.value < 0.5) return;
      const az = Math.random() * Math.PI * 2;
      const el = 0.45 + Math.random() * 0.6;
      const a = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
      // vers le bas, un peu de biais
      const az2 = az + (Math.random() - 0.5) * 0.5;
      const el2 = el - 0.12 - Math.random() * 0.14;
      u.uFilA.value.copy(a);
      u.uFilB.value.set(Math.cos(az2) * Math.cos(el2), Math.sin(el2), Math.sin(az2) * Math.cos(el2));
      f.t = 0;
      f.dur = 0.7 + Math.random() * 0.5;
      f.attente = 8 + Math.random() * 18;
    }
    f.t += dt / f.dur;
    if (f.t >= 1.45) {
      f.t = -1;
      u.uFilT.value.set(0, 0);
      return;
    }
    u.uFilT.value.set(f.t, Math.sin(Math.min(f.t / 1.45, 1) * Math.PI));
  }

  update(camera, dt, heure = 0) {
    this.dome.position.copy(camera.position);
    this.dome.material.uniforms.uPxAngle.value = THREE.MathUtils.degToRad(camera.fov) / window.innerHeight;
    this.tourneVoute(heure);
    this.filantes(dt);
    this.aurores.update(dt);
    // temps de dérive des nuages (s) : plus vite sous l'averse
    U.uCloudRot.value += dt * (1 + U.uRain.value * 0.8);
    majOmbresNuages();
  }
}

// Calcule l'angle (radians) dont l'horizon du rouleau plonge sous l'horizontale
export function computeHorizonDip(camera, origin, forward, curvature) {
  let best = -Infinity;
  const cx = camera.position.x;
  const cy = camera.position.y;
  const cz = camera.position.z;
  for (let s = 0; s <= 3000; s += s < 80 ? 1.5 : s < 600 ? 8 : 40) {
    const px = origin.x + forward.x * s;
    const pz = origin.z + forward.y * s;
    const py = -curvature * s * s;
    const hd = Math.hypot(px - cx, pz - cz);
    const el = Math.atan2(py - cy, hd);
    if (el > best) best = el;
  }
  return Math.max(0, -best);
}

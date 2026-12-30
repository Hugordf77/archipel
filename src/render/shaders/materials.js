import * as THREE from 'three';
import { U, nextId } from '../../core/globals.js';
import { NOISE, PAINT, HERBE, FAMILLE, CURVE, WIND, SHADOW, TOON, MRT_OUT, STYLE } from './chunks.js';
import { ROCHE_FALAISE } from './roche.js';
import { TERRE } from './terre.js';
import { LITIERE } from './litiere.js';
import { GLSL_SABLE } from './sable.js';
import { CHEVEUX_VERT, CHEVEUX_FRAG, CHEVEUX_LUMIERE } from './cheveux.js';
import { OEIL_GLSL } from './oeil.js';
import { VISAGE_GLSL, VISAGE_SOMMET, BOUCHE_GLSL } from './visage.js';
import { PEAU_GLSL } from './peau.js';
import { matieresTextures } from '../textures.js';
import { CATALOGUE } from '../catalogueMatieres.gen.js';

// ---------------------------------------------------------------------------
// Matériau toon générique (décors, terrain, personnages)
// ---------------------------------------------------------------------------
// Bascule des arbres entre la version proche (feuilles une à une, arbresProches.js) et la version forêt
// (touffes) : décidée par instance dans le shader, à la distance (horizontale) de l'arbre au joueur.
// LOD_LOIN : l'instance disparaît en deçà de uLodProche ; LOD_PROCHE : au-delà. Uniformes partagés,
// réglés par world/islands/arbresProches.js.
export const LOD_ARBRES = {
  uLodProche: { value: 0 },
  uLodCentre: { value: new THREE.Vector2(1e9, 1e9) },
};
const LOD_GLSL = /* glsl */ `
#if defined(LOD_LOIN) || defined(LOD_PROCHE)
uniform float uLodProche;
uniform vec2 uLodCentre;
// vrai si l'instance (repère m) n'est pas de cette version : ses sommets sont envoyés hors du cadre
bool horsLod(mat4 m) {
  float dl = distance(m[3].xz, uLodCentre);
  #ifdef LOD_LOIN
  return dl < uLodProche;
  #else
  return dl >= uLodProche;
  #endif
}
#endif
`;
const HORS_CADRE = 'gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return;';

const toonVert = /* glsl */ `
${CURVE}
${WIND}
${LOD_GLSL}
uniform float uWindAmount;
uniform vec3 uPlayerPos;
#ifdef CHARACTER
// matières du joueur : position et normale de la pose de dessin (les motifs suivent le tissu)
varying vec3 vPosP;
varying vec3 vNorP;
#endif
#ifdef ROCHE
// rochers : origine et échelle de l'instance, position dans le repère du modèle
varying vec3 vOrig;
varying vec3 vPosR;
varying float vSc;
#endif
#ifdef MATIERES
// matières réalistes : code de matière et part de mousse (render/builder.js, MATIERES)
attribute float aMat;
varying float vMat;
// matières procédurales : place dans la pièce (m) et occlusion de la pièce
attribute vec4 aLoc;
varying vec4 vLoc;
#endif
#ifdef ECORCE
// écorce peinte : position et normale dans le repère du modèle (projection sur deux plans verticaux)
varying vec3 vPosL;
varying vec3 vNorL;
varying float vEcorce;
#endif
#ifdef CHEVEUX
// cheveux du joueur : position rapportée à la calotte de la coupe (1 = sa surface) et sens des brins
// (de la calotte vers la pointe des mèches), porté par les os des mèches qui bougent
uniform vec3 uCapC;
uniform vec3 uCapR;
varying vec3 vCapL;
varying vec3 vBrinT;
varying float vCheveu;  // ≥ 1 : sommet des cheveux (aSway posé par la coupe, coupes/index.js)
varying vec3 vBrinL;    // sens des brins, repère de liaison (pour tracer les brins sur la mèche)
varying vec3 vNorB;     // normale, repère de liaison
varying vec3 vPosB;     // position, repère de liaison
// mèches guides : place sur la mèche, vraie tangente, bascule du détail (shaders/cheveux.js)
${CHEVEUX_VERT}
#endif
#ifdef PLIS
// plis des vêtements du joueur (22/11/2026) : aux jointures qui plient le tissu (taille, épaules, coudes,
// hanches, genoux), côté intérieur du pli. Par os : pivot (repère du modèle) et os parent de la jointure de
// l'os (w, −1 : aucune) ; axe de l'os, du pivot vers le bas du membre, et l'os enfant dont la jointure plie
// aussi les sommets de cet os (w, −1 : aucun). Réglés par Character.setAvatar.
uniform vec4 uPliOs[24];
uniform vec4 uPliAxe[24];
// pour chacune des deux jointures (celle de l'os, celle de son enfant) : distance au pivot le long du membre
// (m), côté intérieur du pli (normale · sens du pli), côté (normale · travers), flexion (≈ angle, rad)
varying vec4 vPliA;
varying vec4 vPliC;
varying float vTissu; // 1 : tissu qui se plie (Parts.on(…, tissu), aSway −1), 0 : le reste (sac, bottes…)
varying float vMatP;  // code de matière de la pièce (models/personnage/commun.js, MAT ; 0 : aucun)
#ifdef SCULPTE
// PNJ sculpté (models/pnj/vieux-villageois) : place dans l'étoffe (mailles) ou dans la mèche (mm), occlusion
attribute vec2 aFil;
attribute float aOmbre;
varying vec2 vFil;
varying float vOmbre;
#endif
#ifdef TISSU_LIBRE
attribute vec3 aRepos; // pans simulés (echarpeTissu.js) : place dans l'étoffe à plat (m), qui porte le motif
#endif
#endif
#ifdef USE_AID
attribute float aId;
varying float vId;
#endif
#if defined(USE_TINT) || defined(CHEVEUX)
attribute float aTint;
#endif
#if defined(USE_SWAY) || defined(CHEVEUX) || defined(PLIS)
attribute float aSway;
#endif
#ifdef VITRES
#if !defined(USE_TINT) && !defined(CHEVEUX)
attribute float aTint;
#endif
// vitres des bâtiments (aTint −1, posé par kit/interieur.js marquerVitres) : pièce simulée derrière le verre,
// dans le repère du modèle (position, normale, œil)
varying float vVitre;
varying vec3 vPosO;
varying vec3 vNorO;
varying vec3 vCamO;
#endif
#if defined(FACE) || defined(CARTES) || defined(OEIL)
varying vec2 vUv;
#endif
#ifdef CARTES_PERSO
// joueur à textures cuites (entities/character/persoModele.js) : place dans l'atlas, seconde teinte, métal
attribute vec2 aCarte;
attribute vec3 aSeconde;
varying vec2 vCarte;
varying vec3 vSeconde;
#ifdef PLIS
attribute float aMetal;
varying float vMetal;
#endif
#endif
#ifdef BRINS_CUITS
attribute vec4 aBrin; // sens de la mèche au repos, place le long (0 pied, 1 pointe)
varying vec4 vBrin;
#endif
#if defined(FENTES) || defined(OEIL)
varying vec3 vDroite; // axes du visage dans le monde
varying vec3 vHautV;
varying vec3 vVueL; // vers l'œil de la caméra, repère du visage
#endif
#ifdef FENTES
uniform vec3 uTeteEchelle; // du repère du maillage aux mètres affichés
uniform vec3 uTeteOrigine;
${VISAGE_GLSL}
${VISAGE_SOMMET}
#endif
#include <skinning_pars_vertex>
#if defined(PLIS) && defined(USE_SKINNING)
// jointure de l'os parent p et de l'os enfant c (pivot et axe de c), vue d'un sommet (pos, nor : repère du
// modèle) : le sens du pli est le chemin que fait l'axe de l'enfant en tournant par rapport au parent
vec4 pliJointure(float p, float c, vec3 pos, vec3 nor) {
  vec4 J = uPliOs[int(c)];
  vec3 ax = uPliAxe[int(c)].xyz;
  mat3 Rrel = mat3(bindMatrixInverse) * inverse(mat3(getBoneMatrix(p))) * mat3(getBoneMatrix(c)) * mat3(bindMatrix);
  vec3 d = Rrel * ax - ax;
  float flex = length(d);
  vec3 dedans = d / max(flex, 1e-5);
  vec3 cote = normalize(cross(ax, dedans) + vec3(1e-6));
  return vec4(dot(pos - J.xyz, ax), dot(nor, dedans), dot(nor, cote), flex);
}
#endif
#ifdef COQUES
// fourrure : la peau répétée en couches, de plus en plus loin (aCoque : 0 peau, 1 pointe des poils)
attribute float aCoque;
uniform float uPoil; // longueur des poils (m)
varying float vCoque;
varying vec3 vPosPoil; // au repos : la fourrure suit la bête
varying vec3 vNorPoil;
#endif
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vColor;
varying float vViewDist;
void main() {
  vec3 transformed = position;
  vec3 objectNormal = normal;
  #ifdef COQUES
  vCoque = aCoque;
  vPosPoil = position;
  vNorPoil = normal;
  transformed += normal * (aCoque * uPoil);
  transformed.y -= aCoque * aCoque * uPoil * 0.22; // le poids de la laine
  #endif
  #ifdef FENTES
  bougerVisage(transformed, objectNormal);
  #endif
  #ifdef CHEVEUX
  vec3 posLiaison = position;
  #endif
  #ifdef USE_SKINNING
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  #endif
  #ifdef PLIS
  vMatP = aSway < -0.5 ? -aSway : 0.0;
  // tissu, jean, tricot et laine se plient aux jointures
  vTissu = vMatP > 0.5 && vMatP < 4.5 ? 1.0 : 0.0;
  #ifdef SCULPTE
  if (vMatP > 12.5 && vMatP < 13.5) vTissu = 1.0;
  vFil = aFil;
  vOmbre = aOmbre;
  #endif
  vPliA = vec4(0.0);
  vPliC = vec4(0.0);
  #ifdef USE_SKINNING
  // l'os du sommet (Parts.build : skinIndex.x) ; sa jointure (avec son parent) et celle de son enfant
  if (vTissu > 0.5) {
    float os = skinIndex.x;
    float parent = uPliOs[int(os)].w;
    float enfant = uPliAxe[int(os)].w;
    // (une pièce continue passe d'un os à l'autre au milieu de la jointure : sans enfant, la jointure de l'os va
    // dans la même case que chez son parent, sinon les plis se coupent à la frontière)
    if (parent >= 0.0) {
      vec4 J = pliJointure(parent, os, position, normal);
      if (enfant >= 0.0) vPliA = J;
      else vPliC = J;
    }
    if (enfant >= 0.0) vPliC = pliJointure(os, enfant, position, normal);
  }
  #endif
  #endif
  #if defined(FACE) || defined(CARTES) || defined(OEIL)
  vUv = uv;
  #endif
  #ifdef CARTES_PERSO
  vCarte = aCarte;
  vSeconde = aSeconde;
  #ifdef PLIS
  vMetal = aMetal;
  #endif
  #endif
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  #ifdef BRINS_CUITS
  vec3 brinC = aBrin.xyz;
  #ifdef USE_SKINNING
  brinC = (skinMatrix * vec4(brinC, 0.0)).xyz;
  #endif
  vBrin = vec4(normalize(mat3(m) * brinC), aBrin.w);
  #endif
  #if defined(LOD_LOIN) || defined(LOD_PROCHE)
  if (horsLod(m)) { ${HORS_CADRE} }
  #endif
  #ifdef CHEVEUX
  vCapL = (posLiaison - uCapC) / uCapR;
  vCheveu = aSway;
  // sens des brins : la tangente de la mèche guide (aSway ≥ 3 : index et place, coupes/index.js MECHE_CODE ;
  // shaders/cheveux.js), l'axe d'une mèche de la coupe du chibi (aSway : tangage, aTint : lacet), ou depuis la
  // calotte
  vec3 brinL = normalize(posLiaison - uCapC);
  vMeche = vec4(0.0, 0.0, -1.0, 0.0);
  vDetail = 0.0;
  if (aSway > 2.5) {
    brinL = brinMeche(aSway, aTint, vMeche, vDetail);
  } else if (aSway > 1.001) {
    float lacet = (aTint - 0.5) * 6.2831853;
    float tangage = (aSway - 1.5) * 3.1415927;
    brinL = vec3(cos(tangage) * cos(lacet), sin(tangage), cos(tangage) * sin(lacet));
  }
  vBrinL = brinL;
  vNorB = normal;
  vPosB = posLiaison;
  #ifdef USE_SKINNING
  brinL = (skinMatrix * vec4(brinL, 0.0)).xyz;
  #endif
  vBrinT = normalize(mat3(m) * brinL);
  #endif
  #ifdef ECORCE
  vPosL = transformed;
  vNorL = objectNormal;
  vEcorce = 1.0;
  #ifdef USE_TINT
  vEcorce = aTint;
  #endif
  #endif
  vec4 wp = m * vec4(transformed, 1.0);
  #ifdef USE_WIND
  float hgt = max(position.y, 0.0);
  #ifdef USE_SWAY
  hgt = aSway;
  #endif
  wp.xyz += windOffset(wp.xyz, uWindAmount * hgt * hgt, m[3].x * 0.7 + m[3].z * 0.3 + wp.x * 0.37);
  // la végétation s'écarte doucement au passage du personnage
  vec2 dp = wp.xz - uPlayerPos.xz;
  float pd = length(dp);
  float push = smoothstep(0.9, 0.0, pd) * min(hgt * 2.2, 1.0);
  wp.xz += normalize(dp + 0.0001) * push * 0.22;
  wp.y -= push * 0.06;
  #endif
  vWorldPos = wp.xyz;
  #if defined(FENTES) || defined(OEIL)
  vDroite = normalize(mat3(m) * vec3(1.0, 0.0, 0.0));
  vHautV = normalize(mat3(m) * vec3(0.0, 1.0, 0.0));
  vVueL = inverse(mat3(m)) * (cameraPosition - wp.xyz);
  #endif
  #ifdef CHARACTER
  vPosP = position;
  vNorP = normal;
  #ifdef TISSU_LIBRE
  vPosP = aRepos;
  vNorP = vec3(0.0, 0.0, 1.0);
  #endif
  #endif
  #ifdef ROCHE
  vOrig = m[3].xyz;
  vPosR = transformed;
  vSc = length(m[0].xyz);
  #endif
  vNormalW = normalize(transpose(inverse(mat3(m))) * objectNormal);
  #ifdef VITRES
  vVitre = aTint;
  vPosO = transformed;
  vNorO = objectNormal;
  vCamO = aTint < -0.5 ? (inverse(m) * vec4(cameraPosition, 1.0)).xyz : vec3(0.0);
  #endif
  vColor = vec3(1.0);
  #ifdef USE_COLOR
  vColor = color;
  #endif
  #ifdef USE_INSTANCING_COLOR
  #ifdef USE_TINT
  vColor *= mix(vec3(1.0), instanceColor, aTint);
  #else
  vColor *= instanceColor;
  #endif
  #endif
  #ifdef USE_AID
  vId = aId;
  #endif
  #ifdef MATIERES
  vMat = aMat;
  vLoc = aLoc;
  #endif
  vec4 cp = applyCurve(wp);
  vec4 mv = viewMatrix * cp;
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

// VITRES (30/11/2026) : « interior mapping » ; le rayon de l'œil, prolongé derrière la vitre, traverse une
// pièce d'une grille de cellules du repère du modèle (3,2 m le long du mur, 2,6 m de haut à partir de 0,5 m,
// 3 m de profondeur derrière le verre) : mur du fond, murs de côté, sol de planches et tapis, plafond, un
// buffet et un cadre au fond ; couleurs tirées par pièce. Jour : lumière de la fenêtre, plus sombre au fond ;
// nuit : lampe chaude (trois pièces sur quatre), les autres dans le noir bleuté. Le verre reflète le ciel.
const VITRES_GLSL = /* glsl */ `
float hashV(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
vec3 vitre(vec3 P, vec3 No, vec3 C, vec3 Nw, vec3 Vw, float nuit, out vec3 piece) {
  const float W = 3.2;
  const float H = 2.6;
  const float D = 3.0;
  const float Y0 = 0.5;
  vec3 n = normalize(vec3(No.x, 0.0, No.z) + vec3(1e-5, 0.0, 0.0));
  vec3 t = vec3(-n.z, 0.0, n.x);
  vec3 dir = normalize(P - C);
  // repère de la vitre : u le long du mur, v hauteur, w profondeur (vers l'intérieur)
  vec3 o = vec3(dot(P, t), P.y, -dot(P, n));
  vec3 d = vec3(dot(dir, t), dir.y, -dot(dir, n));
  d.z = max(d.z, 0.02);
  float u0 = floor(o.x / W) * W;
  float v0 = Y0 + floor((o.y - Y0) / H) * H;
  float tx = ((d.x > 0.0 ? u0 + W : u0) - o.x) / (abs(d.x) > 1e-4 ? d.x : 1e-4);
  float ty = ((d.y > 0.0 ? v0 + H : v0) - o.y) / (abs(d.y) > 1e-4 ? d.y : 1e-4);
  float tz = D / d.z;
  float tt = min(tx, min(ty, tz));
  vec3 h = o + d * tt;
  vec3 cle = vec3(u0, v0, floor(o.z * 4.0) + dot(n, vec3(3.7, 0.0, 9.1)));
  float r = hashV(cle);
  float r2 = hashV(cle + 1.7);
  // murs : enduits pastel, un sur quatre en papier peint à rayures
  vec3 mur = r2 < 0.25 ? vec3(0.96, 0.8, 0.58) : r2 < 0.5 ? vec3(0.72, 0.84, 0.66) : r2 < 0.75 ? vec3(0.96, 0.72, 0.64) : vec3(0.68, 0.78, 0.92);
  float hu = (h.x - u0) / W;
  float hv = h.y - v0;
  float prof = clamp((h.z - o.z) / D, 0.0, 1.0);
  vec3 c;
  if (tt == tz) {
    // mur du fond : rayures éventuelles, buffet bas, cadre au-dessus
    c = mur * mix(1.0, 0.93 + 0.07 * step(0.5, fract(hu * 14.0)), step(0.6, r));
    float xb = 0.25 + 0.5 * r;
    if (hv < 0.85 && abs(hu - xb) < 0.17) c = vec3(0.55, 0.37, 0.25) * (hv > 0.78 ? 1.15 : 1.0);
    float xc = fract(xb + 0.45);
    if (hv > 1.35 && hv < 1.9 && abs(hu - xc) < 0.09) {
      bool bord = abs(hu - xc) > 0.07 || hv < 1.39 || hv > 1.86;
      c = bord ? vec3(0.62, 0.43, 0.27) : mix(vec3(0.55, 0.7, 0.8), vec3(0.85, 0.7, 0.45), r2);
    }
    c *= 0.88;
  } else if (tt == ty && d.y < 0.0) {
    // sol : planches dans la profondeur, tapis au milieu
    c = mix(vec3(0.6, 0.42, 0.28), vec3(0.68, 0.48, 0.32), step(0.5, fract(hu * 11.0)));
    if (abs(hu - 0.5) < 0.22 && prof > 0.25 && prof < 0.8) c = mix(vec3(0.72, 0.36, 0.32), vec3(0.4, 0.5, 0.62), r);
  } else if (tt == ty) {
    // plafond et sa poutre
    c = vec3(0.92, 0.87, 0.77) * (abs(prof - 0.5) < 0.05 ? 0.7 : 1.0);
  } else {
    // murs de côté (un peu dans l'ombre), plinthe
    c = mur * 0.82 * (hv < 0.1 ? 0.7 : 1.0);
  }
  // jour : lumière de la fenêtre, qui baisse vers le fond ; nuit : lampe au plafond, ou le noir
  float lampe = step(0.25, hashV(cle + 3.1));
  vec3 jour = vec3(1.0, 0.96, 0.9) * mix(1.0, 0.5, prof);
  // lampe au plafond, au milieu de la pièce : la lumière baisse avec la distance (dégradés sur les murs)
  vec3 Lp = vec3(u0 + W * 0.5, v0 + H - 0.35, o.z + D * 0.55);
  float dl = length(h - Lp);
  vec3 soir = mix(vec3(0.05, 0.06, 0.12), vec3(1.0, 0.72, 0.45) * (1.1 / (1.0 + 0.7 * dl * dl)) + vec3(0.05, 0.035, 0.03), lampe);
  piece = c * mix(jour, soir, nuit);
  // verre : reflet du ciel, plus fort en incidence rasante, et un reflet en biais
  float fres = pow(1.0 - clamp(dot(Nw, Vw), 0.0, 1.0), 3.0);
  vec3 ciel = mix(uSkyHorizon, uSkyTop, 0.45) * mix(1.0, 0.2, nuit);
  float lustre = smoothstep(0.92, 0.97, fract((o.x + o.y) * 0.9)) * 0.08 * (1.0 - nuit);
  return mix(piece, ciel, 0.04 + 0.45 * fres) + lustre;
}
// RÉALISTE (06/12/2026, « reflection vitre très travaillée ») : verre ancien, en linéaire. La pièce (couleur
// de vitre(), éclairée par le jour diffus, ou ses lampes la nuit) passe à travers ; le verre la reflète à la
// Fresnel (Schlick, F0 = 0,04 : 4 % de face, presque tout en rasant). Ce qu'il reflète : le ciel tel qu'il
// s'affiche (versHDR, un miroir n'assombrit pas le ciel), et sous 15° la rue d'en face (façades et arbres
// sombres, chauds), qui coupe chaque vitre en un haut clair et un bas sombre. Chaque carreau (45 cm) penche
// un peu (verre soufflé) : les reflets se cassent d'un carreau à l'autre et ondulent dans le carreau. Le
// soleil y fait un éclat net (GGX, rugosité 0,04), en HDR : il passe dans le halo de la composition.
// Po : position (repère du modèle), N et V : normale et vue (monde), sh : ombre portée
vec3 vitreReel(vec3 piece, vec3 Po, vec3 No, vec3 N, vec3 V, float sh, float nuit) {
  vec3 n = normalize(vec3(No.x, 0.0, No.z) + vec3(1e-5, 0.0, 0.0));
  vec2 uv = vec2(dot(Po, vec3(-n.z, 0.0, n.x)), Po.y);
  vec2 cel = floor(uv / 0.45);
  vec2 j = vec2(hashV(vec3(cel, 1.3)), hashV(vec3(cel, 7.1))) - 0.5;
  // ondulation dans le carreau (deux bosses lentes)
  vec2 f = fract(uv / 0.45) - 0.5;
  j += vec2(sin(f.y * 6.3 + j.x * 9.0), sin(f.x * 6.3 + j.y * 9.0)) * 0.18;
  vec3 tw = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
  vec3 bw = cross(N, tw);
  #ifdef CATALOGUE
  if (vVitre < -1.5) j *= 0.0; // le vitrage au plomb porte ses propres ondes
  #endif
  vec3 Nv = normalize(N + (tw * j.x + bw * j.y) * 0.06);
  float NoV = clamp(dot(Nv, V), 1e-3, 1.0);
  float F = 0.04 + 0.96 * pow(1.0 - NoV, 5.0);
  vec3 R = reflect(-V, Nv);
  vec3 cielV = mix(versHDR(uSkyHorizon), versHDR(uSkyTop), smoothstep(0.0, 0.7, R.y)) * mix(1.0, 0.08, nuit);
  // la rue d'en face : façades à la lumière du ciel, plus sombres en bas
  vec3 rue = versLin(vec3(0.46, 0.4, 0.34)) * (versLin(uSkyAmbient) * uSkyI * 2.2 + versLin(uSunColor) * uSunI * 0.12) * (0.6 + 0.4 * smoothstep(-0.4, 0.25, R.y));
  float bas = smoothstep(0.26, 0.04, R.y + (hashV(vec3(floor(uv.x / 1.7), 3.3, 0.0)) - 0.5) * 0.16);
  vec3 refl = mix(cielV, rue * mix(1.0, 0.1, nuit), bas);
  // la pièce : jour diffus par la fenêtre (assez sombre vue du dehors), lampes la nuit
  vec3 dedans = versLin(piece) * mix(uSkyI * 0.55, uEmisI * 0.8, nuit);
  // éclat du soleil
  vec3 L = uSunDir;
  vec3 H = normalize(L + V);
  float NoH = clamp(dot(Nv, H), 0.0, 1.0);
  float NoL = clamp(dot(Nv, L), 0.0, 1.0);
  const float a2 = 0.04 * 0.04 * 0.04 * 0.04;
  float dd = NoH * NoH * (a2 - 1.0) + 1.0;
  float D = min(a2 / (PI_R * dd * dd), 400.0);
  float Fs = 0.04 + 0.96 * pow(1.0 - clamp(dot(V, H), 0.0, 1.0), 5.0);
  vec3 eclat = versLin(uSunColor) * uSunI * D * Fs * 0.25 * NoL * sh * (1.0 - nuit);
  return mix(dedans, refl, F) + eclat;
}
`;

const toonFrag = /* glsl */ `
${NOISE}
${PAINT}
${SHADOW}
${TOON}
${MRT_OUT}
uniform vec3 uColor;
uniform float uId;
uniform float uOutline;
uniform float uRim;
uniform vec3 uEmissive;
uniform float uEmissiveNight;
uniform float uBrume;
// rendu réaliste : métal (0 à 1) ; la rugosité, uRough, est déclarée par TOON
uniform float uMetal;
uniform float uPigment;
#ifdef EMISSIVE_VCOLOR
uniform float uEmissiveVC;
#endif
#ifdef VITRES
varying float vVitre;
varying vec3 vPosO;
varying vec3 vNorO;
varying vec3 vCamO;
${VITRES_GLSL}
#endif
#if defined(CARTES) || defined(CARTES_PERSO)
// modèle sculpté à textures cuites (golem) : couleur en sRVB, relief tangent, masques (R rune, V halo, B occlusion)
uniform sampler2D uCarteCouleur;
uniform sampler2D uCarteRelief;
uniform sampler2D uCarteMasques;
#ifdef CARTES_PERSO
uniform float uJour;
#endif
#ifdef CARTES_PBR
uniform sampler2D uCarteLumiere;
uniform float uLumiereK; // force de la lueur (1 : celle de la carte)
#endif
#ifdef CARTES_ROBE
// animal à robe : part de la tache, clarté du poil dans la tache, longueur du duvet
uniform sampler2D uCarteRobe;
uniform vec3 uRobe;
#endif
#ifdef COQUES
// matière de laine faite brin par brin sous Blender (scripts/modeles/animaux/blender/laine.py) : normale, clarté, hauteur
uniform sampler2D uLaine;
varying float vCoque;
varying vec3 vPosPoil;
varying vec3 vNorPoil;
#endif
#ifdef CARTES
uniform float uTime;
varying vec2 vUv;
#endif
#ifdef CARTES_PERSO
// joueur : couleur en rapport à la teinte de la pièce (moitié : la teinte même), masques en occlusion, rugosité et part de
// la seconde teinte
varying vec2 vCarte;
varying vec3 vSeconde;
#ifdef PLIS
varying float vMetal;
#endif
vec3 versAff(vec3 c) {
  c = max(c, vec3(0.0));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
#endif
#ifdef BRINS_CUITS
varying vec4 vBrin;
#ifndef CHEVEUX
uniform float uSousFils; // ton des mèches sculptées sous les cheveux (1 : sans cheveux, chevelureModele.js)
#endif
${CHEVEUX_LUMIERE}
#endif
// normale du relief, repère tangent tiré des dérivées d'écran (aucune tangente à stocker)
vec3 reliefCarte(vec3 N, vec3 P, vec2 uv) {
  vec3 dx = dFdx(P);
  vec3 dy = dFdy(P);
  vec2 ux = dFdx(uv);
  vec2 uy = dFdy(uv);
  vec3 px = cross(dy, N);
  vec3 py = cross(N, dx);
  vec3 T = px * ux.x + py * uy.x;
  vec3 B = px * ux.y + py * uy.y;
  float k = max(dot(T, T), dot(B, B));
  if (k < 1e-20) return N;
  #ifdef COQUES
  vec3 r = vec3(texture(uLaine, uv).xy * 2.0 - 1.0, 0.0);
  r.z = sqrt(max(0.0, 1.0 - dot(r.xy, r.xy)));
  #else
  vec3 r = texture(uCarteRelief, uv).xyz * 2.0 - 1.0;
  #endif
  #ifdef CARTES_PERSO
  r.y = -r.y; // glTF : le vert monte, v descend
  #endif
  return normalize((T * r.x + B * r.y) * inversesqrt(k) + N * max(r.z, 0.1));
}
#endif
#ifdef FACE
uniform sampler2D uFaceTex;
uniform vec4 uEyeCell;
uniform vec4 uMouthCell;
varying vec2 vUv;
#elif defined(OEIL)
varying vec2 vUv;
#endif
#if defined(CHARACTER) && (defined(OEIL) || defined(CHAIR) || defined(FENTES) || (defined(CARTES_PERSO) && defined(PLIS)))
#define PEAU_FINE // le joueur : peau, lèvres et yeux de près (shaders/peau.js)
uniform float uVisageFin;
#endif
#if defined(FENTES) || defined(OEIL)
${OEIL_GLSL}
#endif
#ifdef FENTES
${VISAGE_GLSL}
${BOUCHE_GLSL}
#endif
#ifdef TERRAIN
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
${HERBE}
${ROCHE_FALAISE}
${TERRE}
${LITIERE}
${GLSL_SABLE}
#endif
#ifdef TERRAIN_HOLE
// rectangle (local) où les tuiles au mètre remplacent ce relief simplifié
uniform vec4 uHole;
#endif
uniform vec3 uWorldOffset;
#ifdef USE_AID
varying float vId;
#endif
#ifdef CHARACTER
// uSkyTop : déclaré par TOON
uniform float uJoueur;
varying vec3 vPosP;
varying vec3 vNorP;
// LUMIÈRES DU PERSONNAGE EN RÉALISTE (14/12/2026), ajoutées à eclaire, qui le traitait comme un mur : tout vient de
// l'astre et du ciel de la scène, rien ne brille tout seul. N : relief fin ; Ng : forme ; peau, oeil, fibre, poil (cheveux) : 0 à 1.
float eclatGGX(float NoH, float rugosite) {
  float a2 = rugosite * rugosite * rugosite * rugosite;
  float d = NoH * NoH * (a2 - 1.0) + 1.0;
  return a2 / (3.14159 * d * d);
}
float gVisageFin = 0.0; // 1 : peau et œil laissés à shaders/peau.js
vec3 personnageReel(vec3 albedoAff, vec3 N, vec3 Ng, vec3 V, float sh, float peau, float oeil, float fibre, float poil) {
  vec3 a = albedoReel(versLin(albedoAff));
  vec3 soleil = versLin(uSunColor) * uSunI;
  // éclats et lumière diffusée de la peau : moins orangés que le soleil lui-même
  soleil = mix(soleil, vec3(dot(soleil, vec3(0.2126, 0.7152, 0.0722))), 0.5 * peau * (1.0 - uNight));
  vec3 cielH = versLin(uSkyHorizon) * uSkyI;
  vec3 L = uSunDir;
  vec3 H = normalize(L + V);
  float ndl = dot(N, L);
  float ndlG = dot(Ng, L);
  float NoH = max(dot(N, H), 0.0);
  float nv = min(abs(dot(Ng, V)), 1.0); // étoffe fine (écharpe) : ses deux faces comptent
  float fres = 1.0 - nv;
  float contre = smoothstep(-0.25, 0.8, dot(-V, L)); // l'astre est derrière lui
  // une ombre portée n'éteint pas tout à fait le bord : la lumière y passe au ras
  float jour = mix(0.25, 1.0, sh);
  vec3 col = vec3(0.0);
  // 1. peau : la lumière entre, se diffuse et ressort plus loin, le rouge le plus : l'ombre commence en douceur, rosée
  vec3 large = vec3(0.42, 0.22, 0.17);
  vec3 diffuse = max((vec3(ndlG) + large) / (1.0 + large), 0.0) - max(ndl, 0.0);
  float base = 1.0 - gVisageFin;
  col += a * soleil * diffuse * jour * peau * base * 0.65 * (1.0 - 0.6 * uNight);
  //    au travers (oreilles, nez, doigts) quand l'astre est derrière
  col += a * vec3(1.0, 0.36, 0.2) * soleil * contre * pow(fres, 1.5) * 0.35 * jour * peau * base * (1.0 - 0.6 * uNight);
  // 2. film gras de la peau : un éclat large et un plus serré (front, nez, pommettes, lèvres)
  float fr = 0.028 + 0.972 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  col += soleil * sh * max(ndl, 0.0) * fr * (eclatGGX(NoH, 0.5) * 0.35 + eclatGGX(NoH, 0.33) * 0.26) * peau * base * 2.6;
  // 3. œil mouillé : le soleil en point net, le ciel en voile sur le haut du globe
  vec3 R = reflect(-V, Ng);
  col += soleil * sh * eclatGGX(max(dot(Ng, H), 0.0), 0.2) * 0.06 * oeil * base;
  col += cielH * (0.09 + 0.6 * pow(fres, 3.0)) * smoothstep(-0.1, 0.7, R.y) * oeil * base;
  // 4. duvet des étoffes et de la peau : les bords s'éclaircissent, teintés par la matière
  vec3 duvet = mix(a, vec3(dot(a, vec3(0.333))), 0.25) + 0.02;
  col += duvet * (soleil * max(ndlG * 0.6 + 0.4, 0.0) * jour + cielH) * pow(fres, 2.5) * (0.5 * fibre + 0.25 * peau);
  // 5. liseré : l'astre accroche le contour de son côté, franc à contre-jour ; le ciel, plus doux, accroche le haut
  float bord = smoothstep(0.4, 0.92, fres);
  // une étoffe vue par la tranche n'est « bord » que là où sa forme tourne vite à l'écran : sinon tout le pan blanchit
  float tourne = clamp(length(fwidth(Ng)) * 14.0, 0.0, 1.0);
  bord *= mix(1.0, 0.25 + 0.75 * tourne, fibre);
  float cote = smoothstep(-0.45, 0.35, ndlG);
  //    cheveux : teinté par la mèche et plus discret, sinon chaque brin se borde de gris
  vec3 teinte = mix(mix(vec3(1.0), sqrt(a), 0.55), sqrt(a) * vec3(1.0, 0.82, 0.6), poil);
  col += soleil * teinte * bord * cote * mix(0.22, 1.15 + 0.5 * peau, contre) * jour * (1.0 - oeil) * (1.0 - 0.45 * poil);
  col += cielH * bord * bord * (0.12 + 0.3 * clamp(Ng.y * 0.5 + 0.5, 0.0, 1.0)) * (1.0 - oeil) * (1.0 - 0.9 * poil);
  return col * uJoueur;
}
#ifdef PEAU_FINE
#ifdef FENTES
uniform vec3 uTeteEchelle;
uniform vec3 uTeteOrigine;
#endif
#ifdef LEVRES
uniform vec3 uPeau;
#endif
${PEAU_GLSL}
#endif
#endif
#ifdef DUVET
varying vec3 vRuban;
#endif
#ifdef CHEVEUX
uniform float uCheveux;
uniform float uSousFils; // ton des lames et de la calotte sous les filaments (1 : sans filaments)
varying vec3 vCapL;
varying vec3 vBrinT;
varying float vCheveu;
varying vec3 vBrinL;
varying vec3 vNorB;
varying vec3 vPosB;
// mèches guides : brins, occlusion, lumière réaliste (shaders/cheveux.js)
${CHEVEUX_FRAG}
${CHEVEUX_LUMIERE}
#endif
#ifdef PLIS
uniform float uPlis;
uniform vec3 uPeau;
varying vec4 vPliA;
varying vec4 vPliC;
varying float vTissu;
varying float vMatP;
#ifdef SCULPTE
#define SANS_SCULPTE false
#else
#define SANS_SCULPTE true
#endif
float crete(vec2 q) { return 1.0 - abs(2.0 * vnoise(q) - 1.0); }
// Motif d'une matière du joueur au point q de l'étoffe (m) ; px : taille d'un pixel (m), les détails plus fins
// que lui s'effacent. Rend le relief (m) et le ton (−1 creux, 1 crête)
vec2 motifJoueur(int m, vec2 q, float px) {
  if (m == 2) {
    // jean : sergé serré, petites bosses délavées, quelques froissures fines
    float f1 = 1.0 - smoothstep(0.25, 0.7, px / 0.0024);
    float f2 = 1.0 - smoothstep(0.25, 0.8, px / 0.005);
    float serge = abs(fract((q.x + q.y) / 0.0024) - 0.5) * 2.0;
    float bosse = (vnoise(q * vec2(170.0, 230.0)) - 0.5) + (vnoise(q * 390.0 + 4.0) - 0.5) * 0.6;
    float cr = smoothstep(0.82, 1.0, crete(q * 120.0 + vnoise(q * 50.0))) * 0.3;
    return vec2(0.00010 * serge * f1 + (0.00055 * bosse + 0.0002 * cr) * f2, (serge - 0.5) * 0.3 * f1 + (bosse * 0.75 + cr * 0.5) * f2);
  }
  if (m == 3) {
    // tricot : colonnes de mailles en V, duvet
    float f = 1.0 - smoothstep(0.2, 0.62, px / 0.006);
    float c = q.x / 0.0082;
    float kx = abs(fract(c) - 0.5) * 2.0;
    float r = fract(q.y / 0.0066 + kx * 0.5);
    float maille = sin(3.14159 * r) * (1.0 - kx * kx * kx * 0.85);
    float duvet = vnoise(q * 420.0) - 0.5;
    return vec2((0.00085 * maille + 0.00025 * duvet) * f, ((maille - 0.5) * 0.9 + duvet * 0.5) * f);
  }
  if (m == 4) {
    // laine de l'écharpe : grosse toile gaufrée, fils croisés
    float f = 1.0 - smoothstep(0.25, 0.75, px / 0.005);
    vec2 w = q + 0.0016 * vec2(vnoise(q * 160.0), vnoise(q * 160.0 + 5.0));
    float gaufre = sin(w.x * 1150.0) * sin(w.y * 1150.0);
    float bosse = (vnoise(q * 150.0) - 0.5) + (vnoise(q * 330.0 + 2.0) - 0.5) * 0.6;
    return vec2((0.00028 * gaufre + 0.0006 * bosse) * f, (gaufre * 0.28 + bosse * 0.65) * f);
  }
  // cuir : grain serré, rides rares et fines, éraflures claires
  float f = 1.0 - smoothstep(0.25, 0.8, px / 0.004);
  float grain = (vnoise(q * 420.0) - 0.5) + (vnoise(q * 190.0 + 7.0) - 0.5) * 0.8;
  vec2 w = q + 0.006 * vec2(vnoise(q * 38.0), vnoise(q * 38.0 + 3.0));
  float ride = smoothstep(0.88, 1.0, crete(w * vec2(48.0, 110.0))) * smoothstep(0.45, 0.7, vnoise(q * 22.0 + 5.0));
  float usure = smoothstep(0.6, 0.85, vnoise(q * 30.0 + 11.0) * 0.65 + vnoise(q * 95.0) * 0.35);
  return vec2((0.00016 * grain - 0.00022 * ride) * f, (grain * 0.3 - ride * 0.4) * f + usure * 0.4);
}
#ifdef SCULPTE
// PNJ SCULPTÉ (07/12/2026) : matières en plus de celles du joueur, codes 10 feutre, 11 toile des bandes, 12 côtes
// tricotées, 13 maille fine, 14 poil (barbe et cheveux sculptés), 15 œil. q : place dans l'étoffe ou dans la mèche
// (aFil), p : pose de dessin (m). Rend le relief (m) et le ton (−1 à 1) ; ce qui est plus fin qu'un pixel s'efface
varying vec2 vFil;
varying float vOmbre;
#ifdef DECOR
uniform sampler2D uDecor;
uniform vec3 uBroderie;
#endif
vec2 motifSculpte(int m, vec2 q, vec3 p) {
  float px = max(fwidth(q.x), fwidth(q.y));
  if (m == 10) {
    float pm = max(length(dFdx(p)), length(dFdy(p)));
    float f = 1.0 - smoothstep(0.25, 0.8, pm / 0.004);
    vec2 a = p.xy + p.zz * vec2(0.71, 0.37);
    vec2 b = p.zy + p.xx * vec2(0.43, -0.61);
    float bosse = vnoise(a * 260.0) + vnoise(b * 310.0 + 3.0) - 1.0;
    float fibre = crete(a * vec2(620.0, 210.0)) * crete(b * vec2(240.0, 560.0) + 9.0) - 0.3;
    float tache = vnoise(a * 26.0 + 5.0) + vnoise(b * 61.0) - 1.0;
    return vec2((0.00042 * bosse + 0.00030 * fibre) * f, (bosse * 0.55 + fibre * 0.6) * f + tache * 0.35);
  }
  if (m == 11) {
    float f = 1.0 - smoothstep(0.25, 0.7, px);
    vec2 w = q + 0.35 * vec2(vnoise(q * 0.35), vnoise(q * 0.35 + 5.0));
    float trame = sin(w.x * 6.28318) * sin(w.y * 6.28318);
    float gros = vnoise(q * vec2(0.10, 0.45)) - 0.5;
    return vec2(0.00022 * trame * f + 0.0004 * gros, trame * 0.35 * f + gros * 0.5);
  }
  if (m == 12) {
    float f = 1.0 - smoothstep(0.25, 0.65, fwidth(q.x));
    float f2 = 1.0 - smoothstep(0.25, 0.6, px);
    float c = cos(q.x * 6.28318);
    float rang = sin((q.y + 0.25 * abs(fract(q.x) - 0.5)) * 6.28318);
    return vec2((0.00115 * c) * f + 0.00022 * rang * f2, c * 0.75 * f + rang * 0.2 * f2);
  }
  if (m == 13) {
    float f = 1.0 - smoothstep(0.22, 0.62, px);
    float kx = abs(fract(q.x) - 0.5) * 2.0;
    float r = fract(q.y + kx * 0.5);
    float maille = sin(3.14159 * r) * (1.0 - kx * kx * kx * 0.85);
    float duvet = vnoise(q * 2.7) - 0.5;
    float usure = vnoise(q * 0.09) - 0.5;
    return vec2((0.00075 * maille + 0.0002 * duvet) * f, ((maille - 0.5) * 0.85 + duvet * 0.45) * f + usure * 0.3);
  }
  #ifdef DECOR
  // Guilhem : 16 bois (q en mm, fil dans le sens y), 17 mèche de cheveux (q.x : rang de la sous-mèche, gouttière à chaque
  // entier ; q.y en mm), 18 barbe courte et sourcils (q en mm, y dans le sens du poil)
  if (m == 16) {
    float f = 1.0 - smoothstep(0.3, 1.2, px);
    float o = q.x + 3.5 * vnoise(vec2(q.x * 0.05, q.y * 0.018)) + 1.2 * vnoise(q * vec2(0.22, 0.03));
    float cerne = smoothstep(0.55, 1.0, crete(vec2(o * 0.17, q.y * 0.004)));
    float fibre = vnoise(vec2(o * 1.3, q.y * 0.05)) - 0.5;
    return vec2((0.00012 * fibre - 0.00012 * cerne) * f, (fibre * 0.5 - cerne * 0.75) * f);
  }
  if (m == 17) {
    float l = fwidth(q.x);
    float f = 1.0 - smoothstep(0.05, 0.22, l);
    float f1 = 1.0 - smoothstep(0.25, 0.8, l);
    float b = abs(fract(q.x + 0.5) - 0.5);
    float gout = exp(-b * b / 0.008) * (0.65 + 0.35 * vnoise(vec2(floor(q.x + 0.5) * 1.7, q.y * 0.02)));
    float x = q.x + 0.16 * vnoise(vec2(q.x * 1.3, q.y * 0.025));
    float strie = vnoise(vec2(x * 9.0, q.y * 0.016)) + 0.7 * vnoise(vec2(x * 21.0, q.y * 0.03 + 7.0)) - 0.85;
    return vec2(0.00028 * strie * f - 0.0012 * gout * f1, strie * 0.50 * f - gout * 0.85 * f1);
  }
  if (m == 18) {
    float f = 1.0 - smoothstep(0.35, 1.2, px);
    vec2 w = q + vec2(1.6 * vnoise(q * 0.16) + 0.22 * q.y, 0.0);
    float brin = vnoise(vec2(w.x * 1.25, w.y * 0.26)) + 0.7 * vnoise(vec2(w.x * 2.3 + 5.0, w.y * 0.42)) - 0.85;
    float touffe = vnoise(vec2(w.x * 0.28, w.y * 0.11) + 3.0) - 0.5;
    return vec2((0.00042 * brin + 0.00035 * touffe) * f, brin * 0.85 * f + touffe * 0.5);
  }
  #endif
  // poil : gouttières espacées et stries fines, dans le sens de la mèche
  float f = 1.0 - smoothstep(0.3, 1.1, fwidth(q.x) * 0.8);
  float f1 = 1.0 - smoothstep(0.5, 2.0, fwidth(q.x) * 0.3);
  float onde = 1.6 * vnoise(vec2(q.x * 0.04, q.y * 0.035));
  float gout = smoothstep(0.80, 1.0, crete(vec2(q.x * 0.10 + onde * 0.35, q.y * 0.006)));
  float strie = vnoise(vec2((q.x + onde) * 0.85, q.y * 0.022)) + 0.6 * vnoise(vec2((q.x + onde) * 1.9, q.y * 0.04 + 7.0)) - 0.8;
  return vec2(0.00055 * strie * f - 0.0011 * gout * f1, strie * 0.55 * f - gout * 0.75 * f1);
}
#endif
// plis d'une jointure J (vPliA ou vPliC) : trois ou quatre plis serrés du côté intérieur, en arcs qui
// s'incurvent vers la jointure sur les côtés, d'autant plus marqués que le membre se plie ; rien du côté
// extérieur (le tissu y est tendu) ni sur un membre droit. Rend la hauteur du relief (m) ; creux : fond des
// plis (0 à 1, pour l'ombre peinte)
float pliJointure(vec4 J, inout float creux) {
  float a = smoothstep(0.1, 0.8, J.w) * smoothstep(-0.15, 0.65, J.y) * exp(-J.x * J.x / 0.0025);
  float s = sin((J.x + 0.025 * J.z * J.z) * 170.0 + J.z * 0.7);
  creux = max(creux, a * smoothstep(0.35, 0.95, -s));
  return a * 0.0055 * s;
}
#endif
#ifdef ROCHE
varying vec3 vOrig;
varying vec3 vPosR;
varying float vSc;
#endif
#ifdef ECORCE
uniform sampler2D uEcorceTex;
varying vec3 vPosL;
varying vec3 vNorL;
varying float vEcorce;
// RELIEF D'ÉCORCE (28/11/2026), adapté du tronc procédural de l'utilisateur (Worley, fissures, fibres,
// relief d'ombrage par dérivées) et allégé pour le jeu : bruits 2D sur les plans verticaux du modèle au lieu
// de bruits 3D à cinq octaves, une seule déformation du domaine, Worley 3 × 3, et rien au-delà de 40 m.
// Direction : écorce peinte et lisible de remake stylisé (grandes plaques, sillons francs, pas de pores).
// Cellules de Worley : x = distance au bord de la plaque (F2 − F1), y = distance au centre (F1)
vec2 ecorceCellules(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 r = o + 0.1 + 0.8 * vec2(hash12(c + o), hash12(c + o + 17.31)) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return vec2(sqrt(d2) - sqrt(d1), sqrt(d1));
}
// hauteur de l'écorce (0 : fond du sillon, ~1 : dessus de plaque) en un point (horizontal, vertical) en m ;
// sillon : 1 dans les creux (sillons et fissures) ; bouleau : écorce lisse à lenticelles horizontales
float ecorceRelief(vec2 p, float bouleau, out float sillon) {
  vec2 w = p + (vec2(vnoise(p * vec2(1.7, 0.6)), vnoise(p * vec2(1.3, 0.5) + 7.7)) - 0.5) * vec2(0.16, 0.45);
  // crevasses : longues lignes verticales qui serpentent (≈ 12 cm d'écart, 1,5 m de long), le dessin
  // principal ; une seconde famille plus fine entre elles
  float c1 = 1.0 - abs(vnoise(vec2(w.x * 8.0, w.y * 0.55)) * 2.0 - 1.0);
  float c2 = 1.0 - abs(vnoise(vec2(w.x * 15.0 + 3.1, w.y * 0.9)) * 2.0 - 1.0);
  float crev = max(smoothstep(0.8, 0.96, c1), smoothstep(0.88, 0.98, c2) * 0.6);
  // plaques : les bandes entre crevasses se cassent en plaques longues (≈ 16 cm × 75 cm), bord fin,
  // légèrement bombées
  vec2 pl = ecorceCellules(w * vec2(6.0, 1.3));
  float bord = smoothstep(0.0, 0.1, pl.x);
  float dome = 1.0 - smoothstep(0.1, 0.8, pl.y);
  // fibres verticales fines
  float fib = vnoise(vec2(w.x * 46.0, w.y * 3.0));
  float h = (1.0 - crev) * (0.78 + 0.22 * dome) - (1.0 - bord) * 0.3 + (fib - 0.5) * 0.12;
  sillon = max(crev, (1.0 - bord) * 0.5);
  // bouleau : lenticelles (tirets horizontaux sombres) et relief à peine marqué
  float len = smoothstep(0.74, 0.86, vnoise(vec2(w.x * 3.2, w.y * 26.0))) * smoothstep(0.35, 0.6, vnoise(w * vec2(9.0, 1.2)));
  h = mix(h, 0.7 - len * 0.5 + (fib - 0.5) * 0.05, bouleau);
  sillon = mix(sillon, len, bouleau);
  return h;
}
#endif
#ifdef MATIERES
// MATIÈRES RÉALISTES (05/12/2026) : photos CC0 (render/textures.js, matieresTextures) posées en projection
// sur trois plans du monde (pas de coordonnées de texture dans les modèles), mêlées selon la normale ;
// couleur : détail autour de la couleur des sommets (la palette du modèle garde la main) ; relief : normale
// mêlée en « whiteout » ; rugosité de la photo. Mousse : part portée par le sommet (aMat), plus une mousse
// naturelle en taches sur les dessus de pierre, bord frangé par la photo elle-même.
uniform highp sampler2DArray uMatCouleur;
uniform highp sampler2DArray uMatRelief;
uniform float uMatieres;
varying float vMat;
varying vec4 vLoc;
// par couche (pierre, enduit, bois, ardoise, fer, mousse) : mètres par répétition et force du relief
const float MAT_ECH[6] = float[6](0.9, 1.6, 1.3, 0.75, 0.6, 1.1);
const float MAT_REL[6] = float[6](1.0, 0.7, 1.1, 0.9, 0.8, 1.0);
// trois projections d'une couche ; hor : fil couché (uv permutés sur les plans verticaux)
void matTri(float c, vec3 p, bool hor, out vec4 cx, out vec4 cy, out vec4 cz, out vec4 rx, out vec4 ry, out vec4 rz) {
  vec2 ux = hor ? p.yz : p.zy;
  vec2 uy = p.xz;
  vec2 uz = hor ? p.yx : p.xy;
  cx = texture(uMatCouleur, vec3(ux, c));
  cy = texture(uMatCouleur, vec3(uy, c));
  cz = texture(uMatCouleur, vec3(uz, c));
  rx = texture(uMatRelief, vec3(ux, c));
  ry = texture(uMatRelief, vec3(uy, c));
  rz = texture(uMatRelief, vec3(uz, c));
  if (hor) { rx.xy = rx.yx; rz.xy = rz.yx; }
}
vec3 matTn(vec2 rg, float k) {
  vec2 xy = (rg * 2.0 - 1.0) * k;
  return vec3(xy, sqrt(max(1.0 - dot(xy, xy), 0.0)));
}
// normale mêlée des trois plans (whiteout, B. Golus) ; w : poids des plans
vec3 matNormale(vec3 N, vec3 w, vec4 rx, vec4 ry, vec4 rz, float k) {
  vec3 tx = matTn(rx.xy, k);
  vec3 ty = matTn(ry.xy, k);
  vec3 tz = matTn(rz.xy, k);
  tx = vec3(tx.xy + N.zy, abs(tx.z) * N.x);
  ty = vec3(ty.xy + N.xz, abs(ty.z) * N.y);
  tz = vec3(tz.xy + N.xy, abs(tz.z) * N.z);
  return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
}
// MATIÈRES PROCÉDURALES (06/12/2026, manoir BAT-024) : couches 6 à 11 des mêmes piles (roche, pierre de taille,
// enduit, chêne, ardoise, fer), cuites dans Blender ; alpha : hauteur (couleur) et occlusion (relief)
#ifdef CATALOGUE
// CATALOGUE (22/12/2026, scripts/matieres) : couches 6 à 13 (les mêmes, puis mortier et verre au plomb) ; tuiles
// (mètres) plus longues dans le fil du bois ; toute la couleur cuite
const vec2 MATP_TUILE[8] = vec2[8](${CATALOGUE.map((m) => `vec2(${m.tuile.map((x) => x.toFixed(3)).join(', ')})`).join(', ')});
const float MATP_REL[8] = float[8](1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0);
const float MATP_COUL[8] = float[8](1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0);
#define MATP_P(cp) (vLoc.xyz / MATP_TUILE[cp].xyx)
#else
#define MATP_P(cp) (vLoc.xyz / MATP_ECH[cp])
const float MATP_ECH[6] = float[6](1.2, 1.0, 2.4, 1.4, 0.8, 0.5);
const float MATP_REL[6] = float[6](1.0, 1.0, 0.8, 0.8, 1.0, 0.8);
const float MATP_COUL[6] = float[6](1.0, 1.0, 0.6, 0.62, 1.0, 1.0); // contraste de la couleur
#endif
#endif
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vColor;
varying float vViewDist;
void main() {
  #ifdef TERRAIN_HOLE
  if (vWorldPos.x > uHole.x && vWorldPos.x < uHole.z && vWorldPos.z > uHole.y && vWorldPos.z < uHole.w) discard;
  #endif
  #ifdef FENTES
  // fentes des yeux : la peau s'ouvre sur les globes (entities/character/yeuxVolume.js)
  vec2 pV = vec2((vUv.x * 2.0 - 1.0) * uCadreVisage.x, mix(uCadreVisage.y, uCadreVisage.z, vUv.y));
  float coteV = pV.x > 0.0 ? 1.0 : -1.0;
  vec2 qV = vec2(pV.x * coteV - uOeil.x, pV.y - uOeil.y);
  float uV = qV.x / uOeil.z;
  vec2 fenteV = bordsOeil(uV, coteV);
  if (abs(uV) < 1.0 && qV.y < fenteV.x && qV.y > fenteV.y) discard;
  // bouche ouverte : la peau laisse voir l'intérieur (entities/character/visageMobile.js)
  float uB = pV.x / uLevres.x;
  vec2 fenteB = bordsBouche(clamp(uB, -1.0, 1.0));
  if (abs(uB) < 1.0 && pV.y < fenteB.x && pV.y > fenteB.y) discard;
  #endif
  #ifdef COQUES
  // une seule projection, sur l'axe le plus de face (limite brouillée) ; la même dans mouton.py, projection()
  vec3 wL = abs(normalize(vNorPoil)) + 0.2 * sin(vPosPoil.yzx * vec3(61.0, 53.0, 67.0) + vPosPoil.zxy * vec3(47.0, 71.0, 43.0));
  vec3 gxL = dFdx(vPosPoil);
  vec3 gyL = dFdy(vPosPoil);
  vec2 uvL, dxL, dyL;
  if (wL.x > wL.y && wL.x > wL.z) { uvL = vPosPoil.zy; dxL = gxL.zy; dyL = gyL.zy; }
  else if (wL.y > wL.z) { uvL = vPosPoil.xz; dxL = gxL.xz; dyL = gyL.xz; }
  else { uvL = vPosPoil.xy; dxL = gxL.xy; dyL = gyL.xy; }
  uvL /= 0.11;
  vec4 laineC = textureGrad(uLaine, uvL, dxL / 0.11, dyL / 0.11);
  float longL = texture(uCarteRobe, vUv).b;
  if (laineC.a * longL < vCoque) discard; // aucun brin à cette hauteur
  #endif
  vec3 N = normalize(vNormalW);
  #ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) N = -N;
  #endif
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 albedo = uColor * vColor;
  #ifdef CARTES
  vec3 masqueC = texture(uCarteMasques, vUv).rgb;
  #ifdef CARTES_ROBE
  // masques en occlusion, rugosité, métal ; la tache prend la teinte de la robe, poil à poil
  vec3 robeC = texture(uCarteRobe, vUv).rgb;
  #ifdef COQUES
  robeC = vec3(1.0, laineC.b, 0.0);
  masqueC = vec3(mix(1.0, masqueC.r, 0.6), 0.9, 0.0);
  #endif
  vec3 poilC = mix(texture(uCarteCouleur, vUv).rgb, uRobe * mix(1.0, robeC.g * 2.0, 0.8), robeC.r);
  // entre valeurs d'affichage et linéaires, un peu désaturé : l'étalonnage du jeu pousse déjà le rose et le brun
  poilC = pow(poilC, vec3(1.45, 1.42, 1.32));
  albedo *= mix(vec3(dot(poilC, vec3(0.3, 0.59, 0.11))), poilC, 0.8) * mix(0.6, 1.0, masqueC.r);
  matSpec = mix(0.3, 1.0, masqueC.r);
  #ifdef COQUES
  // pied des poils dans l'ombre des boucles ; blanc retenu, sinon le plein soleil efface le relief
  albedo *= 0.93 * mix(vec3(0.6, 0.55, 0.52), vec3(1.0), smoothstep(0.12, 0.72, vCoque / max(longL, 0.1)));
  matSpec *= 0.3;
  #endif
  #elif defined(CARTES_PBR)
  // épée : masques en occlusion, rugosité, métal (comme dans le glTF)
  // bois (ni métal, ni cuir ou ambre plus lisses) : éclairci, ses creux restent lisibles à la distance de jeu
  float boisC = (1.0 - masqueC.b) * smoothstep(0.56, 0.68, masqueC.g);
  albedo *= texture(uCarteCouleur, vUv).rgb * mix(mix(0.5, 0.72, boisC), 1.0, masqueC.r) * (1.0 + 0.45 * boisC);
  // acier : reflets francs du ciel et du soleil
  matSpec = mix(0.3, 1.0, masqueC.r) * (1.0 + 1.1 * masqueC.b);
  #else
  albedo *= texture(uCarteCouleur, vUv).rgb * mix(0.42, 1.0, masqueC.b);
  matSpec = masqueC.b * 0.7; // le fond des fissures ne renvoie pas le ciel
  #endif
  #ifdef COQUES
  N = normalize(mix(N, reliefCarte(N, vWorldPos, uvL), 0.55));
  #else
  N = reliefCarte(N, vWorldPos, vUv);
  #endif
  #endif
  #ifdef CARTES_PERSO
  // place + 2 en largeur : étoffe que couvrait une autre pièce à la cuisson, sans relief ni ombres cuites
  bool nuP = vCarte.x > 1.5;
  bool lisseP = vCarte.y > 1.5;
  vec2 placeP = vCarte - vec2(nuP ? 2.0 : 0.0, lisseP ? 2.0 : 0.0);
  vec3 masqueP = texture(uCarteMasques, placeP).rgb;
  if (nuP) masqueP.r = 0.94;
  #ifdef CARTES_PERSO
  // zone que cachait une pièce absente de cette tenue (noire à la cuisson) : rendue à la lumière
  if (uJour > 0.0) masqueP.r = mix(0.85, masqueP.r, smoothstep(0.1 * uJour, uJour, masqueP.r));
  #endif
  #if defined(FACE)
  float creuxP = pow(masqueP.r, 0.8);
  #elif defined(PLIS)
  // peau : le cou, sous le menton, tournait au brun
  float creuxP = pow(masqueP.r, vMatP > 5.5 && vMatP < 6.5 ? mix(0.8, 0.5, uVisageFin * uStyle) : 1.5);
  #else
  float creuxP = pow(masqueP.r, 1.5);
  #endif
  vec3 carteP = lisseP ? vec3(0.5) : versLin(texture(uCarteCouleur, placeP).rgb);
  albedo = versAff(min(mix(versLin(albedo), versLin(uColor * vSeconde), masqueP.b) * carteP * 2.0 * creuxP, vec3(1.0)));
  if (!nuP) N = reliefCarte(N, vWorldPos, vCarte);
  #endif
  // position absolue pour les bruits (continue quand l'origine se recentre)
  vec3 wA = vWorldPos + uWorldOffset;
  // variation de pigment, comme une couche de gouache irrégulière
  float pv = pigmentVar(wA);
  albedo *= 1.0 + (pv - 0.5) * 0.16 * uPigment;
  // CHEVEUX : les mèches gardent leur couleur peinte, avec des brins : un motif qui ne dépend que de la
  // direction depuis la calotte, donc étiré le long de chaque mèche (des lignes qui suivent les pics), en
  // paquets (basse fréquence) et en brins (haute fréquence) ; racines plus sombres, pointes plus claires.
  // Masque : les sommets marqués par la coupe (vCheveu)
  float cheveu = 0.0;
  float brins = 0.5;
  #ifdef BRINS_CUITS
  albedo *= uSousFils;
  #endif
  #ifdef CHEVEUX
  float rl = length(vCapL);
  cheveu = step(0.5, vCheveu) * uCheveux;
  #ifndef FILS
  albedo *= mix(1.0, uSousFils, cheveu);
  #endif
  // mèches guides qui reçoivent le détail (bascule pipeline.settings.cheveux ; shaders/cheveux.js) : brins
  // tracés le long de la mèche (u, t), occlusion au pied et entre les touffes, relief d'ombrage en travers
  float cheveuDetail = cheveu * step(0.5, vDetail);
  if (cheveuDetail > 0.0) {
    float occl;
    float pente;
    brins = brinsMeche(vMeche, occl, pente);
    vec3 Tw = normalize(vBrinT);
    vec3 Bw = normalize(cross(Tw, N) + vec3(1e-5));
    N = normalize(N + Bw * pente * 0.32);
    // en peint, un peu moins marqué (la lecture « mèches peintes » reste)
    float kP = mix(0.75, 1.0, uStyle);
    albedo *= mix(1.0, (0.84 + 0.32 * brins) * occl * mix(0.96, 1.07, smoothstep(0.65, 1.0, vMeche.y)), kP);
  } else if (cheveu > 0.0) {
    // repère de la mèche : le long des brins (v), en travers (u), dans le plan de sa surface
    vec3 Tb = normalize(vBrinL);
    vec3 Bx = normalize(cross(Tb, normalize(vNorB)) + vec3(1e-5));
    float u = dot(vPosB, Bx);
    float v = dot(vPosB, Tb);
    // brins (environ 8 mm : cinq ou six par mèche), paquets plus larges, et quelques raies sombres entre
    // eux ; tous très étirés le long de la mèche : des touches de pinceau, pas des cheveux un par un.
    // Valeur moyenne gardée (la couleur peinte ne fonce pas)
    float fins = vnoise(vec2(u * 120.0, v * 4.0));
    float paquets = vnoise(vec2(u * 45.0 + 11.0, v * 2.0));
    brins = 0.6 * paquets + 0.4 * fins;
    float raie = smoothstep(0.66, 0.82, vnoise(vec2(u * 85.0 + 5.3, v * 3.0)));
    float pointe = smoothstep(1.0, 1.8, rl);
    // les brins se lisent en reflets clairs, à peine creusés de raies : des cheveux, pas du bois veiné
    albedo *= (0.93 + 0.14 * brins) * (1.0 - 0.1 * raie) * mix(0.9, 1.08, pointe);
    albedo += albedo * 0.22 * smoothstep(0.62, 0.9, fins) * smoothstep(0.3, 0.7, paquets);
  }
  #endif
  #ifdef ECORCE
  // écorce peinte (brosse sèche verticale, textures.js) projetée sur les deux plans verticaux du modèle,
  // et sur le plan horizontal pour les branches couchées ; creux refroidis (jamais de gris)
  vec3 an = abs(normalize(vNorL));
  float ea = texture(uEcorceTex, vec2(vPosL.x * 2.2, vPosL.y * 0.9)).r;
  float eb = texture(uEcorceTex, vec2(vPosL.z * 2.2, vPosL.y * 0.9)).r;
  float ec = mix(ea, eb, an.x / max(an.x + an.z, 1e-3));
  ec = mix(ec, texture(uEcorceTex, vPosL.xz * 2.2).r, smoothstep(0.6, 0.9, an.y));
  vec3 brosse = albedo * (0.62 + 0.76 * ec);
  brosse = mix(brosse, brosse * vec3(0.86, 0.86, 1.07), smoothstep(0.45, 0.2, ec) * 0.6);
  // relief en plaques, de près seulement (fondu de 14 à 40 m : au-delà, la brosse seule ; ni crénelage ni
  // coût sur les forêts lointaines) ; pas sur les faces au ciel (branches couchées)
  float ecPres = (1.0 - smoothstep(14.0, 40.0, vViewDist)) * (1.0 - smoothstep(0.6, 0.9, an.y)) * vEcorce;
  if (ecPres > 0.0) {
    const vec3 LE = vec3(0.299, 0.587, 0.114);
    float bouleau = smoothstep(0.62, 0.75, dot(uColor * vColor, LE));
    float sa;
    float sb;
    float ha = ecorceRelief(vec2(vPosL.x, vPosL.y), bouleau, sa);
    float hb = ecorceRelief(vec2(vPosL.z, vPosL.y) + 31.7, bouleau, sb);
    float wb = smoothstep(0.3, 0.7, an.x / max(an.x + an.z, 1e-3));
    float hE = mix(ha, hb, wb);
    float sE = mix(sa, sb, wb);
    // relief d'ombrage (comme les rochers) : 1,4 cm de plaques sur le bois, 0,4 cm sur le bouleau
    float hm = hE * mix(0.014, 0.004, bouleau);
    vec3 dpx = dFdx(vWorldPos);
    vec3 dpy = dFdy(vWorldPos);
    vec3 r1 = cross(dpy, N);
    vec3 r2 = cross(N, dpx);
    float det = dot(dpx, r1);
    vec3 grad = (dFdx(hm) * r1 + dFdy(hm) * r2) / (abs(det) + 1e-12) * sign(det);
    N = normalize(N - grad * ecPres);
    // couleur peinte : dessus des plaques chaud et clair, sillons sombres et froids (jamais gris), mousse
    // dans les sillons du pied (premier mètre) ; la brosse reste dessous, plus discrète
    vec3 plaque = albedo * mix(0.86, 1.12, smoothstep(0.35, 0.95, hE)) * vec3(1.03, 1.0, 0.95);
    vec3 creux = albedo * vec3(0.56, 0.52, 0.62);
    vec3 peint = mix(plaque, creux, sE * mix(0.8, 0.55, bouleau));
    peint *= 0.88 + 0.24 * ec;
    float mousse = sE * (1.0 - smoothstep(0.05, 0.55, vPosL.y + (vnoise(vPosL.xz * 4.0) - 0.5) * 0.3)) * (1.0 - bouleau);
    peint = mix(peint, vec3(0.4, 0.5, 0.3) * (0.85 + 0.3 * ec), mousse * 0.5);
    brosse = mix(brosse, peint, ecPres);
  }
  albedo = mix(albedo, brosse, vEcorce);
  #endif
  #ifdef ROCHE
  // ROCHERS (ROC-001, ROC-002) : la forme reste celle du modèle ; la matière vient d'ici. Repère du
  // modèle (vPosR) pour ce qui suit la pierre, monde (pr) pour ce qui se raccorde au sol.
  {
    const vec3 LR = vec3(0.299, 0.587, 0.114);
    float mousseP = smoothstep(0.03, 0.1, albedo.g - max(albedo.r, albedo.b));
    float roc = 1.0 - mousseP;
    vec2 o = vOrig.xz + uWorldOffset.xz;
    float t = hash12(floor(o * 3.0) + 0.71);
    #ifdef MOUSSU
    // rocher moussu : le chapeau de mousse du modèle (un couvercle plat) est remplacé par une mousse peinte
    // sur la pierre (4. plus bas), qui épouse sa forme
    if (mousseP > 0.5) discard;
    #endif
    // 1. relief ciselé : facettes douces et strates, en relief d'ombrage (comme les plis, au pixel)
    vec3 dirS = normalize(vec3(fract(t * 13.1) - 0.5, 1.6, fract(t * 5.7) - 0.5));
    float sS = dot(vPosR, dirS) * 7.0 + vnoise(vPosR.xz * 3.0 + t * 9.0) * 2.0;
    float hR = (vnoise(vPosR.xz * 2.2 + vPosR.y * 1.3) * 0.7 + vnoise(vPosR.zy * 4.1 + 3.3) * 0.3) * 0.11
             + smoothstep(0.3, 0.7, sin(sS) * 0.5 + 0.5) * 0.012;
    vec3 dpx = dFdx(vWorldPos);
    vec3 dpy = dFdy(vWorldPos);
    vec3 r1 = cross(dpy, N);
    vec3 r2 = cross(N, dpx);
    float det = dot(dpx, r1);
    vec3 grad = (dFdx(hR) * r1 + dFdy(hR) * r2) / (abs(det) + 1e-12) * sign(det);
    N = normalize(N - grad * vSc * roc * 0.9);
    // 2. teinte de chaque rocher (chaud ocre ou froid ardoise) et valeur ; strates un peu plus claires
    vec3 teinte = mix(vec3(0.93, 0.95, 1.06), vec3(1.06, 0.98, 0.88), t) * (0.94 + 0.12 * fract(t * 7.3));
    float strate = smoothstep(0.2, 0.9, sin(sS) * 0.5 + 0.5);
    albedo = mix(albedo, albedo * teinte * (0.94 + 0.1 * strate), roc);
    // réaliste (21/12/2026, références) : granit gris à peine teinté par la roche du biome, taches sombres de 20 cm et
    // cristaux de 2 cm qui s'effacent avec la distance
    if (uStyle > 0.5) {
      float gris = dot(albedo, LR);
      vec3 granit = mix(vec3(gris), albedo, 0.35) * vec3(0.74, 0.75, 0.74);
      vec3 pg = vPosR * vSc;
      float tache = vnoise(pg.xz * 5.1 + pg.y * 3.7 + t * 11.0) * 0.6 + vnoise(pg.zy * 9.3 + 2.1) * 0.4;
      granit *= 0.78 + 0.4 * tache;
      float cristal = 1.0 - smoothstep(6.0, 22.0, vViewDist);
      if (cristal > 0.0) granit *= 1.0 + (vnoise(pg.xz * 46.0 + pg.y * 31.0) - 0.5) * 0.42 * cristal;
      albedo = mix(albedo, granit, roc);
    }
    // 3. lichen ocre en petites taches, rare
    vec3 pr = vPosR * vSc + vec3(o.x, 0.0, o.y);
    float lic = smoothstep(0.76, 0.84, vnoise(pr.xz * 2.6 + pr.y * 1.7)) * roc;
    albedo = mix(albedo, vec3(0.88, 0.72, 0.42) * (dot(albedo, LR) / 0.62), lic * 0.4);
    // 4. mousse sur le dessus (faces au ciel, bord brouillé), vert sourd accordé au tapis
    float dessus = smoothstep(0.5, 0.88, N.y + (vnoise(pr.xz * 1.8) - 0.5) * 0.5);
    float mo = dessus * smoothstep(0.4, 0.7, vnoise(pr.xz * 0.9 + 3.1)) * roc * 0.7;
    #ifdef MOUSSU
    // tapis de mousse épais sur le dessus et coulant un peu sur les flancs, bord frangé
    float haut = smoothstep(0.25, 0.55, vPosR.y + (vnoise(vPosR.xz * 4.0 + t * 5.0) - 0.5) * 0.3);
    mo = max(mo, smoothstep(0.05, 0.45, N.y + 0.25) * haut * 0.95);
    #endif
    albedo = mix(albedo, vec3(0.52, 0.62, 0.36) * (0.9 + 0.2 * vnoise(pr.xz * 6.0)), mo);
    // 5. pied : ancré dans le sol, plus sombre et plus froid sur le premier tiers de mètre
    float pied = 1.0 - smoothstep(0.0, 0.28 * vSc, vWorldPos.y - vOrig.y);
    albedo *= mix(vec3(1.0), vec3(0.84, 0.85, 0.92), pied * 0.45);
  }
  #endif
  #if defined(MATIERES) || defined(PLIS)
  float matRoughP = -1.0;
  float matMetalP = -1.0;
  #endif
  #if defined(CATALOGUE) && defined(VITRES)
  // vitrage au plomb : la résille de plomb est éclairée comme un métal terne, le verre plus bas (vitreReel)
  vec4 verreC = vec4(0.0);
  vec3 verreN = N;
  if (vVitre < -1.5) {
    vec3 nV = normalize(vec3(vNorO.x, 0.0, vNorO.z) + vec3(1e-5, 0.0, 0.0));
    vec3 uvV = vec3(vec2(dot(vPosO, vec3(-nV.z, 0.0, nV.x)), vPosO.y) / MATP_TUILE[7], 13.0);
    verreC = texture(uMatCouleur, uvV);
    vec4 verreR = texture(uMatRelief, uvV);
    vec3 tV = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
    vec2 pV2 = (verreR.xy * 2.0 - 1.0) * mix(0.2, 1.0, verreC.a);
    verreN = normalize(N + tV * pV2.x + cross(N, tV) * pV2.y);
    N = mix(N, verreN, verreC.a);
    albedo = verreC.rgb * mix(1.0, verreR.a, 0.7);
    matRoughP = clamp(verreR.b, 0.3, 1.0);
    matMetalP = 0.5;
  }
  #endif
  #ifdef MATIERES
  float codeM = floor(vMat + 0.02);
  if (codeM > 10.5 && uMatieres > 0.0) {
    // repère de la pièce : la pose d'une pièce est une rotation, retrouvée par les dérivées de la position dans le
    // monde et dans la pièce ; le fil suit chaque poutre, chaque pierre a son propre morceau de roche
    int cp = int(codeM - 10.5);
    vec3 aW = dFdx(vWorldPos);
    vec3 aL = dFdx(vLoc.xyz);
    vec3 nW = normalize(cross(aW, dFdy(vWorldPos)) + 1e-12);
    vec3 nL = normalize(cross(aL, dFdy(vLoc.xyz)) + 1e-12);
    vec3 tW = normalize(aW + 1e-12);
    vec3 tL = normalize(aL + 1e-12);
    mat3 RW = mat3(tW, cross(nW, tW), nW);
    mat3 RL = mat3(tL, cross(nL, tL), nL);
    vec3 NL = normalize(RL * (N * RW));
    // plans choisis surtout par la facette (la normale lissée d'une arête usée étirerait la matière sur son flanc)
    vec3 w = pow(abs(normalize(NL * 0.4 + nL * (dot(nL, NL) < 0.0 ? -1.0 : 1.0))), vec3(6.0));
    w /= w.x + w.y + w.z;
    vec4 cx; vec4 cy; vec4 cz; vec4 rx; vec4 ry; vec4 rz;
    matTri(float(cp) + 6.0, MATP_P(cp), false, cx, cy, cz, rx, ry, rz);
    #ifdef CATALOGUE
    if (cp == 2 || cp == 6) {
      // enduit et mortier, d'un seul tenant : deux endroits de la tuile mêlés par plages, la répétition disparaît
      vec4 ex; vec4 ey; vec4 ez; vec4 sx; vec4 sy; vec4 sz;
      matTri(float(cp) + 6.0, MATP_P(cp) + vec3(0.37, 0.61, 0.23), false, ex, ey, ez, sx, sy, sz);
      float me = smoothstep(0.42, 0.58, vnoise(wA.xz * 1.3 + wA.y * vec2(1.1, 0.9)) + (ex.a * w.x + ey.a * w.y + ez.a * w.z - 0.5) * 0.25);
      cx = mix(cx, ex, me); cy = mix(cy, ey, me); cz = mix(cz, ez, me);
      rx = mix(rx, sx, me); ry = mix(ry, sy, me); rz = mix(rz, sz, me);
    }
    #endif
    vec4 cM = cx * w.x + cy * w.y + cz * w.z;
    float rgM = rx.b * w.x + ry.b * w.y + rz.b * w.z;
    float aoM = rx.a * w.x + ry.a * w.y + rz.a * w.z;
    float presM = 1.0 - smoothstep(45.0, 90.0, vViewDist);
    float kM = uMatieres * mix(0.6, 1.0, uStyle);
    vec3 Nm = normalize(RW * (matNormale(NL, w, rx, ry, rz, MATP_REL[cp]) * RL));
    vec3 albM = albedo * mix(vec3(1.0), cM.rgb * 2.0, MATP_COUL[cp]);
    float rM = rgM;
    // temps qui passe, à l'échelle du mur : nuages de patine ; coulures sous les appuis et les égouts (enduit)
    float nue = vnoise(wA.xz * 0.55 + wA.y * 0.43) * 0.6 + vnoise(wA.xz * 1.9 + wA.yx * 1.3) * 0.4;
    albM *= mix(vec3(1.0), mix(vec3(0.86, 0.85, 0.84), vec3(1.16, 1.15, 1.14), nue), cp == 2 ? 0.5 : 1.0);
    if (cp == 2) {
      float coul = smoothstep(0.55, 0.9, vnoise(vec2((wA.x + wA.z) * 5.0, wA.y * 0.35))) * smoothstep(0.35, 0.7, vnoise(vec2((wA.x - wA.z) * 0.8, wA.y * 0.5 + 7.0)));
      albM *= mix(vec3(1.0), vec3(0.84, 0.81, 0.74), coul * 0.7 * (1.0 - abs(N.y)));
    }
    // mousse : celle de la pièce (aMat) et celle des dessus de pierre ; elle part des creux, les bosses restent nues
    float mo = clamp((vMat - codeM) / 0.9, 0.0, 1.0);
    if (cp < 2) mo = max(mo, smoothstep(0.75, 0.97, N.y) * smoothstep(0.5, 0.85, vnoise(wA.xz * 0.9 + 3.1)) * 0.45);
    vec3 wm = pow(abs(N), vec3(4.0));
    wm /= wm.x + wm.y + wm.z;
    vec4 mx; vec4 my; vec4 mz; vec4 nx; vec4 ny; vec4 nz;
    matTri(5.0, wA / MAT_ECH[5], false, mx, my, mz, nx, ny, nz);
    vec3 mCol = mx.rgb * wm.x + my.rgb * wm.y + mz.rgb * wm.z;
    float seuil = (1.0 - cM.a) * 0.6 + dot(mCol, vec3(0.3, 0.59, 0.11)) * 0.5 + vnoise(wA.xz * 7.0 + wA.y * 5.0) * 0.35;
    float couvre = smoothstep(1.05 - mo, 1.3 - mo, seuil) * step(0.001, mo);
    albM = mix(albM, mCol * vec3(0.95, 1.0, 0.85), couvre);
    Nm = normalize(mix(Nm, matNormale(N, wm, nx, ny, nz, MAT_REL[5]), couvre * 0.8));
    rM = mix(rM, 0.95, couvre);
    // ombre des creux : celle de la matière, puis celle de la pièce (joints, dessous d'ardoise)
    #ifdef CATALOGUE
    rM = mix(1.0, rM, smoothstep(0.35, 0.9, aoM)); // un creux ne brille pas
    #endif
    albM *= mix(1.0, aoM, 0.75 * (1.0 - couvre * 0.6)) * mix(0.5, 1.0, clamp(vLoc.w, 0.0, 1.0));
    if (cp == 5) {
      // fer forgé : métal, sauf la rouille (plus rugueuse)
      rM = mix(0.3, 0.75, smoothstep(0.35, 0.75, rgM));
      matMetalP = mix(-1.0, 0.85, kM);
    }
    albedo = mix(albedo, albM, kM);
    N = normalize(mix(N, Nm, presM * kM));
    matRoughP = mix(-1.0, clamp(rM, 0.28, 1.0), kM);
  } else if (codeM > 1.5 && uMatieres > 0.0) {
    bool hor = abs(codeM - 8.0) < 0.5;
    bool laiton = abs(codeM - 9.0) < 0.5;
    bool brique = abs(codeM - 10.0) < 0.5;
    // couches de la pile : boisH lit le bois, le laiton le fer, la brique la pierre (relief seulement)
    float couche = hor ? 2.0 : laiton ? 4.0 : brique ? 0.0 : codeM - 2.0;
    int ci = int(couche + 0.5);
    float partMousse = codeM > 6.5 && codeM < 7.5 ? 1.0 : clamp((vMat - codeM) / 0.9, 0.0, 1.0);
    vec3 p = wA / (brique ? 0.45 : MAT_ECH[ci]);
    vec3 w = pow(abs(N), vec3(4.0));
    w /= w.x + w.y + w.z;
    vec4 cx; vec4 cy; vec4 cz; vec4 rx; vec4 ry; vec4 rz;
    matTri(couche, p, hor, cx, cy, cz, rx, ry, rz);
    vec3 detail = (cx.rgb * w.x + cy.rgb * w.y + cz.rgb * w.z) * 1.3703;
    float rgM = rx.b * w.x + ry.b * w.y + rz.b * w.z;
    // de près : relief entier ; au loin (au-delà de 60 m) la couleur seule, sans scintillement
    float presM = 1.0 - smoothstep(45.0, 90.0, vViewDist);
    float kM = uMatieres * mix(0.6, 1.0, uStyle);
    vec3 Nm = matNormale(N, w, rx, ry, rz, MAT_REL[ci]);
    vec3 albM = albedo * mix(vec3(1.0), detail, kM);
    // mousse : part portée par la pièce, et mousse naturelle sur les dessus de pierre et d'ardoise
    vec3 pm = wA / MAT_ECH[5];
    vec4 mx; vec4 my; vec4 mz; vec4 nx; vec4 ny; vec4 nz;
    matTri(5.0, pm, false, mx, my, mz, nx, ny, nz);
    vec3 mCol = mx.rgb * w.x + my.rgb * w.y + mz.rgb * w.z;
    float mLum = dot(mCol, vec3(0.299, 0.587, 0.114));
    // mousse naturelle : dessus presque plats de la pierre seulement (chaperons, marches), en taches ; les
    // toits (même peu pentus) n'en reçoivent que si la pièce le demande
    float pierreuse = ci == 0 ? 1.0 : 0.0;
    float dessus = smoothstep(0.8, 0.97, N.y) * pierreuse * smoothstep(0.55, 0.85, vnoise(wA.xz * 0.7 + 3.1)) * 0.4;
    float mo = max(partMousse, dessus);
    // bord frangé : la mousse gagne d'abord les creux clairs de la photo de mousse
    float couvre = smoothstep(1.0 - mo, 1.0 - mo + 0.25, mLum * 1.6 + vnoise(wA.xz * 9.0 + wA.y * 3.0) * 0.35) * step(0.001, mo);
    couvre = max(couvre, step(0.999, mo));
    albM = mix(albM, mCol * vec3(0.95, 1.0, 0.85), couvre * kM);
    Nm = normalize(mix(Nm, matNormale(N, w, nx, ny, nz, MAT_REL[5]), couvre));
    float rM = mix(rgM, nx.b * w.x + ny.b * w.y + nz.b * w.z, couvre);
    if (brique) {
      // TERRE CUITE (06/12/2026) : la couleur de la brique (sommets) garde la main ; la photo de la pierre
      // ne donne que le relief (atténué) ; grain de sable et pores sombres de 2 à 5 mm, nuages de cuisson
      // (coups de feu plus sombres et plus rouges, de 20 à 40 cm), salpêtre blanchâtre en taches ; mate (0,72 à 0,92), quelques briques vernissées plus lisses (reflets du soleil)
      float grainB = vnoise(wA.xz * 90.0 + wA.y * 77.0) * 0.6 + vnoise(wA.xy * 210.0 + wA.z * 150.0) * 0.4;
      float pores = smoothstep(0.78, 0.9, vnoise(wA.xz * 160.0 + wA.yx * 140.0));
      float feu = smoothstep(0.45, 0.85, vnoise(wA.xz * 3.1 + wA.y * 4.3 + 11.0));
      vec3 cuite = albedo * (0.9 + 0.2 * grainB) * mix(vec3(1.0), vec3(0.78, 0.62, 0.58), feu * 0.6);
      cuite *= 1.0 - pores * 0.28;
      float salpetre = smoothstep(0.62, 0.86, vnoise(wA.xz * 1.7 + wA.y * 0.9 + 4.0));
      cuite = mix(cuite, vec3(0.9, 0.87, 0.8), salpetre * 0.22 * (0.5 + 0.5 * grainB));
      albM = mix(albedo, cuite, kM);
      // cellule d'une brique de 33 × 15 cm (murs alignés sur les axes) : une sur douze vernissée
      vec3 cel = floor(wA / vec3(0.333, 0.15, 0.333));
      float vernie = step(0.92, fract(sin(dot(cel, vec3(12.9898, 78.233, 37.719))) * 43758.5453));
      rM = mix(mix(0.92, 0.72, grainB), 0.32, vernie) + pores * 0.06;
      Nm = normalize(mix(N, Nm, 0.55));
    }
    if (laiton) {
      // laiton : sa couleur, la photo du fer ne fait que le ternir par plaques ; poli, rugosité 0,2 à 0,45
      albM = mix(albedo, albM, 0.3);
      rM = 0.2 + 0.25 * rgM;
      matMetalP = mix(-1.0, 1.0, kM);
    }
    if (codeM > 5.5 && codeM < 6.5) {
      // fer (fonte peinte, ferrures) : métal un peu terni, la rouille de la photo plus rugueuse
      rM = mix(0.32, 0.7, smoothstep(0.4, 0.9, rgM));
      matMetalP = mix(-1.0, 0.85, kM);
    }
    albedo = albM;
    N = normalize(mix(N, Nm, presM * kM));
    matRoughP = mix(-1.0, clamp(rM, laiton ? 0.15 : 0.3, 1.0), kM);
  }
  #endif
  #ifdef FACE
  // visage peint : bouche puis yeux (atlas prémultiplié), sur la couleur de peau
  vec4 fm = texture(uFaceTex, uMouthCell.xy + vUv * uMouthCell.zw);
  #ifdef CARTES_PERSO
  fm = vec4(0.0); // nez et lèvre : dans la carte
  #endif
  albedo = albedo * (1.0 - fm.a) + fm.rgb;
  vec4 fe = texture(uFaceTex, uEyeCell.xy + vUv * uEyeCell.zw);
  #ifdef FENTES
  #ifdef CARTES_PERSO
  fe *= max(uMuscle[13] - 0.78, 0.0); // le rose du repos est dans la carte : le fard n'ajoute que l'émotion
  #else
  fe *= uMuscle[13]; // joues plus ou moins rouges
  #endif
  #endif
  albedo = albedo * (1.0 - fe.a) + fe.rgb;
  #ifdef FENTES
  // paupière : la peau qui couvre le globe en prend la rondeur, un peu plus rose et sombre vers les cils
  float eV = length(qV / uOeil.zw);
  float closV = smoothstep(0.02, 0.4, max(uPaupiere.x, coteV > 0.0 ? uPaupiere2.z : uPaupiere2.y));
  float paupV = (1.0 - smoothstep(0.75, 1.15, eV)) * closV;
  // forme lisse de la joue et de la paupière (le pli sculpté, trop fin pour le maillage, devient une ombre douce)
  vec3 lisseV = normalize(cross(vDroite, vHautV) + vDroite * coteV * (0.53 + 0.5 * qV.x / uOeil.z) + vHautV * (0.06 + 0.55 * qV.y / uOeil.w * closV));
  N = normalize(mix(N, lisseV, (1.0 - smoothstep(1.3, 1.75, eV)) * mix(0.55, 0.9, closV)
    #ifdef CARTES_PERSO
    * closV // l'œil ouvert garde le pli cuit
    #endif
  ));
  float pliV = exp(-pow((eV - 1.17) / 0.055, 2.0)) * smoothstep(0.1, 0.7, qV.y / uOeil.w) * mix(0.35, 1.0, closV);
  // front : deux creux doux entre les sourcils froncés (un enfant n'a pas de rides)
  float xF = abs(pV.x);
  float dF = (xF - 0.0085 - 0.12 * (pV.y - 1.232)) / 0.0042;
  float ride = exp(-dF * dF) * smoothstep(1.214, 1.23, pV.y) * smoothstep(1.25, 1.234, pV.y) * clamp(uMuscle[12], 0.0, 1.0);
  N = normalize(N + vDroite * coteV * dF * ride * 0.28);
  albedo *= mix(vec3(1.0), vec3(0.84, 0.68, 0.63), ride * 0.5);
  albedo *= mix(vec3(1.0), vec3(0.98, 0.91, 0.89), paupV) * mix(vec3(1.0), vec3(0.9, 0.78, 0.74), pliV * 0.6);
  #endif
  #endif
  #ifdef OEIL
  albedo = peindreOeil(N);
  #endif
  #ifdef TERRAIN
  // ÉCONOMIE (17/12/2026, vue étendue) : le relief couvre une grande part de l'écran et chaque bruit coûte. Un motif
  // n'est calculé que là où il se voit : sable, herbe, paroi, altitude (même image) ; passé 420 à 620 m, les motifs
  // plus fins qu'un pixel (onde de vent, pinceau, rides) laissent leur valeur moyenne : ils ne scintillent plus.
  float finT = 1.0 - smoothstep(420.0, 620.0, vViewDist);
  // rides de sable sur la plage
  // (style peint seulement : le réaliste a sa matière, shaders/sable.js)
  float sand = uStyle > 0.5 ? 0.0 : smoothstep(0.78, 0.6, vWorldPos.y) * smoothstep(-0.2, 0.08, vWorldPos.y) * smoothstep(0.85, 0.95, N.y);
  if (sand * finT > 0.0) {
    float ripple = sin(dot(wA.xz, vec2(0.8, 0.6)) * 6.0 + vnoise(wA.xz * 0.7) * 5.0);
    albedo *= 1.0 - sand * smoothstep(0.6, 0.95, ripple) * 0.05 * finT;
  }
  // terre et roche (relief) : sur le sol vert, passé 20° de pente, la terre chaude d'automne se
  // découvre par plaques (solNu, HERBE : les brins s'y effacent) ; lisière un peu plus sombre
  const vec3 LT = vec3(0.299, 0.587, 0.114);
  float verte = smoothstep(0.03, 0.1, albedo.g - max(albedo.r, albedo.b)) * smoothstep(0.75, 0.95, vWorldPos.y);
  float nu = verte > 0.0 ? solNu(wA.xz, N.y) * verte : 0.0;
  if (nu > 0.0) {
    vec3 terre = mix(vec3(0.57, 0.47, 0.37), vec3(0.67, 0.57, 0.43), vnoise(wA.xz / 5.0 + 7.7));
    terre *= clamp(dot(albedo, LT) / 0.42, 0.75, 1.15);
    albedo = mix(albedo, terre, nu * 0.75);
    albedo *= 1.0 - 0.32 * nu * (1.0 - nu) * verte;
  }
  // touches peintes sur l'herbe et strates dans la falaise
  float grassMask = smoothstep(0.75, 0.9, N.y) * smoothstep(0.75, 0.95, vWorldPos.y);
  // à l'altitude des neiges, neige et pierre pâle ne reçoivent pas ces touches : verdies, elles passaient pour de l'herbe
  grassMask *= 1.0 - smoothstep(150.0, 210.0, wA.y) * (1.0 - smoothstep(0.0, 0.03, albedo.g - max(albedo.r, albedo.b)));
  if (grassMask > 0.0) albedo = grassTouches(albedo, wA, grassMask);
  // sol herbeux (vert) : mêmes plaques et mêmes ondes de vent que les brins du tapis
  // (réaliste : seuil plus bas, les sols vert-de-gris des zones comptent aussi pour de l'herbe)
  float kPre = 0.0; // relief de l'herbe vue de loin : part et hauteur (m)
  float hPre = 0.0;
  float herbeuse = grassMask * smoothstep(mix(0.03, 0.005, uStyle), mix(0.1, 0.05, uStyle), albedo.g - max(albedo.r, albedo.b));
  // lisière entre herbe et pierre : découpée par touffes, au lieu d'un fondu de plusieurs mètres (un voile pâle au
  // pied des parois) ; loin du sable des plages
  float lisiere = herbeuse * (1.0 - herbeuse) > 0.002 && uFalaises.x > 0.5 ? smoothstep(5.0, 10.0, wA.y) : 0.0;
  if (lisiere > 0.0) {
    float touffe = vnoise(wA.xz * 0.45) * 0.6 - 0.3;
    if (vViewDist < 120.0) touffe += (vnoise(wA.xz * 2.3) - 0.5) * 0.5 * smoothstep(120.0, 60.0, vViewDist);
    herbeuse = mix(herbeuse, smoothstep(0.42, 0.58, herbeuse + touffe), lisiere);
  }
  if (herbeuse > 0.0) {
    albedo = mix(albedo, herbeVarie(albedo, herbePlaque(wA.xz)), herbeuse);
    albedo *= 1.0 + 0.1 * (finT > 0.0 ? mix(0.2 * uWindStrength, herbeOnde(wA.xz), finT) : 0.2 * uWindStrength) * herbeuse;
    albedo = mix(albedo, herbePastel(albedo * (finT > 0.0 ? mix(1.0, herbePinceau(wA.xz), finT) : 1.0), 0.2), herbeuse);
    // réaliste : le sol sous l'herbe prend la couleur du tapis du biome (uSolHerbe : paletteHerbe.sol,
    // biomes.js), à la valeur relative de la couleur peinte (plaques et zones gardées), puis le vert dense des
    // brins (herbeReel) ; vu de haut, le pré n'est plus le vert-de-gris pâle de la palette peinte
    vec3 pre = mix(albedo, uSolHerbe * clamp(dot(albedo, LT) / 0.72, 0.75, 1.2), 0.75 * uStyle);
    albedo = mix(albedo, herbeReel(pre), herbeuse);
    if (uStyle > 0.5) {
      // sous le tapis de brins (HerbeSystem) : l'ombre du pré, terre et chaume entre les pieds ; plus loin, le sol
      // porte seul le grain de l'herbe (touffes de 30 cm à 2 m), qui s'estompe avec la distance
      float pres = uTapis.w * (1.0 - smoothstep(uTapis.z * 0.5, uTapis.z * 0.97, distance(vWorldPos.xz, uTapis.xy)));
      // herbe rase (herbeRase) : terre sèche et claire qui se découvre par plaques
      float rase = herbeRase(wA.xz) * herbeuse;
      if (rase > 0.0) {
        vec3 use = mix(vec3(0.45, 0.45, 0.32), vec3(0.56, 0.52, 0.41), smoothstep(0.35, 0.75, vnoise(wA.xz / 1.7 + 4.1)));
        albedo = mix(albedo, use, rase * 0.45);
      }
      albedo *= mix(vec3(1.0), mix(vec3(0.86, 0.88, 0.84), vec3(0.98), rase), pres * herbeuse);
      // entre les touffes, de près : chaume et brins couchés (3 et 12 cm), creux de terre plus sombres
      float presSol = pres * herbeuse * (1.0 - smoothstep(9.0, 26.0, vViewDist));
      if (presSol > 0.01) {
        float ch = vnoise(wA.xz * 34.0 + vnoise(wA.xz * 9.0) * 3.0) * 0.6 + vnoise(wA.xz * 11.3 + 2.7) * 0.4;
        vec3 chaume = mix(albedo * vec3(0.76, 0.77, 0.76), albedo * vec3(1.16, 1.13, 1.06), smoothstep(0.2, 0.8, ch));
        albedo = mix(albedo, chaume, presSol);
      }
      float grain = (1.0 - pres) * herbeuse * finT;
      if (grain > 0.0) {
        float fin = 1.0 - smoothstep(60.0, 200.0, vViewDist);
        float g = (vnoise(wA.xz * 0.62 + 3.3) - 0.5) * 0.5 + (vnoise(wA.xz * 1.7) - 0.5) * 0.45;
        if (fin > 0.0) g += (vnoise(wA.xz * vec2(4.3, 3.7)) - 0.5) * 0.6 * fin;
        albedo *= 1.0 + g * 0.55 * grain;
        albedo = mix(albedo, albedo * vec3(1.04, 1.03, 0.9), clamp(g, 0.0, 1.0) * grain);
        // plus loin que les brins : masses d'herbe hautes et creux, plages de paille et de vert dense (23/12/2026)
        kPre = grain * smoothstep(35.0, 85.0, vViewDist);
        if (kPre > 0.0) {
          vec3 m = herbeMasses(wA.xz);
          hPre = m.x * 0.55 + m.y * 1.1;
          albedo = mix(albedo, herbeMassesTeinte(albedo, m), kPre);
        }
      }
    }
    // nappes de fleurs blanches : sous les vraies fleurs lointaines (render/herbe/fleursLoin.js), le sol ne
    // s'éclaircit qu'à moitié, pour qu'elles s'en détachent ; au-delà de 750 m il porte seul leur couleur
    float relais = smoothstep(32.0, 72.0, vViewDist) * uFleurs * herbeuse;
    // boutons d'or : un fond doré discret sous les vraies fleurs, puis la couleur du champ au-delà de 750 m
    if (relais > 0.0) {
      float dore = fleursJaunes(wA.xz) * relais;
      if (dore > 0.0) {
        float touf = finT > 0.0 ? mix(0.7, 0.35 + 0.7 * vnoise(wA.xz / 2.3 + 1.9), finT) : 0.7;
        albedo = mix(albedo, vec3(0.96, 0.8, 0.03), dore * touf * mix(0.42, 0.85, smoothstep(420.0, 750.0, vViewDist)));
      }
    }
    if (relais > 0.0) relais *= fleursNappe(wA.xz);
    if (relais > 0.0) {
      // touffes plus ou moins serrées (3 et 11 m) : le champ garde du relief à toute distance
      float serre = vnoise(wA.xz / 11.0 + 4.7) * 0.5 + 0.25;
      if (finT > 0.0) serre = mix(serre, serre * 0.5 + vnoise(wA.xz / 2.6) * 0.5, finT);
      float semis = mix(0.52, 0.98, smoothstep(0.25, 0.7, serre));
      semis *= mix(0.42, 1.0, smoothstep(420.0, 750.0, vViewDist));
      albedo = mix(albedo, vec3(0.97, 0.95, 0.90), relais * semis);
    }
    // fleurs des prés (render/herbe/especes.js) : relais du sol quand les portraits s'effacent (fin des anneaux
    // d'herbe), en touffes pour que le voile garde du grain
    float pres = smoothstep(46.0, 66.0, vViewDist) * herbeuse;
    if (pres > 0.0) {
      // des points de couleur dans le vert, pas un mélange (rouge + vert donnait des plaques rouille, 23/12/2026) ; plus loin
      // qu'un point par pixel, un voile léger
      float pt = smoothstep(0.6, 0.72, vnoise(wA.xz * 1.9 + 8.3) * 0.75 + vnoise(wA.xz * 4.7) * 0.25) * 2.6;
      float px = length(fwidth(wA.xz));
      albedo = fleursPres(albedo, wA.xz, pres * mix(pt, 0.22, smoothstep(0.35, 1.3, px)));
    }
  }
  matHerbe = herbeuse;
  // couleur avant les retouches de falaise (roche stratifiée, shaders/roche.js)
  vec3 albedoFal = albedo;
  // roche des montagnes active : elle remplace les retouches peintes des parois (strates, coulées, ravines)
  bool peinte = uFalaises.x < 0.5;
  float cliff = peinte ? 1.0 - smoothstep(0.55, 0.8, N.y) : 0.0;
  if (cliff > 0.0) {
    float strata = finT > 0.0 ? sin(vWorldPos.y * 5.5 + vnoise(wA.xz * 0.5) * 3.0) * finT : 0.0;
    albedo = mix(albedo, albedo * (0.93 + 0.08 * strata), cliff);
  }
  // roche des falaises et des montagnes : grès chaud en bas, pierre plus claire et froide (lavande) en
  // altitude (limite brouillée de ± 25 m, pas de bandes), veines rose poussiéreux de 20 à 30 m, grain de
  // 3 m ; à la valeur de la couleur peinte (la DA des zones garde la main), neige épargnée
  vec3 roche = albedo;
  if (cliff > 0.0) {
    float altR = vWorldPos.y + (vnoise(wA.xz / 60.0) - 0.5) * 50.0;
    roche = mix(vec3(0.8, 0.63, 0.5), vec3(0.74, 0.7, 0.8), smoothstep(50.0, 180.0, altR));
    roche = mix(roche, vec3(0.86, 0.66, 0.62), smoothstep(0.55, 0.8, vnoise(wA.xz / 27.0 + wA.y * 0.02)) * 0.5);
    roche *= clamp(dot(albedo, LT) / 0.5, 0.7, 1.15) * (0.92 + 0.12 * (finT > 0.0 ? mix(0.5, vnoise(wA.xz * 0.35 + wA.y * 0.5), finT) : 0.5));
  }
  // neige : presque blanche seulement (les parois claires du biome givré, #c9d8e8, ne sont pas de la neige ;
  // l'ancien seuil de 0,72 coupait toutes les retouches de roche sur ces montagnes)
  float neige = smoothstep(0.86, 0.95, min(albedo.r, min(albedo.g, albedo.b)));
  albedo = mix(albedo, roche, cliff * 0.55 * (1.0 - neige));
  // coulées d'érosion : traînées verticales le long de la paroi (bruit étiré dans la pente, 1 m de large,
  // 12 m de haut), plus sombres et plus froides dans les creux ; et arêtes un peu plus claires au soleil
  vec2 hz = normalize(vec2(-N.z, N.x) + vec2(1e-4));
  float uC = dot(wA.xz, hz);
  float coulee = 0.5;
  if (cliff * finT > 0.0) coulee = mix(0.5, vnoise(vec2(uC * 1.1, wA.y / 12.0)) * 0.65 + vnoise(vec2(uC * 3.3 + 5.0, wA.y / 5.0)) * 0.35, finT);
  albedo *= mix(vec3(1.0), mix(vec3(0.84, 0.85, 0.94), vec3(1.07, 1.03, 0.97), coulee), cliff * 0.7 * (1.0 - neige));
  // MONTAGNES (23/11, 2e passe), à lire de loin (silhouettes des îles au-delà de 600 m, même shader) :
  // 1. ravines larges (8 m × 70 m) sur toutes les pentes, creux froids et arêtes claires ;
  // deux octaves fixes dans le monde : la fine (8 m) de près, la large (40 m × 300 m) prend le relais au
  // loin, où la fine fait moins d'un pixel et disparaît sous la peinture (rien ne glisse en marchant) ; chacune
  // n'est calculée que là où elle compte
  float loinM = smoothstep(250.0, 700.0, vViewDist);
  float penteM = peinte ? 1.0 - smoothstep(0.6, 0.92, N.y) : 0.0;
  if (penteM > 0.0) {
    float ravP = loinM < 1.0 ? vnoise(vec2(uC * 0.12, wA.y / 70.0)) * 0.7 + vnoise(vec2(uC * 0.35 + 3.0, wA.y / 30.0)) * 0.3 : 0.0;
    float ravL = loinM > 0.0 ? vnoise(vec2(uC / 40.0 + 9.1, wA.y / 260.0)) * 0.7 + vnoise(vec2(uC / 17.0, wA.y / 110.0)) * 0.3 : 0.0;
    float rav = mix(ravP, ravL, loinM);
    albedo *= mix(vec3(1.0), mix(vec3(0.8, 0.81, 0.92), vec3(1.08, 1.05, 0.98), smoothstep(0.3, 0.7, rav)), penteM * mix(0.55, 0.65, loinM) * (1.0 - neige));
  }
  // 2. maquis et bosquets sur les flancs raides, de 20 à 150 m : taches de vert profond ou d'olive (des
  //    forêts vues de loin), qui donnent l'échelle et cassent le rose uniforme des parois ;
  float flancM = smoothstep(0.42, 0.62, N.y) * smoothstep(0.92, 0.8, N.y) * (1.0 - neige);
  float hautM = smoothstep(0.62, 0.86, N.y) * step(150.0, vWorldPos.y);
  if (flancM + hautM > 0.0) {
    float altM = vWorldPos.y + (vnoise(wA.xz / 80.0) - 0.5) * 40.0;
    float bandeM = smoothstep(15.0, 35.0, altM) * smoothstep(160.0, 120.0, altM) * flancM;
    if (bandeM > 0.0) {
      float maqP = loinM < 1.0 ? vnoise(wA.xz / 22.0 + 7.3) * 0.65 + vnoise(wA.xz / 9.0 - 2.1) * 0.35 : 0.0;
      float maqL = loinM > 0.0 ? vnoise(wA.xz / 110.0 + 2.2) * 0.65 + vnoise(wA.xz / 45.0 - 6.4) * 0.35 : 0.0;
      float maq = smoothstep(0.5, 0.68, mix(maqP, maqL, loinM));
      vec3 bois = mix(vec3(0.34, 0.46, 0.31), vec3(0.52, 0.47, 0.29), vnoise(wA.xz / 60.0)) * (0.88 + 0.24 * vnoise(wA.xz / 4.0));
      albedo = mix(albedo, bois * clamp(dot(albedo, LT) / 0.5, 0.75, 1.1), maq * bandeM * 0.6);
    }
    // 3. en altitude : poudre claire sur les replats au-dessus de 170 m (pas sur les parois)
    float poudre = smoothstep(170.0, 230.0, altM) * hautM;
    if (poudre > 0.0) albedo = mix(albedo, vec3(0.93, 0.93, 0.97), poudre * smoothstep(0.38, 0.62, vnoise(wA.xz / 14.0)) * 0.6 * (1.0 - neige));
  }
  // ROCHE DES MONTAGNES : sur les parois raides, elle remplace les retouches ci-dessus
  // (bascule pipeline.settings.falaises ; shaders/roche.js)
  falaiseRoche(albedo, N, albedoFal, herbeuse, wA, vViewDist, neige);
  // sous les sapins : aiguilles et humus (shaders/litiere.js)
  litiereBois(albedo, N, wA, vViewDist, neige);
  // sentiers de montagne : terre battue (shaders/terre.js)
  terreSentier(albedo, N, V, wA, vViewDist, neige);
  if (kPre * (1.0 - terreW) * (1.0 - litW) > 0.01) N = bosseler(N, hPre, 0.55 * kPre * (1.0 - terreW) * (1.0 - litW) * (1.0 - smoothstep(220.0, 480.0, vViewDist)), vWorldPos);
  // plages : grain, rides, laisse de mer et sable mouillé (shaders/sable.js)
  if (uStyle > 0.5 && wA.y < 3.4) sablePlage(albedo, N, vColor, wA, vViewDist, uTime);
  matHerbe *= (1.0 - terreW) * (1.0 - litW);
  matTerre = max(terreW, litW);
  falW *= (1.0 - terreW) * (1.0 - litW);
  // gravier et vase des rivières (brun sombre, gen/zones.js) : mouillés, la neige de la saison n'y tient pas ;
  // ni entre eux et l'herbe (mélange brun-vert), où elle faisait un liseré blanc
  float lP = dot(vColor, LT);
  float jauneP = vColor.g - vColor.b;
  matNeige *= 1.0 - max(smoothstep(0.36, 0.26, lP) * smoothstep(0.0, 0.025, jauneP), smoothstep(0.8, 0.7, lP) * smoothstep(0.045, 0.08, jauneP));
  #endif
  #ifdef PLIS
  // PLIS DES VÊTEMENTS (le tissu marqué : pull, manches, salopette, jupe ; pas la peau, sa couleur ; ni le
  // sac, les bottes, la ceinture) : un relief d'ombrage, au pixel, fait des plis des jointures qui se plient
  // (taille, épaules, coudes, hanches, genoux), côté intérieur ; les creux un peu plus sombres. Au repos,
  // membres droits : rien (restent les plis modelés, corps/index.js)
  float tissu = uPlis * vTissu * (1.0 - cheveu) * smoothstep(0.06, 0.14, distance(vColor, uPeau));
  if (tissu > 0.0) {
    float creux = 0.0;
    // hauteur du relief (m)
    float hP = pliJointure(vPliA, creux) + pliJointure(vPliC, creux);
    vec3 dpx = dFdx(vWorldPos);
    vec3 dpy = dFdy(vWorldPos);
    vec3 r1 = cross(dpy, N);
    vec3 r2 = cross(N, dpx);
    float det = dot(dpx, r1);
    vec3 grad = (dFdx(hP) * r1 + dFdy(hP) * r2) / (abs(det) + 1e-12) * sign(det);
    N = normalize(N - grad * tissu);
    albedo *= 1.0 - 0.34 * tissu * creux;
  }
  #endif
  #if defined(CHARACTER) && defined(PLIS)
  // MATIÈRES DU JOUEUR (23/11/2026) : motifs dans le repère de la pose de dessin (ils suivent le tissu),
  // projetés sur deux plans verticaux mêlés selon la normale ; reconnus par la couleur et le marquage :
  //   tricot (tissu souple, pas bleu) : côtes de 1,1 cm et mailles en V de 0,8 cm ;
  //   jean (tissu bleu) : sergé en diagonale et délavé par plaques (genoux, devant), coutures plus claires ;
  //   cuir (pièces rigides brun foncé : bottes, ceinture, sac) : grain et éraflures claires ;
  //   peau : joues et nez un peu rosés (repère de la tête), rien d'autre.
  // Le joueur est repris à 65 % hors peinture (post.js) : les détails fins restent lisibles de près.
  int mJ = int(vMatP + 0.5);
  #ifdef DECOR
  // pièce au décor peint (code + 20) : aFil donne sa place dans l'image (0 à 300)
  bool orne = mJ > 20;
  if (orne) mJ -= 20;
  vec3 decor = texture(uDecor, vFil / 300.0).rgb;
  #endif
  #ifdef CARTES_PERSO
  // matière cuite : rien à dessiner
  matRoughP = masqueP.g;
  matMetalP = vMetal;
  matSpec = mix(0.35, 1.0, masqueP.r);
  #else
  if (mJ >= 2) {
    // matière déclarée par la pièce (06/12/2026, planche) : motif sur deux plans verticaux, ou sur le plan du sol
    // pour ce qui regarde vers le haut, mêlés dans une bande étroite ; relief par dérivées
    vec3 nP = normalize(vNorP);
    vec3 aP = abs(nP);
    float px = max(length(dFdx(vPosP)), length(dFdy(vPosP)));
    if (mJ <= 5) {
      float wx = smoothstep(0.4, 0.6, aP.x / max(aP.x + aP.z, 1e-3));
      float wy = smoothstep(0.72, 0.84, aP.y);
      vec2 mo = vec2(0.0);
      if (wy < 1.0) {
        if (wx < 1.0) mo += motifJoueur(mJ, vPosP.xy, px) * (1.0 - wx) * (1.0 - wy);
        if (wx > 0.0) mo += motifJoueur(mJ, vPosP.zy, px) * wx * (1.0 - wy);
      }
      if (wy > 0.0) mo += motifJoueur(mJ, vPosP.xz, px) * wy;
      vec3 dpx = dFdx(vWorldPos);
      vec3 dpy = dFdy(vWorldPos);
      vec3 r1 = cross(dpy, N);
      vec3 r2 = cross(N, dpx);
      float det = dot(dpx, r1);
      vec3 grad = (dFdx(mo.x) * r1 + dFdy(mo.x) * r2) / (abs(det) + 1e-12) * sign(det);
      N = normalize(N - clamp(grad, vec3(-0.8), vec3(0.8)));
      if (mJ == 2) {
        // délavé : crêtes plus claires et plus grises, grandes plaques usées devant
        float dela = smoothstep(0.45, 0.85, vnoise(vPosP.xy * 8.0 + 3.1) * 0.7 + vnoise(vPosP.zy * 21.0) * 0.3);
        float l = dot(albedo, vec3(0.299, 0.587, 0.114));
        vec3 pale = mix(vec3(l), albedo, 0.72) * 1.4 + vec3(0.035, 0.045, 0.06);
        albedo = mix(albedo, pale, clamp(max(mo.y, 0.0) * 0.6 + dela * 0.22, 0.0, 0.75));
        albedo *= 1.0 + 0.3 * min(mo.y, 0.0);
        // (l'image finale sature beaucoup les bleus et les verts : teintes un peu rompues, comme sur la planche)
        albedo = mix(vec3(dot(albedo, vec3(0.299, 0.587, 0.114))), albedo, 0.84);
        matRoughP = 0.82;
      } else if (mJ == 5) {
        albedo = mix(albedo, albedo * 1.35 + vec3(0.05, 0.03, 0.015), max(mo.y, 0.0) * 0.6);
        albedo *= 1.0 + 0.5 * min(mo.y, 0.0);
        matRoughP = 0.5 + 0.2 * max(mo.y, 0.0);
      } else {
        albedo *= 1.0 + (mJ == 3 ? 0.26 : 0.24) * mo.y;
        if (mJ == 4) albedo = mix(vec3(dot(albedo, vec3(0.299, 0.587, 0.114))), albedo, 0.72) * vec3(1.06, 1.0, 1.04);
        matRoughP = 0.92;
      }
    } else if (mJ == 7) {
      albedo *= 0.94 + 0.12 * vnoise(vPosP.xy * 260.0);
      matRoughP = 0.32;
      matMetalP = 1.0;
    } else if (mJ == 8) {
      // gomme : grain, salissures au ras du sol
      float sale = smoothstep(0.03, 0.0, vPosP.y) * 0.5 + smoothstep(0.62, 0.9, vnoise(vPosP.xz * 55.0 + vPosP.y * 40.0)) * 0.3;
      albedo = mix(albedo, albedo * vec3(0.72, 0.63, 0.52), sale);
      matRoughP = 0.85;
    } else if (mJ == 9) matRoughP = 0.8;
    #ifdef SCULPTE
    #ifdef DECOR
    vec2 filS = orne ? vec2(vPosP.z + 0.5 * vPosP.x, vPosP.y) * 260.0 : vFil;
    #else
    #define filS vFil
    #endif
    if ((mJ >= 10 && mJ <= 14) || (mJ >= 16 && mJ <= 18)) {
      vec2 mo = motifSculpte(mJ, filS, vPosP);
      vec3 dpx = dFdx(vWorldPos);
      vec3 dpy = dFdy(vWorldPos);
      vec3 r1 = cross(dpy, N);
      vec3 r2 = cross(N, dpx);
      float det = dot(dpx, r1);
      vec3 grad = (dFdx(mo.x) * r1 + dFdy(mo.x) * r2) / (abs(det) + 1e-12) * sign(det);
      N = normalize(N - clamp(grad, vec3(-0.8), vec3(0.8)));
      albedo *= 1.0 + (mJ == 12 ? 0.30 : mJ == 14 ? 0.22 : mJ >= 17 ? 0.42 : 0.26) * mo.y;
      matRoughP = mJ == 14 || mJ >= 16 ? 0.62 : 0.92;
    } else if (mJ == 15) matRoughP = 0.12;
    else if (mJ == 6) matRoughP = 0.58;
    #ifdef DECOR
    if (orne) {
      // creux des coutures et du gaufrage, puis fil : broderie bleu pâle, ou surpiqûre à peine plus claire que l'étoffe
      float hD = (decor.g - 0.5) * 0.0038;
      vec3 dpx = dFdx(vWorldPos);
      vec3 dpy = dFdy(vWorldPos);
      vec3 r1 = cross(dpy, N);
      vec3 r2 = cross(N, dpx);
      float det = dot(dpx, r1);
      vec3 grad = (dFdx(hD) * r1 + dFdy(hD) * r2) / (abs(det) + 1e-12) * sign(det);
      N = normalize(N - clamp(grad, vec3(-0.9), vec3(0.9)));
      albedo *= clamp(1.0 + 1.1 * (decor.g - 0.5), 0.5, 1.2);
      float flou = clamp(fwidth(decor.r) * 0.7, 0.05, 0.4);
      float fil = smoothstep(0.5 - flou, 0.5 + flou, decor.r);
      vec3 teinteFil = decor.b > 0.75 ? uBroderie : mix(albedo, vec3(0.8, 0.75, 0.68), decor.b * 0.8);
      albedo = mix(albedo, teinteFil, fil);
    }
    #endif
    #endif
  } else if (uJoueur > 0.0 && SANS_SCULPTE) {
    const vec3 LJ = vec3(0.299, 0.587, 0.114);
    vec3 nP = normalize(vNorP);
    float wx = abs(nP.x) / max(abs(nP.x) + abs(nP.z), 1e-3);
    float u = mix(vPosP.x, vPosP.z, wx);
    float v = vPosP.y;
    float peau = 1.0 - smoothstep(0.06, 0.14, distance(vColor, uPeau));
    float bleu = smoothstep(0.04, 0.14, albedo.b - albedo.r);
    float souple = vTissu * (1.0 - cheveu) * (1.0 - peau);
    float tricot = souple * (1.0 - bleu);
    float jean = souple * bleu;
    float lJ = dot(albedo, LJ);
    float cuir = (1.0 - vTissu) * (1.0 - cheveu) * (1.0 - peau) * smoothstep(0.02, 0.08, albedo.r - albedo.b) * (1.0 - smoothstep(0.38, 0.5, lJ));
    // tricot : colonnes de côtes, chaque maille en V (décalée d'une demi-maille par colonne)
    float colK = u / 0.011;
    float kx = abs(fract(colK) - 0.5) * 2.0;
    float row = fract(v / 0.008 + kx * 0.45 + floor(colK) * 0.5);
    float maille = (0.9 + 0.12 * smoothstep(0.15, 0.55, row) * smoothstep(1.0, 0.7, row)) * (0.96 + 0.06 * (1.0 - kx));
    albedo *= mix(1.0, maille, tricot);
    // jean : sergé (diagonales de 5 mm), délavé par plaques, grain
    float serge = smoothstep(0.35, 0.65, fract((u + v) / 0.005));
    float dela = smoothstep(0.5, 0.82, vnoise(vec2(u, v) * 9.0 + 3.1) * 0.7 + vnoise(vec2(u, v) * 23.0) * 0.3);
    vec3 jeanCol = albedo * (0.9 + 0.13 * serge);
    jeanCol = mix(jeanCol, mix(vec3(lJ), jeanCol, 0.7) * 1.2 + vec3(0.03, 0.04, 0.05), dela * 0.6);
    albedo = mix(albedo, jeanCol, jean);
    // cuir : grain fin, éraflures claires aux arêtes (où la normale tourne vite)
    float grain = vnoise(vec2(u, v) * 140.0) * 0.6 + vnoise(vec2(u, v) * 45.0) * 0.4;
    float arete = smoothstep(0.6, 2.4, length(fwidth(nP)) / max(length(fwidth(vPosP)), 1e-4) * 0.01);
    albedo = mix(albedo, albedo * (0.86 + 0.2 * grain) + vec3(0.08, 0.05, 0.03) * arete, cuir);
    // peau : joues rosées (devant de la tête, sous les yeux), un peu de rose au bout du nez
    float joue = peau * smoothstep(1.3, 1.36, vPosP.y) * smoothstep(1.5, 1.42, vPosP.y) * smoothstep(0.0, 0.5, nP.z);
    albedo = mix(albedo, albedo * vec3(1.06, 0.9, 0.9), joue * 0.5);
  }
  #endif
  #ifdef SCULPTE
  // occlusion du modèle détaillé ; la peau garde du rouge dans ses ombres
  float clairS = 0.42 + 0.58 * vOmbre;
  albedo *= mJ == 6 ? vec3(pow(clairS, 0.55), clairS, clairS) : vec3(clairS);
  #endif
  #endif
  float sh = sampleShadow(vWorldPos, N);
  #ifdef TERRAIN
  sh *= terreOmbre;
  sh = max(sh, 0.26 * litW); // sous-bois : le ciel perce entre les branches, l'ombre n'y est jamais pleine
  #endif
  // rendu réaliste : rugosité et métal du matériau (uRough, uMetal), puis par matière
  matMetal = uMetal;
  #if defined(CARTES_PBR) || defined(CARTES_ROBE)
  matRough = masqueC.g * mix(1.0, 0.5, masqueC.b);
  matMetal = masqueC.b;
  matNeige = 0.0;
  #endif
  #ifdef TERRAIN
  matRough = mix(0.92, 0.88, falW);
  matEclat = 0.55 * falW;
  matRough = mix(matRough, mix(0.94, 0.62, terreMouille), terreW);
  matRough = mix(matRough, mix(0.93, 0.3, sableMouille), sableW);
  #endif
  #ifdef ROCHE
  matRough = 0.78;
  matEclat = 0.05; // un bloc posé dans l'herbe : pas l'éclat des parois, qui le rendait crème (21/12/2026)
  #endif
  #ifdef ECORCE
  matRough = mix(uRough, 0.9, vEcorce);
  #endif
  #ifdef CHARACTER
  matRough = 0.7;
  matNeige = 0.0;
  #ifdef PLIS
  if (matRoughP >= 0.0) matRough = matRoughP;
  if (matMetalP >= 0.0) matMetal = mix(matMetal, matMetalP, uStyle);
  #elif defined(CARTES_PERSO)
  matRough = masqueP.g;
  #endif
  #ifdef BRINS_CUITS
  // le reflet large s'efface devant celui des brins (cheveuxReel)
  matRough = max(masqueP.g, 0.7);
  matSpec = 0.25 * masqueP.r;
  #endif
  #endif
  #ifdef MATIERES
  if (matRoughP >= 0.0) matRough = matRoughP;
  // fer et laiton : métal en réaliste seulement (le style peint garde sa fonte mate)
  if (matMetalP >= 0.0) matMetal = mix(matMetal, matMetalP, uStyle);
  #endif
  #ifdef CHEVEUX
  // mèches guides détaillées : le reflet isotrope s'efface devant celui des brins (cheveuxReel)
  if (cheveuDetail > 0.0) {
    matRough = 0.85;
    matSpec = 0.3;
    #ifdef FILS
    // un filament n'a que le reflet de ses écailles : le reflet du ciel en nappe le grisait
    matSpec = 0.06;
    #endif
  }
  #endif
  #ifdef CHARACTER
  // ce qui est peau, œil, étoffe (personnageReel)
  float peauR = 0.0;
  float oeilR = 0.0;
  float fibreR = 0.0;
  float poilR = 0.0;
  #ifdef CHEVEUX
  poilR = cheveu;
  #endif
  #ifdef BRINS_CUITS
  poilR = 1.0;
  cheveu = 1.0;
  #endif
  #ifdef FACE
  #ifdef FENTES
  peauR = 1.0;
  #else
  oeilR = clamp(fe.a, 0.0, 1.0);
  peauR = 1.0 - oeilR;
  #endif
  #elif defined(CHAIR)
  peauR = smoothstep(0.35, 0.6, vColor.r); // lèvres et bord des paupières ; pas les cils
  #elif defined(OEIL)
  oeilR = 1.0;
  #elif defined(PLIS)
  peauR = 1.0 - smoothstep(0.06, 0.14, distance(vColor, uPeau));
  if (mJ >= 2) peauR = mJ == 6 ? 1.0 : 0.0;
  #ifdef CHEVEUX
  peauR *= 1.0 - cheveu;
  fibreR = 1.0 - cheveu;
  #else
  fibreR = 1.0;
  #endif
  fibreR *= 1.0 - peauR;
  if (mJ == 5 || mJ == 7 || mJ == 8 || mJ == 15) fibreR = 0.2; // cuir, métal, gomme : pas de duvet
  #endif
  // carnation : la peau tirait sur le jaune sous un soleil chaud
  if (uStyle > 0.5) albedo = mix(albedo, min(albedo * vec3(1.04, 1.0, 1.2), vec3(1.0)), peauR * uJoueur);
  // soleil chaud (23/12/2026, « la peau est trop orange l'après-midi ») : l'œil corrige une partie de la teinte du soleil sur
  // le personnage, surtout sur la peau. Sans effet sous un soleil blanc, moins à l'ombre (le ciel y est déjà bleu) ; clarté gardée
  if (uStyle > 0.5) {
    vec3 poids = vec3(0.299, 0.587, 0.114);
    vec3 teinteS = max(uSunColor, vec3(0.05)) / max(dot(uSunColor, poids), 0.05);
    vec3 neutre = albedo * pow(teinteS, vec3(-mix(0.25, 0.5, peauR) * mix(0.35, 1.0, sh) * (1.0 - uNight)));
    neutre *= dot(albedo, poids) / max(dot(neutre, poids), 1e-3);
    albedo = mix(albedo, min(neutre, vec3(1.0)), uJoueur);
  }
  #ifdef PEAU_FINE
  // peau, lèvres et yeux du joueur (shaders/peau.js) : zones, grain et ombres de contact, avant l'éclairage
  float grasF = 0.25;
  float humideF = 0.0;
  float creuxF = 0.0;
  float minceF = 0.0;
  if (uStyle > 0.5 && uVisageFin > 0.0) {
    gVisageFin = uVisageFin;
    #ifdef OEIL
    matSpec = 0.0; // le reflet flou du ciel grisait la pupille : la cornée a le sien (oeilFin)
    #else
    if (peauR > 0.0) {
      #ifdef FENTES
      vec3 pF = vPosP * uTeteEchelle + uTeteOrigine;
      zonesPeau(pF, grasF, humideF, creuxF, minceF);
      // la lèvre du bas s'arrondit : son reflet la suit
      N = normalize(N + vHautV * clamp((pF.y - 1.1018) / 0.0045, -1.0, 1.0) * humideF * 0.3);
      albedo = mix(albedo, albedo * vec3(1.02, 0.80, 0.80), humideF * 0.55);
      #elif defined(LEVRES)
      humideF = smoothstep(0.05, 0.2, distance(vColor, uPeau)) * smoothstep(0.55, 0.8, vColor.r / max(uPeau.r, 0.05)); // pas le trait sombre
      grasF = 0.5;
      #elif defined(CHAIR)
      grasF = 0.45; // bord des paupières, un peu humide
      humideF = 0.25;
      #endif
      #ifdef CARTES_PERSO
      #ifdef FENTES
      vec2 placeF = vec2(atan(pF.x, pF.z + 0.02) * 0.15, pF.y); // la peau déroulée autour de la tête : l'atlas s'étire au front
      #else
      vec2 placeF = placeP * 0.36;
      #endif
      vec3 grainF = grainPeau(placeF, peauR * uVisageFin * (1.0 - 0.6 * humideF));
      vec3 tF = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-4, 0.0, 0.0));
      N = normalize(N + (tF * grainF.x + cross(N, tF) * grainF.y) * mix(0.26, 0.14, uNight)); // discret : une peau d'enfant
      albedo *= 1.0 + grainF.z * vec3(0.025, 0.055, 0.05); // marbrure : le sang affleure par endroits
      grasF *= 1.0 + grainF.z * 0.7;
      #endif
      creuxF = clamp(creuxF, 0.0, 0.8) * uVisageFin;
      albedo *= mix(vec3(1.0), pow(vec3(1.0 - creuxF), vec3(0.75, 1.0, 1.05)), peauR); // une ombre de peau reste rouge
      matRough = mix(matRough, mix(0.62, 0.5, grasF), peauR); // eclaire : le fond mat ; les reflets viennent de peauFine
      matSpec = mix(matSpec, 0.8 * (1.0 - creuxF), peauR);
    }
    #endif
  }
  #endif
  #endif
  gHaut = vWorldPos.y - uSolRef;
  // au loin, l'éclat des bords cernait chaque crête d'un trait blanc
  gEclat = 1.0 - 0.85 * smoothstep(250.0, 1100.0, vViewDist);
  #ifdef TERRAIN
  gEclat *= mix(1.0, uTerreTon.z, terreW) * (1.0 - 0.7 * litW); // ni la terre battue ni la litière ne s'allument à contre-jour
  #endif
  vec3 col = toonShade(albedo, N, V, sh, uRim);
  col += lanternLight(albedo, vWorldPos, N);
  col += eclairRouge(albedo, vWorldPos, N);
  #ifdef CHARACTER
  // liseré de lune : le joueur reste lisible la nuit
  float fresC = 1.0 - max(dot(N, V), 0.0);
  col += vec3(0.62, 0.66, 0.95) * smoothstep(0.5, 0.9, fresC) * 0.34 * uNight * (1.0 - uStyle);
  // LUMIÈRE DÉTAILLÉE DU JOUEUR : il doit appartenir à la scène, pas flotter dessus. Toutes ces lumières
  // suivent l'astre et passent sous les ombres portées (sous un arbre, le joueur s'éteint avec le sol).
  float jourC = 1.0 - uNight;
  vec3 avantJoueur = col;
  float ndlC = dot(N, uSunDir);
  float soleilC = sh * smoothstep(-0.05, 0.25, ndlC);
  // 1. reflet : une tache claire franche (deux paliers, comme peinte) et un lustre plus large, doux
  vec3 Hc = normalize(uSunDir + V);
  float nh = max(dot(N, Hc), 0.0);
  float reflet = smoothstep(0.86, 0.9, pow(nh, 30.0)) * 0.35 + smoothstep(0.3, 0.9, pow(nh, 5.0)) * 0.1;
  col += uSunColor * reflet * soleilC * jourC * 0.5 * (1.0 - cheveu);
  #ifdef CHEVEUX
  // reflet des cheveux : une bande le long des brins (Kajiya-Kay), deux lobes (un net, blanc ; un large, de
  // la couleur des cheveux), décalés par les brins : la bande se casse en mèches
  if (cheveu > 0.0) {
    vec3 T = normalize(vBrinT);
    vec3 T1 = normalize(T + N * (brins - 0.5) * 0.6);
    vec3 T2 = normalize(T + N * (0.3 + (brins - 0.5) * 0.4));
    float s1 = sqrt(max(1.0 - dot(T1, Hc) * dot(T1, Hc), 0.0));
    float s2 = sqrt(max(1.0 - dot(T2, Hc) * dot(T2, Hc), 0.0));
    float bande = smoothstep(0.78, 0.92, pow(s1, 36.0)) * (0.4 + 0.9 * brins);
    float lustre = pow(s2, 10.0);
    col += (uSunColor * bande * 0.3 + albedo * uSunColor * lustre * 0.32) * soleilC * jourC;
  }
  #endif
  // 2. contre-jour : l'astre derrière le joueur dessine un liseré chaud sur sa silhouette, du côté
  // éclairé seulement (un vrai bord de lumière, pas un halo tout autour)
  float dos = smoothstep(-0.1, 0.65, dot(-V, uSunDir));
  float bordC = smoothstep(0.5, 0.82, fresC) * smoothstep(-0.35, 0.2, ndlC);
  col += uSunColor * mix(vec3(1.0), uRimColor, 0.4) * bordC * dos * mix(0.25, 1.0, sh) * jourC * 0.6;
  // 3. ciel et sol : le dessus prend la teinte du ciel, le dessous le rebond du sol (biome)
  col += albedo * (uSkyAmbient * max(N.y, 0.0) * 0.1 + uBounceColor * max(-N.y, 0.0) * 0.22) * mix(1.0, 0.4, uNight);
  // 4. diffusion sous la surface : bande chaude et saturée juste avant le terminateur (peau, tissu)
  float diff = smoothstep(-0.2, 0.05, ndlC) * smoothstep(0.32, 0.02, ndlC);
  col += albedo * vec3(1.0, 0.42, 0.28) * diff * 0.24 * jourC * mix(0.35, 1.0, sh);
  // 5. reflet du ciel en incidence rasante (Fresnel), surtout sur les faces tournées vers le haut
  col += mix(uSkyHorizon, uSkyTop, 0.5) * pow(fresC, 4.0) * clamp(N.y + 0.35, 0.0, 1.0) * 0.14 * jourC;
  // rendu réaliste : ces lumières peintes ne comptent pas (eclaire porte reflet et ciel)
  col = mix(avantJoueur, col, uJoueur * (1.0 - uStyle));
  #ifdef OEIL
  vec3 formeR = N; // la cornée bombe : c'est elle qui renvoie le ciel
  #else
  vec3 formeR = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
  #endif
  if (uStyle > 0.5) {
    vec3 lueurR = personnageReel(albedo, N, formeR, V, sh, peauR, oeilR, fibreR, poilR);
    #if defined(PEAU_FINE) && defined(CARTES_PERSO)
    // sous les cheveux, pas de liseré : il dentelait la tempe de blanc
    lueurR *= mix(1.0, smoothstep(0.35, 0.95, masqueP.r), gVisageFin * peauR);
    #endif
    col += lueurR;
    #ifdef PEAU_FINE
    if (gVisageFin > 0.0) {
      #ifdef OEIL
      col += oeilFin(N, V, sh, gCornee, gPaupiere, gLarme) * gVisageFin;
      #else
      if (peauR > 0.0) col += peauFine(albedo, N, formeR, V, vWorldPos, sh, grasF, humideF, creuxF, minceF) * peauR * gVisageFin;
      #endif
    }
    #endif
  }
  #ifdef CHEVEUX
  // rendu réaliste : reflets R et TRT le long des brins, transmission en contre-jour (shaders/cheveux.js)
  if (cheveuDetail > 0.0 && uStyle > 0.5) col += cheveuxReel(albedo, N, V, normalize(vBrinT), brins, vMeche.y, sh);
  #endif
  #ifdef BRINS_CUITS
  // brins cuits : leur clarté casse le reflet en mèches
  if (uStyle > 0.5) col += cheveuxReel(albedo, N, V, normalize(vBrin.xyz), clamp(carteP.g * 1.1, 0.0, 1.0), vBrin.w, sh) * masqueP.r * (uSousFils < 0.99 ? 0.3 : 1.0); // sous les cheveux un par un, l'éclat est aux cheveux
  #endif
  #endif
  col += lumiereStyle(uEmissive * mix(1.0, uNight, uEmissiveNight));
  #ifdef OEIL
  col += lumiereStyle(gFlamme);
  #endif
  #ifdef CARTES_PBR
  // éclat de l'acier : large reflet qui glisse sur la lame quand elle ou la caméra bouge, plus faible à l'ombre et la nuit
  float eclatC = pow(max(dot(N, normalize(uSunDir + V * 1.3)), 0.0), 26.0) * masqueC.b * masqueC.r;
  col += lumiereStyle(uSunColor) * eclatC * 0.75 * mix(0.4, 1.0, sh) * mix(1.0, 0.35, uNight);
  // lueur propre (cœur de l'ambre), un peu plus vive la nuit
  col += lumiereStyle(texture(uCarteLumiere, vUv).rgb * mix(0.8, 1.3, uNight));
  // surcroît (yeux du buffle) ; la ligne d'avant reste telle quelle : la cité et les navires la remplacent par la leur
  if (uLumiereK != 1.0) col += lumiereStyle(texture(uCarteLumiere, vUv).rgb * mix(0.8, 1.3, uNight)) * (uLumiereK - 1.0);
  #elif defined(CARTES_ROBE)
  #elif defined(CARTES)
  // runes et yeux : cœur jaune, bords orange, halo sur la pierre ; respiration lente, plus vive la nuit
  float braise = (0.9 + 0.1 * sin(uTime * 0.9)) * mix(0.85, 1.0, uNight);
  vec3 feu = mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.82, 0.38), smoothstep(0.35, 0.8, masqueC.r));
  col = mix(col, vec3(0.0), smoothstep(0.1, 0.7, masqueC.r) * 0.85);
  col += lumiereStyle(feu * (smoothstep(0.05, 0.6, masqueC.r) * 1.35 + 0.24 * masqueC.g * masqueC.g * (1.0 - masqueC.r)) * braise);
  #endif
  #ifdef EMISSIVE_VCOLOR
  // lueur propre à chaque sommet (maillages fusionnés de plusieurs couleurs)
  col += lumiereStyle(vColor * uEmissiveVC * mix(1.0, uNight, uEmissiveNight));
  #endif
  #ifdef VITRES
  // vitre : la pièce derrière le verre (sa lumière de jour, ses lampes la nuit), un reflet du ciel qui
  // monte en incidence rasante
  if (vVitre < -0.5) {
    vec3 piece;
    vec3 colPlomb = col;
    col = vitre(vPosO, vNorO, vCamO, N, V, uNight, piece);
    // réaliste : verre ancien, reflets de Fresnel, éclat du soleil (vitreReel)
    #ifdef CATALOGUE
    if (vVitre < -1.5) {
    // une lampe brûle derrière, même le jour : le verre épais diffuse sa lueur, inégale d'un losange à l'autre
    vec2 lo = vec2(dot(vPosO, normalize(vec3(-vNorO.z, 0.0, vNorO.x) + 1e-5)), vPosO.y) / MATP_TUILE[7] * 4.0;
    float feu = (0.55 + 0.6 * vnoise(vPosO.xz * 1.9 + vPosO.y * 1.6)) * (0.72 + 0.56 * hashV(vec3(floor(lo.x + lo.y), floor(lo.x - lo.y), 4.7)));
    piece *= mix(vec3(1.0), verreC.rgb, 0.85);
    vec3 lueur = versLin(vec3(1.0, 0.72, 0.36) * verreC.rgb) * feu * mix(0.62, 0.9, uNight);
    if (uStyle > 0.5) col = mix(vitreReel(piece, vPosO, vNorO, verreN, V, sh, uNight) + lueur, colPlomb, smoothstep(0.3, 0.7, verreC.a));
    } else
    #endif
    if (uStyle > 0.5) col = vitreReel(piece, vPosO, vNorO, N, V, sh, uNight);
  }
  #endif
  // uBrume < 1 : repère lointain qui garde son contraste dans l'air (château du Sommet)
  col = mix(col, applyFog(col, vViewDist, vWorldPos), uBrume);
  float id = uId;
  #ifdef USE_AID
  id = vId;
  #endif
  writeGBuffer(col, N, id, uOutline);
  #ifdef DUVET
  // cheveu fou, flou : dense au milieu du ruban, fondu aux bords, au pied et à la pointe ; le fond garde ses normales
  float voile = exp(-vRuban.x * vRuban.x * 3.2) * (1.0 - vRuban.x * vRuban.x) * smoothstep(0.0, 0.12, vRuban.y) * (1.0 - smoothstep(0.45, 1.0, vRuban.y)) * vRuban.z * 0.8;
  outColor = vec4(outColor.rgb * voile, voile);
  outNormal = vec4(0.0);
  #endif
}
`;

export function toonMaterial(opts = {}) {
  const {
    color = 0xffffff,
    vertexColors = false,
    id = nextId(),
    outline = 1,
    rim = 1,
    wind = 0,
    emissive = 0x000000,
    emissiveNight = false,
    side = THREE.FrontSide,
    aId = false,
    terrain = false,
    hole = false,
    pigment = 1,
    tintMask = false,
    sway = false,
    emissiveVColor = 0,
    face = null,
    character = false,
    warmShadow = 0,
    // écorce peinte (texture de render/textures.js, ecorceTexture) ; lod : 'loin' ou 'proche' (arbres)
    ecorce = null,
    lod = null,
    // joueur : brins et reflet des cheveux (calotte de la coupe posée par Character.setAvatar) ; plis animés
    // des vêtements aux jointures (Character.setAvatar : peau, jointures)
    cheveux = false,
    plis = false,
    // PNJ sculpté (avec plis et character) : matières 10 à 15, occlusion et place dans l'étoffe par sommet (SCULPTE)
    sculpte = false,
    // décor peint d'un PNJ sculpté (texture : fil, relief, nature) et teinte de ses broderies (DECOR ; codes 16 à 18 et + 20)
    decor = null,
    broderie = 0xffffff,
    // yeux en volume du joueur (entities/character/yeuxVolume.js) : fentes dans la peau du visage, globes
    fentes = false,
    chair = false,
    oeil = false,
    // rochers : relief ciselé, teinte par rocher, strates, lichen, mousse, pied (ROCHE) ; 'mousse' : rocher
    // moussu (MOUSSU)
    roche = false,
    // rendu réaliste (eclaire, chunks.js) : rugosité (null = valeur commune U.uRough) et métal
    rough = null,
    metal = 0,
    // part de la brume et de la perspective aérienne (1 : toutes ; château du Sommet : moins, il reste lisible de loin)
    brume = 1,
    // vitres des bâtiments (sommets marqués aTint −1, kit/interieur.js marquerVitres ; −2 : vitrage au plomb des maisons de
    // l'atelier, kit/maison) : pièce simulée
    vitres = false,
    // matières réalistes (attribut aMat, render/builder.js MATIERES ; photos de render/textures.js)
    matieres = false,
    // matières du catalogue (scripts/matieres), par défaut ; false : les six premières du manoir (banc des matières seulement)
    catalogue = true,
    // modèle sculpté à textures cuites (CARTES) : { couleur, relief, masques }, textures sans espace colorimétrique ;
    // avec « lumiere » en plus (CARTES_PBR), les masques sont occlusion, rugosité et métal ; de même avec « robe » (CARTES_ROBE,
    // entities/fauna/BetesModeles.js), dont la teinte des taches est uRobe ; « laine » en plus : couches de fourrure (COQUES)
    cartes = null,
    // joueur à textures cuites (CARTES_PERSO, entities/character/persoModele.js) : { couleur, relief, masques } ; brins : reflets
    // le long des mèches (BRINS_CUITS)
    cartesPerso = null,
    brins = false,
  } = opts;
  const defines = {};
  if (wind > 0) defines.USE_WIND = '';
  if (ecorce) defines.ECORCE = '';
  if (lod === 'loin') defines.LOD_LOIN = '';
  if (lod === 'proche') defines.LOD_PROCHE = '';
  if (aId) defines.USE_AID = '';
  if (terrain) defines.TERRAIN = '';
  if (hole) defines.TERRAIN_HOLE = '';
  if (tintMask) defines.USE_TINT = '';
  if (sway) defines.USE_SWAY = '';
  if (emissiveVColor > 0) defines.EMISSIVE_VCOLOR = '';
  if (face) defines.FACE = '';
  if (fentes) defines.FENTES = '';
  if (chair === 'levres') defines.LEVRES = '';
  if (chair) defines.CHAIR = ''; // petites pièces posées sur la peau du visage (visageMobile.js, yeuxVolume.js)
  if (oeil) defines.OEIL = '';
  if (character) defines.CHARACTER = '';
  if (cheveux) defines.CHEVEUX = '';
  if (plis) defines.PLIS = '';
  if (sculpte) defines.SCULPTE = '';
  if (decor) defines.DECOR = '';
  if (roche) defines.ROCHE = '';
  if (roche === 'mousse') defines.MOUSSU = '';
  if (vitres) defines.VITRES = '';
  if (matieres) defines.MATIERES = '';
  if (catalogue && matieres) defines.CATALOGUE = '';
  if (cartes) defines.CARTES = '';
  if (cartes?.lumiere) defines.CARTES_PBR = '';
  if (cartes?.robe) defines.CARTES_ROBE = '';
  if (cartes?.laine) defines.COQUES = '';
  if (cartesPerso) defines.CARTES_PERSO = '';
  if (brins) defines.BRINS_CUITS = '';
  const texM = matieres ? matieresTextures(catalogue) : null;
  const mat = new THREE.ShaderMaterial({
    name: 'toon',
    glslVersion: THREE.GLSL3,
    defines,
    uniforms: {
      ...U,
      uColor: { value: new THREE.Color(color) },
      uId: { value: id },
      uOutline: { value: outline },
      uRim: { value: rim },
      uWarmShadow: { value: warmShadow },
      uWindAmount: { value: wind },
      uEmissive: { value: new THREE.Color(emissive) },
      uEmissiveNight: { value: emissiveNight ? 1 : 0 },
      uBrume: { value: brume },
      uPigment: { value: pigment },
      uEmissiveVC: { value: emissiveVColor },
      uMetal: { value: metal },
      ...(rough !== null && { uRough: { value: rough } }),
      uFaceTex: { value: face },
      uEyeCell: { value: new THREE.Vector4(0, 0.8, 0.25, 0.2) },
      uMouthCell: { value: new THREE.Vector4(0, 0.4, 0.25, 0.2) },
      uHole: { value: new THREE.Vector4(1e9, 1e9, -1e9, -1e9) },
      uEcorceTex: { value: ecorce },
      ...LOD_ARBRES,
      uCapC: { value: new THREE.Vector3() },
      uCapR: { value: new THREE.Vector3(1, 1, 1) },
      uCheveux: { value: 0 },
      uSousFils: { value: 1 },
      uPlis: { value: plis ? 1 : 0 },
      uPeau: { value: new THREE.Color(1, 0.8, 0.7) },
      // jointures des plis (PLIS) : sans jointure par défaut (w = −1), réglées par Character.setAvatar
      ...(plis && {
        uPliOs: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 0, -1)) },
        uPliAxe: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, -1, 0, -1)) },
      }),
    },
    vertexShader: toonVert,
    fragmentShader: toonFrag,
    vertexColors,
    side,
  });
  if (decor) {
    mat.uniforms.uDecor = { value: decor };
    mat.uniforms.uBroderie = { value: new THREE.Color(broderie) };
  }
  const atlas = cartes || cartesPerso;
  if (atlas) {
    mat.uniforms.uCarteCouleur = { value: atlas.couleur };
    mat.uniforms.uCarteRelief = { value: atlas.relief };
    mat.uniforms.uCarteMasques = { value: atlas.masques };
    if (cartesPerso) mat.uniforms.uJour = { value: 0 };
    if (cartes?.lumiere) {
      mat.uniforms.uCarteLumiere = { value: cartes.lumiere };
      mat.uniforms.uLumiereK = { value: 1 };
    }
    if (cartes?.robe) {
      mat.uniforms.uCarteRobe = { value: cartes.robe };
      mat.uniforms.uRobe = { value: new THREE.Color(1, 1, 1) };
    }
    if (cartes?.laine) {
      mat.uniforms.uLaine = { value: cartes.laine };
      mat.uniforms.uPoil = { value: 0.026 };
    }
  }
  if (texM) {
    mat.uniforms.uMatCouleur = { value: texM.couleur };
    mat.uniforms.uMatRelief = { value: texM.relief };
    // les géométries sans matière n'ont pas l'attribut : il vaut alors 0 (aucune matière ; aLoc : sans occlusion)
    mat.defaultAttributeValues = { ...mat.defaultAttributeValues, aMat: [0], aLoc: [0, 0, 0, 1] };
  }
  return mat;
}

// ---------------------------------------------------------------------------
// Feuillages et nuages : touffes de billboards à normales sphériques
// ---------------------------------------------------------------------------
const foliageVert = /* glsl */ `
${CURVE}
${WIND}
${LOD_GLSL}
attribute vec2 aCorner;
attribute vec4 aData;   // x: taille, y: aléa, z: ombrage interne (0 coeur, 1 surface), w: index atlas
attribute vec3 aCenter; // centre de la touffe
uniform float uWindAmount;
uniform float uCurveMul;
#if defined(LOD_LOIN) || defined(LOD_PROCHE)
// arbre : origine absolue et normale de la touffe (famille de couleur, FAMILLE)
varying vec2 vArbre;
varying vec3 vNorC;
#endif
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying float vShade;
varying float vRand;
varying float vViewDist;
varying vec3 vColor;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  #if defined(LOD_LOIN) || defined(LOD_PROCHE)
  if (horsLod(m)) { ${HORS_CADRE} }
  #endif
  vec4 wp = m * vec4(position, 1.0);
  vec3 center = (m * vec4(aCenter, 1.0)).xyz;
  float isc = length(m[0].xyz);
  #ifdef USE_WIND
  wp.xyz += windOffset(center, uWindAmount, center.x * 0.37 + center.z * 0.21);
  wp.xyz += vec3(sin(uTime * 3.1 + aData.y * 40.0), 0.0, cos(uTime * 2.7 + aData.y * 31.0)) * 0.035 * uWindAmount * uWindStrength * 4.0;
  #endif
  vWorldPos = wp.xyz;
  vec3 nW = normalize(mat3(m) * normal);
  #if defined(LOD_LOIN) || defined(LOD_PROCHE)
  vArbre = m[3].xz + uWorldOffset.xz;
  vNorC = nW;
  #endif
  vec4 cp = wp;
  cp.y += (applyCurve(wp).y - wp.y) * uCurveMul;
  vec4 mv = viewMatrix * cp;
  float ang = aData.y * 6.2831 + sin(uTime * 0.8 + aData.y * 10.0) * 0.06;
  float c = cos(ang);
  float s = sin(ang);
  vec2 corner = mat2(c, s, -s, c) * aCorner;
  mv.xy += corner * aData.x * isc;
  vec3 cornerW = transpose(mat3(viewMatrix)) * vec3(corner, 0.0);
  #ifdef LOD_LOIN
  // arbres : bombé de chaque touffe réduit (elle ne se lit plus comme une boule ; la couronne porte le volume)
  vNormalW = normalize(nW + cornerW * 0.22);
  #else
  vNormalW = normalize(nW + cornerW * 0.45);
  #endif
  float idx = aData.w;
  vec2 cell = vec2(mod(idx, 2.0), floor(idx / 2.0));
  vUv = (aCorner * 0.5 + 0.5 + cell) * 0.5;
  vShade = aData.z;
  vRand = aData.y;
  vColor = vec3(1.0);
  #ifdef USE_COLOR
  vColor = color;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vColor *= instanceColor;
  #endif
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const foliageFrag = /* glsl */ `
${NOISE}
${FAMILLE}
${SHADOW}
${TOON}
${MRT_OUT}
#ifdef VITRAIL
uniform float uVitrail;
#endif
uniform sampler2D uLeafTex;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uId;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vWorldPos;
varying float vShade;
varying float vRand;
varying float vViewDist;
varying vec3 vColor;
#if defined(LOD_LOIN) || defined(LOD_PROCHE)
varying vec2 vArbre;
varying vec3 vNorC;
#endif
void main() {
  vec4 tex = texture(uLeafTex, vUv);
  if (tex.a < 0.5) discard;
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  {
  vec3 albedo = mix(uColor, uColor2, vRand) * vColor;
  #if defined(LOD_LOIN) || defined(LOD_PROCHE)
  albedo = familleArbre(albedo, vArbre, normalize(vNorC));
  #endif
  albedo *= mix(0.62, 1.0, vShade);
  #ifdef LOD_LOIN
  // grappes de feuilles : la valeur peinte de chaque feuille (claire en haut, sombre au cœur) compte davantage
  albedo *= 0.62 + 0.55 * tex.g;
  #else
  albedo *= 0.9 + 0.2 * tex.g;
  #endif
  #ifdef LOD_LOIN
  // touffes d'un arbre : l'ombre est lue un peu en avant de la couronne (normale tirée vers son enveloppe),
  // hors du volume qui la projette (arbresProches : couronnes en lobes) ; le côté au soleil reste éclairé
  float sh = sampleShadow(vWorldPos + N * 0.6, N);
  #else
  float sh = sampleShadow(vWorldPos, N);
  #endif
  // rendu réaliste : feuillage cireux, reflet discret (normales de touffe arrondies : pas de tache)
  matRough = 0.62;
  matSpec = 0.45;
  gHaut = vWorldPos.y - uSolRef;
  vec3 col = toonShade(albedo, N, V, sh, 1.0);
  #ifdef VITRAIL
  // translucidité vers le soleil (voir feuilleFrag) : le bord des touffes s'allume en contre-jour
  vec3 axe = normalize(-uSunDir + N * 0.32);
  float sss = pow(max(dot(V, axe), 0.0), 2.4) * mix(0.22, 1.0, sh) * (1.0 - uNight) * mix(0.4, 1.0, vShade);
  if (gLineaire > 0.5) {
    // réaliste : la lumière du soleil traverse la feuille et prend sa couleur (linéaire, sans épaule :
    // le tonemapping tient les hautes lumières)
    col += versLin(albedo) * versLin(uSunColor) * uSunI * sss * uVitrail * 0.55;
  } else {
    col += mix(albedo * 1.15, uSunColor * vec3(1.0, 0.97, 0.8), 0.45) * sss * uVitrail * 0.6;
    // épaule : la lumière qui traverse ne pousse jamais le feuillage au jaune fluo (valeur plafonnée en
    // douceur à 0,86, teinte gardée)
    float lF = dot(col, vec3(0.299, 0.587, 0.114));
    col *= lF > 0.7 ? (0.7 + 0.16 * (1.0 - exp(-(lF - 0.7) / 0.16))) / lF : 1.0;
  }
  #endif
  col += lanternLight(albedo, vWorldPos, N);
  col += eclairRouge(albedo, vWorldPos, N);
  col = applyFog(col, vViewDist, vWorldPos);
  writeGBuffer(col, N, uId, 0.5);
  }
}
`;

export function foliageMaterial(opts = {}) {
  const {
    color = 0x8fd18a,
    color2 = 0xb4e39a,
    leafTex,
    wind = 0.12,
    id = nextId(),
    vertexColors = false,
    // arbres : lod 'loin' (version forêt, voir LOD_ARBRES) et translucidité des touffes vers le soleil
    lod = null,
    vitrail = 0,
  } = opts;
  const defines = {};
  if (wind > 0) defines.USE_WIND = '';
  if (lod === 'loin') defines.LOD_LOIN = '';
  if (lod === 'proche') defines.LOD_PROCHE = '';
  if (vitrail > 0) defines.VITRAIL = '';
  return new THREE.ShaderMaterial({
    name: 'foliage',
    glslVersion: THREE.GLSL3,
    defines,
    uniforms: {
      ...U,
      uLeafTex: { value: leafTex },
      uColor: { value: new THREE.Color(color) },
      uColor2: { value: new THREE.Color(color2) },
      uId: { value: id },
      uWindAmount: { value: wind },
      uCurveMul: { value: 1.0 },
      uVitrail: { value: vitrail },
      ...LOD_ARBRES,
    },
    vertexShader: foliageVert,
    fragmentShader: foliageFrag,
    vertexColors,
  });
}

// ---------------------------------------------------------------------------
// Feuilles une à une (portage du matériau « feuille » de l'utilisateur, da.js) : cartes pliées et
// découpées (atlas peint, textures.js), teinte d'exposition par feuille, éclairage toon du jeu (ombres
// teintées, paliers), translucidité vers le soleil (« vitrail ») et liseré. Le vent : la ramure se balance
// comme le bois (même formule, calculée à l'attache de la feuille), et chaque feuille frémit autour de
// son attache, plus fort dans les rafales. CHUTE : feuilles qui tombent (arbresProches.js), tout le
// mouvement calculé ici (chute en spirale, culbute, dérive au vent, pose et effacement au sol).
// ---------------------------------------------------------------------------
const feuilleVert = /* glsl */ `
${CURVE}
${WIND}
${LOD_GLSL}
uniform float uWindAmount;
uniform float uFlutter;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vNorC;
varying vec3 vWorldPos;
varying vec3 vColor;
varying float vViewDist;
varying vec2 vArbre;
#ifdef CHUTE
attribute vec3 iDepart;  // point de départ (repère du groupe)
attribute vec4 iChute;   // phase, vitesse (cycles/s), culbute, taille
// iSol.zw : origine de l'arbre (famille de couleur)
attribute vec4 iSol;     // hauteur du sol sous le départ, case de l'atlas
mat3 rotAxe(vec3 a, float t) {
  float c = cos(t);
  float s = sin(t);
  return mat3(c + a.x * a.x * (1.0 - c), a.y * a.x * (1.0 - c) + a.z * s, a.z * a.x * (1.0 - c) - a.y * s,
              a.x * a.y * (1.0 - c) - a.z * s, c + a.y * a.y * (1.0 - c), a.z * a.y * (1.0 - c) + a.x * s,
              a.x * a.z * (1.0 - c) + a.y * s, a.y * a.z * (1.0 - c) - a.x * s, c + a.z * a.z * (1.0 - c));
}
#else
attribute vec3 aAncre;
attribute float aSway;
attribute vec2 aFeuille;
attribute vec3 aNorC;
#endif
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
  #endif
  #if defined(LOD_LOIN) || defined(LOD_PROCHE)
  if (horsLod(m)) { ${HORS_CADRE} }
  #endif
  vColor = vec3(1.0);
  #ifdef USE_COLOR
  vColor = color;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vColor *= instanceColor;
  #endif
  #ifdef CHUTE
  // p : 0 au départ, 1 au sol ; la feuille tourne en spirale et dérive dans le sens du vent
  float p = fract(uTime * iChute.y + iChute.x);
  float h = max(iDepart.y - iSol.x, 0.5);
  float a = iChute.x * 6.2831 + p * 9.0;
  float r = 0.35 + 0.45 * sin(p * 7.0 + iChute.x * 6.0);
  vec2 wd = normalize(uWindDir + vec2(1e-4)) * uWindStrength * p * h * 0.6;
  // posée au sol sur la fin de sa course, puis effacée
  float y = max(iDepart.y - h * p * 1.12, iSol.x + 0.02);
  vec3 c = vec3(iDepart.x + cos(a) * r + wd.x, y, iDepart.z + sin(a) * r + wd.y);
  float t = uTime * iChute.z + iChute.x * 17.0;
  vec3 ax = normalize(vec3(sin(t * 0.37), 0.6, cos(t * 0.29)));
  float pose = smoothstep(0.86, 0.95, p);
  mat3 R = rotAxe(ax, t * (1.0 - pose)) ;
  vec3 lp = R * (position - vec3(0.0, 0.5, 0.0));
  // à plat une fois posée
  lp = mix(lp, vec3(lp.x, 0.0, lp.y), pose);
  float taille = iChute.w * smoothstep(0.0, 0.05, p) * (1.0 - smoothstep(0.95, 1.0, p));
  vec4 wp = m * vec4(c + lp * taille, 1.0);
  vec3 nL = mix(R * normal, vec3(0.0, 1.0, 0.0), pose);
  vNormalW = normalize(mat3(m) * nL);
  vNorC = vNormalW;
  float cell = iSol.y;
  vUv = vec2(mod(cell, 2.0) * 0.5, (1.0 - floor(cell / 2.0)) * 0.5) + uv * 0.5;
  #else
  vec3 anc = (m * vec4(aAncre, 1.0)).xyz;
  vec4 wp = m * vec4(position, 1.0);
  // frémissement : la feuille tourne un peu autour de son attache, plus fort dans les rafales
  vec3 d = wp.xyz - anc;
  float ph = aFeuille.x * 6.2831;
  float gust = 0.6 + 0.4 * sin(dot((anc + uWorldOffset).xz, uWindDir) * 0.15 - uTime * 0.9);
  float ang = (sin(uTime * (4.0 + aFeuille.y * 5.0) + ph) * 0.6 + sin(uTime * 9.3 + ph * 3.0) * 0.25) * uFlutter * uWindStrength * (0.35 + gust);
  vec3 ax = normalize(vec3(uWindDir.y, 0.35, -uWindDir.x) + vec3(sin(ph), 0.0, cos(ph)) * 0.5);
  wp.xyz += cross(ax, d) * ang;
  // balancement de la ramure : la formule du bois (toonVert, USE_SWAY), calculée à l'attache
  wp.xyz += windOffset(anc, uWindAmount * aSway * aSway, m[3].x * 0.7 + m[3].z * 0.3 + anc.x * 0.37);
  vNormalW = normalize(mat3(m) * normal);
  vNorC = normalize(mat3(m) * aNorC);
  vUv = uv;
  #endif
  #ifdef CHUTE
  vArbre = (modelMatrix * vec4(iSol.z, 0.0, iSol.w, 1.0)).xz + uWorldOffset.xz;
  #else
  vArbre = m[3].xz + uWorldOffset.xz;
  #endif
  vWorldPos = wp.xyz;
  vec4 cp = applyCurve(wp);
  vec4 mv = viewMatrix * cp;
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

// opacité d'une carte de feuilles ou d'aiguilles : la même pour le dessin et pour sa prépasse
const DECOUPE_FEUILLE = /* glsl */ `  vec4 t = texture(uLeafTex, vUv);
  #ifdef PHOTO
  // aiguilles plus fines qu'un pixel : la moyenne de la photo les efface au loin, la découpe est regonflée d'autant
  vec2 px = vUv * vec2(textureSize(uLeafTex, 0));
  float niv = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
  #ifdef PHOTO_ARBRE
  t.a *= 1.0 + niv * 0.06;
  #else
  t.a *= 1.0 + niv * 0.42;
  #endif
  #elif defined(SANS_FAMILLE)
  // feuillage plein de loin : la moyenne des petites images trouait les houppiers (23/12/2026)
  vec2 px = vUv * vec2(textureSize(uLeafTex, 0));
  t.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))))) * 0.3;
  #endif
`;

const feuilleFrag = /* glsl */ `
${NOISE}
${FAMILLE}
${SHADOW}
${TOON}
${MRT_OUT}
uniform sampler2D uLeafTex;
uniform float uId;
uniform float uVitrail;
uniform float uRim;
uniform float uCire;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vNorC;
varying vec3 vWorldPos;
varying vec3 vColor;
varying float vViewDist;
varying vec2 vArbre;
void main() {
${DECOUPE_FEUILLE}  // après une prépasse, la profondeur a déjà fait le tri (prepasseFeuille)
  #ifndef PREPASSE
  if (t.a < 0.5) discard;
  #endif
  vec3 N = normalize(vNormalW);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorldPos);
  // la feuille garde son orientation (elle accroche la lumière), tirée vers la normale de la couronne
  vec3 Nl = normalize(mix(N, normalize(vNorC), 0.45));
  // valeur peinte de la feuille ; ses clairs (liseré, nervures) un peu dorés
  float val = t.r;
  vec3 albedo = vColor * (0.6 + 0.8 * val);
  #ifdef PHOTO
  albedo = vColor * 2.0 * t.rgb;
  val = clamp(dot(t.rgb, vec3(0.5, 0.9, 0.4)), 0.0, 0.7);
  #endif
  // famille de couleur de l'arbre, la même que sa version forêt (FAMILLE) ; feuille qui tombe : celle de
  // son arbre (iSol.zw), sans accent de couronne
  #ifdef CHUTE
  albedo = familleArbre(albedo, vArbre, vec3(0.0, 1.0, 0.0));
  #elif !defined(SANS_FAMILLE)
  albedo = familleArbre(albedo, vArbre, normalize(vNorC));
  #endif
  albedo = mix(albedo, albedo * vec3(1.08, 1.04, 0.86), smoothstep(0.7, 0.92, val));
  float distAir = vViewDist;
  #if defined(SANS_FAMILLE) && !defined(PHOTO)
  // ARBRES LISIBLES (23/12/2026, demande de l'utilisateur) : de loin, un chêne se détache du pré par un vert plus profond,
  // une tête claire et un dessous sombre (son volume), et un peu moins d'air devant lui
  {
    float loinA = smoothstep(30.0, 130.0, vViewDist);
    vec3 cN = normalize(vNorC);
    float lF = dot(albedo, vec3(0.299, 0.587, 0.114));
    vec3 franc = max(mix(vec3(lF), albedo, 1.22), vec3(0.0)) * vec3(0.8, 0.88, 0.74);
    albedo = mix(albedo, franc * mix(0.58, 1.08, smoothstep(-0.55, 0.65, cN.y)), loinA);
    Nl = normalize(mix(Nl, cN, loinA * 0.6));
    distAir *= mix(1.0, 0.62, loinA);
  }
  #endif
  // ombre lue un peu en avant de la couronne (voir foliageFrag) : pas d'ombre de son propre volume
  #ifdef PHOTO
  vec3 rond = normalize(vNorC);
  #ifdef PHOTO_ARBRE
  // photo de l'arbre entier, vue de dos : le demi-cylindre se retourne avec elle
  if (!gl_FrontFacing) rond = reflect(rond, normalize(vNormalW));
  #endif
  #endif
  #ifdef PHOTO_ARBRE
  // hors des cônes de sa propre ombre (Sapins.js, etages)
  float sh = sampleShadow(vWorldPos + rond * 3.2, rond);
  #elif defined(PHOTO)
  float sh = sampleShadow(vWorldPos + rond * 1.2, rond);
  #else
  float sh = sampleShadow(vWorldPos + normalize(vNorC) * 0.6, Nl);
  #endif
  // rendu réaliste : feuille cireuse, un peu brillante
  matRough = mix(0.85, 0.55, uCire);
  matSpec = 0.7 * uCire;
  // houppier vu d'en haut (en vol, buissons) : les feuilles à plat renvoyaient toutes le ciel, et il blanchissait
  if (uCire < 1.0) Nl = normalize(vec3(Nl.x, min(Nl.y, 0.6), Nl.z));
  #ifdef PHOTO
  // une carte porte des centaines d'aiguilles : ni brillant d'ensemble, ni envers éclairé comme une feuille retournée
  Nl = normalize(mix(N, rond, 0.8));
  Nl = normalize(vec3(Nl.x, min(Nl.y, 0.5), Nl.z)); // la neige ne tient pas sur une carte entière
  matRough = 0.9;
  matSpec = 0.12;
  #endif
  gHaut = vWorldPos.y - uSolRef;
  vec3 col = toonShade(albedo, Nl, V, sh, uRim);
  // translucidité : l'œil regarde le soleil à travers la feuille (N * 0,32 : les feuilles ne s'allument
  // pas toutes en même temps) ; une feuille à l'ombre transmet peu
  vec3 axe = normalize(-uSunDir + N * 0.32);
  float sss = pow(max(dot(V, axe), 0.0), 2.4) * mix(0.22, 1.0, sh) * (1.0 - uNight);
  if (gLineaire > 0.5) {
    // réaliste : transmission linéaire, à la couleur de la feuille (le tonemapping tient les hautes lumières)
    col += versLin(albedo) * versLin(uSunColor) * uSunI * sss * uVitrail * (0.4 + 0.6 * val) * 0.6;
  } else {
    col += mix(albedo * 1.2, uSunColor * vec3(1.0, 0.97, 0.8), 0.45) * sss * uVitrail * (0.4 + 0.6 * val) * 0.65;
    // épaule : la lumière qui traverse ne pousse jamais le feuillage au jaune fluo (valeur plafonnée en
    // douceur à 0,86, teinte gardée)
    float lF = dot(col, vec3(0.299, 0.587, 0.114));
    col *= lF > 0.7 ? (0.7 + 0.16 * (1.0 - exp(-(lF - 0.7) / 0.16))) / lF : 1.0;
  }
  col += lanternLight(albedo, vWorldPos, Nl);
  col += eclairRouge(albedo, vWorldPos, Nl);
  col = applyFog(col, distAir, vWorldPos);
  writeGBuffer(col, Nl, uId, 0.5);
}
`;

// leafTex : atlas des feuilles (textures.js, feuillesAtlas) ; wind : balancement de la ramure (celui du
// bois, MAT.solid) ; flutter : frémissement des feuilles ; chute : feuilles qui tombent ; famille : couleurs de
// saison par arbre (non : la teinte du modèle, world/chenes/Chenes.js) ; lod : null, ni bascule ni effacement ;
// photo : atlas en couleurs (rameaux de sapin), que la teinte nuance (0,5 : la photo telle quelle) ;
// 'arbre' : photo plane d'un arbre entier ; cire : brillant des feuilles (0 : mates)
export function feuilleMaterial({ leafTex, wind = 0.06, flutter = 0.22, vitrail = 1, rim = 0.6, id = nextId(), lod = 'proche', chute = false, famille = true, photo = false, cire = 1 } = {}) {
  // feuilles des arbres : teinte par sommet ; feuilles qui tombent : teinte par instance seulement
  const defines = chute ? { CHUTE: '' } : { USE_COLOR: '' };
  if (!famille) defines.SANS_FAMILLE = '';
  if (photo) defines.PHOTO = '';
  if (photo === 'arbre') defines.PHOTO_ARBRE = '';
  if (lod === 'loin') defines.LOD_LOIN = '';
  if (lod === 'proche') defines.LOD_PROCHE = '';
  return new THREE.ShaderMaterial({
    name: 'feuille',
    glslVersion: THREE.GLSL3,
    defines,
    uniforms: {
      ...U,
      uLeafTex: { value: leafTex },
      uId: { value: id },
      uWindAmount: { value: wind },
      uFlutter: { value: flutter },
      uVitrail: { value: vitrail },
      uRim: { value: rim },
      uCire: { value: cire },
      ...LOD_ARBRES,
    },
    vertexShader: feuilleVert,
    fragmentShader: feuilleFrag,
    side: THREE.DoubleSide,
  });
}

// Prépasse de profondeur (22/12/2026, cadence du bois de sapins) : les branches se superposent à l'écran, et
// chacune était entièrement éclairée. Ce matériau n'écrit que la profondeur des aiguilles ; `mat`, dessiné ensuite à
// profondeur égale, n'éclaire plus que celle que l'on voit. L'image est la même.
export function prepasseFeuille(mat) {
  // les deux programmes doivent placer les sommets au bit près
  mat.vertexShader = `invariant gl_Position;\n${mat.vertexShader}`;
  const pre = new THREE.ShaderMaterial({
    name: 'feuille-prepasse',
    glslVersion: THREE.GLSL3,
    defines: { ...mat.defines },
    uniforms: mat.uniforms,
    vertexShader: mat.vertexShader,
    fragmentShader: /* glsl */ `
uniform sampler2D uLeafTex;
varying vec2 vUv;
layout(location = 0) out vec4 rien;
void main() {
${DECOUPE_FEUILLE}  if (t.a < 0.5) discard;
  rien = vec4(0.0);
}
`,
    side: mat.side,
    colorWrite: false,
  });
  mat.defines.PREPASSE = '';
  mat.depthFunc = THREE.EqualDepth;
  mat.depthWrite = false;
  return pre;
}

// ---------------------------------------------------------------------------
// Herbe : touffes instanciées, pliées par le vent et par le joueur. Avec une palette (PALETTE) :
// touffes récoltables des îles, peintes dans la palette du tapis (render/herbe/), plus hautes et
// plus foncées que lui, lisibles comme un massif ; sans palette : oyats et catalogue.
// ---------------------------------------------------------------------------
const grassVert = /* glsl */ `
${CURVE}
${WIND}
uniform vec3 uPlayerPos;
#ifdef PALETTE
uniform float uTall;
#endif
varying vec3 vWorldPos;
varying vec3 vColor;
varying float vH;
varying float vViewDist;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 wp = m * vec4(position, 1.0);
  vec3 base = (m * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float h = uv.y;
  // près de la caméra : touffes plus basses et plus fines (lisibles en gros plan)
  float camD = distance(cameraPosition.xz, base.xz);
  float lod = mix(0.42, 1.0, smoothstep(3.0, 9.0, camD));
  vec3 local = wp.xyz - base;
  local.y *= lod;
  local.xz *= mix(0.65, 1.0, lod);
  #ifdef PALETTE
  local.y *= uTall;
  #endif
  wp.xyz = base + local;
  wp.xyz += windOffset(base, 0.28 * h * h, base.x * 0.9 + base.z * 0.4);
  vec3 d = wp.xyz - uPlayerPos;
  float dl = length(d.xz);
  float push = smoothstep(1.1, 0.0, dl) * h;
  wp.xz += normalize(d.xz + 0.0001) * push * 0.35;
  wp.y -= push * 0.18;
  vWorldPos = wp.xyz;
  vColor = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
  vColor = instanceColor;
  #endif
  vH = h;
  vec4 mv = viewMatrix * applyCurve(wp);
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const grassFrag = /* glsl */ `
${NOISE}
${SHADOW}
${TOON}
${MRT_OUT}
uniform float uId;
uniform vec3 uTipColor;
#ifdef PALETTE
uniform vec3 uPied;
uniform vec3 uMilieu;
uniform vec3 uPointe;
#endif
varying vec3 vWorldPos;
varying vec3 vColor;
varying float vH;
varying float vViewDist;
void main() {
  vec3 N = vec3(0.0, 1.0, 0.0);
  vec3 V = normalize(cameraPosition - vWorldPos);
  #ifdef PALETTE
  // palette du tapis, plus foncée (× 0,82) ; la couleur du sol (à la luminance du milieu) n'y entre
  // qu'à 25 %, comme pour les brins ; pied dans l'ombre du massif
  const vec3 LUM = vec3(0.299, 0.587, 0.114);
  vec3 zone = clamp(vColor * (dot(uMilieu, LUM) / max(dot(vColor, LUM), 0.04)) / max(uMilieu, vec3(0.02)), 0.6, 1.5);
  vec3 tint = mix(vec3(1.0), zone, 0.25) * 0.82;
  float hh = smoothstep(0.0, 1.0, vH);
  vec3 albedo = (hh < 0.5 ? mix(uPied, uMilieu, hh * 2.0) : mix(uMilieu, uPointe, hh * 2.0 - 1.0)) * tint;
  albedo *= mix(0.65, 1.0, smoothstep(0.0, 0.7, vH));
  // voile pastel, comme le tapis (style peint seulement, comme herbePastel)
  albedo = mix(albedo, vec3(0.97, 0.95, 0.86), 0.2 * (1.0 - uStyle));
  #else
  vec3 albedo = mix(vColor * 0.86, mix(vColor, uTipColor, 0.55) * 1.08, smoothstep(0.0, 1.0, vH));
  #endif
  albedo = herbeReel(albedo);
  float sh = sampleShadow(vWorldPos, N);
  matRough = 0.85;
  matSpec = 0.4;
  matHerbe = 1.0;
  vec3 col = toonShade(albedo, N, V, sh, 0.4);
  col += lanternLight(albedo, vWorldPos, N);
  col = applyFog(col, vViewDist, vWorldPos);
  writeGBuffer(col, N, uId, 0.0);
}
`;

// palette (facultative) : { pied, milieu, pointe } en RVB (biomes.js, paletteHerbe) ; tall :
// hauteur relative des touffes peintes dans la palette
export function grassMaterial(opts = {}) {
  const { id, tipColor = 0xd8efa0, palette = null, tall = 1.35 } = opts;
  const pal = palette
    ? {
        uPied: { value: new THREE.Color().fromArray(palette.pied) },
        uMilieu: { value: new THREE.Color().fromArray(palette.milieu) },
        uPointe: { value: new THREE.Color().fromArray(palette.pointe) },
        uTall: { value: tall },
      }
    : {};
  return new THREE.ShaderMaterial({
    name: 'grass',
    glslVersion: THREE.GLSL3,
    defines: palette ? { PALETTE: '' } : {},
    uniforms: {
      ...U,
      uId: { value: id },
      uTipColor: { value: new THREE.Color(tipColor) },
      ...pal,
    },
    vertexShader: grassVert,
    fragmentShader: grassFrag,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------------------
// Lueurs additives (lucioles, halos de lanternes) — n'altèrent pas la normale
// ---------------------------------------------------------------------------
const glowVert = /* glsl */ `
${CURVE}
uniform float uSize;
varying vec2 vUv;
void main() {
  vec4 wp = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float sc = length(modelMatrix[0].xyz);
  #ifdef USE_INSTANCING
  wp = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  sc *= length(instanceMatrix[0].xyz);
  #endif
  vec4 mv = viewMatrix * applyCurve(wp);
  mv.xy += position.xy * uSize * sc;
  vUv = position.xy + 0.5;
  gl_Position = projectionMatrix * mv;
}
`;
const glowFrag = /* glsl */ `
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
uniform vec3 uGlowColor;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  a = a * a;
  // rendu réaliste : couleur passée en HDR (STYLE, chunks.js)
  outColor = vec4(sortieStyle(uGlowColor * uIntensity), a * uIntensity);
  outNormal = vec4(0.0);
}
`;

export function glowMaterial(color = 0xffc070, size = 1) {
  return new THREE.ShaderMaterial({
    name: 'glow',
    glslVersion: THREE.GLSL3,
    uniforms: {
      ...U,
      uGlowColor: { value: new THREE.Color(color) },
      uIntensity: { value: 1 },
      uSize: { value: size },
    },
    vertexShader: glowVert,
    fragmentShader: glowFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

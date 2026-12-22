// Matériau des brins d'herbe en tapis : chaque brin est construit dans le shader de sommets à partir
// de son indice (position.z), de sa place dans le brin (position.xy : côté, hauteur relative) et de
// l'origine de sa cellule (attribut d'instance aCell, coordonnées de l'île). Les textures de la tuile
// donnent la densité, la hauteur et la sécheresse (carte d'herbe du Worker), la hauteur du sol
// (mêmes triangles que le maillage) et sa couleur, et l'herbe fauchée. Couleur : palette du biome
// (biomes.js, PALETTES_HERBE), du pied à la pointe. Brins pliés par le vent, avec
// des ondes qui traversent le pré, couchés sous les pousseurs (joueur, animaux, aigle), plus bas près
// de la caméra ; ni ombre portée ni contour (identifiant du terrain).
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { NOISE, HERBE, CURVE, WIND, SHADOW, TOON, MRT_OUT } from '../shaders/chunks.js';
import { JIT, PAR_PIED, RAYON, SEULS, WIDEN_EXP, WIDEN_MAX } from './placement.js';

const f = (x) => x.toFixed(4);
// tête commune aux brins et aux fleurs blanches (fleurs.js) : uniformes de la tuile, anneaux, sol, ombre
export const HERBE_COMMUN = /* glsl */ `
const float JIT = ${f(JIT)};
${CURVE}
${WIND}
${NOISE}
${HERBE}
${SHADOW}
${TOON}
attribute vec2 aCell;
uniform sampler2D uChamp;
uniform sampler2D uSol;
uniform highp sampler2D uHaut;
uniform vec2 uTile;
uniform vec3 uFocus;
uniform vec4 uRings;
uniform vec4 uCounts;
uniform float uWidth;
// palette de l'île : pied, milieu, pointe et herbe sèche
uniform vec3 uPied;
uniform vec3 uMilieu;
uniform vec3 uPointe;
uniform vec3 uSec;
// palette du biome voisin, mêlée par le canal A de la carte d'herbe (biomes mêlés au nœud)
uniform vec3 uPied2;
uniform vec3 uMilieu2;
uniform vec3 uPointe2;
uniform vec3 uSec2;
// pousseurs (x, z de la scène, rayon, force) : joueur, animaux, souffle de l'aigle
uniform vec4 uPushers[8];
// herbe fauchée (0 à 1) au demi-mètre, 129 × 129 sur la tuile
uniform sampler2D uCoupe;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vAlbedo;
varying float vShadow;
varying vec3 vLantern;
varying float vViewDist;
varying float vT;
// brins : côté (−1 à 1), genre (0 brin, 1 épi, 2 fleur des champs), détail (1 de près, 0 au loin) ; travers et axe
varying vec3 vBrin;
varying vec3 vLat;
varying vec3 vTang;

// distance au joueur, allongée de 0 à 18 % par un bruit de 7 m : les bords d'anneaux ne sont plus
// des cercles. Allongée seulement : la densité voulue ne dépasse jamais celle de l'anneau dessiné
// (placement.js, ringOf, compte sans ce bruit)
float ringDist(vec2 wxz) {
  return length(wxz - uFocus.xz) * (1.0 + 0.18 * vnoise(wxz / 7.0 + 17.3));
}

// même calcul que bladesAt (render/herbe/placement.js)
float bladesAt(float d) {
  float f = uRings.w;
  if (d <= uRings.x * (1.0 - f)) return uCounts.x;
  if (d <= uRings.x) return mix(uCounts.x, uCounts.y, smoothstep(uRings.x * (1.0 - f), uRings.x, d));
  if (d <= uRings.y * (1.0 - f)) return uCounts.y;
  if (d <= uRings.y) return mix(uCounts.y, uCounts.z, smoothstep(uRings.y * (1.0 - f), uRings.y, d));
  if (d <= uRings.z * (1.0 - f)) return uCounts.z;
  if (d <= uRings.z) return mix(uCounts.z, 0.0, smoothstep(uRings.z * (1.0 - f), uRings.z, d));
  return 0.0;
}

// hauteur du sol dans la tuile (l : 0 à 64), sur les mêmes triangles que le maillage (diagonale b–d)
float groundH(vec2 l, out vec3 n) {
  vec2 c = clamp(floor(l), 0.0, 63.0);
  vec2 f = clamp(l - c, 0.0, 1.0);
  ivec2 i = ivec2(c);
  float ha = texelFetch(uHaut, i, 0).r;
  float hb = texelFetch(uHaut, i + ivec2(1, 0), 0).r;
  float hd = texelFetch(uHaut, i + ivec2(0, 1), 0).r;
  float he = texelFetch(uHaut, i + ivec2(1, 1), 0).r;
  n = normalize(vec3(-((hb - ha) + (he - hd)) * 0.5, 1.0, -((hd - ha) + (he - hb)) * 0.5));
  if (f.x + f.y <= 1.0) return ha + (hb - ha) * f.x + (hd - ha) * f.y;
  return he + (hd - he) * (1.0 - f.x) + (hb - he) * (1.0 - f.y);
}

// ombre du soleil en une seule lecture (à mi-hauteur du brin), et celle des nuages
float ombre1(vec3 wp) {
  vec4 sc = uShadowMatrix * vec4(wp, 1.0);
  vec3 c = sc.xyz / sc.w;
  if (max(abs(c.x - 0.5), abs(c.y - 0.5)) < 0.47 && c.z <= 1.0) return texture(uShadowMap, vec3(c.xy, c.z - 0.0015));
  // au-delà : la carte large (SHADOW, chunks.js)
  sc = uShadowMatrix2 * vec4(wp, 1.0);
  c = sc.xyz / sc.w;
  float e = max(abs(c.x - 0.5), abs(c.y - 0.5));
  if (e > 0.5 || c.z > 1.0) return 1.0;
  return mix(1.0, texture(uShadowMap2, vec3(c.xy, c.z - 0.0008)), smoothstep(0.5, 0.4, e));
}
float shadow1(vec3 wp) {
  if (uShadowOn < 0.5) return 1.0;
  return ombre1(wp) * ombreNuage(wp);
}

`;
// BRIN CALCULÉ UNE FOIS (22/12/2026, cadence) : un brin a 5 à 9 sommets, et chacun refaisait tout le calcul du brin (sol,
// ombre, vent, couleur : une vingtaine de bruits). Trois versions du même shader :
//  - CUISSON : un point par brin, qui range le résultat dans une image de travail (cuisson.js) ;
//  - CUIT : les sommets relisent ce résultat et ne calculent plus que leur place le long du brin ;
//  - ni l'une ni l'autre : tout sur place (style peint, ou carte graphique sans les cibles flottantes).
export const CUIT_LARGE = 2048; // brins par rangée de l'image de travail
export const CUIT_N = 7; // images de travail (RGBA 32 bits)
const cuits = (f) => Array.from({ length: CUIT_N }, (_, k) => f(k)).join('\n');
const herbeVert = /* glsl */ `
${HERBE_COMMUN}
#if defined(CUISSON) || defined(CUIT)
attribute float aCase; // place du premier brin de la cellule dans l'image de travail
#endif
#ifdef CUISSON
uniform float uCuitHaut;
${cuits((k) => `flat varying highp vec4 vC${k};`)}
#endif
#ifdef CUIT
${cuits((k) => `uniform highp sampler2D uCuit${k};`)}
#endif
void main() {
  float side = position.x;
  float t = position.y;
  float i = position.z;
  #ifdef CUIT
  int rang = int(aCase + i + 0.5);
  ivec2 ou = ivec2(rang % ${CUIT_LARGE}, rang / ${CUIT_LARGE});
  vec4 c0 = texelFetch(uCuit0, ou, 0);
  float hgt = c0.w;
  // brin effacé : sa case est restée vide
  if (hgt < 0.012) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec4 c1 = texelFetch(uCuit1, ou, 0);
  vec4 c2 = texelFetch(uCuit2, ou, 0);
  vec4 c3 = texelFetch(uCuit3, ou, 0);
  vec4 c4 = texelFetch(uCuit4, ou, 0);
  vec4 c5 = texelFetch(uCuit5, ou, 0);
  vec4 c6 = texelFetch(uCuit6, ou, 0);
  vec4 base = vec4(c0.xyz, 1.0);
  vec3 tip = c1.xyz;
  vec3 mid = vec3(tip.x * 0.24, c1.w, tip.z * 0.24);
  vec2 across = c2.xy;
  float w = c2.z;
  float genre = c2.w;
  vec3 propre = c3.xyz;
  float r2 = c3.w;
  vec3 bas = c4.xyz;
  float ombre = c4.w;
  vec3 vert = c5.xyz;
  float cut = c5.w;
  vec3 n0 = c6.xyz;
  vec3 lanterne = uLanternColor * c6.w;
  float detail = 1.0 - smoothstep(22.0, 70.0, distance(cameraPosition, base.xyz));
  #else
  // place du brin (même calcul que placeBrin de placement.js) : suite R2 décalée par cellule (tout
  // préfixe reste bien réparti), tournée ou retournée par cellule (8 symétries), brin bougé de ±JIT
  vec2 cellId = floor(aCell * 0.5 + 0.5);
  vec2 jit = vec2(hash12(cellId * 1.37 + 11.0), hash12(cellId * 1.91 - 7.0));
  // petites touffes : passé les SEULS premiers, ${PAR_PIED} brins partent du même pied q
  bool enTouffe = i >= ${f(SEULS)};
  float q = enTouffe ? ${f(SEULS)} + floor((i - ${f(SEULS)}) / ${f(PAR_PIED)}) : i;
  vec2 p = fract(vec2(0.5) + q * vec2(0.7548776662, 0.5698402910) + jit) - 0.5;
  float sym = floor(hash12(cellId * 0.53 + 2.0) * 8.0);
  if (mod(sym, 2.0) >= 1.0) p = p.yx;
  if (mod(floor(sym * 0.5), 2.0) >= 1.0) p.x = -p.x;
  if (sym >= 4.0) p.y = -p.y;
  p += (vec2(hash12(cellId * 3.1 + q * 0.37), hash12(cellId * 2.3 - q * 0.53)) - 0.5) * (2.0 * JIT);
  vec2 pos0 = aCell + 1.0 + p * 2.0;
  vec2 dehors = vec2(0.0);
  if (enTouffe) {
    float ta = hash12(cellId * 0.83 + i * 0.193) * 6.2831853;
    dehors = vec2(cos(ta), sin(ta));
    pos0 += dehors * ${f(RAYON)} * sqrt(hash12(cellId * 1.27 - i * 0.319));
  }
  // brin effacé d'avance (densité des anneaux × carte d'herbe, au point du brin, avec un brin
  // de marge) : le reste du calcul est sauté
  // nombre de brins voulu ici (anneaux), calculé une fois au point du brin (à moins de 35 cm
  // du brin)
  float n = bladesAt(ringDist((modelMatrix * vec4(pos0.x, 0.0, pos0.y, 1.0)).xz));
  {
    vec2 lp = clamp(pos0 - uTile, 0.0, 64.0);
    vec2 ch = texture(uChamp, (lp + 0.5) / 65.0).rg;
    if (n * ch.r - i < -1.0 || ch.g < 0.004) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
  }
  vec2 local = clamp(pos0, uTile, uTile + 64.0);
  vec2 lt = local - uTile;
  vec2 uv = (lt + 0.5) / 65.0;
  vec4 champ = texture(uChamp, uv);
  vec3 n0;
  float gy = groundH(lt, n0);
  vec4 base = modelMatrix * vec4(local.x, gy, local.y, 1.0);
  vec3 wA = base.xyz + uWorldOffset;
  // densité : anneaux autour du joueur × carte d'herbe ; le brin de rang i rétrécit en douceur
  float keep = clamp(n * champ.r - i, 0.0, 1.0);
  float r1 = hash12(cellId * 0.71 + i * 0.6180339);
  float r2 = hash12(cellId * 1.13 - i * 0.4142135 + 5.0);
  float r3 = hash12(cellId * 1.71 + i * 0.377 + 9.0);
  float camD = distance(cameraPosition.xz, base.xz);
  float camD3 = distance(cameraPosition, base.xyz);
  float lod = mix(0.7, 1.0, smoothstep(1.5, 5.0, camD));
  float cut = texture(uCoupe, lt / 64.0 * (128.0 / 129.0) + 0.5 / 129.0).r;
  // SILHOUETTES : le pré n'a pas de dessus plat. Brins courts qui font le fond, brins courants, longs brins fins qui
  // retombent, et tiges d'herbe folle à épi ; hauteur ondulée par un bruit de 1 et 9 m (herbeTouffe)
  // (21/12/2026, références) : herbe à la cheville, relevée en touffes d'un mètre ; presque rase par plaques
  float touffe = herbeTouffe(wA.xz);
  float rase = herbeRase(wA.xz);
  float genre = 0.0; // 0 brin, 1 épi, 2 petite fleur
  float hS = mix(0.8, 1.05, r1);
  float wS = 1.0;
  float souple = 1.0;
  // chaque touffe a sa taille et sa teinte
  float rT = hash12(cellId * 0.47 + q * 0.731);
  hS *= mix(0.72, 1.32, rT);
  if (r3 < 0.26) { hS *= 0.6; wS = 1.1; souple = 0.7; }
  else if (r3 < 0.44) { hS *= 1.38; wS = 0.72; souple = 1.35; }
  else if (r3 < 0.463 && cut < 0.1) {
    // épis et petites fleurs : par plages, jamais semés partout
    float plage = vnoise(wA.xz / 13.0 + 40.7);
    if (r3 < 0.455) { genre = 1.0; hS = 1.55 + 0.45 * r1; }
    else { genre = 2.0; hS = 1.2 + 0.25 * r1; plage = vnoise(wA.xz / 9.0 - 17.3); }
    hS *= smoothstep(0.42, 0.6, plage + 0.25 * r2);
    wS = 0.7;
    souple = 0.55;
  }
  float hgt = champ.g * 1.2 * hS * mix(0.42, 1.2, touffe) * mix(1.0, 0.4, rase) * keep * lod * mix(1.0, 0.2, cut);
  // terre découverte sur les pentes (solNu, même masque que le terrain) : les brins s'y effacent
  hgt *= 1.0 - smoothstep(0.25, 0.75, solNu(wA.xz, n0.y));
  if (hgt < 0.012) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  // largeur : moins de brins au loin, donc plus larges (bladeWidth, placement.js), et jamais plus fins qu'un pixel ou
  // deux (ils scintilleraient) ; feuille pleine au tiers bas, puis effilée
  // (fauché : un chaume mince, pas une petite feuille)
  wS *= mix(1.0, 0.5, cut);
  float part = max(n / uCounts.w, ${Math.pow(WIDEN_MAX, -1 / WIDEN_EXP).toFixed(5)});
  float w = max(uWidth * pow(part, -${f(WIDEN_EXP)}) * wS * mix(0.85, 1.15, r2), camD3 * 0.0013);
  // penchant : le vent dominant, puis un remous lent (3 m) et l'humeur du brin ; ouverture de 9 à 60°
  vec2 wdir = normalize(uWindDir + vec2(0.0001));
  float a = atan(wdir.y, wdir.x) + (vnoise(wA.xz / 3.1 + 8.8) - 0.5) * 2.6 + (r2 - 0.5) * 2.2;
  // les brins d'une touffe s'ouvrent vers l'extérieur
  if (enTouffe) a = atan(sin(a) * 0.45 + dehors.y, cos(a) * 0.45 + dehors.x);
  vec2 bendDir = vec2(cos(a), sin(a));
  float r4 = hash12(cellId * 0.37 + i * 0.2718 + 3.0);
  float lean = mix(0.12, 0.85, r4 * r4) * souple;
  // face du brin : au hasard, un peu tournée vers l'œil (un brin vu par la tranche ne couvre rien)
  float fa = a + 1.5708 + (hash12(cellId * 0.29 + i * 0.913) - 0.5) * 2.0;
  vec2 across = vec2(cos(fa), sin(fa));
  vec2 vue = normalize(cameraPosition.xz - base.xz + 0.0001);
  vec2 travers = vec2(-vue.y, vue.x);
  across = normalize(mix(across, travers * (dot(across, travers) < 0.0 ? -1.0 : 1.0), 0.45));
  // VENT : la pointe seule est poussée, le brin suit en arc (courbe de Bézier) ; ondes qui traversent le pré, et un
  // frisson propre à chaque brin
  float wave = herbeOnde(wA.xz);
  vec3 tip = vec3(bendDir.x * sin(lean), cos(lean), bendDir.y * sin(lean)) * hgt;
  tip += windOffset(base.xyz, 0.3 * hgt, r1 * 6.0);
  tip.xz += wdir * wave * hgt * 0.42;
  tip.xz += vec2(across.y, -across.x) * sin(uTime * (4.0 + 3.0 * r2) + r1 * 40.0) * hgt * (0.025 + 0.05 * wave);
  // couchée sous le joueur (ses pieds restent visibles), les animaux et le souffle de l'aigle
  vec2 pushV = vec2(0.0);
  float push = 0.0;
  for (int k = 0; k < 8 && camD < 45.0; k++) {
    vec4 P = uPushers[k];
    if (P.z <= 0.0) continue;
    vec2 dp = base.xz - P.xy;
    float pk = smoothstep(P.z, 0.0, length(dp)) * P.w;
    pushV += normalize(dp + 0.0001) * pk;
    push = max(push, pk);
  }
  float pl = length(pushV);
  if (pl > 1.0) pushV /= pl;
  tip.xz += pushV * hgt * 0.9;
  // la tige garde à peu près sa longueur : ce que la pointe gagne de côté, elle le perd en hauteur
  // (au vent, elle ne se couche jamais tout à fait : la courbe de freinage arrondit la fin)
  float cote = length(tip.xz) / hgt;
  cote = mix(cote / (1.0 + 0.45 * cote * cote), min(cote, 0.97), push);
  tip.xz *= cote * hgt / max(length(tip.xz), 1e-4);
  tip.y = hgt * max(sqrt(1.0 - cote * cote), 0.12) * (1.0 - 0.5 * push);
  vec3 mid = vec3(tip.x * 0.24, max(tip.y * 0.62, hgt * 0.42 * (1.0 - push)), tip.z * 0.24);
  // COULEUR : palette de l'île tirée vers l'herbe sèche ; la couleur du sol (à la luminance du milieu) n'y entre
  // qu'à 25 % : le tapis suit les zones (fleurs, marais, lisière) sans reprendre la pâleur du sol peint
  vec3 sol = texture(uSol, uv).rgb;
  const vec3 LUM = vec3(0.299, 0.587, 0.114);
  // palettes du biome de la tuile et du biome voisin, mêlées au nœud (canal A)
  vec3 cPied = mix(uPied, uPied2, champ.a);
  vec3 cMil = mix(uMilieu, uMilieu2, champ.a);
  vec3 cPointe = mix(uPointe, uPointe2, champ.a);
  vec3 cSec = mix(uSec, uSec2, champ.a);
  vec3 zone = clamp(sol * (dot(cMil, LUM) / max(dot(sol, LUM), 0.04)) / max(cMil, vec3(0.02)), 0.6, 1.5);
  vec3 tint = mix(vec3(1.0), zone, 0.25);
  float dry = max(champ.b * 0.6, rase * 0.3);
  float hue = hash12(cellId * 2.31 + i * 0.7071);
  dry = max(dry, step(hue, (champ.b - 0.4) / 0.6) * 0.9);
  // plaques de 15 à 40 m (teinte, valeur, pointes jaunies), comme le sol sous l'herbe
  vec3 plq = herbePlaque(wA.xz);
  vec3 mil = herbeVarie(mix(cMil, cSec * 0.86, dry) * tint, plq);
  vec3 pointe = herbeVarie(mix(cPointe, cSec, dry) * tint, plq);
  // fondu du détail avec la distance à la caméra : au loin, la couleur moyenne du tapis, celle du sol
  float detail = 1.0 - smoothstep(22.0, 70.0, camD3);
  vec3 vert = vec3(0.0);
  vec3 propre = vec3(0.0);
  vec3 bas = vec3(0.0);
  #ifndef CUISSON
  if (uStyle > 0.5)
  #endif
  {
    // réaliste : vert de pré (herbeReel) à la valeur moyenne du sol, puis chaque brin le sien (teinte, valeur,
    // quelques brins paille) ; pied dans l'ombre des autres, pointe claire et jaune
    vert = herbeReel(mix(mil, pointe, 0.25) * 0.9);
    propre = hueRot(vert, (rT - 0.45) * 0.2 + (r2 - 0.5) * 0.14) * (0.9 + 0.42 * r1);
    propre = mix(propre, vec3(0.56, 0.54, 0.4) * (0.8 + 0.3 * r1), step(0.972 - 0.05 * plq.z, hue) * 0.55);
    // creux entre les touffes plus sombre, touffes hautes plus claires : le relief se lit de loin
    propre *= mix(0.84, 1.1, touffe);
    propre = mix(propre, vec3(0.5, 0.53, 0.39) * (0.85 + 0.3 * r1), rase * 0.4);
    vert = mix(vert * mix(0.86, 1.08, touffe), vec3(0.5, 0.53, 0.39) * 0.92, rase * 0.4);
    bas = propre * vec3(0.6, 0.64, 0.62);
    // un brin court n'a pas de pied à l'ombre : sinon l'herbe rase devient des points noirs
    propre *= mix(1.3, 1.0, smoothstep(0.07, 0.24, hgt));
    bas = mix(propre, bas, smoothstep(0.07, 0.24, hgt));
  }
  float ombre = shadow1(base.xyz + n0 * 0.05 + vec3(0.0, 0.5 * hgt, 0.0));
  vec3 lanterne = lanternLight(vec3(1.0), base.xyz, n0);
  #endif
  #ifdef CUISSON
  vC0 = vec4(base.xyz, hgt);
  vC1 = vec4(tip, mid.y);
  vC2 = vec4(across, w, genre);
  vC3 = vec4(propre, r2);
  vC4 = vec4(bas, ombre);
  vC5 = vec4(vert, cut);
  vC6 = vec4(n0, lanterne.g / max(uLanternColor.g, 1e-4));
  int rang = int(aCase + i + 0.5);
  gl_Position = vec4((float(rang % ${CUIT_LARGE}) + 0.5) / ${CUIT_LARGE.toFixed(1)} * 2.0 - 1.0, (float(rang / ${CUIT_LARGE}) + 0.5) / uCuitHaut * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  #else
  // LE LONG DU BRIN. La fleur tient dans le dernier dixième de sa tige
  if (genre > 1.5 && t > 0.45) t = 1.0 - (1.0 - t) * 0.26;
  float forme = (0.72 + 0.28 * min(1.0, t / 0.3)) * (1.0 - pow(t, 1.45));
  // épi : tige fine, puis renflement ; fleur : petit bouquet au bout
  if (genre > 0.5) forme = genre < 1.5 ? 0.2 + 0.55 * smoothstep(0.6, 0.72, t) * (1.0 - smoothstep(0.86, 1.0, t)) : 0.2 + 1.9 * smoothstep(0.908, 0.955, t);
  vec3 off = 2.0 * (1.0 - t) * t * mid + t * t * tip;
  vec3 tang = normalize(2.0 * (1.0 - t) * mid + 2.0 * t * (tip - mid) + vec3(0.0, 1e-4, 0.0));
  vec3 lat = vec3(across.x, 0.0, across.y);
  vec3 wp = base.xyz + off + lat * side * w * forme * 0.5;
  #ifndef CUIT
  if (uStyle > 0.5)
  #endif
  {
    vec3 haut = propre * vec3(1.34, 1.32, 1.2);
    vec3 brin = mix(bas, propre, smoothstep(0.0, 0.5, t));
    brin = mix(brin, haut, smoothstep(0.45, 1.0, t));
    if (genre > 1.5) {
      // petites fleurs des champs : bouton d'or, bleuet, trèfle
      vec3 petale = r2 < 0.6 ? vec3(0.93, 0.79, 0.24) : r2 < 0.82 ? vec3(0.62, 0.6, 0.88) : vec3(0.9, 0.87, 0.84);
      brin = mix(propre * 0.7, petale, smoothstep(0.88, 0.915, t));
    } else if (genre > 0.5) {
      brin = mix(propre * 0.8, mix(vec3(0.66, 0.6, 0.36), vec3(0.58, 0.48, 0.38), r2), smoothstep(0.45, 0.72, t));
    }
    vAlbedo = mix(vert * mix(0.8, 1.15, t), brin, mix(0.3, 1.0, detail));
    vAlbedo = mix(vAlbedo, vert * vec3(1.35, 1.2, 0.8), cut * step(0.5, t));
  }
  #ifndef CUIT
  else {
    // peint : dégradé de la palette, touches de pinceau en aplats, voile pastel
    vec3 pied = herbeVarie(mix(cPied, cSec * 0.72, dry) * tint, plq);
    pointe = mix(pointe, pointe * vec3(1.1, 1.05, 0.8), 0.4 * plq.z);
    vec3 blade = (t < 0.5 ? mix(pied, mil, t * 2.0) : mix(mil, pointe, t * 2.0 - 1.0)) * (0.97 + 0.06 * r2);
    blade *= 1.0 + 0.15 * wave * t;
    vAlbedo = mix(blade, mil * vec3(1.1, 1.02, 0.75), cut * step(0.5, t));
    vAlbedo = mix(mix(mil, pointe, 0.25) * 0.9, vAlbedo, mix(0.4, 1.0, detail));
    vAlbedo *= mix(1.0 - 0.28 * detail, 1.0, smoothstep(0.0, 0.7, t));
    vAlbedo = herbePastel(vAlbedo * herbePinceau(wA.xz), 0.2);
  }
  #endif
  vT = t;
  vBrin = vec3(side, genre, detail);
  vNormalW = n0;
  vLat = lat;
  vTang = tang;
  vShadow = ombre;
  vLantern = lanterne;
  vWorldPos = wp;
  vec4 mv = viewMatrix * applyCurve(vec4(wp, 1.0));
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
  #endif
}
`;

// herbe : brins (reflet et reprise de neige de l'herbe) ; faux : pétales
export const herbeFragment = (herbe) => /* glsl */ `
${NOISE}
${SHADOW}
${TOON}
${MRT_OUT}
uniform float uId;
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vAlbedo;
varying float vShadow;
varying vec3 vLantern;
varying float vViewDist;
varying float vT;
${herbe ? 'varying vec3 vBrin;\nvarying vec3 vLat;\nvarying vec3 vTang;' : ''}
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 alb = vAlbedo;
  // rendu réaliste : brins mats, reflet faible
  matRough = 0.85;
  matSpec = 0.35;
  matHerbe = ${herbe ? '1.0' : '0.0'};
  float jour = 1.0 - uNight;
  float back = max(dot(-V, uSunDir), 0.0);
  vec3 col;
  ${herbe ? `if (uStyle > 0.5) {
    // BRIN RÉEL : feuille un peu creuse (la normale tourne d'un bord à l'autre), nervure plus sombre, reflet satiné
    // le long de la lame, et lumière qui la traverse quand le soleil est derrière
    vec3 T = normalize(vTang);
    vec3 L = normalize(vLat);
    vec3 Nb = normalize(cross(L, T));
    if (dot(Nb, V) < 0.0) Nb = -Nb;
    Nb = normalize(Nb + L * vBrin.x * 0.5);
    float brin = 1.0 - min(vBrin.y, 1.0);
    alb *= 1.0 - 0.2 * brin * vBrin.z * smoothstep(0.35, 0.0, abs(vBrin.x)) * (1.0 - vT);
    if (vBrin.y > 0.5 && vBrin.y < 1.5) alb *= 1.0 + 0.2 * (abs(fract(vT * 30.0 + abs(vBrin.x) * 0.8) - 0.5) - 0.25) * step(0.6, vT);
    vec3 Ne = normalize(mix(N, Nb, mix(0.18, 0.52, vBrin.z)));
    col = toonShade(alb, Ne, V, vShadow, 0.3);
    vec3 soleil = versLin(uSunColor) * uSunI * vShadow * jour;
    vec3 al = versLin(alb);
    // lumière transmise : toute la feuille s'allume, plus jaune que la lumière renvoyée
    float dos = max(-dot(Nb, uSunDir), 0.0);
    float transmis = (0.22 * dos + 0.9 * back * back * back) * smoothstep(0.15, 0.95, vT) * brin;
    col += al * vec3(1.25, 1.1, 0.55) * soleil * transmis * 0.6;
    // satin : reflet étiré en travers des lames (Kajiya), qui court avec le vent
    vec3 H = normalize(V + uSunDir);
    float th = dot(T, H);
    float satin = pow(max(1.0 - th * th, 0.0), 48.0) * (0.25 + 0.75 * pow(1.0 - max(dot(V, H), 0.0), 2.0));
    col += soleil * satin * smoothstep(0.25, 0.9, vT) * brin * mix(0.08, 0.2, vBrin.z);
  } else {
    N = normalize(N + vec3(vTang.x, 0.0, vTang.z) * 0.35 * vT);
    col = toonShade(alb, N, V, vShadow, 0.3) * mix(0.8, 1.0, vShadow);
    col += uSunColor * alb * back * back * back * smoothstep(0.4, 1.0, vT) * 0.7 * vShadow * jour;
  }` : `col = toonShade(alb, N, V, vShadow, 0.3);
  // ombre un peu plus marquée qu'au sol, sans tomber au noir (toonShade garde déjà un plancher)
  col *= mix(0.8, 1.0, vShadow);
  float tr = back * back * back * smoothstep(0.4, 1.0, vT) * 0.7 * vShadow * jour;
  col += gLineaire > 0.5 ? versLin(alb) * versLin(uSunColor) * uSunI * tr * 0.6 : uSunColor * alb * tr;`}
  col += lumiereStyle(vAlbedo * vLantern);
  col += eclairRouge(vAlbedo, vWorldPos, N);
  col = applyFog(col, vViewDist, vWorldPos);
  writeGBuffer(col, N, uId, 0.0);
}
`;

// shared : uniformes communs à toutes les tuiles (joueur, anneaux, nombres de brins, largeur), par
// référence ; les textures et l'origine de la tuile sont propres à chaque matériau.
// palette : { pied, milieu, pointe, sec } en RVB (biomes.js, paletteHerbe)
export function herbeMaterial({ id, shared, champ, sol, haut, coupe, x0, z0, palette, palette2 = palette }) {
  return new THREE.ShaderMaterial({
    name: 'herbe',
    glslVersion: THREE.GLSL3,
    uniforms: {
      ...U,
      ...shared,
      uId: { value: id },
      uPied: { value: new THREE.Color().fromArray(palette.pied) },
      uMilieu: { value: new THREE.Color().fromArray(palette.milieu) },
      uPointe: { value: new THREE.Color().fromArray(palette.pointe) },
      uSec: { value: new THREE.Color().fromArray(palette.sec) },
      uPied2: { value: new THREE.Color().fromArray(palette2.pied) },
      uMilieu2: { value: new THREE.Color().fromArray(palette2.milieu) },
      uPointe2: { value: new THREE.Color().fromArray(palette2.pointe) },
      uSec2: { value: new THREE.Color().fromArray(palette2.sec) },
      uChamp: { value: champ },
      uSol: { value: sol },
      uHaut: { value: haut },
      uCoupe: { value: coupe },
      uTile: { value: new THREE.Vector2(x0, z0) },
    },
    vertexShader: herbeVert,
    fragmentShader: herbeFragment(true),
    side: THREE.DoubleSide,
  });
}

// les deux temps du brin calculé une fois, sur les uniformes mêmes (par référence) du matériau d'une tuile
const cuissonFrag = /* glsl */ `
${cuits((k) => `flat varying highp vec4 vC${k};\nlayout(location = ${k}) out highp vec4 oC${k};`)}
void main() {
  ${cuits((k) => `oC${k} = vC${k};`)}
}
`;
export function materiauxCuisson(herbe) {
  const cuisson = new THREE.ShaderMaterial({
    name: 'herbe-cuisson',
    glslVersion: THREE.GLSL3,
    defines: { CUISSON: '' },
    vertexShader: herbeVert,
    fragmentShader: cuissonFrag,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const cuit = new THREE.ShaderMaterial({
    name: 'herbe',
    glslVersion: THREE.GLSL3,
    defines: { CUIT: '' },
    vertexShader: herbeVert,
    fragmentShader: herbe.fragmentShader,
    side: THREE.DoubleSide,
  });
  cuisson.uniforms = cuit.uniforms = herbe.uniforms;
  return { cuisson, cuit };
}

// Cheveux du joueur, détail des mèches guides (chantier « cheveux et vêtements vivants », 28/11/2026).
// Shader seulement, aucun triangle : le détail s'ajoute DANS les mèches de la coupe PER-026 (silhouette,
// volume, masses, mouvement inchangés). Inclus par le shader toon (materials.js, blocs CHEVEUX).
//   - Chaque sommet d'une mèche porte sa place sur sa mèche guide (coupes/index.js, MECHE_CODE : aSway = 3 +
//     index + t le long, aTint = u en travers) ; les données des mèches (uMeches : axe, courbe en S, arc,
//     largeur, forme, groupe ; donneesMeches) donnent la vraie tangente de la mèche, portée par son os.
//   - Brins (les deux styles) : touffes, brins fins et très fins tracés le long de la mèche (u, t), leurs
//     fréquences fines fondues d'après l'empreinte du pixel (rien ne scintille au loin) ; occlusion au pied
//     (la mèche plonge dans la calotte) et dans les raies entre touffes ; relief d'ombrage en travers.
//   - Lumière réaliste (Marschner allégé) : reflet R blanc glissé vers la racine, reflet TRT teinté glissé vers
//     la pointe et pailleté par les brins, transmission TT en contre-jour (pointes fines plus que racines).
//     En peint, le reflet de Kajiya-Kay d'origine (materials.js) suit désormais la vraie tangente.
// Bascule : uCheveuxDetail (Pipeline.settings.cheveux ; entities/character/reglagesPerso.js) : 0 coupé,
// 1 frange seule (prototype), 2 toute la coupe.

export const NB_MECHES = 29;

// déclarations et fonctions du sommet (dans le bloc CHEVEUX de toonVert)
export const CHEVEUX_VERT = /* glsl */ `
#define NB_MECHES ${NB_MECHES}
uniform vec4 uMeches[NB_MECHES * 4];
uniform float uCheveuxDetail;
varying vec4 vMeche;   // u en travers (−1 à 1), t le long (0 pied, 1 pointe), index, forme (0 couchée, 1 dressée)
varying float vDetail; // 1 : la mèche reçoit le détail (bascule)
// sens des brins d'une mèche guide (repère de liaison) ; place : vMeche ; detail : vDetail
vec3 brinMeche(float sway, float tint, out vec4 place, out float detail) {
  float idx = floor(sway - 3.0 + 1e-4);
  float t = clamp(sway - 3.0 - idx, 0.0, 1.0);
  int i = int(idx) * 4;
  vec4 m0 = uMeches[i];
  vec4 m1 = uMeches[i + 1];
  vec4 m2 = uMeches[i + 2];
  vec4 m3 = uMeches[i + 3];
  detail = (uCheveuxDetail > 1.5 || (uCheveuxDetail > 0.5 && m3.w < 0.5)) ? 1.0 : 0.0;
  place = vec4(tint * 2.0 - 1.0, t, idx, m3.z);
  // dérivée de la courbe de la mèche (mechePoint) : axe, courbe en S, arc
  vec3 T = m0.xyz * m0.w + m1.xyz * (6.0 * m1.w * t * (1.0 - t)) - m2.xyz * (2.0 * m2.w * t);
  // sans détail : l'axe droit, comme avant
  return normalize(mix(m0.xyz, T, detail));
}
`;

// déclarations et fonctions du fragment (dans le bloc CHEVEUX de toonFrag ; NOISE et TOON sont avant)
export const CHEVEUX_FRAG = /* glsl */ `
varying vec4 vMeche;
varying float vDetail;
// Brins d'une mèche guide (place m = vMeche) : valeur (0 à 1, moyenne 0,5) ; occl : occlusion (pied, raies
// entre touffes) ; pente : pente du relief en travers (relief d'ombrage)
float brinsMeche(vec4 m, out float occl, out float pente) {
  float t = m.y;
  float s = m.z * 7.31;
  // en travers, de 0 à 1 ; les touffes ondulent un peu le long de la mèche
  float u = m.x * 0.5 + 0.5 + 0.035 * sin(t * 5.0 + s);
  // empreinte du pixel en travers : une fréquence plus fine que deux pixels s'efface
  float fw = fwidth(u);
  float k1 = 1.0 - smoothstep(0.25, 0.6, fw * 34.0);
  float k2 = 1.0 - smoothstep(0.25, 0.6, fw * 95.0);
  float touffes = vnoise(vec2(u * 6.0 + s, t * 1.2));
  float fin1 = vnoise(vec2(u * 34.0 + s * 3.0, t * 2.6));
  float fin2 = vnoise(vec2(u * 95.0 + s * 5.0, t * 5.0));
  float b = 0.5 + (touffes - 0.5) * 0.6 + (fin1 - 0.5) * 0.35 * k1 + (fin2 - 0.5) * 0.3 * k2;
  float raie = smoothstep(0.64, 0.82, vnoise(vec2(u * 13.0 + s + 5.3, t * 1.8))) * mix(0.5, 1.0, k1);
  occl = (0.6 + 0.4 * smoothstep(0.0, 0.32, t)) * (1.0 - 0.24 * raie);
  pente = (touffes - 0.5) * 0.7 + (fin1 - 0.5) * k1 + (fin2 - 0.5) * 0.5 * k2;
  return clamp(b, 0.0, 1.0);
}
`;

// lumière le long des brins (aussi pour la coupe du modèle renforcé, materials.js BRINS_CUITS)
export const CHEVEUX_LUMIERE = /* glsl */ `
// lobe de Kajiya-Kay, normalisé : reflet étiré le long des brins (T), demi-vecteur H, exposant p
float lobeBrin(vec3 T, vec3 H, float p) {
  float th = dot(T, H);
  return pow(sqrt(max(1.0 - th * th, 0.0)), p) * (p + 2.0) / 6.2831853;
}
// Lumière des cheveux en réaliste (ajoutée à eclaire, linéaire) : T tangente (monde), brins (brinsMeche),
// t le long de la mèche, sh ombre portée
vec3 cheveuxReel(vec3 albedoAff, vec3 N, vec3 V, vec3 T, float brins, float t, float sh) {
  vec3 L = uSunDir;
  vec3 a = versLin(albedoAff);
  vec3 soleil = versLin(uSunColor) * uSunI;
  vec3 H = normalize(L + V);
  // écailles : R glisse vers la racine, TRT vers la pointe ; les brins décalent les reflets (la bande se casse)
  vec3 T1 = normalize(T + N * (-0.1 + (brins - 0.5) * 0.5));
  vec3 T2 = normalize(T + N * (0.16 + (brins - 0.5) * 0.4));
  float lumiere = smoothstep(-0.25, 0.35, dot(N, L)) * sh;
  // Une lame est presque plate : la condition du reflet (brin ⟂ H) y vaut sur toute sa face, et un cheveu brun
  // est très sombre (albédo linéaire ≈ 0,1) : un reflet blanc étalé sur la lame la délave (essai du 28/11,
  // mèches latérales de la frange). R ne garde donc que les fils clairs (décalés brin à brin : des éclats, pas
  // une plaque) ; TRT reste large et teinté, au plus un tiers de la lumière diffuse.
  float fils = smoothstep(0.5, 0.85, brins);
  // 21/12/2026 : reflets doublés (demande de l'utilisateur : « saturations de lumière sur les cheveux »), toujours par fils
  vec3 R = vec3(0.028) * lobeBrin(T1, H, 120.0) * fils * fils;
  vec3 TRT = a * 0.11 * lobeBrin(T2, H, 30.0) * (0.3 + 1.2 * brins);
  #ifdef FILS
  // filaments (filaments.js) : de vrais brins, chacun son reflet ; plus de plaque à craindre
  R = vec3(0.013, 0.0105, 0.008) * lobeBrin(T1, H, 90.0) * (0.2 + 1.6 * brins * brins);
  TRT = a * vec3(0.95, 0.84, 0.72) * 0.17 * lobeBrin(T2, H, 22.0) * (0.4 + 1.2 * brins);
  #endif
  vec3 col = (R + TRT) * soleil * lumiere;
  // lumière qui traverse : dorée (racine de l'albédo) ; un cheveu seul reste plus près de sa couleur, sinon il verdit
  vec3 travers = sqrt(a);
  #ifdef FILS
  travers *= vec3(0.62, 0.5, 0.4);
  #endif
  // TT : en contre-jour, la lumière traverse les mèches, plus aux pointes (fines) qu'aux racines
  float dos = pow(clamp(dot(-V, L), 0.0, 1.0), 3.0);
  float fin = mix(0.15, 1.0, smoothstep(0.3, 1.0, t));
  col += soleil * travers * 0.5 * dos * fin * mix(0.35, 1.0, sh);
  // couronne : le bord de la coiffure tourné vers le soleil s'allume, surtout en contre-jour
  float bord = pow(1.0 - max(dot(N, V), 0.0), 3.0) * smoothstep(-0.3, 0.25, dot(N, L));
  col += soleil * mix(travers, vec3(1.0), 0.2) * bord * (0.12 + 0.9 * dos) * mix(0.2, 1.0, sh);
  return col;
}
`;

// Morceaux GLSL partagés par tous les shaders de la scène.
// Tous les matériaux de la scène écrivent dans deux cibles (MRT) :
//   location 0 : couleur peinte
//   location 1 : normale (vue) xy, identifiant d'objet, style de contour
// Style de contour : 1 = objet dur, 0.5 = objet « doux » (feuillages, nuages), 0 = pas de contour.
// Style de rendu (Pipeline.settings.style, U.uStyle) : peint = couleur en espace d'affichage, bornée à 1 ;
// réaliste = lumière linéaire HDR (cible RGBA16F), tonemapping dans la composition (post.js).

// STYLE : déclarations communes au rendu réaliste, gardées (TOON et MRT_OUT l'incluent tous deux).
// gLineaire passe à 1 quand le shader a calculé une lumière linéaire (eclaire) ; sinon, en réaliste,
// writeGBuffer passe la couleur peinte (ciel, eau, nuages, lointains) en HDR avec le gain uHdrCiel, calé
// pour que le tonemapping la rende à peu près à sa valeur peinte.
export const STYLE = /* glsl */ `
#ifndef ARCHIPEL_STYLE
#define ARCHIPEL_STYLE
uniform float uStyle;
uniform float uHdrCiel;
// albédo physique (audit du 06/12/2026, docs/direction/AUDIT-GRAPHISME-2026-12-06.md) : x gain, y compression
// de la luminance des couleurs claires (L' = L·x / (1 + y·L), en linéaire), z saturation rendue aux pastels ;
// (1, 0, 1) = albédo peint tel quel
uniform vec3 uAlbedoReel;
vec3 albedoReel(vec3 a) {
  float L = max(dot(a, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  float Lc = L * uAlbedoReel.x / (1.0 + uAlbedoReel.y * L);
  // les palettes pastel (claires et lavées : sol menthe, enduits crème) retrouvent leur couleur ; les
  // couleurs sombres ou déjà franches gardent la leur
  float s = mix(1.0, uAlbedoReel.z, smoothstep(0.2, 0.6, L));
  return max(Lc + (a - L) * (Lc / L) * s, vec3(0.002));
}
// herbe en réaliste (06/12/2026, retour de l'utilisateur : « herbe désaturée, pastel clair ») : un pré vu
// au soleil est d'un vert dense, plus saturé et plus sombre que la palette peinte, tiré vers le jaune-vert
// (moins de bleu) ; c en couleur affichée (avant versLin) ; peint : inchangé. 21/12/2026 : saturation × 1,6 ramenée à
// 1,3 et plus de bleu gardé (84 % de saturation à l'écran, un vert de néon) ; la valeur dense reste. 21/12/2026, références du remake d'Ocarina of
// Time (pré à 61 % de saturation, teinte 76°) : saturation 0,5 (la lumière et l'étalonnage en
// rendent), valeur un peu plus claire
vec3 herbeReel(vec3 c) {
  const vec3 LUM = vec3(0.299, 0.587, 0.114);
  float L = dot(c, LUM);
  vec3 r = max(mix(vec3(L), c, 0.5), vec3(0.0)) * vec3(1.0, 0.97, 1.0);
  // valeur visée : celle d'un pré (0,54 affiché pour une palette à 0,6), l'écart des plaques gardé en
  // racine ; une palette pâle (sol menthe à 0,82) descend, une herbe déjà sombre ne remonte pas
  float Lr = max(dot(r, LUM), 1e-3);
  r *= min(1.0, 0.54 * sqrt(L / 0.6) / Lr);
  return mix(c, r, uStyle);
}
float gLineaire = 0.0;
// part de la lumière du pixel venue du ciel et du sol (0 à 1, posée par eclaire) : rangée dans l'alpha du tampon
// couleur (1 - part) pour que l'occlusion ambiante d'écran (contact.js) n'assombrisse que cette lumière-là
float gAmbiant = 0.0;
// hauteur du point au-dessus du sol du joueur (m), posée par les matériaux avant l'éclairage ; sert au rebond
float gHaut = 0.0;
// part de l'éclat des bords (eclaire) : 1 de près, réduite au loin par le matériau commun
float gEclat = 1.0;
// sRGB (affichage) → linéaire
vec3 versLin(vec3 c) {
  c = max(c, vec3(0.0));
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
vec3 versHDR(vec3 c) { return versLin(c) * uHdrCiel; }
// couleur finale d'un shader : passée en HDR en réaliste si elle est encore peinte
vec3 sortieStyle(vec3 c) { return uStyle > 0.5 && gLineaire < 0.5 ? versHDR(c) : c; }
#endif
`;

export const MRT_OUT = /* glsl */ `
${STYLE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
void writeGBuffer(vec3 color, vec3 worldNormal, float id, float outlineStyle) {
  outColor = vec4(sortieStyle(color), 1.0 - gAmbiant);
  vec3 vn = normalize((viewMatrix * vec4(worldNormal, 0.0)).xyz);
  outNormal = vec4(vn.xy * 0.5 + 0.5, id, outlineStyle);
}
`;

export const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}
`;

// Peinture du sol (à inclure après NOISE) : variation de pigment, comme une couche de gouache
// irrégulière, et touches peintes sur l'herbe. wA : position absolue.
export const PAINT = /* glsl */ `
float pigmentVar(vec3 wA) {
  return vnoise(wA.xz * 0.45 + wA.y * 0.6) * 0.65 + vnoise(wA.xz * 1.7 - wA.y) * 0.35;
}
vec3 grassTouches(vec3 albedo, vec3 wA, float grassMask) {
  float patchN = vnoise(wA.xz * 0.12) * 0.7 + vnoise(wA.xz * 0.37) * 0.3;
  albedo = mix(albedo, albedo * vec3(0.9, 1.04, 0.92), grassMask * smoothstep(0.45, 0.7, patchN));
  albedo = mix(albedo, albedo * vec3(1.06, 1.05, 0.9), grassMask * smoothstep(0.5, 0.3, patchN) * 0.8);
  return albedo;
}
`;

// Herbe en tapis, variation de la grande échelle à la petite (à inclure après NOISE ; uTime,
// uWindDir et uWindStrength déclarés par WIND ou à part) : plaques de 15 à 40 m (teinte ± 6°,
// valeur ± 8 %), ondes de vent en rafales qui filent dans le sens du vent, touches de
// pinceau en aplats et voile pastel. Les brins et le sol (terrain) lisent les mêmes : le lointain
// raccorde au tapis. p : position absolue (xz).
export const HERBE = /* glsl */ `
${STYLE}
vec3 hueRot(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}
// plaques : teinte (x) et valeur (y) de -1 à 1, pointes jaunies (z) de 0 à 1
// Grande échelle (70 à 150 m) en plus : des étendues plus dorées et plus claires (M bas : teinte vers
// le jaune, pointes jaunies) et d'autres plus fraîches et plus profondes (M haut) ; jamais des taches
vec3 herbePlaque(vec2 p) {
  float h = vnoise(p / 31.0 + 3.7) * 0.7 + vnoise(p / 17.0 - 5.1) * 0.3;
  float v = vnoise(p / 23.0 - 9.3) * 0.7 + vnoise(p / 14.0 + 2.9) * 0.3;
  float M = vnoise(p / 150.0 + 21.7) * 0.7 + vnoise(p / 73.0 - 8.1) * 0.3;
  float m = smoothstep(0.2, 0.8, M) * 2.0 - 1.0;
  float z = max(smoothstep(0.45, 0.8, vnoise(p / 19.0 + 11.3)), smoothstep(-0.2, -0.9, m) * 0.6);
  return vec3((h * 2.0 - 1.0) * 0.8 + m * 0.7, (v * 2.0 - 1.0) * 0.85 - m * 0.45, z);
}
// teinte (± 6 à 10°), valeur (± 8 %) et saturation un peu retenue (pas de vert fluo)
vec3 herbeVarie(vec3 c, vec3 pl) {
  // réaliste : écarts plus francs, un pré n'est pas d'un seul vert
  // (23/12/2026, demande de l'utilisateur) réaliste : vert plus frais, et les étendues dorées restent des verts tendres
  // (elles viraient au jaune moutarde une fois la brume levée)
  float teinte = pl.x * (pl.x < 0.0 ? mix(1.0, 0.35, uStyle) : 1.0);
  vec3 r = hueRot(c * mix(vec3(1.0), vec3(0.96, 1.04, 0.92), uStyle), teinte * mix(0.105, 0.12, uStyle)) * (1.0 + mix(0.08, 0.15, uStyle) * pl.y);
  return mix(vec3(dot(r, vec3(0.299, 0.587, 0.114))), r, mix(0.9, 0.96, uStyle));
}
// sol nu (0 à 1) : passé 20° de pente, la terre se découvre par plaques irrégulières (bruit de 3 et
// 9 m), entière vers 39° ; les brins s'y effacent (materiau.js) et le terrain y prend la terre
float solNu(vec2 p, float ny) {
  // (22/12/2026, cadence) le second bruit ne fait que monter m : sol plat, le résultat est déjà nul
  float m = vnoise(p / 9.0 + 1.7) * 0.6;
  if (ny + (m - 0.5) * 0.14 >= 0.94) return 0.0;
  m += vnoise(p / 3.1 - 4.2) * 0.4;
  float pente = smoothstep(0.94, 0.78, ny + (m - 0.5) * 0.14);
  return pente * smoothstep(0.62, 0.38, m - pente * 0.3);
}
// herbe rase (0 à 1) : plaques de 10 à 40 m où le pré est usé (brins courts et secs, terre claire qui se découvre) ;
// même calcul pour les brins, les touffes lointaines et le sol (14 % des prés)
// Masses d'herbe vues de loin (au-delà des brins) : x, touffes de 3 m ; y, houles de 9 m ; z, plages de paille de 40 m.
// Les mêmes pour le sol (materials.js) et pour les touffes lointaines (herbe/herbeLoin.js)
vec3 herbeMasses(vec2 p) {
  return vec3(vnoise(p / 3.1 + 6.1), vnoise(p / 9.3 - 2.7), vnoise(p / 41.0 + 13.9));
}
vec3 herbeMassesTeinte(vec3 c, vec3 m) {
  float h = m.x * 0.42 + m.y * 0.58;
  c *= mix(vec3(0.76, 0.86, 0.78), vec3(1.14, 1.2, 1.05), smoothstep(0.24, 0.76, h));
  return mix(c, c * vec3(1.13, 1.07, 0.82), smoothstep(0.52, 0.82, m.z * 0.8 + h * 0.2) * 0.45);
}
float herbeRase(vec2 p) {
  // (22/12/2026, cadence) arrêt dès que les bruits restants ne peuvent plus atteindre le seuil
  float n = vnoise(p / 37.0 + 13.9) * 0.55;
  if (n + 0.45 <= 0.6) return 0.0;
  n += vnoise(p / 11.0 - 3.3) * 0.3;
  if (n + 0.15 <= 0.6) return 0.0;
  n += vnoise(p / 2.9 + 7.7) * 0.15;
  return smoothstep(0.6, 0.72, n);
}
// touffes (0 à 1) : bosses d'herbe d'un mètre, sur une houle de 9 m ; ne change que la hauteur des brins, jamais leur
// place (le tapis reste uniforme)
float herbeTouffe(vec2 p) {
  return smoothstep(0.22, 0.78, vnoise(p / 0.95 - 1.1) * 0.62 + vnoise(p / 9.0 + 5.3) * 0.38);
}
// nappes de fleurs blanches (0 à 1) au point absolu p : champs de 30 à 200 m au bord découpé, sur un pré sur cinq environ (seuil) (miroir JavaScript :
// nappe, render/herbe/fleurs.js) ; uFleurs : 1, ou 0 si la passe est coupée
uniform float uFleurs;
// tapis de brins autour du joueur : centre x, z (scène), portée (m), 1 s'il est dessiné
uniform vec4 uTapis;
// fleurs des prés (render/herbe/especes.js, même calcul que densite) : densité d'une espèce, sans l'abondance du pré
float especeNappe(vec2 p, float L, float seuil, float d, float semis) {
  float a = vnoise(p / L + vec2(d, -d)) * 0.72 + vnoise(p * (3.3 / L) + vec2(-d, d)) * 0.28;
  return smoothstep(seuil, seuil + 0.14, a) + semis;
}
// prés fleuris et communautés : même calcul que abondance et communaute (render/herbe/especes.js)
// massifs (0 à 1) : dans une nappe, les fleurs se serrent par taches de 3 à 7 m et laissent l'herbe nue entre elles
// (même calcul que massif, render/herbe/especes.js)
float fleursMassif(vec2 p) {
  return smoothstep(0.44, 0.6, vnoise(p / 7.3 + vec2(2.9, -6.3)) * 0.7 + vnoise(p / 3.1 + vec2(-8.7, 1.9)) * 0.3);
}
float presFleuris(vec2 p) { return smoothstep(0.53, 0.68, vnoise(p / 210.0 + vec2(5.5, -9.1))); }
vec3 communautes(vec2 p) {
  float c = vnoise(p / 340.0 + vec2(17.2, -4.4));
  float a = 1.0 - smoothstep(0.37, 0.42, c);
  float f = smoothstep(0.58, 0.63, c);
  return vec3(a, max(0.0, 1.0 - a - f), f);
}
// au loin, le pré prend la couleur des fleurs des prés (k : 0 à 1, part du relais) ; mêmes nappes que les plantes
vec3 fleursPres(vec3 alb, vec2 p, float k) {
  k *= presFleuris(p);
  if (k < 0.01) return alb;
  // mêmes massifs que les plantes : des taches de fleurs et du vert entre elles, plus une grande tache brique
  k *= mix(0.12, 1.2, fleursMassif(p));
  vec3 w = communautes(p);
  alb = mix(alb, vec3(0.93, 0.78, 0.13), clamp(especeNappe(p, 50.0, 0.52, 33.3, 0.04), 0.0, 1.0) * w.z * 0.8 * 0.24 * k);
  alb = mix(alb, vec3(0.95, 0.94, 0.88), clamp(especeNappe(p, 58.0, 0.5, 12.9, 0.03), 0.0, 1.0) * w.z * 0.28 * k);
  alb = mix(alb, vec3(0.27, 0.40, 0.86), clamp(especeNappe(p, 30.0, 0.56, -7.7, 0.04), 0.0, 1.0) * w.x * 0.6 * 0.22 * k);
  alb = mix(alb, vec3(0.86, 0.16, 0.10), clamp(especeNappe(p, 44.0, 0.52, 3.1, 0.03), 0.0, 1.0) * w.x * 0.28 * k);
  alb = mix(alb, vec3(0.44, 0.31, 0.80), clamp(especeNappe(p, 26.0, 0.54, -21.4, 0.02), 0.0, 1.0) * w.y * 0.32 * k);
  return alb;
}
float fleursNappe(vec2 p) {
  float a = vnoise(p / 105.0 + 31.3) * 0.72 + vnoise(p / 31.0 - 12.7) * 0.2;
  if (a < 0.55) return 0.0;
  return smoothstep(0.63, 0.67, a + vnoise(p / 4.3 + 6.1) * 0.08);
}
// champs de boutons d'or (0 à 1) : même calcul que nappeJaune (render/herbe/nappes.js), sans l'exclusion des nappes blanches
float fleursJaunes(vec2 p) {
  float a = vnoise(p / 118.0 - 17.9) * 0.6 + vnoise(p / 29.0 + 8.3) * 0.26;
  if (a < 0.4) return 0.0;
  return smoothstep(0.545, 0.635, a + vnoise(p / 5.3 - 2.2) * 0.14);
}
// onde de vent (0 à 1) : rafales en plaques (environ 26 × 13 m, allongées en travers du vent) qui
// filent à 5 m/s ; dans chaque rafale, des vagues serrées de 4 m qui la traversent à 7 m/s. Entre
// les rafales, un souffle faible (0,15). Plus de bandes régulières sur tout le pré.
float herbeOnde(vec2 p) {
  vec2 d = normalize(uWindDir + vec2(0.0001));
  vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x)));
  vec2 g = vec2((q.x - uTime * 5.0) / 13.0, q.y / 26.0);
  float gust = smoothstep(0.42, 0.82, vnoise(g) * 0.7 + vnoise(g * 2.3 + 7.1) * 0.3);
  float ph = (q.x - uTime * 7.0) / 4.0 + vnoise(vec2(q.y / 9.0, q.x / 17.0)) * 1.2;
  float ripple = 0.55 + 0.45 * sin(ph * 6.2831853);
  return (0.15 + 0.85 * gust) * ripple * uWindStrength;
}
// touches de pinceau : traits allongés dans le sens du vent (environ 3,5 × 0,7 m), en aplats de
// gouache (valeur par paliers de 4,5 %, de −9 à +9 %) ; facteur à multiplier à la couleur
float herbePinceau(vec2 p) {
  vec2 d = normalize(uWindDir + vec2(0.0001));
  vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x)));
  float a = vnoise(vec2(q.x / 3.6, q.y / 0.7)) * 0.65 + vnoise(vec2(q.x / 2.2 + 13.1, q.y / 0.45 - 7.7)) * 0.35;
  return 1.0 + 0.09 * floor((a * 2.0 - 1.0) * 2.0 + 0.5) * 0.5;
}
// voile pastel : un lavis de gouache crème par-dessus la couleur (k : 0 à 1) ; style peint seulement : en
// réaliste, il blanchissait le sol et l'herbe (audit du 06/12/2026 : médiane de l'image à 0,77)
vec3 herbePastel(vec3 c, float k) {
  return mix(c, vec3(0.97, 0.95, 0.86), k * (1.0 - uStyle));
}
`;

// Familles de couleur des feuillus des îles (à inclure après NOISE ; version forêt et version proche lisent
// la même fonction, donc un arbre garde sa couleur en changeant de version). pos : origine absolue de
// l'arbre (xz), nC : normale de la couronne. Une famille par arbre, pas une couleur par touffe :
//   - part chaude w : surtout la zone (bosquets de 50 à 110 m qui roussissent ensemble), un peu l'arbre ;
//   - famille : or, ambre ou rouille (angle de teinte de 32 à 72° depuis le vert) ;
//   - les arbres restés verts ont des accents d'un côté de la couronne (secteurs de la normale), dans les
//     zones déjà chaudes seulement.
// Seules les couleurs vertes tournent (érable, cerisier gardent la leur). uAutomne : saison (Game).
export const FAMILLE = /* glsl */ `
uniform float uAutomne;
vec3 rotTeinte(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}
vec3 familleArbre(vec3 c, vec2 pos, vec3 nC) {
  float t = hash12(floor(pos * 2.0) + 0.37);
  float t2 = fract(t * 17.31 + 0.13);
  float zone = vnoise(pos / 110.0 + 5.3) * 0.7 + vnoise(pos / 47.0 - 1.9) * 0.3;
  float w = clamp((zone - 0.42) * 2.4 + (t - 0.5) * 0.8, 0.0, 1.0);
  vec3 sd = floor(nC * 1.6 + 0.5);
  float acc = step(0.6, hash12(sd.xz * 3.1 + sd.y * 7.7 + floor(pos * 2.0) * 0.13));
  float verte = smoothstep(0.0, 0.08, c.g - max(c.r, c.b));
  float k = max(w, acc * 0.6 * smoothstep(0.35, 0.6, zone)) * uAutomne * verte;
  vec3 r = rotTeinte(c, -mix(0.55, 1.25, t2) * k);
  float l = dot(r, vec3(0.299, 0.587, 0.114));
  // l'or plus clair, réchauffé et un peu plus saturé (un vert tourné vers le jaune vire au kaki sinon) ;
  // la rouille plus sourde et plus sombre (ni orange fluo ni rouge vif)
  r = mix(vec3(l), r, 1.0 + k * mix(0.06, -0.14, t2)) * (1.0 + k * mix(0.03, -0.1, t2));
  r *= mix(vec3(1.0), vec3(1.06, 1.0, 0.88), k * (1.0 - 0.5 * t2));
  return r;
}
`;

// Monde courbé « en rouleau » : l'horizon plonge selon la distance le long de la caméra.
export const CURVE = /* glsl */ `
uniform vec3 uWorldOffset;
uniform vec3 uCurveOrigin;
uniform vec2 uCurveDir;
uniform float uCurvature;
uniform float uCurveSide;
vec4 applyCurve(vec4 wp) {
  vec2 d = wp.xz - uCurveOrigin.xz;
  float along = max(dot(d, uCurveDir), 0.0);
  float side = dot(d, vec2(-uCurveDir.y, uCurveDir.x));
  wp.y -= uCurvature * (along * along + uCurveSide * side * side);
  return wp;
}
`;

export const WIND = /* glsl */ `
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
// Balancement + rafales qui traversent l'île dans la direction du vent.
vec3 windOffset(vec3 wp, float amount, float phase) {
  wp += uWorldOffset;
  phase += uWorldOffset.x * 0.37 + uWorldOffset.z * 0.21;
  float gust = 0.6 + 0.4 * sin(dot(wp.xz, uWindDir) * 0.15 - uTime * 0.9);
  float sway = sin(uTime * 1.7 + phase + wp.x * 0.3 + wp.z * 0.2) * 0.6
             + sin(uTime * 2.9 + phase * 1.7) * 0.25;
  vec2 dir = normalize(uWindDir + vec2(0.0001));
  return vec3(dir.x, 0.0, dir.y) * (sway * 0.5 + gust) * amount * uWindStrength;
}
`;

export const SHADOW = /* glsl */ `
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
uniform vec2 uShadowTexel;
// seconde carte, large (± 170 m autour du joueur), moins fine : les arbres au-delà de la première
uniform highp sampler2DShadow uShadowMap2;
uniform mat4 uShadowMatrix2;
uniform vec2 uShadowTexel2;
// ombres des nuages (world/env/ombresNuages.js) : bruit de 230, 88 et 31 m, lu là où le rayon du soleil perce la couche
uniform vec4 uNuageSol;
uniform vec2 uNuagePente;
float nuHasard(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float nuBruit(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(nuHasard(i), nuHasard(i + vec2(1.0, 0.0)), f.x), mix(nuHasard(i + vec2(0.0, 1.0)), nuHasard(i + 1.0), f.x), f.y);
}
// lumière du soleil qui passe entre les nuages (1 : plein soleil)
float ombreNuage(vec3 wp) {
  if (uNuageSol.w <= 0.0) return 1.0;
  vec2 p = wp.xz + uNuageSol.xy - uNuagePente * wp.y;
  float n = nuBruit(p / 230.0 + 3.7) * 0.64 + nuBruit(p / 88.0 - 9.1) * 0.26 + nuBruit(p / 31.0 + 5.3) * 0.1;
  return 1.0 - uNuageSol.w * smoothstep(uNuageSol.z, uNuageSol.z + 0.12, n);
}
float shadowLarge(vec3 wp, vec3 N) {
  vec4 sc = uShadowMatrix2 * vec4(wp + N * 0.15, 1.0);
  vec3 c = sc.xyz / sc.w;
  float e = max(abs(c.x - 0.5), abs(c.y - 0.5));
  if (e > 0.5 || c.z > 1.0) return 1.0;
  float z = c.z - 0.0007;
  vec2 o = uShadowTexel2 * 0.8;
  float s = texture(uShadowMap2, vec3(c.xy + vec2(-o.x, -o.y), z));
  s += texture(uShadowMap2, vec3(c.xy + vec2(o.x, -o.y), z));
  s += texture(uShadowMap2, vec3(c.xy + vec2(-o.x, o.y), z));
  s += texture(uShadowMap2, vec3(c.xy + vec2(o.x, o.y), z));
  // s'efface vers le bord de la carte : pas de limite nette au loin
  return mix(1.0, s * 0.25, smoothstep(0.5, 0.4, e));
}
float ombrePortee(vec3 wp, vec3 N) {
  vec4 sc = uShadowMatrix * vec4(wp + N * 0.05, 1.0);
  vec3 c = sc.xyz / sc.w;
  float e = max(abs(c.x - 0.5), abs(c.y - 0.5));
  if (e > 0.5 || c.z > 1.0) return shadowLarge(wp, N);
  float z = c.z - 0.0012;
  // 4 lectures avec comparaison matérielle = ombre douce
  vec2 o = uShadowTexel * 1.25;
  float s = texture(uShadowMap, vec3(c.xy + vec2(-o.x, -o.y), z));
  s += texture(uShadowMap, vec3(c.xy + vec2(o.x, -o.y), z));
  s += texture(uShadowMap, vec3(c.xy + vec2(-o.x, o.y), z));
  s += texture(uShadowMap, vec3(c.xy + vec2(o.x, o.y), z));
  s *= 0.25;
  // passage en fondu vers la carte large sur le dernier dixième de la carte fine
  float f = smoothstep(0.42, 0.5, e);
  return f > 0.0 ? mix(s, shadowLarge(wp, N), f) : s;
}
float sampleShadow(vec3 wp, vec3 N) {
  if (uShadowOn < 0.5) return 1.0;
  return ombrePortee(wp, N) * ombreNuage(wp);
}
`;

// Éclairage toon : rampe douce à 4 paliers, ombres teintées, rim light chaude,
// lanternes ponctuelles la nuit et brouillard atmosphérique.
export const TOON = /* glsl */ `
${STYLE}
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform vec3 uGroundAmbient;
uniform vec3 uShadowTint;
// part (0 à 1) de l'ombre ramenée vers un gris chaud de même luminance : pelages clairs sans
// reflet violet (faune) ; 0 pour tous les autres matériaux
uniform float uWarmShadow;
uniform vec3 uRimColor;
uniform vec3 uFogColor;
uniform vec2 uFogRange;
uniform vec3 uBands;
uniform float uNight;
uniform float uSnow;
uniform float uNeigeTombee;
uniform vec3 uLanternPos[10];
uniform vec3 uLanternColor;
// lot « lumière » (0 à 1, 0 = rendu d'origine ; Pipeline.settings et QUALITY) : relief (paliers
// plus nets, ombre plus profonde, terminateur chaud), rebond (lumière renvoyée par le sol, teinte du
// biome uBounceColor), rim (contre-jour plus franc), brume (de hauteur et perspective aérienne)
uniform float uRelief;
uniform float uBounce;
uniform vec3 uBounceColor;
uniform vec3 uSolHerbe;
uniform float uRimBoost;
uniform float uAerial;
// brume posée au sol : décalage du motif (x, z : origine du monde et dérive au vent), force (z)
uniform vec3 uNappe;
uniform vec3 uSkyHorizon;
// éclairs rouges de la tornade : éclat et position (scène)
uniform float uEclair;
uniform vec3 uEclairPos;
uniform vec4 uCoup;
uniform vec3 uCoupCol;
// réaliste (STYLE) : ciel au zénith (reflets), intensités du soleil, du ciel et des lueurs, rugosité par
// défaut ; un matériau peut fixer matRough (0 à 1), matMetal et matSpec (part du reflet) avant l'éclairage
uniform vec3 uSkyTop;
uniform float uSunI;
uniform float uSkyI;
uniform float uSolI;
uniform float uSolRef;
uniform float uEmisI;
uniform float uRough;
float matRough = -1.0;
// roche au soleil : part de lumière en plus sur les faces éclairées (21/12/2026 : les montagnes restaient grises)
float matEclat = 0.0;
float matMetal = 0.0;
float matSpec = 1.0;
float matNeige = 1.0; // part de la neige de saison reçue (0 : le joueur, vivant, n'en porte pas)
// part d'herbe (1 : brins, touffes ; sol : masque herbeux). L'herbe ne blanchit que sous la neige réellement
// tombée : le voile blanc de l'hiver, posé sur du vert, donnait un pré menthe (08/12/2026)
float matHerbe = 0.0;
float matTerre = 0.0; // sentier de terre battue (terre.js) : comme l'herbe, blanchi seulement quand il neige
float neigeSol(vec3 N) { return mix(uSnow, uNeigeTombee, min(matHerbe + matTerre, 1.0)) * matNeige * smoothstep(0.55, 0.85, N.y); }

// ---- ÉCLAIRAGE RÉALISTE (étape 1 du rendu réaliste, 28/11/2026) ----
// Albédo peint passé en linéaire ; soleil : diffus de Lambert et reflet GGX (Fresnel de Schlick, visibilité
// de Smith-Schlick) ; lumière du ciel en hémisphère (ciel au-dessus, sol et rebond du biome en dessous) ;
// reflet du ciel par le vecteur réfléchi, flou avec la rugosité, pondéré par l'approximation analytique de
// l'intégrale de l'environnement (Karis, mobile). Conventions : π compté dans les intensités (un blanc
// diffus face au soleil vaut uSunI × couleur du soleil). Sous l'ombre portée, le ciel se voit un peu moins
// (approximation en attendant l'occlusion ambiante d'écran de l'étape 2).
const float PI_R = 3.14159265;
vec3 envBRDFApprox(vec3 F0, float r, float NoV) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
  const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 rr = r * c0 + c1;
  float a004 = min(rr.x * rr.x, exp2(-9.28 * NoV)) * rr.x + rr.y;
  vec2 AB = vec2(-1.04, 1.04) * a004 + rr.zw;
  return F0 * AB.x + AB.y;
}
// ciel vu dans une direction (reflets) : dégradé horizon → zénith du ciel peint, sol sous l'horizon ; à
// l'intensité de la lumière du ciel (uSkyI), pas à celle du ciel affiché (uHdrCiel) : sinon le reflet du
// ciel, sur toutes les matières, pèse plus que leur lumière diffuse et voile l'image de blanc
vec3 cielDir(vec3 d) {
  vec3 c = mix(versLin(uSkyHorizon), versLin(uSkyTop), smoothstep(0.0, 0.6, d.y));
  return mix(versLin(uGroundAmbient) * 0.25, c, smoothstep(-0.12, 0.04, d.y)) * uSkyI * 1.3;
}
// lumière ajoutée hors du soleil (lanternes, éclairs, lueurs) : telle quelle en peint, linéaire en réaliste
vec3 lumiereStyle(vec3 c) { return gLineaire > 0.5 ? versLin(c) * uEmisI : c; }
vec3 eclaire(vec3 albedoAff, vec3 N, vec3 V, float shadow) {
  gLineaire = 1.0;
  vec3 a = versLin(albedoAff);
  // les palettes peintes (pastel, 70 à 85 % de réflexion) sont trop claires pour une lumière physique : un
  // mur, un sol ou une herbe réels renvoient 10 à 40 % ; on comprime les clairs, les sombres restent
  a = albedoReel(a);
  a = mix(a, vec3(0.86, 0.88, 0.92), neigeSol(N));
  float rough = clamp(matRough >= 0.0 ? matRough : uRough, 0.05, 1.0);
  vec3 F0 = mix(vec3(0.04), a, matMetal);
  vec3 dif = a * (1.0 - matMetal);
  float NoV = clamp(dot(N, V), 1e-3, 1.0);
  vec3 L = uSunDir;
  float NoL = clamp(dot(N, L), 0.0, 1.0);
  vec3 H = normalize(L + V);
  float NoH = clamp(dot(N, H), 0.0, 1.0);
  float VoH = clamp(dot(V, H), 0.0, 1.0);
  float al = rough * rough;
  float a2 = al * al;
  float dd = NoH * NoH * (a2 - 1.0) + 1.0;
  float D = a2 / (PI_R * dd * dd);
  float k = (rough + 1.0) * (rough + 1.0) * 0.125;
  float Vis = 0.25 / ((NoL * (1.0 - k) + k) * (NoV * (1.0 - k) + k));
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - VoH, 5.0);
  vec3 soleil = versLin(uSunColor) * uSunI;
  vec3 col = (dif * (1.0 - F) * (1.0 + matEclat * vec3(1.25, 1.0, 0.68)) + PI_R * D * Vis * F * matSpec) * soleil * NoL * shadow;
  // ciel et sol ; sous un couvert (ombre portée sur une face tournée vers l'astre), moins de ciel
  // lumière du ciel selon l'azimut (06/12/2026) : plus vive et chaude du côté de l'astre, bleue à l'opposé ;
  // une façade à l'ombre n'a plus la même teinte que sa voisine
  float azimut = dot(N.xz, uSunDir.xz) / max(length(uSunDir.xz), 0.2);
  float jourR = 1.0 - uNight;
  vec3 ciel = versLin(uSkyAmbient);
  // bleu du zénith à demi désaturé : à pleine teinte, un enduit crème à l'ombre virait au vert
  vec3 zenith = versLin(uSkyTop);
  zenith = mix(vec3(dot(zenith, vec3(0.2126, 0.7152, 0.0722))), zenith, 0.55) * 2.0;
  ciel = mix(ciel, zenith, clamp(0.15 - 0.25 * azimut, 0.0, 0.4) * jourR);
  ciel *= uSkyI * (1.0 + 0.25 * azimut * jourR);
  // sol éclairé : sa propre intensité (uSolI, 06/12/2026) ; une place claire au soleil renvoie sur les façades à
  // l'ombre bien plus de lumière que le seul ciel, et une lumière chaude
  vec3 sol = (versLin(uGroundAmbient) * 0.3 + versLin(uBounceColor) * 0.25 * uBounce) * uSolI;
  // le sol éclaire surtout le bas des murs, un peu moins les étages
  sol *= mix(1.0, 0.7 + 0.5 * exp(-max(gHaut, 0.0) / 6.0), jourR);
  vec3 irr = mix(sol, ciel, N.y * 0.5 + 0.5);
  float vis = mix(0.8, 1.0, max(shadow, 1.0 - smoothstep(0.0, 0.25, NoL)));
  vec3 amb = dif * irr * vis;
  vec3 Rv = reflect(-V, N);
  vec3 envC = cielDir(Rv);
  // métal (06/12/2026) : un métal poli reflète le ciel tel qu'il s'affiche (versHDR, un miroir ne l'assombrit
  // pas) et, sous l'horizon, le sol au soleil ; les autres matières gardent cielDir (4 % de reflet : à pleine
  // force, le ciel voilerait tout de blanc)
  vec3 cielM = mix(versHDR(uSkyHorizon), versHDR(uSkyTop), smoothstep(0.0, 0.7, Rv.y));
  vec3 solM = versLin(uBounceColor) * (versLin(uSunColor) * uSunI * 0.35 + versLin(uSkyAmbient) * uSkyI);
  #ifdef CARTES_PBR
  // lame de l'épée : à pleine teinte, sa moitié tournée vers le sol devient du vert exact de l'herbe et s'y fond
  solM = mix(vec3(dot(solM, vec3(0.2126, 0.7152, 0.0722))), solM, 0.25) * 0.8;
  #endif
  vec3 envM = mix(solM, cielM, smoothstep(-0.15, 0.05, Rv.y));
  envC = mix(envC, envM, matMetal * (1.0 - rough));
  vec3 env = mix(envC, irr, rough * rough);
  amb += env * envBRDFApprox(F0, rough, NoV) * vis * matSpec;
  col += amb;
  const vec3 LR = vec3(0.2126, 0.7152, 0.0722);
  #ifndef CHARACTER
  // éclat des bords (21/12/2026, demande de l'utilisateur : « il manque des saturations de lumière ») : vue rasante et
  // soleil en face, les crêtes, les bords de roche et les feuillages s'allument ; assez vif pour nourrir le halo
  float ras = 1.0 - NoV;
  float versSoleil = max(dot(-V, L), 0.0);
  col += soleil * mix(a, vec3(dot(a, LR)), 0.3) * ras * ras * ras * (0.25 + 2.4 * versSoleil * versSoleil) * gEclat
    * smoothstep(-0.15, 0.35, dot(N, L)) * shadow * jourR * (1.0 - 0.6 * matHerbe);
  #endif
  gAmbiant = clamp(dot(amb, LR) / max(dot(col, LR), 1e-5), 0.0, 1.0);
  return col;
}

float toonRamp(float x) {
  // relief : transitions resserrées, paliers plus nets
  float k = mix(1.0, 0.55, uRelief);
  float b = 0.0;
  b += smoothstep(uBands.x - 0.035 * k, uBands.x + 0.035 * k, x) * 0.36;
  b += smoothstep(uBands.y - 0.04 * k, uBands.y + 0.04 * k, x) * 0.34;
  b += smoothstep(uBands.z - 0.05 * k, uBands.z + 0.05 * k, x) * 0.30;
  return b;
}

vec3 toonShade(vec3 albedo, vec3 N, vec3 V, float shadow, float rimAmount) {
  // rendu réaliste : lumière physique (eclaire), sans paliers ni teintes peintes
  if (uStyle > 0.5) return eclaire(albedo, N, V, shadow);
  // neige : les faces tournées vers le ciel blanchissent
  albedo = mix(albedo, vec3(0.96, 0.97, 1.0), neigeSol(N));
  float ndl = dot(N, uSunDir);
  float x = ndl * 0.5 + 0.5;
  x *= mix(0.42, 1.0, shadow);
  // relief : l'ombre portée tombe franchement dans le premier palier
  x *= mix(1.0, mix(0.75, 1.0, shadow), uRelief);
  float r = toonRamp(x);
  float day = 1.0 - uNight;
  // ombre : teinte froide (violet/bleu), lumière : teinte chaude du soleil
  vec3 warm = vec3(dot(uShadowTint, vec3(0.333))) * vec3(1.06, 0.98, 0.92);
  vec3 shadowCol = albedo * mix(uShadowTint, warm, uWarmShadow);
  // relief : ombre plus profonde et plus saturée vers sa teinte, jamais grise (pelages exceptés)
  vec3 deep = albedo * uShadowTint * uShadowTint * 1.3;
  shadowCol = mix(shadowCol, deep, 0.6 * uRelief * (1.0 - uWarmShadow));
  vec3 litCol = albedo * uSunColor * mix(0.94, 1.0, uRelief);
  vec3 col = mix(shadowCol, litCol, r);
  // terminateur : bande chaude et saturée côté lumière, à la limite ombre / lumière
  float term = smoothstep(uBands.x - 0.01, uBands.x + 0.025, x) * smoothstep(uBands.x + 0.17, uBands.x + 0.05, x);
  vec3 hot = albedo * uSunColor * mix(vec3(1.0), uRimColor, 0.7);
  float lh = dot(hot, vec3(0.299, 0.587, 0.114));
  hot = mix(vec3(lh), hot, 1.7) * vec3(1.06, 0.97, 0.9);
  col = mix(col, max(hot, vec3(0.0)), term * 0.42 * uRelief * day);
  // ambiance hémisphérique légère
  vec3 amb = mix(uGroundAmbient, uSkyAmbient, N.y * 0.5 + 0.5);
  col += albedo * amb * 0.1 * (1.0 - 0.6 * uBounce);
  // rebond : le sol renvoie sa couleur (biome) côté ombre, surtout sur les faces tournées vers lui ;
  // le ciel débouche un peu les faces du dessus restées à l'ombre
  float toGround = 0.35 + 0.65 * clamp(0.5 - 0.5 * N.y, 0.0, 1.0);
  vec3 bounce = uBounceColor * toGround * 0.14 + uSkyAmbient * clamp(N.y, 0.0, 1.0) * 0.03;
  col += albedo * bounce * (1.0 - r) * uBounce * mix(1.0, 0.3, uNight);
  // lumière du ciel dans l'ombre (le jour) : la voûte bleue débouche les ombres, surtout les faces
  // tournées vers le haut ; puis plancher : une ombre garde au moins 44 % de la valeur de la même
  // surface au soleil (froide, lisible, jamais noire). Réglé par « rebond » (uBounce)
  vec3 ciel = uSkyAmbient * (0.5 + 0.5 * clamp(N.y, 0.0, 1.0));
  col += albedo * ciel * (1.0 - r) * 0.14 * day * uBounce;
  const vec3 LW = vec3(0.299, 0.587, 0.114);
  float lPlancher = dot(litCol, LW) * 0.44 * day * uBounce;
  float lCol = dot(col, LW);
  col *= clamp(lPlancher / max(lCol, 1e-4), 1.0, 1.8);
  // rim light chaude, plus forte en contre-jour ; rim : plus nette et franche dos au soleil
  float fres = 1.0 - max(dot(N, V), 0.0);
  float back = smoothstep(-0.4, 0.7, dot(-V, uSunDir));
  float rim = mix(smoothstep(0.55, 0.88, fres) * (0.3 + 0.7 * back),
                  smoothstep(0.62, 0.8, fres) * (0.2 + 1.1 * back * back), uRimBoost);
  col += uRimColor * rim * mix(0.4, 0.5, uRimBoost) * rimAmount * mix(1.0, 0.45, uNight);
  return col;
}

// LUEUR D'UN COUP D'ÉPÉE (gameplay/effetsCoup.js) : petite lumière brève au bout de la lame ou au point touché ;
// ajoutée par eclairRouge, que tous les matériaux appellent déjà
vec3 lueurCoup(vec3 albedo, vec3 wp, vec3 N) {
  if (uCoupCol.x + uCoupCol.y + uCoupCol.z < 0.001) return vec3(0.0);
  vec3 d = uCoup.xyz - wp;
  float dist = length(d);
  float q = dist / uCoup.w;
  float att = max(1.0 - q * q, 0.0);
  att *= att / (1.0 + 6.0 * q * q);
  vec3 l = uCoupCol * att * (0.3 + 0.7 * max(dot(N, d / max(dist, 0.001)), 0.0));
  return gLineaire > 0.5 ? versLin(albedo) * l * uEmisI : albedo * l * 0.6;
}
// ÉCLAIR ROUGE (tornade) : lumière d'un point lointain (uEclairPos), portée d'environ 900 m, surtout sur les
// faces tournées vers lui ; wp : position du fragment (scène)
vec3 eclairRouge(vec3 albedo, vec3 wp, vec3 N) {
  vec3 lueur = lueurCoup(albedo, wp, N);
  if (uEclair < 0.001) return lueur;
  vec3 dE = uEclairPos - wp;
  float dd = length(dE);
  float att = 1.0 / (1.0 + dd * dd / 90000.0) * smoothstep(1400.0, 300.0, dd);
  return lueur + lumiereStyle(albedo * vec3(1.0, 0.16, 0.1) * uEclair * att * (0.35 + 0.9 * max(dot(N, dE / max(dd, 1.0)), 0.0)) * 1.6);
}

vec3 lanternLight(vec3 albedo, vec3 wp, vec3 N) {
  if (uNight < 0.01) return vec3(0.0);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 10; i++) {
    vec3 d = uLanternPos[i] - wp;
    float dist = length(d);
    float att = smoothstep(5.5, 0.4, dist);
    float l = max(dot(N, d / max(dist, 0.001)), 0.0) * 0.7 + 0.3;
    acc += att * l;
  }
  // réaliste : couleur passée en linéaire, portée inchangée
  return lumiereStyle(albedo * uLanternColor) * acc * uNight * 0.9;
}

// wp : position du fragment (repère de la scène ; ORIGIN.y = 0, donc y est l'altitude)
vec3 airLointain(vec3 col, float dist, vec3 wp) {
  float f = smoothstep(uFogRange.x, uFogRange.y, dist);
  // réaliste (couleur déjà linéaire) : brume et horizon à la lumière du ciel en HDR (versHDR), le même gain
  // que le ciel peint : les lointains se fondent dans l'horizon visible
  bool lin = gLineaire > 0.5;
  vec3 horizon = lin ? versHDR(uSkyHorizon) : uSkyHorizon;
  vec3 fogCol = lin ? versHDR(uFogColor) : uFogColor;
  vec3 soleilF = lin ? versLin(uSunColor) : uSunColor;
  vec3 teinteF = lin ? versLin(uShadowTint) : uShadowTint;
  vec3 net = col;
  if (uAerial > 0.0) {
    // perspective aérienne colorée : chaude face au soleil, froide (teinte des ombres) à l'opposé
    vec3 vd = normalize(wp - cameraPosition);
    float sunF = pow(max(dot(vd, uSunDir), 0.0), 3.0) * (1.0 - uNight);
    vec3 fog0 = fogCol;
    vec3 warmF = fog0 * mix(vec3(1.0), soleilF * vec3(1.1, 0.95, 0.8), 0.55);
    vec3 coolF = fog0 * mix(vec3(1.0), teinteF * 1.35, 0.2);
    fogCol = mix(fog0, mix(coolF, warmF, sunF), uAerial);
    // voile dès 40 m, et brume de hauteur : plus dense au ras de l'eau et dans les creux
    // la perspective aérienne (plus bas) porte maintenant la profondeur : le brouillard classique, qui
    // blanchissait les montagnes le matin, ne compte plus que pour moitié
    f *= mix(1.0, 0.5, uAerial);
    float aer = 1.0 - exp(-max(dist - 60.0, 0.0) / 1400.0);
    float hf = exp(-max(wp.y, 0.0) / 30.0);
    float haze = (1.0 - exp(-dist / 1100.0)) * hf * 0.12;
    f = max(f, max(aer * 0.16, haze) * uAerial);
    // PERSPECTIVE AÉRIENNE (23/11) : passé 70 m, le contraste et la saturation baissent et la couleur glisse
    // vers l'horizon du ciel (teinté par la brume chaude ou froide ci-dessus) ; l'air en altitude est plus
    // clair : les sommets gardent leur silhouette. Plans : premier plan net, forêts du milieu voilées,
    // collines puis montagnes de plus en plus dans l'air
    // AIR BLEU (21/12/2026, remake d'Ocarina of Time) : la lumière diffusée par l'air tient du ciel, pas du blanc ;
    // collines à 300 m à 34 % de saturation dans la référence, contre 7 % ici. Moins bleu face au soleil
    vec3 zenith = lin ? versHDR(uSkyTop) : uSkyTop;
    vec3 air = mix(mix(horizon, fogCol, 0.45), zenith, 0.66 * (1.0 - 0.6 * sunF));
    // au loin l'air est un peu plus sombre que le ciel de l'horizon : les silhouettes s'en détachent
    air *= mix(1.0, 0.86, smoothstep(600.0, 2600.0, dist));
    fogCol = mix(fogCol, air, 0.7 * uAerial);
    float altF = exp(-max(wp.y, 0.0) / 150.0);
    // LOINTAIN VIF (23/12/2026, demande de l'utilisateur : « enlever un peu la brume, de la vivacité sur le lointain ») :
    // l'air commence à 90 m et s'épaissit deux fois et demie moins vite (35 m et 520 m avant) ; prés, bois et roches gardent leur
    // couleur, un peu plus franche et plus contrastée que de près, et seul le bout de la vue bleuit
    float pa = (lin ? 1.0 - exp(-max(dist - 90.0, 0.0) / 1350.0) : 1.0 - exp(-max(dist - 70.0, 0.0) / 650.0)) * mix(0.7, 1.0, altF) * uAerial;
    float lA = dot(col, vec3(0.299, 0.587, 0.114));
    if (lin) {
      float vif = smoothstep(120.0, 700.0, dist);
      col = max(mix(vec3(lA), col, 1.0 + 0.06 * vif), vec3(0.0));
      col *= mix(1.0, clamp(0.76 + 0.5 * sqrt(max(lA, 0.0)), 0.8, 1.0), vif); // ombres du lointain plus profondes
    } else col = mix(vec3(lA), col, 1.0 - 0.3 * pa);
    col = mix(col, air, pa * (lin ? 0.72 : mix(0.68, 0.8, smoothstep(400.0, 2200.0, dist))));
    col = mix(col, fogCol, f * 0.92);
    // NAPPE AU SOL : bancs de brume claire couchés dans le pré à partir de 55 m, à la hauteur du sol du joueur et
    // dans les creux plus bas ; les objets en sortent par le haut. Des bancs, pas un voile : motif lent de 60 à 110 m
    float dessus = wp.y - uSolRef;
    float nappe = exp(-max(dessus - 1.0, 0.0) / 9.0) * smoothstep(120.0, 500.0, dist) * mix(0.35, 1.0, smoothstep(-80.0, -12.0, dessus)) * (1.0 - 0.7 * smoothstep(700.0, 2200.0, dist));
    if (nappe * uNappe.z > 0.01) {
      vec2 q = wp.xz + uNappe.xy;
      float banc = 0.5 + 0.27 * sin(q.x / 97.0 + 1.7 * sin(q.y / 61.0)) + 0.23 * sin(q.y / 73.0 + 1.9 * sin(q.x / 113.0));
      col = mix(col, mix(horizon, fogCol, 0.5), nappe * mix(0.1, 1.0, banc) * 0.3 * uNappe.z * uAerial);
    }
    // plafond : un relief lointain garde au moins un quart de sa propre couleur, sauf au bout de la vue où il doit
    // disparaître (montagnes et îles célestes devenaient transparentes)
    return mix(col, net, 0.26 * uAerial * smoothstep(500.0, 1500.0, dist) * (1.0 - smoothstep(0.7, 0.97, dist / uFogRange.y)));
  }
  return mix(col, fogCol, f * 0.92);
}
// voile de l'air ; le château du Sommet et sa montagne (uRepere) n'en gardent que 45 %, bord fondu
uniform vec4 uRepere;
vec3 applyFog(vec3 col, float dist, vec3 wp) {
  vec3 voile = airLointain(col, dist, wp);
  if (uRepere.w <= 0.0) return voile;
  float clair = 1.0 - smoothstep(0.6, 1.0, distance(wp.xz, uRepere.xz) / uRepere.w);
  return mix(voile, col, 0.55 * clair);
}
`;

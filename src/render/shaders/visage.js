// Visage mobile du joueur (muscles, sourcils et bouche : entities/character/visageMobile.js).
//   deplacerPeau  déplacement de la peau en un point du visage au repos (mètres affichés), selon les muscles uMuscle
//   bordsBouche   bords de l'ouverture des lèvres, dans la peau au repos (elle se déplace ensuite avec deplacerPeau)
// Écrites en scalaires : tests/visage.test.js les traduit en JavaScript et les compare à leurs jumelles de visageMobile.js.
// uMuscle : 0 coins écartés (m) ; 1, 2 coin gauche, droit levé (m) ; 3 lèvres avancées (m) ; 4 mâchoire (0 à 1) ; 5 joues
// gonflées ; 6 joues levées ; 7 narines ; 8, 9 sourcil gauche, bout intérieur et extérieur (m) ; 10, 11 le droit ;
// 12 froncement ; 13 rougeur des joues. « Droit » : x > 0.
export const VISAGE_GLSL = /* glsl */ `
uniform float uMuscle[14];
float bosse(float x, float y, float sx, float sy) { return exp(-0.5 * (x * x / (sx * sx) + y * y / (sy * sy))); }
void deplacerPeau(float px, float y, float z, out float ox, out float oy, out float oz) {
  float x = abs(px);
  float cote = clamp(px / 0.012, -1.0, 1.0);
  float d = smoothstep(-0.02, 0.02, px);
  float devant = smoothstep(0.02, 0.06, z);
  float coinD = bosse(px - 0.03, y - 1.11, 0.017, 0.012) * devant;
  float coinG = bosse(px + 0.03, y - 1.11, 0.017, 0.012) * devant;
  float bas = smoothstep(0.0, 1.0, (1.109 - y) / 0.021) * smoothstep(0.0, 1.0, (0.118 - x) / 0.055) * smoothstep(-0.01, 0.06, z);
  float levre = bosse(x, y - 1.1065, 0.02, 0.012) * devant;
  float gonfle = bosse(x - 0.062, y - 1.114, 0.022, 0.017) * devant;
  float joue = bosse(x - 0.076, y - 1.13, 0.024, 0.013) * smoothstep(0.0, 1.0, (1.157 - y) / 0.016) * devant;
  float narine = bosse(x - 0.012, y - 1.141, 0.006, 0.005) * devant;
  float front = bosse(0.0, y - 1.242, 1.0, 0.018) * smoothstep(1.214, 1.246, y) * smoothstep(0.0, 1.0, (0.128 - x) / 0.025) * devant;
  float tempe = clamp((x - 0.0365) / 0.072, 0.0, 1.0);
  float sourcil = mix(mix(uMuscle[8], uMuscle[9], tempe), mix(uMuscle[10], uMuscle[11], tempe), d);
  ox = uMuscle[0] * (coinD - coinG) + cote * (0.005 * uMuscle[5] * gonfle + 0.0015 * uMuscle[6] * joue + 0.0022 * uMuscle[7] * narine);
  oy = uMuscle[1] * coinG + uMuscle[2] * coinD - 0.015 * uMuscle[4] * bas + 0.005 * uMuscle[6] * joue + 0.45 * sourcil * front;
  oz = uMuscle[3] * levre - 0.003 * uMuscle[4] * bas + 0.0075 * uMuscle[5] * gonfle + 0.0042 * uMuscle[6] * joue
    + 0.0028 * uMuscle[12] * bosse(x, y - 1.231, 0.011, 0.009) * devant;
}
#ifdef FENTES
uniform vec4 uLevres; // demi-largeur, ouverture vers le haut, vers le bas (m), relevé de la ligne aux coins
#endif
`;
export const BOUCHE_GLSL = /* glsl */ `
vec2 bordsBouche(float u) {
  float w = abs(u);
  float ligne = 1.1075 + uLevres.w * pow(w, 2.2);
  float s = sqrt(max(0.0, 1.0 - w * w));
  return vec2(ligne + uLevres.y * (1.0 - pow(w, 2.4)), ligne - uLevres.z * pow(s, 1.15));
}
`;
// sommet : la peau se déplace, la normale suit (différences finies le long de deux tangentes)
export const VISAGE_SOMMET = /* glsl */ `
vec3 muscle(vec3 p) {
  vec3 o;
  deplacerPeau(p.x, p.y, p.z, o.x, o.y, o.z);
  return p + o;
}
void bougerVisage(inout vec3 pos, inout vec3 nor) {
  vec3 p = pos * uTeteEchelle + uTeteOrigine;
  vec3 n = normalize(nor / uTeteEchelle);
  vec3 t = normalize(cross(n, vec3(0.0, 1.0, 0.02)));
  vec3 b = cross(t, n);
  vec3 q = muscle(p);
  vec3 m = cross(muscle(p + b * 0.0015) - q, muscle(p + t * 0.0015) - q);
  m *= sign(dot(m, n));
  pos = (q - uTeteOrigine) / uTeteEchelle;
  nor = normalize(normalize(m) * uTeteEchelle);
}
`;

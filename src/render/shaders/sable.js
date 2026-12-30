// SABLE DES PLAGES (23/12/2026) : matière calculée au pixel, incluse par la branche TERRAIN du shader toon (materials.js).
// Où : la couleur peinte du sable (claire, chaude, jamais verte) sous 3 m d'altitude ; la glace et les cendres gardent la leur.
//  - teinte dorée et plaques sèches ou plus tassées : le sable n'est plus blanc au soleil ;
//  - de près : grain, rides du vent, creux de pas, éclats de coquillages ;
//  - vers l'eau : laisse de mer (algues et débris en ligne brisée), puis sable mouillé, sombre et brillant, dont le bord va
//    et vient avec les vagues.
// Chaque motif s'éteint avant de passer sous le pixel, et rien n'est calculé hors du sable.
export const GLSL_SABLE = /* glsl */ `
// relief d'une hauteur h (m) calculée au pixel, ajouté à la normale ; p : le point (m)
vec3 bosseler(vec3 N, float h, float k, vec3 p) {
  vec3 dx = dFdx(p);
  vec3 dy = dFdy(p);
  vec3 r1 = cross(dy, N);
  vec3 r2 = cross(N, dx);
  float det = dot(dx, r1);
  vec3 grad = (dFdx(h) * r1 + dFdy(h) * r2) / (abs(det) + 1e-9) * sign(det);
  grad *= min(1.0, 0.9 / (length(grad) + 1e-5));
  return normalize(N - grad * k);
}
float sableW = 0.0; // part de sable, relue par la matière
float sableMouille = 0.0;
void sablePlage(inout vec3 albedo, inout vec3 N, vec3 peinte, vec3 wA, float dist, float t) {
  float chaud = smoothstep(0.03, 0.09, peinte.r - peinte.b) * smoothstep(0.5, 0.66, peinte.g);
  float pasVert = smoothstep(0.03, -0.01, peinte.g - peinte.r);
  sableW = chaud * pasVert * smoothstep(3.4, 2.2, wA.y) * smoothstep(0.7, 0.86, N.y);
  if (sableW < 0.01) { sableW = 0.0; return; }
  vec2 p = wA.xz;
  // plaques de 4 et 17 m
  float large = vnoise(p / 17.0 + 3.7);
  float moyen = vnoise(p / 4.3 - 1.9);
  vec3 c = albedo * mix(vec3(0.86, 0.755, 0.6), vec3(0.95, 0.85, 0.69), large * 0.6 + moyen * 0.4);

  // hauteur du relief (m) : creux de pas et rides du vent, par plaques
  float pres = 1.0 - smoothstep(9.0, 34.0, dist);
  float h = 0.0;
  if (pres > 0.0) {
    float creux = vnoise(p * 2.1 + 8.3);
    h += (creux - 0.5) * 0.035;
    float onde = sin(dot(p, vec2(0.83, 0.56)) * 15.0 + vnoise(p * 0.9) * 7.0 + creux * 1.6);
    float rides = smoothstep(0.35, 0.65, vnoise(p / 6.5 + 21.0)) * (1.0 - smoothstep(6.0, 20.0, dist));
    h += onde * 0.0045 * rides;
    c *= 1.0 + (creux - 0.5) * 0.12 * pres + onde * 0.035 * rides;
  }

  // sable mouillé : le bord suit les vagues et reste irrégulier
  float bord = 0.3 + (moyen - 0.5) * 0.16 + (vnoise(p / 1.3) - 0.5) * 0.07 + 0.045 * sin(t * 0.45 + large * 9.0);
  sableMouille = smoothstep(bord + 0.07, bord - 0.05, wA.y);

  // laisse de mer : algues, brindilles et écume sèche, en deux lignes brisées
  if (dist < 90.0) {
    float l1 = exp(-pow((wA.y - 0.52 - (moyen - 0.5) * 0.2) / 0.055, 2.0));
    float l2 = exp(-pow((wA.y - 0.78 - (large - 0.5) * 0.24) / 0.045, 2.0)) * 0.6;
    // brins emmêlés : crêtes fines d'un bruit tordu, au lieu de plaques
    vec2 tord = p * 5.0 + vec2(vnoise(p * 2.3), vnoise(p * 2.3 + 9.0)) * 5.0;
    float brins = max(1.0 - abs(vnoise(tord) - 0.5) * 9.0, 1.0 - abs(vnoise(tord.yx * 1.7 + 4.0) - 0.5) * 8.0);
    float algue = smoothstep(0.35, 0.8, brins + (l1 + l2) * 0.25 - 0.2) * min(1.0, l1 + l2) * smoothstep(0.35, 0.6, vnoise(p / 2.4 + 5.0));
    // brins courts et morceaux, jamais de longues courbes
    algue *= smoothstep(0.42, 0.62, vnoise(p * 6.5 + 13.0) * 0.6 + vnoise(p * 14.0) * 0.4);
    algue *= 1.0 - smoothstep(45.0, 90.0, dist);
    c = mix(c, mix(vec3(0.33, 0.23, 0.12), vec3(0.42, 0.34, 0.16), moyen), algue * 0.72);
    h += algue * 0.006;
  }

  // de près : grains clairs et sombres, éclats de coquillages
  float fin = 1.0 - smoothstep(3.0, 11.0, dist);
  if (fin > 0.0) {
    float g = vnoise(p * 95.0) * 0.55 + vnoise(p * 41.0 + 3.0) * 0.45;
    c *= 1.0 + (g - 0.5) * 0.3 * fin;
  }
  float eclat = 1.0 - smoothstep(8.0, 20.0, dist);
  if (eclat > 0.0) {
    vec2 q = p / 0.42;
    vec2 i = floor(q);
    float r = hash12(i + 17.0);
    if (r > 0.72) {
      vec2 o = (fract(q) - 0.5 - (vec2(hash12(i + 3.1), hash12(i - 5.7)) - 0.5) * 0.7) * 0.42;
      float a = r * 57.0;
      o = mat2(cos(a), sin(a), -sin(a), cos(a)) * o;
      float taille = 0.008 + 0.016 * hash12(i + 9.0);
      float e = smoothstep(1.0, 0.7, length(o / vec2(taille, taille * 0.62))) * eclat;
      vec3 teinte = r < 0.86 ? vec3(0.95, 0.9, 0.82) : r < 0.94 ? vec3(0.86, 0.6, 0.5) : vec3(0.36, 0.32, 0.29);
      c = mix(c, teinte, e * 0.85);
      h += e * 0.006;
    }
  }

  c *= mix(vec3(1.0), vec3(0.7, 0.62, 0.52), sableMouille);
  albedo = mix(albedo, c, sableW);
  if (pres > 0.0) {
    // le sable mouillé est lissé par l'eau
    N = bosseler(N, h, sableW * pres * (1.0 - 0.85 * sableMouille), wA);
  }
}
`;

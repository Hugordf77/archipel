// Peau, lèvres et yeux du joueur en réaliste, vus de près (23/12/2026 ; demande : « augmenter les shaders du visage avec
// reflets etc. pour le réalisme »). Remplace, pour lui seul, les lignes « peau » et « œil » de personnageReel (materials.js) ;
// les habitants gardent les leurs. Tout vient de l'astre et du ciel de la scène. Bascule : réglage `visage` (uVisageFin).
//   zonesPeau    où la peau brille, se creuse ou laisse passer la lumière (mètres affichés, tête au repos : les muscles
//                emportent les zones avec eux)
//   grainPeau    pores et marbrures, effacés dès qu'ils deviennent plus fins qu'un pixel : rien ne scintille de loin
//   peauFine     lumière qui traverse, bord d'ombre rosé, deux reflets (large et serré), reflet du ciel
//   oeilFin      astre et ciel sur la cornée, bord humide de la paupière
export const PEAU_GLSL = /* glsl */ `
float tachePeau(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return exp(-dot(d, d)); }
// gras : film brillant ; humide : lèvres ; creux : ombre de contact ; mince : peau que la lumière traverse (oreilles, ailes du nez)
void zonesPeau(vec3 p, out float gras, out float humide, out float creux, out float mince) {
  vec2 q = vec2(abs(p.x), p.y);
  float devant = smoothstep(0.02, 0.07, p.z);
  float nez = tachePeau(q, vec2(0.0, 1.149), vec2(0.0125, 0.0115));
  gras = 0.75 * tachePeau(q, vec2(0.0, 1.258), vec2(0.060, 0.022))   // front
    + 0.60 * tachePeau(q, vec2(0.0, 1.185), vec2(0.009, 0.032))      // arête du nez
    + 0.85 * nez
    + 0.75 * tachePeau(q, vec2(0.090, 1.158), vec2(0.026, 0.011))    // pommettes
    + 0.40 * tachePeau(q, vec2(0.0, 1.082), vec2(0.022, 0.009))      // menton
    + 0.40 * tachePeau(q, vec2(0.070, 1.2235), vec2(0.028, 0.0055))  // paupière du haut
    + 0.45 * tachePeau(q, vec2(0.0, 1.1165), vec2(0.011, 0.0032));   // arc au-dessus de la lèvre
  gras = clamp(0.2 + gras * devant + 0.3 * smoothstep(0.150, 0.172, q.x), 0.0, 1.0); // et les oreilles
  humide = devant * max(tachePeau(q, vec2(0.0, 1.1022), vec2(0.020, 0.0042)), 0.55 * tachePeau(q, vec2(0.0, 1.1125), vec2(0.020, 0.0026)));
  creux = devant * (0.34 * tachePeau(q, vec2(0.0125, 1.1395), vec2(0.0060, 0.0045)) // ailes du nez
    + 0.26 * tachePeau(q, vec2(0.0, 1.1345), vec2(0.013, 0.0042))    // sous le nez
    + 0.30 * tachePeau(q, vec2(0.0345, 1.181), vec2(0.0055, 0.013))  // coin intérieur de l'œil
    + 0.08 * tachePeau(q, vec2(0.0, 1.0940), vec2(0.018, 0.0036))    // sous la lèvre
    + 0.10 * tachePeau(q, vec2(0.0315, 1.1100), vec2(0.0035, 0.0030)) // coins de la bouche
    + 0.24 * smoothstep(1.236, 1.292, p.y));                         // front sous la frange
  mince = clamp(smoothstep(0.146, 0.170, q.x) + 0.35 * nez * devant, 0.0, 1.0);
}
// g : place sur la peau, en mètres ; rend la pente du grain (xy) et la marbrure (z, −0,5 à 0,5)
vec3 grainPeau(vec2 g, float force) {
  vec3 r = vec3(0.0);
  float px = max(length(dFdx(g)), length(dFdy(g)));
  float fin = 1.0 - smoothstep(0.25, 0.6, px * 1150.0);
  float gros = 1.0 - smoothstep(0.25, 0.6, px * 460.0);
  if (gros > 0.0) {
    vec2 q = g * 460.0;
    float h = vnoise(q);
    r.xy += (h - vec2(vnoise(q + vec2(0.35, 0.0)), vnoise(q + vec2(0.0, 0.35)))) * 0.5 * gros;
    r.z = (vnoise(g * 140.0 + 7.3) * 0.65 + h * 0.35 - 0.5) * gros;
  }
  if (fin > 0.0) {
    vec2 q = g * 1150.0 + 3.1;
    float h = vnoise(q);
    r.xy += (h - vec2(vnoise(q + vec2(0.35, 0.0)), vnoise(q + vec2(0.0, 0.35)))) * 0.55 * fin;
  }
  return r * force;
}
// reflet complet (GGX, visibilité de Smith) d'un film transparent sur la peau, l'œil ou les lèvres
float refletFilm(float NoL, float NoV, float NoH, float VoH, float r, float f0) {
  float al = r * r;
  float k = al * 0.5;
  float vis = 0.25 / ((NoL * (1.0 - k) + k) * (NoV * (1.0 - k) + k));
  return PI_R * eclatGGX(NoH, r) * vis * (f0 + (1.0 - f0) * pow(1.0 - VoH, 5.0)) * NoL;
}
vec3 peauFine(vec3 albedoAff, vec3 N, vec3 Ng, vec3 V, vec3 P, float sh, float gras, float humide, float creux, float mince) {
  vec3 a = albedoReel(versLin(albedoAff));
  vec3 brut = versLin(uSunColor) * uSunI;
  float gris = dot(brut, vec3(0.2126, 0.7152, 0.0722));
  float jourP = 1.0 - uNight;
  vec3 soleil = mix(brut, vec3(gris), 0.55 * jourP);
  vec3 L = uSunDir;
  vec3 H = normalize(L + V);
  float ndl = dot(N, L);
  float ndlG = dot(Ng, L);
  float NoL = max(ndl, 0.0);
  float NoV = clamp(abs(dot(N, V)), 0.02, 1.0);
  float jour = mix(0.2, 1.0, sh);
  float ouvert = 1.0 - creux;
  // une peau foncée absorbe avant que la lumière ne ressorte rouge, et ses reflets ressortent plus : dosés selon la teinte
  float clair = smoothstep(0.05, 0.36, dot(a, vec3(0.2126, 0.7152, 0.0722)));
  // 1. diffusion : le rouge va le plus loin et ne voit pas le grain ; l'ombre commence plus tard et rosée
  vec3 large = mix(vec3(0.20, 0.17, 0.15), vec3(0.40, 0.21, 0.15), clair);
  vec3 ndl3 = mix(vec3(ndl), vec3(ndlG), vec3(1.0, 0.55, 0.3));
  vec3 diffuse = max((ndl3 + large) / (1.0 + large), 0.0) - NoL;
  vec3 col = a * soleil * diffuse * jour * 0.62 * (1.0 - 0.6 * uNight);
  //    bord d'une ombre portée (frange, casquette) : la lumière s'y glisse sous la peau
  col += a * soleil * NoL * vec3(0.34, 0.06, 0.0) * 4.0 * sh * (1.0 - sh) * 0.6 * clair;
  // 2. au travers des oreilles et des ailes du nez, quand l'astre est derrière : lue un peu plus loin vers lui, pour que
  //    l'oreille ne se fasse pas ombre à elle-même
  if (mince > 0.02) {
    float libre = sampleShadow(P + L * 0.09, L);
    float travers = max(-ndlG, 0.0) * 0.55 + pow(max(dot(-V, normalize(L + Ng * 0.35)), 0.0), 3.0) * 0.8;
    col += a * vec3(1.0, 0.30, 0.16) * brut * travers * libre * mince * 0.75 * (1.0 - 0.7 * uNight);
  }
  //    ailleurs, un bord mince rougit à peine
  float fres = 1.0 - min(abs(dot(Ng, V)), 1.0);
  float contre = smoothstep(-0.25, 0.8, dot(-V, L));
  col += a * vec3(1.0, 0.36, 0.2) * soleil * contre * pow(fres, 1.5) * 0.3 * jour * (1.0 - 0.6 * uNight);
  // 3. film de la peau : reflet large partout, plus serré où elle est grasse, mouillé aux lèvres
  float NoH = max(dot(N, H), 0.0);
  float VoH = max(dot(V, H), 0.0);
  float r1 = mix(0.56, 0.42, gras);
  float r2 = mix(mix(0.40, 0.27, gras), 0.2, humide);
  float film = refletFilm(NoL, NoV, NoH, VoH, r1, 0.028) * (0.8 + 3.0 * gras) + refletFilm(NoL, NoV, NoH, VoH, r2, 0.028) * (1.7 * gras * gras + 2.0 * humide);
  col += soleil * sh * min(film, 1.6) * ouvert * mix(1.0, 0.75, uNight) * mix(0.75, 1.0, clair);
  // 4. le ciel sur les zones brillantes : le haut du front, l'arête du nez, la lèvre du bas
  vec3 R = reflect(-V, N);
  float r = mix(r1, 0.28, humide);
  vec3 ciel = mix(cielDir(R), cielDir(normalize(R + N)), 0.5);
  col += ciel * envBRDFApprox(vec3(0.028), r, NoV) * (0.9 + 2.3 * gras + 3.6 * humide) * ouvert * ouvert * mix(0.7, 1.0, sh) * mix(0.5, 1.0, clair);
  return col * uJoueur;
}
#ifdef OEIL
// s : place sur la cornée (1 : bord de l'iris) ; ombre : paupière au-dessus (0 à 1 : dégagé) ; larme : bord humide du bas
vec3 oeilFin(vec3 N, vec3 V, float sh, vec2 s, float ombre, float larme) {
  float jourO = 1.0 - uNight;
  vec3 soleil = versLin(uSunColor) * uSunI;
  soleil = mix(soleil, vec3(dot(soleil, vec3(0.2126, 0.7152, 0.0722))), 0.5 * jourO);
  vec3 cielV = versHDR(uSkyHorizon);
  vec3 zenith = versHDR(uSkyTop);
  vec3 H = normalize(uSunDir + V);
  // 1. l'astre : là où la cornée le renvoie vers la caméra ; quand ce point sortirait de l'œil, il reste au bord de l'iris, en
  //    haut (un regard sans éclat paraît éteint)
  vec2 h = vec2(dot(H, vDroite), dot(H, vHautV)) * 2.0;
  h.y = max(h.y, 0.22);
  h *= min(1.0, 0.60 / max(length(h), 1e-3));
  float d = length((s - h) * vec2(1.0, 0.92));
  float aa = max(fwidth(d), 0.02);
  float point = 1.0 - smoothstep(0.155 - aa, 0.155 + aa, d);
  float halo = exp(-d * d * 14.0);
  //    à l'ombre, c'est un coin de ciel clair qui s'y reflète : plus grand, plus doux
  float coin = 1.0 - smoothstep(0.13, 0.24, d);
  vec3 col = (soleil * mix(1.5, 1.1, uNight) + cielV * 0.4) * (point + 0.025 * halo) * sh;
  col += cielV * 0.7 * coin * (1.0 - sh) * mix(1.0, 1.6, uNight);
  //    son double, faible, renvoyé par le fond de l'œil, à l'opposé
  float d2 = length((s + h * 0.92) * vec2(1.0, 1.1));
  col += soleil * vec3(1.0, 0.72, 0.42) * 0.20 * (1.0 - smoothstep(0.03, 0.13, d2)) * mix(0.3, 1.0, sh);
  // 2. le ciel et l'horizon, en bande courbe sur le haut de l'œil ; la frange et les cils en cachent le zénith
  vec3 R = reflect(-V, N);
  float az = dot(R, vDroite);
  float crete = 0.05 + 0.10 * (vnoise(vec2(az * 5.0 + 11.0, 2.0)) - 0.5);
  float bande = smoothstep(crete - 0.03, crete + 0.05, R.y) * (1.0 - smoothstep(0.55, 0.92, R.y));
  float nv = clamp(dot(N, V), 0.0, 1.0);
  float F = 0.03 + 0.97 * pow(1.0 - nv, 5.0);
  vec3 vu = mix(cielV, zenith, smoothstep(0.05, 0.6, R.y));
  col += vu * bande * min(F * 0.65, 0.3) * mix(0.35, 1.0, ombre);
  // 3. film de larmes : reflet de l'astre sur le blanc, et filet clair au bord de la paupière du bas
  col += soleil * sh * refletFilm(max(dot(N, uSunDir), 0.0), max(nv, 0.05), max(dot(N, H), 0.0), max(dot(V, H), 0.0), 0.3, 0.03) * 0.5 * smoothstep(0.98, 1.2, length(s));
  col += (soleil * 0.22 * mix(0.25, 1.0, sh) + cielV * 0.22) * larme;
  return col * uJoueur;
}
#endif
`;

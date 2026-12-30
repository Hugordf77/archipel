// Patine du dehors de la taverne (25/12/2026, demande de l'utilisateur : « rend les textures de l'extérieur plus réaliste »).
// Les images cuites (scripts/matieres) donnent le grain ; ici, ce que le temps a fait à l'échelle du mur : éclaboussures au pied, coulures sous le
// toit, bois grisé dessus et noirci en bas, mousse dans les creux, peinture tombée. Tout se calcule avant la lumière : rien n'est une ombre peinte.
import * as THREE from 'three';
import { matiereCuite } from '../bar/matieres.js';

const REPERE = 'vec3 wA = vWorldPos + uWorldOffset;';
const CARTES = 'uniform sampler2D uCarteCouleur;';

function remplacer(m, avant, apres) {
  if (m.fragmentShader.split(avant).length !== 2) throw new Error(`taverne : repère introuvable dans le matériau du jeu (${avant})`);
  m.fragmentShader = m.fragmentShader.replace(avant, () => apres);
}

// code GLSL qui change albedo, N ou masqueC avant l'éclairage ; s : le long du mur, y : hauteur depuis le sol, p : place dans le monde
export function patiner(m, code, declare = '') {
  remplacer(m, REPERE, `{
    vec3 p = vWorldPos - uTaverne;
    float y = p.y, s = abs(N.x) > abs(N.z) ? p.z : p.x;
    ${code}
  }
  ${REPERE}`);
  if (declare) remplacer(m, CARTES, `${declare}\n${CARTES}`);
  return m;
}

// Grand mur : deux lectures décalées de la même image, mêlées par plaques ; le même éclat ne revient plus tous les 1,8 m.
export function sansRepetition(m) {
  for (const [a, b] of [
    ['texture(uCarteMasques, vUv)', 'deuxFois(uCarteMasques, vUv)'],
    ['albedo *= texture(uCarteCouleur, vUv).rgb * mix(mix(', 'albedo *= deuxFois(uCarteCouleur, vUv).rgb * mix(mix('],
    ['texture(uCarteRelief, uv)', 'deuxFois(uCarteRelief, uv)'],
  ]) remplacer(m, a, b);
  remplacer(m, CARTES, `vec4 deuxFois(sampler2D t, vec2 u) {
    vec2 q = u * 1.35;
    float k = sin(q.x * 2.1 + 1.7 * sin(q.y * 1.3)) * cos(q.y * 2.6 - 1.3 * sin(q.x * 0.9 + 2.0));
    return mix(texture(t, u), texture(t, u * 0.86 + vec2(0.37, 0.61)), smoothstep(-0.10, 0.10, k));
  }
  ${CARTES}`);
  return m;
}

const ENDUIT = `
    float n1 = vnoise(vec2(s * 0.9, y * 0.8)), n2 = vnoise(vec2(s * 3.7, y * 3.1) + 5.0), n3 = vnoise(vec2(s * 15.0, y * 11.0));
    albedo *= mix(vec3(0.88, 0.865, 0.83), vec3(1.06, 1.055, 1.04), smoothstep(0.22, 0.75, n1 * 0.62 + n2 * 0.38));
    // pluie : quelques coulures grises, là où l'eau trouve son chemin ; ni partout, ni droites, ni pareilles
    float sv = s + 0.10 * vnoise(vec2(s * 2.1, y * 1.3)) + 0.03 * n3;
    float filet = smoothstep(0.50, 0.85, vnoise(vec2(sv * 4.3, y * 0.42 + 3.0)) * 0.6 + vnoise(vec2(sv * 13.0, y * 0.9)) * 0.4);
    albedo *= 1.0 - vec3(0.17, 0.18, 0.20) * filet * smoothstep(0.45, 0.72, vnoise(vec2(s * 0.75 + 4.0, y * 0.45)));
    // pied du mur : terre projetée par la pluie, puis un peu de vert
    float bas = smoothstep(1.25, 0.10, y + (n2 - 0.5) * 0.9 + (n3 - 0.5) * 0.45);
    albedo *= mix(vec3(1.0), vec3(0.60, 0.53, 0.42), bas * 0.85);
    float vert = smoothstep(0.85, 0.15, y + (n1 - 0.5) * 0.8) * smoothstep(0.42, 0.66, n2 * 0.6 + n3 * 0.4);
    albedo = mix(albedo, albedo * vec3(0.62, 0.78, 0.40), vert * 0.8);`;

const BOIS = `
    float n1 = vnoise(vec2(s * 1.3, y * 1.1) + 9.0), n2 = vnoise(p.xz * 5.0 + y * 4.0);
    float lum = dot(albedo, vec3(0.35, 0.5, 0.15));
    // dessus des pièces : lavé, grisé
    float haut = smoothstep(0.25, 0.85, N.y) * (0.55 + 0.45 * n2);
    albedo = mix(albedo, lum * vec3(1.20, 1.14, 1.05), haut * 0.60);
    // plein vent : plages d'argent
    albedo = mix(albedo, lum * vec3(1.16, 1.06, 0.95), smoothstep(0.48, 0.78, n1) * 0.42);
    // pied : bois mouillé, noirci
    albedo *= mix(vec3(1.0), vec3(0.62, 0.58, 0.54), smoothstep(0.55, 0.02, y + (n2 - 0.5) * 0.4));`;

const MOUSSE = 'float mousseT(vec3 p, float n) { return vnoise(p.xz * 2.3 + p.y * 1.7) * 0.55 + vnoise(p.zx * 9.0 + p.y * 7.0) * 0.30 + n * 0.15; }';
const verdir = (quoi, force) => `
    float grainV = vnoise(p.xz * 130.0 + p.y * 110.0);
    float moV = ${quoi};
    albedo = mix(albedo, mix(vec3(0.15, 0.17, 0.07), vec3(0.34, 0.36, 0.17), grainV) * mix(0.75, 1.0, masqueC.r), moV * ${force});
    masqueC.g = mix(masqueC.g, 0.96, moV);`;

const PIERRE = `
    float g = vnoise(p.xz * 26.0 + y * 21.0), t = mousseT(p, g);
    albedo *= mix(vec3(0.80, 0.78, 0.74), vec3(1.07, 1.06, 1.03), vnoise(vec2(s * 1.9, y * 2.3) + 2.0));
    // eau qui remonte du sol
    albedo *= mix(vec3(1.0), vec3(0.62, 0.58, 0.50), smoothstep(0.42, 0.0, y + (t - 0.5) * 0.7));${verdir('smoothstep(0.62, 0.76, t + max(N.y, 0.0) * 0.05 + 0.10 * smoothstep(0.6, 0.0, y) + (0.75 - masqueC.r) * 0.25)', '0.78')}`;

const DALLE = `
    float g = vnoise(p.xz * 30.0), t = mousseT(p, g);
    albedo *= mix(vec3(0.78, 0.76, 0.72), vec3(1.08, 1.06, 1.03), vnoise(p.xz * 0.9) * 0.6 + vnoise(p.xz * 3.7) * 0.4);
    // bords arrondis et trous : la terre s'y loge
    float terreD = smoothstep(0.90, 0.62, N.y + (g - 0.5) * 0.25);
    albedo = mix(albedo, vec3(0.27, 0.21, 0.14) * (0.7 + 0.6 * g), terreD * 0.80);${verdir('smoothstep(0.66, 0.78, t + (0.80 - N.y) * 0.35)', '0.80')}`;

const TOIT = `
    float g = vnoise(p.xz * 28.0), t = mousseT(p, g);
    albedo *= mix(vec3(0.76, 0.78, 0.82), vec3(1.12, 1.11, 1.07), vnoise(p.xz * 0.8 + 4.0) * 0.55 + vnoise(p.xz * 3.1 + y) * 0.45);
    masqueC.g = max(masqueC.g, 0.82); // à contre-jour, un toit d'ardoise n'est pas une tôle
    // soleil et pluie : le bleu passe par plaques
    float lumT = dot(albedo, vec3(0.3, 0.5, 0.2));
    albedo = mix(albedo, lumT * vec3(1.02, 1.03, 1.02), 0.40 * smoothstep(0.42, 0.74, vnoise(p.zx * 1.4 + 11.0)));${verdir('smoothstep(0.68, 0.80, t + (0.78 - masqueC.r) * 0.35)', '0.85')}`;

// tissu : fils croisés, visibles de près ; boutons du lin ; usure
const TOILE = `
    vec2 q = vec2(s, y) * 900.0;
    float pres = 1.0 - smoothstep(0.7, 2.2, max(length(dFdx(q)), length(dFdy(q))));
    float moyen = 1.0 - smoothstep(0.004, 0.016, max(length(dFdx(p)), length(dFdy(p))));
    float dessus = step(0.0, sin(q.x * 0.5) * sin(q.y * 0.5));
    albedo *= 1.0 + pres * (mix(abs(sin(q.x)), abs(sin(q.y)), dessus) - 0.62) * 0.55;
    albedo *= 1.0 + moyen * ((vnoise(vec2(s * 190.0, y * 9.0)) + vnoise(vec2(s * 11.0, y * 190.0))) - 1.0) * 0.34;
    float uT = vnoise(vec2(s * 2.3, y * 1.9)) * 0.6 + vnoise(vec2(s * 9.0, y * 7.0)) * 0.4;
    float lumT = dot(albedo, vec3(0.3, 0.5, 0.2));
    albedo = mix(albedo, lumT * vec3(1.15, 1.12, 1.05), 0.10 + 0.16 * smoothstep(0.35, 0.75, uT));
    albedo *= 0.84 + 0.26 * uT;`;

// pots, cuivre, dorures : jamais une couleur unie ; la terre cuite blanchit
const UNI = `
    float a = vnoise(vec2(s * 14.0, y * 11.0)) * 0.5 + vnoise(p.xz * 47.0 + y * 41.0) * 0.3 + vnoise(vec2(s * 160.0, y * 150.0)) * 0.2;
    float cuite = smoothstep(1.35, 1.7, albedo.r / max(albedo.g, 0.02)) * smoothstep(2.0, 1.4, albedo.g / max(albedo.b, 0.02));
    albedo *= mix(0.80, 0.93, smoothstep(0.5, 0.85, albedo.b)) + mix(0.40, 0.13, smoothstep(0.5, 0.85, albedo.b)) * a; // la mousse blanche de l'enseigne reste propre
    albedo = mix(albedo, vec3(0.80, 0.70, 0.60), cuite * 0.45 * smoothstep(0.52, 0.72, vnoise(vec2(s * 9.0, y * 16.0)) * 0.6 + a * 0.4));`;

// feuilles et pétales : taches fines, jamais deux feuilles du même vert
const FEUILLE = `
    float f1 = vnoise(p.xz * 9.0 + y * 8.0), f2 = vnoise(p.xz * 85.0 + y * 77.0);
    float verte = smoothstep(0.0, 0.10, albedo.g - max(albedo.r, albedo.b));
    albedo *= 0.86 + 0.28 * f2;
    albedo = mix(albedo, albedo * mix(vec3(0.72, 0.84, 0.74), vec3(1.26, 1.10, 0.78), f1), verte);`;

// Gazon et terre battue : deux lectures du gazon, l'une tournée, mêlées par plaques ; la terre perce où l'on marche.
const COTE = 1.2; // m, scripts/matieres/gazon.py
const SOL = `
    vec2 u = vec2(p.x, -p.z), r2 = vec2(u.x * 0.8 - u.y * 0.6, u.x * 0.6 + u.y * 0.8);
    float k = smoothstep(0.40, 0.60, vnoise(p.xz * 0.9 + 3.0)), g1 = vnoise(p.xz * 0.16 + 7.0), g2 = vnoise(p.xz * 0.75), g3 = vnoise(p.xz * 3.3 + 2.0);
    vec2 a = u / ${COTE.toFixed(3)}, b = r2 / ${(COTE * 1.17).toFixed(3)} + 0.31;
    vec3 c = mix(texture(uCarteCouleur, a).rgb, texture(uCarteCouleur, b).rgb, k);
    vec3 na = texture(uCarteRelief, a).xyz * 2.0 - 1.0, nb = texture(uCarteRelief, b).xyz * 2.0 - 1.0;
    nb.xy = vec2(nb.x * 0.8 + nb.y * 0.6, -nb.x * 0.6 + nb.y * 0.8);
    vec3 n = mix(na, nb, k), mq = mix(texture(uCarteMasques, a).rgb, texture(uCarteMasques, b).rgb, k);
    // herbe grasse, herbe brûlée
    c = mix(vec3(dot(c, vec3(0.35, 0.5, 0.15))), c, 0.86) * 1.30 * mix(vec3(0.76, 0.86, 0.80), vec3(1.16, 1.07, 0.96), smoothstep(0.2, 0.8, g1 * 0.45 + g2 * 0.35 + g3 * 0.20));
    c *= vec3(1.30, 1.23, 1.70); // la valeur des brins (herbeReel, render/shaders/chunks.js) : sinon l'herbe rase se lit en points clairs
    // terre battue
    vec3 tr = texture(uTerreR, u / 2.4).rgb;
    vec3 tc = texture(uTerreC, u / 2.4).rgb;
    tc = mix(vec3(dot(tc, vec3(0.35, 0.5, 0.15))), tc, 0.62) * mix(0.90, 1.25, g2) * clamp(dot(vColor, vec3(1.0)) / 1.06, 0.45, 1.1);
    float part = smoothstep(-0.075, 0.085, vColor.g - vColor.r);
    float pousse = smoothstep(0.40, 0.56, part + (g3 - 0.5) * 0.42 + (mq.b - 0.62) * 0.55 - (tr.b - 0.40) * 0.5);
    albedo = mix(tc, c, pousse);
    n = mix(vec3((tr.rg * 2.0 - 1.0) * -1.3, 1.0), n * vec3(0.85, 0.85, 1.0), pousse);
    float loin = 1.0 - 0.75 * smoothstep(9.0, 45.0, vViewDist);
    N = normalize(N + vec3(n.x, 0.0, -n.y) * loin / max(n.z, 0.35));
    masqueC = vec3(mix(1.0, mq.r, pousse), mix(0.93, 0.80, pousse), 0.0);
    albedo *= mix(0.62, 1.0, masqueC.r);
    matSpec = 0.35 * masqueC.r;`;

export function sol(lire, terreSeule = false) {
  const m = matiereCuite(...['couleur', 'relief', 'masques'].map((k) => lire(`textures/matieres/interieur/gazon-${k}.jpg`, true)), { vertexColors: true, outline: 0 });
  for (const [u, nom] of [['uTerreC', 'couleur'], ['uTerreR', 'relief']]) {
    const t = lire(`textures/matieres/terre-${nom}.jpg`, true); // la terre des sentiers de montagne, telle quelle
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    m.uniforms[u] = { value: t };
  }
  return patiner(m, terreSeule ? SOL.replace('albedo = mix(tc, c, pousse);', 'if (pousse > 0.55) discard;\n    albedo = mix(tc, c, pousse);') : SOL, 'uniform sampler2D uTerreC;\nuniform sampler2D uTerreR;');
}

// peinture : l'image dit où elle est tombée (voie bleue) ; le bois nu ne prend pas sa couleur
export function peindre(m) {
  remplacer(m, 'float boisC = 0.0;', `float boisC = 0.0;
  { float nu = smoothstep(0.30, 0.60, masqueC.b); albedo = mix(albedo, vec3(1.05, 1.0, 0.95), nu); masqueC.b = 0.0; }`);
  return patiner(m, `
    float n1 = vnoise(vec2(s * 3.0, y * 1.4)), lumP = dot(albedo, vec3(0.3, 0.5, 0.2));
    albedo = mix(albedo, lumP * vec3(1.10, 1.08, 1.02), 0.08 + 0.24 * smoothstep(0.40, 0.80, n1));
    albedo *= mix(vec3(1.0), vec3(0.62, 0.60, 0.50), smoothstep(0.40, 0.0, y + (vnoise(vec2(s * 9.0, y * 6.0)) - 0.5) * 0.35));`);
}

export const vieillir = {
  enduit: (m) => patiner(sansRepetition(m), ENDUIT),
  bois: (m) => patiner(m, BOIS),
  pierre: (m) => patiner(m, PIERRE, MOUSSE),
  dalle: (m) => patiner(m, DALLE, MOUSSE),
  tuile: (m) => patiner(m, TOIT, MOUSSE),
  toile: (m) => patiner(m, TOILE),
  uni: (m) => patiner(m, UNI),
  feuille: (m) => patiner(m, FEUILLE),
};

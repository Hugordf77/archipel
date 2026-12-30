// Le jour qui entre dans la salle (24/12/2026, demande de l'utilisateur : « que je rentre j'aimerais plus de reflet qui rentre dans la
// pièce d'une façon très réaliste »), monde blanc seulement. Le jeu éclaire un intérieur comme un dehors : le même ciel partout. Ici,
// dans la salle, la lumière vient des ouvertures du plan (COTES) :
//   - chaque fenêtre est une source rectangulaire de ciel, forte près d'elle, faible au fond (facteur de forme approché d'un rectangle) ;
//   - la tache de soleil que chaque fenêtre pose au sol ou au mur renvoie sa lueur chaude autour d'elle ;
//   - le bois ciré reflète les ouvertures, d'autant plus flou qu'elles sont loin et d'autant plus vif que l'on regarde en biais ;
//   - l'air chargé de poussière montre les rayons (la carte d'ombre du jeu les découpe, gens compris).
// Les matériaux du jeu ne changent pas : leurs copies dans cette page reçoivent ces lignes avant la brume. Limite connue : ces
// reflets ne voient ni les gens ni les meubles qui passent devant une fenêtre.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { COTES, MEZZ, SOL, sousToit } from './plan.js';

const S = COTES.salle;
const A = COTES.arriere;
const M = COTES.mezzanine;
const f = (x) => Number(x).toFixed(3);
const v3 = (a) => `vec3(${a.map(f).join(', ')})`;
// mur → [normale vers la salle, axe le long du mur, point du mur]
const MURS = {
  ouest: { n: [1, 0, 0], t: [0, 0, 1], p: (a, y) => [S.x0, y, a] },
  est: { n: [-1, 0, 0], t: [0, 0, 1], p: (a, y) => [S.x1, y, a] },
  nord: { n: [0, 0, 1], t: [1, 0, 0], p: (a, y) => [a, y, S.z0] },
  sud: { n: [0, 0, -1], t: [1, 0, 0], p: (a, y) => [a, y, S.z1] },
};
// zone : 0 la salle, 1 l'arrière-salle, 2 au-dessus de la mezzanine, 3 dessous
export const OUVERTURES = [
  ...Object.entries(COTES.fenetres).map(([nom, o]) => ({ nom, ...o, bas: o.allege })),
  { nom: 'entree', ...COTES.portes.entree, bas: 0 },
].map((o) => {
  const m = MURS[o.mur];
  return { nom: o.nom, n: m.n, t: m.t, c: m.p(o.a, SOL + o.bas + o.h / 2), l: o.l / 2, h: o.h / 2, zone: { arriere: 1, mezzanine: 2, coin: 3 }[o.nom] ?? 0 };
});
const N = OUVERTURES.length;

// part ouverte de chaque ouverture (la porte d'entrée se ferme : porte.js)
const OUVERT = { value: OUVERTURES.map(() => 1) };
export const J = {
  uSalle: { value: 0 }, // 0 : coupé
  // ciel des fenêtres, part gardée de la lumière ambiante, reflets, renvoi des taches de soleil
  uSalleF: { value: new THREE.Vector4(5.6, 0.14, 2.0, 1.6) },
  uTache: { value: OUVERTURES.map(() => new THREE.Vector4(0, 0, 0, 0)) }, // place, surface vue du soleil (0 : aucune)
  uOuvert: OUVERT,
  uTacheN: { value: OUVERTURES.map(() => new THREE.Vector3(0, 1, 0)) },
};
export const ouvrir = (nom, k) => { OUVERT.value[OUVERTURES.findIndex((o) => o.nom === nom)] = k; };
// poussière soulevée par la porte, en plus des rayons
export const POUSSIERE = { value: 0 };
export const RAYONS = { value: 0 }; // force des rayons dans l'air
export const DANS = { value: 0 }; // 1 : la vue est dans la salle
const FAISCEAU = { value: OUVERTURES.map(() => new THREE.Vector4(0, -1, 0, 0)) };

const FONCTIONS = /* glsl */ `
uniform float uSalle;
uniform vec4 uSalleF;
uniform vec4 uTache[${N}];
uniform vec3 uTacheN[${N}];
uniform float uOuvert[${N}];
const vec3 OUV_C[${N}] = vec3[${N}](${OUVERTURES.map((o) => v3(o.c)).join(', ')});
const vec3 OUV_N[${N}] = vec3[${N}](${OUVERTURES.map((o) => v3(o.n)).join(', ')});
const vec3 OUV_T[${N}] = vec3[${N}](${OUVERTURES.map((o) => v3(o.t)).join(', ')});
const vec2 OUV_D[${N}] = vec2[${N}](${OUVERTURES.map((o) => `vec2(${f(o.l)}, ${f(o.h)})`).join(', ')});
const int OUV_Z[${N}] = int[${N}](${OUVERTURES.map((o) => o.zone).join(', ')});
bool voitS(int i, vec3 p) {
  bool arr = p.x > ${f(A.x0 - COTES.cloison / 2)} && p.z < ${f(A.z1 + COTES.cloison / 2)} && p.y < ${f(SOL + A.h)};
  if (arr != (OUV_Z[i] == 1)) return false;
  bool mezz = p.x < ${f(M.x1)} && p.z < ${f(M.z1)};
  if (OUV_Z[i] == 2 && mezz && p.y < ${f(MEZZ)}) return false;
  if (OUV_Z[i] == 3 && p.y > ${f(MEZZ - M.dalle)}) return false;
  return true;
}
// bord adouci d'une ouverture de demi-largeur l, vue avec un flou b
float bandeS(float x, float l, float b) { return smoothstep(-b, b, x + l) - smoothstep(-b, b, x - l); }
vec3 jourSalle(vec3 col, vec3 albedoAff, vec3 N, vec3 Ng, vec3 V, vec3 wp, float rough, float metal, float spec) {
  vec3 q = wp + Ng * 0.06;
  if (uSalle <= 0.0 || q.x < ${f(S.x0)} || q.x > ${f(S.x1)} || q.z < ${f(S.z0)} || q.z > ${f(S.z1)} || q.y < ${f(SOL - 0.02)} || q.y > ${f(sousToit(0))} - abs(q.z - ${f((S.z0 + S.z1) / 2)}) * ${f((COTES.faitage - COTES.egout) / ((S.z1 - S.z0) / 2))} + 0.05) return col;
  float jour = uSalle * (1.0 - uNight);
  vec3 a = albedoReel(versLin(albedoAff));
  vec3 cielF = mix(versLin(uSkyAmbient), versLin(uSkyHorizon), 0.6) * uSkyI;
  vec3 soleilF = versLin(uSunColor) * uSunI;
  vec3 diffus = vec3(0.0), reflet = vec3(0.0);
  // reflet : les veines du bois l'étirent, sans le hacher
  vec3 Nr = normalize(mix(Ng, N, 0.45 * exp(-vViewDist * 0.16))); // de loin, les veines plus fines qu'un pixel faisaient des pointillés
  vec3 R = reflect(-V, Nr);
  rough *= mix(1.0, 0.62, smoothstep(0.85, 0.97, Ng.y)); // dessus cirés et polis par l'usage : sol, tables, comptoir
  float r2 = rough * rough;
  for (int i = 0; i < ${N}; i++) {
    if (uOuvert[i] <= 0.0 || !voitS(i, q)) continue;
    vec3 d = OUV_C[i] - q;
    float recul = -dot(d, OUV_N[i]); // distance au mur percé
    if (recul > 0.01) {
      // facteur de forme du rectangle, approché (l'exact, avec neuf fenêtres, coûtait 7 ms par image)
      float aire = 4.0 * OUV_D[i].x * OUV_D[i].y;
      float dd0 = dot(d, d);
      float inv = inversesqrt(dd0);
      float large = 0.35 * sqrt(aire) * inv;
      float e = aire * recul * inv / (3.1416 * dd0 + aire) * max((dot(d, N) * inv + large) / (1.0 + large), 0.0);
      diffus += cielF * e * uOuvert[i];
    }
    float rn = -dot(R, OUV_N[i]);
    if (rn > 0.02 && recul > 0.0) {
      float t = recul / rn;
      vec3 h = R * t - d;
      float b = 0.03 + t * r2 * 0.75;
      float x = bandeS(dot(h, OUV_T[i]), OUV_D[i].x, b);
      float y = bandeS(h.y, OUV_D[i].y, b * 2.2);
      // le ciel est plus vif autour du soleil
      float so = pow(max(dot(R, uSunDir), 0.0), 6.0);
      reflet += (cielF * 2.3 + soleilF * 0.55 * so) * clamp(x * y, 0.0, 1.0) * uOuvert[i];
    }
    if (uTache[i].w > 0.0) {
      vec3 dt = uTache[i].xyz - q;
      float dd = dot(dt, dt);
      dt *= inversesqrt(max(dd, 1e-4));
      float s = max(-dot(dt, uTacheN[i]), 0.0) * max(dot(dt, N) * 0.8 + 0.2, 0.0);
      diffus += soleilF * vec3(0.36, 0.24, 0.14) * s * uTache[i].w / (3.1416 * dd + uTache[i].w * 2.0) * uSalleF.w;
    }
  }
  // ce que murs et plancher se renvoient sans fin : une lueur chaude partout, pour des ombres ni noires ni bleues
  diffus += dot(cielF, vec3(0.333)) * vec3(0.050, 0.043, 0.034);
  float NoV = clamp(dot(Nr, V), 0.02, 1.0);
  col *= 1.0 - gAmbiant * (1.0 - uSalleF.y) * jour;
  vec3 plus = a * (1.0 - metal) * (diffus * vec3(uSalleF.x));
  // cire : 4 % de face, bien plus en biais
  vec3 F0 = mix(vec3(0.04), a, metal);
  vec3 fr = F0 + (max(vec3(1.0 - rough * 0.75), F0) - F0) * pow(1.0 - NoV, 5.0);
  plus += reflet * fr * spec * uSalleF.z * mix(1.0, 0.25, smoothstep(0.2, 0.7, -Ng.y)); // le plafond, brut, ne luit presque pas
  col += plus * jour;
  const vec3 LS = vec3(0.2126, 0.7152, 0.0722);
  gAmbiant = clamp(gAmbiant * uSalleF.y + dot(plus, LS) / max(dot(col, LS), 1e-4), 0.0, 1.0);
  return col;
}
void main() {`;

const REPERE = '  col = mix(col, applyFog(col, vViewDist, vWorldPos), uBrume);';
const POSE = '  if (uStyle > 0.5) col = jourSalle(col, albedo, N, normalize(vNormalW), V, vWorldPos, clamp(matRough >= 0.0 ? matRough : uRough, 0.05, 1.0), matMetal, matSpec);\n';

// ajoute le jour de la salle aux matériaux d'un objet ; une seule fois par matériau. La pinte a ses propres reflets
export function brancherJour(racine) {
  let n = 0;
  racine.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m?.isShaderMaterial || m.userData.jour || m.name === 'pinte') continue;
      const i = m.fragmentShader.lastIndexOf('void main() {');
      if (i < 0 || m.fragmentShader.split(REPERE).length !== 2) continue;
      m.userData.jour = true;
      m.fragmentShader = (m.fragmentShader.slice(0, i) + FONCTIONS + m.fragmentShader.slice(i + 13)).replace(REPERE, () => POSE + REPERE);
      Object.assign(m.uniforms, J);
      m.needsUpdate = true;
      n++;
    }
  });
  return n;
}

// rayons dans l'air de la salle. Le premier essai ajoutait de la poussière à la passe des faisceaux du jeu : ses 18 pas courent sur 150 m,
// la salle en recevait deux ou trois, d'où des halos hachés, et la couleur du soleil bas virait au vert sur le bois sombre (retour de
// l'utilisateur, 24/12/2026 : « les halo sont améliorable »). Chaque ouverture au soleil porte maintenant un prisme de lumière dont l'entrée
// et la sortie sont calculées exactement ; huit pas à l'intérieur ne servent qu'à l'ombre des gens et des croisillons.
const FAISCEAUX = /* glsl */ `
uniform float uRayonsS;
uniform float uDansS;
uniform vec4 uFaisceau[${N}]; // ouverture vue du soleil, épaisseur du mur ôtée : bords le long du mur, puis bas et haut
const vec3 FAI_C[${N}] = vec3[${N}](${OUVERTURES.map((o) => v3(o.c)).join(', ')});
const vec3 FAI_N[${N}] = vec3[${N}](${OUVERTURES.map((o) => v3(o.n)).join(', ')});
const vec3 FAI_T[${N}] = vec3[${N}](${OUVERTURES.map((o) => v3(o.t)).join(', ')});
// garde de [t] la part où x0 + x1 t est entre a et b
void entreS(float x0, float x1, float a, float b, inout vec2 t) {
  if (abs(x1) < 1e-5) { if (x0 < a || x0 > b) t.y = -1.0; return; }
  vec2 k = (vec2(a, b) - x0) / x1;
  t = vec2(max(t.x, min(k.x, k.y)), min(t.y, max(k.x, k.y)));
}
float airSalle(vec3 o, vec3 d, float l, float g) {
  vec2 salle = vec2(0.0, l);
  entreS(o.x, d.x, ${f(S.x0)}, ${f(S.x1)}, salle);
  entreS(o.y, d.y, ${f(SOL)}, ${f(SOL + COTES.faitage)}, salle);
  entreS(o.z, d.z, ${f(S.z0)}, ${f(S.z1)}, salle);
  if (salle.y <= salle.x) return 0.0;
  float somme = 0.0;
  for (int i = 0; i < ${N}; i++) {
    vec4 F = uFaisceau[i];
    if (F.y <= F.x) continue;
    float v = -1.0 / dot(uSunDir, FAI_N[i]);
    vec3 e = o - FAI_C[i];
    // k : chemin du soleil depuis l'ouverture ; a, y : place dans l'ouverture (tous linéaires le long du regard)
    vec2 k = vec2(dot(e, FAI_N[i]), dot(d, FAI_N[i])) * v;
    vec2 a = vec2(dot(e, FAI_T[i]), dot(d, FAI_T[i])) + k * dot(uSunDir, FAI_T[i]);
    vec2 y = vec2(e.y, d.y) + k * uSunDir.y;
    vec2 t = salle;
    entreS(a.x, a.y, F.x - 0.16, F.y + 0.16, t);
    entreS(y.x, y.y, F.z - 0.16, F.w + 0.16, t);
    if (t.y <= t.x) continue;
    float pas = (t.y - t.x) / 8.0;
    for (int j = 0; j < 8; j++) {
      float tt = t.x + (float(j) + g) * pas;
      float kk = k.x + k.y * tt, aa = a.x + a.y * tt, yy = y.x + y.y * tt;
      // la poussière diffuse : le bord du rayon s'adoucit en s'éloignant de la fenêtre
      float b = 0.05 + 0.035 * min(kk, 3.0);
      float doux = smoothstep(-b, b, aa - F.x) * smoothstep(-b, b, F.y - aa) * smoothstep(-b, b, yy - F.z) * smoothstep(-b, b, F.w - yy);
      if (doux <= 0.0) continue;
      somme += pas * doux * mix(0.25, 1.0, ombreAir(o + d * tt)) * exp(-kk * 0.16);
    }
  }
  float c = max(dot(d, uSunDir), 0.0);
  return uRayonsS * (0.5 + 0.35 * c * c + 0.3 * pow(c, 8.0)) * (1.0 - exp(-somme * 0.3));
}
void main() {`;
const AIR = [
  ['void main() {', FAISCEAUX],
  ['  for (int i = 0; i < N_VOL; i++) {', '  for (int i = 0; i < N_VOL; i++) {\n    if (uDansS > 0.99) break;'],
  ['  // la brume a la couleur du ciel', '  air *= 1.0 - uDansS; // dedans, les faisceaux du dehors, faits pour 150 m, rayaient le pré\n  // la brume a la couleur du ciel'],
  // la brume des sapins n'a rien à faire ici : sa voie porte l'air de la salle, qui garde ainsi sa propre couleur
  ['N_VOL > 1 ? 0.42 * (1.0 - exp(-brume * 0.085)) : 0.0', 'uRayonsS > 0.0 ? airSalle(o, d, l, g) : 0.0'],
];
// lumière de la poussière : dorée pâle ; celle du soleil bas, orange, virait au vert sur le bois sombre
const COMPO = [
  ['  col = mix(col, uBrumeCol, brume);', '  col += dot(uVolumeCol, vec3(0.2126, 0.7152, 0.0722)) * vec3(1.24, 0.96, 0.68) * brume;'],
];
export function brancherRayons(pipeline) {
  for (const [passe, lignes, plus] of [
    [pipeline.volumePass, AIR, { uRayonsS: RAYONS, uDansS: DANS, uFaisceau: FAISCEAU }],
    [pipeline.compReelPass, COMPO, {}],
  ]) {
    const m = passe.material;
    for (const [a, b] of lignes) {
      if (m.fragmentShader.split(a).length !== 2) throw new Error(`bar : repère introuvable dans le rendu du jeu (${a.trim()})`);
      m.fragmentShader = m.fragmentShader.replace(a, () => b);
    }
    Object.assign(m.uniforms, plus);
    m.needsUpdate = true;
  }
}

// où chaque fenêtre pose sa tache de soleil : au sol, sur la mezzanine ou sur le premier mur touché
const EP = COTES.mur;
export function taches(L = U.uSunDir.value) {
  OUVERTURES.forEach((o, i) => {
    const T = J.uTache.value[i];
    const vers = -(L.x * o.n[0] + L.z * o.n[2]); // le soleil est-il de ce côté du mur ?
    T.w = 0;
    const F = FAISCEAU.value[i].set(0, -1, 0, 0);
    const k = OUVERT.value[i];
    if (vers < 0.05 || L.y < 0.02 || k <= 0) return;
    // l'épaisseur du mur mange un bord et le haut de l'ouverture
    const cote = Math.abs(L.x * o.t[0] + L.z * o.t[2]) / vers;
    const l = Math.max(0, 2 * o.l - EP * cote);
    const h = Math.max(0, 2 * o.h - (EP * L.y) / vers);
    if (!l || !h) return;
    const [da, dy] = [(EP * (L.x * o.t[0] + L.z * o.t[2])) / vers, (EP * L.y) / vers];
    const [f0, f1] = [Math.max(-o.l, -o.l - da), Math.min(o.l, o.l - da)];
    F.set(f1 + (f0 - f1) * k, f1, -o.h, o.h - dy); // le jour passe d'abord du côté de la serrure
    const [x, y, z] = [o.c[0], o.c[1], o.c[2]];
    const sols = [[SOL, [0, 1, 0], (y - SOL) / L.y], [0, [-1, 0, 0], L.x < 0 ? (S.x1 - x) / -L.x : Infinity], [0, [1, 0, 0], L.x > 0 ? (x - S.x0) / L.x : Infinity], [0, [0, 0, 1], L.z > 0 ? (z - S.z0) / L.z : Infinity], [0, [0, 0, -1], L.z < 0 ? (S.z1 - z) / -L.z : Infinity]];
    const [, n, t] = sols.filter((s) => s[2] > 0.05).sort((p, q) => p[2] - q[2])[0];
    T.set(x - L.x * t, y - L.y * t, z - L.z * t, l * h * vers * k);
    J.uTacheN.value[i].set(...n);
  });
  return J.uTache.value;
}

// Matière de la pinte (24/12/2026, demandes de l'utilisateur : « pinte de bière réaliste », puis « le reflet des verres n'est pas
// assez réaliste »), monde blanc seulement. Le jeu dessine un objet plein ; tout ce qui passe au travers ou s'y reflète est calculé :
//   - reflets : la salle elle-même (salleP). Le rayon va jusqu'au mur, au sol ou au plafond et lit ce qui s'y trouve ; les
//     fenêtres sont celles du plan (COTES), avec leurs croisillons. Chaque verre reflète donc la bonne fenêtre, de sa place ;
//   - deux parois : un second reflet, plus faible et décalé, double le premier ;
//   - bière : un cylindre plein est une loupe. Le rayon est dévié (Snell), la salle apparaît retournée, teintée par l'épaisseur ;
//   - bulles qui montent, mousse derrière le verre, culot épais, buée.
// Géométrie : public/modeles/bar/pinte.glb (scripts/modeles/bar/blender). La couleur des sommets porte leur place (x, y, z) dans le
// verre ; ceux de la mousse ont x décalé de 3.
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';
import { COTES, SOL } from './plan.js';

export const HAUTEUR = 0.15;
const ECHELLE = 0.1;

export function geometriePinte(verre, mousse) {
  return [verre, mousse].map((g, i) => {
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) c.set([p.getX(k) / ECHELLE + 0.5 + i * 3, p.getY(k) / ECHELLE, p.getZ(k) / ECHELLE + 0.5], k * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    for (const nom of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(nom)) g.deleteAttribute(nom);
    return g;
  });
}

const n = (x) => Number(x).toFixed(4);
const S = COTES.salle;
const MURS = ['ouest', 'est', 'nord', 'sud'];
// fenêtres de la grande salle : (début, fin le long du mur, bas, haut) et leur mur ; l'arrière-salle est derrière une cloison
export const FENETRES = Object.entries(COTES.fenetres).filter(([nom]) => nom !== 'arriere')
  .map(([, f]) => ({ mur: MURS.indexOf(f.mur), l: [f.a - f.l / 2, f.a + f.l / 2, SOL + f.allege, SOL + f.allege + f.h] }));

const fonctions = (blanc) => /* glsl */ `
const vec4 FEN_P[${FENETRES.length}] = vec4[${FENETRES.length}](${FENETRES.map((f) => `vec4(${f.l.map(n).join(', ')})`).join(', ')});
const int FEN_MUR[${FENETRES.length}] = int[${FENETRES.length}](${FENETRES.map((f) => f.mur).join(', ')});
float flouP = 0.0; // bords adoucis, en mètres au mur : la bière et le culot brouillent la salle, un reflet non
// la salle vue du point p dans la direction d (linéaire, 1 : un mur blanc bien éclairé)
vec3 salleP(vec3 p, vec3 d) {
  vec3 bas = vec3(${n(S.x0)}, ${n(SOL)}, ${n(S.z0)}), haut = vec3(${n(S.x1)}, ${n(SOL + COTES.egout)}, ${n(S.z1)});
  p = clamp(p, bas + 0.02, haut - 0.02);
  d += vec3(lessThan(abs(d), vec3(1e-4))) * 1e-4;
  vec3 t = max((bas - p) / d, (haut - p) / d);
  float tm = min(t.x, min(t.y, t.z));
  vec3 h = p + d * tm;
  if (tm == t.y) {
    float lame = 0.85 + 0.3 * hash12(vec2(floor(h.z / 0.18), 3.0));
    float poutre = d.y > 0.0 ? smoothstep(0.30, 0.34, abs(fract(h.x / 1.4) - 0.5)) : 0.0;
    return d.y < 0.0 ? ${blanc ? 'vec3(0.8)' : 'vec3(0.20, 0.115, 0.058) * lame'} : ${blanc ? 'vec3(0.7)' : 'mix(vec3(0.11, 0.065, 0.036), vec3(0.03, 0.018, 0.010), poutre)'};
  }
  int mur = tm == t.x ? (d.x < 0.0 ? 0 : 1) : (d.z < 0.0 ? 2 : 3);
  float a = tm == t.x ? h.z : h.x;
  float y = h.y - bas.y;
  vec3 c = ${blanc ? 'vec3(0.75)' : `mix(vec3(0.055, 0.028, 0.013) * (0.6 + 0.4 * step(0.1, fract(a / 0.14))), vec3(0.50, 0.46, 0.38), smoothstep(1.11 - flouP, 1.13 + flouP, y))`};
  for (int i = 0; i < ${FENETRES.length}; i++) {
    if (FEN_MUR[i] != mur) continue;
    vec4 f = FEN_P[i];
    vec2 q = vec2(a - f.x, h.y - f.z), l = f.yw - f.xz;
    vec2 dehors = max(-q, q - l);
    float e = max(dehors.x, dehors.y);
    // le jour qui entre éclaire l'embrasure
    c += vec3(0.9, 0.95, 1.0) * 0.30 * exp(-max(e, 0.0) * 5.0);
    if (e < 0.0) {
      vec2 carreaux = max(vec2(2.0), floor(l / 0.42 + 0.5));
      vec2 m = abs(fract(q / l * carreaux) - 0.5) * l / carreaux; // distance au milieu du carreau
      vec2 b = l / carreaux * 0.5 - m;
      float plomb = mix(smoothstep(0.012, 0.022, min(b.x, b.y)), 0.9, smoothstep(0.0, 0.2, flouP));
      vec3 ciel = mix(vec3(12.0, 12.2, 12.0), vec3(15.0, 16.5, 18.0), q.y / l.y) * mix(1.0, 0.05, uNight); // plus bleu en haut
      c = mix(vec3(0.05, 0.03, 0.02), ciel, plomb * smoothstep(0.0, 0.03 + flouP, -e));
    }
  }
  return c;
}
// le joueur regarde de haut : un reflet exact ne montrerait que le plancher. On le redresse vers les fenêtres (choix de dessin)
vec3 releveP(vec3 d) { return normalize(vec3(d.x, 0.115 + 0.20 * d.y, d.z)); }
float bulleP(vec2 p) { // disques clairs, un par case au plus
  vec2 c = floor(p);
  float h = hash12(c);
  vec2 q = fract(p) - 0.5 - (vec2(hash12(c + 7.1), hash12(c + 3.7)) - 0.5) * 0.6;
  return step(0.8, h) * smoothstep(0.2, 0.06, length(q));
}
void main() {`;

// place et partie : avant l'ombre portée
const MATIERE = /* glsl */ `
  bool mousseP = vColor.x > 2.0;
  vec3 lieuP = (vColor - vec3(mousseP ? 3.5 : 0.5, 0.0, 0.5)) * ${ECHELLE.toFixed(2)};
  float angleP = atan(lieuP.z, lieuP.x);
  float basM = 0.1255 + (vnoise(vec2(angleP * 9.0, 2.0)) - 0.5) * 0.0016;
  // mousse vue à travers le verre : du haut de la bière au-dessous du buvant
  float derriereP = mousseP ? 1.0 : smoothstep(basM - 0.0005, basM + 0.0005, lieuP.y);
  float buvantP = mousseP ? 0.0 : smoothstep(0.1440, 0.1452, lieuP.y);
  vec2 surP = mousseP ? lieuP.xz * 420.0 : vec2(angleP * 16.0, lieuP.y * 420.0);
  float finesP = vnoise(surP) * 0.6 + vnoise(surP * 2.3 + 5.0) * 0.4;
  float grossesP = bulleP(surP * 0.62) + bulleP(surP * 0.27 + 9.0) * smoothstep(0.45, 0.65, vnoise(surP * 0.09));
  vec3 cremeP = mix(vec3(0.955, 0.915, 0.83), vec3(0.995, 0.98, 0.935), finesP) * (1.0 - 0.13 * grossesP);
  cremeP = mix(cremeP, vec3(0.90, 0.74, 0.47), (1.0 - smoothstep(basM, basM + 0.007, lieuP.y)) * 0.55 * derriereP);
  if (mousseP) N = normalize(N + (vec3(vnoise(surP), vnoise(surP + 31.0), vnoise(surP + 57.0)) - 0.5) * 0.42);
  albedo = cremeP * derriereP * (mousseP ? 1.0 : mix(0.95, 0.80, buvantP));
  matRough = mousseP ? 0.62 : 0.5;
  matSpec = mousseP ? 0.5 : 0.0; // le reflet du verre est calculé plus bas
  matNeige = 0.0;
  float sh = sampleShadow(vWorldPos, N);`;

// ce qui traverse le verre et ce qu'il reflète : avant la brume
const TRAVERSEE = /* glsl */ `
  if (!mousseP) {
    vec3 jourP = versLin(uSkyAmbient) * uSkyI;
    vec3 haut = vec3(0.0, 1.0, 0.0);
    // buée : gouttes éparses, chacune une petite lentille
    vec2 grilleP = vec2(angleP * 0.036, lieuP.y) * 330.0;
    vec2 caseP = floor(grilleP);
    vec2 dansP = fract(grilleP) - 0.5 - (vec2(hash12(caseP + 1.3), hash12(caseP + 8.9)) - 0.5) * 0.5;
    float rGoutte = 0.10 + 0.22 * hash12(caseP + 4.4);
    float goutteP = step(0.80, hash12(caseP + 2.2)) * smoothstep(rGoutte, rGoutte * 0.7, length(dansP)) * smoothstep(0.012, 0.03, lieuP.y) * smoothstep(0.118, 0.09, lieuP.y);
    goutteP *= smoothstep(3.2, 1.6, vViewDist); // de loin, plus fines que l'écran
    vec3 coteP = normalize(cross(haut, N) + 1e-5);
    vec3 Ng = normalize(N + (coteP * dansP.x + haut * dansP.y) * 2.2 * goutteP / max(rGoutte, 0.1));
    vec3 Nv = Ng;

    // 1. à travers : le cylindre plein dévie le rayon deux fois, du même côté ; le fond est retourné
    vec2 vh = normalize(-V.xz + 1e-5), nh = normalize(Nv.xz + 1e-5);
    float sinI = clamp(nh.x * vh.y - nh.y * vh.x, -1.0, 1.0);
    float dev = 2.0 * (asin(sinI) - asin(sinI / 1.34));
    float cd = cos(dev), sd = sin(dev);
    vec3 sortieP = normalize(vec3(vh.x * cd - vh.y * sd, -V.y / max(length(V.xz), 0.2), vh.x * sd + vh.y * cd));
    vec3 sortieQ = normalize(vec3(vh.x * cd + vh.y * sd, sortieP.y, -vh.x * sd + vh.y * cd));
    // le rayon converge : on garde le côté qui se rapproche de l'axe
    vec3 dirP = dot(sortieP.xz, nh) < dot(sortieQ.xz, nh) ? sortieP : sortieQ;
    dirP = releveP(dirP);
    flouP = 0.55;
    vec3 fondP = min(salleP(vWorldPos, dirP), vec3(1.9)) * jourP;
    // la lumière diffusée dans la bière : elle n'est jamais noire
    fondP = mix(fondP, vec3(0.66, 0.60, 0.50) * jourP, 0.36);
    float rayonP = mix(0.0285, 0.0385, smoothstep(0.02, 0.12, lieuP.y));
    float cosR = sqrt(1.0 - sinI * sinI / 1.8);
    float cordeP = 2.0 * rayonP * cosR / max(length(V.xz), 0.5);
    float monteP = lieuP.y * 260.0 - uTime * 2.2;
    float bullesP = bulleP(vec2(angleP * 7.0, monteP * 0.55)) * 0.6 + bulleP(vec2(angleP * 13.0 + 4.0, monteP * 1.4)) * 0.35;
    vec3 biereP = fondP * exp(-vec3(2.2, 20.0, 78.0) * cordeP);
    biereP += versLin(vec3(1.0, 0.80, 0.42)) * jourP * bullesP * 0.35;
    // sous la mousse et au renflement, la lumière tourne : filets clairs
    float filetP = smoothstep(basM - 0.0060, basM - 0.0012, lieuP.y) + 0.8 * smoothstep(0.0030, 0.0, abs(lieuP.y - 0.1055));
    biereP *= 1.0 + 0.7 * filetP;
    // la paroi au bord : verre seul, qui prend la lumière
    biereP = mix(biereP, fondP * vec3(0.95, 0.72, 0.36), smoothstep(0.93, 0.995, abs(sinI)) * 0.6);
    // culot : verre plein, il montre la table et un arc de fenêtre
    vec3 culotP = salleP(vWorldPos, normalize(vec3(dirP.x, -dirP.y * 0.6 + (vnoise(vec2(angleP * 3.0, lieuP.y * 120.0)) - 0.5) * 0.10, dirP.z)));
    culotP = culotP / (1.0 + 0.6 * culotP) * jourP * vec3(0.90, 0.97, 0.94) + jourP * 0.10;
    culotP = mix(culotP, culotP * vec3(0.95, 0.62, 0.25), smoothstep(0.004, 0.011, lieuP.y) * 0.5);
    biereP = mix(biereP, culotP, smoothstep(0.0125, 0.0105, lieuP.y));
    biereP *= 1.0 - 0.5 * smoothstep(0.0014, 0.0, abs(lieuP.y - 0.0116));

    flouP = 0.0;
    // 2. reflets : paroi du dehors, puis paroi du dedans (décalée, plus faible)
    vec3 Rp = releveP(reflect(-V, Nv));
    float cosP = clamp(dot(Nv, V), 0.0, 1.0);
    float frP = 0.04 + 0.96 * pow(1.0 - cosP, 5.0);
    vec3 refletP = salleP(vWorldPos, Rp) * frP;
    vec3 Nd = normalize(Nv + coteP * 0.045 + haut * 0.02);
    refletP += salleP(vWorldPos, releveP(reflect(-V, Nd))) * (1.0 - frP) * mix(0.012, 0.034, max(derriereP, buvantP));
    col = col + (biereP * (1.0 - derriereP)) * (1.0 - frP);
    // buvant : verre nu au-dessus de la mousse, le bord accroche la lumière
    col += min(salleP(vWorldPos, dirP), vec3(2.0)) * jourP * 0.28 * buvantP * (1.0 - frP);
    col += jourP * 0.55 * smoothstep(0.1484, 0.1496, lieuP.y);
    col += min(refletP * jourP, vec3(1.5)); // sans plafond, le halo du jeu ourle le verre de bleu
    // éclat du soleil
    col += versLin(uSunColor) * uSunI * sh * frP * 14.0 * pow(max(dot(Rp, uSunDir), 0.0), 900.0);
  }
  col = mix(col, applyFog(col, vViewDist, vWorldPos), uBrume);`;

export const REPERES = ['void main() {', '  float sh = sampleShadow(vWorldPos, N);', '  col = mix(col, applyFog(col, vViewDist, vWorldPos), uBrume);'];

// blanc : la structure sans matières (/monde-blanc.html?blanc)
export function matierePinte(blanc = false) {
  const m = toonMaterial({ color: 0xffffff, vertexColors: true, rough: 0.1, rim: 0, pigment: 0, outline: 0 });
  m.name = 'pinte';
  let f = m.fragmentShader;
  const temps = /uniform float uTime;/.test(f.slice(0, f.indexOf('#ifdef')));
  [(temps ? '' : 'uniform float uTime;\n') + fonctions(blanc), MATIERE, TRAVERSEE].forEach((code, i) => {
    if (f.split(REPERES[i]).length !== 2) throw new Error(`pinte : repère introuvable dans le matériau du jeu (${REPERES[i].trim()})`);
    f = f.replace(REPERES[i], () => code);
  });
  m.fragmentShader = f;
  return m;
}

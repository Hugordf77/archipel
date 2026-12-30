// FLEURS DES PRÉS (21/12/2026, demande de l'utilisateur : « les plus belles fleurs existantes sur Terre, sur mesure, sur
// Blender, partout, très vivant, très Vinland paradise »). Cinq espèces des prés du Nord, modélisées pièce par pièce dans
// Blender (scripts/modeles/fleurs/blender/fleurs.py ; public/modeles/fleurs.glb) : coquelicot, bleuet, marguerite, lupin,
// bouton d'or. Une seule image de 2048 px porte toutes les matières et le portrait de profil de chaque plante.
//
//  - Où : dans certains prés seulement, une communauté par pré, chaque espèce en nappes (voir « Répartition »). Densités calculées une fois
//    par tuile (densitesEspeces), puis la carte d'herbe de la tuile décide sur la carte graphique : ni chemin, ni roche,
//    ni eau, ni maison. Rien à stocker ni à sauvegarder.
//  - Premier anneau d'herbe : les vraies plantes, de 200 à 700 triangles, une géométrie par espèce.
//  - Deuxième et troisième anneaux : le portrait de la plante sur deux plans croisés (4 triangles), toutes les espèces
//    dans un seul tracé par tuile.
//  - Comme les brins : même vent, mêmes rafales, mêmes pas qui couchent, même fauche à l'épée (HerbeSystem).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HERBE_COMMUN, herbeFragment } from './materiau.js';
import { CELL } from './placement.js';
import { OR_VIF, courTaverne, nappeJaune, smooth, vnoise } from './nappes.js';

export const ESPECES = ['coquelicot', 'bleuet', 'marguerite', 'lupin', 'bouton_or'];
// plantes par cellule de 2 m au cœur d'une nappe (premier anneau, qualité « Haut »)
export const PLEIN = [22, 12, 16, 9, 22];
// hauteur des plantes modélisées (m, fleurs.py) : en jeu, chacune pousse jusqu'à dépasser l'herbe qui l'entoure
export const HAUTEURS = [0.556, 0.493, 0.5, 0.765, 0.405];
// part de PLEIN par anneau, selon la qualité (« Bas » : pas de plantes en relief, seulement les portraits)
export const ESPECES_PRESETS = {
  high: [1.0, 0.8, 0.5],
  medium: [0.8, 0.6, 0.35],
  low: [0, 0.45, 0.25],
};
// plantes en relief : cellules rangées par nombre de plantes utiles (comme PALIERS de placement.js), en part de PLEIN
export const PALIERS_PLANTES = [1, 0.5, 0.2];
const LOIN = PLEIN.map((n) => Math.ceil(n * 0.8)); // places des portraits par cellule

// Répartition cohérente (21/12/2026, demande : « pas des fleurs partout, que ça garde une certaine cohérence ») :
//  1. seuls certains prés sont fleuris (presFleuris : environ un pré sur trois, de 100 à 300 m), ailleurs l'herbe seule ;
//  2. chaque pré fleuri porte une communauté, comme dans la nature : champ de coquelicots semé de bleuets, massifs de
//     lupins, ou pré de fauche de marguerites et de boutons d'or (communaute, taches de 340 m, bords fondus) ;
//  3. dans le pré, chaque espèce pousse en nappes serrées, avec quelques fleurs isolées autour.
// Même calcul dans le voile lointain du sol (fleursPres de shaders/chunks.js).
// Nappes : L, taille des taches (m) ; seuil : plus il est haut, plus elles sont rares ; d : décalage du bruit
export const NAPPES = [
  { L: 44, seuil: 0.52, d: 3.1 }, // coquelicot : traînées rouges
  { L: 30, seuil: 0.56, d: -7.7 }, // bleuet : mêlé aux coquelicots, plus clairsemé
  { L: 58, seuil: 0.5, d: 12.9 }, // marguerite : grands prés blancs
  { L: 26, seuil: 0.54, d: -21.4 }, // lupin : massifs serrés
  { L: 50, seuil: 0.52, d: 33.3 }, // bouton d'or : voiles jaunes mêlés aux marguerites
];
export const SEMIS = [0.03, 0.04, 0.03, 0.02, 0.04]; // fleurs isolées autour des nappes, dans le pré fleuri seulement
// communauté de chaque espèce (0 : coquelicots et bleuets, 1 : lupins, 2 : marguerites et boutons d'or) et sa part
export const COMMUNAUTE = [0, 0, 2, 1, 2];
export const PART = [1, 0.6, 1, 1, 0.8];

// pré fleuri (0 à 1) : environ un pré sur trois
export function abondance(x, z) {
  return smooth(0.53, 0.68, vnoise(x / 210 + 5.5, z / 210 - 9.1));
}

// massif (0 à 1) : dans une nappe, les fleurs se serrent par taches de 3 à 7 m et laissent l'herbe nue entre elles ;
// réparties également, elles se lisaient comme des confettis (retour du 21/12/2026)
export function massif(x, z) {
  return smooth(0.44, 0.6, vnoise(x / 7.3 + 2.9, z / 7.3 - 6.3) * 0.7 + vnoise(x / 3.1 - 8.7, z / 3.1 + 1.9) * 0.3);
}

// poids des trois communautés en (x, z) (leur somme vaut 1)
export function communaute(x, z) {
  const c = vnoise(x / 340 + 17.2, z / 340 - 4.4);
  const a = 1 - smooth(0.37, 0.42, c);
  const f = smooth(0.58, 0.63, c);
  return [a, Math.max(0, 1 - a - f), f];
}

// densité (0 à 1) de l'espèce s en (x, z) absolus
export function densite(s, x, z) {
  if (courTaverne(x, z)) return 0;
  // boutons d'or : leurs prés à eux, et les grands champs dorés (nappes.js)
  if (s === 4) return Math.max(dansPre(4, x, z), nappeJaune(x, z) * 0.85);
  return dansPre(s, x, z);
}
function dansPre(s, x, z) {
  const pre = abondance(x, z);
  if (pre <= 0) return 0;
  const w = communaute(x, z)[COMMUNAUTE[s]] * PART[s];
  if (w <= 0) return 0;
  const N = NAPPES[s];
  const a = vnoise(x / N.L + N.d, z / N.L - N.d) * 0.72 + vnoise((x * 3.3) / N.L - N.d, (z * 3.3) / N.L + N.d) * 0.28;
  return Math.min(1, pre * w * (smooth(N.seuil, N.seuil + 0.14, a) * massif(x, z) + SEMIS[s]));
}

// densités des cellules d'une tuile (n × n cellules, origine absolue ox, oz) : 5 octets par cellule ; null si vide
export function densitesEspeces(ox, oz, n) {
  const out = new Uint8Array(n * n * 5);
  let total = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      for (let s = 0; s < 5; s++) {
        const v = Math.round(densite(s, ox + (i + 0.5) * CELL, oz + (j + 0.5) * CELL) * 255);
        out[(j * n + i) * 5 + s] = v;
        total += v;
      }
    }
  }
  return total ? out : null;
}

// ------------------------------------------------------------------------------------------------- modèle
// Chargé une fois : géométries répétées (n copies à la suite, aInfo = rang de la copie, espèce) et image commune
export const modele = { pret: false, plantes: null, portraits: null, atlas: null, erreur: null };
let promesse = null;

export function chargerFleurs(url = '/modeles/fleurs.glb') {
  promesse ||= new GLTFLoader()
    .loadAsync(url)
    .then((g) => {
      const geo = (nom) => {
        const m = g.scene.getObjectByName(nom);
        if (!m?.geometry) throw new Error(`fleurs.glb : pas de « ${nom} »`);
        modele.atlas ||= m.material.map;
        return m.geometry;
      };
      modele.plantes = ESPECES.map((e, s) => repeter([{ geo: geo(e), n: PLEIN[s], s }]));
      modele.portraits = repeter(ESPECES.map((e, s) => ({ geo: geo(`${e}_loin`), n: LOIN[s], s })));
      // couleur lue telle quelle (comme les autres couleurs de l'herbe, déjà en sRGB dans le shader)
      modele.atlas.colorSpace = THREE.NoColorSpace;
      modele.atlas.anisotropy = 4;
      modele.atlas.needsUpdate = true;
      modele.pret = true;
    })
    .catch((e) => {
      modele.erreur = e;
      console.warn('fleurs des prés :', e);
    });
  return promesse;
}

// liste de { geo, n, s } → une géométrie indexée : n copies de chaque, à la suite
export function repeter(liste) {
  let nv = 0;
  let ni = 0;
  for (const { geo, n } of liste) {
    nv += geo.attributes.position.count * n;
    ni += geo.index.count * n;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const info = new Float32Array(nv * 2);
  const idx = new Uint32Array(ni);
  let v = 0;
  let k = 0;
  for (const { geo, n, s } of liste) {
    const P = geo.attributes.position;
    const N = geo.attributes.normal;
    const T = geo.attributes.uv;
    const I = geo.index;
    for (let c = 0; c < n; c++) {
      for (let q = 0; q < P.count; q++) {
        pos.set([P.getX(q), P.getY(q), P.getZ(q)], (v + q) * 3);
        nor.set([N.getX(q), N.getY(q), N.getZ(q)], (v + q) * 3);
        uv.set([T.getX(q), T.getY(q)], (v + q) * 2);
        info.set([c, s], (v + q) * 2);
      }
      for (let q = 0; q < I.count; q++) idx[k + q] = v + I.getX(q);
      v += P.count;
      k += I.count;
    }
  }
  return {
    position: new THREE.BufferAttribute(pos, 3),
    normal: new THREE.BufferAttribute(nor, 3),
    uv: new THREE.BufferAttribute(uv, 2),
    aInfo: new THREE.BufferAttribute(info, 2),
    index: new THREE.BufferAttribute(idx, 1),
    triangles: ni / 3,
  };
}

// ------------------------------------------------------------------------------------------------- shader
const especesVert = /* glsl */ `
${HERBE_COMMUN}
attribute vec2 aInfo;   // rang de la copie dans son espèce, espèce
attribute vec4 aDens;   // densité (0 à 1) des espèces 0 à 3 dans la cellule
attribute float aDens5; // densité de l'espèce 4
uniform vec4 uParts;    // plantes par cellule en pleine nappe, espèces 0 à 3, pour cet anneau
uniform float uParts5;
uniform float uGrand;   // agrandissement (anneau lointain, moins de plantes)
uniform float uEnRelief;  // 1 : plantes en relief ; 0 : portraits
varying vec2 vUv;
float pick(float s, vec4 a, float b) {
  return s < 0.5 ? a.x : s < 1.5 ? a.y : s < 2.5 ? a.z : s < 3.5 ? a.w : b;
}
void main() {
  float i = aInfo.x;
  float s = aInfo.y;
  float dens = pick(s, aDens, aDens5) * pick(s, uParts, uParts5);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (dens - i < 0.02) return;
  // place : suite R2 décalée par cellule et par espèce (tout préfixe reste bien réparti), un peu secouée
  vec2 cellId = floor(aCell * 0.5 + 0.5);
  vec2 jit = vec2(hash12(cellId * 1.53 + 41.0 + s * 7.13), hash12(cellId * 1.27 - 23.0 - s * 3.71));
  vec2 p = fract(vec2(0.5) + i * vec2(0.7548776662, 0.5698402910) + jit) - 0.5;
  p += (vec2(hash12(cellId * 2.9 + i * 0.41 + s), hash12(cellId * 2.1 - i * 0.59 - s)) - 0.5) * 0.3;
  vec2 local = clamp(aCell + 1.0 + p * 2.0, uTile, uTile + 64.0);
  vec2 lt = local - uTile;
  vec4 champ = texture(uChamp, (lt + 0.5) / 65.0);
  vec2 wxz = (modelMatrix * vec4(local.x, 0.0, local.y, 1.0)).xz;
  float d = ringDist(wxz);
  float keep = clamp(dens - i, 0.0, 1.0) * smoothstep(0.2, 0.55, champ.r) * (1.0 - smoothstep(uRings.z * 0.82, uRings.z, d));
  if (keep < 0.02) return;
  vec3 n0;
  float gy = groundH(lt, n0);
  vec4 base = modelMatrix * vec4(local.x, gy, local.y, 1.0);
  vec3 wA = base.xyz + uWorldOffset;
  keep *= 1.0 - smoothstep(0.25, 0.75, solNu(wA.xz, n0.y));
  float cut = texture(uCoupe, lt / 64.0 * (128.0 / 129.0) + 0.5 / 129.0).r;
  keep *= 1.0 - smoothstep(0.1, 0.5, cut);
  if (keep < 0.02) return;
  float r1 = hash12(cellId * 0.83 + i * 0.6180339 + s * 0.31);
  float r2 = hash12(cellId * 1.19 - i * 0.4142135 + 5.0 + s);
  float r3 = hash12(cellId * 2.71 + i * 0.7320508 + 1.0 - s);
  // taille : la tête dépasse l'herbe d'à côté (le lupin de beaucoup, le bouton d'or à peine) ; bord de nappe : plus
  // petites ; caméra au ras du pré : celles collées à l'objectif se font petites
  float herbeH = champ.g * 1.2;
  float cible = herbeH * pick(s, vec4(1.1, 1.05, 1.08, 1.45), 1.2) * (0.9 + 0.3 * r2) + 0.1;
  float hEsp = pick(s, vec4(${HAUTEURS.slice(0, 4).map((h) => h.toFixed(3)).join(', ')}), ${HAUTEURS[4].toFixed(3)});
  float ech = clamp(cible / hEsp, 0.8, 2.6);
  ech *= mix(0.6, 1.0, keep) * uGrand;
  if (s > 3.5) ech *= 1.25; // boutons d'or : la tête se voit au-dessus de l'herbe
  ech *= mix(0.35, 1.0, smoothstep(0.6, 2.4, distance(cameraPosition, base.xyz + vec3(0.0, 0.3, 0.0))));
  float a = r3 * 6.2831853;
  float ca = cos(a);
  float sa = sin(a);
  vec3 pl = position * ech;
  pl = vec3(ca * pl.x - sa * pl.z, pl.y, sa * pl.x + ca * pl.z);
  vec3 nl = vec3(ca * normal.x - sa * normal.z, normal.y, sa * normal.x + ca * normal.z);
  // la plante suit la pente à moitié, et penche un peu
  float H = max(pl.y, 0.0);
  // flexion : nulle au pied, pleine en tête (la tige plie, elle ne se couche pas)
  float hh = clamp(position.y / hEsp, 0.0, 1.0);
  hh *= hh;
  pl.xz += (n0.xz * 0.5 + (vec2(r1, r2) - 0.5) * 0.25) * H;
  vec3 wp = base.xyz + pl;
  // vent et pas : comme les brins (materiau.js), d'autant plus que la tige est haute
  vec2 wd = normalize(uWindDir + vec2(0.0001));
  wp += windOffset(base.xyz, 0.22 * H * hh, r1 * 6.0);
  wp.xz += wd * herbeOnde(wA.xz) * H * 0.14 * hh;
  vec2 pushV = vec2(0.0);
  float push = 0.0;
  for (int k = 0; k < 8; k++) {
    vec4 P = uPushers[k];
    if (P.z <= 0.0) continue;
    vec2 dp = base.xz - P.xy;
    float pk = smoothstep(P.z, 0.0, length(dp)) * P.w;
    pushV += normalize(dp + 0.0001) * pk;
    push = max(push, pk);
  }
  float pl2 = length(pushV);
  if (pl2 > 1.0) pushV /= pl2;
  wp.xz += pushV * H * 0.7 * hh;
  wp.y -= push * H * 0.35 * hh;
  // teintes : chaque plante un peu différente ; lupins roses ou lilas parmi les violets (épi seulement)
  vAlbedo = vec3(0.9 + 0.18 * r1);
  if (s > 2.5 && s < 3.5 && position.y > 0.33) {
    vAlbedo *= r2 > 0.72 ? vec3(1.45, 0.78, 1.0) : r2 > 0.55 ? vec3(1.2, 1.08, 1.12) : vec3(1.0);
  }
  vUv = uv;
  vT = clamp(position.y / 0.4, 0.0, 1.0);
  // portrait : éclairé comme le flanc d'une plante (normale vers la caméra, un peu levée) et un peu ombré par ses
  // propres feuilles ; tourné vers le ciel, il prenait tout le soleil et blanchissait
  vec3 versCam = cameraPosition - wp;
  versCam.y = 0.0;
  vNormalW = uEnRelief > 0.5 ? nl : normalize(normalize(versCam + vec3(0.0001)) + n0 * 0.9);
  if (uEnRelief < 0.5) vAlbedo *= 0.82;
  vShadow = shadow1(base.xyz + vec3(0.0, H, 0.0) + n0 * 0.05);
  vLantern = lanternLight(vec3(1.0), base.xyz, n0);
  vWorldPos = wp;
  vec4 mv = viewMatrix * applyCurve(vec4(wp, 1.0));
  vViewDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

// fragment commun de l'herbe (fleurs blanches), plus l'image commune : découpe, couleur, face vue de dos
function especesFragment() {
  let f = herbeFragment(false);
  const remplace = (a, b) => {
    if (f.split(a).length !== 2) throw new Error(`especes.js : « ${a} » introuvable dans herbeFragment`);
    f = f.replace(a, b);
  };
  remplace('varying float vT;', 'varying float vT;\nvarying vec2 vUv;\nuniform sampler2D uAtlas;\nuniform float uEnRelief;');
  remplace('void main() {', `${OR_VIF}void main() {`);
  remplace(
    'vec3 N = normalize(vNormalW);',
    `vec4 tx = texture(uAtlas, vUv);
  if (tx.a < 0.42) discard;
  vec3 N = normalize(vNormalW);
  // pétale vu de dos : sa normale se retourne ; un peu tirée vers le ciel (les fleurs ne s'éteignent pas de profil)
  if (uEnRelief > 0.5) N = normalize((gl_FrontFacing ? N : -N) + vec3(0.0, 0.45, 0.0));`,
  );
  remplace('vec3 alb = vAlbedo;', `vec3 alb = tx.rgb * vAlbedo;
  // pétales jaunes : même jaune d'or que les champs lointains (fleursLoin.js) ; trop clairs, ils sortaient crème
  float dor = smoothstep(0.5, 0.65, tx.r) * smoothstep(0.18, 0.34, min(tx.r, tx.g) - tx.b);
  alb = mix(alb, vec3(0.93, 0.93, 0.0) * mix(0.75, 1.0, tx.g), dor);`);
  remplace('col = applyFog(col, vViewDist, vWorldPos);', `if (dor > 0.0) col = mix(col, orVif(col), dor);
  col = applyFog(col, vViewDist, vWorldPos);`);
  return f;
}

// uniformes propres à un anneau (partagés par toutes les tuiles) : { uParts, uParts5, uGrand, uEnRelief }
export function uniformesAnneau() {
  return { uParts: { value: new THREE.Vector4() }, uParts5: { value: 0 }, uGrand: { value: 1 }, uEnRelief: { value: 1 } };
}

// réglage des anneaux pour une qualité
export function reglerAnneaux(U3, preset) {
  const f = ESPECES_PRESETS[preset] || ESPECES_PRESETS.medium;
  U3.forEach((u, r) => {
    const n = PLEIN.map((p, s) => Math.min(r ? LOIN[s] : p, p * f[r]));
    u.uParts.value.set(n[0], n[1], n[2], n[3]);
    u.uParts5.value = n[4];
    u.uEnRelief.value = r === 0 ? 1 : 0;
    u.uGrand.value = r === 2 ? 1.2 : 1;
  });
}

// mêmes uniformes que le matériau des brins de la tuile (textures comprises, par référence)
export function especesMaterial(herbe, uAnneau) {
  return new THREE.ShaderMaterial({
    name: 'fleurs-des-pres',
    glslVersion: THREE.GLSL3,
    uniforms: { ...herbe.uniforms, ...uAnneau, uAtlas: { value: modele.atlas } },
    vertexShader: especesVert,
    fragmentShader: especesFragment(),
    side: THREE.DoubleSide,
  });
}

// Densités (0 à 255) des cellules du palier p de l'espèce s, bornes comprises ; f : part de PLEIN de la qualité. Le shader
// garde la plante i si densité × places − i ≥ 0,02
export function bornesPlantes(s, p, f) {
  const places = Math.min(PLEIN[s], PLEIN[s] * f);
  const n = PALIERS_PLANTES.map((part) => Math.ceil(PLEIN[s] * part));
  const utiles = (v) => Math.ceil((v / 255) * places - 0.02 + 1e-6);
  let a = 1;
  while (a <= 255 && utiles(a) <= (p + 1 < n.length ? n[p + 1] : 0)) a++;
  let b = 255;
  while (b > 0 && p > 0 && utiles(b) > n[p]) b--;
  return [a, b];
}

// maillage d'un anneau d'une tuile, sur la géométrie répétée g ; copies : nombre de plantes dessinées sur `total`
export function especesMaillage(g, mat, cellules, nom, copies = 1, total = 1) {
  const geo = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'aInfo']) geo.setAttribute(k, g[k]);
  geo.setIndex(g.index);
  geo.setDrawRange(0, (g.index.count / total) * Math.ceil(copies));
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(cellules * 2), 2);
  const aDens = new THREE.InstancedBufferAttribute(new Uint8Array(cellules * 4), 4, true);
  const aDens5 = new THREE.InstancedBufferAttribute(new Uint8Array(cellules), 1, true);
  for (const a of [aCell, aDens, aDens5]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCell', aCell);
  geo.setAttribute('aDens', aDens);
  geo.setAttribute('aDens5', aDens5);
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = nom;
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, geo, aCell, aDens, aDens5 };
}

// remplit un maillage avec les cellules de la liste (x, z à la suite) où l'espèce s (ou l'une d'elles si s < 0)
// pousse ; dens : densités de la tuile, nC : cellules par côté, x0, z0 : coin de la tuile ; bornes : densités
// gardées de l'espèce s (bornesPlantes). Rend le nombre de cellules
export function remplir(R, list, dens, nC, x0, z0, s, [min, max] = [1, 255]) {
  let k = 0;
  const C = R.aCell.array;
  const D = R.aDens.array;
  const D5 = R.aDens5.array;
  for (let q = 0; q < list.length && k < D5.length; q += 2) {
    const c = (((list[q + 1] - z0) / CELL) * nC + (list[q] - x0) / CELL) * 5;
    if (s >= 0 ? dens[c + s] < min || dens[c + s] > max : !(dens[c] | dens[c + 1] | dens[c + 2] | dens[c + 3] | dens[c + 4])) continue;
    C[k * 2] = list[q];
    C[k * 2 + 1] = list[q + 1];
    D.set(dens.subarray(c, c + 4), k * 4);
    D5[k] = dens[c + 4];
    k++;
  }
  for (const a of [R.aCell, R.aDens, R.aDens5]) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, k * a.itemSize);
    a.needsUpdate = k > 0;
  }
  R.geo.instanceCount = k;
  R.mesh.visible = k > 0;
  return k;
}

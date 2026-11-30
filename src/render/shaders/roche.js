// ROCHE DES FALAISES (chantier « falaises », 28/11/2026) : matière des parois raides du terrain, en grès
// stratifié. Inclus par la branche TERRAIN du shader toon (materials.js) ; les corniches et les blocs de
// world/relief/falaises.js sont dessinés avec le même matériau que le terrain, donc avec la même roche.
//
// Principes :
//  - aucune coordonnée ne dépend de la normale du pixel (c'était la cause du « veinage de bois » : un bruit
//    lu à dot(position absolue, axe tiré de la normale) tourbillonne dès que la normale bouge) : deux
//    projections fixes (parois tournées vers ±X : u = z ; vers ±Z : u = x), dont on mêle les RÉSULTATS ;
//  - strates : coordonnée s = altitude + gauchissement doux (somme de trois sinus et d'une pente, le même
//    calcul en JavaScript, falWarp, pour que les corniches tombent sur les joints des bancs) ;
//  - bancs de FAL.banc m, diaclases verticales (colonnes de 2,2 à 6 m, décalées d'un banc à l'autre),
//    sous-caves au bas de chaque banc, formations (3 bancs) de teintes différentes, lisibles de loin ;
//  - relief d'ombrage ANALYTIQUE (différences finies du profil, pas de dérivées d'écran : on peut sauter les
//    pixels hors paroi) ; grain par une texture pavable générée au chargement (DataTexture, mipmaps), lue à
//    un niveau choisi d'après l'empreinte du pixel ; les détails plus fins que l'empreinte s'effacent vers
//    leur moyenne : aucun crénelage de loin.
import * as THREE from 'three';
import { U } from '../../core/globals.js';

// constantes partagées avec world/relief/falaises.js
export const FAL = {
  banc: 3.4, // épaisseur d'un banc (m)
  formation: 3, // bancs par formation (teinte)
  // gauchissement des strates : [amplitude (m), longueur d'onde (m), direction (rad), phase]
  ondes: [
    [5.0, 230, 0.35, 1.3],
    [2.4, 97, 2.1, 4.2],
    [1.1, 41, -0.9, 0.6],
  ],
  pente: [0.012, -0.006], // pendage des couches (m par m)
  // épaisseur variable des bancs : la strate s est remappée par une fonction croissante (pente de 0,39 à
  // 1,6 : bancs de 2,1 à 8,6 m), le même calcul en JavaScript (falStrate, falStrateInv)
  strate: [
    [0.9, 0.37, 0.0],
    [0.3, 0.91, 1.7],
  ],
  texM: 4, // la texture de grain couvre 4 m
};

// strate remappée (bancs d'épaisseur variable) et son inverse (bissection : la fonction est croissante)
export function falStrate(s) {
  let r = s;
  for (const [a, k, p] of FAL.strate) r += a * Math.sin(k * s + p);
  return r;
}
export function falStrateInv(r) {
  let lo = r - 1.3;
  let hi = r + 1.3;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (falStrate(m) < r) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

const _o = FAL.ondes.map(([a, l, d, p]) => {
  const f = (2 * Math.PI) / l;
  return { a, dx: Math.cos(d) * f, dz: Math.sin(d) * f, p };
});

// gauchissement (m) des strates au point (x, z) absolu : s = y + falWarp(x, z)
export function falWarp(x, z) {
  let s = FAL.pente[0] * x + FAL.pente[1] * z;
  for (const o of _o) s += o.a * Math.sin(x * o.dx + z * o.dz + o.p);
  return s;
}

const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
const warpGLSL = _o.map((o) => `${f(o.a)} * sin(dot(p, vec2(${f(o.dx)}, ${f(o.dz)})) + ${f(o.p)})`).join(' + ');
const gradGLSL = _o.map((o) => `${f(o.a)} * cos(dot(p, vec2(${f(o.dx)}, ${f(o.dz)})) + ${f(o.p)}) * vec2(${f(o.dx)}, ${f(o.dz)})`).join(' + ');

// --- texture de grain : pavable, 256², rg = pente du relief (0,5 = plat), b = hauteur, a = fissures -------
function hashI(i, j, s) {
  let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function bruitPavable(x, y, L, s) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const su = u * u * (3 - 2 * u);
  const sv = v * v * (3 - 2 * v);
  const m = (a) => ((a % L) + L) % L;
  const a = hashI(m(i), m(j), s);
  const b = hashI(m(i + 1), m(j), s);
  const c = hashI(m(i), m(j + 1), s);
  const d = hashI(m(i + 1), m(j + 1), s);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
export function grainRoche(N = 256) {
  const H = new Float32Array(N * N);
  const C = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const px = x / N;
      const py = y / N;
      // grain : bosses (4 octaves) ; strates fines à peine marquées (rides horizontales)
      let h = 0;
      let amp = 0.5;
      for (const L of [4, 8, 16, 32]) {
        h += amp * bruitPavable(px * L, py * L, L, L);
        amp *= 0.5;
      }
      h += 0.06 * Math.sin((py * 9 + bruitPavable(px * 4, py * 4, 4, 7) * 0.6) * Math.PI * 2);
      // fissures : lignes de crête d'un bruit (1 − |2n − 1|), fines et rares
      const n = bruitPavable(px * 6, py * 6, 6, 11) * 0.7 + bruitPavable(px * 12, py * 12, 12, 13) * 0.3;
      const fis = Math.max(0, 1 - Math.abs(2 * n - 1) * 9);
      C[y * N + x] = fis;
      H[y * N + x] = h - fis * 0.12;
    }
  }
  const data = new Uint8Array(N * N * 4);
  const at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      const gx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * N * 0.04;
      const gy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * N * 0.04;
      data[k * 4] = Math.max(0, Math.min(255, Math.round(128 + gx * 127)));
      data[k * 4 + 1] = Math.max(0, Math.min(255, Math.round(128 + gy * 127)));
      data[k * 4 + 2] = Math.max(0, Math.min(255, Math.round(H[k] * 255)));
      data[k * 4 + 3] = Math.round(C[k] * 255);
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// Uniformes, ajoutés aux uniformes communs U au chargement de ce module (materials.js l'importe : tout
// matériau toon créé ensuite les reçoit, comme les autres uniformes de U)
//   uFalaises.x : force (0 = état d'origine, 1 = roche stratifiée)
//   uFalZone : centre (x, z absolus), rayon et fondu (m) de la zone traitée (prototype : une paroi)
export const FAL_U = {
  uFalaises: { value: new THREE.Vector4(0, 0, 0, 0) },
  uFalZone: { value: new THREE.Vector4(0, 0, 1e9, 1) },
  uFalTex: { value: grainRoche() },
};
Object.assign(U, FAL_U);

export const ROCHE_FALAISE = /* glsl */ `
uniform vec4 uFalaises;
uniform vec4 uFalZone;
uniform sampler2D uFalTex;
// part de la roche des falaises au pixel (rugosité du rendu réaliste)
float falW = 0.0;
float falWarp(vec2 p) {
  return dot(p, vec2(${f(FAL.pente[0])}, ${f(FAL.pente[1])})) + ${warpGLSL};
}
vec2 falWarpGrad(vec2 p) {
  return vec2(${f(FAL.pente[0])}, ${f(FAL.pente[1])}) + ${gradGLSL};
}
// relief d'un banc, le long de la paroi (u) et dans les strates (s) : renvoie sa pente ANALYTIQUE (dh/du,
// dh/ds, sans m de hauteur : seule la pente sert à l'ombrage ; une évaluation au lieu de trois) ; joint :
// diaclase ; sous : sous-cave au bas du banc ; bid : tirage du bloc ; fin : part des détails fins (0 au loin)
float falStrate(float s) {
  return s + ${FAL.strate.map(([a, k, p]) => `${f(a)} * sin(${f(k)} * s + ${f(p)})`).join(' + ')};
}
float falStrateD(float s) {
  return 1.0 + ${FAL.strate.map(([a, k, p]) => `${f(a * k)} * cos(${f(k)} * s + ${f(p)})`).join(' + ')};
}
// dérivée de smoothstep(a, b, x) en x
float falSsD(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0, 1.0);
  return 6.0 * t * (1.0 - t) / (b - a);
}
vec2 falH(float u, float s, float fin, out float joint, out float sous, out float bid) {
  float fs = falStrate(s) / ${f(FAL.banc)};
  float dpds = falStrateD(s) / ${f(FAL.banc)};
  float k = floor(fs);
  float p = fract(fs);
  // colonnes de 3 à 9 m ; diaclase ondulée, présente une fois sur deux, de largeur variable
  float W = 3.0 + 6.0 * hash12(vec2(k, 3.7));
  float ph = hash12(vec2(k, 2.2)) * 6.28;
  float uo = u + 0.14 * sin(s * 2.3 + ph) + 0.06 * sin(s * 7.1 + k);
  float duods = 0.322 * cos(s * 2.3 + ph) + 0.426 * cos(s * 7.1 + k);
  float fu = (uo + hash12(vec2(k, 9.1)) * W) / W;
  float c = floor(fu);
  float q = fract(fu);
  float dj = min(q, 1.0 - q) * W;
  float jc = q < 0.5 ? c : c + 1.0;
  float larg = 0.06 + 0.16 * hash12(vec2(jc, k + 8.3));
  float ex = fin * step(hash12(vec2(jc, k * 3.1 + 0.7)), 0.5);
  joint = (1.0 - smoothstep(larg, larg + 0.2, dj)) * ex;
  float djoint = -falSsD(larg, larg + 0.2, dj) * (q < 0.5 ? 1.0 : -1.0) * ex;
  // sous-cave au bas du banc, plus ou moins creusée selon le bloc
  sous = (1.0 - smoothstep(0.0, 0.16, p)) * (0.4 + 0.6 * hash12(vec2(c, k + 2.9)));
  bid = hash12(vec2(k * 7.0 + 1.3, c));
  float b0 = smoothstep(0.0, 0.2, p);
  float b1 = 1.0 - 0.35 * smoothstep(0.72, 1.0, p);
  float dbombe = falSsD(0.0, 0.2, p) * b1 - b0 * 0.35 * falSsD(0.72, 1.0, p);
  float hc = hash12(vec2(c, k + 4.0));
  // h = 0,32 bombé − 0,3 joint + facettes (pentes du bloc dans les deux sens)
  float dhdu = -0.3 * djoint + (bid - 0.5) * 0.34 * fin / W;
  float dhdp = 0.32 * dbombe + (hc - 0.5) * 0.22 * fin;
  return vec2(dhdu, dhdu * duods + dhdp * dpds);
}
// albedo0 : couleur peinte avant les retouches de falaise de la branche TERRAIN ; neige : masque de neige
void falaiseRoche(inout vec3 albedo, inout vec3 N, vec3 albedo0, vec3 wA, vec3 V, float dist, float neige) {
  float zone = 1.0 - smoothstep(uFalZone.z, uFalZone.z + uFalZone.w, length(wA.xz - uFalZone.xy));
  float raide = 1.0 - smoothstep(0.72, 0.9, N.y);
  float w = uFalaises.x * zone * raide * (1.0 - neige) * smoothstep(1.5, 4.0, wA.y);
  falW = w;
  if (w < 0.002) return;
  float s = wA.y + falWarp(wA.xz);
  vec2 gw = falWarpGrad(wA.xz);
  vec3 gs = vec3(gw.x, 1.0, gw.y);
  // poids des deux projections (résultats mêlés, jamais les coordonnées)
  vec2 tw = pow(abs(N.xz) + 1e-3, vec2(8.0));
  tw /= tw.x + tw.y;
  // empreinte d'un pixel sur la paroi (m) : les détails plus fins s'effacent
  float fp = dist * 0.0013 / max(abs(dot(N, V)), 0.25);
  float fin = 1.0 - smoothstep(0.18, 0.6, fp);
  float moyen = 1.0 - smoothstep(0.7, 1.8, fp);
  // chaque projection n'est calculée que si son poids compte (au-delà de 5 %) : une seule sur la plupart
  // des pixels ; le grain fin (1,3 m) seulement de près ; coulées : une octave
  float lod = log2(max(fp, 1e-4) / ${f(FAL.texM / 256)});
  float lod2 = lod + ${f(Math.log2(FAL.texM / 1.3))};
  vec3 gr = vec3(0.0);
  vec4 t1 = vec4(0.5, 0.5, 0.5, 0.0);
  vec4 t2 = vec4(0.5, 0.5, 0.5, 0.0);
  float jX = 0.0, sX = 0.0, bX = 0.5, jZ = 0.0, sZ = 0.0, bZ = 0.5, cX = 0.0, cZ = 0.0;
  if (tw.x > 0.05 && moyen > 0.02) {
    vec2 dX = falH(wA.z, s, fin, jX, sX, bX);
    gr += (dX.x * vec3(0.0, 0.0, 1.0) + dX.y * gs) * tw.x * moyen;
    vec4 t = textureLod(uFalTex, vec2(wA.z, s) / ${f(FAL.texM)}, lod);
    gr += ((t.r - 0.5) * vec3(0.0, 0.0, 1.0) + (t.g - 0.5) * gs) * 0.9 * tw.x;
    t1 += (t - vec4(0.5, 0.5, 0.5, 0.0)) * tw.x;
    if (fin > 0.25) {
      vec4 t = textureLod(uFalTex, vec2(wA.z, s) / 1.3 + 0.37, lod2);
      gr += ((t.r - 0.5) * vec3(0.0, 0.0, 1.0) + (t.g - 0.5) * gs) * 0.5 * fin * tw.x;
      t2 += (t - vec4(0.5, 0.5, 0.5, 0.0)) * tw.x;
    }
    cX = vnoise(vec2(wA.z * 0.45, s / 15.0));
  }
  if (tw.y > 0.05 && moyen > 0.02) {
    vec2 dZ = falH(wA.x, s, fin, jZ, sZ, bZ);
    gr += (dZ.x * vec3(1.0, 0.0, 0.0) + dZ.y * gs) * tw.y * moyen;
    vec4 t = textureLod(uFalTex, vec2(wA.x, s) / ${f(FAL.texM)}, lod);
    gr += ((t.r - 0.5) * vec3(1.0, 0.0, 0.0) + (t.g - 0.5) * gs) * 0.9 * tw.y;
    t1 += (t - vec4(0.5, 0.5, 0.5, 0.0)) * tw.y;
    if (fin > 0.25) {
      vec4 t = textureLod(uFalTex, vec2(wA.x, s) / 1.3 + 0.37, lod2);
      gr += ((t.r - 0.5) * vec3(1.0, 0.0, 0.0) + (t.g - 0.5) * gs) * 0.5 * fin * tw.y;
      t2 += (t - vec4(0.5, 0.5, 0.5, 0.0)) * tw.y;
    }
    cZ = vnoise(vec2(wA.x * 0.45, s / 15.0));
  }
  vec3 Nb = normalize(N - (gr - dot(gr, N) * N));
  // couleur : formations (3 bancs) en grès chaud, sable pâle ou rosé ; plus froid en altitude ; roche givrée
  // (couleur peinte froide du biome) en pierre gris bleuté
  const vec3 LF = vec3(0.299, 0.587, 0.114);
  float sr = falStrate(s);
  float hf = hash12(vec2(floor(sr / ${f(FAL.banc * FAL.formation)}), 1.7));
  vec3 gres = mix(vec3(0.8, 0.6, 0.44), vec3(0.89, 0.8, 0.67), smoothstep(0.3, 0.7, hf));
  gres = mix(gres, vec3(0.83, 0.64, 0.55), step(0.86, hf));
  gres = mix(gres, vec3(0.64, 0.51, 0.42), step(hf, 0.14));
  float altR = wA.y + (vnoise(wA.xz / 60.0) - 0.5) * 50.0;
  gres = mix(gres, gres * vec3(0.93, 0.95, 1.04) + vec3(0.0, 0.01, 0.03), smoothstep(90.0, 210.0, altR));
  float froid = smoothstep(0.0, 0.07, albedo0.b - albedo0.r);
  vec3 roc = mix(gres, mix(vec3(0.71, 0.73, 0.79), vec3(0.81, 0.83, 0.88), hf), froid);
  // valeur par banc et par bloc, grain
  roc *= 0.91 + 0.13 * hash12(vec2(floor(sr / ${f(FAL.banc)}), 5.3));
  roc *= mix(1.0, 0.93 + 0.12 * (bX * tw.x + bZ * tw.y), fin);
  roc *= 0.9 + 0.2 * t1.b;
  // cavités : diaclases et sous-caves plus sombres et plus froides ; fissures fines de la texture
  float joint = jX * tw.x + jZ * tw.y;
  float sous = (sX * tw.x + sZ * tw.y) * moyen;
  float cav = max(joint * 0.55, sous * 0.38) + t2.a * 0.25 * fin;
  roc = mix(roc, roc * vec3(0.55, 0.53, 0.56), cav);
  // coulées sombres sous les bancs (traînées verticales de 1 à 3 m, sur 10 à 20 m) ; fondues au loin
  float coulee = smoothstep(0.55, 0.85, cX * tw.x + cZ * tw.y) * mix(0.35, 1.0, moyen);
  roc *= mix(vec3(1.0), vec3(0.8, 0.79, 0.8), coulee * (1.0 - froid * 0.6));
  // replats des bancs (relief tourné vers le ciel) : touffes d'herbe sèche ou poudre de givre
  float dessus = smoothstep(0.45, 0.75, Nb.y) * smoothstep(0.35, 0.7, vnoise(wA.xz * 0.6 + s));
  roc = mix(roc, mix(vec3(0.55, 0.6, 0.38), vec3(0.9, 0.92, 0.96), froid), dessus * 0.55 * moyen);
  // la valeur peinte de la zone garde un peu la main
  roc *= clamp(dot(albedo0, LF) / 0.62, 0.88, 1.08);
  albedo = mix(albedo, roc, w);
  N = normalize(mix(N, Nb, w));
}
`;

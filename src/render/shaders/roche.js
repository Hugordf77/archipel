// ROCHE DES MONTAGNES (17/12/2026, demande de l'utilisateur : « travaille surtout les roches ») : matière de toutes les
// pentes raides du terrain. Inclus par la branche TERRAIN du shader toon (materials.js) ; les rochers de paroi et les
// corniches de world/relief/ sont dessinés avec le même matériau, donc avec la même roche. Remplace le grès en bancs
// du prototype (28/11/2026, une seule paroi), dont les joints faisaient un mur de briques.
//
//  - une image de roche éclatée (pente et ton), lue à trois tailles à la fois : grain de 1,7 m de près, pans de 7 et
//    27 m, versants de 150 m au loin. Réductions (mipmaps) : ni moiré ni scintillement à aucune distance ;
//  - trois projections fixes (X, Y, Z), dont on mêle les RÉSULTATS : aucune coordonnée ne dépend de la normale du pixel
//    (c'était la cause du « veinage de bois » des montagnes) ;
//  - lits de couleur larges, gauchis (falWarp, le même calcul en JavaScript) ; coulées, mousse ou givre sur les replats ;
//  - lisière avec l'herbe découpée par le relief de la pierre.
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

// --- image de la roche (scripts/modeles/roche/falaise.py) : sans raccord, 1 024², rg = pente du relief, b = ton.
// Une texture neutre (plate, 1 px) tient la place jusqu'à son arrivée, et dans les tests
export const RELIEF_FALAISE = 2 / 0.36 / 2; // pente vraie = (rg * 2 - 1) * RELIEF_FALAISE (GAIN du script)
function imageRoche(u) {
  const neutre = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat);
  neutre.needsUpdate = true;
  u.value = neutre;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return u;
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  new THREE.TextureLoader().load(`${base}textures/matieres/falaise.jpg`, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
    u.value = t;
  });
  return u;
}

// Uniformes, ajoutés aux uniformes communs U au chargement de ce module (materials.js l'importe : tout
// matériau toon créé ensuite les reçoit, comme les autres uniformes de U)
//   uFalaises.x : force (0 = état d'origine, 1 = roche de montagne)
export const FAL_U = {
  uFalaises: { value: new THREE.Vector4(0, 0, 0, 0) },
  uFalTex: imageRoche({ value: null }),
};
Object.assign(U, FAL_U);

export const ROCHE_FALAISE = /* glsl */ `
uniform vec4 uFalaises;
uniform sampler2D uFalTex;
// part de la roche des montagnes au pixel (rugosité du rendu réaliste)
float falW = 0.0;
float falWarp(vec2 p) {
  return dot(p, vec2(${f(FAL.pente[0])}, ${f(FAL.pente[1])})) + ${warpGLSL};
}
// une projection : pente (xy) et ton (z) de la roche, trois tailles d'éclats à la fois. p : place sur le plan (m),
// dx, dy : ses dérivées d'écran ; pres : part du grain (1 au pied, 0 au loin) ; loin : part des grands pans
vec3 falLire(vec2 p, vec2 dx, vec2 dy, float pres, float loin) {
  // pans de 5 m et dalles ; tournée et à une taille sans rapport simple, la seconde lecture casse la répétition
  vec3 a = textureGrad(uFalTex, p / vec2(27.0, 33.0), dx / vec2(27.0, 33.0), dy / vec2(27.0, 33.0)).rgb - 0.5;
  const mat2 R = mat2(0.829, 0.559, -0.559, 0.829);
  vec3 b = textureGrad(uFalTex, R * p / 7.3 + 0.37, R * dx / 7.3, R * dy / 7.3).rgb - 0.5;
  b.xy = b.xy * R;
  vec3 r = vec3(a.xy * 1.0 + b.xy * 0.6, a.z * 1.0 + b.z * 0.7);
  if (pres > 0.0) {
    vec3 c = textureGrad(uFalTex, p / 1.7 + 0.71, dx / 1.7, dy / 1.7).rgb - 0.5;
    r += vec3(c.xy * 0.4, c.z * 0.45) * pres;
  }
  if (loin > 0.0) {
    vec3 c = textureGrad(uFalTex, p / vec2(150.0, 190.0) + 0.13, dx / vec2(150.0, 190.0), dy / vec2(150.0, 190.0)).rgb - 0.5;
    r += vec3(c.xy * 0.85, c.z * 0.9) * loin;
  }
  return r;
}
// albedo0 : couleur peinte avant les retouches de falaise de la branche TERRAIN ; herbe : part de l'herbe
// (0 à 1) ; neige : masque de neige
void falaiseRoche(inout vec3 albedo, inout vec3 N, vec3 albedo0, float herbe, vec3 wA, float dist, float neige) {
  vec3 px = dFdx(wA);
  vec3 py = dFdy(wA);
  falW = 0.0;
  if (uFalaises.x < 0.5) return;
  // où : les pentes raides, et dès 5° les plaques peintes en pierre (ni herbe ni couleur vive ; au-dessus de 5 à 10 m,
  // loin du sable), qui faisaient des draps blancs au pied et en haut des parois
  const vec3 LF = vec3(0.299, 0.587, 0.114);
  float mx = max(albedo0.r, max(albedo0.g, albedo0.b));
  float sat = (mx - min(albedo0.r, min(albedo0.g, albedo0.b))) / max(mx, 1e-3);
  // entre l'herbe et la pierre, la couleur peinte passe par un vert-de-gris ni assez vert ni assez gris : il restait nu,
  // en liseré plat autour de chaque paroi (21/12/2026). La pierre va jusqu'à l'herbe ; ni la terre ni les prés dorés
  float passage = smoothstep(-0.07, -0.03, albedo0.g - max(albedo0.r, albedo0.b)) * (1.0 - smoothstep(0.5, 0.6, sat));
  float pierre = (1.0 - herbe) * max(max(1.0 - smoothstep(0.2, 0.3, sat), smoothstep(0.02, 0.2, herbe)), passage) * smoothstep(5.0, 10.0, wA.y);
  float raide = 1.0 - smoothstep(0.72, 0.9, N.y);
  raide = max(raide, pierre * (1.0 - 0.45 * smoothstep(0.985, 0.999, N.y)));
  // la neige ne tient pas sur une paroi : la roche y perce (les pics blancs au loin étaient lisses comme du plâtre)
  if (neige > 0.0) neige *= smoothstep(0.42, 0.68, N.y + (vnoise(wA.xz / 23.0 + wA.y / 31.0) - 0.5) * 0.3);
  raide *= smoothstep(1.2, 3.5, wA.y) * (1.0 - neige);
  // lave vive (aplat orange très saturé) : jamais recouverte de pierre, même sur un flanc raide
  raide *= 1.0 - smoothstep(0.6, 0.72, sat);
  if (raide < 0.01) return;
  // trois plans fixes, pesés par la normale (les résultats sont mêlés, jamais les coordonnées)
  vec3 tw = pow(abs(N) + 1e-3, vec3(6.0));
  tw /= tw.x + tw.y + tw.z;
  tw = max(tw - 0.06, 0.0);
  tw /= tw.x + tw.y + tw.z;
  float pres = 1.0 - smoothstep(25.0, 70.0, dist);
  float loin = smoothstep(90.0, 420.0, dist);
  vec3 gr = vec3(0.0);
  float ton = 0.0;
  float coul = 0.0;
  if (tw.x > 0.0) {
    vec3 t = falLire(wA.zy, px.zy, py.zy, pres, loin);
    gr += vec3(0.0, t.y, t.x) * tw.x;
    ton += t.z * tw.x;
    coul += vnoise(vec2(wA.z * 0.31, wA.y / 26.0)) * tw.x;
  }
  if (tw.z > 0.0) {
    vec3 t = falLire(wA.xy + 11.3, px.xy, py.xy, pres, loin);
    gr += vec3(t.x, t.y, 0.0) * tw.z;
    ton += t.z * tw.z;
    coul += vnoise(vec2(wA.x * 0.31, wA.y / 26.0)) * tw.z;
  }
  if (tw.y > 0.0) {
    vec3 t = falLire(wA.xz + 5.7, px.xz, py.xz, pres, loin);
    gr += vec3(t.x, 0.0, t.y) * tw.y;
    ton += t.z * tw.y;
  }
  // lisière : l'herbe tient dans les creux, les bosses de pierre percent (bord déchiqueté, pas un fondu)
  float w = smoothstep(0.42, 0.58, raide + ton * 1.1 * (1.0 - raide * raide));
  falW = w;
  if (w < 0.002) return;
  gr *= 2.0 * ${f(RELIEF_FALAISE)} * 0.62;
  vec3 Nb = normalize(N - (gr - dot(gr, N) * N));
  // couleur : gris chaud, lits plus ocre ou plus pâles (larges, sans ligne nette), plus froide en altitude ; le biome
  // garde sa teinte (pierre mauve du volcan, bleutée de la glace)
  float s = wA.y + falWarp(wA.xz);
  float lit = vnoise(vec2(s / 11.0, 3.7)) * 0.65 + vnoise(vec2(s / 3.9, 8.1)) * 0.35;
  vec3 roc = mix(vec3(0.50, 0.43, 0.36), vec3(0.67, 0.61, 0.53), smoothstep(0.25, 0.75, lit));
  roc = mix(roc, vec3(0.60, 0.48, 0.37), smoothstep(0.6, 0.8, vnoise(wA.xz / 47.0 + s / 31.0)) * 0.55);
  roc = mix(roc, dot(roc, LF) * vec3(0.99, 1.0, 1.05), smoothstep(60.0, 190.0, wA.y) * 0.6);
  vec3 biome = albedo0 / max(dot(albedo0, LF), 0.05);
  roc = mix(roc, dot(roc, LF) * biome, pierre * 0.45);
  roc *= clamp(dot(albedo0, LF) / 0.6, 0.85, 1.12);
  // basalte (sol peint très sombre, flancs du volcan) : la roche garde ce ton sombre, avec ses lits
  float basalte = smoothstep(0.34, 0.22, dot(albedo0, LF));
  roc = mix(roc, albedo0 * (0.85 + 0.35 * lit), basalte * 0.85);
  // coulées sombres, creux, arêtes
  roc *= mix(vec3(1.0), vec3(0.72, 0.71, 0.73), smoothstep(0.55, 0.85, coul) * (1.0 - tw.y));
  roc *= clamp(1.0 + ton * 1.7, 0.35, 1.5);
  // replats : mousse et herbe rase, ou poudre de givre
  float froid = smoothstep(0.02, 0.08, albedo0.b - albedo0.r);
  froid = max(froid, smoothstep(150.0, 210.0, wA.y) * (1.0 - basalte)); // plus de mousse à l'altitude des neiges
  float dessus = smoothstep(0.68, 0.9, Nb.y + ton * 0.3) * smoothstep(0.35, 0.65, vnoise(wA.xz / 6.5 + 2.3));
  roc = mix(roc, mix(vec3(0.30, 0.36, 0.17), vec3(0.86, 0.89, 0.94), froid), dessus * 0.65);
  albedo = mix(albedo, roc, w);
  N = normalize(mix(N, Nb, w));
}
`;

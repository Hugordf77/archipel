// LITIÈRE DU BOIS (23/12/2026) : aiguilles, brindilles et humus cuits dans Blender (scripts/modeles/sousbois), posés sur le
// terrain sous le couvert des sapins (world/sapins/couvert.js). Incluse par la branche TERRAIN du shader toon, avant les sentiers.
//  - deux couches (épaisse, clairsemée) mêlées par plaques, la plus haute l'emporte ; deux lectures tournées de chacune ;
//  - bord rongé par le relief : les aiguilles s'avancent dans l'herbe, sans trait ;
//  - contact : le sol s'assombrit au pied des racines, des mousses et des plantes (vert de la carte).
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { BOITE, couvert } from '../../world/sapins/couvert.js';
import { PLANTES } from '../../world/sapins/sousbois.gen.js';

// m : le carreau cuit en fait 2 (scripts/modeles/sousbois/blender/cases.py) ; agrandi, pour que les aiguilles, plus fines qu'un
// pixel à hauteur de jeu, se lisent encore
const COTE = 3.2;
const PAS = 0.25; // m, carte du couvert et des contacts
// ombre de contact : rayon (m, à l'échelle 1) et force
const CONTACT = { mousse0: [0.2, 0.5], mousse1: [0.32, 0.5], mousse2: [0.42, 0.45], mousse3: [0.48, 0.5], mousse4: [0.68, 0.5], fougere: [0.5, 0.55], myrtille: [0.36, 0.6], cepe: [0.2, 0.5], girolle: [0.14, 0.45], amanite: [0.17, 0.45] };

export function carteCouvert() {
  const [x0, z0, x1, z1] = BOITE;
  const w = Math.round((x1 - x0) / PAS) + 1;
  const h = Math.round((z1 - z0) / PAS) + 1;
  const data = new Uint8Array(w * h * 2);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[(j * w + i) * 2] = Math.round(255 * couvert(x0 + i * PAS, z0 + j * PAS));
  const tache = (x, z, r, f) => {
    for (let j = Math.max(0, Math.ceil((z - r - z0) / PAS)); j <= Math.min(h - 1, (z + r - z0) / PAS); j++) {
      for (let i = Math.max(0, Math.ceil((x - r - x0) / PAS)); i <= Math.min(w - 1, (x + r - x0) / PAS); i++) {
        const t = 1 - Math.hypot(x0 + i * PAS - x, z0 + j * PAS - z) / r;
        const k = (j * w + i) * 2 + 1;
        if (t > 0) data[k] = Math.max(data[k], 255 * f * t * t * (3 - 2 * t));
      }
    }
  };
  for (const [nom, l] of Object.entries(PLANTES)) for (const [x, z, cap, sc] of l) {
    if (nom.startsWith('racine')) {
      const L = [0.8, 1.45, 1.6, 2][+nom.at(-1)] * sc;
      for (let d = 0; d <= L; d += 0.2) tache(x + Math.cos(cap) * d, z - Math.sin(cap) * d, 0.42 - (0.14 * d) / L, 0.6);
    } else {
      const c = CONTACT[nom] || CONTACT[nom.slice(0, -1)];
      if (c) tache(x, z, Math.max(c[0] * sc * 1.2, 0.26), c[1]);
    }
  }
  return { data, w, h };
}

const c = carteCouvert();
const carte = new THREE.DataTexture(c.data, c.w, c.h, THREE.RGFormat, THREE.UnsignedByteType);
carte.minFilter = carte.magFilter = THREE.LinearFilter;
carte.unpackAlignment = 1;
carte.needsUpdate = true;

// pile de deux couches : un pixel neutre en attendant les images (et dans les tests)
function pile(nom, neutre) {
  const t = new THREE.DataArrayTexture(new Uint8Array([...neutre, ...neutre]), 1, 1, 2);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return { value: t };
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  const lire = (k) => new Promise((ok, non) => {
    const img = new Image();
    img.onload = () => {
      const cv = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      ok(g.getImageData(0, 0, img.width, img.height));
    };
    img.onerror = () => non(new Error(`litiere-${nom}-${k}.jpg`));
    img.src = `${base}textures/matieres/litiere-${nom}-${k}.jpg`;
  });
  Promise.all([lire(0), lire(1)]).then(([a, b]) => {
    const data = new Uint8Array(a.data.length * 2);
    data.set(a.data);
    data.set(b.data, a.data.length);
    t.dispose(); // la taille change : la place est réallouée au prochain rendu
    t.image = { data, width: a.width, height: a.height, depth: 2 };
    t.needsUpdate = true;
  }).catch((e) => console.warn('[litière]', e.message));
  return { value: t };
}

export const LITIERE_U = {
  uCouvert: { value: carte },
  uCouvertBoite: { value: new THREE.Vector4(BOITE[0] - PAS / 2, BOITE[1] - PAS / 2, 1 / (c.w * PAS), 1 / (c.h * PAS)) },
  uLitiereCouleur: pile('couleur', [81, 59, 40, 255]),
  uLitiereRelief: pile('relief', [128, 128, 94, 255]),
  uLitiereTon: { value: new THREE.Vector4(0.67, 0.84, 1.4, 1) }, // valeur (puissance), saturation, relief ; w : 0 pour comparer sans
};
Object.assign(U, LITIERE_U);

export const LITIERE = /* glsl */ `
uniform sampler2D uCouvert;
uniform vec4 uCouvertBoite;
uniform highp sampler2DArray uLitiereCouleur;
uniform highp sampler2DArray uLitiereRelief;
uniform vec4 uLitiereTon;
float litW = 0.0; // part de litière au pixel
const mat2 LIT_R = mat2(0.454, 0.891, -0.891, 0.454);
// une couche, deux lectures mêlées par plaques : couleur, pente (repère du monde) et hauteur
void litCouche(float k, vec2 p, vec2 dx, vec2 dy, float m, out vec3 c, out vec3 r) {
  c = vec3(0.0);
  r = vec3(0.0);
  if (m < 1.0) {
    c = textureGrad(uLitiereCouleur, vec3(p, k), dx, dy).rgb * (1.0 - m);
    vec3 t = textureGrad(uLitiereRelief, vec3(p, k), dx, dy).rgb;
    r = vec3(t.rg * 2.0 - 1.0, t.b) * (1.0 - m);
  }
  if (m > 0.0) {
    vec2 q = LIT_R * p * 0.91 + 0.43;
    vec2 qx = LIT_R * dx * 0.91;
    vec2 qy = LIT_R * dy * 0.91;
    c += textureGrad(uLitiereCouleur, vec3(q, k), qx, qy).rgb * m;
    vec3 t = textureGrad(uLitiereRelief, vec3(q, k), qx, qy).rgb;
    r += vec3((t.rg * 2.0 - 1.0) * LIT_R, t.b) * m;
  }
}
void litiereBois(inout vec3 albedo, inout vec3 N, vec3 wA, float dist, float neige) {
  litW = 0.0;
  vec2 q = (wA.xz - uCouvertBoite.xy) * uCouvertBoite.zw;
  vec2 dx = dFdx(wA.xz) / ${COTE.toFixed(1)};
  vec2 dy = dFdy(wA.xz) / ${COTE.toFixed(1)};
  if (q.x <= 0.0 || q.y <= 0.0 || q.x >= 1.0 || q.y >= 1.0 || uLitiereTon.w < 0.5) return;
  vec2 cv = textureLod(uCouvert, q, 0.0).rg;
  if (cv.r < 0.08) return;
  float n1 = vnoise(wA.xz * 0.9 + 4.7);
  float n2 = vnoise(wA.xz * 3.7 - 2.2);
  float b = cv.r + (n1 - 0.5) * 0.22 + (n2 - 0.5) * 0.16 - 0.36;
  if (b < -0.22) return;
  vec2 p = wA.xz / ${COTE.toFixed(1)};
  float n0 = vnoise(wA.xz / 2.3 + 8.1);
  float m = smoothstep(0.42, 0.58, n0);
  // épaisse au cœur, clairsemée par plaques et en lisière ; entre les deux, la plus haute passe devant
  float e = (n1 * 0.7 + n2 * 0.3 - 0.34) * 3.2 + min(b, 0.3) * 1.6;
  if (dist > 40.0) e = step(0.5, e); // loin : une seule couche lue
  vec3 c = vec3(0.0);
  vec3 r = vec3(0.0);
  vec3 c0, r0, c1, r1;
  if (e > 0.0) litCouche(0.0, p, dx, dy, m, c0, r0);
  if (e < 1.0) litCouche(1.0, p, dx, dy, m, c1, r1);
  if (e >= 1.0) { c = c0; r = r0; }
  else if (e <= 0.0) { c = c1; r = r1; }
  else {
    float k = smoothstep(-0.12, 0.12, (r0.b - 0.36) - (r1.b - 0.2) + (e - 0.5) * 0.9);
    c = mix(c1, c0, k);
    r = mix(r1, r0, k);
  }
  float w = smoothstep(-0.07, 0.07, b + (r.b - 0.28) * 0.45);
  if (w < 0.004) return;
  // aiguilles claires, creux sombres : le contraste de près, que la distance fondrait en un brun uni
  vec3 moy = mix(vec3(0.236, 0.176, 0.134), vec3(0.318, 0.230, 0.158), clamp(e, 0.0, 1.0));
  c = max(moy + (c - moy) * mix(1.9, 1.3, smoothstep(6.0, 30.0, dist)), vec3(0.012));
  c = pow(c, vec3(uLitiereTon.x));
  c = max(mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uLitiereTon.y), vec3(0.01));
  // grandes nuances : aiguilles rousses de l'année, brunes et humides ailleurs
  float large = vnoise(wA.xz / 5.3 + 2.9);
  c *= mix(vec3(0.82, 0.85, 0.86), vec3(1.18, 1.10, 1.02), large);
  // bourrelets de quelques décimètres : aiguilles amassées, claires et sèches ; creux sombres et humides
  float tas = vnoise(wA.xz * 2.1 + 17.0) * 0.65 + n2 * 0.35;
  c *= mix(0.76, 1.26, smoothstep(0.25, 0.75, tas));
  c *= 1.0 - cv.g;
  c = mix(c, vec3(0.84, 0.86, 0.90), neige * 0.35 * smoothstep(0.5, 0.2, r.b));
  vec3 Nb = normalize(N - vec3(r.x, 0.0, r.y) * 0.75 * uLitiereTon.z * N.y * (1.0 - smoothstep(35.0, 90.0, dist)));
  albedo = mix(albedo * (1.0 - 0.25 * smoothstep(-0.2, 0.1, b)), c, w);
  N = normalize(mix(N, Nb, w));
  litW = w;
}
`;

// RIDES (refonte de l'eau, 22/12/2026) : petites vagues de 0,15 à 5 m, trop fines pour la maille, en texture animée cuite par
// Blender (scripts/monde/eau/rides.py) : IMAGES pentes de surface, carreau de CARREAU m, sans raccord dans l'espace ni dans le
// temps (boucle de BOUCLE s). Image grise : grille de COLS colonnes ; moitié haute, pentes en x ; moitié basse, pentes en z.
import * as THREE from 'three';

export const RIDES = { IMAGES: 32, COLS: 8, TAILLE: 256, CARREAU: 5, BOUCLE: 3.2, PENTE: 0.6, AXE: 0.6 };

// grille grise → pentes (rouge : x, vert : z), une couche par image
export function decouperRides(px, { IMAGES, COLS, TAILLE } = RIDES, canaux = 4) {
  const large = COLS * TAILLE;
  const moitie = (IMAGES / COLS) * TAILLE;
  const out = new Uint8Array(IMAGES * TAILLE * TAILLE * 2);
  for (let i = 0, k = 0; i < IMAGES; i++) {
    const x0 = (i % COLS) * TAILLE;
    const y0 = Math.floor(i / COLS) * TAILLE;
    for (let y = 0; y < TAILLE; y++) for (let x = 0; x < TAILLE; x++) {
      const q = (y0 + y) * large + x0 + x;
      out[k++] = px[q * canaux];
      out[k++] = px[(q + moitie * large) * canaux];
    }
  }
  return out;
}

// taches de lumière au fond (caustiques) cuites avec les rides, des mêmes vagues : une grille, lumière / 4 (moyenne 0,25)
export function decouperTaches(px, { IMAGES, COLS, TAILLE } = RIDES, canaux = 4) {
  const out = new Uint8Array(IMAGES * TAILLE * TAILLE);
  for (let i = 0, k = 0; i < IMAGES; i++) {
    const debut = Math.floor(i / COLS) * TAILLE * COLS * TAILLE + (i % COLS) * TAILLE;
    for (let y = 0; y < TAILLE; y++) for (let x = 0; x < TAILLE; x++) out[k++] = px[(debut + y * COLS * TAILLE + x) * canaux];
  }
  return out;
}

const faites = {};
export const rides = () => (faites.rides ||= boucle('rides', [128, 128], THREE.RGFormat, 2, decouperRides));
export const taches = () => (faites.taches ||= boucle('taches', [64], THREE.RedFormat, 1, decouperTaches));

// texture animée : une couche par image ; valeur : eau plate en attendant l'image (et dans les tests) ; etages : grilles
// l'une sous l'autre
function boucle(nom, valeur, format, etages, decouper) {
  const tex = new THREE.DataArrayTexture(new Uint8Array(valeur), 1, 1, 1);
  tex.format = format;
  tex.type = THREE.UnsignedByteType;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return tex;
  const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  const img = new Image();
  img.onload = () => {
    const { TAILLE, COLS, IMAGES } = RIDES;
    if (img.width !== COLS * TAILLE || img.height !== ((etages * IMAGES) / COLS) * TAILLE) {
      console.warn(`eau : taille inattendue de ${nom}.webp`, img.width, img.height);
      return;
    }
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    // la taille change : dispose() fait réallouer la place au prochain rendu
    tex.dispose();
    tex.image = { data: decouper(g.getImageData(0, 0, c.width, c.height).data), width: TAILLE, height: TAILLE, depth: IMAGES };
    tex.needsUpdate = true;
  };
  img.onerror = () => console.warn(`eau : image absente (public/textures/eau/${nom}.webp)`);
  img.src = `${base}textures/eau/${nom}.webp`;
  return tex;
}

const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
// deux nappes de tailles et de directions différentes : le carreau ne se voit pas. La grande va 1,54 fois moins vite
// (vitesse des ondes en racine de la longueur). q : point absolu (m). Rend les pentes (dh/dx, dh/dz)
export const GLSL_RIDES = /* glsl */ `
uniform highp sampler2DArray uRides;
vec2 nappeRides(vec2 q, float carreau, float axe, float t) {
  float c = cos(axe);
  float s = sin(axe);
  vec2 uv = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) / carreau;
  float n = float(textureSize(uRides, 0).z);
  float i = fract(t / ${f(RIDES.BOUCLE)}) * n;
  float a = floor(i);
  vec2 r = mix(texture(uRides, vec3(uv, a)).rg, texture(uRides, vec3(uv, mod(a + 1.0, n))).rg, i - a);
  r = (r - 128.0 / 255.0) * ${f(RIDES.PENTE * 2)};
  return vec2(c * r.x - s * r.y, s * r.x + c * r.y);
}
vec2 pentesRides(vec2 q, float t) {
  return nappeRides(q, ${f(RIDES.CARREAU)}, ${f(RIDES.AXE)}, t) * 0.6 + nappeRides(q + 17.3, ${f(RIDES.CARREAU * 2.37)}, ${f(RIDES.AXE - 0.55)}, t * 0.65) * 0.8;
}
`;

// lumière au fond (moyenne 1) en q (point absolu où le rayon perce la surface, m), adoucie de flou niveaux ; mêmes nappes que
// pentesRides : les taches bougent avec les rides qui les font
export const GLSL_TACHES = /* glsl */ `
uniform highp sampler2DArray uTaches;
// une seule lecture : l'image d'avant ou d'après, tirée au sort (tirage : 0 à 1) ; assez pour une lumière floue
float nappeTachesVite(vec2 q, float carreau, float axe, float t, float flou, float tirage) {
  float c = cos(axe);
  float s = sin(axe);
  float n = float(textureSize(uTaches, 0).z);
  float i = mod(floor(fract(t / ${f(RIDES.BOUCLE)}) * n + tirage), n);
  return 4.0 * textureLod(uTaches, vec3(vec2(c * q.x + s * q.y, -s * q.x + c * q.y) / carreau, i), flou).r;
}
float nappeTaches(vec2 q, float carreau, float axe, float t, float flou) {
  float c = cos(axe);
  float s = sin(axe);
  vec2 uv = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) / carreau;
  float n = float(textureSize(uTaches, 0).z);
  float i = fract(t / ${f(RIDES.BOUCLE)}) * n;
  float a = floor(i);
  return 4.0 * mix(textureLod(uTaches, vec3(uv, a), flou).r, textureLod(uTaches, vec3(uv, mod(a + 1.0, n)), flou).r, i - a);
}
`;

// EAU COURANTE (refonte de l'eau, étape 4, 22/12/2026) : rivières et fleuves avec l'eau de la mer (water.js), plus un courant.
// Le shader d'eau est le même, avec RIVIERE défini : ici, la maille du ruban et ce que le courant ajoute (rides emportées,
// filets, remous, eau blanche dans les pentes, galets du fond). Près de la mer tout glisse vers l'eau de mer (vMer) : sur
// l'eau comme dessous, aucune couture à l'embouchure.
import * as THREE from 'three';

const LARGEUR_MAILLE = 5; // m entre deux sommets en travers
const TRONCON = 26; // rangées par morceau : la caméra n'en dessine que quelques-uns

// Ruban d'eau. P : [[x, z, niveau]] dans le repère de la maille ; demi : demi-largeur (m) par point ; debord (m) sous la berge ;
// arrondi : bouts en demi-disque. Rend une géométrie, ou une par morceau si morceaux
export function ruban(P, demi, { debord = 0.35, arrondi = true, morceaux = false } = {}) {
  const n = P.length;
  const cols = Math.max(2, Math.min(12, Math.ceil((Math.max(...demi) * 2) / LARGEUR_MAILLE)));
  const rangs = [];
  let dist = 0;
  for (let k = 0; k < n; k++) {
    const a = P[Math.max(0, k - 1)];
    const b = P[Math.min(n - 1, k + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const [x, z, y] = P[k];
    if (k) dist += Math.hypot(x - P[k - 1][0], z - P[k - 1][1]);
    const pente = (a[2] - b[2]) / Math.max(0.5, l);
    const R = demi[k] + debord;
    const bout = (sens, angles) => {
      for (const u of angles) rangs.push([x + sens * t[0] * R * Math.sin(u), z + sens * t[1] * R * Math.sin(u), y, t, R * Math.cos(u), dist + sens * R * Math.sin(u), pente, demi[k]]);
    };
    if (!k && arrondi) bout(-1, [1.5, 1.1, 0.7, 0.35]);
    rangs.push([x, z, y, t, R, dist, pente, demi[k]]);
    if (k === n - 1 && arrondi) bout(1, [0.35, 0.7, 1.1, 1.5]);
  }
  const out = [];
  const pas = morceaux ? TRONCON : rangs.length;
  for (let r0 = 0; r0 < rangs.length - 1; r0 += pas) {
    const part = rangs.slice(r0, r0 + pas + 1);
    const N = part.length * (cols + 1);
    const pos = new Float32Array(N * 3);
    const uv = new Float32Array(N * 2);
    const flow = new Float32Array(N * 2);
    const large = new Float32Array(N);
    const sens = new Float32Array(N * 2);
    const idx = [];
    part.forEach(([x, z, y, t, R, d, pente, dl], i) => {
      for (let c = 0; c <= cols; c++) {
        const v = i * (cols + 1) + c;
        const u = c / cols;
        const e = (u * 2 - 1) * R;
        pos.set([x - t[1] * e, y + 0.02, z + t[0] * e], v * 3);
        uv.set([u, 0], v * 2);
        flow.set([d, pente], v * 2);
        sens.set(t, v * 2);
        large[v] = dl;
        if (i && c) idx.push(v - cols - 2, v - 1, v - cols - 1, v - cols - 1, v - 1, v);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aFlow', new THREE.BufferAttribute(flow, 2));
    g.setAttribute('aDemi', new THREE.BufferAttribute(large, 1));
    g.setAttribute('aSens', new THREE.BufferAttribute(sens, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    out.push(g);
  }
  return morceaux ? out : out[0];
}

// déclarations communes aux deux shaders
export const COURS_VARYINGS = /* glsl */ `
#ifdef RIVIERE
varying vec4 vCours;  // travers (−1 à 1), distance (m), pente (m/m), demi-largeur (m)
varying vec2 vSens;   // vers l'aval
varying float vNiv;   // niveau (m)
varying float vMer;   // 0 : eau douce, 1 : la mer
#endif
`;

export const COURS_VERT = /* glsl */ `
#ifdef RIVIERE
attribute vec2 aFlow;
attribute float aDemi;
attribute vec2 aSens;
uniform float uMerAmp;
#endif
`;

export const GLSL_COURANT = /* glsl */ `
#ifdef RIVIERE
// profondeur (m) au milieu d'un cours de demi-largeur l
float profCours(float l) { return 0.6 + l * 0.16; }
// vitesse du courant (m/s) : plus vite dans la pente et au milieu
float vitesse() { return (0.45 + 4.6 * sqrt(clamp(vCours.z, 0.0, 1.2))) * (1.0 - 0.55 * vCours.x * vCours.x); }

// deux lectures décalées dans le temps, fondues l'une dans l'autre : l'eau avance sans jamais étirer le motif
const float CYCLE = 2.8;
void phases(vec2 p, float t, float bruit, out vec2 a, out vec2 b, out float w) {
  vec2 d = vSens * vitesse() * CYCLE;
  float f = fract(t / CYCLE + bruit * 0.7);
  float g = fract(f + 0.5);
  a = p - d * (f - 0.5);
  b = p - d * (g - 0.5) + 4.37;
  w = abs(1.0 - 2.0 * f);
}

// pentes de la surface : rides emportées, filets allongés dans le courant, remous des endroits pentus
vec2 pentesCourant(vec2 p, float t, float pixel, float turb, out float etale) {
  float bruit = bruitE(p, 9.0, pixel);
  vec2 a;
  vec2 b;
  float w;
  phases(p, t, bruit, a, b, w);
  float L = log2(max(pixel / 0.045, 1.0));
  float e = exp2(floor(L));
  float ts = t / sqrt(e);
  vec2 r = mix(nappeRides(a / e, 5.0, 0.6, ts) + nappeRides(a / e, 2.1, 1.7, ts * 1.3) * turb,
               nappeRides(b / e, 5.0, 0.6, ts) + nappeRides(b / e, 2.1, 1.7, ts * 1.3) * turb, w);
  // seconde nappe, plus grande : le carreau de la première ne se répète plus en stries
  r = r * 0.7 + nappeRides(p - vSens * t * 0.35 + 17.3, 11.85 * e, 0.05, ts * 0.65) * 0.42;
  etale = min(L * 0.018, 0.1) + turb * 0.05;
  // filets : bruit étiré le long du cours, il suit les virages
  vec2 s = vec2(vCours.x * vCours.w + (bruit - 0.5) * 0.5, vCours.y - t * 1.1);
  vec2 k = vec2(1.0 / 0.9, 1.0 / 7.0);
  float px = pixel;
  float f0 = bruitE(s * k * 5.0, 5.0, px);
  float f1 = bruitE((s + vec2(0.22, 0.0)) * k * 5.0, 5.0, px);
  float filet = (f1 - f0) * 0.22 * smoothstep(0.35, 0.8, bruitE(vec2(s.x, s.y * 0.35) + 11.0, 23.0, px)) * smoothstep(0.35, 0.06, pixel) * (1.0 - vCours.x * vCours.x * 0.5);
  vec2 trav = vec2(-vSens.y, vSens.x);
  // l'eau descend : sa surface penche avec le lit
  return r * (0.42 + 0.75 * turb) / (1.0 + 0.16 * L) + trav * filet - vSens * min(vCours.z, 1.6);
}

// eau blanche (0 à 1) : seuils, rapides, chutes ; traînées qui filent vers l'aval
float ecumeCourant(vec2 p, float t, float pixel, float turb, float chute, float contact) {
  float v = 1.2 + 5.0 * chute + 2.4 * turb;
  vec2 s = vec2(vCours.x * vCours.w, vCours.y);
  float tr = bruitE(vec2(s.x * 2.2, s.y * 0.45 - t * v), 9.0, pixel);
  float ta = bruitE(vec2(s.x * 1.1 + 5.0, s.y * 0.2 - t * v * 0.6), 9.0, pixel);
  // seuils : l'eau blanchit par endroits, se calme dans la vasque d'après ; plus serrés dans les petits cours
  float marche = bruitE(vec2(s.y * 5.0 / (4.0 + vCours.w), 3.0 + s.x * 0.35), 9.0, pixel);
  turb *= mix(0.3 + 0.35 * turb, 1.25, smoothstep(0.42, 0.66, marche));
  float q = turb * smoothstep(0.5, 1.0, tr * 0.6 + ta * 0.4 + turb * 0.26) * 0.92;
  q = max(q, chute * (0.55 + 0.6 * tr));
  // autour des pierres et des rives, seulement là où l'eau court
  return max(q, smoothstep(0.14, 0.0, contact) * smoothstep(0.004, 0.05, vCours.z) * 0.5);
}

// voiles d'une chute : x, épaisseur ; y, clarté (0 à 1)
vec2 voiles(float y, float t, float pixel) {
  float x = vCours.x * vCours.w;
  float a = bruitE(vec2(x * 2.6 + y * 0.06, y * 0.28 + t * 2.4), 9.0, pixel);
  float b = bruitE(vec2(x * 6.5 + 4.0, y * 0.6 + t * 4.6), 9.0, pixel);
  return vec2(a * 0.6 + b * 0.4, b);
}

// lit : galets et graviers, vase plus sombre au milieu, algues ; q : point absolu, h : hauteur d'eau
vec3 litRiviere(vec2 q, float h, float pixel, float soleil) {
  float m = bruitE(q.yx + 7.0, 11.0, pixel);
  float d = bruitE(q, 2.3, pixel);
  float g = bruitE(q + 3.1, 0.9, pixel);
  vec3 a = mix(vec3(0.21, 0.185, 0.14), vec3(0.34, 0.31, 0.25), smoothstep(0.35, 0.75, g)) * (0.62 + 0.62 * d);
  a = mix(a, vec3(0.09, 0.105, 0.045), smoothstep(0.55, 0.8, m) * 0.55 * smoothstep(0.3, 1.2, h));
  float jour = max(uSunDir.y, 0.0);
  return a * (versLin(uSunColor) * uSunI * jour * soleil + versLin(uSkyAmbient) * uSkyI);
}
#endif
`;

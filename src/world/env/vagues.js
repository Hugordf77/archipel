// VAGUES (refonte de l'eau, 22/12/2026) : UNE seule formule, lue par l'image (GLSL_VAGUES, water.js) et par la physique
// (houleEn, assiette : bateaux, nage, navires du fleuve). Données et calcul purs, sans Three.js.
//
// La surface est une somme de N_ONDES ondes qui avancent à leur vraie vitesse en eau profonde (ω² = g·k : les longues vont
// plus vite que les courtes). Leurs directions sont FIXES dans le monde ; le vent ne fait que répartir la force entre elles
// (étalement cos⁴ autour de lui). L'ancienne houle tournait avec le vent autour du point (0, 0) : loin de lui, tout le motif
// glissait de plusieurs mètres par seconde dès que le vent tournait.
const G = 9.81;
const TOUR = Math.PI * 2;

// longueurs d'onde (m) et part de chacune, de la houle aux petites vagues ; plus court, ce sont les rides (texture)
const LONGUEURS = [47, 31, 21, 14, 9.5, 6.7, 4.8, 3.6];
const FORCES = [0.34, 0.42, 0.42, 0.36, 0.28, 0.2, 0.15, 0.1];
const DIRS = 3; // directions par longueur, à 120° ; décalées d'une longueur à l'autre
export const N_ONDES = LONGUEURS.length * DIRS;
// crêtes pointues, creux plats (second ordre de Stokes, renforcé) : hauteur = cos θ + POINTE·cos 2θ
const POINTE = 0.16;
// onde trop courte pour ce qui la dessine (maille ou pixel, m) : effacée entre 3,5 et 2 points par longueur
const LU = [2, 3.5];
// plan d'eau court (étang) : rien de plus long que lui, fondu à partir de cette part
const FETCH = 0.6;

// kx, kz, pulsation, phase, force, longueur, cos et sin de la direction
const ONDES = [];
{
  const norme = Math.sqrt(0.5 / FORCES.reduce((s, f) => s + f * f, 0)); // hauteur : écart type 0,5
  LONGUEURS.forEach((L0, i) => {
    for (let j = 0; j < DIRS; j++) {
      const L = L0 * (1 + 0.05 * (j - 1));
      const a = i * 2.39996 + (j * TOUR) / DIRS + 0.3;
      const k = TOUR / L;
      ONDES.push({ kx: Math.cos(a) * k, kz: Math.sin(a) * k, w: Math.sqrt(G * k), ph: (i * 1.7 + j * 2.9 + i * j) % TOUR, f: FORCES[i] * norme, L, c: Math.cos(a), s: Math.sin(a) });
    }
  });
}

// force de chaque onde pour ce vent (direction vers laquelle il souffle) ; l'énergie totale ne dépend pas de la direction
const _amp = new Float64Array(N_ONDES);
let _vx = NaN;
let _vz = NaN;
export function forcesOndes(windX, windZ) {
  if (windX === _vx && windZ === _vz) return _amp;
  _vx = windX;
  _vz = windZ;
  const l = Math.hypot(windX, windZ);
  const c = l > 1e-6 ? windX / l : 1;
  const s = l > 1e-6 ? windZ / l : 0;
  for (let i = 0; i < N_ONDES; i += DIRS) {
    let e = 0;
    for (let j = i; j < i + DIRS; j++) {
      const q = 0.5 + 0.5 * (ONDES[j].c * c + ONDES[j].s * s); // cos²(écart / 2)
      _amp[j] = q * q;
      e += _amp[j] * _amp[j];
    }
    e = Math.sqrt(e);
    for (let j = i; j < i + DIRS; j++) _amp[j] *= ONDES[j].f / e;
  }
  return _amp;
}

const lisse = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// hauteur relative (écart type 0,5, au plus ± 2 environ) au point absolu (x, z) ; etang : plus grande longueur (m)
export function houleEn(x, z, time, windX, windZ, etang = Infinity) {
  const A = forcesOndes(windX, windZ);
  let h = 0;
  for (let i = 0; i < N_ONDES; i++) {
    const o = ONDES[i];
    const a = A[i] * (1 - lisse(FETCH, 1, o.L / etang));
    if (a < 1e-5) continue;
    const c = Math.cos(o.kx * x + o.kz * z - o.w * time + o.ph);
    h += a * (c + POINTE * (2 * c * c - 1));
  }
  return h;
}

const sinc = (x) => (Math.abs(x) < 1e-4 ? 1 : Math.sin(x) / x);

// Assiette d'une grande coque posée sur les vagues : chaque onde est moyennée sur la longueur et la largeur (une coque de
// 35 m ignore les vagues de 5 m). cap : proue vers (sin cap, cos cap). Rend hauteur et pentes relatives, vers la proue et
// vers le travers (+X du modèle), à multiplier par l'amplitude.
export function assiette(x, z, cap, demiL, demiB, time, windX, windZ, out = {}) {
  const A = forcesOndes(windX, windZ);
  const sc = Math.sin(cap);
  const cc = Math.cos(cap);
  let y = 0;
  let pl = 0;
  let pt = 0;
  for (let i = 0; i < N_ONDES; i++) {
    const o = ONDES[i];
    const kl = o.kx * sc + o.kz * cc;
    const kt = o.kx * cc - o.kz * sc;
    const a = A[i] * sinc(kl * demiL) * sinc(kt * demiB);
    const b = A[i] * POINTE * sinc(2 * kl * demiL) * sinc(2 * kt * demiB); // crêtes pointues
    const th = o.kx * x + o.kz * z - o.w * time + o.ph;
    y += a * Math.cos(th) + b * Math.cos(2 * th);
    const s = -a * Math.sin(th) - 2 * b * Math.sin(2 * th);
    pl += s * kl;
    pt += s * kt;
  }
  out.y = y;
  out.proue = pl;
  out.travers = pt;
  return out;
}

// valeurs du shader : pour chaque onde (kx, kz, phase du moment, force) ; ox, oz : origine flottante, comprise dans la phase
export function ecrireOndes(cible, time, windX, windZ, ox, oz) {
  const A = forcesOndes(windX, windZ);
  for (let i = 0; i < N_ONDES; i++) {
    const o = ONDES[i];
    cible[i].set(o.kx, o.kz, (o.kx * ox + o.kz * oz - o.w * time + o.ph) % TOUR, A[i]);
  }
}

const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);
// p : point de la scène (local) ; pas : écart entre deux points dessinés (maille ou pixel, m) ; etang : plus grande longueur.
// Rend hauteur et pentes relatives (dh/dx, dh/dz)
export const GLSL_VAGUES = /* glsl */ `
uniform vec4 uOndes[${N_ONDES}];
vec3 houle(vec2 p, float pas, float etang) {
  vec3 r = vec3(0.0);
  for (int i = 0; i < ${N_ONDES}; i++) {
    vec4 o = uOndes[i];
    float L = ${f(TOUR)} * inversesqrt(dot(o.xy, o.xy));
    float a = o.w * smoothstep(${f(LU[0])}, ${f(LU[1])}, L / pas) * (1.0 - smoothstep(${f(FETCH)}, 1.0, L / etang));
    if (a < 0.0005) continue;
    float th = dot(o.xy, p) + o.z;
    float c = cos(th);
    r.x += a * (c + ${f(POINTE)} * (2.0 * c * c - 1.0));
    r.yz -= a * sin(th) * (1.0 + ${f(4 * POINTE)} * c) * o.xy;
  }
  return r;
}
`;

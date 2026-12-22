// Relief des formes de l'Atelier (données : formesDonnees.js). Module pur : Worker, fil principal, tests.
//
// Le dessin d'une forme est un champ normalisé (0 à 1) de 257 × 257 valeurs, tiré une fois par type et par graine avec
// le code des îles (gen/forme.js, reliefs : arêtes alpines, ravines, cratère…), puis étiré, tourné et posé. Changer sa
// place, sa taille ou son sens ne redessine donc rien, et la forme garde le même dessin quand on la déplace.
//
// Deux façons d'agir sur le sol h :
//   - ajout (montagne, chaîne, colline, volcan, dunes ; cuvette en creux) : h + hauteur × champ ;
//   - niveau (plateau, piton) : le dessus est à y + hauteur, quel que soit le sol dessous.
// En mer, la hauteur compte depuis la surface. Les formes s'appliquent dans l'ordre de la liste, avant le pinceau.
import { makeNoise, fbm } from '../../core/noise.js';
import { smooth } from '../islands/gen/grid.js';
import { reliefs } from '../islands/gen/forme.js';
import { TYPES, boiteForme } from './formesDonnees.js';
import { valeur } from './couche.js';

const N = 257;
const MILIEU = (N - 1) / 2;
// modèles : demi-longueur et demi-largeur (m) du dessin, relief de gen/forme.js à cette échelle
const MODELES = {
  mont: () => [400, 400, { t: 'mont', x: 0, z: 0, r: 320, h: 140 }],
  chaine: (g) => {
    const n = makeNoise(g ^ 0xc4a1);
    const pts = [-640, -380, -120, 140, 400, 640].map((x, k) => [x, 90 * n(k * 1.7, 0.4), k === 0 || k === 5 ? 60 : 110 + 50 * n(k * 2.3, 7.1)]);
    return [900, 300, { t: 'chaine', pts, l: 95 }];
  },
  colline: () => [300, 300, { t: 'colline', x: 0, z: 0, r: 165, h: 40 }],
  plateau: () => [320, 246, { t: 'plateau', x: 0, z: 0, rx: 240, rz: 172, bord: 34, h: 100 }],
  cuvette: () => [300, 300, { t: 'cuvette', x: 0, z: 0, r: 235, p: 10 }],
  // lèvre ébréchée d'un côté : les flancs se déforment alors comme les autres formes
  volcan: (g) => [400, 400, { t: 'volcan', x: 0, z: 0, r: 345, h: 200, cratere: 58, profil: 1.7, ravines: 0.2, sillons: 7, breche: { a: ((g * 2.399) % 6.283) - Math.PI, w: 0.6, p: 24 } }],
  piton: () => [100, 100, { t: 'piton', x: 0, z: 0, r: 80, h: 100 }],
  dunes: () => [350, 250, null],
};

// dunes : crêtes sinueuses en travers du vent, dos doux et face raide (celles des îles, étirées, faisaient un labyrinthe)
function dunes(c, x, z) {
  const q = x / 62 + 1.5 * fbm(c.n4, x / 260, z / 190, 2);
  const t = q - Math.floor(q);
  const crete = t < 0.68 ? smooth(0, 0.68, t) : smooth(1, 0.68, t);
  return crete * (0.65 + 0.7 * fbm(c.n3, x / 150, z / 210, 2));
}

const champs = new Map(); // « type:graine » → champ, les plus récents gardés
function champ(t, graine) {
  const cle = `${t}:${graine}`;
  let C = champs.get(cle);
  if (C) return C;
  const [lx, lz, f] = MODELES[t](graine);
  const n = (k) => makeNoise((graine * 2654435761) ^ k);
  const c = { n1: n(0x11), n2: n(0x22), n3: n(0x33), n4: n(0x44), n5: n(0x55), n6: n(0x66), reliefs: [f], coulees: null, flat: true, F: {} };
  // ravines du volcan : bruit étiré, pour qu'elles descendent les flancs au lieu de serpenter
  if (t === 'volcan') {
    const n4 = c.n4;
    c.n4 = (x, z) => n4(x / 4, z / 4);
  }
  C = new Float32Array(N * N);
  let max = 1e-6;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = (i - MILIEU) / MILIEU;
      const v = (j - MILIEU) / MILIEU;
      const rho = Math.hypot(u, v);
      if (rho >= 1) continue;
      let x = u * lx;
      let z = v * lz;
      if (t === 'piton') {
        // contour irrégulier : le piton des îles est un cylindre
        const k = 1 + 0.16 * fbm(c.n5, u * 2.2, v * 2.2, 3);
        x *= k;
        z *= k;
      }
      // bord fondu à zéro : dunes sur la moitié de leur rayon, les autres sur le dernier dixième
      const h = Math.abs(f ? reliefs(c, x, z) : dunes(c, x, z)) * smooth(1, t === 'dunes' ? 0.45 : 0.9, rho);
      C[j * N + i] = h;
      if (h > max) max = h;
    }
  }
  for (let k = 0; k < C.length; k++) C[k] /= max;
  champs.set(cle, C);
  if (champs.size > 48) champs.delete(champs.keys().next().value);
  return C;
}

// champ en (a, b), en cases : cubique (Catmull-Rom), sans facettes quand la forme est grande
function lire(C, a, b) {
  const i = Math.floor(a);
  const j = Math.floor(b);
  if (i < 1 || j < 1 || i > N - 3 || j > N - 3) return 0;
  const u = a - i;
  const v = b - j;
  const u0 = u * (-0.5 + u * (1 - 0.5 * u));
  const u1 = 1 + u * u * (-2.5 + 1.5 * u);
  const u2 = u * (0.5 + u * (2 - 1.5 * u));
  const u3 = u * u * (-0.5 + 0.5 * u);
  let k = (j - 1) * N + i;
  const r0 = C[k - 1] * u0 + C[k] * u1 + C[k + 1] * u2 + C[k + 2] * u3;
  k += N;
  const r1 = C[k - 1] * u0 + C[k] * u1 + C[k + 1] * u2 + C[k + 2] * u3;
  k += N;
  const r2 = C[k - 1] * u0 + C[k] * u1 + C[k + 1] * u2 + C[k + 2] * u3;
  k += N;
  const r3 = C[k - 1] * u0 + C[k] * u1 + C[k + 1] * u2 + C[k + 2] * u3;
  const h = r0 * (v * (-0.5 + v * (1 - 0.5 * v))) + r1 * (1 + v * v * (-2.5 + 1.5 * v)) + r2 * (v * (0.5 + v * (2 - 1.5 * v))) + r3 * (v * v * (-0.5 + 0.5 * v));
  return h > 0 ? h : 0;
}

const amplitude = (f) => (f.t === 'cuvette' ? -f.h : f.h + Math.max(0, -f.y));
// largeur (m) du talus autour d'un objet contourné
export const fonduForme = (f) => Math.max(8, Math.min(120, Math.abs(amplitude(f)) * 0.6));

// disques à contourner dans une boîte : les petits, regroupés par mailles de 32 m (une ville entière en fait quelques
// dizaines)
export function grouperGardes(disques, [x0, z0, x1, z1]) {
  const out = [];
  const mailles = new Map();
  for (const d of disques) {
    const [x, z, r] = d;
    if (x + r < x0 || x - r > x1 || z + r < z0 || z - r > z1) continue;
    if (r > 20) {
      out.push([x, z, r]);
      continue;
    }
    const cle = `${Math.floor(x / 32)},${Math.floor(z / 32)}`;
    if (!mailles.has(cle)) mailles.set(cle, []);
    mailles.get(cle).push(d);
  }
  for (const l of mailles.values()) {
    const milieu = (k) => (Math.min(...l.map((d) => d[k] - d[2])) + Math.max(...l.map((d) => d[k] + d[2]))) / 2;
    const cx = milieu(0);
    const cz = milieu(1);
    out.push([cx, cz, Math.ceil(Math.max(...l.map(([x, z, r]) => Math.hypot(x - cx, z - cz) + r)) * 10) / 10 + 0.1]);
  }
  return out;
}

// part de la forme autour des objets contournés (0 à 1), sur une grille de 129 nœuds au plus : la lire ne coûte pas
// plus cher quand la forme longe une ville. Un disque reste à 0 malgré l'interpolation (marge d'une maille).
function poidsGardes(f) {
  if (!f.gardes.length) return null;
  const [x0, z0, x1, z1] = boiteForme(f);
  const pas = Math.max(8, Math.max(x1 - x0, z1 - z0) / 128);
  const nx = Math.ceil((x1 - x0) / pas) + 1;
  const nz = Math.ceil((z1 - z0) / pas) + 1;
  const fondu = fonduForme(f);
  const d = new Float32Array(nx * nz).fill(fondu);
  for (const [gx, gz, r] of f.gardes) {
    const R = r + pas * 0.75;
    const loin = R + fondu;
    const i1 = Math.min(nx - 1, Math.floor((gx + loin - x0) / pas));
    const j1 = Math.min(nz - 1, Math.floor((gz + loin - z0) / pas));
    for (let j = Math.max(0, Math.ceil((gz - loin - z0) / pas)); j <= j1; j++) {
      for (let i = Math.max(0, Math.ceil((gx - loin - x0) / pas)); i <= i1; i++) {
        const v = Math.hypot(x0 + i * pas - gx, z0 + j * pas - gz) - R;
        if (v < d[j * nx + i]) d[j * nx + i] = v;
      }
    }
  }
  for (let k = 0; k < d.length; k++) d[k] = smooth(0, fondu, d[k]);
  return { d, nx, nz, pas };
}

function lirePoids(p, x, z) {
  const a = x / p.pas;
  const b = z / p.pas;
  const i = Math.min(p.nx - 2, Math.floor(a));
  const j = Math.min(p.nz - 2, Math.floor(b));
  const u = a - i;
  const v = b - j;
  const k = j * p.nx + i;
  return (p.d[k] * (1 - u) + p.d[k + 1] * u) * (1 - v) + (p.d[k + p.nx] * (1 - u) + p.d[k + p.nx + 1] * u) * v;
}

// calculs gardés par objet forme (jamais modifié)
const prets = new WeakMap();
function preparer(f) {
  let p = prets.get(f);
  if (!p) {
    // en mer, la hauteur compte depuis la surface ; le creux d'une cuvette, depuis le sol
    const A = amplitude(f);
    p = { C: champ(f.t, f.graine), b: boiteForme(f), cos: Math.cos(f.rot), sin: Math.sin(f.rot), ku: MILIEU / (f.r * f.a), kv: MILIEU / f.r, A, niveau: !!TYPES[f.t].niveau, poids: poidsGardes(f) };
    prets.set(f, p);
  }
  return p;
}

// sol h (m) en un point absolu après les formes
export function appliquerFormes(formes, x, z, h) {
  for (const f of formes) {
    const p = prets.get(f) || preparer(f);
    const { b } = p;
    if (x <= b[0] || x >= b[2] || z <= b[1] || z >= b[3]) continue;
    const dx = x - f.x;
    const dz = z - f.z;
    const q = lire(p.C, MILIEU + (dx * p.cos + dz * p.sin) * p.ku, MILIEU + (dz * p.cos - dx * p.sin) * p.kv);
    if (q === 0) continue;
    // objets protégés : la forme s'efface autour, en talus
    const w = p.poids ? lirePoids(p.poids, x - b[0], z - b[1]) : 1;
    if (w === 0) continue;
    if (p.niveau) {
      const cible = f.y + p.A * (0.9 + 0.1 * smooth(0.8, 1, q));
      h += (cible - h) * smooth(0, 0.75, q) * w;
    } else h += p.A * q * w;
  }
  return h;
}

// décalage total (m) de la couche en un point dont le sol généré est h : formes, puis pinceau
export function decalage(c, x, z, h) {
  const v = valeur(c, x, z);
  if (!c.formes.length) return v;
  return appliquerFormes(c.formes, x, z, h) - h + v;
}

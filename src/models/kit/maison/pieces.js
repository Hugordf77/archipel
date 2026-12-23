// Pièces sculptées communes aux maisons (créées pour BAT-024 le 06/12/2026, partagées le 22/12/2026) : moellons, pierres de taille, ardoises et bois
// équarris, sculptés dans Blender (scripts/modeles/manoir/blender/pieces.py, données dans pieces.gen.js) et étirés ici
// aux cotes voulues ; blocs chanfreinés pour les pierres coupées sur mesure (claveaux, contreforts, murets, marches).
// Chaque géométrie porte l'attribut aLoc, lu par les matières procédurales (render/builder.js, codes 11 à 16) :
//   xyz  place dans la pièce, en mètres (y : le fil du bois, la pente de l'ardoise, le haut d'une pierre), décalée au
//        hasard : deux pierres ne montrent jamais le même morceau de roche ;
//   w    occlusion de la pièce (0 au fond d'un joint, 1 en pleine face).
// L'occlusion n'est pas peinte dans les couleurs : une pièce garde une couleur unie, que le mode Création sait choisir.
import * as THREE from 'three';
import { mulberry32 } from '../../../core/random.js';
import DONNEES from './pieces.gen.js';

// --- hasard propre à la matière : remis à zéro par le constructeur, sans toucher à celui des formes ---------
let hasard = mulberry32(624);
export const reprendreHasard = () => { hasard = mulberry32(624); };
export const decalage = () => [hasard() * 8, hasard() * 8, hasard() * 8];

// --- lecture des données ------------------------------------------------------------------------------------
const LUES = new Map();
// bouts = false : sans les faces qu'on ne voit pas (extrémités d'un bois pris dans un assemblage, flancs d'une ardoise)
function lirePiece(nom, bouts = true) {
  const cle = bouts ? nom : `${nom}-`;
  let q = LUES.get(cle);
  if (q) return q;
  if (!bouts) {
    const e = lirePiece(nom);
    const I = [];
    const axe = nom.startsWith('ardoise') ? 0 : 1;
    for (let i = 0; i < e.n; i += 3) if (Math.abs(e.pos[i * 3 + axe] + e.pos[i * 3 + 3 + axe] + e.pos[i * 3 + 6 + axe]) < 1.4) I.push(i, i + 1, i + 2);
    const lit = (t, k) => new Float32Array(I.flatMap((i) => Array.from(t.subarray(i * k, i * k + k))));
    q = { n: I.length, r: e.r, pos: lit(e.pos, 3), nor: lit(e.nor, 3), occ: lit(e.occ, 1) };
    LUES.set(cle, q);
    return q;
  }
  const { n, r, d } = DONNEES[nom];
  const bin = atob(d);
  const o = new Uint8Array(bin.length);
  for (let i = 0; i < o.length; i++) o[i] = bin.charCodeAt(i);
  const v = new DataView(o.buffer);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const occ = new Float32Array(n);
  for (let i = 0; i < n * 3; i++) {
    pos[i] = (v.getInt16(i * 2, true) / 32767) * 2;
    nor[i] = v.getInt8(n * 6 + i) / 127;
  }
  for (let i = 0; i < n; i++) occ[i] = o[n * 9 + i] / 255;
  q = { n, r, pos, nor, occ };
  LUES.set(cle, q);
  return q;
}

// géométrie d'une pièce : place(x, y, z) → position, sens(x, y, z) → normale, loc(x, y, z) → place dans la matière
// (lue sur la position finale)
function pose(q, place, sens, loc) {
  const P = new Float32Array(q.n * 3);
  const N = new Float32Array(q.n * 3);
  const L = new Float32Array(q.n * 4);
  const [dx, dy, dz] = decalage();
  for (let i = 0; i < q.n; i++) {
    const k = i * 3;
    const a = place(q.pos[k], q.pos[k + 1], q.pos[k + 2]);
    const b = sens(q.nor[k], q.nor[k + 1], q.nor[k + 2]);
    const l = Math.hypot(b[0], b[1], b[2]) || 1;
    const c = loc(a[0], a[1], a[2]);
    P.set(a, k);
    N.set([b[0] / l, b[1] / l, b[2] / l], k);
    L.set([c[0] + dx, c[1] + dy, c[2] + dz, q.occ[i]], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('aLoc', new THREE.BufferAttribute(L, 4));
  return g;
}
const memeLoc = (x, y, z) => [x, y, z];

// --- pierres : w × h, saillie d, dos ouvert en z = 0 ----------------------------------------------------------
const MOELLONS = [['moellon6', 5], ['moellon0', 6], ['moellon11', 5]]; // courts, moyens, longs
const TAILLES = [['taille4', 4], ['taille0', 4]];
const choix = ([nom, n], rnd) => nom.replace(/\d+$/, (k) => +k + Math.floor(rnd() * n));
export function pierre(w, h, d, rnd, taillee = false) {
  const debout = h > w * 1.25; // pierre plus haute que large : la pièce est couchée d'un quart de tour
  const [a, b] = debout ? [h, w] : [w, h];
  const r = a / b;
  const fam = taillee ? TAILLES[r < 1.35 ? 0 : 1] : MOELLONS[r < 1.5 ? 0 : r < 2.1 ? 1 : 2];
  const q = lirePiece(choix(fam, rnd));
  const s = rnd() < 0.5 ? -1 : 1; // demi-tour dans le plan du mur
  return pose(
    q,
    debout ? (x, y, z) => [-s * y * b, s * x * a, z * d] : (x, y, z) => [s * x * a, s * y * b, z * d],
    debout ? (x, y, z) => [(-s * y) / b, (s * x) / a, z / d] : (x, y, z) => [(s * x) / a, (s * y) / b, z / d],
    memeLoc,
  );
}

// --- ardoise : l le long du rang, p le long de la pente (z de 0 en tête à p au bord bas), épaisseur e ----------
export function ardoiseFendue(l, p, e, rnd) {
  const q = lirePiece(`ardoise${Math.floor(rnd() * 10)}`, false);
  return pose(q, (x, y, z) => [x * l, y * e, z * p], (x, y, z) => [x / l, y / e, z / p], (x, y, z) => [x, -z, y]);
}

// --- bois : plaque (dos ouvert en z = 0) ou barre pleine, le long de y ------------------------------------------
export function boisPlaque(w, len, d, rnd, bouts = true) {
  const q = lirePiece(`plaque${Math.floor(rnd() * 5)}`, bouts);
  return pose(q, (x, y, z) => [x * w, y * len, z * d], (x, y, z) => [x / w, y / len, z / d], memeLoc);
}
export function boisPlein(w, len, d, rnd, bouts = true) {
  const q = lirePiece(`barre${Math.floor(rnd() * 5)}`, bouts);
  return pose(q, (x, y, z) => [x * w, y * len, z * d], (x, y, z) => [x / w, y / len, z / d], memeLoc);
}
// boîte de bois w × h × d : le fil suit le plus long côté (permutation cyclique des axes, sans miroir)
export function boisBoite(w, h, d, rnd) {
  if (h >= w && h >= d) return boisPlein(w, h, d, rnd);
  const q = lirePiece(`barre${Math.floor(rnd() * 5)}`);
  if (w >= d) return pose(q, (x, y, z) => [y * w, z * h, x * d], (x, y, z) => [y / w, z / h, x / d], (x, y, z) => [z, x, y]);
  return pose(q, (x, y, z) => [z * w, x * h, y * d], (x, y, z) => [z / w, x / h, y / d], (x, y, z) => [y, z, x]);
}

// --- bloc chanfreiné : profil convexe [[x, z]…] le long de y (longueur len), arêtes abattues de c ---------------
// Coins du profil coupés, bouts en retrait ; normales pesées par l'aire des faces voisines à moins de 62°, pour une
// arête usée ; sans bouts (bouts = false) quand ils sont cachés
const COS_USE = Math.cos((62 * Math.PI) / 180);
export function bloc(profil, len, c = 0.02, { bouts = true, loc = memeLoc } = {}) {
  const aire = profil.reduce((s, [x, z], i) => { const [u, v] = profil[(i + 1) % profil.length]; return s + x * v - u * z; }, 0);
  const T = aire < 0 ? profil.slice().reverse() : profil;
  const n = T.length;
  // arêtes trop courtes pour le chanfrein : il se réduit
  const cm = Math.min(c, len * 0.3, ...T.map(([x, z], i) => Math.hypot(T[(i + 1) % n][0] - x, T[(i + 1) % n][1] - z) * 0.3));
  const O = [];
  const I = [];
  for (let i = 0; i < n; i++) {
    const [x, z] = T[i];
    const u = [T[(i + n - 1) % n][0] - x, T[(i + n - 1) % n][1] - z];
    const v = [T[(i + 1) % n][0] - x, T[(i + 1) % n][1] - z];
    const lu = Math.hypot(...u);
    const lv = Math.hypot(...v);
    const b = [u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv]; // vers le dedans
    const lb = Math.hypot(...b) || 1;
    for (const [w, lw] of [[u, lu], [v, lv]]) {
      const q = [x + (w[0] / lw) * cm, z + (w[1] / lw) * cm];
      O.push(q);
      I.push([q[0] + (b[0] / lb) * cm, q[1] + (b[1] / lb) * cm]);
    }
  }
  const m = O.length;
  const h = len / 2;
  const S = [];
  for (const [anneau, y] of [[I, -h], [O, -h + cm], [O, h - cm], [I, h]]) for (const [x, z] of anneau) S.push([x, y, z]);
  const F = [];
  for (let k = bouts ? 0 : 1; k < (bouts ? 3 : 2); k++) for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    F.push([k * m + i, (k + 1) * m + i, (k + 1) * m + j, k * m + j]);
  }
  if (bouts) {
    F.push(Array.from({ length: m }, (_, i) => i));
    F.push(Array.from({ length: m }, (_, i) => 4 * m - 1 - i));
  }
  return useDe(S, F, loc);
}
// maillage à faces planes : normales usées, triangles non indexés
function useDe(S, F, loc) {
  const N = F.map((f) => {
    const r = [0, 0, 0];
    for (let i = 1; i + 1 < f.length; i++) {
      const [a, b, c] = [S[f[0]], S[f[i]], S[f[i + 1]]];
      const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      r[0] += uy * vz - uz * vy;
      r[1] += uz * vx - ux * vz;
      r[2] += ux * vy - uy * vx;
    }
    const l = Math.hypot(...r) || 1;
    return { a: l, n: r.map((x) => x / l) };
  });
  const au = S.map(() => []);
  F.forEach((f, k) => f.forEach((s) => au[s].push(k)));
  const P = [];
  const Q = [];
  const L = [];
  const [dx, dy, dz] = decalage();
  F.forEach((f, k) => {
    for (let i = 1; i + 1 < f.length; i++) for (const s of [f[0], f[i], f[i + 1]]) {
      const r = [0, 0, 0];
      for (const j of au[s]) {
        const { a, n } = N[j];
        if (n[0] * N[k].n[0] + n[1] * N[k].n[1] + n[2] * N[k].n[2] > COS_USE) for (let e = 0; e < 3; e++) r[e] += n[e] * a;
      }
      const l = Math.hypot(...r) || 1;
      const c = loc(...S[s]);
      P.push(...S[s]);
      Q.push(r[0] / l, r[1] / l, r[2] / l);
      L.push(c[0] + dx, c[1] + dy, c[2] + dz, 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3));
  g.setAttribute('aLoc', new THREE.Float32BufferAttribute(L, 4));
  return g;
}
// profil [[z, y]] le long de X, profil [[x, y]] le long de Z (mêmes repères que profX et profZ du constructeur) ; la
// matière garde le haut de la pierre (ou le fil d'une planche) sur y
const CYC = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
export const blocX = (pr, len, c, o) => bloc(pr, len, c, { ...o, loc: (x, y, z) => [y, z, x] }).applyMatrix4(CYC);
export const blocZ = (pr, e, c, o) => bloc(pr, e, c, { ...o, loc: (x, y, z) => [x, z, -y] }).rotateX(-Math.PI / 2);

// --- place dans la matière d'une géométrie quelconque (position déjà non indexée) ---------------------------------
// bois : le fil sur la plus grande longueur ; continu : sans décalage (un enduit passe d'un mur à l'autre)
export function locDe(pos, { bois = false, continu = false } = {}) {
  const n = pos.length / 3;
  const L = new Float32Array(n * 4);
  const [dx, dy, dz] = continu ? [0, 0, 0] : decalage();
  let k = 1;
  if (bois) {
    const e = [0, 1, 2].map((a) => {
      let [m, M] = [Infinity, -Infinity];
      for (let i = a; i < pos.length; i += 3) { m = Math.min(m, pos[i]); M = Math.max(M, pos[i]); }
      return M - m;
    });
    k = e[1] >= e[0] && e[1] >= e[2] ? 1 : e[0] >= e[2] ? 0 : 2;
  }
  for (let i = 0; i < n; i++) {
    const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    L.set([p[(k + 2) % 3] + dx, p[k] + dy, p[(k + 1) % 3] + dz, 1], i * 4);
  }
  return L;
}

// --- bois courbe (22/12/2026) : une seule pièce cintrée, de P0 à P2 tirée vers C (plan x, y), largeur w, épaisseur d
// (de z = 0 à d), arêtes abattues ; dos : face arrière (pièce libre, vue de partout) --------------------------------
export function boisCourbe([x0, y0], [xc, yc], [x2, y2], w, d, { n = 6, dos = false } = {}) {
  const c = Math.min(0.022, w * 0.18, d * 0.3);
  const pr = [[-w / 2, 0], [-w / 2, d - c], [-w / 2 + c, d], [w / 2 - c, d], [w / 2, d - c], [w / 2, 0]];
  const pts = [];
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * xc + t * t * x2;
    const y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * yc + t * t * y2;
    const tx = 2 * (1 - t) * (xc - x0) + 2 * t * (x2 - xc);
    const ty = 2 * (1 - t) * (yc - y0) + 2 * t * (y2 - yc);
    const l = Math.hypot(tx, ty) || 1;
    if (i) s += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
    pts.push({ x, y, ux: ty / l, uy: -tx / l, tx: tx / l, ty: ty / l, s });
  }
  const P = [];
  const N = [];
  const L = [];
  const [dx, dy, dz] = decalage();
  const sommet = (q, [u, z], nor) => {
    P.push(q.x + q.ux * u, q.y + q.uy * u, z);
    N.push(...nor);
    L.push(u + dx, q.s + dy, z + dz, z < 0.004 && !dos ? 0.45 : 1);
  };
  const m = pr.length;
  for (let k = 0; k < (dos ? m : m - 1); k++) {
    const [a, b] = [pr[k], pr[(k + 1) % m]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nu, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    for (let i = 0; i < n; i++) {
      const [q, r] = [pts[i], pts[i + 1]];
      const nq = [q.ux * nu, q.uy * nu, nz];
      const nr = [r.ux * nu, r.uy * nu, nz];
      sommet(q, a, nq); sommet(q, b, nq); sommet(r, b, nr);
      sommet(q, a, nq); sommet(r, b, nr); sommet(r, a, nr);
    }
  }
  for (const [q, sg] of [[pts[0], -1], [pts[n], 1]]) for (let k = 1; k + 1 < m; k++) {
    const t = sg > 0 ? [pr[0], pr[k], pr[k + 1]] : [pr[0], pr[k + 1], pr[k]];
    for (const v of t) sommet(q, v, [q.tx * sg, q.ty * sg, 0]);
  }
  // sens des triangles : vers le dehors
  for (let i = 0; i < P.length; i += 9) {
    const [ax, ay, az] = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]];
    const [bx, by, bz] = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]];
    if ((ay * bz - az * by) * N[i] + (az * bx - ax * bz) * N[i + 1] + (ax * by - ay * bx) * N[i + 2] >= 0) continue;
    for (const [T, e] of [[P, 3], [N, 3], [L, 4]]) {
      const o = (i / 3) * e;
      for (let j = 0; j < e; j++) [T[o + e + j], T[o + 2 * e + j]] = [T[o + 2 * e + j], T[o + e + j]];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aLoc', new THREE.Float32BufferAttribute(L, 4));
  return g;
}

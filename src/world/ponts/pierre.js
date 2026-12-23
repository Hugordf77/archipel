// Dessin d'un pont de pierre (données : ponts.js) : murs en assises de pierres taillées une à une, claveaux, voûtes,
// avant-becs coiffés, cordon, parapets et pavage. Le pont est une liste de pièces rangées le long de u ; PontsEnJeu.js
// en bâtit des tronçons, à trois niveaux : 0 de près (pierres en relief), 1 (les mêmes pierres, à plat), 2 au loin (murs nus).
//
// Repère du dessin : x = u, y = hauteur du monde, z = v. Matières du catalogue par la couleur (models/kit/maison/matiere.js).
import * as THREE from 'three';
import { mulberry32 } from '../../core/random.js';
import { C, PIERRES, PIERRES_S, CHAINE, LICHEN, T0, nuance } from '../../models/kit/maison/matiere.js';
import { pierreAjustee, aplat } from '../../models/kit/maison/appareil.js';
import { bloc } from '../../models/kit/maison/pieces.js';
import { orner } from './ornements.js';
import { nbTroncons, repere, vide, demiOuverture, longueurBec, culees, PARAPET } from './ponts.js';

const JOINT = 0.03;
const ALGUE = new THREE.Color('#46502f');
const MOUILLE = new THREE.Color('#4f4a41');
const USE = new THREE.Color('#c4b89e');
// le Grand Pont est de la pierre claire du château : teintes proches, coulures sous le cordon
const teinte = (hex, base) => Object.assign(new THREE.Color(hex), { base });
const TONS = { murs: PIERRES, pied: PIERRES_S, taille: CHAINE, rang: CHAINE, ecart: 1 };
const ROYAL = {
  murs: ['#d3c9b4', '#cbc1ac', '#d9d0bd', '#c6bca8', '#d0c4ab'].map((c) => teinte(c, CHAINE[0])),
  pied: ['#b0a692', '#a89e8b', '#b8ae9a'].map((c) => teinte(c, CHAINE[0])),
  taille: ['#e6dece', '#e0d7c5', '#ebe4d6'].map((c) => teinte(c, CHAINE[1])),
  ecart: 0.45,
};
ROYAL.rang = ROYAL.murs;
const COULURE = new THREE.Color('#877e6c');
const tonsDe = (P) => (P.royal ? ROYAL : TONS);
const TERRE = Object.assign(new THREE.Color('#8d8069'), { base: C.MORTIER }); // entre les pavés

// --- polygones convexes ------------------------------------------------------------------------------------------
// partie où a x + b y ≤ c
export function couper(p, a, b, c) {
  const r = [];
  for (let i = 0; i < p.length; i++) {
    const [P, Q] = [p[i], p[(i + 1) % p.length]];
    const [u, v] = [a * P[0] + b * P[1] - c, a * Q[0] + b * Q[1] - c];
    if (u <= 0) r.push(P);
    if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); r.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
  }
  return r;
}
const aire = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0)) / 2;
export const milieu = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
// deux coins confondus feraient une arête sans longueur
const net = (p) => p.filter(([x, y], k) => { const [u, v] = p[(k + 1) % p.length]; return Math.hypot(u - x, v - y) > 0.03; });
const retourner = (p) => p.map(([x, y]) => [-x, y]).reverse();

// assises de pierres d'un rectangle : [polygone, rang] ; l × h : pierre moyenne, joints croisés d'une assise à l'autre
export function assises(x0, x1, y0, y1, [l, h], rnd) {
  const out = [];
  let y = y0;
  for (let j = 0; y < y1 - 0.02; j++) {
    let hr = h * (0.8 + rnd() * 0.42);
    if (y1 - y - hr < h * 0.55) hr = y1 - y;
    for (let x = x0 - l * rnd(); x < x1 - 1e-6;) {
      let w = l * (0.62 + rnd() * 0.8);
      if (x1 - x - w < l * 0.35) w = x1 - x;
      const [m, n] = [Math.max(x0, x), Math.min(x1, x + w)];
      if (n - m > 0.12) out.push([[[m + JOINT / 2, y + JOINT / 2], [n - JOINT / 2, y + JOINT / 2], [n - JOINT / 2, y + hr - JOINT / 2], [m + JOINT / 2, y + hr - JOINT / 2]], j]);
      x += w;
    }
    y += hr;
  }
  return out;
}

// --- pose d'une géométrie dans un cadre (origine, trois axes directs) ----------------------------------------------
const _m = new THREE.Matrix4();
const V = (v) => new THREE.Vector3(...v);
export const cadrer = (geo, O, ex, ey, ez) => geo.applyMatrix4(_m.makeBasis(V(ex), V(ey), V(ez)).setPosition(...O));
// bloc couché : le lit de la pierre suit sa longueur, le haut est sur l'axe z du profil
const COUCHE = { loc: (x, y, z) => [y, z, x] };
export const rect = (w, d) => [[w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]];
// sens du tablier en u, et cadre d'une pièce couchée le long de lui : travers, long, dessus
export function sensDe(R, u) {
  const s = R.pente(u);
  const l = Math.hypot(1, s);
  return { t: [1 / l, s / l, 0], n: [-s / l, 1 / l, 0], l };
}

// Atelier d'un pont : la liste de ses pièces et la pose d'une pierre, avec les marques de l'eau
export function atelier(P) {
  const rnd = mulberry32([...P.id].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0), 7) >>> 0);
  const out = [];
  const add = (u, faire) => out.push({ u, faire });
  const bh = P.bloc[1];
  const Tn = tonsDe(P);
  const R = repere(P);
  // algues sur la ligne d'eau, pierre mouillée au-dessus ; mousse au pied
  const tacher = (c, x, y) => {
    const e = y - P.eau;
    if (P.royal) {
      const d = R.y(x) - y;
      const f = Math.max(0, Math.sin(x * 2.3) * 0.5 + Math.sin(x * 5.1 + 1) * 0.35 + Math.sin(x * 0.7) * 0.4);
      if (d > 0.4 && d < 6.5) c.lerp(COULURE, 0.42 * f * (1 - d / 6.5));
      c.multiplyScalar(1 + 0.045 * Math.sin(x * 0.31 + y * 0.17) * Math.sin(y * 0.43 - x * 0.12));
    }
    if (e < 0.5) c.lerp(ALGUE, 0.72 * Math.min(1, (0.5 - e) / 0.35));
    else if (e < 1.15) c.lerp(MOUILLE, 0.55 * (1 - (e - 0.5) / 0.65));
  };
  const vert = (x, y, z) => {
    const e = y - P.eau;
    const n = 0.5 + 0.5 * Math.sin(x * 0.61 + z * 0.4 + 1.7) * Math.sin(x * 0.23 - y * 0.5);
    return e < 0.35 ? 0 : Math.max(0, 0.75 * (1 - (e - 0.35) / (bh * 5)) * (0.35 + 0.65 * n));
  };
  const surPierre = { colorFn: tacher, mousse: vert, ...T0 };
  // murs vus de loin : une teinte par nuages, comme la moyenne des pierres
  const surMur = {
    ...surPierre,
    colorFn: (c, x, y, z) => {
      c.multiplyScalar(1 + 0.07 * Math.sin(x * 0.9 + z) * Math.sin(y * 1.3 + x * 0.31));
      tacher(c, x, y);
    },
  };
  // une pierre dans un cadre : en relief de près (saillie d), à plat ensuite, rien au loin
  const pierre = (u, poly, cadre, col, d, o = {}) => add(u, (b, niv, hasard) => {
    if (niv > 1) return;
    const g = niv ? aplat([poly], d * 0.8, 99) : pierreAjustee(poly, d * (0.8 + hasard() * 0.5), hasard, { z0: 0.02, c: Math.min(0.045, bh * 0.07), penche: 0.035, ...o.taille });
    b.add(cadrer(g, ...cadre), col, { ...surPierre, ...o.pose });
  });
  // fond de mortier derrière les pierres ; au loin, il est le mur
  const fond = (u, polys, z, cadre, loin = Tn.murs[0]) => add(u, (b, niv) => b.add(cadrer(aplat(polys, z, 99), ...cadre), niv > 1 ? loin : C.MORTIER, niv > 1 ? surMur : surPierre));
  const tirer = (T) => nuance(T[Math.floor(rnd() * T.length)], rnd, 0.012 * Tn.ecart, 0.05 * Tn.ecart, 0.045 * Tn.ecart);
  return { rnd, out, add, pierre, fond, tirer, tacher, surPierre };
}

// pavage d'un parapet à l'autre, entre u0 et u1, et la terre dessous
export function pavage(P, A, u0, u1, DP, k = Math.max(1, Math.round((u1 - u0) / 1.6))) {
  const R = repere(P);
  const [bl, bh] = P.bloc;
  for (const [q] of assises(-DP, DP, u0, u1, [bl * 0.72, bh * 0.92], A.rnd)) {
    const [v, u] = milieu(q);
    const { t, n } = sensDe(R, u);
    const use = Math.max(0, 1 - Math.abs(v) / (DP * 0.7)); // le milieu, poli par les pas
    A.pierre(u, q.map(([a, b]) => [a, b - u]), [[u - n[0] * 0.055, R.y(u) - 0.055, 0], [0, 0, 1], t, n], A.tirer(tonsDe(P).murs).lerp(USE, use * 0.35), 0.055, {
      taille: { penche: 0.015, c: 0.028 },
      pose: { colorFn: null, mousse: (x, y, z) => Math.max(0, (Math.abs(z) - DP * 0.62) / (DP * 0.38)) * 0.55 * (0.4 + 0.6 * Math.abs(Math.sin(x * 0.7))) },
    });
  }
  const DS = DP + 0.12; // sous les parapets
  for (let i = 0; i < k; i++) {
    const l = (u1 - u0) / k;
    const u = u0 + l * (i + 0.5);
    const { t, n, l: e } = sensDe(R, u);
    const L = (l * e) / 2 + 0.01;
    A.add(u, (b, niv) => b.add(cadrer(aplat([[[-DS, -L], [DS, -L], [DS, L], [-DS, L]]], 0, 99), [u, R.y(u) - (niv > 1 ? 0.01 : 0.045), 0], [0, 0, 1], t, n), niv > 1 ? tonsDe(P).murs[1] : TERRE, { ...T0, mousse: 0 }));
  }
}

const PLANS = new WeakMap();
export function piecesPierre(P) {
  let L = PLANS.get(P);
  if (!L) PLANS.set(P, (L = calculer(P)));
  return L;
}

function calculer(P) {
  const R = repere(P);
  const D = P.larg / 2;
  const { ep, haut } = PARAPET.pierre;
  const [bl, bh] = P.bloc;
  const A0 = atelier(P);
  const tons = tonsDe(P);
  const { rnd, out, add, pierre, fond, tirer, tacher, surPierre } = A0;
  const tete = (sg) => [[0, 0, sg * D], [sg, 0, 0], [0, 1, 0], [0, 0, sg]]; // cadre d'un mur de tête
  const grand = Math.max(...P.arches.map((q) => q.r));
  const anneauDe = (A) => (A.oeil ? P.anneau * 0.42 : P.anneau * (0.5 + (0.5 * A.r) / grand));

  // --- murs de tête : assises coupées au tablier, aux arches et aux avant-becs ---------------------------------------
  const bas = Math.min(...P.fond.map((q) => q[1])) - 0.6;
  for (const [q, j] of assises(R.a, R.b, bas, P.haut, P.bloc, rnd)) {
    let p = q;
    const [cu] = milieu(p);
    if (p[2][1] < R.fond(cu) - 0.4 || p[0][1] > R.y(cu)) continue;
    const s = R.pente(cu);
    p = couper(p, -s, 1, R.y(cu) - s * cu - 0.3); // sous le cordon
    for (const A of P.arches) {
      if (p.length < 3) break;
      const [x, y] = milieu(p);
      const e = demiOuverture(A);
      if (!A.oeil && y < A.yn) {
        if (Math.abs(x - A.u) > e + bl * 1.5) continue;
        p = x > A.u ? couper(p, -1, 0, -(A.u + e)) : couper(p, 1, 0, A.u - e);
        continue;
      }
      const [dx, dy] = [x - A.u, y - A.yc];
      const l = Math.hypot(dx, dy);
      const r = A.r + anneauDe(A) + JOINT;
      if (l > r + bl * 1.5) continue;
      p = l < 0.3 ? [] : couper(p, -dx / l, -dy / l, -((dx * A.u + dy * A.yc) / l + r));
    }
    p = net(p);
    if (p.length < 3 || aire(p) < bl * bh * 0.07) continue;
    const [u, y] = milieu(p);
    if (P.piles.some((k) => Math.abs(u - k.u) < k.l / 2 - 0.05 && y < k.bec - bh * 0.4)) continue; // derrière un avant-bec
    const T = y < P.eau + bh * 2.5 ? tons.pied : j % 7 === 3 ? tons.rang : tons.murs;
    for (const sg of [1, -1]) pierre(u, sg > 0 ? p : retourner(p), tete(sg), tirer(T), 0.07);
  }

  // --- arches : claveaux des deux têtes, puis la voûte et les murs de l'ouverture ------------------------------------
  for (const A of P.arches) {
    const h = anneauDe(A);
    const t0 = A.oeil ? 0 : Math.asin((A.yn - A.yc) / A.r);
    const t1 = A.oeil ? Math.PI * 2 : Math.PI - t0;
    const n = Math.max(7, Math.round((A.r * (t1 - t0)) / (h * 0.52)) | 1);
    const pt = (t, r) => [A.u + Math.cos(t) * r, A.yc + Math.sin(t) * r];
    for (let k = 0; k < n; k++) {
      const [a, b] = [t0 + ((t1 - t0) * k) / n, t0 + ((t1 - t0) * (k + 1)) / n];
      const j = JOINT / 2 / A.r;
      const clef = !A.oeil && k === (n - 1) / 2;
      const r1 = A.r + h * (clef ? 1.16 : k % 2 || P.royal ? 1 : 0.88);
      const poly = [pt(a + j, A.r - 0.03), pt(a + j, r1), pt(b - j, r1), pt(b - j, A.r - 0.03)];
      const col = tirer(tons.taille);
      for (const sg of [1, -1]) pierre(pt((a + b) / 2, A.r)[0], sg > 0 ? poly : retourner(poly), tete(sg), col, clef ? 0.22 : 0.13);
    }
    // au loin, l'anneau de claveaux d'un seul trait clair
    const na = Math.max(8, Math.ceil((t1 - t0) / 0.2));
    for (let k = 0; k < na; k++) {
      const [a, b] = [t0 + ((t1 - t0) * k) / na, t0 + ((t1 - t0) * (k + 1)) / na];
      const poly = [pt(a, A.r - 0.03), pt(a, A.r + h * 0.94), pt(b, A.r + h * 0.94), pt(b, A.r - 0.03)];
      for (const sg of [1, -1]) add(pt((a + b) / 2, A.r)[0], (g, niv) => { if (niv > 1) g.add(cadrer(aplat([sg > 0 ? poly : retourner(poly)], 0.1, 99), ...tete(sg)), tons.taille[2], surPierre); });
    }
    // archivolte : une moulure en saillie suit le dos des claveaux
    if (P.royal) for (let k = 0; k < n; k++) {
      const [a, b] = [t0 + ((t1 - t0) * k) / n, t0 + ((t1 - t0) * (k + 1)) / n];
      const [r0, r1] = [A.r + h * 0.99, A.r + h * 0.99 + 0.3];
      const poly = [pt(a, r0), pt(a, r1), pt(b, r1), pt(b, r0)];
      const col = tirer(tons.taille);
      for (const sg of [1, -1]) pierre(pt((a + b) / 2, A.r)[0], sg > 0 ? poly : retourner(poly), tete(sg), col, 0.3);
    }
    // chemin de l'ouverture, d'une rive à l'autre : point, puis tangente
    const e = demiOuverture(A);
    const [bg, bd] = A.oeil ? [0, 0] : [Math.max(0, A.yn - R.fond(A.u - e) + 0.5), Math.max(0, A.yn - R.fond(A.u + e) + 0.5)];
    const arc = A.r * (t1 - t0);
    const long = bg + arc + bd;
    const cadre = (s) => {
      let [x, y, tx, ty] = [A.u - e, A.yn - bg + s, 0, 1];
      if (s > bg + arc) [x, y, tx, ty] = [A.u + e, A.yn - (s - bg - arc), 0, -1];
      else if (s >= bg) {
        const t = t1 - (s - bg) / A.r;
        [x, y, tx, ty] = [...pt(t, A.r), Math.sin(t), -Math.cos(t)];
      }
      return [[x, y, 0], [0, 0, -1], [tx, ty, 0], [ty, -tx, 0]];
    };
    for (const [q] of assises(-D + 0.02, D - 0.02, 0, long, P.royal ? [bl * 1.35, bh * 1.35] : [bl * 0.95, bh * 0.9], rnd)) {
      const [, y] = milieu(q);
      const F = cadre(y);
      pierre(F[0][0], q.map(([a, b]) => [a, b - y]), F, tirer(tons.murs), 0.05);
    }
    const Dv = D + 0.014; // jusqu'au mortier des têtes : aucun jour à l'angle
    const pas = Math.max(10, Math.ceil(long / 1.1));
    for (let k = 0; k < pas; k++) {
      const [m, q] = [cadre((long * k) / pas)[0], cadre((long * (k + 1)) / pas)[0]];
      const l = Math.hypot(q[0] - m[0], q[1] - m[1]);
      if (l < 1e-3) continue;
      const [tx, ty] = [(q[0] - m[0]) / l, (q[1] - m[1]) / l];
      const O = [(m[0] + q[0]) / 2, (m[1] + q[1]) / 2, 0];
      fond(O[0], [[[-Dv, -l / 2], [Dv, -l / 2], [Dv, l / 2], [-Dv, l / 2]]], 0, [O, [0, 0, -1], [tx, ty, 0], [ty, -tx, 0]], P.royal ? tons.murs[3] : PIERRES[5]);
    }
  }

  // --- avant-becs : deux joues en pointe, un chapeau à pans -----------------------------------------------------------
  for (const p of P.piles) for (const sg of [1, -1]) {
    const N = [p.u, sg * (D + longueurBec(p))];
    const b0 = R.fond(p.u) - 0.5;
    for (const c of [-1, 1]) {
      const K = [p.u + (c * p.l) / 2, sg * D];
      const [G0, G1] = c * sg < 0 ? [K, N] : [N, K]; // de gauche à droite, vu du dehors
      const w = Math.hypot(G1[0] - G0[0], G1[1] - G0[1]);
      const ex = [(G1[0] - G0[0]) / w, 0, (G1[1] - G0[1]) / w];
      const F = [[G0[0], 0, G0[1]], ex, [0, 1, 0], [-ex[2], 0, ex[0]]];
      for (const [q] of assises(0, w, b0, p.bec, P.bloc, rnd)) pierre(p.u, q, F, tirer(milieu(q)[1] < P.eau + bh * 2.5 ? tons.pied : tons.murs), 0.07);
      fond(p.u, [[[0, b0], [w, b0], [w, p.bec], [0, p.bec]]], 0.015, F, tons.murs[2]);
      // chapeau : le pan monte de l'arête basse jusqu'au mur
      const S = [p.u - G0[0], p.l * 0.62, sg * D - G0[1]];
      const nz = V(ex).cross(V(S)).normalize();
      const ey = nz.clone().cross(V(ex));
      const [sx, sy] = [V(S).dot(V(ex)), V(S).dot(ey)];
      const Fc = [[G0[0], p.bec, G0[1]], ex, ey.toArray(), nz.toArray()];
      const rangs = Math.max(2, Math.round(sy / (bh * 1.05)));
      const j = JOINT / 2;
      for (let k = 0; k < rangs; k++) {
        const [a, b] = [k / rangs, (k + 1) / rangs];
        const deb = k ? 0 : 0.06; // le premier rang déborde
        const g = (t) => sx * t - deb;
        const d = (t) => w + (sx - w) * t + deb;
        const y0 = a * sy + j - (k ? 0 : 0.08);
        const poly = [[g(a) + j, y0], [d(a) - j, y0], ...(k === rangs - 1 ? [[sx, sy - j]] : [[d(b) - j, b * sy - j], [g(b) + j, b * sy - j]])];
        const large = poly[1][0] - poly[0][0];
        const nb = Math.max(1, Math.round(large / bl));
        for (let i = 0; i < nb; i++) {
          let q = couper(poly, -1, 0, -(poly[0][0] + (large * i) / nb + (i ? j : 0)));
          q = net(couper(q, 1, 0, poly[0][0] + (large * (i + 1)) / nb - (i < nb - 1 ? j : 0)));
          if (q.length > 2 && aire(q) > 0.02) pierre(p.u, q, Fc, nuance(tons.taille[(k + i) % 3], rnd, 0.012 * tons.ecart, 0.05 * tons.ecart, 0.045 * tons.ecart), 0.09, { pose: { mousse: (x, y, z) => (P.royal ? 0.12 : 0.35) + 0.3 * Math.sin(x * 3 + z * 2) } });
        }
      }
      fond(p.u, [[[0, 0], [w, 0], [sx, sy]]], 0.02, Fc, tons.taille[2]);
    }
  }

  // --- fond des murs de tête, en bandes ; au bord d'un arc, elles sont fines (flèche de 5 cm) --------------------------
  const bords = [R.a, R.b, ...Array.from({ length: Math.ceil(R.long / 2.4) }, (_, i) => R.a + i * 2.4)];
  for (const A of P.arches) {
    const e = demiOuverture(A);
    const t0 = Math.acos(e / A.r);
    const n = Math.ceil((Math.PI - 2 * t0) / (2 * Math.acos(1 - 0.05 / A.r)));
    for (let i = 0; i <= n; i++) bords.push(A.u + A.r * Math.cos(t0 + ((Math.PI - 2 * t0) * i) / n));
  }
  bords.sort((x, y) => x - y);
  for (let k = 0; k + 1 < bords.length; k++) {
    const [m, n] = [bords[k], bords[k + 1]];
    if (n - m < 1e-4 || m < R.a - 1e-6 || n > R.b + 1e-6) continue;
    const c = (m + n) / 2;
    let I = [[[R.fond(m) - 0.5, R.y(m)], [R.fond(n) - 0.5, R.y(n)]]];
    for (const A of P.arches) {
      if (!vide(A, c)) continue;
      const bord = (u) => vide(A, u) || (A.oeil ? [A.yc, A.yc] : [-Infinity, A.yn]);
      const [g, d] = [bord(m), bord(n)];
      I = I.flatMap(([p, q]) => {
        const r = [];
        if (g[0] > p[0]) r.push([[p[0], Math.min(p[1], g[0])], [q[0], Math.min(q[1], d[0])]]);
        if (g[1] < p[1]) r.push([[Math.max(p[0], g[1]), p[1]], [Math.max(q[0], d[1]), q[1]]]);
        return r;
      });
    }
    const polys = I.filter(([p, q]) => p[1] - p[0] + q[1] - q[0] > 0.02).map(([p, q]) => [[m, p[0]], [n, q[0]], [n, q[1]], [m, p[1]]]);
    if (polys.length) for (const sg of [1, -1]) fond(c, sg > 0 ? polys : polys.map(retourner), 0.012, tete(sg));
  }

  // --- tablier : pavage, cordon, parapets ------------------------------------------------------------------------------
  pavage(P, A0, R.a, R.b, D - ep, nbTroncons(P) * 4);
  if (P.royal) orner(P, A0, tons);
  const troncon = (pas, f) => {
    const T = nbTroncons(P);
    const n = T * Math.max(1, Math.round(R.long / pas / T));
    for (let k = 0; k < n; k++) f(R.a + (R.long * (k + 0.5)) / n, R.long / n, k);
  };
  // blocs couchés le long de la pente : h de haut, e d'épaisseur, centre à y au-dessus du tablier, à v de l'axe
  const file = (pas, h, e, y, v, T, c, dessus = 0) => {
    for (const sg of [1, -1]) {
      troncon(pas, (u, l, k) => {
        const col = tirer(T);
        if (dessus && k % 3 === 0) col.lerp(LICHEN, 0.18 + rnd() * 0.2);
        const [jeu, vu] = [(rnd() - 0.5) * 0.012, 0.1 + rnd() * 0.5];
        const { t, n, l: s } = sensDe(R, u);
        add(u, (b, niv) => {
          if (!niv) b.add(cadrer(bloc(rect(e, h), l * s - 0.02, c, COUCHE), [u + n[0] * y, R.y(u) + n[1] * y, sg * (v + jeu)], [0, 0, 1], t, n), col, { ...T0, mousse: dessus ? vu : 0.12, colorFn: tacher });
        });
      });
      // à plat et au loin : de simples barres
      troncon(4, (u, l) => {
        const { t, n, l: s } = sensDe(R, u);
        add(u, (b, niv) => {
          if (niv) b.add(cadrer(new THREE.BoxGeometry(e, l * s + 0.02, h).toNonIndexed(), [u + n[0] * y, R.y(u) + n[1] * y, sg * v], [0, 0, 1], t, n), T[1], { ...T0, mousse: dessus ? 0.2 : 0.05, colorFn: tacher });
        });
      });
    }
  };
  const gros = bh > 0.5 ? 1 : 0.72;
  if (!P.royal) {
  file(1.15 * gros, 0.27 * gros, 0.36, -0.17, D + 0.03, CHAINE, 0.045); // cordon
  const hp = (haut - 0.24) / 2;
  file(1.35 * gros, hp + 0.02, ep, hp / 2 - 0.02, D - ep / 2, PIERRES, 0.03); // parapet, deux assises à joints croisés
  file(0.95 * gros, hp - 0.015, ep, hp * 1.5 - 0.01, D - ep / 2, PIERRES, 0.03);
  file(1.05 * gros, 0.2, ep + 0.14, haut - 0.12, D - ep / 2, CHAINE, 0.05, 1); // couronnement
  // dés de pierre aux quatre bouts
  for (const u of [R.a + 0.3, R.b - 0.3]) for (const sg of [1, -1]) add(u, (b, niv) => {
    if (niv > 1) return;
    const y = R.y(u);
    const cadre = (h) => [[u, y + h, sg * (D - ep / 2)], [0, 0, 1], [0, 1, 0], [-1, 0, 0]];
    b.add(cadrer(bloc(rect(ep + 0.3 * gros, 0.75 * gros), haut + 0.75, 0.05), ...cadre(haut / 2 - 0.12)), CHAINE[0], { ...T0, mousse: (x, h) => Math.max(0, 0.6 - (h - y) * 0.9) });
    b.add(cadrer(bloc(rect(ep + 0.46 * gros, 0.92 * gros), 0.16, 0.05), ...cadre(haut + 0.33)), CHAINE[1], { ...T0, mousse: 0.3 });
  });
  }
  // bouts des culées, tournés vers la rive
  for (const [, s] of culees(P)) {
    const u = s < 0 ? R.a : R.b;
    add(u - s * 0.01, (b) => b.add(cadrer(aplat([[[-D, R.fond(u) - 1], [D, R.fond(u) - 1], [D, R.y(u) - 0.02], [-D, R.y(u) - 0.02]]], 0, 99), [u, 0, 0], [0, 0, -s], [0, 1, 0], [s, 0, 0]), tons.murs[2], surPierre));
  }
  return out;
}

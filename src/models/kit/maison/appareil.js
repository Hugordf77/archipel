// Appareil de pierres ajustées (22/12/2026) : un mur de moellons découpé comme par un maçon. Chaque pierre est un polygone
// convexe qui épouse ses voisines (cellules d'un semis en rangs décalés, lits presque horizontaux), séparée d'elles par un
// joint de mortier d'épaisseur constante, et coupée au ras des baies. Repère du mur : x le long, y vers le haut, z dehors.
import * as THREE from 'three';
import { decalage } from './pieces.js';

const aire = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0)) / 2;
// partie d'un polygone convexe où a x + b y ≤ c
function couper(p, a, b, c) {
  const r = [];
  for (let i = 0; i < p.length; i++) {
    const [P, Q] = [p[i], p[(i + 1) % p.length]];
    const [u, v] = [a * P[0] + b * P[1] - c, a * Q[0] + b * Q[1] - c];
    if (u <= 0) r.push(P);
    if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); r.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
  }
  return r;
}
// arêtes d'un polygone direct (sens trigonométrique) : normale vers le dehors et rang
const aretes = (p) => p.map(([x, y], i) => {
  const [u, v] = p[(i + 1) % p.length];
  const l = Math.hypot(u - x, v - y) || 1;
  const [a, b] = [(v - y) / l, -(u - x) / l];
  return [a, b, a * x + b * y];
});
// polygones convexes moins un polygone convexe
function soustraire(polys, trou) {
  const E = aretes(trou);
  const out = [];
  for (let p of polys) {
    const morceaux = [];
    let dedans = p;
    for (const [a, b, c] of E) {
      if (dedans.length < 3) break;
      const m = couper(dedans, -a, -b, -c);
      if (m.length > 2 && aire(m) > 1e-4) morceaux.push(m);
      dedans = couper(dedans, a, b, c);
    }
    if (dedans.length < 3 || aire(dedans) < 1e-4) out.push(p); // le trou ne touche pas ce polygone
    else out.push(...morceaux);
  }
  return out;
}

// baies (polygones directs) : rectangle, plein cintre (rayon r, naissance à yc)
export const baieRect = (xa, xb, ya, yb) => [[xa, ya], [xb, ya], [xb, yb], [xa, yb]];
export const baieArc = (x, y0, yc, r, n = 9) => [[x - r, y0], [x + r, y0], ...Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos((i / n) * Math.PI), yc + r * Math.sin((i / n) * Math.PI)])];

// pan plein moins ses baies, en polygones convexes (le mortier)
export const panPerce = (x0, x1, y0, y1, trous) => trous.reduce(soustraire, [baieRect(x0, x1, y0, y1)]);

// pierres d'un mur : liste de polygones, déjà rétrécis du joint ; l × h : taille moyenne d'une pierre
export function pierresAjustees(x0, x1, y0, y1, { trous = [], rnd, l = 0.5, h = 0.34, joint = 0.028, mini = 0.014 }) {
  const S = [];
  let y = y0;
  for (let j = 0; y < y1 - 0.02; j++) {
    let hr = h * (0.72 + rnd() * 0.6);
    if (y1 - y - hr < h * 0.5) hr = y1 - y;
    const lr = l * (0.85 + rnd() * 0.35);
    for (let x = x0 - lr * (0.2 + rnd() * 0.6); x < x1 + lr;) {
      const w = lr * (0.6 + rnd() * 0.85);
      if (rnd() > 0.07) S.push([x + w / 2, y + hr * (0.5 + (rnd() - 0.5) * 0.3)]);
      x += w;
    }
    y += hr;
  }
  const K = 3.2; // carré de l'étirement vertical : lits plats, joints montants presque droits
  const R = 2.6 * l;
  const out = [];
  S.forEach(([sx, sy], i) => {
    let p = baieRect(x0, x1, y0, y1);
    for (let j = 0; j < S.length && p.length > 2; j++) {
      if (j === i) continue;
      const [dx, dy] = [S[j][0] - sx, S[j][1] - sy];
      if (Math.abs(dx) > R || Math.abs(dy) > R) continue;
      p = couper(p, dx, K * dy, (dx * (S[j][0] + sx) + K * dy * (S[j][1] + sy)) / 2);
    }
    if (p.length < 3) return;
    for (let q of trous.reduce(soustraire, [p])) {
      for (const [a, b, c] of aretes(q)) q = couper(q, a, b, c - joint / 2);
      q = q.filter(([x, yy], k) => { const [u, v] = q[(k + 1) % q.length]; return Math.hypot(u - x, v - yy) > 0.03; });
      if (q.length > 2 && aire(q) > mini) out.push(q);
    }
  });
  return out;
}

// une pierre : arête arrondie du mortier (z0) à la face, un peu bombée et de travers (saillie d)
export function pierreAjustee(poly, d, rnd, { z0 = 0.036, c = 0.024, penche = 0.1 } = {}) {
  const p = [];
  // coins vifs rognés
  poly.forEach(([x, y], i) => {
    const [a, b] = [poly[(i + poly.length - 1) % poly.length], poly[(i + 1) % poly.length]];
    const [ux, uy, vx, vy] = [a[0] - x, a[1] - y, b[0] - x, b[1] - y];
    const [lu, lv] = [Math.hypot(ux, uy), Math.hypot(vx, vy)];
    if ((ux * vx + uy * vy) / (lu * lv) < -0.2 || Math.min(lu, lv) < 0.1) { p.push([x, y]); return; }
    const [ku, kv] = [Math.min(0.055, lu * 0.24) / lu, Math.min(0.055, lv * 0.24) / lv];
    p.push([x + ux * ku, y + uy * ku], [x + vx * kv, y + vy * kv]);
  });
  const n = p.length;
  const cx = p.reduce((s, q) => s + q[0], 0) / n;
  const cy = p.reduce((s, q) => s + q[1], 0) / n;
  const [tx, ty] = [(rnd() - 0.5) * 2 * penche, (rnd() - 0.5) * 2 * penche];
  const E = aretes(p);
  const A = [];
  p.forEach(([x, y], i) => {
    const [e, f] = [E[(i + n - 1) % n], E[i]];
    const l = Math.hypot(e[0] + f[0], e[1] + f[1]) || 1;
    const [nx, ny] = [(e[0] + f[0]) / l, (e[1] + f[1]) / l];
    const z = Math.max(z0 + 0.012, d + tx * (x - cx) + ty * (y - cy) + (rnd() - 0.5) * 0.012);
    A.push([
      { p: [x, y, z0], n: [nx, ny, 0.45], o: 0.4 },
      { p: [x - nx * c * 1.25, y - ny * c * 1.25, z], n: [nx * 0.28, ny * 0.28, 1], o: 1 },
    ]);
  });
  const P = [];
  const N = [];
  const L = [];
  const [dx, dy, dz] = decalage();
  const s = (v) => { const l = Math.hypot(...v.n); P.push(...v.p); N.push(v.n[0] / l, v.n[1] / l, v.n[2] / l); L.push(v.p[0] - cx + dx, v.p[1] - cy + dy, v.p[2] + dz, v.o); };
  for (let i = 0; i < n; i++) {
    const [a, b, e, f] = [A[i][0], A[(i + 1) % n][0], A[(i + 1) % n][1], A[i][1]];
    s(a); s(b); s(e); s(a); s(e); s(f);
  }
  for (let i = 1; i + 1 < n; i++) { s(A[0][1]); s(A[i][1]); s(A[i + 1][1]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aLoc', new THREE.Float32BufferAttribute(L, 4));
  return g;
}

// polygones à plat (mortier) à la cote z, découpés en bandes d'au plus pas mètres (pour suivre un fruit ou un cylindre)
export function aplat(polys, z, pas = 0.8) {
  const P = [];
  for (const q of polys) {
    const [xa, xb] = [Math.min(...q.map((v) => v[0])), Math.max(...q.map((v) => v[0]))];
    const [ya, yb] = [Math.min(...q.map((v) => v[1])), Math.max(...q.map((v) => v[1]))];
    const [nx, ny] = [Math.max(1, Math.ceil((xb - xa) / pas)), Math.max(1, Math.ceil((yb - ya) / pas))];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      let c = couper(couper(q, -1, 0, -(xa + ((xb - xa) * i) / nx)), 1, 0, xa + ((xb - xa) * (i + 1)) / nx);
      c = couper(couper(c, 0, -1, -(ya + ((yb - ya) * j) / ny)), 0, 1, ya + ((yb - ya) * (j + 1)) / ny);
      for (let k = 1; k + 1 < c.length; k++) for (const v of [c[0], c[k], c[k + 1]]) P.push(v[0], v[1], z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  return g;
}

// déforme une géométrie : f(x, y, z) → position ; les normales suivent (différences finies sur la pièce)
export function deformer(geo, f) {
  const P = geo.attributes.position;
  const N = geo.attributes.normal;
  const e = 1e-3;
  for (let i = 0; i < P.count; i++) {
    const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
    const [a, b, c] = [N.getX(i), N.getY(i), N.getZ(i)];
    const p = f(x, y, z);
    const q = f(x + a * e, y + b * e, z + c * e);
    P.setXYZ(i, ...p);
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(...d) || 1;
    N.setXYZ(i, d[0] / l, d[1] / l, d[2] / l);
  }
  P.needsUpdate = N.needsUpdate = true;
  return geo;
}

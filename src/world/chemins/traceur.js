// Moteur de sentiers de montagne : trace un chemin praticable entre des étapes, puis l'entaille dans la pente. Module
// pur (outils, jeu, tests), en mètres absolus.
//
//  1. trace (A*, maille de 8 m, trente-deux directions) : le relief dit le prix de chaque pas. Une montée trop raide coûte
//     très cher, un virage un peu : le sentier contourne, suit les vallées, passe par les cols et fait des lacets ;
//  2. adoucir : courbe arrondie, lacets écartés, un point tous les PAS_PT mètres, profil lissé et borné à la pente voulue ;
//  3. entailler : replat à la hauteur du sentier, paroi taillée côté montagne et remblai côté vide.
import { MinHeap } from '../islands/gen/grid.js';

const MAILLE = 8;
export const PAS_PT = 4;
// pas possibles (cases), rangés par cap : trente-deux directions, assez fines pour prendre un versant raide en biais
const PASSES = [];
for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
  const [p, q] = [Math.max(Math.abs(a), Math.abs(b)), Math.min(Math.abs(a), Math.abs(b))];
  if ((p === 1 && q <= 1) || (p > 1 && q === 1)) PASSES.push([a, b]);
}
PASSES.sort((u, v) => Math.atan2(u[1], u[0]) - Math.atan2(v[1], v[0]));
const ND = PASSES.length;
const LONG = PASSES.map(([a, b]) => Math.hypot(a, b) * MAILLE);
// prix (m) d'un changement de cap, par seizième de tour : un lacet vaut près de deux cents mètres, d'où de longs bras
const VIRAGE = [0, 2, 10, 30, 60, 95, 130, 160, 185];
const TOURNER = PASSES.map(([a, b]) => PASSES.map(([c, d]) => {
  const t = (Math.abs(Math.atan2(a * d - b * c, a * c + b * d)) * 8) / Math.PI;
  const k = Math.min(7, Math.floor(t));
  return VIRAGE[k] + (VIRAGE[k + 1] - VIRAGE[k]) * (t - k);
}));

// sol(x, z) : hauteur (m) ; interdit(x, z) : vrai là où l'on ne passe pas ; prix(x, z) : facteur ≥ 1 (facultatif)
// boite [x0, z0, x1, z1] : zone de recherche ; pente : montée visée (m/m). Rend [[x, z]…] ou null
export function tracer(a, b, { sol, interdit = () => false, prix = () => 1, boite, pente = 0.26 }) {
  const [x0, z0, x1, z1] = boite;
  const w = Math.round((x1 - x0) / MAILLE) + 1;
  const h = Math.round((z1 - z0) / MAILLE) + 1;
  const N = w * h;
  const Y = new Float32Array(N);
  const P = new Float32Array(N);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i * MAILLE;
    const z = z0 + j * MAILLE;
    Y[j * w + i] = sol(x, z);
    P[j * w + i] = interdit(x, z) ? Infinity : prix(x, z);
  }
  // dévers : à flanc de pente raide, le replat coûte de la taille
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const k = j * w + i;
    const g = Math.hypot(Y[k + 1] - Y[k - 1], Y[k + w] - Y[k - w]) / (2 * MAILLE);
    P[k] *= 1 + 0.9 * Math.min(4, g * g);
  }
  const caseDe = ([x, z]) => Math.max(0, Math.min(h - 1, Math.round((z - z0) / MAILLE))) * w + Math.max(0, Math.min(w - 1, Math.round((x - x0) / MAILLE)));
  const ka = caseDe(a);
  const kb = caseDe(b);
  const ib = kb % w;
  const jb = (kb - ib) / w;
  const G = new Float32Array(N * ND).fill(Infinity);
  const V = new Int32Array(N * ND).fill(-1);
  const clos = new Uint8Array(N * ND);
  const tas = new MinHeap(4096);
  const reste = (k) => {
    const i = k % w;
    return Math.max(Math.hypot(i - ib, (k - i) / w - jb) * MAILLE, Math.abs(Y[k] - Y[kb]) / pente);
  };
  for (let d = 0; d < ND; d++) {
    G[ka * ND + d] = 0;
    tas.push(reste(ka), ka * ND + d);
  }
  let fin = -1;
  while (tas.size) {
    const e = tas.pop();
    if (clos[e]) continue;
    clos[e] = 1;
    const c = e % ND;
    const k = (e - c) / ND;
    if (k === kb) {
      fin = e;
      break;
    }
    const i = k % w;
    const j = (k - i) / w;
    for (let d = 0; d < ND; d++) {
      const ni = i + PASSES[d][0];
      const nj = j + PASSES[d][1];
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const q = nj * w + ni;
      const n = q * ND + d;
      if (clos[n] || P[q] === Infinity) continue;
      // pas long : relief et interdits lus en route, une fois par case
      const pas = Math.max(Math.abs(PASSES[d][0]), Math.abs(PASSES[d][1]));
      const l = LONG[d] / pas;
      let g = G[e] + TOURNER[c][d];
      let y = Y[k];
      for (let r = 1; r <= pas; r++) {
        const u = i + (PASSES[d][0] * r) / pas;
        const v = j + (PASSES[d][1] * r) / pas;
        const [ui, vj] = [Math.floor(u), Math.floor(v)];
        const k0 = vj * w + ui;
        const k1 = Math.min(h - 1, vj + 1) * w + Math.min(w - 1, ui + 1);
        const f = u - ui + v - vj; // une seule des deux parts est non nulle
        const y1 = r === pas ? Y[q] : Y[k0] + (Y[u > ui ? k0 + 1 : v > vj ? Math.min(N - 1, k0 + w) : k0] - Y[k0]) * f;
        const m = Math.abs(y1 - y) / l;
        const trop = Math.max(0, m - pente);
        // au-delà de la pente visée : chaque mètre de trop se paie comme le détour qu'il évite, et davantage
        g += l * (Math.max(P[k0], P[k1]) * (1 + 0.8 * m) + 45 * trop + 260 * trop * trop);
        y = y1;
      }
      if (g < G[n]) {
        G[n] = g;
        V[n] = e;
        tas.push(g + reste(q), n);
      }
    }
  }
  if (fin < 0) return null;
  const pts = [];
  for (let e = fin; e >= 0; e = V[e]) {
    const k = Math.floor(e / ND);
    pts.push([x0 + (k % w) * MAILLE, z0 + Math.floor(k / w) * MAILLE]);
  }
  pts.reverse();
  pts[0] = a.slice(0, 2);
  pts[pts.length - 1] = b.slice(0, 2);
  return pts;
}

// un point tous les PAS_PT mètres le long de P, bouts gardés
function regulier(P) {
  const R = [P[0].slice(0, 2)];
  let reste = PAS_PT;
  for (let k = 0; k < P.length - 1; k++) {
    const dx = P[k + 1][0] - P[k][0];
    const dz = P[k + 1][1] - P[k][1];
    const l = Math.hypot(dx, dz);
    let s = reste;
    for (; s <= l; s += PAS_PT) R.push([P[k][0] + (dx * s) / l, P[k][1] + (dz * s) / l]);
    reste = s - l;
  }
  const f = P.at(-1);
  if (Math.hypot(R.at(-1)[0] - f[0], R.at(-1)[1] - f[1]) > 1.5) R.push(f.slice(0, 2));
  else R[R.length - 1] = f.slice(0, 2);
  return R;
}

// boucles : là où le sentier se recoupe, on passe tout droit
export function decroiser(P) {
  let R = P;
  for (let garde = 0; garde < 40; garde++) {
    let coupe = null;
    for (let i = 0; i < R.length - 3 && !coupe; i++) {
      for (let j = R.length - 2; j > i + 1; j--) {
        const [a, b, c, d] = [R[i], R[i + 1], R[j], R[j + 1]];
        const rx = b[0] - a[0];
        const rz = b[1] - a[1];
        const sx = d[0] - c[0];
        const sz = d[1] - c[1];
        const q = rx * sz - rz * sx;
        if (Math.abs(q) < 1e-9) continue;
        const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / q;
        const u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / q;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        coupe = [i, j, [a[0] + rx * t, a[1] + rz * t]];
        break;
      }
    }
    if (!coupe) break;
    R = [...R.slice(0, coupe[0] + 1), coupe[2], ...R.slice(coupe[1] + 1)];
  }
  return R;
}

// Lacets : deux bras voisins (plus de ARC m de marche entre eux) s'écartent jusqu'à ECART m, sans quoi leurs replats se
// mangeraient ; les virages y gagnent leur rayon. voisins : points [x, z, y] d'autres sentiers, laissés en place
const ECART = 17;
const ARC = 27;
export function ecarter(ligne, { voisins = [], sol, tours = 700 } = {}) {
  let R = regulier(ligne);
  const cle = (x, z) => `${Math.floor(x / ECART)},${Math.floor(z / ECART)}`;
  const autres = new Map();
  for (const v of voisins) {
    const c = cle(v[0], v[1]);
    if (!autres.has(c)) autres.set(c, []);
    autres.get(c).push(v);
  }
  for (let t = 0; t < tours; t++) {
    if (t % 20 === 19) R = regulier(R);
    const n = R.length;
    const carte = new Map();
    R.forEach((p, k) => {
      const c = cle(p[0], p[1]);
      if (!carte.has(c)) carte.set(c, []);
      carte.get(c).push(k);
    });
    const D = R.map(() => [0, 0]);
    const pres = new Float32Array(n).fill(ECART); // m : bras le plus proche
    let pire = 0;
    for (let k = 1; k < n - 1; k++) {
      const [x, z] = R[k];
      const ci = Math.floor(x / ECART);
      const cj = Math.floor(z / ECART);
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const c = `${ci + a},${cj + b}`;
        for (const m of carte.get(c) || []) {
          if (Math.abs(m - k) * PAS_PT < ARC) continue;
          const dx = x - R[m][0];
          const dz = z - R[m][1];
          const d = Math.hypot(dx, dz) || 1e-3;
          if (d >= ECART) continue;
          pire = Math.max(pire, ECART - d);
          pres[k] = Math.min(pres[k], d);
          D[k][0] += (dx / d) * (ECART - d) * 0.22;
          D[k][1] += (dz / d) * (ECART - d) * 0.22;
        }
        for (const v of autres.get(c) || []) {
          const dx = x - v[0];
          const dz = z - v[1];
          const d = Math.hypot(dx, dz) || 1e-3;
          // un autre sentier : on ne s'en écarte que s'il passe nettement plus haut ou plus bas
          if (d >= ECART || !sol || Math.abs(sol(x, z) - v[2]) < 3) continue;
          D[k][0] += (dx / d) * (ECART - d) * 0.2;
          D[k][1] += (dz / d) * (ECART - d) * 0.2;
        }
      }
    }
    if (t > 60 && pire < 1.5) break;
    // poussées étalées sur les voisins (la courbe reste lisse sans se raccourcir) et bornées à moins d'un tiers de
    // l'écart : deux bras ne se traversent jamais. Seuls les angles vifs sont arrondis
    const E = R.map((_, k) => {
      let x = 0;
      let z = 0;
      for (let d = -3; d <= 3; d++) {
        const q = D[Math.max(0, Math.min(n - 1, k + d))];
        x += q[0] * (4 - Math.abs(d));
        z += q[1] * (4 - Math.abs(d));
      }
      return [x / 16, z / 16];
    });
    const Q = R.map((p, k) => {
      if (k === 0 || k === n - 1) return p;
      const l = Math.hypot(E[k][0], E[k][1]);
      const borne = Math.min(1.2, pres[k] * 0.3);
      const q = l > borne ? borne / l : 1;
      return [p[0] + E[k][0] * q, p[1] + E[k][1] * q];
    });
    R = Q.map((p, k) => {
      if (k === 0 || k === n - 1) return p;
      const [a, b] = [Q[k - 1], Q[k + 1]];
      const la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1e-6;
      const lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1e-6;
      const cos = ((p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])) / (la * lb);
      const f = cos > 0.86 ? 0 : 0.16;
      return [p[0] * (1 - 2 * f) + (a[0] + b[0]) * f, p[1] * (1 - 2 * f) + (a[1] + b[1]) * f];
    });
  }
  return R;
}

// polyligne [[x, z]…] → [[x, z, y]…] : arrondie, régulière, profil adouci. `max` : pente (m/m) jamais dépassée ;
// depart : hauteur imposée au premier point (embranchement)
export function adoucir(ligne, sol, { max = 0.36, fenetre = 20, voisins = [], depart = null } = {}) {
  let P = ligne;
  for (let p = 0; p < 3; p++) {
    const Q = [P[0]];
    for (let k = 0; k < P.length - 1; k++) for (const t of [0.25, 0.75]) Q.push([P[k][0] * (1 - t) + P[k + 1][0] * t, P[k][1] * (1 - t) + P[k + 1][1] * t]);
    Q.push(P.at(-1));
    P = Q;
  }
  let R = decroiser(ecarter(decroiser(regulier(P)), { voisins, sol }));
  R = regulier(ecarter(R, { voisins, sol, tours: 200 }));
  const n = R.length;
  const brut = R.map(([x, z]) => sol(x, z));
  const q = Math.round(fenetre / PAS_PT);
  let Y = brut.map((_, k) => {
    let s = 0;
    let c = 0;
    for (let d = -q; d <= q; d++) {
      if (k + d < 0 || k + d >= n) continue;
      const p = q + 1 - Math.abs(d);
      s += brut[k + d] * p;
      c += p;
    }
    return s / c;
  });
  // les deux bouts restent au sol
  const lier = (k0, sens) => {
    const e = brut[k0] - Y[k0];
    for (let d = 0; d < Math.min(n, 2 * q); d++) Y[k0 + sens * d] += e * (1 - d / (2 * q));
  };
  if (n > 4 * q) {
    lier(0, 1);
    lier(n - 1, -1);
  }
  // pente bornée : entre l'enveloppe du dessous et celle du dessus, plus près du dessous (on taille plus qu'on ne remblaie)
  const bas = Y.slice();
  const haut = Y.slice();
  const pas = (k) => max * Math.hypot(R[k][0] - R[k - 1][0], R[k][1] - R[k - 1][1]);
  for (let k = 1; k < n; k++) {
    bas[k] = Math.min(bas[k], bas[k - 1] + pas(k));
    haut[k] = Math.max(haut[k], haut[k - 1] - pas(k));
  }
  for (let k = n - 2; k >= 0; k--) {
    bas[k] = Math.min(bas[k], bas[k + 1] + pas(k + 1));
    haut[k] = Math.max(haut[k], haut[k + 1] - pas(k + 1));
  }
  Y = bas.map((v, k) => v * 0.65 + haut[k] * 0.35);
  if (depart !== null) {
    let l = 0;
    for (let k = 0; k < n; k++) {
      if (k) l += pas(k);
      Y[k] = Math.max(depart - l, Math.min(depart + l, Y[k]));
    }
  }
  return R.map(([x, z], k) => [x, z, Y[k]]);
}

// Entaille les sentiers dans une grille H (w × h cases de s m, origine x0, z0). plat : demi-largeur du replat (m) ;
// paroi, remblai : pentes de taille et de remblai ; libre(k) : cases que l'on peut changer. Chaque case suit le
// tronçon le plus proche : les lacets voisins ne se comblent pas.
export function entailler(H, { w, h, s, x0, z0 }, traces, { plat = 4.6, paroi = 2.2, remblai = 1.7, portee = 36, libre = () => true } = {}) {
  const D = new Float32Array(w * h).fill(Infinity);
  const Y = new Float32Array(w * h);
  for (const pts of traces) {
    for (let k = 1; k < pts.length; k++) {
      const [ax, az, ay] = pts[k - 1];
      const [bx, bz, by] = pts[k];
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz || 1e-9;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - portee - x0) / s));
      const i1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + portee - x0) / s));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - portee - z0) / s));
      const j1 = Math.min(h - 1, Math.ceil((Math.max(az, bz) + portee - z0) / s));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + i * s;
        const z = z0 + j * s;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        const q = j * w + i;
        if (d < D[q]) {
          D[q] = d;
          Y[q] = ay + (by - ay) * t;
        }
      }
    }
  }
  for (let q = 0; q < D.length; q++) {
    if (D[q] > portee || !libre(q)) continue;
    const e = Math.max(0, D[q] - plat);
    H[q] = Math.max(Y[q] - remblai * e, Math.min(Y[q] + paroi * e, H[q]));
  }
  return D;
}

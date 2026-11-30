// Chemins au sol en quadrillage (mode Création) : partie pure, sans THREE, testée par tests/chemins.test.js.
//
// Une case (i, j) d'un calque couvre [i·s, (i+1)·s] × [j·s, (j+1)·s] (s : taille de case, m), i le long de
// +X, j le long de +Z. Voisins : N = (i, j−1), E = (i+1, j), S = (i, j+1), O = (i−1, j), et les diagonales.
// Raccord « autotile » : chaque case lit ses huit voisins (masque de bits) et en déduit
//   - sa forme (isolée, bout, droite, angle, T, croix) et son orientation (formeCase) ;
//   - le type de chacun de ses coins (coinsCase) : extérieur (arrondi en quart de cercle, bordure
//     comprise), intérieur (une pierre d'angle ferme le L des bordures voisines), bord ou plein ;
//   - son contour : carré aux coins extérieurs arrondis, bordure de pierres le long des bords libres.
// La géométrie d'une case (geometrieCase) est rendue en coordonnées absolues (x, z) avec une surélévation
// dy par sommet : Chemins.js pose chaque sommet sur le relief (groundAt + dy). Les motifs (pavés, dalles,
// opus incertum, galets, pavés en arc, planches, gravier, et les styles en relief : briques en chevrons et
// en panneresses, pierre de taille, tomettes, schiste, mosaïque de galets, plancher cloué) sont tirés en
// coordonnées du monde puis découpés par le contour de chaque case : une pierre à cheval sur deux cases se
// raccorde sans joint. De près (lod 'relief'), les styles en relief font de chaque pierre un bloc
// chanfreiné, joints en creux (bloc, decaler).

import { hash, decouper, decaler } from '../../models/ouvrages/murs/polygones.js';

export { hash, decouper, decaler };

// bits du masque des voisins
export const B = { N: 1, E: 2, S: 4, O: 8, NE: 16, SE: 32, SO: 64, NO: 128 };
const OFFS = [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['O', -1, 0], ['NE', 1, -1], ['SE', 1, 1], ['SO', -1, 1], ['NO', -1, -1]];

export const cleCase = (i, j) => `${i},${j}`;

// masque des huit voisins d'une case ; a(i, j) → vrai si la case voisine est du même calque
export function bitsVoisins(a, i, j) {
  let m = 0;
  for (const [n, di, dj] of OFFS) if (a(i + di, j + dj)) m |= B[n];
  return m;
}

// forme d'une case d'après ses quatre voisins directs ; rot : quarts de tour (sens horaire, vue de dessus,
// +Z vers le bas) depuis la forme de référence : bout ouvert au N, droite N-S, angle N-E, T sans O
export function formeCase(bits) {
  const n = !!(bits & B.N);
  const e = !!(bits & B.E);
  const s = !!(bits & B.S);
  const o = !!(bits & B.O);
  const k = n + e + s + o;
  if (k === 0) return { forme: 'isolee', rot: 0 };
  if (k === 4) return { forme: 'croix', rot: 0 };
  if (k === 1) return { forme: 'bout', rot: n ? 0 : e ? 1 : s ? 2 : 3 };
  if (k === 3) return { forme: 'te', rot: !o ? 0 : !n ? 1 : !e ? 2 : 3 };
  if (n && s) return { forme: 'droite', rot: 0 };
  if (e && o) return { forme: 'droite', rot: 1 };
  return { forme: 'angle', rot: n && e ? 0 : e && s ? 1 : s && o ? 2 : 3 };
}

// coins dans l'ordre NO, NE, SE, SO ; chaque coin est entre deux côtés (avant, après, dans le sens horaire)
const COINS = [
  { nom: 'NO', u: 0, v: 0, avant: 'O', apres: 'N', diag: 'NO' },
  { nom: 'NE', u: 1, v: 0, avant: 'N', apres: 'E', diag: 'NE' },
  { nom: 'SE', u: 1, v: 1, avant: 'E', apres: 'S', diag: 'SE' },
  { nom: 'SO', u: 0, v: 1, avant: 'S', apres: 'O', diag: 'SO' },
];
// vers l'intérieur de la case, depuis chaque côté
const DEDANS = { N: [0, 1], E: [-1, 0], S: [0, -1], O: [1, 0] };

export function coinsCase(bits) {
  const out = {};
  for (const c of COINS) {
    const a = !!(bits & B[c.avant]);
    const b = !!(bits & B[c.apres]);
    const d = !!(bits & B[c.diag]);
    out[c.nom] = !a && !b ? 'exterieur' : a && b && !d ? 'interieur' : a && b ? 'plein' : 'bord';
  }
  return out;
}

// Contour d'une case en coordonnées de case (u, v ∈ [0, 1]) : échantillons { o (bord extérieur),
// i (bord intérieur de la bordure), libre (le segment qui part de cet échantillon longe un bord libre) },
// dans le sens horaire. R : rayon des coins extérieurs, bw : largeur de la bordure, nArc : segments par
// quart de cercle, seg : longueur visée d'une pierre de bordure (les côtés libres sont découpés).
export function contourCase(bits, { R = 0.45, bw = 0.14, nArc = 4, seg = 0.34 } = {}) {
  const coins = coinsCase(bits);
  const libre = (cote) => !(bits & B[cote]);
  const pts = [];
  for (let k = 0; k < 4; k++) {
    const c = COINS[k];
    const da = DEDANS[c.avant];
    const db = DEDANS[c.apres];
    if (coins[c.nom] === 'exterieur') {
      const cx = c.u + R * (da[0] + db[0]);
      const cz = c.v + R * (da[1] + db[1]);
      // de la normale extérieure du côté « avant » à celle du côté « après » (sens horaire)
      const a0 = Math.atan2(-da[1], -da[0]);
      let a1 = Math.atan2(-db[1], -db[0]);
      if (a1 < a0) a1 += Math.PI * 2;
      for (let s = 0; s <= nArc; s++) {
        const a = a0 + ((a1 - a0) * s) / nArc;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        // dernier point de l'arc : le segment suivant longe le côté « après »
        pts.push({ o: [cx + R * ca, cz + R * sa], i: [cx + (R - bw) * ca, cz + (R - bw) * sa], libre: s < nArc ? true : libre(c.apres) });
      }
    } else {
      const ia = libre(c.avant) ? bw : 0;
      const ib = libre(c.apres) ? bw : 0;
      pts.push({ o: [c.u, c.v], i: [c.u + da[0] * ia + db[0] * ib, c.v + da[1] * ia + db[1] * ib], libre: libre(c.apres) });
    }
    // côté « après » : découpé en pierres s'il est libre (jusqu'au premier échantillon du coin suivant)
    if (libre(c.apres) && seg > 0) {
      const p0 = pts[pts.length - 1];
      const suiv = COINS[(k + 1) % 4];
      const fin = coins[suiv.nom] === 'exterieur' ? premierArc(suiv, R, bw) : coinDroit(suiv, libre, bw);
      const L = Math.hypot(fin.o[0] - p0.o[0], fin.o[1] - p0.o[1]);
      const n = Math.max(1, Math.round(L / seg));
      for (let s = 1; s < n; s++) {
        const t = s / n;
        pts.push({ o: lerp2(p0.o, fin.o, t), i: lerp2(p0.i, fin.i, t), libre: true });
      }
    }
  }
  return { pts, coins };
}

function premierArc(c, R, bw) {
  const da = DEDANS[c.avant];
  const db = DEDANS[c.apres];
  const cx = c.u + R * (da[0] + db[0]);
  const cz = c.v + R * (da[1] + db[1]);
  const a = Math.atan2(-da[1], -da[0]);
  return { o: [cx + R * Math.cos(a), cz + R * Math.sin(a)], i: [cx + (R - bw) * Math.cos(a), cz + (R - bw) * Math.sin(a)] };
}

function coinDroit(c, libre, bw) {
  const da = DEDANS[c.avant];
  const db = DEDANS[c.apres];
  const ia = libre(c.avant) ? bw : 0;
  const ib = libre(c.apres) ? bw : 0;
  return { o: [c.u, c.v], i: [c.u + da[0] * ia + db[0] * ib, c.v + da[1] * ia + db[1] * ib] };
}

const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// ---------------------------------------------------------------------------
// Styles : couleurs douces de la DA (palette pastel chaude, jamais de noir), bordure et motif

export const STYLES = {
  paves: {
    nom: 'Pavés de pierre', joint: '#b9aa98', pierres: ['#ddd2c6', '#e6d4bd', '#d4c6b6', '#e2d8cc'],
    bord: { l: 0.16, h: 0.07, couleurs: ['#cbbba8', '#c4b3a0'], seg: 0.34 }, motif: 'paves',
  },
  dalles: {
    nom: 'Grandes dalles', joint: '#bfb2a2', pierres: ['#e8dccb', '#dfd2c0', '#eadfd2', '#d9ccbb'],
    bord: { l: 0.1, h: 0.05, couleurs: ['#cdbfae'], seg: 0.5 }, motif: 'dalles',
  },
  opus: {
    nom: 'Dalles irrégulières', joint: '#b8a796', pierres: ['#e3cdb7', '#dcc6be', '#e8d7c0', '#d6c3b5', '#e6d2c4'],
    bord: { l: 0.15, h: 0.06, couleurs: ['#cdb8a8', '#c6b4a6'], seg: 0.28 }, motif: 'opus',
  },
  galets: {
    nom: 'Galets ronds', joint: '#d9c9ac', pierres: ['#cfc3d4', '#dccbb8', '#d6d0c8', '#c9c0b8', '#e2d6c6'],
    bord: { l: 0.13, h: 0.07, couleurs: ['#c3b8c6', '#cdbfb0'], seg: 0.2 }, motif: 'galets',
  },
  arc: {
    nom: 'Pavés en arc', joint: '#b5a898', pierres: ['#d8cdc4', '#e2d6c8', '#cfc4bd', '#dccfc0'],
    bord: { l: 0.15, h: 0.06, couleurs: ['#c8b9a9'], seg: 0.3 }, motif: 'arc',
  },
  planches: {
    nom: 'Planches de bois', joint: '#9f7f66', pierres: ['#c98f5f', '#d49d6c', '#bf8a5e', '#e0b07e'],
    bord: { l: 0.12, h: 0.08, couleurs: ['#9f6b48'], seg: 1.2 }, motif: 'planches',
  },
  gravier: {
    nom: 'Gravier bordé', joint: '#dccdb2', pierres: ['#cbb9a0', '#e9dcc6', '#c9bcc2', '#d8c5ad'],
    bord: { l: 0.2, h: 0.09, couleurs: ['#d0c2b4', '#c6b8aa', '#d8cbbb'], seg: 0.36 }, motif: 'gravier',
  },
  // --- styles en relief (de près, lod 'relief') : chaque pierre est un bloc chanfreiné, joints en creux.
  // relief : { h : hauteur du bloc au-dessus du fond (m), ch : largeur du chanfrein (m) }
  chevrons: {
    nom: 'Briques en chevrons', joint: '#cdb7a2', pierres: ['#d9967a', '#e0a585', '#cf8c74', '#e6b394', '#d49a86'],
    bord: { l: 0.15, h: 0.07, couleurs: ['#c98a72', '#d29680'], seg: 0.3 }, motif: 'chevrons', relief: { h: 0.03, ch: 0.018 },
  },
  panneresses: {
    nom: 'Briques en panneresses', joint: '#d0bba7', pierres: ['#dc9c80', '#e3ad8e', '#d3917a', '#e8b89b', '#d7a08b'],
    bord: { l: 0.15, h: 0.07, couleurs: ['#c98a72', '#cf927b'], seg: 0.3 }, motif: 'panneresses', relief: { h: 0.03, ch: 0.018 },
  },
  taille: {
    nom: 'Pierre de taille', joint: '#c2b4a3', pierres: ['#eadfcd', '#e3d6c2', '#efe5d6', '#ddd0bd'],
    bord: { l: 0.18, h: 0.08, couleurs: ['#d3c5b1', '#cbbca8'], seg: 0.5 }, motif: 'taille', relief: { h: 0.035, ch: 0.035 },
  },
  tomettes: {
    nom: 'Tomettes hexagonales', joint: '#d6c3ad', pierres: ['#e3a07f', '#d98f72', '#eab08f', '#dc9a7e', '#e7a888'],
    bord: { l: 0.14, h: 0.06, couleurs: ['#c98a72', '#cf927b'], seg: 0.3 }, motif: 'tomettes', relief: { h: 0.022, ch: 0.014 },
  },
  schiste: {
    nom: 'Dalles de schiste', joint: '#bdb7b4', pierres: ['#b9bfcc', '#c4c3cf', '#adb6c2', '#cbc6c0', '#b4bcc0'],
    bord: { l: 0.16, h: 0.07, couleurs: ['#a9b0bc', '#b5b4be'], seg: 0.45 }, motif: 'schiste', relief: { h: 0.028, ch: 0.022 },
  },
  mosaique: {
    nom: 'Mosaïque de galets', joint: '#d8c7aa', pierres: ['#c9bccf', '#dcc8b2', '#d3cbc2', '#c4b9ae', '#e8dcca', '#b9afc0'],
    bord: { l: 0.14, h: 0.07, couleurs: ['#c9bba9', '#d3c6b6'], seg: 0.4 }, motif: 'mosaique', relief: { h: 0.03, ch: 0.025 },
  },
  plancher: {
    nom: 'Plancher cloué', joint: '#a7836a', pierres: ['#d6a676', '#cf9b6c', '#ddb183', '#c99468', '#d9ab7c'],
    bord: { l: 0.12, h: 0.08, couleurs: ['#a8744f'], seg: 1.2 }, motif: 'plancher', relief: { h: 0.03, ch: 0.012 },
  },
};
export const STYLE_IDS = Object.keys(STYLES);

// surélévations (m) : fond (joints), pierres du motif ; la bordure ajoute sa hauteur au fond
export const DY = { fond: 0.045, pierre: 0.07 };
// tête de clou du plancher (lavande grise, jamais de noir)
const CLOU = '#b7acb8';

// ---------------------------------------------------------------------------
// Petits outils géométriques



// rétrécit un polygone vers son centre de gravité (joints)
function retrecir(poly, g) {
  let cx = 0;
  let cz = 0;
  for (const p of poly) {
    cx += p[0];
    cz += p[1];
  }
  cx /= poly.length;
  cz /= poly.length;
  return poly.map(([x, z]) => {
    const dx = x - cx;
    const dz = z - cz;
    const d = Math.hypot(dx, dz) || 1;
    const k = Math.max(0, d - g) / d;
    return [cx + dx * k, cz + dz * k];
  });
}

const fract = (x) => x - Math.floor(x);

// ---------------------------------------------------------------------------
// Motifs : pierres (polygones en coordonnées du monde) qui touchent la boîte [x0, x1] × [z0, z1]
// ctx : { bits } pour les planches (sens de la pose)

function motifPaves(x0, z0, x1, z1) {
  const w = 0.4;
  const h = 0.25;
  const out = [];
  for (let r = Math.floor(z0 / h) - 1; r <= Math.ceil(z1 / h); r++) {
    const off = (r & 1) * (w / 2);
    for (let c = Math.floor((x0 - off) / w) - 1; c <= Math.ceil((x1 - off) / w); c++) {
      const xa = c * w + off;
      out.push({ poly: retrecir([[xa, r * h], [xa + w, r * h], [xa + w, (r + 1) * h], [xa, (r + 1) * h]], 0.03), k: hash(c, r, 11) });
    }
  }
  return out;
}

function motifDalles(x0, z0, x1, z1) {
  const w = 1;
  const out = [];
  for (let r = Math.floor(z0 / w) - 1; r <= Math.ceil(z1 / w); r++) {
    for (let c = Math.floor(x0 / w) - 1; c <= Math.ceil(x1 / w); c++) {
      out.push({ poly: retrecir([[c * w, r * w], [(c + 1) * w, r * w], [(c + 1) * w, (r + 1) * w], [c * w, (r + 1) * w]], 0.04), k: hash(c, r, 12) });
    }
  }
  return out;
}

// opus incertum : nœuds d'une grille de 0,46 m tirés au hasard (le même nœud pour toutes les cases)
function motifOpus(x0, z0, x1, z1) {
  const w = 0.46;
  const j = 0.16;
  const node = (c, r) => [c * w + (hash(c, r, 21) - 0.5) * 2 * j, r * w + (hash(c, r, 22) - 0.5) * 2 * j];
  const out = [];
  for (let r = Math.floor(z0 / w) - 1; r <= Math.ceil(z1 / w); r++) {
    for (let c = Math.floor(x0 / w) - 1; c <= Math.ceil(x1 / w); c++) {
      const q = [node(c, r), node(c + 1, r), node(c + 1, r + 1), node(c, r + 1)];
      // une sur trois coupée en deux triangles : formes plus variées
      if (hash(c, r, 23) < 0.33) {
        out.push({ poly: retrecir([q[0], q[1], q[2]], 0.035), k: hash(c, r, 24) });
        out.push({ poly: retrecir([q[0], q[2], q[3]], 0.035), k: hash(c, r, 25) });
      } else out.push({ poly: retrecir(q, 0.035), k: hash(c, r, 24) });
    }
  }
  return out;
}

// galets : hexagones sur un réseau décalé, rayon et place tirés au hasard
function motifGalets(x0, z0, x1, z1) {
  const w = 0.24;
  const h = w * 0.866;
  const out = [];
  for (let r = Math.floor(z0 / h) - 1; r <= Math.ceil(z1 / h); r++) {
    const off = (r & 1) * (w / 2);
    for (let c = Math.floor((x0 - off) / w) - 1; c <= Math.ceil((x1 - off) / w); c++) {
      const cx = c * w + off + (hash(c, r, 31) - 0.5) * 0.06;
      const cz = r * h + (hash(c, r, 32) - 0.5) * 0.06;
      const rr = 0.075 + hash(c, r, 33) * 0.035;
      const a0 = hash(c, r, 34) * Math.PI;
      const el = 0.8 + hash(c, r, 35) * 0.25;
      const poly = [];
      for (let s = 0; s < 6; s++) {
        const a = a0 + (s * Math.PI) / 3;
        poly.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr * el]);
      }
      out.push({ poly, k: hash(c, r, 36) });
    }
  }
  return out;
}

// pavés en arc : rangées de petits pavés courbées en arceaux (période P), rangées décalées d'un demi-pavé
function motifArc(x0, z0, x1, z1) {
  const w = 0.2;
  const h = 0.2;
  const P = 1.6;
  const A = 0.34;
  const bombe = (x) => {
    const t = fract(x / P) * 2 - 1;
    return A * (1 - t * t);
  };
  const out = [];
  for (let r = Math.floor(z0 / h) - 1; r <= Math.ceil((z1 + A) / h) + 1; r++) {
    const off = (r & 1) * (w / 2);
    for (let c = Math.floor((x0 - off) / w) - 1; c <= Math.ceil((x1 - off) / w); c++) {
      const xa = c * w + off;
      const xb = xa + w;
      const poly = [[xa, r * h - bombe(xa)], [xb, r * h - bombe(xb)], [xb, (r + 1) * h - bombe(xb)], [xa, (r + 1) * h - bombe(xa)]];
      out.push({ poly: retrecir(poly, 0.025), k: hash(c, r, 41) });
    }
  }
  return out;
}

// planches : en travers du chemin (le long de Z si le chemin file vers E-O, sinon le long de X)
function motifPlanches(x0, z0, x1, z1, ctx) {
  const ew = !!(ctx.bits & (B.E | B.O));
  const ns = !!(ctx.bits & (B.N | B.S));
  const lelongZ = ew && !ns;
  const w = 0.25;
  const out = [];
  if (lelongZ) {
    for (let c = Math.floor(x0 / w) - 1; c <= Math.ceil(x1 / w); c++) {
      const xa = c * w;
      out.push({ poly: [[xa + 0.015, z0 - 0.5], [xa + w - 0.015, z0 - 0.5], [xa + w - 0.015, z1 + 0.5], [xa + 0.015, z1 + 0.5]], k: hash(c, 0, 51) });
    }
  } else {
    for (let r = Math.floor(z0 / w) - 1; r <= Math.ceil(z1 / w); r++) {
      const za = r * w;
      out.push({ poly: [[x0 - 0.5, za + 0.015], [x1 + 0.5, za + 0.015], [x1 + 0.5, za + w - 0.015], [x0 - 0.5, za + w - 0.015]], k: hash(0, r, 51) });
    }
  }
  return out;
}

// gravier : petits grains triangulaires semés sur le fond
function motifGravier(x0, z0, x1, z1) {
  const w = 0.18;
  const out = [];
  for (let r = Math.floor(z0 / w); r <= Math.ceil(z1 / w); r++) {
    for (let c = Math.floor(x0 / w); c <= Math.ceil(x1 / w); c++) {
      const cx = (c + hash(c, r, 61)) * w;
      const cz = (r + hash(c, r, 62)) * w;
      const rr = 0.025 + hash(c, r, 63) * 0.03;
      const a = hash(c, r, 64) * Math.PI * 2;
      out.push({ poly: [0, 1, 2].map((s) => [cx + Math.cos(a + s * 2.094) * rr, cz + Math.sin(a + s * 2.094) * rr]), k: hash(c, r, 65), plat: true });
    }
  }
  return out;
}

// --- motifs des styles en relief ---------------------------------------------------------------------

// rectangle [xa, xb] × [za, zb] réduit d'un demi-joint g de chaque côté
const rect = (xa, za, xb, zb, g) => [[xa + g, za + g], [xb - g, za + g], [xb - g, zb - g], [xa + g, zb - g]];

// chevrons : briques 2 × 1 (unité W) en arêtes de poisson, motif tourné de 45° ; réseau (1, 1) et (2, −2),
// une brique couchée [0, 2] × [0, 1] et une debout [2, 3] × [−1, 1] par maille (pavage vérifié sans trou)
function motifChevrons(x0, z0, x1, z1) {
  const W = 0.15;
  const c = Math.SQRT1_2;
  // repère tourné (unités W) : u = (x + z)·c / W, v = (z − x)·c / W
  const vers = (u, v) => [(u - v) * c * W, (u + v) * c * W];
  let umin = Infinity;
  let umax = -Infinity;
  let vmin = Infinity;
  let vmax = -Infinity;
  for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) {
    const u = ((x + z) * c) / W;
    const v = ((z - x) * c) / W;
    umin = Math.min(umin, u);
    umax = Math.max(umax, u);
    vmin = Math.min(vmin, v);
    vmax = Math.max(vmax, v);
  }
  const g = 0.012 / W;
  const out = [];
  // origine de maille (n + 2m, n − 2m)
  const n0 = Math.floor((umin + vmin) / 2) - 3;
  const n1 = Math.ceil((umax + vmax) / 2) + 3;
  const m0 = Math.floor((umin - vmax) / 4) - 2;
  const m1 = Math.ceil((umax - vmin) / 4) + 2;
  for (let n = n0; n <= n1; n++) {
    for (let m = m0; m <= m1; m++) {
      const du = n + 2 * m;
      const dv = n - 2 * m;
      if (du > umax + 1 || du + 3 < umin || dv > vmax + 1 || dv + 1 < vmin - 1) continue;
      for (const [k, r] of [[0, rect(du, dv, du + 2, dv + 1, g)], [1, rect(du + 2, dv - 1, du + 3, dv + 1, g)]]) {
        out.push({ poly: r.map(([u, v]) => vers(u, v)), k: hash(n * 2 + k, m, 101) });
      }
    }
  }
  return out;
}

// panneresses : briques 30 × 15 cm le long de X, rangs décalés d'une demi-brique
function motifPanneresses(x0, z0, x1, z1) {
  const w = 0.3;
  const h = 0.15;
  const out = [];
  for (let r = Math.floor(z0 / h) - 1; r <= Math.ceil(z1 / h); r++) {
    const off = (r & 1) * (w / 2);
    for (let c = Math.floor((x0 - off) / w) - 1; c <= Math.ceil((x1 - off) / w); c++) {
      const xa = c * w + off;
      out.push({ poly: rect(xa, r * h, xa + w, (r + 1) * h, 0.011), k: hash(c, r, 111) });
    }
  }
  return out;
}

// pierre de taille : carreaux de 50 cm à joints croisés (alignés dans les deux sens)
function motifTaille(x0, z0, x1, z1) {
  const w = 0.5;
  const out = [];
  for (let r = Math.floor(z0 / w) - 1; r <= Math.ceil(z1 / w); r++) {
    for (let c = Math.floor(x0 / w) - 1; c <= Math.ceil(x1 / w); c++) {
      out.push({ poly: rect(c * w, r * w, (c + 1) * w, (r + 1) * w, 0.014), k: hash(c, r, 121) });
    }
  }
  return out;
}

// tomettes : hexagones à pointe vers ±Z (rayon 0,15 m), réseau hexagonal
function motifTomettes(x0, z0, x1, z1) {
  const R = 0.15;
  const dx = R * Math.sqrt(3);
  const dz = R * 1.5;
  const r = R - 0.009;
  const out = [];
  for (let l = Math.floor(z0 / dz) - 1; l <= Math.ceil(z1 / dz) + 1; l++) {
    const off = (l & 1) * (dx / 2);
    for (let c = Math.floor((x0 - off) / dx) - 1; c <= Math.ceil((x1 - off) / dx) + 1; c++) {
      const cx = c * dx + off;
      const cz = l * dz;
      const poly = [];
      for (let s = 0; s < 6; s++) {
        const a = Math.PI / 6 + (s * Math.PI) / 3;
        poly.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      }
      out.push({ poly, k: hash(c, l, 131) });
    }
  }
  return out;
}

// schiste : dalles allongées en rangs de 38 cm (bords de rang légèrement ondulés, rang par rang), joints
// montants biais tirés au hasard ; une dalle sur deux porte un second feuillet, plus petit
function motifSchiste(x0, z0, x1, z1) {
  const h = 0.38;
  const w = 0.72;
  const zr = (r) => r * h + (hash(r, 0, 141) - 0.5) * 0.09;
  const out = [];
  for (let r = Math.floor(z0 / h) - 1; r <= Math.ceil(z1 / h) + 1; r++) {
    const za = zr(r);
    const zb = zr(r + 1);
    const off = hash(r, 1, 142) * w;
    const xj = (c) => c * w + off + (hash(c, r, 143) - 0.5) * 0.36;
    const biais = (c) => (hash(c, r, 144) - 0.5) * 0.14;
    for (let c = Math.floor((x0 - off) / w) - 2; c <= Math.ceil((x1 - off) / w) + 1; c++) {
      const xa = xj(c);
      const xb = xj(c + 1);
      const ba = biais(c);
      const bb = biais(c + 1);
      const g = 0.012;
      const poly = [[xa - ba + g, za + g], [xb - bb - g, za + g], [xb + bb - g, zb - g], [xa + ba + g, zb - g]];
      const k = hash(c, r, 145);
      out.push({ poly, k });
      if (k < 0.5) out.push({ poly: decaler(poly, 0.05 + hash(c, r, 146) * 0.04) || poly, k: fract(k * 7.31), dessus: 0.016 });
    }
  }
  return out;
}

// mosaïque de galets posés de chant, en épi : rangs de 24 cm, galets inclinés de ±35° d'un rang à l'autre ;
// une bande claire tous les quatre rangs
function motifMosaique(x0, z0, x1, z1) {
  const dzr = 0.24;
  const dxr = 0.13;
  const out = [];
  for (let r = Math.floor(z0 / dzr) - 1; r <= Math.ceil(z1 / dzr) + 1; r++) {
    const a = (r & 1 ? 1 : -1) * 0.62;
    const bande = (((r % 4) + 4) % 4) === 0;
    for (let c = Math.floor(x0 / dxr) - 2; c <= Math.ceil(x1 / dxr) + 2; c++) {
      const cx = c * dxr + (hash(c, r, 151) - 0.5) * 0.025;
      const cz = (r + 0.5) * dzr + (hash(c, r, 152) - 0.5) * 0.025;
      // galets longs (≈ 26 cm) et serrés : le rang en est plein, le joint ne fait qu'un liseré
      const L = 0.122 + hash(c, r, 153) * 0.012;
      const l = 0.045 + hash(c, r, 154) * 0.006;
      const ca = Math.cos(Math.PI / 2 + a);
      const sa = Math.sin(Math.PI / 2 + a);
      const poly = [];
      for (let s = 0; s < 6; s++) {
        const t = (s * Math.PI) / 3;
        const u = Math.cos(t) * L;
        const v = Math.sin(t) * l;
        poly.push([cx + u * ca - v * sa, cz + u * sa + v * ca]);
      }
      const k = hash(c, r, 155);
      out.push({ poly, k: bande ? 0.67 + k * 0.33 : k * 0.67 });
    }
  }
  return out;
}

// plancher cloué : lames de 20 cm le long de X, bouts décalés de rang en rang ; deux clous par lame sur
// chaque lambourde (tous les 60 cm)
function motifPlancher(x0, z0, x1, z1) {
  const w = 0.2;
  const L = 1.2;
  const J = 0.6;
  const out = [];
  for (let r = Math.floor(z0 / w) - 1; r <= Math.ceil(z1 / w); r++) {
    const off = Math.floor(hash(r, 0, 161) * 4) * 0.3;
    for (let c = Math.floor((x0 - off) / L) - 1; c <= Math.ceil((x1 - off) / L); c++) {
      const xa = c * L + off;
      out.push({ poly: rect(xa, r * w, xa + L, (r + 1) * w, 0.008), k: hash(c, r, 162) });
    }
    for (let q = Math.floor(x0 / J) - 1; q <= Math.ceil(x1 / J); q++) {
      const x = q * J + J / 2;
      for (const z of [r * w + 0.05, (r + 1) * w - 0.05]) {
        const e = 0.013;
        out.push({ poly: [[x - e, z - e], [x + e, z - e], [x + e, z + e], [x - e, z + e]], k: 0, clou: true });
      }
    }
  }
  return out;
}

const MOTIFS = {
  paves: motifPaves, dalles: motifDalles, opus: motifOpus, galets: motifGalets, arc: motifArc, planches: motifPlanches, gravier: motifGravier,
  chevrons: motifChevrons, panneresses: motifPanneresses, taille: motifTaille, tomettes: motifTomettes, schiste: motifSchiste, mosaique: motifMosaique, plancher: motifPlancher,
};


// ---------------------------------------------------------------------------
// Géométrie d'une case : { pos: [x, z, dy, …], col: [r, g, b, …] (0..1), idx: [...] } ; x, z absolus.
// lod 'relief' (de près) : comme 'detail', les styles à relief en blocs chanfreinés ; 'detail' : motif à
// dessus plats, bordure en pierres avec chant ; 'simple' : fond uni et bordure plate (au loin).

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const RGB = new Map();
function couleur(hex, k = 0.5, amp = 0.06) {
  let c = RGB.get(hex);
  if (!c) RGB.set(hex, (c = rgb(hex)));
  const f = 1 + (k - 0.5) * 2 * amp;
  return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
}

// aire signée (positive : sens du contour des cases, face vers le haut)
function aire(poly) {
  let a = 0;
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k];
    const q = poly[(k + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a;
}

export function geometrieCase({ style, i, j, taille = 1, bits = 0, lod = 'detail' }) {
  const S = STYLES[style] || STYLES.paves;
  const s = taille;
  const x0 = i * s;
  const z0 = j * s;
  // 'relief' (de près) : blocs chanfreinés pour les styles qui en ont ; les autres le rendent comme 'detail'
  const relief = lod === 'relief' && !!S.relief;
  const detail = lod === 'detail' || lod === 'relief';
  const bord = S.bord;
  const bw = bord ? Math.min(0.3, bord.l / s) : 0;
  const { pts, coins } = contourCase(bits, { R: 0.45, bw, nArc: detail ? 4 : 2, seg: bord && detail ? bord.seg / s : 0 });
  const pos = [];
  const col = [];
  const idx = [];
  const W = (u, v) => [x0 + u * s, z0 + v * s];
  const sommet = (x, z, dy, c) => {
    pos.push(x, z, dy);
    col.push(c[0], c[1], c[2]);
    return pos.length / 3 - 1;
  };
  // polygone convexe en éventail, face vers +Y quel que soit son sens
  const eventail = (poly, dy, c) => {
    const p = aire(poly) >= 0 ? poly : [...poly].reverse();
    const b = pos.length / 3;
    for (const q of p) sommet(q[0], q[1], dy, c);
    for (let k = 1; k < p.length - 1; k++) idx.push(b, b + k + 1, b + k);
  };
  // chant vertical entre deux points du contour extérieur (face vers l'extérieur)
  const chant = (a, b, dyBas, dyHaut, c) => {
    const n = pos.length / 3;
    sommet(a[0], a[1], dyBas, c);
    sommet(b[0], b[1], dyBas, c);
    sommet(b[0], b[1], dyHaut, c);
    sommet(a[0], a[1], dyHaut, c);
    idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
  };

  const inner = pts.map((p) => W(p.i[0], p.i[1]));
  // polygone en éventail, surélévation par sommet (facettes en pente du chanfrein)
  const eventailDy = (poly, dyDe, c) => {
    const p = aire(poly) >= 0 ? poly : [...poly].reverse();
    const b = pos.length / 3;
    for (const q of p) sommet(q[0], q[1], dyDe(q[0], q[1]), c);
    for (let k = 1; k < p.length - 1; k++) idx.push(b, b + k + 1, b + k);
  };
  // bloc chanfreiné (styles en relief) : dessus décalé de ch vers l'intérieur à dyH, une facette plane par
  // côté qui descend jusqu'à dyB sur le contour de la pierre ; tout est découpé par le dedans de la case,
  // si bien qu'une pierre à cheval sur deux cases se raccorde sans joint
  const bloc = (poly0, dyB, dyH, ch, c) => {
    const p = aire(poly0) >= 0 ? poly0 : [...poly0].reverse();
    let d = ch;
    let inn = decaler(p, d);
    if (!inn) inn = decaler(p, (d *= 0.5));
    if (!inn) {
      const q = decouper(p, inner);
      if (q.length >= 3 && Math.abs(aire(q)) > 1e-6) eventail(q, dyH, c);
      return;
    }
    const top = decouper(inn, inner);
    if (top.length >= 3 && Math.abs(aire(top)) > 1e-6) eventail(top, dyH, c);
    const n = p.length;
    for (let k = 0; k < n; k++) {
      const a = p[k];
      const b = p[(k + 1) % n];
      const f = decouper([a, b, inn[(k + 1) % n], inn[k]], inner);
      if (f.length < 3 || Math.abs(aire(f)) < 1e-7) continue;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let nx = -(b[1] - a[1]) / L;
      let nz = (b[0] - a[0]) / L;
      if ((inn[k][0] - a[0]) * nx + (inn[k][1] - a[1]) * nz < 0) {
        nx = -nx;
        nz = -nz;
      }
      const dyDe = (x, z) => dyB + (dyH - dyB) * Math.min(1, Math.max(0, ((x - a[0]) * nx + (z - a[1]) * nz) / d));
      eventailDy(f, dyDe, c);
    }
  };
  // 1. fond (joints) : le dedans de la bordure ; au loin, teinte moyenne des pierres
  eventail(inner, DY.fond, detail ? couleur(S.joint) : moyenne(S.pierres));

  // 2. motif découpé par le dedans de la bordure
  if (detail) {
    const motif = MOTIFS[S.motif] || motifPaves;
    const R = S.relief;
    for (const st of motif(x0, z0, x0 + s, z0 + s, { bits })) {
      const c = st.clou ? couleur(CLOU, 0.5, 0) : couleur(S.pierres[Math.floor(st.k * S.pierres.length) % S.pierres.length], fract(st.k * 977.13), 0.05);
      if (relief && !st.plat) {
        // bloc chanfreiné : dessus à la hauteur du bloc (un feuillet de schiste s'y ajoute), facettes du
        // chanfrein jusqu'au fond ; un clou est une petite tête posée sur la lame
        const haut = DY.fond + R.h + (st.k - 0.5) * 0.008;
        if (st.clou) {
          const poly = decouper(st.poly, inner);
          if (poly.length >= 3) eventail(poly, DY.fond + R.h + 0.004, c);
        } else bloc(st.poly, st.dessus ? haut : DY.fond, haut + (st.dessus || 0), st.dessus ? R.ch * 0.8 : R.ch, c);
        continue;
      }
      if (st.dessus || st.clou) continue;
      const poly = decouper(st.poly, inner);
      if (poly.length < 3 || Math.abs(aire(poly)) < 1e-5) continue;
      eventail(poly, st.plat ? DY.fond + 0.008 : DY.pierre + (st.k - 0.5) * 0.012, c);
    }
  }

  // 3. bordure : pierres entre le contour extérieur et le dedans, le long des segments libres
  if (bord) {
    const n = pts.length;
    for (let k = 0; k < n; k++) {
      const p = pts[k];
      if (!p.libre) continue;
      const q = pts[(k + 1) % n];
      const o0 = W(p.o[0], p.o[1]);
      const o1 = W(q.o[0], q.o[1]);
      const i0 = W(p.i[0], p.i[1]);
      const i1 = W(q.i[0], q.i[1]);
      if (Math.hypot(o1[0] - o0[0], o1[1] - o0[1]) < 1e-4) continue;
      const kk = hash(i * 7 + k, j * 13 + k, 71);
      const c = couleur(bord.couleurs[Math.floor(kk * bord.couleurs.length) % bord.couleurs.length], hash(i, j, k + 80), 0.07);
      const dyH = DY.fond + bord.h * (detail ? 0.85 + kk * 0.3 : 1);
      const quad = detail ? retrecir([o0, o1, i1, i0], 0.012) : [o0, o1, i1, i0];
      eventail(quad, dyH, c);
      if (detail) chant(quad[0], quad[1], 0, dyH, assombrir(c, 0.88));
    }
    // pierres d'angle des coins intérieurs : ferment le L des bordures voisines
    for (const cn of COINS) {
      if (coins[cn.nom] !== 'interieur') continue;
      const da = DEDANS[cn.avant];
      const db = DEDANS[cn.apres];
      const quad = [
        W(cn.u, cn.v),
        W(cn.u + da[0] * bw, cn.v + da[1] * bw),
        W(cn.u + (da[0] + db[0]) * bw, cn.v + (da[1] + db[1]) * bw),
        W(cn.u + db[0] * bw, cn.v + db[1] * bw),
      ];
      eventail(quad, DY.fond + bord.h, couleur(bord.couleurs[0], hash(i, j, 90), 0.07));
    }
  }
  return { pos, col, idx };
}

function moyenne(hexs) {
  const m = [0, 0, 0];
  for (const h of hexs) {
    const c = couleur(h);
    m[0] += c[0] / hexs.length;
    m[1] += c[1] / hexs.length;
    m[2] += c[2] / hexs.length;
  }
  return m;
}

const assombrir = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

// ---------------------------------------------------------------------------
// Tracé d'une ligne entre deux cases (outil « ligne ») : cases du segment, épaissies en travers d'une
// largeur de 1 à 4 cases (centrée, décalée vers +i / +j pour une largeur paire) ; d'un point : carré
export function casesLigne(a, b, largeur = 1) {
  const out = new Map();
  const [i0, j0] = a;
  const [i1, j1] = b;
  const n = Math.max(Math.abs(i1 - i0), Math.abs(j1 - j0));
  const lo = -Math.floor((largeur - 1) / 2);
  const hi = lo + largeur - 1;
  // épaisseur en travers : en j pour une ligne plutôt horizontale, en i sinon, des deux pour un point
  const enI = n === 0 || Math.abs(j1 - j0) > Math.abs(i1 - i0);
  const enJ = n === 0 || !enI;
  for (let s = 0; s <= n; s++) {
    const t = n ? s / n : 0;
    const i = Math.round(i0 + (i1 - i0) * t);
    const j = Math.round(j0 + (j1 - j0) * t);
    for (let di = enI ? lo : 0; di <= (enI ? hi : 0); di++) {
      for (let dj = enJ ? lo : 0; dj <= (enJ ? hi : 0); dj++) out.set(cleCase(i + di, j + dj), [i + di, j + dj]);
    }
  }
  return [...out.values()];
}

// pinceau carré de largeur l autour d'une case (peinture au clic-glisser)
export function casesPinceau(i, j, largeur = 1) {
  return casesLigne([i, j], [i, j], largeur);
}

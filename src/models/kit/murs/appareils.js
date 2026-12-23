// Appareils de maçonnerie (briques, pierres, colombages, planches, pisé) : vraie géométrie en relief, sans texture. Venus
// des murs modulaires STR-030 à STR-037 (retirés le 23/12/2026), ils servent aux faces habillées (gameplay/faces.js).
//
// Un mur est une âme (couleur du mortier, des joints) sur laquelle chaque brique, pierre, poutre ou lame
// est un bloc chanfreiné en saillie : dessus plat décalé vers l'intérieur, une facette plane par côté qui
// redescend jusqu'à l'âme. Les blocs sont tirés en coordonnées du mur (x le long du mur, y vers le haut),
// puis découpés par les rectangles de la face (une baie coupe la face en quatre rectangles) : le motif a
// une période de 1 m, si bien que deux pans posés bout à bout sur la grille se raccordent sans joint.
// Découpe et décalage des polygones : polygones.js (pur, sans THREE ; les chemins au sol le reprennent).
// Facettes à normales plates (le chanfrein se lit au rendu toon), couleurs par sommet, une teinte par bloc
// tirée d'un hasard reproductible, jamais de noir (rien sous #3d3049).
import * as THREE from 'three';
import { decouper, decaler, hash } from './polygones.js';
import { MATIERES } from '../../../render/builder.js';

// épaisseur du mur (m) par matériau v : brique, pierre de taille, moellons, colombages, planches, pisé
const EPAISSEUR = [0.3, 0.32, 0.36, 0.26, 0.16, 0.4];
const FONDATION = 0.45; // le mur descend sous le sol (pentes douces sans jour)
const SOCLE = 0.6; // soubassement de pierre des colombages

const fract = (x) => x - Math.floor(x);

// ---------------------------------------------------------------------------------------------------------
// Maille : triangles colorés accumulés, rendus en une géométrie compatible avec Builder.addBuilt
// (position, normal, color, aId, aTint, aSway)

const _c = new THREE.Color();
export function teinte(hex, k = 0.5, amp = 0.06) {
  _c.set(hex);
  const f = 1 + (k - 0.5) * 2 * amp;
  return [Math.min(1, _c.r * f), Math.min(1, _c.g * f), Math.min(1, _c.b * f)];
}

export class Maille {
  constructor() {
    this.pos = [];
    this.col = [];
    this.ids = [];
    // matière réaliste des triangles suivants (code de MATIERES, render/builder.js ; 0 = aucune)
    this.mat = 0;
    this.mats = [];
  }

  tri(a, b, c, col, id) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let k = 0; k < 3; k++) {
      this.col.push(col[0], col[1], col[2]);
      this.ids.push(id);
      this.mats.push(this.mat);
    }
  }

  // polygone convexe en éventail, tourné vers dehors (vecteur) quel que soit son sens
  poly(pts, col, id, dehors = null) {
    if (pts.length < 3) return;
    let p = pts;
    if (dehors) {
      const n = normale(pts);
      if (n[0] * dehors[0] + n[1] * dehors[1] + n[2] * dehors[2] < 0) p = [...pts].reverse();
    }
    for (let k = 1; k < p.length - 1; k++) this.tri(p[0], p[k], p[k + 1], col, id);
  }

  get triangles() {
    return this.pos.length / 9;
  }

  geo() {
    const g = new THREE.BufferGeometry();
    const n = this.pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aId', new THREE.Float32BufferAttribute(this.ids, 1));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(new Float32Array(n).fill(0), 1));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    // attribut posé seulement si une matière a été déclarée (les autres géométries ne changent pas)
    if (this.mats.some((v) => v > 0)) g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mats, 1));
    return g;
  }
}

// normale (non normée) de Newell d'un polygone 3D
function normale(pts) {
  const n = [0, 0, 0];
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k];
    const b = pts[(k + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}

const aire2 = (poly) => {
  let a = 0;
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k];
    const q = poly[(k + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// ---------------------------------------------------------------------------------------------------------
// Faces : repère { o, u, v, n } ; un point (a, b) de la face à la saillie w est o + a·u + b·v + w·n

export function face(o, u, v, n) {
  return { o, u, v, n };
}
const point = (F, a, b, w) => [
  F.o[0] + a * F.u[0] + b * F.v[0] + w * F.n[0],
  F.o[1] + a * F.u[1] + b * F.v[1] + w * F.n[1],
  F.o[2] + a * F.u[2] + b * F.v[2] + w * F.n[2],
];

// polygone de la face, saillie par sommet (fonction de (a, b)), tourné vers n
function polyFace(m, F, poly, wDe, col, id) {
  if (poly.length < 3 || Math.abs(aire2(poly)) < 1e-8) return;
  m.poly(poly.map(([a, b]) => point(F, a, b, wDe(a, b))), col, id, F.n);
}

// bloc chanfreiné sur la face F : polygone convexe (a, b), découpé par le polygone convexe clip ; dessus à
// w0 + r, facettes du chanfrein (largeur ch) jusqu'à w0
export function bloc(m, F, poly0, clip, w0, r, ch, col, id) {
  const p = aire2(poly0) >= 0 ? poly0 : [...poly0].reverse();
  let d = ch;
  let inn = decaler(p, d);
  if (!inn) inn = decaler(p, (d *= 0.5));
  if (!inn) {
    polyFace(m, F, decouper(p, clip), () => w0 + r, col, id);
    return;
  }
  polyFace(m, F, decouper(inn, clip), () => w0 + r, col, id);
  const n = p.length;
  for (let k = 0; k < n; k++) {
    const a = p[k];
    const b = p[(k + 1) % n];
    const f = decouper([a, b, inn[(k + 1) % n], inn[k]], clip);
    if (f.length < 3) continue;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nx = -(b[1] - a[1]) / L;
    let ny = (b[0] - a[0]) / L;
    if ((inn[k][0] - a[0]) * nx + (inn[k][1] - a[1]) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    polyFace(m, F, f, (x, y) => w0 + r * Math.min(1, Math.max(0, ((x - a[0]) * nx + (y - a[1]) * ny) / d)), col, id);
  }
}

// plan de la face (âme, joints) sur un polygone
export function plan(m, F, poly, w, col, id) {
  polyFace(m, F, poly, () => w, col, id);
}

// boîte chanfreinée (centre, demi-tailles, chanfrein) : 6 faces, 12 chanfreins, 8 coins (44 triangles) ;
// chanfrein nul : boîte simple
export function boite(m, c, s, ch, col, id) {
  const [cx, cy, cz] = c;
  const k = Math.min(ch, s[0] * 0.45, s[1] * 0.45, s[2] * 0.45);
  const P = (v) => [cx + v[0], cy + v[1], cz + v[2]];
  // sans chanfrein : boîte simple (12 triangles)
  if (k <= 0) {
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      const l = (i + 2) % 3;
      for (const sg of [-1, 1]) {
        const q = [];
        for (const [dj, dl] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const v = [0, 0, 0];
          v[i] = sg * s[i];
          v[j] = dj * s[j];
          v[l] = dl * s[l];
          q.push(P(v));
        }
        const d = [0, 0, 0];
        d[i] = sg;
        m.poly(q, col, id, d);
      }
    }
    return;
  }
  const ax = [s[0] - k, s[1] - k, s[2] - k];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    const l = (i + 2) % 3;
    for (const sg of [-1, 1]) {
      const q = [];
      for (const [dj, dl] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const v = [0, 0, 0];
        v[i] = sg * s[i];
        v[j] = dj * ax[j];
        v[l] = dl * ax[l];
        q.push(P(v));
      }
      const d = [0, 0, 0];
      d[i] = sg;
      m.poly(q, col, id, d);
    }
    // chanfreins des arêtes parallèles à l
    for (const si of [-1, 1]) {
      for (const sj of [-1, 1]) {
        const q = [];
        for (const [a, b, sl] of [[1, 0, -1], [1, 0, 1], [0, 1, 1], [0, 1, -1]]) {
          const v = [0, 0, 0];
          v[i] = si * (a ? s[i] : ax[i]);
          v[j] = sj * (b ? s[j] : ax[j]);
          v[l] = sl * ax[l];
          q.push(P(v));
        }
        const d = [0, 0, 0];
        d[i] = si;
        d[j] = sj;
        m.poly(q, col, id, d);
      }
    }
  }
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      for (const c of [-1, 1]) {
        m.poly([P([a * s[0], b * ax[1], c * ax[2]]), P([a * ax[0], b * s[1], c * ax[2]]), P([a * ax[0], b * ax[1], c * s[2]])], col, id, [a, b, c]);
      }
    }
  }
}

// profil (z, y) extrudé le long de x de x0 à x1, bouts fermés ; faces orientées depuis le centre du profil
export function extruder(m, profil, x0, x1, col, id, bouts = true) {
  let cz = 0;
  let cy = 0;
  for (const [z, y] of profil) {
    cz += z / profil.length;
    cy += y / profil.length;
  }
  const n = profil.length;
  for (let k = 0; k < n; k++) {
    const [za, ya] = profil[k];
    const [zb, yb] = profil[(k + 1) % n];
    m.poly([[x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb]], col, id, [0, (ya + yb) / 2 - cy, (za + zb) / 2 - cz]);
  }
  if (bouts) {
    m.poly(profil.map(([z, y]) => [x0, y, z]), col, id, [-1, 0, 0]);
    m.poly(profil.map(([z, y]) => [x1, y, z]), col, id, [1, 0, 0]);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Motifs : blocs { poly: [[x, y]…], col, k, r?, ch? } en coordonnées du mur qui touchent [x0, x1] × [y0, y1]
// ctx : { L : longueur de la pièce, h : hauteur, ouv : baie éventuelle, face : 0 ou 1 }

// un bloc qui chevauche un mètre entier (raccord entre deux pièces) prend une teinte tirée de son seul rang :
// ses deux moitiés, construites par deux pièces voisines, ont la même couleur
const aCheval = (xa, xb) => Math.floor(xa + 1e-6) !== Math.floor(xb - 1e-6);
const choix = (liste, k) => liste[Math.floor(k * liste.length) % liste.length];
const norm2 = (v) => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

// briques 33 × 15 cm (trois au mètre ; assises calées sur la hauteur du mur : un nombre entier de rangs
// d'environ 15 cm), joints de 11 mm, rangs décalés d'une demi-brique
export const assise = (h, pas) => h / Math.max(1, Math.round(h / pas));
function briques(M, x0, y0, x1, y1, ctx) {
  const hb = assise(ctx?.h || 2.5, 0.15);
  const lb = 1 / 3;
  const g = 0.0055;
  const out = [];
  for (let r = Math.floor(y0 / hb + 1e-6); r * hb < y1 - 1e-6; r++) {
    const off = r & 1 ? lb / 2 : 0;
    for (let c = Math.floor((x0 - off) / lb + 1e-6); c * lb + off < x1 - 1e-6; c++) {
      const xa = c * lb + off;
      const xb = xa + lb;
      const k = aCheval(xa, xb) ? hash(r, 7, 301) : hash(c, r, 302);
      out.push({ poly: rect(xa + g, r * hb + g, xb - g, (r + 1) * hb - g), col: teinte(choix(M.pierres, k), fract(k * 91.7), 0.06), k });
    }
  }
  return out;
}

// pierre de taille : assises de 25 cm, blocs de 50 cm décalés d'un quart de mètre, chanfrein large
function taille(M, x0, y0, x1, y1) {
  const hc = 0.25;
  const lc = 0.5;
  const g = 0.0045;
  const out = [];
  for (let r = Math.floor(y0 / hc + 1e-6); r * hc < y1 - 1e-6; r++) {
    const off = r & 1 ? lc / 2 : 0;
    for (let c = Math.floor((x0 - off) / lc + 1e-6); c * lc + off < x1 - 1e-6; c++) {
      const xa = c * lc + off;
      const xb = xa + lc;
      const k = aCheval(xa, xb) ? hash(r, 7, 311) : hash(c, r, 312);
      out.push({ poly: rect(xa + g, r * hc + g, xb - g, (r + 1) * hc - g), col: teinte(choix(M.pierres, k), fract(k * 53.1), 0.05), k });
    }
  }
  return out;
}

// moellons en assises réglées : rangs horizontaux de 26 cm (hauteur tirée par rang), longueurs inégales,
// coins abattus (octogone irrégulier : pierre arrondie), joints d'épaisseur variable
function moellons(M, x0, y0, x1, y1) {
  const out = [];
  const yr = (r) => (r <= 0 ? 0 : r * 0.26 + (hash(r, 0, 321) - 0.5) * 0.06);
  for (let r = Math.max(0, Math.floor(y0 / 0.26) - 1); yr(r) < y1; r++) {
    const ya = yr(r);
    const yb = yr(r + 1);
    if (yb <= y0) continue;
    const w = 0.42;
    const off = hash(r, 1, 322) * w;
    const xn = (c) => c * w + off + (hash(c, r, 323) - 0.5) * 0.18;
    for (let c = Math.floor((x0 - off) / w) - 1; xn(c) < x1; c++) {
      const xa = xn(c);
      const xb = xn(c + 1);
      if (xb <= x0) continue;
      const k = aCheval(xa, xb) ? hash(r, 9, 324) : hash(c, r, 325);
      const g = 0.011 + hash(c, r, 326) * 0.008;
      const gb = g + hash(c, r, 327) * 0.012;
      const q4 = [[xa + g, ya + gb], [xb - g, ya + g], [xb - g, yb - g], [xa + g, yb - gb * 0.6]];
      // deux coins opposés abattus (tirés au hasard) : la pierre s'arrondit pour 16 triangles
      const coupe = 0.03 + hash(c, r, 328) * 0.035;
      const paire = hash(c, r, 329) < 0.5 ? 0 : 1;
      const poly = [];
      for (let s = 0; s < 4; s++) {
        const q = q4[s];
        if ((s & 1) !== paire) {
          poly.push(q);
          continue;
        }
        const p = q4[(s + 3) % 4];
        const t = q4[(s + 1) % 4];
        const l1 = Math.min(coupe, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.3);
        const l2 = Math.min(coupe, Math.hypot(t[0] - q[0], t[1] - q[1]) * 0.3);
        const u1 = norm2([p[0] - q[0], p[1] - q[1]]);
        const u2 = norm2([t[0] - q[0], t[1] - q[1]]);
        poly.push([q[0] + u1[0] * l1, q[1] + u1[1] * l1], [q[0] + u2[0] * l2, q[1] + u2[1] * l2]);
      }
      out.push({ poly, col: teinte(choix(M.pierres, k), fract(k * 37.3), 0.07), k });
    }
  }
  return out;
}

// colombages sur soubassement : moellons jusqu'à SOCLE, sablières basse et haute, poteaux à chaque mètre
// (coupés en deux par le raccord : deux pièces voisines font un poteau entier), entretoise à mi-hauteur,
// décharge en biais dans le panneau bas de chaque travée (sauf celles d'une baie) ; torchis : l'âme
function colombages(M, x0, y0, x1, y1, ctx) {
  const out = [];
  if (y0 < SOCLE) {
    for (const b of moellons(MATERIAUX[2], x0, y0, x1, SOCLE)) {
      out.push({ ...b, r: 0.045, ch: 0.032, poly: b.poly.map(([x, y]) => [x, Math.min(y, SOCLE - 0.012)]) });
    }
  }
  const h = ctx.h;
  if (h <= SOCLE + 0.3) return out;
  const bas = [SOCLE, SOCLE + 0.16];
  const haut = [h - 0.16, h];
  const mi = (bas[1] + haut[0]) / 2;
  const bois = (poly, k) => out.push({ poly, col: teinte(choix(M.pierres, k), fract(k * 17.9), 0.05), k });
  bois(rect(x0 - 1, bas[0] + 0.004, x1 + 1, bas[1] - 0.004), hash(1, 0, 331));
  if (h > SOCLE + 0.8) bois(rect(x0 - 1, haut[0] + 0.004, x1 + 1, haut[1] - 0.004), hash(2, 0, 331));
  const ouv = ctx.ouv;
  for (let mtr = Math.floor(x0) - 1; mtr <= Math.ceil(x1); mtr++) {
    const dansBaie = ouv && mtr + 1 > ouv.x0 - 0.1 && mtr < ouv.x1 + 0.1;
    const poteauBaie = ouv && mtr > ouv.x0 - 0.2 && mtr < ouv.x1 + 0.2;
    if (!poteauBaie || ouv.y1 < haut[0] - 0.1) bois(rect(mtr - 0.09 + 0.004, bas[1], mtr + 0.09 - 0.004, haut[0]), hash(mtr, 3, 332));
    if (h < SOCLE + 1.2) continue;
    bois(rect(mtr + 0.09, mi - 0.065, mtr + 0.91, mi + 0.065), hash(mtr, 4, 333));
    if (dansBaie) continue;
    const sens = mtr & 1 ? 1 : -1;
    const ya = bas[1];
    const yb = mi - 0.065;
    const xa = sens > 0 ? mtr + 0.09 : mtr + 0.91;
    const xb = sens > 0 ? mtr + 0.91 : mtr + 0.09;
    const lw = 0.15 * sens;
    bois([[xa, ya], [xa + lw, ya], [xb, yb], [xb - lw, yb]], hash(mtr, 5, 334));
  }
  return out;
}

// planches verticales de 20 cm, couvre-joints de 5 cm sur chaque raccord de lames, deux lisses
function planches(M, x0, y0, x1, y1, ctx) {
  const out = [];
  const w = 0.2;
  const h = ctx.h;
  for (let c = Math.floor(x0 / w + 1e-6); c * w < x1 - 1e-6; c++) {
    const k = hash(c, 0, 341);
    out.push({ poly: rect(c * w + 0.004, 0.04, (c + 1) * w - 0.004, h - 0.004), col: teinte(choix(M.pierres, k), fract(k * 29.3), 0.06), k });
  }
  for (let c = Math.ceil(x0 / w - 1e-6); c * w <= x1 + 1e-6; c++) {
    const k = hash(c, 1, 342);
    out.push({ poly: rect(c * w - 0.026, 0.05, c * w + 0.026, h - 0.03), col: teinte(M.couvre, k, 0.05), k, r: 0.034, ch: 0.01 });
  }
  const lisses = h > 1.2 ? [0.32, h - 0.45] : [h * 0.45];
  for (const y of lisses) out.push({ poly: rect(x0 - 1, y, x1 + 1, y + 0.12), col: teinte(M.lisse, hash(Math.round(y * 10), 2, 343), 0.04), k: 0.5, r: 0.052, ch: 0.014 });
  return out;
}

// pisé enduit : banchées de 50 cm (enduit à chant arrondi, sillon entre deux levées) ; çà et là l'enduit
// manque et laisse voir le pisé et ses galets
function pise(M, x0, y0, x1, y1, ctx) {
  const out = [];
  const hl = 0.5;
  for (let r = Math.floor(y0 / hl + 1e-6); r * hl < y1 - 1e-6; r++) {
    const ya = r * hl + 0.006;
    const yb = Math.min((r + 1) * hl, ctx.h) - 0.006;
    // trous dans l'enduit : au plus un par mètre et par levée, jamais dans la levée du bas
    const trous = [];
    for (let mtr = Math.floor(x0); mtr < Math.ceil(x1); mtr++) {
      if (r === 0 || yb - ya < 0.3 || hash(mtr, r, 351 + ctx.face) > 0.24) continue;
      const a = mtr + 0.15 + hash(mtr, r, 352) * 0.4;
      trous.push([a, a + 0.22 + hash(mtr, r, 353) * 0.18]);
    }
    let xa = x0 - 1;
    const k = hash(r, 0, 354);
    const col = teinte(choix(M.pierres, k), 0.5, 0.03);
    for (const [ta, tb] of [...trous, [x1 + 1, x1 + 2]]) {
      out.push({ poly: rect(xa, ya, ta, yb), col, k, r: M.r + (k - 0.5) * 0.006 });
      if (ta > x1) break;
      // pisé à nu, un peu en retrait, et ses galets
      const yc = (ya + yb) / 2;
      const hh = (yb - ya) * 0.42;
      const s = Math.round(ta * 100);
      out.push({ poly: [[ta + 0.03, yc - hh], [tb - 0.04, yc - hh * 0.8], [tb - 0.02, yc + hh * 0.7], [ta + 0.05, yc + hh]], col: teinte(M.nu, hash(s, r, 355), 0.05), k: 0.5, r: 0.008, ch: 0.012 });
      for (let q = 0; q < 3; q++) {
        const gx = ta + 0.06 + hash(s, q, 356) * (tb - ta - 0.12);
        const gy = yc + (hash(s, q, 357) - 0.5) * hh;
        const rr = 0.022 + hash(s, q, 358) * 0.015;
        const poly = [];
        for (let e = 0; e < 6; e++) poly.push([gx + Math.cos((e * Math.PI) / 3) * rr, gy + Math.sin((e * Math.PI) / 3) * rr * 0.8]);
        out.push({ poly, col: teinte(choix(M.galets, hash(q, s, 359)), 0.5, 0.05), k: 0.5, r: 0.018, ch: 0.01 });
      }
      xa = tb;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Matériaux (paramètre v) : épaisseur (physique.js), saillie r et chanfrein ch des blocs, couleurs, motif,
// chaperon par défaut (1 tuiles, 2 pierre, 3 planche, 4 enduit arrondi), volets, embrasure

export const MATERIAUX = [
  {
    nom: 'Brique', motif: briques, mat: 'brique', r: 0.022, ch: 0.012, joint: '#e4d5c4', embrasure: '#d79a80',
    pierres: ['#d9967a', '#e0a585', '#cf8c74', '#e6b394', '#d49a86', '#dc9070'], chaperon: 1, volet: '#9fc0a9',
  },
  {
    nom: 'Pierre de taille', motif: taille, mat: 'pierre', r: 0.03, ch: 0.026, joint: '#d8ccba', embrasure: '#e3d7c4',
    pierres: ['#eadfcd', '#e3d6c2', '#efe5d6', '#ddd0bd', '#e8dbc4'], chaperon: 2, volet: '#93abc6',
  },
  {
    nom: 'Moellons', motif: moellons, mat: 'pierre', r: 0.045, ch: 0.034, joint: '#e2d9ca', embrasure: '#d6ccbd',
    pierres: ['#cfc6b8', '#c2b9ab', '#d9cfc0', '#c4bac2', '#d6c6b1', '#cbc2b2'], chaperon: 2, volet: '#a9c49c',
  },
  {
    nom: 'Colombages sur soubassement', motif: colombages, r: 0.03, ch: 0.013, joint: '#f2dfba', embrasure: '#f2dfba',
    pierres: ['#93613e', '#8f5d3b', '#9a6743', '#966240'], chaperon: 1, volet: '#c98a5e',
  },
  {
    nom: 'Planches', motif: planches, r: 0.016, ch: 0.007, joint: '#9b6d4c', embrasure: '#c08a5c',
    pierres: ['#c98f5f', '#d49d6c', '#bf8a5e', '#cf9866'], couvre: '#b07a52', lisse: '#a8744f', chaperon: 3, volet: null,
  },
  {
    nom: 'Pisé enduit', motif: pise, r: 0.02, ch: 0.03, joint: '#d9b48c', embrasure: '#f1dfc6',
    pierres: ['#f3e2c7', '#efdcc0', '#f6e7d0', '#f2ddc4'], nu: '#d8b089', galets: ['#c9bfb2', '#d6ccbf', '#c4bac8'], chaperon: 1, volet: '#93abc6',
  },
];
export const matDe = (v) => MATERIAUX[v | 0] || MATERIAUX[0];

// --- couleurs personnalisées (paramètres de la pose) : cb blocs (briques, pierres, poutres, lames, enduit),
// cj joints / âme (mortier, torchis, pisé), cc chaperon, cv volets. Une couleur choisie est adoucie (clarté
// au moins 0,3 : jamais plus sombre que l'encre #3d3049) puis déclinée en nuances voisines, une par bloc.
const HEX = /^#[0-9a-f]{6}$/i;
const _h = { h: 0, s: 0, l: 0 };
export function adoucir(hex) {
  if (!HEX.test(hex || '')) return null;
  const c = new THREE.Color(hex);
  c.getHSL(_h);
  if (_h.l >= 0.3) return `#${c.getHexString()}`;
  c.setHSL(_h.h, _h.s, 0.3);
  return `#${c.getHexString()}`;
}
export function nuances(hex, n = 5, pas = 0.035) {
  const c = new THREE.Color(adoucir(hex) || '#cccccc');
  c.getHSL(_h);
  const out = [];
  for (let k = 0; k < n; k++) {
    const l = Math.min(0.93, Math.max(0.3, _h.l + (k - (n - 1) / 2) * pas));
    out.push(`#${new THREE.Color().setHSL(_h.h, Math.min(1, _h.s * (0.94 + 0.03 * k)), l).getHexString()}`);
  }
  return out;
}
// nuance plus sombre (ou plus claire) d'une couleur, bornée
export function nuance(hex, dl) {
  const c = new THREE.Color(adoucir(hex) || '#cccccc');
  c.getHSL(_h);
  return `#${new THREE.Color().setHSL(_h.h, _h.s, Math.min(0.93, Math.max(0.3, _h.l + dl))).getHexString()}`;
}
// matériau d'une pose : celui de v, couleurs remplacées par celles des paramètres
export function matPerso(p, M = matDe(p.v)) {
  const cb = adoucir(p.cb);
  const cj = adoucir(p.cj);
  const cv = adoucir(p.cv);
  if (!cb && !cj && !cv) return M;
  const out = { ...M };
  if (cb) {
    out.pierres = nuances(cb, M.pierres.length);
    if (M.couvre) out.couvre = nuance(cb, -0.06);
    if (M.lisse) out.lisse = nuance(cb, -0.1);
  }
  if (cj) {
    out.joint = cj;
    if (M.motif === MATERIAUX[3].motif) out.embrasure = cj;
  }
  if (cb && M.motif === MATERIAUX[5].motif) out.embrasure = nuance(cb, 0.02);
  if (cv) out.volet = cv;
  return out;
}
export const epDe = (v) => EPAISSEUR[v | 0] ?? EPAISSEUR[0];
// chaperon d'une pièce : c ≥ 0 choisi, sinon celui du matériau
export const chaperonDe = (p) => (p.c >= 0 ? p.c | 0 : matDe(p.v).chaperon);
// teinte moyenne de couleurs (version allégée)
export function moyenne(hexs) {
  const m = [0, 0, 0];
  for (const h of hexs) {
    const c = teinte(h);
    for (let i = 0; i < 3; i++) m[i] += c[i] / hexs.length;
  }
  return m;
}

export const TUILES = ['#d97f60', '#d27257', '#de8a6b', '#cf7a5d'];
const TUILES_DEF = TUILES;
export const FAITIERE = '#c46c51';
const FAITIERE_DEF = FAITIERE;
export const PIERRE_CH = ['#e6dccd', '#dcd1c0', '#ebe2d4'];
const PIERRES_CH = PIERRE_CH;
export const PLANCHE_CH = '#a8744f';
export const VERRE = '#aec3cf';
export const BOIS_BAIE = '#a8744f';
export const PIERRE_BAIE = ['#ece2d2', '#e4d8c6', '#e8dccb'];
export const SEUIL = '#d9cfc0';
export const BOULE = '#e6dccd';

// ---------------------------------------------------------------------------------------------------------
// Faces d'un mur droit d'épaisseur e (âme e − 2r) : avant (+Z) et arrière (−Z), motif tiré le long de +X

export function facesMur(e, r) {
  const w = e / 2 - r;
  return [face([0, 0, w], [1, 0, 0], [0, 1, 0], [0, 0, 1]), face([0, 0, -w], [1, 0, 0], [0, 1, 0], [0, 0, -1])];
}

// rectangles d'une face de [0, L] × [0, h] autour d'une baie éventuelle ; lin : linteau rapporté
// { x0, x1, y1 } (l'appareil s'arrête dessous : pas de briques en double derrière le linteau)
export function rectsFace(L, h, ouv, lin = null) {
  if (!ouv) return [[0, 0, L, h]];
  let out;
  if (lin) {
    out = [[0, 0, lin.x0, h], [lin.x1, 0, L, h], [lin.x0, 0, ouv.x0, ouv.y1], [ouv.x1, 0, lin.x1, ouv.y1], [lin.x0, lin.y1, lin.x1, h]];
  } else out = [[0, 0, ouv.x0, h], [ouv.x1, 0, L, h], [ouv.x0, ouv.y1, ouv.x1, h]];
  if (ouv.y0 > 0) out.push([ouv.x0, 0, ouv.x1, ouv.y0]);
  return out.filter(([a, b, c, d]) => c - a > 1e-4 && d - b > 1e-4);
}

// Appareil d'une face : âme (plan des joints) et blocs du motif, sur chaque rectangle
export function appareil(m, F, M, rects, ctx, id) {
  const joint = teinte(M.joint, 0.5, 0);
  for (const [x0, y0, x1, y1] of rects) {
    const clip = rect(x0, y0, x1, y1);
    plan(m, F, clip, 0, joint, id);
    // blocs : matière réaliste du matériau (brique, pierre), le joint reste sans matière
    m.mat = (M.mat && MATIERES[M.mat]) || 0;
    for (const b of M.motif(M, x0, y0, x1, y1, ctx)) bloc(m, F, b.poly, clip, 0, b.r ?? M.r, b.ch ?? M.ch, b.col, id);
    m.mat = 0;
  }
}

// version allégée d'une face : un plan à la saillie des blocs, teinte moyenne (colombages : soubassement
// de pierre et torchis)
export function appareilLeger(m, F, M, rects, v, id) {
  const moy = moyenne(M.pierres);
  for (const [x0, y0, x1, y1] of rects) {
    if (v === 3) {
      if (y0 < SOCLE) plan(m, F, rect(x0, y0, x1, Math.min(y1, SOCLE)), M.r, moyenne(MATERIAUX[2].pierres), id);
      if (y1 > SOCLE) plan(m, F, rect(x0, Math.max(y0, SOCLE), x1, y1), 0, teinte(M.joint), id);
    } else plan(m, F, rect(x0, y0, x1, y1), M.r, v === 5 ? teinte(M.pierres[0]) : moy, id);
  }
}

// fondation (sous le sol), bouts et dessus d'un mur droit [x0, x1] d'épaisseur e
// fondation : pierre de soubassement (elle se montre sur une pente)
export const PIED = '#cbc1b2';
export function ame(m, e, x0, x1, h, col, id, { bouts = [true, true], dessus = true } = {}) {
  const z = e / 2;
  const y0 = -FONDATION;
  const pied = teinte(PIED);
  m.poly([[x0, y0, z], [x1, y0, z], [x1, 0, z], [x0, 0, z]], pied, id, [0, 0, 1]);
  m.poly([[x0, y0, -z], [x1, y0, -z], [x1, 0, -z], [x0, 0, -z]], pied, id, [0, 0, -1]);
  if (bouts[0]) m.poly([[x0, y0, -z], [x0, y0, z], [x0, h, z], [x0, h, -z]], col, id, [-1, 0, 0]);
  if (bouts[1]) m.poly([[x1, y0, -z], [x1, y0, z], [x1, h, z], [x1, h, -z]], col, id, [1, 0, 0]);
  if (dessus) m.poly([[x0, h, -z], [x1, h, -z], [x1, h, z], [x0, h, z]], col, id, [0, 1, 0]);
}

// ---------------------------------------------------------------------------------------------------------
// Chaperons le long de [x0, x1], sur un mur d'épaisseur e, posés à la hauteur h ; leger : version allégée

export function chaperon(m, type, e, x0, x1, h, id, leger = false, couleur = null) {
  const cc = adoucir(couleur);
  if (type === 1) return chaperonTuiles(m, e, x0, x1, h, id, leger, cc);
  const PIERRE_CH = cc ? nuances(cc, 3, 0.03) : PIERRES_CH;
  if (type === 2) {
    // dalles de pierre en dos d'âne, une tous les 50 cm (raccords sur la grille), débordantes
    const W = e / 2 + 0.045;
    const pr = [[-W, 0], [W, 0], [W, 0.07], [0, 0.13], [-W, 0.07]].map(([z, y]) => [z, h + y]);
    if (leger) return extruder(m, pr, x0, x1, teinte(PIERRE_CH[0]), id);
    for (let s = Math.floor(x0 / 0.5 + 1e-6); s * 0.5 < x1 - 1e-6; s++) {
      const a = Math.max(x0, s * 0.5) + 0.005;
      const b = Math.min(x1, (s + 1) * 0.5) - 0.005;
      extruder(m, pr, a, b, teinte(choix(PIERRE_CH, hash(s, 0, 361)), hash(s, 1, 361), 0.04), id);
    }
    return undefined;
  }
  if (type === 3) {
    const W = e / 2 + 0.035;
    return extruder(m, [[-W, 0], [W, 0], [W, 0.04], [W - 0.016, 0.056], [-W + 0.016, 0.056], [-W, 0.04]].map(([z, y]) => [z, h + y]), x0, x1, teinte(cc || PLANCHE_CH), id);
  }
  if (type === 4) {
    const W = e / 2 + 0.01;
    const pr = [];
    for (let s = 0; s <= 6; s++) {
      const a = (s / 6) * Math.PI;
      pr.push([Math.cos(a) * W, h + Math.sin(a) * 0.11]);
    }
    return extruder(m, pr, x0, x1, teinte(cc || MATERIAUX[5].pierres[0]), id);
  }
  return undefined;
}

// tuiles canal : deux versants ondulés (une onde par tuile de 20 cm), égouts débordants, faîtière ronde
function chaperonTuiles(m, e, x0, x1, h, id, leger, cc = null) {
  const TUILES = cc ? nuances(cc, 4, 0.03) : TUILES_DEF;
  const FAITIERE = cc ? nuance(cc, -0.05) : FAITIERE_DEF;
  const W = e / 2 + 0.07;
  const yE = h + 0.05;
  const yF = h + 0.19;
  const n = leger ? 1 : Math.max(1, Math.round((x1 - x0) / 0.1));
  const onde = (x) => (leger ? 0 : 0.018 * Math.cos((2 * Math.PI * x) / 0.2));
  const colT = (x) => {
    const t = Math.floor(x / 0.2 + 1e-6);
    return teinte(choix(TUILES, hash(t, 0, 371)), hash(t, 1, 371), 0.04);
  };
  for (let k = 0; k < n; k++) {
    const xa = x0 + ((x1 - x0) * k) / n;
    const xb = x0 + ((x1 - x0) * (k + 1)) / n;
    const c = colT((xa + xb) / 2);
    for (const sg of [-1, 1]) {
      m.poly([[xa, yE + onde(xa), sg * W], [xb, yE + onde(xb), sg * W], [xb, yF, 0], [xa, yF, 0]], c, id, [0, 1, sg * 0.8]);
      m.poly([[xa, h + 0.015, sg * W], [xb, h + 0.015, sg * W], [xb, yE + onde(xb), sg * W], [xa, yE + onde(xa), sg * W]], c, id, [0, 0, sg]);
    }
  }
  m.poly([[x0, h + 0.015, -W], [x1, h + 0.015, -W], [x1, h + 0.015, W], [x0, h + 0.015, W]], teinte(TUILES[1], 0.3, 0.1), id, [0, -1, 0]);
  for (const [x, d] of [[x0, -1], [x1, 1]]) {
    m.poly([[x, h + 0.015, -W], [x, yE + onde(x), -W], [x, yF, 0], [x, yE + onde(x), W], [x, h + 0.015, W]], teinte(TUILES[1]), id, [d, 0, 0]);
  }
  // faîtière : demi-cylindre (cinq pans) le long du faîte
  const R = 0.05;
  const prof = [];
  for (let s = 0; s <= 5; s++) {
    const a = (s / 5) * Math.PI;
    prof.push([Math.cos(a) * R, yF - 0.02 + Math.sin(a) * R]);
  }
  extruder(m, prof, x0, x1, teinte(FAITIERE), id);
}

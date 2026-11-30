// Kit de murs modulaires du village (STR-030 à STR-037), posables en mode Création et aimantés à la grille
// de 1 m : pan droit (1 ou 2 m), angle, bout, pan à fenêtre, pan à porte, muret, chaperon seul, pilier.
// Paramètres : v matériau (0 brique, 1 pierre de taille, 2 moellons, 3 colombages sur soubassement,
// 4 planches, 5 pisé enduit), l longueur (1 ou 2 m), h hauteur (2, 2,5 ou 3 m ; muret 0,8 m ; pilier 2 m),
// c chaperon (−1 celui du matériau, 0 aucun, 1 tuiles, 2 pierre, 3 planche, 4 enduit arrondi), lod 1 :
// version allégée (au loin). Relief en vraie géométrie (appareils.js), obstacles et cotes dans physique.js.
// Repère des pans : pivot au sol au début du pan, pan le long de +X, épaisseur centrée sur z = 0 ; angle,
// bout et pilier centrés sur leur nœud.
import { Builder, G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { lire } from '../../kit/lieux.js';
import { hash } from './polygones.js';
import { fiche, part } from '../../kit/fiches.js';
import physique, { fenetreDe, porteDe, SAILLIE, BOUT, PILIER, SOCLE, MURET, FONDATION } from './physique.js';
import {
  Maille, teinte, rect, face, bloc, boite, appareil, appareilLeger, ame, chaperon, facesMur, rectsFace, matDe, epDe, chaperonDe, matPerso, adoucir,
  MATERIAUX, VERRE, BOIS_BAIE, PIERRE_BAIE, SEUIL, BOULE, TUILES, PIERRE_CH, PLANCHE_CH, PIED,
} from './appareils.js';

const BLANC_CHAUX = '#fbf3e6';
const BOIS_CLAIR = '#e9dcc6';

// ---------------------------------------------------------------------------------------------------------
// Murs droits : pan, pan à fenêtre, pan à porte, muret

function mur(p, { L, h, ouv = null, M: M0 = matDe(p.v), v = p.v | 0 }) {
  const M = matPerso(p, M0);
  const e = epDe(v);
  const c = chaperonDe(p);
  const lod = !!p.lod;
  const ids = { mur: nextId(), ch: nextId(), baie: nextId(), volet: nextId() };
  const m = new Maille();
  // brique : le linteau de briques sur chant remplace l'appareil (voir encadrement)
  const rects = rectsFace(L, h, ouv, ouv && v === 0 && M0 === MATERIAUX[0] ? linteauBrique(ouv) : null);
  facesMur(e, M.r).forEach((F, f) => {
    if (lod) appareilLeger(m, F, M, rects, M0 === MATERIAUX[v] ? v : -1, ids.mur);
    else appareil(m, F, M, rects, { L, h, ouv, face: f }, ids.mur);
  });
  ame(m, e, 0, L, h, teinte(M.joint), ids.mur, { dessus: !c });
  if (c) chaperon(m, c, e, 0, L, h, ids.ch, lod, p.cc);
  if (ouv) baie(m, ouv, M, v, e, ids, lod);
  const b = new Builder();
  b.addBuilt(m.geo());
  return b;
}

// Baie (fenêtre ou porte) : embrasures, encadrement selon le matériau, appui ou seuil, menuiserie et volets
function baie(m, o, M, v, e, ids, lod) {
  const z = e / 2;
  const porte = o.y0 <= 0;
  const col = teinte(M.embrasure);
  m.poly([[o.x0, o.y0, -z], [o.x0, o.y0, z], [o.x0, o.y1, z], [o.x0, o.y1, -z]], col, ids.mur, [1, 0, 0]);
  m.poly([[o.x1, o.y0, -z], [o.x1, o.y0, z], [o.x1, o.y1, z], [o.x1, o.y1, -z]], col, ids.mur, [-1, 0, 0]);
  m.poly([[o.x0, o.y1, -z], [o.x1, o.y1, -z], [o.x1, o.y1, z], [o.x0, o.y1, z]], col, ids.mur, [0, -1, 0]);
  const xm = (o.x0 + o.x1) / 2;
  const lx = (o.x1 - o.x0) / 2;
  const bois = v === 3 || v === 4;
  if (porte) boite(m, [xm, 0.005, 0], [lx, 0.035, z + 0.03], 0.012, teinte(SEUIL), ids.baie);
  else {
    m.poly([[o.x0, o.y0, -z], [o.x1, o.y0, -z], [o.x1, o.y0, z], [o.x0, o.y0, z]], col, ids.mur, [0, 1, 0]);
    // appui : pierre (bois pour les colombages et les planches), débordant de chaque côté
    boite(m, [xm, o.y0 - 0.035, 0], [lx + 0.07, 0.035, z + 0.045], 0.014, teinte(bois ? BOIS_BAIE : PIERRE_BAIE[0]), ids.baie);
    // vitre au milieu de l'épaisseur (deux faces)
    const vr = teinte(VERRE);
    m.poly([[o.x0, o.y0, 0], [o.x1, o.y0, 0], [o.x1, o.y1, 0], [o.x0, o.y1, 0]], vr, ids.baie, [0, 0, 1]);
    m.poly([[o.x0, o.y0, 0], [o.x1, o.y0, 0], [o.x1, o.y1, 0], [o.x0, o.y1, 0]], vr, ids.baie, [0, 0, -1]);
  }
  if (lod) return;
  encadrement(m, o, M, v, e, ids, porte);
  if (porte) return;
  // dormant et croisillon (bois clair)
  const bc = teinte(BOIS_CLAIR);
  const yc = (o.y0 + o.y1) / 2;
  const ly = (o.y1 - o.y0) / 2;
  boite(m, [xm, o.y1 - 0.03, 0], [lx, 0.03, 0.045], 0, bc, ids.baie);
  boite(m, [xm, o.y0 + 0.03, 0], [lx, 0.03, 0.045], 0, bc, ids.baie);
  boite(m, [o.x0 + 0.03, yc, 0], [0.03, ly - 0.06, 0.045], 0, bc, ids.baie);
  boite(m, [o.x1 - 0.03, yc, 0], [0.03, ly - 0.06, 0.045], 0, bc, ids.baie);
  boite(m, [xm, yc, 0], [0.018, ly - 0.06, 0.03], 0, bc, ids.baie);
  boite(m, [xm, yc + 0.08, 0], [lx - 0.06, 0.018, 0.03], 0, bc, ids.baie);
  // volets ouverts, rabattus contre la face avant
  if (M.volet) {
    const zv = z + 0.07;
    for (const [x, s] of [[o.x0 - lx / 2 - 0.02, 0], [o.x1 + lx / 2 + 0.02, 1]]) {
      boite(m, [x, yc, zv], [lx / 2, ly, 0.018], 0, teinte(M.volet, 0.4 + s * 0.2, 0.03), ids.volet);
    }
  }
}

const linteauBrique = (o) => ({ x0: o.x0, x1: o.x1, y1: o.y1 + 0.21 });

// Encadrement de la baie, sur les deux faces, un peu en saillie sur l'appareil
function encadrement(m, o, M, v, e, ids, porte) {
  const faces = facesMur(e, M.r);
  const clip = rect(-10, -10, 10, 10);
  const r = M.r;
  const blocs = [];
  const yb = porte ? 0 : o.y0;
  if (v === 0) {
    // linteau de briques sur chant, à la place de l'appareil (rectsFace)
    const lin = linteauBrique(o);
    const n = Math.round((lin.x1 - lin.x0) / 0.11);
    const w = (lin.x1 - lin.x0) / n;
    for (let k = 0; k < n; k++) {
      const x = lin.x0 + k * w;
      blocs.push([rect(x + 0.005, o.y1 + 0.005, x + w - 0.005, lin.y1 - 0.005), teinte(M.pierres[(k * 7) % M.pierres.length], 0.5, 0.05), r + 0.006, M.ch]);
    }
  } else if (v === 1 || v === 2) {
    // piédroits harpés (pierre de taille), linteau : monolithe à clé (taille) ou poutre (moellons)
    for (let y = yb, k = 0; y < o.y1 - 0.05; y += 0.25, k++) {
      const l = k & 1 ? 0.18 : 0.3;
      const y1 = Math.min(y + 0.25, o.y1) - 0.006;
      const cp = teinte(PIERRE_BAIE[k % PIERRE_BAIE.length], 0.5, 0.04);
      blocs.push([rect(o.x0 - l, y + 0.006, o.x0 - 0.004, y1), cp, r + 0.01, 0.02]);
      blocs.push([rect(o.x1 + 0.004, y + 0.006, o.x1 + l, y1), cp, r + 0.01, 0.02]);
    }
    if (v === 1) {
      blocs.push([rect(o.x0 - 0.18, o.y1 + 0.006, o.x1 + 0.18, o.y1 + 0.26), teinte(PIERRE_BAIE[0]), r + 0.012, 0.025]);
      const xm = (o.x0 + o.x1) / 2;
      blocs.push([[[xm - 0.07, o.y1 - 0.02], [xm + 0.07, o.y1 - 0.02], [xm + 0.1, o.y1 + 0.3], [xm - 0.1, o.y1 + 0.3]], teinte(PIERRE_BAIE[1]), r + 0.026, 0.022]);
    } else blocs.push([rect(o.x0 - 0.2, o.y1 + 0.006, o.x1 + 0.2, o.y1 + 0.17), teinte(BOIS_BAIE), r + 0.012, 0.014]);
  } else if (v === 3) {
    // huisserie de colombage : poteaux de baie et linteau
    const pb = porte ? 0 : o.y0 - 0.13;
    const bc = (k) => teinte(M.pierres[k % M.pierres.length], 0.5, 0.04);
    blocs.push([rect(o.x0 - 0.15, pb, o.x0 - 0.003, o.y1 + 0.14), bc(0), r + 0.006, M.ch]);
    blocs.push([rect(o.x1 + 0.003, pb, o.x1 + 0.15, o.y1 + 0.14), bc(1), r + 0.006, M.ch]);
    blocs.push([rect(o.x0 - 0.15, o.y1 + 0.003, o.x1 + 0.15, o.y1 + 0.15), bc(2), r + 0.012, M.ch]);
  } else if (v === 4) {
    const bc = teinte(M.lisse, 0.6, 0.04);
    blocs.push([rect(o.x0 - 0.1, yb, o.x0, o.y1 + 0.1), bc, 0.064, 0.012]);
    blocs.push([rect(o.x1, yb, o.x1 + 0.1, o.y1 + 0.1), bc, 0.064, 0.012]);
    blocs.push([rect(o.x0 - 0.1, o.y1, o.x1 + 0.1, o.y1 + 0.1), bc, 0.07, 0.012]);
  } else if (v === 5) {
    // encadrement badigeonné à la chaux et linteau de bois
    const bc = teinte(BLANC_CHAUX);
    blocs.push([rect(o.x0 - 0.12, yb, o.x0 - 0.002, o.y1), bc, r + 0.006, 0.02]);
    blocs.push([rect(o.x1 + 0.002, yb, o.x1 + 0.12, o.y1), bc, r + 0.006, 0.02]);
    blocs.push([rect(o.x0 - 0.2, o.y1 + 0.004, o.x1 + 0.2, o.y1 + 0.16), teinte(BOIS_BAIE), r + 0.012, 0.014]);
  }
  for (const F of faces) for (const [poly, col, rr, ch] of blocs) bloc(m, F, poly, clip, 0, rr, ch, col, ids.baie);
}

// ---------------------------------------------------------------------------------------------------------
// Pilastres : angle, bout, pilier (boîte d'appareil centrée sur le nœud, quatre faces, harpage décalé)

function pilastre(p, { sx, sz, h, boule = false }) {
  const v = p.v | 0;
  const M = matPerso(p);
  const c = chaperonDe(p);
  const lod = !!p.lod;
  const ids = { mur: nextId(), ch: nextId() };
  const m = new Maille();
  const r = M.r;
  const wx = sx / 2 - r;
  const wz = sz / 2 - r;
  // quatre faces (largeur, repère décalé de d le long de la face) : harpage des assises d'une face à l'autre
  const fs = [
    [sx, (d) => face([-sx / 2 - d, 0, wz], [1, 0, 0], [0, 1, 0], [0, 0, 1])],
    [sz, (d) => face([wx, 0, sz / 2 + d], [0, 0, -1], [0, 1, 0], [1, 0, 0])],
    [sx, (d) => face([sx / 2 + d, 0, -wz], [-1, 0, 0], [0, 1, 0], [0, 0, -1])],
    [sz, (d) => face([-wx, 0, -sz / 2 - d], [0, 0, 1], [0, 1, 0], [-1, 0, 0])],
  ];
  const joint = teinte(M.joint, 0.5, 0);
  fs.forEach(([w, Fd], k) => {
    const d = (k * 0.17) % 1;
    const F = Fd(d);
    const clip = rect(d, 0, d + w, h);
    if (lod) {
      appareilLeger(m, F, M, [[d, 0, d + w, h]], v, ids.mur);
      return;
    }
    m.poly(clip.map(([a, b]) => [F.o[0] + a * F.u[0], b, F.o[2] + a * F.u[2]]), joint, ids.mur, F.n);
    for (const b of motifPilastre(M, v, d, w, h, k)) bloc(m, F, b.poly, clip, 0, b.r ?? r, b.ch ?? M.ch, b.col, ids.mur);
  });
  // fondation (pierre de soubassement) et dessus
  const col = teinte(M.joint);
  const pied = teinte(PIED);
  const X = sx / 2;
  const Z = sz / 2;
  for (const [a, b, n] of [[[-X, Z], [X, Z], [0, 0, 1]], [[X, Z], [X, -Z], [1, 0, 0]], [[X, -Z], [-X, -Z], [0, 0, -1]], [[-X, -Z], [-X, Z], [-1, 0, 0]]]) {
    m.poly([[a[0], -FONDATION, a[1]], [b[0], -FONDATION, b[1]], [b[0], 0, b[1]], [a[0], 0, a[1]]], pied, ids.mur, n);
  }
  if (!c) m.poly([[-X, h, -Z], [X, h, -Z], [X, h, Z], [-X, h, Z]], col, ids.mur, [0, 1, 0]);
  else chapeau(m, c, sx, sz, h, ids.ch, lod, p.cc);
  const bld = new Builder();
  bld.addBuilt(m.geo());
  if (boule && c && c !== 3 && !lod) {
    const yb = h + 0.06 + (c === 1 ? 0.3 : c === 2 ? 0.2 : 0.12);
    bld.add(G.sphere(0.1, 12, 10), BOULE, { p: [0, yb + 0.07, 0], id: ids.ch });
  }
  return bld;
}

// motif d'une face de pilastre : celui du matériau, sauf colombages (poteau cornier sur soubassement) et
// planches (poteau d'angle)
function motifPilastre(M, v, x0, w, h, k) {
  const x1 = x0 + w;
  if (v === 2) return chainage(M, x0, w, 0, h, k);
  if (v === 3 || v === 4) {
    const out = [];
    const y0 = v === 3 ? SOCLE : 0.04;
    if (v === 3) out.push(...chainage(MATERIAUX[2], x0, w, 0, SOCLE - 0.006, k));
    out.push({ poly: rect(x0 + 0.004, y0, x1 - 0.004, h - 0.004), col: teinte(v === 3 ? M.pierres[1] : M.lisse, 0.4 + k * 0.05, 0.03), r: M.r + 0.006, ch: 0.016 });
    return out;
  }
  return M.motif(M, x0, 0, x1, h, { L: w, h, ouv: null, face: k & 1 });
}

// chaînage d'angle des moellons : pierres dressées en assises de 26 cm, une pleine largeur puis deux
// (harpage d'une face à l'autre par la parité de k)
function chainage(M, x0, w, y0, y1, k) {
  const out = [];
  const hc = 0.26;
  for (let r = 0; y0 + r * hc < y1 - 0.02; r++) {
    const ya = y0 + r * hc + 0.007;
    const yb = Math.min(y0 + (r + 1) * hc, y1) - 0.007;
    const coupes = (r + k) & 1 ? [x0, x0 + w * 0.6, x0 + w] : [x0, x0 + w];
    for (let q = 0; q < coupes.length - 1; q++) {
      const t = hash(r, q + k * 3, 381);
      out.push({ poly: rect(coupes[q] + 0.007, ya, coupes[q + 1] - 0.007, yb), col: teinte(M.pierres[Math.floor(t * M.pierres.length)], t, 0.06), r: M.r * 0.8, ch: 0.03 });
    }
  }
  return out;
}

// chapeau d'un pilastre : tuiles en pavillon, pierre en pointe de diamant, planche, enduit bombé
function chapeau(m, type, sx, sz, h, id, lod, couleur = null) {
  const cc = adoucir(couleur);
  if (type === 3) {
    boite(m, [0, h + 0.03, 0], [sx / 2 + 0.04, 0.03, sz / 2 + 0.04], 0.012, teinte(cc || PLANCHE_CH), id);
    return;
  }
  const W = sx / 2 + (type === 1 ? 0.08 : 0.05);
  const D = sz / 2 + (type === 1 ? 0.08 : 0.05);
  const base = cc || (type === 1 ? TUILES[0] : type === 2 ? PIERRE_CH[0] : MATERIAUX[5].pierres[0]);
  const yb = h + 0.06;
  boite(m, [0, h + 0.03, 0], [W, 0.03, D], lod ? 0 : 0.012, teinte(base, 0.4, 0.04), id);
  const haut = type === 1 ? 0.3 : type === 2 ? 0.2 : 0.12;
  const coins = [[-W, -D], [W, -D], [W, D], [-W, D]];
  for (let k = 0; k < 4; k++) {
    const [ax, az] = coins[k];
    const [bx, bz] = coins[(k + 1) % 4];
    m.poly([[ax, yb, az], [bx, yb, bz], [0, yb + haut, 0]], teinte(base, 0.45 + k * 0.05, 0.04), id, [(ax + bx) / 2, 0.5, (az + bz) / 2]);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Constructeurs des lieux (lieux.js) : (p) → { solid, obstacles }

const hauteur = (p, def) => (Number.isFinite(+p.h) && +p.h > 0 ? +p.h : def);
const longueur = (p) => (+p.l === 1 ? 1 : 2);

export function murPan(p) {
  return { solid: mur(p, { L: longueur(p), h: hauteur(p, 2.5) }), obstacles: lire(physique.pan.obstacles, p) };
}
export function murFenetre(p) {
  const h = hauteur(p, 2.5);
  return { solid: mur(p, { L: 2, h, ouv: fenetreDe(h) }), obstacles: lire(physique.fenetre.obstacles, p) };
}
export function murPorte(p) {
  const h = hauteur(p, 2.5);
  return { solid: mur(p, { L: 2, h, ouv: porteDe(h) }), obstacles: lire(physique.porte.obstacles, p) };
}
// muret : les colombages n'y gardent que leur soubassement de moellons
export function muret(p) {
  const v = p.v | 0;
  return { solid: mur(p, { L: longueur(p), h: hauteur(p, MURET), M: v === 3 ? MATERIAUX[2] : matDe(v), v }), obstacles: lire(physique.muret.obstacles, p) };
}
export function murAngle(p) {
  const s = epDe(p.v) + 2 * SAILLIE;
  return { solid: pilastre(p, { sx: s, sz: s, h: hauteur(p, 2.5) }), obstacles: lire(physique.angle.obstacles, p) };
}
export function murBout(p) {
  return { solid: pilastre(p, { sx: BOUT, sz: epDe(p.v) + 2 * SAILLIE, h: hauteur(p, 2.5) }), obstacles: lire(physique.bout.obstacles, p) };
}
export function pilier(p) {
  return { solid: pilastre(p, { sx: PILIER, sz: PILIER, h: hauteur(p, 2), boule: true }), obstacles: lire(physique.pilier.obstacles, p) };
}
// chaperon seul, porté à la hauteur h (sur un pan de même hauteur posé au même nœud)
export function murChaperon(p) {
  const m = new Maille();
  const c = p.c > 0 ? p.c | 0 : matDe(p.v).chaperon;
  chaperon(m, c, epDe(p.v), 0, longueur(p), hauteur(p, 2.5), nextId(), !!p.lod, p.cc);
  const b = new Builder();
  b.addBuilt(m.geo());
  return { solid: b, obstacles: lire(physique.chaperon.obstacles, p) };
}

// ---------------------------------------------------------------------------------------------------------
// Fiches du catalogue

const MATS = MATERIAUX.map((M, v) => ({ label: M.nom, params: { v } }));
const LEGER = { label: 'Allégée (au loin)', params: { v: 0, lod: 1 } };
const TAGS = ['village', 'mur', 'grille'];

export default [
  fiche('STR-030', 'mur-pan', 'Pan de mur', part('mur_pan', { v: 0, l: 2, h: 2.5, c: -1, lod: 0 }), {
    variants: [...MATS, { label: 'Brique, 1 m', params: { v: 0, l: 1 } }, { label: 'Brique, 3 m de haut', params: { v: 0, h: 3 } }, { label: 'Moellons, 3 m de haut', params: { v: 2, h: 3 } }, LEGER],
    tags: TAGS,
  }),
  fiche('STR-031', 'mur-angle', 'Angle de mur', part('mur_angle', { v: 0, h: 2.5, c: -1, lod: 0 }), {
    variants: [...MATS, { label: 'Brique, 3 m de haut', params: { v: 0, h: 3 } }, LEGER],
    tags: TAGS,
  }),
  fiche('STR-032', 'mur-bout', 'Bout de mur', part('mur_bout', { v: 0, h: 2.5, c: -1, lod: 0 }), {
    variants: [...MATS, LEGER],
    tags: TAGS,
  }),
  fiche('STR-033', 'mur-fenetre', 'Pan de mur à fenêtre', part('mur_fenetre', { v: 0, h: 2.5, c: -1, lod: 0 }), {
    variants: [...MATS, { label: 'Moellons, 3 m de haut', params: { v: 2, h: 3 } }, LEGER],
    tags: TAGS,
  }),
  fiche('STR-034', 'mur-porte', 'Pan de mur à porte', part('mur_porte', { v: 0, h: 2.5, c: -1, lod: 0 }), {
    variants: [...MATS, { label: 'Moellons, 3 m de haut', params: { v: 2, h: 3 } }, LEGER],
    tags: TAGS,
  }),
  fiche('STR-035', 'muret', 'Muret', part('muret', { v: 0, l: 2, h: MURET, c: -1, lod: 0 }), {
    variants: [...MATS, { label: 'Moellons, 1 m', params: { v: 2, l: 1 } }, LEGER],
    tags: TAGS,
  }),
  fiche('STR-036', 'mur-chaperon', 'Chaperon de mur', part('mur_chaperon', { v: 0, l: 2, h: 2.5, c: -1, lod: 0 }), {
    variants: [
      { label: 'Tuiles', params: { v: 0, c: 1 } }, { label: 'Dalles de pierre', params: { v: 1, c: 2 } },
      { label: 'Planche', params: { v: 4, c: 3 } }, { label: 'Enduit arrondi', params: { v: 5, c: 4 } },
    ],
    tags: TAGS,
  }),
  fiche('STR-037', 'pilier', 'Pilier', part('pilier', { v: 0, h: 2, c: -1, lod: 0 }), {
    variants: [...MATS, { label: 'Brique, 3 m de haut', params: { v: 0, h: 3 } }, LEGER],
    tags: TAGS,
  }),
];

// toutes les couleurs du kit (vérification « jamais de noir » des tests)
export const COULEURS = [
  ...MATERIAUX.flatMap((M) => [M.joint, M.embrasure, ...M.pierres, M.volet, M.couvre, M.lisse, M.nu, ...(M.galets || [])].filter(Boolean)),
  VERRE, BOIS_BAIE, ...PIERRE_BAIE, SEUIL, BOULE, ...TUILES, ...PIERRE_CH, PLANCHE_CH, BLANC_CHAUX, BOIS_CLAIR, PIED,
];

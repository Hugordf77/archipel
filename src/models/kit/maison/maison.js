// Atelier des maisons (22/12/2026) : les pièces communes à tous les bâtiments en pierre et pans de bois. Un constructeur
// appelle maison({ leger, graine }), reçoit les pièces et n'a plus qu'à les assembler ; première maison : BAT-024.
//
// Repère de face : x le long du mur, y vers le haut, z vers le dehors, mur en z = 0 ; face(dest, verre, k, d, dessin) la
// pose sur la façade k (0 avant +Z, 1 est +X, 2 arrière −Z, 3 ouest −X) au plan d. Version allégée (leger) : mêmes appels,
// volumes simples, pour la vue de loin.
import * as THREE from 'three';
import { G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { mulberry32 } from '../../../core/random.js';
import { prisme, rect, octo, tris, tronc } from '../../batiments/navire-coque/forme.js';
import { pierre, ardoiseFendue, boisPlaque, boisPlein, boisBoite, boisCourbe, bloc, blocX, blocZ, reprendreHasard } from './pieces.js';
import { pierresAjustees, pierreAjustee, panPerce, aplat, deformer, baieRect, baieArc } from './appareil.js';
import { C, ARDOISES, FAITIERE, PIERRES, PIERRES_S, CHAINE, FEUILLES, FLEURS, LICHEN, T0, BuilderM, matDe, nuance, pied } from './matiere.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);

// --- formes ---------------------------------------------------------------------------------------------------
// pyramide à base carrée (côté s, hauteur h), sans dessous
export function pyramide(s, h) {
  const B = [V3(-s / 2, 0, -s / 2), V3(s / 2, 0, -s / 2), V3(s / 2, 0, s / 2), V3(-s / 2, 0, s / 2)];
  const T = V3(0, h, 0);
  return tris(B.map((q, i) => [q, B[(i + 1) % 4], T, V3((q.x + B[(i + 1) % 4].x) / 2, 0.2, (q.z + B[(i + 1) % 4].z) / 2)]));
}
// profil [[z, y]] extrudé le long de X ; profil [[x, y]] extrudé le long de Z
const CYC = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
export const profX = (pr, len, ouvert = false) => prisme(pr, len, ouvert).clone().applyMatrix4(CYC);
export const profZ = (pr, e) => prisme(pr, e).clone().rotateX(-Math.PI / 2);
// latte : prisme le long de Y sans bouts, ouvert au dos si ouvert ; mise en cache
const LATTES = new Map();
export function latte(profil, len, ouvert = false) {
  const cle = JSON.stringify([profil, len, ouvert]);
  if (LATTES.has(cle)) return LATTES.get(cle);
  const h = len / 2;
  const n = profil.length;
  const cx = profil.reduce((a, q) => a + q[0], 0) / n;
  const cz = profil.reduce((a, q) => a + q[1], 0) / n;
  const L = [];
  for (let i = 0; i < n - (ouvert ? 1 : 0); i++) {
    const [x0, z0] = profil[i];
    const [x1, z1] = profil[(i + 1) % n];
    const dir = V3((x0 + x1) / 2 - cx, 0, (z0 + z1) / 2 - cz);
    L.push([V3(x0, -h, z0), V3(x1, -h, z1), V3(x1, h, z1), dir], [V3(x0, -h, z0), V3(x1, h, z1), V3(x0, h, z0), dir]);
  }
  const g = tris(L);
  LATTES.set(cle, g);
  return g;
}
// section d'une pièce de bois plaquée : flancs à peine abattus
const plaque = (w, d) => { const t = Math.min(0.014, w * 0.14); return [[w / 2, 0], [w / 2 - t, d], [-w / 2 + t, d], [-w / 2, 0]]; };
const DESSOUS = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2);
const DESSUS = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
const chevron = (w, d) => [[w / 2, 0], [0, d], [-w / 2, 0]];
const pierreP = (w, d) => [[w / 2, 0], [w / 2 - Math.min(0.06, d * 0.6), d], [-w / 2 + Math.min(0.06, d * 0.6), d], [-w / 2, 0]];
const PENTA = (r) => Array.from({ length: 5 }, (_, i) => [r * Math.cos((i / 5) * Math.PI * 2), r * Math.sin((i / 5) * Math.PI * 2)]);
// corolle à cinq pétales (tournée vers +Y) et feuille pliée ; deux faces chacune
const deuxFaces = (T) => tris(T.flatMap(([a, b, c]) => { const n = b.clone().sub(a).cross(c.clone().sub(a)); return [[a, b, c, n], [a, c, b, n.clone().negate()]]; }));
export const COROLLE = deuxFaces(Array.from({ length: 5 }, (_, i) => {
  const q = (a, r, y) => V3(Math.cos(a) * r, y, Math.sin(a) * r);
  const a = (i / 5) * Math.PI * 2;
  return [V3(0, 0, 0), q(a + 0.52, 0.048, 0.024), q(a - 0.52, 0.048, 0.024)];
}));
export const FEUILLE = deuxFaces([[V3(0, 0, 0), V3(0.03, 0.035, 0.05), V3(0, 0.02, 0.12)], [V3(0, 0, 0), V3(0, 0.02, 0.12), V3(-0.03, 0.035, 0.05)]]);
const EPI = G.lathe([[0.1, 0], [0.12, 0.08], [0.06, 0.16], [0.085, 0.26], [0.03, 0.4], [0.001, 0.66]], 8);
const CLOU = pyramide(0.042, 0.022);
const ANNEAU = G.torus(0.065, 0.012, 4, 10);
const CHEVILLE = prisme(PENTA(0.019), 0.035).clone().rotateX(Math.PI / 2);

// intervalles moins un intervalle
export function moins(ivs, [a, c]) {
  const out = [];
  for (const [p, q] of ivs) {
    if (c <= p || a >= q) { out.push([p, q]); continue; }
    if (a > p + 0.05) out.push([p, a]);
    if (c < q - 0.05) out.push([c, q]);
  }
  return out;
}

// --- toit creusé (repère du modèle) : les bouts du faîtage se relèvent (en u²), les pans se creusent entre l'égout et le
// faîtage, les lignes ondulent un peu, comme une charpente qui a travaillé ; u : distance au milieu du corps le long de son
// faîtage (axe x ou z), rapportée à la demi-longueur demi
export function courber(geo, { axe, c, demi, y0, y1, k, creux = 0.1 }) {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1.2, Math.max(0, (pos.getY(i) - y0) / (y1 - y0)));
    const a = axe === 'x' ? pos.getX(i) : pos.getZ(i);
    const u = (a - c) / demi;
    const onde = 0.03 * Math.sin(a * 1.9 + 0.7) * Math.min(1, t * 1.6);
    pos.setY(i, pos.getY(i) + k * u * u * t - (t < 1 ? creux * Math.sin(Math.PI * t) : 0) + onde);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

// pose d'une face k au plan d ; incl : fruit du mur (rotation autour de son pied)
export function poser(dest, f, k, d, incl = 0) {
  if (!f.parts.length) return;
  const geo = f.build();
  if (incl) geo.rotateX(-incl);
  dest.addBuilt(geo, { p: k % 2 ? [d, 0, 0] : [0, 0, d], r: [0, (k * Math.PI) / 2, 0] });
}

export function maison({ leger = false, graine = 2024 } = {}) {
  reprendreHasard();
  const rnd = mulberry32(graine);
  const RND = mulberry32(graine + 1); // hasard des pièces de bois
  const b = new BuilderM();
  const g = new BuilderM(); // verre lumineux
  const ID = {
    mur: b.defaultId, bois: nextId(), toit: [nextId(), nextId()], pierre: [nextId(), nextId()], mortier: nextId(),
    fer: nextId(), porte: nextId(), cheminee: [nextId(), nextId()], balcon: nextId(), fleur: nextId(),
  };
  const enBois = (col) => !leger && matDe(col) === 'cheneP';
  const un = (l) => l[Math.floor(rnd() * l.length)];
  const deBout = (A, B) => {
    const dir = V3(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    const len = dir.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
    return { len, p: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], r: [e.x, e.y, e.z] };
  };

  // --- bois -------------------------------------------------------------------------------------------------
  // boîte centrée en c ; barre de section w × d entre deux points ; planche plaquée sur une face (dos au mur)
  const boite = (bld, col, c, w, h, d, o = {}) => bld.add(enBois(col) && Math.min(w, h, d) > 0.035 ? boisBoite(w, h, d, RND) : prisme(rect(w, d), h), nuanceBois(col), { p: c, ...T0, ...o });
  const nuanceBois = (col) => (enBois(col) ? nuance(col, rnd, 0.008, 0.03, 0.03) : col);
  const barre = (bld, col, A, B, w, d = w, o = {}) => {
    const { len, p, r } = deBout(A, B);
    // gros bois sculpté (sans ses bouts, pris dans les assemblages) ; petit bois : quatre faces
    bld.add(enBois(col) && Math.min(w, d) > 0.12 ? boisPlein(w, len, d, RND, false) : latte(rect(w, d), len), nuanceBois(col), { p, r, ...T0, ...o });
  };
  const pl = (f, col, x1, y1, x2, y2, w = 0.18, d = 0.09, z0 = 0, id = ID.bois, bouts = true) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    // bois couché : ses bouts se voient ; debout ou en biais : ils butent contre une sablière
    const couche = bouts && Math.abs(y2 - y1) < 0.02;
    f.add(enBois(col) && w > 0.14 ? boisPlaque(w, len, d, RND, couche) : couche && !leger ? prisme(plaque(w, d), len, true) : latte(leger ? chevron(w, d) : plaque(w, d), len, true), nuanceBois(col), { p: [(x1 + x2) / 2, (y1 + y2) / 2, z0], r: [0, 0, Math.atan2(-(x2 - x1), y2 - y1)], ...T0, id });
  };
  // décharge cintrée d'une seule pièce (repère de face) ; chevilles : têtes de bois rondes aux assemblages
  const courbe = (f, P0, Pc, P2, w = 0.17, d = 0.075, n = 5) => {
    if (leger) return pl(f, C.POUTRE, ...P0, ...P2, w, d);
    f.add(boisCourbe(P0, Pc, P2, w, d, { n }), nuanceBois(C.POUTRE), { id: ID.bois, ...T0 });
  };
  const chevilles = (f, pts, z = 0.095) => { if (!leger) for (const [x, y] of pts) f.add(CHEVILLE, C.POUTRE_F, { p: [x, y, z], id: ID.bois, ...T0 }); };
  // console ou aisselier cintré libre, dans le plan (z, y) à l'abscisse x : du pied (z0, y0) au bout (z1, y1), pièce de e d'épais
  const console_ = (f, x, [z0, y0], [z1, y1], e = 0.13, w = 0.14, ventre = 0.75) => {
    if (leger) return barre(f, C.POUTRE_F, [x, y0, z0], [x, y1, z1], e, w, { id: ID.bois });
    const geo = boisCourbe([z0, y0], [z0 + (z1 - z0) * (1 - ventre), y0 + (y1 - y0) * ventre], [z1, y1], w, e, { n: 3, dos: true });
    f.add(geo.translate(0, 0, -e / 2).rotateY(-Math.PI / 2), nuanceBois(C.POUTRE_F), { p: [x, 0, 0], id: ID.bois, ...T0 });
  };

  // une face dessinée dans son repère (f : solide, fg : verre lumineux), posée en (k, d)
  const face = (dest, gdest, k, d, dessin, incl = 0) => {
    const f = new BuilderM(ID.bois);
    const fg = new BuilderM(ID.bois);
    dessin(f, fg);
    poser(dest, f, k, d, incl);
    poser(gdest, fg, k, d, incl);
  };

  // --- maçonnerie (repère de face) ----------------------------------------------------------------------------
  // Moellons ajustés, joints de mortier presque à fleur, soubassement de grosses pierres, chaînes d'angle en pierre de
  // taille. trous : baies (polygones, baieRect, baieArc) ; angles [début, fin] : vrais angles du bâtiment, qui rentrent de
  // fruit mètres au sommet pour rejoindre le mur voisin ; carte : place des points (x, y, z) → repère de destination
  const SAILLIE = 0.075;
  const maconnerie = (f, x0, x1, y0, y1, trous = [], { angles = [false, false], fruit = 0, nord = false, carte = null, l = 0.63, h = 0.4, socle = true } = {}) => {
    if (leger) {
      const n = 3;
      for (let j = 0; j < n; j++) for (const p of panPerce(x0, x1, y0 + ((y1 - y0) * j) / n, y0 + ((y1 - y0) * (j + 1)) / n, trous)) f.add(aplat([p], 0.06, 9), PIERRES[(j * 2) % 5], { id: ID.pierre[j % 2], ...T0 });
      return;
    }
    const H = y1 - y0;
    const bord = (x, y) => {
      const e = (fruit * (y - y0)) / H;
      return x + (angles[0] ? e * Math.max(0, 1 - (x - x0) / 1.1) : 0) - (angles[1] ? e * Math.max(0, 1 - (x1 - x) / 1.1) : 0);
    };
    const place = carte || ((x, y, z) => [bord(x, y), y, z]);
    const hm = nord ? 0.95 : 0.65;
    const salir = pied(y0 + hm, nord ? 0.45 : 0.34);
    const pose = (geo, col, o) => f.add(deformer(geo, place), col, { colorFn: y0 < hm ? salir : null, ...T0, ...o });
    pose(aplat(panPerce(x0, x1, y0, y1, trous), SAILLIE - 0.032), C.MORTIER, { id: ID.mortier });
    // chaînes d'angle : blocs longs et courts en alternance, qui font le tour de l'angle
    const HS = socle ? 0.46 : 0;
    const nq = Math.max(1, Math.round((H - HS) / 0.38));
    const hq = (H - HS) / nq;
    const pris = [];
    for (const [cote, xb, s] of [[0, x0, 1], [1, x1, -1]]) {
      if (!angles[cote]) continue;
      for (let j = -(HS ? 1 : 0); j < nq; j++) {
        const [ya, hh] = j < 0 ? [y0, HS] : [y0 + HS + hq * j, hq];
        const w = (j < 0 ? 0.72 : (j + cote) % 2 ? 0.36 : 0.62) + rnd() * 0.05;
        const e = SAILLIE + (cote ? 0.022 : 0.03) + (j < 0 ? 0.03 : 0); // les deux faces d'un angle ne sont pas à fleur
        pris.push(baieRect(...(s > 0 ? [xb - 0.01, xb + w] : [xb - w, xb + 0.01]), ya, ya + hh));
        pose(pierre(w + e - 0.016, hh - 0.024, e, rnd, true).translate(xb + (s * (w - e)) / 2, ya + hh / 2, 0), nuance(j < 0 ? PIERRES_S[1] : un(CHAINE), rnd, 0.01, 0.04, 0.035), { id: ID.pierre[(j + 2) % 2] });
      }
    }
    const percees = [...trous, ...pris];
    let i = 0;
    const lit = (ya, yb, ll, hh, cols, d0) => {
      for (const p of pierresAjustees(x0, x1, ya, yb, { trous: percees, rnd, l: ll, h: hh })) pose(pierreAjustee(p, d0 + rnd() * 0.03, rnd), nuance(un(cols), rnd, 0.012, 0.045, 0.05), { id: ID.pierre[i++ % 2] });
    };
    if (HS) lit(y0, y0 + HS, l * 1.45, HS, PIERRES_S, SAILLIE + 0.015);
    lit(y0 + HS, y1, l, h, PIERRES, SAILLIE - 0.01);
  };

  // arc de claveaux (centre (x, yc), rayon intérieur r, largeur e, clé saillante) et piédroits harpés depuis y0
  const claveaux = (f, x, y0, yc, r, e, nv) => {
    if (leger) nv = 3;
    for (let i = 0; i < nv; i++) {
      const j = leger ? 0.012 : 0.01 / r;
      const [a0, a1] = [(i / nv) * Math.PI + j, ((i + 1) / nv) * Math.PI - j];
      const cle = i === (nv - 1) / 2;
      const r1 = r + e + (cle ? 0.08 : leger ? 0 : rnd() * 0.04);
      const arc = [[r + 0.01, a0], [r1, a0], [r1, a1], [r + 0.01, a1]].map(([rr, a]) => [x + rr * Math.cos(a), yc + rr * Math.sin(a)]);
      const ep = (cle ? 0.2 : 0.15) + (leger ? 0 : (rnd() - 0.5) * 0.02);
      f.add(leger ? profZ(arc, ep) : blocZ(arc, ep, 0.02), nuance(CHAINE[i % 3], rnd, 0.01, 0.04, 0.04), { p: [0, 0, ep / 2], id: ID.pierre[i % 2], ...T0 });
    }
    const nj = leger ? 1 : Math.max(2, Math.round((yc - y0) / 0.4));
    for (const sx of [-1, 1]) for (let j = 0; j < nj; j++) {
      const w = leger ? 0.3 : e - 0.02 + ((j + (sx > 0 ? 1 : 0)) % 2 ? 0 : 0.1);
      const hj = (yc - y0) / nj;
      f.add(leger ? prisme(pierreP(w - 0.03, 0.13), hj, true) : pierre(w - 0.014, hj - 0.02, 0.15, rnd, true), nuance(CHAINE[j % 3], rnd, 0.01, 0.04, 0.04), { p: [x + sx * (r + 0.01 + w / 2), y0 + hj * (j + 0.5), 0], id: ID.pierre[j % 2], colorFn: pied(0.6, 0.3), ...T0 });
    }
  };
  // emprise d'une porte cintrée dans la maçonnerie (à retirer des moellons)
  const baiePorte = (x, y0, w, ht, e) => baieArc(x, y0, y0 + ht - w / 2, w / 2 + e, 9);

  // --- baies -------------------------------------------------------------------------------------------------
  const jardiniere = (f, x, y, w, z = 0) => {
    if (leger) return;
    boite(f, C.POUTRE_F, [x, y, 0.13 + z], w, 0.16, 0.22, { id: ID.bois });
    const n = Math.round(w / 0.055);
    for (let i = 0; i < n; i++) {
      const [px, pz] = [x + (rnd() - 0.5) * (w - 0.04), 0.05 + z + rnd() * 0.18];
      f.add(FEUILLE, nuance(un(FEUILLES), rnd, 0.02, 0.08, 0.06), { p: [px, y + 0.06, pz], r: [-0.5 + (pz - z) * 6 - rnd() * 0.7, (rnd() - 0.5) * 2.4, 0], s: 1 + rnd() * 0.6, id: ID.fleur, ...T0 });
      if (i % 2) f.add(COROLLE, nuance(un(FLEURS), rnd, 0.015, 0.05, 0.05), { p: [px, y + 0.13 + rnd() * 0.07, pz + 0.02], r: [0.5 + rnd() * 0.5, rnd() * 6, 0], s: 0.9 + rnd() * 0.5, id: ID.fleur, ...T0 });
    }
  };
  // fenêtre à cadre épais (verre au plomb dessiné par la matière, repéré par aTint −2) : linteau un peu cintré, jambages, appui en saillie sur
  // deux corbeaux, meneau, traverse ; fleurs : jardinière
  const fenetre = (f, fg, x, yc, w, h, { fleurs = false, croisee = true } = {}) => {
    fg.add(new THREE.PlaneGeometry(w - 0.02, h - 0.02), C.LUEUR, { p: [x, yc, 0.012], tint: -2 });
    const [ya, yb] = [yc - h / 2, yc + h / 2];
    if (leger) { pl(f, C.POUTRE_F, x - w / 2 - 0.1, ya - 0.05, x + w / 2 + 0.1, ya - 0.05, 0.1, 0.13); return; }
    for (const sx of [-1, 1]) pl(f, C.POUTRE_F, x + sx * (w / 2 + 0.045), ya - 0.02, x + sx * (w / 2 + 0.045), yb + 0.03, 0.115, 0.13);
    f.add(boisCourbe([x - w / 2 - 0.15, yb + 0.05], [x, yb + 0.15], [x + w / 2 + 0.15, yb + 0.05], 0.15, 0.16, { n: 3 }), nuanceBois(C.POUTRE_F), { id: ID.bois, ...T0 });
    pl(f, C.POUTRE_F, x - w / 2 - 0.16, ya - 0.055, x + w / 2 + 0.16, ya - 0.055, 0.12, 0.21);
    if (croisee) {
      pl(f, C.POUTRE_F, x, ya, x, yb, 0.055, 0.06);
      if (h > 0.8) pl(f, C.POUTRE_F, x - w / 2, yc + h * 0.2, x + w / 2, yc + h * 0.2, 0.05, 0.06);
    }
    if (fleurs) jardiniere(f, x, ya - 0.19, w + 0.22, 0.02);
  };
  // fenêtre dans la pierre : piédroits, linteau, appui de pierre de taille, grille ; son emprise : baieRez
  const baieRez = (x, y0, w, h) => baieRect(x - w / 2 - 0.2, x + w / 2 + 0.2, y0 - 0.12, y0 + h + 0.24);
  const fenetreRez = (f, fg, x, y0, w, h) => {
    fg.add(new THREE.PlaneGeometry(w, h), C.LUEUR, { p: [x, y0 + h / 2, 0.015], tint: -2 });
    if (leger) return;
    for (const sx of [-1, 1]) for (let j = 0; j < 2; j++) f.add(pierre(0.21, h / 2 - 0.015, 0.14, rnd, true), nuance(CHAINE[j], rnd, 0.01, 0.04, 0.04), { p: [x + sx * (w / 2 + 0.1), y0 + (h / 2) * (j + 0.5), 0], id: ID.pierre[j], ...T0 });
    f.add(pierre(w + 0.44, 0.24, 0.15, rnd, true), nuance(CHAINE[2], rnd), { p: [x, y0 + h + 0.125, 0], id: ID.pierre[1], ...T0 });
    f.add(pierre(w + 0.46, 0.12, 0.21, rnd, true), nuance(CHAINE[1], rnd), { p: [x, y0 - 0.06, 0], id: ID.pierre[0], ...T0 });
    for (let i = 1; i <= 3; i++) barre(f, C.FER, [x - w / 2 + (w * i) / 4, y0, 0.07], [x - w / 2 + (w * i) / 4, y0 + h, 0.07], 0.026, 0.026, { id: ID.fer });
    barre(f, C.FER, [x - w / 2, y0 + h * 0.55, 0.085], [x + w / 2, y0 + h * 0.55, 0.085], 0.04, 0.02, { id: ID.fer });
  };
  // fenêtre cintrée (pied y0, hauteur h sous la clé) : arc d'une seule pièce de bois ; simple : sans meneau
  const fenetreC = (f, fg, x, y0, w, h, simple = false) => {
    const r = w / 2;
    const ya = y0 + h - r;
    const sh = new THREE.Shape();
    sh.moveTo(x - r + 0.01, y0);
    sh.lineTo(x + r - 0.01, y0);
    const na = leger ? 4 : 8;
    for (let i = 0; i <= na; i++) sh.lineTo(x + (r - 0.01) * Math.cos((i / na) * Math.PI), ya + (r - 0.01) * Math.sin((i / na) * Math.PI));
    fg.add(new THREE.ShapeGeometry(sh), C.LUEUR, { p: [0, 0, 0.012], tint: -2 });
    pl(f, C.POUTRE_F, x - r - 0.15, y0 - 0.05, x + r + 0.15, y0 - 0.05, 0.11, 0.19);
    if (leger) return;
    for (const sx of [-1, 1]) pl(f, C.POUTRE_F, x + sx * (r + 0.045), y0, x + sx * (r + 0.045), ya + 0.02, 0.11, 0.12);
    const R = r + 0.045;
    for (const [a0, a1] of [[0, Math.PI / 2 + 0.02], [Math.PI / 2 - 0.02, Math.PI]]) {
      const am = (a0 + a1) / 2;
      const k = R / Math.cos((a1 - a0) / 2);
      const q = (a, rr) => [x + rr * Math.cos(a), ya + rr * Math.sin(a)];
      f.add(boisCourbe(q(a0, R), q(am, k), q(a1, R), 0.12, 0.13, { n: 3 }), nuanceBois(C.POUTRE_F), { id: ID.bois, ...T0 });
    }
    if (!simple) pl(f, C.POUTRE_F, x, y0, x, ya + r * 0.96, 0.05, 0.05);
  };
  // porte de planches, rectangulaire ou cintrée, un ou deux vantaux : pentures de fer, clous, heurtoir, serrure
  const vantail = (f, x, y0, w, ht, cintre = false, double = false, ferrure = false) => {
    const r = w / 2;
    const yc = y0 + ht - (cintre ? r : 0);
    if (leger && w < 1) cintre = false;
    const haut = cintre ? Array.from({ length: 9 }, (_, i) => [x + r * Math.cos((i / 8) * Math.PI), yc + r * Math.sin((i / 8) * Math.PI)]) : [[x + r, yc], [x - r, yc]];
    f.add(profZ([[x - r, y0], [x + r, y0], ...haut], leger ? 0.06 : 0.03), leger ? C.PORTE : C.PORTE_F, { p: [0, 0, leger ? 0.03 : 0.015], id: ID.porte, ...T0 });
    if (leger) return;
    const np = Math.max(4, 2 * Math.round(w / 0.34));
    for (let i = 0; i < np; i++) {
      const [xa, xb] = [-r + (w * i) / np + 0.004, -r + (w * (i + 1)) / np - 0.004];
      const top = (dx) => (cintre ? yc + Math.sqrt(Math.max(0, r * r - dx * dx)) : yc);
      const ar = cintre ? [0, 0.35, 0.7, 1].map((t) => [x + xb + (xa - xb) * t, Math.max(y0 + 0.1, top(xb + (xa - xb) * t))]) : [[x + xb, yc], [x + xa, yc]];
      f.add(blocZ([[x + xa, y0], [x + xb, y0], ...ar], 0.045, 0.009), nuance(C.PORTE, rnd, 0.008, 0.05, 0.035), { p: [0, 0, 0.0375 + (rnd() - 0.5) * 0.006], id: ID.porte, ...T0 });
    }
    if (double) pl(f, C.PORTE_F, x, y0 + 0.04, x, cintre ? yc + r - 0.04 : yc - 0.04, 0.085, 0.035, 0.06);
    const fer = (xa, xb, y) => {
      boite(f, C.FER, [(xa + xb) / 2, y, 0.072], Math.abs(xb - xa), 0.075, 0.02, { id: ID.fer });
      f.add(profZ(PENTA(0.075), 0.02), C.FER, { p: [xb, y, 0.072], id: ID.fer, ...T0 }); // bout en feuille
      if (ferrure) for (const t of [0.12, 0.5, 0.88]) f.add(CLOU, C.FER, { p: [xa + (xb - xa) * t, y, 0.08], r: [Math.PI / 2, 0, 0], id: ID.fer, ...T0 });
    };
    for (const y of [y0 + 0.36, cintre ? yc + 0.02 : y0 + ht - 0.34]) {
      if (double) for (const sx of [-1, 1]) fer(x + sx * (r - 0.03), x + sx * r * 0.28, y);
      else fer(x - r + 0.03, x + r * 0.5, y);
    }
    if (!ferrure) return;
    const xh = double ? x + w * 0.14 : x + 0.3 * w;
    const yh = y0 + Math.min(1.2, ht * 0.5);
    boite(f, C.FER, [xh, yh + 0.07, 0.072], 0.085, 0.11, 0.02, { id: ID.fer });
    f.add(ANNEAU, C.FER, { p: [xh, yh, 0.1], id: ID.fer, ...T0 });
    boite(f, C.FER, [double ? x - w * 0.12 : xh, yh - 0.22, 0.072], 0.07, 0.13, 0.015, { id: ID.fer });
  };

  // --- pan de bois (repère de face) ----------------------------------------------------------------------------
  // étages de y0 (dessus du rez) à yH : solives en bout sous l'encorbellement, sablières épaisses, poteaux d'angle ;
  // ym : plancher intermédiaire ; egout : le toit descend devant ce mur ; sans : abscisses à laisser sans console (portail) ; deb : encorbellement sur le rez
  const panDeBois = (f, x0, x1, y0, yH, { ym = null, consoles = true, deb = 0.25, egout = 0, sans = [] } = {}) => {
    const len = x1 - x0;
    yH -= egout; // sous un égout, la sablière haute descend sous la pente du toit
    pl(f, C.POUTRE_F, x0 - 0.05, y0 + 0.1, x1 + 0.05, y0 + 0.1, 0.27, 0.12);
    if (ym && ym < yH - 0.3) pl(f, C.POUTRE_F, x0 - 0.05, ym, x1 + 0.05, ym, 0.25, 0.12);
    pl(f, C.POUTRE_F, x0 - 0.08, yH - 0.07, x1 + 0.08, yH - 0.07, 0.24, 0.12);
    for (const [ya, yb] of ym && ym < yH - 0.3 ? [[y0 + 0.2, ym - 0.1], [ym + 0.1, yH - 0.16]] : [[y0 + 0.2, yH - 0.16]]) for (const x of [x0 + 0.1, x1 - 0.1]) pl(f, C.POUTRE, x, ya, x, yb, 0.21, 0.1);
    if (!consoles || leger) return;
    const n = Math.max(1, Math.round(len / 0.62));
    for (let i = 0; i < n; i++) f.add(prisme(rect(0.15, 0.36), 0.17), nuanceBois(C.POUTRE), { p: [x0 + (len * (i + 0.5)) / n, y0 - 0.1, -0.13], id: ID.bois, ...T0 });
    const nc = Math.max(1, Math.round(len / 2.4));
    for (let i = 0; i <= nc; i++) if (!sans.some((x) => Math.abs(x - (x0 + 0.25 + ((len - 0.5) * i) / nc)) < 1)) console_(f, x0 + 0.25 + ((len - 0.5) * i) / nc, [-deb + 0.05, y0 - 0.75], [-0.02, y0 - 0.14], 0.16, 0.15);
  };
  const poteaux = (f, xs, y0, y1, w = 0.17) => { if (!leger) for (const x of xs) pl(f, C.POUTRE, x, y0, x, y1, w, 0.09); };
  const croix = (f, xa, xb, y0, y1) => {
    if (leger) return;
    pl(f, C.POUTRE, xa, y0, xb, y1, 0.15, 0.07);
    pl(f, C.POUTRE, xa, y1, xb, y0, 0.15, 0.078);
  };
  // aisselier cintré du pied d'un poteau (x, y) vers le haut (sens sx), largeur l, hauteur h
  const aisselier = (f, x, y, sx, l, h) => courbe(f, [x, y], [x + sx * l * 0.15, y + h * 0.75], [x + sx * l, y + h]);
  // pignon entre l'égout ys et le faîtage yf : entrait, poinçon, décharges cintrées
  const pignon = (f, xc, ys, yf, demi, { poincon = true, courbes = true, entrait = true } = {}) => {
    const large = (y) => (demi * (yf - y)) / (yf - ys);
    const ye = ys + (yf - ys) * 0.62;
    if (entrait) pl(f, C.POUTRE, xc - large(ye) + 0.05, ye, xc + large(ye) - 0.05, ye, 0.2, 0.1);
    if (poincon && !leger) pl(f, C.POUTRE, xc, ye + 0.08, xc, yf - 0.1, 0.18, 0.09);
    if (courbes) for (const sx of [-1, 1]) courbe(f, [xc + sx * (demi - 0.35), ys + 0.05], [xc + sx * demi * 0.42, ys + 0.3], [xc + sx * large(ye) * 0.62, ye - 0.08], 0.17, 0.08);
  };
  const epi = (dest, x, y, z) => { if (!leger) dest.add(EPI, C.POUTRE_F, { p: [x, y, z], id: ID.bois, ...T0 }); };

  // --- pan de toit en ardoises (repère du pan : origine O sur le faîtage, s descend la pente, n sort du toit, u = n × s
  // le long des rangs) ; rangs(s) → intervalles [a, b] couverts, en coordonnée monde ; rives : bouts bordés d'une planche
  // de rive ; seg : voliges en tronçons ; parRang : voliges sous chaque rang ; coyau : relevé de l'égout
  const pan = (dest, { O, s, n, S, rangs, ux, rives = [], pas = 0.3, tuile = 0.56, e = 0.05, seg = 1, loin = [1.25, 3.0], parRang = false, coyau = 0.09, rive = [0.13, 0.36] }) => {
    const S3 = V3(...s).normalize();
    const N3 = V3(...n).normalize();
    const U3 = V3().crossVectors(N3, S3);
    const sg = Math.sign(U3.x + U3.y + U3.z);
    const uDe = ([a, c]) => [Math.min(a * sg, c * sg), Math.max(a * sg, c * sg)];
    const f = new BuilderM(ID.toit[0]);
    const [ua, ub] = uDe(ux);
    if (!parRang) {
      const lv = (ub - ua) / seg;
      for (let k = 0; k < seg; k++) for (const forme of leger ? [DESSOUS] : [DESSOUS, DESSUS]) f.add(forme(lv + 0.004, S), C.VOLIGE, { p: [ua + lv * (k + 0.5), -0.005, S / 2], id: ID.bois, ...T0 });
    }
    // rive en deux longueurs (le bas suit le coyau) et sa baguette
    for (const r of rives) {
      if (leger) { f.add(latte(rect(0.1, S + 0.06), 0.3), C.RIVE, { p: [r * sg, -0.07, S / 2], id: ID.bois, ...T0 }); continue; }
      const sc = Math.max(S * 0.5, S - 0.75);
      for (const [a, c] of [[-0.02, sc], [sc - 0.02, S + 0.08]]) f.add(rive[0] > 0.1 ? boisBoite(rive[0], rive[1], c - a, RND) : prisme(rect(rive[0], c - a), rive[1]), nuanceBois(C.RIVE), { p: [r * sg, 0.04 - rive[1] / 2 + 0.05, (a + c) / 2], id: ID.bois, ...T0 });
    }
    if (leger) [pas, tuile] = loin;
    const nr = Math.ceil(S / pas - 0.2);
    pas = S / nr;
    for (let i = 0; i < nr; i++) {
      const s0 = Math.max(0, i * pas - (leger ? 0.1 : 0.09));
      const s1 = Math.min(S, (i + 1) * pas);
      for (const iv of rangs((s0 + s1) / 2)) {
        const [a, c] = uDe(iv);
        if (c - a < 0.1) continue;
        // voliges en tronçons d'un mètre et demi : elles suivent la courbure du toit
        const nv = parRang ? Math.max(1, Math.round((c - a) / (leger ? 3 : 1.5))) : 0;
        for (let k = 0; k < nv; k++) {
          const o = { p: [a + ((c - a) * (k + 0.5)) / nv, -0.005, (s0 + s1) / 2], id: ID.bois, ...T0 };
          // vues d'en dessous aux débords seulement ; d'en haut, elles ferment les joints des ardoises
          if (leger || i >= nr - 3 || k === 0 || k === nv - 1) f.add(DESSOUS((c - a) / nv + 0.02, s1 - s0 + 0.04), C.VOLIGE, o);
          if (!leger) f.add(DESSUS((c - a) / nv + 0.02, s1 - s0 + 0.04), C.VOLIGE, o);
        }
        if (leger) {
          const prof = [[s1, 0], [s1, 0.08], [s0, 0.022]];
          const nt = Math.max(1, Math.round((c - a) / tuile));
          for (let k = 0; k < nt; k++) f.add(profX(prof, (c - a) / nt, true), un(ARDOISES), { p: [a + ((c - a) * (k + 0.5)) / nt, 0, 0], id: ID.toit[(i + k) % 2], ...T0 });
          continue;
        }
        let g0 = a - rnd() * tuile * 0.8;
        while (g0 < c - 0.02) {
          let w = tuile * (0.72 + rnd() * 0.56);
          if (c - g0 - w < 0.14) w = c - g0;
          const x0 = Math.max(a, g0);
          const x1 = Math.min(c, g0 + w);
          g0 += w;
          if (x1 - x0 < 0.05) continue;
          const col = nuance(un(ARDOISES), rnd, 0.012, 0.05, 0.05);
          if (rnd() < 0.01 + 0.06 * (i / nr) * (N3.z < -0.2 ? 1 : 0.35)) col.lerp(LICHEN, 0.25 + rnd() * 0.25);
          const dec = rnd() < 0.03; // ardoise glissée, de travers
          f.add(ardoiseFendue(x1 - x0 - 0.012, s1 - s0 + (rnd() - 0.5) * 0.03, e * (0.8 + rnd() * 0.5), RND), col, { p: [(x0 + x1) / 2, (rnd() - 0.5) * 0.01 + (dec ? 0.018 : 0), s0 + (dec ? 0.05 : 0)], r: [dec ? -0.05 : 0, (rnd() - 0.5) * 0.03 + (dec ? (rnd() - 0.5) * 0.07 : 0), (rnd() - 0.5) * 0.03], id: ID.toit[Math.floor(rnd() * 2)], ...T0 });
        }
      }
    }
    const geo = f.build();
    if (coyau && !leger) {
      const P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) { const t = (P.getZ(i) - S + 0.75) / 0.75; if (t > 0) P.setY(i, P.getY(i) + coyau * t * t); }
    }
    geo.applyMatrix4(new THREE.Matrix4().makeBasis(U3, N3, S3).setPosition(...O));
    dest.addBuilt(geo);
  };
  // panne faîtière de bois, d'un bout à l'autre, dépassant de deb aux pignons (en tronçons, pour suivre la courbure) ;
  // pannes : bouts de pannes sous les rives, aux fractions t de la pente. K : { axe, x (ou z) du faîtage, y, a, b, demi }
  const faitage = (dest, { axe, c, y, a, b: bb, deb = [0.45, 0.45], w = 0.24 }) => {
    const n = leger ? 3 : 7;
    const [p, q] = [a - deb[0], bb + deb[1]];
    for (let i = 0; i < n; i++) {
      const [u, v] = [p + ((q - p) * i) / n - 0.006, p + ((q - p) * (i + 1)) / n + 0.006];
      const P = (t) => (axe === 'x' ? [t, y, c] : [c, y, t]);
      if (leger) barre(dest, C.RIVE, P(u), P(v), w, w, { id: ID.bois });
      else boite(dest, C.RIVE, P((u + v) / 2), axe === 'x' ? v - u : w, w * 1.05, axe === 'x' ? w : v - u, { id: ID.bois });
    }
  };
  const pannes = (dest, { axe, c, yf, ys, demi, bout, sens, ts = [0.36, 0.72] }) => {
    if (leger) return;
    for (const t of ts) for (const sx of [-1, 1]) {
      const [y, o] = [yf - (yf - ys) * t - 0.28 * Math.hypot(1, (yf - ys) / demi), c + sx * demi * t];
      const m = bout + sens * 0.18;
      boite(dest, C.POUTRE_F, axe === 'x' ? [m, y, o] : [o, y, m], axe === 'x' ? 0.62 : 0.16, 0.17, axe === 'x' ? 0.16 : 0.62, { id: ID.bois });
    }
  };

  // --- appentis : toit d'un pan contre une face, poteaux à aisseliers ; yPied : pied des poteaux ; zw : recul du mur ---
  const appentis = (f, { a, b: bb, haut, ext, poteaux: pts, zw = 0, pente = Math.PI / 6, yPied = 0 }, posts = true) => {
    const [cp, sp] = [Math.cos(pente), Math.sin(pente)];
    pan(f, { O: [0, haut, zw], s: [0, -sp, cp], n: [0, cp, sp], S: (ext + 0.18 - zw) / cp, ux: [a, bb], rangs: () => [[a, bb]], rives: [a, bb], pas: 0.29, tuile: 0.46, coyau: 0.05, rive: [0.1, 0.2] });
    const zo = ext - 0.12;
    const yb = haut - (sp / cp) * (zo - zw) - 0.2;
    barre(f, C.POUTRE_F, [a, haut - 0.16, zw + 0.06], [bb, haut - 0.16, zw + 0.06], 0.14, 0.16, { id: ID.bois });
    if (!leger) { // chevrons apparents
      const nc = Math.max(2, Math.round((bb - a) / 0.6));
      for (let i = 0; i < nc; i++) { const x = a + 0.14 + ((bb - a - 0.28) * i) / (nc - 1); barre(f, C.POUTRE, [x, haut - 0.085, zw + 0.04], [x, haut - (sp / cp) * (ext + 0.08 - zw) - 0.085, ext + 0.08], 0.08, 0.09, { id: ID.bois }); }
    }
    if (!posts) return yb;
    barre(f, C.POUTRE_F, [a - 0.06, yb, zo], [bb + 0.06, yb, zo], 0.17, 0.18, { id: ID.bois });
    for (const x of pts) {
      barre(f, C.POUTRE, [x, yPied, zo], [x, yb, zo], 0.18, 0.18, { id: ID.bois });
      if (!leger) for (const sx of [-1, 1]) if (x + sx * 0.5 > a - 0.1 && x + sx * 0.5 < bb + 0.1) f.add(boisCourbe([x + sx * 0.06, yb - 0.5], [x + sx * 0.12, yb - 0.14], [x + sx * 0.48, yb - 0.08], 0.1, 0.1, { n: 4, dos: true }), nuanceBois(C.POUTRE), { p: [0, 0, zo - 0.05], id: ID.bois, ...T0 });
    }
    return yb;
  };

  // --- galerie de bois : plancher de lames, grandes consoles cintrées, poteaux tournés vers le dehors, garde-corps -----
  const galerie = (f, { a, b: bb, y, ext }, { cotes = [true, true], aiss = null, pas = 0.24, recul = 0.25 } = {}) => {
    const len = bb - a;
    const xm = (a + bb) / 2;
    const nPl = leger ? (len < 1.8 ? 1 : 2) : Math.max(2, Math.round(ext / 0.22));
    for (let i = 0; i < nPl; i++) f.add(prisme(rect(len + 0.06, ext / nPl - (leger ? 0 : 0.014)), 0.06), nuanceBois(C.PLANCHER), { p: [xm, y - 0.03, (ext / nPl) * (i + 0.5)], id: ID.balcon, ...T0 });
    boite(f, C.POUTRE_F, [xm, y - 0.13, ext - 0.06], len + 0.1, 0.2, 0.14, { id: ID.bois });
    const xs = aiss || [a + 0.15, bb - 0.15];
    if (!leger) {
      const n = Math.max(2, Math.round(len / 0.7)); // solives en bout
      for (let i = 0; i < n; i++) f.add(prisme(rect(0.11, ext + 0.1), 0.12), nuanceBois(C.POUTRE), { p: [a + 0.12 + ((len - 0.24) * i) / (n - 1), y - 0.12, ext / 2 + 0.06], id: ID.bois, ...T0 });
      for (const x of xs) console_(f, x, [-recul + 0.05, y - 1.0], [ext - 0.12, y - 0.2], 0.15, 0.16, 0.62);
    }
    const c = [[a + 0.06, 0.05], [a + 0.06, ext - 0.06], [bb - 0.06, ext - 0.06], [bb - 0.06, 0.05]];
    const tours = [...(cotes[0] ? [[c[0], c[1]]] : []), [c[1], c[2]], ...(cotes[1] ? [[c[2], c[3]]] : [])];
    const coins = cotes[0] ? [c[0], c[1]] : [c[1]];
    coins.push(c[2]);
    if (cotes[1]) coins.push(c[3]);
    const nI = Math.max(0, Math.round(len / 1.7) - 1);
    for (let i = 1; i <= nI; i++) coins.push([a + (len * i) / (nI + 1), ext - 0.06]);
    if (!leger) for (const [x, z] of coins) {
      barre(f, C.POUTRE_F, [x, y, z], [x, y + 1.04, z], 0.13, 0.13, { id: ID.bois });
      f.add(pyramide(0.17, 0.09), C.POUTRE_F, { p: [x, y + 1.04, z], id: ID.bois, ...T0 });
    }
    for (const [P, Q] of tours) {
      barre(f, C.POUTRE, [P[0], y + 0.93, P[1]], [Q[0], y + 0.93, Q[1]], 0.1, 0.12, { id: ID.balcon });
      if (leger) { barre(f, C.POUTRE, [P[0], y + 0.47, P[1]], [Q[0], y + 0.47, Q[1]], 0.05, 0.8, { id: ID.balcon }); continue; }
      barre(f, C.POUTRE, [P[0], y + 0.13, P[1]], [Q[0], y + 0.13, Q[1]], 0.08, 0.08, { id: ID.balcon });
      const lg = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
      const nb = Math.max(1, Math.round(lg / pas) - 1);
      for (let i = 1; i <= nb; i++) {
        const t = i / (nb + 1);
        f.add(latte(rect(0.05, 0.05), 0.76), nuanceBois(C.POUTRE), { p: [P[0] + (Q[0] - P[0]) * t, y + 0.53, P[1] + (Q[1] - P[1]) * t], r: [0, Math.PI / 4, 0], id: ID.balcon, ...T0 });
      }
    }
  };

  // --- lanterne à cage de fer sur potence, contre un mur (dir : vers le dehors) : la flamme est plus claire au milieu ----
  const CHAUD = new THREE.Color('#fff0bd');
  const BRAISE = new THREE.Color('#e88a2e');
  const lanterne = (x, y, z, dir) => {
    const [cx, cz] = [x + dir[0] * 0.36, z + dir[1] * 0.36];
    const yl = y - 0.36;
    if (leger) { g.add(prisme(rect(0.18, 0.18), 0.26), C.LUEUR, { p: [cx, yl, cz], ...T0 }); return; }
    const fer = { id: ID.fer };
    boite(b, C.FER, [x, y - 0.08, z], dir[0] ? 0.03 : 0.1, 0.34, dir[0] ? 0.1 : 0.03, fer);
    barre(b, C.FER, [x, y, z], [cx + dir[0] * 0.06, y, cz + dir[1] * 0.06], 0.04, 0.04, fer);
    barre(b, C.FER, [x, y - 0.22, z], [x + dir[0] * 0.24, y - 0.015, z + dir[1] * 0.24], 0.028, 0.028, fer);
    barre(b, C.FER, [cx, y, cz], [cx, yl + 0.27, cz], 0.022, 0.022, fer);
    b.add(pyramide(0.3, 0.14), C.FER, { p: [cx, yl + 0.15, cz], ...fer, ...T0 });
    boite(b, C.FER, [cx, yl + 0.14, cz], 0.26, 0.03, 0.26, fer);
    boite(b, C.FER, [cx, yl - 0.15, cz], 0.22, 0.04, 0.22, fer);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) barre(b, C.FER, [cx + sx * 0.092, yl - 0.13, cz + sz * 0.092], [cx + sx * 0.106, yl + 0.13, cz + sz * 0.106], 0.022, 0.022, fer);
    g.add(new THREE.BoxGeometry(0.18, 0.26, 0.18, 2, 3, 2), C.LUEUR, {
      p: [cx, yl, cz], ...T0,
      colorFn: (c, px, py, pz) => { const d = Math.min(1, Math.hypot(Math.abs(px - cx) > 0.085 ? pz - cz : px - cx, (py - yl + 0.04) * 0.7) / 0.13); c.copy(CHAUD).lerp(BRAISE, d * d); },
    });
  };

  // --- cheminée : souche en assises de pierres croisées, couronnement, mitre à deux pentes sur dés ------------------------
  const cheminee = ({ x, z, w, d, y0, y1 }) => {
    const n = leger ? 2 : Math.round((y1 - y0) / 0.32);
    const hh = (y1 - y0) / n;
    if (!leger) b.add(latte(rect(w - 0.05, d - 0.05), y1 - y0), C.MORTIER, { p: [x, (y0 + y1) / 2, z], id: ID.mortier, ...T0 });
    for (let i = 0; i < n; i++) {
      const yc = y0 + hh * (i + 0.5);
      if (leger) { b.add(latte(rect(w, d), hh), PIERRES[(i * 3) % 5], { p: [x, yc, z], id: ID.cheminee[i % 2], ...T0 }); continue; }
      const cut = (rnd() - 0.5) * 0.24;
      for (const k of [-1, 1]) {
        const D = i % 2 ? w : d;
        const l = D / 2 + k * cut;
        const sail = (rnd() - 0.5) * 0.03;
        const o = k * (D / 2 - l / 2);
        b.add(bloc(i % 2 ? rect(l - 0.018, d + sail) : rect(w + sail, l - 0.018), hh - 0.012, 0.028, { bouts: false }), nuance(un(PIERRES), rnd, 0.012, 0.045, 0.05), { p: [x + (i % 2 ? o : 0), yc, z + (i % 2 ? 0 : o)], id: ID.cheminee[(k + 1) / 2], ...T0 });
      }
    }
    const plat = (y, dw, h, col, id) => b.add(leger ? prisme(rect(w + dw, d + dw), h) : bloc(rect(w + dw, d + dw), h, 0.025), col, { p: [x, y, z], id: ID.cheminee[id], ...T0 });
    plat(y1 + 0.05, 0.12, 0.1, CHAINE[1], 0);
    plat(y1 + 0.15, 0.24, 0.1, CHAINE[0], 1);
    if (!leger) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(bloc(rect(0.15, 0.15), 0.3, 0.015), CHAINE[2], { p: [x + sx * (w / 2 - 0.05), y1 + 0.35, z + sz * (d / 2 - 0.05)], id: ID.cheminee[1], ...T0 });
    plat(y1 + 0.53, 0.16, 0.07, CHAINE[0], 0);
    const pr = [[-(w / 2 + 0.14), 0], [w / 2 + 0.14, 0], [0, 0.5]];
    b.add(leger ? profZ(pr, d + 0.2) : blocZ(pr, d + 0.2, 0.02), PIERRES_S[0], { p: [x, y1 + 0.565, z], id: ID.cheminee[1], ...T0 });
  };

  // --- tourelle à huit pans : fût étroit en pan de bois sur un pied de pierre, encorbellement sur consoles, tambour plus
  // large, flèche d'ardoises creusée en chapeau, épi et girouette. T : { x, z, yE (égout), yF (pointe) } ; rPied : rayon du
  // pied au sol, fruit ; yP : dessus de la pierre ; yC : dessus de l'encorbellement ; rF, rT : rayons (au milieu des pans)
  // du fût et du tambour ; ceintures : bandeaux du fût ; fenFut, fenTambour : [[pan 0..7, pied y]] (pan 0 : +Z, 2 : +X, 4 :
  // −Z, 6 : −X) ; cache : pans pris dans la maison ; arc : [angle de début, de fin] du pied visible ; porte : { a, y } ;
  // balcon : { pan, y, w, ext }
  const tourelle = (T, { rPied, fruit, yBat, yP, yC, rF, rT, ceintures = [], fenFut = [], fenTambour = [], cache = [], arc, porte, balcon }) => {
    const cote = (r) => 2 * r * Math.tan(Math.PI / 8);
    const rr = (y) => (y < yBat ? rPied - (fruit * y) / yBat : rPied - fruit);
    const contre = (dest, B, a, r) => { if (B.parts.length) dest.addBuilt(B.build(), { p: [T.x + Math.sin(a) * r, 0, T.z + Math.cos(a) * r], r: [0, a, 0] }); };
    const H = T.yF - T.yE;
    const Re = rT + 0.4; // égout
    const rS = (y) => { const t = Math.min(1, Math.max(0, (y - T.yE + 0.18) / (H + 0.18))); return Re * (0.6 * (1 - t) + 0.4 * (1 - t) ** 4); };
    if (leger) {
      const cyl = (r0, r1, y0, y1, col, id) => b.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, 8, 1, true).rotateY(Math.PI / 8), col, { p: [T.x, (y0 + y1) / 2, T.z], id, ...T0 });
      const k = 1 / Math.cos(Math.PI / 8);
      cyl(rPied, rPied - fruit, 0, yBat, PIERRES[0], ID.pierre[0]);
      cyl(rPied - fruit, rPied - fruit, yBat, yP, PIERRES[2], ID.pierre[1]);
      cyl(rF * k, rF * k, yP, yC - 0.5, C.ENDUIT, ID.mur);
      cyl(rF * k, rT * k, yC - 0.5, yC, C.POUTRE_F, ID.bois);
      cyl(rT * k, rT * k, yC, T.yE, C.ENDUIT, ID.mur);
      for (const [r, y] of [[rF, yP], [rT, yC], [rT, T.yE - 0.25]]) cyl(r * k + 0.05, r * k + 0.05, y, y + 0.2, C.POUTRE_F, ID.bois);
      const ys = [T.yE - 0.18, T.yE + H * 0.22, T.yE + H * 0.55, T.yF];
      for (let i = 0; i < 3; i++) cyl(rS(ys[i]) * k, Math.max(0.001, rS(ys[i + 1]) * k), ys[i], ys[i + 1], ARDOISES[i + 1], ID.toit[i % 2]);
      b.add(new THREE.CircleGeometry(Re * k, 8).rotateX(Math.PI / 2), C.VOLIGE, { p: [T.x, T.yE - 0.18, T.z], id: ID.bois, ...T0 });
      return;
    }
    // pied : moellons ajustés enroulés autour du fût
    const R0 = rPied;
    const [a0, a1] = arc || [0, Math.PI * 2];
    const carte = (x, y, z) => { const a = x / R0; const r = rr(y) - 0.02 + z; return [T.x + Math.sin(a) * r, y, T.z + Math.cos(a) * r]; };
    let trous = [];
    if (porte) {
      let a = porte.a;
      while (a < a0) a += Math.PI * 2;
      while (a > a1) a -= Math.PI * 2;
      trous = [baieArc(a * R0, porte.y - 0.02, porte.y + 1.75 - 0.36, 0.5, 6)];
    }
    maconnerie(b, a0 * R0, a1 * R0, 0, yP, trous, { carte, l: 0.52, h: 0.38 });
    // couronnement de pierre sous le bois
    const nT = 16;
    for (let i = 0; i < nT; i++) {
      const a = ((i + 0.5) / nT) * Math.PI * 2;
      if (arc) { let q = a; while (q < a0) q += Math.PI * 2; if (q > a1) continue; }
      const r = rPied - fruit;
      b.add(pierre((2 * Math.PI * (r + 0.1)) / nT - 0.012, 0.17, 0.15, rnd, true), nuance(un(CHAINE), rnd), { p: [T.x + Math.sin(a) * (r - 0.02), yP - 0.03, T.z + Math.cos(a) * (r - 0.02)], r: [0, a, 0], id: ID.pierre[i % 2], ...T0 });
    }
    // fût et tambour : un pan à la fois
    const corps = (r, y0, y1, bandes, fens, { braces = false, sauf = [] } = {}) => {
      const w = cote(r);
      for (let k = 0; k < 8; k++) {
        if (sauf.includes(k)) continue;
        const F = new BuilderM(ID.bois);
        const Fg = new BuilderM(ID.bois);
        F.add(new THREE.PlaneGeometry(w + 0.01, y1 - y0, 1, 3), C.ENDUIT, { p: [0, (y0 + y1) / 2, 0], id: ID.mur, ...T0 });
        for (const y of bandes) pl(F, C.POUTRE_F, -w / 2 - 0.04, y, w / 2 + 0.04, y, 0.2, 0.09, 0, ID.bois, false);
        const mes = fens.filter(([p]) => p === k);
        for (const [, y] of mes) fenetreC(F, Fg, 0, y, Math.min(0.46, w * 0.46), 0.86, true);
        if (braces && !mes.length && balcon?.pan !== k) croix(F, -w / 2 + 0.12, w / 2 - 0.12, y0 + 0.2, y1 - 0.3);
        const a = (k * Math.PI) / 4;
        contre(b, F, a, r);
        contre(g, Fg, a, r);
      }
      const R = r / Math.cos(Math.PI / 8);
      for (let k = 0; k < 8; k++) {
        if (sauf.includes(k) && sauf.includes((k + 1) % 8)) continue;
        const a = ((k + 0.5) * Math.PI) / 4;
        b.add(boisPlein(0.19, y1 - y0, 0.19, RND, false), nuanceBois(C.POUTRE), { p: [T.x + Math.sin(a) * (R - 0.055), (y0 + y1) / 2, T.z + Math.cos(a) * (R - 0.055)], r: [0, a, 0], id: ID.bois, ...T0 });
      }
    };
    corps(rF, yP, yC - 0.1, [yP + 0.12, ...ceintures, yC - 0.62], fenFut, { sauf: cache });
    corps(rT, yC - 0.02, T.yE + 0.02, [yC + 0.1, T.yE - 0.14], fenTambour, { braces: true });
    // encorbellement : ventre de planches et une console à chaque angle
    const kk = 1 / Math.cos(Math.PI / 8);
    for (let k = 0; k < 8; k++) {
      const F = new BuilderM(ID.bois);
      const [w0, w1] = [cote(rF), cote(rT)];
      const V = [V3(-w0 / 2, yC - 0.58, 0), V3(w0 / 2, yC - 0.58, 0), V3(w1 / 2, yC, rT - rF), V3(-w1 / 2, yC, rT - rF)];
      const n = V3(0, -(rT - rF), 0.58);
      F.add(tris([[V[0], V[1], V[2], n], [V[0], V[2], V[3], n]]), C.VOLIGE, { id: ID.bois, ...T0 });
      contre(b, F, (k * Math.PI) / 4, rF);
      const F2 = new BuilderM(ID.bois);
      console_(F2, 0, [0.02, yC - 0.85], [(rT - rF) * kk + 0.03, yC - 0.04], 0.14, 0.15, 0.7);
      contre(b, F2, ((k + 0.5) * Math.PI) / 4, rF * kk);
    }
    if (porte) {
      const F = new BuilderM(ID.bois);
      vantail(F, 0, porte.y, 0.72, 1.75, true);
      claveaux(F, 0, porte.y, porte.y + 1.75 - 0.36, 0.36, 0.15, 5);
      contre(b, F, porte.a, rr(porte.y + 0.9) - 0.01);
    }
    if (balcon) {
      const F = new BuilderM(ID.bois);
      vantail(F, 0, balcon.y, 0.68, 1.6, true);
      galerie(F, { a: -balcon.w / 2, b: balcon.w / 2, y: balcon.y, ext: balcon.ext }, { aiss: [-balcon.w / 2 + 0.12, balcon.w / 2 - 0.12], recul: rT - rF });
      contre(b, F, (balcon.pan * Math.PI) / 4, rT);
    }
    // flèche : dessous, rangs d'ardoises pan par pan, arêtiers, pointe
    b.add(new THREE.CircleGeometry(Re * kk, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8), C.VOLIGE, { p: [T.x, T.yE - 0.17, T.z], id: ID.bois, ...T0 });
    const yb0 = T.yE - 0.18;
    const yh = T.yF - 0.3;
    const prof = [[rS(yb0), yb0]]; // points tous les 25 cm le long de la pente
    for (let y = yb0, acc = 0, [pr, py] = prof[0]; y < yh;) {
      y = Math.min(yh, y + 0.01);
      acc += Math.hypot(rS(y) - pr, y - py);
      [pr, py] = [rS(y), y];
      if (acc >= 0.28 || y >= yh) { prof.push([pr, py]); acc = 0; }
    }
    const tan = Math.tan(Math.PI / 8);
    b.add(new THREE.LatheGeometry(prof.filter((_, i) => i % 3 === 0 || i === prof.length - 1).map(([r, y]) => new THREE.Vector2(r * kk - 0.03, y)), 8, Math.PI / 8), C.VOLIGE, { p: [T.x, 0, T.z], id: ID.bois, ...T0 });
    for (let i = 0; i + 1 < prof.length; i++) {
      const [rb, yb] = prof[i];
      const [rh, yy] = prof[Math.min(prof.length - 1, i + 1)];
      const q = Math.hypot(rb - rh, yy - yb);
      const [kr, ky] = [(rb - rh) / q, (yy - yb) / q];
      const L = q + 0.09;
      const large = 2 * rb * tan;
      const nA = Math.max(1, Math.round(large / 0.36));
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const [sn, cs] = [Math.sin(a), Math.cos(a)];
        const M = new THREE.Matrix4().makeBasis(V3(cs, 0, -sn), V3(sn * ky, kr, cs * ky), V3(sn * kr, -ky, cs * kr));
        const e = new THREE.Euler().setFromRotationMatrix(M, 'XYZ');
        const cuts = [0];
        for (let j = 1; j < nA; j++) cuts.push((j + (i % 2 ? 0.25 : -0.25) + (rnd() - 0.5) * 0.25) / nA);
        cuts.push(1);
        for (let j = 0; j < nA; j++) {
          const xm = ((cuts[j] + cuts[j + 1]) / 2 - 0.5) * large;
          const geo = ardoiseFendue((cuts[j + 1] - cuts[j]) * large - 0.01, L, 0.045 + rnd() * 0.015, RND);
          const P = geo.attributes.position; // le rang se resserre vers le haut avec le pan
          for (let v = 0; v < P.count; v++) P.setX(v, (P.getX(v) + xm) * (1 - ((L - P.getZ(v)) * kr) / rb));
          const col = nuance(un(ARDOISES), rnd, 0.012, 0.05, 0.05);
          if (rnd() < (k > 2 && k < 6 ? 0.08 : 0.015)) col.lerp(LICHEN, 0.3);
          const o = 0.012 + rnd() * 0.01;
          const [r, y] = [rb - kr * L, yb + ky * L];
          b.add(geo, col, { p: [T.x + sn * (r + ky * o), y + kr * o, T.z + cs * (r + ky * o)], r: [e.x, e.y, e.z], id: ID.toit[(i + j + k) % 2], ...T0 });
        }
      }
    }
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) * Math.PI) / 4;
      for (let i = 0; i + 1 < prof.length; i += 2) {
        const [p, q] = [prof[i], prof[Math.min(prof.length - 1, i + 2)]];
        const at = ([r, y]) => [T.x + Math.sin(a) * (r * kk + 0.02), y + 0.02, T.z + Math.cos(a) * (r * kk + 0.02)];
        barre(b, FAITIERE, at(p), at(q), 0.1, 0.08, { id: ID.toit[1] });
      }
    }
    b.add(G.lathe([[rS(yh) * kk + 0.08, yh - 0.1], [rS(yh) * kk + 0.05, yh], [0.05, T.yF]], 8), C.ZINC, { p: [T.x, 0, T.z], id: ID.fer, ...T0 });
    epi(b, T.x, T.yF - 0.06, T.z);
    const yg = T.yF + 0.5;
    barre(b, C.FER, [T.x, yg - 0.1, T.z], [T.x, yg + 0.75, T.z], 0.035, 0.035, { id: ID.fer });
    b.add(profZ([[0.03, 0.3], [0.62, 0.34], [0.5, 0.43], [0.62, 0.55], [0.03, 0.58]], 0.022), C.FER, { p: [T.x, yg, T.z], r: [0, 0.6, 0], id: ID.fer, ...T0 });
    b.add(profZ([[-0.42, 0.44], [-0.26, 0.36], [-0.26, 0.42], [-0.03, 0.42], [-0.03, 0.46], [-0.26, 0.46], [-0.26, 0.52]].slice(0, 2).concat([[-0.26, 0.52]]), 0.022), C.FER, { p: [T.x, yg, T.z], r: [0, 0.6, 0], id: ID.fer, ...T0 });
    barre(b, C.FER, [T.x - 0.27, yg + 0.44, T.z + 0.18], [T.x, yg + 0.44, T.z], 0.025, 0.025, { id: ID.fer });
  };

  return {
    leger, rnd, RND, b, g, ID, C, un, enBois, nuanceBois, face, boite, barre, pl, courbe, chevilles, console_, maconnerie, claveaux, baiePorte, baieRect, baieRez,
    jardiniere, fenetre, fenetreRez, fenetreC, vantail, panDeBois, poteaux, croix, aisselier, pignon, epi, pan, faitage, pannes, appentis, galerie, lanterne,
    cheminee, tourelle, tronc, octo, blocX, blocZ, bloc, pierre, PENTA,
  };
}

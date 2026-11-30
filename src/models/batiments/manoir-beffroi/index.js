// Manoir au beffroi (BAT-025), d'après la planche quatre vues fournie le 29/11/2026 : manoir de conte à
// colombages, enduit crème et pan de bois brun, soubassement de moellons, toits d'ardoises bleues. Corps
// de logis de 11 × 6 m à deux niveaux sous un toit à 45° retroussé (bouts du faîtage relevés), coupé en
// façade de deux pignons sur rue et à l'arrière d'un troisième. Beffroi carré au milieu de la façade, en
// saillie, sur quatre niveaux : pavillon d'ardoises à 58° percé d'une lucarne par face, lanterne vitrée
// et épi. Deux tourelles rondes posées en diagonale sur les angles avant droit et arrière gauche (pied
// de pierre à fruit, fût enduit, bandeau, poivrière d'ardoises en rangs, épi). Galerie d'étage en équerre
// sur la façade et le pignon ouest (solives sur aisseliers, garde-corps à balustres). Fenêtres éclairées
// sous des auvents bleus ; porte cintrée sur un perron de quatre marches entre deux murets ; grande
// cheminée de pierre sur le pan arrière ; enseigne à l'est ; tonneaux, caisse et bûcher. Repère : pied à
// l'origine, façade vers +Z ; cotes dans physique.js.
//
// Aides copiées de la maison au balcon BAT-023 (batiments/maison-balcon/index.js), sans import ni
// changement de ce modèle : boite, barre, pl, courbe, pierreP, courber (paramétrée), pan (ardoises,
// origine quelconque, voliges en option), vantail, lanterne, tonneau.
import * as THREE from 'three';
import { Builder, G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { mulberry32 } from '../../../core/random.js';
import { lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import { prisme, rect, octo, plaque, tronc, tris } from '../navire-coque/forme.js';
import { salle, percer, replier, vantail as vantailMobile, marquerVitres } from '../../kit/interieur.js';
import { gondPorte, obstaclesPorteFermee } from '../../kit/salle.js';
import physique, { CORPS, YF, TOUR, zTour, TOURELLE, TOURELLES, PIGNONS, GALERIE, PERRON, CHEMINEE, SALLE, RMUR } from './physique.js';

// --- palette : douce, aucun noir --------------------------------------------------------------------------
const ENDUIT = '#f2e3c1';
const POUTRE = '#8c5a37';
const POUTRE_F = '#764a2e';
const VOLIGE = '#7d5133';
const ARDOISES = ['#3f68a2', '#4973ae', '#5784be', '#426ca8', '#507cb6'];
const FAITIERE = '#3b6199';
const AUVENT = '#5585c2';
const PIERRES = ['#b3a891', '#c1b69f', '#a89d87', '#bbb099', '#c8bea8'];
const MORTIER = '#d6cdbb';
const FER = '#5f554e';
const PORTE = '#8a5634';
const PORTE_F = '#734628';
const PLANCHER = '#9a6845';
const LUEUR = '#ffd27e'; // verre lumineux : toutes les fenêtres sont éclairées
const EPI = '#b07a48';
const TONNEAU = '#a06b44';
const CAISSE = '#ab7b4e';
const BUCHE = '#9a6d45';
const BUCHE_C = '#d9b98c';
const T0 = { tint: 0 };

const { L, P, Y0, YE, YS } = CORPS;
const A = (CORPS.PENTE * Math.PI) / 180;
const [cA, sA] = [Math.cos(A), Math.sin(A)];
const DEB = 0.45; // débord des égouts
const XT = L / 2 + 0.45; // bout du toit, au-delà des pignons
const COURBE = 0.5; // relèvement des bouts du faîtage (toit retroussé)

// profil [[z, y]] extrudé le long de X (matrice cyclique : x ← y, y ← z, z ← x du prisme)
const CYC = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
const profX = (pr, len, ouvert = false) => prisme(pr, len, ouvert).clone().applyMatrix4(CYC);
// profil [[x, y]] extrudé le long de Z (épaisseur e)
const profZ = (pr, e) => prisme(pr, e).clone().rotateX(-Math.PI / 2);
// boîte w × h × d centrée en c
const boite = (bld, col, c, w, h, d, o = {}) => bld.add(prisme(rect(w, d), h), col, { p: c, ...T0, ...o });
// barre de section w × d entre deux points
const UP = new THREE.Vector3(0, 1, 0);
function barre(bld, col, A0, B, w, d = w, o = {}) {
  const dir = new THREE.Vector3(B[0] - A0[0], B[1] - A0[1], B[2] - A0[2]);
  const len = dir.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  bld.add(prisme(rect(w, d), len), col, { p: [(A0[0] + B[0]) / 2, (A0[1] + B[1]) / 2, (A0[2] + B[2]) / 2], r: [e.x, e.y, e.z], ...T0, ...o });
}
// planche plaquée sur une face (repère de face : mur en z = z0, dehors vers +Z), dos ouvert ; en version
// allégée (LEGER, posé par le constructeur), section en chevron, lue comme un trait au loin
let LEGER = false;
const chevron = (w, d) => [[w / 2, 0], [0, d], [-w / 2, 0]];
function pl(f, col, x1, y1, x2, y2, w = 0.13, d = 0.07, z0 = 0) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  f.add(prisme(LEGER ? chevron(w, d) : plaque(w, d), len, true), col, { p: [(x1 + x2) / 2, (y1 + y2) / 2, z0], r: [0, 0, Math.atan2(-(x2 - x1), y2 - y1)], ...T0 });
}
// décharge courbe (repère de face) : arc de Bézier de P0 à P2 tiré vers C, en n planches qui se chevauchent
function courbe(f, [x0, y0], [xc, yc], [x2, y2], n = 3) {
  const q = (t) => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * xc + t * t * x2, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * yc + t * t * y2];
  for (let i = 0; i < n; i++) {
    const [a, b] = [q(Math.max(0, i / n - 0.04)), q(Math.min(1, (i + 1) / n + 0.04))];
    pl(f, POUTRE, a[0], a[1], b[0], b[1], 0.12, 0.065);
  }
}
// pierre plaquée (repère de face) : bloc w × h en saillie d, dos ouvert contre le mur
const pierreP = (w, d) => [[w / 2, 0], [w / 2, d], [-w / 2, d], [-w / 2, 0]];
// intervalles [[a, b]…] privés de [a, c]
function moins(ivs, [a, c]) {
  const out = [];
  for (const [x0, x1] of ivs) {
    if (c <= x0 || a >= x1) { out.push([x0, x1]); continue; }
    if (a > x0) out.push([x0, a]);
    if (c < x1) out.push([c, x1]);
  }
  return out;
}

// --- toit retroussé : les bouts du faîtage se relèvent (de 0 à l'égout à COURBE au faîtage, en x²) -----
// appliqué à tout ce qui suit le toit du corps (pans, comble, pignons, faîtière, pignons sur rue)
function courber(geo) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1.2, Math.max(0, (pos.getY(i) - YS) / (YF - YS)));
    pos.setY(i, pos.getY(i) + COURBE * Math.min(1, (pos.getX(i) / XT) ** 2) * t);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

// --- pan de toit en ardoises ---------------------------------------------------------------------------
// Repère du pan : origine O sur le haut du pan, s descend la pente, n sort du toit, u = n × s le long des
// rangs. Les rangs se recouvrent (ardoise en coin : bord bas épais, tête fine glissée sous le rang du
// dessus, sans dessous) et sont coupés en ardoises décalées d'un rang à l'autre, teintées et un peu
// gauchies, à contours alternés. rangs(s) → intervalles [a, b] couverts, en coordonnée monde le long de
// l'axe de u ; rives : bouts du pan bordés d'une planche de rive ; seg : voliges en tronçons (pour suivre
// la courbure) ; voliges : false pour un pan sans voliges (pavillon, posé sur un noyau) ; trous : sous
// l'égout (s > sTrou), intervalles sans voliges (au pied des pignons sur rue, qui ont leur propre égout).
function pan(dest, ID, rnd, { O, s, n, S, rangs, ux, rives = [], pas = 0.36, tuile = 1.1, e = 0.08, seg = 1, loin = [1.0, 2.0], voliges = true, trous = [], sTrou = S }) {
  const S3 = new THREE.Vector3(...s).normalize();
  const N3 = new THREE.Vector3(...n).normalize();
  const U3 = new THREE.Vector3().crossVectors(N3, S3);
  const ax = Math.abs(U3.x) > 0.5 ? 0 : Math.abs(U3.z) > 0.5 ? 2 : 1;
  const sg = Math.sign([U3.x, U3.y, U3.z][ax]); // u suit +axe ou −axe
  const o = O[ax];
  const uDe = ([a, c]) => [Math.min((a - o) * sg, (c - o) * sg), Math.max((a - o) * sg, (c - o) * sg)];
  const f = new Builder(ID.toit[0]);
  const [ua, ub] = uDe(ux);
  const lv = (ub - ua) / seg;
  const bande = (a, c, s0, s1) => f.add(prisme(rect(c - a + 0.004, s1 - s0), 0.1), VOLIGE, { p: [(a + c) / 2, -0.05, (s0 + s1) / 2], id: ID.bois, ...T0 });
  if (voliges) for (let k = 0; k < seg; k++) {
    const [u0, u1] = [ua + lv * k, ua + lv * (k + 1)];
    if (!trous.length) { bande(u0, u1, 0, S); continue; }
    bande(u0, u1, 0, sTrou);
    let iv = [[u0, u1]];
    for (const t of trous) iv = moins(iv, uDe(t));
    for (const [a, c] of iv) if (c - a > 0.02) bande(a, c, sTrou, S);
  }
  for (const r of rives) f.add(prisme(rect(0.09, S + 0.04), 0.28), POUTRE_F, { p: [(r - o) * sg, -0.06, S / 2], id: ID.bois, ...T0 });
  if (ID.leger) [pas, tuile] = loin; // version allégée : rangs et ardoises plus grands
  const nr = Math.ceil(S / pas);
  for (let i = 0; i < nr; i++) {
    const s0 = Math.max(0, i * pas - 0.11);
    const s1 = Math.min(S, (i + 1) * pas);
    if (s1 - s0 < 0.12) continue;
    const prof = [[s1, 0], [s1, e], [s0, 0.022]];
    const dec = (i % 2) * tuile * 0.5;
    for (const iv of rangs((s0 + s1) / 2)) {
      const [a, c] = uDe(iv);
      for (let k = Math.floor((a - dec) / tuile); dec + k * tuile < c; k++) {
        const g0 = Math.max(a, dec + k * tuile + (ID.leger ? 0 : 0.02));
        const g1 = Math.min(c, dec + (k + 1) * tuile - (ID.leger ? 0 : 0.02));
        if (g1 - g0 < 0.1) continue;
        const col = ARDOISES[Math.floor(rnd() * ARDOISES.length)];
        f.add(profX(prof, g1 - g0, true), col, { p: [(g0 + g1) / 2, (rnd() - 0.5) * 0.012, 0], r: [0, 0, (rnd() - 0.5) * 0.035 * Math.min(1, 1 / (g1 - g0))], id: ID.toit[(i + k + 64) % 2], ...T0 });
      }
    }
  }
  const geo = f.build();
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(U3, N3, S3).setPosition(...O));
  dest.addBuilt(geo);
}

// --- faces : une paire de constructeurs (bois et verre lumineux) dessinée dans le repère de face (x le
// long du mur, y vers le haut, dehors vers +Z), puis posée à la distance dist du centre (cx, cz), tournée
// de a autour de Y (a = 0 : façade +Z ; π/2 : est +X ; π : arrière −Z ; 3π/2 : ouest −X)
const nouvelle = (ID) => ({ f: new Builder(ID.bois), v: new Builder(ID.vitre) });
function poser(dest, dv, F, a, dist, cx = 0, cz = 0) {
  const o = { p: [cx + Math.sin(a) * dist, 0, cz + Math.cos(a) * dist], r: [0, a, 0] };
  if (F.f.parts.length) dest.addBuilt(F.f.build(), o);
  if (F.v.parts.length) dv.addBuilt(F.v.build(), o);
}

// --- baies (repère de face) -----------------------------------------------------------------------------
// fenêtre : verre lumineux (un plan contre le mur), appui, croisée, auvent bleu incliné (version allégée :
// verre et auvent en plans)
function fenetre(F, ID, x, yc, w, h, { auvent = true } = {}) {
  F.v.add(new THREE.PlaneGeometry(w - 0.04, h - 0.04), LUEUR, { p: [x, yc, 0.015], ...T0 });
  if (!ID.leger) {
    pl(F.f, POUTRE_F, x - w / 2 - 0.08, yc - h / 2 - 0.04, x + w / 2 + 0.08, yc - h / 2 - 0.04, 0.09, 0.12);
    pl(F.f, POUTRE_F, x, yc - h / 2, x, yc + h / 2, 0.045, 0.05);
    pl(F.f, POUTRE_F, x - w / 2, yc + h * 0.12, x + w / 2, yc + h * 0.12, 0.045, 0.05);
  }
  if (!auvent) {
    pl(F.f, POUTRE_F, x - w / 2 - 0.08, yc + h / 2 + 0.04, x + w / 2 + 0.08, yc + h / 2 + 0.04, 0.1, 0.07);
    return;
  }
  // planche bleue de 0,36 m inclinée à 30° sur l'horizontale, haut contre le mur
  const da = 0.36;
  const th = 1.05;
  const geo = ID.leger ? new THREE.PlaneGeometry(w + 0.26, da) : prisme(rect(w + 0.26, 0.05), da);
  F.f.add(geo, AUVENT, { p: [x, yc + h / 2 + 0.13, (da / 2) * Math.sin(th) + 0.01], r: [-th, 0, 0], id: ID.auvent, ...T0 });
}
// porte de planches (rectangulaire ou cintrée) : vantail, couvre-joints, pentures, anneau
function vantail(f, ID, x, y0, w, ht, cintre = false) {
  const r = w / 2;
  const yc = y0 + ht - (cintre ? r : 0);
  const haut = cintre ? Array.from({ length: 9 }, (_, i) => [x + r * Math.cos((i / 8) * Math.PI), yc + r * Math.sin((i / 8) * Math.PI)]) : [[x + r, yc], [x - r, yc]];
  f.add(profZ([[x - r, y0], [x + r, y0], ...haut], 0.06), PORTE, { p: [0, 0, 0.03], id: ID.porte, ...T0 });
  if (ID.leger) return;
  for (const dx of [-w / 4, 0, w / 4]) {
    const top = cintre ? yc + Math.sqrt(r * r - dx * dx) - 0.06 : yc - 0.04;
    pl(f, PORTE_F, x + dx, y0 + 0.04, x + dx, top, 0.035, 0.025, 0.06);
  }
  for (const y of [y0 + 0.35, y0 + ht - (cintre ? r + 0.05 : 0.3)]) boite(f, FER, [x - 0.08, y, 0.075], w * 0.72, 0.07, 0.03, { id: ID.fer });
  f.add(G.torus(0.07, 0.016, 3, 6), FER, { p: [x + w * 0.28, y0 + 0.78, 0.09], id: ID.fer, ...T0 });
}
// encadrement de porte : deux poteaux et un linteau
function chambranle(f, x, y0, w, ht) {
  for (const sx of [-1, 1]) pl(f, POUTRE_F, x + sx * (w / 2 + 0.07), y0, x + sx * (w / 2 + 0.07), y0 + ht + 0.06, 0.13, 0.08);
  pl(f, POUTRE_F, x - w / 2 - 0.16, y0 + ht + 0.08, x + w / 2 + 0.16, y0 + ht + 0.08, 0.15, 0.09);
}

// --- lanterne : verre lumineux sous un chapeau pyramidal ; potence murale (dir) ou pendue (dir null) --
function lanterne(b, g, ID, x, y, z, dir) {
  let [cx, cz] = [x, z];
  if (ID.leger) {
    if (dir) [cx, cz] = [x + dir[0] * 0.3, z + dir[1] * 0.3];
    g.add(prisme(rect(0.16, 0.16), 0.22), LUEUR, { p: [cx, y - 0.3, cz], ...T0 });
    return;
  }
  if (dir) {
    [cx, cz] = [x + dir[0] * 0.34, z + dir[1] * 0.34];
    barre(b, FER, [x, y, z], [cx, y, cz], 0.045, 0.045, { id: ID.fer });
    barre(b, FER, [x, y - 0.24, z], [x + dir[0] * 0.2, y - 0.01, z + dir[1] * 0.2], 0.035, 0.035, { id: ID.fer });
  }
  const yl = y - 0.3;
  barre(b, FER, [cx, y, cz], [cx, yl + 0.18, cz], 0.025, 0.025, { id: ID.fer });
  b.add(G.cone(0.15, 0.13, 4), FER, { p: [cx, yl + 0.2, cz], r: [0, Math.PI / 4, 0], id: ID.fer, ...T0 });
  boite(b, FER, [cx, yl + 0.125, cz], 0.2, 0.035, 0.2, { id: ID.fer });
  g.add(prisme(rect(0.15, 0.15), 0.21), LUEUR, { p: [cx, yl, cz], ...T0 });
  boite(b, FER, [cx, yl - 0.12, cz], 0.18, 0.04, 0.18, { id: ID.fer });
}

// --- tonneau cerclé (profil tourné, 8 douelles) --------------------------------------------------------
const FUT = G.lathe([[0.001, 0], [0.25, 0], [0.305, 0.3], [0.25, 0.62], [0.001, 0.62]], 8);
const CERCLES = [G.lathe([[0.286, 0.08], [0.29, 0.15]], 8), G.lathe([[0.29, 0.47], [0.286, 0.54]], 8)];
function tonneau(b, x, z, rot = 0) {
  const id = nextId();
  b.add(FUT, TONNEAU, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
  for (const c of CERCLES) b.add(c, FER, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
}
const EPI_G = G.lathe([[0.1, 0], [0.065, 0.22], [0.12, 0.34], [0.07, 0.46], [0.001, 0.95]], 6);

export function manoirBeffroi(p) {
  const leger = p.v === 1; // version allégée, pour la vue lointaine
  LEGER = leger;
  const rnd = mulberry32(2025);
  const b = new Builder();
  const h = new Builder(); // tout ce qui suit la courbure du toit du corps
  const g = new Builder(); // verre lumineux
  const gh = new Builder(); // verre lumineux qui suit la courbure
  const ID = {
    mur: b.defaultId, bois: nextId(), toit: [nextId(), nextId()], pierre: [nextId(), nextId()], mortier: nextId(),
    fer: nextId(), vitre: nextId(), auvent: nextId(), porte: nextId(), cheminee: [nextId(), nextId()], galerie: nextId(), leger,
  };

  // maçonnerie (repère de face) : assises de moellons à joints croisés sur un fond de mortier
  const maconnerie = (f, x0, x1, y0, y1, hc, [lmin, lvar] = [0.62, 0.35]) => {
    f.add(prisme(rect(x1 - x0, 0.02), y1 - y0), MORTIER, { p: [(x0 + x1) / 2, (y0 + y1) / 2, 0.01], id: ID.mortier, ...T0 });
    const nc = Math.max(1, Math.round((y1 - y0) / (leger ? hc * 2 : hc)));
    const hh = (y1 - y0) / nc;
    let i = 0;
    for (let j = 0; j < nc; j++) {
      let a = x0;
      while (a < x1 - 0.05) {
        let lg = leger ? x1 - a : (lmin + rnd() * lvar) * (j % 2 && a === x0 ? 0.55 : 1);
        if (x1 - a - lg < lmin * 0.5) lg = x1 - a;
        const d = leger ? 0.06 : 0.05 + rnd() * 0.05;
        const hs = hh - 0.04 + (leger ? 0 : (rnd() - 0.5) * 0.03);
        f.add(prisme(pierreP(lg - 0.04, d), hs, true), PIERRES[Math.floor(rnd() * PIERRES.length)], { p: [a + lg / 2, y0 + hh * (j + 0.5), 0], id: ID.pierre[i++ % 2], ...T0 });
        a += lg;
      }
    }
  };
  const socle = (f, segs) => { for (const [x0, x1] of segs) maconnerie(f, x0, x1, 0, Y0, Y0); };
  // pan de bois commun : sablière basse (segments), plancher de l'étage, sablière haute
  const traverses = (f, basses, [x0, x1]) => {
    for (const [a, c] of basses) pl(f, POUTRE, a, Y0 + 0.07, c, Y0 + 0.07, 0.14, 0.07);
    pl(f, POUTRE_F, x0, YE, x1, YE, 0.2, 0.1);
    pl(f, POUTRE_F, x0, YS - 0.06, x1, YS - 0.06, 0.18, 0.1);
  };
  const poteaux = (f, xs, y0, y1) => { for (const x of xs) pl(f, POUTRE, x, y0, x, y1, 0.13, 0.07); };
  const echarpe = (f, x0, y0, x1, y1) => pl(f, POUTRE, x0, y0, x1, y1, 0.12, 0.065);
  // pignon sur rue (repère de face) : fenêtre de comble, poinçon, décharges courbes
  const pignonBois = (F, xc, w, pente) => {
    const YA = YS + w * Math.tan((pente * Math.PI) / 180);
    fenetre(F, ID, xc, YS + 0.62, 0.5, 0.55, { auvent: false });
    pl(F.f, POUTRE, xc, YS + 0.97, xc, YA - 0.12, 0.12, 0.07);
    if (leger) return;
    for (const sx of [-1, 1]) courbe(F.f, [xc + sx * (w - 0.24), YS + 0.12], [xc + sx * w * 0.5, YS + 0.38], [xc + sx * 0.37, YS + 0.95]);
  };

  // --- volumes enduits : corps, comble en tronçons (pour suivre la courbure), beffroi ----------------
  boite(b, ENDUIT, [0, (0.3 + YS) / 2, 0], L, YS - 0.3, P, { id: ID.mur });
  const nCo = leger ? 3 : 6;
  for (let i = 0; i < nCo; i++) {
    const lc = (L - 0.02) / nCo;
    h.add(profX([[-P / 2, 0], [P / 2, 0], [0, YF - YS]], lc + 0.004), ENDUIT, { p: [-L / 2 + 0.01 + lc * (i + 0.5), YS, 0], id: ID.mur, ...T0 });
  }
  const { c: TC, YT, Y3 } = TOUR;
  const T2 = TC / 2;
  boite(b, ENDUIT, [TOUR.x, (0.3 + YT) / 2, zTour], TC, YT - 0.3, TOUR.z1 - TOUR.z0, { id: ID.mur });

  // --- poteaux et dés des angles visibles (les deux autres sont dans les tourelles), poteaux du beffroi --
  for (const [sx, sz] of [[-1, 1], [1, -1]]) {
    b.add(prisme(leger ? rect(0.24, 0.24) : octo(0.24, 0.24, 0.06), YS - Y0), POUTRE_F, { p: [(sx * L) / 2, (Y0 + YS) / 2, (sz * P) / 2], id: ID.bois, ...T0 });
    boite(b, PIERRES[2], [(sx * L) / 2, Y0 / 2 + 0.02, (sz * P) / 2], 0.44, Y0 + 0.04, 0.44, { id: ID.pierre[1] });
  }
  for (const sx of [-1, 1]) for (const z of [TOUR.z0, TOUR.z1]) {
    const y0 = z === TOUR.z1 ? Y0 : YS;
    b.add(prisme(leger ? rect(0.22, 0.22) : octo(0.22, 0.22, 0.05), YT - y0), POUTRE_F, { p: [TOUR.x + sx * T2, (y0 + YT) / 2, z], id: ID.bois, ...T0 });
  }
  if (!leger) for (const sx of [-1, 1]) boite(b, PIERRES[0], [TOUR.x + sx * T2, Y0 / 2 + 0.02, TOUR.z1], 0.42, Y0 + 0.04, 0.42, { id: ID.pierre[1] });

  // --- façade (+Z) : section gauche (fenêtres, porte de la galerie), section droite (porte d'entrée) -----
  const { x: XP, marches: NM, giron: GM, larg: LM } = PERRON;
  const DW = 1.0;
  const DH = 2.0;
  const pgs = (face) => PIGNONS.filter((q) => q.face === face);
  {
    const F = nouvelle(ID);
    const f = F.f;
    socle(f, [[-L / 2 + 0.12, -T2], [T2, XP - DW / 2 - 0.12], [XP + DW / 2 + 0.12, L / 2 - TOURELLE.r]]);
    traverses(f, [[-L / 2 + 0.12, -T2], [T2, XP - DW / 2 - 0.1], [XP + DW / 2 + 0.1, L / 2 - TOURELLE.r]], [-L / 2, -T2]);
    traverses(f, [], [T2, L / 2 - TOURELLE.r + 0.05]);
    poteaux(f, [-3.65], Y0 + 0.14, YE - 0.1);
    poteaux(f, [-3.65], YE + 0.1, YS - 0.15);
    poteaux(f, [XP - DW / 2 - 0.2, XP + DW / 2 + 0.2], YE + 0.1, YS - 0.15);
    echarpe(f, -3.72, Y0 + 0.16, -4.1, YE - 0.12);
    echarpe(f, -3.58, YE + 0.12, -3.2, YS - 0.15);
    echarpe(f, -5.42, YE + 0.12, -5.05, YS - 0.15);
    echarpe(f, T2 + 0.08, YE + 0.12, 2.25, YS - 0.4);
    fenetre(F, ID, -4.6, 1.8, 0.7, 0.9);
    fenetre(F, ID, -2.7, 1.8, 0.7, 0.9);
    fenetre(F, ID, -2.7, 4.45, 0.65, 0.85);
    fenetre(F, ID, XP, 4.45, 0.7, 0.85);
    // porte de la galerie
    vantail(f, ID, -4.45, YE + 0.1, 0.8, 1.8);
    chambranle(f, -4.45, YE + 0.1, 0.8, 1.8);
    // porte d'entrée cintrée ; manoir praticable : le vantail fixe est replié (triangles nuls, repères des
    // faces gardés), un vantail mobile le remplace
    const k0 = f.parts.length;
    vantail(f, ID, XP, Y0, DW, DH, true);
    if (!leger) replier(f, k0);
    chambranle(f, XP, Y0, DW, DH);
    for (const q of pgs(1)) pignonBois(F, q.x, q.w, q.pente);
    poser(h, gh, F, 0, P / 2);
  }
  // auvent de la porte : planche bleue sur deux consoles ; lanterne murale
  {
    const da = 0.7;
    const th = 1.15;
    b.add(prisme(rect(DW + 0.6, 0.06), da), AUVENT, { p: [XP, Y0 + DH + 0.28, P / 2 + (da / 2) * Math.sin(th) + 0.02], r: [-th, 0, 0], id: ID.auvent, ...T0 });
    if (!leger) for (const sx of [-1, 1]) barre(b, POUTRE_F, [XP + sx * (DW / 2 + 0.2), Y0 + DH - 0.15, P / 2 + 0.03], [XP + sx * (DW / 2 + 0.2), Y0 + DH + 0.2, P / 2 + 0.55], 0.07, 0.07, { id: ID.bois });
  }
  lanterne(b, g, ID, XP - DW / 2 - 0.42, 2.45, P / 2 + 0.06, [0, 1]);

  // perron : quatre marches entre deux murets de pierre
  for (let k = 0; k < NM; k++) {
    const top = (Y0 / NM) * (k + 1);
    const d = GM * (NM - k) + 0.02;
    b.add(prisme(leger ? rect(LM - k * 0.08, d) : octo(LM - k * 0.08, d, 0.04), top), PIERRES[(k + 2) % 5], { p: [XP, top / 2, P / 2 + d / 2 - 0.02], id: ID.pierre[k % 2], ...T0 });
  }
  for (const sx of [-1, 1]) {
    const xm = XP + sx * (LM / 2 + 0.12);
    boite(b, PIERRES[1], [xm, 0.4, P / 2 + 0.42], 0.24, 0.8, 0.84, { id: ID.pierre[0] });
    boite(b, PIERRES[3], [xm, 0.22, P / 2 + 1.1], 0.24, 0.44, 0.52, { id: ID.pierre[1] });
  }

  // --- arrière (−Z) : porte de service, fenêtres, pignon sur rue ------------------------------------------
  {
    const F = nouvelle(ID);
    const f = F.f;
    const xd = 0.6; // porte, dans le repère de la face (monde x = −0,6)
    const xr = L / 2 - TOURELLE.r;
    socle(f, [[-L / 2 + 0.12, xd - 0.57], [xd + 0.57, xr]]);
    traverses(f, [[-L / 2 + 0.12, xd - 0.55], [xd + 0.55, xr]], [-L / 2, xr + 0.05]);
    poteaux(f, [-3.3, -1.25, 1.55, 3.3], Y0 + 0.14, YE - 0.1);
    poteaux(f, [-3.3, -0.9, 1.6, 3.3], YE + 0.1, YS - 0.15);
    echarpe(f, -3.23, Y0 + 0.16, -2.75, YE - 0.12);
    echarpe(f, -0.83, YE + 0.12, -0.25, YS - 0.15);
    echarpe(f, 3.23, YE + 0.12, 2.95, YS - 0.15);
    echarpe(f, -5.42, Y0 + 0.16, -5.0, YE - 0.12);
    for (const x of [-4.3, -2.25, 2.45]) fenetre(F, ID, x, 1.8, 0.65, 0.85);
    for (const x of [-4.3, -2.1, 0.4, 2.45]) fenetre(F, ID, x, 4.45, 0.62, 0.8);
    vantail(f, ID, xd, Y0, 0.9, 1.95);
    chambranle(f, xd, Y0, 0.9, 1.95);
    for (const q of pgs(-1)) pignonBois(F, -q.x, q.w, q.pente);
    poser(h, gh, F, Math.PI, P / 2);
  }
  // marches de la porte de service
  for (let k = 0; k < 3; k++) {
    const top = (Y0 / 3) * (k + 1);
    const d = 0.3 * (3 - k) + 0.02;
    b.add(prisme(leger ? rect(1.2 - k * 0.1, d) : octo(1.2 - k * 0.1, d, 0.04), top), PIERRES[(k + 1) % 5], { p: [-0.6, top / 2, -P / 2 - d / 2 + 0.02], id: ID.pierre[k % 2], ...T0 });
  }

  // --- pignons est (+X) et ouest (−X) : fenêtres, pan de bois, fenêtre de comble, poinçon, décharge ----
  // repère de face : x = −z (est), z (ouest) ; la tourelle d'angle couvre x < −1,65 sur les deux faces
  for (const k of [1, 3]) {
    const F = nouvelle(ID);
    const f = F.f;
    const xl = -P / 2 + TOURELLE.r;
    socle(f, [[xl, P / 2 - 0.12]]);
    traverses(f, [[xl, P / 2 - 0.12]], [xl - 0.05, P / 2 + 0.12]);
    if (k === 1) {
      poteaux(f, [0.85], Y0 + 0.14, YE - 0.1);
      poteaux(f, [0.85], YE + 0.1, YS - 0.15);
      echarpe(f, 0.92, Y0 + 0.16, 1.4, YE - 0.12);
      echarpe(f, 0.78, YE + 0.12, 0.3, YS - 0.15);
      for (const x of [-0.4, 2.0]) fenetre(F, ID, x, 1.8, 0.65, 0.85);
      for (const x of [-0.4, 2.0]) fenetre(F, ID, x, 4.45, 0.62, 0.8);
    } else {
      poteaux(f, [-1.0, 1.05], Y0 + 0.14, YE - 0.1);
      poteaux(f, [-0.4, 0.8], YE + 0.1, YS - 0.15);
      for (const x of [0, 2.1]) fenetre(F, ID, x, 1.8, 0.65, 0.85);
      fenetre(F, ID, 1.9, 4.45, 0.62, 0.8);
      fenetre(F, ID, -1.1, 4.45, 0.5, 0.8);
      vantail(f, ID, 0.2, YE + 0.1, 0.8, 1.8);
    }
    // pignon
    fenetre(F, ID, 0, YS + 1.0, 0.55, 0.62);
    pl(f, POUTRE, 0, YS + 1.38, 0, YF - 0.1, 0.13, 0.07);
    courbe(f, [2.45, YS + 0.12], [1.5, YS + 0.85], [0.55, YS + 2.0]);
    if (!leger) courbe(f, [-1.15, YS + 0.6], [-0.75, YS + 1.1], [-0.5, YS + 1.9], 2);
    poser(h, gh, F, (k * Math.PI) / 2, L / 2);
  }
  // abouts de pannes sous les rives des pignons
  if (!leger) for (const sx of [-1, 1]) for (const [z, y] of [[0, YF - 0.3], [-sx * 1.3, YF - 1.85]]) {
    boite(h, POUTRE_F, [sx * (L / 2 + 0.2), y, z], 0.4, 0.16, 0.16, { id: ID.bois });
  }
  // enseigne de l'est : potence de fer, panneau pendu à deux chaînettes
  {
    const z = -1.0;
    barre(b, FER, [L / 2, 3.55, z], [L / 2 + 0.85, 3.55, z], 0.05, 0.05, { id: ID.fer });
    if (!leger) {
      barre(b, FER, [L / 2, 3.15, z], [L / 2 + 0.45, 3.53, z], 0.04, 0.04, { id: ID.fer });
      for (const dx of [0.3, 0.72]) barre(b, FER, [L / 2 + dx, 3.53, z], [L / 2 + dx, 3.33, z], 0.02, 0.02, { id: ID.fer });
    }
    boite(b, CAISSE, [L / 2 + 0.51, 3.05, z], 0.62, 0.48, 0.06, { id: ID.porte });
    if (!leger) boite(b, AUVENT, [L / 2 + 0.51, 3.05, z], 0.36, 0.24, 0.08, { id: ID.auvent });
  }

  // --- beffroi : quatre faces (pan de bois, fenêtres) ----------------------------------------------------
  // repère de face : x = monde x (façade), −(z − zTour) (est), −x (arrière), z − zTour (ouest)
  for (let k = 0; k < 4; k++) {
    const F = nouvelle(ID);
    const f = F.f;
    const bas = [Y3, YT - 0.08];
    if (k === 0) {
      socle(f, [[-T2 + 0.1, T2 - 0.1]]);
      pl(f, POUTRE, -T2, Y0 + 0.07, T2, Y0 + 0.07, 0.14, 0.07);
      pl(f, POUTRE_F, -T2, YE, T2, YE, 0.2, 0.1);
      pl(f, POUTRE_F, -T2, YS - 0.06, T2, YS - 0.06, 0.18, 0.1);
      fenetre(F, ID, 0, 1.8, 0.7, 0.9);
      fenetre(F, ID, 0, 4.45, 0.7, 0.85);
      fenetre(F, ID, 0, 6.85, 0.7, 0.85);
      for (const [y0, y1] of [[Y0, YE], [YE, YS], [YS, Y3]]) for (const sx of [-1, 1]) echarpe(f, sx * (T2 - 0.08), y0 + 0.16, sx * 0.95, y1 - 0.14);
    } else if (k !== 2) {
      const xf = -0.95; // vers l'avant : la fenêtre du 3e niveau passe au-dessus du toit
      fenetre(F, ID, k === 1 ? xf : -xf, 6.85, 0.55, 0.8);
      pl(f, POUTRE_F, -T2, YS - 0.06, T2, YS - 0.06, 0.18, 0.1);
    }
    for (const y of bas) pl(f, POUTRE_F, -T2, y, T2, y, 0.18, 0.1);
    // 4e niveau : deux fenêtres en façade, une sur les autres faces ; écharpes depuis les poteaux
    if (k === 0) for (const sx of [-1, 1]) fenetre(F, ID, sx * 0.55, 9.1, 0.42, 0.72);
    else fenetre(F, ID, 0, 9.1, 0.5, 0.72);
    if (!leger) for (const sx of [-1, 1]) echarpe(f, sx * (T2 - 0.08), Y3 + 0.14, sx * (k === 0 ? 0.95 : 0.6), YT - 0.24);
    poser(b, g, F, (k * Math.PI) / 2, k % 2 ? T2 : (TOUR.z1 - TOUR.z0) / 2, TOUR.x, zTour);
  }

  // --- pavillon du beffroi : noyau, quatre pans d'ardoises, arêtiers, lucarnes, lanterne, épi -----------
  {
    const pT = (TOUR.PENTE * Math.PI) / 180;
    const tT = Math.tan(pT);
    const h0 = T2 + TOUR.deb; // demi-côté à l'égout
    const hL = 0.5; // demi-côté au pied de la lanterne
    const yE = YT - TOUR.deb * tT; // égout
    const YL = YT + (T2 - hL) * tT; // pied de la lanterne
    const [cx, cz] = [TOUR.x, zTour];
    b.add(tronc(2 * h0 - 0.14, 2 * hL - 0.04, YL - yE + 0.02), VOLIGE, { p: [cx, yE - 0.05, cz], id: ID.bois, ...T0 });
    boite(b, VOLIGE, [cx, yE - 0.05, cz], 2 * h0 - 0.14, 0.04, 2 * h0 - 0.14, { id: ID.bois });
    const S = (h0 - hL) / Math.cos(pT);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const [dx, dz] = [Math.round(Math.sin(a)), Math.round(Math.cos(a))];
      const cc = k % 2 ? cz : cx;
      pan(b, ID, rnd, {
        O: [cx + dx * hL, YL, cz + dz * hL], s: [dx * Math.cos(pT), -Math.sin(pT), dz * Math.cos(pT)], n: [dx * Math.sin(pT), Math.cos(pT), dz * Math.sin(pT)],
        S, ux: [cc - h0, cc + h0], rangs: (s) => [[cc - hL - s * Math.cos(pT) + 0.01, cc + hL + s * Math.cos(pT) - 0.01]],
        pas: 0.4, tuile: 1.1, loin: [1.0, 1.9], voliges: false,
      });
      // lucarne : jouées et fronton enduits, fenêtre, toit à deux pans d'ardoises
      const yb = YT + 0.12;
      const dist = T2 - (yb - YT) / tT + 0.05;
      const F = nouvelle(ID);
      const dep = 0.72;
      F.f.add(profZ([[-0.32, yb], [0.32, yb], [0.32, yb + 0.36], [0, yb + 0.72], [-0.32, yb + 0.36]], dep), ENDUIT, { p: [0, 0, -dep / 2], id: ID.mur, ...T0 });
      for (const sx of [-1, 1]) {
        const pr = [[0, yb + 0.8], [sx * 0.43, yb + 0.33], [sx * 0.43, yb + 0.26], [0, yb + 0.72]];
        F.f.add(profZ(pr, dep + 0.1), ARDOISES[2 + sx], { p: [0, 0, -dep / 2 + 0.05], id: ID.toit[1], ...T0 });
      }
      boite(F.v, LUEUR, [0, yb + 0.34, 0.012], 0.3, 0.34, 0.03);
      pl(F.f, POUTRE_F, -0.22, yb + 0.15, 0.22, yb + 0.15, 0.08, 0.1);
      poser(b, g, F, a, dist, cx, cz);
    }
    // arêtiers
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      barre(b, FAITIERE, [cx + sx * hL, YL + 0.06, cz + sz * hL], [cx + sx * h0, yE + 0.06, cz + sz * h0], 0.15, 0.15, { id: ID.toit[1] });
    }
    // lanterne : plancher, noyau enduit à baies lumineuses, quatre poteaux, chapeau d'ardoises, épi
    boite(b, POUTRE_F, [cx, YL + 0.04, cz], 2 * hL + 0.16, 0.1, 2 * hL + 0.16, { id: ID.bois });
    boite(b, ENDUIT, [cx, YL + 0.48, cz], 0.66, 0.8, 0.66, { id: ID.mur });
    for (const r of [0, Math.PI / 2]) g.add(prisme(rect(0.3, 0.7), 0.44), LUEUR, { p: [cx, YL + 0.5, cz], r: [0, r, 0], ...T0 });
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) boite(b, POUTRE_F, [cx + sx * 0.4, YL + 0.5, cz + sz * 0.4], 0.11, 0.84, 0.11, { id: ID.bois });
    boite(b, POUTRE_F, [cx, YL + 0.95, cz], 0.98, 0.1, 0.98, { id: ID.bois });
    b.add(G.cone(0.92, 0.9, 4), ARDOISES[1], { p: [cx, YL + 1.45, cz], r: [0, Math.PI / 4, 0], id: ID.toit[0], ...T0 });
    b.add(EPI_G, EPI, { p: [cx, YL + 1.86, cz], id: ID.fer, ...T0 });
  }

  // --- tourelles : pied de pierre à fruit, fût enduit, bandeau, poivrière d'ardoises en rangs, épi ------
  {
    const { r, rp, y0, ye, rc, hc } = TOURELLE;
    const seg = leger ? 10 : 14;
    const yEg = ye - ((rc - r) * hc) / rc; // égout de la poivrière
    for (const [cx, cz] of TOURELLES) {
      const aOut = Math.atan2(Math.sign(cx), Math.sign(cz)); // vers le dehors, sur la diagonale
      const dedans = (a) => Math.abs(((a - aOut + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 0.74 * Math.PI;
      const o = { p: [cx, 0, cz], ...T0 };
      b.add(G.lathe([[rp, 0], [r + 0.03, y0]], seg), PIERRES[2], { ...o, id: ID.pierre[0] });
      if (!leger) for (let j = 0; j < 2; j++) {
        const n = 11;
        const hj = y0 / 2;
        const yc = hj * (j + 0.5);
        const rr = rp + ((r + 0.03 - rp) * yc) / y0 - 0.03;
        for (let i = 0; i < n; i++) {
          const a = aOut + ((i + (j % 2) * 0.5) / n) * Math.PI * 2;
          if (dedans(a)) continue;
          const w = (Math.PI * 2 * rr) / n - 0.05;
          b.add(prisme(pierreP(w, 0.06 + rnd() * 0.04), hj - 0.04, true), PIERRES[Math.floor(rnd() * PIERRES.length)], { p: [cx + Math.sin(a) * rr, yc, cz + Math.cos(a) * rr], r: [0, a, 0], id: ID.pierre[(i + j) % 2], ...T0 });
        }
      }
      b.add(G.lathe([[r, y0 - 0.05], [r, ye + 0.02]], seg), ENDUIT, { ...o, id: ID.mur });
      b.add(G.lathe([[r, YE - 0.1], [r + 0.05, YE - 0.07], [r + 0.05, YE + 0.07], [r, YE + 0.1]], seg), POUTRE_F, { ...o, id: ID.bois });
      // sous-face de la poivrière
      b.add(G.lathe([[r - 0.02, yEg + 0.02], [rc + 0.04, yEg - 0.02]], seg), VOLIGE, { ...o, id: ID.bois });
      const R = (t) => rc * (1 - t);
      const Y = (t) => yEg + hc * t;
      if (leger) {
        b.add(G.lathe([[rc + 0.05, yEg - 0.03], [0.001, Y(1)]], seg), ARDOISES[1], { ...o, id: ID.toit[0] });
      } else {
        // noyau sombre (lu dans les joints), puis rangs d'ardoises : chacune un trapèze qui recouvre le
        // rang du dessous par un bord bas épais, sans dessous ; joints décalés d'un demi-pas d'un rang à
        // l'autre, teintes tirées au hasard
        b.add(G.lathe([[rc - 0.02, yEg], [0.001, Y(1) - 0.05]], 12), FAITIERE, { ...o, id: ID.toit[1] });
        const nr = 7;
        const ns = 12;
        const tm = 0.9;
        const V = (rr, a, y) => new THREE.Vector3(Math.sin(a) * rr, y, Math.cos(a) * rr);
        for (let kk = 0; kk < nr; kk++) {
          const [t0, t1] = [(tm * kk) / nr, (tm * (kk + 1)) / nr];
          for (let j = 0; j < ns; j++) {
            const a0 = ((j + (kk % 2) * 0.5) / ns) * Math.PI * 2 + 0.03;
            const a1 = ((j + 1 + (kk % 2) * 0.5) / ns) * Math.PI * 2 - 0.03;
            const am = (a0 + a1) / 2;
            if (dedans(am) && kk < 2) continue; // sous le toit du corps
            const [bo0, bo1] = [V(R(t0) + 0.07, a0, Y(t0) - 0.02), V(R(t0) + 0.07, a1, Y(t0) - 0.02)];
            const [to0, to1] = [V(R(t1) + 0.015, a0, Y(t1) + 0.01), V(R(t1) + 0.015, a1, Y(t1) + 0.01)];
            const [bi0, bi1] = [V(R(t0) - 0.02, a0, Y(t0) + 0.06), V(R(t0) - 0.02, a1, Y(t0) + 0.06)];
            const nh = new THREE.Vector3(Math.sin(am), 0.45, Math.cos(am));
            const nb = new THREE.Vector3(-Math.sin(am) * 0.3, -1, -Math.cos(am) * 0.3);
            b.add(tris([[bo0, bo1, to1, nh], [bo0, to1, to0, nh], [bi0, bo0, bo1, nb], [bi0, bo1, bi1, nb]]), ARDOISES[Math.floor(rnd() * ARDOISES.length)], { ...o, id: ID.toit[(kk + j) % 2] });
          }
        }
        const hb = hc * (1 - tm) + 0.06;
        b.add(G.cone(R(tm) + 0.05, hb, 12), ARDOISES[3], { p: [cx, Y(tm) + hb / 2 - 0.02, cz], id: ID.toit[0], ...T0 });
      }
      b.add(EPI_G, EPI, { p: [cx, Y(1) - 0.1, cz], id: ID.fer, ...T0 });
      // fenêtres : rez et étage, sur le dehors
      for (const [da, yc, ww] of [[0.45, 1.8, 0.45], [-0.4, 4.45, 0.45], [0.9, 4.45, 0.42]]) {
        const F = nouvelle(ID);
        fenetre(F, ID, 0, yc, ww, 0.75);
        poser(b, g, F, aOut + da, r - 0.005, cx, cz);
      }
    }
  }

  // --- pignons sur rue : comble, deux pans d'ardoises, faîtière, noues -------------------------------
  for (const { face: fs, x: xc, w, pente } of PIGNONS) {
    const bp = (pente * Math.PI) / 180;
    const YA = YS + w * Math.tan(bp);
    const zm = YF - YA; // le faîtage du pignon rejoint le toit du corps
    const zf = P / 2 + 0.35; // bout du pignon, en débord
    h.add(profZ([[xc - w, 0], [xc + w, 0], [xc, YA - YS]], P / 2 - zm + 0.2), ENDUIT, { p: [0, YS, fs * ((P / 2 + zm - 0.2) / 2)], id: ID.mur, ...T0 });
    for (const sx of [-1, 1]) {
      pan(h, ID, rnd, {
        O: [xc, YA, 0], s: [sx * Math.cos(bp), -Math.sin(bp), 0], n: [sx * Math.sin(bp), Math.cos(bp), 0],
        S: (w + 0.3) / Math.cos(bp), ux: [fs * (zm - 0.1), fs * zf], rives: [fs * zf], pas: 0.32, tuile: 0.9, loin: [0.8, 1.6],
        rangs: (s) => {
          const y = YA - s * Math.sin(bp);
          // le rang file sous le toit du corps (0,3 m) : pas de jour au bout des rangs, sous la noue
          const z0 = Math.min(Math.max(zm - 0.1, YF - y - 0.3), P / 2 - 0.1);
          return [[Math.min(fs * z0, fs * zf), Math.max(fs * z0, fs * zf)]];
        },
      });
      if (!leger) barre(h, FAITIERE, [xc + sx * w, YS + 0.1, fs * (P / 2)], [xc, YA + 0.03, fs * zm], 0.17, 0.17, { id: ID.toit[1] });
    }
    h.add(G.cyl(0.08, 0.08, zf - zm + 0.05, 6), FAITIERE, { p: [xc, YA + 0.07, fs * ((zf + zm) / 2)], r: [Math.PI / 2, 0, 0], id: ID.toit[1], ...T0 });
  }

  // --- toit du corps : deux pans retroussés, rives, faîtière en tronçons ----------------------------
  {
    const S = (P / 2 + DEB) / cA;
    const seg = leger ? 4 : 8;
    const tT = TC / 2 + 0.04;
    const rt = TOURELLE.r - 0.05;
    for (const fs of [1, -1]) {
      const [tx, tz] = TOURELLES.find(([, z]) => Math.sign(z) === fs);
      const rangs = (s) => {
        const y = YF - s * sA;
        const z = fs * s * cA;
        let iv = [[-XT, XT]];
        if (fs > 0) iv = moins(iv, [TOUR.x - tT, TOUR.x + tT]);
        for (const q of PIGNONS) {
          if (q.face !== fs) continue;
          const YA = YS + q.w * Math.tan((q.pente * Math.PI) / 180);
          if (y >= YA) continue;
          const wg = Math.min((YA - y) / Math.tan((q.pente * Math.PI) / 180), q.w + 0.3);
          iv = moins(iv, [q.x - wg + 0.06, q.x + wg - 0.06]);
        }
        const dz = z - tz;
        if (Math.abs(dz) < rt) {
          const dx = Math.sqrt(rt * rt - dz * dz);
          iv = moins(iv, tx > 0 ? [tx - dx, 99] : [-99, tx + dx]);
        }
        return iv;
      };
      const trous = PIGNONS.filter((q) => q.face === fs).map((q) => [q.x - q.w - 0.3, q.x + q.w + 0.3]);
      pan(h, ID, rnd, { O: [0, YF, 0], s: [0, -sA, fs * cA], n: [0, cA, fs * sA], S, ux: [-XT, XT], rives: [-XT, XT], rangs, seg, pas: 0.4, tuile: 1.6, loin: [1.2, 2.8], trous, sTrou: (P / 2 - 0.02) / cA });
    }
    const nf = leger ? 4 : 5;
    for (let i = 0; i < nf; i++) {
      const lf = (2 * XT + 0.1) / nf;
      h.add(G.cyl(0.12, 0.12, lf + 0.01, 6), FAITIERE, { p: [-XT - 0.05 + lf * (i + 0.5), YF + 0.07, 0], r: [0, 0, Math.PI / 2], id: ID.toit[1], ...T0 });
    }
  }
  b.addBuilt(courber(h.build()));
  g.addBuilt(courber(gh.build()));

  // --- cheminée de pierre sur le pan arrière : assises à joints croisés, couronnement, deux mitres -------
  {
    const C = CHEMINEE;
    const yb = YF + C.z + 0.75 - C.d / 2 - 0.35; // sous le toit, côté bas
    const n = leger ? 3 : 8;
    const ha = (C.h - yb) / n;
    for (let i = 0; i < n; i++) {
      const yc = yb + ha * (i + 0.5);
      const cuts = leger ? [-C.w / 2, C.w / 2] : [-C.w / 2, (i % 2 ? 0.12 : -0.12) + (rnd() - 0.5) * 0.08, C.w / 2];
      for (let j = 0; j < cuts.length - 1; j++) {
        const sail = leger ? 0 : rnd() * 0.04;
        boite(b, PIERRES[Math.floor(rnd() * PIERRES.length)], [C.x + (cuts[j] + cuts[j + 1]) / 2, yc, C.z], cuts[j + 1] - cuts[j] - 0.03 + sail, ha - 0.025, C.d + sail, { id: ID.cheminee[(i + j) % 2] });
      }
    }
    b.add(prisme(octo(C.w + 0.18, C.d + 0.18, 0.05), 0.14), PIERRES[3], { p: [C.x, C.h + 0.07, C.z], id: ID.cheminee[0], ...T0 });
    if (!leger) for (const dx of [-0.2, 0.2]) b.add(G.cyl(0.11, 0.13, 0.34, 7), '#b87a5a', { p: [C.x + dx, C.h + 0.31, C.z], id: ID.cheminee[1], ...T0 });
  }

  // --- galerie de l'étage, en équerre : plancher, rive, solives sur aisseliers, garde-corps ------------
  {
    const { ext, x0, x1, z0 } = GALERIE;
    const yB = YE + 0.1;
    const XG = L / 2 + ext;
    const ZG = P / 2 + ext;
    // planchers : façade (angle compris) et pignon ouest
    boite(b, PLANCHER, [(x1 - XG) / 2, yB - 0.03, P / 2 + ext / 2], x1 + XG, 0.07, ext, { id: ID.galerie });
    boite(b, PLANCHER, [-L / 2 - ext / 2, yB - 0.03, (z0 + P / 2) / 2], ext, 0.07, P / 2 - z0, { id: ID.galerie });
    boite(b, POUTRE_F, [(x1 - XG) / 2, yB - 0.09, ZG], x1 + XG + 0.1, 0.17, 0.1, { id: ID.bois });
    boite(b, POUTRE_F, [-XG, yB - 0.09, (z0 + ZG) / 2], 0.1, 0.17, ZG - z0, { id: ID.bois });
    // solives et aisseliers (sur le beffroi au droit de sa saillie)
    for (const x of [-6.2, -4.95, -3.3, -1.0, 1.0, 2.05, 3.95]) {
      if (x < x0) continue;
      const zw = Math.abs(x - TOUR.x) < T2 ? TOUR.z1 : P / 2;
      boite(b, POUTRE_F, [x, yB - 0.14, (zw + ZG) / 2], 0.14, 0.16, ZG - zw + 0.05, { id: ID.bois });
      if (!leger && ZG - zw > 0.6) barre(b, POUTRE, [x, yB - 0.9, zw + 0.04], [x, yB - 0.2, ZG - 0.22], 0.11, 0.11, { id: ID.bois });
    }
    for (const z of [-1.1, 0.4, 1.9, 3.65]) {
      boite(b, POUTRE_F, [-L / 2 - ext / 2, yB - 0.14, z], ext + 0.05, 0.16, 0.14, { id: ID.bois });
      if (!leger && z < P / 2) barre(b, POUTRE, [-L / 2 - 0.04, yB - 0.9, z], [-XG + 0.22, yB - 0.2, z], 0.11, 0.11, { id: ID.bois });
    }
    // garde-corps : poteaux chapeautés, main courante, lisse basse, balustres
    const coins = [[x1 - 0.05, P / 2 + 0.05], [x1 - 0.05, ZG - 0.05], [-XG + 0.05, ZG - 0.05], [-XG + 0.05, z0 + 0.05], [-L / 2 - 0.05, z0 + 0.05]];
    for (let k = 0; k < coins.length; k++) {
      const [x, z] = coins[k];
      boite(b, POUTRE_F, [x, yB + 0.5, z], 0.11, 1.0, 0.11, { id: ID.bois });
      if (!leger) boite(b, POUTRE_F, [x, yB + 1.03, z], 0.15, 0.06, 0.15, { id: ID.bois });
      if (k === coins.length - 1) continue;
      const [A0, B0] = [coins[k], coins[k + 1]];
      barre(b, POUTRE, [A0[0], yB + 0.94, A0[1]], [B0[0], yB + 0.94, B0[1]], 0.09, 0.07, { id: ID.galerie });
      if (leger) {
        barre(b, POUTRE, [A0[0], yB + 0.45, A0[1]], [B0[0], yB + 0.45, B0[1]], 0.06, 0.8, { id: ID.galerie });
        continue;
      }
      barre(b, POUTRE, [A0[0], yB + 0.1, A0[1]], [B0[0], yB + 0.1, B0[1]], 0.07, 0.06, { id: ID.galerie });
      const lg = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]);
      const nb = Math.max(1, Math.round(lg / 0.36) - 1);
      for (let i = 1; i <= nb; i++) {
        const t = i / (nb + 1);
        boite(b, POUTRE, [A0[0] + (B0[0] - A0[0]) * t, yB + 0.52, A0[1] + (B0[1] - A0[1]) * t], 0.05, 0.8, 0.05, { id: ID.galerie });
      }
    }
    lanterne(b, g, ID, -L / 2 - 0.7, yB - 0.18, 2.6, null);
  }

  // vitres : une pièce derrière le verre (shader des lieux)
  marquerVitres([g], [LUEUR]);

  // --- abords : tonneaux sous la galerie, caisse à l'arrière, bûcher et tonneau à l'ouest --------------
  if (!leger) {
    tonneau(b, -4.6, P / 2 + 0.55, 0.3);
    tonneau(b, -3.95, P / 2 + 0.5, 1.1);
    tonneau(b, -5.85, 1.05, 0.6);
    const idc = nextId();
    boite(b, CAISSE, [1.15, 0.3, -P / 2 - 0.5], 0.66, 0.6, 0.62, { id: idc, r: [0, 0.25, 0] });
    for (const y of [0.12, 0.48]) boite(b, POUTRE_F, [1.15, y, -P / 2 - 0.5], 0.7, 0.07, 0.66, { id: idc, r: [0, 0.25, 0] });
    // bûcher : bûches empilées le long du mur, bouts clairs
    const idb = nextId();
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) {
      const x = -5.68 - (i + j * 0.5) * 0.2 - 0.02;
      b.add(G.cyl(0.1, 0.1, 0.9, 6), j % 2 ? BUCHE_C : BUCHE, { p: [x, 0.1 + j * 0.18, -1.0 + (rnd() - 0.5) * 0.08], r: [Math.PI / 2, 0, rnd()], id: idb, ...T0 });
    }
  }
  if (leger) return { solid: b, glow: g, obstacles: lire(physique.obstacles, p) };

  // --- salle visitable : porte d'entrée percée dans le corps enduit (pièce 0), salle, vantail mobile ----
  percer(b, 0, SALLE, 'S');
  const vp = new Builder(ID.bois);
  vantail(vp, ID, XP, Y0, DW, DH, true);
  const bp = new Builder().addBuilt(vp.build(), { p: [0, 0, P / 2] });
  const G0 = gondPorte(SALLE);
  const interieur = salle(SALLE, { enduit: '#f3e6c8', bois: POUTRE, boisF: POUTRE_F, plancher: ['#a8754e', '#9c6a46', '#b07d55', '#a2704a'], seuil: PLANCHER }, mulberry32(7025));
  return {
    solid: b, glow: g, interieur, salle: SALLE,
    portes: [{ geo: vantailMobile(bp, [G0.x, 0, G0.z]), pivot: [G0.x, 0, G0.z], angle: G0.angle, ferme: obstaclesPorteFermee(SALLE, { r: 0.24 }) }],
    obstacles: lire(physique.obstacles, p), decks: lire(physique.decks, p),
  };
}

export default fiche('BAT-025', 'manoir-beffroi', 'Manoir au beffroi', part('manoir_beffroi', { v: 0 }), {
  variants: [
    { label: 'Détaillée', params: { v: 0 } },
    { label: 'Allégée (au loin)', params: { v: 1 } },
  ],
  // budget accordé par l'utilisateur le 29/11/2026 : 12 000 de près, 4 000 pour la version allégée ;
  // porté à 13 500 le 30/11/2026 (salle visitable, accord de l'utilisateur)
  budget: { triangles: 13500, lod: 4000 },
  tags: ['village'],
});

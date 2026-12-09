// Manoir au beffroi (BAT-025), d'après la planche quatre vues fournie le 29/11/2026 : manoir à colombages,
// enduit crème et pan de bois brun, soubassement de moellons, toits d'ardoises bleues. Corps de logis de
// 11 × 6 m à deux niveaux sous un toit à 45° retroussé (bouts du faîtage relevés), coupé en façade de deux
// pignons sur rue et à l'arrière d'un troisième. Beffroi carré au milieu de la façade, en saillie, sur quatre
// niveaux : chaînes d'angle de pierre au rez, cadran d'horloge au troisième, abat-sons au quatrième,
// pavillon d'ardoises percé d'une lucarne par face, clocheton ouvert à cloche, épi et girouette. Deux
// tourelles rondes en diagonale (pied de pierre à fruit, fût enduit, poivrière d'ardoises). Galerie d'étage
// en équerre (solives sur aisseliers, garde-corps à balustres, jardinières). Repère : pied à l'origine,
// façade vers +Z ; cotes dans physique.js.
//
// Réaliste coloré (docs/DA.md §1, décision du 05/12/2026) : chaque pierre, ardoise, planche a sa nuance ;
// matières photo (render/builder.js, MATIERES) déduites de la couleur ; mousse là où l'eau stagne (pied des
// murs, côté nord du toit). Qui vit là : l'horloger du beffroi (cadran, enseigne au sablier, atelier au rez :
// établi sous la fenêtre, mur d'horloges, comtoise, vitrine).
//
// Aides reprises de la maison au balcon BAT-023 (sans import ni changement de ce modèle) : boite, barre, pl,
// courbe, pierreP, courber, pan, vantail, lanterne, tonneau.
import * as THREE from 'three';
import { Builder, G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { mulberry32 } from '../../../core/random.js';
import { lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import { prisme, rect, octo, plaque, tronc, tris, cadre } from '../navire-coque/forme.js';
import { salle, percer, vantail as vantailMobile, marquerVitres } from '../../kit/interieur.js';
import { gondPorte, obstaclesPorteFermee } from '../../kit/salle.js';
import { lierre, mousseTouffes } from '../../kit/lierre.js';
import physique, { CORPS, YF, TOUR, zTour, TOURELLE, TOURELLES, PIGNONS, GALERIE, PERRON, CHEMINEE, SALLE, ATELIER } from './physique.js';

// --- palette : couleurs de matières, franches, aucun noir ----------------------------------------------
const ENDUIT = '#f2e3c1';
const POUTRE = '#8c5a37';
const POUTRE_F = '#764a2e';
const VOLIGE = '#7d5133';
const ARDOISES = ['#3f68a2', '#4973ae', '#5784be', '#426ca8', '#507cb6'];
const FAITIERE = '#3b6199';
const AUVENT = '#5585c2';
const PIERRES = ['#b3a891', '#c1b69f', '#a89d87', '#bbb099', '#c8bea8'];
const TAILLE = ['#cdbfa2', '#c4b598', '#d3c7ad', '#bfb092']; // pierre de taille : chaînes, appuis, encadrement
const MORTIER = '#bdb29b';
const FER = '#5f554e';
const ZINC = '#8d989d';
const OR = '#d4a24a';
const BRONZE = '#b0843f';
const CADRAN = '#2f5d96';
const PORTE = '#8a5634';
const PORTE_F = '#734628';
const PLANCHER = '#9a6845';
const VOLET = '#cf6a4b'; // corail : la couleur vive des façades
const LUEUR = '#ffd27e'; // verre lumineux : toutes les fenêtres sont éclairées
const LAMPE = '#ffcf86'; // verre des lampes de l'atelier (hors des vitres à pièce simulée)
const OMBRE = '#4d3e36'; // fond des abat-sons (plus clair que l'encre des yeux)
const EPI = '#b07a48';
const TONNEAU = '#a06b44';
const CAISSE = '#ab7b4e';
const BUCHE = '#8f6542';
const BUCHE_C = '#d9b98c';
const TERRE = '#6e5a43';
const TERRE_CUITE = '#c0704a';
const FEUILLES = ['#4f8a3c', '#5c9844', '#447c35', '#68a64c'];
const FLEURS = ['#e0525f', '#f08a3c', '#f4cf4a', '#d65a9a', '#e8475a'];
// atelier
const CHENE = '#a0703f';
const CHENE_F = '#7d5232';
const CERISIER = '#8a4a30';
const LAITON = '#c99a45';
const EMAIL = '#efe4c8';
const LIVRES = ['#a8473a', '#3f6a8c', '#5d7d45', '#b8863b', '#6e4a7a', '#8c3f3a'];
const TAPIS = ['#a5483a', '#c9873e', '#3f6a8c'];
const T0 = { tint: 0 };

const { L, P, Y0, YE, YS } = CORPS;
const A = (CORPS.PENTE * Math.PI) / 180;
const [cA, sA] = [Math.cos(A), Math.sin(A)];
const DEB = 0.45; // débord des égouts
const XT = L / 2 + 0.45; // bout du toit, au-delà des pignons
const COURBE = 0.5; // relèvement des bouts du faîtage (toit retroussé)
const cl = (v) => Math.min(1, Math.max(0, v));

// --- matières réalistes (05/12/2026) : chaque pièce dure reçoit sa matière photo (render/builder.js,
// MATIERES), déduite de la famille de sa couleur (les nuances héritent de leur couleur d'origine) ; le bois
// suit le fil de sa plus grande longueur (montants : bois ; poutres, planches couchées : boisH) ; la pierre
// prend de la mousse au pied des murs. Verre, fleurs, feuilles, terre cuite, tissu : sans matière.
const MAT_DE = new Map();
const famille = (mat, ...cols) => { for (const c of cols.flat()) MAT_DE.set(c, mat); };
famille('enduit', ENDUIT);
famille('bois', POUTRE, POUTRE_F, VOLIGE, PORTE, PORTE_F, PLANCHER, VOLET, AUVENT, TONNEAU, CAISSE, BUCHE, BUCHE_C, CHENE, CHENE_F, CERISIER);
famille('pierre', PIERRES, TAILLE, MORTIER);
famille('ardoise', ARDOISES, FAITIERE);
famille('fer', FER, ZINC, OR, BRONZE, CADRAN, EPI, LAITON);
// mousse au pied d'un mur (rejaillissement, humidité), sur h mètres, jusqu'à la part k
const mousseP = (h = 0.5, k = 0.55) => (x, y) => (y < h ? k * (1 - Math.max(0, y) / h) ** 1.4 : 0);
const _ax = new THREE.Vector3();
const _eu = new THREE.Euler();
class Bati extends Builder {
  add(geo, color, opts = {}) {
    if ('mat' in opts) return super.add(geo, color, opts);
    const mat = MAT_DE.get(color) || null;
    if (!mat) return super.add(geo, color, opts);
    let m = mat;
    if (mat === 'bois') {
      if (!geo.boundingBox) geo.computeBoundingBox();
      geo.boundingBox.getSize(_ax);
      const k = _ax.x >= _ax.y && _ax.x >= _ax.z ? 0 : _ax.y >= _ax.z ? 1 : 2;
      _ax.set(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0).applyEuler(_eu.set(...(opts.r || [0, 0, 0])));
      m = Math.abs(_ax.y) > 0.7 ? 'bois' : 'boisH';
    }
    return super.add(geo, color, { ...opts, mat: m, ...(mat === 'pierre' && !('mousse' in opts) ? { mousse: mousseP() } : {}) });
  }
}
// nuance d'une couleur (une pierre, une ardoise, une planche), tirée de rnd ; garde la matière de l'origine
const _c = new THREE.Color();
const _c2 = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };
function nuance(hex, rnd, dl = 0.045, ds = 0.04, dh = 0.01) {
  _c.set(hex).getHSL(_hsl);
  _c.setHSL((_hsl.h + (rnd() - 0.5) * 2 * dh + 1) % 1, cl(_hsl.s + (rnd() - 0.5) * 2 * ds), cl(_hsl.l + (rnd() - 0.5) * 2 * dl));
  const out = `#${_c.getHexString()}`;
  if (MAT_DE.has(hex) && !MAT_DE.has(out)) MAT_DE.set(out, MAT_DE.get(hex));
  return out;
}
// salissure : la couleur tire vers la terre au pied (rejaillissement), sur h mètres au-dessus de y0
const C_TERRE = new THREE.Color(TERRE);
const salir = (y0 = 0, h = 0.4, k = 0.22) => (t, x, y) => t.lerp(C_TERRE, k * cl(1 - (y - y0) / h));

// profil [[z, y]] extrudé le long de X (matrice cyclique : x ← y, y ← z, z ← x du prisme)
const CYC = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
const profX = (pr, len, ouvert = false) => prisme(pr, len, ouvert).clone().applyMatrix4(CYC);
// profil [[x, y]] extrudé le long de Z (épaisseur e)
const profZ = (pr, e) => prisme(pr, e).clone().rotateX(-Math.PI / 2);
// boîte w × h × d centrée en c
const boite = (bld, col, c, w, h, d, o = {}) => bld.add(prisme(rect(w, d), h), col, { p: c, ...T0, ...o });
// barre de section w × d (ou d'un profil donné) entre deux points
const UP = new THREE.Vector3(0, 1, 0);
function barre(bld, col, A0, B, w, d = w, o = {}, profil = null) {
  const dir = new THREE.Vector3(B[0] - A0[0], B[1] - A0[1], B[2] - A0[2]);
  const len = dir.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  bld.add(prisme(profil || rect(w, d), len), col, { p: [(A0[0] + B[0]) / 2, (A0[1] + B[1]) / 2, (A0[2] + B[2]) / 2], r: [e.x, e.y, e.z], ...T0, ...o });
}
// tube rond (dix pans) : descentes, tringles
const rond = (r, n = 10) => Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * Math.PI * 2), r * Math.sin((i / n) * Math.PI * 2)]);
const tube = (bld, col, A0, B, r, o = {}) => barre(bld, col, A0, B, 0, 0, o, rond(r));
// planche plaquée sur une face (repère de face : mur en z = z0, dehors vers +Z), dos ouvert ; en version
// allégée (LEGER, posé par le constructeur), section en chevron, lue comme un trait au loin
let LEGER = false;
let rD = Math.random; // aléa des nuances (posé par le constructeur)
const chevron = (w, d) => [[w / 2, 0], [0, d], [-w / 2, 0]];
function pl(f, col, x1, y1, x2, y2, w = 0.13, d = 0.07, z0 = 0) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const c = LEGER || !MAT_DE.has(col) || col === FER || col === OR ? col : nuance(col, rD, 0.035, 0.03, 0.008);
  f.add(prisme(LEGER ? chevron(w, d) : plaque(w, d), len, true), c, { p: [(x1 + x2) / 2, (y1 + y2) / 2, z0], r: [0, 0, Math.atan2(-(x2 - x1), y2 - y1)], ...T0 });
}
// décharge courbe (repère de face) : arc de Bézier de P0 à P2 tiré vers C, en n planches qui se chevauchent
function courbe(f, [x0, y0], [xc, yc], [x2, y2], n = 3) {
  const q = (t) => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * xc + t * t * x2, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * yc + t * t * y2];
  for (let i = 0; i < n; i++) {
    const [a, b] = [q(Math.max(0, i / n - 0.04)), q(Math.min(1, (i + 1) / n + 0.04))];
    pl(f, POUTRE, a[0], a[1], b[0], b[1], 0.12, 0.065);
  }
}
// pierre plaquée (repère de face) : bloc w × h en saillie d, dos ouvert contre le mur ; chanfreinée (c)
const pierreP = (w, d) => [[w / 2, 0], [w / 2, d], [-w / 2, d], [-w / 2, 0]];
const pierreC = (w, d, c) => [[w / 2, 0], [w / 2, d - c], [w / 2 - c, d], [-w / 2 + c, d], [-w / 2, d - c], [-w / 2, 0]];
// moellon bombé : face avant en dos d'âne, arêtes abattues (14 triangles)
const pierreB = (w, d, c) => [[w / 2, 0], [w / 2, d - c], [0, d], [-w / 2, d - c], [-w / 2, 0]];
const cm = (v) => Math.round(v * 200) / 200; // cotes au demi-centimètre (le cache des prismes sert)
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
// pompon : bipyramide hexagonale de rayon 1 (fleurs, feuillage, pommes, embouts), 12 triangles
const POMPON = (() => {
  const top = new THREE.Vector3(0, 0.85, 0);
  const bot = new THREE.Vector3(0, -0.85, 0);
  const ring = Array.from({ length: 6 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 3), i % 2 ? 0.12 : -0.12, Math.sin((i * Math.PI) / 3)));
  const Lst = [];
  for (let i = 0; i < 6; i++) {
    const [a, c] = [ring[i], ring[(i + 1) % 6]];
    const m = a.clone().add(c).normalize();
    Lst.push([a, c, top, m.clone().setY(0.6)], [c, a, bot, m.clone().setY(-0.6)]);
  }
  return tris(Lst);
})();

// --- toit retroussé : les bouts du faîtage se relèvent (de 0 à l'égout à COURBE au faîtage, en x²) -----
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
// dessus) ; chaque rang est coupé en ardoises de largeur tirée à ± 18 %, décalées d'un demi-pas d'un rang à
// l'autre, chacune de sa nuance, un peu gauchie ; quelques-unes ont glissé (décalées vers le bas, de biais).
// mousse : part des ardoises moussues, plus fréquentes vers l'égout (côté nord, à l'ombre). rangs(s) →
// intervalles couverts (coordonnée monde le long de l'axe de u) ; rives : planches de rive ; seg : voliges
// en tronçons (courbure) ; voliges : false sur un noyau ; trous : sous l'égout (s > sTrou), sans voliges.
function pan(dest, ID, rnd, { O, s, n, S, rangs, ux, rives = [], pas = 0.36, tuile = 1.1, e = 0.08, seg = 1, loin = [1.0, 2.0], voliges = true, trous = [], sTrou = S, mousse = 0 }) {
  const S3 = new THREE.Vector3(...s).normalize();
  const N3 = new THREE.Vector3(...n).normalize();
  const U3 = new THREE.Vector3().crossVectors(N3, S3);
  const ax = Math.abs(U3.x) > 0.5 ? 0 : Math.abs(U3.z) > 0.5 ? 2 : 1;
  const sg = Math.sign([U3.x, U3.y, U3.z][ax]); // u suit +axe ou −axe
  const o = O[ax];
  const uDe = ([a, c]) => [Math.min((a - o) * sg, (c - o) * sg), Math.max((a - o) * sg, (c - o) * sg)];
  const f = new Bati(ID.toit[0]);
  const [ua, ub] = uDe(ux);
  const lv = (ub - ua) / seg;
  const bande = (a, c, s0, s1) => f.add(prisme(rect(c - a + 0.004, s1 - s0), 0.1), VOLIGE, { p: [(a + c) / 2, -0.05, (s0 + s1) / 2], id: ID.bois, mat: 'boisH', ...T0 });
  if (voliges) for (let k = 0; k < seg; k++) {
    const [u0, u1] = [ua + lv * k, ua + lv * (k + 1)];
    if (!trous.length) { bande(u0, u1, 0, S); continue; }
    bande(u0, u1, 0, sTrou);
    let iv = [[u0, u1]];
    for (const t of trous) iv = moins(iv, uDe(t));
    for (const [a, c] of iv) if (c - a > 0.02) bande(a, c, sTrou, S);
  }
  // rives épaisses
  for (const r of rives) f.add(prisme(rect(0.12, S + 0.06), 0.3), ID.leger ? POUTRE_F : nuance(POUTRE_F, rnd, 0.03), { p: [(r - o) * sg, -0.07, S / 2], id: ID.bois, mat: 'boisH', ...T0 });
  const leger = ID.leger;
  if (leger) [pas, tuile] = loin; // version allégée : rangs et ardoises plus grands
  const nr = Math.ceil(S / pas);
  for (let i = 0; i < nr; i++) {
    const s0 = Math.max(0, i * pas - (leger ? 0.11 : pas * 0.3));
    const s1 = Math.min(S, (i + 1) * pas);
    if (s1 - s0 < 0.12) continue;
    // bornes des ardoises du rang, depuis le bout du pan
    const bornes = [];
    let u = ua - (i % 2) * tuile * 0.5 - (leger ? 0 : rnd() * tuile * 0.3);
    while (u < ub) {
      const lw = leger ? tuile : tuile * (0.82 + rnd() * 0.36);
      bornes.push([u, u + lw]);
      u += lw;
    }
    for (const iv of rangs((s0 + s1) / 2)) {
      const [a, c] = uDe(iv);
      for (const [u0, u1] of bornes) {
        if (u1 <= a || u0 >= c) continue;
        const g0 = Math.max(a, u0 + (leger ? 0 : 0.016));
        const g1 = Math.min(c, u1 - (leger ? 0 : 0.016));
        if (g1 - g0 < 0.1) continue;
        if (leger) {
          f.add(profX([[s1, 0], [s1, e], [s0, 0.022]], g1 - g0, true), ARDOISES[Math.floor(rnd() * ARDOISES.length)], { p: [(g0 + g1) / 2, 0, 0], id: ID.toit[i % 2], mat: 'ardoise', ...T0 });
          continue;
        }
        const ee = cm(e * (0.8 + rnd() * 0.4));
        const col = nuance(ARDOISES[Math.floor(rnd() * ARDOISES.length)], rnd, 0.05, 0.06, 0.012);
        const mo = mousse && rnd() < mousse * (0.25 + 0.75 * (s0 / S)) ? 0.35 + rnd() * 0.5 : 0;
        const glisse = rnd() < 0.035;
        f.add(profX([[s1, 0], [s1, ee], [s0, 0.022]], cm(g1 - g0), true), col, {
          p: [(g0 + g1) / 2, (rnd() - 0.5) * 0.012, glisse ? 0.04 : 0],
          r: [0, glisse ? (rnd() - 0.5) * 0.14 : 0, (rnd() - 0.5) * 0.035 * Math.min(1, 0.6 / (g1 - g0))],
          id: ID.toit[(i + bornes.length) % 2], mat: 'ardoise', mousse: mo, ...T0,
        });
      }
    }
  }
  const geo = f.build();
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(U3, N3, S3).setPosition(...O));
  dest.addBuilt(geo);
}
// faîtage en tuiles demi-rondes qui se recouvrent, le long de X de x0 à x1 (base en y, z) ; sur Z si rotY
const DEMI = (r) => Array.from({ length: 5 }, (_, i) => [r * Math.cos((i / 4) * Math.PI), r * 0.85 * Math.sin((i / 4) * Math.PI)]);
function faitage(dest, ID, rnd, x0, x1, y, z, r = 0.12, surZ = false) {
  const n = ID.leger ? 1 : Math.max(1, Math.round(Math.abs(x1 - x0) / 0.6));
  const l = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const c = x0 + l * (i + 0.5);
    const col = ID.leger ? FAITIERE : nuance(FAITIERE, rnd, 0.04, 0.05, 0.01);
    const geo = profX(ID.leger ? [[r, 0], [0, r * 0.85], [-r, 0]] : DEMI(r * (i % 2 ? 1 : 1.04)), Math.abs(l) + 0.05, true);
    dest.add(geo, col, { p: surZ ? [z, y, c] : [c, y, z], r: [0, surZ ? Math.PI / 2 : 0, ID.leger ? 0 : (rnd() - 0.5) * 0.03], id: ID.toit[1], mat: 'ardoise', ...T0 });
  }
}

// --- faces : une paire de constructeurs (bois et verre lumineux) dessinée dans le repère de face (x le
// long du mur, y vers le haut, dehors vers +Z), puis posée à la distance dist du centre (cx, cz), tournée
// de a autour de Y (a = 0 : façade +Z ; π/2 : est +X ; π : arrière −Z ; 3π/2 : ouest −X)
const nouvelle = (ID) => ({ f: new Bati(ID.bois), v: new Bati(ID.vitre) });
function poser(dest, dv, F, a, dist, cx = 0, cz = 0) {
  const o = { p: [cx + Math.sin(a) * dist, 0, cz + Math.cos(a) * dist], r: [0, a, 0] };
  if (F.f.parts.length) dest.addBuilt(F.f.build(), o);
  if (F.v.parts.length) dv.addBuilt(F.v.build(), o);
}

// --- baies (repère de face) -----------------------------------------------------------------------------
// fenêtre : verre lumineux (un plan contre le mur), encadrement de bois à tableau, appui de pierre en
// saillie, petits carreaux (meneau, deux traverses), coulure sous l'appui, volets corail à pentures ouverts
// contre le mur, auvent bleu incliné. Version allégée : verre, auvent et volets en plans.
function fenetre(F, ID, x, yc, w, h, { auvent = true, volets = false, coulure = true } = {}) {
  F.v.add(new THREE.PlaneGeometry(w - 0.04, h - 0.04), LUEUR, { p: [x, yc, 0.015], ...T0 });
  const vw = w / 2 - 0.02;
  const xv = w / 2 + 0.07 + vw / 2;
  if (ID.leger) {
    if (volets) for (const s of [-1, 1]) F.f.add(new THREE.PlaneGeometry(vw, h + 0.04), VOLET, { p: [x + s * xv, yc, 0.03], id: ID.volet, mat: 'bois', ...T0 });
    if (!auvent) pl(F.f, POUTRE_F, x - w / 2 - 0.08, yc + h / 2 + 0.04, x + w / 2 + 0.08, yc + h / 2 + 0.04, 0.1, 0.07);
  } else {
    F.f.add(cadre(w + 0.14, h + 0.14, 0.075, 0.055), nuance(POUTRE_F, rD, 0.03), { p: [x, yc, 0], id: ID.bois, mat: 'bois', ...T0 });
    boite(F.f, nuance(TAILLE[1], rD), [x, yc - h / 2 - 0.1, 0.07], w + 0.3, 0.07, 0.15, { id: ID.pierre[0], r: [0.08, 0, 0], mousse: 0.12 });
    pl(F.f, POUTRE_F, x, yc - h / 2 + 0.03, x, yc + h / 2 - 0.03, 0.04, 0.045);
    for (const t of h > 0.6 ? [-1 / 6, 1 / 6] : [0.08]) pl(F.f, POUTRE_F, x - w / 2 + 0.03, yc + h * t, x + w / 2 - 0.03, yc + h * t, 0.035, 0.04);
    if (coulure) {
      // coulure : l'eau de l'appui lave l'enduit (trapèze qui s'efface vers le bas)
      const [yt, yb] = [yc - h / 2 - 0.14, yc - h / 2 - 0.6];
      const [a, b] = [w * 0.3, w * 0.12];
      const V = (px, py) => new THREE.Vector3(px, py, 0.004);
      const n = new THREE.Vector3(0, 0, 1);
      F.f.add(tris([[V(x - a, yt), V(x + a, yt), V(x + b, yb), n], [V(x - a, yt), V(x + b, yb), V(x - b, yb), n]]), '#cdb995', {
        id: ID.mur, ...T0, colorFn: (t, px, py) => t.lerp(_c2.set('#ebdbb8'), cl((yt - py) / (yt - yb))),
      });
    }
    if (volets) for (const s of [-1, 1]) volet(F.f, ID, x + s * xv, yc, vw, h + 0.06, s);
  }
  if (!auvent) return;
  // planche bleue de 0,36 m inclinée à 30° sur l'horizontale, haut contre le mur
  const da = 0.36;
  const th = 1.05;
  const geo = ID.leger ? new THREE.PlaneGeometry(w + 0.26, da) : prisme(rect(w + 0.26, 0.05), da);
  F.f.add(geo, ID.leger ? AUVENT : nuance(AUVENT, rD, 0.03), { p: [x, yc + h / 2 + 0.13, (da / 2) * Math.sin(th) + 0.01], r: [-th, 0, 0], id: ID.auvent, mat: 'boisH', ...T0 });
}
// volet ouvert contre le mur (centre xc, côté s : le gond est du côté de la fenêtre) : deux planches,
// deux pentures
function volet(f, ID, xc, yc, vw, vh, s) {
  for (const k of [-1, 1]) boite(f, nuance(VOLET, rD, 0.04, 0.05, 0.01), [xc + (k * vw) / 4, yc, 0.035], cm(vw / 2 - 0.006), cm(vh), 0.032, { id: ID.volet });
  for (const y of [yc - vh * 0.36, yc + vh * 0.36]) pl(f, FER, xc - (s * vw) / 2 - s * 0.02, y, xc + s * vw * 0.25, y, 0.04, 0.012, 0.051);
}
// porte de planches (rectangulaire ou cintrée). Simple : vantail, couvre-joints, pentures, anneau. Riche
// (porte d'entrée) : cinq planches nuancées salies au pied, pentures à embout et clous, heurtoir, serrure.
function vantail(f, ID, x, y0, w, ht, cintre = false, riche = false) {
  const r = w / 2;
  const yc = y0 + ht - (cintre ? r : 0);
  const haut = (xx) => (cintre ? yc + Math.sqrt(Math.max(0, r * r - (xx - x) ** 2)) : yc);
  if (ID.leger || !riche) {
    const bord = cintre ? Array.from({ length: 9 }, (_, i) => [x + r * Math.cos((i / 8) * Math.PI), yc + r * Math.sin((i / 8) * Math.PI)]) : [[x + r, yc], [x - r, yc]];
    f.add(profZ([[x - r, y0], [x + r, y0], ...bord], 0.06), PORTE, { p: [0, 0, 0.03], id: ID.porte, mat: 'bois', ...T0 });
    if (ID.leger) return;
    for (const dx of [-w / 4, 0, w / 4]) pl(f, PORTE_F, x + dx, y0 + 0.04, x + dx, haut(x + dx) - 0.06, 0.035, 0.025, 0.06);
    for (const y of [y0 + 0.35, y0 + ht - (cintre ? r + 0.05 : 0.3)]) boite(f, FER, [x - 0.08, y, 0.075], w * 0.72, 0.07, 0.03, { id: ID.fer });
    f.add(G.torus(0.07, 0.016, 4, 10), FER, { p: [x + w * 0.28, y0 + 0.78, 0.09], id: ID.fer, mat: 'fer', ...T0 });
    return;
  }
  const n = 5;
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    const xa = x - r + i * pw + 0.004;
    const xb = xa + pw - 0.008;
    const xm = (xa + xb) / 2;
    const pts = [[xa, y0 + 0.004], [xb, y0 + 0.004], [xb, haut(xb) - 0.004], [xm, haut(xm) - 0.004], [xa, haut(xa) - 0.004]];
    f.add(profZ(pts, 0.06), nuance(PORTE, rD, 0.05, 0.05, 0.01), { p: [0, 0, 0.03], id: ID.porte, mat: 'bois', colorFn: salir(y0, 0.45, 0.25), ...T0 });
  }
  // pentures depuis le gond (ouest), embout en losange, trois clous chacune
  for (const y of [y0 + 0.34, y0 + ht - r - 0.1]) {
    pl(f, FER, x - r + 0.03, y, x + r * 0.55, y, 0.06, 0.016, 0.06);
    f.add(POMPON, FER, { p: [x + r * 0.6, y, 0.07], s: [0.05, 0.035, 0.012], r: [0, 0, Math.PI / 2], id: ID.fer, mat: 'fer', ...T0 });
    for (const dx of [-0.32, -0.08, 0.16]) boite(f, FER, [x + dx * w, y, 0.08], 0.022, 0.022, 0.012, { id: ID.fer });
  }
  // heurtoir : platine et anneau ; serrure et poignée
  f.add(profZ(octo(0.11, 0.13, 0.03), 0.014), FER, { p: [x, y0 + 1.22, 0.067], id: ID.fer, mat: 'fer', ...T0 });
  f.add(G.torus(0.06, 0.012, 5, 14), FER, { p: [x, y0 + 1.13, 0.085], r: [0.2, 0, 0], id: ID.fer, mat: 'fer', ...T0 });
  boite(f, FER, [x + r * 0.66, y0 + 1.0, 0.067], 0.07, 0.13, 0.012, { id: ID.fer });
  barre(f, FER, [x + r * 0.66, y0 + 1.06, 0.075], [x + r * 0.66, y0 + 0.92, 0.12], 0.025, 0.025, { id: ID.fer, mat: 'fer' });
}
// encadrement de porte en bois : deux poteaux et un linteau
function chambranle(f, x, y0, w, ht) {
  for (const sx of [-1, 1]) pl(f, POUTRE_F, x + sx * (w / 2 + 0.07), y0, x + sx * (w / 2 + 0.07), y0 + ht + 0.06, 0.13, 0.08);
  pl(f, POUTRE_F, x - w / 2 - 0.16, y0 + ht + 0.08, x + w / 2 + 0.16, y0 + ht + 0.08, 0.15, 0.09);
}
// encadrement de porte cintrée en pierre de taille (repère de face) : jambages harpés, claveaux, clé
function encadrementPierre(f, ID, x, y0, w, yc) {
  const r = w / 2;
  const nj = 5;
  const hj = (yc - y0) / nj;
  for (const sx of [-1, 1]) for (let j = 0; j < nj; j++) {
    const bw = j % 2 ? 0.2 : 0.3;
    f.add(prisme(octo(bw, 0.08, 0.018), cm(hj - 0.014)), nuance(TAILLE[j % 4], rD, 0.05), { p: [x + sx * (r + bw / 2), y0 + hj * (j + 0.5), 0.04], id: ID.pierre[j % 2], ...T0 });
  }
  const nv = 9;
  for (let i = 0; i < nv; i++) {
    const [a0, a1] = [(i / nv) * Math.PI + 0.008, ((i + 1) / nv) * Math.PI - 0.008];
    const cle = i === (nv - 1) / 2;
    const ro = r + (cle ? 0.3 : 0.24);
    const q = [[r * Math.cos(a0), r * Math.sin(a0)], [ro * Math.cos(a0), ro * Math.sin(a0)], [ro * Math.cos(a1), ro * Math.sin(a1)], [r * Math.cos(a1), r * Math.sin(a1)]];
    // ordre trigonométrique pour un profil convexe
    const pr = q.map(([u, v]) => [x + u, yc + v]).reverse();
    f.add(profZ(pr, cle ? 0.11 : 0.08), nuance(TAILLE[i % 4], rD, 0.05), { p: [0, 0, cle ? 0.055 : 0.04], id: ID.pierre[i % 2], ...T0 });
  }
}

// --- lanterne : verre lumineux sous un chapeau en tronc de pyramide ; potence murale (dir) ou pendue ----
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
  b.add(tronc(0.3, 0.03, 0.13), FER, { p: [cx, yl + 0.135, cz], id: ID.fer, ...T0 });
  boite(b, FER, [cx, yl + 0.125, cz], 0.2, 0.035, 0.2, { id: ID.fer });
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) boite(b, FER, [cx + sx * 0.075, yl, cz + sz * 0.075], 0.018, 0.21, 0.018, { id: ID.fer });
  g.add(prisme(rect(0.15, 0.15), 0.21), LUEUR, { p: [cx, yl, cz], ...T0 });
  boite(b, FER, [cx, yl - 0.12, cz], 0.18, 0.04, 0.18, { id: ID.fer });
}

// --- tonneau cerclé (profil tourné, douelles) ------------------------------------------------------------
const FUT = G.lathe([[0.001, 0], [0.25, 0], [0.305, 0.3], [0.25, 0.62], [0.001, 0.62]], 12);
const CERCLES = [G.lathe([[0.286, 0.08], [0.29, 0.15]], 12), G.lathe([[0.29, 0.47], [0.286, 0.54]], 12)];
function tonneau(b, x, z, rot = 0) {
  const id = nextId();
  b.add(FUT, nuance(TONNEAU, rD), { p: [x, 0, z], r: [0, rot, 0], id, mat: 'bois', colorFn: salir(0, 0.25), ...T0 });
  for (const c of CERCLES) b.add(c, FER, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
}
const EPI_G = G.lathe([[0.1, 0], [0.065, 0.22], [0.12, 0.34], [0.07, 0.46], [0.001, 0.95]], 10);
// cloche de bronze (profil tourné), bouche en bas
const CLOCHE = G.lathe([[0.001, 0.57], [0.08, 0.56], [0.15, 0.5], [0.17, 0.38], [0.2, 0.18], [0.27, 0.05], [0.29, 0]], 14);
const CLOCHE_L = G.lathe([[0.001, 0.57], [0.16, 0.48], [0.2, 0.18], [0.29, 0]], 8);

// --- bouquets : feuillage et fleurs en pompons (jardinières, pots) --------------------------------------
function bouquet(b, x, y, z, lx, lz, nf, nfl, rnd) {
  for (let i = 0; i < nf; i++) {
    const s = 0.06 + rnd() * 0.04;
    b.add(POMPON, nuance(FEUILLES[Math.floor(rnd() * FEUILLES.length)], rnd, 0.05), { p: [x + (rnd() - 0.5) * lx, y + s * 0.4, z + (rnd() - 0.5) * lz], s: [s, s * 0.7, s], r: [rnd(), rnd() * 6, rnd()], ...T0 });
  }
  for (let i = 0; i < nfl; i++) {
    const s = 0.03 + rnd() * 0.015;
    b.add(POMPON, nuance(FLEURS[Math.floor(rnd() * FLEURS.length)], rnd, 0.04, 0.03), { p: [x + (rnd() - 0.5) * lx, y + 0.07 + rnd() * 0.07, z + (rnd() - 0.5) * lz], s: [s, s * 0.8, s], r: [rnd(), rnd() * 6, 0], ...T0 });
  }
}
// jardinière de bois (centre x, bas y, milieu z dans le repère de la pièce, le long de X)
function jardiniere(b, x, y, z, lg, rnd) {
  boite(b, nuance(CHENE_F, rnd, 0.04), [x, y + 0.09, z], lg, 0.18, 0.2);
  boite(b, TERRE, [x, y + 0.17, z], lg - 0.04, 0.02, 0.16);
  bouquet(b, x, y + 0.17, z, lg - 0.1, 0.12, Math.round(lg * 6), Math.round(lg * 8), rnd);
  // tiges retombantes devant
  for (const dx of [-0.25, 0.2]) b.add(POMPON, FEUILLES[2], { p: [x + dx * lg, y + 0.06, z + 0.12], s: [0.05, 0.09, 0.03], ...T0 });
}

// --- repères des faces personnalisées (gameplay/faces.js) : le jeu repère une face par le rang d'un
// triangle du maillage plein ; des poses de la ville en visent dans l'enduit (triangles 0, 1 et 6 du corps ;
// 2646, 2670 et 3528 : fût d'une tourelle). Les pièces sont rangées pour qu'ils y restent : le corps en tête,
// puis les autres pièces jusqu'au repère, où une pièce d'enduit le couvre.
const REPERES = [2646, 2670, 3528];
function ancrer(bld, couleur, reperes = REPERES) {
  const c = new THREE.Color(couleur);
  const nt = (g) => g.attributes.position.count / 3;
  const est = (g) => {
    const C = g.attributes.color;
    return C && Math.abs(C.getX(0) - c.r) + Math.abs(C.getY(0) - c.g) + Math.abs(C.getZ(0) - c.b) < 0.01;
  };
  const [tete, ...reste] = bld.parts;
  let E = reste.filter(est).sort((a, b) => nt(a) - nt(b));
  let O = reste.filter((g) => !est(g)).sort((a, b) => nt(b) - nt(a));
  const out = [tete];
  let k = nt(tete);
  let deb = -1;
  for (const t of reperes) {
    if (deb >= 0 && t >= deb && t < k) continue; // déjà dans la dernière pièce d'enduit
    if (t < k) continue;
    // remplir jusqu'au repère avec les plus grandes pièces qui tiennent
    for (let i = 0; i < O.length && k < t;) {
      if (nt(O[i]) <= t - k) {
        k += nt(O[i]);
        out.push(...O.splice(i, 1));
      } else i++;
    }
    const e = E.find((g) => nt(g) > t - k);
    if (!e) break;
    E = E.filter((g) => g !== e);
    deb = k;
    out.push(e);
    k += nt(e);
  }
  bld.parts = [...out, ...O, ...E];
}

export function manoirBeffroi(p) {
  const leger = p.v === 1; // version allégée, pour la vue lointaine
  LEGER = leger;
  const rnd = mulberry32(2025);
  rD = mulberry32(5025);
  const rA = mulberry32(311); // ardoises
  const rP = mulberry32(412); // pierres
  const rV = mulberry32(513); // fleurs, objets
  const b = new Bati();
  const h = new Bati(); // tout ce qui suit la courbure du toit du corps
  const g = new Bati(); // verre lumineux
  const gh = new Bati(); // verre lumineux qui suit la courbure
  const ID = {
    mur: b.defaultId, bois: nextId(), toit: [nextId(), nextId()], pierre: [nextId(), nextId()], mortier: nextId(),
    fer: nextId(), vitre: nextId(), auvent: nextId(), porte: nextId(), cheminee: [nextId(), nextId()], galerie: nextId(),
    volet: nextId(), leger,
  };

  // maçonnerie (repère de face) : assises de moellons de 25 à 60 cm à joints croisés, chanfreinés, en saillie
  // sur un fond de mortier en retrait (joints creux) ; mousse au pied (m : plus au nord)
  const maconnerie = (f, x0, x1, y0, y1, m = 0.5) => {
    f.add(prisme(rect(x1 - x0, 0.02), y1 - y0), MORTIER, { p: [(x0 + x1) / 2, (y0 + y1) / 2, 0.01], id: ID.mortier, mousse: mousseP(0.4, m * 0.8), ...T0 });
    const nc = leger ? 1 : Math.max(1, Math.round((y1 - y0) / 0.27));
    const hh = (y1 - y0) / nc;
    let i = 0;
    for (let j = 0; j < nc; j++) {
      let a = x0;
      while (a < x1 - 0.05) {
        let lg = leger ? x1 - a : (0.26 + rP() * 0.34) * (j % 2 && a === x0 ? 0.6 : 1);
        if (x1 - a - lg < 0.18) lg = x1 - a;
        const yc = y0 + hh * (j + 0.5);
        if (leger) {
          f.add(prisme(pierreP(lg - 0.04, 0.06), hh - 0.04, true), PIERRES[Math.floor(rP() * PIERRES.length)], { p: [a + lg / 2, yc, 0], id: ID.pierre[i++ % 2], mousse: 0, ...T0 });
        } else {
          const d = cm(0.045 + rP() * 0.05);
          const hs = cm(hh - 0.03 + (rP() - 0.5) * 0.03);
          f.add(prisme(pierreB(cm(lg - 0.03), d, Math.min(0.03, d * 0.5)), hs, true), nuance(PIERRES[Math.floor(rP() * PIERRES.length)], rP, 0.06, 0.04, 0.02), {
            p: [a + lg / 2, yc + (rP() - 0.5) * 0.012, 0], id: ID.pierre[i++ % 2], colorFn: salir(0, 0.35, 0.18), mousse: mousseP(0.45, m), ...T0,
          });
        }
        a += lg;
      }
    }
  };
  const socle = (f, segs, m) => { for (const [x0, x1] of segs) maconnerie(f, x0, x1, 0, Y0, m); };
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
    fenetre(F, ID, xc, YS + 0.62, 0.5, 0.55, { auvent: false, coulure: false });
    pl(F.f, POUTRE, xc, YS + 0.97, xc, YA - 0.12, 0.12, 0.07);
    if (leger) return;
    for (const sx of [-1, 1]) courbe(F.f, [xc + sx * (w - 0.24), YS + 0.12], [xc + sx * w * 0.5, YS + 0.38], [xc + sx * 0.37, YS + 0.95]);
  };
  // chaîne d'angle harpée (pierre de taille, alternativement longue sur une face et sur l'autre), de 0 à y1,
  // à l'angle (x, z) dont les faces regardent sx (X) et sz (Z)
  const chaineAngle = (x, z, sx, sz, y1) => {
    const nc = Math.round(y1 / 0.3);
    const hc = y1 / nc;
    for (let j = 0; j < nc; j++) {
      const long = cm(0.46 + (rP() - 0.5) * 0.08);
      const court = cm(0.3 + (rP() - 0.5) * 0.06);
      const [lx, lz] = j % 2 ? [court, long] : [long, court];
      b.add(prisme(octo(lx, lz, 0.022), cm(hc - 0.022)), nuance(TAILLE[Math.floor(rP() * TAILLE.length)], rP, 0.05, 0.04, 0.015), {
        p: [x + sx * (0.03 - lx / 2), hc * (j + 0.5), z + sz * (0.03 - lz / 2)], id: ID.pierre[j % 2], colorFn: salir(0, 0.35, 0.15), ...T0,
      });
    }
  };

  // --- volumes enduits : corps (pièce 0 : percée pour la porte, repères des faces), comble, beffroi -----
  boite(b, ENDUIT, [0, (0.3 + YS) / 2, 0], L, YS - 0.3, P, { id: ID.mur });
  const nCo = leger ? 3 : 6;
  for (let i = 0; i < nCo; i++) {
    const lc = (L - 0.02) / nCo;
    h.add(profX([[-P / 2, 0], [P / 2, 0], [0, YF - YS]], lc + 0.004), ENDUIT, { p: [-L / 2 + 0.01 + lc * (i + 0.5), YS, 0], id: ID.mur, ...T0 });
  }
  const { c: TC, YT, Y3 } = TOUR;
  const T2 = TC / 2;
  boite(b, ENDUIT, [TOUR.x, (0.3 + YT) / 2, zTour], TC, YT - 0.3, TOUR.z1 - TOUR.z0, { id: ID.mur });

  // --- poteaux et dés des angles visibles (les deux autres sont dans les tourelles) ; beffroi : poteaux
  // de bois à l'étage et au-dessus, chaînes d'angle de pierre au rez sur la façade --------------------------
  for (const [sx, sz] of [[-1, 1], [1, -1]]) {
    b.add(prisme(leger ? rect(0.24, 0.24) : octo(0.24, 0.24, 0.06), YS - Y0), POUTRE_F, { p: [(sx * L) / 2, (Y0 + YS) / 2, (sz * P) / 2], id: ID.bois, ...T0 });
    b.add(prisme(leger ? rect(0.44, 0.44) : octo(0.44, 0.44, 0.04), Y0 + 0.04), leger ? PIERRES[2] : nuance(TAILLE[3], rP), { p: [(sx * L) / 2, Y0 / 2 + 0.02, (sz * P) / 2], id: ID.pierre[1], ...T0 });
  }
  for (const sx of [-1, 1]) for (const z of [TOUR.z0, TOUR.z1]) {
    const y0 = z === TOUR.z1 ? (leger ? Y0 : YE - 0.12) : YS;
    b.add(prisme(leger ? rect(0.22, 0.22) : octo(0.22, 0.22, 0.05), YT - y0), POUTRE_F, { p: [TOUR.x + sx * T2, (y0 + YT) / 2, z], id: ID.bois, ...T0 });
  }
  if (!leger) for (const sx of [-1, 1]) chaineAngle(TOUR.x + sx * T2, TOUR.z1, sx, 1, YE - 0.05);

  // --- façade (+Z) : section gauche (fenêtres, porte de la galerie), section droite (porte d'entrée) -----
  const { x: XP, marches: NM, giron: GM, larg: LM } = PERRON;
  const DW = 1.0;
  const DH = 2.0;
  const pgs = (face) => PIGNONS.filter((q) => q.face === face);
  {
    const F = nouvelle(ID);
    const f = F.f;
    socle(f, [[-L / 2 + 0.12, -T2], [T2, XP - DW / 2 - 0.12], [XP + DW / 2 + 0.12, L / 2 - TOURELLE.r]], 0.4);
    const ec = leger ? 0.1 : 0.28; // l'encadrement de pierre de la porte
    traverses(f, [[-L / 2 + 0.12, -T2], [T2, XP - DW / 2 - ec], [XP + DW / 2 + ec, L / 2 - TOURELLE.r]], [-L / 2, -T2]);
    traverses(f, [], [T2, L / 2 - TOURELLE.r + 0.05]);
    poteaux(f, [-3.65], Y0 + 0.14, YE - 0.1);
    poteaux(f, [-3.65], YE + 0.1, YS - 0.15);
    poteaux(f, [XP - DW / 2 - 0.2, XP + DW / 2 + 0.2], YE + 0.1, YS - 0.15);
    if (leger) echarpe(f, -3.72, Y0 + 0.16, -4.1, YE - 0.12);
    echarpe(f, -3.58, YE + 0.12, -3.2, YS - 0.15);
    echarpe(f, -5.42, YE + 0.12, -5.05, YS - 0.15);
    echarpe(f, T2 + 0.08, YE + 0.12, 2.25, YS - 0.4);
    fenetre(F, ID, -4.6, 1.8, 0.7, 0.9, { volets: true });
    fenetre(F, ID, -2.7, 1.8, 0.7, 0.9, { volets: true });
    fenetre(F, ID, -2.7, 4.45, 0.65, 0.85);
    fenetre(F, ID, XP, 4.45, 0.7, 0.85);
    // porte de la galerie
    vantail(f, ID, -4.45, YE + 0.1, 0.8, 1.8);
    chambranle(f, -4.45, YE + 0.1, 0.8, 1.8);
    // porte d'entrée cintrée : de près, le vantail mobile (plus bas) dans un encadrement de pierre ; au
    // loin, un vantail fixe dans un chambranle de bois
    if (leger) {
      vantail(f, ID, XP, Y0, DW, DH, true);
      chambranle(f, XP, Y0, DW, DH);
    } else encadrementPierre(f, ID, XP, Y0, DW, Y0 + DH - DW / 2);
    for (const q of pgs(1)) pignonBois(F, q.x, q.w, q.pente);
    poser(h, gh, F, 0, P / 2);
  }
  // auvent de la porte : planche bleue sur deux consoles ; lanterne murale
  {
    const da = 0.7;
    const th = 1.15;
    b.add(prisme(rect(DW + 0.75, 0.06), da), leger ? AUVENT : nuance(AUVENT, rD, 0.03), { p: [XP, Y0 + DH + 0.3, P / 2 + (da / 2) * Math.sin(th) + 0.02], r: [-th, 0, 0], id: ID.auvent, mat: 'boisH', ...T0 });
    if (!leger) for (const sx of [-1, 1]) barre(b, POUTRE_F, [XP + sx * (DW / 2 + 0.3), Y0 + DH - 0.12, P / 2 + 0.03], [XP + sx * (DW / 2 + 0.3), Y0 + DH + 0.22, P / 2 + 0.55], 0.07, 0.07, { id: ID.bois });
  }
  lanterne(b, g, ID, 1.98, 2.45, P / 2 + 0.06, [0, 1]);

  // perron : quatre marches entre deux murets de pierre (blocs entiers : les planchers du perron restent
  // justes) ; chaperon des murets
  for (let k = 0; k < NM; k++) {
    const top = (Y0 / NM) * (k + 1);
    const d = GM * (NM - k) + 0.02;
    b.add(prisme(leger ? rect(LM - k * 0.08, d) : octo(LM - k * 0.08, d, 0.04), top), leger ? PIERRES[(k + 2) % 5] : nuance(TAILLE[(k + 1) % 4], rP, 0.04), { p: [XP, top / 2, P / 2 + d / 2 - 0.02], id: ID.pierre[k % 2], mousse: leger ? 0 : mousseP(0.12, 0.25), ...T0 });
  }
  for (const sx of [-1, 1]) {
    const xm = XP + sx * (LM / 2 + 0.12);
    boite(b, leger ? PIERRES[1] : nuance(PIERRES[1], rP), [xm, 0.4, P / 2 + 0.42], 0.24, 0.8, 0.84, { id: ID.pierre[0] });
    boite(b, leger ? PIERRES[3] : nuance(PIERRES[3], rP), [xm, 0.22, P / 2 + 1.1], 0.24, 0.44, 0.52, { id: ID.pierre[1] });
    if (!leger) {
      boite(b, nuance(TAILLE[2], rP), [xm, 0.82, P / 2 + 0.42], 0.3, 0.05, 0.9, { id: ID.pierre[1], mousse: 0.2 });
      boite(b, nuance(TAILLE[0], rP), [xm, 0.46, P / 2 + 1.1], 0.3, 0.05, 0.58, { id: ID.pierre[0], mousse: 0.3 });
    }
  }

  // --- arrière (−Z) : porte de service, fenêtres, pignon sur rue ------------------------------------------
  {
    const F = nouvelle(ID);
    const f = F.f;
    const xd = 0.6; // porte, dans le repère de la face (monde x = −0,6)
    const xr = L / 2 - TOURELLE.r;
    socle(f, [[-L / 2 + 0.12, xd - 0.57], [xd + 0.57, xr]], 0.75);
    traverses(f, [[-L / 2 + 0.12, xd - 0.55], [xd + 0.55, xr]], [-L / 2, xr + 0.05]);
    poteaux(f, [-3.3, -1.25, 1.55, 3.3], Y0 + 0.14, YE - 0.1);
    poteaux(f, [-3.3, -0.9, 1.6, 3.3], YE + 0.1, YS - 0.15);
    if (leger) echarpe(f, -3.23, Y0 + 0.16, -2.75, YE - 0.12);
    echarpe(f, -0.83, YE + 0.12, -0.25, YS - 0.15);
    echarpe(f, 3.23, YE + 0.12, 2.95, YS - 0.15);
    echarpe(f, -5.42, Y0 + 0.16, -5.0, YE - 0.12);
    for (const x of [-4.3, -2.25, 2.45]) fenetre(F, ID, x, 1.8, 0.65, 0.85, { volets: true });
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
    b.add(prisme(leger ? rect(1.2 - k * 0.1, d) : octo(1.2 - k * 0.1, d, 0.04), top), leger ? PIERRES[(k + 1) % 5] : nuance(PIERRES[(k + 1) % 5], rP), { p: [-0.6, top / 2, -P / 2 - d / 2 + 0.02], id: ID.pierre[k % 2], ...T0 });
  }

  // --- pignons est (+X) et ouest (−X) : fenêtres, pan de bois, fenêtre de comble, poinçon, décharge ----
  // repère de face : x = −z (est), z (ouest) ; la tourelle d'angle couvre x < −1,65 sur les deux faces
  for (const k of [1, 3]) {
    const F = nouvelle(ID);
    const f = F.f;
    const xl = -P / 2 + TOURELLE.r;
    socle(f, [[xl, P / 2 - 0.12]], 0.5);
    traverses(f, [[xl, P / 2 - 0.12]], [xl - 0.05, P / 2 + 0.12]);
    if (k === 1) {
      poteaux(f, [0.85], Y0 + 0.14, YE - 0.1);
      poteaux(f, [0.85], YE + 0.1, YS - 0.15);
      echarpe(f, 0.92, Y0 + 0.16, 1.4, YE - 0.12);
      echarpe(f, 0.78, YE + 0.12, 0.3, YS - 0.15);
      for (const x of [-0.4, 2.0]) fenetre(F, ID, x, 1.8, 0.65, 0.85, { volets: true });
      for (const x of [-0.4, 2.0]) fenetre(F, ID, x, 4.45, 0.62, 0.8);
      if (!leger) for (const x of [-0.4, 2.0]) jardiniere(f, x, 3.88, 0.15, 0.72, rV);
    } else {
      poteaux(f, [-1.0, 1.05], Y0 + 0.14, YE - 0.1);
      poteaux(f, [-0.4, 0.8], YE + 0.1, YS - 0.15);
      for (const x of [0, 2.1]) fenetre(F, ID, x, 1.8, 0.65, 0.85, { volets: true });
      fenetre(F, ID, 1.9, 4.45, 0.62, 0.8);
      fenetre(F, ID, -1.1, 4.45, 0.5, 0.8);
      vantail(f, ID, 0.2, YE + 0.1, 0.8, 1.8);
    }
    // pignon
    fenetre(F, ID, 0, YS + 1.0, 0.55, 0.62, { coulure: false });
    pl(f, POUTRE, 0, YS + 1.38, 0, YF - 0.1, 0.13, 0.07);
    courbe(f, [2.45, YS + 0.12], [1.5, YS + 0.85], [0.55, YS + 2.0]);
    if (!leger) courbe(f, [-1.15, YS + 0.6], [-0.75, YS + 1.1], [-0.5, YS + 1.9], 2);
    poser(h, gh, F, (k * Math.PI) / 2, L / 2);
  }
  // abouts de pannes sous les rives des pignons
  if (!leger) for (const sx of [-1, 1]) for (const [z, y] of [[0, YF - 0.3], [-sx * 1.3, YF - 1.85]]) {
    boite(h, nuance(POUTRE_F, rD), [sx * (L / 2 + 0.2), y, z], 0.4, 0.16, 0.16, { id: ID.bois });
  }
  // enseigne de l'horloger (pignon est) : potence de fer à volute, panneau bleu cerclé d'or, sablier en
  // relief sur les deux faces, pendu à deux chaînettes
  {
    const z = -1.0;
    const xe = L / 2 + 0.51;
    barre(b, FER, [L / 2, 3.55, z], [L / 2 + 0.9, 3.55, z], 0.05, 0.05, { id: ID.fer });
    if (!leger) {
      barre(b, FER, [L / 2, 3.15, z], [L / 2 + 0.45, 3.53, z], 0.04, 0.04, { id: ID.fer });
      // volute : quart de cercle sous la potence
      for (let i = 0; i < 5; i++) {
        const [a0, a1] = [(i / 5) * Math.PI * 0.9, ((i + 1) / 5) * Math.PI * 0.9];
        const pt = (a) => [L / 2 + 0.62 - 0.16 * Math.cos(a), 3.4 + 0.12 * Math.sin(a) - 0.02 * a, z];
        barre(b, FER, pt(a0), pt(a1), 0.025, 0.025, { id: ID.fer });
      }
      b.add(POMPON, FER, { p: [L / 2 + 0.92, 3.55, z], s: 0.04, id: ID.fer, mat: 'fer', ...T0 });
      for (const dx of [0.3, 0.72]) barre(b, FER, [L / 2 + dx, 3.53, z], [L / 2 + dx, 3.33, z], 0.02, 0.02, { id: ID.fer });
      boite(b, nuance(CHENE_F, rD), [xe, 3.05, z], 0.64, 0.52, 0.06, { id: ID.porte });
      boite(b, CADRAN, [xe, 3.05, z], 0.54, 0.42, 0.075, { id: ID.auvent });
      // sablier : deux ampoules en trapèzes d'or, montants et plateaux de bois
      for (const sz of [-1, 1]) {
        const zz = z + sz * 0.042;
        for (const sy of [-1, 1]) {
          const tr = [[-0.1, 0], [0.1, 0], [0.018, sy * 0.13], [-0.018, sy * 0.13]];
          b.add(profZ(sy > 0 ? tr : tr.reverse(), 0.012), OR, { p: [xe, 3.05 - sy * 0.135, zz], id: ID.fer, mat: 'fer', ...T0 });
        }
        for (const dy of [-0.15, 0.15]) boite(b, CHENE, [xe, 3.05 + dy, zz], 0.26, 0.03, 0.014, { id: ID.porte });
      }
    } else boite(b, CADRAN, [xe, 3.05, z], 0.62, 0.48, 0.06, { id: ID.auvent });
  }

  // --- beffroi : quatre faces (pan de bois, fenêtres, cadran, abat-sons) -----------------------------------
  // repère de face : x = monde x (façade), −(z − zTour) (est), −x (arrière), z − zTour (ouest)
  for (let k = 0; k < 4; k++) {
    const F = nouvelle(ID);
    const f = F.f;
    const bas = [Y3, YT - 0.08];
    if (k === 0) {
      socle(f, [[-T2 + (leger ? 0.1 : 0.45), T2 - (leger ? 0.1 : 0.45)]], 0.4);
      pl(f, POUTRE, -T2 + (leger ? 0 : 0.5), Y0 + 0.07, T2 - (leger ? 0 : 0.5), Y0 + 0.07, 0.14, 0.07);
      pl(f, POUTRE_F, -T2, YE, T2, YE, 0.2, 0.1);
      pl(f, POUTRE_F, -T2, YS - 0.06, T2, YS - 0.06, 0.18, 0.1);
      fenetre(F, ID, 0, 1.8, 0.7, 0.9, { volets: true });
      fenetre(F, ID, 0, 4.45, 0.7, 0.85);
      cadran(F, 0, 6.85, 0.52);
      for (const [y0, y1] of leger ? [[Y0, YE], [YE, YS], [YS, Y3]] : [[YE, YS], [YS, Y3]]) for (const sx of [-1, 1]) echarpe(f, sx * (T2 - 0.08), y0 + 0.16, sx * 0.95, y1 - 0.14);
    } else {
      if (k !== 2) {
        const xf = -0.95; // vers l'avant : la fenêtre du 3e niveau passe au-dessus du toit
        fenetre(F, ID, k === 1 ? xf : -xf, 6.85, 0.55, 0.8, { coulure: false });
        pl(f, POUTRE_F, -T2, YS - 0.06, T2, YS - 0.06, 0.18, 0.1);
      }
      // pied de la saillie (est, ouest) : socle de moellons
      if (k !== 2 && !leger) socle(f, [k === 1 ? [-T2 + 0.32, -1.25] : [1.25, T2 - 0.32]], 0.4);
    }
    for (const y of bas) pl(f, POUTRE_F, -T2, y, T2, y, 0.18, 0.1);
    // 4e niveau : deux fenêtres éclairées en façade, abat-sons sur les trois autres faces
    if (k === 0) for (const sx of [-1, 1]) fenetre(F, ID, sx * 0.55, 9.1, 0.42, 0.72, { coulure: false });
    else abatSon(F, 0, 9.1, 0.7, 0.95);
    if (!leger) for (const sx of [-1, 1]) echarpe(f, sx * (T2 - 0.08), Y3 + 0.14, sx * (k === 0 ? 0.95 : 0.75), YT - 0.24);
    poser(b, g, F, (k * Math.PI) / 2, k % 2 ? T2 : (TOUR.z1 - TOUR.z0) / 2, TOUR.x, zTour);
  }
  // cadran d'horloge (repère de face) : couronne de pierre, émail bleu, index d'or (plus longs aux quarts),
  // aiguilles d'or à losange, soleil au centre ; petit larmier au-dessus
  function cadran(F, x, y, R) {
    const rx = [Math.PI / 2, 0, 0];
    if (leger) {
      F.f.add(G.cyl(R, R, 0.08, 12), CADRAN, { p: [x, y, 0.04], r: rx, id: ID.fer, ...T0 });
      return;
    }
    F.f.add(G.cyl(R + 0.1, R + 0.1, 0.06, 24), nuance(TAILLE[2], rP), { p: [x, y, 0.03], r: rx, id: ID.pierre[0], ...T0 });
    F.f.add(G.cyl(R, R, 0.05, 24), CADRAN, { p: [x, y, 0.075], r: rx, id: ID.fer, ...T0 });
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const l = i % 3 ? 0.07 : 0.12;
      const rr = R - 0.04 - l / 2;
      boite(F.f, OR, [x + Math.sin(a) * rr, y + Math.cos(a) * rr, 0.106], i % 3 ? 0.025 : 0.045, l, 0.012, { r: [0, 0, -a], id: ID.fer });
    }
    for (const [a, l, w] of [[-1.05, 0.28, 0.05], [2.1, 0.4, 0.032]]) {
      boite(F.f, OR, [x + Math.sin(a) * (l / 2), y + Math.cos(a) * (l / 2), 0.118], w, l, 0.012, { r: [0, 0, -a], id: ID.fer });
      F.f.add(POMPON, OR, { p: [x + Math.sin(a) * l, y + Math.cos(a) * l, 0.118], s: [0.035, 0.05, 0.01], r: [0, 0, -a], id: ID.fer, mat: 'fer', ...T0 });
    }
    F.f.add(G.cyl(0.07, 0.07, 0.03, 16), OR, { p: [x, y, 0.12], r: rx, id: ID.fer, ...T0 });
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      F.f.add(profZ([[-0.022, 0], [0.022, 0], [0, 0.07]], 0.01), OR, { p: [x + Math.sin(a) * 0.065, y + Math.cos(a) * 0.065, 0.12], r: [0, 0, -a], id: ID.fer, mat: 'fer', ...T0 });
    }
    boite(F.f, nuance(POUTRE_F, rD), [x, y + R + 0.18, 0.1], 2 * R + 0.4, 0.07, 0.2, { id: ID.bois });
  }
  // abat-son (repère de face) : baie sombre dans un cadre, cinq lames inclinées vers le dehors
  function abatSon(F, x, y, w, hh) {
    F.f.add(new THREE.PlaneGeometry(w, hh), OMBRE, { p: [x, y, 0.012], id: ID.bois, ...T0 });
    if (leger) return;
    F.f.add(cadre(w + 0.12, hh + 0.12, 0.07, 0.06), nuance(POUTRE_F, rD), { p: [x, y, 0], id: ID.bois, mat: 'bois', ...T0 });
    const n = 5;
    for (let i = 0; i < n; i++) boite(F.f, nuance(POUTRE, rD, 0.04), [x, y - hh / 2 + ((i + 0.5) * hh) / n, 0.05], w - 0.02, cm((hh / n) * 1.3), 0.025, { r: [-0.75, 0, 0], id: ID.bois });
  }

  // --- pavillon du beffroi : noyau, quatre pans d'ardoises, arêtiers, lucarnes, clocheton, épi ---------
  {
    const pT = (TOUR.PENTE * Math.PI) / 180;
    const tT = Math.tan(pT);
    const h0 = T2 + TOUR.deb; // demi-côté à l'égout
    const hL = 0.5; // demi-côté au pied du clocheton
    const yE = YT - TOUR.deb * tT; // égout
    const YL = YT + (T2 - hL) * tT; // pied du clocheton
    const [cx, cz] = [TOUR.x, zTour];
    b.add(tronc(2 * h0 - 0.14, 2 * hL - 0.04, YL - yE + 0.02), VOLIGE, { p: [cx, yE - 0.05, cz], id: ID.bois, mat: 'boisH', ...T0 });
    boite(b, VOLIGE, [cx, yE - 0.05, cz], 2 * h0 - 0.14, 0.04, 2 * h0 - 0.14, { id: ID.bois });
    const S = (h0 - hL) / Math.cos(pT);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const [dx, dz] = [Math.round(Math.sin(a)), Math.round(Math.cos(a))];
      const cc = k % 2 ? cz : cx;
      pan(b, ID, rA, {
        O: [cx + dx * hL, YL, cz + dz * hL], s: [dx * Math.cos(pT), -Math.sin(pT), dz * Math.cos(pT)], n: [dx * Math.sin(pT), Math.cos(pT), dz * Math.sin(pT)],
        S, ux: [cc - h0, cc + h0], rangs: (s) => [[cc - hL - s * Math.cos(pT) + 0.01, cc + hL + s * Math.cos(pT) - 0.01]],
        pas: 0.34, tuile: 0.9, loin: [1.0, 1.9], voliges: false, mousse: k === 2 ? 0.18 : 0.03,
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
      if (!leger) F.f.add(cadre(0.4, 0.44, 0.05, 0.04), POUTRE_F, { p: [0, yb + 0.34, 0], id: ID.bois, mat: 'bois', ...T0 });
      poser(b, g, F, a, dist, cx, cz);
    }
    // arêtiers
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      barre(b, FAITIERE, [cx + sx * hL, YL + 0.06, cz + sz * hL], [cx + sx * h0, yE + 0.06, cz + sz * h0], 0.15, 0.15, { id: ID.toit[1] });
    }
    // clocheton ouvert : plancher, quatre poteaux, lisses, joug et cloche de bronze, corniche, chapeau
    // d'ardoises en pyramide, épi, girouette au petit voilier
    boite(b, POUTRE_F, [cx, YL + 0.04, cz], 2 * hL + 0.16, 0.1, 2 * hL + 0.16, { id: ID.bois });
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) boite(b, POUTRE_F, [cx + sx * 0.4, YL + 0.5, cz + sz * 0.4], 0.11, 0.84, 0.11, { id: ID.bois });
    boite(b, POUTRE_F, [cx, YL + 0.95, cz], 0.98, 0.1, 0.98, { id: ID.bois });
    if (leger) {
      b.add(CLOCHE_L, BRONZE, { p: [cx, YL + 0.24, cz], id: ID.fer, mat: 'fer', ...T0 });
    } else {
      for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        barre(b, POUTRE, [cx + x0 * 0.4, YL + 0.3, cz + z0 * 0.4], [cx + x1 * 0.4, YL + 0.3, cz + z1 * 0.4], 0.06, 0.05, { id: ID.bois });
      }
      boite(b, POUTRE, [cx, YL + 0.86, cz], 0.8, 0.1, 0.12, { id: ID.bois });
      b.add(CLOCHE, BRONZE, { p: [cx, YL + 0.24, cz], id: ID.fer, ...T0 });
      barre(b, FER, [cx, YL + 0.8, cz], [cx, YL + 0.3, cz], 0.02, 0.02, { id: ID.fer });
      b.add(POMPON, FER, { p: [cx, YL + 0.28, cz], s: 0.045, id: ID.fer, mat: 'fer', ...T0 });
    }
    b.add(tronc(1.08, 0.05, 0.9), leger ? ARDOISES[1] : nuance(ARDOISES[1], rA), { p: [cx, YL + 1.0, cz], id: ID.toit[0], mat: 'ardoise', ...T0 });
    b.add(EPI_G, EPI, { p: [cx, YL + 1.86, cz], id: ID.fer, ...T0 });
    if (!leger) {
      const yg = YL + 2.78;
      barre(b, FER, [cx, yg, cz], [cx, yg + 0.75, cz], 0.025, 0.025, { id: ID.fer });
      // croisillon des points cardinaux, embouts en pompons
      for (const [dx, dz] of [[1, 0], [0, 1]]) barre(b, FER, [cx - dx * 0.26, yg + 0.3, cz - dz * 0.26], [cx + dx * 0.26, yg + 0.3, cz + dz * 0.26], 0.018, 0.018, { id: ID.fer });
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.add(POMPON, OR, { p: [cx + dx * 0.27, yg + 0.3, cz + dz * 0.27], s: 0.03, id: ID.fer, mat: 'fer', ...T0 });
      // petit voilier d'or (coque, voile, flamme), tourné au vent
      const rv = [0, 0.6, 0];
      const V = new Builder(ID.fer);
      V.add(profZ([[-0.2, 0], [0.2, 0], [0.26, 0.08], [-0.26, 0.08]], 0.02), OR, { mat: 'fer', ...T0 });
      V.add(profZ([[0.02, 0.1], [0.2, 0.1], [0.02, 0.42]], 0.012), OR, { mat: 'fer', ...T0 });
      V.add(profZ([[-0.02, 0.1], [-0.02, 0.36], [-0.17, 0.12]], 0.012), OR, { mat: 'fer', ...T0 });
      b.addBuilt(V.build(), { p: [cx, yg + 0.42, cz], r: rv });
    }
  }

  // --- tourelles : pied de pierre à fruit, fût enduit, bandeau, poivrière d'ardoises en rangs, épi ------
  {
    const { r, rp, y0, ye, rc, hc } = TOURELLE;
    const seg = leger ? 10 : 20;
    const yEg = ye - ((rc - r) * hc) / rc; // égout de la poivrière
    for (const [cx, cz] of TOURELLES) {
      const aOut = Math.atan2(Math.sign(cx), Math.sign(cz)); // vers le dehors, sur la diagonale
      const dedans = (a) => Math.abs(((a - aOut + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 0.74 * Math.PI;
      const nord = cz < 0;
      const o = { p: [cx, 0, cz], ...T0 };
      b.add(G.lathe([[rp, 0], [r + 0.03, y0]], seg), PIERRES[2], { ...o, id: ID.pierre[0], mousse: mousseP(0.5, nord ? 0.6 : 0.4) });
      if (!leger) for (let j = 0; j < 3; j++) {
        const n = 13;
        const hj = y0 / 3;
        const yc = hj * (j + 0.5);
        const rr = rp + ((r + 0.03 - rp) * yc) / y0 - 0.03;
        for (let i = 0; i < n; i++) {
          const a = aOut + ((i + (j % 2) * 0.5 + (rP() - 0.5) * 0.15) / n) * Math.PI * 2;
          if (dedans(a)) continue;
          const w = cm((Math.PI * 2 * rr) / n - 0.035);
          const d = cm(0.05 + rP() * 0.05);
          b.add(prisme(pierreB(w, d, 0.025), cm(hj - 0.03), true), nuance(PIERRES[Math.floor(rP() * PIERRES.length)], rP, 0.06, 0.04, 0.02), {
            p: [cx + Math.sin(a) * rr, yc, cz + Math.cos(a) * rr], r: [0, a, 0], id: ID.pierre[(i + j) % 2], colorFn: salir(0, 0.35, 0.18), mousse: mousseP(0.5, nord ? 0.7 : 0.45), ...T0,
          });
        }
      }
      b.add(G.lathe([[r, y0 - 0.05], [r, ye + 0.02]], seg), ENDUIT, { ...o, id: ID.mur });
      b.add(G.lathe([[r, YE - 0.1], [r + 0.05, YE - 0.07], [r + 0.05, YE + 0.07], [r, YE + 0.1]], seg), POUTRE_F, { ...o, id: ID.bois, mat: 'boisH' });
      // sous-face de la poivrière
      b.add(G.lathe([[r - 0.02, yEg + 0.02], [rc + 0.04, yEg - 0.02]], seg), VOLIGE, { ...o, id: ID.bois, mat: 'boisH' });
      const R = (t) => rc * (1 - t);
      const Y = (t) => yEg + hc * t;
      if (leger) {
        b.add(G.lathe([[rc + 0.05, yEg - 0.03], [0.001, Y(1)]], seg), ARDOISES[1], { ...o, id: ID.toit[0], mat: 'ardoise' });
      } else {
        // noyau sombre (lu dans les joints), puis rangs d'ardoises : chacune un trapèze qui recouvre le
        // rang du dessous par un bord bas épais ; joints décalés d'un demi-pas, nuance par ardoise
        b.add(G.lathe([[rc - 0.02, yEg], [0.001, Y(1) - 0.05]], 16), FAITIERE, { ...o, id: ID.toit[1], mat: 'ardoise' });
        const nr = 8;
        const ns = 14;
        const tm = 0.9;
        const V = (rr, a, y) => new THREE.Vector3(Math.sin(a) * rr, y, Math.cos(a) * rr);
        for (let kk = 0; kk < nr; kk++) {
          const [t0, t1] = [(tm * kk) / nr, (tm * (kk + 1)) / nr];
          for (let j = 0; j < ns; j++) {
            const a0 = ((j + (kk % 2) * 0.5) / ns) * Math.PI * 2 + 0.025;
            const a1 = ((j + 1 + (kk % 2) * 0.5) / ns) * Math.PI * 2 - 0.025;
            const am = (a0 + a1) / 2;
            if (dedans(am) && kk < 3) continue; // sous le toit du corps
            const [bo0, bo1] = [V(R(t0) + 0.065, a0, Y(t0) - 0.02), V(R(t0) + 0.065, a1, Y(t0) - 0.02)];
            const [to0, to1] = [V(R(t1) + 0.015, a0, Y(t1) + 0.01), V(R(t1) + 0.015, a1, Y(t1) + 0.01)];
            const [bi0, bi1] = [V(R(t0) - 0.02, a0, Y(t0) + 0.06), V(R(t0) - 0.02, a1, Y(t0) + 0.06)];
            const nh = new THREE.Vector3(Math.sin(am), 0.45, Math.cos(am));
            const nb = new THREE.Vector3(-Math.sin(am) * 0.3, -1, -Math.cos(am) * 0.3);
            const ombre = Math.cos(am) < -0.3; // côté nord
            b.add(tris([[bo0, bo1, to1, nh], [bo0, to1, to0, nh], [bi0, bo0, bo1, nb], [bi0, bo1, bi1, nb]]), nuance(ARDOISES[Math.floor(rA() * ARDOISES.length)], rA, 0.05, 0.06, 0.012), {
              ...o, id: ID.toit[(kk + j) % 2], mat: 'ardoise', mousse: ombre && rA() < 0.25 * (1 - kk / nr) ? 0.4 + rA() * 0.4 : 0,
            });
          }
        }
        const hb = hc * (1 - tm) + 0.06;
        b.add(G.cone(R(tm) + 0.05, hb, 12), ARDOISES[3], { p: [cx, Y(tm) + hb / 2 - 0.02, cz], id: ID.toit[0], mat: 'ardoise', ...T0 });
      }
      b.add(EPI_G, EPI, { p: [cx, Y(1) - 0.1, cz], id: ID.fer, ...T0 });
      // fenêtres : rez et étage, sur le dehors
      for (const [da, yc, ww] of [[0.45, 1.8, 0.45], [-0.4, 4.45, 0.45], [0.9, 4.45, 0.42]]) {
        const F = nouvelle(ID);
        fenetre(F, ID, 0, yc, ww, 0.75, { coulure: false });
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
      pan(h, ID, rA, {
        O: [xc, YA, 0], s: [sx * Math.cos(bp), -Math.sin(bp), 0], n: [sx * Math.sin(bp), Math.cos(bp), 0],
        S: (w + 0.3) / Math.cos(bp), ux: [fs * (zm - 0.1), fs * zf], rives: [fs * zf], pas: 0.34, tuile: 0.85, loin: [0.8, 1.6], mousse: fs < 0 ? 0.15 : 0.03,
        rangs: (s) => {
          const y = YA - s * Math.sin(bp);
          // le rang file sous le toit du corps (0,3 m) : pas de jour au bout des rangs, sous la noue
          const z0 = Math.min(Math.max(zm - 0.1, YF - y - 0.3), P / 2 - 0.1);
          return [[Math.min(fs * z0, fs * zf), Math.max(fs * z0, fs * zf)]];
        },
      });
      if (!leger) barre(h, FAITIERE, [xc + sx * w, YS + 0.1, fs * (P / 2)], [xc, YA + 0.03, fs * zm], 0.17, 0.17, { id: ID.toit[1] });
    }
    faitage(h, ID, rA, fs * zm, fs * (zf + 0.05), YA + 0.0, xc, 0.1, true);
  }

  // --- toit du corps : deux pans retroussés, rives, faîtière en tuiles ------------------------------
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
      pan(h, ID, rA, { O: [0, YF, 0], s: [0, -sA, fs * cA], n: [0, cA, fs * sA], S, ux: [-XT, XT], rives: [-XT, XT], rangs, seg, pas: 0.36, tuile: 0.95, loin: [1.2, 2.8], trous, sTrou: (P / 2 - 0.02) / cA, mousse: fs < 0 ? 0.22 : 0.04 });
    }
    faitage(h, ID, rA, -XT - 0.05, XT + 0.05, YF - 0.03, 0, 0.13);
  }
  b.addBuilt(courber(h.build()));
  g.addBuilt(courber(gh.build()));

  // --- gouttière et descente de zinc (égout arrière), chevrons sous l'égout ------------------------------
  if (!leger) {
    const ze = -(P / 2 + DEB) - 0.06;
    const ye = YS - DEB - 0.1;
    const demi = Array.from({ length: 7 }, (_, i) => [0.075 * Math.cos(Math.PI + (i / 6) * Math.PI), 0.075 * Math.sin(Math.PI + (i / 6) * Math.PI)]);
    b.add(profX(demi.map(([z, y]) => [z, y]), 6.55), ZINC, { p: [2.7, ye, ze], id: ID.fer, mat: 'fer', ...T0 });
    for (let x = -0.4; x < 5.9; x += 0.9) {
      barre(b, FER, [x, ye - 0.08, ze], [x, ye + 0.02, -P / 2 - DEB + 0.08], 0.02, 0.03, { id: ID.fer });
      // about de chevron sous le débord
      barre(b, nuance(POUTRE_F, rD), [x + 0.45, YS - 0.18, -P / 2 + 0.05], [x + 0.45, YS - 0.18 - DEB + 0.1, -P / 2 - DEB + 0.06], 0.08, 0.11, { id: ID.bois, mat: 'boisH' });
    }
    const xd = 5.15;
    const zm = -P / 2 - 0.16;
    tube(b, ZINC, [xd, ye - 0.04, ze], [xd, ye - 0.4, zm], 0.045, { id: ID.fer, mat: 'fer' });
    tube(b, ZINC, [xd, ye - 0.38, zm], [xd, 0.38, zm], 0.045, { id: ID.fer, mat: 'fer' });
    tube(b, ZINC, [xd, 0.4, zm], [xd, 0.1, zm - 0.22], 0.05, { id: ID.fer, mat: 'fer' });
    for (const y of [1.2, 2.7, 4.2]) boite(b, FER, [xd, y, zm + 0.06], 0.11, 0.03, 0.12, { id: ID.fer });
  }

  // --- cheminée de pierre sur le pan arrière : assises à joints croisés, couronnement, deux mitres -------
  {
    const C = CHEMINEE;
    const yb = YF + C.z + 0.75 - C.d / 2 - 0.35; // sous le toit, côté bas
    const n = leger ? 3 : 8;
    const ha = (C.h - yb) / n;
    for (let i = 0; i < n; i++) {
      const yc = yb + ha * (i + 0.5);
      const cuts = leger ? [-C.w / 2, C.w / 2] : [-C.w / 2, (i % 2 ? 0.12 : -0.12) + (rP() - 0.5) * 0.08, C.w / 2];
      for (let j = 0; j < cuts.length - 1; j++) {
        const sail = leger ? 0 : rP() * 0.04;
        boite(b, leger ? PIERRES[Math.floor(rP() * PIERRES.length)] : nuance(PIERRES[Math.floor(rP() * PIERRES.length)], rP, 0.06), [C.x + (cuts[j] + cuts[j + 1]) / 2, yc, C.z], cuts[j + 1] - cuts[j] - 0.03 + sail, ha - 0.025, C.d + sail, { id: ID.cheminee[(i + j) % 2], mousse: 0 });
      }
    }
    b.add(prisme(octo(C.w + 0.18, C.d + 0.18, 0.05), 0.14), PIERRES[3], { p: [C.x, C.h + 0.07, C.z], id: ID.cheminee[0], mousse: 0.15, ...T0 });
    if (!leger) for (const dx of [-0.2, 0.2]) b.add(G.cyl(0.11, 0.13, 0.34, 10), '#b87a5a', { p: [C.x + dx, C.h + 0.31, C.z], id: ID.cheminee[1], ...T0 });
  }

  // --- galerie de l'étage, en équerre : plancher, rive, solives sur aisseliers, garde-corps, jardinières --
  {
    const { ext, x0, x1, z0 } = GALERIE;
    const yB = YE + 0.1;
    const XG = L / 2 + ext;
    const ZG = P / 2 + ext;
    boite(b, PLANCHER, [(x1 - XG) / 2, yB - 0.03, P / 2 + ext / 2], x1 + XG, 0.07, ext, { id: ID.galerie, mat: 'boisH' });
    boite(b, PLANCHER, [-L / 2 - ext / 2, yB - 0.03, (z0 + P / 2) / 2], ext, 0.07, P / 2 - z0, { id: ID.galerie, mat: 'boisH' });
    boite(b, POUTRE_F, [(x1 - XG) / 2, yB - 0.09, ZG], x1 + XG + 0.1, 0.17, 0.1, { id: ID.bois });
    boite(b, POUTRE_F, [-XG, yB - 0.09, (z0 + ZG) / 2], 0.1, 0.17, ZG - z0, { id: ID.bois });
    for (const x of [-6.2, -4.95, -3.3, -1.0, 1.0, 2.05, 3.95]) {
      if (x < x0) continue;
      const zw = Math.abs(x - TOUR.x) < T2 ? TOUR.z1 : P / 2;
      boite(b, leger ? POUTRE_F : nuance(POUTRE_F, rD), [x, yB - 0.14, (zw + ZG) / 2], 0.14, 0.16, ZG - zw + 0.05, { id: ID.bois });
      if (!leger && ZG - zw > 0.6) barre(b, nuance(POUTRE, rD), [x, yB - 0.9, zw + 0.04], [x, yB - 0.2, ZG - 0.22], 0.11, 0.11, { id: ID.bois });
    }
    for (const z of [-1.1, 0.4, 1.9, 3.65]) {
      boite(b, POUTRE_F, [-L / 2 - ext / 2, yB - 0.14, z], ext + 0.05, 0.16, 0.14, { id: ID.bois });
      if (!leger && z < P / 2) barre(b, nuance(POUTRE, rD), [-L / 2 - 0.04, yB - 0.9, z], [-XG + 0.22, yB - 0.2, z], 0.11, 0.11, { id: ID.bois });
    }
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
        boite(b, nuance(POUTRE, rD, 0.03), [A0[0] + (B0[0] - A0[0]) * t, yB + 0.52, A0[1] + (B0[1] - A0[1]) * t], 0.05, 0.8, 0.05, { id: ID.galerie });
      }
    }
    // jardinières pendues au garde-corps de la façade (crochets de fer)
    if (!leger) for (const x of [-4.4, 0, 2.3]) {
      jardiniere(b, x, yB + 0.72, ZG + 0.14, 0.8, rV);
      for (const dx of [-0.3, 0.3]) barre(b, FER, [x + dx, yB + 0.98, ZG - 0.03], [x + dx, yB + 0.86, ZG + 0.05], 0.02, 0.02, { id: ID.fer });
    }
    lanterne(b, g, ID, -L / 2 - 0.7, yB - 0.18, 2.6, null);
  }

  // vitres : une pièce derrière le verre (shader des lieux)
  marquerVitres([g], [LUEUR]);

  // --- abords : tonneaux sous la galerie, caisse à l'arrière, bûcher et tonneau à l'ouest ; banc,
  // arrosoir et balai devant ; pots sur les murets du perron ; lierre, mousse --------------------------
  if (!leger) {
    tonneau(b, -4.6, P / 2 + 0.55, 0.3);
    tonneau(b, -3.95, P / 2 + 0.5, 1.1);
    tonneau(b, -5.85, 1.05, 0.6);
    const idc = nextId();
    boite(b, nuance(CAISSE, rD), [1.15, 0.3, -P / 2 - 0.5], 0.66, 0.6, 0.62, { id: idc, r: [0, 0.25, 0], colorFn: salir(0, 0.2) });
    for (const y of [0.12, 0.48]) boite(b, POUTRE_F, [1.15, y, -P / 2 - 0.5], 0.7, 0.07, 0.66, { id: idc, r: [0, 0.25, 0] });
    // bûcher : bûches fendues en quartiers, empilées le long du mur, bout clair vers le dehors
    const idb = nextId();
    const quartier = [[0, 0], [0.11, 0], [0.095, 0.055], [0.055, 0.095], [0, 0.11]];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) {
      const x = -5.68 - (i + j * 0.5) * 0.2 - 0.02;
      const zz = -1.0 + (rV() - 0.5) * 0.08;
      const rot = rV() * 6.28;
      b.add(prisme(quartier, 0.9), nuance(BUCHE, rV), { p: [x, 0.1 + j * 0.18, zz], r: [Math.PI / 2, rot, 0], id: idb, ...T0 });
      b.add(prisme(quartier, 0.012), BUCHE_C, { p: [x, 0.1 + j * 0.18, zz + 0.452], r: [Math.PI / 2, rot, 0], id: idb, ...T0 });
    }
    // banc sous la galerie, sous la fenêtre ; panier de pommes et pot à lait
    const idn = nextId();
    const [bx, bz] = [-2.75, P / 2 + 0.28];
    for (const dz of [-0.09, 0.09]) boite(b, nuance(CHENE, rV), [bx, 0.45, bz + dz], 1.25, 0.045, 0.17, { id: idn });
    for (const dx of [-0.5, 0.5]) {
      boite(b, CHENE_F, [bx + dx, 0.215, bz], 0.06, 0.43, 0.32, { id: idn });
      boite(b, CHENE_F, [bx + dx, 0.75, bz - 0.17], 0.05, 0.6, 0.05, { id: idn });
    }
    boite(b, nuance(CHENE, rV), [bx, 0.85, bz - 0.17], 1.2, 0.12, 0.035, { id: idn });
    b.add(G.lathe([[0.001, 0], [0.15, 0], [0.18, 0.14], [0.17, 0.16]], 12), '#b98a52', { p: [bx - 0.3, 0.47, bz], ...T0 });
    for (let i = 0; i < 6; i++) b.add(POMPON, nuance('#c8443a', rV, 0.06), { p: [bx - 0.3 + (rV() - 0.5) * 0.18, 0.6 + rV() * 0.03, bz + (rV() - 0.5) * 0.16], s: 0.045, r: [rV(), rV(), 0], ...T0 });
    b.add(G.lathe([[0.001, 0], [0.08, 0], [0.09, 0.12], [0.06, 0.2], [0.065, 0.24]], 12), FER, { p: [bx + 0.35, 0.47, bz], id: idn, mat: 'fer', ...T0 });
    // arrosoir au bout du banc
    b.add(G.lathe([[0.001, 0], [0.13, 0], [0.13, 0.26], [0.1, 0.28], [0.001, 0.28]], 12), ZINC, { p: [-1.97, 0, P / 2 + 0.3], id: idn, mat: 'fer', ...T0 });
    tube(b, ZINC, [-1.97, 0.06, P / 2 + 0.42], [-1.97, 0.3, P / 2 + 0.62], 0.018, { id: idn, mat: 'fer' });
    barre(b, ZINC, [-1.97, 0.28, P / 2 + 0.22], [-1.97, 0.36, P / 2 + 0.3], 0.02, 0.02, { id: idn, mat: 'fer' });
    // balai contre la façade, entre le beffroi et le muret du perron
    barre(b, nuance(CHENE, rV), [1.9, 0.2, P / 2 + 0.3], [1.9, 1.35, P / 2 + 0.06], 0.03, 0.03, { id: idn });
    b.add(prisme(octo(0.26, 0.08, 0.02), 0.28), '#c9a55e', { p: [1.9, 0.14, P / 2 + 0.32], r: [-0.2, 0, 0], ...T0 });
    // pots de terre cuite sur les chaperons des murets, géraniums
    for (const sx of [-1, 1]) {
      const xm = XP + sx * (LM / 2 + 0.12);
      b.add(G.lathe([[0.001, 0], [0.09, 0], [0.12, 0.2], [0.135, 0.22]], 12), nuance(TERRE_CUITE, rV), { p: [xm, 0.845, P / 2 + 0.3], ...T0 });
      bouquet(b, xm, 1.03, P / 2 + 0.3, 0.2, 0.2, 4, 6, rV);
    }
    // coussins de mousse : marches (contre les murets), chaperons, pied du beffroi côté nord
    mousseTouffes(b, [
      [XP - LM / 2 + 0.06, Y0 / NM, P / 2 + 1.2, 0.09], [XP + LM / 2 - 0.06, (Y0 / NM) * 2, P / 2 + 0.86, 0.08],
    ], { seed: 25 });
    // lierre : l'angle nord-ouest, entre la tourelle et la fenêtre (côté ombre) ; le pied du beffroi, à
    // l'ouest de sa fenêtre, à l'abri de la galerie
    lierre(b, { o: [-3.65, 0, -P / 2 - 0.06], n: [0, 0, -1], largeur: 0.95, hauteur: 5.0, eviter: [[-0.65, 1.3, -0.4, 2.3]] }, { seed: 2511, feuilles: 150 });
    lierre(b, { o: [-1.0, 0, TOUR.z1 + 0.04], n: [0, 0, 1], largeur: 1.45, hauteur: 2.95, eviter: [[0.2, 1.25, 1.8, 2.35]] }, { seed: 2512, feuilles: 100 });
  }
  if (leger) {
    ancrer(b, ENDUIT);
    return { solid: b, glow: g, obstacles: lire(physique.obstacles, p) };
  }

  // --- salle visitable : porte d'entrée percée dans le corps enduit (pièce 0), salle, vantail mobile ----
  ancrer(b, ENDUIT);
  percer(b, 0, SALLE, 'S');
  const vp = new Bati(ID.bois);
  vantail(vp, ID, XP, Y0, DW, DH, true, true);
  const bp = new Builder().addBuilt(vp.build(), { p: [0, 0, P / 2] });
  const G0 = gondPorte(SALLE);
  const interieur = salle(SALLE, { enduit: '#f3e6c8', bois: POUTRE, boisF: POUTRE_F, plancher: ['#a8754e', '#9c6a46', '#b07d55', '#a2704a'], seuil: PLANCHER }, mulberry32(7025));
  matieresSalle(interieur);
  const I = new Bati(interieur.defaultId);
  I.parts = interieur.parts;
  atelier(I, g, mulberry32(6025));
  return {
    solid: b, glow: g, interieur: I, salle: SALLE,
    portes: [{ geo: vantailMobile(bp, [G0.x, 0, G0.z]), pivot: [G0.x, 0, G0.z], angle: G0.angle, ferme: obstaclesPorteFermee(SALLE, { r: 0.24 }) }],
    obstacles: lire(physique.obstacles, p), decks: lire(physique.decks, p), escalade: physique.escalade,
  };
}

// matières de la salle du kit (kit/interieur.js, inchangé) : reconnues à leur couleur (enduit des murs et
// du plafond, bois des lames, plinthes, solives et seuil) ; la vitre reste sans matière
function matieresSalle(I) {
  const familles = [['enduit', ['#f3e6c8', '#ead5ae']], ['boisH', ['#a8754e', '#9c6a46', '#b07d55', '#a2704a', POUTRE, POUTRE_F, PLANCHER]]].map(([m, cs]) => [m, cs.map((c) => new THREE.Color(c))]);
  for (const g of I.parts) {
    const C = g.attributes.color;
    const n = g.attributes.position.count;
    let code = 0;
    for (const [m, cs] of familles) if (cs.some((c) => Math.abs(C.getX(0) - c.r) + Math.abs(C.getY(0) - c.g) + Math.abs(C.getZ(0) - c.b) < 0.01)) code = { enduit: 3, boisH: 8 }[m];
    if (code === 8 && g.boundingBox == null) g.computeBoundingBox();
    if (code === 8) {
      const s = g.boundingBox.getSize(new THREE.Vector3());
      if (s.y > s.x && s.y > s.z) code = 4; // poteaux d'angle : fil vertical
    }
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n).fill(code), 1));
  }
}

// --- l'atelier de l'horloger (salle du rez, repère du modèle) -----------------------------------------
// Meuble principal : l'établi sous la fenêtre nord, face à la porte (étau, lampe à huile, pendule en
// réparation et ses rouages, loupe sur pied, plateau d'outils), tabouret, panneau d'outils. Mur chargé
// (ouest) : étagère pleine (livres, pendulettes, bocal, coffrets), comtoise, horloges murales. Mur calme
// (est) : vitrine basse sous la fenêtre (registre, sonnette, deux pendulettes). Lanterne pendue au-dessus
// de l'établi (source chaude), tapis, manteau à la patère. Obstacles : physique.js (ATELIER).
function atelier(I, g, rnd) {
  const y0 = SALLE.y0;
  const { etabli: E, etagere: Et, comtoise: Co, vitrine: Vi } = ATELIER;
  const bx = (col, c, w, hh, d, o = {}) => boite(I, col, c, w, hh, d, o);
  const disque = (col, c, r, e, axe) => I.add(G.cyl(r, r, e, 12), col, { p: c, r: axe === 'x' ? [0, 0, Math.PI / 2] : axe === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0], ...T0 });
  const aiguilles = (c, r, axe) => {
    // deux aiguilles sur un cadran (axe : normale du cadran, x ou z)
    for (const [a, l] of [[-1.0, r * 0.55], [1.9, r * 0.8]]) {
      const [u, v] = [Math.sin(a) * (l / 2), Math.cos(a) * (l / 2)];
      const p = axe === 'x' ? [c[0], c[1] + v, c[2] - u] : [c[0] + u, c[1] + v, c[2]];
      bx(FER, p, axe === 'x' ? 0.006 : 0.012, l, axe === 'x' ? 0.012 : 0.006, { r: axe === 'x' ? [a, 0, 0] : [0, 0, -a] });
    }
  };
  // tapis
  bx(TAPIS[0], [3.55, y0 + 0.005, -0.1], 1.8, 0.01, 2.4, { mat: null });
  bx(TAPIS[1], [3.55, y0 + 0.011, -0.1], 1.5, 0.004, 2.1, { mat: null });
  bx(TAPIS[2], [3.55, y0 + 0.014, -0.1], 0.9, 0.004, 1.5, { mat: null });

  // établi
  const yt = y0 + 0.84;
  bx(nuance(CHENE, rnd), [E.x, yt - 0.03, E.z], E.l, 0.06, E.p);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(CHENE_F, [E.x + sx * (E.l / 2 - 0.06), y0 + 0.39, E.z + sz * (E.p / 2 - 0.06)], 0.08, 0.78, 0.08);
  for (const sz of [-1, 1]) bx(CHENE_F, [E.x, y0 + 0.15, E.z + sz * (E.p / 2 - 0.06)], E.l - 0.1, 0.06, 0.05);
  for (const dx of [-0.6, 0, 0.6]) {
    bx(nuance(CHENE, rnd, 0.05), [E.x + dx, yt - 0.14, E.z + E.p / 2 - 0.01], 0.55, 0.15, 0.03);
    bx(LAITON, [E.x + dx, yt - 0.14, E.z + E.p / 2 + 0.012], 0.06, 0.02, 0.015);
  }
  bx(nuance(CHENE_F, rnd), [E.x - 0.48, yt + 0.15, SALLE.z0 + 0.02], 0.94, 0.3, 0.03);
  // étau
  const xe = E.x - 0.78;
  bx(FER, [xe, yt + 0.03, E.z + 0.12], 0.12, 0.06, 0.14);
  for (const dz of [0.02, 0.2]) bx(FER, [xe, yt + 0.11, E.z + dz], 0.14, 0.1, 0.035);
  barre(I, FER, [xe, yt + 0.09, E.z + 0.22], [xe, yt + 0.09, E.z + 0.33], 0.018, 0.018);
  barre(I, FER, [xe - 0.08, yt + 0.09, E.z + 0.33], [xe + 0.08, yt + 0.09, E.z + 0.33], 0.014, 0.014);
  // lampe à huile (verre lumineux)
  const xl = E.x - 0.42;
  I.add(G.lathe([[0.001, 0], [0.07, 0], [0.05, 0.03], [0.03, 0.08], [0.05, 0.1]], 12), LAITON, { p: [xl, yt, E.z - 0.12], mat: 'fer', ...T0 });
  g.add(G.lathe([[0.03, 0], [0.045, 0.05], [0.03, 0.13], [0.025, 0.16]], 12), LAMPE, { p: [xl, yt + 0.1, E.z - 0.12], ...T0 });
  // pendule en réparation, rouages à côté
  const xp = E.x + 0.05;
  bx(nuance(CERISIER, rnd), [xp, yt + 0.16, E.z - 0.08], 0.24, 0.32, 0.14);
  disque(EMAIL, [xp, yt + 0.2, E.z - 0.003], 0.08, 0.02, 'z');
  aiguilles([xp, yt + 0.2, E.z + 0.01], 0.08, 'z');
  for (const [dx, dz, r] of [[0.22, 0.08, 0.05], [0.3, -0.02, 0.035], [0.18, -0.05, 0.028]]) disque(LAITON, [xp + dx, yt + 0.006, E.z + dz], r, 0.008, 'y');
  // loupe sur pied
  const xg = E.x + 0.5;
  disque(FER, [xg, yt + 0.01, E.z - 0.05], 0.06, 0.02, 'y');
  barre(I, FER, [xg, yt + 0.02, E.z - 0.05], [xg, yt + 0.3, E.z - 0.05], 0.012, 0.012);
  barre(I, FER, [xg, yt + 0.3, E.z - 0.05], [xg, yt + 0.27, E.z + 0.12], 0.01, 0.01);
  I.add(G.torus(0.045, 0.008, 4, 14), LAITON, { p: [xg, yt + 0.24, E.z + 0.14], r: [1.2, 0, 0], mat: 'fer', ...T0 });
  // plateau d'outils
  const xo = E.x + 0.78;
  bx(nuance(CHENE_F, rnd), [xo, yt + 0.015, E.z + 0.05], 0.22, 0.03, 0.3);
  for (const dx of [-0.06, 0, 0.06]) barre(I, FER, [xo + dx, yt + 0.035, E.z - 0.06], [xo + dx, yt + 0.035, E.z + 0.12], 0.012, 0.012);
  // tabouret
  const [ts, tz] = ATELIER.tabouret;
  disque(nuance(CHENE, rnd), [ts, y0 + 0.6, tz], 0.17, 0.04, 'y');
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.3;
    barre(I, CHENE_F, [ts + Math.sin(a) * 0.1, y0 + 0.58, tz + Math.cos(a) * 0.1], [ts + Math.sin(a) * 0.17, y0, tz + Math.cos(a) * 0.17], 0.03, 0.03);
  }
  // panneau d'outils sur le mur nord, au-dessus de l'établi
  const zw = SALLE.z0 + 0.02;
  bx(nuance(CHENE, rnd), [E.x - 0.5, y0 + 1.55, zw + 0.005], 0.78, 0.55, 0.025);
  for (const [dx, l] of [[-0.3, 0.3], [-0.18, 0.22], [-0.06, 0.26], [0.08, 0.2], [0.2, 0.32], [0.3, 0.18]]) {
    barre(I, FER, [E.x - 0.5 + dx, y0 + 1.75, zw + 0.03], [E.x - 0.5 + dx, y0 + 1.75 - l, zw + 0.03], 0.016, 0.01);
    bx(nuance(CHENE_F, rnd), [E.x - 0.5 + dx, y0 + 1.79, zw + 0.03], 0.03, 0.08, 0.025);
  }
  // lanterne pendue au-dessus de l'établi (source chaude)
  const [lx, lz] = [3.575, -2.15];
  barre(I, FER, [lx, SALLE.y1 - 0.3, lz], [lx, y0 + 1.95, lz], 0.012, 0.012);
  I.add(tronc(0.22, 0.03, 0.1), FER, { p: [lx, y0 + 1.9, lz], mat: 'fer', ...T0 });
  g.add(prisme(rect(0.13, 0.13), 0.18), LAMPE, { p: [lx, y0 + 1.8, lz], ...T0 });
  bx(FER, [lx, y0 + 1.7, lz], 0.16, 0.03, 0.16);

  // étagère du mur ouest, pleine
  const [ex, ez0, ez1] = [Et.x, Et.z0, Et.z1];
  const eh = 2.1;
  const xe0 = SALLE.x0 + Et.p / 2;
  for (const z of [ez0, ez1]) bx(nuance(CHENE_F, rnd), [xe0, y0 + eh / 2, z], Et.p, eh, 0.04);
  bx(CHENE_F, [SALLE.x0 + 0.012, y0 + eh / 2, (ez0 + ez1) / 2], 0.02, eh, ez1 - ez0);
  const ys = [0.06, 0.5, 0.94, 1.38, 1.82, eh];
  for (const y of ys) bx(nuance(CHENE, rnd), [xe0, y0 + y - 0.015, (ez0 + ez1) / 2], Et.p, 0.03, ez1 - ez0 - 0.02);
  const lgE = ez1 - ez0 - 0.08;
  // étage 1 : deux coffrets ; 2 : livres ; 3 : pendulettes et bocal ; 4 : livres couchés et coffret ; 5 : caisse
  bx(nuance(CAISSE, rnd), [xe0, y0 + 0.2, ez0 + 0.3], 0.26, 0.24, 0.4);
  bx(nuance(CHENE_F, rnd), [xe0, y0 + 0.17, ez0 + 0.85], 0.24, 0.18, 0.34);
  let z = ez0 + 0.06;
  while (z < ez0 + lgE * 0.7) {
    const lb = 0.04 + rnd() * 0.04;
    const hb = 0.24 + rnd() * 0.12;
    bx(nuance(LIVRES[Math.floor(rnd() * LIVRES.length)], rnd, 0.05), [xe0 + 0.01, y0 + 0.5 + hb / 2, z + lb / 2], 0.22, hb, lb, { r: [rnd() < 0.15 ? 0.12 : 0, 0, 0] });
    z += lb + 0.005;
  }
  for (const dz of [0.25, 0.75]) {
    const c = [xe0, y0 + 0.94 + 0.13, ez0 + dz];
    bx(nuance(CERISIER, rnd), c, 0.12, 0.26, 0.18);
    disque(EMAIL, [c[0] + 0.065, c[1] + 0.03, c[2]], 0.06, 0.012, 'x');
    aiguilles([c[0] + 0.075, c[1] + 0.03, c[2]], 0.06, 'x');
  }
  I.add(G.lathe([[0.001, 0], [0.07, 0], [0.08, 0.15], [0.05, 0.19], [0.055, 0.21]], 12), '#9fbfae', { p: [xe0, y0 + 0.94, ez0 + 1.1], ...T0 });
  for (let i = 0; i < 4; i++) bx(nuance(LIVRES[(i * 2) % LIVRES.length], rnd, 0.05), [xe0, y0 + 1.38 + 0.025 + i * 0.05, ez0 + 0.35], 0.22, 0.045, 0.3 - i * 0.02, { r: [0, (rnd() - 0.5) * 0.3, 0] });
  bx(nuance(CAISSE, rnd), [xe0, y0 + 1.38 + 0.08, ez0 + 0.9], 0.2, 0.16, 0.3);
  bx(nuance(CAISSE, rnd), [xe0, y0 + 1.82 + 0.1, (ez0 + ez1) / 2], 0.22, 0.2, 0.36);

  // comtoise
  const cz = Co.z;
  const cxx = SALLE.x0 + 0.15;
  bx(nuance(CERISIER, rnd), [cxx, y0 + 0.06, cz], 0.32, 0.12, 0.5);
  bx(nuance(CERISIER, rnd), [cxx, y0 + 0.78, cz], 0.26, 1.35, 0.38);
  bx('#c7d6d0', [cxx + 0.135, y0 + 0.82, cz], 0.012, 0.8, 0.2, { mat: null });
  barre(I, LAITON, [cxx + 0.14, y0 + 1.15, cz], [cxx + 0.14, y0 + 0.6, cz], 0.012, 0.012);
  disque(LAITON, [cxx + 0.15, y0 + 0.56, cz], 0.07, 0.015, 'x');
  bx(nuance(CERISIER, rnd), [cxx, y0 + 1.72, cz], 0.32, 0.52, 0.48);
  disque(EMAIL, [cxx + 0.165, y0 + 1.72, cz], 0.17, 0.02, 'x');
  aiguilles([cxx + 0.18, y0 + 1.72, cz], 0.17, 'x');
  I.add(profZ([[-0.26, 0], [0.26, 0], [0, 0.16]], 0.32), CERISIER, { p: [cxx, y0 + 1.98, cz], r: [0, Math.PI / 2, 0], ...T0 });
  // horloges murales (mur ouest, entre la comtoise et la porte)
  const xw = SALLE.x0 + 0.02;
  const murales = [[0.5, 2.05, 0.16, 'rond'], [0.95, 1.65, 0.13, 'carre'], [1.35, 2.25, 0.14, 'octo'], [0.95, 2.45, 0.1, 'rond']];
  for (const [zz, yy, r, forme] of murales) {
    const yc = y0 + yy - 0.55;
    if (forme === 'rond') disque(nuance(rnd() < 0.5 ? CERISIER : CHENE_F, rnd), [xw + 0.02, yc, zz], r + 0.03, 0.04, 'x');
    else if (forme === 'carre') bx(nuance(CHENE, rnd), [xw + 0.02, yc, zz], 0.04, 2 * r + 0.08, 2 * r + 0.08);
    else I.add(prisme(octo(2 * r + 0.08, 2 * r + 0.08, 0.06), 0.04), nuance(CERISIER, rnd), { p: [xw + 0.02, yc, zz], r: [0, 0, Math.PI / 2], ...T0 });
    disque(forme === 'octo' ? LAITON : EMAIL, [xw + 0.045, yc, zz], r, 0.012, 'x');
    aiguilles([xw + 0.055, yc, zz], r, 'x');
    if (forme === 'octo') {
      bx(nuance(CERISIER, rnd), [xw + 0.02, yc - r - 0.2, zz], 0.04, 0.3, 0.12);
      disque(LAITON, [xw + 0.045, yc - r - 0.25, zz], 0.035, 0.01, 'x');
    }
  }

  // vitrine basse du mur est, sous la fenêtre : registre, sonnette, deux pendulettes
  const xv = SALLE.x1 - Vi.p / 2;
  const yv = y0 + 0.84;
  bx(nuance(CHENE_F, rnd), [xv, y0 + 0.42, Vi.z], Vi.p, 0.8, Vi.l);
  bx(nuance(CHENE, rnd), [xv - 0.02, yv - 0.02, Vi.z], Vi.p + 0.06, 0.04, Vi.l + 0.06);
  for (const dz of [-Vi.l / 4, Vi.l / 4]) {
    bx(nuance(CHENE, rnd, 0.05), [xv - Vi.p / 2 - 0.01, y0 + 0.45, Vi.z + dz], 0.025, 0.6, Vi.l / 2 - 0.08);
    bx(LAITON, [xv - Vi.p / 2 - 0.03, y0 + 0.5, Vi.z + dz - Vi.l / 4 + 0.12], 0.02, 0.06, 0.02);
  }
  bx('#efe6d2', [xv, yv + 0.012, Vi.z - 0.35], 0.24, 0.02, 0.34, { r: [0, 0.2, 0], mat: null });
  bx(nuance(LIVRES[0], rnd), [xv, yv + 0.004, Vi.z - 0.35], 0.26, 0.012, 0.36, { r: [0, 0.2, 0] });
  I.add(G.lathe([[0.001, 0], [0.05, 0], [0.045, 0.01], [0.035, 0.04], [0.012, 0.06], [0.001, 0.07]], 12), LAITON, { p: [xv - 0.05, yv, Vi.z + 0.05], mat: 'fer', ...T0 });
  for (const dz of [0.35, 0.6]) {
    const c = [xv, yv + 0.11, Vi.z + dz];
    bx(nuance(CERISIER, rnd), c, 0.12, 0.22, 0.16);
    disque(EMAIL, [c[0] - 0.065, c[1] + 0.03, c[2]], 0.055, 0.012, 'x');
    aiguilles([c[0] - 0.075, c[1] + 0.03, c[2]], 0.055, 'x');
  }
  // patère et manteau près de la porte (mur sud, à l'est de la porte)
  const zs = SALLE.z1 - 0.02;
  bx(nuance(CHENE, rnd), [4.0, y0 + 1.7, zs - 0.012], 0.6, 0.08, 0.025);
  for (const dx of [-0.18, 0.18]) barre(I, FER, [4.0 + dx, y0 + 1.7, zs - 0.02], [4.0 + dx, y0 + 1.75, zs - 0.1], 0.015, 0.015);
  I.add(prisme([[-0.16, 0], [0.16, 0], [0.22, 1.0], [-0.22, 1.0]].map(([x, y]) => [x, y]), 0.08).clone().rotateX(-Math.PI / 2), '#4f6f8f', { p: [3.82, y0 + 0.72, zs - 0.08], r: [0, 0, Math.PI], ...T0 });
}

export default fiche('BAT-025', 'manoir-beffroi', 'Manoir au beffroi', part('manoir_beffroi', { v: 0 }), {
  variants: [
    { label: 'Détaillée', params: { v: 0 } },
    { label: 'Allégée (au loin)', params: { v: 1 } },
  ],
  // budget accordé par l'utilisateur le 29/11/2026 : 12 000 de près, 4 000 pour la version allégée ;
  // porté à 13 500 le 30/11/2026 (salle visitable) ; accordé par l'utilisateur le 05/12/2026 : 30 000 de
  // près (style réaliste détaillé), 4 000 pour la version allégée
  budget: { triangles: 30000, lod: 4000 },
  tags: ['village'],
});

// Maison à colombages (BAT-022), d'après la planche quatre vues fournie le 28/11/2026 (reference.png) :
// auberge de village sur un soubassement de pierre, enduit crème et pan de bois brun, toit de tuiles
// rouges à 45° (faîtage le long de X) coupé en façade par un grand pignon sur rue en léger encorbellement
// (fenêtre de comble, décharges, poinçon, épi), porte cintrée de planches ferrées sous un auvent à deux
// pans, perron de deux marches, deux lanternes murales, enseigne en écu pendue à une potence. Pignon est :
// grande cheminée de pierre de fond, appentis-bûcher à l'arrière. Pignon ouest : fenêtre de comble et
// porche en appentis sur deux poteaux. Arrière : long pan, une fenêtre, trappe de cave. Abords : tonneaux
// cerclés, caisses, clôtures basses, cailloux et touffes d'herbe. Fenêtres et lanternes éclairées (verre
// lumineux). Repère : pied à l'origine, façade vers +Z ; cotes du corps dans physique.js.
import * as THREE from 'three';
import { Builder, G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { mulberry32 } from '../../../core/random.js';
import { lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import { prisme, rect, octo, plaque } from '../navire-coque/forme.js';
import { salle, percer, replier, vantail, marquerVitres } from '../../kit/interieur.js';
import { gondPorte, obstaclesPorteFermee } from '../../kit/salle.js';
import physique, { CORPS, APPENTIS, SALLE, RMUR, poteauX } from './physique.js';

// --- palette : douce et chaude, aucun noir ------------------------------------------------------------
const ENDUIT = '#f3e0bb';
const POUTRE = '#a96b40';
const POUTRE_F = '#8f5836';
const VOLIGE = '#94603c';
const TUILES = ['#d8664a', '#cd5b41', '#e07656', '#c95a3f', '#dc6d4e'];
const FAITIERE = '#bf5139';
const PIERRES = ['#cfc5b4', '#c1b8a7', '#d9d0c0', '#b8afa0'];
const CHEMINEE = ['#bdb7ab', '#cac4b8', '#b0aa9f', '#c3bcae'];
const PORTE = '#97613d';
const PORTE_F = '#7e5034';
const FER = '#62574f';
const VITRE = '#ffd27e';
const OR = '#e9b54f';
const TONNEAU = '#b0744a';
const CAISSE = '#c48f5b';
const CAISSE_F = '#a8774a';
const HERBES = ['#8dbb57', '#9fc864', '#7fae4e'];
const CAILLOUX = ['#cbc4b8', '#b9b2a6', '#d6d0c5'];

const { L, P, Y0, YS, YF } = CORPS;
const DEB = 0.42; // débord des toits
const XT = L / 2 + 0.4; // bout du toit principal, au-delà des pignons
const WC = 1.7; // pignon sur rue : demi-largeur
const YC = 5.75; // pignon sur rue : faîtage (au-dessus du faîtage principal)
const KC = (YC - YS) / WC; // sa pente
const ZC = P / 2 + 0.2; // nu du pignon sur rue (encorbellement de 0,2 m)
const ZB = -0.5; // fin de son toit, derrière le faîtage principal (petit pignon vu de l'arrière)
const T0 = { tint: 0 };

// profil [[z, y]] extrudé le long de X (matrice cyclique : x ← y, y ← z, z ← x du prisme)
const CYC = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
const profX = (pr, len) => prisme(pr, len).clone().applyMatrix4(CYC);
// profil [[x, y]] extrudé le long de Z (épaisseur e)
const profZ = (pr, e) => prisme(pr, e).clone().rotateX(-Math.PI / 2);
// boîte w × h × d centrée en c
const boite = (bld, col, c, w, h, d, o = {}) => bld.add(prisme(rect(w, d), h), col, { p: c, ...T0, ...o });
// barre de section w × d entre deux points
const UP = new THREE.Vector3(0, 1, 0);
function barre(bld, col, A, B, w, d = w, o = {}) {
  const dir = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  const len = dir.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  bld.add(prisme(rect(w, d), len), col, { p: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], r: [e.x, e.y, e.z], ...T0, ...o });
}
// planche plaquée sur une face (repère de face : mur en z = z0, dehors vers +Z), dos ouvert
function pl(f, col, x1, y1, x2, y2, w = 0.13, d = 0.07, z0 = 0) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  f.add(prisme(plaque(w, d), len, true), col, { p: [(x1 + x2) / 2, (y1 + y2) / 2, z0], r: [0, 0, Math.atan2(-(x2 - x1), y2 - y1)], ...T0 });
}

// --- pan de toit en tuiles ----------------------------------------------------------------------------
// Repère du pan : origine O sur le faîtage, s descend la pente, n sort du toit, u = n × s le long des
// rangs. Les rangs de tuiles se recouvrent (bord bas épais, tête fine) ; chaque rang est coupé en
// groupes de tuiles décalés d'un rang à l'autre, teintés et légèrement gauchis (de moins en moins sur les pièces longues, pour qu'aucun bout ne plonge sous
// le rang voisin), à contours alternés.
// rangs(s) → intervalles [a, b] couverts, en coordonnée monde le long de l'axe de u ; rives : bouts du
// pan (mêmes coordonnées) bordés d'une planche de rive.
function pan(b, ID, rnd, { O, s, n, S, rangs, ux, rives = [], pas = 0.44, tuile = 1.5, e = 0.09 }) {
  const S3 = new THREE.Vector3(...s).normalize();
  const N3 = new THREE.Vector3(...n).normalize();
  const U3 = new THREE.Vector3().crossVectors(N3, S3);
  const sg = Math.sign(U3.x + U3.y + U3.z); // u suit +axe ou −axe
  const uDe = ([a, c]) => [Math.min(a * sg, c * sg), Math.max(a * sg, c * sg)];
  const f = new Builder(ID.toit[0]);
  const [ua, ub] = uDe(ux);
  // voliges (dessous de bois, visible sous les débords)
  f.add(prisme(rect(ub - ua, S), 0.1), VOLIGE, { p: [(ua + ub) / 2, -0.05, S / 2], id: ID.bois, ...T0 });
  for (const r of rives) f.add(prisme(rect(0.08, S + 0.04), 0.26), POUTRE_F, { p: [r * sg, -0.06, S / 2], id: ID.bois, ...T0 });
  if (ID.leger) pas = Math.max(pas, 0.8);
  const nr = Math.ceil(S / pas);
  for (let i = 0; i < nr; i++) {
    const s0 = Math.max(0, i * pas - 0.12);
    const s1 = Math.min(S, (i + 1) * pas);
    if (s1 - s0 < 0.12) continue;
    const prof = [[s0, 0], [s1, 0], [s1, e], [s0, 0.025]];
    const dec = (i % 2) * tuile * 0.5;
    for (const iv of rangs((s0 + s1) / 2)) {
      const [a, c] = uDe(iv);
      const k0 = ID.leger ? 0 : Math.floor((a - dec) / tuile);
      for (let k = k0; ID.leger ? k === 0 : dec + k * tuile < c; k++) {
        // version allégée : un rang d'une seule pièce, sans joint
        const g0 = ID.leger ? a : Math.max(a, dec + k * tuile + 0.02);
        const g1 = ID.leger ? c : Math.min(c, dec + (k + 1) * tuile - 0.02);
        if (g1 - g0 < 0.12) continue;
        const col = TUILES[Math.floor(rnd() * TUILES.length)];
        f.add(profX(prof, g1 - g0), col, { p: [(g0 + g1) / 2, (rnd() - 0.5) * 0.012, 0], r: [0, 0, ((rnd() - 0.5) * 0.035 * Math.min(1, 1.5 / (g1 - g0)))], id: ID.toit[(i + k + 64) % 2], ...T0 });
      }
    }
  }
  const geo = f.build();
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(U3, N3, S3).setPosition(...O));
  b.addBuilt(geo);
}

// --- fenêtre éclairée (repère de face) : vitre lumineuse, meneau et traverse, linteau, appui ----------
function fenetre(f, fg, x, yc, w, h, leger = false) {
  fg.add(prisme(rect(w - 0.04, 0.05), h - 0.04), VITRE, { p: [x, yc, 0.005], ...T0 });
  if (leger) return;
  pl(f, POUTRE_F, x, yc - h / 2, x, yc + h / 2, 0.055, 0.05);
  pl(f, POUTRE_F, x - w / 2, yc + h * 0.08, x + w / 2, yc + h * 0.08, 0.055, 0.05);
  pl(f, POUTRE, x - w / 2 - 0.12, yc + h / 2 + 0.06, x + w / 2 + 0.12, yc + h / 2 + 0.06, 0.13, 0.08);
  boite(f, POUTRE_F, [x, yc - h / 2 - 0.05, 0.07], w + 0.26, 0.08, 0.16);
}

// --- porte de la façade (repère de face) : vantail cintré de planches ; couvre-joints, pentures, anneau --
function vantailPorte(f, ID) {
  const arc = [];
  for (let i = 0; i <= 8; i++) arc.push([0.53 * Math.cos((i / 8) * Math.PI), 1.92 + 0.53 * Math.sin((i / 8) * Math.PI)]);
  f.add(profZ([[-0.53, Y0], [0.53, Y0], ...arc], 0.07), PORTE, { id: ID.porte, ...T0 });
}
function ferruresPorte(f, ID) {
  for (const x of [-0.27, 0, 0.27]) pl(f, PORTE_F, x, Y0 + 0.04, x, 1.92 + Math.sqrt(0.53 ** 2 - x * x) - 0.06, 0.035, 0.025, 0.035);
  for (const y of [Y0 + 0.38, 1.7]) boite(f, FER, [-0.12, y, 0.055], 0.72, 0.07, 0.03, { id: ID.fer });
  f.add(G.torus(0.075, 0.016, 3, 8), FER, { p: [0.3, 1.32, 0.075], id: ID.fer, ...T0 });
}

// une face (k : 0 façade +Z, 1 est +X, 2 arrière −Z, 3 ouest −X), dessinée dans son repère puis posée
function face(b, g, ID, k, dessin) {
  const f = new Builder(ID.bois);
  const fg = new Builder(ID.vitre);
  dessin(f, fg);
  const a = (k * Math.PI) / 2;
  const dist = k % 2 ? L / 2 : P / 2;
  const at = { p: [Math.sin(a) * dist, 0, Math.cos(a) * dist], r: [0, a, 0] };
  if (f.parts.length) b.addBuilt(f.build(), at);
  if (fg.parts.length) g.addBuilt(fg.build(), at);
}
// pan de bois du rez (entre Y0 et YS) : sablières basse et haute, poteaux, décharges, lisses
function rez(f, len, { poteaux = [], decharges = [], lisses = [] }, leger = false) {
  const xa = len / 2 - 0.12;
  pl(f, POUTRE, -xa, Y0 + 0.07, xa, Y0 + 0.07, 0.14, 0.07);
  pl(f, POUTRE_F, -xa - 0.12, YS - 0.09, xa + 0.12, YS - 0.09, 0.18, 0.1);
  for (const x of poteaux) pl(f, POUTRE, x, Y0 + 0.14, x, YS - 0.18, 0.13, 0.07);
  for (const [x1, y1, x2, y2] of decharges) pl(f, POUTRE, x1, y1, x2, y2, 0.12, 0.065);
  if (!leger) for (const [x1, x2, y] of lisses) pl(f, POUTRE, x1, y, x2, y, 0.11, 0.065);
}
// pan de bois d'un pignon (triangle de base 2·dw au-dessus de y0, pente k) : poteaux arrêtés sous la
// rive, décharges, lisses, poinçon
function pignon(f, y0, dw, k, { poteaux = [], decharges = [], lisses = [], poincon = null }, leger = false) {
  const toit = (x) => y0 + k * (dw - Math.abs(x)) - 0.08;
  for (const x of poteaux) pl(f, POUTRE, x, y0 + 0.14, x, toit(x + Math.sign(x) * 0.065), 0.13, 0.07);
  for (const [x1, y1, x2, y2] of decharges) pl(f, POUTRE, x1, y1, x2, y2, 0.12, 0.065);
  if (!leger) for (const [x1, x2, y] of lisses) pl(f, POUTRE, x1, y, x2, y, 0.11, 0.065);
  if (poincon != null) pl(f, POUTRE, 0, poincon, 0, toit(0) - 0.02, 0.13, 0.07);
}

// --- lanterne : verre lumineux sous un chapeau pyramidal ; potence murale (dir) ou pendue (dir null) --
function lanterne(b, g, ID, x, y, z, dir) {
  let [cx, cz] = [x, z];
  if (ID.leger) {
    if (dir) [cx, cz] = [x + dir[0] * 0.3, z + dir[1] * 0.3];
    g.add(prisme(rect(0.16, 0.16), 0.22), VITRE, { p: [cx, y - 0.3, cz], ...T0 });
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
  g.add(prisme(rect(0.15, 0.15), 0.21), VITRE, { p: [cx, yl, cz], ...T0 });
  boite(b, FER, [cx, yl - 0.12, cz], 0.18, 0.04, 0.18, { id: ID.fer });
}

// --- tonneau cerclé (profil tourné) et caisse de planches ---------------------------------------------
const FUT = G.lathe([[0.001, 0], [0.25, 0], [0.305, 0.3], [0.25, 0.62], [0.001, 0.62]], 10);
const CERCLE = G.lathe([[0.286, 0.08], [0.29, 0.15]], 10);
const CERCLE2 = G.lathe([[0.29, 0.47], [0.286, 0.54]], 10);
function tonneau(b, x, z, rot = 0) {
  const id = nextId();
  b.add(FUT, TONNEAU, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
  for (const c of [CERCLE, CERCLE2]) b.add(c, FER, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
}
function caisse(b, x, y, z, w, h, d, rot = 0) {
  const id = nextId();
  b.add(prisme(rect(w, d), h), CAISSE, { p: [x, y + h / 2, z], r: [0, rot, 0], id, ...T0 });
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  // deux lattes en croix de Saint-André sur la face avant (dehors : +Z tourné de rot)
  for (const sx of [-1, 1]) {
    const A = [-sx * (w / 2 - 0.05), 0.05, d / 2 + 0.012];
    const B = [sx * (w / 2 - 0.05), h - 0.05, d / 2 + 0.012];
    const t = ([lx, ly, lz]) => [x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c];
    barre(b, CAISSE_F, t(A), t(B), 0.05, 0.025, { id });
  }
}

// --- clôture basse : poteaux et deux lisses -----------------------------------------------------------
function cloture(b, ID, x0, z0, x1, z1, premier = true) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 0.65));
  for (let i = premier ? 0 : 1; i <= n; i++) {
    const [x, z] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
    b.add(prisme(rect(0.1, 0.1), 0.78), POUTRE, { p: [x, 0.39, z], id: ID.cloture, ...T0 });
  }
  for (const y of [0.34, 0.64]) barre(b, POUTRE_F, [x0, y, z0], [x1, y, z1], 0.07, 0.05, { id: ID.cloture });
}

// --- appentis : toit d'un seul pan contre un pignon (sx : côté, −1 ouest, +1 est) ---------------------
function appentis(b, ID, rnd, sx, { z0, z1, haut, ext, poteaux }) {
  const ga = Math.PI / 6;
  const run = ext + 0.15;
  const S = run / Math.cos(ga);
  pan(b, ID, rnd, {
    O: [(sx * L) / 2, haut, 0], s: [sx * Math.cos(ga), -Math.sin(ga), 0], n: [sx * Math.sin(ga), Math.cos(ga), 0],
    S, ux: [z0, z1], rangs: () => [[z0, z1]], rives: [z0, z1], pas: 0.42,
  });
  const xo = poteauX({ sx, ext });
  const yb = haut - Math.tan(ga) * (ext - 0.12) - 0.2;
  // lambourde contre le mur, sablière sur les poteaux
  barre(b, POUTRE_F, [(sx * L) / 2 + sx * 0.06, haut - 0.16, z0], [(sx * L) / 2 + sx * 0.06, haut - 0.16, z1], 0.12, 0.14, { id: ID.bois });
  barre(b, POUTRE_F, [xo, yb, z0 - 0.05], [xo, yb, z1 + 0.05], 0.15, 0.15, { id: ID.bois });
  for (const z of poteaux) {
    b.add(prisme(octo(0.17, 0.17, 0.04), yb), POUTRE, { p: [xo, yb / 2, z], id: ID.bois, ...T0 });
    // aisseliers vers la sablière
    for (const dz of [-1, 1]) {
      if (ID.leger || (dz < 0 && z - 0.3 < z0) || (dz > 0 && z + 0.3 > z1)) continue;
      barre(b, POUTRE, [xo, yb - 0.45, z], [xo, yb - 0.05, z + dz * 0.4], 0.09, 0.09, { id: ID.bois });
    }
    // dé de pierre sous le poteau
    if (!ID.leger) b.add(prisme(octo(0.26, 0.26, 0.05), 0.12), PIERRES[1], { p: [xo, 0.06, z], id: ID.pierre[0], ...T0 });
  }
  return { xo, yb };
}

export function maisonColombages(p) {
  const leger = p.v === 1; // version allégée, pour la vue lointaine
  const rnd = mulberry32(2022);
  const b = new Builder();
  const g = new Builder();
  const ID = {
    mur: b.defaultId, bois: nextId(), toit: [nextId(), nextId()], pierre: [nextId(), nextId()], fer: nextId(),
    vitre: g.defaultId, porte: nextId(), cloture: nextId(), cheminee: [nextId(), nextId()], enseigne: nextId(), leger,
  };

  // --- volumes enduits : corps, comble (prisme triangulaire), pignon sur rue (jusqu'à ZB) ------------
  boite(b, ENDUIT, [0, (0.3 + YS) / 2, 0], L, YS - 0.3, P, { id: ID.mur });
  b.add(profX([[-P / 2, 0], [P / 2, 0], [0, YF - YS]], L - 0.02), ENDUIT, { p: [0, YS, 0], id: ID.mur, ...T0 });
  b.add(profZ([[-WC, 0], [WC, 0], [0, YC - YS]], ZC - ZB), ENDUIT, { p: [0, YS, (ZC + ZB) / 2], id: ID.mur, ...T0 });

  // --- soubassement : un rang de grosses pierres irrégulières, teintes et contours alternés -----------
  const assise = (x0, x1, fixe, enX) => {
    let a = x0;
    let i = 0;
    while (a < x1 - 0.05) {
      const lg = leger ? x1 - a : Math.min(x1 - a, 0.5 + rnd() * 0.3);
      const c = a + lg / 2;
      const h = Y0 + (rnd() - 0.5) * 0.06;
      const d = 0.3 + rnd() * 0.04;
      const col = PIERRES[Math.floor(rnd() * PIERRES.length)];
      const pr = rect(enX ? lg - 0.03 : d, enX ? d : lg - 0.03);
      b.add(prisme(pr, h), col, { p: enX ? [c, h / 2, fixe] : [fixe, h / 2, c], id: ID.pierre[i++ % 2], ...T0 });
      a += lg;
    }
  };
  assise(-L / 2 - 0.12, L / 2 + 0.12, P / 2 + 0.03, true);
  assise(-L / 2 - 0.12, L / 2 + 0.12, -P / 2 - 0.03, true);
  assise(-P / 2 + 0.12, P / 2 - 0.12, L / 2 + 0.03, false);
  assise(-P / 2 + 0.12, P / 2 - 0.12, -L / 2 - 0.03, false);

  // --- poteaux d'angle --------------------------------------------------------------------------------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(prisme(leger ? rect(0.24, 0.24) : octo(0.24, 0.24, 0.06), YS - Y0), POUTRE_F, { p: [(sx * L) / 2, (Y0 + YS) / 2, (sz * P) / 2], id: ID.bois, ...T0 });

  // --- façade (+Z) : porte cintrée, deux fenêtres, lanternes ----------------------------------------
  face(b, g, ID, 0, (f, fg) => {
    rez(f, L, {
      poteaux: [-0.66, 0.66, -1.47, 1.47, -2.43, 2.43],
      decharges: [[-1.41, Y0 + 0.16, -0.72, 1.55], [1.41, Y0 + 0.16, 0.72, 1.55]],
      lisses: [[-2.43, -1.47, 1.3], [1.47, 2.43, 1.3]],
    }, ID.leger);
    for (const sx of [-1, 1]) fenetre(f, fg, sx * 1.95, 1.82, 0.78, 0.86, ID.leger);
    // porte : vantail cintré de planches, couvre-joints, pentures et anneau ; maison praticable : le
    // vantail fixe est replié (triangles nuls, repères des faces gardés), un vantail mobile le remplace
    const k0 = f.parts.length;
    vantailPorte(f, ID);
    const k1 = f.parts.length;
    f.add(G.torus(0.6, 0.065, 4, leger ? 6 : 10, Math.PI), POUTRE, { p: [0, 1.92, 0.04], ...T0 });
    if (leger) return;
    const k2 = f.parts.length;
    ferruresPorte(f, ID);
    replier(f, k0, k1);
    replier(f, k2);
  });
  for (const sx of [-1, 1]) lanterne(b, g, ID, sx * 1.07, 2.25, P / 2 + 0.06, [0, 1]);

  // auvent de la porte : deux pans sur consoles, petit pignon
  const YA = 3.2;
  const EA = 2.55;
  const WA = 1.0;
  const ba = Math.atan2(YA - EA, WA);
  for (const sx of [-1, 1]) {
    pan(b, ID, rnd, {
      O: [0, YA, 0], s: [sx * Math.cos(ba), -Math.sin(ba), 0], n: [sx * Math.sin(ba), Math.cos(ba), 0],
      S: (WA + 0.12) / Math.cos(ba), ux: [P / 2, P / 2 + 0.95], rangs: () => [[P / 2, P / 2 + 0.95]], rives: [P / 2 + 0.95], pas: 0.4,
    });
    barre(b, POUTRE_F, [sx * 0.9, EA - 0.06, P / 2], [sx * 0.9, EA - 0.06, P / 2 + 0.86], 0.12, 0.12, { id: ID.bois });
    barre(b, POUTRE, [sx * 0.9, EA - 0.62, P / 2 + 0.05], [sx * 0.9, EA - 0.1, P / 2 + 0.78], 0.1, 0.1, { id: ID.bois });
  }
  b.add(profZ([[-WA + 0.06, 0], [WA - 0.06, 0], [0, YA - EA - 0.08]], 0.06), ENDUIT, { p: [0, EA, P / 2 + 0.84], id: ID.mur, ...T0 });
  barre(b, POUTRE_F, [-WA, EA - 0.02, P / 2 + 0.88], [WA, EA - 0.02, P / 2 + 0.88], 0.12, 0.12, { id: ID.bois });
  b.add(G.cyl(0.07, 0.07, 0.95, 8), FAITIERE, { p: [0, YA + 0.06, P / 2 + 0.47], r: [Math.PI / 2, 0, 0], id: ID.toit[1], ...T0 });

  // perron : deux marches de pierre
  b.add(prisme(octo(1.7, 0.95, 0.05), 0.19), PIERRES[2], { p: [0, 0.095, P / 2 + 0.52], id: ID.pierre[0], ...T0 });
  b.add(prisme(octo(1.45, 0.5, 0.05), 0.19), PIERRES[0], { p: [0, 0.28, P / 2 + 0.3], id: ID.pierre[1], ...T0 });

  // --- pignon sur rue : pan de bois, fenêtre de comble, consoles de l'encorbellement, épi -------------
  face(b, g, ID, 0, (f, fg) => {
    const dz = ZC - P / 2;
    const fz = new Builder(ID.bois);
    const fzg = new Builder(ID.vitre);
    pl(fz, POUTRE_F, -WC - 0.2, YS + 0.08, WC + 0.2, YS + 0.08, 0.22, 0.1);
    pignon(fz, YS, WC, KC, {
      poteaux: [-0.5, 0.5],
      decharges: [[-1.45, YS + 0.22, -0.6, 4.25], [1.45, YS + 0.22, 0.6, 4.25]],
      lisses: [[-0.5, 0.5, 3.48], [-0.76, 0.76, 4.5]], poincon: 4.55,
    }, ID.leger);
    fenetre(fz, fzg, 0, 3.98, 0.7, 0.76, ID.leger);
    f.addBuilt(fz.build(), { p: [0, 0, dz] });
    fg.addBuilt(fzg.build(), { p: [0, 0, dz] });
    // consoles sous la poutre de jet
    for (const x of [-1.55, -0.62, 0.62, 1.55]) f.add(profX([[0, -0.42], [dz + 0.04, -0.03], [0, -0.03]], 0.13), POUTRE, { p: [x, YS, 0], ...T0 });
  });
  // épi de faîtage
  b.add(G.cyl(0.045, 0.06, 0.42, 8), POUTRE_F, { p: [0, YC + 0.28, ZC + 0.36], id: ID.bois, ...T0 });
  if (!leger) b.add(G.sphere(0.07, 10, 6), POUTRE_F, { p: [0, YC + 0.52, ZC + 0.36], id: ID.bois, ...T0 });

  // --- arrière (−Z) : une fenêtre, décharges, lisses, trappe de cave ---------------------------------
  face(b, g, ID, 2, (f, fg) => {
    rez(f, L, {
      poteaux: [-1.45, 0, 0.98, 1.98],
      decharges: [[-2.8, Y0 + 0.16, -1.52, YS - 0.2], [0.06, YS - 0.2, 0.92, Y0 + 0.16]],
      lisses: [[-1.45, 0, 1.75], [0.98, 1.98, 1.3], [1.98, 2.88, 1.75]],
    }, ID.leger);
    fenetre(f, fg, 1.48, 1.82, 0.74, 0.86, ID.leger);
    // trappe de cave sur le soubassement
    boite(f, CAISSE_F, [2.42, 0.34, 0.27], 0.72, 0.6, 0.12, { id: ID.porte });
    for (const x of [2.24, 2.6]) boite(f, PORTE_F, [x, 0.34, 0.34], 0.04, 0.56, 0.03, { id: ID.porte });
    boite(f, FER, [2.42, 0.5, 0.35], 0.6, 0.06, 0.03, { id: ID.fer });
  });

  // --- pignon ouest (−X) : fenêtre au rez et au comble -----------------------------------------------
  face(b, g, ID, 3, (f, fg) => {
    rez(f, P, {
      poteaux: [-0.52, 0.52, -1.45, 1.45],
      decharges: [[-1.39, Y0 + 0.16, -0.58, YS - 0.2], [1.39, Y0 + 0.16, 0.58, YS - 0.2]],
      lisses: [[-2.18, -1.45, 1.3], [1.45, 2.18, 1.3]],
    }, ID.leger);
    fenetre(f, fg, 0, 1.82, 0.78, 0.86, ID.leger);
    pl(f, POUTRE_F, -P / 2 - 0.1, YS + 0.07, P / 2 + 0.1, YS + 0.07, 0.16, 0.08);
    pignon(f, YS, P / 2, 1, {
      poteaux: [-0.42, 0.42], decharges: [[-1.95, YS + 0.2, -0.5, 4.3], [1.95, YS + 0.2, 0.5, 4.3]],
      lisses: [[-0.42, 0.42, 3.53], [-0.82, 0.82, 4.45]], poincon: 4.5,
    }, ID.leger);
    fenetre(f, fg, 0, 3.98, 0.62, 0.72, ID.leger);
  });

  // --- pignon est (+X) : cheminée au milieu, lanterne devant, fenêtre sous l'appentis -----------------
  face(b, g, ID, 1, (f, fg) => {
    rez(f, P, {
      poteaux: [-0.68, 0.68, 1.1, 1.9],
      decharges: [[-2.12, YS - 0.2, -0.74, Y0 + 0.16]],
      lisses: [[1.1, 1.9, 1.3]],
    }, ID.leger);
    fenetre(f, fg, 1.5, 1.82, 0.66, 0.84, ID.leger);
    pl(f, POUTRE_F, -P / 2 - 0.1, YS + 0.07, P / 2 + 0.1, YS + 0.07, 0.16, 0.08);
    pignon(f, YS, P / 2, 1, { poteaux: [-0.68, 0.68], decharges: [[-1.95, YS + 0.2, -0.74, 4.3], [1.95, YS + 0.2, 0.74, 4.3]] }, ID.leger);
  });
  lanterne(b, g, ID, L / 2 + 0.06, 2.25, 1.5, [1, 0]);

  // cheminée de pierre de fond : assises de deux pierres à joints croisés, couronnement, souche
  const CX = L / 2 + 0.37;
  const CW = 1.1;
  const CD = 0.74;
  const CH = 6.3;
  const nAs = leger ? 5 : 11;
  for (let i = 0; i < nAs; i++) {
    const h = CH / nAs;
    const cut = (i % 2 ? 0.14 : -0.14) + (rnd() - 0.5) * 0.08;
    [[-CW / 2, cut], [cut, CW / 2]].forEach(([z0, z1], j) => {
      const sail = (rnd() - 0.5) * 0.04;
      b.add(prisme(rect(CD + sail, z1 - z0 - 0.025), h - 0.02), CHEMINEE[Math.floor(rnd() * CHEMINEE.length)], { p: [CX + sail / 2, h * (i + 0.5), (z0 + z1) / 2], id: ID.cheminee[(i + j) % 2], ...T0 });
    });
  }
  b.add(prisme(octo(CD + 0.16, CW + 0.16, 0.05), 0.14), CHEMINEE[0], { p: [CX, CH + 0.07, 0], id: ID.cheminee[0], ...T0 });
  b.add(prisme(octo(CD - 0.14, CW - 0.4, 0.05), 0.26), CHEMINEE[2], { p: [CX, CH + 0.27, 0], id: ID.cheminee[1], ...T0 });
  boite(b, '#76695f', [CX, CH + 0.39, 0], CD - 0.32, 0.04, CW - 0.58, { id: ID.fer });

  // --- toit principal : deux pans, le pan avant ouvert sous le pignon sur rue -------------------------
  const a45 = Math.PI / 4;
  const S = (P / 2 + DEB) / Math.cos(a45);
  const [c45, s45] = [Math.cos(a45), Math.sin(a45)];
  pan(b, ID, rnd, {
    O: [0, YF, 0], s: [0, -s45, c45], n: [0, c45, s45], S, ux: [-XT, XT], rives: [-XT, XT],
    rangs: (s) => {
      const hx = (YC - (YF - s * s45)) / KC - 0.15;
      return hx > 0 ? [[-XT, -hx], [hx, XT]] : [[-XT, XT]];
    },
  });
  pan(b, ID, rnd, { O: [0, YF, 0], s: [0, -s45, -c45], n: [0, c45, -s45], S, ux: [-XT, XT], rives: [-XT, XT], rangs: () => [[-XT, XT]] });
  b.add(G.cyl(0.12, 0.12, 2 * XT + 0.1, 8), FAITIERE, { p: [0, YF + 0.07, 0], r: [0, 0, Math.PI / 2], id: ID.toit[1], ...T0 });
  // abouts de la panne faîtière et des pannes sous les rives des pignons
  if (!leger) for (const sx of [-1, 1]) for (const [z, y] of [[0, YF - 0.3], [-1.2, YF - 1.5], [1.2, YF - 1.5]]) {
    if (sx > 0 && z === 0) continue; // derrière la cheminée
    boite(b, POUTRE_F, [sx * (L / 2 + 0.2), y, z], 0.4, 0.16, 0.16, { id: ID.bois });
  }

  // toit du pignon sur rue : deux pans le long de Z, jusqu'à la noue avec le pan avant
  const bc = Math.atan(KC);
  const SC = (WC + 0.35) / Math.cos(bc);
  const ZF = ZC + 0.36;
  for (const sx of [-1, 1]) {
    pan(b, ID, rnd, {
      O: [0, YC, 0], s: [sx * Math.cos(bc), -Math.sin(bc), 0], n: [sx * Math.sin(bc), Math.cos(bc), 0], S: SC, ux: [ZB - 0.12, ZF], rives: [ZF],
      rangs: (s) => {
        const y = YC - s * Math.sin(bc);
        return [[y > YF + ZB ? ZB - 0.12 : YF - y - 0.2, ZF]];
      },
    });
  }
  b.add(G.cyl(0.11, 0.11, ZF - ZB + 0.12, 8), FAITIERE, { p: [0, YC + 0.06, (ZF + ZB - 0.12) / 2], r: [Math.PI / 2, 0, 0], id: ID.toit[1], ...T0 });

  // --- appentis : porche ouest sur deux poteaux, bûcher est contre la cheminée ------------------------
  const ouest = appentis(b, ID, rnd, -1, APPENTIS.ouest);
  const est = appentis(b, ID, rnd, 1, APPENTIS.est);
  lanterne(b, g, ID, ouest.xo, ouest.yb - 0.08, -0.62, null);
  lanterne(b, g, ID, est.xo, est.yb - 0.08, -1.52, null);
  if (!leger) cloture(b, ID, ouest.xo, -2.15, ouest.xo, -1.25, false);

  // --- enseigne en écu sur sa potence, au coin avant ouest ------------------------------------------
  const EZ = P / 2 - 0.3;
  const EX = -L / 2 - 0.75;
  barre(b, POUTRE_F, [-L / 2, 2.72, EZ], [-L / 2 - 1.05, 2.72, EZ], 0.09, 0.09, { id: ID.enseigne });
  barre(b, POUTRE_F, [-L / 2, 2.15, EZ], [-L / 2 - 0.6, 2.69, EZ], 0.07, 0.07, { id: ID.enseigne });
  if (!leger) b.add(G.sphere(0.06, 10, 6), POUTRE_F, { p: [-L / 2 - 1.08, 2.72, EZ], id: ID.enseigne, ...T0 });
  if (!leger) for (const x of [EX + 0.2, EX - 0.2]) barre(b, FER, [x, 2.68, EZ], [x, 2.38, EZ], 0.025, 0.025, { id: ID.fer });
  const ecu = [[-0.3, 0.3], [0.3, 0.3], [0.3, -0.08], [0, -0.36], [-0.3, -0.08]];
  b.add(profZ(ecu, 0.06), POUTRE_F, { p: [EX, 2.06, EZ], id: ID.enseigne, ...T0 });
  b.add(profZ(ecu.map(([x, y]) => [x * 0.84, y * 0.84 + 0.01]), 0.09), CAISSE, { p: [EX, 2.06, EZ], id: nextId(), ...T0 });
  // emblème (des deux côtés) : soleil d'or, disque et cœur plus clair
  if (!leger) for (const sz of [-1, 1]) {
    b.add(G.cyl(0.12, 0.12, 0.03, 12), OR, { p: [EX, 2.08, EZ + sz * 0.05], r: [Math.PI / 2, 0, 0], id: ID.fer, ...T0 });
    b.add(G.cyl(0.05, 0.05, 0.03, 8), '#f6d98a', { p: [EX, 2.08, EZ + sz * 0.065], r: [Math.PI / 2, 0, 0], id: ID.fer, ...T0 });
  }

  // vitres : une pièce derrière le verre (shader des lieux)
  marquerVitres([g], [VITRE]);

  // --- abords : tonneaux, caisses, clôtures, cailloux, touffes ---------------------------------------
  if (leger) return { solid: b, glow: g, obstacles: lire(physique.obstacles, p) };
  tonneau(b, -1.32, P / 2 + 0.68, 0.3);
  caisse(b, -0.95, 0, P / 2 + 0.42, 0.42, 0.38, 0.4, 0.15);
  caisse(b, 1.08, 0, P / 2 + 0.48, 0.5, 0.44, 0.46, -0.2);
  caisse(b, 1.05, 0.44, P / 2 + 0.47, 0.36, 0.3, 0.34, 0.25);
  tonneau(b, 3.38, 2.2, 1.1);
  tonneau(b, -3.62, -1.72, 0.7);
  caisse(b, -3.5, 0, -0.8, 0.5, 0.46, 0.46, 0.4);
  tonneau(b, 3.62, -1.82, 2.0);
  caisse(b, 3.62, 0, -1.08, 0.44, 0.4, 0.42, -0.3);
  cloture(b, ID, -1.75, P / 2 + 0.6, -3.9, P / 2 + 0.6);
  cloture(b, ID, -3.9, P / 2 + 0.6, -3.9, 1.3, false);
  cloture(b, ID, 1.75, P / 2 + 0.6, 3.0, P / 2 + 0.6);
  const caillou = new THREE.IcosahedronGeometry(1, 0);
  for (const [x, z, r] of [[-1.62, 2.62, 0.13], [1.6, 2.62, 0.11], [-2.6, 2.6, 0.12], [2.55, 2.6, 0.14], [-3.25, -2.62, 0.13]]) {
    b.add(caillou, CAILLOUX[Math.floor(rnd() * CAILLOUX.length)], { p: [x, r * 0.35, z], r: [rnd(), rnd() * 3, 0], s: [r * 1.3, r * 0.75, r], id: nextId(), ...T0 });
  }
  for (const [x, z] of [[-2.95, 2.62], [2.98, 2.6], [-0.95, 2.5], [0.95, 2.5], [-3.2, -2.55], [-3.25, 0.7], [3.3, 0.72]]) {
    const id = nextId();
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + rnd();
      b.add(G.cone(0.045, 0.32 + rnd() * 0.12, 3), HERBES[k], { p: [x + Math.cos(a) * 0.06, 0.15, z + Math.sin(a) * 0.06], r: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], id, ...T0 });
    }
  }

  // --- intérieur visitable : porte percée dans le corps enduit (pièce 0), salle, vantail mobile --------
  percer(b, 0, SALLE, 'S');
  const vp = new Builder(ID.bois);
  vantailPorte(vp, ID);
  ferruresPorte(vp, ID);
  const bp = new Builder().addBuilt(vp.build(), { p: [0, 0, P / 2] });
  const G0 = gondPorte(SALLE);
  const interieur = salle(SALLE, { enduit: '#f0dfbe', bois: POUTRE, boisF: POUTRE_F }, mulberry32(7022));
  return {
    solid: b, glow: g, interieur, salle: SALLE,
    portes: [{ geo: vantail(bp, [G0.x, 0, G0.z]), pivot: [G0.x, 0, G0.z], angle: G0.angle, ferme: obstaclesPorteFermee(SALLE, { r: RMUR }) }],
    obstacles: lire(physique.obstacles, p), decks: lire(physique.decks, p), escalade: physique.escalade,
  };
}

export default fiche('BAT-022', 'maison-colombages', 'Maison à colombages', part('maison_colombages', { v: 0 }), {
  variants: [
    { label: 'Détaillée', params: { v: 0 } },
    { label: 'Allégée (au loin)', params: { v: 1 } },
  ],
  // budget accordé par l'utilisateur le 28/11/2026 : 7 000 de près, 2 500 pour la version allégée ;
  // porté à 8 000 le 30/11/2026 (intérieur visitable, accord de l'utilisateur)
  budget: { triangles: 8000, lod: 2500 },
  tags: ['village', 'auberge'],
});

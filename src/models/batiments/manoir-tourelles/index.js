// Manoir aux tourelles (BAT-024), d'après la planche quatre vues fournie le 29/11/2026 : manoir de conte
// asymétrique sur trois niveaux plus les combles. Rez de moellons arrondis à fruit (murs inclinés,
// contreforts en glacis aux angles), étages en pan de bois sur enduit crème en encorbellement (consoles),
// toits d'ardoises bleues retroussés. Trois corps : l'aile gauche (pignon sur rue, galerie fleurie, petite
// porte sous auvent), le grand pignon central en avancée (portail cintré à claveaux, perron de six
// marches entre deux murets, balcon fleuri, fenêtre cintrée de comble) et le corps droit au grand pignon
// latéral (est). Grande tourelle à l'angle avant droit (balcon, flèche élancée à coyau, girouette),
// petite tourelle à l'angle arrière gauche (balconnet) ; cheminées de pierre à chapeau pointu ; galerie
// arrière sur toute la largeur, porte charretière ; loggia et pignon-lucarne à l'ouest ; appentis bleus,
// escaliers en glacis au pied des tourelles, tonneaux, caisses, bûches, pots, lierre. Repère : pied à
// l'origine, façade vers +Z ; cotes dans physique.js.
//
// Aides copiées de la maison au balcon BAT-023 (batiments/maison-balcon/index.js), sans import ni
// changement de ce modèle : pan (ardoises au lieu de tuiles, voliges par rang en option), courber
// (paramétrée par corps), maconnerie (trous des baies), pl, courbe, fenetre (verre lumineux), vantail,
// lanterne, tonneau, appentis (posé sur une face quelconque).
import * as THREE from 'three';
import { Builder, G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { mulberry32 } from '../../../core/random.js';
import { lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import { lierre, mousseTouffes } from '../../kit/lierre.js';
import { marquerVitres } from '../../kit/interieur.js';
import { prisme, rect, octo, plaque, tris, tronc } from '../navire-coque/forme.js';
import physique, {
  NIV, FRUIT, AILE, NEF, CORPS, XN, XA, ZC, TOUR, TOURELLE, PERRON, GALERIES, APPENTIS, planFace,
  CHEMINEES, RAMPES, ABORDS, BANC, DESCENTE, zPerron,
} from './physique.js';
import { pierre, ardoiseFendue, boisPlaque, boisPlein, boisBoite, bloc, blocX, blocZ, locDe, reprendreHasard } from './pieces.js';

// --- palette : douce, aucun noir ------------------------------------------------------------------------
const ENDUIT = '#f3e4c2';
const POUTRE = '#8a5a35';
const POUTRE_F = '#74492b';
const RIVE = '#6b4428'; // planches de rive épaisses, brun foncé
const VOLIGE = '#7c5030';
const ARDOISES = ['#3f6aa3', '#4a76ae', '#5a86bf', '#4470a9', '#527eb7'];
const FAITIERE = '#3f6aa3';
const PIERRES = ['#a99c86', '#b8aa90', '#c4b79e', '#9f9a8c', '#b5a48a'];
const PIERRES_V = ['#c9bca2', '#a8a294', '#bba58a', '#9c9282']; // nuances de plus (de près) : ocre, gris froid
const PIERRES_P = [...PIERRES, ...PIERRES_V];
const MORTIER = '#9f9584'; // mortier gris-brun : les joints creux se lisent
const FER = '#5f554e';
const PORTE = '#8a5a35';
const PORTE_F = '#74492b';
const PLANCHER = '#9a6845';
const LUEUR = '#ffd27e'; // verre lumineux : toutes les fenêtres sont éclairées
const FEUILLES = ['#6f9a3e', '#86ad4f'];
const FLEURS = ['#e58aa0', '#f2c14e', '#f6f1e4', '#b48ad6', '#e8634f'];
const TONNEAU = '#9c6a43';
const CAISSE = '#a8784c';
const BUCHE = '#9a6d45';
const POT = '#c98563';
const T0 = { tint: 0 };
// réaliste coloré (05/12/2026) : soubassement plus sombre, chaînes d'angle en pierre de taille claire,
// volets corail (la couleur vive des façades), plomb des vitraux, paille des ruches, lierre
const PIERRES_S = ['#857c6c', '#8e8573', '#7d776b', '#948a77'];
const CHAINE = ['#cbc0a8', '#c1b49b', '#d2c8b1'];
const VOLET = '#d9735a';
const PLOMB = '#77736f';
const PAILLE = '#d6b25e';
const MIEL = '#eaa93a';
const LIERRE = ['#4c7634', '#5a873b', '#679643', '#456d38', '#76a44c'];
const TIGE = '#6b5a3c';
const ZINC = '#8d969b';
const ENSEIGNE = '#3e7f86'; // fond peint de l'enseigne, bleu-vert
const MOUSSE = new THREE.Color('#5e6c38');
const SUIE = new THREE.Color('#6d6455');
const LICHEN = new THREE.Color('#9aa36e');

// posés par le constructeur : version allégée, hasard du choix des pièces de bois
let LEGER = false;
let RND = mulberry32(2025);

// nuance d'une couleur (une pierre, une ardoise, une planche varie dans sa famille de teinte)
const _hsl = {};
const borne = (v) => Math.min(1, Math.max(0, v));
function nuance(hex, rnd, dh = 0.012, ds = 0.05, dl = 0.045) {
  new THREE.Color(hex).getHSL(_hsl);
  const c = new THREE.Color().setHSL(_hsl.h + (rnd() - 0.5) * 2 * dh, borne(_hsl.s + (rnd() - 0.5) * 2 * ds), borne(_hsl.l + (rnd() - 0.5) * 2 * dl));
  c.base = typeof hex === 'string' ? hex : hex.base; // famille de la couleur : sa matière (matDe)
  return c;
}
// mousse photo (render/builder.js, MATIERES) au pied d'un mur, sur h mètres, jusqu'à la part k
const mousseP = (h = 0.6, k = 0.7) => (x, y) => (y < h ? k * (1 - Math.max(0, y) / h) ** 1.3 : 0);
// salissure causée, peinte dans les couleurs des sommets (repère où y est la hauteur au-dessus du sol) :
// mousse et rejaillissement au pied des murs, sur h mètres, jusqu'à la part k
const pied = (h = 0.6, k = 0.5, vers = MOUSSE) => (c, x, y) => { if (y < h) c.lerp(vers, k * (1 - Math.max(0, y) / h) ** 1.5); };

// moellon w × h en saillie d, dos ouvert contre le mur (z = 0) : une des pierres sculptées dans Blender (pieces.js) ;
// j : irrégularité, au plus 0,01 pour une pierre de taille
const moellon = (w, h, d, rnd, c = 0, j = 0.026) => pierre(w, h, d, rnd, j <= 0.01);
// --- matières procédurales (06/12/2026 ; photos le 05/12) : chaque pièce dure reçoit sa matière, cuite dans Blender
// (render/builder.js, codes 11 à 16), déduite de la famille de sa couleur, et sa place dans cette matière (aLoc,
// pieces.js) ; la pierre prend de la mousse au pied des murs
const MAT_DE = new Map();
const famille = (mat, ...cols) => { for (const c of cols.flat()) MAT_DE.set(c, mat); };
const matDe = (color) => MAT_DE.get(typeof color === 'string' ? color : color?.base) || null;
class BuilderM extends Builder {
  add(geo, color, opts = {}) {
    const mat = 'mat' in opts ? null : matDe(color);
    if (!mat) return super.add(geo, color, opts);
    const pierreuse = mat === 'rocheP' || mat === 'tailleP' || color === MORTIER;
    super.add(geo, color, { ...opts, mat, ...(pierreuse && !('mousse' in opts) ? { mousse: mousseP(0.4, 0.55) } : {}) });
    const g = this.parts[this.parts.length - 1];
    let L = geo.attributes.aLoc?.array;
    if (!L) {
      // enduit : la place dans le modèle, d'un seul tenant ; le reste : la place dans la pièce
      const src = mat === 'enduitP' ? g : geo.index ? geo.toNonIndexed() : geo;
      L = locDe(src.attributes.position.array, { bois: mat === 'cheneP', continu: mat === 'enduitP' });
    }
    g.setAttribute('aLoc', new THREE.BufferAttribute(L, 4));
    return this;
  }

  build() {
    // une pièce sans matière (lierre, fleurs) : place nulle, sans occlusion
    if (this.parts.some((q) => q.attributes.aLoc)) {
      for (const q of this.parts) {
        if (q.attributes.aLoc) continue;
        const L = new Float32Array(q.attributes.position.count * 4);
        for (let i = 3; i < L.length; i += 4) L[i] = 1;
        q.setAttribute('aLoc', new THREE.BufferAttribute(L, 4));
      }
    }
    return super.build();
  }
}
famille('enduitP', ENDUIT, MORTIER);
famille('cheneP', POUTRE, POUTRE_F, RIVE, VOLIGE, PORTE, PORTE_F, PLANCHER, TONNEAU, CAISSE, BUCHE, VOLET, ENSEIGNE, '#a5784c');
famille('rocheP', PIERRES, PIERRES_V, PIERRES_S);
famille('tailleP', CHAINE);
famille('ardoiseP', ARDOISES, FAITIERE);
famille('ferP', FER, ZINC, PLOMB);
const enBois = (col) => !LEGER && matDe(col) === 'cheneP';
// pyramide à base carrée (côté s, hauteur h), sans dessous : clou, chapeau de lanterne
function pyramide(s, h) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const B = [V(-s / 2, 0, -s / 2), V(s / 2, 0, -s / 2), V(s / 2, 0, s / 2), V(-s / 2, 0, s / 2)];
  const T = V(0, h, 0);
  return tris(B.map((q, i) => [q, B[(i + 1) % 4], T, V((q.x + B[(i + 1) % 4].x) / 2, 0.2, (q.z + B[(i + 1) % 4].z) / 2)]));
}

const { YR, Y2, YS } = NIV;
const FR = Math.atan2(FRUIT, YR); // inclinaison du rez

// profil [[z, y]] extrudé le long de X (matrice cyclique : x ← y, y ← z, z ← x du prisme)
const CYC = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
const profX = (pr, len, ouvert = false) => prisme(pr, len, ouvert).clone().applyMatrix4(CYC);
// profil [[x, y]] extrudé le long de Z (épaisseur e)
const profZ = (pr, e) => prisme(pr, e).clone().rotateX(-Math.PI / 2);
// latte : prisme le long de Y sans bouts (ses extrémités butent contre une autre pièce), ouvert au dos si
// ouvert ; mise en cache comme prisme
const LATTES = new Map();
function latte(profil, len, ouvert = false) {
  const cle = JSON.stringify([profil, len, ouvert]);
  if (LATTES.has(cle)) return LATTES.get(cle);
  const h = len / 2;
  const n = profil.length;
  const cx = profil.reduce((a, q) => a + q[0], 0) / n;
  const cz = profil.reduce((a, q) => a + q[1], 0) / n;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const L = [];
  for (let i = 0; i < n - (ouvert ? 1 : 0); i++) {
    const [x0, z0] = profil[i];
    const [x1, z1] = profil[(i + 1) % n];
    const dir = V((x0 + x1) / 2 - cx, 0, (z0 + z1) / 2 - cz);
    L.push([V(x0, -h, z0), V(x1, -h, z1), V(x1, h, z1), dir], [V(x0, -h, z0), V(x1, h, z1), V(x0, h, z0), dir]);
  }
  const g = tris(L);
  LATTES.set(cle, g);
  return g;
}
// dessous d'un rang d'ardoises (repère du pan) : un simple plan tourné vers le bas, w le long des rangs,
// d le long de la pente
const DESSOUS = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2);
// boîte w × h × d centrée en c
const boite = (bld, col, c, w, h, d, o = {}) => bld.add(enBois(col) && Math.min(w, h, d) > 0.035 ? boisBoite(w, h, d, RND) : prisme(rect(w, d), h), col, { p: c, ...T0, ...o });
// barre de section w × d entre deux points
const UP = new THREE.Vector3(0, 1, 0);
function barre(bld, col, A0, B, w, d = w, o = {}) {
  const dir = new THREE.Vector3(B[0] - A0[0], B[1] - A0[1], B[2] - A0[2]);
  const len = dir.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  bld.add(enBois(col) && Math.min(w, d) > 0.075 ? boisPlein(w, len, d, RND) : latte(rect(w, d), len), col, { p: [(A0[0] + B[0]) / 2, (A0[1] + B[1]) / 2, (A0[2] + B[2]) / 2], r: [e.x, e.y, e.z], ...T0, ...o });
}
// planche plaquée sur une face (repère de face : mur en z = z0, dehors vers +Z), dos ouvert ; en version
// allégée (LEGER), section en chevron, lue comme un trait au loin

const chevron = (w, d) => [[w / 2, 0], [0, d], [-w / 2, 0]];
function pl(f, col, x1, y1, x2, y2, w = 0.13, d = 0.07, z0 = 0, id) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  f.add(enBois(col) && w > 0.08 ? boisPlaque(w, len, d, RND) : latte(LEGER ? chevron(w, d) : plaque(w, d), len, true), col, { p: [(x1 + x2) / 2, (y1 + y2) / 2, z0], r: [0, 0, Math.atan2(-(x2 - x1), y2 - y1)], ...T0, ...(id ? { id } : {}) });
}
// décharge courbe (repère de face) : arc de Bézier de P0 à P2 tiré vers C, en n planches qui se chevauchent
function courbe(f, [x0, y0], [xc, yc], [x2, y2], n = 4) {
  const q = (t) => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * xc + t * t * x2, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * yc + t * t * y2];
  if (LEGER) n = 1;
  for (let i = 0; i < n; i++) {
    const [a, c] = [q(Math.max(0, i / n - 0.04)), q(Math.min(1, (i + 1) / n + 0.04))];
    pl(f, POUTRE, a[0], a[1], c[0], c[1], 0.12, 0.065);
  }
}
// pierre plaquée (repère de face) : bloc w × h en saillie d, flancs abattus, dos ouvert contre le mur
const pierreP = (w, d) => [[w / 2, 0], [w / 2 - Math.min(0.06, d * 0.6), d], [-w / 2 + Math.min(0.06, d * 0.6), d], [-w / 2, 0]];
// intervalles moins un intervalle
function moins(ivs, [a, c]) {
  const out = [];
  for (const [p, q] of ivs) {
    if (c <= p || a >= q) { out.push([p, q]); continue; }
    if (a > p + 0.05) out.push([p, a]);
    if (c < q - 0.05) out.push([c, q]);
  }
  return out;
}

// --- toit retroussé : les bouts du toit se relèvent (en u², de rien sous l'égout au plein au faîtage),
// u : distance au milieu du corps le long de son faîtage (axe x ou z), rapportée à la demi-longueur
function courber(geo, { axe, c, demi, y0, y1, k }) {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1.2, Math.max(0, (pos.getY(i) - y0) / (y1 - y0)));
    const u = ((axe === 'x' ? pos.getX(i) : pos.getZ(i)) - c) / demi;
    pos.setY(i, pos.getY(i) + k * u * u * t);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

// --- pan de toit en ardoises --------------------------------------------------------------------------
// Repère du pan : origine O sur le faîtage (sa coordonnée le long de u est nulle), s descend la pente, n
// sort du toit, u = n × s le long des rangs. Les rangs se recouvrent (ardoise en coin : bord bas épais,
// tête fine glissée sous le rang du dessus, sans dessous) et sont coupés en ardoises décalées d'un rang à
// l'autre, de cinq bleus, un peu gauchies, à contours alternés. rangs(s) → intervalles [a, b] couverts, en
// coordonnée monde le long de l'axe de u ; rives : bouts du pan bordés d'une planche de rive ; seg :
// voliges en tronçons (pour suivre la courbure) ; parRang : voliges sous chaque rang (pan coupé).
function pan(dest, ID, rnd, { O, s, n, S, rangs, ux, rives = [], pas = 0.34, tuile = 1.0, e = 0.08, seg = 1, loin = [1.25, 3.0], parRang = false }) {
  const S3 = new THREE.Vector3(...s).normalize();
  const N3 = new THREE.Vector3(...n).normalize();
  const U3 = new THREE.Vector3().crossVectors(N3, S3);
  const sg = Math.sign(U3.x + U3.y + U3.z); // u suit +axe ou −axe
  const uDe = ([a, c]) => [Math.min(a * sg, c * sg), Math.max(a * sg, c * sg)];
  const f = new BuilderM(ID.toit[0]);
  const [ua, ub] = uDe(ux);
  if (!parRang) {
    const lv = (ub - ua) / seg;
    for (let k = 0; k < seg; k++) f.add(DESSOUS(lv + 0.004, S), VOLIGE, { p: [ua + lv * (k + 0.5), -0.005, S / 2], id: ID.bois, ...T0 });
  }
  for (const r of rives) f.add(ID.leger ? latte(rect(0.1, S + 0.06), 0.3) : boisBoite(0.1, 0.3, S + 0.06, RND), RIVE, { p: [r * sg, -0.07, S / 2], id: ID.bois, ...T0 });
  if (ID.leger) [pas, tuile] = loin; // version allégée : rangs et ardoises plus grands
  const nr = Math.ceil(S / pas);
  for (let i = 0; i < nr; i++) {
    const s0 = Math.max(0, i * pas - 0.1);
    const s1 = Math.min(S, (i + 1) * pas);
    if (s1 - s0 < 0.1) continue;
    const prof = [[s1, 0], [s1, e], [s0, 0.022]];
    const dec = (i % 2) * tuile * 0.5;
    for (const iv of rangs((s0 + s1) / 2)) {
      const [a, c] = uDe(iv);
      if (c - a < 0.1) continue;
      if (parRang) f.add(DESSOUS(c - a + 0.02, s1 - s0 + 0.04), VOLIGE, { p: [(a + c) / 2, -0.005, (s0 + s1) / 2], id: ID.bois, ...T0 });
      for (let k = Math.floor((a - dec) / tuile); dec + k * tuile < c; k++) {
        const g0 = Math.max(a, dec + k * tuile + (ID.leger ? 0 : 0.02));
        const g1 = Math.min(c, dec + (k + 1) * tuile - (ID.leger ? 0 : 0.02));
        if (g1 - g0 < 0.1) continue;
        let col = ARDOISES[Math.floor(rnd() * ARDOISES.length)];
        if (ID.leger) {
          f.add(profX(prof, g1 - g0, true), col, { p: [(g0 + g1) / 2, (rnd() - 0.5) * 0.012, 0], r: [0, 0, (rnd() - 0.5) * 0.035 * Math.min(1, 1 / (g1 - g0))], id: ID.toit[(i + k + 64) % 2], ...T0 });
          continue;
        }
        // chaque ardoise a sa nuance ; lichen vers l'égout, surtout au nord (pan tourné vers −Z) ; quelques
        // ardoises décalées (soulevées, de travers)
        col = nuance(col, rnd, 0.012, 0.06, 0.05);
        if (rnd() < (0.015 + 0.07 * (i / nr) * (N3.z < -0.2 ? 1 : 0.35))) col.lerp(LICHEN, 0.3 + rnd() * 0.25);
        const dec2 = rnd() < 0.035;
        f.add(ardoiseFendue(g1 - g0, s1 - s0, e, RND), col, { p: [(g0 + g1) / 2, (rnd() - 0.5) * 0.014 + (dec2 ? 0.025 : 0), s0 + (dec2 ? 0.04 : 0)], r: [dec2 ? -0.06 : 0, 0, (rnd() - 0.5) * (dec2 ? 0.2 : 0.05) * Math.min(1, 1 / (g1 - g0))], id: ID.toit[(i + k + 64) % 2], ...T0 });
      }
    }
  }
  const geo = f.build();
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(U3, N3, S3).setPosition(...O));
  dest.addBuilt(geo);
}

// --- tonneau cerclé (profil tourné, 8 douelles) --------------------------------------------------------
const FUT = G.lathe([[0.001, 0], [0.25, 0], [0.305, 0.3], [0.25, 0.62], [0.001, 0.62]], 8);
const CERCLES = [G.lathe([[0.286, 0.08], [0.29, 0.15]], 8), G.lathe([[0.29, 0.47], [0.286, 0.54]], 8)];
function tonneau(b, x, z, rot = 0) {
  const id = nextId();
  b.add(FUT, TONNEAU, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
  for (const c of CERCLES) b.add(c, FER, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
}
// pot de fleurs (terre cuite) et sa touffe ; bûche (section à cinq pans) ; fleur, feuille de lierre
const POT_G = G.lathe([[0.001, 0], [0.12, 0], [0.17, 0.3], [0.13, 0.3]], 7);
const TOUFFE = G.lathe([[0.15, 0.26], [0.19, 0.42], [0.001, 0.58]], 7);
const PENTA = (r) => Array.from({ length: 5 }, (_, i) => [r * Math.cos((i / 5) * Math.PI * 2), r * Math.sin((i / 5) * Math.PI * 2)]);
const FLEUR = prisme([[0, -0.06], [0.06, 0.035], [-0.06, 0.035]], 0.09);
const FEUILLE = prisme([[0, -0.09], [0.07, 0.03], [-0.07, 0.03]], 0.03);
const EPI = G.lathe([[0.11, 0], [0.09, 0.3], [0.001, 0.64]], 6);
const DIAMANT = (w, h) => [[-w, 0], [0, h], [w, 0], [0, -h * 0.9]];
const CLOU = pyramide(0.038, 0.02);
// ruche de paille côtelée, pot de miel en grès
const RUCHE = G.lathe([[0.001, 0], [0.2, 0], [0.215, 0.04], [0.2, 0.08], [0.208, 0.12], [0.19, 0.16], [0.188, 0.2], [0.16, 0.24], [0.148, 0.27], [0.11, 0.31], [0.075, 0.34], [0.001, 0.36]], 10);
const POT_MIEL = G.lathe([[0.001, 0], [0.06, 0], [0.075, 0.06], [0.07, 0.13], [0.06, 0.15], [0.001, 0.15]], 10);
const ANNEAU = G.torus(0.06, 0.011, 4, 10);

// pose d'une face k (0 façade +Z, 1 est +X, 2 arrière −Z, 3 ouest −X) dessinée dans son repère (x le
// long de la face : x, −z, −x, z du monde ; z vers le dehors), au plan d ; incl : fruit du rez
function poser(dest, f, k, d, incl = 0) {
  if (!f.parts.length) return;
  const geo = f.build();
  if (incl) geo.rotateX(-incl);
  dest.addBuilt(geo, { p: k % 2 ? [d, 0, 0] : [0, 0, d], r: [0, (k * Math.PI) / 2, 0] });
}

// Une géométrie par version, partagée par toutes les poses (18 Mo pour la version fine) ; le mode Création en fait une
// copie avant de repeindre une face (gameplay/faces.js)
const FAITS = new Map();
const fige = (bld) => { const geo = bld.build(); return { parts: [geo], build: () => geo }; };
// portes à fleur de mur, pour l'habillage des bourgs (world/decor/Habillage.js : ni lierre ni pot devant) : façade
// (perron compris), boutique, porte charretière ; côtés 0 façade, 1 est, 2 arrière, 3 ouest, repère de face
const PORTES = [
  { cote: 0, u0: XN - PERRON.w / 2 - 0.35, u1: XN + PERRON.w / 2 + 0.35, v0: 0, v1: 3.7 },
  { cote: 0, u0: -4.1, u1: -3.0, v0: 0, v1: 2.7 },
  { cote: 2, u0: -XN - 1.5, u1: -XN + 1.5, v0: 0, v1: 3.4 },
];
export function manoirTourelles(p) {
  const v = p.v === 1 ? 1 : 0;
  if (!FAITS.has(v)) {
    const { solid, glow } = construire(v === 1);
    const fait = { solid: fige(solid), glow: fige(glow) };
    fait.solid.build().userData.ouvertures = PORTES;
    FAITS.set(v, fait);
  }
  return { ...FAITS.get(v), obstacles: lire(physique.obstacles, p), escalade: physique.escalade };
}

// leger : version allégée, pour la vue lointaine
function construire(leger) {
  LEGER = leger;
  RND = mulberry32(2025);
  reprendreHasard();
  const rnd = mulberry32(2024);
  const b = new BuilderM();
  const g = new BuilderM();
  const ID = {
    mur: b.defaultId, bois: nextId(), toit: [nextId(), nextId()], pierre: [nextId(), nextId()], mortier: nextId(),
    fer: nextId(), porte: nextId(), cheminee: [nextId(), nextId()], balcon: nextId(), fleur: nextId(), volet: nextId(), leger,
  };
  // tout ce qui suit la courbure d'un toit (pignons, combles, pans, lucarnes), par corps
  const BLOCS = {
    A: { axe: 'z', c: (AILE.z0 + AILE.z1) / 2, demi: (AILE.z1 - AILE.z0) / 2 + 0.3, y0: AILE.YS - 0.3, y1: AILE.YF, k: 0.7 },
    N: { axe: 'z', c: (NEF.z0 + NEF.z1) / 2, demi: (NEF.z1 - NEF.z0) / 2 + 0.35, y0: NEF.YS - 0.3, y1: NEF.YF, k: 0.95 },
    C: { axe: 'x', c: XN, demi: CORPS.x1 + 0.35 - XN, y0: CORPS.YS - 0.3, y1: CORPS.YF, k: 0.85 },
  };
  for (const B of Object.values(BLOCS)) [B.h, B.hg] = [new BuilderM(ID.mur), new BuilderM(ID.mur)];
  const { A: hA, N: hN, C: hC } = BLOCS;

  // une face dessinée dans son repère (f : solide, fg : verre lumineux), posée en (k, d)
  const face = (dest, gdest, k, d, dessin, incl = 0) => {
    const f = new BuilderM(ID.bois);
    const fg = new BuilderM(ID.bois);
    dessin(f, fg);
    poser(dest, f, k, d, incl);
    poser(gdest, fg, k, d, incl);
  };

  // --- maçonnerie (repère de face) : assises de moellons à joints croisés sur un fond de mortier, sans
  // pierre devant les baies (trous [xa, xb, ya, yb])
  // De près (05/12/2026) : soubassement d'une assise de gros moellons sombres, puis assises de moellons à
  // vraie échelle (30 à 40 cm de haut, 35 à 80 cm de long), chacun sa nuance, joints creux de 5 cm sur un
  // mortier moussu au pied ; chaînes d'angle en pierre de taille claire, harpées (longue, courte) aux
  // angles vrais (angles : [début, fin]) ; nord : mousse plus haute (face arrière, à l'ombre)
  const maconnerie = (f, x0, x1, y0, y1, hc, L0, trous = [], L1 = L0, { angles = [false, false], nord = false } = {}) => {
    if (leger) return maconnerieLoin(f, x0, x1, y0, y1, hc, L0, trous, L1);
    const hm = nord ? 0.9 : 0.6;
    f.add(prisme(rect(x1 - x0, 0.02), hm), MORTIER, { p: [(x0 + x1) / 2, y0 + hm / 2, 0.01], id: ID.mortier, colorFn: pied(hm, 0.55), ...T0 });
    f.add(prisme(rect(x1 - x0, 0.02), y1 - y0 - hm), MORTIER, { p: [(x0 + x1) / 2, (y0 + hm + y1) / 2, 0.01], id: ID.mortier, ...T0 });
    const HS = 0.5; // soubassement
    const nc = 1 + Math.max(1, Math.round((y1 - y0 - HS) / 0.36));
    const hc0 = (y1 - y0 - HS) / (nc - 1);
    let i = 0;
    let ya = y0;
    for (let j = 0; j < nc; j++) {
      const hh = j === 0 ? HS : hc0;
      const yb = ya + hh;
      let segs = [[x0, x1]];
      for (const [ta, tb, tya, tyb] of trous) if (tyb > ya + 0.04 && tya < yb - 0.04) segs = moins(segs, [ta, tb]);
      const salir = pied(hm, nord ? 0.5 : 0.38);
      // pierre de taille d'une chaîne d'angle, de a à c
      const taille = (a, c) => f.add(moellon(c - a - 0.04, hh - 0.04, 0.12, rnd, 0.025, 0.006), nuance(CHAINE[Math.floor(rnd() * 3)], rnd, 0.01, 0.04, 0.035), { p: [(a + c) / 2, ya + hh / 2, 0], id: ID.pierre[i++ % 2], colorFn: salir, ...T0 });
      for (let [s0, s1] of segs) {
        if (j > 0 && angles[0] && s0 === x0) {
          const q = (j % 2 ? 0.34 : 0.62) + rnd() * 0.06;
          taille(s0, s0 + q);
          s0 += q;
        }
        if (j > 0 && angles[1] && s1 === x1) {
          const q = (j % 2 ? 0.62 : 0.34) + rnd() * 0.06;
          taille(s1 - q, s1);
          s1 -= q;
        }
        let a = s0;
        while (a < s1 - 0.05) {
          let lg = j === 0 ? 0.55 + rnd() * 0.4 : 0.36 + rnd() * 0.44;
          if (a === s0 && j % 2) lg *= 0.6; // joints croisés d'une assise à l'autre
          if (s1 - a - lg < 0.22) lg = s1 - a;
          const S = j === 0 ? PIERRES_S : PIERRES_P;
          const col = nuance(S[Math.floor(rnd() * S.length)], rnd, 0.015, 0.05, 0.05);
          const d = j === 0 ? 0.1 + rnd() * 0.05 : 0.06 + rnd() * 0.05;
          f.add(moellon(lg - 0.05, hh - 0.05 + (rnd() - 0.5) * 0.03, d, rnd), col, { p: [a + lg / 2, ya + hh / 2, 0], id: ID.pierre[i++ % 2], colorFn: salir, ...T0 });
          a += lg;
        }
      }
      ya = yb;
    }
  };
  // version allégée : assises de pierres longues, comme avant le 05/12/2026
  const maconnerieLoin = (f, x0, x1, y0, y1, hc, L0, trous = [], L1 = L0) => {
    f.add(prisme(rect(x1 - x0, 0.02), y1 - y0), MORTIER, { p: [(x0 + x1) / 2, (y0 + y1) / 2, 0.01], id: ID.mortier, ...T0 });
    const nc = Math.max(1, Math.round((y1 - y0) / (leger ? hc * 3 : hc)));
    const hh = (y1 - y0) / nc;
    let i = 0;
    for (let j = 0; j < nc; j++) {
      const [ya, yb] = [y0 + hh * j, y0 + hh * (j + 1)];
      let segs = [[x0, x1]];
      for (const [ta, tb, tya, tyb] of trous) if (tyb > ya + 0.04 && tya < yb - 0.04) segs = moins(segs, [ta, tb]);
      const [lmin, lvar] = j === 1 ? L1 : L0; // deuxième assise : moellons plus courts
      for (const [s0, s1] of segs) {
        let a = s0;
        while (a < s1 - 0.05) {
          let lg = leger ? s1 - a : (lmin + rnd() * lvar) * (j % 2 && a === s0 ? 0.55 : 1);
          if (s1 - a - lg < lmin * 0.5) lg = s1 - a;
          const d = leger ? 0.06 : 0.05 + rnd() * 0.05;
          const hs = hh - 0.045 + (leger ? 0 : (rnd() - 0.5) * 0.03);
          f.add(prisme(pierreP(lg - 0.045, d), hs, true), PIERRES[Math.floor(rnd() * PIERRES.length)], { p: [a + lg / 2, ya + hh / 2, 0], id: ID.pierre[i++ % 2], ...T0 });
          a += lg;
        }
      }
    }
  };
  const rez = (f, x0, x1, trous, o) => maconnerie(f, x0, x1, 0, YR, 0.62, [1.3, 0.9], trous, [0.6, 0.35], o);

  // arc de claveaux en relief (repère de face) : centre (x, yc), rayon intérieur r, largeur e, clé
  // saillante ; piédroits harpés de y0 à la naissance
  const claveaux = (f, x, y0, yc, r, e, nv) => {
    if (leger) nv = 3;
    for (let i = 0; i < nv; i++) {
      const [a0, a1] = [(i / nv) * Math.PI + 0.012, ((i + 1) / nv) * Math.PI - 0.012];
      const cle = i === (nv - 1) / 2;
      // claveaux irréguliers (05/12/2026) : extrados et saillie variables, une nuance chacun
      const r1 = r + e + (cle ? 0.07 : 0) + (leger ? 0 : (rnd() - 0.3) * 0.07);
      const arc = [[r + 0.01, a0], [r1, a0], [r1, a1], [r + 0.01, a1]].map(([rr, a]) => [x + rr * Math.cos(a), yc + rr * Math.sin(a)]);
      const col = leger ? PIERRES[(i + 2) % 5] : nuance(CHAINE[i % 3], rnd, 0.01, 0.05, 0.05);
      const ep = (cle ? 0.2 : 0.15) + (leger ? 0 : (rnd() - 0.5) * 0.04);
      f.add(leger ? profZ(arc, ep) : blocZ(arc, ep, 0.022), col, { p: [0, 0, ep / 2], id: ID.pierre[i % 2], ...T0 });
    }
    const nj = leger ? 1 : 4;
    for (const sx of [-1, 1]) for (let j = 0; j < nj; j++) {
      const w = leger ? 0.3 : (j + (sx > 0 ? 1 : 0)) % 2 ? 0.25 : 0.36;
      const hj = (yc - y0) / nj;
      if (leger) f.add(prisme(pierreP(w - 0.03, 0.13), hj - 0.035, true), PIERRES[(j + 1) % 5], { p: [x + sx * (r + 0.01 + w / 2), y0 + hj * (j + 0.5), 0], id: ID.pierre[(j + (sx > 0 ? 1 : 0)) % 2], ...T0 });
      else f.add(moellon(w - 0.035, hj - 0.04, 0.14, rnd, 0.025, 0.008), nuance(CHAINE[j % 3], rnd, 0.01, 0.04, 0.04), { p: [x + sx * (r + 0.01 + w / 2), y0 + hj * (j + 0.5), 0], id: ID.pierre[(j + (sx > 0 ? 1 : 0)) % 2], colorFn: pied(0.6, 0.3), ...T0 });
    }
  };

  // --- baies (repère de face) ---------------------------------------------------------------------------
  // jardinière fleurie (sous une fenêtre ou sur une main courante, en saillie z)
  const jardiniere = (f, x, y, w, z = 0) => {
    if (leger) return;
    boite(f, POUTRE, [x, y, 0.12 + z], w, 0.15, 0.2, { id: ID.bois });
    f.add(profX([[0.03, 0], [0.21, 0], [0.17, 0.09], [0.07, 0.09]], w - 0.08), FEUILLES[0], { p: [x, y + 0.07, z], id: ID.fleur, ...T0 });
    // fleurs serrées de plusieurs couleurs
    const nf = Math.max(3, Math.round(w / 0.11));
    for (let i = 0; i < nf; i++) f.add(FLEUR, nuance(FLEURS[Math.floor(rnd() * FLEURS.length)], rnd, 0.02, 0.05, 0.05), { p: [x - w / 2 + 0.04 + ((w - 0.08) * (i + 0.5)) / nf, y + 0.16 + rnd() * 0.06, 0.12 + z + (rnd() - 0.5) * 0.1], r: [rnd() * 0.6, i * 1.3, 0], id: ID.fleur, ...T0 });
  };
  // fenêtre : verre lumineux, linteau, appui, chambranle, croisée ; jardinière en option
  // De près (05/12/2026) : embrasure de 15 cm (linteau et jambages profonds), appui saillant, croisée de
  // bois, petits carreaux sertis de plomb ; volets corail à pentures en option
  const fenetre = (f, fg, x, yc, w, h, { fleurs = false, croisee = true, volets = false } = {}) => {
    fg.add(new THREE.PlaneGeometry(w - 0.04, h - 0.04), LUEUR, { p: [x, yc, 0.012], ...T0 });
    if (leger) {
      pl(f, POUTRE_F, x - w / 2 - 0.08, yc - h / 2 - 0.04, x + w / 2 + 0.08, yc - h / 2 - 0.04, 0.09, 0.12);
      return;
    }
    pl(f, POUTRE, x - w / 2 - 0.1, yc + h / 2 + 0.05, x + w / 2 + 0.1, yc + h / 2 + 0.05, 0.12, 0.15);
    for (const sx of [-1, 1]) pl(f, POUTRE, x + sx * (w / 2 + 0.035), yc - h / 2, x + sx * (w / 2 + 0.035), yc + h / 2, 0.075, 0.15);
    pl(f, POUTRE_F, x - w / 2 - 0.12, yc - h / 2 - 0.045, x + w / 2 + 0.12, yc - h / 2 - 0.045, 0.1, 0.2);
    if (croisee) {
      pl(f, POUTRE_F, x, yc - h / 2, x, yc + h / 2, 0.05, 0.06);
      pl(f, POUTRE_F, x - w / 2, yc + h * 0.18, x + w / 2, yc + h * 0.18, 0.045, 0.06);
    }
    // plomb : un montant au milieu de chaque battant, des traverses tous les 18 cm environ
    for (const sx of [-1, 1]) pl(f, PLOMB, x + sx * w / 4, yc - h / 2, x + sx * w / 4, yc + h / 2, 0.016, 0.022, 0, ID.fer);
    const nt = Math.max(1, Math.round(h / 0.18) - 1);
    for (let i = 1; i <= nt; i++) {
      const y = yc - h / 2 + (h * i) / (nt + 1);
      if (Math.abs(y - (yc + h * 0.18)) > 0.05) pl(f, PLOMB, x - w / 2, y, x + w / 2, y, 0.016, 0.022, 0, ID.fer);
    }
    if (volets) for (const sx of [-1, 1]) volet(f, x + sx * (w / 2 + 0.11 + (w / 2 + 0.03) / 2), yc, w / 2 + 0.03, h + 0.06, sx);
    if (fleurs) jardiniere(f, x, yc - h / 2 - 0.15, w + 0.14);
  };
  // volet ouvert contre le mur (sx : côté), deux planches nuancées, deux pentures de fer côté gond
  const volet = (f, xv, yc, vw, vh, sx) => {
    for (const k of [-1, 1]) pl(f, nuance(VOLET, rnd, 0.01, 0.05, 0.04), xv + (k * vw) / 4, yc - vh / 2, xv + (k * vw) / 4, yc + vh / 2, vw / 2 - 0.012, 0.035, 0.075, ID.volet);
    for (const yy of [yc - vh * 0.32, yc + vh * 0.32]) pl(f, FER, xv - sx * vw * 0.52, yy, xv + sx * vw * 0.36, yy, 0.04, 0.014, 0.11, ID.fer);
  };
  // fenêtre du rez, dans la pierre : piédroits et linteau de pierre de taille, appui saillant, barreaux
  const fenetreRez = (f, fg, x, y0, w, h) => {
    fg.add(new THREE.PlaneGeometry(w, h), LUEUR, { p: [x, y0 + h / 2, 0.015], ...T0 });
    if (leger) return;
    for (const sx of [-1, 1]) for (let j = 0; j < 2; j++) {
      const lw = (j + (sx > 0 ? 1 : 0)) % 2 ? 0.2 : 0.3;
      f.add(moellon(lw - 0.03, h / 2 - 0.03, 0.13, rnd, 0.022, 0.005), nuance(CHAINE[j], rnd, 0.01, 0.04, 0.04), { p: [x + sx * (w / 2 + lw / 2), y0 + (h / 2) * (j + 0.5), 0], id: ID.pierre[j], ...T0 });
    }
    f.add(moellon(w + 0.5, 0.26, 0.14, rnd, 0.025, 0.005), nuance(CHAINE[2], rnd), { p: [x, y0 + h + 0.13, 0], id: ID.pierre[1], ...T0 });
    f.add(moellon(w + 0.36, 0.12, 0.2, rnd, 0.02, 0.004), nuance(CHAINE[1], rnd), { p: [x, y0 - 0.06, 0], id: ID.pierre[0], ...T0 });
    for (let i = 1; i <= 3; i++) barre(f, FER, [x - w / 2 + (w * i) / 4, y0, 0.06], [x - w / 2 + (w * i) / 4, y0 + h, 0.06], 0.025, 0.025, { id: ID.fer });
    barre(f, FER, [x - w / 2, y0 + h * 0.55, 0.075], [x + w / 2, y0 + h * 0.55, 0.075], 0.04, 0.02, { id: ID.fer });
  };
  // fenêtre cintrée (pied y0, hauteur h sous la clé) : verre en plein cintre, chambranle et arc de
  // planches, appui, meneau
  const fenetreC = (f, fg, x, y0, w, h, simple = false) => {
    const r = w / 2;
    const ya = y0 + h - r;
    const sh = new THREE.Shape();
    sh.moveTo(x - r + 0.02, y0);
    sh.lineTo(x + r - 0.02, y0);
    for (let i = 0; i <= 6; i++) sh.lineTo(x + (r - 0.02) * Math.cos((i / 6) * Math.PI), ya + (r - 0.02) * Math.sin((i / 6) * Math.PI));
    fg.add(new THREE.ShapeGeometry(sh), LUEUR, { p: [0, 0, 0.012], ...T0 });
    pl(f, POUTRE_F, x - r - 0.1, y0 - 0.04, x + r + 0.1, y0 - 0.04, 0.09, 0.12);
    if (leger) return;
    if (!simple) for (const sx of [-1, 1]) pl(f, POUTRE, x + sx * (r + 0.03), y0, x + sx * (r + 0.03), ya + 0.02, 0.08, 0.07);
    const na = simple ? 2 : 3;
    for (let i = 0; i < na; i++) {
      const [a0, a1] = [(i / na) * Math.PI - 0.06, ((i + 1) / na) * Math.PI + 0.06];
      pl(f, POUTRE, x + (r + 0.03) * Math.cos(a0), ya + (r + 0.03) * Math.sin(a0), x + (r + 0.03) * Math.cos(a1), ya + (r + 0.03) * Math.sin(a1), 0.08, 0.07);
    }
    if (!simple) pl(f, POUTRE_F, x, y0, x, ya + r * 0.9, 0.045, 0.05);
  };
  // porte de planches (rectangulaire ou cintrée) : vantail, couvre-joints, pentures, anneau ; à deux
  // vantaux (double) : joint médian, pentures de chaque côté, deux anneaux
  const vantail = (f, x, y0, w, ht, cintre = false, double = false, ferrure = false) => {
    const r = w / 2;
    const yc = y0 + ht - (cintre ? r : 0);
    if (leger && w < 1) cintre = false;
    const haut = cintre ? Array.from({ length: 9 }, (_, i) => [x + r * Math.cos((i / 8) * Math.PI), yc + r * Math.sin((i / 8) * Math.PI)]) : [[x + r, yc], [x - r, yc]];
    f.add(profZ([[x - r, y0], [x + r, y0], ...haut], leger ? 0.06 : 0.03), leger ? PORTE : PORTE_F, { p: [0, 0, leger ? 0.03 : 0.015], id: ID.porte, ...T0 });
    if (leger) return;
    // planches de chêne une à une (06/12/2026), arêtes abattues, joints creux sur le fond sombre
    const np = Math.max(4, 2 * Math.round(w / 0.36));
    for (let i = 0; i < np; i++) {
      const [xa, xb] = [-r + (w * i) / np + 0.004, -r + (w * (i + 1)) / np - 0.004];
      const top = (dx) => (cintre ? yc + Math.sqrt(Math.max(0, r * r - dx * dx)) : yc);
      const ar = cintre ? [0, 0.35, 0.7, 1].map((t) => [x + xb + (xa - xb) * t, Math.max(y0 + 0.1, top(xb + (xa - xb) * t))]) : [[x + xb, yc], [x + xa, yc]];
      f.add(blocZ([[x + xa, y0], [x + xb, y0], ...ar], 0.045, 0.009), nuance(PORTE, rnd, 0.008, 0.05, 0.035), { p: [0, 0, 0.0375 + (rnd() - 0.5) * 0.006], id: ID.porte, ...T0 });
    }
    for (const dx of double ? [0] : []) {
      const top = cintre ? yc + Math.sqrt(r * r - dx * dx) - 0.06 : yc - 0.04;
      pl(f, PORTE_F, x + dx, y0 + 0.07, x + dx, top, dx === 0 && double ? 0.07 : 0.035, 0.03, 0.06);
    }
    for (const y of [y0 + 0.35, y0 + ht - (cintre ? r + 0.05 : 0.3)]) {
      if (double) for (const sx of [-1, 1]) barre(f, FER, [x + sx * w * 0.04, y, 0.08], [x + sx * w * 0.44, y, 0.08], 0.07, 0.03, { id: ID.fer });
      else barre(f, FER, [x - 0.44 * w, y, 0.075], [x + 0.28 * w, y, 0.075], 0.07, 0.03, { id: ID.fer });
      // portes du rez (05/12/2026) : clous à tête pointe de diamant le long des pentures
      if (ferrure) for (let i = 0; i < (double ? 6 : 3); i++) {
        const xx = double ? x + (i < 3 ? -1 : 1) * w * (0.12 + 0.13 * (i % 3)) : x - 0.36 * w + i * 0.27 * w;
        f.add(CLOU, FER, { p: [xx, y, 0.093], r: [Math.PI / 2, 0, 0], id: ID.fer, ...T0 });
      }
    }
    if (!ferrure) return;
    // heurtoir : anneau de fer pendu à une platine ; entrée de serrure
    const xh = double ? x + w * 0.14 : x + 0.27 * w;
    const yh = y0 + Math.min(1.2, ht * 0.5);
    boite(f, FER, [xh, yh + 0.07, 0.072], 0.08, 0.1, 0.02, { id: ID.fer });
    f.add(ANNEAU, FER, { p: [xh, yh, 0.1], id: ID.fer, ...T0 });
    boite(f, FER, [double ? x - w * 0.12 : x + 0.3 * w, yh - 0.2, 0.072], 0.06, 0.12, 0.015, { id: ID.fer });
  };

  // --- pan de bois (repère de face) -----------------------------------------------------------------------
  // solivage sous l'encorbellement et ses consoles, sablière basse, plancher du second, sablière haute
  // (yH), poteaux d'angle
  const panDeBois = (f, x0, x1, yH, { consoles = true } = {}) => {
    const len = x1 - x0;
    const xm = (x0 + x1) / 2;
    if (!leger) boite(f, POUTRE_F, [xm, YR - 0.05, -0.12], len, 0.1, 0.26, { id: ID.bois });
    pl(f, POUTRE, x0, YR + 0.08, x1, YR + 0.08, 0.16, 0.07);
    if (Y2 < yH - 0.3) pl(f, POUTRE_F, x0 - 0.05, Y2, x1 + 0.05, Y2, 0.2, 0.09);
    pl(f, POUTRE_F, x0 - 0.08, yH - 0.06, x1 + 0.08, yH - 0.06, 0.18, 0.09);
    for (const x of [x0 + 0.07, x1 - 0.07]) pl(f, POUTRE, x, YR + 0.15, x, yH - 0.12, 0.14, 0.07);
    if (consoles && !leger) {
      const n = Math.max(1, Math.round(len / 2.6));
      for (let i = 0; i <= n; i++) {
        const x = x0 + 0.25 + ((len - 0.5) * i) / n;
        barre(f, POUTRE_F, [x, YR - 0.55, -0.21], [x, YR - 0.07, -0.02], 0.13, 0.13, { id: ID.bois });
      }
    }
  };
  const poteaux = (f, xs, y0, y1) => { if (!leger) for (const x of xs) pl(f, POUTRE, x, y0, x, y1, 0.13, 0.07); };
  const croix = (f, xa, xb, y0, y1) => {
    if (leger) return;
    pl(f, POUTRE, xa, y0, xb, y1, 0.11, 0.065);
    pl(f, POUTRE, xa, y1, xb, y0, 0.11, 0.065);
  };
  // pignon : poinçon sous le faîtage, décharges courbes de part et d'autre
  const pignon = (f, xc, ys, yf, demi, { poincon = true, courbes = true } = {}) => {
    if (poincon && !leger) pl(f, POUTRE, xc, yf - 1.25, xc, yf - 0.12, 0.13, 0.07);
    if (courbes) for (const sx of [-1, 1]) courbe(f, [xc + sx * (demi - 0.3), ys + 0.1], [xc + sx * (demi * 0.45), ys + 0.35], [xc + sx * 0.3, ys + (yf - ys) * 0.55]);
  };
  // épi de faîtage (profil tourné)
  const epi = (dest, x, y, z) => { if (!leger) dest.add(EPI, POUTRE_F, { p: [x, y, z], id: ID.bois, ...T0 }); };

  // --- volumes enduits et combles ----------------------------------------------------------------------
  for (const K of [AILE, NEF, CORPS]) {
    boite(b, ENDUIT, [(K.x0 + K.x1) / 2, (YR + K.YS) / 2, (K.z0 + K.z1) / 2], K.x1 - K.x0, K.YS - YR, K.z1 - K.z0, { id: ID.mur });
    const i = FRUIT + 0.04;
    boite(b, ENDUIT, [(K.x0 + K.x1) / 2, YR / 2, (K.z0 + K.z1) / 2], K.x1 - K.x0 - 2 * i, YR, K.z1 - K.z0 - 2 * i, { id: ID.mur });
  }
  // combles : seuls les murs des pignons (les pans du toit ferment le volume ; la courbure, linéaire sur
  // la hauteur d'un pignon, le garde plan)
  for (const [K, B] of [[AILE, hA], [NEF, hN]]) {
    const xc = (K.x0 + K.x1) / 2;
    const pr = [[K.x0, K.YS - 0.4], [K.x1, K.YS - 0.4], [K.x1, K.YS], [xc, K.YF], [K.x0, K.YS]];
    for (const z of [K.z0 + 0.03, K.z1 - 0.03]) B.h.add(profZ(pr, 0.06), ENDUIT, { p: [0, 0, z], id: ID.mur, ...T0 });
  }
  hC.h.add(profX([[CORPS.z0, CORPS.YS - 0.4], [CORPS.z1, CORPS.YS - 0.4], [CORPS.z1, CORPS.YS], [ZC, CORPS.YF], [CORPS.z0, CORPS.YS]], 0.06), ENDUIT, { p: [CORPS.x1 - 0.03, 0, 0], id: ID.mur, ...T0 });

  // --- toits ---------------------------------------------------------------------------------------------
  const tN = (NEF.YF - NEF.YS) / ((NEF.x1 - NEF.x0) / 2);
  const tC = (CORPS.YF - CORPS.YS) / ((CORPS.z1 - CORPS.z0) / 2);
  const tA = (AILE.YF - AILE.YS) / ((AILE.x1 - AILE.x0) / 2);
  const [An, Ac, Aa] = [Math.atan(tN), Math.atan(tC), Math.atan(tA)];
  const PAS = 0.3;
  const TUILE = 0.8;
  // grand pignon : deux pans, le droit coupé sous le toit du corps droit (noues)
  {
    const D = 0.35;
    const [za, zb] = [NEF.z0 - D, NEF.z1 + D];
    const S = ((NEF.x1 - NEF.x0) / 2 + D) / Math.cos(An);
    const [c, s] = [Math.cos(An), Math.sin(An)];
    pan(hN.h, ID, rnd, { O: [XN, NEF.YF, 0], s: [-c, -s, 0], n: [-s, c, 0], S, ux: [za, zb], rives: [za, zb], rangs: () => [[za, zb]], seg: leger ? 3 : 6, pas: PAS, tuile: TUILE });
    pan(hN.h, ID, rnd, {
      O: [XN, NEF.YF, 0], s: [c, -s, 0], n: [s, c, 0], S, ux: [za, zb], rives: [za, zb], parRang: true, pas: PAS, tuile: TUILE,
      rangs: (sv) => {
        const hz = (CORPS.YF - (NEF.YF - sv * s)) / tC - 0.1;
        return hz > 0 ? moins([[za, zb]], [ZC - hz, ZC + hz]) : [[za, zb]];
      },
    });
    const nf = leger ? 3 : 6;
    const lf = (zb - za) / nf;
    for (let i = 0; i < nf; i++) hN.h.add(profZ(DIAMANT(0.13, 0.11), lf + 0.01), FAITIERE, { p: [XN, NEF.YF + 0.08, za + lf * (i + 0.5)], id: ID.toit[1], ...T0 });
    if (!leger) {
      const xr = XN + (NEF.YF - CORPS.YF) / tN;
      for (const zz of [CORPS.z1 + 0.05, CORPS.z0 - 0.05]) barre(hN.h, FAITIERE, [NEF.x1 + 0.05, NEF.YS + 0.06, zz], [xr, CORPS.YF + 0.05, ZC], 0.2, 0.12, { id: ID.toit[1] });
    }
    epi(hN.h, XN, NEF.YF + 0.12, zb - 0.1);
    epi(hN.h, XN, NEF.YF + 0.12, za + 0.1);
  }
  // corps droit : deux pans, coupés sous le grand pignon ; rive au pignon est
  const xCb = CORPS.x1 + 0.35;
  {
    const S = ((CORPS.z1 - CORPS.z0) / 2 + 0.35) / Math.cos(Ac);
    const [c, s] = [Math.cos(Ac), Math.sin(Ac)];
    const coupe = (sv) => [[XN + (NEF.YF - (CORPS.YF - sv * s)) / tN - 0.12, xCb]];
    pan(hC.h, ID, rnd, { O: [0, CORPS.YF, ZC], s: [0, -s, c], n: [0, c, s], S, ux: [XN, xCb], rives: [xCb], rangs: coupe, parRang: true, pas: PAS, tuile: TUILE });
    pan(hC.h, ID, rnd, { O: [0, CORPS.YF, ZC], s: [0, -s, -c], n: [0, c, -s], S, ux: [XN, xCb], rives: [xCb], rangs: coupe, parRang: true, pas: PAS, tuile: TUILE });
    const x0 = XN + (NEF.YF - CORPS.YF) / tN;
    const nf = leger ? 2 : 3;
    const lf = (xCb - x0) / nf;
    for (let i = 0; i < nf; i++) hC.h.add(profX(DIAMANT(0.13, 0.11), lf + 0.01), FAITIERE, { p: [x0 + lf * (i + 0.5), CORPS.YF + 0.08, ZC], id: ID.toit[1], ...T0 });
    epi(hC.h, xCb - 0.1, CORPS.YF + 0.12, ZC);
  }
  // aile : deux pans ; l'ouest coupé au droit du pignon-lucarne
  const LUC_A = { z: 0, w: 1.3 };
  {
    const D = 0.3;
    const [za, zb] = [AILE.z0 - D, AILE.z1 + D];
    const S = ((AILE.x1 - AILE.x0) / 2 + D) / Math.cos(Aa);
    const [c, s] = [Math.cos(Aa), Math.sin(Aa)];
    pan(hA.h, ID, rnd, {
      O: [XA, AILE.YF, 0], s: [-c, -s, 0], n: [-s, c, 0], S, ux: [za, zb], rives: [za, zb], parRang: true, pas: PAS, tuile: TUILE,
      rangs: (sv) => (sv * c > (AILE.x1 - AILE.x0) / 2 - 0.25 ? moins([[za, zb]], [LUC_A.z - LUC_A.w / 2 - 0.04, LUC_A.z + LUC_A.w / 2 + 0.04]) : [[za, zb]]),
    });
    pan(hA.h, ID, rnd, { O: [XA, AILE.YF, 0], s: [c, -s, 0], n: [s, c, 0], S, ux: [za, zb], rives: [za, zb], rangs: () => [[za, zb]], seg: leger ? 2 : 5, pas: PAS, tuile: TUILE });
    const nf = leger ? 2 : 5;
    const lf = (zb - za) / nf;
    for (let i = 0; i < nf; i++) hA.h.add(profZ(DIAMANT(0.12, 0.1), lf + 0.01), FAITIERE, { p: [XA, AILE.YF + 0.07, za + lf * (i + 0.5)], id: ID.toit[1], ...T0 });
    epi(hA.h, XA, AILE.YF + 0.1, zb - 0.1);
  }

  // --- lucarne (dans le repère d'un pan : faîtage en z = 0 à YFp, pente tP vers +z ; front en z = ZD) ---
  const lucarne = (B, { p: P0, r: R0, YFp, tP, ZD, WD, yd0, ybas, ypied, cintre = false }) => {
    const L = new BuilderM(ID.bois);
    const Lg = new BuilderM(ID.bois);
    const yd1 = yd0 + WD / 2 + 0.1;
    boite(L, ENDUIT, [0, (ybas + yd0) / 2, ZD - 0.55], WD, yd0 - ybas, 1.1, { id: ID.mur });
    L.add(profZ([[-WD / 2, 0], [WD / 2, 0], [0, yd1 - yd0]], ZD - 0.15), ENDUIT, { p: [0, yd0, (ZD + 0.15) / 2], id: ID.mur, ...T0 });
    const fz = new BuilderM(ID.bois);
    const fzg = new BuilderM(ID.bois);
    for (const sx of [-1, 1]) pl(fz, POUTRE_F, sx * (WD / 2 - 0.06), ypied, sx * (WD / 2 - 0.06), yd0, 0.12, 0.07);
    pl(fz, POUTRE_F, -WD / 2, yd0 - 0.05, WD / 2, yd0 - 0.05, 0.12, 0.08);
    const ww = Math.min(0.6, WD - 0.4);
    if (cintre) fenetreC(fz, fzg, 0, ypied + 0.75, ww, yd0 - ypied - 1.0);
    else fenetre(fz, fzg, 0, (ypied + yd0) / 2, ww, yd0 - ypied - 0.35);
    L.addBuilt(fz.build(), { p: [0, 0, ZD] });
    Lg.addBuilt(fzg.build(), { p: [0, 0, ZD] });
    const bd = Math.PI / 4;
    for (const sx of [-1, 1]) {
      pan(L, ID, rnd, {
        O: [0, yd1, 0], s: [sx * Math.cos(bd), -Math.sin(bd), 0], n: [sx * Math.sin(bd), Math.cos(bd), 0],
        S: (WD / 2 + 0.16) / Math.cos(bd), ux: [0.1, ZD + 0.22], rives: [ZD + 0.22], pas: 0.28, tuile: 0.5, parRang: true,
        rangs: (sv) => [[Math.max(0.1, (YFp - (yd1 - sv * Math.sin(bd))) / tP - 0.12), ZD + 0.22]],
      });
    }
    if (!leger) for (const sx of [-1, 1]) {
      const ye = yd1 - (WD / 2 + 0.16);
      barre(L, FAITIERE, [sx * (WD / 2 + 0.16), ye + 0.1, (YFp - ye) / tP], [0, yd1 + 0.02, (YFp - yd1) / tP], 0.17, 0.16, { id: ID.toit[1] });
    }
    const zf = (YFp - yd1) / tP;
    L.add(profZ(DIAMANT(0.09, 0.08), ZD + 0.22 - zf), FAITIERE, { p: [0, yd1 + 0.05, (ZD + 0.22 + zf) / 2], id: ID.toit[1], ...T0 });
    B.h.addBuilt(L.build(), { p: P0, r: R0 });
    B.hg.addBuilt(Lg.build(), { p: P0, r: R0 });
  };
  // lucarne à petit pignon sur le pan avant du corps droit
  lucarne(hC, { p: [2.62, 0, ZC], r: [0, 0, 0], YFp: CORPS.YF, tP: tC, ZD: 2.4, WD: 1.0, yd0: 10.2, ybas: 8.8, ypied: CORPS.YF - 2.4 * tC + 0.05 });
  // pignon-lucarne de l'aile, à l'ouest, dans le plan du mur
  lucarne(hA, { p: [XA, 0, LUC_A.z], r: [0, -Math.PI / 2, 0], YFp: AILE.YF, tP: tA, ZD: (AILE.x1 - AILE.x0) / 2, WD: LUC_A.w, yd0: 8.15, ybas: AILE.YS - 0.6, ypied: AILE.YS - 0.85, cintre: true });

  // --- appentis : toit d'un seul pan contre une face (repère de face), poteaux à aisseliers ------------
  const appentis = (f, { a, b: bb, haut, ext, poteaux: pts }, posts = true) => {
    const ga = Math.PI / 6;
    const zw = haut < YR ? -(FRUIT * haut) / YR : 0; // mur incliné du rez à cette hauteur
    pan(f, ID, rnd, {
      O: [0, haut, zw], s: [0, -Math.sin(ga), Math.cos(ga)], n: [0, Math.cos(ga), Math.sin(ga)],
      S: (ext + 0.15 - zw) / Math.cos(ga), ux: [a, bb], rangs: () => [[a, bb]], rives: [a, bb], pas: 0.3, tuile: 0.55,
    });
    const zo = ext - 0.12;
    const yb = haut - Math.tan(ga) * (zo - zw) - 0.2;
    barre(f, POUTRE_F, [a, haut - 0.16, zw + 0.05], [bb, haut - 0.16, zw + 0.05], 0.12, 0.14, { id: ID.bois });
    if (!posts) return yb;
    barre(f, POUTRE_F, [a - 0.05, yb, zo], [bb + 0.05, yb, zo], 0.15, 0.15, { id: ID.bois });
    for (const x of pts) {
      barre(f, POUTRE, [x, 0, zo], [x, yb, zo], 0.16, 0.16, { id: ID.bois });
      if (!leger) barre(f, POUTRE, [x, yb - 0.45, zo], [x, yb - 0.05, zo - 0.38], 0.09, 0.09, { id: ID.bois });
    }
    return yb;
  };

  // --- galerie de bois (repère de face) : plancher, solives sur aisseliers, poteaux, main courante, lisse
  // basse et balustres espacés (garde-corps plein en version allégée)
  const galerie = (f, { a, b: bb, y, ext }, { cotes = [true, true], aiss = null, pas = 0.42 } = {}) => {
    const len = bb - a;
    const xm = (a + bb) / 2;
    const nPl = leger ? (len < 1.8 ? 1 : 2) : Math.max(2, Math.round(ext / 0.24)); // lames de 24 cm
    for (let i = 0; i < nPl; i++) boite(f, leger ? PLANCHER : nuance(PLANCHER, rnd, 0.008, 0.04, 0.035), [xm, y - 0.03, (ext / nPl) * (i + 0.5)], len, 0.06, ext / nPl - (leger ? 0 : 0.015), { id: ID.balcon });
    boite(f, POUTRE_F, [xm, y - 0.1, ext - 0.05], len + 0.04, 0.16, 0.1, { id: ID.bois });
    const xs = aiss || [a + 0.15, bb - 0.15];
    if (!leger) for (const x of xs) barre(f, POUTRE, [x, y - 0.85, -0.17], [x, y - 0.12, ext - 0.12], 0.11, 0.11, { id: ID.bois });
    const c = [[a + 0.05, 0.05], [a + 0.05, ext - 0.05], [bb - 0.05, ext - 0.05], [bb - 0.05, 0.05]];
    const tours = [...(cotes[0] ? [[c[0], c[1]]] : []), [c[1], c[2]], ...(cotes[1] ? [[c[2], c[3]]] : [])];
    const coins = cotes[0] ? [c[0], c[1]] : [c[1]];
    coins.push(c[2]);
    if (cotes[1]) coins.push(c[3]);
    if (!leger) for (const [x, z] of coins) barre(f, POUTRE_F, [x, y, z], [x, y + 0.97, z], 0.11, 0.11, { id: ID.bois });
    const nI = Math.max(0, Math.round(len / 2.2) - 1);
    if (!leger) for (let i = 1; i <= nI; i++) barre(f, POUTRE_F, [a + (len * i) / (nI + 1), y, ext - 0.05], [a + (len * i) / (nI + 1), y + 0.97, ext - 0.05], 0.1, 0.1, { id: ID.bois });
    for (const [P, Q] of tours) {
      barre(f, POUTRE, [P[0], y + 0.93, P[1]], [Q[0], y + 0.93, Q[1]], 0.09, 0.07, { id: ID.balcon });
      if (leger) {
        barre(f, POUTRE, [P[0], y + 0.47, P[1]], [Q[0], y + 0.47, Q[1]], 0.05, 0.8, { id: ID.balcon });
        continue;
      }
      const lg = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
      const nb = Math.max(1, Math.round(lg / pas) - 1);
      for (let i = 1; i <= nb; i++) {
        const t = i / (nb + 1);
        f.add(prisme([[0, -0.035], [0.035, 0.025], [-0.035, 0.025]], 0.78), POUTRE, { p: [P[0] + (Q[0] - P[0]) * t, y + 0.51, P[1] + (Q[1] - P[1]) * t], r: [0, i, 0], id: ID.balcon, ...T0 });
      }
    }
  };

  // --- lanterne : verre lumineux sous un chapeau pyramidal, sur potence murale (dir) ---------------------
  const lanterne = (x, y, z, dir) => {
    if (leger) {
      g.add(prisme(rect(0.16, 0.16), 0.22), LUEUR, { p: [x + dir[0] * 0.3, y - 0.3, z + dir[1] * 0.3], ...T0 });
      return;
    }
    const [cx, cz] = [x + dir[0] * 0.34, z + dir[1] * 0.34];
    barre(b, FER, [x, y, z], [cx, y, cz], 0.045, 0.045, { id: ID.fer });
    const yl = y - 0.3;
    barre(b, FER, [cx, y, cz], [cx, yl + 0.18, cz], 0.025, 0.025, { id: ID.fer });
    b.add(pyramide(0.2, 0.13), FER, { p: [cx, yl + 0.135, cz], id: ID.fer, ...T0 });
    boite(b, FER, [cx, yl + 0.125, cz], 0.2, 0.035, 0.2, { id: ID.fer });
    g.add(prisme(rect(0.15, 0.15), 0.21), LUEUR, { p: [cx, yl, cz], ...T0 });
    boite(b, FER, [cx, yl - 0.12, cz], 0.18, 0.04, 0.18, { id: ID.fer });
  };

  // ====================================================================================================
  // FAÇADE (+Z)
  // ====================================================================================================
  const xPg = -3.55; // petite porte de l'aile (la boutique)
  const XF = -4.8; // fenêtre du rez de l'aile
  const DW = 1.3; // portail : 1,3 m de large, 2,4 m sous la clé, seuil au palier du perron
  const DH = 2.4;
  const yP = PERRON.n * PERRON.h;
  // rez : aile et corps droit (plan z = 3,1), grand pignon en avancée (z = 4,1) et ses retours
  face(b, g, 0, AILE.z1, (f) => {
    rez(f, AILE.x0, AILE.x1 + 0.3, [[xPg - 0.5, xPg + 0.5, 0, 2.15], [XF - 0.38, XF + 0.38, 0.85, 1.95]], { angles: [true, false] });
    vantail(f, xPg, 0, 0.85, 1.95, false, false, true);
    f.add(leger ? prisme(pierreP(1.15, 0.14), 0.24, true) : moellon(1.15, 0.24, 0.14, rnd, 0, 0.005), PIERRES[2], { p: [xPg, 2.08, 0], id: ID.pierre[0], ...T0 });
    rez(f, CORPS.x0 - 0.3, 3.6, []);
  }, FR);
  face(b, g, 0, NEF.z1, (f) => {
    rez(f, NEF.x0, NEF.x1, [[XN - DW / 2 - 0.36, XN + DW / 2 + 0.36, yP, YR], [XN - PERRON.w / 2, XN + PERRON.w / 2, 0, yP]], { angles: [true, true] });
    vantail(f, XN, yP, DW, DH, true, true, true);
    claveaux(f, XN, yP, yP + DH - DW / 2, DW / 2, 0.3, 9);
  }, FR);
  face(b, g, 3, NEF.x0, (f) => rez(f, AILE.z1 - 0.3, NEF.z1, [], { angles: [false, true] }), FR);
  face(b, g, 1, NEF.x1, (f) => rez(f, -NEF.z1, -CORPS.z1 + 0.3, [], { angles: [true, false] }), FR);
  // auvent d'ardoise sur deux corbeaux au-dessus de la petite porte ; lanternes
  face(b, g, 0, AILE.z1, (f) => {
    const yb = appentis(f, { a: xPg - 0.68, b: xPg + 0.68, haut: 2.62, ext: 0.62, poteaux: [] }, false);
    if (!leger) for (const sx of [-1, 1]) barre(f, POUTRE_F, [xPg + sx * 0.55, yb - 0.45, -0.12], [xPg + sx * 0.55, yb + 0.05, 0.5], 0.1, 0.1, { id: ID.bois });
  });
  lanterne(xPg + 0.75, 2.3, AILE.z1 - 0.15, [0, 1]);
  for (const sx of [-1, 1]) lanterne(XN + sx * 1.2, 2.85, NEF.z1 - 0.19, [0, 1]);

  // perron : six marches de 15 cm (palier devant la porte) entre deux murets en glacis, rampes de bois
  for (let k = 0; k < PERRON.n; k++) {
    const top = PERRON.h * (k + 1);
    const d = PERRON.palier + PERRON.g * (PERRON.n - 1 - k) + 0.12;
    const zc = NEF.z1 - 0.12 + d / 2;
    if (leger) b.add(prisme(rect(PERRON.w, d), top), PIERRES[(k + 2) % 5], { p: [XN, top / 2, zc], id: ID.pierre[k % 2], mousse: 0, ...T0 });
    else {
      // dalles usées à arêtes abattues, joints croisés d'une marche à l'autre
      const coupes = [0, ...(k % 2 ? [0.36 + rnd() * 0.06, 0.7 + rnd() * 0.05] : [0.5 + rnd() * 0.08]), 1];
      for (let i = 0; i + 1 < coupes.length; i++) {
        const w = (coupes[i + 1] - coupes[i]) * PERRON.w - 0.008;
        b.add(bloc(rect(w, d), top, 0.018), nuance(CHAINE[(k + i) % 3], rnd, 0.01, 0.04, 0.035), { p: [XN + ((coupes[i] + coupes[i + 1]) / 2 - 0.5) * PERRON.w, top / 2, zc], id: ID.pierre[(k + i) % 2], mousse: 0, ...T0 });
      }
    }
  }
  for (const sx of [-1, 1]) {
    const x = XN + sx * (PERRON.w / 2 + 0.16);
    const z0 = NEF.z1 - 0.15;
    const z1 = NEF.z1 + PERRON.palier + PERRON.g * PERRON.n;
    if (leger) b.add(profX([[z0, 0], [z1, 0], [z1, 0.4], [z0 + PERRON.palier, yP + 0.55], [z0, yP + 0.55]], 0.3), PIERRES[sx > 0 ? 1 : 3], { p: [x, 0, 0], id: ID.pierre[0], ...T0 });
    else {
      // muret en blocs de pierre de taille (05/12/2026), chacun coupé au rampant, joints de 2 cm
      const zk = z0 + PERRON.palier;
      const ht = (z) => (z <= zk ? yP + 0.55 : yP + 0.55 + ((0.4 - yP - 0.55) * (z - zk)) / (z1 - zk));
      const nb = Math.round((z1 - z0) / 0.5);
      for (let i = 0; i < nb; i++) {
        const za = z0 + ((z1 - z0) * i) / nb + (i ? 0.01 : 0);
        const zb = z0 + ((z1 - z0) * (i + 1)) / nb - (i + 1 < nb ? 0.01 : 0);
        const pr = [[za, 0], [zb, 0], [zb, ht(zb)], ...(za < zk && zb > zk ? [[zk, ht(zk)]] : []), [za, ht(za)]];
        b.add(blocX(pr, 0.3, 0.02), nuance(CHAINE[i % 3], rnd, 0.01, 0.04, 0.04), { p: [x, 0, 0], id: ID.pierre[i % 2], colorFn: pied(0.4, 0.35), ...T0 });
      }
    }
    if (leger) continue;
    const ps = [[z0 + 0.3, yP + 0.55], [z0 + PERRON.palier + 0.05, yP + 0.55], [z1 - 0.2, 0.5]];
    for (const [z, y] of ps) barre(b, POUTRE_F, [x, y, z], [x, y + 0.86, z], 0.1, 0.1, { id: ID.bois });
    for (let i = 0; i < 2; i++) barre(b, POUTRE, [x, ps[i][1] + 0.86, ps[i][0]], [x, ps[i + 1][1] + 0.86, ps[i + 1][0]], 0.08, 0.08, { id: ID.balcon });
  }

  // contreforts en glacis aux angles (dé de pierre et talus), l'un coiffé d'un petit appentis d'ardoise
  const contrefort = (x, z, dx, dz, h, coiffe = false) => {
    const a = Math.atan2(-dz, dx);
    if (leger) b.add(profZ([[-0.2, 0], [0.62, 0], [0.62, h * 0.45], [-0.2, h]], 0.62).rotateY(a), PIERRES[2], { p: [x, 0, z], id: ID.pierre[1], ...T0 });
    else {
      // De près (05/12/2026) : assises de pierre de taille (35 cm), chacune coupée au profil du glacis,
      // une sur deux en deux blocs aux joints croisés ; plinthe sombre et moussue
      b.add(blocZ([[-0.2, 0], [0.7, 0], [0.7, 0.3], [-0.2, 0.3]], 0.7, 0.03).rotateY(a), nuance(PIERRES_S[1], rnd), { p: [x, 0, z], id: ID.pierre[0], colorFn: pied(0.35, 0.45), ...T0 });
      const yg = h * 0.45;
      const xe = (y) => (y <= yg ? 0.62 : 0.62 - (0.82 * (y - yg)) / (h - yg));
      const nc = Math.round((h - 0.3) / 0.36);
      for (let j = 0; j < nc; j++) {
        const ya = 0.3 + ((h - 0.3) * j) / nc + 0.015;
        const yb = 0.3 + ((h - 0.3) * (j + 1)) / nc - 0.02;
        const pr = [[-0.2, ya], [xe(ya), ya], ...(ya < yg && yb > yg ? [[0.62, yg]] : []), [xe(yb), yb], [-0.2, yb]];
        const blocs = j % 2 ? [[-0.31, 0.6]] : [[-0.31, 0.36], [0.05, 0.24]];
        for (const [z0, w] of blocs) {
          b.add(blocZ(pr, w - 0.025, 0.026).translate(0, 0, z0 + w / 2).rotateY(a), nuance(CHAINE[Math.floor(rnd() * 3)], rnd, 0.01, 0.04, 0.04), { p: [x, 0, z], id: ID.pierre[j % 2], colorFn: pied(0.7, 0.35), ...T0 });
        }
      }
    }
    if (coiffe) {
      const B = new BuilderM(ID.bois);
      pan(B, ID, rnd, { O: [0, h + 0.18, 0], s: [0, -0.5, 0.866], n: [0, 0.866, 0.5], S: 0.85, ux: [-0.42, 0.42], rangs: () => [[-0.42, 0.42]], rives: [-0.42, 0.42], pas: 0.3, tuile: 0.45 });
      b.addBuilt(B.build(), { p: [x, 0, z], r: [0, a + Math.PI / 2, 0] });
    }
  };
  const r2i = Math.SQRT1_2;
  contrefort(NEF.x0, NEF.z1, -r2i, r2i, 2.2);
  contrefort(NEF.x1, NEF.z1, r2i, r2i, 2.2, true);
  contrefort(AILE.x0, AILE.z1, -r2i, r2i, 1.9);
  contrefort(CORPS.x1, CORPS.z0, r2i, -r2i, 1.9);

  // étages de l'aile (pignon sur rue) : trois fenêtres fleuries, bandeau, comble à fenêtre cintrée
  face(hA.h, hA.hg, 0, AILE.z1, (f, fg) => {
    panDeBois(f, AILE.x0, AILE.x1, AILE.YS);
    poteaux(f, [-4.28, -3.52], YR + 0.15, Y2 - 0.1);
    for (const x of [-4.66, -3.9, -3.14]) fenetre(f, fg, x, 5.15, 0.48, 0.7, { fleurs: true });
    poteaux(f, [-4.6, -3.2], Y2 + 0.1, AILE.YS - 0.12);
    croix(f, -4.5, -3.3, Y2 + 0.1, AILE.YS - 0.12);
    fenetreC(f, fg, XA, 7.55, 0.55, 0.9);
    pignon(f, XA, AILE.YS, AILE.YF, 1.5);
  });
  // grand pignon central : premier étage (deux fenêtres), paire de fenêtres derrière le balcon, comble cintré
  face(hN.h, hN.hg, 0, NEF.z1, (f, fg) => {
    panDeBois(f, NEF.x0, NEF.x1, NEF.YS);
    poteaux(f, [XN - 0.78, XN + 0.78], YR + 0.15, Y2 - 0.1);
    croix(f, XN - 0.68, XN + 0.68, YR + 0.2, Y2 - 0.12);
    for (const sx of [-1, 1]) fenetre(f, fg, XN + sx * 1.38, 4.95, 0.5, 0.72, { volets: true });
    poteaux(f, [XN - 1.1, XN, XN + 1.1], Y2 + 0.1, NEF.YS - 0.12);
    for (const sx of [-1, 1]) {
      fenetre(f, fg, XN + sx * 0.55, 7.3, 0.6, 0.95);
      pl(f, POUTRE, XN + sx * 1.18, Y2 + 0.15, XN + sx * 2.0, NEF.YS - 0.2, 0.12, 0.065);
    }
    fenetreC(f, fg, XN, NEF.YS + 0.55, 0.62, 1.05);
    pignon(f, XN, NEF.YS, NEF.YF, 2.1);
  });
  // corps droit en façade : fenêtres derrière la galerie et au second
  face(b, g, 0, CORPS.z1, (f, fg) => {
    panDeBois(f, CORPS.x0, 3.6, CORPS.YS);
    fenetre(f, fg, 2.62, 5.15, 0.55, 0.75, { volets: true });
    fenetre(f, fg, 2.62, 7.3, 0.55, 0.85, { volets: true, fleurs: true });
    pl(f, POUTRE, CORPS.x0 + 0.15, Y2 + 0.15, 2.22, CORPS.YS - 0.2, 0.12, 0.065);
  });
  // retours du grand pignon en avancée
  face(b, g, 3, NEF.x0, (f) => {
    panDeBois(f, AILE.z1, NEF.z1, NEF.YS, { consoles: false });
    croix(f, AILE.z1 + 0.15, NEF.z1 - 0.15, AILE.YS + 0.1, NEF.YS - 0.15);
  });
  face(b, g, 1, NEF.x1, (f) => {
    panDeBois(f, -NEF.z1, -CORPS.z1, NEF.YS, { consoles: false });
    pl(f, POUTRE, -NEF.z1 + 0.15, Y2 + 0.12, -CORPS.z1 - 0.15, NEF.YS - 0.2, 0.12, 0.065);
  });

  // ====================================================================================================
  // CÔTÉ EST (+X) : grand pignon latéral en chevrons et décharges courbes, deux niveaux de fenêtres
  // ====================================================================================================
  const zT = -TOUR.z + TOUR.r; // la tourelle cache la face est au-delà (repère de face : x = −z)
  face(b, g, 1, CORPS.x1, (f) => rez(f, zT - 0.15, -CORPS.z0, [], { angles: [false, true] }), FR);
  face(hC.h, hC.hg, 1, CORPS.x1, (f, fg) => {
    const xc = -ZC;
    panDeBois(f, zT, -CORPS.z0, CORPS.YS);
    poteaux(f, [0.55, 2.2], YR + 0.15, Y2 - 0.1);
    for (const x of [-0.25, 1.45]) fenetre(f, fg, x, 4.95, 0.55, 0.75, { volets: true, fleurs: x > 0 });
    croix(f, 2.3, -CORPS.z0 - 0.15, YR + 0.2, Y2 - 0.12);
    poteaux(f, [-0.95, 0.75, 2.25], Y2 + 0.1, CORPS.YS - 0.12);
    for (const x of [-0.1, 1.5]) fenetre(f, fg, x, 7.3, 0.55, 0.85, { volets: true });
    pl(f, POUTRE, 2.35, Y2 + 0.15, -CORPS.z0 - 0.15, CORPS.YS - 0.2, 0.12, 0.065);
    for (const sx of [-1, 1]) pl(f, POUTRE, xc + sx * 1.86, CORPS.YS + 0.08, xc, 10.0, 0.12, 0.065);
    pignon(f, xc, CORPS.YS, CORPS.YF, 3.2, { courbes: false });
    for (const sx of [-1, 1]) courbe(f, [xc + sx * 3.0, CORPS.YS + 0.1], [xc + sx * 2.1, CORPS.YS + 0.2], [xc + sx * 1.7, CORPS.YS + 0.9]);
  });

  // ====================================================================================================
  // ARRIÈRE (−Z) : porte charretière, grand pignon à trois rangs de fenêtres (trois, trois fleuries, deux)
  // ====================================================================================================
  const xRc = -XN; // axe du grand pignon dans le repère arrière
  const DWc = 2.2;
  const DHc = 3.0;
  face(b, g, 2, NEF.z0, (f) => {
    rez(f, -CORPS.x1, -AILE.x0 - 1.15, [[xRc - DWc / 2 - 0.36, xRc + DWc / 2 + 0.36, 0, YR - 0.05]], { angles: [true, false], nord: true });
    vantail(f, xRc, 0, DWc, DHc, true, true, true);
    claveaux(f, xRc, 0, DHc - DWc / 2, DWc / 2, 0.3, 11);
  }, FR);
  face(b, g, 2, NEF.z0, (f, fg) => {
    panDeBois(f, -CORPS.x1, -CORPS.x0, CORPS.YS);
    fenetre(f, fg, -3.35, 5.15, 0.55, 0.75, { volets: true });
    fenetre(f, fg, -3.35, 7.3, 0.55, 0.85, { fleurs: true });
    croix(f, -CORPS.x1 + 0.15, -3.85, Y2 + 0.12, CORPS.YS - 0.15);
    croix(f, -2.85, -CORPS.x0 - 0.12, Y2 + 0.12, CORPS.YS - 0.15);
    poteaux(f, [-2.5], YR + 0.15, Y2 - 0.1);
  });
  face(hN.h, hN.hg, 2, NEF.z0, (f, fg) => {
    panDeBois(f, -NEF.x1, -NEF.x0, NEF.YS);
    poteaux(f, [xRc - 0.62, xRc + 0.62], YR + 0.15, NEF.YS - 0.12);
    for (const dx of [-1.28, 0, 1.28]) {
      fenetre(f, fg, xRc + dx, 5.1, 0.5, 0.72);
      fenetre(f, fg, xRc + dx, 7.25, 0.5, 0.8, { fleurs: true });
    }
    for (const sx of [-1, 1]) fenetre(f, fg, xRc + sx * 0.5, NEF.YS + 1.05, 0.45, 0.62);
    pignon(f, xRc, NEF.YS, NEF.YF, 2.1, { courbes: false });
  });
  face(hA.h, hA.hg, 2, AILE.z0, (f, fg) => {
    panDeBois(f, -AILE.x1, -AILE.x0, AILE.YS);
    poteaux(f, [2.85], YR + 0.15, Y2 - 0.1);
    fenetre(f, fg, 3.35, 5.1, 0.5, 0.72, { volets: true });
    fenetre(f, fg, -XA, 7.85, 0.45, 0.6);
    pignon(f, -XA, AILE.YS, AILE.YF, 1.5);
  });

  // ====================================================================================================
  // CÔTÉ OUEST (−X) : loggia en saillie et sa porte, sous le pignon-lucarne
  // ====================================================================================================
  const zTe = TOURELLE.z + TOURELLE.r; // la petite tourelle cache la face ouest en deçà (repère : x = z)
  face(b, g, 3, AILE.x0, (f) => rez(f, zTe - 0.15, AILE.z1, [], { angles: [false, true] }), FR);
  face(b, g, 3, AILE.x0, (f, fg) => {
    panDeBois(f, zTe, AILE.z1, AILE.YS);
    vantail(f, 0, YR + 0.1, 0.8, 1.85);
    for (const sx of [-1, 1]) pl(f, POUTRE_F, sx * 0.47, YR + 0.12, sx * 0.47, YR + 2.05, 0.12, 0.08);
    pl(f, POUTRE_F, -0.6, YR + 2.05, 0.6, YR + 2.05, 0.14, 0.09);
    fenetre(f, fg, 2.05, 5.1, 0.5, 0.72, { fleurs: true, volets: true });
    fenetre(f, fg, -1.55, 5.1, 0.45, 0.65);
    croix(f, 0.75, 1.6, YR + 0.2, Y2 - 0.12);
    poteaux(f, [-0.75, 0.75], Y2 + 0.1, AILE.YS - 0.12);
  });

  // ====================================================================================================
  // GALERIES, BALCONS, APPENTIS
  // ====================================================================================================
  face(b, g, 0, AILE.z1, (f) => galerie(f, GALERIES.avantG, { cotes: [true, false], aiss: [-5.15, -4.2, -2.65] }));
  face(b, g, 0, CORPS.z1, (f) => galerie(f, GALERIES.avantD, { cotes: [false, true], aiss: [2.05, 3.25] }));
  face(b, g, 0, NEF.z1, (f) => {
    const G0 = GALERIES.balcon;
    galerie(f, G0, { aiss: [XN - 1.75, XN + 1.75] });
    for (const sx of [-1, 1]) jardiniere(f, XN + sx * 1.1, G0.y + 1.03, 0.9, G0.ext - 0.17);
  });
  face(b, g, 2, NEF.z0, (f) => galerie(f, GALERIES.arriere, { aiss: [-4.45, -1.6, 2.1, 3.9] }));
  face(b, g, 3, AILE.x0, (f) => {
    const G0 = GALERIES.loggia;
    galerie(f, G0, { aiss: [G0.a + 0.12, G0.b - 0.12] });
    // la loggia : deux poteaux montent à son petit toit d'ardoise
    for (const x of [G0.a + 0.05, G0.b - 0.05]) boite(f, POUTRE_F, [x, G0.y + 1.4, G0.ext - 0.05], 0.11, 1.8, 0.11, { id: ID.bois });
    appentis(f, { a: G0.a - 0.15, b: G0.b + 0.15, haut: G0.y + 2.55, ext: G0.ext + 0.1, poteaux: [] }, false);
  });
  for (const ap of Object.values(APPENTIS)) face(b, g, ap.k, planFace(ap.k, ap.a), (f) => appentis(f, ap));

  // ====================================================================================================
  // CHEMINÉES : souche de pierre en assises (joints croisés), couronnement, chapeau pointu sur dés
  // ====================================================================================================
  for (const C of CHEMINEES) {
    const n = leger ? 2 : Math.round((C.y1 - C.y0) / 0.4);
    const hh = (C.y1 - C.y0) / n;
    for (let i = 0; i < n; i++) {
      const yc = C.y0 + hh * (i + 0.5);
      const sail = leger ? 0 : (rnd() - 0.5) * 0.04;
      // assises empilées : leurs dessus et dessous sont cachés (lattes sans bouts)
      if (leger) {
        b.add(latte(rect(C.w + sail, C.d + sail), hh - 0.03), PIERRES[(i * 3) % 5], { p: [C.x, yc, C.z], id: ID.cheminee[i % 2], ...T0 });
        continue;
      }
      // deux pierres par assise, coupées en long puis en travers (joints croisés), sur un noyau de mortier
      const cut = (rnd() - 0.5) * 0.2;
      for (const k of [-1, 1]) {
        const col = nuance(PIERRES_P[Math.floor(rnd() * PIERRES_P.length)], rnd, 0.015, 0.05, 0.05);
        const D = i % 2 ? C.w : C.d;
        const l = D / 2 + k * cut;
        const pr = i % 2 ? rect(l - 0.02, C.d + sail) : rect(C.w + sail, l - 0.02);
        const o = k * (D / 2 - l / 2);
        b.add(bloc(pr, hh - 0.03, 0.03), col, { p: [C.x + (i % 2 ? o : 0), yc, C.z + (i % 2 ? 0 : o)], id: ID.cheminee[(k + 1) / 2], ...T0 });
      }
    }
    if (!leger) b.add(latte(rect(C.w - 0.06, C.d - 0.06), C.y1 - C.y0), MORTIER, { p: [C.x, (C.y0 + C.y1) / 2, C.z], id: ID.mortier, ...T0 });
    boite(b, PIERRES[2], [C.x, C.y1 + 0.06, C.z], C.w + 0.16, 0.12, C.d + 0.16, { id: ID.cheminee[0] });
    if (!leger) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(latte(rect(0.12, 0.12), 0.31), PIERRES[3], { p: [C.x + sx * (C.w / 2 - 0.02), C.y1 + 0.27, C.z + sz * (C.d / 2 - 0.02)], id: ID.cheminee[1], ...T0 });
    boite(b, PIERRES[1], [C.x, C.y1 + 0.45, C.z], C.w + 0.12, 0.06, C.d + 0.12, { id: ID.cheminee[0] });
    { const R = Math.max(C.w, C.d) * 0.78 + 0.08; b.add(tronc(R * Math.SQRT2, 0.05, 0.7), ARDOISES[0], { p: [C.x, C.y1 + 0.48, C.z], id: ID.toit[0], ...T0 }); }
  }

  // ====================================================================================================
  // TOURELLES : pied de pierre à fruit (assises tournées, décalées), fût enduit cerclé de bandeaux de bois,
  // fenêtres cintrées, balcon, porte au haut de l'escalier, flèche d'ardoises en écailles, coyau, épi,
  // girouette en fanion de fer
  // ====================================================================================================
  const tourelle = (T, { fenetres, balcon, porte, seg, nR }) => {
    const sg = leger ? 10 : seg;
    const nC = leger ? 2 : 3;
    const rr = (y) => T.r + FRUIT * (1 - y / YR);
    // De près (05/12/2026) : pied en moellons posés un à un sur un fond de mortier, soubassement sombre,
    // mousse au pied (côté nord plus haut), sans pierre devant la porte
    if (!leger) {
      b.add(G.lathe([[rr(0) + 0.01, 0], [rr(0.8) + 0.01, 0.8], [rr(YR) + 0.01, YR]], 20), MORTIER, { p: [T.x, 0, T.z], id: ID.mortier, colorFn: pied(0.8, 0.5), ...T0 });
      const aP = porte ? porte.a : 99;
      let y = 0;
      const nc = 1 + Math.round((YR - 0.5) / 0.46);
      for (let j = 0; j < nc; j++) {
        const hh = j === 0 ? 0.5 : (YR - 0.5) / (nc - 1);
        const yc = y + hh / 2;
        const rc = rr(yc) - 0.012;
        const tour = Math.PI * 2 * rc;
        const ls = [];
        for (let s = 0; s < tour - 0.3;) { const l = j === 0 ? 0.6 + rnd() * 0.4 : 0.42 + rnd() * 0.45; ls.push(l); s += l; }
        const k = tour / ls.reduce((s, l) => s + l, 0);
        let a = rnd() * 0.5;
        for (const l0 of ls) {
          const l = l0 * k;
          const am = a + l / rc / 2;
          a += l / rc;
          const dA = Math.atan2(Math.sin(am - aP), Math.cos(am - aP));
          if (porte && Math.abs(dA) < 0.36 && yc > porte.y - 0.1 && yc < porte.y + 2.0) continue;
          const S = j === 0 ? PIERRES_S : PIERRES_P;
          const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-FR, am, 0, 'YXZ')), 'XYZ');
          const d = j === 0 ? 0.1 + rnd() * 0.05 : 0.06 + rnd() * 0.05;
          b.add(moellon(l - 0.05, hh - 0.05, d, rnd), nuance(S[Math.floor(rnd() * S.length)], rnd, 0.015, 0.05, 0.05), {
            p: [T.x + Math.sin(am) * rc, yc, T.z + Math.cos(am) * rc], r: [e.x, e.y, e.z], id: ID.pierre[j % 2],
            colorFn: pied(Math.cos(am) < -0.3 ? 0.9 : 0.6, Math.cos(am) < -0.3 ? 0.5 : 0.38), ...T0,
          });
        }
        y += hh;
      }
    }
    for (let i = 0; i < (leger ? nC : 0); i++) {
      const [ya, yb] = [(YR * i) / nC, (YR * (i + 1)) / nC];
      const pr = leger ? [[rr(ya) + 0.03, ya], [rr(yb) + 0.03, yb]] : [[rr(ya) + 0.02, ya + 0.02], [rr((ya + yb) / 2) + 0.08, (ya + yb) / 2], [rr(yb) + 0.02, yb - 0.02]];
      b.add(G.lathe(pr, sg), PIERRES[(i * 2) % 5], { p: [T.x, 0, T.z], r: [0, ((i % 2) * Math.PI) / sg, 0], id: ID.pierre[i % 2], ...T0 });
    }
    const hf = T.yE - YR + 0.25;
    b.add(new THREE.CylinderGeometry(T.r, T.r, hf, leger ? 10 : 16, 1, true), ENDUIT, { p: [T.x, YR - 0.1 + hf / 2, T.z], id: ID.mur, ...T0 });
    for (const y of [YR, T.yE - 0.25]) b.add(G.lathe([[T.r + 0.06, y], [T.r + 0.06, y + 0.17]], sg), POUTRE_F, { p: [T.x, 0, T.z], id: ID.bois, ...T0 });
    // une pièce dessinée face à +Z, posée contre le fût, tournée vers l'angle a (0 : +Z)
    const contre = (dest, B, a, rc = T.r - 0.015) => { if (B.parts.length) dest.addBuilt(B.build(), { p: [T.x + Math.sin(a) * rc, 0, T.z + Math.cos(a) * rc], r: [0, a, 0] }); };
    for (const [a, y0] of fenetres) {
      const F = new BuilderM(ID.bois);
      const Fg = new BuilderM(ID.bois);
      fenetreC(F, Fg, 0, y0, 0.42, 0.78, true);
      contre(b, F, a);
      contre(g, Fg, a);
    }
    if (porte) {
      const F = new BuilderM(ID.bois);
      vantail(F, 0, porte.y, 0.72, 1.75, true);
      pl(F, PIERRES[2], -0.5, porte.y - 0.03, 0.5, porte.y - 0.03, 0.08, 0.1);
      contre(b, F, porte.a, rr(porte.y) + 0.05);
    }
    if (balcon) {
      const F = new BuilderM(ID.bois);
      vantail(F, 0, balcon.y, 0.7, 1.6, true);
      galerie(F, { a: -balcon.w / 2, b: balcon.w / 2, y: balcon.y, ext: balcon.ext }, { aiss: [0], pas: 0.45 });
      contre(b, F, balcon.a, T.r - 0.1);
    }
    // flèche : sous-face, coyau évasé, anneaux d'écailles décalés, pointe, épi et girouette
    const H = T.yF - T.yE;
    const Rb = T.r + 0.3;
    const rS = (y) => (Rb * (T.yF - y)) / H;
    b.add(new THREE.CircleGeometry(T.r + (leger ? 0.5 : 0.55), leger ? sg : 28).rotateX(Math.PI / 2), VOLIGE, { p: [T.x, T.yE - 0.2, T.z], id: ID.bois, ...T0 });
    b.add(G.lathe([[T.r + 0.52, T.yE - 0.2], [rS(T.yE + 0.32) + 0.07, T.yE + 0.32]], sg), ARDOISES[3], { p: [T.x, 0, T.z], id: ID.toit[0], ...T0 });
    const n = leger ? 3 : nR;
    const y0 = T.yE + 0.25;
    const y1 = T.yF - 0.35;
    const hr = (y1 - y0) / n;
    if (leger) for (let i = 0; i < n; i++) {
      const ya = y0 + i * hr;
      const yb = ya + hr + 0.06;
      b.add(G.lathe([[rS(ya) + 0.07, ya], [rS(yb), yb]], sg), ARDOISES[(i * 2 + 1) % 5], { p: [T.x, 0, T.z], r: [0, ((i % 2) * Math.PI) / sg, 0], id: ID.toit[i % 2], ...T0 });
    }
    else {
      // De près (05/12/2026) : ardoises posées une à une en rangs décalés sur un fond de voliges, chacune
      // sa nuance, lichen au nord
      b.add(G.lathe([[rS(y0), y0], [rS(y1), y1]], 20), VOLIGE, { p: [T.x, 0, T.z], id: ID.bois, ...T0 });
      const k = Rb / H;
      const q = Math.sqrt(1 + k * k);
      const nr = Math.round((y1 - y0) / 0.27);
      const h = (y1 - y0) / nr;
      const Yv = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < nr; i++) {
        const ya = y0 + i * h;
        const yb = ya + h + 0.08;
        const L = (yb - ya) * q;
        const nA = Math.max(6, Math.round((2 * Math.PI * rS(ya)) / 0.45));
        const ch = ((2 * Math.PI * rS(ya)) / nA) * 1.05;
        for (let j = 0; j < nA; j++) {
          const am = ((j + (i % 2) * 0.5) / nA) * Math.PI * 2;
          const R = new THREE.Vector3(Math.sin(am), 0, Math.cos(am));
          const U = new THREE.Vector3(Math.cos(am), 0, -Math.sin(am));
          const N = R.clone().addScaledVector(Yv, k).divideScalar(q);
          const S = R.clone().multiplyScalar(k).sub(Yv).divideScalar(q);
          const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(U, N, S), 'XYZ');
          const col = nuance(ARDOISES[Math.floor(rnd() * ARDOISES.length)], rnd, 0.012, 0.06, 0.05);
          if (rnd() < (am > Math.PI * 0.6 && am < Math.PI * 1.4 ? 0.12 : 0.02)) col.lerp(LICHEN, 0.35);
          const o = 0.012 + (rnd() - 0.5) * 0.01;
          b.add(ardoiseFendue(ch, L, 0.06, RND), col, { p: [T.x + R.x * (rS(yb) + o), yb + k * o, T.z + R.z * (rS(yb) + o)], r: [e.x, e.y, e.z], id: ID.toit[(i + j) % 2], ...T0 });
        }
      }
    }
    // coyau (06/12/2026) : deux rangs d'ardoises sur l'évasement, au-dessus du cône lisse qui ferme le dessous
    if (!leger) {
      const [ra, ya, rb, yb] = [T.r + 0.52, T.yE - 0.2, rS(T.yE + 0.32) + 0.07, T.yE + 0.32];
      const q = Math.hypot(ra - rb, yb - ya);
      const [kr, ky] = [(ra - rb) / q, (yb - ya) / q]; // pente : vers le dehors et vers le bas
      for (let i = 0; i < 2; i++) {
        const s0 = q * (i ? 0.42 : -0.04);
        const L = q * (i ? 0.575 : 0.54);
        const [rh, yh] = [rb + kr * s0, yb - ky * s0];
        const nA = Math.round((2 * Math.PI * (rh + kr * L)) / 0.45);
        const ch = ((2 * Math.PI * (rh + kr * L)) / nA) * 1.03;
        for (let j = 0; j < nA; j++) {
          const am = ((j + (i % 2) * 0.5) / nA) * Math.PI * 2;
          const [sn, cs] = [Math.sin(am), Math.cos(am)];
          const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
            new THREE.Vector3(cs, 0, -sn), new THREE.Vector3(sn * ky, kr, cs * ky), new THREE.Vector3(sn * kr, -ky, cs * kr)), 'XYZ');
          const o = 0.02 + (1 - i) * 0.012 + rnd() * 0.008;
          b.add(ardoiseFendue(ch, L, 0.05, RND), nuance(ARDOISES[Math.floor(rnd() * ARDOISES.length)], rnd, 0.012, 0.06, 0.05), {
            p: [T.x + sn * (rh + ky * o), yh + kr * o, T.z + cs * (rh + ky * o)], r: [e.x, e.y, e.z], id: ID.toit[(i + j) % 2], ...T0,
          });
        }
      }
    }
    b.add(G.lathe([[rS(y1) + 0.06, y1], [0.001, T.yF]], sg), ARDOISES[2], { p: [T.x, 0, T.z], id: ID.toit[0], ...T0 });
    epi(b, T.x, T.yF - 0.1, T.z);
    if (leger) return;
    const yg = T.yF + 0.45;
    barre(b, FER, [T.x, T.yF + 0.4, T.z], [T.x, yg + 0.75, T.z], 0.04, 0.04, { id: ID.fer });
    b.add(profZ([[0.02, 0], [0.55, 0.1], [0.55, 0.22], [0.02, 0.32]], 0.025), FER, { p: [T.x, yg + 0.35, T.z], r: [0, 0.6, 0], id: ID.fer, ...T0 });
    barre(b, FER, [T.x - 0.32, yg + 0.12, T.z], [T.x + 0.32, yg + 0.12, T.z], 0.03, 0.03, { id: ID.fer });
  };
  const [R0, R1] = RAMPES;
  tourelle(TOUR, {
    seg: 14, nR: 8,
    fenetres: [[0.25, 4.6], [0.25, 7.0], [0.25, 9.45], [Math.PI * 0.62, 5.0], [Math.PI * 0.62, 7.3]],
    balcon: { a: Math.PI / 2, y: 9.0, w: 1.3, ext: 0.75 },
    porte: { a: Math.atan2(R0.x - TOUR.x, R0.z0 + R0.n * 0.3 - TOUR.z), y: R0.n * 0.17 },
  });
  tourelle(TOURELLE, {
    seg: 12, nR: 6,
    fenetres: [[Math.PI, 5.0], [-Math.PI * 0.62, 5.2], [Math.PI * 0.95, 8.1], [-Math.PI * 0.6, 7.9]],
    balcon: { a: Math.PI * 1.25, y: 7.0, w: 0.95, ext: 0.6 },
    porte: { a: Math.atan2(R1.x - TOURELLE.x, R1.z0 - R1.n * 0.3 - TOURELLE.z), y: R1.n * 0.17 },
  });

  // escaliers extérieurs en glacis : volée de quatre marches de 17 cm sur un talus de pierre
  for (const R of RAMPES) {
    const L = R.n * 0.3;
    const zs = (t) => R.z0 + R.dz * t;
    b.add((leger ? profX : blocX)([[zs(-0.05), 0], [zs(L + 0.2), 0], [zs(L + 0.2), R.n * 0.17]], R.w + 0.2, leger ? false : 0.02), PIERRES[4], { p: [R.x, 0, 0], id: ID.pierre[0], ...T0 });
    for (let k = 0; k < R.n; k++) {
      const d = L - k * 0.3 + 0.2;
      b.add(leger ? prisme(rect(R.w, d), 0.17 * (k + 1)) : bloc(rect(R.w, d), 0.17 * (k + 1), 0.018), leger ? PIERRES[(k + 1) % 5] : nuance(CHAINE[k % 3], rnd), { p: [R.x, (0.17 * (k + 1)) / 2, zs((L + k * 0.3) / 2)], id: ID.pierre[k % 2], mousse: 0, ...T0 });
    }
  }

  // ====================================================================================================
  // ABORDS : tonneaux cerclés, caisses, piles de bûches, pots fleuris
  // ====================================================================================================
  if (!leger) for (const [t, x, z] of ABORDS) {
    const rot = x * 1.7 + z;
    const id = nextId();
    if (t === 'tonneau') tonneau(b, x, z, rot);
    else if (t === 'caisse') {
      b.add(prisme(rect(0.55, 0.5), 0.48), CAISSE, { p: [x, 0.24, z], r: [0, rot, 0], id, ...T0 });
      for (const sy of [-1, 1]) b.add(prisme(rect(0.59, 0.54), 0.07), POUTRE, { p: [x, 0.24 + sy * 0.15, z], r: [0, rot, 0], id, ...T0 });
    } else if (t === 'buches') {
      const [c, s] = [Math.cos(rot), Math.sin(rot)];
      for (const [u, y] of [[-0.12, 0.1], [0.12, 0.1], [0, 0.3], [0.36, 0.1]]) {
        b.add(prisme(PENTA(0.11), 0.85), BUCHE, { p: [x + u * s, y, z + u * c], r: [0, rot, Math.PI / 2], id, ...T0 });
      }
    } else if (t === 'pot') {
      b.add(POT_G, POT, { p: [x, 0, z], id, ...T0 });
      b.add(TOUFFE, FEUILLES[1], { p: [x, 0, z], id: ID.fleur, ...T0 });
      b.add(FLEUR, FLEURS[Math.abs(Math.round(x * 3)) % 2], { p: [x + 0.06, 0.52, z], id: ID.fleur, ...T0 });
    }
  }

  // ====================================================================================================
  // L'HABITANT (05/12/2026) : un maître de ruches qui fait son miel et son hydromel (les tonneaux). Enseigne
  // en potence à la ruche et l'abeille devant la porte de la boutique (petite porte de l'aile), bannière à
  // l'alvéole au balcon, banc des ruches de paille et pot de miel, balai au seuil usé ; descente d'eau ;
  // lierre qui monte à l'angle du grand pignon et au pied de la façade arrière
  // ====================================================================================================
  if (!leger) {
    // lierre partagé (kit/lierre.js) : à l'angle du grand pignon côté aile (il monte par-dessus la chaîne
    // d'angle jusque sous le volet du premier, en contournant le contrefort, le muret du perron et la
    // lanterne), et à l'angle arrière du pignon est (côté nord, jusqu'au second, à côté des fenêtres)
    lierre(b, {
      o: [-1.85, 0, NEF.z1 + 0.13], n: [0, 0, 1], largeur: 1.0, hauteur: 4.4,
      eviter: [[-0.6, 0, -0.27, 2.3], [0.2, 0, 0.6, 1.5], [0.2, 2.3, 0.55, 3.0], [-0.55, 4.45, 0.9, 5.5]],
    }, { seed: 24, feuilles: 320, tiges: 8, taille: 1.3 });
    lierre(b, {
      o: [CORPS.x1 + 0.13, 0, -2.75], n: [1, 0, 0], largeur: 1.1, hauteur: 7.2,
      eviter: [[-0.75, 4.4, -0.35, 8], [0.25, 0, 0.75, 2.0]],
    }, { seed: 25, feuilles: 300, tiges: 7, taille: 1.3 });
    // plus de lierre (05/12/2026, demande de l'utilisateur ; budget porté à 45 000) : le rez de pierre en est
    // couvert par plaques, surtout au nord (arrière) et à l'ouest, à l'ombre ; posé dans le repère de chaque face,
    // incliné comme le mur à fruit (FR), à 7 cm du plan (saillie des moellons) ; il s'arrête sous les galeries,
    // les appentis et l'enseigne, et contourne les portes et la fenêtre de l'aile
    const lierreFace = (k, d, mur, opts) => face(b, g, k, d, (f) => lierre(f, { n: [0, 0, 1], ...mur }, opts), FR);
    // arrière (nord) : de part et d'autre de la porte charretière, entre les appentis
    lierreFace(2, NEF.z0, { o: [-2.12, 0, 0.07], largeur: 1.75, hauteur: 3.5 }, { seed: 41, feuilles: 370, tiges: 8, taille: 1.35 });
    lierreFace(2, NEF.z0, { o: [2.25, 0, 0.07], largeur: 0.8, hauteur: 3.4 }, { seed: 42, feuilles: 200, tiges: 4, taille: 1.35 });
    // ouest : tout le rez de l'aile entre la petite tourelle et l'appentis
    lierreFace(3, AILE.x0, { o: [-0.45, 0, 0.07], largeur: 3.6, hauteur: 3.5 }, { seed: 43, feuilles: 400, tiges: 11, taille: 1.35 });
    // façade de l'aile : l'angle gauche, autour de la fenêtre du rez, sous l'enseigne
    lierreFace(0, AILE.z1, { o: [-4.72, 0, 0.07], largeur: 1.25, hauteur: 2.8, eviter: [[-0.5, 0.8, 0.34, 2.0]] }, { seed: 44, feuilles: 180, tiges: 5, taille: 1.3 });
    // coussins de mousse : dessus des murets du perron, coins des marches basses contre les murets (là où
    // l'on ne pose pas le pied)
    mousseTouffes(b, [
      [XN - PERRON.w / 2 - 0.16, yP + 0.55, NEF.z1 + 0.1, 0.12], [XN + PERRON.w / 2 + 0.16, yP + 0.55, NEF.z1 + 0.25, 0.1],
      [XN - PERRON.w / 2 + 0.1, PERRON.h, zPerron + 0.15, 0.09], [XN + PERRON.w / 2 - 0.1, 2 * PERRON.h, zPerron - 0.17, 0.08],
    ], { seed: 7 });

    // enseigne en potence (repère de la façade de l'aile) : platine, bras et jambe de force de fer, deux
    // anneaux, panneau peint bleu-vert cerclé de bois ; sur chaque face, une ruche de paille dorée et une
    // abeille (design original)
    face(b, g, 0, AILE.z1, (f) => {
      const XS = -4.72;
      const YS0 = 3.02;
      const zw = -(FRUIT * YS0) / YR;
      boite(f, FER, [XS, YS0 - 0.08, zw + 0.015], 0.1, 0.34, 0.03, { id: ID.fer });
      barre(f, FER, [XS, YS0, zw], [XS, YS0, 0.98], 0.045, 0.045, { id: ID.fer });
      barre(f, FER, [XS, YS0 - 0.36, zw + 0.03], [XS, YS0, 0.62], 0.03, 0.03, { id: ID.fer });
      for (const zz of [0.4, 0.88]) barre(f, FER, [XS, YS0, zz], [XS, YS0 - 0.15, zz], 0.018, 0.018, { id: ID.fer });
      const yc = YS0 - 0.44;
      f.add(prisme(rect(0.04, 0.54), 0.44), ENSEIGNE, { p: [XS, yc, 0.64], id: ID.volet, ...T0 });
      for (const [dy, dz, h, w] of [[0.235, 0, 0.04, 0.6], [-0.235, 0, 0.04, 0.6], [0, 0.285, 0.5, 0.04], [0, -0.285, 0.5, 0.04]]) boite(f, POUTRE_F, [XS, yc + dy, 0.64 + dz], 0.055, h, w, { id: ID.bois });
      for (const sx of [-1, 1]) {
        const x = XS + sx * 0.026;
        const plaque2 = (pr, col, dz = 0) => f.add(profX(pr, 0.012), col, { p: [x + sx * dz, 0, 0], id: ID.fleur, ...T0 });
        // ruche : quatre bourrelets de paille de plus en plus étroits, coiffe, entrée sombre
        const zc = 0.6;
        const yb0 = yc - 0.17;
        const bands = [[0.15, 0, 0.075], [0.14, 0.08, 0.07], [0.115, 0.155, 0.065], [0.08, 0.225, 0.06]];
        bands.forEach(([hw, y0b, hb], i) => {
          const hw2 = bands[i + 1] ? bands[i + 1][0] + 0.01 : 0.04;
          plaque2([[zc - hw, yb0 + y0b], [zc + hw, yb0 + y0b], [zc + hw2, yb0 + y0b + hb], [zc - hw2, yb0 + y0b + hb]], i % 2 ? MIEL : '#f0c14f');
        });
        plaque2([[zc - 0.05, yb0], [zc + 0.05, yb0], [zc + 0.035, yb0 + 0.05], [zc - 0.035, yb0 + 0.05]], '#5a4532', 0.004);
        // abeille : corps doré à deux rayures brun sombre, deux ailes claires
        const zb = zc + 0.17;
        const yb = yc + 0.12;
        plaque2(Array.from({ length: 8 }, (_, i) => [zb + 0.055 * Math.cos((i / 8) * 6.283), yb + 0.032 * Math.sin((i / 8) * 6.283)]), '#f0c14f');
        for (const dzs of [-0.015, 0.02]) plaque2([[zb + dzs - 0.009, yb - 0.03], [zb + dzs + 0.009, yb - 0.03], [zb + dzs + 0.009, yb + 0.03], [zb + dzs - 0.009, yb + 0.03]], '#4b3a2c', 0.004);
        for (const dzs of [-0.02, 0.015]) plaque2([[zb + dzs - 0.03, yb + 0.02], [zb + dzs + 0.03, yb + 0.02], [zb + dzs + 0.02, yb + 0.07], [zb + dzs - 0.02, yb + 0.07]], '#f2efe6', 0.004);
      }
    });

    // bannière pendue au balcon du grand pignon : drap corail à queue d'aronde, liseré doré, alvéole dorée
    face(b, g, 0, NEF.z1, (f) => {
      const zb = GALERIES.balcon.ext + 0.03;
      const [y1, y0, w] = [Y2 - 0.14, 4.55, 0.74];
      barre(f, POUTRE_F, [XN - w / 2 - 0.08, y1 + 0.03, zb], [XN + w / 2 + 0.08, y1 + 0.03, zb], 0.04, 0.04, { id: ID.bois });
      const V = (x, y, k) => new THREE.Vector3(x, y, zb + 0.005 + 0.025 * Math.sin(k * 2.4));
      const L = [];
      const nx = 4;
      for (let i = 0; i < nx; i++) {
        const [xa, xb] = [XN - w / 2 + (w * i) / nx, XN - w / 2 + (w * (i + 1)) / nx];
        const ba = i === 0 || i === nx ? y0 : y0 + 0.16 * Math.min(i, nx - i) / (nx / 2);
        const bb = i + 1 === nx ? y0 : y0 + 0.16 * Math.min(i + 1, nx - i - 1) / (nx / 2);
        L.push([V(xa, y1, i), V(xb, y1, i + 1), V(xb, bb, i + 1), new THREE.Vector3(0, 0, 1)], [V(xa, y1, i), V(xb, bb, i + 1), V(xa, ba, i), new THREE.Vector3(0, 0, 1)]);
      }
      f.add(tris(L), '#c9553f', { id: ID.volet, ...T0 });
      const zh = zb + 0.045;
      const hex = (r, col, dz) => f.add(profZ(Array.from({ length: 6 }, (_, i) => [XN + r * Math.cos((i / 6) * 6.283 + Math.PI / 6), 5.42 + r * Math.sin((i / 6) * 6.283 + Math.PI / 6)]), 0.012), col, { p: [0, 0, zh + dz], id: ID.fleur, ...T0 });
      hex(0.17, '#f0c14f', 0);
      hex(0.11, '#c9553f', 0.008);
      hex(0.06, MIEL, 0.016);
      for (const x of [XN - w / 2 + 0.03, XN + w / 2 - 0.03]) pl(f, '#f0c14f', x, y1, x, y0 + 0.04, 0.035, 0.012, zb + 0.03, ID.fleur);
    });

    // banc des ruches : planche sur deux dés de pierre ; deux ruches de paille côtelées et leur entrée, un
    // pot de miel
    {
      const { x0, x1, z } = BANC;
      for (const x of [x0 + 0.18, x1 - 0.18]) {
        b.add(moellon(0.3, 0.36, 0.36, rnd, 0.03, 0.01), nuance(PIERRES_S[2], rnd), { p: [x, 0.0, z], r: [-Math.PI / 2, 0, 0], id: ID.pierre[0], colorFn: pied(0.3, 0.5), ...T0 });
      }
      boite(b, nuance(POUTRE, rnd), [(x0 + x1) / 2, 0.39, z], x1 - x0, 0.06, 0.4, { id: ID.bois });
      for (const [x, s] of [[x0 + 0.3, 1], [x0 + 0.8, 0.92]]) {
        b.add(RUCHE, PAILLE, { p: [x, 0.42, z], s, id: ID.fleur, colorFn: (c, _x, y) => { if (Math.floor((y - 0.42) * 26) % 2) c.multiplyScalar(0.86); }, ...T0 });
        b.add(profZ([[-0.05, 0], [0.05, 0], [0.035, 0.05], [-0.035, 0.05]], 0.02), '#5a4532', { p: [x, 0.425, z + 0.2 * s], id: ID.fer, ...T0 });
      }
      b.add(POT_MIEL, '#c98563', { p: [x1 - 0.15, 0.42, z + 0.05], id: ID.fleur, ...T0 });
      b.add(G.lathe([[0.001, 0.15], [0.065, 0.15], [0.07, 0.17], [0.001, 0.18]], 10), '#e7dcc4', { p: [x1 - 0.15, 0.42, z + 0.05], id: ID.fleur, ...T0 });
    }

    // seuil de la boutique, usé au milieu (plus clair là où l'on passe) ; balai de genêt contre le mur
    b.add(bloc(rect(1.05, 0.45), 0.12, 0.025), nuance(CHAINE[1], rnd), { p: [xPg, 0.06, AILE.z1 + 0.12], id: ID.pierre[1], mousse: 0, colorFn: (c, x) => c.lerp(new THREE.Color('#e6dfcf'), 0.5 * Math.max(0, 1 - Math.abs(x - xPg) / 0.35)), ...T0 });
    {
      const P = [xPg - 0.45, 0.02, AILE.z1 + 0.5];
      const Q = [xPg - 0.6, 1.45, AILE.z1 + 0.04];
      barre(b, '#a5784c', P, Q, 0.035, 0.035, { id: ID.bois });
      const dir = new THREE.Vector3(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]).normalize();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir));
      b.add(G.lathe([[0.02, 0.0], [0.05, -0.08], [0.085, -0.34], [0.001, -0.36]], 10), '#c9a85e', { p: [P[0] - dir.x * 0.36, P[1] - dir.y * 0.36, P[2] - dir.z * 0.36], r: [e.x, e.y, e.z], id: ID.fleur, ...T0 });
    }

    // gouttière de zinc à l'égout ouest de l'aile, sur crochets, et sa descente jusqu'au sol (dauphin)
    {
      const xe = XA - ((AILE.x1 - AILE.x0) / 2 + 0.3) - 0.04;
      const ye = AILE.YF - ((AILE.x1 - AILE.x0) / 2 + 0.3) * tA - 0.1;
      const [za, zb] = [LUC_A.z + LUC_A.w / 2 + 0.1, AILE.z1 + 0.3];
      b.add(prisme([[-0.07, 0], [-0.06, 0.05], [0, 0.075], [0.06, 0.05], [0.07, 0]], zb - za), ZINC, { p: [xe, ye, (za + zb) / 2], r: [Math.PI / 2, 0, 0], id: ID.fer, ...T0 });
      for (const z of [za + 0.3, (za + zb) / 2, zb - 0.3]) barre(b, FER, [xe - 0.07, ye + 0.02, z], [xe + 0.2, ye + 0.12, z], 0.02, 0.025, { id: ID.fer });
      const z = DESCENTE;
      const xd = AILE.x0 - 0.22;
      barre(b, ZINC, [xe, ye - 0.05, z], [xd, ye - 0.35, z], 0.08, 0.08, { id: ID.fer });
      barre(b, ZINC, [xd, ye - 0.32, z], [xd, 0.32, z], 0.08, 0.08, { id: ID.fer });
      barre(b, ZINC, [xd, 0.36, z], [xd - 0.22, 0.1, z], 0.08, 0.08, { id: ID.fer });
      for (const y of [1.2, 2.9, 4.6]) barre(b, FER, [xd, y, z], [xd + 0.22 - (y < YR ? FRUIT * (1 - y / YR) : 0), y, z], 0.025, 0.03, { id: ID.fer });
      b.add(moellon(0.34, 0.5, 0.06, rnd, 0.02, 0.01), nuance(PIERRES_S[1], rnd), { p: [xd - 0.25, 0.0, z], r: [-Math.PI / 2, 0, 0], id: ID.pierre[1], colorFn: pied(0.1, 0.45), ...T0 });
    }
  }
  // version allégée : la bannière seule, en aplat (la couleur vive se voit de loin)
  else face(b, g, 0, NEF.z1, (f) => f.add(new THREE.PlaneGeometry(0.74, 1.3), '#c9553f', { p: [XN, 5.25, GALERIES.balcon.ext + 0.04], id: ID.volet, ...T0 }));

  // --- toits courbés, verre lumineux -------------------------------------------------------------------
  for (const B of Object.values(BLOCS)) {
    if (B.h.parts.length) b.addBuilt(courber(B.h.build(), B));
    if (B.hg.parts.length) g.addBuilt(courber(B.hg.build(), B));
  }
  // vitres (06/12/2026) : une pièce derrière le verre et, en réaliste, le verre ancien qui reflète le ciel et
  // la rue (shader des lieux, vitreReel) ; les lanternes (petites faces) restent lumineuses
  marquerVitres([g], [LUEUR]);
  return { solid: b, glow: g };
}

export default fiche('BAT-024', 'manoir-tourelles', 'Manoir aux tourelles', part('manoir_tourelles', { v: 0 }), {
  variants: [
    { label: 'Détaillée', params: { v: 0 } },
    { label: 'Allégée (au loin)', params: { v: 1 } },
  ],
  // budget accordé par l'utilisateur le 05/12/2026 (style réaliste détaillé) : 30 000 de près, 4 000 pour
  // la version allégée (avant : 12 000 / 4 000, accordé le 29/11/2026)
  // porté à 45 000 le 05/12/2026 (plus de lierre, accord de l'utilisateur), puis à 95 000 le 06/12/2026 (pierres,
  // ardoises et bois sculptés dans Blender, accord de l'utilisateur)
  budget: { triangles: 95000, lod: 4000 },
  tags: ['village'],
});

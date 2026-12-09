// Maison au balcon (BAT-023), d'après la planche quatre vues fournie le 29/11/2026 : maison de village à
// colombages, enduit crème et pan de bois brun foncé, toit de tuiles à 50° creusé (faîtage plus bas au
// milieu, bouts relevés) avec une lucarne au-dessus de la porte. Façade : porche en appentis sur trois
// poteaux, coupé au droit de la porte par un petit pignon à ferme apparente ; porte cintrée de planches
// dans un encadrement de pierre (piédroits harpés, claveaux, clé) ; perron de trois marches entre deux
// joues de pierre ; fenêtres à volets ouverts ; lanterne murale ; tonneau et seau. Pignon est : grande
// cheminée de pierre à pied élargi et ressaut, balcon de l'étage sur consoles (garde-corps à balustres) et
// sa porte. Arrière : rez-de-chaussée en moellons, étage à pan de bois, deux fenêtres. Pignon ouest :
// appentis sur deux poteaux, lanterne pendue, tonneau. Pignons à décharges courbes. Repère : pied à
// l'origine, façade vers +Z ; cotes dans physique.js.
import * as THREE from 'three';
import { Builder, G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { mulberry32 } from '../../../core/random.js';
import { lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import { prisme, rect, octo, plaque } from '../navire-coque/forme.js';
import { salle, percer, replier, vantail as vantailMobile, marquerVitres } from '../../kit/interieur.js';
import { gondPorte, obstaclesPorteFermee } from '../../kit/salle.js';
import physique, { CORPS, YF, PORCHE, zPorche, APPENTIS, poteauX, BALCON, CHEMINEE, SALLE, RMUR } from './physique.js';

// --- palette : douce et chaude, aucun noir ------------------------------------------------------------
const ENDUIT = '#f2dfba';
const POUTRE = '#8f5d3b';
const POUTRE_F = '#7a4d31';
const VOLIGE = '#8a5a39';
const TUILES = ['#cf6244', '#c4583c', '#d9704f', '#bf553a', '#d46a49'];
const FAITIERE = '#b24e36';
const PIERRES = ['#bfb9ad', '#b0aa9e', '#cbc5b9', '#a7a195'];
const MORTIER = '#d8d1c2';
const CHEMINEE_P = ['#b5afa3', '#c2bcb0', '#a8a296', '#bab4a7'];
const PORTE = '#8e5636';
const PORTE_F = '#774629';
const VOLET = '#86553a';
const VOLET_F = '#714530';
const FER = '#5f554e';
const VERRE = '#6d7f8e'; // vitres sombres, comme sur la planche
const LUEUR = '#ffd27e'; // verre des lanternes (lumineux)
const TONNEAU = '#a86f47';
const T0 = { tint: 0 };

const { L, P, Y0, YE, YS } = CORPS;
const A = (CORPS.PENTE * Math.PI) / 180;
const DEB = 0.45; // débord des égouts
const XT = L / 2 + 0.45; // bout du toit, au-delà des pignons
const COURBE = 0.42; // relèvement des bouts du faîtage (toit creusé)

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
function pl(f, col, x1, y1, x2, y2, w = 0.13, d = 0.07, z0 = 0, id) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  f.add(prisme(LEGER ? chevron(w, d) : plaque(w, d), len, true), col, { p: [(x1 + x2) / 2, (y1 + y2) / 2, z0], r: [0, 0, Math.atan2(-(x2 - x1), y2 - y1)], ...T0, ...(id ? { id } : {}) });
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

// --- toit creusé : les bouts du faîtage se relèvent (de 0 à l'égout à COURBE au faîtage, en x²) --------
// appliqué à tout ce qui suit le toit principal (pans, comble, pignons, faîtière, lucarne)
function courber(geo) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1.2, Math.max(0, (pos.getY(i) - YS) / (YF - YS)));
    pos.setY(i, pos.getY(i) + COURBE * (pos.getX(i) / XT) ** 2 * t);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

// --- pan de toit en tuiles ----------------------------------------------------------------------------
// Repère du pan : origine O sur le faîtage, s descend la pente, n sort du toit, u = n × s le long des
// rangs. Les rangs se recouvrent (tuile en coin : bord bas épais, tête fine glissée sous le rang du dessus,
// sans dessous) et sont
// coupés en tuiles décalées d'un rang à l'autre, teintées et un peu gauchies, à contours alternés.
// rangs(s) → intervalles [a, b] couverts, en coordonnée monde le long de l'axe de u ; rives : bouts du
// pan bordés d'une planche de rive ; seg : voliges coupées en tronçons (pour suivre la courbure).
function pan(dest, ID, rnd, { O, s, n, S, rangs, ux, rives = [], pas = 0.34, tuile = 1.0, e = 0.085, seg = 1, loin = [0.8, 1.3] }) {
  const S3 = new THREE.Vector3(...s).normalize();
  const N3 = new THREE.Vector3(...n).normalize();
  const U3 = new THREE.Vector3().crossVectors(N3, S3);
  const sg = Math.sign(U3.x + U3.y + U3.z); // u suit +axe ou −axe
  const uDe = ([a, c]) => [Math.min(a * sg, c * sg), Math.max(a * sg, c * sg)];
  const f = new Builder(ID.toit[0]);
  const [ua, ub] = uDe(ux);
  const lv = (ub - ua) / seg;
  for (let k = 0; k < seg; k++) f.add(prisme(rect(lv + 0.004, S), 0.1), VOLIGE, { p: [ua + lv * (k + 0.5), -0.05, S / 2], id: ID.bois, ...T0 });
  for (const r of rives) f.add(prisme(rect(0.08, S + 0.04), 0.26), POUTRE_F, { p: [r * sg, -0.06, S / 2], id: ID.bois, ...T0 });
  if (ID.leger) [pas, tuile] = loin; // version allégée : rangs et tuiles plus grands
  const nr = Math.ceil(S / pas);
  for (let i = 0; i < nr; i++) {
    const s0 = Math.max(0, i * pas - 0.12);
    const s1 = Math.min(S, (i + 1) * pas);
    if (s1 - s0 < 0.12) continue;
    const prof = [[s1, 0], [s1, e], [s0, 0.025]];
    const dec = (i % 2) * tuile * 0.5;
    for (const iv of rangs((s0 + s1) / 2)) {
      const [a, c] = uDe(iv);
      for (let k = Math.floor((a - dec) / tuile); dec + k * tuile < c; k++) {
        const g0 = Math.max(a, dec + k * tuile + (ID.leger ? 0 : 0.02));
        const g1 = Math.min(c, dec + (k + 1) * tuile - (ID.leger ? 0 : 0.02));
        if (g1 - g0 < 0.1) continue;
        const col = TUILES[Math.floor(rnd() * TUILES.length)];
        f.add(profX(prof, g1 - g0, true), col, { p: [(g0 + g1) / 2, (rnd() - 0.5) * 0.012, 0], r: [0, 0, (rnd() - 0.5) * 0.035 * Math.min(1, 1 / (g1 - g0))], id: ID.toit[(i + k + 64) % 2], ...T0 });
      }
    }
  }
  const geo = f.build();
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(U3, N3, S3).setPosition(...O));
  dest.addBuilt(geo);
}

// --- baies (repère de face) -----------------------------------------------------------------------------
// fenêtre : vitre sombre en retrait, linteau, appui, chambranle, croisée ; volets de planches ouverts
// (version allégée : vitre, linteau et appui)
function fenetre(f, ID, x, yc, w, h, { volets = false } = {}) {
  boite(f, VERRE, [x, yc, 0.012], w - 0.04, h - 0.04, 0.03, { id: ID.vitre });
  pl(f, POUTRE, x - w / 2 - 0.1, yc + h / 2 + 0.05, x + w / 2 + 0.1, yc + h / 2 + 0.05, 0.12, 0.08);
  pl(f, POUTRE_F, x - w / 2 - 0.08, yc - h / 2 - 0.04, x + w / 2 + 0.08, yc - h / 2 - 0.04, 0.09, 0.13);
  if (ID.leger) return;
  for (const sx of [-1, 1]) pl(f, POUTRE_F, x + sx * (w / 2), yc - h / 2, x + sx * (w / 2), yc + h / 2, 0.08, 0.07);
  pl(f, POUTRE_F, x, yc - h / 2, x, yc + h / 2, 0.045, 0.05);
  pl(f, POUTRE_F, x - w / 2, yc + h * 0.1, x + w / 2, yc + h * 0.1, 0.045, 0.05);
  if (!volets) return;
  // volets ouverts contre le mur : planches et deux barres
  const vw = w / 2 - 0.02;
  for (const sx of [-1, 1]) {
    const xv = x + sx * (w / 2 + 0.05 + vw / 2);
    boite(f, VOLET, [xv, yc, 0.035], vw, h, 0.05, { id: ID.volet });
    for (const y of [yc - h * 0.32, yc + h * 0.32]) pl(f, VOLET_F, xv - vw / 2 + 0.03, y, xv + vw / 2 - 0.03, y, 0.07, 0.03, 0.06);
  }
}
// porte de planches (rectangulaire ou cintrée de rayon r) : vantail, couvre-joints, pentures, anneau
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

// une face (k : 0 façade +Z, 1 est +X, 2 arrière −Z, 3 ouest −X), dessinée dans son repère puis posée ;
// repère de face : x = monde x (façade), −z (est), −x (arrière), z (ouest)
function face(dest, ID, k, dessin) {
  const f = new Builder(ID.bois);
  dessin(f);
  const a = (k * Math.PI) / 2;
  const dist = k % 2 ? L / 2 : P / 2;
  if (f.parts.length) dest.addBuilt(f.build(), { p: [Math.sin(a) * dist, 0, Math.cos(a) * dist], r: [0, a, 0] });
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

// --- tonneau cerclé et seau (profils tournés, 8 douelles) ---------------------------------------------
const FUT = G.lathe([[0.001, 0], [0.25, 0], [0.305, 0.3], [0.25, 0.62], [0.001, 0.62]], 8);
const CERCLES = [G.lathe([[0.286, 0.08], [0.29, 0.15]], 8), G.lathe([[0.29, 0.47], [0.286, 0.54]], 8)];
const SEAU = G.lathe([[0.001, 0], [0.15, 0], [0.18, 0.3], [0.165, 0.3], [0.001, 0.27]], 8);
const CERCLE_S = G.lathe([[0.157, 0.06], [0.163, 0.11]], 8);
function tonneau(b, x, z, rot = 0) {
  const id = nextId();
  b.add(FUT, TONNEAU, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
  for (const c of CERCLES) b.add(c, FER, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
}

// --- appentis : toit d'un seul pan contre un pignon (sx : côté), poteaux à aisseliers sur dés de pierre --
function appentis(b, ID, rnd, { sx, z0, z1, haut, ext, poteaux }) {
  const ga = Math.PI / 6;
  const S = (ext + 0.15) / Math.cos(ga);
  pan(b, ID, rnd, {
    O: [(sx * L) / 2, haut, 0], s: [sx * Math.cos(ga), -Math.sin(ga), 0], n: [sx * Math.sin(ga), Math.cos(ga), 0],
    S, ux: [z0, z1], rangs: () => [[z0, z1]], rives: [z0, z1], pas: 0.36,
  });
  const xo = poteauX({ sx, ext });
  const yb = haut - Math.tan(ga) * (ext - 0.12) - 0.2;
  barre(b, POUTRE_F, [(sx * L) / 2 + sx * 0.06, haut - 0.16, z0], [(sx * L) / 2 + sx * 0.06, haut - 0.16, z1], 0.12, 0.14, { id: ID.bois });
  barre(b, POUTRE_F, [xo, yb, z0 - 0.05], [xo, yb, z1 + 0.05], 0.15, 0.15, { id: ID.bois });
  for (const z of poteaux) {
    b.add(prisme(ID.leger ? rect(0.17, 0.17) : octo(0.17, 0.17, 0.04), yb), POUTRE, { p: [xo, yb / 2, z], id: ID.bois, ...T0 });
    for (const dz of [-1, 1]) {
      if (ID.leger || (dz < 0 && z - 0.3 < z0) || (dz > 0 && z + 0.3 > z1)) continue;
      barre(b, POUTRE, [xo, yb - 0.45, z], [xo, yb - 0.05, z + dz * 0.4], 0.09, 0.09, { id: ID.bois });
    }
    if (!ID.leger) b.add(prisme(octo(0.26, 0.26, 0.05), 0.14), PIERRES[1], { p: [xo, 0.07, z], id: ID.pierre[0], ...T0 });
  }
  return { xo, yb };
}

export function maisonBalcon(p) {
  const leger = p.v === 1; // version allégée, pour la vue lointaine
  LEGER = leger;
  const rnd = mulberry32(2023);
  const b = new Builder();
  const h = new Builder(); // tout ce qui suit la courbure du toit
  const g = new Builder();
  const ID = {
    mur: b.defaultId, bois: nextId(), toit: [nextId(), nextId()], pierre: [nextId(), nextId()], mortier: nextId(),
    fer: nextId(), vitre: nextId(), volet: nextId(), porte: nextId(), cheminee: [nextId(), nextId()], balcon: nextId(), leger,
  };

  // maçonnerie (repère de face) : assises de moellons à joints croisés sur un fond de mortier
  const maconnerie = (f, x0, x1, y0, y1, hc, [lmin, lvar] = [0.62, 0.4]) => {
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
  const socle = (f, segs) => { for (const [x0, x1] of segs) maconnerie(f, x0, x1, 0, Y0, Y0, [0.36, 0.2]); };
  // pan de bois commun : sablière basse (segments), plancher de l'étage, sablière haute
  const traverses = (f, len, basses, haute = [[-len / 2 - 0.12, len / 2 + 0.12]]) => {
    for (const [x0, x1] of basses) pl(f, POUTRE, x0, Y0 + 0.07, x1, Y0 + 0.07, 0.14, 0.07);
    pl(f, POUTRE_F, -len / 2 - 0.05, YE, len / 2 + 0.05, YE, 0.2, 0.1);
    for (const [x0, x1] of haute) pl(f, POUTRE_F, x0, YS - 0.06, x1, YS - 0.06, 0.18, 0.1);
  };
  const poteaux = (f, xs, y0, y1) => { for (const x of xs) pl(f, POUTRE, x, y0, x, y1, 0.13, 0.07); };

  // --- volumes enduits : corps, comble en tronçons (pour suivre la courbure) --------------------------
  boite(b, ENDUIT, [0, (0.3 + YS) / 2, 0], L, YS - 0.3, P, { id: ID.mur });
  const nCo = leger ? 3 : 6;
  for (let i = 0; i < nCo; i++) {
    const lc = (L - 0.02) / nCo;
    h.add(profX([[-P / 2, 0], [P / 2, 0], [0, YF - YS]], lc + 0.004), ENDUIT, { p: [-L / 2 + 0.01 + lc * (i + 0.5), YS, 0], id: ID.mur, ...T0 });
  }

  // --- poteaux et dés d'angle -------------------------------------------------------------------------
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.add(prisme(leger ? rect(0.24, 0.24) : octo(0.24, 0.24, 0.06), YS - Y0), POUTRE_F, { p: [(sx * L) / 2, (Y0 + YS) / 2, (sz * P) / 2], id: ID.bois, ...T0 });
    boite(b, PIERRES[(sx + sz + 4) % 4], [(sx * L) / 2, Y0 / 2 + 0.02, (sz * P) / 2], 0.44, Y0 + 0.04, 0.44, { id: ID.pierre[1] });
  }

  // --- façade (+Z) : porte cintrée dans son encadrement de pierre, fenêtres à volets -------------------
  const DX = PORCHE.porte;
  const DW = 1.0;
  const DH = 1.85;
  face(b, ID, 0, (f) => {
    socle(f, [[-L / 2 + 0.12, L / 2 - 0.12]]);
    traverses(f, L, [[-L / 2 + 0.12, DX - 0.82], [DX + 0.82, L / 2 - 0.12]]);
    poteaux(f, [-2.55, -0.42, 1.38], Y0 + 0.14, YE - 0.1);
    poteaux(f, [-1.6, -0.1, 1.38], YE + 0.1, YS - 0.15);
    pl(f, POUTRE, 2.85, Y0 + 0.16, 2.0, YE - 0.12, 0.12, 0.065);
    pl(f, POUTRE, -2.85, YE + 0.12, -1.67, YS - 0.17, 0.12, 0.065);
    pl(f, POUTRE, -0.03, YS - 0.17, 1.31, YE + 0.12, 0.12, 0.065);
    fenetre(f, ID, -1.5, 1.62, 0.78, 0.9, { volets: true });
    fenetre(f, ID, 2.2, 3.5, 0.6, 0.68, { volets: true });
    // porte cintrée, piédroits harpés et claveaux (la clé plus haute) ; maison praticable : le vantail
    // fixe est replié (triangles nuls, repères des faces gardés), un vantail mobile le remplace
    const k0 = f.parts.length;
    vantail(f, ID, DX, Y0, DW, DH, true);
    if (!leger) replier(f, k0);
    const r = DW / 2;
    const yc = Y0 + DH - r;
    const nj = leger ? 1 : 3;
    for (const sx of [-1, 1]) for (let j = 0; j < nj; j++) {
      const w = leger ? 0.26 : (j + (sx > 0 ? 1 : 0)) % 2 ? 0.22 : 0.3;
      const hj = (yc - Y0) / nj;
      f.add(prisme(pierreP(w - 0.03, 0.13), hj - 0.03, true), PIERRES[(j + 2) % 4], { p: [DX + sx * (r + 0.01 + w / 2), Y0 + hj * (j + 0.5), 0], id: ID.pierre[(j + (sx > 0 ? 1 : 0)) % 2], ...T0 });
    }
    const nv = leger ? 3 : 7;
    for (let i = 0; i < nv; i++) {
      const [a0, a1] = [(i / nv) * Math.PI + 0.012, ((i + 1) / nv) * Math.PI - 0.012];
      const r1 = r + (i === (nv - 1) / 2 ? 0.27 : 0.22);
      const arc = [[r + 0.01, a0], [r1, a0], [r1, a1], [r + 0.01, a1]].map(([rr, a]) => [DX + rr * Math.cos(a), yc + rr * Math.sin(a)]);
      f.add(profZ(arc, 0.13), PIERRES[i % 4], { p: [0, 0, 0.065], id: ID.pierre[i % 2], ...T0 });
    }
  });
  lanterne(b, g, ID, 1.72, 2.2, P / 2 + 0.06, [0, 1]);

  // perron : trois marches de 17 cm entre deux joues de pierre
  for (let k = 0; k < 3; k++) {
    const top = (Y0 / 3) * (k + 1);
    const d = 0.35 * (3 - k) + 0.02;
    b.add(prisme(leger ? rect(1.6 - k * 0.12, d) : octo(1.6 - k * 0.12, d, 0.04), top), PIERRES[(k + 2) % 4], { p: [DX, top / 2, P / 2 + d / 2 - 0.02], id: ID.pierre[k % 2], ...T0 });
  }
  for (const sx of [-1, 1]) {
    boite(b, PIERRES[1], [DX + sx * 0.88, 0.31, P / 2 + 0.37], 0.24, 0.62, 0.74, { id: ID.pierre[0] });
    boite(b, PIERRES[3], [DX + sx * 0.88, 0.17, P / 2 + 0.93], 0.24, 0.34, 0.38, { id: ID.pierre[1] });
  }

  // --- porche : appentis sur trois poteaux, coupé par un petit pignon au droit de la porte --------------
  {
    const { x0, x1, haut, ext, wa } = PORCHE;
    const ga = Math.PI / 6;
    const YA = 3.4; // faîtage du petit pignon
    const ba = Math.atan2(YA - 2.45, wa);
    const ZA = P / 2 + ext;
    pan(b, ID, rnd, {
      O: [0, haut, P / 2], s: [0, -Math.sin(ga), Math.cos(ga)], n: [0, Math.cos(ga), Math.sin(ga)],
      S: (ext + 0.12) / Math.cos(ga), ux: [x0, x1], rives: [x0, x1], pas: 0.34,
      rangs: (s) => {
        const hx = (YA - (haut - s * Math.sin(ga))) / Math.tan(ba) - 0.1;
        return hx > 0 ? [[x0, DX - hx], [DX + hx, x1]] : [[x0, x1]];
      },
    });
    for (const sx of [-1, 1]) {
      pan(b, ID, rnd, {
        O: [DX, YA, 0], s: [sx * Math.cos(ba), -Math.sin(ba), 0], n: [sx * Math.sin(ba), Math.cos(ba), 0],
        S: (wa + 0.12) / Math.cos(ba), ux: [P / 2 - 0.05, ZA + 0.15], rives: [ZA + 0.15], pas: 0.32,
        rangs: (s) => {
          const y = YA - s * Math.sin(ba);
          return [[Math.max(P / 2 - 0.05, P / 2 + (haut - y) / Math.tan(ga) - 0.15), ZA + 0.15]];
        },
      });
    }
    b.add(G.cyl(0.07, 0.07, ZA + 0.15 - P / 2, 6), FAITIERE, { p: [DX, YA + 0.06, (ZA + 0.15 + P / 2) / 2], r: [Math.PI / 2, 0, 0], id: ID.toit[1], ...T0 });
    // lambourde, sablière, poteaux à aisseliers sur dés de pierre
    const yb = haut - Math.tan(ga) * (ext - 0.12) - 0.2;
    barre(b, POUTRE_F, [-L / 2, haut - 0.16, P / 2 + 0.06], [x1, haut - 0.16, P / 2 + 0.06], 0.14, 0.12, { id: ID.bois });
    barre(b, POUTRE_F, [x0 - 0.04, yb, zPorche], [x1 + 0.04, yb, zPorche], 0.15, 0.15, { id: ID.bois });
    for (const x of PORCHE.poteaux) {
      b.add(prisme(leger ? rect(0.17, 0.17) : octo(0.17, 0.17, 0.04), yb), POUTRE, { p: [x, yb / 2, zPorche], id: ID.bois, ...T0 });
      if (leger) continue;
      for (const dx of [-1, 1]) if (x + dx * 0.4 > x0 && x + dx * 0.4 < x1) barre(b, POUTRE, [x, yb - 0.45, zPorche], [x + dx * 0.4, yb - 0.05, zPorche], 0.09, 0.09, { id: ID.bois });
      barre(b, POUTRE, [x, yb - 0.45, zPorche], [x, yb - 0.05, zPorche - 0.4], 0.09, 0.09, { id: ID.bois });
      b.add(prisme(octo(0.26, 0.26, 0.05), 0.14), PIERRES[1], { p: [x, 0.07, zPorche], id: ID.pierre[0], ...T0 });
    }
    // ferme apparente du petit pignon : entrait, tympan enduit, poinçon, contrefiches
    const ye = 2.42;
    barre(b, POUTRE_F, [DX - wa - 0.06, ye, ZA - 0.06], [DX + wa + 0.06, ye, ZA - 0.06], 0.13, 0.13, { id: ID.bois });
    b.add(profZ([[DX - wa + 0.1, 0], [DX + wa - 0.1, 0], [DX, YA - ye - 0.12]], 0.04), ENDUIT, { p: [0, ye, ZA - 0.1], id: ID.mur, ...T0 });
    if (!leger) {
      barre(b, POUTRE, [DX, ye + 0.05, ZA - 0.05], [DX, YA - 0.08, ZA - 0.05], 0.1, 0.07, { id: ID.bois });
      for (const sx of [-1, 1]) barre(b, POUTRE, [DX + sx * 0.06, ye + 0.08, ZA - 0.05], [DX + sx * 0.42, ye + 0.48, ZA - 0.05], 0.08, 0.06, { id: ID.bois });
    }
  }

  // --- arrière (−Z) : rez en moellons traversé de deux poteaux, étage à pan de bois -------------------
  face(b, ID, 2, (f) => {
    maconnerie(f, -L / 2 + 0.12, L / 2 - 0.12, 0, YE - 0.08, 0.5);
    for (const x of [-1.0, 1.0]) pl(f, POUTRE, x, 0.06, x, YE - 0.1, 0.15, 0.12);
    traverses(f, L, []);
    poteaux(f, [-1.25, 0.95], YE + 0.1, YS - 0.15);
    pl(f, POUTRE, -2.85, YE + 0.12, -1.32, YS - 0.17, 0.12, 0.065);
    pl(f, POUTRE, -1.18, YS - 0.17, -0.32, YE + 0.12, 0.12, 0.065);
    fenetre(f, ID, 1.85, 3.52, 0.5, 0.6);
    fenetre(f, ID, 0.3, 3.52, 0.5, 0.6);
  });

  // --- pignon est (+X) : cheminée, porte du balcon, fenêtre du rez, décharges courbes ------------------
  const C = CHEMINEE;
  const cl = -C.z; // la cheminée dans le repère de la face est
  face(h, ID, 1, (f) => {
    const [g0, g1] = [cl - C.w0 / 2 - 0.02, cl + C.w0 / 2 + 0.02];
    socle(f, [[-P / 2 + 0.12, g0], [g1, P / 2 - 0.12]]);
    const pb = -(BALCON.z0 + BALCON.z1) / 2 - 0.05; // porte du balcon
    traverses(f, P, [[-P / 2 + 0.12, g0], [g1, P / 2 - 0.12]], [[-P / 2 - 0.12, pb - 0.48], [pb + 0.48, P / 2 + 0.12]]);
    poteaux(f, [-1.2, 1.38], Y0 + 0.14, YE - 0.1);
    pl(f, POUTRE, -2.25, Y0 + 0.16, -1.27, YE - 0.12, 0.12, 0.065);
    pl(f, POUTRE, -1.2, 1.6, g0, 1.6, 0.11, 0.065);
    fenetre(f, ID, 1.85, 1.62, 0.48, 0.62);
    pl(f, POUTRE, 1.12, YS - 0.17, 2.22, YE + 0.12, 0.12, 0.065);
    // porte du balcon : chambranle, linteau, vantail
    vantail(f, ID, pb, YE + 0.1, 0.78, 1.72);
    for (const sx of [-1, 1]) pl(f, POUTRE_F, pb + sx * 0.44, YE + 0.1, pb + sx * 0.44, YE + 1.9, 0.12, 0.08);
    pl(f, POUTRE_F, pb - 0.56, YE + 1.9, pb + 0.56, YE + 1.9, 0.14, 0.09);
    // pignon : décharges courbes de part et d'autre de la cheminée
    courbe(f, [-2.05, YS + 0.12], [-1.25, YS + 0.9], [-0.55, YS + 1.72]);
    courbe(f, [2.1, YS + 0.12], [1.6, YS + 0.7], [1.05, YS + 1.38]);
  });

  // cheminée de pierre (pied élargi, ressaut, fût, couronnement, souche) : assises à joints croisés,
  // pierres un peu saillantes ; dos ouvert contre le mur sous l'égout
  {
    const assises = (y0, y1, w, d, n, parAssise) => {
      const ha = (y1 - y0) / n;
      for (let i = 0; i < n; i++) {
        const cuts = leger ? [-w / 2, w / 2] : parAssise === 2 ? [-w / 2, (i % 2 ? 0.14 : -0.14) + (rnd() - 0.5) * 0.08, w / 2] : [-w / 2, -w / 6 + (i % 2) * 0.16, w / 6 + (i % 2) * 0.16, w / 2];
        for (let j = 0; j < cuts.length - 1; j++) {
          const sail = leger ? 0 : (rnd() - 0.5) * 0.05;
          const yc = y0 + ha * (i + 0.5);
          const ferme = yc + ha / 2 > YS - 0.3;
          // profil le long de X (dos vers −X) et de Z
          const pr = rect(d + sail, cuts[j + 1] - cuts[j] - 0.03);
          b.add(prisme(pr, ha - 0.025, !ferme), CHEMINEE_P[Math.floor(rnd() * CHEMINEE_P.length)], { p: [L / 2 + (d + sail) / 2, yc, C.z + (cuts[j] + cuts[j + 1]) / 2], id: ID.cheminee[(i + j) % 2], ...T0 });
        }
      }
    };
    assises(0, C.h0, C.w0, C.d0, leger ? 2 : 4, 3);
    // ressaut : glacis de pierre du pied vers le fût
    b.add(prisme(leger ? rect(C.d0 - 0.06, C.w0 - 0.1) : octo(C.d0 - 0.04, C.w0 - 0.06, 0.12), 0.22), CHEMINEE_P[0], { p: [L / 2 + (C.d0 - 0.04) / 2, C.h0 + 0.11, C.z], id: ID.cheminee[0], ...T0 });
    assises(C.h0 + 0.22, C.h, C.w1, C.d1, leger ? 5 : 13, 2);
    const xc = L / 2 + C.d1 / 2;
    b.add(prisme(octo(C.d1 + 0.16, C.w1 + 0.16, 0.05), 0.15), CHEMINEE_P[3], { p: [xc, C.h + 0.075, C.z], id: ID.cheminee[0], ...T0 });
    b.add(prisme(octo(C.d1 - 0.12, C.w1 - 0.36, 0.05), 0.3), CHEMINEE_P[2], { p: [xc, C.h + 0.3, C.z], id: ID.cheminee[1], ...T0 });
    if (!leger) boite(b, '#766b62', [xc, C.h + 0.45, C.z], C.d1 - 0.3, 0.04, C.w1 - 0.54, { id: ID.fer });
  }

  // balcon de l'étage : solives sur aisseliers, plancher, rive, garde-corps à balustres
  {
    const { z0, z1, ext } = BALCON;
    const yB = YE + 0.1;
    const xe = L / 2 + ext;
    for (const z of [z0 + 0.12, (z0 + z1) / 2, z1 - 0.12]) {
      boite(b, POUTRE_F, [L / 2 + (ext + 0.05) / 2, yB - 0.14, z], ext + 0.05, 0.16, 0.14, { id: ID.bois });
      barre(b, POUTRE, [L / 2 + 0.04, yB - 0.95, z], [xe - 0.2, yB - 0.2, z], 0.11, 0.11, { id: ID.bois });
    }
    const nPl = leger ? 1 : 4;
    for (let i = 0; i < nPl; i++) boite(b, '#9a6845', [L / 2 + (ext / nPl) * (i + 0.5), yB - 0.03, (z0 + z1) / 2], ext / nPl - (leger ? 0 : 0.015), 0.06, z1 - z0, { id: ID.balcon });
    boite(b, POUTRE_F, [xe, yB - 0.08, (z0 + z1) / 2], 0.1, 0.16, z1 - z0 + 0.04, { id: ID.bois });
    // garde-corps : poteaux d'angle à chapeau, main courante et lisse basse sur trois côtés, balustres
    const coins = [[L / 2 + 0.08, z0 + 0.05], [xe - 0.05, z0 + 0.05], [xe - 0.05, z1 - 0.05], [L / 2 + 0.08, z1 - 0.05]];
    for (const [x, z] of coins) {
      boite(b, POUTRE_F, [x, yB + 0.5, z], 0.1, 1.0, 0.1, { id: ID.bois });
      if (!leger) boite(b, POUTRE_F, [x, yB + 1.03, z], 0.14, 0.06, 0.14, { id: ID.bois });
    }
    for (let k = 0; k < 3; k++) {
      const [A0, B0] = [coins[k], coins[k + 1]];
      barre(b, POUTRE, [A0[0], yB + 0.94, A0[1]], [B0[0], yB + 0.94, B0[1]], 0.09, 0.07, { id: ID.balcon });
      if (leger) {
        barre(b, POUTRE, [A0[0], yB + 0.45, A0[1]], [B0[0], yB + 0.45, B0[1]], 0.06, 0.8, { id: ID.balcon });
        continue;
      }
      barre(b, POUTRE, [A0[0], yB + 0.1, A0[1]], [B0[0], yB + 0.1, B0[1]], 0.07, 0.06, { id: ID.balcon });
      const lg = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]);
      const nb = Math.max(1, Math.round(lg / 0.21) - 1);
      for (let i = 1; i <= nb; i++) {
        const t = i / (nb + 1);
        boite(b, POUTRE, [A0[0] + (B0[0] - A0[0]) * t, yB + 0.52, A0[1] + (B0[1] - A0[1]) * t], 0.045, 0.8, 0.045, { id: ID.balcon });
      }
    }
  }

  // --- pignon ouest (−X) : fenêtres à volets, décharges, fenêtre de comble et poinçon -------------------
  face(h, ID, 3, (f) => {
    socle(f, [[-P / 2 + 0.12, P / 2 - 0.12]]);
    traverses(f, P, [[-P / 2 + 0.12, P / 2 - 0.12]]);
    poteaux(f, [-1.3, 0.35], Y0 + 0.14, YE - 0.1);
    pl(f, POUTRE, -2.25, Y0 + 0.16, -1.37, YE - 0.12, 0.12, 0.065);
    pl(f, POUTRE, -1.23, YE - 0.12, 0.28, Y0 + 0.16, 0.12, 0.065);
    fenetre(f, ID, 1.3, 1.62, 0.68, 0.85, { volets: true });
    poteaux(f, [-0.9, 0.6], YE + 0.1, YS - 0.15);
    pl(f, POUTRE, -2.25, YE + 0.12, -0.97, YS - 0.17, 0.12, 0.065);
    fenetre(f, ID, 1.45, 3.55, 0.55, 0.62);
    fenetre(f, ID, 0, YS + 0.95, 0.5, 0.55);
    pl(f, POUTRE, 0, YS + 1.32, 0, YF - 0.1, 0.13, 0.07);
    courbe(f, [-2.05, YS + 0.12], [-1.25, YS + 0.9], [-0.5, YS + 1.75]);
    courbe(f, [2.05, YS + 0.12], [1.25, YS + 0.9], [0.5, YS + 1.75]);
  });

  // --- lucarne au-dessus de la porte : jouées enduites, pan de bois, fenêtre, toit à deux pans ----------
  const tA = Math.tan(A);
  {
    const XD = DX;
    const WD = 1.15;
    const ZD = 1.45;
    const yd0 = 6.35;
    const yd1 = yd0 + WD / 2 + 0.1;
    boite(h, ENDUIT, [XD, (5.2 + yd0) / 2, ZD - 0.45], WD, yd0 - 5.2, 0.9, { id: ID.mur });
    h.add(profZ([[-WD / 2, 0], [WD / 2, 0], [0, yd1 - yd0]], ZD - 0.15), ENDUIT, { p: [XD, yd0, (ZD + 0.15) / 2], id: ID.mur, ...T0 });
    const fz = new Builder(ID.bois);
    const yr = YF - ZD * tA; // pied de la lucarne sur le toit
    for (const sx of [-1, 1]) pl(fz, POUTRE_F, sx * (WD / 2 - 0.06), yr, sx * (WD / 2 - 0.06), yd0, 0.12, 0.07);
    pl(fz, POUTRE_F, -WD / 2, yd0 - 0.05, WD / 2, yd0 - 0.05, 0.12, 0.08);
    fenetre(fz, ID, 0, yr + 0.45 + 0.24, 0.5, 0.5);
    h.addBuilt(fz.build(), { p: [XD, 0, ZD] });
    const bd = Math.PI / 4;
    for (const sx of [-1, 1]) {
      pan(h, ID, rnd, {
        O: [XD, yd1, 0], s: [sx * Math.cos(bd), -Math.sin(bd), 0], n: [sx * Math.sin(bd), Math.cos(bd), 0],
        S: (WD / 2 + 0.16) / Math.cos(bd), ux: [0.1, ZD + 0.22], rives: [ZD + 0.22], pas: 0.3, tuile: 0.6,
        rangs: (s) => [[Math.max(0.1, (YF - (yd1 - s * Math.sin(bd))) / tA - 0.12), ZD + 0.22]],
      });
    }
    // noues : bandes de tuiles posées sur la jonction avec le toit, qui couvrent le bout des rangs
    if (!leger) for (const sx of [-1, 1]) {
      const ye = yd1 - (WD / 2 + 0.16);
      const A0 = [XD + sx * (WD / 2 + 0.16), ye + 0.11, (YF - ye) / tA];
      const B0 = [XD, yd1 + 0.02, (YF - yd1) / tA];
      barre(h, FAITIERE, A0, B0, 0.17, 0.17, { id: ID.toit[1] });
    }
    h.add(G.cyl(0.07, 0.07, ZD + 0.22 - 0.2, 6), FAITIERE, { p: [XD, yd1 + 0.05, (ZD + 0.22 + 0.2) / 2], r: [Math.PI / 2, 0, 0], id: ID.toit[1], ...T0 });
  }

  // --- toit principal : deux pans creusés, rives, faîtière en tronçons, abouts de pannes -------------
  const S = (P / 2 + DEB) / Math.cos(A);
  const [cA, sA] = [Math.cos(A), Math.sin(A)];
  const seg = leger ? 4 : 8;
  pan(h, ID, rnd, { O: [0, YF, 0], s: [0, -sA, cA], n: [0, cA, sA], S, ux: [-XT, XT], rives: [-XT, XT], rangs: () => [[-XT, XT]], seg, pas: 0.35, tuile: 1.25, loin: [1.1, 2.2] });
  pan(h, ID, rnd, { O: [0, YF, 0], s: [0, -sA, -cA], n: [0, cA, -sA], S, ux: [-XT, XT], rives: [-XT, XT], rangs: () => [[-XT, XT]], seg, pas: 0.35, tuile: 1.25, loin: [1.1, 2.2] });
  const nf = leger ? 4 : 5;
  for (let i = 0; i < nf; i++) {
    const lf = (2 * XT + 0.1) / nf;
    h.add(G.cyl(0.12, 0.12, lf + 0.01, 6), FAITIERE, { p: [-XT - 0.05 + lf * (i + 0.5), YF + 0.07, 0], r: [0, 0, Math.PI / 2], id: ID.toit[1], ...T0 });
  }
  if (!leger) for (const sx of [-1, 1]) for (const [z, y] of [[0, YF - 0.3], [-1.3, YF - 1.85], [1.3, YF - 1.85]]) {
    if (sx > 0 && Math.abs(z - C.z) < 0.9) continue; // derrière la cheminée
    boite(h, POUTRE_F, [sx * (L / 2 + 0.2), y, z], 0.4, 0.16, 0.16, { id: ID.bois });
  }
  b.addBuilt(courber(h.build()));

  // --- appentis ouest : lanterne pendue, tonneau -------------------------------------------------------
  const ouest = appentis(b, ID, rnd, APPENTIS);
  lanterne(b, g, ID, ouest.xo, ouest.yb - 0.08, -1.3, null);

  // --- abords : tonneau et seau sous le porche, tonneau sous l'appentis --------------------------------
  // vitres : une pièce derrière le verre (shader des lieux)
  marquerVitres([b], [VERRE]);
  if (leger) return { solid: b, glow: g, obstacles: lire(physique.obstacles, p) };
  tonneau(b, -2.72, P / 2 + 0.48, 0.3);
  const ids = nextId();
  b.add(SEAU, TONNEAU, { p: [-2.2, 0, P / 2 + 0.34], id: ids, ...T0 });
  b.add(CERCLE_S, FER, { p: [-2.2, 0, P / 2 + 0.34], id: ids, ...T0 });
  tonneau(b, -3.62, -1.7, 1.2);

  // --- intérieur visitable : porte percée dans le corps enduit (pièce 0), salle, vantail mobile --------
  percer(b, 0, SALLE, 'S');
  const vp = new Builder(ID.bois);
  vantail(vp, ID, DX, Y0, DW, DH, true);
  const bp = new Builder().addBuilt(vp.build(), { p: [0, 0, P / 2] });
  const G0 = gondPorte(SALLE);
  const interieur = salle(SALLE, { enduit: '#f2e4c6', bois: POUTRE, boisF: POUTRE_F }, mulberry32(7023));
  return {
    solid: b, glow: g, interieur, salle: SALLE,
    portes: [{ geo: vantailMobile(bp, [G0.x, 0, G0.z]), pivot: [G0.x, 0, G0.z], angle: G0.angle, ferme: obstaclesPorteFermee(SALLE, { r: RMUR }) }],
    obstacles: lire(physique.obstacles, p), decks: lire(physique.decks, p), escalade: physique.escalade,
  };
}

export default fiche('BAT-023', 'maison-balcon', 'Maison au balcon', part('maison_balcon', { v: 0 }), {
  variants: [
    { label: 'Détaillée', params: { v: 0 } },
    { label: 'Allégée (au loin)', params: { v: 1 } },
  ],
  // budget accordé par l'utilisateur le 29/11/2026 : 7 000 de près, 2 500 pour la version allégée ;
  // porté à 8 000 le 30/11/2026 (intérieur visitable, accord de l'utilisateur)
  budget: { triangles: 8000, lod: 2500 },
  tags: ['village'],
});

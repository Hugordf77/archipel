// Manoir aux tourelles (BAT-024), remonté le 22/12/2026 d'après la planche quatre vues (reference.png), avec les pièces
// communes de l'atelier des maisons (kit/maison/maison.js) et les matières du catalogue. Rez de moellons ajustés à fruit,
// étages en pan de bois épais sur enduit à la chaux, en encorbellement ; toits d'ardoises creusés à grosses pannes
// faîtières qui dépassent. Trois corps : l'aile gauche (pignon sur rue, galerie couverte, petite porte sous auvent), le grand
// pignon central en avancée (portail cintré, perron, balcon et sa porte) et le corps droit au grand pignon latéral (est).
// Grande tourelle à huit pans à l'angle avant droit, petite à l'angle arrière gauche : fût étroit, tambour en surplomb,
// flèche en chapeau. Repère : pied à l'origine, façade vers +Z ; cotes dans physique.js.
import * as THREE from 'three';
import { G } from '../../../render/builder.js';
import { nextId } from '../../../core/globals.js';
import { lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import { lierre, mousseTouffes } from '../../kit/lierre.js';
import { prisme, rect, tris } from '../navire-coque/forme.js';
import { maison, courber, moins, profX, profZ, latte, COROLLE, FEUILLE } from '../../kit/maison/maison.js';
import { bloc, blocX, blocZ, pierre } from '../../kit/maison/pieces.js';
import { C, ARDOISES, FAITIERE, PIERRES, PIERRES_S, CHAINE, FEUILLES, FLEURS, T0, BuilderM, nuance, pied } from '../../kit/maison/matiere.js';
import physique, {
  NIV, FRUIT, AILE, NEF, CORPS, XN, XA, ZC, TOUR, TOURELLE, PERRON, GALERIES, APPENTIS, AUVENTS, planFace,
  CHEMINEES, RAMPES, ABORDS, BANC, zPerron,
} from './physique.js';

const { ENDUIT, POUTRE, POUTRE_F, PLANCHER, FER, LUEUR, TONNEAU, CAISSE, BUCHE, POT, PAILLE, MIEL, MANCHE, ENSEIGNE } = C;
const { YR, Y2, YS } = NIV;
const FR = Math.atan2(FRUIT, YR); // inclinaison du rez
const moellon = (w, h, d, rnd, c = 0, j = 0.026) => pierre(w, h, d, rnd, j <= 0.01);

// --- tonneau cerclé (profil tourné, 8 douelles) --------------------------------------------------------
const FUT = G.lathe([[0.001, 0], [0.25, 0], [0.305, 0.3], [0.25, 0.62], [0.001, 0.62]], 8);
const CERCLES = [G.lathe([[0.286, 0.08], [0.29, 0.15]], 8), G.lathe([[0.29, 0.47], [0.286, 0.54]], 8)];
function tonneau(b, x, z, rot = 0) {
  const id = nextId();
  b.add(FUT, TONNEAU, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
  for (const c of CERCLES) b.add(c, FER, { p: [x, 0, z], r: [0, rot, 0], id, ...T0 });
}
const POT_G = G.lathe([[0.001, 0], [0.12, 0], [0.18, 0.27], [0.2, 0.28], [0.2, 0.33], [0.15, 0.33]], 10);
// ruche de paille côtelée, pot de miel en grès
const RUCHE = G.lathe([[0.001, 0], [0.2, 0], [0.215, 0.04], [0.2, 0.08], [0.208, 0.12], [0.19, 0.16], [0.188, 0.2], [0.16, 0.24], [0.148, 0.27], [0.11, 0.31], [0.075, 0.34], [0.001, 0.36]], 10);
const POT_MIEL = G.lathe([[0.001, 0], [0.06, 0], [0.075, 0.06], [0.07, 0.13], [0.06, 0.15], [0.001, 0.15]], 10);

// Une géométrie par version, partagée par toutes les poses ; le mode Création en fait une copie avant de repeindre une
// face (gameplay/faces.js)
const FAITS = new Map();
const fige = (bld) => { const geo = bld.build(); return { parts: [geo], build: () => geo }; };
// portes à fleur de mur, pour l'habillage des bourgs (world/decor/Habillage.js : ni lierre ni pot devant) : façade (perron
// compris), boutique, porte charretière ; côtés 0 façade, 1 est, 2 arrière, 3 ouest, repère de face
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
  const M = maison({ leger, graine: 2024 });
  const { rnd, b, g, ID, un, face, boite, barre, pl, courbe, chevilles, maconnerie, claveaux, baiePorte, baieRect, baieRez, jardiniere, fenetre, fenetreRez, fenetreC, vantail } = M;
  const { poteaux, croix, aisselier, pignon, epi, pan, faitage, pannes, appentis, galerie, lanterne, cheminee, tourelle, PENTA } = M;
  // tout ce qui suit la courbure d'un toit (pignons, combles, pans, lucarnes), par corps
  const BLOCS = {
    A: { axe: 'z', c: (AILE.z0 + AILE.z1) / 2, demi: (AILE.z1 - AILE.z0) / 2 + 0.3, y0: AILE.YS - 0.3, y1: AILE.YF, k: 0.7 },
    N: { axe: 'z', c: (NEF.z0 + NEF.z1) / 2, demi: (NEF.z1 - NEF.z0) / 2 + 0.35, y0: NEF.YS - 0.3, y1: NEF.YF, k: 0.95 },
    C: { axe: 'x', c: XN, demi: CORPS.x1 + 0.35 - XN, y0: CORPS.YS - 0.3, y1: CORPS.YF, k: 0.85 },
  };
  for (const B of Object.values(BLOCS)) [B.h, B.hg] = [new BuilderM(ID.mur), new BuilderM(ID.mur)];
  const { A: hA, N: hN, C: hC } = BLOCS;
  const rez = (f, x0, x1, trous = [], o = {}) => maconnerie(f, x0, x1, 0, YR, trous, { fruit: FRUIT, ...o });
  const etages = (f, x0, x1, yH, o) => M.panDeBois(f, x0, x1, YR, yH, { ym: Y2, deb: FRUIT, ...o });

  // --- volumes enduits et combles -----------------------------------------------------------------------------
  for (const K of [AILE, NEF, CORPS]) {
    boite(b, ENDUIT, [(K.x0 + K.x1) / 2, (YR + K.YS) / 2, (K.z0 + K.z1) / 2], K.x1 - K.x0, K.YS - YR, K.z1 - K.z0, { id: ID.mur });
    const i = FRUIT + 0.04;
    boite(b, ENDUIT, [(K.x0 + K.x1) / 2, YR / 2, (K.z0 + K.z1) / 2], K.x1 - K.x0 - 2 * i, YR, K.z1 - K.z0 - 2 * i, { id: ID.mur });
  }
  // combles : les murs des pignons, en tranches pour suivre le creux des pans
  const tranches = (z0, z1, ys, yf) => Array.from({ length: leger ? 1 : 5 }, (_, i, { length: n } = { length: leger ? 1 : 5 }) => {
    const q = (t) => [z0 + ((z1 - z0) / 2) * t, z1 - ((z1 - z0) / 2) * t, ys + (yf - ys) * t];
    const [a, c, y] = q(i / n);
    const [d, e, yy] = q((i + 1) / n);
    return i + 1 < n ? [[a, y], [c, y], [e, yy], [d, yy]] : [[a, y], [c, y], [(a + c) / 2, yf]];
  });
  for (const [K, B] of [[AILE, hA], [NEF, hN]]) for (const z of [K.z0 + 0.03, K.z1 - 0.03]) {
    for (const pr of [[[K.x0, K.YS - 0.4], [K.x1, K.YS - 0.4], [K.x1, K.YS], [K.x0, K.YS]], ...tranches(K.x0, K.x1, K.YS, K.YF)]) B.h.add(profZ(pr, 0.06), ENDUIT, { p: [0, 0, z], id: ID.mur, ...T0 });
  }
  for (const pr of [[[CORPS.z0, CORPS.YS - 0.4], [CORPS.z1, CORPS.YS - 0.4], [CORPS.z1, CORPS.YS], [CORPS.z0, CORPS.YS]], ...tranches(CORPS.z0, CORPS.z1, CORPS.YS, CORPS.YF)]) hC.h.add(profX(pr, 0.06), ENDUIT, { p: [CORPS.x1 - 0.03, 0, 0], id: ID.mur, ...T0 });

  // --- toits ------------------------------------------------------------------------------------------------------
  const tN = (NEF.YF - NEF.YS) / ((NEF.x1 - NEF.x0) / 2);
  const tC = (CORPS.YF - CORPS.YS) / ((CORPS.z1 - CORPS.z0) / 2);
  const tA = (AILE.YF - AILE.YS) / ((AILE.x1 - AILE.x0) / 2);
  const [An, Ac, Aa] = [Math.atan(tN), Math.atan(tC), Math.atan(tA)];
  // grand pignon : deux pans, le droit coupé sous le toit du corps droit (noues)
  {
    const D = 0.35;
    const [za, zb] = [NEF.z0 - D, NEF.z1 + D];
    const S = ((NEF.x1 - NEF.x0) / 2 + D) / Math.cos(An);
    const [c, s] = [Math.cos(An), Math.sin(An)];
    pan(hN.h, { O: [XN, NEF.YF, 0], s: [-c, -s, 0], n: [-s, c, 0], S, ux: [za, zb], rives: [za, zb], rangs: () => [[za, zb]], parRang: true });
    pan(hN.h, {
      O: [XN, NEF.YF, 0], s: [c, -s, 0], n: [s, c, 0], S, ux: [za, zb], rives: [za, zb], parRang: true,
      rangs: (sv) => {
        const hz = (CORPS.YF - (NEF.YF - sv * s)) / tC - 0.1;
        return hz > 0 ? moins([[za, zb]], [ZC - hz, ZC + hz]) : [[za, zb]];
      },
    });
    faitage(hN.h, { axe: 'z', c: XN, y: NEF.YF + 0.06, a: za, b: zb });
    for (const [bout, sens] of [[NEF.z1, 1], [NEF.z0, -1]]) pannes(hN.h, { axe: 'z', c: XN, yf: NEF.YF, ys: NEF.YS, demi: (NEF.x1 - NEF.x0) / 2, bout, sens });
    if (!leger) {
      const xr = XN + (NEF.YF - CORPS.YF) / tN;
      for (const zz of [CORPS.z1 + 0.05, CORPS.z0 - 0.05]) {
        const P = (t) => [NEF.x1 + 0.05 + (xr - NEF.x1 - 0.05) * t, NEF.YS + 0.02 + (CORPS.YF - NEF.YS) * t, zz + (ZC - zz) * t];
        for (let i = 0; i < 4; i++) barre(hN.h, FAITIERE, P(i / 4), P((i + 1) / 4), 0.22, 0.09, { id: ID.toit[1] });
      }
    }
  }
  // corps droit : deux pans, coupés sous le grand pignon ; rive au pignon est
  const xCb = CORPS.x1 + 0.35;
  {
    const S = ((CORPS.z1 - CORPS.z0) / 2 + 0.35) / Math.cos(Ac);
    const [c, s] = [Math.cos(Ac), Math.sin(Ac)];
    const coupe = (sv) => [[XN + (NEF.YF - (CORPS.YF - sv * s)) / tN - 0.12, xCb]];
    for (const sz of [1, -1]) pan(hC.h, { O: [0, CORPS.YF, ZC], s: [0, -s, sz * c], n: [0, c, sz * s], S, ux: [XN, xCb], rives: [xCb], rangs: coupe, parRang: true });
    faitage(hC.h, { axe: 'x', c: ZC, y: CORPS.YF + 0.06, a: XN + (NEF.YF - CORPS.YF) / tN, b: xCb, deb: [-0.35, 0.5] });
    pannes(hC.h, { axe: 'x', c: ZC, yf: CORPS.YF, ys: CORPS.YS, demi: (CORPS.z1 - CORPS.z0) / 2, bout: CORPS.x1, sens: 1, ts: [0.32, 0.58] });
  }
  // aile : deux pans ; l'ouest coupé au droit du pignon-lucarne
  const LUC_A = { z: 0, w: 1.3 };
  {
    const D = 0.3;
    const [za, zb] = [AILE.z0 - D, AILE.z1 + D];
    const S = ((AILE.x1 - AILE.x0) / 2 + D) / Math.cos(Aa);
    const [c, s] = [Math.cos(Aa), Math.sin(Aa)];
    pan(hA.h, {
      O: [XA, AILE.YF, 0], s: [-c, -s, 0], n: [-s, c, 0], S, ux: [za, zb], rives: [za, zb], parRang: true,
      rangs: (sv) => (sv * c > (AILE.x1 - AILE.x0) / 2 - 0.25 ? moins([[za, zb]], [LUC_A.z - LUC_A.w / 2 - 0.04, LUC_A.z + LUC_A.w / 2 + 0.04]) : [[za, zb]]),
    });
    pan(hA.h, { O: [XA, AILE.YF, 0], s: [c, -s, 0], n: [s, c, 0], S, ux: [za, zb], rives: [za, zb], rangs: () => [[za, zb]], parRang: true });
    faitage(hA.h, { axe: 'z', c: XA, y: AILE.YF + 0.05, a: za, b: zb, deb: [0.35, 0.4], w: 0.21 });
    for (const [bout, sens] of [[AILE.z1, 1], [AILE.z0, -1]]) pannes(hA.h, { axe: 'z', c: XA, yf: AILE.YF, ys: AILE.YS, demi: (AILE.x1 - AILE.x0) / 2, bout, sens, ts: [0.5] });
  }

  // --- lucarne (dans le repère d'un pan : faîtage en z = 0 à YFp, pente tP vers +z ; front en z = ZD) ---
  const lucarne = (B, { p: P0, r: R0, YFp, tP, ZD, WD, yd0, ybas, ypied, cintre = false }) => {
    const L = new BuilderM(ID.bois);
    const Lg = new BuilderM(ID.bois);
    const bd = (50 * Math.PI) / 180;
    const yd1 = yd0 + (WD / 2) * Math.tan(bd) + 0.1;
    boite(L, ENDUIT, [0, (ybas + yd0) / 2, ZD - 0.55], WD, yd0 - ybas, 1.1, { id: ID.mur });
    L.add(profZ([[-WD / 2, 0], [WD / 2, 0], [0, yd1 - yd0]], ZD - 0.15), ENDUIT, { p: [0, yd0, (ZD + 0.15) / 2], id: ID.mur, ...T0 });
    const fz = new BuilderM(ID.bois);
    const fzg = new BuilderM(ID.bois);
    for (const sx of [-1, 1]) pl(fz, POUTRE_F, sx * (WD / 2 - 0.07), ypied, sx * (WD / 2 - 0.07), yd0, 0.16, 0.09);
    pl(fz, POUTRE_F, -WD / 2 - 0.05, yd0 - 0.05, WD / 2 + 0.05, yd0 - 0.05, 0.16, 0.1);
    const ww = Math.min(0.62, WD - 0.42);
    if (cintre) fenetreC(fz, fzg, 0, ypied + 0.75, ww, yd0 - ypied - 0.98);
    else fenetre(fz, fzg, 0, (ypied + yd0) / 2, ww, yd0 - ypied - 0.42);
    L.addBuilt(fz.build(), { p: [0, 0, ZD] });
    Lg.addBuilt(fzg.build(), { p: [0, 0, ZD] });
    const deb = 0.3;
    for (const sx of [-1, 1]) {
      pan(L, {
        O: [0, yd1, 0], s: [sx * Math.cos(bd), -Math.sin(bd), 0], n: [sx * Math.sin(bd), Math.cos(bd), 0],
        S: (WD / 2 + 0.2) / Math.cos(bd), ux: [0.1, ZD + deb], rives: [ZD + deb], pas: 0.22, tuile: 0.32, parRang: true, coyau: 0.03, rive: [0.09, 0.22],
        rangs: (sv) => [[Math.max(0.1, (YFp - (yd1 - sv * Math.sin(bd))) / tP - 0.12), ZD + deb]],
      });
    }
    if (!leger) for (const sx of [-1, 1]) {
      const ye = yd1 - (WD / 2 + 0.2) * Math.tan(bd);
      barre(L, FAITIERE, [sx * (WD / 2 + 0.2), ye + 0.08, (YFp - ye) / tP], [0, yd1 + 0.02, (YFp - yd1) / tP], 0.18, 0.12, { id: ID.toit[1] });
    }
    const zf = (YFp - yd1) / tP;
    boite(L, C.RIVE, [0, yd1 + 0.05, (ZD + deb + 0.18 + zf) / 2], 0.15, 0.16, ZD + deb + 0.18 - zf, { id: ID.bois });
    B.h.addBuilt(L.build(), { p: P0, r: R0 });
    B.hg.addBuilt(Lg.build(), { p: P0, r: R0 });
  };
  lucarne(hC, { p: [2.62, 0, ZC], r: [0, 0, 0], YFp: CORPS.YF, tP: tC, ZD: 2.4, WD: 1.05, yd0: 10.15, ybas: 8.8, ypied: CORPS.YF - 2.4 * tC + 0.05 });
  lucarne(hA, { p: [XA, 0, LUC_A.z], r: [0, -Math.PI / 2, 0], YFp: AILE.YF, tP: tA, ZD: (AILE.x1 - AILE.x0) / 2, WD: LUC_A.w, yd0: 8.1, ybas: AILE.YS - 0.6, ypied: AILE.YS - 0.85, cintre: true });

  // ====================================================================================================
  // FAÇADE (+Z)
  // ====================================================================================================
  const xPg = -3.55; // petite porte de l'aile (la boutique)
  const XF = -4.72; // fenêtre du rez de l'aile
  const DW = 1.3; // portail : 1,3 m de large, 2,4 m sous la clé, seuil au palier du perron
  const DH = 2.4;
  const yP = PERRON.n * PERRON.h;
  // porte rectangulaire dans la pierre : piédroits et linteau de pierre de taille
  const portePierre = (f, x, w, ht) => {
    vantail(f, x, 0, w, ht, false, false, true);
    if (leger) return;
    for (const sx of [-1, 1]) for (let j = 0; j < 5; j++) f.add(pierre((j + (sx > 0 ? 1 : 0)) % 2 ? 0.2 : 0.3, ht / 5 - 0.02, 0.15, rnd, true), nuance(un(CHAINE), rnd, 0.01, 0.04, 0.04), { p: [x + sx * (w / 2 + ((j + (sx > 0 ? 1 : 0)) % 2 ? 0.1 : 0.15) + 0.01), (ht / 5) * (j + 0.5), 0], id: ID.pierre[j % 2], colorFn: pied(0.6, 0.3), ...T0 });
    f.add(pierre(w + 0.66, 0.3, 0.17, rnd, true), nuance(CHAINE[1], rnd), { p: [x, ht + 0.16, 0], id: ID.pierre[0], ...T0 });
  };
  face(b, g, 0, AILE.z1, (f, fg) => {
    rez(f, AILE.x0, AILE.x1 + 0.3, [baieRect(xPg - 0.66, xPg + 0.66, -0.1, 2.27), baieRez(XF, 0.95, 0.5, 0.78)], { angles: [true, false] });
    portePierre(f, xPg, 0.85, 1.95);
    fenetreRez(f, fg, XF, 0.95, 0.5, 0.78);
    rez(f, CORPS.x0 - 0.3, 3.7);
  }, FR);
  face(b, g, 0, NEF.z1, (f) => {
    rez(f, NEF.x0, NEF.x1, [baiePorte(XN, yP, DW, DH, 0.33), baieRect(XN - PERRON.w / 2, XN + PERRON.w / 2, -0.1, yP)], { angles: [true, true] });
    vantail(f, XN, yP, DW, DH, true, true, true);
    claveaux(f, XN, yP, yP + DH - DW / 2, DW / 2, 0.36, 11);
  }, FR);
  face(b, g, 3, NEF.x0, (f) => rez(f, AILE.z1 - 0.3, NEF.z1, [], { angles: [false, true] }), FR);
  face(b, g, 1, NEF.x1, (f) => rez(f, -NEF.z1, -CORPS.z1 + 0.3, [], { angles: [true, false] }), FR);
  // auvent d'ardoise au-dessus de la petite porte ; lanternes
  face(b, g, 0, AILE.z1, (f) => {
    appentis(f, { a: xPg - 0.75, b: xPg + 0.75, haut: 2.95, ext: 0.7, poteaux: [], zw: -(FRUIT * 2.9) / YR }, false);
    for (const sx of [-1, 1]) M.console_(f, xPg + sx * 0.62, [-0.12, 2.2], [0.6, 2.58], 0.11, 0.12, 0.6);
  });
  lanterne(xPg + 0.82, 2.2, AILE.z1 - 0.07, [0, 1]);
  for (const sx of [-1, 1]) lanterne(XN + sx * 1.3, 2.95, NEF.z1 - 0.1, [0, 1]);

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

  // contreforts en glacis aux angles (dé de pierre et talus)
  const contrefort = (x, z, dx, dz, h) => {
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
          b.add(blocZ(pr, w - 0.025, 0.026).translate(0, 0, z0 + w / 2).rotateY(a), nuance(un(CHAINE), rnd, 0.01, 0.04, 0.04), { p: [x, 0, z], id: ID.pierre[j % 2], colorFn: pied(0.7, 0.35), ...T0 });
        }
      }
    }
  };
  const r2i = Math.SQRT1_2;
  contrefort(NEF.x0, NEF.z1, -r2i, r2i, 2.2);
  contrefort(NEF.x1, NEF.z1, r2i, r2i, 2.2);
  contrefort(AILE.x0, AILE.z1, -r2i, r2i, 1.9);
  contrefort(CORPS.x1, CORPS.z0, r2i, -r2i, 1.9);

  // étages de l'aile (pignon sur rue) : large fenêtre derrière la galerie, comble à fenêtre cintrée
  face(hA.h, hA.hg, 0, AILE.z1, (f, fg) => {
    etages(f, AILE.x0, AILE.x1, AILE.YS);
    poteaux(f, [-4.72, -3.08], YR + 0.2, Y2 - 0.1);
    for (const x of [-4.28, -3.52]) fenetre(f, fg, x, 5.02, 0.6, 0.85);
    aisselier(f, -5.2, YR + 0.2, 1, 0.42, 2.06);
    aisselier(f, -2.6, YR + 0.2, -1, 0.42, 2.06);
    fenetreC(f, fg, XA, 7.3, 0.66, 1.1);
    pignon(f, XA, AILE.YS, AILE.YF, 1.5);
    chevilles(f, [[-4.72, YR + 0.12], [-3.08, YR + 0.12], [-4.72, Y2], [-3.08, Y2], [XA, 9.0]], 0.12);
  });
  // grand pignon central : premier étage (deux fenêtres), porte-fenêtre du balcon entre deux fenêtres, comble cintré
  face(hN.h, hN.hg, 0, NEF.z1, (f, fg) => {
    etages(f, NEF.x0, NEF.x1, NEF.YS, { sans: [XN] });
    poteaux(f, [XN - 1.05, XN, XN + 1.05], YR + 0.2, Y2 - 0.1);
    for (const sx of [-1, 1]) {
      fenetre(f, fg, XN + sx * 0.53, 4.95, 0.6, 0.85);
      aisselier(f, XN + sx * 1.9, YR + 0.2, -sx, 0.68, 2.06);
      fenetre(f, fg, XN + sx * 1.3, 7.35, 0.56, 0.9);
      poteaux(f, [XN + sx * 0.72], Y2 + 0.1, NEF.YS - 0.15);
    }
    vantail(f, XN, Y2 + 0.06, 0.92, 1.85, true, true);
    if (!leger) f.add(profZ(Array.from({ length: 19 }, (_, i) => { const a = (Math.min(i, 9) / 9) * Math.PI; const q = i < 10 ? [0.58, a] : [0.46, ((18 - i) / 8) * Math.PI]; return [XN + q[0] * Math.cos(q[1]), Y2 + 0.06 + 1.39 + q[0] * Math.sin(q[1])]; }).slice(0, 10), 0.012), C.PORTE_F, { p: [0, 0, 0.012], id: ID.bois, ...T0 });
    fenetreC(f, fg, XN, NEF.YS + 0.5, 0.86, 1.4);
    pignon(f, XN, NEF.YS, NEF.YF, 2.1);
    chevilles(f, [[XN - 1.05, YR + 0.12], [XN, YR + 0.12], [XN + 1.05, YR + 0.12], [XN - 0.72, Y2], [XN + 0.72, Y2], [XN, 10.8]], 0.12);
  });
  // corps droit en façade : fenêtres derrière la galerie et au second
  face(b, g, 0, CORPS.z1, (f, fg) => {
    etages(f, CORPS.x0, 3.6, CORPS.YS, { egout: 0.26 });
    fenetre(f, fg, 2.62, 5.0, 0.72, 0.85);
    fenetre(f, fg, 2.62, 7.3, 0.6, 0.85, { fleurs: true });
    poteaux(f, [2.08, 3.16], Y2 + 0.1, CORPS.YS - 0.15);
  });
  // retours du grand pignon en avancée
  face(b, g, 3, NEF.x0, (f) => {
    etages(f, AILE.z1, NEF.z1, NEF.YS, { consoles: false, egout: 0.26 });
    aisselier(f, NEF.z1 - 0.2, Y2 + 0.12, -1, 0.6, 2.06);
  });
  face(b, g, 1, NEF.x1, (f) => {
    etages(f, -NEF.z1, -CORPS.z1, NEF.YS, { consoles: false, egout: 0.26 });
    aisselier(f, -NEF.z1 + 0.2, Y2 + 0.12, 1, 0.6, 2.06);
  });

  // ====================================================================================================
  // CÔTÉ EST (+X) : grand pignon latéral, deux niveaux de fenêtres, décharges cintrées
  // ====================================================================================================
  const zT = -TOUR.z + TOUR.r; // la tourelle cache la face est au-delà (repère de face : x = −z)
  face(b, g, 1, CORPS.x1, (f) => rez(f, zT - 0.35, -CORPS.z0, [], { angles: [false, true] }), FR);
  face(hC.h, hC.hg, 1, CORPS.x1, (f, fg) => {
    const xc = -ZC;
    etages(f, zT - 0.2, -CORPS.z0, CORPS.YS);
    poteaux(f, [-0.85, 0.6, 2.05], YR + 0.2, Y2 - 0.1);
    for (const x of [-0.12, 1.32]) fenetre(f, fg, x, 5.0, 0.66, 0.85, { fleurs: x > 0 });
    aisselier(f, 3.1, YR + 0.2, -1, 0.8, 2.06);
    poteaux(f, [-0.85, 0.6, 2.05], Y2 + 0.1, CORPS.YS - 0.15);
    for (const x of [-0.12, 1.32]) fenetre(f, fg, x, 7.3, 0.66, 0.95);
    aisselier(f, 3.1, Y2 + 0.12, -1, 0.8, 2.06);
    fenetre(f, fg, xc, 9.25, 0.62, 0.85);
    pignon(f, xc, CORPS.YS, CORPS.YF, 3.2);
    chevilles(f, [-0.85, 0.6, 2.05].flatMap((x) => [[x, YR + 0.12], [x, Y2], [x, CORPS.YS - 0.05]]), 0.12);
  });

  // ====================================================================================================
  // ARRIÈRE (−Z) : porte charretière, grand pignon à trois rangs de fenêtres
  // ====================================================================================================
  const xRc = -XN; // axe du grand pignon dans le repère arrière
  const DWc = 2.2;
  const DHc = 3.0;
  face(b, g, 2, NEF.z0, (f) => {
    rez(f, -CORPS.x1, -AILE.x0 - 0.9, [baiePorte(xRc, -0.1, DWc, DHc + 0.1, 0.33)], { angles: [true, false], nord: true });
    vantail(f, xRc, 0, DWc, DHc, true, true, true);
    claveaux(f, xRc, 0, DHc - DWc / 2, DWc / 2, 0.36, 13);
  }, FR);
  for (const sx of [-1, 1]) lanterne(XN + sx * 1.72, 2.75, NEF.z0 + 0.1, [0, -1]);
  face(b, g, 2, NEF.z0, (f, fg) => {
    etages(f, -CORPS.x1, -CORPS.x0, CORPS.YS, { egout: 0.26 });
    fenetre(f, fg, -3.3, 5.0, 0.62, 0.85);
    fenetre(f, fg, -3.3, 7.3, 0.62, 0.9, { fleurs: true });
    poteaux(f, [-3.9, -2.7], YR + 0.2, Y2 - 0.1);
    poteaux(f, [-3.9, -2.7], Y2 + 0.1, CORPS.YS - 0.15);
    aisselier(f, -4.6, Y2 + 0.12, 1, 0.55, 2.06);
    aisselier(f, -4.6, YR + 0.2, 1, 0.55, 2.06);
  });
  face(hN.h, hN.hg, 2, NEF.z0, (f, fg) => {
    etages(f, -NEF.x1, -NEF.x0, NEF.YS, { sans: [xRc] });
    poteaux(f, [xRc - 0.62, xRc + 0.62], YR + 0.2, Y2 - 0.1);
    poteaux(f, [xRc - 0.62, xRc + 0.62], Y2 + 0.1, NEF.YS - 0.15);
    for (const dx of [-1.24, 0, 1.24]) {
      fenetre(f, fg, xRc + dx, 5.0, 0.6, 0.8);
      fenetre(f, fg, xRc + dx, 7.3, 0.6, 0.9, { fleurs: dx === 0 });
    }
    for (const sx of [-1, 1]) fenetre(f, fg, xRc + sx * 0.4, NEF.YS + 1.15, 0.56, 0.72);
    pignon(f, xRc, NEF.YS, NEF.YF, 2.1, { courbes: true });
  });
  face(hA.h, hA.hg, 2, AILE.z0, (f, fg) => {
    etages(f, -AILE.x1, -AILE.x0, AILE.YS);
    poteaux(f, [2.85], YR + 0.2, Y2 - 0.1);
    fenetre(f, fg, 3.4, 5.0, 0.6, 0.8);
    fenetre(f, fg, -XA, 7.8, 0.52, 0.7);
    pignon(f, -XA, AILE.YS, AILE.YF, 1.5);
  });

  // ====================================================================================================
  // CÔTÉ OUEST (−X) : loggia en saillie et sa porte, sous le pignon-lucarne
  // ====================================================================================================
  const zTe = TOURELLE.z + TOURELLE.r; // la petite tourelle cache la face ouest en deçà (repère : x = z)
  face(b, g, 3, AILE.x0, (f) => rez(f, zTe - 0.35, AILE.z1, [], { angles: [false, true] }), FR);
  face(b, g, 3, AILE.x0, (f, fg) => {
    etages(f, zTe - 0.2, AILE.z1, AILE.YS, { egout: 0.3 });
    vantail(f, 0, YR + 0.1, 0.86, 1.9, true);
    for (const sx of [-1, 1]) pl(f, POUTRE_F, sx * 0.52, YR + 0.12, sx * 0.52, YR + 2.12, 0.16, 0.1);
    pl(f, POUTRE_F, -0.68, YR + 2.1, 0.68, YR + 2.1, 0.18, 0.12);
    fenetre(f, fg, 2.0, 5.0, 0.66, 0.85, { fleurs: true });
    fenetre(f, fg, -1.6, 5.0, 0.5, 0.75);
    poteaux(f, [1.42, 2.6], YR + 0.2, Y2 - 0.1);
    poteaux(f, [-0.75, 0.75], Y2 + 0.1, AILE.YS - 0.12);
  });

  // ====================================================================================================
  // GALERIES, BALCONS, APPENTIS ; galeries de façade couvertes d'un petit toit d'ardoise
  // ====================================================================================================
  face(b, g, 0, AILE.z1, (f) => {
    const G0 = GALERIES.avantG;
    galerie(f, G0, { cotes: [true, false], aiss: [-5.2, -4.25, -2.65] });
    appentis(f, { ...AUVENTS.avantG, yPied: YR });
    jardiniere(f, -4.0, G0.y + 1.03, 1.1, G0.ext - 0.19);
  });
  face(b, g, 0, CORPS.z1, (f) => {
    const G0 = GALERIES.avantD;
    galerie(f, G0, { cotes: [false, true], aiss: [2.05, 3.25] });
    appentis(f, { ...AUVENTS.avantD, yPied: YR });
  });
  face(b, g, 0, NEF.z1, (f) => {
    const G0 = GALERIES.balcon;
    galerie(f, G0, { aiss: [XN - 1.8, XN + 1.8], recul: 0 });
    for (const sx of [-1, 1]) jardiniere(f, XN + sx * 1.25, G0.y + 1.03, 0.85, G0.ext - 0.19);
  });
  face(b, g, 2, NEF.z0, (f) => galerie(f, GALERIES.arriere, { aiss: [-4.45, -1.6, 2.1, 3.9] }));
  face(b, g, 3, AILE.x0, (f) => {
    const G0 = GALERIES.loggia;
    galerie(f, G0, { aiss: [G0.a + 0.12, G0.b - 0.12] });
    // la loggia : deux poteaux montent à son petit toit d'ardoise
    for (const x of [G0.a + 0.06, G0.b - 0.06]) boite(f, POUTRE_F, [x, G0.y + 1.35, G0.ext - 0.06], 0.13, 1.75, 0.13, { id: ID.bois });
    appentis(f, { a: G0.a - 0.18, b: G0.b + 0.18, haut: G0.y + 2.62, ext: G0.ext + 0.12, poteaux: [] }, false);
  });
  for (const ap of Object.values(APPENTIS)) face(b, g, ap.k, planFace(ap.k, ap.a), (f) => appentis(f, { ...ap, zw: -(FRUIT * ap.haut) / YR }));

  // ====================================================================================================
  // CHEMINÉES ET TOURELLES
  // ====================================================================================================
  for (const K of CHEMINEES) cheminee(K);
  const [R0, R1] = RAMPES;
  tourelle(TOUR, {
    rPied: TOUR.r + FRUIT, fruit: FRUIT + 0.05, yBat: YR, yP: 4.5, yC: 8.9, rF: 1.12, rT: 1.36, ceintures: [6.4],
    fenFut: [[0, 5.0], [0, 6.95], [2, 5.0], [2, 6.95]], fenTambour: [[0, 9.55], [1, 9.55], [7, 9.55], [3, 9.55]], cache: [5],
    arc: [-Math.PI / 2 - 0.1, Math.PI + 0.1],
    balcon: { pan: 2, y: 8.98, w: 1.25, ext: 0.72 },
    porte: { a: Math.atan2(R0.x - TOUR.x, R0.z0 + R0.n * 0.3 - TOUR.z), y: R0.n * 0.17 },
  });
  tourelle(TOURELLE, {
    rPied: TOURELLE.r + FRUIT, fruit: FRUIT + 0.02, yBat: YR, yP: 4.2, yC: 7.55, rF: 0.9, rT: 1.12, ceintures: [5.8],
    fenFut: [[4, 4.75], [6, 4.75]], fenTambour: [[4, 8.2], [3, 8.2], [6, 8.2], [7, 8.2]], cache: [1],
    arc: [Math.PI / 2 - 0.1, Math.PI * 2 + 0.1],
    balcon: { pan: 5, y: 7.6, w: 0.95, ext: 0.6 },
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
      // caisse : fond sombre, trois planches par face, deux montants
      const Q = new BuilderM(id);
      boite(Q, POUTRE_F, [0, 0.24, 0], 0.5, 0.46, 0.46, { id });
      for (const [k, w, d] of [[0, 0.54, 0.25], [1, 0.5, 0.27], [2, 0.54, 0.25], [3, 0.5, 0.27]]) {
        const a = (k * Math.PI) / 2;
        const P = new BuilderM(id);
        for (let j = 0; j < 3; j++) P.add(prisme(rect(w, 0.036), 0.142), nuance(CAISSE, rnd), { p: [0, 0.09 + j * 0.155, d - 0.01], id, ...T0 });
        for (const sx of [-1, 1]) P.add(prisme(rect(0.07, 0.036), 0.49), POUTRE, { p: [sx * (w / 2 - 0.045), 0.245, d + 0.015], id, ...T0 });
        Q.addBuilt(P.build(), { r: [0, a, 0] });
      }
      for (let j = 0; j < 3; j++) Q.add(prisme(rect(0.54, 0.155), 0.03), nuance(CAISSE, rnd), { p: [0, 0.485, -0.17 + j * 0.17], id, ...T0 });
      b.addBuilt(Q.build(), { p: [x, 0, z], r: [0, rot, 0] });
    } else if (t === 'buches') {
      const [c, s] = [Math.cos(rot), Math.sin(rot)];
      for (const [u, y] of [[-0.24, 0.1], [0, 0.1], [0.24, 0.1], [-0.12, 0.29], [0.12, 0.29], [0, 0.48]]) b.add(prisme(PENTA(0.115), 0.8 + rnd() * 0.12), nuance(BUCHE, rnd), { p: [x + u * s, y, z + u * c], r: [rnd() * 6, rot, Math.PI / 2], id, ...T0 });
    } else if (t === 'pot') {
      b.add(POT_G, POT, { p: [x, 0, z], id, ...T0 });
      for (let i = 0; i < 16; i++) {
        const [a, r] = [i * 2.4, 0.15 * Math.sqrt((i + 0.5) / 16)];
        b.add(FEUILLE, nuance(un(FEUILLES), rnd, 0.02, 0.08, 0.06), { p: [x + Math.sin(a) * r, 0.3 + 0.12 * (1 - r * 6) + rnd() * 0.05, z + Math.cos(a) * r], r: [-1.1 + r * 7, a, 0, 'YXZ'], s: 1.4 + rnd() * 0.6, id: ID.fleur, ...T0 });
        if (i % 3 === 0) b.add(COROLLE, nuance(un(FLEURS), rnd), { p: [x + Math.sin(a) * r, 0.5 + rnd() * 0.08, z + Math.cos(a) * r], r: [rnd() * 0.5, a, 0], s: 1.2, id: ID.fleur, ...T0 });
      }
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
    }, { seed: 24, feuilles: 168, automne: 0.015, tiges: 5, taille: 1.5 });
    lierre(b, {
      o: [CORPS.x1 + 0.13, 0, -2.75], n: [1, 0, 0], largeur: 1.1, hauteur: 7.2,
      eviter: [[-0.75, 4.4, -0.35, 8], [0.25, 0, 0.75, 2.0]],
    }, { seed: 25, feuilles: 155, automne: 0.015, tiges: 5, taille: 1.5 });
    // plus de lierre (05/12/2026, demande de l'utilisateur ; budget porté à 45 000) : le rez de pierre en est
    // couvert par plaques, surtout au nord (arrière) et à l'ouest, à l'ombre ; posé dans le repère de chaque face,
    // incliné comme le mur à fruit (FR), à 7 cm du plan (saillie des moellons) ; il s'arrête sous les galeries,
    // les appentis et l'enseigne, et contourne les portes et la fenêtre de l'aile
    const lierreFace = (k, d, mur, opts) => face(b, g, k, d, (f) => lierre(f, { n: [0, 0, 1], ...mur }, opts), FR);
    // arrière (nord) : de part et d'autre de la porte charretière, entre les appentis
    lierreFace(2, NEF.z0, { o: [-2.12, 0, 0.1], largeur: 1.75, hauteur: 3.5 }, { seed: 41, feuilles: 189, automne: 0.015, tiges: 5, taille: 1.5 });
    lierreFace(2, NEF.z0, { o: [2.25, 0, 0.1], largeur: 0.8, hauteur: 3.4 }, { seed: 42, feuilles: 101, automne: 0.015, tiges: 3, taille: 1.5 });
    // ouest : tout le rez de l'aile entre la petite tourelle et l'appentis
    lierreFace(3, AILE.x0, { o: [-0.45, 0, 0.1], largeur: 3.6, hauteur: 3.5 }, { seed: 43, feuilles: 201, automne: 0.015, tiges: 7, taille: 1.5 });
    // façade de l'aile : l'angle gauche, autour de la fenêtre du rez, sous l'enseigne
    lierreFace(0, AILE.z1, { o: [-4.72, 0, 0.1], largeur: 1.25, hauteur: 2.8, eviter: [[-0.5, 0.8, 0.34, 2.0]] }, { seed: 44, feuilles: 94, automne: 0.015, tiges: 3, taille: 1.5 });
    // coussins de mousse : dessus des murets du perron, coins des marches basses contre les murets (là où
    // l'on ne pose pas le pied)
    mousseTouffes(b, [
      [XN - PERRON.w / 2 - 0.16, yP + 0.55, NEF.z1 + 0.1, 0.12], [XN + PERRON.w / 2 + 0.16, yP + 0.55, NEF.z1 + 0.25, 0.1],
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
      f.add(prisme(rect(0.04, 0.54), 0.44), ENSEIGNE, { p: [XS, yc, 0.64], id: ID.fleur, ...T0 });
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
      barre(b, MANCHE, P, Q, 0.035, 0.035, { id: ID.bois });
      const dir = new THREE.Vector3(P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]).normalize();
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir));
      b.add(G.lathe([[0.02, 0.0], [0.05, -0.08], [0.085, -0.34], [0.001, -0.36]], 10), '#c9a85e', { p: [P[0] - dir.x * 0.36, P[1] - dir.y * 0.36, P[2] - dir.z * 0.36], r: [e.x, e.y, e.z], id: ID.fleur, ...T0 });
    }

  }
  // --- toits creusés, verre lumineux ------------------------------------------------------------------------------
  for (const B of Object.values(BLOCS)) {
    if (B.h.parts.length) b.addBuilt(courber(B.h.build(), B));
    if (B.hg.parts.length) g.addBuilt(courber(B.hg.build(), B));
  }
  return { solid: b, glow: g };
}

export default fiche('BAT-024', 'manoir-tourelles', 'Manoir aux tourelles', part('manoir_tourelles', { v: 0 }), {
  variants: [
    { label: 'Détaillée', params: { v: 0 } },
    { label: 'Allégée (au loin)', params: { v: 1 } },
  ],
  // budget accordé par l'utilisateur : 12 000 (29/11/2026), 30 000 puis 45 000 (05/12/2026), 95 000 le 06/12/2026
  budget: { triangles: 95000, lod: 4000 },
  tags: ['village'],
});

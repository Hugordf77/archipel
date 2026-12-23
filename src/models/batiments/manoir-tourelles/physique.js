// Physique : manoir aux tourelles (BAT-024).
// Données pures, sans import (lisibles par le Worker) : obstacles [[x, z, r]] en mètres, dans le repère
// du modèle (pied à l'origine, façade vers +Z). Le constructeur lit ici les cotes des trois corps, des
// tourelles, du perron, des galeries, des appentis et des cheminées, pour que la forme et ses obstacles ne
// divergent pas. Intérieur non visitable : aucun plancher (galeries, balcons et loggia ne se visitent pas).
import { panToit, deuxPans, jusque, auDessus } from '../../kit/escalade.js';

// niveaux : dessus du rez de pierre (plancher du premier), plancher du second, égout du grand toit
export const NIV = { YR: 3.7, Y2: 6.1, YS: 8.5 };
// fruit du rez (le pied du mur de pierre est dans le plan des pans de bois, son dessus 0,25 m en retrait) :
// c'est aussi l'encorbellement des étages au-dessus du rez
export const FRUIT = 0.25;

// les trois corps, donnés par le plan de leurs pans de bois (x0..x1, z0..z1), leur égout YS et leur
// faîtage YF : l'aile gauche et le grand pignon central ont leur faîtage le long de Z (pignons sur rue et
// sur cour), le corps droit le long de X (grand pignon latéral à l'est)
export const AILE = { x0: -5.4, x1: -2.4, z0: -3.3, z1: 3.1, YS: 7.0, YF: 10.2 };
export const NEF = { x0: -2.4, x1: 1.8, z0: -3.3, z1: 4.1, YS: 8.5, YF: 12.2 };
export const CORPS = { x0: 1.8, x1: 4.8, z0: -3.3, z1: 3.1, YS: 8.5, YF: 11.4 };
export const XN = (NEF.x0 + NEF.x1) / 2; // axe du grand pignon
export const XA = (AILE.x0 + AILE.x1) / 2; // axe de l'aile
export const ZC = (CORPS.z0 + CORPS.z1) / 2; // faîtage du corps droit

// tourelles : centre, rayon du fût (enduit), égout et pointe de la flèche
export const TOUR = { x: CORPS.x1, z: CORPS.z1, r: 1.3, yE: 11.0, yF: 15.5 };
export const TOURELLE = { x: AILE.x0, z: AILE.z0, r: 1.0, yE: 9.6, yF: 13.2 };

// perron du portail : marches (nombre, hauteur, giron), largeur, palier devant la porte
export const PERRON = { n: 6, h: 0.15, g: 0.32, w: 2.0, palier: 0.62 };
export const zPerron = NEF.z1 + PERRON.palier + (PERRON.n - 1) * PERRON.g; // nez de la première marche

// galeries et balcons (face k : 0 façade +Z, 1 est +X, 2 arrière −Z, 3 ouest −X ; a..b le long de la face,
// dans son repère : x monde, −z, −x, z ; plancher y, saillie ext)
export const GALERIES = {
  avantG: { k: 0, a: AILE.x0, b: AILE.x1, y: NIV.YR, ext: 0.9 },
  avantD: { k: 0, a: CORPS.x0, b: 3.45, y: NIV.YR, ext: 0.9 },
  balcon: { k: 0, a: NEF.x0, b: NEF.x1, y: NIV.Y2, ext: 0.8 },
  arriere: { k: 2, a: -CORPS.x1, b: -AILE.x0 - 1.2, y: NIV.YR, ext: 1.0 },
  loggia: { k: 3, a: -0.75, b: 0.75, y: NIV.YR, ext: 0.8 },
};

// appentis (face k, a..b le long de la face, haut contre le mur, saillie, poteaux le long de la face) ;
// leur sablière passe au-dessus de 1,8 m (on circule dessous, entre les poteaux)
export const APPENTIS = {
  ouest: { k: 3, a: 1.55, b: 3.35, haut: 2.78, ext: 1.15, poteaux: [1.75, 3.15] },
  avantD: { k: 0, a: CORPS.x0 + 0.05, b: 3.4, haut: 2.82, ext: 1.2, poteaux: [2.0, 3.2] },
  est: { k: 1, a: -0.6, b: 1.9, haut: 2.92, ext: 1.3, poteaux: [-0.4, 1.7] },
  arriereD: { k: 2, a: -CORPS.x1 + 0.05, b: -3.1, haut: 2.75, ext: 1.1, poteaux: [-4.55, -3.3] },
  arriereG: { k: 2, a: 2.75, b: 4.0, haut: 2.72, ext: 1.0, poteaux: [2.95, 3.8] },
};
// petits toits d'ardoise des deux galeries de façade (mêmes champs que les appentis), leurs poteaux sur le plancher ; pente en
// radians
export const AUVENTS = {
  avantG: { k: 0, a: AILE.x0 - 0.12, b: AILE.x1, haut: 6.02, ext: 1.02, poteaux: [AILE.x0 + 0.12, AILE.x1 - 0.12], pente: 0.44 },
  avantD: { k: 0, a: CORPS.x0, b: 3.57, haut: 6.02, ext: 1.02, poteaux: [CORPS.x0 + 0.12, 3.33], pente: 0.44 },
};
// plan du mur d'une face (coordonnée monde sur l'axe de sa normale), selon la face et sa position
export function planFace(k, a) {
  if (k === 0) return a >= NEF.x0 && a <= NEF.x1 ? NEF.z1 : CORPS.z1;
  return [0, CORPS.x1, CORPS.z0, AILE.x0][k];
}
// point (a le long de la face, o en saillie) d'une face, dans le repère monde
export function surFace(k, a, o, plan = planFace(k, a)) {
  return [[a, plan + o], [plan + o, -a], [-a, plan - o], [plan - o, a]][k];
}
// pied des poteaux d'un appentis, dans le repère monde
export const poteauxAppentis = ({ k, a, ext, poteaux }) => poteaux.map((p) => surFace(k, p, ext - 0.12, planFace(k, a)));

// cheminées de pierre (centre, largeur en X, profondeur en Z, pied et sommet de la souche)
export const CHEMINEES = [
  { x: NEF.x0 - 0.36, z: 0.7, w: 0.72, d: 0.82, y0: 7.3, y1: 12.9 },
  { x: 3.6, z: -1.5, w: 0.76, d: 0.76, y0: 9.7, y1: 12.5 },
];

// escaliers extérieurs en glacis, au pied des tourelles : axe de la volée (x), pied (z0), sens de la
// montée (dz), largeur, marches de 17 cm et de 30 cm de giron
export const RAMPES = [
  { x: CORPS.x1 + 0.55, z0: 0.35, dz: 1, w: 0.9, n: 4 },
  { x: AILE.x0 - 0.5, z0: -0.85, dz: -1, w: 0.8, n: 4 },
];

// contreforts en glacis (angles du rez), saillants en diagonale
export const CONTREFORTS = [[NEF.x0, NEF.z1], [NEF.x1, NEF.z1], [AILE.x0, AILE.z1], [CORPS.x1, CORPS.z0]];

// abords posés au sol (type, x, z, rayon) : lus par le constructeur et par les obstacles
export const ABORDS = [
  ['tonneau', -5.95, 2.3, 0.33], ['tonneau', -6.05, 2.95, 0.33], ['caisse', -2.75, 3.6, 0.36],
  ['buches', 2.75, 3.85, 0.5], ['caisse', 2.15, 3.75, 0.36], ['pot', 1.15, 4.5, 0.2],
  ['pot', -1.75, 4.5, 0.2], ['buches', 5.65, 0.95, 0.5], ['caisse', 5.65, -0.25, 0.36],
  ['pot', 5.35, -1.3, 0.2], ['tonneau', 3.95, -4.0, 0.33], ['caisse', -3.4, -3.85, 0.36],
];

// banc des ruches devant l'aile (05/12/2026) : planche sur deux dés de pierre, deux ruches de paille et un
// pot de miel ; descente d'eau de l'aile (pignon ouest), à z = DESCENTE
export const BANC = { x0: -5.75, x1: -4.45, z: 4.62 };
export const DESCENTE = 1.2;

const r2 = (v) => Math.round(v * 100) / 100;
// chaîne de cercles de rayon r de (x0, z0) à (x1, z1), espacés de pas au plus (sans trou si pas < r √2)
function chaine(x0, z0, x1, z1, r, pas) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / pas));
  return Array.from({ length: n + 1 }, (_, i) => [r2(x0 + ((x1 - x0) * i) / n), r2(z0 + ((z1 - z0) * i) / n), r]);
}

// contour du rez : aile, corps droit, grand pignon en avancée
export const CONTOUR = [
  [AILE.x0, AILE.z0], [CORPS.x1, CORPS.z0], [CORPS.x1, CORPS.z1], [NEF.x1, CORPS.z1], [NEF.x1, NEF.z1],
  [NEF.x0, NEF.z1], [NEF.x0, AILE.z1], [AILE.x0, AILE.z1],
];

// murs : une enceinte de cercles de 0,23 m tous les 0,27 m, centrés dans l'épaisseur des moellons du rez
// (l'intérieur, sans géométrie, est fermé par la chaîne) ; aucun dans le pied des tourelles ;
// 0,23 depuis le 05/12/2026 : le tapis de lierre plaqué au rez déborde du mur de 10 à 15 cm

const dansTour = ([x, z]) => [TOUR, TOURELLE].some((T) => Math.hypot(x - T.x, z - T.z) < T.r + FRUIT - 0.05);
function murs() {
  const o = [];
  for (let i = 0; i < CONTOUR.length; i++) {
    const [a, b] = [CONTOUR[i], CONTOUR[(i + 1) % CONTOUR.length]];
    o.push(...chaine(a[0], a[1], b[0], b[1], 0.23, 0.27).slice(0, -1).filter((c) => !dansTour(c)));
  }
  return o;
}

// --- escalade (kit/escalade.js) : cotes du constructeur (index.js), jamais dans le maillage ---------------
const T30 = Math.tan(Math.PI / 6);
const milieu = (K) => (K.z0 + K.z1) / 2;
const kN = (NEF.YF - NEF.YS) / ((NEF.x1 - NEF.x0) / 2);
const kC = (CORPS.YF - CORPS.YS) / ((CORPS.z1 - CORPS.z0) / 2);
const kA = (AILE.YF - AILE.YS) / ((AILE.x1 - AILE.x0) / 2);
const dC = (CORPS.z1 - CORPS.z0) / 2 + 0.35; // demi-portées, débords compris
const dA = (AILE.x1 - AILE.x0) / 2 + 0.3;
const XC = CORPS.x1 + 0.35; // rive est
const yRive = (z) => CORPS.YF - Math.abs(z - ZC) * kC + 0.85 * (1 - Math.abs(z - ZC) / dC) + 0.06 * Math.hypot(1, kC);
const yEgoutA = AILE.YF - dA * kA + 0.06 * Math.hypot(1, kA);
const LUC = { x: 2.62, y: 10.97, d: 0.66, z: 2.4 }; // lucarne du corps droit (relevée avec son toit)
const CREUX = 0.07; // les pans se creusent de 0 à 13 cm entre l'égout et le faîtage (courber, kit/maison) : moyenne
const HBAS = 1.9; // abords et poteaux : jusque sous le bas des appentis
const hautMur = (x) => (x < NEF.x0 - 0.05 ? 6 : 7.6); // murs : jusque sous l'égout de l'aile, de la nef et du corps
const plat = (x0, x1, z0, z1, y) => panToit((x0 + x1) / 2, z0, (x0 + x1) / 2, z1, x1 - x0, y, 0, { tuile: 0 });
export const ESCALADE = {
  // cheminées et devant de la lucarne, pour qui marche sur les toits
  obstacles: [...auDessus(6.5, CHEMINEES.map(({ x, z }) => [x, z, 0.5])), [LUC.x, ZC + LUC.z - 0.45, 0.4, 10.1, 8]],
  murs: [
    // pignon est, entre le contrefort et l'appentis ; mur ouest de l'aile, entre la loggia et l'appentis
    { a: [CORPS.x1, -2.75], b: [CORPS.x1, -2.2], n: [1, 0], bas: 0, ya: yRive(-2.75), yb: yRive(-2.2), debord: 0.4, pente: 0, sous: 0.45 },
    { a: [AILE.x0, 1.03], b: [AILE.x0, 1.28], n: [-1, 0], bas: 0, ya: yEgoutA, yb: yEgoutA, debord: 0.35, pente: kA, sous: 0.4 },
  ],
  toits: [
    // grand pignon, corps droit, aile, puis leurs lucarnes
    ...deuxPans('z', XN, NEF.z0 - 0.35, NEF.z1 + 0.35, (NEF.x1 - NEF.x0) / 2 + 0.35, NEF.YF - CREUX, kN, { courbe: { c: [XN, milieu(NEF)], demi: (NEF.z1 - NEF.z0) / 2 + 0.35, k: 0.95 } }),
    ...deuxPans('x', ZC, XN, XC, dC, CORPS.YF - CREUX, kC, { courbe: { c: [XN, ZC], demi: XC - XN, k: 0.85 } }),
    ...deuxPans('z', XA, AILE.z0 - 0.3, AILE.z1 + 0.3, dA, AILE.YF - CREUX, kA, { courbe: { c: [XA, milieu(AILE)], demi: (AILE.z1 - AILE.z0) / 2 + 0.3, k: 0.7 } }),
    ...deuxPans('z', LUC.x, ZC + 0.1, ZC + LUC.z + 0.22, LUC.d, LUC.y, 1),
    ...deuxPans('x', 0, AILE.x0 - 0.22, XA, 0.81, 8.9, 1),
    // appentis, auvents et planchers des galeries, balcon
    ...[...Object.values(APPENTIS), ...Object.values(AUVENTS)].map(({ k, a, b, haut, ext, pente }) => panToit(...surFace(k, (a + b) / 2, 0, planFace(k, (a + b) / 2)), ...surFace(k, (a + b) / 2, ext + 0.15, planFace(k, (a + b) / 2)), b - a, haut, pente ? Math.tan(pente) : T30)),
    plat(AILE.x0, AILE.x1, AILE.z1, AILE.z1 + GALERIES.avantG.ext, NIV.YR),
    plat(CORPS.x0, GALERIES.avantD.b, CORPS.z1, CORPS.z1 + GALERIES.avantD.ext, NIV.YR),
    plat(NEF.x0, NEF.x1, NEF.z1, NEF.z1 + GALERIES.balcon.ext, NIV.Y2),
    plat(-GALERIES.arriere.b, -GALERIES.arriere.a, CORPS.z0, CORPS.z0 - GALERIES.arriere.ext, NIV.YR),
  ],
};

export default {
  escalade: ESCALADE,
  obstacles: () => {
    const o = murs().map((c) => [...c, hautMur(c[0])]);
    // tourelles : le pied de pierre entier, assises bombées comprises
    o.push([TOUR.x, TOUR.z, r2(TOUR.r + FRUIT + 0.1)], [TOURELLE.x, TOURELLE.z, r2(TOURELLE.r + FRUIT + 0.1)]);
    // contreforts en glacis aux angles
    for (const [x, z] of CONTREFORTS) o.push([r2(x + Math.sign(x - XN) * 0.3), r2(z + Math.sign(z) * 0.3), 0.36, 3.4]);
    // perron : murets en glacis de part et d'autre (ses marches de 15 cm se montent)
    for (const sx of [-1, 1]) o.push(...chaine(XN + sx * (PERRON.w / 2 + 0.16), NEF.z1 + 0.2, XN + sx * (PERRON.w / 2 + 0.16), zPerron, 0.2, 0.3).map((c) => [...c, HBAS]));
    // escaliers en glacis au pied des tourelles
    for (const R of RAMPES) o.push(...chaine(R.x, R.z0 + R.dz * 0.15, R.x, R.z0 + R.dz * (R.n * 0.3), R.w / 2 + 0.06, 0.35).map((c) => [...c, HBAS]));
    // poteaux des appentis
    for (const ap of Object.values(APPENTIS)) o.push(...poteauxAppentis(ap).map(([x, z]) => [r2(x), r2(z), 0.17, HBAS]));
    // abords : tonneaux, caisses, piles de bûches, pots
    o.push(...jusque(HBAS, ABORDS.map(([, x, z, r]) => [x, z, r])));
    // banc des ruches : deux cercles le long de la planche
    for (const t of [0.25, 0.75]) o.push([r2(BANC.x0 + (BANC.x1 - BANC.x0) * t), BANC.z, 0.36, HBAS]);
    return o;
  },
};

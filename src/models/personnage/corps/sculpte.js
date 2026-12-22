// Personnage de la planche du 06/12/2026, sculpté dans Blender (scripts/modeles/personnage/blender/ : tete.py, corps.py,
// puis exporte.py qui écrit ./sculpte.gen.js). Ce module pose les pièces sur le squelette : os et poids, identifiant
// de contour, matière (MAT), couleurs du look.
// Données d'une pièce : n sommets, t triangles, boîte lo…hi (mètres affichés, pose de liaison), d en base64 :
// positions (u16 × 3 dans la boîte), indices (u16 × 3), normales (i8 × 3), puis occlusion et ton (u8 × 2 ; ton 255 :
// seconde couleur de la pièce : rayures, dos de la ceinture, dedans des bottes).
import * as THREE from 'three';
import { B, CREAM, GABARIT, MAT, mixHex, tint } from '../commun.js';
import PIECES from './sculpte.gen.js';

const K = GABARIT.corps;
const lisse = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const cache = new Map();

export function piece(nom) {
  let g = cache.get(nom);
  if (g) return g;
  const { n, t, lo, hi, d } = PIECES[nom];
  const brut = Uint8Array.from(atob(d), (c) => c.charCodeAt(0)).buffer;
  const q = new Uint16Array(brut, 0, n * 3);
  const idx = new Uint16Array(brut, n * 6, t * 3);
  const nq = new Int8Array(brut, n * 6 + t * 6, n * 3);
  const at = new Uint8Array(brut, n * 9 + t * 6, n * 2);
  const pos = Float32Array.from(q, (v, i) => lo[i % 3] + (v / 65535) * (hi[i % 3] - lo[i % 3]));
  g = { n, t, pos, idx, nor: Float32Array.from(nq, (v) => v / 127), at };
  cache.set(nom, g);
  return g;
}

// clarté d'un sommet d'après son occlusion (0 : enfoui, 1 : dégagé) ; la peau garde du rouge dans ses ombres
const clarte = (ao) => 0.5 + 0.5 * ao;
const ombre = (c, ao, peau) => {
  const f = clarte(ao);
  c.r *= peau ? f ** 0.6 : f;
  c.g *= f;
  c.b *= f;
};

const _c = new THREE.Color();
// pose les triangles d'une pièce dans le Builder b ; garde(x, y, z) : centre du triangle (m affichés) à prendre
// Avec le modèle renforcé (Parts.modele), la pièce est seulement notée : elle sera prise dans le fichier, plus détaillée
// (entities/character/persoModele.js, corpsModele).
// nu : sans le relief ni les ombres cuites (le torse garde l'empreinte de la bavette qui le couvrait) ; uni : une seule
// teinte, sans les rayures du pull
function pose(b, nom, couleur, { couleur2 = couleur, garde = null, peau = false, nu = false, uni = false } = {}) {
  if (b.modele) {
    b.modele.push({ nom, id: b.defaultId, mat: b.tissu, poids: b.poids, garde, couleur, couleur2, nu, uni });
    return;
  }
  if (!PIECES[nom]) return; // pièce du modèle renforcé seulement
  const g = piece(nom);
  const tri = [];
  for (let i = 0; i < g.idx.length; i += 3) {
    const [p, q, r] = [g.idx[i] * 3, g.idx[i + 1] * 3, g.idx[i + 2] * 3];
    const c = (k) => (g.pos[p + k] + g.pos[q + k] + g.pos[r + k]) / 3;
    if (!garde || garde(c(0), c(1), c(2))) tri.push(g.idx[i], g.idx[i + 1], g.idx[i + 2]);
  }
  if (!tri.length) return;
  const n = tri.length;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const teintes = [new THREE.Color(couleur), new THREE.Color(couleur2)];
  tri.forEach((s, i) => {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = g.pos[s * 3 + k] / K;
      nor[i * 3 + k] = g.nor[s * 3 + k];
    }
    _c.copy(teintes[g.at[s * 2 + 1] ? 1 : 0]);
    ombre(_c, g.at[s * 2] / 255, peau);
    _c.toArray(col, i * 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  b.add(geo, couleur);
  // couleurs par sommet : le Builder garde l'ordre des sommets d'une géométrie sans index
  b.parts[b.parts.length - 1].attributes.color.array.set(col);
}

// ---- poids de peau (positions de dessin) -----------------------------------------------------------------------------
// pièce tenue par un seul os (sans le mélange automatique de Parts, qui tirerait le torse vers l'écharpe ou le sac)
const rigide = (os) => ({ nom: `rigide${os}`, f: () => [[os, 1]] });
const TORSE = rigide(B.TORSO);
// pantalon d'un seul tenant : taille → bassin → cuisses (partagées à l'entrejambe) → tibias au genou
const PANTALON = {
  nom: 'pantalon',
  f: (x, y) => {
    const haut = lisse(0.7, 0.8, y);
    const d = lisse(-0.022, 0.022, x);
    const bassin = lisse(0.545, 0.69, y - 0.02 * lisse(0.03, 0.12, Math.abs(x)));
    const bas = lisse(0.425, 0.34, y);
    const jambe = (1 - haut) * (1 - bassin);
    if (bas > 0) return x < 0 ? [[B.THIGH_L, 1 - bas], [B.SHIN_L, bas]] : [[B.THIGH_R, 1 - bas], [B.SHIN_R, bas]];
    if (haut > 0) return [[B.TORSO, haut], [B.HIPS, (1 - haut) * bassin], [x < 0 ? B.THIGH_L : B.THIGH_R, jambe]];
    return [[B.HIPS, bassin], [B.THIGH_L, jambe * (1 - d)], [B.THIGH_R, jambe * d]];
  },
};
const R = GABARIT.dessin.REST;
export const poidsManche = (sx) => {
  const [BR, AV] = sx < 0 ? [B.ARM_L, B.FORE_L] : [B.ARM_R, B.FORE_R];
  const yE = R[BR][1];
  const yC = R[AV][1];
  return {
    nom: `manche${sx}`,
    f: (x, y) => {
      const t = lisse(yC + 0.048, yC - 0.042, y);
      const b = 0.42 * lisse(yE - 0.01, yE + 0.055, y) * lisse(0.175, 0.125, Math.abs(x));
      return [[BR, (1 - t) * (1 - b)], [AV, t], [B.TORSO, (1 - t) * b]];
    },
  };
};
const poidsBotte = (sx) => {
  const [PI, TI] = sx < 0 ? [B.FOOT_L, B.SHIN_L] : [B.FOOT_R, B.SHIN_R];
  return {
    nom: `botte${sx}`,
    f: (x, y) => {
      const t = lisse(0.11, 0.21, y);
      return [[PI, 1 - t], [TI, t]];
    },
  };
};
export const COU = {
  nom: 'cou',
  f: (x, y) => {
    const t = lisse(1.075, 1.035, y);
    return [[B.NECK, 1 - t], [B.TORSO, t]];
  },
};
const cotes = (f) => [-1, 1].forEach((sx) => f(sx, (x) => x * sx > 0));

// ---- pièces ------------------------------------------------------------------------------------------------------------
const TEINTES = { fil: '#cf8d4a', filCuir: '#d9a268', laiton: '#c98f35', ceinture: '#b5322a', passant: '#8f5426', empiece: '#b9742f', rivet: '#c9552f', lacet: '#f0e6d2', gomme: '#ece0ca', dedans: '#7a4a30', bague: '#8d4f25' };
const LAINE = mixHex(CREAM, '#e2b996', 0.45); // crème de la laine, plus chaud que la crème des tissus
// peau du joueur : la teinte du look, réchauffée (planche : abricot ; la lumière du jeu tire les peaux claires vers l'olive)
export const peauJoueur = (hex) => {
  const c = new THREE.Color(hex);
  return `#${c.setRGB(c.r * 0.985, c.g * 0.875, c.b * 0.8).getHexString()}`;
};
const TAILLE = 0.766; // sous cette hauteur (m affichés), coutures et poches sont au pantalon ; au-dessus, à la salopette

export function cou(P, peau, id, garde = undefined) {
  pose(P.on(B.NECK, id, MAT.peau, COU), 'Cou', peau, { peau: true, ...(garde && { garde }) });
}

// haut : bras nu, le bord effrangé de la main (caché par les poignets du pull) est coupé à cette hauteur
export function mains(P, peau, id, haut = Infinity) {
  cotes((sx, garde) => {
    const os = sx < 0 ? B.HAND_L : B.HAND_R;
    pose(P.on(os, id, MAT.peau, rigide(os)), 'Mains', peau, { garde: (x, y) => garde(x) && y < haut, peau: true });
  });
}

export function pull(P, top, ids, nu = false) {
  pose(P.on(B.TORSO, ids.pull, MAT.tricot, TORSE), 'Torse', top, { couleur2: LAINE, nu });
  cotes((sx, garde) => {
    const [BR, AV] = sx < 0 ? [B.ARM_L, B.FORE_L] : [B.ARM_R, B.FORE_R];
    pose(P.on(BR, ids.membre, MAT.tricot, poidsManche(sx)), 'Manches', top, { couleur2: LAINE, garde });
    pose(P.on(AV, ids.reversManche, MAT.tricot, rigide(AV)), 'Poignets', LAINE, { garde });
  });
}

// T-shirt : le torse et les manches du pull, d'une seule couleur, manches coupées au-dessus du coude ; dessous, le bras nu
// d'un seul tenant, de l'épaule à la main (index.js, bras). Positions affichées.
export const MANCHE_COURTE = 0.8;
export const ENCOLURE = 1.008; // le torse du pull monte en col roulé : coupé là, à la base du cou
export function tshirt(P, top, ids, nu = false) {
  pose(P.on(B.TORSO, ids.pull, MAT.tricot, TORSE), 'Torse', top, { couleur2: top, uni: true, nu, garde: (x, y) => y < ENCOLURE });
  cotes((sx, garde) => {
    const BR = sx < 0 ? B.ARM_L : B.ARM_R;
    pose(P.on(BR, ids.membre, MAT.tricot, poidsManche(sx)), 'Manches', top, { couleur2: top, uni: true, garde: (x, y) => garde(x) && y > MANCHE_COURTE });
  });
}

// marche : bottes de la planche (la cheville s'arrête dans leur tige)
export function pantalon(P, bot, peau, ids, { marche = true } = {}) {
  const bas = (x, y) => y < TAILLE;
  pose(P.on(B.HIPS, ids.pull, MAT.jean, PANTALON), 'Pantalon', bot, { couleur2: TEINTES.fil });
  pose(P.on(B.HIPS, ids.pull, MAT.jean, PANTALON), 'Salopette', bot, { couleur2: TEINTES.fil, garde: bas });
  pose(P.on(B.HIPS, ids.pull, MAT.fil, PANTALON), 'FilJean', TEINTES.fil, { garde: bas });
  const clair = mixHex(bot, '#c9cedb', 0.6); // envers délavé du denim
  cotes((sx, garde) => {
    const os = sx < 0 ? B.SHIN_L : B.SHIN_R;
    pose(P.on(os, ids.reversJambe, MAT.jean, rigide(os)), 'Revers', clair, { couleur2: TEINTES.fil, garde });
    if (marche) pose(P.on(os, ids.membre, MAT.peau, rigide(os)), 'Chevilles', peau, { garde, peau: true });
  });
}

// bavette, dos, bretelles, boutons ; ceinture
export function salopette(P, bot, ids) {
  const haut = (x, y) => y >= TAILLE;
  const T = (id, mat) => P.on(B.TORSO, id, mat, TORSE);
  pose(T(ids.bavette, MAT.jean), 'Salopette', bot, { couleur2: TEINTES.fil, garde: haut });
  pose(T(ids.bavette, MAT.jean), 'Repli', bot, { couleur2: TEINTES.fil });
  pose(T(ids.metal, MAT.laiton), 'BoucleBretelle', TEINTES.laiton);
  pose(T(ids.bavette, MAT.fil), 'FilJean', TEINTES.fil, { garde: haut });
  pose(T(ids.metal, MAT.laiton), 'Boutons', TEINTES.laiton);
  ceinture(P, bot, ids);
}

// ceinture, boucle et passants ; avec le jean seul, elle est de cuir brun et cache le bas du haut, rentré dans le jean
export const CUIR_JEAN = '#6e4326';
export function ceinture(P, bot, ids, cuir = TEINTES.ceinture) {
  const T = (id, mat) => P.on(B.TORSO, id, mat, TORSE);
  pose(T(ids.ceinture, MAT.cuir), 'Ceinture', cuir, { couleur2: tint(bot, 0.94) });
  pose(T(ids.passant, MAT.cuir), 'Passants', TEINTES.passant, { couleur2: TEINTES.empiece });
  pose(P.on(B.TORSO, ids.passant, MAT.jean, PANTALON), 'PassantsJean', bot);
  // les deux gros rivets des passants sont laqués d'orange
  const rivet = (x) => Math.abs(x) > 0.05;
  pose(T(ids.metal, MAT.laiton), 'BoucleCeinture', TEINTES.laiton, { garde: (x) => !rivet(x) });
  pose(T(ids.metal, MAT.cuir), 'BoucleCeinture', TEINTES.rivet, { garde: rivet });
  pose(T(ids.ceinture, MAT.fil), 'FilCeinture', '#e0873f');
}

export function bottes(P, cuir, ids) {
  cotes((sx, garde) => {
    const os = sx < 0 ? B.FOOT_L : B.FOOT_R;
    const on = (id, mat) => P.on(os, id, mat, poidsBotte(sx));
    pose(on(ids.pied, MAT.cuir), 'Bottes', cuir, { couleur2: TEINTES.dedans, garde });
    pose(on(ids.pied, MAT.fil), 'FilCuir', TEINTES.filCuir, { garde });
    pose(on(ids.semelle, MAT.gomme), 'Semelles', TEINTES.gomme, { couleur2: TEINTES.filCuir, garde });
    pose(on(ids.lacet, MAT.laiton), 'Oeillets', TEINTES.laiton, { garde });
    pose(on(ids.lacet, MAT.fil), 'Lacets', TEINTES.lacet, { garde });
  });
}

// deux tours de laine et la bague de cuir ; les pans sont du tissu simulé (entities/character/echarpeTissu.js)
export function echarpe(P, ac, { id, idBague }) {
  pose(P.on(B.TORSO, id, MAT.laine, TORSE), 'Echarpe', ac);
  pose(P.on(B.TORSO, id, MAT.laine, TORSE), 'Serre', ac);
  pose(P.on(B.TORSO, idBague, MAT.cuir, TORSE), 'Bague', TEINTES.bague);
}

// ---- tête ----------------------------------------------------------------------------------------------------------------
// Cadre de l'atlas peint du joueur (entities/character/visageJoueur.js) : projection de face, en mètres affichés
export const CADRE_VISAGE = { x: 0.135, y0: 1.07, y1: 1.275 };

// Tête entière (crâne, visage, oreilles) d'un seul maillage, à poser sous l'os HEAD à (0, HC − REST[HEAD].y, 0), comme
// l'ancien visage. Les positions affichées sont divisées par l'échelle de l'os. Couleurs : occlusion et rose des
// oreilles, à multiplier par la couleur de la peau. UV : cadre ci-dessus, bloqués à ses bords (vides) ailleurs.
export function teteGeometry() {
  const g = piece('Tete');
  const pivot = GABARIT.REST[B.HEAD];
  const e = GABARIT.tete;
  const dy = GABARIT.HC - pivot[1];
  const pos = new Float32Array(g.n * 3);
  const nor = new Float32Array(g.n * 3);
  const uv = new Float32Array(g.n * 2);
  const col = new Float32Array(g.n * 3);
  const { x: X, y0, y1 } = CADRE_VISAGE;
  const borne = (v) => Math.min(1, Math.max(0, v));
  const v = new THREE.Vector3();
  for (let i = 0; i < g.n; i++) {
    const [x, y, z] = g.pos.subarray(i * 3, i * 3 + 3);
    pos[i * 3] = (x - pivot[0]) / e[0];
    pos[i * 3 + 1] = (y - pivot[1]) / e[1] - dy;
    pos[i * 3 + 2] = (z - pivot[2]) / e[2];
    v.set(g.nor[i * 3] * e[0], g.nor[i * 3 + 1] * e[1], g.nor[i * 3 + 2] * e[2]).normalize().toArray(nor, i * 3);
    uv[i * 2] = z < 0.035 ? (x > 0 ? 1 : 0) : borne((x + X) / (2 * X));
    uv[i * 2 + 1] = borne((y - y0) / (y1 - y0));
    const rose = 0.45 * Math.exp(-(((Math.abs(x) - 0.16) ** 2 + (y - 1.166) ** 2) / 0.02 ** 2)) * (Math.abs(x) > 0.142 ? 1 : 0);
    _c.setRGB(1 - 0.07 * rose, 1 - 0.27 * rose, 1 - 0.29 * rose);
    // autour des yeux, l'occlusion du pli, plus fine que le maillage, ferait des pointillés : le shader la refait
    const oe = Math.hypot((Math.abs(x) - 0.07) / 0.0365, (y - 1.185) / 0.036);
    const lisse = z > 0.035 ? Math.min(1, Math.max(0, (1.75 - oe) / 0.35)) : 0;
    const occ = g.at[i * 2] / 255;
    ombre(_c, occ + (Math.max(occ, 0.96) - occ) * lisse, true);
    _c.toArray(col, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(g.idx.slice(), 1));
  return geo;
}

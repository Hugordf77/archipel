// T-shirt oversize du joueur (demande du 21/12/2026 : « un t-shirt oversize qui tombe sur le jean ») : épaules basses,
// manches larges jusqu'au coude, ourlet à mi-hanches par-dessus le jean ou le short. Dessiné en code, d'un seul volume
// ouvert en bas, plis compris ; le t-shirt ajusté (sculpte.js, tshirt) reste celui qu'on rentre sous la salopette ou
// dans la jupe. Mesures en mètres affichés.
import * as THREE from 'three';
import { B, GABARIT } from '../commun.js';

const K = GABARIT.corps;
const lisse = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const OURLET = 0.615; // bas du t-shirt : sous la ceinture (0,78), au-dessus de l'entrejambe
export const BAS_MANCHE = 0.766;

// coupes horizontales, du col à l'ourlet puis à l'envers du tissu : [y, demi-largeur, demi-profondeur, plis, clarté]
// sixième nombre : bascule, l'encolure descend devant et remonte dans la nuque
export const CORPS = [
  [1.012, 0.068, 0.0575, 0, 1, 0.014], [1.003, 0.086, 0.065, 0, 1, 0.012], [0.985, 0.116, 0.075, 0.1, 1, 0.006], [0.96, 0.145, 0.085, 0.2, 1, 0],
  [0.928, 0.161, 0.093, 0.3, 1, 0], [0.88, 0.162, 0.103, 0.5, 1, 0], [0.82, 0.158, 0.114, 0.7, 1, 0], [0.765, 0.157, 0.123, 0.95, 1, 0],
  [0.71, 0.163, 0.133, 1, 1, 0], [0.66, 0.167, 0.138, 1, 1, 0], [0.638, 0.168, 0.139, 0.95, 1, 0], [0.634, 0.1665, 0.1375, 0.95, 0.72, 0],
  [0.63, 0.168, 0.139, 0.95, 1, 0], [OURLET, 0.1675, 0.1385, 0.95, 1, 0], [0.612, 0.165, 0.136, 0.95, 0.8, 0], [0.618, 0.161, 0.132, 0.95, 0.5, 0],
  [0.7, 0.15, 0.118, 0.8, 0.25, 0],
];
// manche, sous l'épaule : même principe, autour de l'axe du bras. Au-dessus, elle naît sur le buste même, à l'emmanchure
const MANCHE = [
  [0.835, 0.0585, 0.0695, 0.5, 1], [0.81, 0.0635, 0.071, 1, 1], [0.786, 0.0655, 0.0725, 0.9, 1], [0.782, 0.0642, 0.0712, 0.9, 0.72],
  [0.778, 0.0655, 0.0725, 0.9, 1], [BAS_MANCHE, 0.065, 0.072, 0.9, 1], [0.763, 0.063, 0.07, 0.9, 0.8],
  [0.769, 0.0595, 0.0665, 0.9, 0.5], [0.84, 0.05, 0.056, 0.5, 0.25],
];

const crete = (u) => (0.5 + 0.5 * Math.sin(u)) ** 1.8 - 0.36; // bourrelet étroit, creux large
// plis du corps : longs plis tombants qui s'écartent vers l'ourlet, et le mou du tissu au-dessus des hanches
const plisCorps = (a, y) => 0.0098 * crete(5 * a + 9 * (y - 0.7) + 0.8 * Math.sin(2 * a)) + 0.0052 * crete(9 * a - 14 * y + 1.7)
  + 0.0066 * crete(74 * y + 2.2 * Math.sin(a * 2 + 0.6) + 1.3 * Math.cos(3 * a)) * Math.exp(-(((y - 0.735) / 0.05) ** 2));
const plisManche = (a, y) => 0.0056 * crete(4 * a + 30 * y) + 0.0044 * crete(95 * y + 2 * Math.sin(a + 0.5));

// lissage de Catmull-Rom entre les coupes ; u en numéro de coupe
function coupe(table, u) {
  const i = Math.min(table.length - 2, Math.floor(u));
  const t = u - i;
  const [p, q, r, s] = [table[Math.max(0, i - 1)], table[i], table[i + 1], table[Math.min(table.length - 1, i + 2)]];
  return q.map((_, k) => 0.5 * (2 * q[k] + (r[k] - p[k]) * t + (2 * p[k] - 5 * q[k] + 4 * r[k] - s[k]) * t * t + (3 * q[k] - p[k] - 3 * r[k] + s[k]) * t ** 3));
}

// Surface tournée : point(u, a, v) pour u dans la liste us (de haut en bas) et a tout autour ; clarte(u, a) : ombre peinte ;
// bras(u, a) : part du bras à ce sommet, pour une pièce dessinée bras écartés (rabattre) ; trou(u, a) : vrai là où il n'y a
// pas d'étoffe. Normales prises sur la surface même, plus fines que le maillage.
export function volume({ point, us, clarte = () => 1, bras = null, trou = null, cotes, miroir = 1 }) {
  const [p, q, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [u0, u1] = [us[0], us[us.length - 1]];
  const sommets = us.map((u) => Array.from({ length: cotes }, (_, j) => {
    const a = ((j + 0.5) / cotes) * Math.PI * 2;
    const e = 0.04;
    point(Math.min(u + e, u1), a, p).sub(point(Math.max(u - e, u0), a, q));
    point(u, a + e, q).sub(point(u, a - e, r));
    const n = new THREE.Vector3().crossVectors(p, q).multiplyScalar(miroir).normalize();
    const s = { p: point(u, a, new THREE.Vector3()), n, l: Math.min(1, Math.max(0.2, clarte(u, a))), w: bras?.(u, a) ?? 0, vide: trou?.(u, a) };
    if (s.w > 0) rabattre(s);
    return s;
  }));
  const [pos, nor, clair] = [[], [], []];
  const parts = new Map();
  const tri = (...t) => {
    if (t.every((s) => s.vide)) return;
    for (const s of miroir > 0 ? t : t.reverse()) {
      const d = s.p.toArray().map((v) => Math.fround(v / K));
      pos.push(...d);
      nor.push(...s.n.toArray());
      clair.push(s.l);
      if (bras) parts.set(cle(...d), s.w);
    }
  };
  for (let i = 0; i < sommets.length - 1; i++) {
    for (let j = 0; j < cotes; j++) {
      const [a, b, c, d] = [sommets[i][j], sommets[i][(j + 1) % cotes], sommets[i + 1][j], sommets[i + 1][(j + 1) % cotes]];
      tri(a, c, b);
      tri(b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return { g, clair, parts };
}
const cle = (x, y, z) => `${x.toFixed(5)}|${y.toFixed(5)}|${z.toFixed(5)}`;

// Le t-shirt est dessiné bras écartés de OUVERT, où manches et buste ne se touchent pas, puis chaque sommet est ramené à la
// pose de liaison (bras le long du corps) par l'inverse exact de ce que le squelette lui fera : bras écartés, on
// retrouve la forme dessinée ; au-dessus et au-dessous, l'épaule se plie sans se pincer.
const OUVERT = (32 * Math.PI) / 180;
const EPAULE_OS = GABARIT.REST[B.ARM_R]; // pivot du bras droit
function rabattre({ p, n, w }) {
  const sx = Math.sign(p.x);
  // (1 − w) · identité + w · rotation : une rotation et une échelle dans le plan de face
  const [c, s] = [1 - w + w * Math.cos(OUVERT), w * Math.sin(OUVERT) * sx];
  const d = c * c + s * s;
  const inverse = (x, y) => [(c * x + s * y) / d, (c * y - s * x) / d];
  const [x, y] = inverse(p.x - sx * EPAULE_OS[0], p.y - EPAULE_OS[1]);
  p.set(x + sx * EPAULE_OS[0], y + EPAULE_OS[1], p.z);
  const [nx, ny] = inverse(n.x, n.y);
  n.set(nx, ny, n.z).normalize();
}

export function poser(b, { g, clair }, couleur, peau = false) {
  b.add(g, couleur);
  const c = b.parts[b.parts.length - 1].attributes.color.array;
  // la peau garde du rouge dans ses ombres
  clair.forEach((l, i) => { for (let k = 0; k < 3; k++) c[i * 3 + k] *= peau && !k ? l ** 0.6 : l; });
}

const bord = (w, carre) => Math.sign(w) * Math.abs(w) ** carre;
// rangs : tranches entre deux coupes
const niveaux = (table, rangs) => [...rangs.flatMap((n, i) => Array.from({ length: n }, (_, k) => i + k / n)), table.length - 1];
export const surTable = (table, u) => coupe(table, Math.min(table.length - 1, Math.max(0, u)));

function surCorps(u, a, v) {
  const [y, rx, rz, f, , bascule] = surTable(CORPS, u);
  const d = f * plisCorps(a, y);
  return v.set((rx + d) * bord(Math.sin(a), 0.86), y - bascule * Math.cos(a), (rz + d) * bord(Math.cos(a), 0.86));
}
// numéro de coupe du corps à la hauteur y (elles descendent jusqu'à l'ourlet)
function coupeA(y) {
  let [a, b] = [0, 13];
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    if (surTable(CORPS, m)[0] > y) a = m;
    else b = m;
  }
  return a;
}
// emmanchure sur le côté du buste : ellipse (centre et demi-hauteur en m, demi-largeur en angle) ; r = 1 à la couture
const EMMANCHURE = { y: 0.884, h: 0.068, l: 0.64 };
const COUTURE = 1.35; // la manche commence un peu avant, à plat sur le buste : pas de jour entre les deux
const rayon = (y, a) => Math.hypot((y - EMMANCHURE.y) / EMMANCHURE.h, (Math.PI / 2 - Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))) / EMMANCHURE.l);
// part du bras dans l'étoffe : moitié à la couture, plus rien à une main de l'épaule
const partBuste = (r) => 0.5 * (1 - lisse(0.6, 2.4, r));
const rayonCorps = (u, a) => (u < 13 ? rayon(surTable(CORPS, u)[0], a) : 9);

export const corpsAmple = () => volume({
  point: surCorps, us: niveaux(CORPS, [1, 1, 2, 2, 3, 3, 2, 3, 2, 1, 1, 1, 1, 1, 1, 1]), clarte: (u) => surTable(CORPS, u)[4], cotes: 60,
  bras: (u, a) => partBuste(rayonCorps(u, a)), trou: (u, a) => rayonCorps(u, a) < 1.12,
});

// col : bande de côte de 1,3 cm, posée au bord de l'encolure ; de l'intérieur vers l'extérieur : [écart au bord, hauteur, clarté]
const COL = [[-0.0055, -0.005, 0.4], [-0.0045, 0.0055, 0.7], [-0.002, 0.0092, 0.95], [0.0015, 0.0085, 1], [0.0045, 0.004, 1], [0.0052, -0.0025, 1], [0.0035, -0.005, 0.7]];
export const colAmple = () => volume({
  point: (u, a, v) => {
    const [dr, dy] = surTable(COL, u);
    const [y, rx, rz, , , bascule] = CORPS[0];
    return v.set((rx + dr) * bord(Math.sin(a), 0.93), y - bascule * Math.cos(a) + dy, (rz + dr) * bord(Math.cos(a), 0.93));
  },
  us: COL.map((_, i) => i), clarte: (u) => surTable(COL, u)[2], cotes: 60,
});

// Manche du côté sx, dessinée bras écarté. u : de 0 à 2, à plat sur le buste jusqu'à la couture ; de 2 à 7, l'épaule, qui
// part dans la pente du buste et rejoint l'axe du bras ; ensuite la table, jusqu'à l'ourlet et sa doublure.
const [PLAT, EPAULE] = [2, 7];
export function mancheAmple(sx) {
  const [px, py] = EPAULE_OS;
  const [c, s] = [Math.cos(OUVERT), Math.sin(OUVERT)];
  const anneau = (u, a, v) => {
    const [y, rx, rz, f] = surTable(MANCHE, u);
    const d = f * plisManche(a, y);
    const [x0, y0] = [(rx + d) * Math.sin(a), y - py];
    return v.set(px + c * x0 - s * y0, py + s * x0 + c * y0, (rz + d) * Math.cos(a));
  };
  // point du buste autour de l'emmanchure : le haut de la manche (a = π/2) en haut, le devant devant
  const buste = (r, a, v) => surCorps(coupeA(EMMANCHURE.y + EMMANCHURE.h * r * Math.sin(a)), Math.PI / 2 - EMMANCHURE.l * r * Math.cos(a), v);
  const [A, C, tA, tC, h] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const point = (u, a, v) => {
    if (u <= PLAT) buste(COUTURE + (1 - COUTURE) * (u / PLAT), a, v);
    else if (u >= EPAULE) anneau(u - EPAULE, a, v);
    else {
      buste(1, a, A);
      anneau(0, a, C);
      const L = A.distanceTo(C);
      tA.copy(buste(0.95, a, h)).sub(buste(1.05, a, tC)).normalize().multiplyScalar(L * 0.7);
      tC.copy(anneau(0.05, a, h)).sub(C).normalize().multiplyScalar(L * 0.9);
      const t = (u - PLAT) / (EPAULE - PLAT);
      const [t2, t3] = [t * t, t ** 3];
      v.copy(A).multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(tA, t3 - 2 * t2 + t).addScaledVector(C, -2 * t3 + 3 * t2).addScaledVector(tC, t3 - t2);
    }
    return v.setX(v.x * sx);
  };
  const w1 = partBuste(1);
  return volume({
    point, miroir: sx, cotes: 36, us: [0, 1, 2, 2.6, 3.3, 4.1, 5, 6, ...niveaux(MANCHE, [2, 1, 1, 1, 1, 1, 1, 1]).map((u) => u + EPAULE)],
    clarte: (u) => (u < EPAULE ? 1 : surTable(MANCHE, u - EPAULE)[4]),
    bras: (u) => (u <= PLAT ? partBuste(COUTURE + (1 - COUTURE) * (u / PLAT)) : w1 + (1 - w1) * lisse(PLAT - 1, EPAULE + 0.8, u)),
  });
}

// tenu par le torse ; sous la taille, il suit le bassin et un peu les cuisses, comme le jean dessous (sculpte.js,
// PANTALON) : elles ne le traversent pas à la course. Positions de dessin.
const poidsTronc = (x, y) => {
  const haut = lisse(0.69, 0.82, y);
  const cuisse = 0.52 * lisse(0.73, 0.64, y) * (1 - haut);
  const d = lisse(-0.075, 0.075, x);
  return [[B.TORSO, haut], [B.HIPS, 1 - haut - cuisse], [B.THIGH_L, cuisse * (1 - d)], [B.THIGH_R, cuisse * d]].filter((p) => p[1] > 0);
};
// autour de l'épaule, partagé avec le bras ; la manche plie un peu au coude
const poidsAmple = (nom, parts) => ({
  nom,
  f: (x, y, z) => {
    const w = parts.get(cle(Math.fround(x), Math.fround(y), Math.fround(z))) ?? 0;
    if (!(w > 0)) return poidsTronc(x, y);
    const yC = GABARIT.dessin.REST[B.FORE_R][1];
    const t = w * w * lisse(yC + 0.048, yC - 0.042, y);
    return [[B.TORSO, 1 - w], [x < 0 ? B.ARM_L : B.ARM_R, w - t], [x < 0 ? B.FORE_L : B.FORE_R, t]];
  },
});

export function tshirtAmple(P, top, { id, idCol, mat, col }) {
  const corps = corpsAmple();
  poser(P.on(B.TORSO, id, mat, poidsAmple('corpsAmple', corps.parts)), corps, top);
  if (col) poser(P.on(B.TORSO, idCol, mat, { nom: 'colAmple', f: () => [[B.TORSO, 1]] }), colAmple(), col);
  for (const sx of [-1, 1]) {
    const m = mancheAmple(sx);
    poser(P.on(sx < 0 ? B.ARM_L : B.ARM_R, id, mat, poidsAmple(`mancheAmple${sx}`, m.parts)), m, top);
  }
}

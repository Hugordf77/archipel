// Casquette du joueur portée à l'envers (PER-028, 21/12/2026) : calotte à six pans cousus, visière dans la nuque,
// ouverture en demi-lune et languette de réglage sur le front, œillets, bouton, liseré. Dessinée en mètres affichés
// (repère du personnage, pieds en 0, avant = +z) ; entities/character/casquette.js la pose sur la tête et la fait sauter.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ID, MAT, tint, mixHex } from '../commun.js';

export const CASQUETTE = {
  rx: 0.18, rz: 0.19, cz: -0.008, // demi-largeurs au bord
  bord: 1.266, pente: 0.12, // hauteur du bord : plus haut sur le front, plus bas sur la nuque
  haut: 1.446,
  ouverture: { a: 0.27, h: 0.037 }, // demi-lune du front : demi-angle (rad), hauteur (m)
  visiere: { a: 1.02, L: 0.082, pique: 0.3, galbe: 0.034, ep: 0.0036 },
  travers: { lacet: 0.1, roulis: -0.035 }, // portée un peu de travers
};
const C = CASQUETTE;
const COUTURES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
const tour = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // angle ramené entre −π et π

const bordY = (a) => C.bord + C.pente * (C.cz + C.rz * Math.cos(a));
const profil = (t) => Math.max(0, 1 - Math.min(1, t) ** 2.5) ** (1 / 2.2);

// Un point (mètres affichés) est-il sous la casquette (ou sous son bord) ? Sert à choisir les mèches qui dépassent.
export function sousCasquette(x, y, z, marge = 0.9) {
  const a = Math.atan2(x / C.rx, (z - C.cz) / C.rz);
  const y0 = bordY(a);
  if (y < y0) return true;
  const t = (y - y0) / (C.haut - y0);
  return t < 1 && Math.hypot(x / C.rx, (z - C.cz + 0.012 * t * t) / C.rz) < profil(t) * marge;
}

// Une mèche sculptée (son axe : x, y, z à la suite) reste-t-elle quand la casquette est portée ? Celles du dessus et celles
// qui bouffent loin des tempes sont prises dessous ; deux mèches de la frange sortent sous le bord, au milieu du front.
export function mecheSousCasquette({ groupe, axe }) {
  if (groupe === 'epi' || groupe === 'dessus') return false;
  const marge = { frange: 0.965, cotes: 0.95 }[groupe] ?? 0.9;
  for (let i = 0; i < axe.length; i += 3) {
    const [x, y, z] = [axe[i], axe[i + 1], axe[i + 2]];
    if (!sousCasquette(x, y, z, marge)) return false;
    if (groupe === 'cotes' && Math.hypot(x / C.rx, (z - C.cz) / C.rz) > 1.165) return false;
    if (groupe === 'frange' && Math.abs(x) > 0.055) return false;
  }
  return true;
}

// casquette un peu de travers, autour du milieu de la tête
const TRAVERS = (() => {
  const { lacet, roulis } = C.travers;
  const y = bordY(Math.PI / 2);
  return new THREE.Matrix4().makeTranslation(0, y, C.cz)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, lacet, roulis)))
    .multiply(new THREE.Matrix4().makeTranslation(0, -y, -C.cz));
})();
const DROIT = TRAVERS.clone().invert();

// Cheveux plaqués par la toile : au-dessus du bord, aucun point (x, y, z à la suite, mètres affichés) ne dépasse ; juste
// dessous, la mèche s'évase peu à peu. Rend une copie.
export function plaquer(points) {
  const out = Float32Array.from(points);
  const p = new THREE.Vector3();
  for (let i = 0; i < out.length; i += 3) {
    p.fromArray(out, i).applyMatrix4(DROIT);
    const a = Math.atan2(p.x / C.rx, (p.z - C.cz) / C.rz);
    const y0 = bordY(a);
    const t = (p.y - y0) / (C.haut - y0);
    const zc = C.cz - 0.012 * Math.max(0, t) ** 2;
    const lim = t > 0 ? 0.93 * profil(t) : 0.93 + (y0 - p.y) * 9;
    const r = Math.hypot(p.x / C.rx, (p.z - zc) / C.rz);
    if (r <= lim) continue;
    p.x *= lim / r;
    p.z = zc + ((p.z - zc) * lim) / r;
    p.applyMatrix4(TRAVERS).toArray(out, i);
  }
  return out;
}

// point de la calotte : a autour (0 = front), t hauteur (0 bord, 1 sommet), e écart vers l'extérieur
function calotte(a, t, e = 0) {
  const y0 = bordY(a);
  const r = profil(t);
  // toile souple : quelques bosses très douces
  const mou = 0.0016 * Math.sin(3 * a + 4 * t + 0.6) * Math.sin(Math.PI * t) + 0.0012 * Math.sin(5 * a - 7 * t) * t * (1 - t) * 4;
  const k = r + (e + mou) / C.rx;
  return [C.rx * k * Math.sin(a), y0 + t * (C.haut - y0) + e * t, C.cz + C.rz * k * Math.cos(a) - 0.012 * t * t];
}
// hauteur t du bas de la toile : la demi-lune du front est découpée dans le bord
const bas = (a) => {
  const d = Math.abs(tour(a)) / C.ouverture.a;
  return d < 1 ? (C.ouverture.h * Math.sqrt(1 - d * d)) / (C.haut - bordY(a)) : 0;
};
// relief des coutures entre les pans : un creux, une surpiqûre de chaque côté ; et l'ombre du creux
function couture(a, t) {
  const r = C.rx * Math.max(0.05, profil(t));
  let d = 9;
  for (const c of COUTURES) d = Math.min(d, Math.abs(tour(a - c)) * r);
  const creux = Math.exp(-((d / 0.0019) ** 2));
  return { e: -0.0016 * creux + 0.0007 * Math.exp(-(((d - 0.005) / 0.0013) ** 2)), ton: 1 - 0.45 * creux };
}

// angles des colonnes : serrées aux coutures et aux bords de l'ouverture
function colonnes() {
  const out = [];
  for (let k = -9; k <= 9; k++) out.push(C.ouverture.a * Math.sin((k * Math.PI) / 18));
  for (const c of COUTURES.slice(1)) for (const d of [-0.045, -0.029, -0.014, 0, 0.014, 0.029, 0.045]) out.push(tour(c + d));
  for (const d of [-0.045, -0.029, -0.014, 0.014, 0.029, 0.045]) out.push(d);
  for (let i = 0; i < 60; i++) {
    const a = tour((i * Math.PI) / 30);
    if (Math.abs(a) > C.ouverture.a && out.every((b) => Math.abs(tour(a - b)) > 0.02)) out.push(a);
  }
  return [...new Set(out.map((a) => (Math.abs(a + Math.PI) < 1e-6 ? Math.PI : a)))].sort((a, b) => a - b)
    .filter((a, i, l) => !i || a - l[i - 1] > 0.004);
}

const _c = new THREE.Color();
// Nappe de nu × nv points : f(i, j) → { p, ton } ; ferme : la dernière colonne rejoint la première ; envers : faces
// retournées
function nappe(nu, nv, f, { couleur, id, mat, ferme = false, envers = false }) {
  const pos = [];
  const col = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const { p, ton = 1 } = f(i, j);
      pos.push(...p);
      _c.set(couleur).multiplyScalar(ton);
      col.push(_c.r, _c.g, _c.b);
    }
  }
  const idx = [];
  for (let j = 0; j < nv - 1; j++) {
    for (let i = 0; i < (ferme ? nu : nu - 1); i++) {
      const [a, b] = [j * nu + i, j * nu + ((i + 1) % nu)];
      const [d, e] = [a + nu, b + nu];
      if (envers) idx.push(a, d, b, b, d, e);
      else idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return habille(g, id, mat);
}
// attributs que lit la matière du personnage (commun.js, Parts.build)
export function habille(g, id, mat) {
  const n = g.attributes.position.count;
  const plein = (v, k = 1) => new THREE.Float32BufferAttribute(new Float32Array(n * k).fill(v), k);
  g.deleteAttribute('uv');
  g.setAttribute('aId', plein(id));
  g.setAttribute('aTint', plein(0));
  g.setAttribute('aSway', plein(-mat));
  const sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) sw[i * 4] = 1;
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4));
  return g;
}
// petite pièce toute faite (bouton, œillet, pression), déjà placée
function piece(g, couleur, id, mat) {
  const n = g.attributes.position.count;
  _c.set(couleur);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [_c.r, _c.g, _c.b][i % 3]), 3));
  return habille(g, id, mat);
}
// cordon le long de points ; ferme : boucle
function cordon(pts, r, cotes, opts) {
  const n = pts.length;
  const V = pts.map((p) => new THREE.Vector3(...p));
  const axe = new THREE.Vector3(0, (C.bord + C.haut) / 2, C.cz);
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const S = new THREE.Vector3();
  return nappe(n, cotes + 1, (i, j) => {
    T.subVectors(V[(i + 1) % n], V[(i - 1 + n) % n]).normalize();
    N.subVectors(V[i], axe).addScaledVector(T, -N.dot(T)).normalize();
    S.crossVectors(T, N).normalize();
    N.crossVectors(S, T);
    const b = (j / cotes) * Math.PI * 2;
    const q = V[i].clone().addScaledVector(N, r * Math.cos(b)).addScaledVector(S, r * Math.sin(b));
    return { p: q.toArray() };
  }, { ferme: true, ...opts });
}

// Géométrie complète ; couleur : la toile. Contours : calotte, visière et liseré séparés par l'encre.
export function casquetteGeometry(couleur) {
  const toile = { couleur, id: ID.limb, mat: MAT.jean };
  const cols = colonnes();
  const NV = 24;
  const morceaux = [];

  morceaux.push(nappe(cols.length, NV, (i, j) => {
    const a = cols[i];
    const t0 = bas(a);
    const t = Math.min(0.9995, t0 + (1 - t0) * Math.sin(((j / (NV - 1)) * Math.PI) / 2));
    const c = couture(a, t);
    return { p: calotte(a, t, c.e * (1 - t ** 6)), ton: c.ton * (0.86 + 0.14 * Math.min(1, (t - t0) / 0.12)) };
  }, { ...toile, ferme: true }));

  // envers et bandeau intérieur, vus quand elle se soulève et par l'ouverture
  morceaux.push(nappe(48, 6, (i, j) => {
    const a = (i / 48) * Math.PI * 2;
    const t0 = bas(a);
    return { p: calotte(a, t0 + (j / 5) * 0.4, -0.0035), ton: 0.55 };
  }, { ...toile, ferme: true, envers: true }));

  // liseré du bord, demi-lune comprise
  morceaux.push(cordon(cols.map((a) => calotte(a, bas(a), -0.0008)), 0.0029, 7, { ...toile, id: ID.trim, couleur: tint(couleur, 0.9) }));

  // languette de réglage en travers du front, et ses pressions
  const la = C.ouverture.a + 0.07;
  const NL = 17;
  const boucle = [[0, 0], [0.2, 1], [0.8, 1], [1, 0], [0.8, -0.6], [0.2, -0.6], [0, 0]]; // [hauteur, épaisseur]
  const langue = (a, k, e) => {
    const [x, , z] = calotte(a, 0, 0.0022 + e * 0.0016);
    return [x, bordY(a) + 0.001 + k * 0.0165, z];
  };
  morceaux.push(nappe(NL, boucle.length, (i, j) => ({ p: langue(-la + (2 * la * i) / (NL - 1), ...boucle[j]) }), { ...toile, id: ID.trim, couleur: tint(couleur, 1.12) }));
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.085;
    const g = new THREE.SphereGeometry(0.0034, 10, 6).scale(1, 1, 0.55).rotateY(a).translate(...langue(a, 0.5, 1.2));
    morceaux.push(piece(g, mixHex(couleur, '#8d8a92', 0.35), ID.trim, MAT.gomme));
  }

  // visière, dans la nuque : dessus surpiqué, tranche ronde, dessous
  const V = C.visiere;
  const NU = 45;
  const DESSUS = 25;
  const DESSOUS = 5;
  const coupe = [];
  for (let k = 0; k < DESSUS; k++) coupe.push([k / (DESSUS - 1), 1]);
  for (const b of [0.5, 0, -0.5]) coupe.push([1 + 0.03 * Math.cos(b * Math.PI), b * 2]);
  for (let k = DESSOUS - 1; k >= 0; k--) coupe.push([k / (DESSOUS - 1), -1]);
  morceaux.push(nappe(NU, coupe.length, (i, j) => {
    const u = -1 + (2 * i) / (NU - 1);
    const a = Math.PI + u * V.a;
    const [w, face] = coupe[j];
    const L = V.L * Math.max(0, 1 - Math.abs(u) ** 2.6) ** 0.5;
    const [x0, y0, z0] = calotte(a, 0.012, -0.002);
    const l = Math.hypot(Math.sin(a) * 0.35, Math.cos(a));
    const x = x0 + ((Math.sin(a) * 0.35) / l) * L * w;
    const z = z0 + (Math.cos(a) / l) * L * w;
    // surpiqûres parallèles au bord : quatre lignes en creux
    const ligne = face === 1 && w > 0.1 && w < 0.95 ? Math.max(0, Math.cos(w * Math.PI * 2 * 5.5)) ** 4 : 0;
    const y = y0 + 0.004 - V.pique * L * w - V.galbe * (x / 0.16) ** 2 * w + (face * V.ep) / 2 - 0.0008 * ligne;
    return { p: [x, y, z], ton: face < 0 ? 0.62 : 1 - 0.3 * ligne };
  }, { ...toile, id: ID.trim, envers: true }));

  // bouton du sommet, œillets brodés
  const [bx, by, bz] = calotte(0, 1, 0);
  morceaux.push(piece(new THREE.SphereGeometry(0.0095, 16, 8).scale(1, 0.55, 1).translate(bx, by + 0.0005, bz), tint(couleur, 1.1), ID.trim, MAT.jean));
  const AVANT = new THREE.Vector3(0, 0, 1);
  for (const c of COUTURES) {
    const a = c + Math.PI / 6;
    const p = new THREE.Vector3(...calotte(a, 0.66, 0.0004));
    const n = new THREE.Vector3(...calotte(a, 0.7)).sub(new THREE.Vector3(...calotte(a, 0.62)));
    n.cross(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a))).normalize();
    if (n.y < 0) n.negate();
    const q = new THREE.Quaternion().setFromUnitVectors(AVANT, n);
    morceaux.push(piece(new THREE.TorusGeometry(0.0036, 0.0013, 6, 14).applyQuaternion(q).translate(p.x, p.y, p.z), tint(couleur, 1.15), ID.trim, MAT.fil));
  }

  const g = mergeGeometries(morceaux, false);
  for (const m of morceaux) m.dispose();
  return g.applyMatrix4(TRAVERS);
}

// Terres gagnées sur la mer (Atelier du monde, docs/atelier-monde/PLAN.md, 2.6) : module pur, partagé par le
// Worker, le fil principal, l'outil Monde et les tests.
//
// Une terre nouvelle n'est pas sculptée mètre par mètre : la couche garde, tous les 16 m, la distance signée à sa
// côte (positive à terre) et sa nature (biome, niveau de relief) ; plages, plaines, collines, montagnes et forêts
// en sont tirées par la génération (islands/gen/mer.js). Un kilomètre carré pèse environ 16 Ko.
//
// Rangement : c.terres (couche.js), Map « ti,tj » → { d, n }, carreaux de 64 × 64 nœuds (1 024 m) :
//  - d : Int16Array, distance à la côte en décimètres, de LOIN (le large) à PROFOND (l'intérieur des terres) ;
//  - n : Uint8Array, nature : biome (4 bits bas, indice dans BIOME_IDS), relief 0 à 15 (4 bits hauts) ; AUTO : non peint.
import { cleDe, unirBoites, versBase64, depuisBase64 } from './couche.js';
import { makeNoise, fbm } from '../../core/noise.js';

export const PAS_T = 16;
export const CARREAU_T = 64;
export const TAILLE_T = PAS_T * CARREAU_T;
export const LOIN = -160; // m : au-delà de la côte, plus aucun effet
export const PROFOND = 480; // m : le relief ne lit pas plus loin dans les terres
export const AUTO = 255;
const NB = CARREAU_T * CARREAU_T;
const DM = 10;

export const natureDe = (biome, relief) => (Math.max(0, Math.min(15, Math.round(relief))) << 4) | (biome & 15);
export const biomeDe = (n) => n & 15;
export const reliefDe = (n) => n >> 4;

const neuf = () => ({ d: new Int16Array(NB).fill(LOIN * DM), n: new Uint8Array(NB).fill(AUTO) });
const copier = (t) => (t ? { d: t.d.slice(), n: t.n.slice() } : null);
export const terreVide = (t) => {
  for (let k = 0; k < NB; k++) if (t.d[k] > LOIN * DM) return false;
  return true;
};

// ---------------------------------------------------------------------------
// Fichier : un texte par carreau, « distances.natures » (base64, petit-boutiste)
export const terreEnTexte = (t) => `${versBase64(new Uint8Array(t.d.buffer, t.d.byteOffset, t.d.byteLength))}.${versBase64(t.n)}`;
export function terreDepuisTexte(texte) {
  const [a, b] = String(texte).split('.');
  const od = depuisBase64(a || '');
  const n = depuisBase64(b || '');
  if (od.length !== NB * 2 || n.length !== NB) throw new Error('carreau de terre de taille invalide');
  const d = new Int16Array(od.buffer.slice(0, NB * 2));
  for (let k = 0; k < NB; k++) if (d[k] < LOIN * DM || d[k] > PROFOND * DM) throw new Error('carreau de terre : distance hors bornes');
  return { d, n };
}

// ---------------------------------------------------------------------------
// Lecture. Dernier carreau lu gardé (les lectures se suivent)
let mC = null;
let mV = -1;
let mI = 0;
let mJ = 0;
let mT = null;
function carreauDe(c, ti, tj) {
  if (c !== mC || c.version !== mV || ti !== mI || tj !== mJ) {
    mT = c.terres.get(cleDe(ti, tj)) || null;
    mC = c;
    mV = c.version;
    mI = ti;
    mJ = tj;
  }
  return mT;
}
const indice = (gi, gj, ti, tj) => (gj - tj * CARREAU_T) * CARREAU_T + (gi - ti * CARREAU_T);
export function noeudD(c, gi, gj) {
  const ti = Math.floor(gi / CARREAU_T);
  const tj = Math.floor(gj / CARREAU_T);
  const t = carreauDe(c, ti, tj);
  return t ? t.d[indice(gi, gj, ti, tj)] / DM : LOIN;
}
export function noeudN(c, gi, gj) {
  const ti = Math.floor(gi / CARREAU_T);
  const tj = Math.floor(gj / CARREAU_T);
  const t = carreauDe(c, ti, tj);
  return t ? t.n[indice(gi, gj, ti, tj)] : AUTO;
}

// distance (m) à la côte des terres nouvelles, positive à terre ; LOIN au large
export function distanceTerre(c, x, z) {
  if (!c.terres.size) return LOIN;
  const fx = x / PAS_T;
  const fz = z / PAS_T;
  const gi = Math.floor(fx);
  const gj = Math.floor(fz);
  const u = fx - gi;
  const v = fz - gj;
  return (noeudD(c, gi, gj) * (1 - u) + noeudD(c, gi + 1, gj) * u) * (1 - v) + (noeudD(c, gi, gj + 1) * (1 - u) + noeudD(c, gi + 1, gj + 1) * u) * v;
}

// ---------------------------------------------------------------------------
// Pinceau : un coup de terre (terre : true) ou de mer (terre : false). nature : ce que la terre peinte devient,
// aussi sur une terre nouvelle déjà là (le même pinceau change donc le biome et le relief). gardes : disques
// [x, z, r] que la terre ne recouvre pas (objets posés, port) ; avant : Map (historique). La côte est découpée par
// un bruit à l'échelle du pinceau, fixé au monde : repasser au même endroit ne la change pas.
const bruitCote = makeNoise(0x7e44e);
export function peindreTerre(c, { x, z, rayon, terre = true, nature = natureDe(0, 4), gardes = [], avant = null }) {
  const portee = rayon * 1.2 - LOIN;
  const gi0 = Math.floor((x - portee) / PAS_T);
  const gi1 = Math.ceil((x + portee) / PAS_T);
  const gj0 = Math.floor((z - portee) / PAS_T);
  const gj1 = Math.ceil((z + portee) / PAS_T);
  const pres = gardes.filter(([gx, gz, r]) => Math.hypot(gx - x, gz - z) < portee + r);
  const ech = Math.max(90, rayon * 0.7);
  let bi0 = Infinity;
  let bj0 = Infinity;
  let bi1 = -Infinity;
  let bj1 = -Infinity;
  for (let gj = gj0; gj <= gj1; gj++) {
    for (let gi = gi0; gi <= gi1; gi++) {
      const px = gi * PAS_T;
      const pz = gj * PAS_T;
      const dist = Math.hypot(px - x, pz - z);
      if (rayon * 1.2 - dist <= LOIN) continue;
      const ti = Math.floor(gi / CARREAU_T);
      const tj = Math.floor(gj / CARREAU_T);
      const cle = cleDe(ti, tj);
      let t = c.terres.get(cle);
      const k = indice(gi, gj, ti, tj);
      const d0 = t ? t.d[k] : LOIN * DM;
      const n0 = t ? t.n[k] : AUTO;
      // déjà mieux que ce que ce coup peut donner : le bruit (l'essentiel du temps) n'est pas calculé
      if (terre ? n0 === nature && d0 >= Math.min(PROFOND, rayon * 1.2 - dist) * DM : d0 === LOIN * DM) continue;
      const s = rayon * (1 + 0.16 * fbm(bruitCote, px / ech, pz / ech, 3)) - dist;
      if (s <= LOIN) continue;
      let d1 = d0;
      let n1 = n0;
      if (terre) {
        let v = Math.min(PROFOND, s);
        for (const [gx, gz, r] of pres) v = Math.min(v, Math.hypot(px - gx, pz - gz) - r);
        d1 = Math.max(d0, Math.round(v * DM));
        // la nature déborde de la côte (rive et hauts-fonds de la même couleur), sans mordre sur une autre
        if (s > 0 || (s > -64 && n0 === AUTO)) n1 = nature;
      } else if (d0 > LOIN * DM) d1 = Math.max(LOIN * DM, Math.min(d0, Math.round(-s * DM)));
      if (d1 === d0 && n1 === n0) continue;
      if (avant && !avant.has(cle)) avant.set(cle, copier(t));
      if (!t) c.terres.set(cle, (t = neuf()));
      t.d[k] = d1;
      t.n[k] = n1;
      bi0 = Math.min(bi0, gi);
      bi1 = Math.max(bi1, gi);
      bj0 = Math.min(bj0, gj);
      bj1 = Math.max(bj1, gj);
    }
  }
  if (bi0 === Infinity) return null;
  c.version++;
  return [(bi0 - 1) * PAS_T, (bj0 - 1) * PAS_T, (bi1 + 1) * PAS_T, (bj1 + 1) * PAS_T];
}

// Fin d'un geste : vraies distances à la côte autour de la boîte peinte. Une grande terre faite de petits coups
// n'a, sinon, que des distances de petits disques : ses plaines et ses montagnes ne monteraient jamais. Les nœuds
// qui bordent la côte gardent leur valeur : la côte ne bouge pas, et refaire l'opération ne change rien.
export function finirTerres(c, boite, avant = null) {
  const R = PROFOND / PAS_T + 1;
  // nœuds recalculés, puis fenêtre lue (une portée de plus)
  const a = [Math.floor(boite[0] / PAS_T) - R, Math.floor(boite[1] / PAS_T) - R, Math.ceil(boite[2] / PAS_T) + R, Math.ceil(boite[3] / PAS_T) + R];
  const f = [a[0] - R, a[1] - R, a[2] + R, a[3] + R];
  const w = f[2] - f[0] + 1;
  const h = f[3] - f[1] + 1;
  const D = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) D[j * w + i] = noeudD(c, f[0] + i, f[1] + j);
  // germes : passages de la côte sur les arêtes du réseau ; chaque nœud retient le plus proche (en pas du réseau)
  const SX = new Float32Array(w * h).fill(1e6);
  const SZ = new Float32Array(w * h).fill(1e6);
  const E = new Float32Array(w * h).fill(1e12);
  const bord = new Uint8Array(w * h);
  const essai = (k, i, j, sx, sz) => {
    const e = (sx - i) * (sx - i) + (sz - j) * (sz - j);
    if (e < E[k]) {
      E[k] = e;
      SX[k] = sx;
      SZ[k] = sz;
    }
  };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        if (i + di >= w || j + dj >= h) continue;
        const q = k + di + dj * w;
        if (D[k] > 0 === D[q] > 0) continue;
        const t = D[k] / (D[k] - D[q]);
        bord[k] = bord[q] = 1;
        essai(k, i, j, i + di * t, j + dj * t);
        essai(q, i + di, j + dj, i + di * t, j + dj * t);
      }
    }
  }
  const lire = (k, i, j, q) => {
    if (E[q] < 1e11) essai(k, i, j, SX[q], SZ[q]);
  };
  for (let tour = 0; tour < 2; tour++) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        if (i) lire(k, i, j, k - 1);
        if (j) {
          lire(k, i, j, k - w);
          if (i) lire(k, i, j, k - w - 1);
          if (i < w - 1) lire(k, i, j, k - w + 1);
        }
      }
      for (let i = w - 2; i >= 0; i--) lire(j * w + i, i, j, j * w + i + 1);
    }
    for (let j = h - 1; j >= 0; j--) {
      for (let i = w - 1; i >= 0; i--) {
        const k = j * w + i;
        if (i < w - 1) lire(k, i, j, k + 1);
        if (j < h - 1) {
          lire(k, i, j, k + w);
          if (i) lire(k, i, j, k + w - 1);
          if (i < w - 1) lire(k, i, j, k + w + 1);
        }
      }
      for (let i = 1; i < w; i++) lire(j * w + i, i, j, j * w + i - 1);
    }
  }
  let change = null;
  for (let gj = a[1]; gj <= a[3]; gj++) {
    for (let gi = a[0]; gi <= a[2]; gi++) {
      const k = (gj - f[1]) * w + gi - f[0];
      if (bord[k]) continue;
      const m = Math.sqrt(E[k]) * PAS_T;
      const v = Math.round(Math.max(LOIN, Math.min(PROFOND, D[k] > 0 ? m : -m)) * DM);
      const ti = Math.floor(gi / CARREAU_T);
      const tj = Math.floor(gj / CARREAU_T);
      const cle = cleDe(ti, tj);
      let t = c.terres.get(cle);
      const q = indice(gi, gj, ti, tj);
      if ((t ? t.d[q] : LOIN * DM) === v) continue;
      if (avant && !avant.has(cle)) avant.set(cle, copier(t));
      if (!t) c.terres.set(cle, (t = neuf()));
      t.d[q] = v;
      const p = [(gi - 1) * PAS_T, (gj - 1) * PAS_T, (gi + 1) * PAS_T, (gj + 1) * PAS_T];
      change = unirBoites(change, p);
    }
  }
  for (const [cle, t] of [...c.terres]) if (terreVide(t)) c.terres.delete(cle);
  c.version++;
  return unirBoites(boite, change);
}

// remplace des carreaux de terre ([[clé, { d, n } | null]]) : message au Worker, annuler, refaire
export function poserTerres(c, liste) {
  for (const [cle, t] of liste) {
    if (!t || terreVide(t)) c.terres.delete(cle);
    else c.terres.set(cle, copier(t));
  }
  c.version++;
}
export const copierTerres = (c, cles) => [...cles].map((cle) => [cle, copier(c.terres.get(cle))]);

// boîte absolue qui diffère entre deux états d'un carreau (null : aucune différence)
export function boiteTerres(cle, p, q) {
  const [ti, tj] = cle.split(',').map(Number);
  let b = null;
  for (let k = 0; k < NB; k++) {
    if ((p ? p.d[k] : LOIN * DM) === (q ? q.d[k] : LOIN * DM) && (p ? p.n[k] : AUTO) === (q ? q.n[k] : AUTO)) continue;
    const gi = ti * CARREAU_T + (k % CARREAU_T);
    const gj = tj * CARREAU_T + Math.floor(k / CARREAU_T);
    if (!b) b = [gi, gj, gi, gj];
    else {
      b[0] = Math.min(b[0], gi);
      b[1] = Math.min(b[1], gj);
      b[2] = Math.max(b[2], gi);
      b[3] = Math.max(b[3], gj);
    }
  }
  return b && [(b[0] - 1) * PAS_T, (b[1] - 1) * PAS_T, (b[2] + 1) * PAS_T, (b[3] + 1) * PAS_T];
}

// emprise absolue des terres émergées (null : aucune)
export function empriseTerres(c) {
  let b = null;
  for (const [cle, t] of c.terres) {
    const [ti, tj] = cle.split(',').map(Number);
    for (let k = 0; k < NB; k++) {
      if (t.d[k] <= 0) continue;
      const x = (ti * CARREAU_T + (k % CARREAU_T)) * PAS_T;
      const z = (tj * CARREAU_T + Math.floor(k / CARREAU_T)) * PAS_T;
      b = unirBoites(b, [x, z, x, z]);
    }
  }
  return b;
}

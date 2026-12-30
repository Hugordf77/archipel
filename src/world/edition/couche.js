// Couche d'édition du monde (Atelier, docs/atelier-monde/PLAN.md, 2.2) : module pur, partagé par le Worker de
// génération, le fil principal, les outils et les tests.
//
// Relief au pinceau : décalages (m) sur un réseau du monde de 4 m (nœud (gi, gj) en x = 4 gi, z = 4 gj,
// coordonnées absolues), rangés par carreaux de 64 × 64 nœuds (256 m). Un carreau tout à zéro n'existe pas.
// Les décalages s'ajoutent au relief généré (après érosion, rivières et terrassements) là où le masque du plan
// le permet (gen/edition.js : lieux posés et bords de l'eau protégés).
//
// Terres gagnées sur la mer : c.terres, terres.js. Formes posées (montagne, plateau…) : c.formes, formesDonnees.js
// et formes.js. Lacs et cours d'eau : c.eaux, eauxDonnees.js et eaux.js.
//
// Fichier : src/world/terrain.json, { version, empreinte, relief: { carreaux: { "ti,tj": Float32 en base64 } },
// terres: { carreaux: { "ti,tj": texte de terres.js } }, formes: [forme], eaux: [eau] (absents s'il n'y en a pas) }.
import { lireFormes, boiteForme } from './formesDonnees.js';
import { lireEaux, boiteEau } from './eauxDonnees.js';
import { terreEnTexte, terreDepuisTexte, terreVide } from './terres.js';

export const PAS = 4;
export const CARREAU = 64;
export const TAILLE = PAS * CARREAU;
// bornes des décalages (m) : un pinceau ne peut pas creuser ni monter sans fin
export const DECALAGE_MIN = -300;
export const DECALAGE_MAX = 1000; // 600 jusqu'au 23/12/2026 : le Toit du fleuve monte plus haut

export const cleDe = (ti, tj) => `${ti},${tj}`;

export function creerCouche() {
  return { carreaux: new Map(), terres: new Map(), formes: [], eaux: [], version: 0 };
}

// ---------------------------------------------------------------------------
// Base64 de tableaux binaires (sans Buffer : même code dans le navigateur, le Worker et Node)
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INV = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) B64_INV[B64.charCodeAt(i)] = i;

export function versBase64(octets) {
  let out = '';
  let i = 0;
  for (; i + 2 < octets.length; i += 3) {
    const v = (octets[i] << 16) | (octets[i + 1] << 8) | octets[i + 2];
    out += B64[v >> 18] + B64[(v >> 12) & 63] + B64[(v >> 6) & 63] + B64[v & 63];
  }
  const reste = octets.length - i;
  if (reste === 1) {
    const v = octets[i] << 16;
    out += B64[v >> 18] + B64[(v >> 12) & 63] + '==';
  } else if (reste === 2) {
    const v = (octets[i] << 16) | (octets[i + 1] << 8);
    out += B64[v >> 18] + B64[(v >> 12) & 63] + B64[(v >> 6) & 63] + '=';
  }
  return out;
}

export function depuisBase64(texte) {
  const propre = texte.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((propre.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < propre.length; i += 4) {
    const a = B64_INV[propre.charCodeAt(i)];
    const b = B64_INV[propre.charCodeAt(i + 1)];
    const c = i + 2 < propre.length ? B64_INV[propre.charCodeAt(i + 2)] : 0;
    const d = i + 3 < propre.length ? B64_INV[propre.charCodeAt(i + 3)] : 0;
    if (a < 0 || b < 0 || c < 0 || d < 0) throw new Error('base64 invalide');
    const v = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = v >> 16;
    if (o < out.length) out[o++] = (v >> 8) & 255;
    if (o < out.length) out[o++] = v & 255;
  }
  return out;
}

const carreauEnTexte = (a) => versBase64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
// n : nombre de valeurs attendu (carreau entier par défaut ; moins pour un extrait de l'historique)
function carreauDepuisTexte(t, n = CARREAU * CARREAU) {
  const o = depuisBase64(t);
  if (o.length !== n * 4) throw new Error('carreau de taille invalide');
  return new Float32Array(o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength));
}

// ---------------------------------------------------------------------------
// Lecture et écriture du fichier
export function lireCouche(json) {
  const c = creerCouche();
  const carreaux = json?.relief?.carreaux || {};
  for (const [cle, texte] of Object.entries(carreaux)) {
    if (!/^-?\d+,-?\d+$/.test(cle)) throw new Error(`clé de carreau invalide : ${cle}`);
    const a = carreauDepuisTexte(texte);
    if (a.length !== CARREAU * CARREAU) throw new Error(`carreau ${cle} : ${a.length} valeurs au lieu de ${CARREAU * CARREAU}`);
    for (let k = 0; k < a.length; k++) if (!(a[k] >= DECALAGE_MIN && a[k] <= DECALAGE_MAX)) throw new Error(`carreau ${cle} : valeur hors bornes`);
    if (!vide(a)) c.carreaux.set(cle, a);
  }
  for (const [cle, texte] of Object.entries(json?.terres?.carreaux || {})) {
    if (!/^-?\d+,-?\d+$/.test(cle)) throw new Error(`clé de terre invalide : ${cle}`);
    const t = terreDepuisTexte(texte);
    if (!terreVide(t)) c.terres.set(cle, t);
  }
  c.formes = lireFormes(json?.formes);
  c.eaux = lireEaux(json?.eaux);
  return c;
}

export function versJSON(c) {
  const carreaux = {};
  for (const cle of [...c.carreaux.keys()].sort(trierCles)) carreaux[cle] = carreauEnTexte(c.carreaux.get(cle));
  const terres = {};
  for (const cle of [...c.terres.keys()].sort(trierCles)) terres[cle] = terreEnTexte(c.terres.get(cle));
  const json = { version: 1, empreinte: empreinte(c), relief: { carreaux }, terres: { carreaux: terres } };
  if (c.formes.length) json.formes = c.formes;
  if (c.eaux.length) json.eaux = c.eaux;
  return json;
}

// mise en forme du fichier : un carreau, une forme ou une eau par ligne (diffs lisibles)
export function formaterCouche(json) {
  const corps = (carreaux = {}) => {
    const lignes = Object.keys(carreaux).sort(trierCles).map((k) => `      ${JSON.stringify(k)}: ${JSON.stringify(carreaux[k])}`);
    return lignes.length ? `{\n${lignes.join(',\n')}\n    }` : '{}';
  };
  const liste = (nom) => (json[nom]?.length ? `,\n  "${nom}": [\n${json[nom].map((f) => `    ${JSON.stringify(f)}`).join(',\n')}\n  ]` : '');
  return `{\n  "version": 1,\n  "empreinte": ${JSON.stringify(json.empreinte || '')},\n  "relief": {\n    "carreaux": ${corps(json.relief?.carreaux)}\n  },\n  "terres": {\n    "carreaux": ${corps(json.terres?.carreaux)}\n  }${liste('formes')}${liste('eaux')}\n}\n`;
}

function trierCles(a, b) {
  const [ai, aj] = a.split(',').map(Number);
  const [bi, bj] = b.split(',').map(Number);
  return aj - bj || ai - bi;
}

const vide = (a) => {
  for (let k = 0; k < a.length; k++) if (a[k] !== 0) return false;
  return true;
};

// somme de contrôle (FNV-1a 32 bits) des carreaux, dans l'ordre des clés : clé des caches de plans
export function empreinte(c) {
  let h = 0x811c9dc5;
  const mel = (b) => {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  for (const cle of [...c.carreaux.keys()].sort(trierCles)) {
    for (let i = 0; i < cle.length; i++) mel(cle.charCodeAt(i) & 255);
    const a = c.carreaux.get(cle);
    const o = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < o.length; i++) mel(o[i]);
  }
  for (const cle of [...c.terres.keys()].sort(trierCles)) {
    for (let i = 0; i < cle.length; i++) mel(cle.charCodeAt(i) & 255);
    const t = c.terres.get(cle);
    for (const o of [new Uint8Array(t.d.buffer, t.d.byteOffset, t.d.byteLength), t.n]) for (let i = 0; i < o.length; i++) mel(o[i]);
  }
  for (const liste of [c.formes, c.eaux]) {
    if (!liste.length) continue;
    const t = JSON.stringify(liste);
    for (let i = 0; i < t.length; i++) mel(t.charCodeAt(i) & 255);
  }
  return h.toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------------------
// Lecture des décalages
// dernier carreau lu, gardé : les lectures se suivent (une clé de texte par nœud coûtait l'essentiel du temps)
let mC = null;
let mV = -1;
let mI = 0;
let mJ = 0;
let mA = null;
export function noeud(c, gi, gj) {
  const ti = Math.floor(gi / CARREAU);
  const tj = Math.floor(gj / CARREAU);
  if (c !== mC || c.version !== mV || ti !== mI || tj !== mJ) {
    mA = c.carreaux.get(cleDe(ti, tj)) || null;
    mC = c;
    mV = c.version;
    mI = ti;
    mJ = tj;
  }
  const a = mA;
  if (!a) return 0;
  return a[(gj - tj * CARREAU) * CARREAU + (gi - ti * CARREAU)];
}

// décalage (m) en un point absolu : bilinéaire entre les quatre nœuds voisins
export function valeur(c, x, z) {
  if (!c.carreaux.size) return 0;
  const fx = x / PAS;
  const fz = z / PAS;
  const gi = Math.floor(fx);
  const gj = Math.floor(fz);
  const u = fx - gi;
  const v = fz - gj;
  const a = noeud(c, gi, gj);
  const b = noeud(c, gi + 1, gj);
  const d = noeud(c, gi, gj + 1);
  const e = noeud(c, gi + 1, gj + 1);
  if (a === 0 && b === 0 && d === 0 && e === 0) return 0;
  return (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + e * u) * v;
}

// la couche a-t-elle des décalages, des formes ou de l'eau dans ce rectangle absolu ?
export function toucheBoite(c, x0, z0, x1, z1) {
  for (const b of [...c.formes.map(boiteForme), ...c.eaux.map(boiteEau)]) {
    if (b[0] <= x1 && b[2] >= x0 && b[1] <= z1 && b[3] >= z0) return true;
  }
  if (!c.carreaux.size) return false;
  for (const cle of c.carreaux.keys()) {
    const [ti, tj] = cle.split(',').map(Number);
    const ax = ti * TAILLE - PAS;
    const az = tj * TAILLE - PAS;
    if (ax <= x1 && ax + TAILLE + PAS >= x0 && az <= z1 && az + TAILLE + PAS >= z0) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// poids d'un pinceau à la distance d du centre : 1 jusqu'à `plein`, 0 au rayon r ; profil doux (cosinus), sans arête
export function poidsPinceau(d, r, plein) {
  if (d <= plein) return 1;
  return 0.5 - 0.5 * Math.cos(Math.PI * (1 - (d - plein) / (r - plein)));
}

// Pinceau : un coup (monter : sens 1, creuser : sens −1). force : décalage (m) au centre pour ce coup ;
// douceur (0 à 1) : part du rayon fondue vers le bord. avant (Map, facultatif) reçoit l'état d'origine de chaque
// carreau touché (historique). poids(x, z) (facultatif, 0 à 1) : protège des points (poses du mode Création).
// Renvoie la boîte absolue touchée et les carreaux changés, ou null.
export function coupDePinceau(c, { x, z, rayon, force, sens = 1, douceur = 0.6, avant = null, poids = null }) {
  const r = Math.max(PAS * 0.5, rayon);
  const plein = r * (1 - Math.max(0, Math.min(1, douceur)));
  const gi0 = Math.floor((x - r) / PAS);
  const gi1 = Math.ceil((x + r) / PAS);
  const gj0 = Math.floor((z - r) / PAS);
  const gj1 = Math.ceil((z + r) / PAS);
  const cles = new Set();
  for (let gj = gj0; gj <= gj1; gj++) {
    for (let gi = gi0; gi <= gi1; gi++) {
      const d = Math.hypot(gi * PAS - x, gj * PAS - z);
      if (d >= r) continue;
      const w = poidsPinceau(d, r, plein);
      const delta = sens * force * w * (poids ? poids(gi * PAS, gj * PAS) : 1);
      if (delta === 0) continue;
      const ti = Math.floor(gi / CARREAU);
      const tj = Math.floor(gj / CARREAU);
      const cle = cleDe(ti, tj);
      let a = c.carreaux.get(cle);
      const k = (gj - tj * CARREAU) * CARREAU + (gi - ti * CARREAU);
      const ancien = a ? a[k] : 0;
      const v = Math.max(DECALAGE_MIN, Math.min(DECALAGE_MAX, ancien + delta));
      if (v === ancien) continue;
      if (avant && !avant.has(cle)) avant.set(cle, a ? a.slice() : null);
      if (!a) c.carreaux.set(cle, (a = new Float32Array(CARREAU * CARREAU)));
      a[k] = v;
      cles.add(cle);
    }
  }
  if (!cles.size) return null;
  c.version++;
  return { boite: [gi0 * PAS, gj0 * PAS, gi1 * PAS, gj1 * PAS], cles };
}

// remplace des carreaux (annuler, refaire, message du fil principal au Worker) : [[clé, Float32Array | null]] ;
// null ou tout à zéro : retiré. Renvoie la boîte absolue couverte (null si la liste est vide).
export function poserCarreaux(c, liste) {
  let boite = null;
  for (const [cle, a] of liste) {
    if (!a || vide(a)) c.carreaux.delete(cle);
    else c.carreaux.set(cle, a.slice());
    const [ti, tj] = cle.split(',').map(Number);
    boite = unirBoites(boite, [ti * TAILLE, tj * TAILLE, ti * TAILLE + TAILLE - PAS, tj * TAILLE + TAILLE - PAS]);
  }
  c.version++;
  return boite;
}

// copie des carreaux nommés (null : carreau absent), pour un message ou l'historique
export function copierCarreaux(c, cles) {
  return [...cles].map((cle) => [cle, c.carreaux.get(cle)?.slice() || null]);
}

// boîte absolue réellement différente entre deux états d'un carreau (null : aucune différence)
export function boiteDiff(cle, a, b) {
  const [ti, tj] = cle.split(',').map(Number);
  let i0 = Infinity;
  let j0 = Infinity;
  let i1 = -Infinity;
  let j1 = -Infinity;
  for (let k = 0; k < CARREAU * CARREAU; k++) {
    if ((a ? a[k] : 0) === (b ? b[k] : 0)) continue;
    const i = k % CARREAU;
    const j = (k - i) / CARREAU;
    i0 = Math.min(i0, i);
    i1 = Math.max(i1, i);
    j0 = Math.min(j0, j);
    j1 = Math.max(j1, j);
  }
  if (i0 === Infinity) return null;
  return [(ti * CARREAU + i0) * PAS, (tj * CARREAU + j0) * PAS, (ti * CARREAU + i1) * PAS, (tj * CARREAU + j1) * PAS];
}

export function unirBoites(a, b) {
  if (!a) return b;
  if (!b) return a;
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
}

// ---------------------------------------------------------------------------
// Historique : différence d'un carreau entre deux états, réduite au rectangle changé (données seulement :
// { cle, r: [i0, j0, l, h], avant, apres }, Float32 en base64) ; null si rien ne diffère
export function extraireDiff(cle, avant, apres) {
  const b = boiteDiff(cle, avant, apres);
  if (!b) return null;
  const [ti, tj] = cle.split(',').map(Number);
  const i0 = Math.round(b[0] / PAS) - ti * CARREAU;
  const j0 = Math.round(b[1] / PAS) - tj * CARREAU;
  const l = Math.round((b[2] - b[0]) / PAS) + 1;
  const h = Math.round((b[3] - b[1]) / PAS) + 1;
  const tailler = (a) => {
    const out = new Float32Array(l * h);
    if (a) for (let j = 0; j < h; j++) for (let i = 0; i < l; i++) out[j * l + i] = a[(j0 + j) * CARREAU + i0 + i];
    return carreauEnTexte(out);
  };
  return { cle, r: [i0, j0, l, h], avant: tailler(avant), apres: tailler(apres) };
}

// pose un des deux états d'une différence ('avant' ou 'apres') ; renvoie la boîte absolue changée
export function appliquerDiff(c, d, etat) {
  const [i0, j0, l, h] = d.r;
  const v = carreauDepuisTexte(d[etat], l * h);
  const a = c.carreaux.get(d.cle)?.slice() || new Float32Array(CARREAU * CARREAU);
  for (let j = 0; j < h; j++) for (let i = 0; i < l; i++) a[(j0 + j) * CARREAU + i0 + i] = v[j * l + i];
  poserCarreaux(c, [[d.cle, a]]);
  const [ti, tj] = d.cle.split(',').map(Number);
  const x = (ti * CARREAU + i0) * PAS;
  const z = (tj * CARREAU + j0) * PAS;
  return [x, z, x + (l - 1) * PAS, z + (h - 1) * PAS];
}

// pose (f), remplace ou retire (null) la forme (ou l'eau, poserEau) `id` ; index : place dans la liste (retour d'une forme retirée).
// Renvoie la boîte absolue changée, null si rien ne change.
export const poserForme = (c, id, f, index) => poserDans(c, 'formes', boiteForme, id, f, index);
export const poserEau = (c, id, e, index) => poserDans(c, 'eaux', boiteEau, id, e, index);
function poserDans(c, nom, boiteDe, id, f, index = c[nom].length) {
  const k = c[nom].findIndex((q) => q.id === id);
  if (k < 0 && !f) return null;
  let boite = k < 0 ? null : boiteDe(c[nom][k]);
  const liste = c[nom].slice();
  if (k >= 0) liste.splice(k, 1, ...(f ? [f] : []));
  else liste.splice(index, 0, f);
  if (f) boite = unirBoites(boite, boiteDe(f));
  c[nom] = liste;
  c.version++;
  return boite;
}

// clés des carreaux qu'une boîte absolue peut toucher (interpolation comprise)
export function clesDansBoite([x0, z0, x1, z1]) {
  const out = [];
  for (let tj = Math.floor((z0 - PAS) / TAILLE); tj <= Math.floor((z1 + PAS) / TAILLE); tj++) {
    for (let ti = Math.floor((x0 - PAS) / TAILLE); ti <= Math.floor((x1 + PAS) / TAILLE); ti++) out.push(cleDe(ti, tj));
  }
  return out;
}

// Aides de dessin des PNJ (src/models/pnj/) : repères du corps (positions de dessin du gabarit du héros,
// models/personnage/gabarit.js), profils tournés du buste et du bassin, tubes et boules au nombre de
// segments de la version (détaillée ou allégée), identifiants de contour et « plan » de la tenue.
// Les pièces se dessinent dans les positions de dessin du héros (comme corps/index.js du personnage) ;
// Parts.build (personnage/commun.js) les porte au squelette, puis entities/pnj/ossature.js aux proportions
// de l'âge et de la corpulence.
import * as THREE from 'three';
import { G } from '../../render/builder.js';
import { limb } from '../kit/formes.js';
import { GABARIT, B, mixHex, tint } from '../personnage/commun.js';
import { FACE } from '../../entities/character/face.js';

export { G, B, tint, mixHex, limb };
// positions de dessin des os, centre du crâne, rayon et aplatissements du crâne
export const R = GABARIT.dessin.REST;
export const HC = GABARIT.dessin.HC;
export const F = { R: FACE.R, SX: FACE.SX, SY: FACE.SY };
// sommet du crâne (dessin)
export const SOMMET = HC + F.R * F.SY;
export const CREME = '#f6ead2';
export const LAITON = '#f2c14e';

// Profils tournés [y, rayon] du buste (os TORSO) et du bassin (HIPS), aplatis en profondeur (ZT, ZH) :
// ceux du héros (corps/index.js), un peu moins de points
export const TORSE = [[0.7, 0.0], [0.72, 0.15], [0.78, 0.163], [0.88, 0.165], [0.96, 0.158], [1.02, 0.135], [1.065, 0.095], [1.1, 0.0]];
export const ZT = 0.84;
export const HANCHES = [[0.575, 0.0], [0.6, 0.15], [0.64, 0.172], [0.7, 0.168], [0.76, 0.15], [0.78, 0.0]];
export const ZH = 0.74;
export const TAILLE = 0.79; // ceinture

export function rayon(prof, y) {
  for (let i = 1; i < prof.length; i++) {
    if (y <= prof[i][0]) {
      const [y0, r0] = prof[i - 1];
      const [y1, r1] = prof[i];
      return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
    }
  }
  return 0;
}

// segments selon la version : ctx.lod 0 (détaillée) ou 1 (allégée)
export const seg = (ctx, fin, leger) => (ctx.lod ? leger : fin);

// Tranche [y0, y1] d'un profil tourné (profil montant : faces vers l'extérieur) : points du profil entre
// les deux, rayons interpolés aux bords ; allégée : un point intermédiaire sur deux
export function bande(b, prof, y0, y1, color, zs, ctx) {
  const pts = [[rayon(prof, y0), y0]];
  prof.filter(([y]) => y > y0 + 1e-4 && y < y1 - 1e-4).forEach(([y, r], i) => { if (!ctx.lod || i % 2 === 0) pts.push([r, y]); });
  pts.push([rayon(prof, y1), y1]);
  b.add(G.lathe(pts, seg(ctx, 10, 6)), color, { s: [1, 1, zs] });
}

// point et normale de la surface du buste à la hauteur y et à l'écart x du milieu (devant, ou dos)
export function surTorse(y, x = 0, e = 0, dos = false) {
  const r = rayon(TORSE, y);
  const phi = Math.asin(Math.max(-1, Math.min(1, x / Math.max(r, 1e-4))));
  const s = Math.sin(phi);
  const c = Math.cos(phi) * (dos ? -1 : 1);
  const n = new THREE.Vector3(ZT * s, 0, c).normalize();
  const p = new THREE.Vector3(r * s, y, r * ZT * c).addScaledVector(n, e);
  return { p, n };
}
// rotation (Euler) qui tourne +z vers la normale n
const AXE_Z = new THREE.Vector3(0, 0, 1);
export function vers(n) {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(AXE_Z, n.clone().normalize()));
  return [e.x, e.y, e.z];
}

// tube lisse (kit/formes.js, limb) au nombre de côtés de la version
export function tube(b, color, pts, radii, ctx, end = 'open', anneaux = 2, cotes = 8) {
  // au loin, pas de bout arrondi (épaules dans le buste, pointes trop petites pour se voir)
  limb(b, color, pts, radii, { sides: seg(ctx, cotes, 5), rings: seg(ctx, anneaux, 1), end: ctx.lod ? 'open' : end });
}
// ellipsoïde au nombre de segments de la version (10 × 5 par défaut : 80 triangles ; 6 × 3 au loin : 24)
export function boule(b, color, p, s, ctx, r = [0, 0, 0], fin = [10, 5]) {
  b.add(new THREE.SphereGeometry(1, seg(ctx, fin[0], 6), seg(ctx, fin[1], 3)), color, { p, s, r });
}
// Anneau (col, revers, ceinture, ruban de chapeau) : bourrelet tourné, dans le plan x-y comme un tore
// (axe z, puis rot) ; seule la face extérieure existe (l'intérieur est toujours caché par le membre, le cou
// ou la tête) : 40 triangles au lieu de 140 pour un tore
const _ring = new Map();
export function anneau(b, color, p, r, ep, ctx, rot = [Math.PI / 2, 0, 0], s = [1, 1, 1]) {
  const n = seg(ctx, 10, 6);
  const cle = `${r}|${ep}|${n}`;
  if (!_ring.has(cle)) {
    const g = new THREE.LatheGeometry([new THREE.Vector2(r, -ep), new THREE.Vector2(r + ep, 0), new THREE.Vector2(r, ep)], n);
    g.rotateX(Math.PI / 2);
    _ring.set(cle, g);
  }
  b.add(_ring.get(cle), color, { p, r: rot, s });
}
// tore (anneaux vus de face : verres des lunettes, attaches)
export function tore(b, color, p, r, ep, ctx, rot = [0, 0, 0]) {
  b.add(new THREE.TorusGeometry(r, ep, seg(ctx, 4, 3), seg(ctx, 10, 6)), color, { p, r: rot });
}
// boîte arrondie (DA : rayon ≥ 0,02 m, ou la moitié de la plus petite cote)
export function pave(b, color, p, [w, h, d], ctx, r = [0, 0, 0], rad = 0.02) {
  b.add(G.box(w, h, d, Math.min(rad, Math.min(w, h, d) * 0.49), 1), color, { p, r });
}

// Identifiants de contour d'un PNJ (DA § 5) : cinq valeurs distinctes de 1 à 250 (/255) tirées de la graine
// (comme nextId ; jamais celles du joueur, 251 à 255) : corps (vêtement du buste), membres (peau), tête
// (crâne et visage, soudés), cheveux, garnitures (cols, revers, semelles, rubans)
export function idsPnj(graine) {
  const v = (k) => ((((graine >>> 0) % 250) + k * 53) % 250 + 1) / 255;
  return { body: v(0), limb: v(1), head: v(2), hair: v(3), trim: v(4) };
}

// Plan de la tenue : couleurs des volumes du corps, que le haut, le bas ou la robe fixent avant le dessin
// (corps/index.js) ; leurs garnitures se dessinent après (extras).
//   torse : tranches [y0, y1, couleur] du buste ; hanches : couleur du bassin
//   bras : { haut, avant (avant-bras), revers (au poignet), coude (manche roulée au coude) }
//   jambes : { cuisse, tibia, revers (à la cheville), genou (bas roulé au genou) }
//   jupe : { y0, y1, r0, r1, couleur, zs, plis } (os SKIRT) ; col : couleur du col rond, ou null
export function planDeBase(peau) {
  return {
    torse: [[TORSE[0][0], TORSE[TORSE.length - 1][0], peau]],
    hanches: peau,
    bras: { haut: peau, avant: peau, revers: null, coude: null },
    jambes: { cuisse: peau, tibia: peau, revers: null, genou: null },
    jupe: null,
    col: null,
  };
}
// rayures horizontales de y0 à y1 (marinière, bonnet) : n bandes alternées
export function rayures(y0, y1, c1, c2, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push([y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n, i % 2 ? c2 : c1]);
  return out;
}

// Budgets des PNJ (E0 du chantier PNJ, validés par l'utilisateur le 29/11/2026) : un PNJ
// complet, toutes couches portées, ≈ 3 000 triangles en détaillé (vu à moins de 20 m) et ≈ 900 en allégé ;
// l'imposteur de la foule (E5) visera 150. Mesures et seuils des tirages : tests/pnj.test.js.
// (Ici et non dans fiche.js : les dossiers des pièces les lisent au chargement, et fiche.js importe Pnj,
// qui importe ces dossiers.)
export const BUDGET_PNJ = { triangles: 3000, lod: 900 };
export const BUDGET_IMPOSTEUR = 150;
// Variantes communes des fiches (les fiches y ajoutent celles des options de leur pièce)
export const VARIANTES = [
  { label: 'Détaillée', params: { lod: 0 } },
  { label: 'Allégée (au loin)', params: { lod: 1 } },
  { label: 'Sur un enfant', params: { age: 'enfant' } },
  { label: 'Sur un aîné', params: { age: 'aine' } },
];

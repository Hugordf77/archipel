// Couleurs et matières communes aux maisons (22/12/2026) : palette accordée au catalogue de matières cuites dans Blender
// (render/catalogueMatieres.gen.js) et constructeur qui donne à chaque pièce la matière de sa couleur.
import * as THREE from 'three';
import { Builder } from '../../../render/builder.js';
import { locDe } from './pieces.js';

export const C = Object.freeze({
  ENDUIT: '#e8dac4', MORTIER: '#a3967f',
  POUTRE: '#7a6249', POUTRE_F: '#6c5540', RIVE: '#5c4836', VOLIGE: '#453b31', PLANCHER: '#857058',
  PORTE: '#7b5a3d', PORTE_F: '#5a4431', TONNEAU: '#80664a', CAISSE: '#8a7256', BUCHE: '#8b7357', MANCHE: '#937551', ENSEIGNE: '#3e7077',
  FER: '#5d5a58', PLOMB: '#77736f', ZINC: '#76736e',
  LUEUR: '#ffd27e', // verre éclairé
  POT: '#b87a5c', PAILLE: '#c9a75c', MIEL: '#dd9f3a',
});
export const ARDOISES = ['#4d6a8c', '#587595', '#456081', '#617d98', '#526c8a'];
export const FAITIERE = '#48627f';
export const PIERRES = ['#918775', '#9c917c', '#857d70', '#a3957b', '#8b8579', '#7d7568', '#a99a80'];
export const PIERRES_S = ['#7d7567', '#857c6c', '#746e62', '#8a8272']; // soubassement
export const CHAINE = ['#b6aa92', '#c1b59b', '#aba08a']; // pierre de taille
export const FEUILLES = ['#4f6e33', '#5f7f3d'];
export const FLEURS = ['#c9667e', '#d9a53f', '#e6dfcc', '#8f6fb3', '#c24d3c'];
export const T0 = { tint: 0 };

const MOUSSE = new THREE.Color('#5e6c38');
export const LICHEN = new THREE.Color('#8b9468');

const FAMILLES = {
  enduitP: [C.ENDUIT], mortierP: [C.MORTIER],
  cheneP: [C.POUTRE, C.POUTRE_F, C.RIVE, C.VOLIGE, C.PLANCHER, C.PORTE, C.PORTE_F, C.TONNEAU, C.CAISSE, C.BUCHE, C.MANCHE, C.ENSEIGNE],
  rocheP: [...PIERRES, ...PIERRES_S], tailleP: CHAINE, ardoiseP: [...ARDOISES, FAITIERE], ferP: [C.FER, C.PLOMB, C.ZINC],
};
const MAT_DE = new Map(Object.entries(FAMILLES).flatMap(([m, cs]) => cs.map((c) => [c, m])));
export const matDe = (color) => MAT_DE.get(typeof color === 'string' ? color : color?.base) || null;

// nuance d'une couleur (une pierre, une ardoise, une planche varie dans sa famille)
const _hsl = {};
const borne = (v) => Math.min(1, Math.max(0, v));
export function nuance(hex, rnd, dh = 0.012, ds = 0.05, dl = 0.045) {
  new THREE.Color(hex).getHSL(_hsl);
  const c = new THREE.Color().setHSL(_hsl.h + (rnd() - 0.5) * 2 * dh, borne(_hsl.s + (rnd() - 0.5) * 2 * ds), borne(_hsl.l + (rnd() - 0.5) * 2 * dl));
  c.base = typeof hex === 'string' ? hex : hex.base;
  return c;
}
// mousse (matière) et salissure (couleur) au pied d'un mur, sur h mètres, jusqu'à la part k
export const mousseP = (h = 0.6, k = 0.7) => (x, y) => (y < h ? k * (1 - Math.max(0, y) / h) ** 1.3 : 0);
export const pied = (h = 0.6, k = 0.5, vers = MOUSSE) => (c, x, y) => { if (y < h) c.lerp(vers, k * (1 - Math.max(0, y) / h) ** 1.5); };

export class BuilderM extends Builder {
  add(geo, color, opts = {}) {
    const mat = 'mat' in opts ? null : matDe(color);
    if (!mat) return super.add(geo, color, opts);
    const pierreuse = mat === 'rocheP' || mat === 'tailleP' || mat === 'mortierP';
    super.add(geo, color, { ...opts, mat, ...(pierreuse && !('mousse' in opts) ? { mousse: mousseP(0.4, 0.55) } : {}) });
    const g = this.parts[this.parts.length - 1];
    let L = geo.attributes.aLoc?.array;
    if (!L) {
      // enduit, mortier : la place dans le modèle, d'un seul tenant ; le reste : la place dans la pièce
      const continu = mat === 'enduitP' || mat === 'mortierP';
      const src = continu ? g : geo.index ? geo.toNonIndexed() : geo;
      L = locDe(src.attributes.position.array, { bois: mat === 'cheneP', continu });
    }
    g.setAttribute('aLoc', new THREE.BufferAttribute(L, 4));
    return this;
  }

  build() {
    // une pièce sans matière (lierre, fleurs) : place nulle, sans occlusion
    if (this.parts.some((q) => q.attributes.aLoc)) for (const q of this.parts) {
      if (q.attributes.aLoc) continue;
      q.setAttribute('aLoc', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 4).map((_, i) => (i % 4 === 3 ? 1 : 0)), 4));
    }
    return super.build();
  }
}

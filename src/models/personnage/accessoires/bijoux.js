// Bijoux du joueur (22/12/2026) : anneaux d'oreille (PER-029, une ou deux oreilles) et bracelet tressé (PER-030, poignet
// gauche). Métal poli pour l'or, l'argent et l'or rose, émail ou cuir pour les autres couleurs. Mètres affichés.
import * as THREE from 'three';
import { B, ID, MAT, GABARIT, tint } from '../commun.js';
import { habille } from './casquette.js';

// le métal reflète le bleu du ciel, qui verdit l'or : teintes un peu réchauffées pour le rendu
const OR = '#f2a03c';
const ARGENT = '#dfd8d2';
const CHAUD = { '#e3b341': OR, '#cdd3da': ARGENT, '#dd9a80': '#f08c6e' };
const teinte = (couleur, metal) => (metal ? CHAUD[couleur] ?? couleur : couleur);

// anneau : rayon, épaisseur du fil (plus fort en bas) ; lobe : le point percé, à droite
export const ANNEAU = { R: 0.0175, fil: [0.0019, 0.0032], lobe: [0.1625, 1.136, -0.018], lacet: 0.6 };

// Anneau pendu par le haut, percé à l'origine : il descend vers −y
export function anneauGeometry(couleur, metal) {
  const { R, fil } = ANNEAU;
  const g = new THREE.TorusGeometry(R, 1, 10, 40);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    // le tore est refait à son épaisseur : centre du fil, puis la normale
    const a = Math.floor(i % 41) / 40 * Math.PI * 2;
    const e = fil[0] + (fil[1] - fil[0]) * (0.5 - 0.5 * Math.sin(a));
    p.setXYZ(i, R * Math.cos(a) + n.getX(i) * e, R * Math.sin(a) + n.getY(i) * e - R + 0.002, n.getZ(i) * e);
  }
  const c = new THREE.Color(teinte(couleur, metal));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return habille(g, ID.trim, metal ? MAT.laiton : MAT.fil);
}

// où passe le bracelet selon la manche : [y, demi-largeur, demi-profondeur, centre en z] ; bras nu : au creux du poignet ;
// pull : juste sous le revers ; gilet : par-dessus la manche
const TOUR = { tshirt: [0.673, 0.0375, 0.041, 0.0045], robe: [0.673, 0.0395, 0.0395, 0.002], pull: [0.641, 0.0425, 0.0495, 0.0075], gilet: [0.695, 0.0505, 0.0505, 0.001] };

export function bracelet(P, couleur, metal, haut) {
  const K = GABARIT.corps;
  const [y0, rx, rz, cz] = TOUR[haut] ?? TOUR.tshirt;
  const cx = GABARIT.REST[B.FORE_L][0];
  // tenu d'une pièce, entre l'avant-bras et la main
  const poids = { nom: 'bracelet', f: () => [[B.HAND_L, 0.55], [B.FORE_L, 0.45]] };
  const autour = (a, e, dy) => new THREE.Vector3((cx + (rx + e) * Math.sin(a)) / K, (y0 + dy) / K, (cz + (rz + e) * Math.cos(a)) / K);
  const brins = P.on(B.FORE_L, ID.trim, metal ? MAT.laiton : MAT.cuir, poids);
  class Brin extends THREE.Curve {
    constructor(k) {
      super();
      this.k = (k * Math.PI * 2) / 3;
    }

    getPoint(t, v = new THREE.Vector3()) {
      const a = t * Math.PI * 2;
      const f = 9 * a + this.k;
      return v.copy(autour(a, 0.0026 + 0.0017 * Math.sin(2 * f), 0.0046 * Math.sin(f)));
    }
  }
  for (let k = 0; k < 3; k++) brins.add(new THREE.TubeGeometry(new Brin(k), 84, 0.0027 / K, 6, true), tint(teinte(couleur, metal), [1, 0.82, 1.12][k]));
  // perle de métal et ses deux viroles, sur le dessus du poignet
  const perle = P.on(B.FORE_L, ID.head, MAT.laiton, poids);
  const or = metal && teinte(couleur, metal) !== ARGENT ? ARGENT : OR;
  const A = -1.15; // vers l'extérieur, un peu devant
  perle.add(new THREE.SphereGeometry(0.0068 / K, 14, 10).translate(...autour(A, 0.0045, 0).toArray()), or);
  for (const d of [-0.2, 0.2]) {
    const c = autour(A + d, 0.0028, 0);
    const t = autour(A + d + 0.05, 0.0028, 0).sub(autour(A + d - 0.05, 0.0028, 0)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), t);
    perle.add(new THREE.TorusGeometry(0.0054 / K, 0.0016 / K, 6, 14).applyQuaternion(q).translate(...c.toArray()), or);
  }
}

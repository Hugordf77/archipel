// L'AIR DU BOIS DE SAPINS (23/12/2026) : carte du sol sous le couvert (hauteur, couvert), lue par les faisceaux
// (render/shaders/lumiere.js) pour coucher la brume sur la pente et y montrer les rayons entre les branches, et par les
// aiguilles qui tombent. Tout le bois : l'ombrage vient des sapins (places.js), et de la grille du sous-bois (couvert.js) là
// où elle existe ; la hauteur est relevée au fur et à mesure que le relief arrive.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { groundAt, solCharge } from '../navigation.js';
import { couvert } from './couvert.js';
import { PLACES } from './places.js';

const MARGE = 16; // m autour des derniers sapins
const PAS = 3.2; // m
const xs = PLACES.map((p) => p[0]);
const zs = PLACES.map((p) => p[1]);
const X0 = Math.min(...xs) - MARGE;
const Z0 = Math.min(...zs) - MARGE;
const NX = Math.ceil((Math.max(...xs) + MARGE - X0) / PAS);
const NZ = Math.ceil((Math.max(...zs) + MARGE - Z0) / PAS);
const X1 = X0 + NX * PAS;
const Z1 = Z0 + NZ * PAS;
const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ombrage du bois en un point (0 à 1) : chaque sapin l'étend à sa taille
export function ombrage(x, z) {
  let s = 0;
  for (const [ax, az, , sc] of PLACES) {
    const r = 5 + 9 * sc;
    if (Math.abs(ax - x) < r && Math.abs(az - z) < r) s += lisse(r, 0.3 * r, Math.hypot(ax - x, az - z));
    if (s >= 1) return 1;
  }
  return Math.max(s, couvert(x, z));
}

const data = new Uint16Array(NX * NZ * 2);
const carte = new THREE.DataTexture(data, NX, NZ, THREE.RGFormat, THREE.HalfFloatType);
carte.minFilter = carte.magFilter = THREE.LinearFilter;
carte.needsUpdate = true;

export const AIR_U = {
  uBoisSol: { value: carte },
  uBoisBoite: { value: new THREE.Vector4(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0)) },
  uBoisAir: { value: new THREE.Vector3(0, 0, 0) }, // brume, renfort des rayons, aiguilles ; 0 tant que le relief manque
};
Object.assign(U, AIR_U);

// brume selon l'heure : couchée le matin, un reste le soir et la nuit, presque rien à midi
export function brumeBois(h) {
  const matin = lisse(4, 6, h) * (1 - lisse(9.5, 11.5, h));
  const soir = lisse(15.5, 18, h);
  return Math.max(matin, 0.6 * soir, h < 6 ? 0.6 : 0, 0.22);
}

export class AirBois {
  constructor() {
    this.hauteurs = new Float32Array(NX * NZ).fill(NaN);
    this.reste = NX * NZ; // points sans hauteur : ni brume ni rayons là-bas
    this.tour = 0;
  }

  get pret() { return this.reste < NX * NZ; }

  // relief remodelé (atelier) : ces points sont relevés de nouveau
  reposer([x0, z0, x1, z1]) {
    for (let k = 0; k < this.hauteurs.length; k++) {
      const x = X0 + ((k % NX) + 0.5) * PAS;
      const z = Z0 + (Math.floor(k / NX) + 0.5) * PAS;
      if (Number.isNaN(this.hauteurs[k]) || x < x0 - PAS || x > x1 + PAS || z < z0 - PAS || z > z1 + PAS) continue;
      this.hauteurs[k] = NaN;
      this.reste++;
    }
  }

  // `n` points au plus par appel, dans l'ordre ; rend le nombre de hauteurs trouvées
  relever(sol = (x, z) => (solCharge(x, z) ? groundAt(x, z).y : NaN), n = 160) {
    let trouves = 0;
    for (let i = 0; i < n && this.reste; i++) {
      const k = this.tour++ % this.hauteurs.length;
      if (!Number.isNaN(this.hauteurs[k])) continue;
      const x = X0 + ((k % NX) + 0.5) * PAS;
      const z = Z0 + (Math.floor(k / NX) + 0.5) * PAS;
      const y = sol(x, z);
      if (!Number.isFinite(y)) continue;
      this.hauteurs[k] = y;
      data[k * 2] = THREE.DataUtils.toHalfFloat(y);
      data[k * 2 + 1] = THREE.DataUtils.toHalfFloat(ombrage(x, z));
      this.reste--;
      trouves++;
    }
    if (trouves) carte.needsUpdate = true;
    return trouves;
  }

  update(p, heure, pluie = 0) {
    const pres = Math.hypot(Math.max(X0 - p.x, 0, p.x - X1), Math.max(Z0 - p.z, 0, p.z - Z1)) < 150;
    if (this.reste && pres) this.relever();
    const oui = this.pret && pres ? 1 : 0;
    U.uBoisAir.value.set(oui * brumeBois(heure) * (1 + 0.4 * pluie), oui, oui * (1 - pluie));
  }
}

// part de bois autour de l'oreille (0 à 1), sans à-coup d'un pas à l'autre
export function boisAutour(x, z) {
  if (x < X0 || z < Z0 || x > X1 || z > Z1) return 0;
  let s = ombrage(x, z) * 2;
  for (let k = 0; k < 6; k++) s += ombrage(x + 7 * Math.cos(k * 1.047), z + 7 * Math.sin(k * 1.047));
  return Math.min(1, s / 6);
}

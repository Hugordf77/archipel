// Panneaux d'échantillons du catalogue de matières : six panneaux faits des vraies pièces du manoir (moellons, ardoises,
// bois), avec les matières du manoir (apres = false) ou celles du catalogue (true). Montrés par matieres.html, avec le
// rendu et le soleil du jeu.
import * as THREE from 'three';
import { Builder } from '../../src/render/builder.js';
import { toonMaterial } from '../../src/render/shaders/materials.js';
import { MAT } from '../../src/models/kit/materials.js';
import { CATALOGUE } from '../../src/render/catalogueMatieres.gen.js';
import { pierre, ardoiseFendue, boisPlein, boisPlaque, boisBoite, locDe, reprendreHasard } from '../../src/models/kit/maison/pieces.js';
import { mulberry32 } from '../../src/core/random.js';

const moy = Object.fromEntries(CATALOGUE.map((m) => [m.nom, m.moyenne]));
const AVANT = {
  roche: ['#857c6c', '#8e8573', '#7d776b', '#948a77', '#a99c86'], taille: ['#cbc0a8', '#c1b49b'], mortier: ['#9f9584'], enduit: ['#f1e4c8'],
  chene: ['#8a5a35', '#74492b', '#9a6845'], ardoise: ['#3f6aa3', '#4a76ae', '#5a86bf', '#4470a9'], fer: ['#5f554e'],
};
// après : la couleur moyenne cuite, chaque pièce s'en écarte un peu
const APRES = {
  roche: ['#918775', '#9c917c', '#857d70', '#a3957b', '#8b8579', '#7d7568'], taille: [moy.taille, '#bdb098'], mortier: ['#a3967f'], enduit: ['#d8cab0'],
  chene: [moy.chene, '#726759', '#857b6f', '#6c6053'], ardoise: ['#566a80', '#62758a', '#4c5f75', '#6b7a88', '#5a6678'], fer: ['#6a6764', '#62605e'],
};
const CODES = { roche: 'rocheP', taille: 'tailleP', enduit: 'enduitP', chene: 'cheneP', ardoise: 'ardoiseP', fer: 'ferP' };

function atelier(apres) {
  const b = new Builder(3);
  const rnd = mulberry32(77);
  const cols = apres ? APRES : AVANT;
  const pose = (geo, mat, opts = {}, continu = false) => {
    const l = cols[mat];
    const c = new THREE.Color(l[Math.floor(rnd() * l.length)]);
    c.offsetHSL((rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.05);
    const code = mat === 'mortier' ? (apres ? 'mortierP' : 'enduitP') : CODES[mat];
    b.add(geo, c, { tint: 0, mat: code, ...opts });
    const g = b.parts[b.parts.length - 1];
    const src = geo.attributes.aLoc?.array;
    const L = src || locDe((continu ? g : geo.index ? geo.toNonIndexed() : geo).attributes.position.array, { bois: mat === 'chene', continu });
    g.setAttribute('aLoc', new THREE.BufferAttribute(L, 4));
  };
  const mur = (w, h, x, y, z, mat) => pose(new THREE.PlaneGeometry(w, h, 8, 8), mat, { p: [x, y, z] }, true);
  return { b, rnd, pose, mur };
}

// les six panneaux, chacun sur 1,8 × 2,2 m, posés tous les 2,3 m
export const NOMS = ['Pierre et mortier', 'Enduit à la chaux', 'Chêne vieilli', 'Ardoise', 'Fer forgé', 'Verre au plomb'];
export const placeX = (i) => (i - 2.5) * 2.3;
export function banc(apres) {
  reprendreHasard();
  const { b, rnd, pose, mur } = atelier(apres);
  const X = placeX;
  // 0 : moellons et chaîne d'angle en pierre de taille, mortier dans les joints
  let x0 = X(0);
  mur(1.8, 2.2, x0, 1.1, 0.045, 'mortier');
  for (let y = 0, r = 0; y < 2.15; r++) {
    const h = Math.min(0.2 + rnd() * 0.13, 2.2 - y);
    const l = r % 2 ? 0.52 : 0.36;
    pose(pierre(l - 0.014, h - 0.014, 0.13, rnd, true), 'taille', { p: [x0 - 0.9 + l / 2, y + h / 2, 0] });
    for (let x = -0.9 + l; x < 0.88;) {
      let w = 0.24 + rnd() * 0.3;
      if (0.9 - x - w < 0.18) w = 0.9 - x;
      pose(pierre(w - 0.02, h - 0.02, 0.1 + rnd() * 0.035, rnd), 'roche', { p: [x0 + x + w / 2, y + h / 2, 0], r: [0, 0, (rnd() - 0.5) * 0.05] });
      x += w;
    }
    y += h;
  }
  // 1 : enduit entre des poutres
  x0 = X(1);
  mur(1.8, 2.2, x0, 1.1, 0.03, 'enduit');
  for (const x of [-0.82, 0.82]) pose(boisPlein(0.2, 2.2, 0.16, rnd), 'chene', { p: [x0 + x, 1.1, 0.03] });
  for (const y of [0.1, 2.1]) pose(boisBoite(1.8, 0.2, 0.19, rnd), 'chene', { p: [x0, y, 0.04] });
  pose(boisPlein(0.15, 1.95, 0.13, rnd), 'chene', { p: [x0 + 0.42, 1.08, 0.03], r: [0, 0, 0.42] });
  // 2 : chêne : planches larges, traverse et poteau
  x0 = X(2);
  for (let x = -0.9, i = 0; x < 0.85; i++) {
    const w = Math.min(0.2 + rnd() * 0.09, 0.9 - x);
    pose(boisPlaque(w - 0.008, 2.2, 0.06, rnd), 'chene', { p: [x0 + x + w / 2, 1.1, 0] });
    x += w;
  }
  for (const y of [0.45, 1.75]) pose(boisBoite(1.7, 0.17, 0.12, rnd), 'chene', { p: [x0, y, 0.08] });
  // 3 : pan d'ardoises, pente de 52°
  x0 = X(3);
  const a = (52 * Math.PI) / 180;
  const pan = new THREE.Matrix4().makeRotationX(a).setPosition(x0, 2.2, -0.75);
  const eu = new THREE.Euler();
  for (let k = 0; k < 13; k++) for (let i = -1; i < 8; i++) {
    const l = 0.235;
    const x = -0.9 + (i + (k % 2 ? 0.5 : 0) + 0.5) * l;
    if (Math.abs(x) > 0.86) continue;
    const m = pan.clone().multiply(new THREE.Matrix4().makeTranslation(x + (rnd() - 0.5) * 0.01, 0.012, k * 0.2 + (rnd() - 0.5) * 0.016)).multiply(new THREE.Matrix4().makeRotationX(0.05 + rnd() * 0.025));
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    eu.setFromRotationMatrix(m);
    pose(ardoiseFendue(l - 0.006, 0.38, 0.016, rnd), 'ardoise', { p: p.toArray(), r: [eu.x, eu.y, eu.z] });
  }
  // 4 : fer : plaque martelée, bandes, clous, anneau ; sur des planches
  x0 = X(4);
  for (let i = 0; i < 7; i++) pose(boisPlaque(0.25, 2.2, 0.05, rnd), 'chene', { p: [x0 - 0.77 + i * 0.257, 1.1, 0] });
  pose(new THREE.BoxGeometry(0.62, 0.8, 0.03, 10, 12, 1), 'fer', { p: [x0, 1.02, 0.075] });
  for (const y of [0.32, 1.78]) {
    pose(new THREE.BoxGeometry(1.7, 0.13, 0.022, 24, 2, 1), 'fer', { p: [x0, y, 0.07] });
    for (let i = 0; i < 6; i++) pose(new THREE.SphereGeometry(0.032, 12, 8), 'fer', { p: [x0 - 0.75 + i * 0.3, y, 0.08] });
  }
  pose(new THREE.TorusGeometry(0.15, 0.022, 12, 36), 'fer', { p: [x0, 0.93, 0.12], r: [0.12, 0, 0] });
  pose(new THREE.SphereGeometry(0.045, 14, 10), 'fer', { p: [x0, 1.09, 0.11] });
  // 5 : fenêtre à deux vantaux dans son cadre de chêne
  x0 = X(5);
  mur(1.8, 2.2, x0, 1.1, -0.02, 'enduit');
  for (const s of [-1, 1]) {
    b.add(new THREE.PlaneGeometry(0.6, 1.4), '#ffd27e', { p: [x0 + s * 0.33, 1.15, 0.04], tint: apres ? -2 : -1 });
    b.parts[b.parts.length - 1].setAttribute('aLoc', new THREE.BufferAttribute(new Float32Array(24).map((_, i) => (i % 4 === 3 ? 1 : 0)), 4));
    pose(boisPlein(0.14, 1.75, 0.16, rnd), 'chene', { p: [x0 + s * 0.68, 1.15, 0.05] });
  }
  pose(boisPlein(0.1, 1.45, 0.12, rnd), 'chene', { p: [x0, 1.15, 0.05] });
  for (const y of [0.38, 1.92]) pose(boisBoite(1.6, 0.16, 0.2, rnd), 'chene', { p: [x0, y, 0.06] });
  const m = new THREE.Mesh(b.build(), toonMaterial({ ...MAT.struct, wind: 0, sway: false, catalogue: apres }));
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

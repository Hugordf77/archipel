// Petite faune des prés : modèles (22/12/2026). Sauterelle et passereau, face à +Z, en mètres ; chacun en deux corps
// (posé, en l'air) et deux ailes à part, dont l'origine est l'attache. Un peu plus grands que nature (sauterelle de
// 8 cm, passereau de 20 cm) : vus de dos, à quelques mètres, ils resteraient sinon sous le pixel.
import * as THREE from 'three';
import { Builder, G } from '../../render/builder.js';

// plaque mince à deux faces : contour en éventail (points [x, z]), bombée de `bombe` m en son milieu
function plaque(points, bombe = 0) {
  const pos = [];
  const P = points.map(([x, z], i) => [x, bombe * Math.sin((Math.PI * i) / (points.length - 1)), z]);
  for (let i = 1; i < P.length - 1; i++) {
    for (const s of [1, -1]) {
      for (const q of s > 0 ? [0, i, i + 1] : [0, i + 1, i]) pos.push(...P[q]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const miroir = (points) => points.map(([x, z]) => [-x, z]);

// tige entre deux points
function tige(b, a, c, r0, r1, couleur, opts = {}) {
  const A = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...c).sub(A);
  const g = G.cyl(r1, r0, d.length(), 5);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  b.add(g, couleur, { p: A.addScaledVector(d, 0.5).toArray(), ...opts });
}

// ------------------------------------------------------------------------------------------------ sauterelle
const VERT = '#7c9a3c';
const VENTRE = '#b9bd78';
const CUISSE = '#8aa348';
const TIBIA = '#a8663a';

function corpsSauterelle(vol) {
  const b = new Builder();
  const strie = (c, x, y, z) => c.multiplyScalar(0.86 + 0.14 * Math.sin(z * 900) + (y > 0.002 ? 0 : 0.12));
  // abdomen annelé, pronotum en selle, tête haute au front fuyant
  b.add(G.sphere(1, 9, 7), VERT, { p: [0, 0, -0.012], s: [0.0062, 0.0068, 0.03], r: [vol ? 0 : 0.08, 0, 0], colorFn: strie });
  b.add(G.sphere(1, 8, 6), VENTRE, { p: [0, -0.0028, -0.01], s: [0.005, 0.0052, 0.026], tint: 0.4 });
  b.add(G.sphere(1, 9, 7), VERT, { p: [0, 0.0012, 0.014], s: [0.0074, 0.0084, 0.0125] });
  b.add(G.sphere(1, 8, 7), '#93ab52', { p: [0, 0.0012, 0.0275], s: [0.006, 0.0082, 0.0068], r: [0.35, 0, 0] });
  for (const s of [-1, 1]) {
    b.add(G.sphere(1, 6, 5), '#3a2a1c', { p: [s * 0.0052, 0.0042, 0.0295], s: [0.0019, 0.0027, 0.0022], tint: 0 });
    tige(b, [s * 0.002, 0.007, 0.032], [s * 0.012, vol ? 0.012 : 0.022, vol ? 0.034 : 0.056], 0.0006, 0.0003, '#6d5a30', { tint: 0 });
    // pattes de devant
    for (const [z, av] of [[0.02, 0.012], [0.009, -0.004]]) {
      const g = [s * 0.013, vol ? -0.003 : 0.002, z + av * 0.6];
      tige(b, [s * 0.005, -0.003, z], g, 0.0011, 0.0009, CUISSE);
      tige(b, g, [s * (vol ? 0.012 : 0.016), vol ? -0.011 : -0.013, z + av], 0.0008, 0.0005, TIBIA, { tint: 0.3 });
    }
    // pattes sauteuses : pliées en V au-dessus du dos, ou tendues derrière
    const hanche = [s * 0.007, 0, 0.004];
    const genou = vol ? [s * 0.013, 0.002, -0.026] : [s * 0.013, 0.021, -0.02];
    const pied = vol ? [s * 0.011, -0.006, -0.056] : [s * 0.017, -0.013, -0.014];
    tige(b, hanche, genou, 0.0036, 0.0014, CUISSE);
    tige(b, genou, pied, 0.0011, 0.0006, TIBIA, { tint: 0.2 });
  }
  if (!vol) {
    // élytres repliés en toit sur le dos
    for (const s of [-1, 1]) b.add(G.sphere(1, 8, 5), '#8b9440', { p: [s * 0.0034, 0.0056, -0.018], s: [0.0022, 0.0056, 0.031], r: [0.03, 0, s * 0.45], colorFn: strie });
  }
  return b.build();
}
const AILE_S = [[0, 0.004], [0.02, 0.008], [0.036, 0.004], [0.04, -0.006], [0.028, -0.017], [0.01, -0.019], [0, -0.008]];
function aileSauterelle(s) {
  const b = new Builder();
  // élytre étroit devant, aile membraneuse claire derrière
  b.add(plaque(s > 0 ? AILE_S : miroir(AILE_S), 0.002), '#d7cf9c', { tint: 0.25 });
  b.add(plaque((s > 0 ? (p) => p : miroir)([[0, 0.006], [0.022, 0.011], [0.041, 0.006], [0.038, 0.001], [0, 0.001]]), 0.002), '#8b9440', { p: [0, 0.0015, 0.001] });
  return b.build();
}

// ------------------------------------------------------------------------------------------------- passereau
const DOS = '#8d7048';
const CREME = '#eadfc4';

function corpsOiseau(vol) {
  const b = new Builder();
  // dos strié de brun, ventre crème, poitrine grivelée
  const plumage = (c, x, y, z) => {
    const k = Math.min(1, Math.max(0, (y + 0.004) / 0.022));
    const creme = new THREE.Color(CREME);
    if (z > 0.02 && Math.sin(x * 620 + z * 210) * Math.sin(z * 520) > 0.45) creme.multiplyScalar(0.62);
    c.multiplyScalar(0.82 + 0.26 * Math.max(0, Math.sin(x * 430 + Math.sin(z * 160))));
    c.lerpColors(creme, c.clone(), k);
  };
  b.add(G.sphere(1, 14, 10), DOS, { s: [0.03, 0.03, 0.062], r: [vol ? 0 : -0.22, 0, 0], colorFn: plumage });
  b.add(G.sphere(1, 12, 9), DOS, { p: [0, vol ? 0.012 : 0.03, 0.062], s: [0.0215, 0.021, 0.024], colorFn: (c, x, y, z) => {
    // calotte sombre, sourcil clair, joue brune
    const y0 = y - (vol ? 0.012 : 0.03);
    if (y0 > 0.013) c.multiplyScalar(0.62);
    else if (y0 > 0.006) c.set(CREME);
    else if (y0 < -0.007) c.set(CREME);
  } });
  b.add(G.cone(0.0062, 0.021, 6), '#5b4a3c', { p: [0, vol ? 0.011 : 0.029, 0.092], r: [Math.PI / 2, 0, 0], tint: 0 });
  for (const s of [-1, 1]) b.add(G.sphere(0.0034, 6, 5), '#17120f', { p: [s * 0.0185, vol ? 0.015 : 0.033, 0.07], tint: 0 });
  // queue : deux rectrices blanches au bord, comme l'alouette
  const y = vol ? 0 : -0.012;
  const ouvre = vol ? 1.5 : 1;
  b.add(plaque([[-0.008, 0], [0.008, 0], [0.015 * ouvre, -0.066], [-0.015 * ouvre, -0.066]]), '#5d4833', { p: [0, y, -0.05], r: [vol ? 0 : -0.15, 0, 0] });
  for (const s of [-1, 1]) {
    b.add(plaque([[s * 0.0075, 0], [s * 0.011, 0], [s * 0.02 * ouvre, -0.063], [s * 0.014 * ouvre, -0.065]]), '#f1ead9', { p: [0, y + 0.0006, -0.05], r: [vol ? 0 : -0.15, 0, 0], tint: 0 });
    if (vol) continue;
    // aile pliée le long du corps, pattes
    b.add(G.sphere(1, 9, 6), '#6f5638', { p: [s * 0.026, 0.004, -0.018], s: [0.008, 0.02, 0.054], r: [-0.12, s * 0.12, 0], colorFn: (c, x, yy, z) => c.multiplyScalar(0.8 + 0.4 * Math.max(0, Math.sin(z * 260 + yy * 200))) });
    tige(b, [s * 0.011, -0.024, 0.004], [s * 0.013, -0.058, 0.01], 0.0016, 0.0012, '#b98a62', { tint: 0 });
  }
  return b.build();
}
// aile droite (x > 0) : bras, main, cinq rémiges en doigts
const AILE_O = [[0, 0.026], [0.045, 0.034], [0.09, 0.022], [0.128, -0.006], [0.118, -0.016], [0.108, -0.014], [0.096, -0.03], [0.084, -0.027], [0.066, -0.039], [0.036, -0.04], [0, -0.034]];
function aileOiseau(s) {
  const b = new Builder();
  const barre = (c, x, y, z) => {
    if (z < -0.028) c.multiplyScalar(1.45);
    else c.multiplyScalar(0.85 + 0.3 * Math.max(0, Math.sin(Math.abs(x) * 230)));
  };
  b.add(plaque(s > 0 ? AILE_O : miroir(AILE_O), 0.007), '#6f5638', { colorFn: barre });
  return b.build();
}

export const modeleSauterelle = () => ({ pose: corpsSauterelle(false), vol: corpsSauterelle(true), ailes: [aileSauterelle(-1), aileSauterelle(1)], attache: [0.004, 0.006, 0.008] });
export const modeleOiseau = () => ({ pose: corpsOiseau(false), vol: corpsOiseau(true), ailes: [aileOiseau(-1), aileOiseau(1)], attache: [0.018, 0.014, 0.012] });

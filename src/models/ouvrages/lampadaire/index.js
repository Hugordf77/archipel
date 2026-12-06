// Lampadaire du village (STR-028) : socle de pierre octogonal à panneaux, pied de fonte tourné (vert sauge,
// bagues de laiton), colonne, chapiteau et quatre volutes qui portent une lanterne hexagonale évasée
// (verre lumineux la nuit, toit à pans et épi de laiton) ; bras latéral en crosse d'où pend une suspension
// de fleurs. Le verre est dans le maillage lumineux (structGlow : il s'allume seul à la nuit tombée) ; la
// fiche ajoute un halo (glowMaterial) qui suit la nuit du jeu. Repère : pied à l'origine, face vers +Z ;
// cotes dans physique.js.
import * as THREE from 'three';
import { Builder, G } from '../../../render/builder.js';
import { U } from '../../../core/globals.js';
import { glowMaterial } from '../../../render/shaders/materials.js';
import { seg, lire } from '../../kit/lieux.js';
import { fiche, part } from '../../kit/fiches.js';
import physique, { SOCLE, FUT, LANTERNE, LUMIERE } from './physique.js';

// --- palette : douce et chaude, aucun noir ------------------------------------------------------------
const PIERRE = '#ddd2c2';
const PIERRE_F = '#c9bca9';
const FONTE = '#5b7a72'; // fonte peinte en vert sauge
const FONTE_C = '#6f9084';
const LAITON = '#d8b06a';
const VERRE = '#ffd88a'; // verre de la lanterne (lumineux)
const OSIER = '#c9955e';
const OSIER_F = '#b58250';
const FEUILLES = '#8fbf74';
const FLEURS = ['#f19b86', '#f6d27a', '#c4a8e0', '#f4a2b4', '#fffaf0'];

// profil tourné à facettes franches (normales par face) : socle octogonal, toit hexagonal
function plat(pts, s) {
  const g = G.lathe(pts, s).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

// matières réalistes (06/12/2026, « lampadaire en métal ») : la fonte en fer (métal un peu terni), bagues,
// cônes et épi en laiton poli, le socle en pierre ; le style peint n'en prend que le grain
const MAT = { [FONTE]: 'fer', [FONTE_C]: 'fer', [LAITON]: 'laiton', [PIERRE]: 'pierre', [PIERRE_F]: 'pierre' };
class BuilderMat extends Builder {
  add(geo, color, opts = {}) {
    const mat = MAT[color];
    return super.add(geo, color, mat && !opts.mat ? { ...opts, mat } : opts);
  }
}

export function lampadaire() {
  const b = new BuilderMat();
  const g = new Builder();
  const { y0, y1, rb, rh, y2 } = LANTERNE;

  // --- socle : dé octogonal mouluré, panneaux en relief sur les quatre faces principales --------------
  const { r: R, h: H } = SOCLE;
  b.add(plat([[0, 0], [R, 0], [R, 0.08], [R - 0.04, 0.12], [R - 0.1, 0.14], [R - 0.1, H - 0.12], [R - 0.06, H - 0.09], [R - 0.04, H - 0.04], [R - 0.07, H], [0, H]], 8), PIERRE, { r: [0, Math.PI / 8, 0] });
  const apo = (R - 0.1) * Math.cos(Math.PI / 8);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    b.add(new THREE.BoxGeometry(0.15, 0.22, 0.04), PIERRE_F, { p: [Math.sin(a) * apo, 0.38, Math.cos(a) * apo], r: [0, a, 0] });
  }

  // --- pied de fonte tourné, colonne, bagues --------------------------------------------------------
  b.add(G.lathe([[0, H - 0.02], [0.2, H - 0.02], [0.21, H + 0.03], [0.14, H + 0.1], [0.155, H + 0.2], [0.12, H + 0.3], [0.095, H + 0.4], [0.105, H + 0.46], [FUT.r + 0.01, FUT.pied], [0, FUT.pied]], 12), FONTE);
  b.add(G.cyl(FUT.r - 0.008, FUT.r, FUT.haut - FUT.pied + 0.04, 10), FONTE, { p: [0, (FUT.pied + FUT.haut) / 2, 0] });
  b.add(G.torus(FUT.r + 0.02, 0.022, 4, 12), LAITON, { p: [0, FUT.pied, 0], r: [Math.PI / 2, 0, 0] });
  b.add(G.torus(FUT.r + 0.012, 0.018, 4, 12), FONTE_C, { p: [0, 2.05, 0], r: [Math.PI / 2, 0, 0] });

  // --- chapiteau et quatre volutes sous la lanterne -------------------------------------------------
  const yc = FUT.haut;
  b.add(G.lathe([[0, yc - 0.04], [0.07, yc - 0.04], [0.09, yc + 0.02], [0.14, yc + 0.09], [0.17, yc + 0.14], [0.13, y0 - 0.02], [0, y0 - 0.02]], 12), FONTE);
  b.add(G.torus(0.165, 0.016, 4, 12), LAITON, { p: [0, yc + 0.14, 0], r: [Math.PI / 2, 0, 0] });
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    // volute dans le plan vertical qui passe par l'axe, enroulée sous le chapiteau
    b.add(G.torus(0.065, 0.016, 4, 8, Math.PI * 1.5), FONTE, { p: [Math.cos(a) * 0.12, yc - 0.06, Math.sin(a) * 0.12], r: [0, -a, Math.PI * 0.25] });
  }

  // --- lanterne : plateau, verre évasé (lumineux), montants, bague, toit à six pans, épi --------------
  b.add(G.cyl(rb + 0.05, rb + 0.02, 0.06, 6), FONTE, { p: [0, y0 - 0.03, 0] });
  g.add(G.cyl(rh, rb, y1 - y0, 6), VERRE, { p: [0, (y0 + y1) / 2, 0] });
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const [sb, sh] = [rb + 0.012, rh + 0.012];
    seg(b, FONTE, Math.sin(a) * sb, y0, Math.cos(a) * sb, Math.sin(a) * sh, y1, Math.cos(a) * sh, 0.014, 0.014, 4);
  }
  b.add(G.cyl(rh + 0.035, rh + 0.015, 0.06, 6), FONTE, { p: [0, y1 + 0.03, 0] });
  b.add(plat([[0, y1 + 0.05], [rh + 0.1, y1 + 0.05], [rh + 0.1, y1 + 0.08], [rh + 0.02, y1 + 0.14], [0.09, y2 - 0.07], [0.05, y2 - 0.02], [0, y2]], 6), FONTE_C);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    b.add(G.cone(0.02, 0.06, 8), LAITON, { p: [Math.sin(a) * (rh + 0.1), y1 + 0.02, Math.cos(a) * (rh + 0.1)], r: [Math.PI, 0, 0] });
  }
  b.add(G.torus(0.05, 0.012, 4, 10), LAITON, { p: [0, y2, 0], r: [Math.PI / 2, 0, 0] });
  b.add(G.sphere(0.045, 10, 8), LAITON, { p: [0, y2 + 0.05, 0] });
  b.add(G.cone(0.02, 0.09, 8), LAITON, { p: [0, y2 + 0.13, 0] });

  // --- bras en crosse vers +X et suspension fleurie ------------------------------------------------
  const yb = 2.32; // hauteur du bras
  const xb = 0.6; // bout du bras
  seg(b, FONTE, 0, yb, 0, xb, yb, 0, 0.022, 0.018, 8);
  b.add(G.torus(0.09, 0.015, 4, 8, Math.PI * 1.4), FONTE, { p: [0.2, yb - 0.1, 0], r: [0, 0, Math.PI * 0.3] });
  b.add(G.sphere(0.03, 10, 6), LAITON, { p: [xb + 0.02, yb, 0] });
  const ys = 1.72; // fond de la suspension
  for (const [dx, dz] of [[0.12, 0.07], [-0.12, 0.07], [0, -0.14]]) seg(b, LAITON, xb, yb - 0.02, 0, xb + dx, ys + 0.2, dz, 0.007, 0.007, 4);
  b.add(G.lathe([[0, ys], [0.08, ys], [0.15, ys + 0.05], [0.19, ys + 0.13], [0.2, ys + 0.2], [0.17, ys + 0.21], [0, ys + 0.21]], 12), OSIER, { p: [xb, 0, 0] });
  b.add(G.torus(0.19, 0.018, 4, 12), OSIER_F, { p: [xb, ys + 0.2, 0], r: [Math.PI / 2, 0, 0] });
  b.add(G.sphere(0.2, 12, 8), FEUILLES, { p: [xb, ys + 0.24, 0], s: [1, 0.55, 1] });
  for (let k = 0; k < 5; k++) {
    const a = k * 1.26 + 0.3;
    const rr = k % 2 ? 0.15 : 0.08;
    b.add(G.sphere(0.05, 8, 5), FLEURS[k], { p: [xb + Math.cos(a) * rr, ys + 0.3 - (k % 2) * 0.03, Math.sin(a) * rr] });
  }
  // feuillage qui retombe hors de la suspension
  for (const [dx, dz, l] of [[0.17, 0.06, 0.2], [-0.12, 0.13, 0.16], [0.02, -0.18, 0.22]]) {
    b.add(G.sphere(0.06, 8, 5), FEUILLES, { p: [xb + dx, ys + 0.12 - l / 2, dz], s: [0.7, l / 0.12, 0.7] });
  }

  return { solid: b, glow: g, obstacles: lire(physique.obstacles), light: [...LUMIERE] };
}

// fiche : l'élément de lieu, plus un halo autour de la lanterne, réglé à chaque image sur la nuit du jeu
// (éteint le jour, plein la nuit), comme les halos des lanternes de l'île de départ (World.js)
const base = part('lampadaire');
function avecHalo(q = {}) {
  const r = base.build(q);
  // halo de 1,9 m : plan unité réduit à 1 cm (le shader multiplie sa taille par l'échelle), pour que la
  // boîte englobante du modèle (gabarit, emprise des poses) ne compte pas le halo
  const h = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMaterial(0xffc27a, 190));
  h.scale.setScalar(0.01);
  h.position.fromArray(LUMIERE);
  h.renderOrder = 10;
  h.frustumCulled = false;
  h.userData.halo = true;
  h.onBeforeRender = () => {
    h.material.uniforms.uIntensity.value = Math.min(1, Math.max(0, U.uNight.value)) * 0.9;
  };
  r.object3d.add(h);
  return r;
}

export default fiche('STR-028', 'lampadaire', 'Lampadaire du village', { ...base, build: avecHalo }, { tags: ['village', 'lumineux'] });

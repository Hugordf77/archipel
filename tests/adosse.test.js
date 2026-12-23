// Écran-titre à l'arbre : place au pied du chêne, pose adossée et relevé, plan de caméra
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { COTES, chenesProches, choisirPlace, placeDevant, rayonEcorce } from '../src/world/chenes/adossoir.js';
import { adosseOs, adossePose, JAMBES } from '../src/entities/locomotion/adosse.js';
import { applyJoints, boneToRoot, buildRig, LEG_LENGTH } from '../src/entities/locomotion/rig.js';
import { B, REST } from '../src/models/personnage/commun.js';
import { ASSIS, JEU, noterVue, planTitre, viser } from '../src/ui/titrePlan.js';

const plat = () => 0;
const BASE = {
  bodyX: 0, bodyY: 0, bodyZ: 0, lean: 0, bodyRoll: 0, bodyYaw: 0, sx: 1, sy: 1, hipsY: 0, hipsZ: 0, torsoX: 0, torsoY: 0, torsoZ: 0,
  neckX: 0, neckY: 0, neckZ: 0, headX: 0, headY: 0, headZ: 0, armLX: 0, armLZ: -0.2, armRX: 0, armRZ: 0.2, foreL: -0.15, foreR: -0.15,
  wristLX: 0, wristLZ: 0, wristRX: 0, wristRZ: 0, thighL: 0, thighR: 0, shinL: 0, shinR: 0, footL: 0, footR: 0, ecart: 0,
};

describe('place au pied du chêne', () => {
  it('prend le plus proche ; ni noyé, ni dans la clairière du golem, ni trop loin', () => {
    const arbres = [{ x: 30, z: 0 }, { x: 5, z: 0, noye: true }, { x: 8, z: 0, fond: 1 }, { x: 12, z: 0 }, { x: 500, z: 0 }];
    expect(chenesProches(arbres, { x: 0, z: 0 }).map((a) => a.x)).toEqual([12, 30]);
  });

  it('dos au tronc, sans entrer dans l’écorce, même à demi enterré', () => {
    for (const cote of COTES) for (const y of [0, -0.45]) {
      const a = { x: 10, z: -4, y, rot: 1.3, sc: 0.8 };
      const p = placeDevant(a, cote, { sol: plat, jambes: JAMBES });
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      expect(Math.atan2(p.x - a.x, p.z - a.z)).toBeCloseTo(Math.atan2(Math.sin(p.cap), Math.cos(p.cap)), 5);
      let jeu = Infinity;
      for (let h = 0.1; h < 0.7; h += 0.05) jeu = Math.min(jeu, d - JAMBES - 0.27 - (h - 0.1) * Math.tan(p.pente) - rayonEcorce(cote[1], (h - y) / a.sc) * a.sc);
      expect(jeu).toBeGreaterThan(-0.03);
      expect(jeu).toBeLessThan(0.05);
    }
  });

  it('écarte les côtés bouchés et passe à l’arbre suivant', () => {
    const arbres = [{ x: 0, z: 0, y: 0 }, { x: 20, z: 0, y: 0 }];
    const M = { sol: plat, libre: (x) => x > 10, vue: () => 1 };
    expect(choisirPlace(arbres, M).arbre).toBe(arbres[1]);
    expect(choisirPlace(arbres, { ...M, libre: () => false })).toBeNull();
    expect(choisirPlace(arbres, { ...M, sol: (x, z) => 3 * Math.hypot(x - 20, z) })).toBeNull();
  });
});

describe('adossé, puis debout', () => {
  const pose = (rig, u, e = {}) => {
    const j = { ...BASE };
    const etat = { u, pente: 0.4, assise: 0, ...e };
    adossePose(j, etat, 0);
    applyJoints(rig.body, rig.bones, j, 0, false);
    const manque = adosseOs(rig, j, etat);
    const os = (b) => new THREE.Vector3().setFromMatrixPosition(boneToRoot(rig, b, new THREE.Matrix4()));
    return { manque, os, j };
  };

  it('assis : bassin au sol, un genou en l’air, l’autre jambe allongée', () => {
    const { os, manque } = pose(buildRig(), 0);
    expect(os(B.HIPS).y).toBeCloseTo(0.115, 2);
    expect(os(B.HIPS).z).toBeCloseTo(-JAMBES, 2);
    expect(os(B.SHIN_R).y).toBeGreaterThan(0.2);
    expect(os(B.FOOT_L).z - os(B.FOOT_R).z).toBeGreaterThan(0.1);
    expect(manque).toBeLessThan(0.01);
  });

  it('en se levant, le pied posé ne glisse pas, rien ne passe sous le sol, aucun à-coup', () => {
    const rig = buildRig();
    let avant = null;
    const N = 114; // 60 images par seconde
    for (let i = 0; i <= N; i++) {
      const { os, manque } = pose(rig, i / N);
      expect(manque, `u ${i / N}`).toBeLessThan(0.02);
      expect(os(B.FOOT_R).distanceTo(new THREE.Vector3(...REST[B.FOOT_R]))).toBeLessThan(0.02);
      for (const b of [B.SHIN_L, B.SHIN_R, B.HAND_L, B.HAND_R]) expect(os(b).y, `${b} à ${i / N}`).toBeGreaterThan(0.03);
      const p = [B.HEAD, B.HIPS, B.SHIN_L, B.SHIN_R, B.HAND_L, B.HAND_R].map(os);
      if (avant) p.forEach((q, k) => expect(q.distanceTo(avant[k]), `os ${k} à ${i / N}`).toBeLessThan(0.05));
      avant = p;
    }
    // debout : la pose de repos, que le moteur reprend
    const { os } = pose(rig, 1);
    for (const b of [B.HIPS, B.HEAD, B.FOOT_L, B.FOOT_R]) expect(os(b).distanceTo(new THREE.Vector3(...REST[b]))).toBeLessThan(0.03);
    expect(LEG_LENGTH).toBeGreaterThan(0.4);
  });
});

describe('plan de caméra', () => {
  it('du titre à la caméra du jeu : départ et arrivée exacts', () => {
    for (const c of ['az', 'pitch', 'dist']) {
      expect(Math.abs(planTitre(0)[c] - ASSIS[c])).toBeLessThan(0.02);
      expect(planTitre(1)[c]).toBeCloseTo(JEU[c], 6);
    }
    // l'enfant est à droite de l'image : la visée est à sa gauche
    const place = { x: 0, y: 0, z: 0, cap: 0.7 };
    const { yaw, vise } = viser(place, planTitre(0));
    expect((place.x - vise.x) * Math.cos(yaw) - (place.z - vise.z) * Math.sin(yaw)).toBeGreaterThan(0.6);
    // et il regarde vers la gauche
    expect(Math.sin(place.cap - yaw)).toBeLessThan(-0.5);
  });

  it('refuse un cadrage bouché par un tronc ou par le relief', () => {
    const place = { x: 0, y: 0, z: 0, cap: 0 };
    expect(Number.isFinite(noterVue(place, { sol: plat, troncs: [], arbre: null }))).toBe(true);
    const { cam } = viser(place, planTitre(0));
    expect(noterVue(place, { sol: plat, troncs: [{ x: cam.x / 2, z: cam.z / 2, r: 0.8 }], arbre: null })).toBe(-Infinity);
    expect(noterVue(place, { sol: (x) => (x > 1 ? 4 : 0), troncs: [], arbre: null })).toBe(-Infinity);
  });
});

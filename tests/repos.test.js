// Pose de repos (locomotion/repos.js) : appui sur une jambe, pieds posés, gestes au contact, aucun à-coup
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Repos, GESTES } from '../src/entities/locomotion/repos.js';
import { buildRig, applyJoints, boneToRoot, handInRoot, ANKLE } from '../src/entities/locomotion/rig.js';
import { B } from '../src/models/personnage/commun.js';
import { mulberry32 } from '../src/core/random.js';

const DT = 1 / 60;
const BASE = () => ({
  bodyX: 0, bodyY: 0, bodyZ: 0, lean: 0, bodyRoll: 0, sx: 1, sy: 1, hipsY: 0, hipsZ: 0, torsoX: 0, torsoY: 0, torsoZ: 0, neckX: 0, neckY: 0, neckZ: 0,
  headX: 0, headY: 0, headZ: 0, armLX: 0, armLZ: -0.23, armRX: 0, armRZ: 0.23, foreL: -0.15, foreR: -0.15, wristLX: -0.04, wristLZ: 0, wristRX: -0.04, wristRZ: 0,
  thighL: 0, thighR: 0, shinL: 0, shinR: 0, footL: 0, footR: 0,
});
const m = new THREE.Matrix4();
const point = (rig, os) => new THREE.Vector3().setFromMatrixPosition(boneToRoot(rig, os, m));

function banc(graine = 7) {
  const rig = buildRig();
  const R = new Repos(rig, mulberry32(graine));
  const pas = (ctx = {}, monde = {}) => {
    const T = BASE();
    R.pose(T, DT, { actif: true, ...ctx });
    applyJoints(rig.body, rig.bones, T, 0, true);
    R.os(DT, monde);
    return T;
  };
  return { rig, R, pas };
}

describe('pose de repos', () => {
  it('les pieds restent posés et ne glissent pas, sauf pendant leurs petits pas', () => {
    const { rig, R, pas } = banc();
    for (let i = 0; i < 90; i++) pas();
    let glisse = 0;
    let haut = 0;
    let avant = null;
    for (let i = 0; i < 60 * 90; i++) {
      pas();
      const p = { 1: point(rig, B.FOOT_R), [-1]: point(rig, B.FOOT_L) };
      for (const k of [1, -1]) {
        const libre = R.pieds[k].u < 1 || R.G.pied || R.G.talons > 0;
        if (libre) continue;
        haut = Math.max(haut, Math.abs(p[k].y - ANKLE));
        if (avant && !avant.libre[k]) glisse = Math.max(glisse, Math.hypot(p[k].x - avant[k].x, p[k].z - avant[k].z));
      }
      avant = { ...p, libre: { 1: R.pieds[1].u < 1 || !!R.G.pied || R.G.talons > 0, [-1]: R.pieds[-1].u < 1 || !!R.G.pied || R.G.talons > 0 } };
    }
    console.info(`pieds : glissement ${(glisse * 1000).toFixed(2)} mm par image, écart au sol ${(haut * 1000).toFixed(1)} mm`);
    expect(glisse).toBeLessThan(0.001);
    expect(haut).toBeLessThan(0.008);
  });

  it('le bassin passe au-dessus de la jambe d’appui, qui est plus tendue que l’autre, et change de côté', () => {
    const { rig, R, pas } = banc(3);
    const vus = new Set();
    for (let i = 0; i < 60 * 60; i++) {
      pas();
      if (Math.abs(R.s - R.cote) > 0.05 || R.G.pied || R.G.talons || R.w < 0.98) continue;
      vus.add(R.cote);
      expect(point(rig, B.HIPS).x * R.cote).toBeGreaterThan(0.04);
      const genou = (k) => 2 * Math.acos(Math.min(1, Math.abs(rig.bones[k > 0 ? B.SHIN_R : B.SHIN_L].quaternion.w)));
      expect(genou(-R.cote)).toBeGreaterThan(genou(R.cote) + 0.08);
    }
    expect(vus.size).toBe(2);
  });

  it('pente : chaque pied touche le sol sous lui', () => {
    for (const pente of [-0.35, 0.35]) {
      const { rig, pas } = banc(5);
      const sol = (x) => x * pente;
      for (let i = 0; i < 240; i++) pas({ fige: true }, { sol, pos: { x: 0, z: 0 }, cap: 0 });
      for (const os of [B.FOOT_R, B.FOOT_L]) {
        const p = point(rig, os);
        expect(Math.abs(p.y - ANKLE - sol(p.x))).toBeLessThan(0.015);
      }
    }
  });

  it('gestes : les mains atteignent leur point, tout finit, et rien ne claque', () => {
    const suivis = [B.HIPS, B.TORSO, B.HEAD, B.ARM_L, B.FORE_L, B.ARM_R, B.FORE_R, B.THIGH_L, B.SHIN_L, B.THIGH_R, B.SHIN_R];
    for (const nom of Object.keys(GESTES)) {
      for (const cote of [1, -1]) {
        const { rig, R, pas } = banc(11);
        for (let i = 0; i < 120; i++) pas();
        R.lancer(nom, cote);
        let vite = 0;
        let ecart = 0;
        let avant = null;
        for (let i = 0; i < (GESTES[nom].dur + 0.5) * 60; i++) {
          pas();
          const q = suivis.map((b) => rig.bones[b].quaternion.clone());
          if (avant) q.forEach((v, n) => (vite = Math.max(vite, v.angleTo(avant[n]) / DT)));
          avant = q;
          for (const k of [1, -1]) {
            const M = R.G.mains[k];
            if (!M || M.w < 0.999 || R.w < 0.999) continue;
            const but = new THREE.Vector3().fromArray(M.p).applyMatrix4(boneToRoot(rig, M.os, m));
            ecart = Math.max(ecart, handInRoot(rig, k, new THREE.Vector3()).distanceTo(but));
          }
        }
        console.info(`${nom} ${cote} : ${vite.toFixed(1)} rad/s au plus, main à ${(ecart * 100).toFixed(1)} cm`);
        expect(R.geste?.nom).not.toBe(nom);
        expect(vite).toBeLessThan(11);
        expect(ecart).toBeLessThan(0.05);
      }
    }
  });

  it('départ : la pose rend le corps en moins de 0,4 s, squelette remis à neuf', () => {
    const { rig, R, pas } = banc();
    for (let i = 0; i < 300; i++) pas();
    for (let i = 0; i < 24; i++) pas({ actif: false });
    expect(R.w).toBe(0);
    expect(rig.bones[B.TORSO].scale.x).toBe(1);
    const T = pas({ actif: false });
    expect(T).toEqual(BASE());
  });

  it('épée en main : aucun geste des bras', () => {
    const { R, pas } = banc(2);
    for (let i = 0; i < 60 * 120; i++) {
      pas({ mainsLibres: false });
      expect(Object.keys(R.G.mains)).toHaveLength(0);
    }
  });
});

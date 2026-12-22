import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { ETAT_VOL, creerRythme, pasRythme, poseAigle, portance } from '../src/entities/aigle/poseAigle.js';
import { cavalierOs, cavalierPose } from '../src/entities/aigle/cavalier.js';
import { applyJoints, buildRig } from '../src/entities/locomotion/rig.js';

const vol = (e) => poseAigle({ ...ETAT_VOL, ...e }, {});

describe('aigle : poses', () => {
  it('les deux ailes sont en miroir, et montent ou descendent avec la phase', () => {
    for (const phase of [0, 1, 2.4, 4.7]) {
      const p = vol({ phase, ampleur: 0.7 });
      for (const os of ['bras', 'avant', 'main', 'doigts', 'bouts']) {
        expect(p[`${os}_G`][0]).toBeCloseTo(p[`${os}_D`][0]);
        expect(p[`${os}_G`][1]).toBeCloseTo(-p[`${os}_D`][1]);
        expect(p[`${os}_G`][2]).toBeCloseTo(-p[`${os}_D`][2]);
      }
    }
    expect(vol({ phase: 1.5 * Math.PI, ampleur: 0.7 }).bras_G[2]).toBeGreaterThan(0.5);
    expect(vol({ phase: 0.5 * Math.PI, ampleur: 0.7 }).bras_G[2]).toBeLessThan(-0.2);
  });

  it('l’aile se plie en remontant, pas en descendant', () => {
    const pli = (phase) => Math.abs(vol({ phase, ampleur: 0.7 }).avant_G[1]);
    expect(pli(Math.PI)).toBeGreaterThan(0.4);
    expect(pli(0)).toBeLessThan(0.05);
  });

  it('pattes : rentrées en vol, dehors pour se poser ; paupières : fermées à la demande', () => {
    expect(vol({}).cuisse_G[0]).toBeGreaterThan(1);
    expect(vol({ pattes: 1 }).cuisse_G[0]).toBeLessThan(-0.4);
    expect(vol({ debout: 1 }).cuisse_G[0]).toBeCloseTo(0);
    expect(vol({}).paupiere_G).toBe(0);
    expect(vol({ cligne: 1 }).paupiere_G).toBeGreaterThan(2);
  });
});

describe('aigle : rythme du vol', () => {
  const joue = (besoin, route, s, dt = 1 / 60) => {
    const r = creerRythme();
    let bat = 0, saut = 0;
    for (let t = 0; t < s; t += dt) {
      const a = r.phase;
      pasRythme(r, dt, 5.6, besoin, route);
      saut = Math.max(saut, r.phase - a);
      if (r.force > 0.5) bat += dt;
    }
    return { r, part: bat / s, saut };
  };
  it('en route il bat presque tout le temps, sur son erre il plane surtout, en piqué jamais', () => {
    expect(joue(1, true, 20).part).toBeGreaterThan(0.95);
    const route = joue(0, true, 60).part;
    expect(route).toBeGreaterThan(0.75);
    expect(route).toBeLessThan(0.97);
    expect(joue(0, false, 60).part).toBeLessThan(0.6);
    expect(joue(-1, true, 10).part).toBe(0);
  });
  it('la même cadence à 30 et 120 images par seconde', () => {
    expect(joue(1, true, 10, 1 / 30).r.phase / joue(1, true, 10, 1 / 120).r.phase).toBeCloseTo(1, 1);
  });
  it('l’abaissement soulève le corps', () => {
    // du milieu de l'abaissement au milieu de la remontée, il monte
    expect(portance(Math.PI, 0.7).souleve).toBeGreaterThan(portance(0, 0.7).souleve + 0.3);
    expect(portance(1, 0).souleve).toBeCloseTo(0);
  });
});

describe('cavalier', () => {
  it('assis, mains et pieds atteignent les plumes à toutes les phases du battement', () => {
    const base = { bodyX: 0, bodyZ: 0, lean: 0, bodyRoll: 0, sx: 1, sy: 1, hipsY: 0, hipsZ: 0, torsoY: 0, neckY: 0, wristLX: 0, wristLZ: 0, wristRX: 0, wristRZ: 0, footL: 0, footR: 0 };
    let pire = 0;
    for (let phase = 0; phase < 6.3; phase += 0.4) for (const tangage of [-0.35, 0, 0.35]) for (const roulis of [-0.6, 0, 0.6]) {
      const rig = buildRig();
      const T = { ...base };
      cavalierPose(T, { phase, force: 1, tangage, roulis, allure: 0.5, regard: 0 });
      applyJoints(rig.body, rig.bones, T);
      rig.root.updateMatrixWorld(true);
      pire = Math.max(pire, cavalierOs(rig, T, 1));
      for (const b of rig.bones) expect(Number.isFinite(b.quaternion.x)).toBe(true);
      const bassin = new THREE.Vector3().setFromMatrixPosition(rig.bones[0].matrixWorld);
      expect(bassin.y).toBeGreaterThan(0);
      expect(bassin.y).toBeLessThan(0.2);
    }
    expect(pire).toBeLessThan(0.08);
  });
});

// Le verrouillage de l'ennemi (gameplay/Verrou.js) avec la caméra, et le corps qui encaisse (entities/combat/encaisse.js)
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Verrou } from '../src/gameplay/Verrou.js';
import { CameraRig } from '../src/app/CameraRig.js';
import { Encaisse } from '../src/entities/combat/encaisse.js';

const ecart = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const joueur = (x = 0, z = 0, state = 'GUARD') => ({ pos: new THREE.Vector3(x, 0, z), vel: new THREE.Vector3(), loco: { state } });

describe('verrouillage de l’ennemi', () => {
  it('prend l’ennemi en combat à portée, le lâche plus loin, et ne dit rien au moteur sans lui', () => {
    const V = new Verrou();
    const P = joueur();
    const b = { x: 0, z: 12, enCombat: false };
    const I = {};
    V.update(P, b, 0.1).dire(I);
    expect([V.pris, I.vise, I.viseCoup]).toEqual([false, undefined, false]);
    b.enCombat = true;
    V.update(P, b, 0.1).dire(I);
    expect([V.pris, I.vise, I.viseCoup]).toEqual([true, 0, false]);
    b.z = 15; // entre les deux portées : il reste pris
    expect(V.update(P, b, 0.1).pris).toBe(true);
    b.z = 18;
    expect(V.update(P, b, 0.1).pris).toBe(false);
    b.z = 15;
    expect(V.update(P, b, 0.1).pris).toBe(false);
    b.z = 5;
    expect(V.update(P, b, 0.1, false).pris, 'menu ouvert').toBe(false);
  });

  it('fuir relâche la caméra ; se remettre en garde la reprend', () => {
    const V = new Verrou();
    const b = { x: 0, z: 6, enCombat: true };
    const P = joueur(0, 0, 'SPRINT');
    P.vel.z = -7;
    for (let i = 0; i < 60; i++) V.update(P, b, 1 / 60);
    expect(V.lache).toBe(true);
    expect(V.ferme).toBeLessThan(0.1);
    P.loco.state = 'GUARD';
    for (let i = 0; i < 60; i++) V.update(P, b, 1 / 60);
    expect(V.lache).toBe(false);
    expect(V.ferme).toBeGreaterThan(0.95);
  });

  it('on tourne autour de lui, il reste au milieu de l’image, à 30 comme à 120 images par seconde ; « Caméra stable » ne tourne pas', () => {
    for (const fps of [30, 60, 120]) {
      const rig = new CameraRig(new THREE.PerspectiveCamera(38, 1.6, 0.1, 500));
      const joue = (tourne, s) => {
        let pire = 0;
        for (let i = 0; i < s * fps; i++) {
          const a = (i / fps) * 0.6; // 2,4 m/s à 4 m
          rig.target.set(Math.sin(a) * 4, 0, Math.cos(a) * 4);
          rig.duel = { x: 0, y: 0, z: 0, d: 4, tourne, ferme: 1, cine: 0 };
          rig.update(1 / fps);
          if (i > fps) pire = Math.max(pire, Math.abs(ecart(Math.atan2(rig.focus.x, rig.focus.z) - rig.cur.yaw)));
        }
        return pire;
      };
      expect(joue(true, 4), `${fps} im/s`).toBeLessThan(0.3);
      const yaw = rig.yaw;
      joue(false, 1);
      expect(rig.yaw).toBe(yaw);
    }
  });

  it('un geste de caméra du joueur passe d’abord', () => {
    const rig = new CameraRig(new THREE.PerspectiveCamera(38, 1.6, 0.1, 500));
    rig.target.set(0, 0, 4);
    rig.focus.set(0, 0, 4);
    rig.rotate(1, 0);
    for (let i = 0; i < 20; i++) {
      rig.duel = { x: 0, y: 0, z: 0, d: 4, tourne: true, ferme: 1, cine: 0 };
      rig.update(1 / 60);
    }
    expect(rig.yaw).toBe(1);
  });
});

describe('le corps encaisse', () => {
  const joue = (fps, s, f = 1, cote = 1) => {
    const E = new Encaisse();
    E.frapper(f, cote, -0.6);
    const m = { vrille: 0, penche: 0 };
    for (let i = 0; i < s * fps; i++) {
      E.avancer(1 / fps);
      for (const k in m) if (Math.abs(E.x[k]) > Math.abs(m[k])) m[k] = E.x[k];
    }
    return { E, m };
  };
  it('part du côté de la lame et en arrière, d’autant plus que le coup est fort, puis revient au calme', () => {
    expect(joue(60, 1, 1, 1).m.vrille).toBeGreaterThan(0.2);
    expect(joue(60, 1, 1, -1).m.vrille).toBeLessThan(-0.2);
    expect(joue(60, 1).m.penche).toBeLessThan(-0.15);
    expect(joue(60, 1, 0.5).m.vrille).toBeLessThan(joue(60, 1, 1).m.vrille * 0.7);
    expect(joue(60, 4).E.calme).toBe(true);
  });
  it('même mouvement à 30, 60 et 120 images par seconde', () => {
    const r = [30, 60, 120].map((f) => joue(f, 0.4).E.x.vrille);
    expect(Math.max(...r) - Math.min(...r)).toBeLessThan(0.002);
  });
});

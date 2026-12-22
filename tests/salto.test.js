// Salto avant dans le vide (locomotion/salto.js) : déclenchement sur la vraie trajectoire, tour complet avant le sol,
// même geste à toute cadence, coupures (eau, réception, attaque, oiseau) sans à-coup sur le vrai personnage.
import * as THREE from 'three';
import { describe, it, expect, beforeAll } from 'vitest';
import { installCanvasStub } from './helpers/canvas.js';
import { createMotor, stepMotor, resetMotor, interpolate, projeterMotor, H } from '../src/entities/locomotion/motor.js';
import { angleSalto, volPrevu } from '../src/entities/locomotion/salto.js';

installCanvasStub();
let Character;
beforeAll(async () => { ({ Character } = await import('../src/entities/character/Character.js')); });

const TAU = Math.PI * 2;
const libre = (m, dx, dz, r, o) => Object.assign(o, { x: m.x + dx, z: m.z + dz, hit: false, frac: 1 });
const monde = (ground, extra = {}) => ({ surface: 'grass', slopeX: 0, slopeZ: 0, ground, sweep: libre, ...extra });
const falaise = (h, bord = 6) => monde((x, z) => (z < bord ? 0 : -h));
const va = (o = {}) => ({ dirX: 0, dirZ: 1, mag: 1, sprint: false, walk: false, jump: false, jumpHeld: false, roll: false, noSkid: false, swim: false, speed: 0, ...o });

/** Avance vers z +, saute à `saut` (m) ; appuie (s) : temps du bouton tenu. Rend le journal image par image. */
function essai(env, { saut = 5.6, appuie = 1, duree = 4, fps = 120, allure = {}, chaque = null, depart = 0 } = {}) {
  const m = createMotor();
  resetMotor(m, 0, 0, depart, 0);
  const J = [];
  let ta = -1;
  for (let i = 0; i < duree * fps; i++) {
    const t = i / fps;
    const it = va(allure);
    if (saut !== null && ta < 0 && m.z >= saut) { ta = t; it.jump = true; }
    it.jumpHeld = ta >= 0 && t - ta < appuie;
    chaque?.(m, it, t);
    stepMotor(m, it, env, 1 / fps);
    J.push({ t, state: m.state, u: m.saltoU, vit: m.saltoVit, sol: m.saltoSol, y: m.y, ground: m.grounded, ev: m.events.map((e) => e.type) });
    m.events.length = 0;
  }
  return { m, J, partis: J.reduce((n, j) => n + j.ev.filter((e) => e === 'salto').length, 0), max: Math.max(...J.map((j) => j.u)) };
}

describe('salto dans le vide : déclenchement', () => {
  it('part une seule fois en sautant d’une falaise, en marche, en course et au sprint', () => {
    for (const allure of [{ walk: true }, {}, { sprint: true }]) {
      const r = essai(falaise(15), { allure, duree: 7 });
      expect(r.partis, JSON.stringify(allure)).toBe(1);
      expect(r.max).toBeGreaterThan(1);
      expect(r.m.saltoU).toBe(0); // retombé
      expect(r.m.grounded).toBe(true);
    }
  });

  it('part en courant dans le vide sans sauter, pas en marchant', () => {
    expect(essai(falaise(15), { saut: null }).partis).toBe(1);
    expect(essai(falaise(15), { saut: null, allure: { walk: true }, duree: 7 }).partis).toBe(0);
  });

  it('part d’un saut sur place au bord, poussé vers le vide', () => {
    expect(essai(falaise(20, 0.6), { saut: 0, depart: 0 }).partis).toBe(1);
  });

  it('ne part ni sur le plat, ni d’une marche, ni d’un talus de 3 m, ni en pente', () => {
    for (const allure of [{}, { sprint: true }]) {
      expect(essai(monde(() => 0), { allure }).partis).toBe(0);
      for (const h of [0.4, 1, 2, 3]) expect(essai(falaise(h), { allure }).partis, `${h} m`).toBe(0);
      const pente = monde((x, z) => -0.7 * Math.max(0, z), { slopeZ: -0.7 });
      expect(essai(pente, { allure }).partis, 'pente de 35°').toBe(0);
    }
  });

  it('ne part pas par-dessus un trou franchi, en portant un objet, ou projeté par un coup', () => {
    const crevasse = monde((x, z) => (z > 6 && z < 6.5 ? -3 : 0));
    expect(essai(crevasse, { allure: { sprint: true } }).partis).toBe(0);
    expect(essai(falaise(15), { allure: { carry: true } }).partis).toBe(0);
    const m = createMotor();
    resetMotor(m, 0, 0, 5.9, 0);
    projeterMotor(m, 0, 1, 12, 8);
    for (let i = 0; i < 200; i++) stepMotor(m, va(), falaise(15), H);
    expect(m.saltoU).toBe(0);
  });

  it('l’eau compte comme le sol : 3 m au-dessus d’un lac profond, pas de salto ; 12 m, oui', () => {
    const lac = (h) => monde((x, z) => (z < 6 ? 0 : -h - 20), { niveau: (x, z) => (z < 6 ? 0 : -h) });
    expect(essai(lac(3), { duree: 1.3 }).partis).toBe(0);
    expect(essai(lac(12), { duree: 1.3 }).partis).toBe(1);
  });
});

describe('salto dans le vide : le tour', () => {
  it('se boucle avant le sol, de 6 à 60 m, bouton tenu ou relâché tôt', () => {
    for (const h of [6, 8, 12, 25, 60]) {
      for (const appuie of [1, 0.12]) {
        const { J, partis } = essai(falaise(h), { appuie, duree: 6 });
        if (h === 6 && !partis) continue; // trop court une fois le saut écourté
        expect(partis, `${h} m`).toBe(1);
        const vol = J.filter((j) => j.u > 0);
        expect(vol.at(-1).u, `${h} m, tenu ${appuie} s`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('de haut, il est ample ; près du sol, plus vif ; les jambes se préparent à la réception', () => {
    const duree = (h) => essai(falaise(h), { duree: 6 }).J.filter((j) => j.u > 0 && j.u < 1).length / 120;
    expect(duree(30)).toBeGreaterThan(0.85);
    expect(duree(5)).toBeLessThan(duree(30) - 0.1);
    const vol = essai(falaise(30), { duree: 6 }).J.filter((j) => j.u > 0);
    expect(vol.at(-1).sol).toBeGreaterThan(0.8);
    expect(vol.find((j) => j.u >= 1).sol).toBe(0);
  });

  it('fait un tour vers l’avant, sans vitesse aux deux bouts et sans jamais reculer', () => {
    let a = 0;
    for (let u = 0.001; u < 1; u += 0.001) {
      const b = angleSalto(u);
      expect(b).toBeGreaterThanOrEqual(a);
      expect(b - a).toBeLessThan(0.02);
      a = b;
    }
    expect(TAU - a).toBeLessThan(0.001);
    expect(angleSalto(1)).toBe(0);
    expect(angleSalto(0.004)).toBeLessThan(0.001);
  });

  it('même trajectoire et même tour à 30, 60 et 144 Hz', () => {
    const fin = [30, 60, 144].map((fps) => {
      const m = createMotor();
      resetMotor(m, 0, 0, 5.5, 0);
      m.v = 5;
      for (let i = 0; i < Math.round((fps * 2) / 3); i++) stepMotor(m, va({ jump: i === 0, jumpHeld: true }), falaise(30), 1 / fps);
      return { u: m.saltoU + m.saltoVit * m.acc, y: interpolate(m, {}).y };
    });
    for (const f of fin) {
      expect(f.u).toBeGreaterThan(0.4);
      expect(Math.abs(f.u - fin[0].u)).toBeLessThan(0.012);
      expect(Math.abs(f.y - fin[0].y)).toBeLessThan(0.15);
    }
  });

  it('la prévision tombe juste à 0,05 s près', () => {
    const m = createMotor();
    resetMotor(m, 0, 0, 5.9, 0);
    const env = falaise(10);
    m.v = 5;
    stepMotor(m, va({ jump: true, jumpHeld: true }), env, H);
    const { temps, vide } = volPrevu(m, env);
    let t = 0;
    while (!m.grounded) { stepMotor(m, va({ jumpHeld: true }), env, H); t += H; }
    expect(Math.abs(t - temps)).toBeLessThan(0.05);
    expect(vide).toBeGreaterThan(9);
  });
});

// Le vrai personnage, suivi image par image : rotation de chaque os, tour complet et place du corps
const ZERO = new THREE.Vector3();
function joue(env, { fps = 120, duree = 3, saut = 5.6, coupe = null, allure = {} } = {}) {
  const c = new Character();
  const m = createMotor();
  resetMotor(m, 0, 0, 3, 0);
  const pos = new THREE.Vector3();
  const loco = {};
  const vue = {};
  const Q = new THREE.Quaternion();
  const avant = c.bones.map(() => new THREE.Quaternion());
  const r = { os: 0, quand: '', tour: 0, boite: 0, images: [], c, m };
  let spin = 0;
  let centre = null;
  let saute = false;
  let I0 = null;
  for (let i = 0; i < duree * fps; i++) {
    const it = va({ ...allure, jumpHeld: true });
    if (!saute && m.z >= saut) saute = it.jump = true;
    coupe?.(m, it, c);
    stepMotor(m, it, env, 1 / fps);
    m.events.length = 0;
    interpolate(m, vue);
    pos.set(vue.x, vue.y, vue.z);
    const tard = H - m.acc;
    for (const k in m) if (typeof m[k] !== 'object') loco[k] = m[k];
    Object.assign(loco, { state: it.swim ? 'SWIM' : m.state, swim: it.swim, phase: 0, stride: 1.3, surface: 'grass', interp: m.acc / H, tuning: m.T, rollT: m.state === 'ROLL' ? Math.min(1, m.t / m.T.rollTime) : 0,
      saltoU: m.saltoU > 0 ? Math.max(1e-6, m.saltoU - m.saltoVit * tard) : 0, sol: (x, z) => env.ground(x, z) - pos.y });
    c.update(1 / fps, 0.5, { loco, facing: vue.heading, vel: ZERO, turnRate: 0, pos });
    c.root.position.set(0, 0, 0);
    c.root.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    c.bones[1].getWorldPosition(p);
    if (I0 !== null) {
      const ds = Math.abs(Math.atan2(Math.sin(c.spinCur - spin), Math.cos(c.spinCur - spin)));
      if ((loco.saltoU > 0 || c.tourReste) && ds * fps > r.tour) r.tour = ds * fps;
      if (loco.saltoU > 0 || c.tourReste) r.boite = Math.max(r.boite, p.distanceTo(centre) * fps);
      if (loco.saltoU > 0) c.bones.forEach((b, n) => {
        const a = Q.copy(b.quaternion).angleTo(avant[n]) * fps;
        if (a > r.os) { r.os = a; r.quand = `os ${n}, u ${loco.saltoU.toFixed(2)}`; }
      });
    }
    c.bones.forEach((b, n) => avant[n].copy(b.quaternion));
    r.images.push({ u: loco.saltoU, spin: c.spinCur, state: loco.state, reste: c.tourReste, y: p.y });
    spin = c.spinCur;
    centre = p;
    I0 = i;
  }
  return r;
}

describe('salto dans le vide : sur le personnage', () => {
  it('fait un tour entier et se rouvre droit, sans à-coup, à 30, 60, 120 et 240 Hz', () => {
    for (const fps of [30, 60, 120, 240]) {
      const r = joue(falaise(30), { fps });
      const vol = r.images.filter((i) => i.u > 0 && i.u < 1);
      if (process.env.MESURE) console.log(fps, 'Hz : tour', r.tour.toFixed(1), 'os', r.os.toFixed(1), r.quand, 'bassin', r.boite.toFixed(1));
      expect(Math.max(...vol.map((i) => i.spin)), `${fps} Hz`).toBeGreaterThan(5.5);
      expect(r.images.filter((i) => i.u >= 1).every((i) => i.spin === 0)).toBe(true);
      expect(r.tour, `tour à ${fps} Hz`).toBeLessThan(15); // rad/s
      expect(r.os, `${r.quand} à ${fps} Hz`).toBeLessThan(17); // rad/s
      expect(r.boite, `bassin à ${fps} Hz`).toBeLessThan(6); // m/s autour de la trajectoire
    }
  });

  it('se finit vers l’avant quand l’eau, une attaque ou l’oiseau le coupe, puis le corps est droit', () => {
    const coupures = {
      eau: (m, it) => { if (it.coupe) it.swim = true; },
      attaque: (m, it) => { if (it.coupe) it.attack = true; },
      oiseau: (m, it, c) => { if (it.coupe) c.setPose('freefall'); },
    };
    for (const [nom, f] of Object.entries(coupures)) {
      for (const seuil of [0.15, 0.4, 0.55, 0.8]) {
        let fait = false;
        const r = joue(falaise(40), { fps: 60, duree: 1.9, coupe: (m, it, c) => {
          fait ||= m.saltoU > seuil;
          it.coupe = fait;
          f(m, it, c);
        } });
        expect(fait).toBe(true);
        expect(r.tour, `${nom} à ${seuil}`).toBeLessThan(18);
        expect(Math.abs(r.images.at(-1).spin), `${nom} à ${seuil}`).toBeLessThan(1e-6);
        expect(r.images.at(-1).reste).toBe(0);
      }
    }
  });

  it('un sol qui surgit en plein tour : la roulade de réception prend la suite sans saut de rotation', () => {
    let y = -40;
    const env = monde((x, z) => (z < 6 ? 0 : y), {});
    const r = joue(env, { duree: 2, allure: { sprint: true }, coupe: (m) => { if (m.saltoU > 0.5 && y < -20) y = m.y - 0.05; } });
    expect(r.images.some((i) => i.state === 'ROLL' || i.state === 'LAND')).toBe(true);
    expect(r.tour).toBeLessThan(28); // la roulade seule tourne à 18 rad/s, plus la fin du tour
    expect(Math.abs(r.images.at(-1).spin)).toBeLessThan(1e-6);
  });

  it('un saut ordinaire garde sa pose d’avant', () => {
    const r = joue(monde(() => 0), { duree: 2 });
    expect(r.images.every((i) => i.u === 0 && i.spin === 0)).toBe(true);
  });
});

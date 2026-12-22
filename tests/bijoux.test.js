// Bijoux du joueur (22/12/2026) : anneaux d'oreille à balancier et bracelet tressé, mis et teints dans l'onglet « Tenue ».
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';
import { defaultAvatar, sanitizeAvatar, sanitizeWardrobe, STARTER, BIJOU_COLORS, BIJOU_NAMES } from '../src/entities/character/avatar.js';
import { anneauGeometry, ANNEAU } from '../src/models/personnage/accessoires/bijoux.js';
import { buildAvatarGeometry, GABARIT } from '../src/models/personnage/index.js';
import { CATS_TENUE, TENUES, casesTenue, porter, teindre, palette, nomCouleur } from '../src/ui/tenueLogic.js';

installCanvasStub();
const { balancer, BALANCE } = await import('../src/entities/character/boucles.js');

// le pendule accroché à un point qui bouge selon f(t) ; rend le plus grand écart à la verticale (rad)
function ecart(f, { ips = 60, duree = 4, depuis = 0 } = {}) {
  const a = f(0);
  const [p, v] = [a.clone().add(new THREE.Vector3(0, -BALANCE.L, 0)), new THREE.Vector3()];
  const dt = 1 / 240;
  let max = 0;
  for (let i = 1; i <= duree * 240; i++) {
    balancer(p, v, f(i * dt), dt);
    if (i * dt > depuis) max = Math.max(max, p.clone().sub(f(i * dt)).angleTo(new THREE.Vector3(0, -1, 0)));
  }
  return max;
}

describe('bijoux du joueur', () => {
  it('l’anneau pend droit à l’arrêt, se balance à la course et se calme ensuite', () => {
    expect(ecart(() => new THREE.Vector3())).toBeLessThan(0.01);
    const course = (t) => new THREE.Vector3(0.02 * Math.sin(t * 9.7), 0.05 * Math.sin(t * 19.5), 6 * t);
    const e = ecart(course, { depuis: 1 });
    expect(e).toBeGreaterThan(0.12);
    expect(Number.isFinite(e)).toBe(true);
    expect(ecart((t) => (t < 1 ? course(t) : course(1)), { depuis: 3 })).toBeLessThan(0.05);
  });

  it('l’anneau est percé en haut et descend sous le lobe', () => {
    const g = anneauGeometry('#e3b341', true);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    expect(max.y).toBeLessThan(0.006);
    expect(min.y).toBeLessThan(-2 * ANNEAU.R);
    expect(max.x - min.x).toBeCloseTo(2 * ANNEAU.R + 0.005, 2);
  });

  it('le bracelet ajoute un tour au poignet gauche, pour chaque haut', () => {
    for (const top of ['tshirt', 'pull', 'gilet', 'robe']) {
      const av = { ...defaultAvatar(), top, accessory: null };
      const [sans, avec] = [av, { ...av, wrist: 'bracelet' }].map((a) => buildAvatarGeometry(a, true));
      const n = (g) => g.attributes.position.count;
      expect(n(avec)).toBeGreaterThan(n(sans));
      expect(n(avec) - n(sans)).toBeLessThan(3 * 4500);
      const p = avec.attributes.position;
      let trouve = 0;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) / 1 + GABARIT.REST[4][0] * -1) < 0.06 && p.getY(i) > 0.62 && p.getY(i) < 0.71) trouve++;
      expect(trouve).toBeGreaterThan(500);
    }
  });

  it('rien par défaut, offerts, gardés par la sauvegarde ; une valeur inconnue est écartée', () => {
    const d = defaultAvatar();
    expect([d.ears, d.wrist]).toEqual([null, null]);
    for (const k of ['anneaux', 'anneau', 'bracelet']) expect(sanitizeWardrobe([], d)).toContain(k);
    const mis = { ...d, ears: 'anneau', earsColor: 1, wrist: 'bracelet', wristColor: 5 };
    expect(sanitizeAvatar(JSON.parse(JSON.stringify(mis)))).toEqual(mis);
    expect(sanitizeAvatar({ ...d, ears: 'bob', earsColor: 99, wrist: 3 })).toMatchObject({ ears: null, earsColor: 0, wrist: null });
    const vieux = { ...d };
    for (const k of ['ears', 'earsColor', 'wrist', 'wristColor']) delete vieux[k];
    expect(sanitizeAvatar(vieux)).toEqual(d);
  });

  it('onglet « Tenue » : deux rayons, « Rien », couleurs de bijou ; une tenue toute prête n’y touche pas', () => {
    expect(BIJOU_NAMES.length).toBe(BIJOU_COLORS.length);
    const av = defaultAvatar();
    for (const [slot, n] of [['ears', 3], ['wrist', 2]]) {
      expect(CATS_TENUE.some((c) => c.id === slot)).toBe(true);
      const cases = casesTenue(slot, av, STARTER);
      expect([cases.length, cases[0].piece, cases[0].porte]).toEqual([n, null, true]);
      expect(palette(slot)).toBe(BIJOU_COLORS);
      expect(nomCouleur(slot, 1)).toBe('argent');
      const mis = porter(av, cases[1]);
      expect(mis[slot]).toBe(cases[1].piece);
      expect(teindre(mis, cases[1], -1)[`${slot}Color`]).toBe(BIJOU_COLORS.length - 1);
      for (const t of TENUES) expect(porter(mis, { tenue: t })[slot]).toBe(mis[slot]);
    }
  });
});

// Carte 3D (M) : caméra de la vue d'oiseau (src/carte3d/trajet.js).
import { describe, expect, it } from 'vitest';
import { CARTE, etatInitial, poseCarte, entre, spherique, borner, deplacer, glisser, tourner, zoomer, doux } from '../src/carte3d/trajet.js';

const proche = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// caméra de jeu typique : 17 m derrière le joueur, un peu au-dessus
const jeu = { pos: { x: 110, y: 31, z: -500 + 15 }, vise: { x: 110, y: 24.6, z: -500 } };
const BOUNDS = { minX: -3000, maxX: 3200, minZ: -3400, maxZ: 1200 };

describe('carte 3D : caméra', () => {
  it('la vue d\'oiseau est au-dessus de la cible, à l\'altitude et à l\'inclinaison voulues', () => {
    const e = etatInitial(100, -400, 0.7);
    const p = poseCarte(e);
    expect(proche(p.pos.y, CARTE.altitude, 1e-6)).toBe(true);
    const s = spherique(p);
    expect(proche(s.inclinaison, CARTE.inclinaison)).toBe(true);
    expect(proche(s.azimut, 0.7)).toBe(true);
  });

  it('la montée part exactement de la caméra de jeu et arrive exactement sur la carte', () => {
    const fin = poseCarte(etatInitial(110, -500, spherique(jeu).azimut));
    const a = entre(jeu, fin, 0);
    const b = entre(jeu, fin, 1);
    expect(dist(a.pos, jeu.pos)).toBeLessThan(1e-6);
    expect(dist(a.vise, jeu.vise)).toBeLessThan(1e-6);
    expect(dist(b.pos, fin.pos)).toBeLessThan(1e-6);
    expect(dist(b.vise, fin.vise)).toBeLessThan(1e-6);
  });

  it('la trajectoire est continue, sans saut, et monte sans jamais redescendre', () => {
    // sol plat à la hauteur du joueur sous la cible
    const fin = poseCarte(etatInitial(110, -500, spherique(jeu).azimut), () => 24.6);
    let avant = entre(jeu, fin, 0);
    const pas = 1 / 96; // 1,6 s à 60 images/s
    let pire = 0;
    for (let t = pas; t <= 1 + 1e-9; t += pas) {
      const p = entre(jeu, fin, t);
      pire = Math.max(pire, dist(p.pos, avant.pos));
      expect(p.pos.y).toBeGreaterThanOrEqual(avant.pos.y - 1e-6);
      avant = p;
    }
    // au plus environ 40 m par image, au plus fort de la montée (1 100 m en 1,6 s)
    expect(pire).toBeLessThan(45);
  });

  it('la descente est la montée à l\'envers (retour exact à la caméra de jeu)', () => {
    const haut = poseCarte(etatInitial(400, -900, 2.1));
    const d = entre(haut, jeu, 1);
    expect(dist(d.pos, jeu.pos)).toBeLessThan(1e-6);
    expect(dist(d.vise, jeu.vise)).toBeLessThan(1e-6);
  });

  it('l\'azimut prend le plus court chemin (pas de tour complet)', () => {
    const a = poseCarte(etatInitial(0, 0, 3.0));
    const b = poseCarte(etatInitial(0, 0, -3.0));
    const m = spherique(entre(a, b, 0.5));
    expect(Math.abs(Math.abs(m.azimut) - Math.PI)).toBeLessThan(0.01);
  });

  it('bornes : altitude, inclinaison et cible dans l\'emprise (plus la marge)', () => {
    const e = borner({ cx: 99999, cz: -99999, azimut: 9, inclinaison: 3, altitude: 1 }, BOUNDS);
    expect(e.altitude).toBe(CARTE.altMin);
    expect(e.inclinaison).toBe(CARTE.inclMax);
    expect(e.cx).toBe(BOUNDS.maxX + CARTE.marge);
    expect(e.cz).toBe(BOUNDS.minZ - CARTE.marge);
    expect(Math.abs(e.azimut)).toBeLessThanOrEqual(Math.PI);
    expect(zoomer({ ...e, altitude: 4000 }, 10).altitude).toBe(CARTE.altMax);
    expect(tourner({ ...e }, 0, -9).inclinaison).toBe(CARTE.inclMin);
  });

  it('la caméra ne passe jamais sous le relief', () => {
    // montagne de 1 400 m sous la caméra, cible au bord de la mer
    const sol = (x, z) => (Math.hypot(x - 0, z - 700) < 400 ? 1400 : 0);
    const e = etatInitial(0, 0, 0);
    const p = poseCarte(e, sol);
    expect(p.pos.y).toBeGreaterThanOrEqual(sol(p.pos.x, p.pos.z) + CARTE.garde);
    // la mer compte pour 0 : sol négatif sous l'eau
    const q = poseCarte(e, () => -16);
    expect(q.vise.y).toBe(0);
  });

  it('avancer va vers le haut de l\'écran, quel que soit l\'azimut ; la vitesse suit l\'altitude', () => {
    for (const az of [0, 1, -2, 3]) {
      const e = etatInitial(0, 0, az);
      const p0 = poseCarte(e).pos;
      deplacer(e, 0, 0.1);
      // la cible s'éloigne de la caméra (va vers l'avant de l'écran)
      const d0 = Math.hypot(p0.x - 0, p0.z - 0);
      expect(Math.hypot(p0.x - e.cx, p0.z - e.cz)).toBeGreaterThan(d0);
    }
    const bas = deplacer({ ...etatInitial(0, 0), altitude: 100 }, 1, 0);
    const haut = deplacer({ ...etatInitial(0, 0), altitude: 1000 }, 1, 0);
    expect(Math.hypot(haut.cx, haut.cz)).toBeCloseTo(Math.hypot(bas.cx, bas.cz) * 10, 6);
  });

  it('glisser à la souris : le sol suit le pointeur (glisser vers le bas = la cible part vers le haut de l\'écran)', () => {
    const e = etatInitial(0, 0, 0);
    glisser(e, 0, 100, 900, 38);
    // azimut 0 : la caméra est au sud (+Z), le haut de l'écran est le nord (−Z)
    expect(e.cz).toBeLessThan(0);
    const f = etatInitial(0, 0, 0);
    glisser(f, 100, 0, 900, 38);
    expect(f.cx).toBeLessThan(0);
  });

  it('la courbe douce part et arrive sans vitesse', () => {
    expect(doux(0)).toBe(0);
    expect(doux(1)).toBe(1);
    expect(doux(0.01)).toBeLessThan(0.001);
    expect(1 - doux(0.99)).toBeLessThan(0.001);
  });
});

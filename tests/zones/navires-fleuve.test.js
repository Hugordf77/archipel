// Navires simples du fleuve (essai du 22/12/2026 : src/world/fleuve/) : à flot sur toute leur longueur, espacés, loin du port
// et des manoirs posés dans l'eau, sans bâtiment, et assez légers pour être nombreux.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from '../helpers/canvas.js';
import { COUCHE } from '../../src/world/edition/terrain.js';
import { ARCHIPEL } from '../../src/world/archipel.js';
import { buildPlan, buildPlanMer } from '../../src/world/islands/gen/plan.js';
import { sectionsMer } from '../../src/world/islands/gen/mer.js';
import { bilinear } from '../../src/world/islands/gen/grid.js';
import { PORT } from '../../src/world/depart.js';
import { FLOTTE, NAVIRES, PIECES, GABARIT, LIBRES, placer, cercles, dansNavire } from '../../src/world/fleuve/navires.js';
import { piece, FlotteFleuve } from '../../src/world/fleuve/FlotteFleuve.js';

installCanvasStub();

const points = (n, pas = 6) => {
  const [s, c] = [Math.sin(n.cap), Math.cos(n.cap)];
  const out = [];
  for (let l = -GABARIT.arriere; l <= GABARIT.avant; l += pas) {
    for (const d of [-GABARIT.demi, 0, GABARIT.demi]) out.push([n.x + (s * l + c * d) * n.ech, n.z + (c * l - s * d) * n.ech]);
  }
  return out;
};

describe('navires simples du fleuve', () => {
  it('sont nombreux, espacés, proue vers l’aval, loin du port et des manoirs', () => {
    const L = placer();
    expect(L.length).toBeGreaterThanOrEqual(15);
    expect(placer()).toEqual(L);
    L.forEach((a, i) => {
      expect(Math.sin(a.cap)).toBeLessThan(0); // vers l'ouest
      for (const b of L.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(60);
      for (const [x, z] of points(a)) {
        for (const [lx, lz, r] of LIBRES) expect(Math.hypot(x - lx, z - lz)).toBeGreaterThan(r - 4);
        expect(Math.hypot(x - PORT.x, z - PORT.z)).toBeGreaterThan(35);
      }
    });
  });

  it('flottent : assez d’eau sous toute la coque', () => {
    const tous = placer().flatMap((n) => points(n).map(([x, z]) => ({ x, z, n })));
    const sol = tous.map(() => -Infinity);
    const lire = (p, cx, cz, demi) => tous.forEach(({ x, z }, q) => {
      if (Math.abs(x - cx) > demi || Math.abs(z - cz) > demi) return;
      sol[q] = Math.max(sol[q], bilinear(p.H, p.n, (x - cx + p.ext) / p.s, (z - cz + p.ext) / p.s));
    });
    for (const d of ARCHIPEL.islands) if (tous.some(({ x, z }) => Math.hypot(x - d.x, z - d.z) < d.r * 1.3)) {
      const p = buildPlan(d, COUCHE);
      lire(p, d.x, d.z, p.ext - 4);
    }
    for (const d of sectionsMer(COUCHE)) if (tous.some(({ x, z }) => Math.abs(x - d.x) <= 256 && Math.abs(z - d.z) <= 256)) lire(buildPlanMer(d, COUCHE), d.x, d.z, 256);
    const talons = tous.filter(({ n }, q) => sol[q] > -(FLOTTE.flottaison - 2.6) * n.ech - 0.4).map(({ x, z }) => [Math.round(x), Math.round(z)]);
    expect(talons).toEqual([]);
  }, 60000);

  it('n’ont aucun bâtiment, et une version légère au loin', () => {
    expect([...new Set(PIECES.map((e) => e.t))].sort()).toEqual(['navire_coque', 'navire_mat']);
    const tri = [0, 1].map((v) => PIECES.reduce((s, e) => {
      const g = piece(e, v);
      return s + (g.index ? g.index.count : g.attributes.position.count) / 3;
    }, 0));
    expect(tri[0]).toBeLessThan(13000);
    expect(tri[1]).toBeLessThan(5000);
  });

  it('s’affichent à l’approche : version complète de près, légère au loin, une géométrie partagée par version', () => {
    const f = new FlotteFleuve({ root: new THREE.Group(), material: new THREE.MeshBasicMaterial() });
    const n = NAVIRES[0];
    if (!n) return; // essai retiré (FLOTTE.active : false)
    f.update(0.016, n.x + 9000, n.z);
    expect(f.navires.some((b) => b.m.visible)).toBe(false);
    for (let i = 0; i < 20; i++) f.update(0.016, n.x + 30, n.z);
    expect(f.navires.every((b) => b.m.visible)).toBe(true);
    expect(f.navires[0].m.geometry).toBe(f.geos[0]);
    expect(f.navires.at(-1).m.geometry).toBe(f.geos[1]);
    expect(new Set(f.navires.map((b) => b.m.geometry)).size).toBe(2);
    expect(Math.abs(f.navires[0].m.position.y)).toBeLessThan(0.2);
  });

  it('arrêtent le bateau du joueur et les nageurs', () => {
    const n = placer()[0];
    if (FLOTTE.active) {
      expect(dansNavire(n.x, n.z)).toBe(true);
      expect(dansNavire(n.x + 40, n.z + 40)).toBe(false);
    }
    for (const o of cercles(n)) expect(o.r).toBeLessThanOrEqual(4);
  });
});

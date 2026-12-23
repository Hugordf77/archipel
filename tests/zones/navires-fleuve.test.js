// Navires médiévaux du fleuve (src/world/fleuve/) : à flot sur toute leur longueur, espacés, loin du port et des manoirs posés
// dans l'eau, jamais deux pareils côte à côte, assez légers pour être nombreux, et leurs contours suivent la coque dessinée.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from '../helpers/canvas.js';
import { COUCHE } from '../../src/world/edition/terrain.js';
import { ARCHIPEL } from '../../src/world/archipel.js';
import { buildPlan, buildPlanMer } from '../../src/world/islands/gen/plan.js';
import { sectionsMer } from '../../src/world/islands/gen/mer.js';
import { bilinear } from '../../src/world/islands/gen/grid.js';
import { PORT } from '../../src/world/depart.js';
import { BOUTS, FLOTTE, GABARIT, LIBRES, LONGUEUR, NAVIRES, cercles, dansNavire, ecarter, naviguer, placer } from '../../src/world/fleuve/navires.js';
import { obstacleAt, obstacleCount } from '../../src/world/navigation.js';
import { FlotteFleuve } from '../../src/world/fleuve/FlotteFleuve.js';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NaviresMedievaux, PORTS, matieres, niveauA } from '../../src/world/fleuve/NaviresMedievaux.js';

installCanvasStub();

const points = (n, pas = 6) => {
  const [s, c] = [Math.sin(n.cap), Math.cos(n.cap)];
  const out = [];
  // la coque dans l'eau ; le beaupré et le dragon passent au-dessus
  for (let l = -15; l <= 12; l += pas) for (const d of l > 8 ? [-1.5, 0, 1.5] : [-4.8, 0, 4.8]) out.push([n.x + (s * l + c * d) * n.ech, n.z + (c * l - s * d) * n.ech]);
  return out;
};
// deux coques se touchent-elles ? (trois disques chacune)
const disques = (n) => [-10, 0, 10, 17].map((l) => [n.x + Math.sin(n.cap) * l, n.z + Math.cos(n.cap) * l, l === 17 ? 2 : 6]);
const ecartCoques = (a, b) => Math.min(...disques(a).flatMap(([x, z, r]) => disques(b).map(([u, v, q]) => Math.hypot(x - u, z - v) - r - q)));

describe('navires du fleuve : route', () => {
  it('avancent, disparaissent à un bout et réapparaissent à l’autre', () => {
    const n = placer()[0];
    const tour = LONGUEUR / FLOTTE.vitesse;
    let [px, pz, sauts, chemin] = [n.x, n.z, 0, 0];
    for (let t = 1; t <= tour; t++) {
      const { fondu } = n;
      naviguer(n, t);
      const pas = Math.hypot(n.x - px, n.z - pz);
      if (pas > 20) {
        sauts++;
        expect(Math.max(fondu, n.fondu)).toBeLessThan(0.06); // le saut d'un bout à l'autre ne se voit pas
      } else {
        chemin += pas;
        expect(pas).toBeLessThan(FLOTTE.vitesse * 1.6);
        expect(pas).toBeGreaterThan(FLOTTE.vitesse * 0.5);
      }
      expect(Math.abs(n.courbe)).toBeLessThan(1 / 45); // pas de virage plus serré qu'un vrai navire
      [px, pz] = [n.x, n.z];
    }
    expect(sauts).toBe(1);
    expect(chemin).toBeGreaterThan(LONGUEUR * 0.95);
    for (const [x, z] of BOUTS) expect(Math.hypot(x - PORT.x, z - PORT.z)).toBeGreaterThan(1200); // loin du village
  });

  it('ne se touchent jamais, et laissent libres le port et les manoirs', () => {
    const L = placer();
    expect(placer()).toEqual(L);
    expect(L.length).toBeGreaterThanOrEqual(19);
    let [coques, port] = [Infinity, Infinity];
    for (let t = 0; t < LONGUEUR / FLOTTE.vitesse; t += 9) {
      for (const n of L) naviguer(n, t);
      for (const a of L) {
        if (a.fondu === 0) continue;
        for (const [x, z] of points(a)) {
          for (const [lx, lz, r] of LIBRES) expect(Math.hypot(x - lx, z - lz)).toBeGreaterThan(r - 4);
          port = Math.min(port, Math.hypot(x - PORT.x, z - PORT.z));
        }
        for (const b of L) if (b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 60) coques = Math.min(coques, ecartCoques(a, b));
      }
    }
    expect(port).toBeGreaterThan(35);
    expect(coques).toBeGreaterThan(5);
  }, 30000);

  it('flottent : assez d’eau sous toute la coque, sur chaque voie et d’un bout à l’autre', () => {
    const tous = [];
    const n = { ech: FLOTTE.echelle[1], phase: 0, s0: 0 };
    for (const voie of FLOTTE.voies) for (let s = 0; s < LONGUEUR; s += 15) {
      naviguer(Object.assign(n, { voie, s0: s }), 0);
      for (const [x, z] of points(n)) tous.push({ x, z });
    }
    for (const m of placer().filter((k) => k.mouille)) for (const [x, z] of points(m)) tous.push({ x, z });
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
    const talons = new Set(tous.filter((_, q) => sol[q] > -FLOTTE.flottaison * FLOTTE.echelle[1] - 0.4).map(({ x, z }) => `${Math.round(x / 10) * 10} ${Math.round(z / 10) * 10}`));
    expect([...talons]).toEqual([]);
  }, 90000);

  it('ne se ressemblent pas : deux voisins ont deux gréements, et le même navire ne revient qu’à 800 m', () => {
    const enRoute = placer().filter((n) => !n.mouille);
    enRoute.forEach((a, i) => {
      expect(PORTS).toContain(a.port);
      const suivant = enRoute[(i + 1) % enRoute.length];
      expect(suivant.port).not.toBe(a.port);
      for (let k = 1; k < 8; k++) {
        const b = enRoute[(i + k) % enRoute.length];
        expect([b.port, b.teinte]).not.toEqual([a.port, a.teinte]);
      }
    });
    for (const m of placer().filter((n) => n.mouille)) expect(m.port).toBe('serree');
  });

  it('arrêtent le bateau du joueur et les nageurs, où qu’ils soient rendus', () => {
    const f = new FlotteFleuve({ root: new THREE.Group() });
    f.medievaux.charger = () => {};
    const avant = obstacleCount();
    for (let t = 0; t < 40; t++) f.update(1, 9e4, 9e4);
    expect(obstacleCount()).toBe(avant);
    for (const n of NAVIRES.filter((k) => k.fondu > 0.5)) {
      const [s, c] = [Math.sin(n.cap), Math.cos(n.cap)];
      const lieu = (l, d) => [n.x + (s * l + c * d) * n.ech, n.z + (c * l - s * d) * n.ech];
      const la = (l, d) => dansNavire(...lieu(l, d));
      expect([la(0, 0), la(-15, 0), la(15, 0), la(0, 5), la(-15, 2.5)]).toEqual([true, true, true, true, true]);
      expect([la(0, 6), la(-17, 0), la(18, 0), la(13, 3)]).toEqual([false, false, false, false]);
      for (const o of cercles(n)) expect(o.r).toBeLessThanOrEqual(4);
      // un bateau touché est poussé vers le bord le plus proche
      for (const d of [4, -4]) {
        const [x, z] = lieu(2, d);
        const [ex, ez] = ecarter(x, z);
        expect(dansNavire(x + ex * 3, z + ez * 3)).toBe(false);
      }
      expect(ecarter(...lieu(0, 9))).toBe(null);
    }
    // les cercles suivent un navire proche, puis disparaissent
    const n = NAVIRES.find((k) => !k.mouille && k.fondu === 1);
    f.update(0.016, n.x + 20, n.z);
    expect(obstacleCount()).toBeGreaterThan(avant);
    expect(obstacleAt(n.x, n.z)).not.toBe(null);
    const [x0, z0] = [n.x, n.z];
    for (let t = 0; t < 60; t++) f.update(1, n.x + 20, n.z);
    expect(Math.hypot(n.x - x0, n.z - z0)).toBeGreaterThan(100);
    expect(obstacleAt(n.x, n.z)).not.toBe(null);
    f.update(0.016, 9e4, 9e4);
    expect(obstacleCount()).toBe(avant);
  });
});

describe('navires médiévaux', () => {
  const charger = () => {
    const b = readFileSync('public/modeles/navire/navire.glb');
    return new Promise((ok, non) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', ok, non));
  };
  const carte = () => new THREE.Texture();
  const cartes = () => ({ bois: { couleur: carte(), relief: carte(), masques: carte() }, decor: { couleur: carte(), relief: carte(), masques: carte() } });

  it('trouvent leurs morceaux dans le shader commun', () => {
    const m = matieres(cartes());
    expect(Object.keys(m).sort()).toEqual(['flammes', 'navire', 'navire_decor', 'navire_lanterne', 'navire_toile']);
    expect(m.navire_toile.vertexShader).toContain('aSouffle');
    expect(m.flammes.vertexShader).toContain('aPivot');
  });

  it('changent de niveau sans aller et venir', () => {
    expect([10, 59, 100, 249, 1000, 3000].map((d) => niveauA(d, 3))).toEqual([0, 0, 1, 1, 2, 3]);
    expect(niveauA(64, 0)).toBe(0);
    expect(niveauA(64, 1)).toBe(1);
  });

  it('tiennent dans le budget de triangles, à flot, et partagent leurs géométries', async () => {
    const f = new NaviresMedievaux({ root: new THREE.Group() });
    f.installer((await charger()).scene, matieres(cartes()));
    const objet = new THREE.Object3D();
    const compter = (navires, ombre) => {
      f.update(navires);
      return f.lots.filter((l) => l.m.visible && (l.niv < 0) === ombre).reduce((s, l) => s + (l.m.geometry.index.count / 3) * l.m.count, 0);
    };
    for (const port of PORTS) {
      for (const [d, max] of [[20, 60000], [150, 15000], [800, 2000]]) {
        const t = compter([{ objet, d, port, teinte: [1, 1, 1], niv: 3 }], false);
        expect(t).toBeGreaterThan(max * 0.8);
        expect(t).toBeLessThanOrEqual(max);
      }
    }
    expect(compter([{ objet, d: 800, port: 'gonflee', teinte: [1, 1, 1], niv: 3 }], true)).toBe(0);
    // chaque pièce a sa matière : dragon, toile, flammes et lanternes ne sont pas en bois
    expect(f.lots.filter((l) => l.niv === 0).map((l) => l.m.name).sort()).toEqual([
      'coque_0-navire', 'coque_0-navire_decor', 'coque_0-navire_lanterne', 'flammes_0-flammes',
      ...PORTS.flatMap((p) => [`mature_${p}_0-navire`, `mature_${p}_0-navire_toile`]),
    ].sort());
    // deux navires pareils : un seul tracé par matière
    const un = { objet, d: 20, port: 'gonflee', teinte: [1, 1, 1], niv: 0 };
    f.update([un, { ...un }]);
    expect(f.lots.filter((l) => l.m.visible && l.niv === 0).every((l) => l.m.count === 2)).toBe(true);
    // vraie grandeur : quille à 2 m sous l'eau, 21 m de mât au-dessus de la quille, proue vers +Z
    const b = new THREE.Box3();
    for (const l of f.lots.filter((k) => k.niv === 0)) {
      l.m.geometry.computeBoundingBox();
      b.union(l.m.geometry.boundingBox);
      expect(Array.from(l.m.geometry.attributes.position.array).every(Number.isFinite)).toBe(true);
    }
    expect(b.min.y).toBeGreaterThan(-3);
    expect(b.min.y).toBeLessThan(-1.9);
    expect(b.max.y).toBeCloseTo(19.3, 0);
    expect(b.max.z).toBeGreaterThan(-b.min.z);
    expect(-b.min.z).toBeLessThanOrEqual(GABARIT.arriere);
    expect(b.max.z).toBeLessThanOrEqual(GABARIT.avant);
    // tirant d'eau de la coque (l'ancre mouillée du navire aux voiles serrées descend plus bas)
    const coque = f.lots.filter((l) => l.niv === 0 && l.m.name.startsWith('coque')).map((l) => -l.m.geometry.boundingBox.min.y);
    expect(Math.max(...coque)).toBeLessThan(FLOTTE.flottaison + 0.1);
    // au ras de l'eau, la coque dessinée tient dans les cercles des nageurs, qui ne débordent guère
    const ronds = cercles({ x: 0, z: 0, cap: 0, ech: 1 });
    const pos = f.lots.find((l) => l.m.name === 'coque_0-navire').m.geometry.attributes.position;
    let dehors = 0;
    const large = new Map();
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < -0.3 || pos.getY(i) > 0.6) continue;
      const [x, z] = [pos.getX(i), pos.getZ(i)];
      dehors = Math.max(dehors, Math.min(...ronds.map((o) => Math.hypot(x - o.x, z - o.z) - o.r)));
      large.set(Math.round(z), Math.max(large.get(Math.round(z)) ?? 0, Math.abs(x)));
    }
    expect(dehors).toBeLessThan(0.7);
    const largeur = (z) => Math.max(...[-1, 0, 1].map((k) => large.get(Math.round(z) + k) ?? 0)); // au mètre près
    for (const o of ronds) expect(Math.abs(o.x) + o.r - largeur(o.z)).toBeLessThan(0.6);
  });

  it('forment toute la flotte : un tracé par gréement et par matière, rien au-delà de 2 600 m', async () => {
    const f = new FlotteFleuve({ root: new THREE.Group() });
    let demandes = 0;
    f.medievaux.charger = () => demandes++;
    const n = NAVIRES[13];
    f.update(0.016, n.x + 9000, n.z);
    expect(demandes).toBe(0);
    f.medievaux.installer((await charger()).scene, matieres(cartes()));
    f.update(0.016, n.x + 30, n.z);
    expect(demandes).toBe(1);
    const vus = f.medievaux.lots.filter((l) => l.m.visible && l.niv >= 0);
    const coques = vus.filter((l) => /^coque_\d-navire$/.test(l.m.name));
    expect(coques.reduce((s, l) => s + l.m.count, 0)).toBe(f.navires.filter((b) => b.d < 2600).length);
    expect(f.sillages.m.count).toBeGreaterThan(0);
    expect(f.sillages.m.count).toBeLessThan(NAVIRES.length - 8);
    expect(vus.reduce((s, l) => s + (l.m.geometry.index.count / 3) * l.m.count, 0)).toBeLessThanOrEqual(f.navires.reduce((s, b) => s + ([60000, 15000, 2000][b.niv] ?? 0), 0));
    expect(Math.max(...f.navires.map((b) => b.objet.position.y))).toBeLessThan(0.6);
    f.update(0.016, n.x + 9000, n.z);
    expect(f.medievaux.lots.some((l) => l.m.visible)).toBe(false);
  });
});

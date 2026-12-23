// Troncs grimpables : la table GRIMPE et le raccord aux obstacles des îles (un tronc disparaît avec son
// obstacle). Le palmier, seule espèce grimpable, a été retiré le 23/12/2026 : le raccord s'essaie avec son
// ancien stipe (fixtures/palmier.js), prêté au rocher.
import * as THREE from 'three';
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { installCanvasStub } from './helpers/canvas.js';
import { PALMIER } from './fixtures/palmier.js';

installCanvasStub();

const prete = vi.hoisted(() => ({ rocher: null }));
vi.mock('../src/models/physique.gen.js', async (original) => {
  const m = await original();
  return { ...m, VRAIE_GRIMPE: m.GRIMPE, GRIMPE: new Proxy(m.GRIMPE, { get: (t, k) => (k === 'rocher' ? prete.rocher : t[k]) }) };
});

let GRIMPE;
let KINDS;
beforeAll(async () => {
  ({ VRAIE_GRIMPE: GRIMPE } = await import('../src/models/physique.gen.js'));
  prete.rocher = PALMIER;
  ({ KINDS } = await import('../src/world/islands/gen/kinds.js'));
});

describe('troncs grimpables : table des espèces', () => {
  it('GRIMPE ne donne un tronc qu’à des espèces d’arbre à tronc dégagé, au format attendu', () => {
    const permis = new Set(['palmier', 'pin', 'pin_givre', 'sapin_neige', 'bouleau', 'erable', 'arbre_cerisier', 'arbre_fruitier', 'arbre_pompon', 'bambou', 'fougere_arbo']);
    for (const [k, g] of Object.entries(GRIMPE)) {
      expect(KINDS, k).toContain(k);
      expect(permis.has(k), k).toBe(true);
      expect(g.tronc.length, k).toBeGreaterThanOrEqual(2);
      expect(g.tronc[0][1], k).toBe(0);
      for (let i = 1; i < g.tronc.length; i++) expect(g.tronc[i][1], k).toBeGreaterThan(g.tronc[i - 1][1]);
      for (const p of g.tronc) expect(p[3], k).toBeGreaterThan(0);
      expect(['poirier', 'suspendu'], k).toContain(g.sommet.pose);
      expect(g.sommet.y, k).toBeGreaterThan(0.3);
      expect(g.sommet.y, k).toBeLessThanOrEqual(g.tronc.at(-1)[1] + 1e-9);
    }
    // jamais : buissons, cactus, champignons, rochers, souches
    for (const k of ['arbuste', 'buisson_baies', 'buisson_fleuri', 'cactus', 'cactus_fleur', 'champi_geant', 'champi_petit', 'rocher', 'rocher_mousse', 'souche', 'bois_mort', 'saule']) {
      expect(GRIMPE[k], k).toBeUndefined();
    }
  });
});

describe('troncs grimpables : raccord aux obstacles des îles', () => {
  // une île réduite à un tronc grimpable (rocher à stipe de palmier), posé par buildKind comme en jeu
  async function ileAUnPalmier({ x = 12, y = 3.5, z = -7, rot = 0.8, sc = 1.2 } = {}) {
    const { IslandManager } = await import('../src/world/islands/IslandManager.js');
    const { KIND_INDEX, STRIDE } = await import('../src/world/islands/gen/kinds.js');
    const nav = await import('../src/world/navigation.js');
    nav.setObstacles([]);
    const items = new Float32Array(STRIDE);
    items.set([KIND_INDEX.rocher, x, y, z, rot, sc, 0.5]);
    const mat = new THREE.MeshBasicMaterial();
    const man = Object.create(IslandManager.prototype);
    man.entries = new Map([['ile-test', {}]]);
    man.mats = { solid: mat, glow: mat, foliage: mat, grass: mat, flower: mat, proxy: mat };
    const e = { desc: { id: 'ile-test', x: 300, z: -200, biome: 'tropical' }, plan: { items }, hidden: new Set() };
    const ctx = { kinds: new Map(), slotOf: new Map(), obstacles: [], crowns: [], proxyOf: new Map(), idx: new Map([[0, 0]]) };
    const near = new THREE.Group();
    while (man.buildKind(e, near, e.plan, KIND_INDEX.rocher, [0], ctx, { i: 0 }));
    e.items = ctx;
    e.obstacles = ctx.obstacles;
    nav.addObstacles(e.obstacles);
    return { man, e, ctx, near, nav };
  }

  it('l’obstacle d’un palmier d’île porte son tronc, placé comme l’instance dessinée', async () => {
    const { ctx, near, nav } = await ileAUnPalmier();
    const o = ctx.obstacles[0];
    expect(o.grimpe).toMatchObject({ kind: 'rocher', x: 312, z: -207 });
    expect(o.grimpe.rot).toBeCloseTo(0.8, 6);
    expect(o.grimpe.sc).toBeCloseTo(1.2, 6);
    expect(o.grimpe.y).toBeCloseTo(3.5 - 0.04, 6);
    expect(o.grimpe.def).toBe(PALMIER);
    // le tronc monde suit la matrice de l'instance (île en (300, 0, -200))
    const im = near.children.find((c) => c.isInstancedMesh && c.name === 'rocher');
    const m = new THREE.Matrix4();
    im.getMatrixAt(0, m);
    m.premultiply(new THREE.Matrix4().makeTranslation(300, 0, -200));
    nav.troncMonde(o.grimpe).pts.forEach(([x, y, z, r], i) => {
      const [px, py, pz, pr] = PALMIER.tronc[i];
      expect(new THREE.Vector3(px, py, pz).applyMatrix4(m).distanceTo(new THREE.Vector3(x, y, z))).toBeLessThan(0.05);
      expect(r).toBeCloseTo(pr * 1.2, 4);
    });
  });

  it('le tronc disparaît avec son obstacle quand l’élément est retiré, et revient avec lui', async () => {
    const { man, e, ctx, nav } = await ileAUnPalmier();
    const o = ctx.obstacles[0];
    expect(nav.obstacleAt(o.x, o.z, 0.1)?.grimpe).toBe(o.grimpe);
    expect(man.setItemVisible(e, { tile: null, idx: 0 }, false)).toBe(true);
    expect(nav.obstacleAt(o.x, o.z, 0.1)).toBeNull();
    man.setItemVisible(e, { tile: null, idx: 0 }, true);
    expect(nav.obstacleAt(o.x, o.z, 0.1)?.grimpe).toBe(o.grimpe);
    // île déchargée : ses obstacles, troncs compris, quittent la navigation
    nav.removeObstacles(e.obstacles);
    expect(nav.obstacleAt(o.x, o.z, 0.1)).toBeNull();
  });
});

// Modifications du monde (src/gameplay/poses.js) : obstacles d'une pose, fichier src/world/poses.json,
// retraits d'éléments et de lieux générés écrits puis relus, lieu effacé du maillage fusionné et remis
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { obstaclesDePose, obstaclesLocaux, rayonEmprise, lireFichier, paramsDeLieu, Poses } from '../src/gameplay/poses.js';
import { addObstacles, obstacleAt, setObstacles } from '../src/world/navigation.js';
import { BY_ID } from '../src/models/registry.js';
import { partModel } from '../src/models/lieux.js';
import POSES from '../src/world/poses.json';

describe('éditeur de pose', () => {
  it('tourne les obstacles comme rotation.y de Three', () => {
    const [a] = obstaclesDePose([[2, 0, 0.5]], { x: 10, z: 20, rot: Math.PI / 2 });
    // +X local tourné de 90° autour de Y : vers -Z
    expect(a.x).toBeCloseTo(10);
    expect(a.z).toBeCloseTo(18);
    expect(a.r).toBe(0.5);
  });

  it('reprend les obstacles du physique.js pour un élément de lieu (BAT-025)', () => {
    const m = BY_ID.get('BAT-025');
    const loc = obstaclesLocaux(m, { v: 0 }, partModel);
    expect(loc.length).toBe(partModel({ t: 'manoir_beffroi', x: 0, y: 0, z: 0, rot: 0, v: 0 }).obstacles.length);
    expect(loc.length).toBeGreaterThan(0);
    expect(rayonEmprise(m)).toBeGreaterThan(5);
  });

  it('le fichier des poses ne cite que des modèles du registre', () => {
    expect(POSES.version).toBe(1);
    expect(Array.isArray(POSES.poses)).toBe(true);
    for (const p of POSES.poses) {
      expect(BY_ID.has(p.modele), p.modele).toBe(true);
      for (const k of ['x', 'y', 'z', 'rot']) expect(Number.isFinite(p[k]), `${p.id}.${k}`).toBe(true);
    }
  });
});

// serveur de dev simulé : GET / POST /__poses sur un fichier en mémoire
function serveur(initial = { version: 1, poses: [], retraits: [], lieux: [] }) {
  const srv = { fichier: JSON.stringify(initial), ecritures: 0 };
  vi.stubGlobal('fetch', async (url, opts = {}) => {
    if (opts.method === 'POST') {
      srv.fichier = opts.body;
      srv.ecritures++;
      return { ok: true, json: async () => ({}) };
    }
    return { ok: true, json: async () => JSON.parse(srv.fichier) };
  });
  return srv;
}

// île chargée simulée : un arbre (id 77) et un lieu (maison) ; trace les appels d'IslandManager
function ile() {
  const appels = [];
  const e = { desc: { id: 'ile-test', x: 100, z: -50 }, lieux: [] };
  const rec = { cle: 'maison@4,2', p: { t: 'maison', x: 4, z: 2, v: 1, wx: 3 } };
  e.lieux.push(rec);
  const islands = {
    entries: new Map([[e.desc.id, e]]),
    setItemVisible: (ee, ref, vis) => (appels.push(['item', ref.idx, vis]), true),
    setItemVisibleById: (ee, id, vis) => (appels.push(['id', id, vis]), true),
    setLieuVisible: (ee, r, vis) => (appels.push(['lieu', r?.cle, vis]), !!r),
    lieuParCle: (ee, cle) => ee.lieux.find((r) => r.cle === cle) || null,
  };
  const game = { scene: new THREE.Group(), overlayScene: new THREE.Scene(), islands };
  return { game, e, rec, appels };
}

describe('retraits du mode Création : écrits puis relus', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lit un fichier ancien (sans lieux) et garde les paramètres d’un lieu, pas sa place', () => {
    expect(lireFichier({ poses: [{ id: 'a' }] })).toEqual({ poses: [{ id: 'a' }], retraits: [], lieux: [] });
    expect(paramsDeLieu({ t: 'maison', x: 1, y: 2, z: 3, rot: 1, wx: 0, v: 2, couleur: '#fff', n: [1] })).toEqual({ v: 2, couleur: '#fff' });
  });

  it('un arbre et une maison retirés restent retirés au rechargement, puis reviennent', async () => {
    const srv = serveur();
    const A = ile();
    const P = new Poses(A.game);
    await P.charger();
    const r = P.retirerElement({ e: A.e, ref: { tile: null, idx: 5 }, id: 77, kind: 'saule', x: 101.234, z: -48.9 });
    const l = P.retirerLieu(A.e, A.rec);
    await Promise.resolve();
    expect(r).toEqual({ ile: 'ile-test', id: 77, kind: 'saule', x: 101.23, z: -48.9 });
    expect(l).toEqual({ ile: 'ile-test', cle: 'maison@4,2', t: 'maison', x: 104, z: -48 });
    const ecrit = JSON.parse(srv.fichier);
    expect(ecrit.retraits).toEqual([r]);
    expect(ecrit.lieux).toEqual([l]);

    // rechargement : nouvelle partie, île déjà chargée → retraits appliqués ; îles à venir → rappels
    const B = ile();
    const Q = new Poses(B.game);
    await Q.charger();
    expect(Q.retiresDe('ile-test')).toEqual([77]);
    expect([...Q.lieuxRetiresDe('ile-test')]).toEqual(['maison@4,2']);
    expect(Q.lieuxRetiresDe('autre')).toBe(null);
    expect(B.appels).toEqual([['id', 77, false], ['lieu', 'maison@4,2', false]]);

    // annulation : remis, et le fichier ne les cite plus
    Q.remettreElement(Q.retraits[0]);
    Q.remettreLieu(Q.lieux[0]);
    await Promise.resolve();
    expect(B.appels.slice(2)).toEqual([['id', 77, true], ['lieu', 'maison@4,2', true]]);
    expect(Q.lieuxRetiresDe('ile-test')).toBe(null);
    expect(JSON.parse(srv.fichier)).toMatchObject({ retraits: [], lieux: [] });
  });
});

describe('lieu généré effacé du maillage fusionné (IslandManager.setLieuVisible)', () => {
  it('sommets ramenés en un point, obstacles retirés, puis tout remis à l’identique', async () => {
    const { IslandManager } = await import('../src/world/islands/IslandManager.js');
    const man = Object.create(IslandManager.prototype);
    man.collectDecks = () => [];
    setObstacles([]);
    const pos = new Float32Array([0, 0, 0, 1, 1, 1, 5, 6, 7, 8, 9, 10, 2, 2, 2]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(), 3));
    const obs = [{ x: 10, z: 10, r: 1 }];
    const autre = { x: 30, z: 30, r: 1 };
    addObstacles([...obs, autre]);
    const holder = new THREE.Group();
    const e = { lieuxMesh: new THREE.Mesh(geo), lieuxGlow: null, poiObstacles: [...obs, autre], obstacles: [...obs, autre], near: {}, plan: {} };
    const rec = { cle: 'puits@0,0', solid: [2, 4], glow: [0, 0], obs, holders: [holder] };

    expect(man.setLieuVisible(e, rec, false)).toBe(true);
    const P = geo.attributes.position.array;
    expect([...P.slice(6, 12)]).toEqual([5, 6, 7, 5, 6, 7]);
    expect([...P.slice(0, 6)]).toEqual([0, 0, 0, 1, 1, 1]);
    expect(obstacleAt(10, 10, 0.3)).toBe(null);
    expect(obstacleAt(30, 30, 0.3)).toBe(autre);
    expect(e.poiObstacles).toEqual([autre]);
    expect(holder.visible).toBe(false);
    // déjà caché : rien à refaire
    expect(man.setLieuVisible(e, rec, false)).toBe(false);

    expect(man.setLieuVisible(e, rec, true)).toBe(true);
    expect([...geo.attributes.position.array]).toEqual([...pos]);
    expect(obstacleAt(10, 10, 0.3)).toBe(obs[0]);
    expect(e.poiObstacles).toContain(obs[0]);
    expect(holder.visible).toBe(true);
    setObstacles([]);
  });
});

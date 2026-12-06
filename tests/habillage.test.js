// Habillage des bourgs (world/decor/Habillage.js) : relevé des façades, cordes à fanions, rigoles, carreaux
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';

installCanvasStub();

const { Habillage, releverFacadesSync, coteDansLeMonde, tracerCordes, tracerRigoles, poserCorde } = await import('../src/world/decor/Habillage.js');
const { Builder } = await import('../src/render/builder.js');

// maison d'essai : corps de 8 × 6 × 6 m (façade +Z à z = 3), toit plat débordant, une fenêtre vitrée à
// l'étage (vitre marquée aTint −1, comme kit/interieur.js marquerVitres) et une porte entre deux piles
function maison() {
  const b = new Builder();
  b.add(new THREE.BoxGeometry(8, 6, 6), '#d9cbb0', { p: [0, 3, 0] });
  b.add(new THREE.BoxGeometry(9, 0.3, 7), '#7a4a3a', { p: [0, 6.15, 0] });
  b.add(new THREE.BoxGeometry(1.2, 1.4, 0.04), '#9fb8c8', { p: [1.5, 3.4, 3.01], tint: -1 });
  // porte : renfoncement entre deux piles qui avancent de 0,4 m
  b.add(new THREE.BoxGeometry(2.6, 2.6, 0.4), '#d9cbb0', { p: [-2.3, 1.3, 3.2] });
  b.add(new THREE.BoxGeometry(2.6, 2.6, 0.4), '#d9cbb0', { p: [1.6, 1.3, 3.2] });
  return new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial());
}
const poser = (obj, x, z, rot) => {
  obj.position.set(x, 0, z);
  obj.rotation.y = rot;
  obj.updateMatrixWorld(true);
  return obj;
};

describe('Habillage : relevé des façades', () => {
  it('plan du mur, étendue, hauteur et ouvertures (vitre à l’étage) de chaque côté', () => {
    const cotes = releverFacadesSync(poser(maison(), 0, 0, 0));
    expect(cotes).toHaveLength(4);
    const face = cotes[0]; // normale +Z
    expect(face).not.toBeNull();
    expect(face.h).toBeGreaterThan(5);
    expect(face.h).toBeLessThan(6.8);
    expect(face.e0).toBeGreaterThan(2.9);
    expect(face.e0).toBeLessThan(3.5);
    expect(face.u1 - face.u0).toBeGreaterThan(6);
    const vitre = face.ouvertures.find((o) => o.vitre);
    expect(vitre).toBeTruthy();
    expect(vitre.v0).toBeGreaterThan(2.4);
    expect(vitre.v0).toBeLessThan(2.9);
    expect(vitre.u1 - vitre.u0).toBeGreaterThan(0.9);
    // dos : mur plein à z = −3, sans vitre
    const dos = cotes[2];
    expect(dos.e0).toBeCloseTo(3, 1);
    expect(dos.ouvertures.filter((o) => o.vitre)).toHaveLength(0);
  });

  it('un côté posé tourne avec la pose', () => {
    const cotes = releverFacadesSync(poser(maison(), 0, 0, 0));
    const m = coteDansLeMonde(cotes[2], { x: 10, y: 1, z: 20, rot: Math.PI / 2 });
    // dos (−Z) tourné d'un quart de tour : normale −X, mur à x = 10 − 3
    expect(m.n[0]).toBeCloseTo(-1, 5);
    expect(m.o[0]).toBeCloseTo(7, 1);
    expect(m.o[1]).toBe(1);
  });
});

describe('Habillage : cordes à fanions', () => {
  it('une corde relie deux façades qui se font face au-dessus de la rue, garnie de fanions', () => {
    const cotes = releverFacadesSync(poser(maison(), 0, 0, 0));
    const A = { id: 'a', cotes: cotes.map((c) => c && coteDansLeMonde(c, { x: 0, y: 0, z: 0, rot: 0 })) };
    const B = { id: 'b', cotes: cotes.map((c) => c && coteDansLeMonde(c, { x: 0, y: 0, z: 15, rot: Math.PI })) };
    const cordes = tracerCordes([A, B]);
    expect(cordes.length).toBeGreaterThanOrEqual(1);
    for (const c of cordes) {
      expect(Math.min(c.a[2], c.b[2])).toBeGreaterThan(2.9);
      expect(Math.max(c.a[2], c.b[2])).toBeLessThan(12.1);
      expect(c.a[1]).toBeGreaterThan(3);
    }
    const F = { pos: [], nor: [], col: [], sway: [] };
    expect(poserCorde(F, cordes[0])).toBeGreaterThan(10);
    expect(F.sway.length * 3).toBe(F.pos.length);
    // pas de corde à travers un bâtiment
    expect(tracerCordes([A, B], { libre: () => false })).toHaveLength(0);
  });
});

describe('Habillage : rigoles', () => {
  it('une rue de 7 m de large donne une rigole au milieu, dans le sens de la rue', () => {
    const cases = new Set();
    for (let i = 0; i < 40; i++) for (let j = 0; j < 7; j++) cases.add(`${i},${j}`);
    const lignes = tracerRigoles(cases);
    expect(lignes).toHaveLength(1);
    const l = lignes[0];
    const xs = l.map((p) => p[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(25);
    for (const p of l) expect(Math.abs(p[1] - 3.5)).toBeLessThan(0.6);
    // un sentier de 2 m n'en a pas
    const etroite = new Set();
    for (let i = 0; i < 40; i++) for (let j = 0; j < 2; j++) etroite.add(`${i},${j}`);
    expect(tracerRigoles(etroite)).toHaveLength(0);
  });
});

describe('Habillage : moteur', () => {
  it('habille deux maisons posées et une rue : décor, fanions et eau par carreau', () => {
    const a = poser(maison(), 0, 0, 0);
    const b = poser(maison(), 0, 15, Math.PI);
    const box = (o) => new THREE.Box3().setFromObject(o);
    const poses = [
      { id: 'pa', modele: 'BAT-900', x: 0, y: 0, z: 0, rot: 0 },
      { id: 'pb', modele: 'BAT-900', x: 0, y: 0, z: 15, rot: Math.PI },
    ];
    const vues = new Map([['pa', { obj: a, box: box(a) }], ['pb', { obj: b, box: box(b) }]]);
    const cases = new Map();
    for (let i = -20; i < 20; i++) for (let j = 4; j < 11; j++) cases.set(`${i},${j}`, 1);
    const game = { scene: new THREE.Group(), poses: { poses, vues }, chemins: { calques: new Map([['arc@1', { style: 'arc', taille: 1, cases }]]) } };
    const H = new Habillage(game);
    H.construireTout({ x: 0, z: 7 });
    expect(H.releves.size).toBe(1); // un seul relevé par modèle
    const noms = [];
    H.group.traverse((o) => o.isMesh && noms.push(o.name));
    expect(noms).toContain('habillage');
    expect(noms).toContain('fanions');
    expect(noms).toContain('rigoles');
    // la mise à jour garde le décor quand rien ne change
    const avant = H.group.children.length;
    H.update(1.1, { x: 0, z: 7 });
    expect(H.group.children.length).toBe(avant);
  });
});

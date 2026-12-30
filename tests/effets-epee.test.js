// Effets des coups d'épée, étape 2 : matière, vrai point de contact, trajectoire des particules, traînée.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { banc, SOL, X0, Z0 } from './helpers/combat.js';
import { MATIERES } from '../src/render/builder.js';
import { KINDS } from '../src/world/islands/gen/kinds.js';
import { STYLE_IDS } from '../src/world/chemins/autotile.js';
import { MATIERES_COUP, matiereDeCode, matiereDeCouleur, matiereDeKind, matiereDuSol } from '../src/world/matieres.js';
import { croise } from '../src/gameplay/contactLame.js';
import { FORME, MAX, ParticulesCoup, ageAuSol, hauteurA } from '../src/render/particulesCoup.js';
import { POUSSIERE } from '../src/gameplay/effetsCoup.js';
import { arcLame, reserveArc } from '../src/entities/locomotion/arcLame.js';

const rgb = (h) => new THREE.Color(h).toArray();
const FPS = [30, 60, 120];

describe('matière touchée', () => {
  it('chaque code de bâtiment, chaque espèce et chaque chemin a une matière connue, avec sa poussière', () => {
    for (const code of Object.values(MATIERES)) {
      for (const mousse of [0, 0.5, 1]) expect(MATIERES_COUP).toContain(matiereDeCode(code + 0.9 * mousse));
    }
    expect(matiereDeCode(0)).toBe(null);
    for (const k of KINDS) expect(MATIERES_COUP).toContain(matiereDeKind(k));
    for (const s of STYLE_IDS) expect(MATIERES_COUP).toContain(matiereDuSol('grass', { chemin: s }));
    for (const m of MATIERES_COUP) expect(POUSSIERE[m], m).toBeTruthy();
    expect([matiereDeKind('rocher'), matiereDeKind('souche'), matiereDeKind('cactus')]).toEqual(['pierre', 'bois', 'vegetal']);
  });

  it('sans code, la couleur décide ; le sol : eau, sable, herbe, paroi', () => {
    expect(matiereDeCouleur(...rgb('#b8b4ae'))).toBe('pierre');
    expect(matiereDeCouleur(...rgb('#9b6b43'))).toBe('bois');
    expect(matiereDeCouleur(...rgb('#5b8a3c'))).toBe('vegetal');
    expect(matiereDeCouleur(...rgb('#f6f1e6'))).toBe('enduit');
    expect(matiereDuSol('sand', { eau: 0.2 })).toBe('eau');
    expect([matiereDuSol('sand'), matiereDuSol('grass'), matiereDuSol('wood'), matiereDuSol('grass', { pente: 2 })]).toEqual(['sable', 'herbe', 'bois', 'pierre']);
  });
});

describe('particules', () => {
  it('une particule lancée monte, retombe, et l’âge du contact est celui où elle touche le sol', () => {
    for (const [v, g, k, h, vie] of [[3, 9.81, 1.5, -0.8, 2], [-1, 9.81, 0.4, -0.5, 1], [0, 5, 3, -0.3, 2], [2, 9.81, 1, 0, 2]]) {
      const t = ageAuSol(v, g, k, h, vie);
      expect(t).toBeGreaterThan(0);
      expect(hauteurA(t, v, g, k)).toBeCloseTo(h, 3);
    }
    expect(ageAuSol(5, 9.81, 1, -1, 0.1)).toBe(Infinity);
    expect(ageAuSol(0.5, 0, 4, -1, 1)).toBe(Infinity);
  });

  it('réserve fixe : jamais plus que le maximum, les plus anciennes cèdent leur place, tout s’éteint', () => {
    const P = new ParticulesCoup();
    const pipeline = { sceneRT: {}, settings: { quality: 'low' }, renderer: { domElement: { width: 10, height: 10 } } };
    const camera = { near: 0.1, far: 100 };
    const tampon = P.a.aDepart.array;
    P.update(0, pipeline, camera);
    expect(P.max).toBe(MAX.low);
    for (let i = 0; i < 900; i++) P.naitre(FORME.grain, 5000, 10, 5000, 0, 1, 0, 0.5, 9.81, 1, 0.01, 0, 1, 1, 1, 1);
    P.update(0.1, pipeline, camera);
    expect(P.vivantes).toBe(MAX.low);
    expect(P.a.aDepart.array).toBe(tampon);
    expect(Math.max(...tampon.map(Math.abs))).toBeLessThanOrEqual(1000);
    for (let i = 0; i < 10; i++) P.update(0.1, pipeline, camera);
    expect([P.vivantes, P.mesh.visible]).toEqual([0, false]);
  });
});

describe('point de contact', () => {
  it('segment contre triangle : place exacte, deux faces, rien à côté', () => {
    const T = Float32Array.from([-1, -1, 2, 1, -1, 2, 0, 1, 2]);
    expect(croise(T, 0, 0, 0, 0, 0, 0, 4)).toBeCloseTo(0.5, 6);
    expect(croise(T, 0, 0, 0, 4, 0, 0, 0)).toBeCloseTo(0.5, 6);
    expect(croise(T, 0, 0, 0, 0, 0, 0, 1.9)).toBe(-1);
    expect(croise(T, 0, 2, 0, 0, 2, 0, 4)).toBe(-1);
  });

  it('l’arc réutilise sa réserve sans changer de résultat', () => {
    const seg = (a) => ({ base: [0.4 * Math.sin(a), 1, 0.4 * Math.cos(a)], pointe: [0.9 * Math.sin(a), 1, 0.9 * Math.cos(a)], centre: [0, 1, 0] });
    const R = reserveArc();
    arcLame(seg(-1), seg(1), R);
    expect(arcLame(seg(0.2), seg(0.5), R)).toEqual(arcLame(seg(0.2), seg(0.5)));
    expect(R.liste[0]).toBe(R.pts[0]);
  });

  // un mur de pierre devant le joueur (face à z = Z0 + d), le sol à SOL
  const frapper = async (fps, { d = 1.05, appuis = [[0, { att: 1 }]], duree = 0.7, mur = true } = {}) => {
    const { Combat } = await import('../src/gameplay/Combat.js');
    const b = await banc({ fps });
    const geo = new THREE.BoxGeometry(4, 4, 0.4).toNonIndexed();
    geo.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(MATIERES.pierre), 1));
    const obj = new THREE.Group().add(new THREE.Mesh(geo));
    obj.position.set(X0, SOL + 2, Z0 + d + 0.2);
    obj.updateMatrixWorld(true);
    const vues = new Map(mur ? [[1, { obj, box: new THREE.Box3().setFromObject(obj), m: {} }]] : []);
    const combat = new Combat({ player: b.p, character: b.c, islands: {}, poses: { vues } });
    const contacts = [];
    const impact = combat.onContact;
    combat.onContact = (c) => { contacts.push({ ...c, t: b.t }); impact(c); };
    b.jouer(duree, { appuis, chaque: () => combat.update(b.dt) });
    return { contacts, combat };
  };

  it('la lame touche le mur sur sa face, au même endroit à 30, 60 et 120 images par seconde, une fois par coup', async () => {
    const lieux = [];
    for (const fps of FPS) {
      const { contacts, combat } = await frapper(fps);
      const murs = contacts.filter((c) => !c.sol);
      expect(murs.length, `${fps} images/s`).toBe(1);
      const [c] = murs;
      expect(c.matiere).toBe('pierre');
      expect(c.z - Z0).toBeCloseTo(1.05, 3);
      expect(c.nz).toBeCloseTo(-1, 5);
      expect(Math.hypot(c.vx, c.vy, c.vz)).toBeGreaterThan(3);
      expect(c.t).toBeGreaterThan(0.1);
      expect(c.t).toBeLessThan(0.3);
      expect(combat.effets.particules.haut).toBeGreaterThan(10);
      lieux.push(c);
    }
    for (const c of lieux) expect(Math.hypot(c.x - lieux[2].x, c.y - lieux[2].y)).toBeLessThan(0.3); // la lame fait 0,37 m par image à 60 images/s
  });

  it('dans le vide : aucun contact, seulement l’air ; loin du mur non plus', async () => {
    const vide = await frapper(60, { mur: false });
    expect(vide.contacts.filter((c) => !c.sol)).toEqual([]);
    expect(vide.combat.effets.particules.haut).toBeGreaterThan(3);
    expect(vide.combat.effets.particules.haut).toBeLessThan(60);
    expect((await frapper(60, { d: 4 })).contacts.filter((c) => !c.sol)).toEqual([]);
  });

  it('coup sauté : la lame frappe le sol, une seule fois', async () => {
    const { contacts } = await frapper(60, { mur: false, duree: 1.6, appuis: [[0, { saut: 1 }], [0.1, { att: 1 }]] });
    expect(contacts.length).toBe(1);
    expect(contacts[0].sol).toBe(true);
    expect(contacts[0].y).toBeCloseTo(SOL, 2);
  });
});

describe('lumière du coup', () => {
  it('chaque matière a sa lueur ; celle du choc passe devant celle de la lame, puis tout s’éteint', async () => {
    const { EffetsCoup, LUEUR } = await import('../src/gameplay/effetsCoup.js');
    const { U } = await import('../src/core/globals.js');
    for (const m of MATIERES_COUP) expect(LUEUR[m], m).toBeTruthy();
    const E = new EffetsCoup({ player: { pos: { x: 0, y: 0, z: 0 } } });
    const force = () => Math.max(...U.uCoupCol.value.toArray());
    E.impact({ x: 1, y: 1, z: 0, nx: 0, ny: 0, nz: -1, vx: 5, vy: 0, vz: 5, matiere: 'pierre', r: 0.7, g: 0.7, b: 0.7, sol: false }, 1);
    E.update(0.01);
    expect(force()).toBeGreaterThan(1);
    E.allumer(0, 0, 0, [1, 1, 1], 0.5, 2, 0.1, false);
    expect(E.lueur.choc).toBe(true);
    for (let i = 0; i < 30; i++) E.update(0.01);
    expect(force()).toBe(0);
  });
});

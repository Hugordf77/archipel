// Atelier du monde, étape 3e : dessin des eaux posées (env/eauxPosees.js) et outil « Lacs et rivières » (outilEaux.js).
import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { COUCHE } from '../src/world/edition/terrain.js';
import { creerEau } from '../src/world/edition/eauxDonnees.js';
import { solEaux, coupeEaux, niveauEaux, tracer, niveler, traceCours } from '../src/world/edition/eaux.js';
import { mailleLac, mailleCours, chutesCours, EauxPosees } from '../src/world/env/eauxPosees.js';
import { OutilEaux, refusEau, coursRelies, DANS_EAU } from '../src/gameplay/creation/outilEaux.js';

const pente = (x) => 40 - x * 0.05; // mer à partir de x = 800
const droit = (x0, z0, x1, z1, n = 30) => Array.from({ length: n + 1 }, (_, k) => [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);

describe('dessin', () => {
  it('lac : maille au niveau de l’eau, un peu plus large que la rive', () => {
    const L = creerEau({ id: 'l', t: 'lac', x: 500, z: -300, y: 12, r: 80, a: 1.5, rot: 0.4, p: 5, graine: 4 });
    const g = mailleLac(L);
    const p = g.attributes.position;
    const n = p.count;
    for (let k = 0; k < n; k++) expect(p.getY(k)).toBe(12);
    // dernier anneau sous la berge : le sol y dépasse l'eau
    for (let k = n - 40; k < n; k++) expect(solEaux([L], L.x + p.getX(k), L.z + p.getZ(k), 0)).toBeGreaterThan(12);
    expect(Math.max(...g.index.array)).toBeLessThan(n);
  });

  it('cours d’eau : ruban qui descend, bouts arrondis, chutes repérées', () => {
    const falaise = (x) => (x < 200 ? 40 : 22) - x * 0.01;
    const c = creerEau({ id: 'c', t: 'cours', l: 10, ...tracer(droit(0, 0, 400, 0), { l: 10, sol: falaise }) });
    const g = mailleCours(c);
    const p = g.attributes.position;
    // plusieurs sommets en travers : la surface ondule
    const rangees = traceCours(c).n + 8;
    const large = p.count / rangees;
    expect(large).toBeGreaterThanOrEqual(3);
    expect(Number.isInteger(large)).toBe(true);
    for (let k = large; k < p.count; k++) expect(p.getY(k)).toBeLessThanOrEqual(p.getY(k - large) + 1e-6);
    expect(g.attributes.aDemi.getX(Math.floor(p.count / 2))).toBeGreaterThan(2);
    const [f] = chutesCours(c);
    expect(f.drop).toBeGreaterThan(3.5);
    expect(Math.abs(c.pts[0][0] + f.x - 200)).toBeLessThan(15);
  });

  it('une maille par eau, gardée tant qu’elle ne change pas', () => {
    const root = new THREE.Group();
    const D = new EauxPosees({ root });
    const L = creerEau({ id: 'l', t: 'lac', x: 0, z: 0, y: 5, r: 20, p: 2 });
    const c = creerEau({ id: 'c', t: 'cours', l: 4, pts: [[0, 0, 5], [100, 0, 3]] });
    D.update([L, c]);
    const g = D.vues.get(L);
    D.update([L]);
    expect(D.vues.get(L)).toBe(g);
    expect(root.children[0].children.length).toBe(1);
    D.update([]);
    expect(root.children[0].children.length).toBe(0);
  });

  it('vu de loin : le relief à 4 m ne couvre pas un ruisseau', () => {
    const c = creerEau({ id: 'c', t: 'cours', l: 4, plein: true, pts: [[0, 0, 10], [200, 0, 8]] });
    expect(coupeEaux([c], 100, 3.5, 12, 2.8)).toBeLessThan(9);
    expect(coupeEaux([c], 100, 8, 12, 2.8)).toBe(12);
    expect(solEaux([c], 100, 8, 12, { marge: 12 })).toBeLessThan(9);
  });
});

describe('raccords', () => {
  it('un cours passe juste sous la surface du lac où il naît et de celui où il finit', () => {
    const A = creerEau({ id: 'a', t: 'lac', x: 0, z: 0, y: 39, r: 40, p: 4 });
    const B = creerEau({ id: 'b', t: 'lac', x: 500, z: 0, y: 14, r: 40, p: 4 });
    const eau = (x, z) => niveauEaux([A, B], x, z);
    const sol = (x, z) => solEaux([A, B], x, z, pente(x));
    const T = tracer(droit(0, 0, 500, 0), { l: 8, sol, eau });
    expect(T.pts[0][2]).toBeCloseTo(38.9, 2);
    expect(T.pts.at(-1)[2]).toBeLessThan(13.95);
    expect(T.pts.at(-1)[2]).toBeGreaterThan(13.6);
    // remis à niveau sans rien changer : même résultat
    const N = niveler(T.pts, { l: 8, sol, eau });
    N.pts.forEach((q, k) => expect(q[2]).toBeCloseTo(T.pts[k][2], 5));
  });
});

describe('outil', () => {
  let O;
  let messages;
  let pile;
  let vues;
  beforeEach(() => {
    COUCHE.eaux = [];
    messages = [];
    pile = [];
    vues = new Map();
    const islands = {
      entries: new Map(),
      solSansEau: (x) => (x < -2000 ? null : pente(x)),
      eauGeneree: () => 0,
      apercuFormes: () => {},
    };
    const outil = {
      g: { islands, poses: { vues }, ui: { toast: (t) => messages.push(t) } },
      c: { pousser: (nom, ops) => pile.push({ nom, ops }) },
      salirLarge() {}, noter() {}, majPanneau() {}, envoyer() {}, point: null,
    };
    O = new OutilEaux(outil);
  });
  const clic = (x, z = 0) => {
    O.pointeurBas({ x, y: pente(x), z });
    O.pointeurHaut();
  };
  const tracerA = (type, pts) => {
    O.choisir(type);
    O.pointeurBas({ x: pts[0][0], y: 0, z: pts[0][1] });
    for (const [x, z] of pts) {
      O.o.point = { x, y: 0, z };
      O.update(null);
    }
    O.pointeurHaut();
  };

  it('étang, lac, puis fleuve qui en sort jusqu’à la mer ; monter le lac remonte le fleuve ; annuler et refaire', () => {
    O.choisir('lac');
    clic(200);
    const L = COUCHE.eaux[0];
    expect(L.t).toBe('lac');
    expect(L.y).toBeLessThan(pente(200));
    tracerA('fleuve', droit(1000, 0, 200, 0, 80));
    expect(messages).toEqual([]);
    const F = COUCHE.eaux[1];
    expect(F.plein).toBe(true);
    expect(F.pts.at(-1)[2]).toBeLessThan(0);
    expect(pile.map((q) => q.nom)).toEqual(['Poser : Lac', 'Poser : Fleuve']);
    clic(180, 5);
    expect(O.eau.t).toBe('cours'); // le plus étroit passe d'abord
    clic(200, 85);
    expect(O.sel).toBe(L.id);
    O.regler({ dy: -3 });
    O.finir();
    expect(COUCHE.eaux[0].y).toBeCloseTo(L.y - 3, 1);
    expect(COUCHE.eaux[1].pts[0][2]).toBeCloseTo(L.y - 3.1, 1);
    const { ops } = pile.at(-1);
    expect(ops.length).toBe(2);
    const fini = JSON.stringify(COUCHE.eaux);
    for (const op of [...ops].reverse()) O.appliquerOp(op, true);
    expect(COUCHE.eaux).toEqual([L, F]);
    for (const op of ops) O.appliquerOp(op, false);
    expect(JSON.stringify(COUCHE.eaux)).toBe(fini);
    O.supprimer();
    expect(COUCHE.eaux.length).toBe(1);
  });

  it('refus : en mer, relief absent, objet posé, trait trop court ; un pont ne gêne pas', () => {
    O.choisir('etang');
    clic(900);
    O.choisir('etang');
    clic(-3000);
    vues.set('p1', { x: 300, z: 0, r: 5, m: { id: 'BAT-001', nom: 'Maison' } });
    O.choisir('etang');
    clic(300);
    O.choisir('ruisseau');
    clic(100);
    expect(COUCHE.eaux.length).toBe(0);
    expect(pile.length).toBe(0);
    expect(messages.length).toBe(4);
    expect(messages[2]).toContain('Maison');
    vues.set('p1', { x: 300, z: 0, r: 5, m: { id: 'STR-009', nom: 'Pont de pierre' } });
    O.choisir('etang');
    clic(300);
    expect(COUCHE.eaux.length).toBe(1);
    // réglage refusé : l'eau d'avant revient
    vues.set('p2', { x: 380, z: 0, r: 4, m: { id: 'BAT-002', nom: 'Moulin' } });
    const avant = COUCHE.eaux[0];
    O.regler({ r: 120 });
    O.finir();
    expect(COUCHE.eaux[0]).toBe(avant);
    expect(DANS_EAU.test('moulin_eau')).toBe(true);
    expect(DANS_EAU.test('Moulin à vent')).toBe(false);
  });

  it('cours reliés et refus d’un lac au ras de la mer', () => {
    const L = creerEau({ id: 'l', t: 'lac', x: 0, z: 0, y: 5, r: 40, p: 3 });
    const a = creerEau({ id: 'a', t: 'cours', l: 6, pts: [[0, 0, 4.9], [300, 0, 1]] });
    const b = creerEau({ id: 'b', t: 'cours', l: 6, pts: [[0, 400, 4], [300, 400, 1]] });
    expect(coursRelies([L, a, b], L, null)).toEqual([a]);
    expect(refusEau(L, () => 6, [])).toBe(null);
    expect(refusEau(L, (x) => (x > 20 ? -3 : 1), [])).toContain('mer');
  });
});

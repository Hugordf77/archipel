// Atelier du monde, étape 3b (docs/atelier-monde/PLAN.md) : formes de relief posées (world/edition/formes.js).
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { creerCouche, lireCouche, versJSON, formaterCouche, empreinte, coupDePinceau, poserForme, valeur } from '../src/world/edition/couche.js';
import { TYPES, creerForme, boiteForme, lireFormes, FORMES_MAX } from '../src/world/edition/formesDonnees.js';
import { appliquerFormes, decalage, grouperGardes } from '../src/world/edition/formes.js';
import { buildPlan, buildPlanMer } from '../src/world/islands/gen/plan.js';
import { retoucher } from '../src/world/islands/gen/edition.js';
import { sectionsMer } from '../src/world/islands/gen/mer.js';
import { FleursLoin } from '../src/render/herbe/fleursLoin.js';
import { ILE_BY_ID } from '../src/world/islands/regions.js';

const types = Object.keys(TYPES);
const forme = (t, o = {}) => creerForme({ id: 'f', t, x: 0, z: 0, y: 10, ...o });
const releve = (f, sol = 10, pas = 0.005) => {
  const [x0, z0, x1, z1] = boiteForme(f);
  let min = Infinity;
  let max = -Infinity;
  for (let a = 0; a <= 1; a += pas) for (let b = 0; b <= 1; b += pas) {
    const h = appliquerFormes([f], x0 + (x1 - x0) * a, z0 + (z1 - z0) * b, sol);
    min = Math.min(min, h);
    max = Math.max(max, h);
  }
  return { min, max };
};

describe('dessin des formes', () => {
  it.each(types)('%s : hauteur demandée, rien au bord ni dehors', (t) => {
    for (const graine of [1, 2, 77]) {
      const f = forme(t, { graine, x: 340, z: -120, rot: 0.7 });
      const { min, max } = releve(f);
      if (t === 'cuvette') {
        expect(min).toBeLessThan(10 - f.h * 0.93);
        expect(min).toBeGreaterThan(10 - f.h * 1.05);
        expect(max).toBeCloseTo(10, 6);
      } else {
        expect(max - 10).toBeGreaterThan(f.h * 0.9);
        expect(max - 10).toBeLessThan(f.h * 1.06);
        expect(min).toBeCloseTo(10, 6);
      }
      // sur l'ellipse du contour : le sol d'origine
      for (let k = 0; k < 24; k++) {
        const u = Math.cos(k * 0.2618) * f.r * f.a;
        const v = Math.sin(k * 0.2618) * f.r;
        const x = f.x + u * Math.cos(f.rot) - v * Math.sin(f.rot);
        const z = f.z + u * Math.sin(f.rot) + v * Math.cos(f.rot);
        expect(Math.abs(appliquerFormes([f], x, z, 10) - 10)).toBeLessThan(f.h * 0.01);
      }
    }
  });

  it('déplacée, tournée, agrandie : le même dessin', () => {
    const f = forme('mont', { r: 200, graine: 5 });
    const g = forme('mont', { r: 400, graine: 5, x: 1000, z: -500, rot: 1.1, h: 280, y: 10 });
    const f0 = { ...f };
    for (let k = 0; k < 200; k++) {
      const u = 180 * Math.cos(k * 1.7) * ((k % 17) / 17);
      const v = 180 * Math.sin(k * 1.7) * ((k % 17) / 17);
      const x = 1000 + 2 * (u * Math.cos(g.rot) - v * Math.sin(g.rot));
      const z = -500 + 2 * (u * Math.sin(g.rot) + v * Math.cos(g.rot));
      expect((appliquerFormes([g], x, z, 0) - 0) / g.h).toBeCloseTo(appliquerFormes([f], u, v, 0) / f0.h, 2);
    }
    // une autre graine donne un autre dessin
    let ecart = 0;
    for (let x = -150; x <= 150; x += 10) ecart += Math.abs(appliquerFormes([f], x, 20, 0) - appliquerFormes([forme('mont', { r: 200, graine: 6 })], x, 20, 0));
    expect(ecart).toBeGreaterThan(50);
  });

  it('plateau et piton : dessus à la même altitude sur un sol en pente', () => {
    for (const t of ['plateau', 'piton']) {
      const f = forme(t, { h: 40, y: 10 });
      const sol = (x, z) => 10 + 0.12 * x - 0.05 * z;
      for (let k = 0; k < 40; k++) {
        const d = f.r * 0.45 * ((k % 7) / 7);
        const h = appliquerFormes([f], d * Math.cos(k), d * Math.sin(k), sol(d * Math.cos(k), d * Math.sin(k)));
        expect(h).toBeGreaterThan(10 + 40 * 0.89);
        expect(h).toBeLessThan(10 + 40 * 1.01);
      }
    }
  });

  it('en mer, la hauteur compte depuis la surface ; objets protégés contournés', () => {
    const f = forme('mont', { y: -16, h: 100 });
    expect(releve(f, -16).max).toBeGreaterThan(90);
    expect(releve(f, -16).max).toBeLessThan(108);
    const g = forme('mont', { gardes: [[0, 0, 12]] });
    for (const [x, z] of [[0, 0], [8, 6], [-11, 0]]) expect(appliquerFormes([g], x, z, 10)).toBe(10);
    expect(releve(g).max).toBeGreaterThan(40);
  });

  it('objets regroupés : chacun reste couvert, une ville tient en peu de disques', () => {
    const ville = Array.from({ length: 345 }, (_, i) => [300 * Math.sin(i * 1.7) * ((i % 23) / 23), 300 * Math.cos(i * 2.9) * ((i % 19) / 19), 2 + (i % 7)]);
    const g = grouperGardes([...ville, [0, 0, 70], [5000, 0, 5]], [-400, -400, 400, 400]);
    expect(g.length).toBeLessThan(200);
    for (const [x, z, r] of [...ville, [0, 0, 70]]) expect(g.some(([a, b, c]) => Math.hypot(x - a, z - b) + r <= c + 1e-6)).toBe(true);
    expect(g.some(([x]) => x > 1000)).toBe(false);
  });
});

describe('données', () => {
  it('fichier : formes lues, écrites, vérifiées ; sans forme, rien ne change dans un ancien fichier', () => {
    const json = JSON.parse(fs.readFileSync(new URL('../src/world/terrain.json', import.meta.url), 'utf8'));
    delete json.formes;
    const seul = lireCouche(json);
    const e0 = empreinte(seul);
    expect(formaterCouche(versJSON(seul))).not.toContain('formes');
    for (const [k, t] of types.entries()) poserForme(seul, `f-${k}`, creerForme({ id: `f-${k}`, t, x: k * 100.123, z: -k * 33.777, rot: k, gardes: [[1.23, 4, 5]] }));
    const relue = lireCouche(JSON.parse(formaterCouche(versJSON(seul))));
    expect(relue.formes).toEqual(seul.formes);
    expect(empreinte(relue)).toBe(empreinte(seul));
    expect(empreinte(seul)).not.toBe(e0);
    for (const [k] of types.entries()) poserForme(seul, `f-${k}`, null);
    expect(empreinte(seul)).toBe(e0);
    expect(() => lireFormes([{ id: 'a', t: 'pyramide', x: 0, z: 0 }])).toThrow();
    expect(() => lireFormes([{ id: 'a', t: 'mont', x: NaN, z: 0 }])).toThrow();
    expect(() => lireFormes([forme('mont'), forme('dunes')])).toThrow();
    expect(() => lireFormes(Array.from({ length: FORMES_MAX + 1 }, (_, i) => ({ id: `${i}`, t: 'mont', x: 0, z: 0 })))).toThrow();
  });

  it('retirer puis remettre à sa place : même couche', () => {
    const c = creerCouche();
    for (const id of ['a', 'b', 'c']) poserForme(c, id, creerForme({ id, t: 'colline', x: 0, z: 0 }));
    const e = empreinte(c);
    const b = c.formes[1];
    expect(poserForme(c, 'b', null)).toEqual(boiteForme(b));
    poserForme(c, 'b', b, 1);
    expect(empreinte(c)).toBe(e);
    expect(poserForme(c, 'z', null)).toBe(null);
  });
});

describe('dans les îles', () => {
  const desc = ILE_BY_ID.get('ile-aux-fleurs');
  it('retouche = plan complet, au bit près, pour chaque type, avec un coup de pinceau dessus ; aperçu = relief final', () => {
    const plan = buildPlan(desc, creerCouche());
    const H0 = plan.H.slice();
    const c = creerCouche();
    coupDePinceau(c, { x: desc.x, z: desc.z, rayon: 30, force: 6 });
    retoucher(plan, c, [desc.x - 30, desc.z - 30, desc.x + 30, desc.z + 30]);
    for (const [k, t] of types.entries()) {
      const a = k * 0.8;
      const f = creerForme({ id: t, t, x: desc.x + 60 * Math.cos(a), z: desc.z + 60 * Math.sin(a), y: 8, r: 45, h: 14, rot: a, graine: k });
      retoucher(plan, c, poserForme(c, t, f));
    }
    const complet = buildPlan(desc, c);
    for (const nom of ['H', 'Z', 'C', 'A', 'ids', 'items', 'wetDist', 'coastDist']) expect(plan[nom], nom).toEqual(complet[nom]);
    const { n, s, ext, M, Hb, H } = complet;
    let vus = 0;
    for (let q = 0; q < H.length; q++) {
      if (!M[q]) continue;
      const i = q % n;
      const h = Hb[q] + (M[q] / 255) * decalage(c, desc.x - ext + i * s, desc.z - ext + ((q - i) / n) * s, Hb[q]);
      if (Math.abs(h - H[q]) > 1e-4) vus++;
    }
    expect(vus).toBe(0);
    // tout retirer : relief d'origine
    for (const t of types) retoucher(plan, c, poserForme(c, t, null));
    coupDePinceau(c, { x: desc.x, z: desc.z, rayon: 30, force: 6, sens: -1 });
    retoucher(plan, c, [desc.x - 34, desc.z - 34, desc.x + 34, desc.z + 34]);
    expect(valeur(c, desc.x, desc.z)).toBe(0);
    expect(plan.H).toEqual(H0);
  }, 60000);

  it('un volcan en pleine mer : sections créées, il émerge, raccords exacts', () => {
    const c = creerCouche();
    const f = creerForme({ id: 'v', t: 'volcan', x: 5120, z: -1536, y: -16, h: 180, r: 380 });
    poserForme(c, 'v', f);
    const S = sectionsMer(c);
    expect(S.length).toBeGreaterThanOrEqual(4);
    const plans = S.map((d) => [d, buildPlanMer(d, c)]);
    let hmax = 0;
    const vus = new Map();
    for (const [d, p] of plans) {
      for (let j = 2; j < p.n - 2; j++) for (let i = 2; i < p.n - 2; i++) {
        const h = p.H[j * p.n + i];
        hmax = Math.max(hmax, h);
        const cle = `${d.x - p.ext + i * p.s},${d.z - p.ext + j * p.s}`;
        if (vus.has(cle)) expect(h).toBe(vus.get(cle));
        else if (i === 2 || j === 2 || i === p.n - 3 || j === p.n - 3) vus.set(cle, h);
      }
    }
    expect(hmax).toBeGreaterThan(165);
    expect(hmax).toBeLessThan(190);
  }, 60000);

  it('une montagne sur le château : la plate-forme ne bouge pas', () => {
    const ile = ILE_BY_ID.get('grande-ile');
    const pose = ile.poses.find((p) => p.t === 'chateau_fondations');
    const plan = buildPlan(ile, creerCouche());
    const k = Math.round((pose.at[1] + plan.ext) / plan.s) * plan.n + Math.round((pose.at[0] + plan.ext) / plan.s);
    const avant = plan.H[k];
    const c = creerCouche();
    const t0 = performance.now();
    const b = poserForme(c, 'm', creerForme({ id: 'm', t: 'mont', x: ile.x + pose.at[0] + 60, z: ile.z + pose.at[1], y: avant, h: 120, r: 300 }));
    retoucher(plan, c, b);
    console.log(`retouche Grande Île, montagne de 300 m : ${(performance.now() - t0).toFixed(0)} ms`);
    expect(plan.H[k]).toBe(avant);
  }, 60000);
});

it('fleurs lointaines remplacées par une retouche : l’ancien dessin quitte la scène', () => {
  let sorties = 0;
  const lot = { group: { removeFromParent: () => sorties++ }, blocs: [{ mesh: { geometry: { dispose: () => sorties++ } } }] };
  const F = { blocs: new Set([lot]) };
  FleursLoin.prototype.retirer.call(F, lot);
  FleursLoin.prototype.retirer.call(F, lot);
  expect(sorties).toBe(2);
  expect(F.blocs.size).toBe(0);
});

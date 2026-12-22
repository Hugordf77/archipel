// Atelier du monde, étape 3e (docs/atelier-monde/PLAN.md) : lacs, ruisseaux, rivières et fleuves (world/edition/eaux.js).
import { describe, it, expect } from 'vitest';
import { creerCouche, lireCouche, versJSON, formaterCouche, empreinte, coupDePinceau, poserEau, poserForme } from '../src/world/edition/couche.js';
import { creerForme } from '../src/world/edition/formesDonnees.js';
import { creerEau, boiteEau, lireEaux, nomEau, EAUX_MAX, PORTEE } from '../src/world/edition/eauxDonnees.js';
import { solEaux, niveauEaux, natureEaux, contourLac, niveauLac, tracer, tirer, traceCours, eauSous } from '../src/world/edition/eaux.js';
import { peindreTerre, finirTerres, natureDe } from '../src/world/edition/terres.js';
import { buildPlan, buildPlanMer } from '../src/world/islands/gen/plan.js';
import { cropPlan } from '../src/world/islands/gen/sections.js';
import { Surface, buildLOD2 } from '../src/world/islands/gen/surface.js';
import { retoucher } from '../src/world/islands/gen/edition.js';
import { sectionsMer } from '../src/world/islands/gen/mer.js';
import { Z } from '../src/world/islands/gen/zones.js';
import { ILE_BY_ID } from '../src/world/islands/regions.js';

const lac = (o = {}) => creerEau({ id: 'l', t: 'lac', x: 0, z: 0, y: 10, r: 60, a: 1, p: 6, graine: 3, ...o });
// pente douce vers les x croissants, mer à partir de x = 500
const pente = (x, z) => 20 - x * 0.04 + 0.4 * Math.sin(z / 30) + (x > 500 ? -(x - 500) * 0.05 : 0);
const droit = (x0, z0, x1, z1, n = 30) => Array.from({ length: n + 1 }, (_, k) => [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);

import { KIND_INDEX } from '../src/world/islands/gen/kinds.js';

describe('lacs', () => {
  it('fond à la profondeur voulue, rive au niveau de l’eau, digue là où le sol est plus bas, rien au loin', () => {
    for (const [r, a, graine] of [[12, 1, 1], [60, 2, 2], [500, 1.5, 9]]) {
      const L = lac({ r, a, graine, rot: 0.8, x: 300, z: -200 });
      expect(solEaux([L], L.x, L.z, 11)).toBeCloseTo(4, 1);
      expect(niveauEaux([L], L.x, L.z)).toBe(10);
      expect(natureEaux([L], L.x, L.z)).toBe(1);
      for (const [x, z] of contourLac(L, 90, -1.5)) expect(solEaux([L], x, z, 30)).toBeLessThan(10);
      for (const [x, z] of contourLac(L, 90, 3)) {
        // sol plus bas que l'eau : la digue la retient ; plus haut : le talus descend jusqu'à elle
        expect(solEaux([L], x, z, 2)).toBeGreaterThan(10.04);
        expect(solEaux([L], x, z, 60)).toBeLessThan(10 + 6);
        expect(niveauEaux([L], x, z)).toBe(0);
      }
      const b = boiteEau(L);
      for (const [x, z] of contourLac(L, 40, PORTEE + 40)) for (const h of [-5, 11, 60]) if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) expect(solEaux([L], x, z, h)).toBe(h);
      for (const [x, z] of contourLac(L, 200)) {
        expect(x).toBeGreaterThan(b[0] + PORTEE * 0.9);
        expect(z).toBeLessThan(b[3] - PORTEE * 0.9);
      }
    }
  });

  it('niveau naturel : sous presque toute la rive, même en pente', () => {
    const L = lac({ x: 100 });
    const y = niveauLac(L, pente);
    const rive = contourLac(L, 72, 2).map(([x, z]) => pente(x, z));
    expect(rive.filter((h) => h > y).length).toBeGreaterThan(72 * 0.75);
    expect(y).toBeGreaterThan(Math.min(...rive) - 0.5);
  });
});

describe('cours d’eau', () => {
  it('descend toujours, dans quelque sens qu’on le dessine, jusqu’à la mer', () => {
    for (const trait of [droit(0, 0, 620, 60), droit(620, 60, 0, 0)]) {
      const T = tracer(trait, { l: 14, sol: pente });
      expect(T.fin).toBe('mer');
      expect(T.pts[0][0]).toBeLessThan(20);
      for (let k = 1; k < T.pts.length; k++) expect(T.pts[k][2]).toBeLessThanOrEqual(T.pts[k - 1][2]);
      expect(T.pts.at(-1)[2]).toBeLessThan(0);
      const c = creerEau({ id: 'r', t: 'cours', l: 14, ...T });
      const { P } = traceCours(c);
      for (const [x, z, y] of P.filter((q) => q[0] > 30 && q[0] < 480)) {
        expect(solEaux([c], x, z, pente(x, z))).toBeLessThan(y - 0.8);
        expect(niveauEaux([c], x, z)).toBeCloseTo(y, 1);
        expect(y).toBeLessThan(pente(x, z));
        expect(natureEaux([c], x, z)).toBe(2);
        // hors de l'eau, à 15 m de l'axe : la berge tient
        expect(solEaux([c], x, z + 15, pente(x, z + 15))).toBeGreaterThan(y);
      }
    }
  });

  it('traverse une colline en gorge, sort d’un lac et se jette dans un autre', () => {
    const bosse = (x, z) => pente(x, z) + 30 * Math.exp(-((x - 250) ** 2) / 3000);
    const T = tracer(droit(0, 0, 480, 0), { l: 20, sol: bosse });
    expect(T.gorge).toBeGreaterThan(25);
    expect(T.fin).toBe(null);
    const c = creerEau({ id: 'r', t: 'cours', l: 20, ...T });
    expect(solEaux([c], 250, 0, bosse(250, 0))).toBeLessThan(15);
    expect(solEaux([c], 250, 100, 90)).toBeGreaterThan(40); // versant raide
    const A = lac({ id: 'a', x: 0, y: 19, r: 40 });
    const B = lac({ id: 'b', x: 400, y: 5, r: 40 });
    const eau = (x, z) => niveauEaux([A, B], x, z);
    const D = tracer(droit(400, 0, 0, 0), { l: 8, sol: (x, z) => solEaux([A, B], x, z, pente(x, z)), eau });
    expect([D.plein, D.debut, D.fin]).toEqual([true, 'eau', 'eau']);
    expect(D.pts[0][2]).toBeCloseTo(18.9, 2);
    expect(D.pts.at(-1)[2]).toBeCloseTo(4.7, 1);
    // la digue du lac du haut est percée : le lit passe
    const R = creerEau({ id: 'r', t: 'cours', l: 8, ...D });
    for (const [x, z, y] of traceCours(R).P) expect(solEaux([A, B, R], x, z, pente(x, z))).toBeLessThan(y);
  });

  it('refus : trop court, ou tout en mer ; coude tiré à la souris', () => {
    expect(tracer([[0, 0], [5, 0]], { l: 4, sol: pente }).refus).toBe('court');
    expect(tracer(droit(700, 0, 900, 0), { l: 4, sol: pente }).refus).toBe('mer');
    const P = droit(0, 0, 200, 0, 20);
    const Q = tirer(P, 10, 0, 40, 60);
    expect(Q[10][1]).toBe(40);
    expect(Q[0]).toEqual([0, 0]);
    expect(Q[13][1]).toBeGreaterThan(5);
    expect(Q[13][1]).toBeLessThan(35);
  });
});

describe('données', () => {
  it('fichier : eaux lues, écrites, vérifiées ; sans eau, rien ne change', () => {
    const c = creerCouche();
    const e0 = empreinte(c);
    expect(formaterCouche(versJSON(c))).not.toContain('"eaux"');
    const r = creerEau({ id: 'r', t: 'cours', l: 60, ...tracer(droit(0, 0, 620, 60), { l: 60, sol: pente }) });
    poserEau(c, 'l', lac());
    expect(poserEau(c, 'r', r)).toEqual(boiteEau(r));
    const relue = lireCouche(JSON.parse(formaterCouche(versJSON(c))));
    expect(relue.eaux).toEqual(c.eaux);
    expect(empreinte(relue)).toBe(empreinte(c));
    expect(empreinte(c)).not.toBe(e0);
    expect(eauSous(c.eaux, -30, 0).id).toBe('l');
    expect(eauSous(c.eaux, 0, 900)).toBe(null);
    expect([nomEau(r), nomEau(lac()), nomEau(lac({ r: 15 }))]).toEqual(['Fleuve', 'Lac', 'Étang']);
    poserEau(c, 'l', null);
    poserEau(c, 'r', null);
    expect(empreinte(c)).toBe(e0);
    expect(() => lireEaux([{ id: 'a', t: 'geyser' }])).toThrow();
    expect(() => lireEaux([{ id: 'a', t: 'lac', x: NaN, z: 0, y: 2 }])).toThrow();
    expect(() => lireEaux([{ id: 'a', t: 'cours', l: 4, pts: [[0, 0, 1]] }])).toThrow();
    expect(() => lireEaux([lac(), lac()])).toThrow();
    expect(() => lireEaux(Array.from({ length: EAUX_MAX + 1 }, (_, i) => lac({ id: `${i}` })))).toThrow();
  });
});

describe('dans les îles', () => {
  const desc = ILE_BY_ID.get('ile-aux-fleurs');
  const champs = ['H', 'Z', 'C', 'A', 'ids', 'items', 'wetDist', 'coastDist'];
  const solDe = (plan) => (x, z) => plan.H[Math.round((z - desc.z + plan.ext) / plan.s) * plan.n + Math.round((x - desc.x + plan.ext) / plan.s)];

  it('retouche = plan complet, au bit près ; rives, vie de l’eau, relief au mètre ; tout retirer = île d’origine', () => {
    const plan = buildPlan(desc, creerCouche());
    const avant = Object.fromEntries(champs.map((k) => [k, plan[k].slice()]));
    const c = creerCouche();
    const sol = solDe(plan);
    // point le plus haut de l'île
    let k = 0;
    for (let q = 0; q < plan.H.length; q++) if (plan.H[q] > plan.H[k]) k = q;
    const X = desc.x - plan.ext + (k % plan.n) * plan.s;
    const Zz = desc.z - plan.ext + Math.floor(k / plan.n) * plan.s;
    const L0 = creerEau({ id: 'l', t: 'lac', x: X, z: Zz, y: 1, r: 22, p: 3, graine: 5 });
    const L = creerEau({ ...L0, y: niveauLac(L0, sol) });
    retoucher(plan, c, poserEau(c, 'l', L));
    const T = tracer(droit(X, Zz, X + 700, Zz + 200, 60), { l: 9, sol, eau: (x, z) => niveauEaux(c.eaux, x, z) });
    expect([T.debut, T.fin]).toEqual(['eau', 'mer']);
    const R = creerEau({ id: 'r', t: 'cours', l: 9, ...T });
    retoucher(plan, c, poserEau(c, 'r', R));
    // une forme et un coup de pinceau par-dessus : l'eau garde son lit
    retoucher(plan, c, poserForme(c, 'f', creerForme({ id: 'f', t: 'colline', x: X + 60, z: Zz + 20, y: 5, r: 45, h: 9, graine: 2 })));
    coupDePinceau(c, { x: X, z: Zz, rayon: 30, force: 8 });
    retoucher(plan, c, [X - 32, Zz - 32, X + 32, Zz + 32]);
    const complet = buildPlan(desc, c);
    for (const nom of champs) expect(plan[nom], nom).toEqual(complet[nom]);
    // l'eau est de l'eau : fond, zone, distance ; aucune plante dedans
    const surf = new Surface(plan, null, c);
    let lacs = 0;
    let rivieres = 0;
    for (let q = 0; q < plan.H.length; q++) {
      const x = desc.x - plan.ext + (q % plan.n) * plan.s;
      const z = desc.z - plan.ext + Math.floor(q / plan.n) * plan.s;
      const w = natureEaux(c.eaux, x, z);
      if (!w) continue;
      expect(plan.wetDist[q]).toBe(0);
      if (plan.Z[q] === Z.LAC) lacs++;
      if (plan.Z[q] === Z.RIVIERE) rivieres++;
      const n = niveauEaux(c.eaux, x, z);
      expect(plan.H[q]).toBeLessThan(n + 0.01);
      expect(surf.waterLevel(x - desc.x, z - desc.z)).toBeCloseTo(n, 5);
      expect(surf.height(x - desc.x, z - desc.z)).toBeLessThan(n + 0.05);
    }
    expect(lacs).toBeGreaterThan(50);
    expect(rivieres).toBeGreaterThan(60);
    // aucune plante dans l'eau ; des blocs dans les cours d'eau seulement (gen/flora.js)
    const BLOCS = [KIND_INDEX.rocher, KIND_INDEX.rocher_mousse];
    for (let q = 0; q < plan.items.length; q += 7) {
      const e = eauSous(c.eaux, desc.x + plan.items[q + 1], desc.z + plan.items[q + 3], -3);
      if (e) expect([e.t, BLOCS.includes(plan.items[q])]).toEqual(['cours', true]);
    }
    // de près comme de loin, l'eau tient : à 2 m de la rive, le sol au mètre la dépasse
    for (const [x, z] of contourLac(L, 60, 2)) if (!eauSous([R], x, z, 6)) expect(surf.height(x - desc.x, z - desc.z)).toBeGreaterThan(L.y);
    expect(buildLOD2(desc, null, c).positions).not.toEqual(buildLOD2(desc, null, creerCouche()).positions);
    // tout retirer
    coupDePinceau(c, { x: X, z: Zz, rayon: 30, force: 8, sens: -1 });
    retoucher(plan, c, [X - 32, Zz - 32, X + 32, Zz + 32]);
    retoucher(plan, c, poserForme(c, 'f', null));
    retoucher(plan, c, poserEau(c, 'l', null));
    retoucher(plan, c, poserEau(c, 'r', null));
    for (const nom of champs) expect(plan[nom], nom).toEqual(avant[nom]);
  }, 60000);

  it('sur une terre nouvelle : lac et fleuve, raccords exacts entre sections', () => {
    const c = creerCouche();
    peindreTerre(c, { x: 5120, z: -1536, rayon: 700, nature: natureDe(0, 3) });
    finirTerres(c, [4300, -2400, 5900, -700]);
    const L = creerEau({ id: 'l', t: 'lac', x: 5120, z: -1536, y: 9, r: 120, a: 1.4, p: 7, graine: 8 });
    poserEau(c, 'l', L);
    const F = creerEau({ id: 'f', t: 'cours', l: 50, plein: true, pts: [[5120, -1536, 8.9], [5250, -1500, 8], [5400, -1560, 5], [5700, -1500, 0.04], [6000, -1500, -0.8]] });
    poserEau(c, 'f', F);
    const plans = sectionsMer(c).map((d) => [d, buildPlanMer(d, c)]);
    const vus = new Map();
    let eau = 0;
    for (const [d, p] of plans) {
      expect([p.ax, p.az]).toEqual([d.x, d.z]);
      const surf = new Surface(p, null, c);
      for (let j = 2; j < p.n - 2; j++) for (let i = 2; i < p.n - 2; i++) {
        const h = p.H[j * p.n + i];
        const x = d.x - p.ext + i * p.s;
        const z = d.z - p.ext + j * p.s;
        const cle = `${x},${z}`;
        if (vus.has(cle)) expect(h).toBe(vus.get(cle));
        else if (i === 2 || j === 2 || i === p.n - 3 || j === p.n - 3) vus.set(cle, h);
        const n = niveauEaux(c.eaux, x, z);
        if (!n) continue;
        eau++;
        expect(h).toBeLessThan(n + 0.01);
        expect(surf.waterLevel(x - d.x, z - d.z)).toBeCloseTo(n, 5);
      }
    }
    expect(eau).toBeGreaterThan(4000);
  }, 60000);

  it('sections d’une grande île : centre absolu juste', () => {
    const P = { n: 5, s: 256, ext: 512, ax: 100, az: -50, H: new Float32Array(25), items: [], ids: [], rivers: [], lakes: [] };
    const q = cropPlan(P, { id: 's', section: { cx: 256, cz: -256 } });
    expect([q.ax, q.az]).toEqual([356, -306]);
  });

  it('durées : un fleuve de 2 km sur la Grande Île', () => {
    const ile = ILE_BY_ID.get('grande-ile');
    const plan = buildPlan(ile, creerCouche());
    const c = creerCouche();
    const sol = (x, z) => plan.H[Math.max(0, Math.min(plan.n - 1, Math.round((z - ile.z + plan.ext) / plan.s))) * plan.n + Math.max(0, Math.min(plan.n - 1, Math.round((x - ile.x + plan.ext) / plan.s)))];
    const trait = droit(ile.x, ile.z, ile.x + 1800, ile.z + 900, 200).map(([x, z], k) => [x + 60 * Math.sin(k / 9), z + 60 * Math.cos(k / 11)]);
    const t0 = performance.now();
    const T = tracer(trait, { l: 60, sol });
    const F = creerEau({ id: 'f', t: 'cours', l: 60, ...T });
    const t1 = performance.now();
    const b = poserEau(c, 'f', F);
    solEaux(c.eaux, ile.x, ile.z, 0);
    const t2 = performance.now();
    let n = 0;
    for (let z = b[1]; z < b[3]; z += 4) for (let x = b[0]; x < b[2]; x += 4, n++) solEaux(c.eaux, x, z, 20);
    const t3 = performance.now();
    retoucher(plan, c, b);
    console.log(`fleuve ${T.pts.length} points, gorge ${T.gorge.toFixed(0)} m, fin ${T.fin} : tracé ${(t1 - t0).toFixed(0)} ms, préparation ${(t2 - t1).toFixed(0)} ms, sol ${(t3 - t2).toFixed(0)} ms pour ${n} cases, retouche ${(performance.now() - t3).toFixed(0)} ms`);
    expect(T.refus).toBe(undefined);
  }, 60000);
});

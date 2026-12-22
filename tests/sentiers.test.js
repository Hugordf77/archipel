import { describe, it, expect } from 'vitest';
import { eauSous } from '../src/world/edition/eaux.js';
import { SENTIERS, MASSIFS, sentierPres, massifEn, horsSentier, pasPermis, sentiersDuPlan, REPLAT, MONTEE } from '../src/world/chemins/sentiers.js';
import { tracer, adoucir, entailler, decroiser } from '../src/world/chemins/traceur.js';
import { COUCHE } from '../src/world/edition/terrain.js';
import { creerCouche } from '../src/world/edition/couche.js';
import { buildPlan, buildPlanMer } from '../src/world/islands/gen/plan.js';
import { sectionsMer } from '../src/world/islands/gen/mer.js';
import { bicubic } from '../src/world/islands/gen/grid.js';
import { ARCHIPEL } from '../src/world/archipel.js';

const longueur = (p) => p.slice(1).reduce((l, q, k) => l + Math.hypot(q[0] - p[k][0], q[1] - p[k][1]), 0);

describe('moteur de sentiers', () => {
  // versant régulier, pente 1 vers les z croissants
  const sol = (x, z) => Math.max(0, z);
  it('monte un versant raide en lacets, sans dépasser la pente visée', () => {
    const t = tracer([0, 0], [0, 80], { sol, boite: [-300, -80, 300, 200], pente: 0.22 });
    const p = adoucir(t, sol, { max: 0.34 });
    expect(longueur(p)).toBeGreaterThan(230);
    for (let k = 1; k < p.length; k++) expect(Math.abs(p[k][2] - p[k - 1][2]) / Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])).toBeLessThan(0.36);
  });
  it('contourne ce qui est interdit et dit non quand rien ne passe', () => {
    const mur = (x, z) => Math.abs(z - 40) < 12 && x < 60;
    const t = tracer([0, 0], [0, 80], { sol: () => 5, boite: [-100, -40, 200, 120], interdit: mur });
    expect(Math.max(...t.map((p) => p[0]))).toBeGreaterThanOrEqual(56);
    expect(tracer([0, 0], [0, 80], { sol: () => 5, boite: [-100, -40, 200, 120], interdit: (x, z) => Math.abs(z - 40) < 12 })).toBeNull();
  });
  it('coupe les boucles et taille un replat', () => {
    expect(longueur(decroiser([[0, 0], [20, 0], [20, 20], [10, 20], [10, -20]]))).toBeCloseTo(30, 5);
    const w = 41;
    const H = Float32Array.from({ length: w * w }, (_, k) => Math.floor(k / w) * 4);
    entailler(H, { w, h: w, s: 4, x0: 0, z0: 0 }, [[[0, 80, 80], [160, 80, 80]]]);
    expect(H[20 * w + 20]).toBe(80);
    expect(H[21 * w + 20]).toBe(80);
    expect(H[24 * w + 20]).toBe(96);
  });
});

describe('sentiers du jeu', () => {
  it('distance et massifs', () => {
    const s = SENTIERS.find((q) => q.id === 'grande-chaine');
    const k = 3 * 250;
    const g = sentierPres(s.pts[k], s.pts[k + 1]);
    expect(g.d).toBeLessThan(0.01);
    expect(g.y).toBeCloseTo(s.pts[k + 2], 1);
    expect(massifEn(s.pts[k], s.pts[k + 1]).id).toBe('grande-chaine');
    expect(horsSentier(s.pts[k], s.pts[k + 1])).toBe(false);
    expect(massifEn(8, -780)).toBeNull();
    expect(MASSIFS).toHaveLength(3);
  });
  it('hors sentier, la montagne arrête les montées raides ; ailleurs rien ne change', () => {
    const [x, z] = [600, 700]; // versant sud, loin de tout sentier
    expect(horsSentier(x, z)).toBe(true);
    const sol = () => 0;
    expect(pasPermis(x, z, x + 0.1, z, 0.1 * (MONTEE + 0.1) + 0.05, 0.1, 1, 0, sol)).toBe(false);
    expect(pasPermis(x, z, x + 1, z, MONTEE - 0.1, 1, 1, 0, sol)).toBe(true);
    expect(pasPermis(x, z, x + 1, z, -3, 1, 1, 0, sol)).toBe(true);
    expect(pasPermis(8, -780, 9, -780, 1.4, 1, 1, 0, sol)).toBe(true);
  });
  it('sans relief ajouté, aucun sentier peint', () => {
    expect(sentiersDuPlan(creerCouche(), 0, 500, 600)).toHaveLength(0);
    expect(sentiersDuPlan(COUCHE, 0, 500, 600).length).toBeGreaterThan(10);
  });
  it('le relief généré porte chaque sentier : replat à sa hauteur, pente praticable', () => {
    const plans = [];
    const boite = (cx, cz, r) => SENTIERS.some((s) => s.pts.some((v, k) => k % 3 === 0 && Math.abs(v - cx) < r && Math.abs(s.pts[k + 1] - cz) < r));
    for (const d of ARCHIPEL.islands) if (boite(d.x, d.z, d.r)) plans.push([buildPlan(d, COUCHE), d.x, d.z]);
    for (const d of sectionsMer(COUCHE)) if (boite(d.x, d.z, 256)) plans.push([buildPlanMer(d, COUCHE), d.x, d.z]);
    const sol = (x, z) => Math.max(...plans.map(([p, cx, cz]) => (Math.abs(x - cx) < p.ext - 8 && Math.abs(z - cz) < p.ext - 8 ? bicubic(p.H, p.n, (x - cx + p.ext) / p.s, (z - cz + p.ext) / p.s) : -99)));
    for (const s of SENTIERS) {
      let loin = 0;
      let pire = 0;
      const n = s.pts.length / 3;
      for (let k = 1; k < n; k++) {
        const [x0, z0] = [s.pts[k * 3 - 3], s.pts[k * 3 - 2]];
        const [x, z, y] = [s.pts[k * 3], s.pts[k * 3 + 1], s.pts[k * 3 + 2]];
        // à gué, le sentier descend dans le vallon de la rivière (moins de 70 cm d'eau : tests/rivieres.test.js) ; pente tenue
        const gue = !!eauSous(COUCHE.eaux, x, z, 45);
        if (Math.abs(sol(x, z) - y) > (gue ? 4.5 : 1.5)) loin++;
        pire = Math.max(pire, Math.abs(sol(x, z) - sol(x0, z0)) / (Math.hypot(x - x0, z - z0) || 1));
      }
      expect([s.id, loin]).toEqual([s.id, 0]);
      expect(pire, s.id).toBeLessThan(0.62);
    }
  }, 60000);
  it('un cairn ou un banc ne se pose jamais au milieu du passage', () => {
    for (const s of SENTIERS) expect(s.l / 2 + 1.1).toBeLessThan(REPLAT);
  });
});

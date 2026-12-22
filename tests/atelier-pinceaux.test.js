// Atelier du monde, étape 3a (docs/atelier-monde/PLAN.md) : pinceaux lisser et aplanir (world/edition/pinceaux.js).
import { describe, it, expect } from 'vitest';
import { creerCouche, coupDePinceau, valeur, empreinte, extraireDiff, appliquerDiff, unirBoites } from '../src/world/edition/couche.js';
import { lisserPinceau, aplanirPinceau } from '../src/world/edition/pinceaux.js';
import { buildPlan } from '../src/world/islands/gen/plan.js';
import { retoucher } from '../src/world/islands/gen/edition.js';
import { ILE_BY_ID } from '../src/world/islands/regions.js';

// sol d'essai : base(x, z) et retouches, masque facultatif (part du pinceau suivie par le relief)
const solDe = (c, base, masque = () => 1) => (x, z) => base(x, z) + masque(x, z) * valeur(c, x, z);
const geste = () => ({ avant: new Map(), etat: new Map() });
const collines = (x, z) => 20 + 9 * Math.sin(x / 17) * Math.cos(z / 13) + 3 * Math.sin(x / 6);
const rugosite = (sol, x0, z0, r) => {
  let s = 0;
  for (let z = z0 - r; z <= z0 + r; z += 4) for (let x = x0 - r; x <= x0 + r; x += 4) s += Math.abs(sol(x - 4, z) + sol(x + 4, z) + sol(x, z - 4) + sol(x, z + 4) - 4 * sol(x, z));
  return s;
};

describe('aplanir', () => {
  it('met la part pleine à la cible, garde un talus au bord, rien au-delà ; insister ne change plus rien', () => {
    const c = creerCouche();
    const sol = solDe(c, collines);
    const g = geste();
    const o = { x: 10, z: -20, rayon: 60, douceur: 0.5, cible: 22, sol, ...g };
    for (let q = 0; q < 200; q++) aplanirPinceau(c, { ...o, pas: 0.3 });
    const e = empreinte(c);
    expect(aplanirPinceau(c, { ...o, pas: 0.3 })).toBe(null);
    expect(empreinte(c)).toBe(e);
    let marche = 0;
    for (let z = -100; z <= 60; z += 4) {
      for (let x = -72; x <= 92; x += 4) {
        const d = Math.hypot(x - 10, z + 20);
        if (d <= 30) expect(sol(x, z)).toBeCloseTo(22, 3);
        if (d >= 60) expect(valeur(c, x, z)).toBe(0);
        // jamais plus loin de la cible qu'au départ
        expect(Math.abs(sol(x, z) - 22)).toBeLessThanOrEqual(Math.abs(collines(x, z) - 22) + 1e-3);
        marche = Math.max(marche, Math.abs(valeur(c, x + 4, z) - valeur(c, x, z)));
      }
    }
    // retouche : au plus 14 m d'écart fondus sur 30 m, sans marche (bosses d'origine comprises)
    expect(marche).toBeLessThan(6);
  });

  it('un trait trace une terrasse : tout le parcours est à la cible', () => {
    const c = creerCouche();
    const sol = solDe(c, collines);
    const g = geste();
    for (let x = 0; x <= 200; x += 10) aplanirPinceau(c, { x, z: 0, rayon: 30, douceur: 0.4, cible: 18, pas: 50, sol, ...g });
    for (let x = 0; x <= 200; x += 4) for (const z of [-16, 0, 16]) expect(sol(x, z)).toBeCloseTo(18, 3);
  });

  it('près d’un lieu protégé : les décalages restent bornés au chemin à faire', () => {
    const c = creerCouche();
    const masque = (x) => Math.max(0, Math.min(1, x / 40));
    const sol = solDe(c, () => 10, masque);
    const g = geste();
    for (let q = 0; q < 500; q++) {
      aplanirPinceau(c, { x: 0, z: 0, rayon: 60, cible: 30, pas: 1, sol, ...g });
    }
    for (const a of c.carreaux.values()) for (const v of a) expect(v).toBeLessThanOrEqual(20.001);
  });
});

describe('lisser', () => {
  it('fait fondre les bosses ; les bords restent raccordés', () => {
    const c = creerCouche();
    const sol = solDe(c, collines);
    const g = geste();
    const r0 = rugosite(sol, 0, 0, 24);
    for (let q = 0; q < 60; q++) lisserPinceau(c, { x: 0, z: 0, rayon: 60, douceur: 0.6, part: 0.2, sol, ...g });
    expect(rugosite(sol, 0, 0, 24)).toBeLessThan(r0 * 0.2);
    expect(valeur(c, 60, 0)).toBe(0);
    expect(valeur(c, 0, -64)).toBe(0);
  });

  it('une pente régulière ne bouge pas', () => {
    const c = creerCouche();
    const sol = solDe(c, (x, z) => 40 + 0.3 * x - 0.15 * z);
    const g = geste();
    for (let q = 0; q < 30; q++) lisserPinceau(c, { x: 30, z: 30, rayon: 80, part: 0.5, sol, ...g });
    for (const a of c.carreaux.values()) for (const v of a) expect(Math.abs(v)).toBeLessThan(0.01);
  });

  it('à demi protégé : insister longtemps n’emballe pas les décalages', () => {
    const c = creerCouche();
    const masque = (x) => Math.max(0, Math.min(1, x / 40));
    const sol = solDe(c, collines, masque);
    const g = geste();
    for (let q = 0; q < 600; q++) lisserPinceau(c, { x: 10, z: 0, rayon: 60, part: 0.5, sol, ...g });
    for (const a of c.carreaux.values()) for (const v of a) expect(Math.abs(v)).toBeLessThan(24);
  });

  it('relief pas chargé (null) : nœuds laissés tels quels, moyenne sur les nœuds connus', () => {
    const c = creerCouche();
    const plein = solDe(c, collines);
    const sol = (x, z) => (x < 0 ? null : plein(x, z));
    const g = geste();
    for (let q = 0; q < 20; q++) lisserPinceau(c, { x: 0, z: 0, rayon: 40, part: 0.5, sol, ...g });
    expect(valeur(c, -8, 0)).toBe(0);
    expect(valeur(c, 4, 0)).not.toBe(0);
    for (const a of c.carreaux.values()) for (const v of a) expect(Number.isFinite(v)).toBe(true);
    expect(lisserPinceau(c, { x: -900, z: 0, rayon: 40, part: 0.5, sol: () => null, ...geste() })).toBe(null);
  });
});

describe('dans le monde', () => {
  it('annuler rend la couche d’origine au bit près, sur un sol déjà retouché', () => {
    const c = creerCouche();
    coupDePinceau(c, { x: 250, z: 10, rayon: 50, force: 12 });
    const e0 = empreinte(c);
    const sol = solDe(c, collines);
    for (const coup of [(g) => lisserPinceau(c, { x: 256, z: 0, rayon: 50, part: 0.4, sol, ...g }), (g) => aplanirPinceau(c, { x: 256, z: 0, rayon: 50, cible: 5, pas: 4, sol, ...g })]) {
      const g = geste();
      for (let q = 0; q < 8; q++) coup(g);
      const e1 = empreinte(c);
      expect(e1).not.toBe(e0);
      const diffs = JSON.parse(JSON.stringify([...g.avant].map(([cle, a]) => extraireDiff(cle, a, c.carreaux.get(cle))).filter(Boolean)));
      for (const d of diffs) appliquerDiff(c, d, 'avant');
      expect(empreinte(c)).toBe(e0);
      for (const d of diffs) appliquerDiff(c, d, 'apres');
      expect(empreinte(c)).toBe(e1);
      for (const d of diffs) appliquerDiff(c, d, 'avant');
    }
  });

  it('terrasse sur une île : le plan refait est plat à la cible, et la retouche égale le plan complet', () => {
    const desc = ILE_BY_ID.get('ile-aux-fleurs');
    const base = buildPlan(desc, creerCouche());
    const lire = (p, x, z) => {
      const fi = (x - desc.x + p.ext) / p.s;
      const fj = (z - desc.z + p.ext) / p.s;
      const i = Math.floor(fi);
      const j = Math.floor(fj);
      const [u, v, k] = [fi - i, fj - j, j * p.n + i];
      return (p.H[k] * (1 - u) + p.H[k + 1] * u) * (1 - v) + (p.H[k + p.n] * (1 - u) + p.H[k + p.n + 1] * u) * v;
    };
    const c = creerCouche();
    const g = geste();
    const x = desc.x + 20;
    const z = desc.z - 30;
    const cible = lire(base, x, z) + 3;
    const coup = aplanirPinceau(c, { x, z, rayon: 40, douceur: 0.5, cible, pas: 1000, sol: (a, b) => lire(base, a, b), ...g });
    const complet = buildPlan(desc, c);
    let ecart = 0;
    let n = 0;
    for (let b = -14; b <= 14; b += 2) {
      for (let a = -14; a <= 14; a += 2) {
        ecart = Math.max(ecart, Math.abs(lire(complet, x + a, z + b) - cible));
        n++;
      }
    }
    expect(n).toBe(225);
    expect(ecart).toBeLessThan(0.35);
    retoucher(base, c, unirBoites(coup.boite, null));
    expect(base.H).toEqual(complet.H);
  }, 60000);
});

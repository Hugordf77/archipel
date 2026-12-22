// Terres gagnées sur la mer (Atelier du monde) : couche (edition/terres.js) et sections de la mer (gen/mer.js).
import { describe, it, expect } from 'vitest';
import { creerCouche, lireCouche, versJSON, formaterCouche, empreinte, coupDePinceau } from '../src/world/edition/couche.js';
import { peindreTerre, finirTerres, poserTerres, copierTerres, boiteTerres, natureDe, distanceTerre, noeudD, terreEnTexte, terreDepuisTexte, empriseTerres, LOIN, PAS_T } from '../src/world/edition/terres.js';
import { sectionsMer, contexteMer, hauteurMer, zoneMer } from '../src/world/islands/gen/mer.js';
import { buildPlan, buildPlanMer } from '../src/world/islands/gen/plan.js';
import { chenesDeSection } from '../src/world/chenes/neufs.js';
import { ILE_BY_ID } from '../src/world/islands/regions.js';
import { SECTION } from '../src/world/islands/gen/forme.js';
import { ARCHIPEL } from '../src/world/archipel.js';

const LARGE = { x: 5400, z: -800 }; // au large, à l'est du monde
const terre = (o = {}) => {
  const c = creerCouche();
  const b = peindreTerre(c, { ...LARGE, rayon: 700, nature: natureDe(0, 12), ...o });
  return { c, b: finirTerres(c, b) };
};

describe('couche des terres', () => {
  it('peint une terre à l’échelle voulue ; relue du fichier, elle est identique', () => {
    const { c } = terre();
    const e = empriseTerres(c);
    expect(e[2] - e[0]).toBeGreaterThan(1100);
    expect(e[2] - e[0]).toBeLessThan(1700);
    expect(distanceTerre(c, LARGE.x, LARGE.z)).toBeGreaterThan(400);
    expect(distanceTerre(c, LARGE.x - 1500, LARGE.z)).toBe(LOIN);
    const texte = formaterCouche(versJSON(c));
    expect(empreinte(lireCouche(JSON.parse(texte)))).toBe(empreinte(c));
    expect(texte.length).toBeLessThan(200e3);
  });

  it('un ancien fichier, sans terres, se lit toujours ; un carreau abîmé est refusé', () => {
    expect(lireCouche({ version: 1, relief: { carreaux: {} } }).terres.size).toBe(0);
    expect(() => lireCouche({ version: 1, terres: { carreaux: { '0,0': 'AAAA.AAAA' } } })).toThrow();
  });

  it('fin de geste : vraies distances à la côte, même en petits coups ; la refaire ne change rien', () => {
    const c = creerCouche();
    let b = null;
    for (let k = -6; k <= 6; k++) for (let q = -6; q <= 6; q++) b = peindreTerre(c, { x: LARGE.x + k * 80, z: LARGE.z + q * 80, rayon: 100, nature: natureDe(0, 8) }) || b;
    expect(distanceTerre(c, LARGE.x, LARGE.z)).toBeLessThan(130);
    finirTerres(c, [LARGE.x - 700, LARGE.z - 700, LARGE.x + 700, LARGE.z + 700]);
    expect(distanceTerre(c, LARGE.x, LARGE.z)).toBeGreaterThan(400);
    const e = empreinte(c);
    finirTerres(c, [LARGE.x - 700, LARGE.z - 700, LARGE.x + 700, LARGE.z + 700]);
    expect(empreinte(c)).toBe(e);
  });

  it('gardes : la terre ne recouvre pas un disque protégé', () => {
    const { c } = terre({ gardes: [[LARGE.x + 200, LARGE.z, 60]] });
    expect(distanceTerre(c, LARGE.x + 200, LARGE.z)).toBeLessThan(0);
    expect(distanceTerre(c, LARGE.x - 200, LARGE.z)).toBeGreaterThan(0);
  });

  it('mer : la terre ajoutée s’efface ; annuler et refaire rendent les états exacts', () => {
    const { c } = terre();
    const e0 = empreinte(c);
    const avant = new Map();
    const b = peindreTerre(c, { ...LARGE, rayon: 300, terre: false, avant });
    finirTerres(c, b, avant);
    const e1 = empreinte(c);
    expect(e1).not.toBe(e0);
    expect(distanceTerre(c, LARGE.x, LARGE.z)).toBeLessThan(-100);
    const apres = copierTerres(c, avant.keys()).map(([k, t]) => [k, t && terreDepuisTexte(terreEnTexte(t))]);
    for (const [k, t] of avant) if (t) expect(boiteTerres(k, t, c.terres.get(k)) === null || boiteTerres(k, t, c.terres.get(k)).length === 4).toBe(true);
    poserTerres(c, [...avant]);
    expect(empreinte(c)).toBe(e0);
    poserTerres(c, apres);
    expect(empreinte(c)).toBe(e1);
    // tout effacer vide la couche
    finirTerres(c, peindreTerre(c, { ...LARGE, rayon: 2000, terre: false }));
    expect(c.terres.size).toBe(0);
  });
});

describe('sections de la mer', () => {
  const { c } = terre();
  const S = sectionsMer(c);
  const plans = new Map(S.map((d) => [d.id, buildPlanMer(d, c)]));

  it('couvrent toute la terre, sans rien créer ailleurs', () => {
    const cles = new Set(S.map((d) => d.id));
    for (const [cle, t] of c.terres) {
      const [ti, tj] = cle.split(',').map(Number);
      for (let k = 0; k < t.d.length; k++) {
        if (t.d[k] <= 0) continue;
        const x = (ti * 64 + (k % 64)) * PAS_T;
        const z = (tj * 64 + Math.floor(k / 64)) * PAS_T;
        if (!cles.has(`mer~${Math.floor(x / SECTION)}_${Math.floor(z / SECTION)}`)) throw new Error(`terre sans section en ${x}, ${z}`);
      }
    }
    expect(S.length).toBeLessThan(26);
    expect(sectionsMer(creerCouche())).toEqual([]);
  });

  it('raccords exacts entre voisines : relief, couleurs, zones', () => {
    let vus = 0;
    for (const d of S) {
      const v = S.find((q) => q.section.i === d.section.i + 1 && q.section.j === d.section.j);
      if (!v) continue;
      vus++;
      const P = plans.get(d.id);
      const Q = plans.get(v.id);
      const ecart = SECTION / P.s; // même point du monde : colonne i chez l'un, i − ecart chez l'autre
      for (let j = 0; j < P.n; j++) {
        for (let i = ecart; i < P.n; i++) {
          const a = j * P.n + i;
          const b = j * P.n + i - ecart;
          if (P.H[a] !== Q.H[b]) throw new Error(`relief ${d.id} / ${v.id} en ${i}, ${j}`);
          if (P.Z[a] !== Q.Z[b] || P.ZI[a] !== Q.ZI[b]) throw new Error(`zone ${d.id} / ${v.id} en ${i}, ${j} : ${P.Z[a]} ${Q.Z[b]}`);
          for (let q = 0; q < 3; q++) if (P.C[a * 3 + q] !== Q.C[b * 3 + q]) throw new Error(`couleur ${d.id} / ${v.id} en ${i}, ${j}`);
        }
      }
    }
    expect(vus).toBeGreaterThan(4);
  });

  it('montagnes au cœur, plages au bord, végétation, identifiants uniques', () => {
    const hmax = Math.max(...[...plans.values()].map((p) => p.stats.hmax));
    expect(hmax).toBeGreaterThan(60);
    expect(hmax).toBeLessThan(420);
    const ids = [...plans.values()].flatMap((p) => [...p.ids]);
    expect(ids.length).toBeGreaterThan(1000);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('biome peint respecté, chênes stables et au sec', () => {
    const cm = contexteMer(c);
    expect(cm.zones[zoneMer(cm, LARGE.x, LARGE.z)].biome).toBe('prairie');
    const a = S.flatMap((d) => chenesDeSection(c, d.section.i, d.section.j));
    expect(a.length).toBeGreaterThan(20);
    for (const t of a) expect(hauteurMer(cm, t.x, t.z).h).toBeGreaterThan(1.5);
    expect(chenesDeSection(c, S[3].section.i, S[3].section.j)).toEqual(chenesDeSection(c, S[3].section.i, S[3].section.j));
  });
});

describe('avec les îles', () => {
  it('une terre collée à une île la prolonge sans marche et ne change pas son plan', () => {
    const ile = [...ARCHIPEL.islands].filter((d) => d.r > 90 && d.r < 200)[0];
    const c = creerCouche();
    const avant = buildPlan(ILE_BY_ID.get(ile.id), c);
    finirTerres(c, peindreTerre(c, { x: ile.x, z: ile.z, rayon: 900, nature: natureDe(1, 4) }));
    const apres = buildPlan(ILE_BY_ID.get(ile.id), c);
    expect(Buffer.from(apres.H.buffer).equals(Buffer.from(avant.H.buffer))).toBe(true);
    const cm = contexteMer(c);
    // en sortant de l'île : le sol le plus haut des deux ne saute pas
    const sol = (x, z) => {
      const i = Math.round((x - ile.x + avant.ext) / avant.s);
      const j = Math.round((z - ile.z + avant.ext) / avant.s);
      const hi = i >= 0 && j >= 0 && i < avant.n && j < avant.n ? avant.H[j * avant.n + i] : -16;
      const m = hauteurMer(cm, x, z);
      return { h: Math.max(hi, m.h), Li: m.Li };
    };
    let pire = 0;
    let dessous = 0;
    for (let a = 0; a < 16; a++) {
      const ux = Math.cos((a * Math.PI) / 8);
      const uz = Math.sin((a * Math.PI) / 8);
      let h0 = null;
      for (let r = 0; r < ile.r + 250; r += 4) {
        const x = Math.round((ile.x + ux * r) / 4) * 4;
        const z = Math.round((ile.z + uz * r) / 4) * 4;
        const { h, Li } = sol(x, z);
        if (r > ile.r + 60 && Li > 0) break; // une autre île, absente de ce calcul
        if (h0 !== null) pire = Math.max(pire, Math.abs(h - h0));
        h0 = h;
        if (r > ile.r + 60 && h < 0) dessous++;
      }
    }
    console.log(`${ile.id} (r = ${ile.r}) : plus grande marche ${pire.toFixed(1)} m sur 4 à 6 m, points sous l'eau au-delà : ${dessous}`);
    expect(dessous).toBe(0);
    expect(pire).toBeLessThan(14);
  });

  it('une terre recouvre un haut-fond englouti', () => {
    const d = ARCHIPEL.islands.find((q) => q.forme?.immerge);
    const c = creerCouche();
    finirTerres(c, peindreTerre(c, { x: d.x, z: d.z, rayon: 700, nature: natureDe(0, 4) }));
    const cm = contexteMer(c);
    let vus = 0;
    for (let r = 0; r < d.r; r += 8) for (let a = 0; a < 8; a++) {
      const { h, Lt } = hauteurMer(cm, d.x + Math.cos(a) * r, d.z + Math.sin(a) * r);
      if (Lt < 60) continue;
      vus++;
      expect(h).toBeGreaterThan(0);
    }
    expect(vus).toBeGreaterThan(20);
  });

  it('pinceau de relief au large : une section naît et monte le fond', () => {
    const c = creerCouche();
    for (let k = 0; k < 10; k++) coupDePinceau(c, { ...LARGE, rayon: 60, force: 3 });
    const S = sectionsMer(c);
    expect(S.length).toBeGreaterThan(0);
    expect(Math.max(...S.map((d) => buildPlanMer(d, c).stats.hmax))).toBeGreaterThan(10);
  });

  it('une terre énorme (4 km) reste légère à peindre', () => {
    const c = creerCouche();
    const t0 = performance.now();
    const b = peindreTerre(c, { x: 7000, z: -800, rayon: 2000, nature: natureDe(0, 9) });
    const t1 = performance.now();
    finirTerres(c, b);
    console.log(`4 km : coup ${(t1 - t0).toFixed(0)} ms, fin ${(performance.now() - t1).toFixed(0)} ms, ${sectionsMer(c).length} sections, ${(formaterCouche(versJSON(c)).length / 1024).toFixed(0)} Ko`);
    expect(noeudD(c, Math.round(7000 / PAS_T), -50)).toBeGreaterThan(400);
  });
});

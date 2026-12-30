// Atelier du monde, étape 2 (docs/atelier-monde/PLAN.md) : couche d'édition du relief (world/edition/couche.js)
// et retouche en direct d'un plan d'île (world/islands/gen/edition.js).
import { describe, it, expect } from 'vitest';
import {
  creerCouche, lireCouche, versJSON, formaterCouche, coupDePinceau, poserCarreaux, copierCarreaux, valeur, empreinte,
  versBase64, depuisBase64, boiteDiff, extraireDiff, appliquerDiff, CARREAU, DECALAGE_MAX, PAS,
} from '../src/world/edition/couche.js';
import { buildPlan } from '../src/world/islands/gen/plan.js';
import { retoucher } from '../src/world/islands/gen/edition.js';
import { ILE_BY_ID } from '../src/world/islands/regions.js';

const memes = (a, b, nom) => {
  expect(a.length, nom).toBe(b.length);
  let diff = 0;
  let premier = -1;
  for (let k = 0; k < a.length; k++) {
    if (Object.is(a[k], b[k])) continue;
    diff++;
    if (premier < 0) premier = k;
  }
  expect(diff, `${nom} : ${diff} valeurs différentes (première : ${premier})`).toBe(0);
};
const comparer = (p, q) => {
  memes(p.H, q.H, 'relief');
  memes(p.Z, q.Z, 'zones');
  memes(p.C, q.C, 'couleurs');
  memes(p.A, q.A, 'relief fin');
  memes(p.coastDist, q.coastDist, 'distance à la mer');
  memes(p.wetDist, q.wetDist, 'distance à l’eau');
  memes(p.ids, q.ids, 'identifiants de la végétation');
  memes(p.items, q.items, 'végétation');
};

describe('couche d’édition', () => {
  it('historique : la différence d’un geste s’annule et se refait au bit près, après passage par le texte', () => {
    const c = creerCouche();
    coupDePinceau(c, { x: 130, z: -260, rayon: 30, force: 5 });
    const e0 = empreinte(c);
    const avant = new Map();
    coupDePinceau(c, { x: 250, z: -250, rayon: 40, force: 3, sens: -1, avant });
    const e1 = empreinte(c);
    const diffs = JSON.parse(JSON.stringify([...avant].map(([cle, a]) => extraireDiff(cle, a, c.carreaux.get(cle))).filter(Boolean)));
    expect(diffs.length).toBeGreaterThan(1);
    for (const d of diffs) appliquerDiff(c, d, 'avant');
    expect(empreinte(c)).toBe(e0);
    for (const d of diffs) appliquerDiff(c, d, 'apres');
    expect(empreinte(c)).toBe(e1);
  });

  it('lit et écrit le fichier (base64, un carreau par ligne, empreinte)', () => {
    const c = creerCouche();
    coupDePinceau(c, { x: 130, z: -260, rayon: 30, force: 5 });
    coupDePinceau(c, { x: 250, z: -250, rayon: 20, force: 3, sens: -1 });
    const json = versJSON(c);
    expect(Object.keys(json.relief.carreaux).length).toBe(c.carreaux.size);
    const texte = formaterCouche(json);
    expect(texte.split('\n').filter((l) => /^\s+"-?\d+,-?\d+":/.test(l)).length).toBe(c.carreaux.size);
    const relue = lireCouche(JSON.parse(texte));
    expect(empreinte(relue)).toBe(empreinte(c));
    expect(json.empreinte).toBe(empreinte(c));
    for (const [cle, a] of c.carreaux) memes(relue.carreaux.get(cle), a, cle);
    expect(empreinte(creerCouche())).toBe('811c9dc5');
    for (const n of [0, 1, 2, 3, 7]) {
      const o = Uint8Array.from({ length: n }, (_, i) => (i * 97 + 13) & 255);
      expect([...depuisBase64(versBase64(o))]).toEqual([...o]);
    }
  });

  it('pinceau : monte au centre, rien au-delà du rayon, bornes, carreaux à cheval', () => {
    const c = creerCouche();
    // centre sur un nœud, à cheval sur quatre carreaux (bord à x = 0, z = 0)
    const coup = coupDePinceau(c, { x: 0, z: 0, rayon: 20, force: 4, douceur: 0.5 });
    expect(coup.cles.size).toBe(4);
    expect(valeur(c, 0, 0)).toBeCloseTo(4, 6);
    expect(valeur(c, 21, 0)).toBe(0);
    expect(valeur(c, 0, -24)).toBe(0);
    const v = valeur(c, 12, 0);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(4);
    // creuser revient exactement à zéro au centre
    coupDePinceau(c, { x: 0, z: 0, rayon: 20, force: 4, douceur: 0.5, sens: -1 });
    expect(valeur(c, 0, 0)).toBe(0);
    // bornes
    for (let q = 0; q < 200; q++) coupDePinceau(c, { x: 100, z: 100, rayon: 8, force: 10 });
    expect(valeur(c, 100, 100)).toBe(DECALAGE_MAX);
  });

  it('historique : l’état d’avant un geste rend la couche d’origine, au bit près', () => {
    const c = creerCouche();
    coupDePinceau(c, { x: 40, z: 40, rayon: 30, force: 6 });
    const e0 = empreinte(c);
    const avant = new Map();
    for (let q = 0; q < 10; q++) coupDePinceau(c, { x: 40 + q * 9, z: 40, rayon: 25, force: 1.5, avant });
    expect(empreinte(c)).not.toBe(e0);
    const apres = copierCarreaux(c, avant.keys());
    const boite = boiteDiff(apres[0][0], avant.get(apres[0][0]), apres[0][1]);
    expect(boite[0]).toBeGreaterThanOrEqual(0);
    poserCarreaux(c, [...avant]);
    expect(empreinte(c)).toBe(e0);
    poserCarreaux(c, apres);
    expect(empreinte(c)).not.toBe(e0);
    expect(CARREAU * PAS).toBe(256);
  });
});

describe('retouche d’un plan (Worker) = plan complet avec la couche', () => {
  const desc = ILE_BY_ID.get('ile-aux-fleurs');
  const vide = creerCouche();
  const base = buildPlan(desc, vide);

  it('colline montée puis trou creusé jusque sous la mer : même plan, au bit près', () => {
    const plan = buildPlan(desc, vide);
    const c = creerCouche();
    // colline près du centre
    let coup = coupDePinceau(c, { x: desc.x + 20, z: desc.z - 30, rayon: 40, force: 14 });
    retoucher(plan, c, coup.boite);
    comparer(plan, buildPlan(desc, c));
    // trou jusque sous la mer près de la côte : la mer entre, plages et distances à la mer changent
    coup = coupDePinceau(c, { x: desc.x + desc.r * 0.7, z: desc.z, rayon: 30, force: 25, sens: -1 });
    retoucher(plan, c, coup.boite);
    const complet = buildPlan(desc, c);
    comparer(plan, complet);
    let mer = 0;
    for (let k = 0; k < base.Z.length; k++) if (complet.Z[k] === 0 && base.Z[k] !== 0) mer++;
    expect(mer, 'cases devenues mer').toBeGreaterThan(10);
  });

  it('annuler : la couche d’avant redonne le plan d’origine, au bit près', () => {
    const plan = buildPlan(desc, vide);
    const c = creerCouche();
    const avant = new Map();
    const coup = coupDePinceau(c, { x: desc.x - 25, z: desc.z + 15, rayon: 35, force: 9, avant });
    retoucher(plan, c, coup.boite);
    expect(plan.H).not.toEqual(base.H);
    const boite = poserCarreaux(c, [...avant]);
    retoucher(plan, c, boite);
    comparer(plan, base);
  });
});

describe('retouche sur la Grande Île (lieux posés, terrassements)', () => {
  it('pinceau de 40 m près du bourg puis près du château : même plan, retouche rapide', () => {
    const desc = ILE_BY_ID.get('grande-ile');
    const plan = buildPlan(desc, creerCouche());
    const c = creerCouche();
    const pose = desc.poses.find((p) => p.t === 'chateau_fondations');
    const temps = [];
    for (const [x, z, sens] of [[desc.x + 180, desc.z + 260, 1], [desc.x + pose.at[0] + pose.r + 30, desc.z + pose.at[1], -1]]) {
      const coup = coupDePinceau(c, { x, z, rayon: 40, force: 6, sens });
      const t0 = performance.now();
      retoucher(plan, c, coup.boite);
      temps.push(performance.now() - t0);
    }
    comparer(plan, buildPlan(desc, c));
    console.log(`retouche Grande Île (r = 40 m) : ${temps.map((t) => t.toFixed(0)).join(' ms, ')} ms`);
  }, 60000);
});

describe('objets posés', () => {
  it('le château du Sommet ne bouge pas sous le pinceau (plate-forme, raccord et hauteur)', () => {
    const desc = ILE_BY_ID.get('grande-ile');
    const pose = desc.poses.find((p) => p.t === 'chateau_fondations');
    const base = buildPlan(desc, creerCouche());
    const c = creerCouche();
    coupDePinceau(c, { x: desc.x + pose.at[0], z: desc.z + pose.at[1], rayon: 160, force: 40, douceur: 0.3 });
    const plan = buildPlan(desc, c);
    const p0 = base.pois.find((p) => p.type === 'chateau_fondations');
    const p1 = plan.pois.find((p) => p.type === 'chateau_fondations');
    expect(p1.y).toBe(p0.y);
    // plate-forme et raccord : relief inchangé ; au-delà du masque, le relief a monté
    const { n, s, ext } = plan;
    let protege = 0;
    let monte = 0;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const d = Math.hypot(-ext + i * s - pose.at[0], -ext + j * s - pose.at[1]);
        if (d < pose.r + (pose.chute ?? 6)) {
          expect(plan.H[k], `case ${i},${j}`).toBe(base.H[k]);
          protege++;
        } else if (d > pose.r + 60 && d < 150 && plan.H[k] > base.H[k] + 5) monte++;
      }
    }
    expect(protege).toBeGreaterThan(500);
    expect(monte).toBeGreaterThan(200);
  }, 60000);
});

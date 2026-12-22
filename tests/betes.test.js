// Bêtes sculptées (entities/fauna/BetesModeles.js, betesLogique.js) : vache, mouton, cochon. Pas sans glissement, broutage au sol,
// fichiers du jeu, coques de laine.
import fs from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { enCoques } from '../src/entities/fauna/BetesModeles.js';
import { PAS, PROFILS, avancerVue, creerVue, foulee, patte, poseBete } from '../src/entities/fauna/betesLogique.js';

const BETES = Object.keys(PROFILS);
const dossier = (sp) => new URL(`../public/modeles/${sp}/`, import.meta.url);
function lireGlb(sp) {
  const b = fs.readFileSync(new URL(`${sp}.glb`, dossier(sp)));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
}
const vivre = (v, s, c) => { for (let t = 0; t < s; t += 1 / 60) avancerVue(v, 1 / 60, c); return v; };
// bout du mufle au repos (y, z)
const MUFLE = { vache: [0.8, 0.73], mouton: [0.645, 0.505], cochon: [0.47, 0.575] };

describe.each(BETES)('%s : mouvements', (sp) => {
  const B = PROFILS[sp];
  it('garde le sabot posé en place : la patte recule aussi vite que le corps avance', () => {
    const v = 0.45; // m/s
    const cycle = foulee(B) / v; // s
    for (const p of [0.05, 0.2, 0.33, 0.5, 0.6]) {
      const e = 1e-4;
      const recul = (B.patte * B.echelle * (Math.sin(patte(p + e, true, B.ampleur).haut) - Math.sin(patte(p, true, B.ampleur).haut))) / (e * cycle);
      expect(Math.abs(recul - v)).toBeLessThan(0.04);
    }
  });

  it('a toujours au moins deux sabots au sol, et la patte ne saute pas d’une image à l’autre', () => {
    for (let i = 0; i < 400; i++) {
      const c = i / 400;
      const leves = Object.values(PAS.phases).filter((f) => (c + f) % 1 >= PAS.appui).length;
      expect(leves).toBeLessThanOrEqual(2);
      const a = patte(c, true, B.ampleur);
      const b = patte((c + 1 / 400) % 1, true, B.ampleur);
      expect(Math.abs(a.haut - b.haut)).toBeLessThan(0.05);
      expect(Math.abs(a.pli - b.pli)).toBeLessThan(0.45);
    }
  });

  it('amène le mufle dans l’herbe, devant les sabots de devant', () => {
    const os = Object.fromEntries(lireGlb(sp).nodes.map((n) => [n.name, n.translation || [0, 0, 0]]));
    const place = (noms, bout) => {
      const m = new THREE.Matrix4();
      for (const [nom, a, k] of noms) m.multiply(new THREE.Matrix4().makeTranslation(...os[nom].map((x) => x * (k || 1)))).multiply(new THREE.Matrix4().makeRotationX(a || 0));
      return new THREE.Vector3(...bout).applyMatrix4(m);
    };
    const { broute: R } = B;
    const k = 1 + R.etire;
    const [my, mz] = MUFLE[sp];
    // la place de la tête au repos est la somme de celles de ses os
    const chaine = ['corps', 'cou1', 'cou2', 'tete'].reduce((s, n) => [s[0] + os[n][1], s[1] + os[n][2]], [0, 0]);
    const mufle = place([['corps', R.corps], ['cou1', R.cou1], ['cou2', R.cou2, k], ['tete', R.tete, k]], [0, my - chaine[0], mz - chaine[1]]);
    expect(mufle.y).toBeGreaterThan(-0.01);
    expect(mufle.y).toBeLessThan(0.15);
    // devant les sabots de devant
    expect(mufle.z).toBeGreaterThan(os.epaule_G[2] + os.corps[2] + 0.12);
  });

  it('broute au calme, relève la tête quand le joueur arrive, ferme les yeux pour dormir', () => {
    const v = creerVue(0.6, sp);
    v.veutBrouter = true;
    v.minuteur = 60;
    vivre(v, 5, { vitesse: 0 });
    expect(v.broute).toBeGreaterThan(0.95);
    vivre(v, 4, { vitesse: 0, joueur: { d: 2, lacet: 0.6, tangage: 0 } });
    expect(v.broute).toBeLessThan(0.05);
    expect(v.lacet).toBeGreaterThan(0.5);
    vivre(v, 6, { vitesse: 0, dort: true });
    expect(poseBete(v).paupiere_G).toBeGreaterThan(0.95);
  });

  it('reste finie et bornée pendant deux minutes de vie', () => {
    const v = creerVue(0.2, sp);
    for (let i = 0; i < 7200; i++) {
      avancerVue(v, 1 / 60, { vitesse: i % 1200 < 500 ? 0.45 : 0, calin: i % 3000 < 100, joueur: { d: 3 + (i % 50), lacet: Math.sin(i / 90) * 3, tangage: 0.1 } });
      for (const a of Object.values(poseBete(v)).flat()) expect(Number.isFinite(a) && Math.abs(a) < 2).toBe(true);
    }
  });
});

describe.each(BETES)('%s : fichiers du jeu', (sp) => {
  it('porte tous les os animés, deux niveaux de détail et ses textures', () => {
    const g = lireGlb(sp);
    const noms = new Set(g.nodes.map((n) => n.name));
    const { dy, etire, ...os } = poseBete(creerVue(0.5, sp));
    // pis et bout de queue : propres à la vache
    const attendus = Object.keys(os).filter((n) => sp === 'vache' || !/^(pis|queue[34])$/.test(n));
    expect(attendus.filter((n) => !noms.has(n))).toEqual([]);
    const triangles = (fin) => g.accessors[g.meshes[g.nodes.find((n) => n.name?.endsWith(fin)).mesh].primitives[0].indices].count / 3;
    expect(triangles('_pres')).toBeLessThanOrEqual(24000);
    expect(triangles('_loin')).toBeLessThanOrEqual(5500);
    const poids = fs.readdirSync(dossier(sp)).reduce((s, f) => s + fs.statSync(new URL(f, dossier(sp))).size, 0);
    expect(poids).toBeLessThan(sp === 'mouton' ? 6e6 : 5e6); // la matière de laine en plus
  });
});

describe('toison du mouton', () => {
  it('a sa peau de laine et sa matière faite sous Blender', () => {
    expect(lireGlb('mouton').nodes.some((n) => n.name === 'bete_poil')).toBe(true);
    expect(fs.existsSync(new URL('laine.webp', dossier('mouton')))).toBe(true);
  });

  it('répète la peau en couches, de la pointe des poils vers la peau', () => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const n = geo.attributes.position.count;
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).fill(0.25), 4));
    const g = enCoques(geo, 5);
    const c = g.attributes.aCoque.array;
    expect(g.attributes.position.count).toBe(5 * n);
    expect(g.index.count).toBe(5 * geo.index.count);
    expect(c[0]).toBe(1);
    expect(c[c.length - 1]).toBeCloseTo(0.08, 5);
    for (let i = n; i < c.length; i += n) expect(c[i]).toBeLessThan(c[i - n]);
    expect(Math.max(...g.index.array)).toBe(5 * n - 1);
  });
});

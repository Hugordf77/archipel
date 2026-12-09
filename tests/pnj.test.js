// Chantier PNJ (E1 à E3, préparation de E4) : génome (déterminisme, couleurs de la DA, bornes, schéma),
// ossature des quatre âges, bibliothèque des pièces (dessins, fiches, budgets de triangles), PNJ nommés.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';

installCanvasStub();

const G = await import('../src/entities/pnj/genome.js');
const C = await import('../src/entities/pnj/catalogue.js');
const O = await import('../src/entities/pnj/ossature.js');

// luminance (couleurs linéaires, comme scripts/modeles/mesure.mjs) : rien de plus sombre que 0,9 × l'encre
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const SEUIL = lum(new THREE.Color('#3d3049')) * 0.9;
const pasNoir = (hex) => lum(new THREE.Color(hex)) >= SEUIL;

// vérificateur minimal de schéma JSON (type, enum, minimum, maximum, required, properties)
function conforme(v, s, chemin = '') {
  const types = [].concat(s.type || []);
  const typeDe = (x) => (x === null ? 'null' : Number.isInteger(x) ? 'integer' : typeof x === 'number' ? 'number' : Array.isArray(x) ? 'array' : typeof x);
  const t = typeDe(v);
  if (types.length && !types.includes(t) && !(t === 'integer' && types.includes('number'))) return [`${chemin} : type ${t}`];
  if (v === null) return [];
  const e = [];
  if (s.enum && !s.enum.includes(v)) e.push(`${chemin} : ${JSON.stringify(v)} hors enum`);
  if (s.minimum !== undefined && v < s.minimum) e.push(`${chemin} < ${s.minimum}`);
  if (s.maximum !== undefined && v > s.maximum) e.push(`${chemin} > ${s.maximum}`);
  for (const r of s.required || []) if (v[r] === undefined) e.push(`${chemin}.${r} manque`);
  for (const [k, sk] of Object.entries(s.properties || {})) if (v[k] !== undefined) e.push(...conforme(v[k], sk, `${chemin}.${k}`));
  return e;
}

describe('PNJ, E1 : génome', () => {
  it('même graine, même PNJ ; graines différentes, PNJ différents', () => {
    for (const g of [0, 1, 42, 123456789, 0xffffffff]) expect(G.genererGenome(g)).toEqual(G.genererGenome(g));
    const vus = new Set(Array.from({ length: 200 }, (_, i) => JSON.stringify({ ...G.genererGenome(i), graine: 0 })));
    expect(vus.size).toBe(200);
  });

  it('une contrainte ne décale pas les autres tirages', () => {
    for (let i = 0; i < 50; i++) {
      const a = G.genererGenome(i * 31 + 7);
      const b = G.genererGenome(i * 31 + 7, { ile: a.ile === 'cote' ? 'sommet' : 'cote' });
      expect(b.carnation).toBe(a.carnation);
      expect(b.age).toBe(a.age);
      expect(b.yeux).toEqual(a.yeux);
    }
  });

  it('2 000 génomes tirés sont valides et conformes au schéma JSON', () => {
    const compte = { age: {}, corpulence: {}, forme: {} };
    for (let i = 0; i < 2000; i++) {
      const g = G.genererGenome(i * 7919 + 1);
      expect(G.validerGenome(g), `graine ${g.graine}`).toEqual([]);
      expect(conforme(g, G.SCHEMA_GENOME), `graine ${g.graine}`).toEqual([]);
      compte.age[g.age] = (compte.age[g.age] || 0) + 1;
      compte.corpulence[g.corpulence] = (compte.corpulence[g.corpulence] || 0) + 1;
      compte.forme[g.yeux.forme] = (compte.forme[g.yeux.forme] || 0) + 1;
      // au plus deux accessoires parmi couvre-chef, main et visage ; toujours une signature portée
      expect(['couvreChef', 'main', 'visage'].filter((k) => g.tenue[k]).length).toBeLessThanOrEqual(2);
      expect(g.tenue[g.signature.couche]).toBeTruthy();
    }
    for (const k of Object.keys(C.AGES)) expect(compte.age[k]).toBeGreaterThan(100);
    for (const k of Object.keys(C.CORPULENCES)) expect(compte.corpulence[k]).toBeGreaterThan(100);
    for (const k of Object.keys(C.FORMES_YEUX)) expect(compte.forme[k]).toBeGreaterThan(200);
  });

  it('couleurs dans la DA : palettes douces, jamais plus sombres que l\'encre des yeux', () => {
    for (const hex of [...C.CARNATIONS, ...Object.values(C.CHEVEUX), ...Object.values(C.IRIS), ...C.COULEURS_TISSU]) {
      expect(hex, hex).toMatch(/^#[0-9a-f]{6}$/);
      expect(pasNoir(hex), hex).toBe(true);
    }
    // les vestiaires ne tirent que des pièces et des métiers du catalogue
    for (const v of Object.values(C.VESTIAIRES)) {
      for (const [em, table] of Object.entries(v)) {
        if (em === 'metiers') { for (const k of Object.keys(table)) expect(C.METIERS[k], k).toBeTruthy(); continue; }
        for (const k of Object.keys(table)) expect(C.PIECES[C.COUCHES[em]][k], `${em} ${k}`).toBeTruthy();
      }
    }
  });

  it('champs bornés : la validation refuse ce qui sort du schéma', () => {
    const base = G.genererGenome(77, { age: 'adulte' });
    const casse = (f) => { const g = structuredClone(base); f(g); return G.validerGenome(g); };
    const piece = (cle) => ({ cle, couleur: '#e8705f', couleur2: '#f6ead2', options: {} });
    expect(G.validerGenome(base)).toEqual([]);
    expect(casse((g) => { g.taille = 1.4; })).not.toEqual([]);
    expect(casse((g) => { g.carnation = 8; })).not.toEqual([]);
    expect(casse((g) => { g.carnation = 1.5; })).not.toEqual([]);
    expect(casse((g) => { g.yeux.forme = 'carres'; })).not.toEqual([]);
    expect(casse((g) => { g.yeux.taille = 2; })).not.toEqual([]);
    expect(casse((g) => { g.peau.rides = 3; })).not.toEqual([]);
    expect(casse((g) => { g.demarche.voute = -0.1; })).not.toEqual([]);
    expect(casse((g) => { g.age = 'enfant'; g.pilosite.barbe = 'longue'; })).not.toEqual([]);
    expect(casse((g) => { g.tenue.chaussures.couleur = '#000000'; })).not.toEqual([]);
    expect(casse((g) => { g.tenue.chaussures.options = { volant: true }; })).not.toEqual([]);
    expect(casse((g) => { g.tenue.chaussures = null; })).not.toEqual([]);
    expect(casse((g) => { g.tenue.robe = piece('robe'); g.tenue.haut = piece('tshirt'); g.tenue.bas = piece('short'); })).not.toEqual([]);
    expect(casse((g) => { g.tenue.main = piece('visage'); })).not.toEqual([]);
    expect(casse((g) => { g.signature.couleur = '#4d4766'; for (const k of G.EMPLACEMENTS) if (g.tenue[k]) g.tenue[k] = { ...g.tenue[k], couleur: '#e8705f', couleur2: '#e8705f' }; })).not.toEqual([]);
    expect(G.validerGenome(null)).not.toEqual([]);
  });
});

describe('PNJ, E2 : ossature et quatre âges', () => {
  const H = O.HAUTEUR_HEROS;
  it('hauteurs des âges : enfant 0,62, ado 0,85, adulte 1, aîné 0,95 (voûté compris), à 1 % près', () => {
    for (const [age, k] of [['enfant', 0.62], ['ado', 0.85], ['adulte', 1], ['aine', 0.95]]) {
      for (const corpulence of Object.keys(C.CORPULENCES)) {
        const p = O.proportions({ age, corpulence, taille: 1 });
        expect(Math.abs(p.hauteur / H - k), `${age} ${corpulence}`).toBeLessThan(0.01);
      }
    }
  });

  it('l\'enfant a la tête plus grosse (part de la hauteur), l\'aîné est voûté', () => {
    const part = (age) => { const p = O.proportions({ age }); return p.tete / p.hauteur; };
    expect(part('enfant')).toBeGreaterThan(part('ado') * 1.1);
    expect(part('ado')).toBeGreaterThan(part('adulte'));
    expect(O.proportions({ age: 'aine' }).voute).toBeGreaterThan(0.3);
    expect(O.proportions({ age: 'enfant' }).voute).toBe(0);
  });

  it('même ossature que le héros, mêmes articulations pour la même pose, pieds au sol', async () => {
    const { Pnj } = await import('../src/entities/pnj/Pnj.js');
    const { genomeMannequin } = await import('../src/models/pnj/fiche.js');
    const { PARENT } = await import('../src/models/personnage/commun.js');
    const pnjs = Object.keys(C.AGES).map((a) => new Pnj(genomeMannequin({}, a)));
    for (const p of pnjs) {
      expect(p.bones.length).toBe(PARENT.length);
      p.bones.forEach((b, i) => expect(b.parent === (PARENT[i] < 0 ? p.mesh : p.bones[PARENT[i]])).toBe(true));
      p.figer(1.3, 0, 1.1);
    }
    // jambes et bras : mêmes rotations (même démarche du mannequin, hors aîné)
    const [enfant, ado, adulte] = pnjs.map((p) => ({ ...p.j }));
    for (const k of ['thighL', 'thighR', 'shinL', 'shinR', 'armLX', 'foreL']) {
      expect(enfant[k]).toBeCloseTo(adulte[k], 6);
      expect(ado[k]).toBeCloseTo(adulte[k], 6);
    }
    // au repos (pose figée à l'arrêt) : le plus bas du maillage à ± 1,2 cm du sol
    for (const p of pnjs) {
      p.figer(0, 0, 0);
      p.root.updateMatrixWorld(true);
      const pos = p.mesh.geometry.attributes.position;
      const v = new THREE.Vector3();
      let bas = Infinity;
      for (let i = 0; i < pos.count; i += 3) bas = Math.min(bas, p.mesh.applyBoneTransform(i, v.fromBufferAttribute(pos, i)).y);
      expect(Math.abs(bas), p.genome.age).toBeLessThan(0.012);
    }
  });
});

describe('PNJ, E3 : bibliothèque des pièces et fiches', () => {
  let Pnj;
  let R;
  let tables;
  beforeAll(async () => {
    ({ Pnj } = await import('../src/entities/pnj/Pnj.js'));
    R = await import('../src/models/registry.js');
    tables = (await import('../src/models/pnj/assemble.js')).tablesDessin();
  });
  const sombres = (obj) => {
    let n = 0;
    obj.traverse((o) => {
      const c = o.geometry?.attributes.color;
      if (c) for (let i = 0; i < c.count; i++) if (lum({ r: c.getX(i), g: c.getY(i), b: c.getZ(i) }) < SEUIL) n++;
    });
    return n;
  };

  it('chaque pièce du catalogue a son dessin, et inversement ; nombres de la bibliothèque v1', () => {
    for (const [fam, defs] of Object.entries(C.PIECES)) expect(Object.keys(tables[fam]).sort(), fam).toEqual(Object.keys(defs).sort());
    const n = (fam) => Object.keys(C.PIECES[fam]).length;
    expect([n('coupe'), n('haut'), n('bas'), n('robe'), n('chaussures'), n('couvreChef'), n('accessoire'), Object.keys(C.FORMES_YEUX).length]).toEqual([6, 8, 6, 4, 6, 6, 8, 5]);
  });

  it('50 fiches PNJ-001 à PNJ-050, sans trou, en versions détaillée et allégée dans le budget, sans noir', () => {
    // (PNJ-051 et PNJ-052, sculptés à part et de budget accordé, ont leurs tests : vieux-villageois.test.js, guilhem.test.js)
    const fiches = R.MODELS.filter((m) => m.category === 'pnj' && !['PNJ-051', 'PNJ-052'].includes(m.id));
    expect(fiches.map((m) => m.id)).toEqual(Array.from({ length: 50 }, (_, i) => `PNJ-${String(i + 1).padStart(3, '0')}`));
    for (const m of fiches) {
      expect(m.budget).toEqual({ triangles: 3000, lod: 900 });
      for (const [lod, plafond] of [[0, 3000], [1, 900]]) {
        const b = m.build({ ...(m.variants[0]?.params || {}), lod });
        expect(b.pnj.triangles, `${m.id} lod ${lod}`).toBeLessThanOrEqual(plafond);
        expect(sombres(b.object3d), m.id).toBe(0);
        b.anim(0.1);
      }
    }
  }, 60000);

  it('génomes tirés : détaillé ≈ 3 000 (99 % ≤ 3 300, aucun au-delà de 3 450), allégé ≈ 900 (99 % ≤ 920, aucun au-delà de 1 000)', () => {
    const fin = [];
    const loin = [];
    for (let i = 0; i < 600; i++) {
      const g = G.genererGenome(i * 104729 + 11);
      fin.push(new Pnj(g).triangles);
      loin.push(new Pnj(g, { lod: 1 }).triangles);
    }
    const p99 = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length * 0.99) - 1];
    expect(p99(fin)).toBeLessThanOrEqual(3300);
    expect(Math.max(...fin)).toBeLessThanOrEqual(3450);
    expect(p99(loin)).toBeLessThanOrEqual(920);
    expect(Math.max(...loin)).toBeLessThanOrEqual(1000);
  }, 60000);
});

describe('PNJ, préparation de E4 : les 20 PNJ nommés', () => {
  it('20 génomes valides, une foule variée (carnations, corpulences et âges répartis)', async () => {
    const { GENOMES_NOMMES } = await import('../src/world/pnj/nommes.js');
    expect(GENOMES_NOMMES.length).toBe(20);
    expect(new Set(GENOMES_NOMMES.map((g) => g.nom)).size).toBe(20);
    const carn = {};
    const corp = {};
    for (const g of GENOMES_NOMMES) {
      expect(G.validerGenome(g), g.nom).toEqual([]);
      carn[g.carnation] = (carn[g.carnation] || 0) + 1;
      corp[g.corpulence] = (corp[g.corpulence] || 0) + 1;
      expect(g.tenue[g.signature.couche], g.nom).toBeTruthy();
    }
    expect(Object.keys(carn).length).toBe(C.CARNATIONS.length);
    for (const n of Object.values(carn)) expect(n).toBeGreaterThanOrEqual(2);
    for (const k of Object.keys(C.CORPULENCES)) expect(corp[k], k).toBeGreaterThanOrEqual(4);
    expect(new Set(GENOMES_NOMMES.map((g) => g.age)).size).toBe(4);
  });
});

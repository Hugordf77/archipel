// Petite faune des prés (entities/fauna/petiteFauneLogique.js) : sauterelles, volées, moucherons.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mulberry32 } from '../src/core/random.js';
import { Essaims, Sauterelles, Volees, placeHerbe } from '../src/entities/fauna/petiteFauneLogique.js';
import { modeleOiseau, modeleSauterelle } from '../src/entities/fauna/petiteFauneModeles.js';
import { PetiteFaune } from '../src/entities/fauna/PetiteFaune.js';
import { HerbeSystem } from '../src/render/herbe/HerbeSystem.js';

const pre = { sol: () => 10, herbe: () => ({ d: 0.9, h: 0.4 }) };
const nu = { sol: () => 10, herbe: () => ({ d: 0, h: 0 }) };
const qui = (x = 0, z = 0, v = 0) => ({ x, z, v, dx: 0, dz: 1 });
const tourner = (o, s, q, monde, sons, ...suite) => {
  for (let t = 0; t < s; t += 1 / 60) o.update(1 / 60, q, monde, sons, ...suite);
};

describe('petite faune des prés', () => {
  it('ne vit que dans l’herbe, hors de l’eau', () => {
    const r = mulberry32(1);
    expect(placeHerbe(nu, qui(), 3, 15, r)).toBe(null);
    expect(placeHerbe({ ...pre, sol: () => -2 }, qui(), 3, 15, r)).toBe(null);
    const p = placeHerbe(pre, qui(), 3, 15, r);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(3);
    expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(15);
  });

  it('sauterelles : posées à couvert, elles sautent loin de qui approche et retombent dans l’herbe', () => {
    const S = new Sauterelles(mulberry32(2));
    const sons = [];
    tourner(S, 3, qui(), pre, sons);
    const posees = S.liste.filter((s) => s.etat === 'pose');
    expect(posees.length).toBeGreaterThan(10);
    const s = posees[0];
    sons.length = 0;
    const q = qui(s.x + 0.5, s.z, 1.4);
    S.update(1 / 60, q, pre, sons);
    expect(s.etat).toBe('saut');
    expect(sons.some((e) => e.type === 'saut' && e.force === 1)).toBe(true);
    let haut = 0;
    for (let i = 0; i < 200 && s.etat === 'saut'; i++) {
      S.update(1 / 60, q, pre, sons);
      haut = Math.max(haut, s.y);
    }
    expect(s.etat).toBe('pose');
    expect(haut).toBeGreaterThan(10.5);
    expect(haut).toBeLessThan(11.8);
    expect(Math.hypot(s.x - q.x, s.z - q.z)).toBeGreaterThan(1.4);
    expect(s.y).toBeCloseTo(10.36, 1);
  });

  it('coup d’épée : celles du disque sautent, pas les autres ; la nuit, plus aucune', () => {
    const S = new Sauterelles(mulberry32(3));
    tourner(S, 3, qui(), pre, []);
    const [a, ...reste] = S.liste.filter((s) => s.etat === 'pose');
    const loin = reste.filter((s) => Math.hypot(s.x - a.x, s.z - a.z) > 2);
    S.effrayer(a.x, a.z, 2, pre, []);
    expect(a.etat).toBe('saut');
    expect(loin.every((s) => s.etat === 'pose')).toBe(true);
    tourner(S, 3, qui(), pre, [], false);
    expect(S.liste.every((s) => s.etat === 'absente')).toBe(true);
  });

  it('volée : elle picore, s’envole d’un seul élan quand on arrive, reste au-dessus du sol et se repose plus loin', () => {
    const V = new Volees(mulberry32(4), 1);
    const sons = [];
    tourner(V, 3, qui(), pre, sons);
    const v = V.volees[0];
    expect(v.etat).toBe('sol');
    expect(v.oiseaux.every((o) => Math.abs(o.y - 10.3) < 0.05)).toBe(true);
    tourner(V, 4, qui(), pre, sons);
    expect(v.etat).toBe('sol');
    expect(sons).toHaveLength(0);
    const q = qui(v.x - 4, v.z, 3);
    tourner(V, 1.5, q, pre, sons);
    expect(sons).toHaveLength(1);
    expect(v.oiseaux.every((o) => o.etat === 'vol' && o.y > 11)).toBe(true);
    let bas = Infinity;
    for (let i = 0; i < 60 * 60 && v.etat !== 'sol'; i++) {
      V.update(1 / 60, q, pre, sons);
      for (const o of v.oiseaux) bas = Math.min(bas, o.y);
    }
    expect(v.etat).toBe('sol');
    expect(bas).toBeGreaterThan(10);
    expect(v.oiseaux.every((o) => Number.isFinite(o.x + o.y + o.z + o.cap + o.roulis + o.tangage))).toBe(true);
    expect(Math.hypot(v.x - q.x, v.z - q.z)).toBeGreaterThan(20);
  });

  it('moucherons : la nuée naît en fondu, s’ouvre quand on la traverse et se referme', () => {
    const E = new Essaims(mulberry32(5));
    const sons = [];
    tourner(E, 1 / 60, qui(), pre, sons);
    expect(E.liste.every((e) => e.force < 0.05)).toBe(true);
    tourner(E, 8, qui(), pre, sons);
    const e = E.liste.find((x) => x.etat === 'la');
    expect(e.force).toBeGreaterThan(0.9);
    tourner(E, 0.6, qui(e.x, e.z), pre, sons);
    expect(e.ouvert).toBeGreaterThan(0.9);
    expect(sons.filter((s) => s.type === 'moucherons')).toHaveLength(1);
    tourner(E, 6, qui(e.x + 6, e.z), pre, sons);
    expect(e.ouvert).toBeLessThan(0.1);
    tourner(E, 4, qui(), pre, sons, 0);
    expect(E.liste.every((x) => x.etat === 'absent')).toBe(true);
  });

  it('modèles : petits, légers, ailes en miroir', () => {
    for (const [m, l, max] of [[modeleSauterelle(), 0.1, 1400], [modeleOiseau(), 0.24, 1800]]) {
      for (const g of [m.pose, m.vol]) {
        g.computeBoundingBox();
        const t = g.boundingBox.getSize(new THREE.Vector3());
        expect(t.z).toBeGreaterThan(l * 0.6);
        expect(t.z).toBeLessThan(l * 1.3);
        expect((g.index ? g.index.count : g.attributes.position.count) / 3).toBeLessThan(max);
        expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true);
      }
      const [a, b] = m.ailes.map((g) => (g.computeBoundingBox(), g.boundingBox));
      expect(a.min.x).toBeCloseTo(-b.max.x, 5);
    }
  });

  it('en jeu : le tout tient en neuf dessins et une mise à jour légère', () => {
    const racine = new THREE.Group();
    const calque = new THREE.Scene();
    const F = new PetiteFaune({ racine, calque, herbe: { herbeA: pre.herbe } });
    F.monde = pre;
    const joueur = { pos: new THREE.Vector3(), vel: new THREE.Vector3(0, 0, 2), facing: 0 };
    const cam = new THREE.PerspectiveCamera();
    for (let i = 0; i < 300; i++) F.update(1 / 60, joueur, cam);
    expect(racine.children.length + calque.children.length).toBe(9);
    expect(racine.children.filter((o) => o.name.includes('sauterelle')).reduce((n, o) => n + o.count, 0)).toBeGreaterThan(8);
    const t0 = performance.now();
    for (let i = 0; i < 300; i++) F.update(1 / 60, joueur, cam);
    expect((performance.now() - t0) / 300).toBeLessThan(0.5);
  });

  it('herbe au point donné : densité et hauteur de la carte, zéro hors des tuiles', () => {
    const H = new HerbeSystem({ id: 1 });
    expect(H.herbeA(5, 5)).toEqual({ d: 0, h: 0 });
    const champData = new Uint8Array(65 * 65 * 4).fill(255);
    H.tiles.add({ x0: 0, z0: 0, active: true, herbe: { e: { desc: { x: 100, z: 0 } }, champData, coupe: null } });
    expect(H.herbeA(110, 5)).toEqual({ d: 1, h: 1.2 });
    expect(H.herbeA(90, 5).d).toBe(0);
  });
});

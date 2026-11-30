// Banc de falaise (ROC-011) : trois variantes au même repère (x centré, pied à y = 0, z de −1 à +2), version
// fine ≤ 500 triangles et version simplifiée ≤ 60, dessus au ciel en vert pré, roche en grès clair (±4 %).
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';

installCanvasStub();
let F;
beforeAll(async () => {
  F = await import('../src/models/rochers/falaises/index.js');
});

const GABARIT = [5, 3.5, 3]; // encombrement visé (m), ±20 %
const tris = (g) => g.attributes.position.count / 3;

describe('banc de falaise (ROC-011)', () => {
  it('garde le même repère et le même encombrement à ±20 % pour chaque variante, fine et simplifiée', () => {
    for (let v = 0; v < 3; v++) {
      for (const lod of [false, true]) {
        const g = F.bancFalaiseGeo(v, { lod });
        const b = g.boundingBox;
        const t = `v${v}${lod ? ' lod' : ''}`;
        expect(b.min.y, t).toBeCloseTo(0, 3);
        expect(b.min.z, t).toBeCloseTo(-1, 1);
        expect(Math.abs(b.max.x + b.min.x), t).toBeLessThan(0.2); // centré en x
        b.getSize(new THREE.Vector3()).toArray().forEach((s, a) => expect(Math.abs(s - GABARIT[a]), `${t} axe ${'xyz'[a]}`).toBeLessThanOrEqual(0.2 * GABARIT[a]));
        for (const x of g.attributes.position.array) expect(Number.isFinite(x)).toBe(true);
      }
    }
  });

  it('tient ses budgets : ≤ 500 triangles en fin, ≤ 60 en simplifié', () => {
    for (let v = 0; v < 3; v++) {
      expect(tris(F.bancFalaiseGeo(v)), `v${v}`).toBeLessThanOrEqual(500);
      expect(tris(F.bancFalaiseGeo(v, { lod: true })), `v${v} lod`).toBeLessThanOrEqual(60);
    }
  });

  it('peint en vert pré les faces au ciel et en grès clair le reste, sans noir', () => {
    const pre = new THREE.Color(F.PRE);
    const gres = new THREE.Color(F.GRES);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let v = 0; v < 3; v++) {
      const g = F.bancFalaiseGeo(v);
      const pos = g.attributes.position;
      const col = g.attributes.color;
      let dessus = 0;
      for (let i = 0; i < pos.count; i += 3) {
        a.fromBufferAttribute(pos, i);
        b.fromBufferAttribute(pos, i + 1);
        c.fromBufferAttribute(pos, i + 2);
        const ny = c.clone().sub(b).cross(a.clone().sub(b)).normalize().y;
        const k = new THREE.Color().fromBufferAttribute(col, i);
        if (ny > F.SEUIL_DESSUS) {
          dessus++;
          expect(Math.max(Math.abs(k.r - pre.r), Math.abs(k.g - pre.g), Math.abs(k.b - pre.b))).toBeLessThan(1e-6);
        } else {
          // grès à ±4 % de valeur, même teinte
          const r = k.r / gres.r;
          expect(Math.abs(r - 1), `v${v}`).toBeLessThanOrEqual(0.04);
          expect(Math.abs(k.g / gres.g - r)).toBeLessThan(1e-4);
          expect(Math.abs(k.b / gres.b - r)).toBeLessThan(1e-4);
        }
      }
      expect(dessus, `v${v} : dessus au ciel`).toBeGreaterThan(0);
    }
  });

  it('est un lieu sans collision, la même géométrie que bancFalaiseGeo', async () => {
    await import('../src/models/registry.js');
    const { partModel } = await import('../src/models/lieux.js');
    const md = partModel({ t: 'banc_falaise', x: 12, y: 0, z: -3, rot: 0, v: 1 });
    expect(md.obstacles).toEqual([]);
    expect(md.decks).toEqual([]);
    const g = md.solid.build();
    expect(Array.from(g.attributes.position.array)).toEqual(Array.from(F.bancFalaiseGeo(1).attributes.position.array));
  });
});

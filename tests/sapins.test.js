import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { SAPINS, CHENES } from '../src/world/arbres.js';
import { Sapins, NIVEAUX, HAUTEUR, RAYON } from '../src/world/sapins/Sapins.js';
import { Chenes } from '../src/world/chenes/Chenes.js';
import { COUCHE } from '../src/world/edition/terrain.js';
import { eauSous } from '../src/world/edition/eaux.js';
import { sentierPres } from '../src/world/chemins/sentiers.js';
import { setObstacles, obstacleCount, setGroundProvider } from '../src/world/navigation.js';

const b = fs.readFileSync('public/modeles/sapin.glb');
const n = b.readUInt32LE(12);
const json = JSON.parse(b.toString('utf8', 20, 20 + n));
const prim = (nom) => json.meshes[json.nodes.find((o) => o.name === nom).mesh].primitives[0];
const triangles = (nom) => json.accessors[prim(nom).indices].count / 3;
// géométrie du fichier, lue sans navigateur (ni textures)
const TABLEAUX = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const attribut = (i) => {
  const a = json.accessors[i];
  const T = TABLEAUX[a.componentType];
  const pas = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const o = 28 + n + json.bufferViews[a.bufferView].byteOffset;
  return new THREE.BufferAttribute(new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + a.count * pas * T.BYTES_PER_ELEMENT)), pas, !!a.normalized);
};
const scene = () => {
  const g = new THREE.Group();
  for (const nd of json.nodes) {
    const p = prim(nd.name);
    const geo = new THREE.BufferGeometry();
    for (const [k, i] of Object.entries(p.attributes)) geo.setAttribute({ POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color' }[k] || k.toLowerCase(), attribut(i));
    if (p.indices != null) geo.setIndex(attribut(p.indices));
    const mat = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: p.material === 2 ? 0.5 : 0 });
    g.add(Object.assign(new THREE.Mesh(geo, mat), { name: nd.name }));
  }
  return g;
};

describe('sapins : places', () => {
  it('hors de l’eau et des sentiers, à l’écart des chênes et les uns des autres', () => {
    expect(SAPINS.length).toBeGreaterThan(150);
    SAPINS.forEach((a, i) => {
      expect(eauSous(COUCHE.eaux, a.x, a.z, 6)).toBeFalsy();
      expect(sentierPres(a.x, a.z)?.d ?? 99).toBeGreaterThan(5);
      expect(a.sc * HAUTEUR).toBeLessThan(21);
      // un seul contrôle par arbre : ils sont des milliers depuis les forêts du massif
      const pres = (l, de) => { let m = Infinity; for (let k = de; k < l.length; k++) m = Math.min(m, Math.hypot(a.x - l[k].x, a.z - l[k].z)); return m; };
      expect(pres(SAPINS, i + 1)).toBeGreaterThan(3.4);
      expect(pres(CHENES, 0)).toBeGreaterThan(8);
    });
  });
});

describe('sapins : fichier et affichage', () => {
  it('reste dans son budget, et ne coûte presque rien au loin', () => {
    expect(b.length).toBeLessThan(5e6);
    expect(json.accessors[prim('sapin_rameaux').attributes.POSITION].count * 4 + triangles('sapin_bois') + triangles('sapin_tronc')).toBeLessThan(70000);
    expect(triangles('sapin_palmes')).toBeLessThan(8000);
    expect(triangles('sapin_horizon')).toBeLessThanOrEqual(24);
  });

  it('au loin, aucune face tournée vers le ciel : la neige du jeu ne blanchit pas l’arbre entier', () => {
    const c = attribut(prim('sapin_horizon').attributes._COURONNE);
    for (let i = 0; i < c.count; i++) expect(c.getY(i)).toBeLessThan(0.5);
  });

  describe('en jeu', () => {
    const X = 9000; // au large : ni sentier ni rivière du monde
    beforeEach(() => {
      setObstacles([]);
      setGroundProvider(() => 10);
    });

    it('range chaque arbre dans son niveau, avec tous les attributs attendus par le matériau, et suit les chênes au relief', () => {
      const s = new Sapins({ prepasse: true, arbres: [0, 24, 80, 600].map((d) => ({ x: X + d, z: 0 })) });
      s.installer({ scene: scene() });
      s.update({ x: X + 4, z: 0 }, 0.1);
      expect(Object.fromEntries(s.lots.map((l) => [l.nom, l.meshes[0].count]))).toEqual({ pres: 1, moyen: 1, loin: 1, horizon: 1, 'ombre-0': 2, 'ombre-1': 1 });
      expect(s.niveaux.length).toBe(NIVEAUX.length);
      for (const l of s.niveaux) {
        const m = l.meshes.at(-1);
        expect(m.instanceColor).toBeTruthy();
        for (const k of ['position', 'normal', 'uv', 'color', 'aAncre', 'aNorC', 'aFeuille', 'aSway']) expect(m.geometry.attributes[k].count).toBe(m.geometry.attributes.position.count);
        for (const v of m.geometry.attributes.uv.array) expect(v >= 0 && v <= 1).toBe(true);
      }
      // prépasse : mêmes cartes, mêmes places, dessinée avant ; le dessin ne garde que ce qu'elle a laissé
      expect(s.prepasses.map(([, m]) => m.name)).toEqual(['sapin-pres', 'sapin-moyen', 'sapin-loin']);
      for (const [p, m] of s.prepasses) {
        expect(p.geometry).toBe(m.geometry);
        expect(p.instanceMatrix).toBe(m.instanceMatrix);
        expect(p.count).toBe(m.count);
        expect(p.material.vertexShader).toBe(m.material.vertexShader);
        expect(p.material.uniforms).toBe(m.material.uniforms);
        expect(p.material.colorWrite).toBe(false);
        expect(m.material.depthFunc).toBe(THREE.EqualDepth);
        expect(Math.max(...s.prepasses.map(([q]) => q.renderOrder))).toBeLessThan(m.renderOrder);
      }
      expect(s.niveaux.at(-1).meshes[0].material.depthFunc).toBe(THREE.LessEqualDepth);
      expect(obstacleCount()).toBe(4);
      expect(s.arbres[0].obstacle.r).toBeCloseTo(RAYON);
      const c = new Chenes({ arbres: [] });
      c.compagnons = [s];
      setGroundProvider(() => 14);
      c.reposer([X - 10, -10, X + 10, 10]);
      expect(s.arbres.map((a) => a.y)).toEqual([14, 10, 10, 10]);
      s.retirer();
      expect(obstacleCount()).toBe(0);
    });
  });
});

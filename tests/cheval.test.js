import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Cheval, ALLURES, CLIPS, ECHELLE, lecture, vitesseClip } from '../src/entities/cheval/Cheval.js';
import META from '../src/entities/cheval/cheval.gen.json';

const GLB = path.resolve('public/modeles/cheval.glb');

// GLB : en-tête, morceau JSON, morceau binaire
function lireGlb(fichier) {
  const b = fs.readFileSync(fichier);
  expect(b.toString('ascii', 0, 4)).toBe('glTF');
  const lj = b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, 20 + lj));
  const bin = b.subarray(28 + lj);
  const acces = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const off = (v.byteOffset || 0) + (a.byteOffset || 0);
    const Type = { 5126: Float32Array, 5121: Uint8Array, 5123: Uint16Array }[a.componentType];
    const brut = new Type(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + a.count * n * Type.BYTES_PER_ELEMENT));
    const div = a.normalized ? (Type === Uint8Array ? 255 : 65535) : 1;
    return { n, count: a.count, val: (j, k) => brut[j * n + k] / div };
  };
  return { json, acces };
}

function chargerGltf() {
  const b = fs.readFileSync(GLB);
  return new Promise((ok, ko) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', ok, ko));
}

describe('cheval : fichier GLB', () => {
  const { json, acces } = lireGlb(GLB);
  const prim = json.meshes[0].primitives[0];

  it('porte les cinq allures, un squelette de 55 os et aucune texture', () => {
    expect(json.animations.map((a) => a.name).sort()).toEqual([...CLIPS].sort());
    expect(json.skins).toHaveLength(1);
    expect(json.skins[0].joints).toHaveLength(55);
    expect(json.images ?? []).toHaveLength(0);
    expect(json.textures ?? []).toHaveLength(0);
    expect(prim.attributes.COLOR_0).toBeDefined();
  });

  it('poids de peau : 4 influences au plus, somme 1 sur chaque sommet', () => {
    const w = acces(prim.attributes.WEIGHTS_0);
    expect(w.n).toBe(4);
    let pire = 0;
    for (let i = 0; i < w.count; i++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += w.val(i, k);
      pire = Math.max(pire, Math.abs(s - 1));
    }
    expect(pire).toBeLessThan(0.01);
  });

  it('chargé par three : sabots à l’origine, tête vers +Z, garrot à hauteur de cheval', async () => {
    const gltf = await chargerGltf();
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    let maillage = null;
    scene.traverse((o) => {
      if (o.isSkinnedMesh) maillage = o;
    });
    expect(maillage).not.toBeNull();
    maillage.computeBoundingBox();
    const bb = maillage.boundingBox.clone().applyMatrix4(maillage.matrixWorld);
    expect(bb.min.y).toBeCloseTo(0, 2);
    const os = (n) => scene.getObjectByName(n).getWorldPosition(new THREE.Vector3());
    expect(os('head').z).toBeGreaterThan(0.4);
    expect(os('tail1').z).toBeLessThan(-0.4);
    expect(Math.abs(os('head').x)).toBeLessThan(0.05);
    expect(os('spine_03').y * ECHELLE).toBeGreaterThan(1.2);
    expect(os('spine_03').y * ECHELLE).toBeLessThan(1.7);
  });
});

describe('cheval : mesures et vitesse de lecture', () => {
  it('les allures vont du pas au galop, sabots sans glissement à la vitesse visée', () => {
    expect(META.vitesses.pas).toBeLessThan(META.vitesses.trot);
    expect(META.vitesses.trot).toBeLessThan(META.vitesses.galop);
    for (const a of ['pas', 'trot', 'galop']) {
      const t = lecture(a, ALLURES[a].v);
      // la vitesse visée reste dans la plage de lecture naturelle du clip (ni ralenti ni accéléré à l'excès)
      expect(t).toBeGreaterThan(0.8);
      expect(t).toBeLessThan(1.3);
      expect(vitesseClip(a) * t).toBeCloseTo(ALLURES[a].v, 5);
    }
    expect(lecture('pas', 0)).toBe(0.35);
    expect(lecture('repos', 2)).toBe(1);
  });
});

// terrain d'essai : sol plat à 1 m, de l'eau au-delà de x = 12, un rocher en (-6, 0)
const navEssai = {
  sol: () => 1,
  eau: (x) => (x > 12 ? 1 : 0),
  obstacle: (x, z, r) => Math.hypot(x + 6, z) < 1.2 + r,
};

function graine(s) {
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('cheval : comportement', () => {
  it('erre dans son pré sans entrer dans l’eau ni traverser le rocher, à toutes les allures', () => {
    const c = new Cheval({ nav: navEssai, rand: graine(7) });
    c.placer(0, 0, 0);
    c.pre.r = 10;
    const vues = new Set();
    let loinMax = 0;
    let rocher = Infinity;
    for (let i = 0; i < 30 * 600; i++) {
      c.update(1 / 30, null);
      if (c.v > 0.3) vues.add(c.allure);
      else vues.add(c.allure === 'broute' ? 'broute' : 'repos');
      expect(c.pos.x).toBeLessThan(12);
      rocher = Math.min(rocher, Math.hypot(c.pos.x + 6, c.pos.z));
      loinMax = Math.max(loinMax, Math.hypot(c.pos.x, c.pos.z));
      expect(c.pos.y).toBeCloseTo(1, 5);
    }
    for (const a of ['repos', 'broute', 'pas', 'trot', 'galop']) expect(vues.has(a)).toBe(true);
    expect(rocher).toBeGreaterThan(1.2 + 0.7 - 0.01);
    expect(loinMax).toBeLessThan(10 + 4);
  });

  it('détale à l’opposé d’un joueur qui arrive en courant, puis se calme', () => {
    const c = new Cheval({ nav: navEssai, rand: graine(3) });
    c.placer(0, 0, 0);
    c.pre.r = 10;
    const joueur = { pos: { x: -2.5, z: 0 }, actualSpeed: 8 };
    c.update(1 / 30, joueur);
    expect(c.etat).toBe('fuite');
    expect(c.cible.x).toBeGreaterThan(0);
    joueur.pos.x = -40;
    joueur.actualSpeed = 0;
    for (let i = 0; i < 30 * 8; i++) c.update(1 / 30, joueur);
    expect(c.pos.x).toBeGreaterThan(2);
    expect(c.etat).not.toBe('fuite');
  });

  it('tourne la tête vers un joueur calme et se laisse caresser', () => {
    const c = new Cheval({ nav: navEssai, rand: graine(5) });
    c.placer(0, 0, 0);
    const joueur = { pos: { x: 3, z: 0.5 }, actualSpeed: 0 };
    c.caresser(joueur);
    c.update(1 / 30, joueur);
    expect(c.etat).toBe('repos');
    expect(c.regardVoulu).toBeGreaterThan(1);
  });

  it('un pré libre est trouvé près du départ', () => {
    const pre = Cheval.prePres(0, 0, { nav: navEssai, r: 8 });
    expect(pre).not.toBeNull();
    expect(pre.x).toBeLessThan(12);
  });
});

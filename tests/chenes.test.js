import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { KINDS, STRIDE } from '../src/world/islands/gen/kinds.js';
import { CHENES, CHENES_CLAIRIERE, ESPECES_ARBRES, ESPECES_BUISSONS, sansArbres, arbrePoseRetire } from '../src/world/arbres.js';
import { Chenes, NIVEAUX, HAUTEUR, RAYON, cartesFeuilles, niveauPour } from '../src/world/chenes/Chenes.js';
import { Ronde } from '../src/entities/golem/marche.js';
import { DEPART, GOLEM, VILLE, RONDE_GOLEM } from '../src/world/depart.js';
import { setObstacles, obstacleAt, obstacleCount, setGroundProvider } from '../src/world/navigation.js';

const b = fs.readFileSync('public/modeles/chene.glb');
const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
const prim = (nom) => json.meshes[json.nodes.find((n) => n.name === nom).mesh].primitives[0];

describe('anciens arbres et buissons retirés', () => {
  const vegetation = () => {
    const items = new Float32Array(KINDS.length * STRIDE);
    KINDS.forEach((_, i) => items.set([i, i * 10, 1, 2, 0, 1, 0], i * STRIDE));
    return { items, ids: Uint32Array.from(KINDS, (_, i) => 100 + i) };
  };

  it('retire les espèces voulues, garde le reste avec ses identifiants', () => {
    const v = sansArbres(vegetation());
    const noms = [...v.ids].map((id) => KINDS[id - 100]);
    expect(v.items.length).toBe(noms.length * STRIDE);
    noms.forEach((n, j) => expect(KINDS[v.items[j * STRIDE]]).toBe(n));
    for (const n of [...ESPECES_ARBRES, ...ESPECES_BUISSONS]) expect(noms).not.toContain(n);
    for (const n of ['rocher', 'cactus', 'champi_geant', 'bois_mort', 'fougere']) expect(noms).toContain(n);
  });

  it('rend tout quand les deux interrupteurs sont remis', () => {
    const v = vegetation();
    expect(sansArbres(v, true, true).items).toBe(v.items);
    expect(sansArbres(v, true, false).ids.length).toBe(KINDS.length - ESPECES_BUISSONS.size);
    expect(arbrePoseRetire({ modele: 'ARB-001' })).toBe(true);
    expect(arbrePoseRetire({ modele: 'PLA-001' })).toBe(true);
    expect(arbrePoseRetire({ modele: 'PLA-018' })).toBe(false);
    expect(arbrePoseRetire({ modele: 'ARB-001' }, true)).toBe(false);
  });
});

// chênes isolés, semés dans la plaine (la ceinture du golem est à part)
const SEMIS = CHENES.filter((a) => a.fond == null);

describe('chênes : places', () => {
  it('bien réparties : au moins 33 m entre deux troncs, tous les côtés servis', () => {
    expect(SEMIS.length).toBeGreaterThan(200);
    const quartiers = [0, 0, 0, 0];
    let ecart = Infinity;
    SEMIS.forEach((a, i) => {
      quartiers[(a.x > DEPART.x ? 1 : 0) + (a.z > DEPART.z ? 2 : 0)]++;
      for (const c of SEMIS.slice(i + 1)) ecart = Math.min(ecart, Math.hypot(a.x - c.x, a.z - c.z));
      expect(a.sc * HAUTEUR).toBeLessThan(10.5);
    });
    expect(ecart).toBeGreaterThanOrEqual(33);
    for (const q of quartiers) expect(q).toBeGreaterThan(SEMIS.length / 10);
  });

  it('laissent libres le départ, le golem et la ville', () => {
    for (const a of CHENES) {
      expect(Math.hypot(a.x - DEPART.x, a.z - DEPART.z)).toBeGreaterThan(14);
      expect(Math.hypot(a.x - GOLEM.x, a.z - GOLEM.z)).toBeGreaterThan(12);
      expect(Math.hypot(a.x - VILLE.x, a.z - VILLE.z)).toBeGreaterThan(20);
    }
  });
});

describe('chênes : fichier et affichage', () => {
  it('reste dans son budget (6 Mo, 85 000 triangles de bois)', () => {
    expect(b.length).toBeLessThan(6e6);
    expect((json.accessors[prim('chene_tronc').indices].count + json.accessors[prim('chene_rameaux').indices].count) / 3).toBeLessThan(85000);
    expect(json.accessors[prim('chene_loin').indices].count / 3).toBeLessThan(4000);
  });

  it('a un houppier rond : presque aussi profond que large', () => {
    const a = json.accessors[prim('chene_feuilles').attributes.POSITION];
    expect((a.max[2] - a.min[2]) / (a.max[0] - a.min[0])).toBeGreaterThan(0.78);
  });

  it('change de niveau avec la distance, sans clignoter à la limite', () => {
    expect(niveauPour(0)).toBe(0);
    expect(niveauPour(5000)).toBe(NIVEAUX.length - 1);
    const fin = NIVEAUX[0].fin;
    expect(niveauPour(fin + 1, 0)).toBe(0);
    expect(niveauPour(fin + 1, 1)).toBe(1);
  });

  const points = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 5, 0, 1, 6, 0], 3));
    g.setAttribute('_orient', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1], 4));
    g.setAttribute('_teinte', new THREE.Uint8BufferAttribute([80, 110, 40, 0, 80, 110, 40, 5], 4));
    g.setAttribute('_couronne', new THREE.Float32BufferAttribute([0, 1, 0, 1, 0, 1, 0, 0.5], 4));
    return g;
  };

  it('fait de chaque feuille une carte de quatre triangles dans sa case de l’atlas', () => {
    const g = cartesFeuilles(points());
    expect(g.index.count).toBe(2 * 12);
    expect(Math.max(...g.index.array)).toBe(11);
    for (const v of g.attributes.uv.array) expect(v >= 0 && v <= 1).toBe(true);
    expect(g.boundingSphere.radius).toBeLessThan(2);
  });

  describe('en jeu', () => {
    beforeEach(() => {
      setObstacles([]);
      setGroundProvider(() => 10);
    });
    const monter = (arbres = [{ x: 0, z: 0, rot: 1, sc: 0.8 }, { x: 50, z: 0 }, { x: 600, z: 0 }, { x: 5000, z: 0 }]) => {
      const c = new Chenes({ arbres });
      const m = (nom, geometry = new THREE.BoxGeometry()) => Object.assign(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: new THREE.Texture() })), { name: nom });
      const scene = new THREE.Group().add(m('chene_tronc'), m('chene_loin'), m('chene_rameaux'), m('chene_feuilles', points()));
      c.installer({ scene });
      return c;
    };
    const compte = (c) => Object.fromEntries(c.lots.map((l) => [l.nom, l.meshes[0].count]));

    it('range chaque arbre dans son niveau et pose un obstacle par tronc', () => {
      const c = monter();
      c.update({ x: 5, z: 0 }, 0.1);
      expect(compte(c)).toEqual({ pres: 1, moyen: 1, loin: 0, horizon: 1, large: 0, 'ombre-0': 1, 'ombre-1': 1 });
      expect(obstacleCount()).toBe(3);
      expect(obstacleAt(0.3, 0, 0.3)).toBeTruthy();
      expect(obstacleAt(RAYON * 0.8 + 0.5, 0, 0.3)).toBeFalsy();
      c.retirer();
      expect(obstacleCount()).toBe(0);
    });

    it('saute les arbres hors du champ de la caméra, pas leur ombre', () => {
      const c = monter();
      const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 4000);
      cam.position.set(-40, 14, 0);
      cam.lookAt(-400, 14, 0);
      cam.updateMatrixWorld();
      c.update({ x: -40, z: 0 }, 0.1, cam);
      expect(compte(c)).toEqual({ pres: 0, moyen: 0, loin: 0, horizon: 0, large: 0, 'ombre-0': 1, 'ombre-1': 1 });
    });

    it('carte d’ombre fine : seuls les chênes qu’elle voit sont dessinés, tous le sont dans la large', () => {
      const c = monter([{ x: 150, z: 0 }, { x: 5, z: 0 }, { x: 0, z: -160 }, { x: 120, z: 90 }, { x: 60, z: 0 }]);
      c.update({ x: 0, z: 0 }, 0.1);
      const carte = (demi) => {
        const cam = new THREE.OrthographicCamera(-demi, demi, demi, -demi, 1, 700);
        cam.position.set(0, 350, 1);
        cam.lookAt(0, 10, 0);
        cam.updateMatrixWorld();
        return cam;
      };
      const dessines = (cam) => c.ombres.map((l) => {
        const m = l.meshes[0];
        m.onBeforeRender(null, null, cam);
        const x = Array.from({ length: m.count }, (_, i) => m.instanceMatrix.array[i * 16 + 12]);
        m.onAfterRender();
        return x;
      });
      expect(dessines(carte(34))).toEqual([[5], []]);
      expect(dessines(carte(170)).flat().sort((p, q) => p - q)).toEqual([0, 5, 60, 120, 150]);
      expect(c.ombres.map((l) => l.meshes[0].count)).toEqual([1, 4]);
    });

    it('attend le relief : rien tant que le sol n’est pas chargé', () => {
      setGroundProvider(() => null);
      const c = monter();
      c.update({ x: 5, z: 0 }, 0.1);
      expect(compte(c).pres).toBe(0);
      expect(obstacleCount()).toBe(0);
    });

    it('n’essaie que quelques arbres par image, une lecture chacun, et finit par tous les poser quand le relief arrive', () => {
      let lectures = 0;
      let relief = null;
      setGroundProvider(() => {
        lectures++;
        // lecture lente : le temps imparti est dépassé dès les premiers essais
        for (const t = performance.now(); performance.now() - t < 0.1;);
        return relief;
      });
      const c = monter(Array.from({ length: 60 }, (_, i) => ({ x: i * 20, z: 0 })));
      c.update({ x: 0, z: 0 }, 0.016);
      expect(lectures).toBeLessThanOrEqual(9);
      relief = 10;
      for (let i = 0; i < 9; i++) c.update({ x: 0, z: 0 }, 0.016);
      expect(c.arbres.every((a) => a.pose)).toBe(true);
    });
  });
});

describe('chênes : clairière du golem', () => {
  it('ferment la clairière sans gêner sa marche ni le départ', () => {
    const ronde = new Ronde(RONDE_GOLEM.points);
    const tour = Array.from({ length: 200 }, (_, i) => ronde.en((i / 200) * ronde.longueur));
    const angles = CHENES_CLAIRIERE.map((a) => Math.atan2(a.x + 48, a.z + 714)).sort((a, b) => a - b);
    const trous = angles.map((a, i) => (i ? a - angles[i - 1] : a + 2 * Math.PI - angles.at(-1)));
    expect(CHENES_CLAIRIERE.length).toBeGreaterThan(80);
    // jamais un grand pan de ciel sans tronc (le plus large : le passage vers la ville)
    expect(Math.max(...trous)).toBeLessThan(0.6);
    for (const a of CHENES_CLAIRIERE) {
      expect(Math.min(...tour.map((p) => Math.hypot(p.x - a.x, p.z - a.z)))).toBeGreaterThan(15.5);
      expect(Math.hypot(a.x - DEPART.x, a.z - DEPART.z)).toBeGreaterThan(14);
      expect(a.sc * HAUTEUR).toBeLessThan(10.5);
      for (const c of SEMIS) expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeGreaterThan(23);
    }
  });
});

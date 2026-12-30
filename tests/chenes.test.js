import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { KINDS, STRIDE, SANS_MODELE } from '../src/world/islands/gen/kinds.js';
import { BUISSONS, CHENES, CHENES_CLAIRIERE, sansArbres } from '../src/world/arbres.js';
import { Chenes, NIVEAUX, HAUTEUR, RAYON, cartesFeuilles, niveauPour } from '../src/world/chenes/Chenes.js';
import { FORMES } from '../src/world/chenes/formes.js';
import { cotesDe, placeDevant } from '../src/world/chenes/adossoir.js';
import { BUISSON, HAUTEUR as HAUT_BUISSON, MASSES, nuage, tiges } from '../src/world/chenes/buissons.js';
import { sentierPres } from '../src/world/chemins/sentiers.js';
import { Ronde } from '../src/entities/golem/marche.js';
import { DEPART, GOLEM, VILLE, RONDE_GOLEM } from '../src/world/depart.js';
import { setObstacles, obstacleAt, obstacleCount, setGroundProvider } from '../src/world/navigation.js';

const lire = (f) => {
  const b = fs.readFileSync(`public/${f}`);
  const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
  const prim = (nom) => json.meshes[json.nodes.find((n) => n.name === nom).mesh].primitives[0];
  return { b, json, prim, triangles: (nom) => json.accessors[prim(nom).indices].count / 3 };
};
const { b, json, prim } = lire('modeles/chene.glb');

describe('espèces sans modèle (ménage du 23/12/2026)', () => {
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
    for (const n of Object.keys(SANS_MODELE)) expect(noms).not.toContain(n);
    expect([...noms].sort()).toEqual(['herbe', 'rocher', 'rocher_mousse']);
  });
});

// chênes isolés, semés dans la plaine (la ceinture du golem est à part)
const SEMIS = CHENES.filter((a) => a.fond == null);

describe('chênes : places', () => {
  it('en bosquets serrés, avec de grands prés entre eux et des arbres isolés', () => {
    expect(SEMIS.length).toBeGreaterThan(200);
    const quartiers = [0, 0, 0, 0];
    const bosquets = new Map();
    SEMIS.forEach((a, i) => {
      quartiers[(a.x > DEPART.x ? 1 : 0) + (a.z > DEPART.z ? 2 : 0)]++;
      if (a.bosquet) bosquets.set(a.bosquet, [...(bosquets.get(a.bosquet) || []), a]);
      expect(a.sc * HAUTEUR).toBeLessThan(10.5);
      for (const c of SEMIS.slice(i + 1)) {
        const d = Math.hypot(a.x - c.x, a.z - c.z);
        expect(d).toBeGreaterThan(4.9);
        // deux bosquets ne se touchent pas ; un arbre isolé l'est vraiment
        if (a.bosquet !== c.bosquet) expect(d).toBeGreaterThan(20);
        else if (!a.bosquet) expect(d).toBeGreaterThanOrEqual(33);
      }
    });
    expect(bosquets.size).toBeGreaterThan(20);
    for (const l of bosquets.values()) expect(l.length).toBeGreaterThanOrEqual(3);
    for (const q of quartiers) expect(q).toBeGreaterThan(SEMIS.length / 10);
  });

  it('mêlent les six sculptures : rarement deux pareilles côte à côte, le chêne d’origine autour du départ', () => {
    for (const l of [SEMIS, CHENES_CLAIRIERE]) FORMES.forEach((_, f) => expect(l.filter((a) => a.forme === f).length).toBeGreaterThan(l.length * 0.03));
    for (const a of SEMIS) if (Math.hypot(a.x - DEPART.x, a.z - DEPART.z) < 130) expect(a.forme).toBe(0);
    let pareils = 0;
    for (const a of CHENES) {
      const d = (c) => (c === a ? Infinity : Math.hypot(a.x - c.x, a.z - c.z));
      pareils += CHENES.reduce((m, c) => (d(c) < d(m) ? c : m), a).forme === a.forme;
    }
    expect(pareils).toBeLessThan(CHENES.length * 0.12);
  });

  it('buissons : hors des troncs, des sentiers et du départ', () => {
    expect(BUISSONS.length).toBeGreaterThan(300);
    for (const b of BUISSONS) {
      expect(b.forme).toBeLessThan(MASSES.length);
      expect(b.sc * HAUT_BUISSON).toBeLessThan(2.4);
      expect(Math.hypot(b.x - DEPART.x, b.z - DEPART.z)).toBeGreaterThan(20);
      expect(sentierPres(b.x, b.z)?.d ?? 99).toBeGreaterThan(3);
      for (const a of CHENES) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.8);
    }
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

  it('les cinq sculptures : mêmes pièces, plus légères que le chêne d’origine, 12 Mo pour toute la famille', () => {
    let poids = b.length;
    for (const { fichier } of FORMES.slice(1)) {
      const s = lire(fichier);
      poids += s.b.length;
      expect(s.b.length).toBeLessThan(2e6);
      expect(s.triangles('chene_tronc') + s.triangles('chene_rameaux')).toBeLessThan(60000);
      expect(s.triangles('chene_loin')).toBeLessThan(2500);
      const a = s.json.accessors[s.prim('chene_feuilles').attributes.POSITION];
      expect(a.count).toBeGreaterThan(5000);
      const k = s.json.nodes.find((n) => n.name === 'chene_feuilles').scale[1];
      expect(a.max[1] * k).toBeLessThan(HAUTEUR);
    }
    expect(poids).toBeLessThan(12.5e6);
  });

  it('sculptures : l’enfant adossé reste hors du cercle qui arrête le joueur', () => {
    FORMES.forEach((F, forme) => {
      const a = { x: 0, z: 0, rot: 0, sc: 0.78, forme };
      expect(cotesDe(a).length).toBeGreaterThan(0);
      for (const cote of cotesDe(a)) {
        const p = placeDevant(a, cote);
        expect(Math.hypot(p.x - F.tronc[0] * a.sc, p.z - F.tronc[1] * a.sc)).toBeGreaterThan(F.tronc[2] * a.sc + 0.32);
      }
    });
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

  it('buissons : feuillage au-dessus du sol, tiges enracinées, budget léger', () => {
    MASSES.forEach((_, f) => {
      const n = nuage(f);
      n.computeBoundingBox();
      expect(n.boundingBox.min.y).toBeGreaterThan(0);
      expect(n.boundingBox.max.y).toBeLessThan(HAUT_BUISSON * 1.25);
      for (const v of n.attributes.position.array) expect(Number.isFinite(v)).toBe(true);
      expect(tiges(f).attributes.position.count / 3).toBeLessThan(200);
      expect(cartesFeuilles(n, BUISSON.niveaux[2], { tailleMax: 0.19 }).index.count / 3).toBeLessThan(600);
    });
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
    it('met les places d’un fichier allégé à l’échelle de son nœud, et penche l’obstacle avec le tronc', () => {
      const c = new Chenes({ arbres: [{ x: 0, z: 0, forme: 1, rot: Math.PI / 2 }] });
      const fichier = (k) => {
        const m = (nom, g = new THREE.BoxGeometry(1 / k, 1 / k, 1 / k)) => {
          const o = Object.assign(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: new THREE.Texture() })), { name: nom });
          o.scale.setScalar(k);
          return o;
        };
        return { scene: new THREE.Group().add(m('chene_tronc'), m('chene_loin'), m('chene_rameaux'), m('chene_feuilles', points())) };
      };
      c.installer(fichier(1), [fichier(0.25)]);
      const g = c.niveaux.find((l) => l.nom === 'pres-1').meshes[0].geometry;
      g.computeBoundingBox();
      expect(g.boundingBox.max.x).toBeCloseTo(0.5, 5);
      c.update({ x: 3, z: 0 }, 0.1);
      const [tx, tz, r] = FORMES[1].tronc;
      expect(c.obstacles[0]).toMatchObject({ r });
      expect(c.obstacles[0].x).toBeCloseTo(tz, 5);
      expect(c.obstacles[0].z).toBeCloseTo(-tx, 5);
    });

    it('dessine chaque silhouette à part, et pose les buissons avec le même fichier', () => {
      const c = monter([{ x: 0, z: 0, forme: 0 }, { x: 8, z: 0, forme: 1 }, { x: -8, z: 0, forme: 2 }, { x: 9, z: 9, forme: 2, serre: 3 }]);
      c.update({ x: 0, z: 0 }, 0.1);
      expect(compte(c)).toMatchObject({ pres: 1, 'pres-1': 1, 'pres-2': 1, 'moyen-2': 1, 'ombre-0-2': 1, 'ombre-1-2': 1 });
      expect(c.lots.filter((l) => !l.liste.length).every((l) => l.meshes.every((m) => !m.visible))).toBe(true);
    });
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

    it('attendent l’île quand la mer voisine répond la première par son fond', () => {
      let relief = -16;
      setGroundProvider(() => relief);
      const c = monter([{ x: 0, z: 0 }]);
      c.update({ x: 0, z: 0 }, 0.016);
      expect(c.arbres[0].pose).toBe(false);
      expect(c.obstacles.length).toBe(0);
      relief = 12;
      c.update({ x: 0, z: 0 }, 0.016);
      expect(c.arbres[0].y).toBe(12);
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

// Îles du ciel posées en mode Création (outil « 5 · Ciel ») : formes, relief, sol marchable, îles
// superposées, cascades, données de src/world/ciel.json, budget de la roche, gestionnaire IlesPosees.
import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { cielAt, cielContext, rayonAt, dessusAt, dessousAt, buildCielMesh, placeCiel, ruisseauDe, setIlesPosees, STRIDE } from '../src/world/ciel/relief.js';
import { FORMES, DESSOUS, RELIEFS, VEGETATIONS, ILE_DEFAUT, BUDGET_ROCHE, lireCiel, normaliserIle, descripteur, resolution, chuteDe, profilChute } from '../src/world/ciel/posees.js';
import { IlesPosees } from '../src/world/ciel/IlesPosees.js';
import { groundAt, setGroundRef, addObstacles, removeObstacles, obstacleAt } from '../src/world/navigation.js';
import { KINDS } from '../src/world/islands/gen/kinds.js';
import CIEL_FICHIER from '../src/world/ciel.json';

// au large, à l'est de la carte : loin des îles célestes de l'archipel
const ile = (o = {}) => normaliserIle({ ...ILE_DEFAUT, id: o.id || 'essai', x: 2600, z: 900, ...o });

afterEach(() => {
  setIlesPosees([]);
  setGroundRef(0);
});

describe('îles du ciel posées : formes et relief', () => {
  it('un ovale est allongé dans son orientation, un trèfle a ses lobes, une larme sa pointe', () => {
    const ov = descripteur(ile({ forme: 'ovale', ratio: 2.4, orient: 0.5 }));
    const k = cielContext(ov);
    expect(rayonAt(k, 0.5) / rayonAt(k, 0.5 + Math.PI / 2)).toBeGreaterThan(1.7);
    const tr = descripteur(ile({ forme: 'trefle', lobes: 3, orient: 0 }));
    const kt = cielContext(tr);
    expect(rayonAt(kt, 0)).toBeGreaterThan(rayonAt(kt, Math.PI / 3) * 1.4);
    const la = descripteur(ile({ forme: 'larme', orient: 0 }));
    const kl = cielContext(la);
    expect(rayonAt(kl, 0)).toBeGreaterThan(rayonAt(kl, Math.PI) * 1.6);
    // rmax couvre tout le contour
    for (const d of [ov, tr, la]) {
      const c = cielContext(d);
      for (let a = 0; a < Math.PI * 2; a += 0.01) expect(rayonAt(c, a)).toBeLessThanOrEqual(c.rmax);
    }
  });

  it('toutes les combinaisons : dessus au-dessus du dessous, centre praticable, maillage sain sous le budget', () => {
    let n = 0;
    for (const [forme] of FORMES) {
      for (const [dessous] of DESSOUS) {
        for (const [relief] of RELIEFS) {
          const d = descripteur(ile({ forme, dessous, relief, r: 60, prof: 1.6, ampl: 1.5 }));
          const k = cielContext(d);
          const tag = `${forme}/${dessous}/${relief}`;
          let ecart = Infinity;
          let loin = 0;
          for (let a = 0; a < 6.28; a += 0.7) {
            for (const q of [0.05, 0.4, 0.8, 0.97]) {
              const r = rayonAt(k, a) * q;
              const t = dessusAt(k, Math.cos(a) * r, Math.sin(a) * r);
              ecart = Math.min(ecart, t - dessousAt(k, Math.cos(a) * r, Math.sin(a) * r));
              loin = Math.max(loin, Math.abs(t - d.alt));
            }
          }
          expect(ecart, tag).toBeGreaterThan(0.3);
          expect(loin, tag).toBeLessThan(25);
          const pente = Math.abs(dessusAt(k, 3, 0) - dessusAt(k, -3, 0)) / 6;
          expect(pente, tag).toBeLessThan(0.7);
          // maillage : une combinaison sur cinq (le budget dépend du dessous et de la taille seulement)
          if (n++ % 5) continue;
          const { NR, NS } = resolution(d, k.rmax);
          const m = buildCielMesh(d, NR, NS);
          expect(m.index.length / 3, tag).toBeLessThanOrEqual(BUDGET_ROCHE);
          expect(m.positions.every(Number.isFinite), tag).toBe(true);
          expect(m.colors.every((v) => v >= 0 && v <= 1.01), tag).toBe(true);
        }
      }
    }
    // pire cas du budget : grappe de stalactites sur la plus grande île
    for (const [dessous] of DESSOUS) {
      const d = descripteur(ile({ dessous, r: 160, forme: 'etoile' }));
      const { NR, NS } = resolution(d, cielContext(d).rmax);
      expect((2 * NR + 1) * NS * 2).toBeLessThanOrEqual(BUDGET_ROCHE);
    }
  });

  it('les couleurs réglées passent dans le maillage', () => {
    const d = descripteur(ile({ herbe: '#d8eee6', haut: '#c4c8d4', bas: '#8e98b4' }));
    const m = buildCielMesh(d, 18, 64);
    // centre du dessus : l'herbe givrée, très claire
    expect(m.colors[0]).toBeGreaterThan(0.75);
    expect(m.colors[2]).toBeGreaterThan(0.75);
  });

  it('végétation : roche nue sans rien, densité qui compte, arbres sur le dessus et loin du ruisseau', () => {
    expect(placeCiel(descripteur(ile({ vegetation: 'nue' })), []).items.length).toBe(0);
    const peu = placeCiel(descripteur(ile({ r: 50, densite: 0.5 })), []).items.length;
    const beaucoup = placeCiel(descripteur(ile({ r: 50, densite: 2 })), []).items.length;
    expect(beaucoup).toBeGreaterThan(peu * 1.8);
    const d = descripteur(ile({ r: 50, vegetation: 'pinede' }));
    const rs = [ruisseauDe(d, 1.2, 6)];
    const { items } = placeCiel(d, rs);
    expect(items.length / STRIDE).toBeGreaterThan(10);
    setIlesPosees([d]);
    for (let k = 0; k < items.length; k += STRIDE) {
      expect(KINDS[items[k]]).toBeTruthy();
      const s = cielAt(d.x + items[k + 1], d.z + items[k + 3]);
      expect(s?.ile).toBe(d);
      expect(Math.abs(s.top - items[k + 2])).toBeLessThan(0.01);
      expect(rs[0].near(items[k + 1], items[k + 3])).toBeGreaterThan(rs[0].marge - 0.01);
    }
    expect(Object.keys(VEGETATIONS).length).toBeGreaterThanOrEqual(5);
  });
});

describe('îles du ciel posées : sol et collisions', () => {
  it('se marchent dessus, on tombe par le bord, le bateau passe dessous', () => {
    const d = descripteur(ile({ forme: 'trefle', r: 40, alt: 120 }));
    setIlesPosees([d]);
    const top = cielAt(d.x, d.z).top;
    setGroundRef(top + 1);
    expect(groundAt(d.x, d.z).y).toBeCloseTo(top, 5);
    expect(groundAt(d.x + cielContext(d).rmax + 5, d.z).y).toBeLessThan(1);
    setGroundRef(0.5);
    expect(groundAt(d.x, d.z).y).toBeLessThan(1);
  });

  it('deux îles superposées : le sol est celle de dessous ou de dessus selon la hauteur du joueur', () => {
    const bas = descripteur(ile({ id: 'bas', alt: 100, r: 40 }));
    const haut = descripteur(ile({ id: 'haut', alt: 220, r: 30, forme: 'ovale' }));
    setIlesPosees([bas, haut]);
    const tb = cielAt(bas.x, bas.z, 105).top;
    const th = cielAt(bas.x, bas.z).top;
    expect(th).toBeGreaterThan(200);
    setGroundRef(tb + 1);
    expect(groundAt(bas.x, bas.z).y).toBeCloseTo(tb, 5);
    setGroundRef(th + 1);
    expect(groundAt(bas.x, bas.z).y).toBeCloseTo(th, 5);
    // un arbre de l'île du haut ne gêne pas qui marche sur celle du bas (ymax), et inversement (ymin)
    const o = { x: bas.x + 2, z: bas.z, r: 0.6, ymin: haut.alt - 12, ymax: haut.alt + 40 };
    addObstacles([o]);
    setGroundRef(tb + 1);
    expect(obstacleAt(bas.x + 2, bas.z)).toBe(null);
    setGroundRef(th + 1);
    expect(obstacleAt(bas.x + 2, bas.z)).toBe(o);
    removeObstacles([o]);
  });
});

describe('cascades des îles posées', () => {
  it('partent du bord de l’île, à l’angle voulu, et tombent jusqu’en bas ou de la hauteur réglée', () => {
    const d = descripteur(ile({ alt: 150, r: 40, forme: 'etoile' }));
    const k = cielContext(d);
    const r = ruisseauDe(d, 2, 5);
    const f = r.chute;
    expect(Math.hypot(f.x, f.z) / rayonAt(k, Math.atan2(f.z, f.x))).toBeGreaterThan(0.95);
    expect(Math.abs(f.y - dessusAt(k, f.x * 0.99, f.z * 0.99))).toBeLessThan(0.6);
    const bas = chuteDe({ ...f }, { chute: 0 }, -16);
    expect(bas.touche).toBe(true);
    expect(bas.h).toBeCloseTo(f.y, 5);
    const court = chuteDe({ ...f }, { chute: 40 }, 0);
    expect(court.touche).toBe(false);
    expect(court.h).toBe(40);
    const sol = chuteDe({ ...f }, { chute: 0 }, 30);
    expect(sol.h).toBeCloseTo(f.y - 30, 5);
  });

  it('profil de la nappe : sort à plat puis tombe, jusqu’à la hauteur de chute', () => {
    const p = profilChute(80, 1.5);
    expect(p[0]).toEqual([0, 0]);
    expect(p[p.length - 1][1]).toBe(80);
    for (let i = 1; i < p.length; i++) {
      expect(p[i][0]).toBeGreaterThanOrEqual(p[i - 1][0]);
      expect(p[i][1]).toBeGreaterThan(p[i - 1][1]);
    }
    // plus de débit : l'eau va plus loin
    expect(profilChute(80, 2.5).at(-1)[0]).toBeGreaterThan(profilChute(80, 0.5).at(-1)[0]);
  });
});

describe('données des îles du ciel (src/world/ciel.json)', () => {
  it('relit le fichier du dépôt', () => {
    const d = lireCiel(CIEL_FICHIER);
    expect(Array.isArray(d.iles)).toBe(true);
    expect(Array.isArray(d.cascades)).toBe(true);
  });

  it('borne les réglages, écarte doublons et cascades sans île', () => {
    const d = lireCiel({
      iles: [
        { id: 'a', x: 1, z: 2, alt: 5000, r: -3, forme: 'carre', relief: 'dome', herbe: 'rouge', densite: 'x' },
        { id: 'a', x: 9, z: 9 },
      ],
      cascades: [
        { id: 'c1', ile: 'a', angle: 7, largeur: 99, bas: 'brume' },
        { id: 'c2', ile: 'zz', angle: 0 },
      ],
    });
    expect(d.iles.length).toBe(1);
    const i = d.iles[0];
    expect(i.alt).toBe(900);
    expect(i.r).toBe(8);
    expect(i.forme).toBe('ronde');
    expect(i.relief).toBe('dome');
    expect(i.herbe).toBe(ILE_DEFAUT.herbe);
    expect(i.densite).toBe(1);
    expect(d.cascades.length).toBe(1);
    expect(d.cascades[0].largeur).toBe(14);
    expect(Math.abs(d.cascades[0].angle)).toBeLessThanOrEqual(Math.PI);
    expect(d.cascades[0].bas).toBe('brume');
  });
});

describe('IlesPosees (gestionnaire)', () => {
  const faux = () => ({ terrainMat: new THREE.MeshBasicMaterial(), planter: () => {} });

  it('pose, règle, retire des îles et leurs cascades ; le sol suit', () => {
    const root = new THREE.Group();
    const P = new IlesPosees({ root, ciel: faux(), donnees: { iles: [], cascades: [] } });
    expect(P.iles.length).toBe(0);
    P.fixer('i1', { ile: ile({ id: 'i1', forme: 'ovale' }), cascades: [] });
    P.fixer('i2', { ile: ile({ id: 'i2', x: 2800, forme: 'trefle', dessous: 'grappe' }), cascades: [{ id: 'c1', angle: 1, chute: 0, bas: 'ecume' }] });
    expect(P.iles.map((d) => d.id)).toEqual(['i1', 'i2']);
    expect(P.cascadesDe('i2')[0].ile).toBe('i2');
    expect(root.children[0].children.length).toBe(2);
    const v2 = P.vues.get('i2');
    expect(v2.group.getObjectByName('cascade-ciel')).toBeTruthy();
    expect(v2.group.getObjectByName('rivieres')).toBeTruthy();
    expect(P.triangles('i2').roche).toBeLessThanOrEqual(BUDGET_ROCHE);
    // sol : l'île 2 est marchable
    const top = cielAt(2800, 900).top;
    setGroundRef(top + 1);
    expect(groundAt(2800, 900).y).toBeCloseTo(top, 5);
    // un réglage qui ne change rien ne reconstruit pas
    const g1 = P.vues.get('i1').group;
    P.fixer('i1', P.etat('i1'));
    expect(P.vues.get('i1').group).toBe(g1);
    P.fixer('i1', { ...P.etat('i1'), ile: { ...P.etat('i1').ile, alt: 300 } });
    expect(P.vues.get('i1').group).not.toBe(g1);
    // visée : un rayon qui descend sur l'île 1
    const ray = new THREE.Ray(new THREE.Vector3(2600, 400, 900), new THREE.Vector3(0, -1, 0));
    expect(P.viser(ray)?.id).toBe('i1');
    // retrait : île et cascades, plus de sol
    P.fixer('i2', null);
    expect(P.cascades.length).toBe(0);
    expect(cielAt(2800, 900)).toBe(null);
    expect(root.children[0].children.length).toBe(1);
  });
});

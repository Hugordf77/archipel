// Chemins au sol du mode Création (src/world/chemins/) : raccord « autotile » (forme et coins choisis selon
// les voisins), contour arrondi, géométrie de chaque style, tracés, et données peintes / annulées.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { B, bitsVoisins, formeCase, coinsCase, contourCase, geometrieCase, casesLigne, casesPinceau, decouper, STYLES, STYLE_IDS, cleCase } from '../src/world/chemins/autotile.js';
import { Chemins } from '../src/world/chemins/Chemins.js';

// masque d'une case (0, 0) d'après un dessin de 3 × 3 (X : case du chemin), lignes du N au S
function bitsDe(dessin) {
  const lignes = dessin.trim().split('\n').map((l) => l.trim());
  const a = (i, j) => lignes[j + 1]?.[i + 1] === 'X';
  return bitsVoisins(a, 0, 0);
}

describe('chemins : forme selon les voisins', () => {
  it('lit les huit voisins', () => {
    expect(bitsDe(`
      X..
      .XX
      ...`)).toBe(B.NO | B.E);
  });

  it.each([
    ['isolee', 0, `...\n.X.\n...`],
    ['bout', 0, `.X.\n.X.\n...`],
    ['bout', 1, `...\n.XX\n...`],
    ['bout', 2, `...\n.X.\n.X.`],
    ['bout', 3, `...\nXX.\n...`],
    ['droite', 0, `.X.\n.X.\n.X.`],
    ['droite', 1, `...\nXXX\n...`],
    ['angle', 0, `.X.\n.XX\n...`],
    ['angle', 1, `...\n.XX\n.X.`],
    ['angle', 2, `...\nXX.\n.X.`],
    ['angle', 3, `.X.\nXX.\n...`],
    ['te', 0, `.X.\n.XX\n.X.`],
    ['te', 1, `...\nXXX\n.X.`],
    ['te', 2, `.X.\nXX.\n.X.`],
    ['te', 3, `.X.\nXXX\n...`],
    ['croix', 0, `.X.\nXXX\n.X.`],
  ])('%s (rot %i)', (forme, rot, dessin) => {
    expect(formeCase(bitsDe(dessin))).toEqual({ forme, rot });
  });

  it('les diagonales ne changent pas la forme', () => {
    expect(formeCase(bitsDe(`XXX\nXX.\nX..`)).forme).toBe('angle');
  });

  it('coins : extérieurs arrondis, intérieurs fermés, bords et pleins', () => {
    // angle N-E sans la diagonale NE : coin intérieur au NE, extérieur au SO
    expect(coinsCase(bitsDe(`.X.\n.XX\n...`))).toEqual({ NO: 'bord', NE: 'interieur', SE: 'bord', SO: 'exterieur' });
    expect(coinsCase(bitsDe(`.XX\n.XX\n...`)).NE).toBe('plein');
    expect(Object.values(coinsCase(0))).toEqual(['exterieur', 'exterieur', 'exterieur', 'exterieur']);
  });
});

describe('chemins : contour et bordure', () => {
  it('une case isolée est un disque bordé tout autour', () => {
    const { pts } = contourCase(0, { R: 0.5, bw: 0.1, nArc: 4, seg: 0 });
    for (const p of pts) {
      expect(Math.hypot(p.o[0] - 0.5, p.o[1] - 0.5)).toBeCloseTo(0.5, 5);
      expect(Math.hypot(p.i[0] - 0.5, p.i[1] - 0.5)).toBeCloseTo(0.4, 5);
      expect(p.libre).toBe(true);
    }
  });

  it('une droite E-O : bordure au N et au S seulement, pas d’arrondi', () => {
    const { pts } = contourCase(B.E | B.O, { bw: 0.15, seg: 0 });
    expect(pts.map((p) => p.o)).toEqual([[0, 0], [1, 0], [1, 1], [0, 1]]);
    // segments libres : NO→NE (bord N) et SE→SO (bord S)
    expect(pts.map((p) => p.libre)).toEqual([true, false, true, false]);
    expect(pts[0].i).toEqual([0, 0.15]);
    expect(pts[2].i).toEqual([1, 0.85]);
  });

  it('une croix n’a ni bordure ni arrondi', () => {
    const { pts } = contourCase(B.N | B.E | B.S | B.O, { seg: 0 });
    expect(pts.every((p) => !p.libre && p.o[0] === p.i[0] && p.o[1] === p.i[1])).toBe(true);
  });

  it('découpe une pierre par le contour (convexe)', () => {
    const carre = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const p = decouper([[0.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5]], carre);
    const xs = p.map((q) => q[0]);
    expect(Math.max(...xs)).toBeCloseTo(1);
    expect(Math.min(...xs)).toBeCloseTo(0.5);
  });
});

describe('chemins : géométrie des styles', () => {
  // composante verticale de la normale d'un triangle (sommets : x, z, dy)
  const ny = (g, k) => {
    const P = (n) => [g.pos[n * 3], g.pos[n * 3 + 2], g.pos[n * 3 + 1]];
    const [a, b, c] = [P(g.idx[k]), P(g.idx[k + 1]), P(g.idx[k + 2])];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    return e1[2] * e2[0] - e1[0] * e2[2];
  };

  it('sept styles, couleurs douces (jamais de noir)', () => {
    expect(STYLE_IDS.length).toBeGreaterThanOrEqual(7);
    for (const id of STYLE_IDS) {
      const S = STYLES[id];
      for (const hex of [S.joint, ...S.pierres, ...(S.bord?.couleurs || [])]) {
        const n = parseInt(hex.slice(1), 16);
        const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
        expect(lum, `${id} ${hex}`).toBeGreaterThan(0.35);
      }
    }
  });

  it.each(STYLE_IDS)('%s : faces vers le haut, peu de triangles, version allégée', (style) => {
    for (const bits of [0, B.E | B.O, B.N | B.E, B.N | B.E | B.S | B.O | B.NE | B.SE | B.SO | B.NO]) {
      const g = geometrieCase({ style, i: 5, j: -3, bits });
      const s = geometrieCase({ style, i: 5, j: -3, bits, lod: 'simple' });
      expect(g.idx.length % 3).toBe(0);
      for (let k = 0; k < g.idx.length; k += 3) expect(ny(g, k)).toBeGreaterThanOrEqual(-1e-9);
      expect(g.idx.length / 3).toBeLessThan(200);
      expect(s.idx.length).toBeLessThanOrEqual(g.idx.length);
      expect(s.idx.length / 3).toBeLessThanOrEqual(40);
      // tout reste dans la case (1 m)
      for (let v = 0; v < g.pos.length; v += 3) {
        expect(g.pos[v]).toBeGreaterThanOrEqual(5 - 1e-6);
        expect(g.pos[v]).toBeLessThanOrEqual(6 + 1e-6);
        expect(g.pos[v + 1]).toBeGreaterThanOrEqual(-3 - 1e-6);
        expect(g.pos[v + 1]).toBeLessThanOrEqual(-2 + 1e-6);
      }
    }
  });

  const RELIEF = STYLE_IDS.filter((id) => STYLES[id].relief);
  it('sept styles en relief', () => {
    expect(RELIEF).toEqual(['chevrons', 'panneresses', 'taille', 'tomettes', 'schiste', 'mosaique', 'plancher']);
  });

  it.each(RELIEF)('%s en relief : blocs chanfreinés vers le haut, dans la case, plus fins que le détail', (style) => {
    for (const bits of [0, B.E | B.O, B.N | B.E, B.N | B.E | B.S | B.O | B.NE | B.SE | B.SO | B.NO]) {
      const g = geometrieCase({ style, i: 5, j: -3, bits, lod: 'relief' });
      const d = geometrieCase({ style, i: 5, j: -3, bits, lod: 'detail' });
      for (let k = 0; k < g.idx.length; k += 3) expect(ny(g, k)).toBeGreaterThanOrEqual(-1e-9);
      expect(g.idx.length).toBeGreaterThan(d.idx.length);
      expect(g.idx.length / 3).toBeLessThan(650);
      // des sommets en pente : surélévations intermédiaires entre le fond et le dessus des blocs
      const dys = new Set();
      for (let v = 0; v < g.pos.length; v += 3) {
        expect(g.pos[v]).toBeGreaterThanOrEqual(5 - 1e-6);
        expect(g.pos[v]).toBeLessThanOrEqual(6 + 1e-6);
        dys.add(Math.round(g.pos[v + 2] * 1000));
      }
      expect(dys.size).toBeGreaterThan(4);
    }
  });

  it('relief : une pierre à cheval sur deux cases garde la même hauteur des deux côtés du raccord', () => {
    const plein = B.N | B.E | B.S | B.O | B.NE | B.SE | B.SO | B.NO;
    const a = geometrieCase({ style: 'chevrons', i: 0, j: 0, bits: plein, lod: 'relief', taille: 0.5 });
    const b = geometrieCase({ style: 'chevrons', i: 1, j: 0, bits: plein, lod: 'relief', taille: 0.5 });
    // sommets sur la ligne x = 0,5 : mêmes (z, dy) des deux côtés
    const sur = (g) => {
      const s = new Set();
      for (let v = 0; v < g.pos.length; v += 3) if (Math.abs(g.pos[v] - 0.5) < 1e-6) s.add(`${g.pos[v + 1].toFixed(3)}:${g.pos[v + 2].toFixed(3)}`);
      return s;
    };
    const sa = sur(a);
    const sb = sur(b);
    expect(sa.size).toBeGreaterThan(2);
    for (const k of sa) expect(sb.has(k), k).toBe(true);
  });

  it('pierre d’angle au coin intérieur d’un L', () => {
    // angle N-E sans diagonale : deux triangles de plus (la pierre) qu'avec la diagonale
    const sans = geometrieCase({ style: 'paves', i: 0, j: 0, bits: B.N | B.E, lod: 'simple' });
    const avec = geometrieCase({ style: 'paves', i: 0, j: 0, bits: B.N | B.E | B.NE, lod: 'simple' });
    expect(sans.idx.length - avec.idx.length).toBe(6);
  });
});

describe('chemins : tracés', () => {
  it('ligne d’une case de large, sans trou, d’un bout à l’autre', () => {
    const l = casesLigne([0, 0], [5, 0], 1);
    expect(l.map(([i]) => i).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(casesLigne([0, 0], [4, 3], 1).length).toBe(5);
  });

  it('largeur 1 à 4 cases', () => {
    for (let w = 1; w <= 4; w++) {
      expect(casesPinceau(10, 10, w).length).toBe(w * w);
      expect(casesLigne([0, 0], [9, 0], w).length).toBe(10 * w);
    }
  });
});

describe('chemins : données peintes, effacées, annulées', () => {
  const jeu = () => ({ scene: new THREE.Group(), islands: null });

  it('un L puis un T : formes lues dans le calque, fichier relu à l’identique', () => {
    const C = new Chemins(jeu());
    C.peindre('paves', 1, casesLigne([0, 0], [4, 0], 1));
    C.peindre('paves', 1, casesLigne([4, 0], [4, 4], 1));
    const c = C.calques.get('paves@1');
    const a = (i, j) => c.cases.has(cleCase(i, j));
    expect(formeCase(bitsVoisins(a, 4, 0))).toEqual({ forme: 'angle', rot: 2 });
    expect(formeCase(bitsVoisins(a, 0, 0)).forme).toBe('bout');
    C.peindre('opus', 1, [[10, 0], [11, 0], [12, 0], [11, 1]]);
    const o = C.calques.get('opus@1');
    expect(formeCase(bitsVoisins((i, j) => o.cases.has(cleCase(i, j)), 11, 0)).forme).toBe('te');
    const data = C.donnees();
    const D = new Chemins(jeu());
    D.depuisDonnees(JSON.parse(JSON.stringify(data)));
    expect(D.donnees()).toEqual(data);
    expect(D.stats().cases).toBe(13);
  });

  it('peindre un autre style remplace la case ; effacer puis annuler la remet', () => {
    const C = new Chemins(jeu());
    C.peindre('paves', 1, [[0, 0], [1, 0]]);
    const d1 = C.peindre('galets', 1, [[1, 0]]);
    expect(C.couvre(1.5, 0.5)).toBe(true);
    expect(C.calques.get('paves@1').cases.has('1,0')).toBe(false);
    expect(C.calques.get('galets@1').cases.has('1,0')).toBe(true);
    const d2 = C.peindre(null, 1, [[0, 0], [1, 0]]);
    expect(C.stats().cases).toBe(0);
    expect(C.couvre(0.5, 0.5)).toBe(false);
    C.appliquer(d2, true);
    C.appliquer(d1, true);
    expect(C.calques.get('paves@1').cases.has('1,0')).toBe(true);
    expect(C.stats().cases).toBe(2);
  });

  it('gomme : la case effacée rend la forme des voisines (bouts), l’herbe revient, Ctrl+Z la remet', () => {
    const zones = [];
    const islands = { remasquerSol: (x0, z0, x1, z1) => zones.push([x0, z0, x1, z1]), majAplat: () => [] };
    const C = new Chemins({ scene: new THREE.Group(), islands });
    C.peindre('paves', 1, casesLigne([0, 0], [4, 0], 1));
    C.rafraichir(0, 0);
    const c = C.calques.get('paves@1');
    const forme = (i, j) => formeCase(bitsVoisins((a, b) => c.cases.has(cleCase(a, b)), i, j)).forme;
    expect(forme(1, 0)).toBe('droite');
    zones.length = 0;
    const diff = C.peindre(null, 1, [[2, 0]]);
    expect(diff).toEqual([{ calque: 'paves@1', i: 2, j: 0, ajout: false }]);
    expect(forme(1, 0)).toBe('bout');
    expect(forme(3, 0)).toBe('bout');
    expect(C.couvre(2.5, 0.5)).toBe(false);
    // l’herbe et les petits éléments sont reposés sur la case effacée
    expect(zones).toContainEqual([2, 0, 3, 1]);
    // le morceau des voisines est à refaire, puis refait
    expect([...C.morceaux.values()].some((m) => m.sale)).toBe(true);
    C.rafraichir(0, 0);
    expect([...C.morceaux.values()].every((m) => !m.sale)).toBe(true);
    C.appliquer(diff, true);
    expect(forme(1, 0)).toBe('droite');
    expect(C.stats().cases).toBe(5);
  });

  it('gomme de 1 m sur des cases de 0,5 m : efface les quatre dessous, rien autour', () => {
    const C = new Chemins({ scene: new THREE.Group(), islands: null });
    C.peindre('galets', 0.5, Array.from({ length: 36 }, (_, k) => [k % 6, Math.floor(k / 6)]));
    const avant = C.stats().cases;
    const diff = C.peindre(null, 1, [[1, 1]]);
    expect(diff.length).toBe(4);
    expect(C.stats().cases).toBe(avant - 4);
    expect(C.couvre(1.2, 1.2)).toBe(false);
    expect(C.couvre(0.25, 0.25)).toBe(true);
  });

  it('une case de 2 m recouvre et remplace les cases de 1 m dessous', () => {
    const C = new Chemins(jeu());
    C.peindre('paves', 1, [[0, 0], [1, 1], [2, 0]]);
    C.peindre('dalles', 2, [[0, 0]]);
    expect([...C.calques.get('paves@1').cases.keys()]).toEqual(['2,0']);
    expect(C.couvre(1.9, 1.9)).toBe(true);
  });
});

describe('chemins : terrain aplani dessous', async () => {
  const { aplanir, coeurDeCases } = await import('../src/world/chemins/aplat.js');

  it('points cœur : ceux que touche une case (± 0,45 m), en coordonnées de l’île', () => {
    const c = coeurDeCases([[10, 4]], 1, 0.3, 0);
    // case [10, 11] × [4, 5], île centrée en x = 0,3 : x locaux de 9,25 à 11,15 → 10 et 11
    expect([...c.keys()].sort()).toEqual(['10,4', '10,5', '11,4', '11,5']);
  });

  it('une place sur un sol bosselé devient plate, avec une pente douce autour', () => {
    const coeur = coeurDeCases(casesPinceau(0, 0, 4).map(([i, j]) => [i + 8, j + 8]), 1, 0, 0);
    const bosse = (i, j) => Math.sin(i * 1.7) * 0.4 + Math.cos(j * 2.3) * 0.3;
    const d = aplanir(coeur, bosse);
    const h = (i, j) => bosse(i, j) + (d[`${i},${j}`] || 0);
    // au centre de la place : écart de hauteur divisé par plus de 4
    const centre = [[8, 8], [9, 8], [8, 9], [9, 9], [10, 9], [9, 10]];
    const ecart = (f) => Math.max(...centre.map(([i, j]) => f(i, j))) - Math.min(...centre.map(([i, j]) => f(i, j)));
    expect(ecart(h)).toBeLessThan(ecart(bosse) / 4);
    // bord : décalage atténué, rien au-delà de 2 m
    expect(Object.keys(d).every((k) => {
      const [i, j] = k.split(',').map(Number);
      return i >= 4 && i <= 13 && j >= 4 && j <= 13;
    })).toBe(true);
  });

  it('un chemin sur une pente régulière la suit (pas de marche)', () => {
    const coeur = coeurDeCases(casesLigne([0, 0], [20, 0], 2), 1, 0, 0);
    const pente = (i, j) => i * 0.2 + j * 0.05;
    const d = aplanir(coeur, pente);
    // loin des bouts, la moyenne d'un plan est le plan : décalages presque nuls
    for (let i = 5; i <= 15; i++) expect(Math.abs(d[`${i},1`] || 0)).toBeLessThan(1e-3);
  });
});

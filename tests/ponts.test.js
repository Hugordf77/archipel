// Les ponts (src/world/ponts/) : les navires passent sous la grande arche, le joueur marche sur le tablier d'une rive à
// l'autre et peut nager ou voler dessous, les parapets et les piles arrêtent la bonne personne, les bouts touchent la berge.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';
import { PONTS, dansPile, demiOuverture, obstacles, plancher, repere, surPont, vide } from '../src/world/ponts/ponts.js';
import { PontsEnJeu, troncon, tronconsDe } from '../src/world/ponts/PontsEnJeu.js';
import { FLOTTE, GABARIT, LONGUEUR, naviguer, placer } from '../src/world/fleuve/navires.js';
import { CHEMINS } from '../src/world/ponts/chemins.js';
import { SENTIERS, sentierPres } from '../src/world/chemins/sentiers.js';
import { placesCairns } from '../src/world/chemins/Balises.js';
import { addObstacles, addPlanchers, groundAt, obstacleAt, removeObstacles, removePlanchers, setGroundProvider, setGroundRef, setWaterProvider, waterDepth } from '../src/world/navigation.js';
import { COUCHE } from '../src/world/edition/terrain.js';
import { ARCHIPEL } from '../src/world/archipel.js';
import { buildPlan, buildPlanMer } from '../src/world/islands/gen/plan.js';
import { sectionsMer } from '../src/world/islands/gen/mer.js';
import { bicubic } from '../src/world/islands/gen/grid.js';

installCanvasStub();
const GRAND = PONTS[0];
// voilure mesurée sur navire.glb : pomme du grand mât et bouts de la grande vergue, au-dessus de la quille (m)
const MAT = 21.3;
const VERGUE = { y: 18.6, demi: 4.8 };

describe('ponts : passage des navires', () => {
  it('toute la flotte passe sous la grande arche, voiles comprises, et loin des piles', () => {
    const R = repere(GRAND);
    const A = GRAND.arches[0];
    let passages = 0;
    let libre = Infinity;
    for (const n of placer()) {
      if (n.mouille) continue;
      for (let t = 0; t < LONGUEUR / FLOTTE.vitesse; t += 2) {
        naviguer(n, t);
        const [u, v] = R.local(n.x, n.z);
        if (Math.abs(v) > 24 || Math.abs(u) > 60) continue;
        passages++;
        const eau = FLOTTE.houle + 0.5 - FLOTTE.flottaison * n.ech; // vague comprise
        const dessous = (d) => vide(A, u + d)?.[1] ?? -99;
        libre = Math.min(libre, dessous(0) - (MAT * n.ech + eau));
        for (const s of [-1, 1]) libre = Math.min(libre, dessous(s * VERGUE.demi * n.ech) - (VERGUE.y * n.ech + eau));
        // coque de biais comprise
        const [dx, dz] = [Math.sin(n.cap), Math.cos(n.cap)];
        const biais = Math.abs(dx * R.ex + dz * R.ez) * GABARIT.avant;
        expect(Math.abs(u) + GABARIT.demi * n.ech + biais).toBeLessThan(A.r - 1.5);
      }
    }
    expect(passages).toBeGreaterThan(200);
    expect(libre).toBeGreaterThan(1);
  });

  it('le bateau du joueur passe sous les arches et s’arrête aux piles', () => {
    for (const P of PONTS.filter((p) => p.type === 'pierre')) {
      const R = repere(P);
      for (const A of P.arches) if (!A.oeil) expect(dansPile(...R.monde(A.u, 0)), `${P.id} ${A.u}`).toBe(false);
      for (const p of P.piles) {
        expect(dansPile(...R.monde(p.u, 0))).toBe(true);
        expect(dansPile(...R.monde(p.u, P.larg / 2 + 0.5))).toBe(true);
        expect(dansPile(...R.monde(p.u, P.larg / 2 + 6))).toBe(false);
      }
    }
  });
});

describe('ponts : passage à pied', () => {
  const pose = (P, fond, f) => {
    const [pl, ob] = [[plancher(P)], obstacles(P)];
    setGroundProvider(() => fond);
    setWaterProvider(() => P.eau);
    addPlanchers(pl);
    addObstacles(ob);
    try { f(repere(P)); } finally {
      removePlanchers(pl);
      removeObstacles(ob);
      setGroundProvider(null);
      setWaterProvider(null);
      setGroundRef(0);
    }
  };
  it('on marche d’une rive à l’autre sans marche ni obstacle, sur la bonne matière', () => {
    for (const P of PONTS) pose(P, P.eau - 3, (R) => {
      let y = R.y(R.a);
      for (let u = R.a + 0.05; u < R.b - 0.05; u += 0.1) {
        for (const v of [-0.4, 0, 0.4]) {
          const [x, z] = R.monde(u, v);
          setGroundRef(y);
          const g = groundAt(x, z, y);
          expect(g.deck, `${P.id} ${u}`).toBe(true);
          expect(g.surface).toBe(P.type === 'pierre' ? 'stone' : 'wood');
          expect(Math.abs(g.y - y)).toBeLessThan(0.08);
          expect(obstacleAt(x, z, 0.32, null, y)).toBeNull();
        }
        y = R.y(u);
        expect(Math.abs(R.pente(u))).toBeLessThan(0.27);
      }
      expect(Math.max(...Array.from({ length: 200 }, (_, i) => R.y(R.a + (R.long * i) / 200)))).toBeCloseTo(P.haut, 1);
    });
  });
  it('les parapets retiennent qui marche dessus, pas qui passe dessous ou saute par-dessus', () => {
    for (const P of PONTS) pose(P, P.eau - 3, (R) => {
      const u = P.arches ? P.arches[0].u + 1 : 1;
      const [x, z] = R.monde(u, P.larg / 2 - 0.1);
      setGroundRef(R.y(u));
      expect(obstacleAt(x, z, 0.32, null, R.y(u))).not.toBeNull();
      expect(obstacleAt(x, z, 0.32, null, R.y(u) + 1.2)).toBeNull();
      setGroundRef(P.eau - 0.6);
      expect(obstacleAt(x, z, 0.32, null, P.eau - 0.6)).toBeNull();
    });
  });
  it('sous le tablier, on nage : le pont ne soulève personne', () => {
    for (const P of PONTS) pose(P, P.eau - 3, (R) => {
      const [x, z] = R.monde(P.arches ? P.arches[0].u : 0, 0);
      setGroundRef(P.eau - 0.6);
      expect(groundAt(x, z, P.eau - 0.6).deck).toBe(false);
      expect(groundAt(x, z).deck).toBe(false);
      expect(waterDepth(x, z)).toBeCloseTo(3, 5);
      for (const p of P.piles) {
        const [a, b] = R.monde(p.u, P.type === 'bois' ? P.larg / 2 : 0);
        expect(obstacleAt(a, b, 0.32, null, P.eau - 0.6), `${P.id} pile ${p.u}`).not.toBeNull();
      }
    });
  });
  it('les bouts et le fond suivent le relief du jour', () => {
    const pts = PONTS.flatMap((P) => [P.A, P.B]);
    const pres = (d, r) => pts.some(([x, z]) => Math.abs(x - d.x) < r && Math.abs(z - d.z) < r);
    const plans = [];
    for (const d of ARCHIPEL.islands) if (pres(d, d.r * 1.3)) plans.push([buildPlan(d, COUCHE), d.x, d.z]);
    for (const d of sectionsMer(COUCHE)) if (pres(d, 256)) plans.push([buildPlanMer(d, COUCHE), d.x, d.z]);
    const sol = (x, z) => Math.max(...plans.map(([p, cx, cz]) => (Math.abs(x - cx) < p.ext - 8 && Math.abs(z - cz) < p.ext - 8 ? bicubic(p.H, p.n, (x - cx + p.ext) / p.s, (z - cz + p.ext) / p.s) : -99)));
    for (const P of PONTS) {
      const R = repere(P);
      for (const [u, y] of [[R.a, P.A[2]], [R.b, P.B[2]]]) {
        const s = sol(...R.monde(u, 0));
        expect(Math.abs(s - y), `${P.id} bout ${u.toFixed(1)} : sol ${s.toFixed(2)}, tablier ${y}`).toBeLessThan(0.4);
      }
      // les maçonneries descendent sous le sol : 1 m d'écart au plus avec le relevé
      for (const p of P.piles) expect(sol(...R.monde(p.u, 0)) - R.fond(p.u), `${P.id} pile ${p.u}`).toBeGreaterThan(-0.45);
    }
  }, 60000);
});

describe('ponts : dessin', () => {
  it('géométries justes, matières posées, et de moins en moins lourdes au loin', () => {
    for (const P of PONTS) {
      const poids = [0, 1, 2].map((niv) => tronconsDe(P).reduce((s, [a, b]) => {
        const g = troncon(P, a, b, niv);
        if (!g) return s;
        for (const v of g.attributes.position.array) if (!Number.isFinite(v)) throw new Error(`${P.id} : position`);
        for (const v of g.attributes.normal.array) if (!Number.isFinite(v)) throw new Error(`${P.id} : normale`);
        expect(g.attributes.aMat).toBeDefined();
        expect(g.attributes.position.count / 3).toBeLessThan(P.royal ? 70000 : 40000);
        return s + g.attributes.position.count / 3;
      }, 0));
      expect(poids[1]).toBeLessThan(poids[0]);
      expect(poids[2]).toBeLessThan(P.royal ? 16000 : 10000);
    }
    // la grande arche est ouverte : aucun sommet dans le passage des navires
    const A = GRAND.arches[0];
    for (const niv of [0, 1, 2]) for (const [a, b] of tronconsDe(GRAND)) {
      const p = troncon(GRAND, a, b, niv)?.attributes.position;
      for (let i = 0; p && i < p.count; i++) {
        const d = p.getY(i) > A.yc ? Math.hypot(p.getX(i) - A.u, p.getY(i) - A.yc) : Math.abs(p.getX(i) - A.u);
        if (d < demiOuverture(A) - 0.35) throw new Error(`sommet dans l'arche : ${p.getX(i)}, ${p.getY(i)}`);
      }
    }
  }, 30000);
  it('en jeu : chaque tronçon prend son niveau, un peu à chaque image, et rend le relief quand on s’éloigne', () => {
    const root = new THREE.Group();
    const J = new PontsEnJeu({ root, material: new THREE.MeshBasicMaterial() });
    const [x, z] = repere(GRAND).monde(0, 0);
    const T = J.ponts[0].troncons;
    // le pont entier paraît d'abord, au niveau du lointain : jamais de morceau qui flotte pendant le détail
    for (let i = 0; i < 4000 && !T.some((t) => t.meshes[0] || t.meshes[1]); i++) J.update(x, z);
    expect(T.every((t) => t.meshes[2])).toBe(true);
    for (let i = 0; i < 4000; i++) J.update(x, z);
    expect(T.every((t) => t.vu >= 0 && t.meshes[t.vu].visible && t.meshes.filter((m) => m?.visible).length === 1)).toBe(true);
    expect(T.some((t) => t.vu === 0)).toBe(true);
    expect(T.some((t) => t.vu === 1)).toBe(true);
    for (let i = 0; i < 500; i++) J.update(x, z - 1500);
    expect(T.every((t) => t.vu === 2 && !t.meshes[0])).toBe(true);
    J.update(x, z - 9000);
    expect(J.ponts[0].groupe.visible).toBe(false);
  }, 30000);
});

describe('ponts : chemins du Grand Pont', () => {
  it('chaque chemin part d’un bout du pont et finit sur un sentier, sans pente raide ni cairn sur le tablier', () => {
    const bouts = [GRAND.A, GRAND.B];
    CHEMINS.forEach((c, i) => {
      const P = [];
      for (let k = 0; k < c.pts.length; k += 3) P.push(c.pts.slice(k, k + 3));
      expect(Math.hypot(P[0][0] - bouts[i][0], P[0][1] - bouts[i][1])).toBeLessThan(0.5);
      const [x, z] = P.at(-1);
      const autres = SENTIERS.filter((s) => !s.relie);
      const d = Math.min(...autres.flatMap((s) => s.pts.flatMap((v, k) => (k % 3 ? [] : [Math.hypot(v - x, s.pts[k + 1] - z)]))));
      expect(d).toBeLessThan(2.5);
      for (let k = 1; k < P.length; k++) expect(Math.abs(P[k][2] - P[k - 1][2]) / Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])).toBeLessThan(0.34);
      for (const q of placesCairns(c)) expect(surPont(q.x, q.z)).toBe(false);
      expect(sentierPres(P[3][0], P[3][1]).s.id).toBe(c.id);
    });
  });
});

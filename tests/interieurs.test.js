// Bâtiments visitables (kit/interieur.js, kit/salle.js) : le vrai Player, la vraie navigation, une maison
// posée de biais (obstacles, planchers, porte) comme le fait gameplay/poses.js. Porte fermée : on bute ;
// ouverte : on entre, on fait le tour de la salle sans traverser les murs ni rester coincé, on ressort.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { setObstacles, addObstacles, removeObstacles, setGroundProvider, addPlanchers, removePlanchers, groundAt, obstacleAt } from '../src/world/navigation.js';
import { obstaclesBattant } from '../src/models/kit/salle.js';
import { partModel } from '../src/models/lieux.js';
// repère d'une pose et obstacles tournés (comme gameplay/poses.js, hors dépôt)
const Poses = {
  repere(p) {
    const [cs, sn] = [Math.cos(p.rot || 0), Math.sin(p.rot || 0)];
    return { abs: (x, z) => [p.x + x * cs + z * sn, p.z - x * sn + z * cs], loc: (x, z) => [(x - p.x) * cs - (z - p.z) * sn, (x - p.x) * sn + (z - p.z) * cs] };
  },
};
const obstaclesDePose = (locaux, p) => locaux.map(([x, z, r]) => {
  const [ax, az] = Poses.repere(p).abs(x, z);
  return { x: ax, z: az, r };
});
import { Player } from '../src/entities/Player.js';

const stubCharacter = () => ({
  root: { position: new THREE.Vector3(), rotation: { y: 0 } },
  pose: 'idle',
  busy: false,
  setPose(p) {
    this.pose = p;
  },
  update() {},
  bounce() {},
});
const BASE = 5;
const ROT = 0.7;
let derniers = [];

// maison posée en (300, 300), tournée de ROT : obstacles, planchers et porte fermée en absolu
function poser(t) {
  setObstacles([]);
  setGroundProvider(() => BASE);
  const pose = { id: 't', x: 300, y: BASE, z: 300, rot: ROT };
  const md = partModel({ t, x: 0, y: 0, z: 0, rot: 0, v: 0 });
  const R = Poses.repere(pose);
  addObstacles(obstaclesDePose(md.obstacles, pose));
  const planchers = md.decks.map((d) => {
    const [x0, z0] = R.abs(d.x0, d.z0);
    const [x1, z1] = R.abs(d.x1, d.z1);
    return { x0, z0, x1, z1, w: d.w, y0: BASE + d.y0, y1: BASE + d.y1 };
  });
  removePlanchers(derniers);
  addPlanchers((derniers = planchers));
  const porte = md.portes[0];
  const ferme = obstaclesDePose(porte.ferme, pose);
  addObstacles(ferme);
  const ouvrir = () => {
    removeObstacles(ferme);
    addObstacles(obstaclesDePose(obstaclesBattant(md.salle, porte.angle), pose));
  };
  const p = new Player(stubCharacter());
  const loc = () => R.loc(p.pos.x, p.pos.z);
  const step = (it, seconds, each = null) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      p.update(1 / 60, it);
      p.events.length = 0;
      each?.();
    }
  };
  // aller à un point local (clic pour aller), en vérifiant une condition à chaque pas
  const aller = (lx, lz, seconds = 6, each = null) => {
    p.goTo(...R.abs(lx, lz), null, 0.15);
    step(null, seconds, each);
    return loc();
  };
  return { md, S: md.salle, R, p, loc, step, aller, ouvrir, planchers };
}

// les maisons visitables présentes au registre des lieux (le manoir BAT-025 peut manquer d'une copie à l'autre)
const MAISONS = [['maison_colombages', 'BAT-022'], ['maison_balcon', 'BAT-023'], ['manoir_beffroi', 'BAT-025']].filter(([t]) => partModel({ t, x: 0, y: 0, z: 0, rot: 0, v: 0 }));
it('au moins les deux maisons du dépôt sont visitables', () => {
  expect(MAISONS.length).toBeGreaterThanOrEqual(2);
});
for (const [t, id] of MAISONS) {
  describe(`${id} (${t}) : entrer, circuler, ressortir`, () => {
    it('porte fermée : on bute devant ; ouverte : on entre, au niveau du plancher', () => {
      const { S, R, p, aller, ouvrir } = poser(t);
      const de = S.ext[S.porte.cote];
      p.place(...R.abs(S.porte.u, de + 2.2), 0);
      const [, lz] = aller(S.porte.u, 0);
      expect(lz).toBeGreaterThan(de); // resté dehors
      ouvrir();
      const [xc, zc] = [(S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2];
      const [lx2, lz2] = aller(xc, zc);
      expect(Math.hypot(lx2 - xc, lz2 - zc)).toBeLessThan(0.3);
      expect(p.pos.y).toBeCloseTo(BASE + S.y0, 2);
      expect(groundAt(p.pos.x, p.pos.z).surface).toBe('wood');
    });

    it('fait le tour de la salle sans traverser les murs ni rester coincé, puis ressort', () => {
      const { S, R, p, loc, step, aller, ouvrir } = poser(t);
      ouvrir();
      const de = S.ext[S.porte.cote];
      const [xc, zc] = [(S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2];
      p.place(...R.abs(S.porte.u, de + 2.2), 0);
      aller(S.porte.u, S.z1 - 0.6);
      aller(xc, zc);
      const dedans = () => {
        const [lx, lz] = loc();
        expect(lx).toBeGreaterThan(S.x0 + 0.1);
        expect(lx).toBeLessThan(S.x1 - 0.1);
        expect(lz).toBeGreaterThan(S.z0 + 0.1);
        expect(lz).toBeLessThan(S.z1 + 0.05);
      };
      // les quatre coins (à 0,75 m des murs), en repassant par le milieu (le vantail ouvert coupe le devant
      // de la salle) : atteints à moins de 0,35 m
      const coins = [[S.x0 + 0.75, S.z0 + 0.75], [S.x1 - 0.75, S.z0 + 0.75], [S.x1 - 0.75, S.z1 - 0.75], [S.x0 + 0.75, S.z1 - 0.75]];
      let atteints = 0;
      for (const [cx, cz] of coins) {
        // un coin rempli par un obstacle (tourelle d'angle du manoir) est sauté
        if (obstacleAt(...R.abs(cx, cz), p.radius)) continue;
        atteints++;
        aller(xc, zc - 0.5, 4, dedans);
        const [lx, lz] = aller(cx, cz, 5, dedans);
        expect(Math.hypot(lx - cx, lz - cz), `coin ${cx}, ${cz}`).toBeLessThan(0.35);
        expect(p.pos.y).toBeCloseTo(BASE + S.y0, 2);
      }
      // au moins les deux coins du fond (au manoir, la tourelle et le vantail ouvert remplissent ceux de devant)
      expect(atteints).toBeGreaterThanOrEqual(2);
      // pousser contre chaque mur depuis le milieu : on reste dedans
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, -1], [0.8, 1], [-0.8, 1]]) {
        aller(xc, zc, 4);
        const [c, s] = [Math.cos(ROT), Math.sin(ROT)];
        const move = new THREE.Vector3(dx * c + dz * s, 0, -dx * s + dz * c).normalize();
        step({ move }, 2.5, dedans);
      }
      // ressortir par la porte, redescendre le perron
      aller(xc, zc, 4);
      const [lx, lz] = aller(S.porte.u, de + 2.2, 8);
      expect(Math.hypot(lx - S.porte.u, lz - (de + 2.2))).toBeLessThan(0.35);
      expect(p.pos.y).toBeCloseTo(BASE, 2);
    });

    it('les planchers se retirent avec la maison', () => {
      const { R, planchers, S } = poser(t);
      const [x, z] = R.abs((S.x0 + S.x1) / 2, (S.z0 + S.z1) / 2);
      expect(groundAt(x, z).y).toBeCloseTo(BASE + S.y0, 5);
      removePlanchers(planchers);
      expect(groundAt(x, z).y).toBe(BASE);
    });
  });
}

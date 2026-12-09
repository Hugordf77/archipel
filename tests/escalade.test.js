// Escalader les bâtiments (BAT-022 en détail, puis chaque pan de mur de BAT-022 à BAT-025) : sol et obstacles selon la hauteur (navigation.js),
// cotes de physique.js contre le vrai maillage, puis le vrai Player sur la maison posée et tournée.
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { setObstacles, addObstacles, setGroundProvider, addPlanchers, removePlanchers, addMurs, removeMurs, mursProches, groundAt, obstacleAt, pushOut } from '../src/world/navigation.js';
import { obstaclesDePose, escaladeDePose } from '../src/gameplay/poses.js';
import physiqueBalcon from '../src/models/batiments/maison-balcon/physique.js';
import physiqueTourelles from '../src/models/batiments/manoir-tourelles/physique.js';
import physiqueBeffroi from '../src/models/batiments/manoir-beffroi/physique.js';
import physique, { ESCALADE } from '../src/models/batiments/maison-colombages/physique.js';
import { partModel } from '../src/models/lieux.js';
import { Player } from '../src/entities/Player.js';
import { installCanvasStub } from './helpers/canvas.js';

const BASE = 5;
let posee = null;
function nettoyer() {
  if (posee) {
    removePlanchers([...posee.decks, ...posee.esc.toits]);
    removeMurs(posee.esc.murs);
  }
  posee = null;
  setObstacles([]);
}
afterEach(nettoyer);

// maison posée comme Poses.ajouterVue (porte ouverte : rien dans l'embrasure), sur un sol plat à BASE
function poser(rot = 0, ph = physique) {
  const p = { x: 300, y: BASE, z: 300, rot };
  nettoyer();
  setGroundProvider(() => BASE);
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const abs = (x, z) => [p.x + x * cs + z * sn, p.z - x * sn + z * cs];
  const loc = (x, z) => [(x - p.x) * cs - (z - p.z) * sn, (x - p.x) * sn + (z - p.z) * cs];
  const esc = escaladeDePose(ph.escalade, p);
  const decks = (ph.decks?.() || []).map((d) => {
    const [x0, z0] = abs(d.x0, d.z0);
    const [x1, z1] = abs(d.x1, d.z1);
    return { x0, z0, x1, z1, w: d.w, y0: p.y + d.y0, y1: p.y + d.y1 };
  });
  addPlanchers([...decks, ...esc.toits]);
  addMurs(esc.murs);
  addObstacles(obstaclesDePose([...ph.obstacles(), ...(ph.escalade.obstacles || [])], p, { mur: esc.mur }));
  posee = { esc, decks };
  return { p, abs, loc, esc };
}

const stub = () => ({ root: { position: new THREE.Vector3(), rotation: { y: 0 } }, pose: 'idle', busy: false, setPose(q) { this.pose = q; }, update() {}, bounce() {} });

// joueur placé en (lx, lz) du repère de la maison, tourné vers (dx, dz)
function joueur(M, lx, lz, dx, dz, perso = stub()) {
  const P = new Player(perso);
  const dir = (x, z) => {
    const [ax, az] = M.abs(x, z);
    return new THREE.Vector3(ax - M.p.x, 0, az - M.p.z);
  };
  const d = dir(dx, dz);
  P.place(...M.abs(lx, lz), Math.atan2(d.x, d.z));
  const J = {
    P, dir, events: [], trace: [],
    get l() { return M.loc(P.pos.x, P.pos.z); },
    get y() { return P.motor.y - BASE; },
    get etat() { return P.motor.state; },
    pas(it, s, stop = null) {
      for (let i = 0; i < Math.round(s * 60); i++) {
        P.update(1 / 60, { move: new THREE.Vector3(), jumpHeld: true, ...it, jump: it.jump && i === 0, roll: it.roll && i === 0 });
        J.events.push(...P.events);
        P.events.length = 0;
        const [x, z] = J.l;
        J.trace.push({ x, z, y: J.y, etat: J.etat });
        if (stop?.()) return true;
      }
      return false;
    },
  };
  return J;
}
const HAUT = { stick: { x: 0, y: 1 } };
const BAS = { stick: { x: 0, y: -0.7 } };
// depuis l'arrière de la maison : s'accrocher puis tenir le stick vers le haut jusqu'au toit
function monter(M, lx = 1) {
  const J = joueur(M, lx, -3.6, 0, 1);
  J.pas({ move: J.dir(0, 1) }, 0.8);
  J.pas({ move: J.dir(0, 1), jump: true }, 1 / 60);
  return J;
}

describe('sol et obstacles selon la hauteur', () => {
  it('sans hauteur des pieds, le toit n’existe pas ; avec, la plus haute surface atteignable', () => {
    const M = poser(0.7);
    const [x, z] = M.abs(1, -1);
    expect(groundAt(x, z).y).toBeCloseTo(BASE + 0.55, 2);
    expect(groundAt(x, z, BASE + 0.55).y).toBeCloseTo(BASE + 0.55, 2);
    expect(groundAt(x, z, BASE + 4.4)).toMatchObject({ toit: true });
    expect(groundAt(x, z, BASE + 4.4).y).toBeGreaterThan(BASE + 4.2);
  });

  it('un obstacle avec haut est ignoré au-dessus ; sans haut, ou sans pieds, rien ne change', () => {
    setObstacles([{ x: 0, z: 0, r: 0.5, haut: 2 }, { x: 5, z: 0, r: 0.5 }]);
    expect(obstacleAt(0.1, 0, 0.3)).not.toBeNull();
    expect(obstacleAt(0.1, 0, 0.3, null, 1.9)).not.toBeNull();
    expect(obstacleAt(0.1, 0, 0.3, null, 2.1)).toBeNull();
    expect(obstacleAt(5.1, 0, 0.3, null, 50)).not.toBeNull();
    const q = { x: 0.1, z: 0 };
    pushOut(q, 0.3, null, 3);
    expect(q.x).toBe(0.1);
    pushOut(q, 0.3);
    expect(q.x).toBeCloseTo(0.8, 5);
  });
});

// maillage fin du modèle, dans son repère
function maillage(t) {
  const md = partModel({ t, x: 0, y: 0, z: 0, rot: 0, v: 0 });
  const geo = md.solid.build ? md.solid.build() : md.solid;
  const mesh = new THREE.Mesh(geo.isBufferGeometry ? geo : geo.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const tir = (x, y, z, dy, far = 40) => {
    ray.set(new THREE.Vector3(x, y, z), new THREE.Vector3(0, dy, 0));
    ray.far = far;
    return ray.intersectObject(mesh)[0]?.point.y ?? null;
  };
  return { dessus: (x, z) => tir(x, 20, z, -1) ?? 0, tir };
}
// points des toits à comparer au maillage : chaque pan principal, pignons, lucarnes, appentis, planchers
const BATIMENTS = [
  ['BAT-022', 'maison_colombages', physique, [[1, -0.9], [-2.5, -2], [2.6, 1.5], [-2.7, 0.8], [0.6, 1.6], [-1.2, 2], [-3.9, -1.2], [3.7, -1.6], [0.5, 3.05]]],
  ['BAT-023', 'maison_balcon', physiqueBalcon, [[1, -0.9], [-2.6, -2], [3.1, -1.4], [-2.7, 1], [2.4, 1.7], [0.7, 1.4], [-2, 3.2], [0.8, 3.6], [-3.8, -1.2]]],
  ['BAT-024', 'manoir_tourelles', physiqueTourelles, [[-1.3, -2], [0.6, 1], [0.6, 3.8], [3, -2.5], [4.6, -0.8], [4.4, 1], [-3.2, -1.5], [-4.6, 2], [2.8, 1.8], [-5, 0.3], [5.5, -1.4]]],
  ['BAT-025', 'manoir_beffroi', physiqueBeffroi, [[4.6, -2], [1, -1.5], [-5.2, 1.2], [4.8, 1], [-3.6, 2.6], [3.4, 2.5], [-2, -2.8], [-1, -2.4]]],
];
describe.each(BATIMENTS)('%s : cotes contre le maillage, et chaque pan de mur', (id, t, ph, points) => {
  const { dessus, tir } = maillage(t);

  it('les toits marchables suivent les tuiles à moins de 15 cm', () => {
    poser(0, ph);
    const ecarts = points.map(([x, z]) => [x, z, groundAt(300 + x, 300 + z, BASE + 20).y - BASE, dessus(x, z)]);
    expect(ecarts.filter((e) => !(Math.abs(e[2] - e[3]) < 0.15)).map((e) => e.map((v) => +v.toFixed(2)))).toEqual([]);
  });

  ph.escalade.murs.forEach((m, i) => {
    it(`pan ${i} (${m.a} → ${m.b}) : du sol au toit sans traverser le maillage`, () => {
      for (const k of [0.02, 0.5, 0.98]) {
        const M = poser(0.8, ph);
        const x = m.a[0] + (m.b[0] - m.a[0]) * k;
        const z = m.a[1] + (m.b[1] - m.a[1]) * k;
        const recul = m.portee ? 1.12 : 0.62;
        const J = joueur(M, x + m.n[0] * recul, z + m.n[1] * recul, -m.n[0], -m.n[1]);
        J.pas({ jump: true }, 0.5, () => J.etat === 'WALL_CLIMB');
        expect(J.etat, `accroche ${k}`).toBe('WALL_CLIMB');
        J.pas(HAUT, 14, () => J.etat === 'IDLE');
        expect(J.P.loco.toit, `sur le toit ${k} : ${J.etat} ${J.y}`).toBe(true);
        const [lx, lz] = J.l;
        expect(Math.abs(J.y - dessus(lx, lz)), `pieds ${k} : ${J.y} / ${dessus(lx, lz)}`).toBeLessThan(0.16);
        // l'axe du corps (des genoux au sommet du crâne) ne traverse jamais le modèle
        const coupe = J.trace.filter((q, n) => n % 8 === 0 && tir(q.x, q.y + 0.35, q.z, 1, 0.95) !== null);
        expect(coupe.slice(0, 3).map((q) => `${q.etat} ${q.x.toFixed(2)} ${q.y.toFixed(2)} ${q.z.toFixed(2)}`), `corps ${k}`).toEqual([]);
        // immobile, on y reste ; rien ne repousse
        J.pas({}, 0.5);
        expect(Math.hypot(J.l[0] - lx, J.l[1] - lz)).toBeLessThan(0.02);
      }
    });
  });
});

describe('escalader la maison', () => {
  for (const rot of [0, Math.PI / 2, 2.1]) {
    it(`accroche, montée, bord, hissage, marche jusqu’au faîtage (maison tournée de ${rot.toFixed(2)})`, () => {
      const M = poser(rot);
      const J = monter(M);
      expect(J.etat).toBe('WALL_CLIMB');
      expect(J.P.climbing).toBe(true);
      expect(J.pas(HAUT, 2, () => J.etat === 'LEDGE')).toBe(true);
      expect(J.pas(HAUT, 2, () => J.etat === 'MANTLE')).toBe(true);
      expect(J.pas(HAUT, 2, () => J.etat === 'IDLE')).toBe(true);
      expect(J.P.motor.grounded).toBe(true);
      expect(J.y).toBeGreaterThan(2.8);
      // ni pieds dans le toit, ni saut de position
      let av = null;
      for (const q of J.trace) {
        if (av) expect(Math.hypot(q.x - av.x, q.y - av.y, q.z - av.z)).toBeLessThan(0.14);
        if (q.etat === 'MANTLE' && q.z > -2.72) expect(q.y).toBeGreaterThan(5.3 - Math.abs(q.z));
        av = q;
      }
      J.pas({ move: J.dir(0, 1) }, 4, () => J.l[1] > -0.1);
      expect(J.l[1]).toBeGreaterThan(-0.15);
      expect(J.y).toBeGreaterThan(5.1);
      expect(J.trace.some((q) => q.etat === 'SLIDE')).toBe(false);
      // immobile sur la pente : on y reste
      J.pas({}, 1);
      const [x, z] = J.l;
      J.pas({}, 1);
      expect(Math.hypot(J.l[0] - x, J.l[1] - z)).toBeLessThan(0.01);
      expect(J.P.motor.grounded).toBe(true);
    });
  }

  it('pignon ouest : grimpe haute, stick droit vers la droite de l’écran, hissage par la rive', () => {
    const M = poser(1);
    const J = joueur(M, -4, 0.7, 1, 0);
    J.pas({ move: J.dir(1, 0) }, 0.5);
    J.pas({ move: J.dir(1, 0), jump: true }, 1 / 60);
    expect(J.etat).toBe('WALL_CLIMB');
    J.pas({}, 0.6);
    const z0 = J.l[1];
    J.pas({ stick: { x: 1, y: 0 } }, 0.5);
    expect(J.l[1]).toBeGreaterThan(z0 + 0.3); // face à l'est, la droite est au sud (+z)
    J.pas({ stick: { x: -1, y: 0 } }, 1);
    J.pas(HAUT, 6, () => J.etat === 'IDLE');
    expect(J.etat).toBe('IDLE');
    expect(J.y).toBeGreaterThan(4);
    expect(J.P.loco.toit).toBe(true);
  });

  it('suspendu : déplacement latéral, retour au mur, puis pieds au sol', () => {
    const M = poser(0);
    const J = monter(M, 0);
    J.pas(HAUT, 2, () => J.etat === 'LEDGE');
    J.pas({}, 0.8);
    const [x0] = J.l;
    J.pas({ stick: { x: 1, y: 0 } }, 1);
    expect(J.etat).toBe('LEDGE');
    expect(Math.abs(J.l[0] - x0)).toBeGreaterThan(0.5);
    J.pas(BAS, 3, () => J.P.motor.grounded);
    J.pas({}, 1);
    expect(J.y).toBeCloseTo(0, 2);
    expect(J.l[1]).toBeLessThan(-2.7); // dehors, hors des obstacles du mur
  });

  it('saut et roulade depuis le mur ; pas de nouvelle accroche après un lâcher', () => {
    const M = poser(0);
    const J = monter(M);
    J.pas({}, 0.4);
    J.pas({ jump: true }, 1 / 60);
    expect(J.etat).toBe('JUMP');
    J.pas({}, 1.5);
    expect(J.l[1]).toBeLessThan(-4);
    const K = monter(M);
    K.pas({}, 0.4);
    K.pas({ roll: true }, 1.5);
    expect(K.P.climbing).toBe(false);
    expect(K.y).toBeCloseTo(0, 2);
  });

  it('tomber du bord : chute réelle, réception au sol ; roulade face au vide : on se suspend', () => {
    const M = poser(0);
    const J = monter(M);
    J.pas(HAUT, 5, () => J.etat === 'IDLE');
    J.events.length = 0;
    J.pas({ move: J.dir(0, -1) }, 2);
    const land = J.events.filter((e) => e.type === 'land');
    expect(land).toHaveLength(1);
    expect(land[0].impact).toBeGreaterThan(8);
    expect(J.y).toBeCloseTo(0, 2);
    const K = monter(M);
    K.pas(HAUT, 5, () => K.etat === 'IDLE');
    K.pas({ move: K.dir(0, -0.3) }, 1, () => Math.cos(K.P.motor.heading) < -0.9);
    K.pas({ roll: true }, 1 / 60);
    expect(K.etat).toBe('MANTLE');
    K.pas({}, 1.5);
    expect(K.etat).toBe('LEDGE');
  });

  it('sauter du faîtage vers l’avant : posé sur un toit ou au sol, jamais dans la maison', () => {
    const M = poser(0);
    const J = monter(M, 2.5);
    J.pas(HAUT, 5, () => J.etat === 'IDLE');
    J.pas({ move: J.dir(0, 1) }, 4, () => J.l[1] > -0.2);
    J.pas({ move: J.dir(0, 1), jump: true }, 3);
    J.pas({}, 1);
    expect(J.P.motor.grounded).toBe(true);
    expect(J.l[1]).toBeGreaterThan(2.7);
    expect(J.y).toBeCloseTo(0, 2);
  });

  it('entrer dans la maison laisse le joueur au rez-de-chaussée, même en sautant', () => {
    const M = poser(0.4);
    const J = joueur(M, 0, 4.5, 0, -1);
    J.pas({ move: J.dir(0, -1) }, 3, () => J.l[1] < 0.3);
    expect(J.l[1]).toBeLessThan(0.4);
    for (const d of [[1, 0], [0, -1], [-1, 0], [0, 1]]) {
      J.pas({ move: J.dir(...d), jump: true }, 1);
      J.pas({}, 0.5);
      expect(J.P.climbing).toBe(false);
      expect(J.y).toBeCloseTo(0.55, 2);
    }
    expect(Math.max(...J.trace.map((q) => q.y))).toBeLessThan(2);
  });

  it('jamais de sauvegarde sur un mur ni sur un toit ; maison retirée : chute', () => {
    const M = poser(0);
    const J = monter(M);
    const bas = { ...J.P.solBas };
    const auPied = () => {
      const q = J.P.savePosition({ x: 0, z: 0 });
      return Math.hypot(q.x - bas.x, q.z - bas.z);
    };
    expect(auPied()).toBeLessThan(0.1);
    J.pas(HAUT, 5, () => J.etat === 'IDLE');
    J.pas({ move: J.dir(0, 1) }, 0.6);
    expect(auPied()).toBeLessThan(0.1);
    const K = monter(M);
    K.pas({}, 0.3);
    removeMurs(posee.esc.murs);
    expect(mursProches(K.P.pos.x, K.P.pos.z, 2)).toHaveLength(0);
    K.pas({}, 1);
    expect(K.P.climbing).toBe(false);
    expect(K.y).toBeCloseTo(0, 2);
  });

  it('pose : les mains tiennent le mur, puis le bord du toit (vrai personnage)', async () => {
    installCanvasStub();
    const { Character } = await import('../src/entities/character/Character.js');
    const M = poser(0, physiqueBeffroi);
    const c = new Character();
    const J = joueur(M, 3.5, -3.62, 0, 1, c);
    J.pas({ jump: true }, 0.8);
    const pire = { WALL_CLIMB: 0, LEDGE: 0 };
    J.pas(HAUT, 6, () => {
      if (J.etat === 'WALL_CLIMB') pire.WALL_CLIMB = Math.max(pire.WALL_CLIMB, c.climbGap);
      return J.etat === 'LEDGE';
    });
    J.pas({}, 0.8);
    J.pas({ stick: { x: 1, y: 0 } }, 1, () => {
      pire.LEDGE = Math.max(pire.LEDGE, c.climbGap);
      return false;
    });
    expect(J.etat).toBe('LEDGE');
    expect(pire.WALL_CLIMB).toBeLessThan(0.03);
    expect(pire.LEDGE).toBeLessThan(0.03);
  });
});

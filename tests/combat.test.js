// Épée, garde et esquives : durées, distances, enchaînement, appuis gardés, murs, rebords, invincibilité, même
// résultat à 30, 60 et 120 images par seconde (moteur pur, puis vrai Player et vrai Character) ; lame hors du corps,
// pieds sans glisse, arc de la lame et cibles touchées.
import { CHOC_EPEE, chocEpee } from '../src/entities/combat/choc.js';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createMotor, stepMotor, freezeMotor, setProfile } from '../src/entities/locomotion/motor.js';
import { BASE_TUNING as T } from '../src/entities/locomotion/tuning.js';
import { COTE, DOS, SAUTS, inertieA, tourA } from '../src/entities/locomotion/figures.js';
import { arcLame, ciblesTouchees } from '../src/entities/locomotion/arcLame.js';
import { LAME } from '../src/entities/character/epeeEnMain.js';
import { B } from '../src/models/personnage/index.js';
import { banc, jourLame, avantPied, X0, Z0, SOL } from './helpers/combat.js';

const FPS = [30, 60, 120];
const plat = { surface: 'grass', slopeX: 0, slopeZ: 0, ground: () => 0, sweep: (m, dx, dz, r, o) => Object.assign(o, { hit: false, frac: 1, trip: false, x: m.x + dx, z: m.z + dz }) };
const REPOS = { dirX: 0, dirZ: 0, mag: 0, sprint: false, walk: false, jump: false, jumpHeld: false, roll: false, attack: false, guard: false };

// moteur seul, cap 0 (avant = +z, sa gauche = +x) ; appuis : [instant, entrée d'une image]
function moteur(duree, { fps = 60, tenu = {}, appuis = [], env = plat, profil = null } = {}) {
  const m = createMotor();
  if (profil) setProfile(m, profil);
  const journal = [];
  const etats = [];
  const file = [...appuis];
  let haut = 0;
  for (let i = 0; i < Math.round(duree * fps); i++) {
    const t = i / fps;
    const I = { ...REPOS, ...tenu };
    while (file.length && t >= file[0][0] - 1e-9) Object.assign(I, file.shift()[1]);
    stepMotor(m, I, env, 1 / fps);
    for (const e of m.events) journal.push({ ...e, t: t + 1 / fps });
    m.events.length = 0;
    etats.push({ t: t + 1 / fps, s: m.state, inv: m.invincible, hop: m.hop, x: m.x, y: m.y, z: m.z, coup: m.coup });
    haut = Math.max(haut, m.y + m.hop);
  }
  return { m, journal, etats, haut, types: journal.map((e) => e.type + (e.coup || '')) };
}
const ATT = { attack: true };
// durée passée dans un état (à une image près)
const temps = (r, s) => r.etats.filter((e) => e.s === s).length * (r.etats[1].t - r.etats[0].t);

describe('coups au sol', () => {
  it('chaque coup a ses durées et son pas, atteints à 30, 60 et 120 images par seconde', () => {
    expect(T.coups.map((c) => [c.elan, c.frappe, c.retour, c.pas]).slice(0, 2)).toEqual([[0.09, 0.085, 0.22, 0.5], [0.08, 0.095, 0.24, 0.5]]);
    for (const fps of FPS) {
      const r = moteur(1, { fps, appuis: [[0, ATT]] });
      expect(r.types).toEqual(['slash1', 'swing1']);
      expect(r.m.z).toBeCloseTo(0.5, 3);
      expect(Math.abs(r.m.x)).toBeLessThan(1e-9);
      expect(r.m.state).toBe('IDLE');
    }
    const r = moteur(1, { fps: 120, appuis: [[0, ATT]] });
    expect(temps(r, 'SLASH')).toBeCloseTo(0.395, 1);
    expect(r.journal[1].t).toBeCloseTo(0.09, 1);
  });

  it('appuis répétés : diagonal, latéral, diagonal inverse, latéral ample, puis on recommence', () => {
    for (const fps of FPS) {
      const r = moteur(3.2, { fps, appuis: [0, 0.3, 0.6, 0.9, 1.6].map((t) => [t, ATT]) });
      expect(r.types.filter((e) => e.startsWith('slash'))).toEqual(['slash1', 'slash2', 'slash3', 'slash4', 'slash1']);
      expect(r.m.z).toBeCloseTo(0.5 * 3 + 0.7 + 0.5, 3);
    }
  });

  it('aucun appui perdu : à tout instant d’un coup, l’appui lance le suivant, et un appui isolé ne relance rien', () => {
    for (const n of [1, 2, 3]) {
      const avant = Array.from({ length: n - 1 }, (_, i) => [i * 0.3, ATT]);
      const depart = moteur(3, { fps: 120, appuis: [...avant, [(n - 1) * 0.3, ATT]] }).journal.find((e) => e.type === 'slash' && e.coup === n).t;
      for (let d = 0.02; d < 0.45; d += 0.03) {
        const r = moteur(3, { fps: 120, appuis: [...avant, [(n - 1) * 0.3, ATT], [depart + d, ATT]] });
        expect(r.types.filter((e) => e.startsWith('slash')), `coup ${n}, appui à ${d.toFixed(2)} s`).toHaveLength(n + 1);
      }
    }
    expect(moteur(2, { appuis: [[0, ATT]] }).types.filter((e) => e.startsWith('slash'))).toHaveLength(1);
  });

  it('après une pause, l’enchaînement repart du premier coup', () => {
    const r = moteur(3, { appuis: [[0, ATT], [1.2, ATT]] });
    expect(r.types.filter((e) => e.startsWith('slash'))).toEqual(['slash1', 'slash1']);
  });

  it('roulade, saut et esquive coupent le retour d’un coup, jamais sa frappe', () => {
    const fin = T.coups[0].elan + T.coups[0].frappe;
    for (const [entree, tenu, type] of [[{ roll: true }, {}, 'roll'], [{ jump: true }, {}, 'jump'], [{ jump: true }, { guard: true, dirX: 1, mag: 1 }, 'dodge']]) {
      const r = moteur(1.5, { fps: 120, tenu, appuis: [[0.2, ATT], [0.34, entree]] });
      const slash = r.journal.find((e) => e.type === 'slash').t;
      const coupe = r.journal.find((e) => e.type === type);
      expect(r.types).toContain('swing1');
      expect(coupe, type).toBeTruthy();
      expect(coupe.t - slash).toBeGreaterThanOrEqual(fin - 0.02);
      expect(coupe.t - slash).toBeLessThan(fin + 0.05);
    }
  });

  it('refusés à la nage et quand le jeu les interdit (armed)', () => {
    expect(moteur(1, { tenu: { swim: true }, appuis: [[0.2, ATT]] }).types.filter((e) => /slash|leap/.test(e))).toEqual([]);
    expect(moteur(1, { tenu: { armed: false }, appuis: [[0.2, ATT]] }).types.filter((e) => /slash|leap/.test(e))).toEqual([]);
  });

  it('au bord d’un vide, on frappe sans tomber', () => {
    const env = { ...plat, ground: (x, z) => (z > 0.3 ? -5 : 0) };
    const r = moteur(3, { env, appuis: [0, 0.3, 0.6, 0.9].map((t) => [t, ATT]) });
    expect(r.types).toContain('swing4');
    expect(r.m.grounded).toBe(true);
    expect(r.m.z).toBeLessThan(0.3);
  });

  it('marche aussi avec le profil « Réactif »', () => {
    expect(moteur(1, { appuis: [[0, ATT]], profil: 'reactif' }).m.z).toBeCloseTo(0.5, 3);
  });
});

describe('saut vertical', () => {
  it('en garde, saut et attaque (dans un ordre ou l’autre) : 1,1 m de haut, 1,8 m de long, impact puis 0,4 s de retour', () => {
    for (const fps of FPS) {
      for (const appuis of [[[0.2, { attack: true, jump: true }]], [[0.2, { attack: true }], [0.27, { jump: true }]], [[0.2, { jump: true }], [0.27, { attack: true }]]]) {
        const r = moteur(2, { fps, tenu: { guard: true }, appuis });
        expect(r.types).toContain('slam');
        expect(r.types.indexOf('swing5')).toBeLessThan(r.types.indexOf('slam'));
        expect(r.haut).toBeGreaterThan(1.02);
        expect(r.haut).toBeLessThan(1.15);
        expect(r.m.z).toBeGreaterThan(1.7);
        expect(r.m.z).toBeLessThan(2.05);
      }
    }
    const r = moteur(2, { fps: 120, tenu: { guard: true }, appuis: [[0.2, { attack: true, jump: true }]] });
    expect(temps(r, 'SLAM')).toBeCloseTo(T.sautRetour + T.gelImpact, 1);
  });

  it('attaquer en l’air (saut ou chute) le déclenche, une fois par envol', () => {
    const r = moteur(2, { appuis: [[0.1, { jump: true, jumpHeld: true }], [0.25, ATT], [0.4, ATT]] });
    expect(r.types.filter((e) => e === 'leap')).toHaveLength(1);
    expect(r.types).toContain('slam');
  });
});

describe('garde et esquives', () => {
  it('six figures, jamais deux fois la même : trois de côté, trois en arrière, aux mêmes temps d’invincibilité', () => {
    const suite = (dir, etat) => {
      const vues = [];
      const m = createMotor();
      let avant = '';
      for (let i = 0; i < 60 * 8; i++) {
        stepMotor(m, { ...REPOS, guard: true, ...(i % 90 === 30 ? { jump: true, mag: 1, ...dir } : {}) }, plat, 1 / 60);
        if (m.state === etat && avant !== etat) vues.push(m.figure);
        avant = m.state;
      }
      return vues;
    };
    expect(suite({ dirX: 1 }, 'DODGE')).toEqual([0, 1, 2, 0, 1]);
    expect(suite({ dirZ: -1 }, 'FLIP')).toEqual([0, 1, 2, 0, 1]);
  });

  it('de côté, un gros coup appelle un salto : large, par-dessus ; tombant, le grand arc ; et le tour des autres figures ne bouge pas', () => {
    const jouer = (menace, dir = { dirX: 1 }) => {
      const m = createMotor();
      let etat = '';
      let haut = 0;
      let inv = 0;
      let figure = -1;
      for (let i = 0; i < 80; i++) {
        stepMotor(m, { ...REPOS, guard: true, menace, ...(i === 20 ? { jump: true, mag: 1, ...dir } : {}) }, plat, 1 / 60);
        if (m.state === 'DODGE' || m.state === 'FLIP') {
          etat = m.state;
          figure = m.figure;
          haut = Math.max(haut, m.hop);
          inv += m.invincible ? 1 / 60 : 0;
        }
      }
      return { m, etat, haut, inv, figure };
    };
    for (const n of [1, 2]) {
      const r = jouer(n);
      expect([r.etat, r.figure, r.m.figCote]).toEqual(['DODGE', COTE.length + n - 1, COTE.length - 1]);
      expect(r.haut).toBeGreaterThan(0.4);
      const S = T.esquiveSalto;
      expect(r.inv).toBeLessThan(0.48);
      expect(S.inv[1]).toBeLessThan(S.vol[1]); // protégé en l'air, pas à la réception
      expect((8 * r.haut) / (S.vol[1] - S.vol[0]) ** 2, 'pesanteur').toBeLessThan(18);
      expect(jouer(n, { dirZ: -1 }).etat).toBe('FLIP');
    }
    expect(jouer(0).figure).toBe(0);
  });

  it('l’inertie : groupé il tourne plus vite qu’ouvert, et chaque figure finit son tour exactement', () => {
    for (const F of [...COTE, ...DOS, ...SAUTS]) {
      expect(tourA(F, 0)).toBe(0);
      expect(tourA(F, 1)).toBeCloseTo(1, 9);
      // élan constant : vitesse × inertie ne change pas du vol
      const L = [0.1, 0.3, 0.5, 0.7, 0.9].map((u) => ((tourA(F, u + 0.02) - tourA(F, u - 0.02)) / 0.04) * inertieA(F, u));
      expect(Math.max(...L) / Math.min(...L), F.nom).toBeLessThan(1.06);
    }
    const vite = (F, u) => (tourA(F, u + 0.02) - tourA(F, u - 0.02)) / 0.04;
    expect(vite(DOS[0], 0.5) / vite(DOS[0], 0.05)).toBeGreaterThan(2);
  });

  it('l’élan : lancée en marchant ou enchaînée elle porte plus loin, et direction tenue elle ne s’arrête pas net', () => {
    for (const fps of FPS) {
      const saut = (t) => [t, { jump: true, dirX: 1, mag: 1 }];
      const arret = moteur(1.2, { fps, tenu: { guard: true }, appuis: [saut(0.2)] }).m.x;
      const d = moteur(0.2 + 0.56 + 0.1, { fps, tenu: { guard: true }, appuis: [saut(0.2), saut(0.8)] });
      const deux = moteur(1.7, { fps, tenu: { guard: true }, appuis: [saut(0.2), saut(0.8)] }).m.x;
      expect(d.types.filter((e) => e === 'dodge')).toHaveLength(2);
      expect(deux - arret).toBeGreaterThan(arret * 1.1);
      expect(deux - arret).toBeLessThan(arret * 1.5);
      const tenue = moteur(1.3, { fps, tenu: { guard: true, dirX: 1, mag: 1 }, appuis: [[0.2, { jump: true }]] });
      const v = tenue.etats.map((e, i, l) => (i ? (e.x - l[i - 1].x) * fps : 0));
      const apres = v.filter((_, i) => tenue.etats[i].t > 0.62 && tenue.etats[i].t < 1.1);
      expect(Math.min(...apres), `${fps} im/s`).toBeGreaterThan(T.gardeVitesse * 0.8);
    }
  });

  it('la garde tient le cap : on se déplace de côté et en arrière sans tourner', () => {
    for (const [dirX, dirZ] of [[1, 0], [-1, 0], [0, -1]]) {
      const r = moteur(1, { tenu: { guard: true, dirX, dirZ, mag: 1 } });
      expect(r.m.state).toBe('GUARD');
      expect(r.m.heading).toBeCloseTo(0, 6);
      expect(r.m.x * dirX + r.m.z * dirZ).toBeGreaterThan(1.8);
    }
    expect(moteur(0.5, { tenu: {}, appuis: [[0, { guard: true }]] }).m.state).not.toBe('GUARD');
  });

  // l'appui et la direction arrivent ensemble, à l'arrêt : le trajet mesuré est celui du geste
  it('esquive de côté : 2,4 m en 0,56 s, d’un bond rasant de 0,2 m, cap gardé ; salto : 2,5 m en 0,8 s, 0,65 m de haut', () => {
    for (const fps of FPS) {
      for (const c of [1, -1]) {
        const r = moteur(1.5, { fps, tenu: { guard: true }, appuis: [[0.2, { jump: true, dirX: c, mag: 1 }]] });
        expect(r.types).toEqual(['dodge', 'dodgeLand']);
        expect(r.m.x * c).toBeCloseTo(2.4, 2);
        expect(r.m.heading).toBeCloseTo(0, 6);
        expect(Math.abs(temps(r, 'DODGE') - 0.56)).toBeLessThan(1.01 / fps);
        expect(r.haut).toBeGreaterThan(0.17);
        expect(r.haut).toBeLessThan(0.21);
      }
      const s = moteur(1.5, { fps, tenu: { guard: true }, appuis: [[0.2, { jump: true, dirZ: -1, mag: 1 }]] });
      expect(s.types).toEqual(['flip', 'dodgeLand']);
      expect(s.m.z).toBeCloseTo(-2.5, 2);
      expect(s.m.heading).toBeCloseTo(0, 6);
      expect(Math.abs(temps(s, 'FLIP') - 0.8)).toBeLessThan(1.01 / fps);
      expect(s.haut).toBeGreaterThan(0.6);
      expect(s.haut).toBeLessThan(0.67);
    }
  });

  it('ennemi verrouillé : en garde il lui fait face, l’esquive tourne autour de lui, les coups partent vers lui', () => {
    for (const fps of FPS) {
      const m = createMotor();
      const E = { x: 2, z: 2 };
      const joue = (I, s) => {
        for (let i = 0; i < s * fps; i++) stepMotor(m, { ...REPOS, ...I, jump: !!I.jump && !i, attack: !!I.attack && !i, vise: Math.atan2(E.x - m.x, E.z - m.z), viseCoup: true }, plat, 1 / fps);
        return Math.abs(Math.atan2(Math.sin(Math.atan2(E.x - m.x, E.z - m.z) - m.heading), Math.cos(Math.atan2(E.x - m.x, E.z - m.z) - m.heading)));
      };
      expect(joue({ guard: true }, 0.5), 'garde').toBeLessThan(0.03);
      const d = Math.hypot(E.x - m.x, E.z - m.z);
      // le stick à droite de l'image, la caméra derrière lui
      expect(joue({ guard: true, jump: true, mag: 1, dirX: Math.cos(m.heading), dirZ: -Math.sin(m.heading) }, 0.56), 'esquive').toBeLessThan(0.35);
      expect(m.figure).toBeGreaterThanOrEqual(0);
      expect(Math.abs(Math.hypot(E.x - m.x, E.z - m.z) - d)).toBeLessThan(0.9);
      expect(joue({ guard: true }, 0.5)).toBeLessThan(0.03);
      E.x = -3;
      expect(joue({ attack: true }, 0.2), 'coup').toBeLessThan(0.75);
    }
    // sans ennemi, rien ne change
    const libre = moteur(0.5, { tenu: { guard: true } });
    expect(libre.m.heading).toBe(0);
  });

  it('hors garde, saut et roulade ne changent pas', () => {
    expect(moteur(1, { appuis: [[0.2, { jump: true, dirX: 1, mag: 1 }]] }).types).toContain('jump');
    expect(moteur(1, { appuis: [[0.2, { roll: true }]] }).types).toContain('roll');
  });

  it('courte fenêtre d’invincibilité, finie avant la fin du geste', () => {
    for (const [dir, etat, inv] of [[{ dirX: 1 }, 'DODGE', T.esquiveInv], [{ dirZ: -1 }, 'FLIP', T.saltoInv]]) {
      const r = moteur(1.5, { fps: 120, tenu: { guard: true }, appuis: [[0.2, { jump: true, mag: 1, ...dir }]] });
      const l = r.etats.filter((e) => e.inv);
      expect(l.every((e) => e.s === etat)).toBe(true);
      expect(l[l.length - 1].t - l[0].t).toBeCloseTo(inv[1] - inv[0], 1);
      expect(r.etats[r.etats.length - 1].inv).toBe(false);
    }
  });

  it('un sol qui se dérobe fait tomber, sans saut de hauteur', () => {
    const env = { ...plat, ground: (x) => (x > 1 ? -6 : 0) };
    const r = moteur(2.5, { fps: 120, env, tenu: { guard: true }, appuis: [[0.2, { jump: true, dirX: 1, mag: 1 }]] });
    expect(r.m.y).toBeCloseTo(-6, 3);
    // (6 m plus bas, la chute fait 17 cm par pas)
    for (let i = 1; i < r.etats.length; i++) expect(Math.abs(r.etats[i].y + r.etats[i].hop - r.etats[i - 1].y - r.etats[i - 1].hop)).toBeLessThan(0.18);
  });
});

describe('arrêt sur image', () => {
  it('fige le corps 0,05 s ; coupé par « Caméra stable »', () => {
    const course = (gel) => {
      const m = createMotor();
      m.gelActif = gel;
      const I = { ...REPOS, dirZ: 1, mag: 1 };
      for (let i = 0; i < 60; i++) stepMotor(m, I, plat, 1 / 60);
      const z = m.z;
      freezeMotor(m);
      for (let i = 0; i < 3; i++) stepMotor(m, I, plat, 1 / 60);
      return m.z - z;
    };
    expect(course(true)).toBeLessThan(1e-9);
    expect(course(false)).toBeGreaterThan(0.2);
  });
});

describe('vrai joueur : murs, pentes, refus', () => {
  // un mur : rangée d'obstacles serrés, perpendiculaire au trajet, à 1,2 m
  const mur = (dx, dz) => Array.from({ length: 41 }, (_, i) => {
    const l = (i - 20) * 0.2;
    return { x: X0 + dx * 1.2 + dz * l, z: Z0 + dz * 1.2 + dx * l, r: 0.2 };
  });
  const GESTES = {
    'esquive à gauche': [1, 0, { saut: 1, dir: [1, 0] }],
    'esquive à droite': [-1, 0, { saut: 1, dir: [-1, 0] }],
    'salto arrière': [0, -1, { saut: 1, dir: [0, -1] }],
    'saut vertical': [0, 1, { saut: 1, att: 1 }],
  };
  for (const [nom, [dx, dz, appui]] of Object.entries(GESTES)) {
    it(`${nom} : ne traverse pas un mur, à 30, 60 et 120 images par seconde`, async () => {
      const fin = [];
      for (const fps of FPS) {
        const b = await banc({ fps, obstacles: mur(dx, dz) });
        let loin = 0;
        b.jouer(2, { tenu: { garde: 1 }, appuis: [[0.2, appui]], chaque: () => (loin = Math.max(loin, b.cote() * dx + b.avance() * dz)) });
        expect(loin).toBeLessThan(1.2 - 0.2 - 0.2);
        expect(loin).toBeGreaterThan(0.4);
        fin.push(loin);
      }
      expect(Math.max(...fin) - Math.min(...fin)).toBeLessThan(0.01);
    });
  }

  it('en biais le long d’un mur, on glisse jusqu’au même endroit à toutes les cadences', async () => {
    for (const [dx, dz, appui] of Object.values(GESTES)) {
      // mur tourné de 35° par rapport au trajet
      const a = Math.atan2(dx, dz) + 0.6;
      const obstacles = Array.from({ length: 41 }, (_, i) => {
        const u = (i - 20) * 0.2;
        return { x: X0 + Math.sin(a) * 0.9 + Math.cos(a) * u, z: Z0 + Math.cos(a) * 0.9 - Math.sin(a) * u, r: 0.2 };
      });
      const fin = [];
      for (const fps of FPS) {
        const b = await banc({ fps, obstacles });
        b.jouer(1.5, { tenu: { garde: 1 }, appuis: [[0.2, appui]] });
        fin.push([b.p.pos.x, b.p.pos.z]);
      }
      for (const f of fin) expect(Math.hypot(f[0] - fin[0][0], f[1] - fin[0][1])).toBeLessThan(0.01);
    }
  });

  it('quatre coups contre un mur : le corps reste devant', async () => {
    const b = await banc({ obstacles: mur(0, 1) });
    b.jouer(3, { appuis: [0, 0.3, 0.6, 0.9].map((t) => [t, { att: 1 }]) });
    expect(b.events.filter((e) => e.type === 'swing')).toHaveLength(4);
    expect(b.avance()).toBeLessThan(0.8);
  });

  it('une paroi de terrain arrête aussi l’esquive et le salto', async () => {
    for (const [dir, sol] of [[[1, 0], (x) => (x > X0 + 1 ? SOL + 3 : SOL)], [[0, -1], (x, z) => (z < Z0 - 1 ? SOL + 3 : SOL)]]) {
      const b = await banc({ sol });
      b.jouer(1.5, { tenu: { garde: 1 }, appuis: [[0.2, { saut: 1, dir }]] });
      expect(b.cote() * dir[0] + b.avance() * dir[1]).toBeLessThan(1.01);
      expect(b.p.pos.y).toBeCloseTo(SOL, 1);
    }
  });

  it('en pente, les pieds restent au sol et l’esquive suit le terrain', async () => {
    const sol = (x, z) => SOL + (z - Z0) * 0.35 + (x - X0) * 0.1;
    const b = await banc({ sol });
    let pire = 0;
    b.jouer(2.4, {
      appuis: [0, 0.3, 0.6, 0.9].map((t) => [t, { att: 1 }]),
      chaque: () => {
        b.c.root.updateMatrixWorld(true);
        for (const k of [1, -1]) {
          const f = b.c.epee.appuis[k];
          if (!f.sol || b.c.epee.appuis.poids < 0.98) continue;
          const q = avantPied(b.c, k);
          pire = Math.max(pire, Math.abs(q.y - sol(q.x, q.z)));
        }
      },
    });
    expect(pire).toBeLessThan(0.045);
    const e = await banc({ sol });
    e.jouer(1.5, { tenu: { garde: 1 }, appuis: [[0.2, { saut: 1, dir: [0, -1] }]] });
    expect(e.avance()).toBeCloseTo(-2.5, 1);
    expect(e.p.pos.y).toBeCloseTo(sol(e.p.pos.x, e.p.pos.z), 1);
  });

  it('attaque refusée assis, pendant une action, à bord et verrouillé', async () => {
    const b = await banc();
    for (const mode of ['seated', 'action', 'boat', 'air']) {
      b.p.mode = mode;
      expect(b.p.attaquer(), mode).toBe(false);
    }
    b.p.mode = 'free';
    b.p.locked = true;
    expect(b.p.attaquer()).toBe(false);
    b.p.locked = false;
    expect(b.p.attaquer()).toBe(true);
  });

  it('l’invincibilité se lit sur le joueur', async () => {
    const b = await banc();
    const vus = new Set();
    b.jouer(1.2, { tenu: { garde: 1 }, appuis: [[0.2, { saut: 1, dir: [1, 0] }]], chaque: () => b.p.invincible && vus.add(b.p.loco.state) });
    expect([...vus]).toEqual(['DODGE']);
    expect(b.p.invincible).toBe(false);
  });
});

describe('acrobaties : les six figures sur le vrai personnage', () => {
  for (const [cle, dirs, liste] of [['figCote', [1, -1], COTE], ['figDos', [0], DOS], ['menace', [1, -1], SAUTS]]) {
    liste.forEach((F, n) => {
      it(`${F.nom} : ni la lame ni le corps ne se traversent, rien ne racle, il finit dans sa posture`, async () => {
        for (const d of dirs) {
          const b = await banc();
          if (cle !== 'menace') b.p.motor[cle] = n - 1;
          const v = new THREE.Vector3();
          let tete = 9;
          let corps = 9;
          let bas = 9;
          let pieds = 9;
          let posture = null;
          b.jouer(1.7, {
            tenu: { garde: 1 },
            appuis: [[0.3, { saut: 1, dir: d ? [d, 0] : [0, -1], menace: cle === 'menace' ? n + 1 : 0 }]],
            chaque: () => {
              const L = b.p.loco;
              const j = jourLame(b.c);
              tete = Math.min(tete, j.tete);
              corps = Math.min(corps, j.tronc, j.jambes, j.bras);
              bas = Math.min(bas, b.c.bones[B.HEAD].localToWorld(v.set(0, 0.2, 0)).y - SOL - 0.17);
              for (const k of [1, -1]) pieds = Math.min(pieds, avantPied(b.c, k).y - SOL);
              if (L.state === 'GUARD' && L.recu > 0.3 && L.recu < 0.4 && posture === null) posture = [1, -1].map((k) => avantPied(b.c, k).y - SOL);
            },
          });
          expect(b.p.motor.figure).toBe(cle === 'menace' ? COTE.length + n : n);
          expect(tete, 'lame et tête').toBeGreaterThan(0.02);
          expect(corps, 'lame et corps').toBeGreaterThan(0.05);
          expect(bas, 'tête et sol').toBeGreaterThan(0.02);
          expect(pieds, 'pieds et sol').toBeGreaterThan(-0.09);
          // le coq d'or tient une jambe en l'air, les autres postures ont les deux pieds au sol
          expect(Math.max(...posture) > 0.15).toBe(!!F.leve);
          expect(Math.min(...posture)).toBeLessThan(0.01);
        }
      });
    });
  }
});

describe('vrai personnage : épée, corps, pieds', () => {
  const SCENES = {
    enchaînement: [2.4, { appuis: [0, 0.3, 0.6, 0.9].map((t) => [t, { att: 1 }]) }],
    'coup en course': [1.8, { tenu: { dir: [0, 1] }, appuis: [[0.8, { att: 1 }]] }],
    'saut vertical': [1.6, { tenu: { garde: 1 }, appuis: [[0.3, { att: 1, saut: 1 }]] }],
    'esquive à gauche': [1.2, { tenu: { garde: 1 }, appuis: [[0.3, { saut: 1, dir: [1, 0] }]] }],
    'esquive à droite': [1.2, { tenu: { garde: 1 }, appuis: [[0.3, { saut: 1, dir: [-1, 0] }]] }],
    'salto arrière': [1.4, { tenu: { garde: 1 }, appuis: [[0.3, { saut: 1, dir: [0, -1] }]] }],
    'garde, de côté': [1.5, { tenu: { garde: 1, dir: [1, 0] } }],
    'garde, en arrière': [1.5, { tenu: { garde: 1, dir: [0, -1] } }],
    rangement: [4.4, { appuis: [[0, { att: 1 }]] }],
  };
  for (const [nom, [duree, script]] of Object.entries(SCENES)) {
    it(`${nom} : la lame ne traverse ni la tête ni le corps, les pieds posés ne glissent pas`, async () => {
      const b = await banc();
      const jour = { tete: 1, tronc: 1, jambes: 1, bras: 1 };
      const avant = { 1: null, [-1]: null };
      let glisse = 0;
      b.jouer(duree, {
        ...script,
        chaque: () => {
          const j = jourLame(b.c);
          if (j) for (const k in jour) jour[k] = Math.min(jour[k], j[k]);
          b.c.root.updateMatrixWorld(true);
          const A = b.c.epee.appuis;
          for (const k of [1, -1]) {
            const q = A[k].sol && A.actif && A.poids > 0.98 ? avantPied(b.c, k) : null;
            if (q && avant[k]) glisse = Math.max(glisse, Math.hypot(q.x - avant[k].x, q.z - avant[k].z));
            avant[k] = q;
          }
        },
      });
      for (const k in jour) expect(jour[k], k).toBeGreaterThan(0.005);
      expect(glisse).toBeLessThan(0.004); // m par image
    });
  }

  it('l’épée reste en main pendant l’enchaînement, retourne dans le dos après 3 s, ou dès le sprint', async () => {
    const b = await banc();
    const dos = b.c.backSword.parent;
    b.jouer(1.5, { appuis: [0, 0.3, 0.6].map((t) => [t, { att: 1 }]), chaque: () => expect(b.c.epee.sortie).toBe(true) });
    b.jouer(2);
    expect(b.c.epee.sortie).toBe(true);
    b.jouer(2);
    expect(b.c.epee.sortie).toBe(false);
    expect(b.c.backSword.parent).toBe(dos);
    const s = await banc();
    s.jouer(0.6, { appuis: [[0, { att: 1 }]] });
    s.jouer(1.2, { tenu: { dir: [0, 1], sprint: 1 } });
    expect(s.c.epee.sortie).toBe(false);
  });

  it('au rangement, l’épée passe de la main au dos sans saut', async () => {
    const b = await banc({});
    const E = b.c.epee;
    let avant = null;
    let saut = 0;
    let sorties = 0;
    // talon de la lame, à 11,5 cm de la prise (l'origine du groupe, elle, dépend du modèle)
    const talon = new THREE.Vector3();
    b.jouer(5, {
      appuis: [[0, { att: 1 }]],
      chaque: () => {
        talon.set(0, LAME.prise - 0.115, 0).applyQuaternion(E.q).add(E.p);
        if (b.t > 3.2 && avant) saut = Math.max(saut, talon.distanceTo(avant));
        avant = talon.clone();
        if (E.sortie) sorties++;
      },
    });
    expect(sorties).toBeGreaterThan(180);
    expect(E.sortie).toBe(false);
    expect(saut).toBeGreaterThan(0.02);
    expect(saut).toBeLessThan(0.15);
  });

  it('une action ou un siège range l’épée tout de suite', async () => {
    const b = await banc();
    b.jouer(0.3, { appuis: [[0, { att: 1 }]] });
    b.p.playAction('pickup', 0.5, () => {});
    b.pas();
    expect(b.c.epee.sortie).toBe(false);
  });
});

describe('arc de la lame et cibles', () => {
  it('entre deux images, l’arc tourne autour du buste au lieu de couper au travers', () => {
    const seg = (a) => ({ base: [0.4 * Math.sin(a), 1, 0.4 * Math.cos(a)], pointe: [0.9 * Math.sin(a), 1, 0.9 * Math.cos(a)], centre: [0, 1, 0] });
    const arc = arcLame(seg(-1.3), seg(1.3));
    expect(arc.length).toBeGreaterThan(10);
    for (const s of arc) expect(Math.hypot(s.pointe[0], s.pointe[2])).toBeCloseTo(0.9, 5);
    const devant = { x: 0, y: 0.5, z: 0.85, r: 0.1, h: 1 };
    const derriere = { x: 0, y: 0.5, z: -0.85, r: 0.1, h: 1 };
    const deja = new Set();
    expect(ciblesTouchees(arc, [devant, derriere], deja).map((t) => t.cible)).toEqual([devant]);
    expect(ciblesTouchees(arc, [devant, derriere], deja)).toEqual([]);
  });

  it('en jeu : mêmes cibles à 30, 60 et 120 images par seconde, une fois par coup ; herbe fauchée devant', async () => {
    const { Combat } = await import('../src/gameplay/Combat.js');
    for (const fps of FPS) {
      const b = await banc({ fps });
      const coupes = [];
      const game = { player: b.p, character: b.c, islands: { herbe: { cut: (x, z) => (coupes.push([x - X0, z - Z0]), 1) } } };
      const combat = new Combat(game);
      expect(combat.cibles.size).toBe(0);
      const cible = (nom, x, z) => ({ nom, x: X0 + x, y: SOL, z: Z0 + z, r: 0.25, h: 1.2, n: 0, onCoup() { this.n++; } });
      const devant = cible('devant', 0, 1.25);
      const loin = cible('loin', 0, 3.5);
      const dos = cible('dos', 0, -1);
      for (const c of [devant, loin, dos]) combat.cibles.add(c);
      let liste = [];
      b.jouer(0.7, { appuis: [[0, { att: 1 }]], chaque: () => { combat.update(b.dt); if (combat.touches.length) liste = combat.touches.map((t) => t.cible.nom); } });
      expect(liste, `${fps} images/s`).toEqual(['devant']);
      expect([devant.n, loin.n, dos.n]).toEqual([1, 0, 0]);
      expect(coupes.some(([x, z]) => z > 0.9 && Math.abs(x) < 0.6)).toBe(true);
      expect(Math.max(...coupes.map(([x, z]) => Math.hypot(x, z - 0.3)))).toBeLessThan(1.4);
    }
  });

  it('un coup qui touche arrête l’image ; un coup dans le vide, non', async () => {
    const { Combat } = await import('../src/gameplay/Combat.js');
    const fin = async (avec) => {
      const b = await banc({ fps: 120 });
      const combat = new Combat({ player: b.p, character: b.c, islands: {} });
      if (avec) combat.cibles.add({ x: X0, y: SOL, z: Z0 + 1.25, r: 0.25, h: 1.2 });
      let t = 0;
      b.jouer(1, { appuis: [[0, { att: 1 }]], chaque: () => { combat.update(b.dt); if (b.p.loco.state === 'SLASH') t = b.t; } });
      return t;
    };
    expect((await fin(true)) - (await fin(false))).toBeCloseTo(CHOC_EPEE[0].gel, 2);
  });

  it('quatre coups, quatre forces : chacun pèse plus que le précédent, le dernier les écrase', () => {
    for (const cle of ['gel', 'secousse', 'pousse']) for (let i = 1; i < 5; i++) expect(CHOC_EPEE[i][cle], cle).toBeGreaterThan(CHOC_EPEE[i - 1][cle]);
    expect(CHOC_EPEE[3].secousse).toBeGreaterThan(CHOC_EPEE[2].secousse * 1.8);
    expect(chocEpee(4, 'tient').gel).toBeLessThan(CHOC_EPEE[0].gel); // la lame qui glisse ne pèse pas
  });
});

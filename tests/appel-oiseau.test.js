// Appel de l'oiseau : déroulé, hauteurs, cadence, abrègement, caméra et trajectoire (calculs purs)
import { describe, it, expect } from 'vitest';
import { APPEL, SOUS_LES_PIEDS, abreger, creerAppel, pasAppel, pasRessort, placeOiseau, planCamera } from '../src/entities/appelOiseau.js';
import { chutePose, chocPose, mainBouche } from '../src/entities/locomotion/chutePose.js';

// joue la scène ; sol(t) : hauteur du terrain au fil du temps
function jouer(opts, { dt = 1 / 60, sol = () => 0, appui = null, h0 = opts.hauteur || 0 } = {}) {
  const A = creerAppel(opts);
  let y = sol(0) + h0;
  const r = { A, ev: [], min: Infinity, max: -Infinity, choc: null, ts: [], cams: [] };
  for (let t = 0; t < 12 && A.phase !== 'fini'; t += dt) {
    if (appui !== null && t >= appui) { abreger(A); appui = null; }
    const p = pasAppel(A, dt, y - sol(t));
    y += p.dy;
    const h = y - sol(t);
    for (const e of p.ev) { r.ev.push(e); if (e === 'choc') { r.choc = h; r.tChoc = A.total; } }
    if (A.phase !== 'elan') r.min = Math.min(r.min, h);
    r.max = Math.max(r.max, h);
    r.cams.push(planCamera(A, Math.PI, false, {}));
  }
  r.duree = A.total;
  return r;
}

describe('déroulé de l’appel', () => {
  it('depuis le sol : saut, sommet, sifflet, oiseau, choc, vol, en 5 s environ', () => {
    const r = jouer({});
    expect(r.ev).toEqual(['saut', 'sommet', 'siffle', 'oiseau', 'choc', 'vol']);
    expect(r.duree).toBeGreaterThan(4);
    expect(r.duree).toBeLessThan(5.5);
    expect(r.max).toBeCloseTo(APPEL.sommet, 0);
    expect(r.choc).toBeGreaterThanOrEqual(APPEL.marge - 0.5);
  });

  it('même scène quelle que soit la cadence', () => {
    const a = jouer({}, { dt: 1 / 144 });
    const b = jouer({}, { dt: 1 / 20 });
    expect(b.ev).toEqual(a.ev);
    expect(Math.abs(a.tChoc - b.tChoc)).toBeLessThan(0.06);
    expect(Math.abs(a.choc - b.choc)).toBeLessThan(1);
  });

  it('ne touche jamais le sol, même si le terrain remonte sous lui', () => {
    const r = jouer({}, { sol: (t) => 18 * Math.max(0, t - 2) });
    expect(r.ev).toContain('choc');
    expect(r.choc).toBeGreaterThan(APPEL.margeMin);
  });

  it('en chute libre, de très haut à très bas, à pleine vitesse', () => {
    for (const hauteur of [200, 90, 40, 20, 9, 4]) {
      const r = jouer({ hauteur, vy: -65, auSol: false, tombe: true });
      expect(r.ev).not.toContain('saut');
      expect(r.ev.slice(-3)).toEqual(['oiseau', 'choc', 'vol']);
      expect(r.min, `${hauteur} m`).toBeGreaterThan(3);
      expect(r.duree).toBeLessThan(2.5);
      expect(r.A.serre).toBe(hauteur < 150);
    }
  });

  it('G pendant la scène : l’oiseau vient tout de suite, une seule fois', () => {
    for (const appui of [0.05, 0.6, 1.8, 3.2]) {
      const r = jouer({}, { appui });
      expect(r.ev.filter((e) => e === 'oiseau')).toHaveLength(1);
      expect(r.ev.filter((e) => e === 'siffle')).toHaveLength(1);
      expect(r.tChoc - Math.max(appui, APPEL.elan)).toBeLessThan(APPEL.plongeCourt + 0.25);
      expect(r.min).toBeGreaterThanOrEqual(0);
      expect(r.choc).toBeGreaterThan(APPEL.margeMin);
    }
  });

  it('sous une île du ciel, le bond s’arrête avant ; touche F : la chute est rendue au joueur', () => {
    const r = jouer({ ciel: 40 });
    expect(r.max).toBeLessThanOrEqual(40 - APPEL.plafond + 0.5);
    expect(r.choc).toBeGreaterThan(APPEL.margeMin);
    expect(jouer({ libre: true }).ev).toEqual(['saut', 'libre']);
  });
});

describe('oiseau et caméra', () => {
  it('l’oiseau arrive de derrière et d’en dessous, de plus en plus vite, juste sous les pieds', () => {
    const d = placeOiseau(0);
    expect(d.f).toBeLessThan(-20);
    expect(d.h).toBeLessThan(-8);
    const fin = placeOiseau(1);
    expect(fin.l).toBeCloseTo(0);
    expect(fin.f).toBeCloseTo(0);
    expect(fin.h).toBeCloseTo(SOUS_LES_PIEDS);
    const v = (u) => { const a = placeOiseau(u); const b = placeOiseau(u + 0.01); return Math.hypot(b.l - a.l, b.h - a.h, b.f - a.f); };
    expect(v(0.98)).toBeGreaterThan(v(0.3));
    expect(placeOiseau(0, 5).h).toBeGreaterThanOrEqual(-5);
  });

  it('la caméra tourne toujours dans le même sens et boucle un tour derrière lui', () => {
    const r = jouer({});
    for (let i = 1; i < r.cams.length; i++) expect(r.cams[i].az).toBeLessThanOrEqual(r.cams[i - 1].az + 1e-6);
    expect(r.cams.at(-1).az).toBeCloseTo(-Math.PI);
    // depuis n'importe quel angle, le départ est celui du joueur
    for (const az0 of [-9, -1, 0.4, 5, 20]) expect(planCamera({ phase: 'elan', u: 0 }, az0).az).toBeCloseTo(az0);
    expect(planCamera({ phase: 'chute', u: 0.5 }, Math.PI, true)).toMatchObject({ roulis: 0, champ: 0 });
  });

  it('le ressort du choc s’enfonce puis revient', () => {
    const s = { y: 0, v: -9 };
    let bas = 0;
    for (let i = 0; i < 90; i++) bas = Math.min(bas, pasRessort(s, 1 / 60));
    expect(bas).toBeLessThan(-0.3);
    expect(Math.abs(s.y)).toBeLessThan(0.03);
  });
});

describe('pose', () => {
  it('chute : corps à plat, bras et jambes écartés ; valeurs finies à chaque phase', () => {
    const T = {};
    chutePose(T, { vy: -25 });
    expect(T.lean).toBeGreaterThan(1.2);
    expect(T.armRZ).toBeGreaterThan(1.4);
    expect(T.armLZ).toBeLessThan(-1.4);
    expect(T.ecart).toBeGreaterThan(0.3);
    for (const phase of ['elan', 'bond', 'chute', 'siffle', 'plonge', 'choc', 'fini']) {
      for (const u of [0, 0.5, 1]) {
        const P = {};
        expect(typeof chutePose(P, { t: 3, scene: { phase, u } })).toBe('string');
        expect(Object.values(P).every(Number.isFinite)).toBe(true);
      }
    }
    chocPose(T, 1);
    expect(T.shinL).toBeGreaterThan(1.8);
  });

  it('la main va à la bouche pour siffler, puis la quitte', () => {
    expect(mainBouche(null)).toBe(0);
    expect(mainBouche({ phase: 'chute', u: 0.9 })).toBe(0);
    expect(mainBouche({ phase: 'siffle', u: 0.5 })).toBe(1);
    expect(mainBouche({ phase: 'plonge', u: 0.4 })).toBe(0);
  });
});

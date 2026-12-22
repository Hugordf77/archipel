// La course dans les virages : corps mené par la tête (virage.js), pieds plantés (pasPoses.js), demi-tour, allure en courbe.
// Les parcours sont ceux des mesures et des planches (scripts/rendu/parcours_course.js), joués par le vrai Player.
import { describe, it, expect, afterAll } from 'vitest';
import { VIRAGE, serrage, fouleeVirage, creerVirage, pasVirage } from '../src/entities/locomotion/virage.js';
import { hauteurCheville, avanceCheville, PasPoses } from '../src/entities/locomotion/pasPoses.js';
import { CHEVILLE } from '../src/entities/locomotion/course.js';
import { rejouer, PARCOURS } from '../scripts/rendu/parcours_course.js';
import { Coureur } from '../scripts/rendu/coureur.js';
import { setGroundProvider, setObstacles } from '../src/world/navigation.js';

const tour = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// rejoue un parcours avec le squelette : glissement (m) de chaque appui, pied le plus enfoncé, plus grand à-coup d'os
function mesurer(nom, opts) {
  const c = new Coureur();
  const r = { appuis: [], fond: 0, acoup: 0, fini: true };
  const g = { 1: null, [-1]: null };
  rejouer(nom, (p, t, dt) => {
    const o = c.image(p, dt);
    for (const b of c.rig.bones) if (!Number.isFinite(b.quaternion.x + b.quaternion.w)) r.fini = false;
    if (t < PARCOURS[nom].de) return;
    r.acoup = Math.max(r.acoup, o.acoup);
    for (const k of [1, -1]) {
      const q = o.pieds[k];
      r.fond = Math.max(r.fond, -q.bas);
      const glisse = p.loco.state === 'SKID' || p.loco.state === 'PIVOT';
      if (q.touche && q.glisse != null && !glisse) g[k] = (g[k] || 0) + q.glisse * dt;
      else if (g[k] != null) {
        r.appuis.push(g[k]);
        g[k] = null;
      }
    }
  }, opts);
  r.moyen = r.appuis.reduce((a, b) => a + b, 0) / Math.max(1, r.appuis.length);
  return r;
}

afterAll(() => {
  setObstacles([]);
  setGroundProvider(null);
});

describe('le corps dans le virage', () => {
  it('la tête part la première, puis les épaules, puis le bassin, sans dépasser', () => {
    const V = creerVirage();
    const p = { inputAngle: 1, omega: 0, bank: 0, bankVel: 0, aLat: 0, grounded: true };
    const but = VIRAGE.vise;
    const a = {};
    for (let i = 1; i <= 120; i++) {
      pasVirage(V, p, 1 / 120);
      const parts = { tete: V.tete / but, epaules: V.epaules / (but * VIRAGE.partEpaules), bassin: V.bassin / (but * VIRAGE.partBassin) };
      for (const n in parts) {
        expect(parts[n]).toBeLessThanOrEqual(1.0001);
        if (parts[n] > 0.5) a[n] ??= i;
      }
    }
    expect(a.tete).toBeLessThan(a.epaules);
    expect(a.epaules).toBeLessThan(a.bassin);
    expect(a.tete / 120).toBeLessThan(0.13); // réactif : la tête est à mi-chemin en ≈ 0,1 s
  });

  it('même résultat à 30, 60 et 144 images par seconde', () => {
    const fin = (hz) => {
      const V = creerVirage();
      for (let i = 0; i < hz * 0.5; i++) pasVirage(V, { inputAngle: -0.8, omega: -1, grounded: true }, 1 / hz);
      return V;
    };
    const r = fin(144);
    for (const hz of [30, 60]) for (const n of ['tete', 'epaules', 'bassin']) expect(fin(hz)[n]).toBeCloseTo(r[n], 6);
  });

  it('au demi-tour, la tête ne traverse pas quand la direction passe par 180°', () => {
    const V = creerVirage();
    for (let i = 0; i < 40; i++) {
      pasVirage(V, { inputAngle: i % 2 ? Math.PI - 0.02 : -Math.PI + 0.02, grounded: true, omega: 0 }, 1 / 60);
      if (i > 0) expect(V.tete * V.t.x).toBeGreaterThanOrEqual(0);
    }
    expect(Math.abs(V.tete)).toBeGreaterThan(0.9);
  });

  it('la foulée se resserre avec la force du virage, jamais en ligne droite', () => {
    expect(fouleeVirage(0)).toBe(1);
    expect(fouleeVirage(3)).toBe(1);
    expect(fouleeVirage(-20)).toBeCloseTo(1 - VIRAGE.foulee, 6);
    expect(serrage(8)).toBeGreaterThan(serrage(6));
    expect(serrage(-8)).toBe(serrage(8));
  });
});

describe('les pieds plantés', () => {
  it('la cheville reste au-dessus du sol quand la semelle bascule', () => {
    expect(hauteurCheville(0)).toBeCloseTo(CHEVILLE, 6);
    expect(avanceCheville(0)).toBeCloseTo(0, 6);
    for (const i of [-0.6, -0.2, 0.3, 0.8]) expect(hauteurCheville(i)).toBeGreaterThan(CHEVILLE * 0.95);
  });

  // m de glissement moyen par appui ; avant ce chantier : 0,15 en course, 0,24 au sprint
  it.each([['droit', 0.02], ['sprint', 0.02], ['montee', 0.06], ['descente', 0.04], ['large', 0.05], ['cercle', 0.09], ['serre', 0.06], ['serreSprint', 0.08], ['zigzag', 0.07]])('%s : les pieds ne glissent pas', (nom, max) => {
    const r = mesurer(nom);
    expect(r.fini).toBe(true);
    expect(r.appuis.length).toBeGreaterThan(1);
    expect(r.moyen).toBeLessThan(max);
    expect(r.fond).toBeLessThan(0.025);
    expect(r.acoup).toBeLessThan(1);
  });

  it.each(['departArret', 'demiTour', 'demiTourSprint', 'allures'])('%s : aucun pied dans le sol, aucun os qui claque', (nom) => {
    const r = mesurer(nom);
    expect(r.fini).toBe(true);
    expect(r.fond).toBeLessThan(0.025);
    expect(r.acoup).toBeLessThan(0.8);
  });

  it('à 30 images par seconde aussi', () => {
    const r = mesurer('serre', { fps: 30 });
    expect(r.fini).toBe(true);
    expect(r.fond).toBeLessThan(0.03);
  });

  it('entrée dans l’eau, bateau, vol : sans instantané, les pieds se décollent sans erreur', () => {
    const c = new Coureur();
    let p0;
    rejouer('droit', (p, t, dt) => {
      if (t < 2) c.image(p, dt);
      p0 = p;
    });
    expect(c.pas.w).toBeGreaterThan(0.9);
    for (let i = 0; i < 60; i++) c.pas.os(1 / 60, null, p0.pos, p0.facing, c.j, null);
    expect(c.pas.w).toBe(0);
    expect(c.pas.actif).toBe(false);
    const neuf = new PasPoses(c.rig);
    expect(() => neuf.os(1 / 60, null, p0.pos, 0, c.j)).not.toThrow();
  });
});

describe('le mouvement ressenti', () => {
  it('demi-tour : freine, pivote d’un seul côté, repart vite', () => {
    const etats = new Set();
    let sens = 0;
    let avant = null;
    let reparti = null;
    rejouer('demiTour', (p, t) => {
      const L = p.loco;
      etats.add(L.state);
      if (L.state === 'PIVOT' && avant != null) {
        const d = tour(p.facing - avant);
        if (Math.abs(d) > 1e-4) {
          if (sens) expect(Math.sign(d)).toBe(sens);
          sens = Math.sign(d);
        }
      }
      avant = p.facing;
      if (t > 1.5 && reparti == null && Math.abs(tour(p.facing - Math.PI)) < 0.1 && p.actualSpeed > 3) reparti = t - 1.5;
    });
    expect(etats.has('SKID') && etats.has('PIVOT')).toBe(true);
    expect(reparti).toBeLessThan(0.6);
  });

  it('courbe tenue : un peu moins vite en course, à peine, et la ligne droite garde sa vitesse', () => {
    const v = (nom) => {
      let s = 0;
      let n = 0;
      rejouer(nom, (p, t) => {
        if (t > PARCOURS[nom].dur - 1) {
          s += p.actualSpeed;
          n++;
        }
      });
      return s / n;
    };
    const droit = v('droit');
    const cercle = v('cercle');
    expect(cercle).toBeLessThan(droit * 0.98);
    expect(cercle).toBeGreaterThan(droit * 0.88);
  });
});

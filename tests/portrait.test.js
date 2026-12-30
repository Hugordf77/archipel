// Gros plan au ralenti sur un coup puissant (gameplay/portrait.js)
import { describe, expect, it } from 'vitest';
import { PORTRAIT, Portrait, elanPuissant, laisse } from '../src/gameplay/portrait.js';
import { createMotor } from '../src/entities/locomotion/motor.js';

const monter = () => {
  const m = createMotor();
  const g = {
    player: { motor: m, facing: 0 },
    buffle: { enCombat: true, x: 0, z: 2, cerveau: { etat: 'combat', geste: null } },
    verrou: { pris: true, d: 1.6 },
    locoFx: { shakeOn: true },
    ui: { panelOpen: false },
  };
  const p = new Portrait(g);
  g.arme = (coup, t = 0.02) => Object.assign(m, { state: 'SLASH', coup, t, coupId: m.coupId + 1 });
  // un duel déjà bien engagé
  g.engager = () => {
    m.state = 'GUARD';
    for (let t = 0; t < PORTRAIT.repos + 1; t += 1 / 60) p.update(1 / 60);
    for (let i = 0; i < PORTRAIT.coups; i++) p.porte();
  };
  return { g, m, p };
};

describe('gros plan', () => {
  it('attend que le duel soit engagé, puis un coup puissant à l’élan', () => {
    const { g, p } = monter();
    for (let i = 0; i < 9; i++) p.porte();
    g.arme(4);
    p.update(1 / 60);
    expect(p.actif).toBe(false);
    g.engager();
    for (const coup of [1, 2, 3, 7]) {
      g.arme(coup);
      p.update(1 / 60);
      expect(p.actif, `coup ${coup}`).toBe(false);
    }
    g.arme(4);
    p.update(1 / 60);
    expect(p.actif).toBe(true);
  });
  it('dure moins d’une seconde à l’écran, puis se fait attendre', () => {
    for (const coup of [4, 6]) {
      const { g, m, p } = monter();
      g.engager();
      g.arme(coup);
      p.update(0);
      let ecran = 0;
      while (p.actif && ecran < 3) {
        const dt = p.rythme(1 / 60) / 60;
        m.t += dt;
        p.update(dt);
        ecran += 1 / 60;
      }
      expect(ecran).toBeGreaterThan(0.6);
      expect(ecran).toBeLessThan(1.05);
      for (let i = 0; i < 9; i++) p.porte();
      g.arme(4);
      p.update(1 / 60);
      expect(p.actif).toBe(false);
    }
  });
  it('jamais quand l’ennemi va frapper, hors de portée, ni en « Caméra stable » ; coupé s’il est touché', () => {
    expect(laisse({ t: 0.5, actif: [0.7, 0.9] })).toBe(false);
    expect(laisse({ t: 0.8, actif: [0.7, 0.9] })).toBe(false);
    expect(laisse({ t: 1, actif: [0.7, 0.9] })).toBe(true);
    const cas = [(g) => (g.buffle.cerveau.geste = { t: 0.5, actif: [0.7, 0.9] }), (g) => (g.verrou.d = 4), (g) => (g.locoFx.shakeOn = false)];
    for (const f of cas) {
      const { g, p } = monter();
      g.engager();
      f(g);
      g.arme(4);
      p.update(1 / 60);
      expect(p.actif).toBe(false);
    }
    const { g, m, p } = monter();
    g.engager();
    g.arme(4);
    p.update(1 / 60);
    m.coupId++;
    p.update(1 / 60);
    expect(p.actif).toBe(false);
    expect(g.verrou.cache).toBe(false);
  });
  it('un coup déjà parti n’ouvre plus le plan', () => {
    const { g, m } = monter();
    g.arme(4, 0.15);
    expect(elanPuissant(m)).toBe(0);
  });
});

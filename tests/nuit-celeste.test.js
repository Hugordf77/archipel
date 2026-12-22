// Nuit céleste : l'aurore ne vient que la nuit noire, par ciel sec, sans jamais s'éteindre d'elle-même ; les grandes
// galaxies sont bien placées sur la voûte et la plus grande reste levée toute la nuit.
import { describe, it, expect } from 'vitest';
import { forceAurore, QUALITE_AURORES } from '../src/world/env/nuitCeleste.js';
import { GALAXIES, POLE, versVoute } from '../src/world/env/voute.js';
import { CIEL, QUALITY, PASSES } from '../src/render/Pipeline.js';

describe('aurores boréales', () => {
  it('sont absentes le jour et au crépuscule, présentes toute la nuit', () => {
    for (const t of [0, 50, 333, 4000]) {
      expect(forceAurore(0, 0, t)).toBe(0);
      expect(forceAurore(0.4, 0, t)).toBe(0);
      expect(forceAurore(1, 0, t)).toBeGreaterThan(0.55);
      expect(forceAurore(1, 0, t)).toBeLessThanOrEqual(1.0001);
    }
  });
  it('disparaissent sous la pluie', () => {
    expect(forceAurore(1, 1, 10)).toBe(0);
    expect(forceAurore(1, 0.4, 10)).toBeLessThan(forceAurore(1, 0, 10));
  });
  it('ont un réglage, une valeur par qualité et des bandes entières', () => {
    expect(CIEL).toContain('aurores');
    expect(PASSES.aurores.reglage).toBe('aurores');
    for (const [nom, q] of Object.entries(QUALITY)) {
      expect(q.ciel.aurores, nom).toBe(1);
      expect(QUALITE_AURORES[nom].l % QUALITE_AURORES[nom].bandes, nom).toBe(0);
    }
  });
});

describe('grandes galaxies', () => {
  it('ont des directions unitaires, le nord à la hauteur du pôle étant le pôle céleste', () => {
    for (const g of GALAXIES) expect(Math.hypot(...versVoute(g.az, g.el))).toBeCloseTo(1, 6);
    const p = versVoute(0, (Math.asin(POLE[1]) * 180) / Math.PI);
    expect(p[1]).toBeCloseTo(1, 6);
  });
  it('gardent la plus grande levée toute la nuit', () => {
    const g = GALAXIES.reduce((a, b) => (b.rayon > a.rayon ? b : a));
    const v = versVoute(g.az, g.el);
    // hauteur sur l'horizon quand la voûte a tourné de th autour du pôle (sky.js, tourneVoute)
    const s = POLE[1];
    const c = -POLE[2];
    for (let h = 20; h <= 29; h += 0.5) {
      const th = (h / 24) * Math.PI * 2;
      const e1 = [Math.cos(th), c * Math.sin(th), s * Math.sin(th)];
      const e3 = [-Math.sin(th), c * Math.cos(th), s * Math.cos(th)];
      const y = v[0] * e1[1] + v[1] * s + v[2] * e3[1];
      expect((Math.asin(y) * 180) / Math.PI, `${h} h`).toBeGreaterThan(8);
    }
  });
});

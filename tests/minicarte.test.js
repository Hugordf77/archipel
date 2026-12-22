// Mini-carte : flèche, repères ramenés au bord, couleurs du fond, réglage.
import { describe, expect, it } from 'vitest';
import { ECHELLES, placer, rotationCap } from '../src/ui/minimap.js';
import { couleurMer, couleurTerre } from '../src/ui/carteFond.js';
import { createDefaultState, migrate } from '../src/core/state.js';

describe('mini-carte', () => {
  it('la flèche pointe où va le joueur : nord en haut, est à droite', () => {
    const pointe = (cap) => [Math.sin(rotationCap(cap)), -Math.cos(rotationCap(cap))].map((v) => Math.round(v) + 0);
    expect(pointe(Math.PI)).toEqual([0, -1]); // vers −Z, le nord
    expect(pointe(0)).toEqual([0, 1]);
    expect(pointe(Math.PI / 2)).toEqual([1, 0]); // vers +X, l'est
  });

  it('un repère proche est à sa place ; un repère lointain va au bord, ou disparaît', () => {
    expect(placer(40, -20, 2, 80)).toEqual({ x: 20, y: -10, bord: false });
    expect(placer(4000, 0, 2, 80)).toBe(null);
    expect(placer(0, -4000, 2, 80, true)).toEqual({ x: 0, y: -80, bord: true });
    expect(ECHELLES.pied).toBeLessThan(ECHELLES.mer);
    expect(ECHELLES.mer).toBeLessThan(ECHELLES.vol);
  });

  it('la mer fonce avec la profondeur, sans saut', () => {
    const clarte = (c) => c[0] + c[1] + c[2];
    let avant = couleurMer(-0.3);
    for (let h = -0.4; h > -20; h -= 0.1) {
      const c = couleurMer(h);
      expect(clarte(c)).toBeLessThanOrEqual(clarte(avant) + 1e-6);
      expect(clarte(avant) - clarte(c)).toBeLessThan(25);
      avant = c;
    }
  });

  it('sable sur la rive, herbe au-dessus, roche sur la pente, neige au sommet', () => {
    const pal = { sable: [1, 0, 0], herbe: [2, 0, 0], herbe2: [2, 0, 0], roche: [3, 0, 0], neige: [4, 0, 0] };
    expect(couleurTerre(0.2, 0, pal)[0]).toBe(1);
    expect(couleurTerre(4, 0, pal)[0]).toBe(2);
    expect(couleurTerre(4, 2, pal)[0]).toBe(3);
    expect(couleurTerre(120, 0, pal, 80)[0]).toBe(4);
  });

  it('affichée par défaut, aussi pour une ancienne sauvegarde ; le choix du joueur est gardé', () => {
    expect(createDefaultState().settings.minicarte).toBe(true);
    expect(migrate({ settings: { hud: 'epure' } }).settings.minicarte).toBe(true);
    expect(migrate({ settings: { minicarte: false } }).settings.minicarte).toBe(false);
  });
});

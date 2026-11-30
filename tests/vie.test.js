import { describe, it, expect } from 'vitest';
import { Vie, VIE, degatsChute, vieValide } from '../src/gameplay/Vie.js';
import { createDefaultState, migrate } from '../src/core/state.js';

// Jeu minimal : un joueur dont on pilote la hauteur du moteur et l'état au sol
function jeu() {
  const regles = [];
  const g = {
    state: { vie: undefined },
    player: { pos: { x: 0, y: 0, z: 0 }, motor: { y: 0 }, loco: { grounded: true, state: 'IDLE' }, swimming: false, facing: 0 },
    ui: { coeurs: { regler: (pv, max, d) => regles.push([pv, max, d]), montrer() {} }, toast() {} },
    fade: { classList: { add() {}, remove() {} } },
    markDirty() {},
    reposer(x, y, z) {
      Object.assign(g.player.pos, { x, y, z });
    },
  };
  return { g, regles };
}

// Chute de `haut` mètres : décollage, sommet, atterrissage (événement du moteur)
function chute(vie, g, haut) {
  const P = g.player;
  P.loco.grounded = false;
  P.loco.state = 'FALL';
  for (const y of [haut, haut * 0.5, 0.2]) {
    P.motor.y = y;
    vie.update(1 / 60);
  }
  P.loco.grounded = true;
  P.loco.state = 'LAND';
  P.motor.y = 0;
  vie.evenement({ type: 'land', y: 0, impact: 22 });
  vie.update(1 / 60);
}

describe('vie du joueur', () => {
  it('chutes : rien sous 5 m, puis un demi-cœur par 2,5 m', () => {
    expect(degatsChute(1)).toBe(0);
    expect(degatsChute(VIE.chuteSure)).toBe(0);
    expect(degatsChute(5.1)).toBe(1);
    expect(degatsChute(10)).toBe(3);
    expect(degatsChute(30)).toBe(11);
  });

  it('sauvegarde : bornée, pleine si absente ou à zéro', () => {
    expect(vieValide(undefined)).toEqual({ coeurs: 5, pv: 10 });
    expect(vieValide({ coeurs: 5, pv: 99 })).toEqual({ coeurs: 5, pv: 10 });
    expect(vieValide({ coeurs: 5, pv: 0 })).toEqual({ coeurs: 5, pv: 10 });
    expect(vieValide({ coeurs: 3, pv: 4 })).toEqual({ coeurs: 3, pv: 4 });
    expect(createDefaultState().vie).toEqual({ coeurs: 5, pv: 10 });
    expect(createDefaultState().settings.hud).toBe('epure');
    // ancienne sauvegarde : interface épurée par défaut
    expect(migrate({ settings: { quality: 'high' } }).settings.hud).toBe('epure');
  });

  it('une chute lourde retire des demi-cœurs, un petit saut rien', () => {
    const { g, regles } = jeu();
    const vie = new Vie(g);
    chute(vie, g, 1.2);
    expect(vie.pv).toBe(10);
    chute(vie, g, 10);
    expect(vie.pv).toBe(7);
    expect(regles.at(-1)).toEqual([7, 10, -3]);
  });

  it('regain lent après quelques secondes sans coup', () => {
    const { g } = jeu();
    const vie = new Vie(g);
    chute(vie, g, 10);
    for (let t = 0; t < VIE.regainApres + VIE.regainPas + 0.5; t += 0.1) vie.update(0.1);
    expect(vie.pv).toBe(8);
  });

  it('pas de dégâts en mode Création ni dans l\'eau', () => {
    const { g } = jeu();
    const vie = new Vie(g);
    g.creation = { actif: true };
    chute(vie, g, 30);
    expect(vie.pv).toBe(10);
    g.creation.actif = false;
    g.player.swimming = true;
    chute(vie, g, 30);
    expect(vie.pv).toBe(10);
  });
});

// Ce que le buffle fait au joueur : la prise par les chevilles (entities/combat/fracas.js), le coup encaissé debout, la douleur
import { describe, expect, it } from 'vitest';
import { corpsTenu, FRACAS } from '../src/entities/combat/fracas.js';
import { renverse } from '../src/entities/combat/adversaire.js';
import { attraperMotor, createMotor, projeterMotor, stepMotor, toucherMotor } from '../src/entities/locomotion/motor.js';
import { TECHNIQUES } from '../src/entities/buffle/gestes.js';
import { douleur } from '../src/gameplay/Vie.js';
import { modele, nouveauBuffle } from './aides/duel.js';

const plat = { surface: 'grass', slopeX: 0, slopeZ: 0, ground: () => 0, sweep: (m, dx, dz, r, o) => Object.assign(o, { x: m.x + dx, z: m.z + dz, hit: false, frac: 1, trip: false }) };
const REPOS = { dirX: 0, dirZ: 0, mag: 0, sprint: false, walk: false, jump: false, jumpHeld: false, roll: false, noSkid: false, swim: false, speed: 0, attack: false, guard: true, armed: true };
const pas = (m, n, I = {}) => { for (let i = 0; i < n; i++) stepMotor(m, { ...REPOS, ...I }, plat, 1 / 60); };

describe('la prise par les chevilles', () => {
  it('coûte ce que coûtait la prise, ni plus ni moins', () => {
    expect(FRACAS.ordres.reduce((s, o) => s + o[2], 0)).toBe(TECHNIQUES.empoigne.degats);
  });

  it('le corps tourne sans saut et ne passe jamais sous le sol', () => {
    const avant = [0, 0, 0];
    const d = [0, 0, 0];
    for (const main of [0.3, 0.7, 1.5, 3]) {
      corpsTenu(0, main, avant);
      for (let t = 1 / 120; t < 2.4; t += 1 / 120) {
        corpsTenu(t, main, d);
        expect(Math.hypot(...d)).toBeCloseTo(1, 5);
        expect(main + d[1] * FRACAS.taille).toBeGreaterThan(FRACAS.epais - 0.03);
        const angle = Math.acos(Math.min(1, d[0] * avant[0] + d[1] * avant[1] + d[2] * avant[2]));
        expect(angle * 120, `à ${t.toFixed(2)} s`).toBeLessThan(32); // rad/s
        for (let k = 0; k < 3; k++) avant[k] = d[k];
      }
    }
  });

  it('à chaque choc, sa main est basse et la tête du joueur touche le sol', async () => {
    const B = nouveauBuffle(await modele());
    B.cerveau.etat = 'combat';
    const loin = { x: B.x, y: B.y, z: B.z + 1.2 };
    for (let i = 0; i < 30; i++) B.update(loin, 1 / 60, false, null, 'PRIS', true);
    B.cerveau.subir('fracas');
    const chocs = FRACAS.ordres.filter((o) => /choc|fracas/.test(o[1])).map((o) => o[0]);
    const o = [0, 0, 0];
    let k = 0;
    for (let i = 0; i < 200 && k < chocs.length; i++) {
      B.update(loin, 1 / 60, false, null, 'PRIS', true);
      if (B.cerveau.geste?.nom !== 'fracas' || B.cerveau.geste.t < chocs[k]) continue;
      B.partie('main', o);
      const d = corpsTenu(B.cerveau.geste.t, o[1] - B.y, [0, 0, 0]);
      expect(o[1] - B.y, `main au choc ${k}`).toBeLessThan(1.05);
      expect(o[1] - B.y + d[1] * FRACAS.taille, `tête au choc ${k}`).toBeLessThan(0.6);
      k++;
    }
    expect(k).toBe(3);
  });

  it('pris, aucun bouton ne le libère ; oublié, il retombe ; jeté, il se relève', () => {
    const m = createMotor();
    attraperMotor(m);
    pas(m, 120, { jump: true, attack: true, roll: true, dirX: 1, mag: 1 });
    expect(m.state).toBe('PRIS');
    expect(m.invincible).toBe(true);
    projeterMotor(m, 0, 1, FRACAS.jet.v, FRACAS.jet.vy, 0.5);
    expect(m.state).toBe('TRIP');
    pas(m, 60 * 8);
    expect(['IDLE', 'GUARD']).toContain(m.state);
    attraperMotor(m);
    pas(m, 60 * 6);
    expect(m.state).not.toBe('PRIS');
  });
});

describe('le coup encaissé debout', () => {
  it('un coup moyen le fait reculer sans tomber, intouchable, puis il reprend la main', () => {
    const m = createMotor();
    pas(m, 5);
    expect(renverse(m, { lourd: false, degats: 2 })).toBe(false);
    toucherMotor(m, 0, -1, 0.6);
    pas(m, 3);
    expect(m.state).toBe('TOUCHE');
    expect(m.invincible).toBe(true);
    pas(m, 90);
    expect(m.state).toBe('GUARD');
    expect(m.z).toBeLessThan(-0.2);
    expect(m.z).toBeGreaterThan(-2);
  });

  it('un coup lourd, ou un second coup dans la foulée, le met à terre', () => {
    const m = createMotor();
    pas(m, 5);
    expect(renverse(m, { lourd: true, degats: 2 })).toBe(true);
    toucherMotor(m, 0, -1, 0.6);
    pas(m, 40);
    expect(renverse(m, { lourd: false, degats: 2 })).toBe(true);
  });

  it('la douleur suit la vie perdue et le dernier coup', () => {
    expect(douleur(10, 10, 99)).toBe(0);
    expect(douleur(10, 10, 0)).toBeGreaterThan(0.5);
    expect(douleur(1, 10, 99)).toBeGreaterThan(0.8);
    expect(douleur(1, 10, 99)).toBeLessThanOrEqual(1);
  });
});

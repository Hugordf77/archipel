// Jupe et robe en vrai tissu (chantier « cheveux et vêtements vivants », étape B1, 28/11/2026) : solveur commun
// (entities/character/tissuSim.js) et jupe simulée (jupeTissu.js). Le tissu ne traverse jamais les jambes, reste
// calme au repos (pas de tremblement), garde la forme de la jupe dessinée, donne le même mouvement à toute
// cadence d'image, et la bascule tissus rend la jupe d'origine.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installCanvasStub } from './helpers/canvas.js';
import { defaultAvatar } from '../src/entities/character/avatar.js';
import { creerTissu, pasTissuSim, poserCapsule } from '../src/entities/character/tissuSim.js';
import { B } from '../src/models/personnage/index.js';
import { PERSO, reglerPerso } from '../src/entities/character/reglagesPerso.js';

installCanvasStub();

const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
// anneau évasé de 12 colonnes, 5 lignes (taille à 1 m, ourlet 32 cm plus bas)
function anneau() {
  const repos = [];
  for (let l = 0; l < 5; l++) {
    for (let c = 0; c < 12; c++) {
      const a = (c / 12) * Math.PI * 2;
      const r = 0.17 + l * 0.012;
      repos.push(Math.sin(a) * r, 1 - l * 0.08, Math.cos(a) * r);
    }
  }
  return creerTissu(repos, 5, 12, { anneau: true, rappel: [0, 0.07, 0.04, 0.028, 0.02], capsules: 1 });
}
const M = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

describe('solveur de tissu (tissuSim)', () => {
  it('reste calme au repos, sans vent : plus rien ne bouge après 2 s, près de sa forme', () => {
    const t = anneau();
    poserCapsule(t, 0, 0, 0, 0, 0, 0, 0, 0);
    let mouv = 0;
    for (let i = 0; i < 240; i++) {
      const avant = Float32Array.from(t.p);
      pasTissuSim(t, ID, [0, 0, 0], i / 60, 1 / 60);
      if (i >= 120) for (let k = 0; k < t.p.length; k++) mouv = Math.max(mouv, Math.abs(t.p[k] - avant[k]));
    }
    expect(mouv).toBeLessThan(1e-4);
    let ecart = 0;
    for (let k = 0; k < t.p.length; k++) ecart = Math.max(ecart, Math.abs(t.p[k] - t.repos[k]));
    expect(ecart).toBeLessThan(0.03);
  });

  it('même mouvement à 30, 60 et 144 images par seconde (pas fixe)', () => {
    const fin = (fps) => {
      const t = anneau();
      const n = Math.round(fps * 1.5);
      for (let i = 0; i <= n; i++) {
        const s = i / fps;
        // départ de course : 0 → 6 m/s en 0,5 s, puis arrêt
        const x = s < 0.5 ? 6 * s * s : s < 1 ? 1.5 + 6 * (s - 0.5) : 4.5;
        pasTissuSim(t, M(x, 0, 0), [3, 0, 1], s, i ? 1 / fps : 0);
      }
      return t.p;
    };
    const a = fin(60);
    for (const fps of [30, 144]) {
      const b = fin(fps);
      let d = 0;
      for (let k = 0; k < a.length; k++) d = Math.max(d, Math.abs(a[k] - b[k]));
      expect(d, `${fps} i/s`).toBeLessThan(0.02);
    }
  });

  it('une capsule qui balaie l’anneau (une jambe) ne le traverse jamais', () => {
    const t = anneau();
    for (let i = 0; i < 180; i++) {
      // jambe : de la taille vers l'avant et le bas, qui balance de ± 0,6 rad
      const a = Math.sin(i / 10) * 0.6;
      const ax = 0.08;
      const bx = ax;
      const by = 1 - 0.45 * Math.cos(a);
      const bz = 0.45 * Math.sin(a);
      poserCapsule(t, 0, ax, 1, 0, bx, by, bz, 0.07);
      pasTissuSim(t, ID, [0, 0, 0], i / 60, 1 / 60);
      for (let k = 12; k < t.n; k++) {
        const [px, py, pz] = [t.p[k * 3], t.p[k * 3 + 1], t.p[k * 3 + 2]];
        const ex = bx - ax;
        const ey = by - 1;
        const ez = bz;
        const s = Math.min(1, Math.max(0, ((px - ax) * ex + (py - 1) * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)));
        const d = Math.hypot(px - ax - ex * s, py - 1 - ey * s, pz - ez * s);
        expect(d).toBeGreaterThan(0.07 - 1e-4);
      }
    }
  });
});

describe('jupe et robe simulées sur le personnage (jupeTissu)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    reglerPerso('tissus', null);
  });

  async function perso(over) {
    let graine = 4242;
    vi.spyOn(Math, 'random').mockImplementation(() => (graine = (graine * 16807) % 2147483647) / 2147483647);
    let ms = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (ms += 1000 / 60));
    const { Character } = await import('../src/entities/character/Character.js');
    return new Character({ ...defaultAvatar(), ...over });
  }

  // distance (rapportée au rayon) de chaque particule libre et de chaque sommet dessiné aux capsules des jambes
  function dansLesJambes(ch) {
    const t = ch.jupe.tissu;
    const pts = [];
    for (let k = t.colonnes; k < t.n; k++) pts.push([t.p[k * 3], t.p[k * 3 + 1], t.p[k * 3 + 2], 'particule']);
    const pos = ch.jupe.mesh.geometry.attributes.position;
    const Mw = ch.mesh.matrixWorld.elements;
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      pts.push([Mw[0] * x + Mw[4] * y + Mw[8] * z + Mw[12], Mw[1] * x + Mw[5] * y + Mw[9] * z + Mw[13], Mw[2] * x + Mw[6] * y + Mw[10] * z + Mw[14], 'sommet']);
    }
    const pire = { particule: Infinity, sommet: Infinity };
    for (let c = 0; c < t.nCaps; c++) {
      const [ax, ay, az, bx, by, bz, r] = t.caps.slice(c * 7, c * 7 + 7);
      const ex = bx - ax;
      const ey = by - ay;
      const ez = bz - az;
      const ee = ex * ex + ey * ey + ez * ez;
      for (const [px, py, pz, k] of pts) {
        const s = Math.min(1, Math.max(0, ((px - ax) * ex + (py - ay) * ey + (pz - az) * ez) / ee));
        pire[k] = Math.min(pire[k], Math.hypot(px - ax - ex * s, py - ay - ey * s, pz - az - ez * s) / r);
      }
    }
    return pire;
  }

  for (const over of [{ bottom: 'jupe' }, { top: 'robe' }]) {
    const nom = over.bottom || over.top;
    it(`${nom} : remplace la jupe rigide, garde sa forme au repos et ne tremble pas`, async () => {
      const ch = await perso(over);
      expect(ch.jupe).toBeTruthy();
      const { U } = await import('../src/core/globals.js');
      const force = U.uWindStrength.value;
      U.uWindStrength.value = 0;
      ch.repos = null; // la jupe dessinée est celle du corps droit : sans la pose de repos (locomotion/repos.js)
      let mouv = 0;
      const pos = ch.jupe.mesh.geometry.attributes.position;
      for (let i = 0; i < 240; i++) {
        const avant = Float32Array.from(pos.array);
        ch.update(1 / 60, 0, null);
        if (i >= 180) for (let k = 0; k < pos.array.length; k++) mouv = Math.max(mouv, Math.abs(pos.array[k] - avant[k]));
      }
      U.uWindStrength.value = force;
      expect(ch.bones[B.SKIRT].scale.x).toBeLessThan(1e-3);
      // forme : chaque sommet dessiné à moins de 2,5 cm de la jupe d'origine (brise minimale et poids compris)
      let ecart = 0;
      for (let k = 0; k < pos.array.length; k++) ecart = Math.max(ecart, Math.abs(pos.array[k] - ch.jupe.reposV[k]));
      console.info(`${nom} au repos : écart à la jupe dessinée ${(ecart * 100).toFixed(2)} cm, mouvement par image ${(mouv * 1000).toFixed(3)} mm`);
      expect(ecart).toBeLessThan(0.025);
      // calme : la respiration et la brise minimale bougent le bassin, mais rien ne vibre (< 1 mm par image)
      expect(mouv).toBeLessThan(0.001);
    });

    it(`${nom} : ne traverse pas les jambes en course, au saut, au demi-tour et en culbute`, async () => {
      const ch = await perso(over);
      let pire = { particule: Infinity, sommet: Infinity };
      const garde = () => {
        const p = dansLesJambes(ch);
        pire = { particule: Math.min(pire.particule, p.particule), sommet: Math.min(pire.sommet, p.sommet) };
      };
      const r = ch.root;
      // course : départ, pleine vitesse, arrêt brusque
      ch.setPose('run');
      let v = 0;
      for (let i = 0; i < 150; i++) {
        v = i < 30 ? i * 0.25 : i < 120 ? 7.5 : Math.max(0, v - 0.5);
        r.position.z += v / 60;
        ch.update(1 / 60, v > 0.1 ? 1 : 0, null);
        garde();
      }
      // saut : montée, chute libre, réception
      ch.setPose('freefall');
      let vy = 5;
      for (let i = 0; i < 70; i++) {
        vy -= 9.8 / 60;
        r.position.y = Math.max(0, r.position.y + vy / 60);
        ch.update(1 / 60, 0, null);
        garde();
      }
      ch.setPose('idle');
      // demi-tour sur place, puis culbute (le corps fait un tour complet en 0,6 s, plus brutal qu'une roulade)
      for (let i = 0; i < 40; i++) {
        r.rotation.y += Math.PI / 40;
        ch.update(1 / 60, 0, null);
        garde();
      }
      for (let i = 0; i < 36; i++) {
        r.rotation.x = (i / 36) * Math.PI * 2;
        ch.update(1 / 60, 0, null);
        garde();
      }
      r.rotation.x = 0;
      for (let i = 0; i < 60; i++) {
        ch.update(1 / 60, 0, null);
        garde();
      }
      console.info(`${nom} : distance la plus courte aux jambes, en rayons de capsule : particules ${pire.particule.toFixed(3)}, sommets ${pire.sommet.toFixed(3)}`);
      expect(pire.particule).toBeGreaterThan(0.999);
      // les sommets dessinés aussi (poussés hors des capsules : une jambe peut passer entre deux colonnes)
      expect(pire.sommet).toBeGreaterThan(0.999);
      for (const x of ch.jupe.tissu.p) expect(Number.isFinite(x)).toBe(true);
    });
  }

  it('la bascule tissus rend la jupe dessinée (pendule d’origine), puis la reprend', async () => {
    const ch = await perso({ bottom: 'jupe' });
    reglerPerso('tissus', 0);
    ch.update(1 / 60, 0, null);
    expect(ch.jupe).toBeNull();
    expect(ch.bones[B.SKIRT].scale.x).toBe(1);
    reglerPerso('tissus', 1);
    ch.update(1 / 60, 0, null);
    expect(ch.jupe).toBeTruthy();
    expect(PERSO.tissus).toBe(1);
  });

  it('un avatar sans jupe ni robe n’a pas de tissu simulé', async () => {
    const ch = await perso({});
    expect(ch.jupe ?? null).toBeNull();
  });
});

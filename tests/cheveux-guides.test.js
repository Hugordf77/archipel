// Mèches guides de la coupe PER-026 (chantier « cheveux et vêtements vivants », étape A1, 28/11/2026) : chaque
// sommet d'une mèche porte sa place sur sa mèche (coupes/index.js, MECHE_CODE ; aSway = 3 + index + t, aTint = u)
// et le shader (render/shaders/cheveux.js) en tire la tangente de la courbe de la mèche. Contrainte du chantier :
// le détail s'ajoute DANS l'enveloppe de la coupe, sans la changer : boîtes des groupes à 1 cm au plus de
// l'état des lieux (chv0), place des sommets cohérente avec la mèche guide, tangente égale à la dérivée de la
// courbe, bascules A/B.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';
import { defaultAvatar } from '../src/entities/character/avatar.js';
import { buildAvatarGeometry, versReel, GABARIT } from '../src/models/personnage/index.js';
import { MECHES_LISTE, GROUPES_MECHES, MECHE_CODE, MECHES, ZONES, LAME, mechePoint, mecheTangente, donneesMeches, largeur } from '../src/models/personnage/coupes/index.js';
import { NB_MECHES, CHEVEUX_VERT } from '../src/render/shaders/cheveux.js';
import { PERSO, DEFAUT_PERSO, reglerPerso } from '../src/entities/character/reglagesPerso.js';

installCanvasStub();

// boîtes des groupes de mèches au repos (pose de liaison, m), relevées à l'état des lieux du 28/11/2026, quand le
// corps était à l'échelle 0,88 ; plus grand (planche du 06/12/2026), il monte la tête, coupe inchangée
const MONTE = GABARIT.REST[2][1] * (1 - 0.88 / GABARIT.corps);
const ENVELOPPE = {
  frange: { min: [-0.209, 1.173, 0.024], max: [0.219, 1.389, 0.227] },
  cotes: { min: [-0.327, 1.1, -0.193], max: [0.331, 1.363, 0.063] },
  nuque: { min: [-0.211, 0.991, -0.38], max: [0.211, 1.334, -0.093] },
  dessus: { min: [-0.254, 1.323, -0.32], max: [0.253, 1.431, 0.189] },
  epi: { min: [-0.098, 1.356, -0.179], max: [0.145, 1.537, 0.092] },
};

const decode = (s) => {
  const idx = Math.floor(s - MECHE_CODE.base + MECHE_CODE.eps);
  return { idx, t: s - MECHE_CODE.base - idx };
};

describe('mèches guides : place des sommets', () => {
  const g = buildAvatarGeometry(defaultAvatar());
  const p = g.attributes.position;
  const sw = g.attributes.aSway;
  const ti = g.attributes.aTint;
  const si = g.attributes.skinIndex;

  it('chaque sommet de mèche porte un index valide, t dans [0, 1) et u dans [0, 1], sur l’os de sa zone', () => {
    expect(MECHES_LISTE.length).toBe(NB_MECHES);
    const parMeche = new Array(NB_MECHES).fill(0);
    for (let i = 0; i < p.count; i++) {
      const s = sw.getX(i);
      if (s < MECHE_CODE.base) continue;
      const { idx, t } = decode(s);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(NB_MECHES);
      expect(t).toBeGreaterThanOrEqual(-1e-6);
      expect(t).toBeLessThan(1);
      expect(ti.getX(i)).toBeGreaterThanOrEqual(0);
      expect(ti.getX(i)).toBeLessThanOrEqual(1);
      expect(si.getX(i)).toBe(ZONES[MECHES_LISTE[idx].groupe].bone);
      parMeche[idx]++;
    }
    // une lame : côtés × anneaux × 2 triangles, 3 sommets chacun (l'épi a 8 côtés)
    MECHES_LISTE.forEach(({ groupe }, i) => expect(parMeche[i], `mèche ${i}`).toBe((ZONES[groupe].sides ?? LAME.sides) * LAME.rings * 2 * 3));
  });

  it('chaque sommet est près du point de sa mèche guide à sa place t (dans la largeur et l’épaisseur de la lame)', () => {
    let pire = 0;
    for (let i = 0; i < p.count; i++) {
      const s = sw.getX(i);
      if (s < MECHE_CODE.base) continue;
      const { idx, t } = decode(s);
      const { s: m, groupe } = MECHES_LISTE[idx];
      const q = versReel(ZONES[groupe].bone, mechePoint(m, t).toArray());
      const d = Math.hypot(p.getX(i) - q[0], p.getY(i) - q[1], p.getZ(i) - q[2]);
      // demi-largeur à cette place, épaisseur (au plus 1,4 × aplatissement × demi-largeur), plus 1 mm
      const lim = Math.hypot(m[3] * largeur(m[9], t), m[3] * 1.4 * 0.66) + 0.001;
      pire = Math.max(pire, d / lim);
    }
    expect(pire).toBeLessThan(1);
  });

  it('les boîtes des groupes de mèches restent à 1 cm au plus de l’état des lieux (enveloppe de la coupe)', () => {
    const out = {};
    for (let i = 0; i < p.count; i++) {
      const s = sw.getX(i);
      if (s < MECHE_CODE.base) continue;
      const grp = MECHES_LISTE[decode(s).idx].groupe;
      const b = (out[grp] ||= { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
      const v = [p.getX(i), p.getY(i), p.getZ(i)];
      for (let k = 0; k < 3; k++) {
        b.min[k] = Math.min(b.min[k], v[k]);
        b.max[k] = Math.max(b.max[k], v[k]);
      }
    }
    expect(Object.keys(out).sort()).toEqual([...GROUPES_MECHES].sort());
    for (const [grp, ref] of Object.entries(ENVELOPPE)) {
      for (const m of ['min', 'max']) for (let k = 0; k < 3; k++) expect(Math.abs(out[grp][m][k] - ref[m][k] - (k === 1 ? MONTE : 0)), `${grp}.${m}[${k}]`).toBeLessThanOrEqual(0.01);
    }
  });
});

describe('mèches guides : tangente et données du shader', () => {
  it('mecheTangente est la dérivée de la courbe de la mèche (mechePoint)', () => {
    for (const { s } of MECHES_LISTE) {
      for (const t of [0.05, 0.3, 0.5, 0.8, 0.95]) {
        const h = 1e-4;
        const d = mechePoint(s, t + h).sub(mechePoint(s, t - h)).normalize();
        expect(mecheTangente(s, t).distanceTo(d)).toBeLessThan(1e-3);
      }
    }
  });

  it('la formule du shader (donneesMeches : axe, courbe en S, arc) redonne la tangente', () => {
    const D = donneesMeches();
    expect(D.length).toBe(NB_MECHES * 4);
    expect(CHEVEUX_VERT).toContain('uMeches[NB_MECHES * 4]');
    MECHES_LISTE.forEach(({ s, groupe }, i) => {
      const [m0, m1, m2, m3] = D.slice(i * 4, i * 4 + 4);
      expect(m3[3]).toBe(GROUPES_MECHES.indexOf(groupe));
      for (const t of [0, 0.25, 0.5, 0.75, 0.995]) {
        const T = new THREE.Vector3(m0[0], m0[1], m0[2]).multiplyScalar(m0[3])
          .add(new THREE.Vector3(m1[0], m1[1], m1[2]).multiplyScalar(6 * m1[3] * t * (1 - t)))
          .sub(new THREE.Vector3(m2[0], m2[1], m2[2]).multiplyScalar(2 * m2[3] * t))
          .normalize();
        expect(T.distanceTo(mecheTangente(s, t))).toBeLessThan(1e-5);
      }
    });
  });

  it('la frange est le premier groupe (prototype : détail sur la frange seule)', () => {
    expect(GROUPES_MECHES[0]).toBe('frange');
    expect(MECHES_LISTE.filter(({ groupe }) => groupe === 'frange').length).toBe(MECHES.frange.length);
  });
});

describe('bascules A/B du personnage', () => {
  it('reglerPerso : une valeur, ou null pour la valeur par défaut', () => {
    reglerPerso('cheveux', 0);
    expect(PERSO.cheveux).toBe(0);
    reglerPerso('cheveux', 2);
    expect(PERSO.cheveux).toBe(2);
    reglerPerso('cheveux', null);
    expect(PERSO.cheveux).toBe(DEFAUT_PERSO.cheveux);
    reglerPerso('tissus', 0);
    expect(PERSO.tissus).toBe(0);
    reglerPerso('tissus', undefined);
    expect(PERSO.tissus).toBe(DEFAUT_PERSO.tissus);
  });
});

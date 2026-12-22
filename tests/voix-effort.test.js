// Cris de combat du garçon (src/audio/voixEffort.js) : hauteur d'une voix d'enfant qui crie, pas de saturation, silence à la fin,
// deux voix différentes par cri, et au moins deux cris par coup d'épée.
import { describe, expect, it } from 'vitest';
import { CRIS, CRIS_DU_COUP, crieEffort } from '../src/audio/voixEffort.js';

const F = 24000;
// période la plus ressemblante au milieu de la voyelle (autocorrélation), de 220 à 800 Hz
function hauteur(s, t) {
  const n = Math.round(0.03 * F);
  const i0 = Math.round(t * F);
  const k0 = Math.round(F / 800);
  const c = [];
  for (let k = k0; k <= F / 220; k++) {
    let x = 0;
    for (let i = 0; i < n; i++) x += s[i0 + i] * s[i0 + i + k];
    c.push(x);
  }
  // une voix rauque se répète un peu mieux toutes les deux périodes : on garde la première ressemblance franche
  const seuil = Math.max(...c) * 0.7;
  const p = k0 + c.findIndex((x, i) => x > seuil && x >= (c[i - 1] ?? x) && x >= (c[i + 1] ?? -Infinity));
  return F / p;
}

describe('cris d’effort', () => {
  for (const nom of Object.keys(CRIS)) {
    it(`« ${nom} » : voix d’enfant, sans saturation, finie en silence`, () => {
      const C = CRIS[nom];
      const s = crieEffort(nom, 1, F);
      expect(s.every(Number.isFinite)).toBe(true);
      expect(s.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeCloseTo(C.niveau, 3);
      expect(Math.abs(s[s.length - 1])).toBeLessThan(0.001);
      const f = hauteur(s, C.h + C.duree * 0.35);
      expect(f).toBeGreaterThan(C.f[1] * 0.85);
      expect(f).toBeLessThan(C.f[1] * 1.12);
      expect(crieEffort(nom, 2, F)).not.toEqual(s);
    });
  }

  it('chaque coup a au moins deux cris connus', () => {
    for (const l of Object.values(CRIS_DU_COUP)) {
      expect(l.length).toBeGreaterThan(1);
      for (const n of l) expect(CRIS[n]).toBeDefined();
    }
  });
});

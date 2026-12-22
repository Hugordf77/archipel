// Yeux en volume du joueur (src/entities/character/yeuxVolume.js, src/render/shaders/oeil.js)
import { beforeAll, describe, expect, it } from 'vitest';
import { installCanvasStub } from './helpers/canvas.js';

installCanvasStub();

let Y;
let EYE;
let EXPRESSIONS;
let teteGeometry;
let OEIL_GLSL;
let yeux;

beforeAll(async () => {
  Y = await import('../src/entities/character/yeuxVolume.js');
  ({ EYE, EXPRESSIONS } = await import('../src/entities/character/face.js'));
  ({ teteGeometry } = await import('../src/models/personnage/corps/sculpte.js'));
  ({ OEIL_GLSL } = await import('../src/render/shaders/oeil.js'));
  yeux = new Y.YeuxVolume(teteGeometry());
}, 60000);

const fente = (nom) => {
  yeux.figer(EYE[nom]);
  return yeux.fente();
};
const ouverture = (f, u = 0) => {
  const [h, b] = Y.bordsOeil(u, f);
  return h - b;
};

describe('forme de la fente', () => {
  it('le shader et le JavaScript calculent les mêmes bords', () => {
    // la formule du shader, traduite mot à mot
    const corps = OEIL_GLSL.match(/vec2 bordsOeil\(float u, float cote\) \{([\s\S]*?)\n\}/)[1]
      .replace(/\bfloat /g, 'const ').replace(/\bsqrt\b/g, 'Math.sqrt').replace(/\bmax\b/g, 'Math.max')
      .replace(/return vec2\(([\s\S]*)\);/, 'return [$1];');
    const glsl = new Function('u', 'cote', 'uOeil', 'uPaupiere', 'uPaupiere2', corps);
    for (const nom of Object.keys(EYE)) {
      const f = { ...fente(nom), bas: 0.2 };
      for (const u of [-1, -0.7, -0.2, 0, 0.4, 0.9, 1]) {
        const a = Y.bordsOeil(u, f);
        const b = glsl(u, 1, { w: f.b }, { x: 0, y: f.y0, z: f.k, w: f.fronce }, { x: f.bas, y: 0, z: f.c });
        expect(b[0]).toBeCloseTo(a[0], 9);
        expect(b[1]).toBeCloseTo(a[1], 9);
      }
    }
  });

  it('chaque expression a son ouverture', () => {
    for (const [eye] of Object.values(EXPRESSIONS)) expect(Y.GESTES[eye]).toBeTruthy();
    expect(ouverture(fente('ouverts'))).toBeCloseTo(2 * Y.OEIL.b, 3);
    expect(ouverture(fente('grands'))).toBeGreaterThan(ouverture(fente('ouverts')));
    expect(ouverture(fente('concentre'))).toBeLessThan(ouverture(fente('ouverts')));
    expect(ouverture(fente('effort'))).toBeLessThan(ouverture(fente('concentre')));
    for (const nom of ['fermes', 'joie']) for (const u of [-0.8, 0, 0.8]) expect(Math.abs(ouverture(fente(nom), u))).toBeLessThan(1e-9);
  });

  it('la fente ne se croise jamais, même à mi-course', () => {
    for (const q of Object.values(Y.GESTES)) {
      for (let c = 0; c <= 1; c += 0.05) {
        for (const u of [-0.95, -0.5, 0, 0.5, 0.95]) expect(ouverture({ b: Y.OEIL.b, c, y0: q.y0, k: q.k, fronce: q.fronce }, u)).toBeGreaterThan(-0.004);
      }
    }
  });
});

describe('globes', () => {
  it('restent derrière la peau partout sous les paupières', () => {
    for (let i = -10; i <= 10; i++) {
      for (let j = -10; j <= 10; j++) {
        const dx = (i / 10) * Y.OEIL.a;
        const dy = (j / 10) * Y.OEIL.b;
        if (Math.hypot(i, j) > 10) continue;
        const d = yeux.peau(Y.OEIL.x + dx, Y.OEIL.y + dy) - yeux.globe(dx, dy);
        expect(d).toBeGreaterThan(0.001);
        expect(d).toBeLessThan(0.02);
      }
    }
  });

  it('les normales regardent vers l\'avant, des deux côtés', () => {
    const n = yeux.globes.geometry.attributes.normal;
    for (let i = 0; i < n.count; i++) expect(n.getZ(i)).toBeGreaterThan(0.2);
  });
});

describe('mouvement', () => {
  it('un clignement ferme puis rouvre l\'œil en un cinquième de seconde', () => {
    yeux.figer(EYE.ouverts);
    const avant = ouverture(yeux.fente());
    yeux.cligner();
    let min = Infinity;
    for (let t = 0; t < 0.25; t += 0.01) {
      yeux.update(0.01, EYE.ouverts);
      min = Math.min(min, ouverture(yeux.fente()));
    }
    expect(min).toBeLessThan(0.001);
    expect(ouverture(yeux.fente())).toBeCloseTo(avant, 6);
  });

  it('le regard bouge par petits sauts et reste dans l\'œil', () => {
    yeux.figer(EYE.ouverts);
    let vu = 0;
    for (let i = 0; i < 2000; i++) {
      yeux.update(0.016, EYE.ouverts, i % 300 < 20 ? 8 : 0);
      const r = yeux.uniforms.uRegard.value;
      expect(Math.abs(r.x)).toBeLessThan(0.0125);
      expect(Math.abs(r.y)).toBeLessThan(0.004);
      vu = Math.max(vu, Math.abs(r.x));
    }
    expect(vu).toBeGreaterThan(0.0005);
  });

  it('les paupières ne sont refaites que si la fente change', () => {
    yeux.figer(EYE.ouverts);
    const v = yeux.bords.geometry.attributes.position.version;
    for (let i = 0; i < 5; i++) yeux.update(0.016, EYE.ouverts);
    expect(yeux.bords.geometry.attributes.position.version).toBe(v);
    yeux.update(0.016, EYE.effort);
    expect(yeux.bords.geometry.attributes.position.version).toBeGreaterThan(v);
  });
});

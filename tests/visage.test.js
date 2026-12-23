// Visage mobile du joueur (src/entities/character/visageMobile.js, expressions.js ; src/render/shaders/visage.js)
import { beforeAll, describe, expect, it } from 'vitest';
import { installCanvasStub } from './helpers/canvas.js';
import { GESTES_NUIT, GESTES_VIE, REPOS, VISAGES, VisageVivant } from '../src/entities/character/expressions.js';
import { BOUCHE_GLSL, VISAGE_GLSL } from '../src/render/shaders/visage.js';
import { PEAU_GLSL } from '../src/render/shaders/peau.js';

installCanvasStub();

let V;
let EXPRESSIONS;
let visage;
let tete;

beforeAll(async () => {
  V = await import('../src/entities/character/visageMobile.js');
  ({ EXPRESSIONS } = await import('../src/entities/character/face.js'));
  const { teteGeometry } = await import('../src/models/personnage/corps/sculpte.js');
  tete = teteGeometry();
  visage = new V.VisageMobile(tete);
}, 60000);

const suite = (graine) => {
  let s = graine;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
// scalaires GLSL vers JavaScript
const js = (corps) => corps.replace(/\bfloat /g, 'const ').replace(/\b(sqrt|max|min|abs|exp|pow)\b/g, 'Math.$1').replace(/return vec2\(([\s\S]*)\);/, 'return [$1];');
const outils = `
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const bosse = (x, y, sx, sy) => Math.exp(-0.5 * (x * x / (sx * sx) + y * y / (sy * sy)));`;

describe('shader et JavaScript', () => {
  it('déplacent la peau de la même façon', () => {
    const corps = VISAGE_GLSL.match(/void deplacerPeau\([^)]*\) \{([\s\S]*?)\n\}/)[1];
    const glsl = new Function('px', 'y', 'z', 'uMuscle', `${outils}\nlet ox, oy, oz;${js(corps)}\nreturn [ox, oy, oz];`);
    const r = suite(7);
    for (let k = 0; k < 300; k++) {
      const m = Array.from({ length: 14 }, (_, i) => (r() - 0.3) * (i < 4 || (i > 7 && i < 12) ? 0.01 : 1));
      const p = [(r() - 0.5) * 0.26, 1.06 + r() * 0.2, r() * 0.17];
      const a = V.deplacerPeau(...p, m);
      glsl(...p, m).forEach((v, i) => expect(v).toBeCloseTo(a[i], 9));
    }
  });

  it('ouvrent la bouche de la même façon', () => {
    const corps = BOUCHE_GLSL.match(/vec2 bordsBouche\(float u\) \{([\s\S]*?)\n\}/)[1];
    const glsl = new Function('u', 'uLevres', js(corps));
    const l = { x: 0.02, y: 0.004, z: 0.015, w: 0.004 };
    for (const u of [-1, -0.6, 0, 0.3, 1]) glsl(u, l).forEach((v, i) => expect(v).toBeCloseTo(V.bordsBouche(u, l)[i], 9));
  });
});

describe('expressions', () => {
  it('toutes celles du jeu existent, avec tous leurs muscles', () => {
    for (const nom of Object.keys(EXPRESSIONS)) expect(VISAGES[nom], nom).toBeTruthy();
    for (const [nom, e] of Object.entries(VISAGES)) expect(Object.keys(e).sort(), nom).toEqual(Object.keys(REPOS).sort());
    for (const g of [...Object.values(GESTES_VIE), ...Object.values(GESTES_NUIT)]) for (const [, n] of g.pas) expect(VISAGES[n], n).toBeTruthy();
  });

  it('au repos la peau ne bouge pas (hors frémissements)', () => {
    const m = new Array(14).fill(0);
    expect(V.deplacerPeau(0.03, 1.11, 0.14, m).every((v) => v === 0)).toBe(true);
  });

  it('la peau ne se replie jamais sur elle-même', () => {
    for (const nom of Object.keys(VISAGES)) {
      visage.figer(nom);
      const m = visage.muscles;
      for (let x = -0.12; x <= 0.12; x += 0.004) {
        for (let y = 1.066; y <= 1.26; y += 0.004) {
          const a = V.deplacerPeau(x, y, 0.13, m);
          const b = V.deplacerPeau(x + 0.004, y, 0.13, m);
          const c = V.deplacerPeau(x, y + 0.004, 0.13, m);
          expect(0.004 + b[0] - a[0], `${nom} en x ${x.toFixed(3)} ${y.toFixed(3)}`).toBeGreaterThan(0);
          expect(0.004 + c[1] - a[1], `${nom} en y ${x.toFixed(3)} ${y.toFixed(3)}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('froncer rapproche et baisse les sourcils ; crier ouvre grand', () => {
    const bout = () => {
      visage.sourcils.geo.computeBoundingBox();
      return visage.sourcils.geo.boundingBox.min.y;
    };
    visage.figer('neutre');
    const avant = bout();
    visage.figer('agace');
    expect(bout()).toBeLessThan(avant - 0.003);
    visage.figer('cri');
    expect(visage.uniforms.uLevres.value.y + visage.uniforms.uLevres.value.z).toBeGreaterThan(0.02);
  });
});

describe('vie du visage', () => {
  it('passe d\'une expression à l\'autre sans à-coup, même à 20 images par seconde', () => {
    for (const dt of [1 / 120, 1 / 60, 0.05]) {
      const v = new VisageVivant(suite(3));
      let avant = 0;
      for (let t = 0; t < 1; t += dt) {
        const e = v.update(dt, 'surpris');
        expect(Math.abs(e.inter[0] - avant)).toBeLessThan(0.17 * dt + 0.0012);
        expect(e.bas).toBeLessThan(0.0135);
        avant = e.inter[0];
      }
      expect(avant).toBeCloseTo(VISAGES.surpris.inter[0], 2);
    }
  });

  it('au repos, il soupire et fait d\'autres petits gestes ; en action, jamais', () => {
    const v = new VisageVivant(suite(11));
    const vus = new Set();
    let soupirs = 0;
    for (let t = 0; t < 400; t += 1 / 30) {
      v.update(1 / 30, 'neutre', { calme: true });
      if (v.geste) vus.add(v.geste.nom);
      soupirs += v.sons.length;
      v.sons.length = 0;
    }
    expect(vus.size).toBeGreaterThanOrEqual(6);
    expect(soupirs).toBeGreaterThan(2);
    for (let t = 0; t < 60; t += 1 / 30) {
      v.update(1 / 30, 'effort', { calme: false });
      expect(v.geste).toBeNull();
    }
  });

  it('la nuit, il bâille et pique du nez', () => {
    const v = new VisageVivant(suite(4));
    const vus = new Set();
    for (let t = 0; t < 120; t += 1 / 30) {
      v.update(1 / 30, 'somnolent', { calme: true });
      if (v.geste) vus.add(v.geste.nom);
    }
    expect([...vus].sort()).toEqual(['baille', 'pique', 'soupir']);
  });

  it('le cri ouvre la bouche tout de suite, puis elle se referme', () => {
    const v = new VisageVivant(suite(5));
    v.crier(0.26, 0.05, 0.8);
    let max = 0;
    for (let t = 0; t < 0.2; t += 1 / 60) max = Math.max(max, v.update(1 / 60, 'determine').bas);
    expect(max).toBeGreaterThan(0.012);
    for (let t = 0; t < 0.6; t += 1 / 60) v.update(1 / 60, 'determine');
    expect(v.etat.bas).toBeLessThan(0.0015);
  });
});

describe('peau détaillée (render/shaders/peau.js)', () => {
  it('les zones de peau tombent sur le visage sculpté : bout du nez, front, menton, oreilles', () => {
    const { uTeteEchelle: e, uTeteOrigine: o } = visage.uniforms;
    const pos = tete.attributes.position;
    const pts = Array.from({ length: pos.count }, (_, i) => [0, 1, 2].map((k) => pos.getComponent(i, k) * e.value.getComponent(k) + o.value.getComponent(k)));
    const nez = pts.reduce((a, b) => (b[2] > a[2] ? b : a));
    const c = PEAU_GLSL.match(/float nez = tachePeau\(q, vec2\(([\d.]+), ([\d.]+)\), vec2\(([\d.]+), ([\d.]+)\)\)/).slice(1).map(Number);
    expect(Math.hypot((Math.abs(nez[0]) - c[0]) / c[2], (nez[1] - c[1]) / c[3])).toBeLessThan(1);
    expect(Math.max(...pts.map((p) => Math.abs(p[0])))).toBeGreaterThan(0.17); // oreilles : à partir de 0,146
  });

  it('seul le joueur la porte, et le réglage « visage » la coupe', async () => {
    const { toonMaterial } = await import('../src/render/shaders/materials.js');
    expect(toonMaterial({ chair: 'levres' }).defines).toMatchObject({ LEVRES: '', CHAIR: '' });
    expect(toonMaterial({ chair: true }).defines.LEVRES).toBeUndefined();
    const { DEFAUT_PERSO } = await import('../src/entities/character/reglagesPerso.js');
    expect(DEFAUT_PERSO.visage).toBe(1);
  });
});

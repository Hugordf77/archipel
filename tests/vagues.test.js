// Vagues et rides de la refonte de l'eau (22/12/2026) : l'image et la physique lisent la même formule ; rien ne glisse quand le
// vent tourne ; ce qui flotte suit la surface.
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { N_ONDES, GLSL_VAGUES, houleEn, assiette, ecrireOndes, forcesOndes } from '../src/world/env/vagues.js';
import { RIDES, decouperRides, decouperTaches, taches } from '../src/world/env/rides.js';
import { EAU, reglerEau } from '../src/world/env/reglagesEau.js';
import { assietteEnMer, waterMaterial, waveHeightAt } from '../src/world/env/water.js';
import { ancienneHoule } from '../src/world/env/eauAncienne.js';

const V = [0.83, 0.56];
const points = Array.from({ length: 60 }, (_, i) => [((i * 733) % 5000) - 2500, ((i * 419) % 4000) - 2000]);

// le shader, traduit : corps de la fonction houle de GLSL_VAGUES, joué en JavaScript
function shader() {
  const corps = GLSL_VAGUES.slice(GLSL_VAGUES.indexOf('for (int i'), GLSL_VAGUES.indexOf('return r;'));
  const js = corps
    .replace('int i', 'let i')
    .replace(/vec4 o = uOndes\[i\];/, 'const o = U[i];')
    .replace(/float (\w+) =/g, 'const $1 =')
    .replace(/dot\(o\.xy, o\.xy\)/, '(o.x * o.x + o.y * o.y)')
    .replace(/dot\(o\.xy, p\)/, '(o.x * px + o.y * pz)')
    .replace(/r\.x \+= ([^;]+);/, 'h += $1;')
    .replace(/r\.yz -= ([^;]+) \* o\.xy;/, 'const q = $1; gx -= q * o.x; gz -= q * o.y;');
  return new Function('px', 'pz', 'pas', 'etang', 'U', `
    const { cos, sin } = Math, inversesqrt = (x) => 1 / Math.sqrt(x);
    const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    let h = 0, gx = 0, gz = 0; ${js} return [h, gx, gz];`).bind(null);
}
const ondes = (t, wx, wz, ox = 0, oz = 0) => {
  const u = Array.from({ length: N_ONDES }, () => new THREE.Vector4());
  ecrireOndes(u, t, wx, wz, ox, oz);
  return u;
};

afterEach(() => reglerEau(null));

describe('vagues', () => {
  it('l’image et la physique donnent la même hauteur, même loin et après un recentrage', () => {
    const f = shader();
    const [ox, oz] = [1536, -1024];
    const u = ondes(812.4, ...V, ox, oz);
    for (const [x, z] of points) {
      expect(f(x - ox, z - oz, 0.9, 1e6, u)[0]).toBeCloseTo(houleEn(x, z, 812.4, ...V), 2);
      expect(f(x - ox, z - oz, 0.02, 7, u)[0]).toBeCloseTo(houleEn(x, z, 812.4, ...V, 7), 2);
    }
  });

  it('les pentes du shader sont celles de la surface', () => {
    const f = shader();
    const u = ondes(30, ...V);
    const e = 1e-3;
    for (const [x, z] of points.slice(0, 20)) {
      const [, gx, gz] = f(x, z, 0.02, 1e6, u);
      expect(gx).toBeCloseTo((f(x + e, z, 0.02, 1e6, u)[0] - f(x - e, z, 0.02, 1e6, u)[0]) / (2 * e), 4);
      expect(gz).toBeCloseTo((f(x, z + e, 0.02, 1e6, u)[0] - f(x, z - e, 0.02, 1e6, u)[0]) / (2 * e), 4);
    }
  });

  it('ne glissent plus au loin quand le vent tourne (l’ancienne houle le faisait)', () => {
    const da = 0.01; // un quart de seconde à une seconde de rotation du vent
    let neuf = 0;
    let vieux = 0;
    for (const [x, z] of points) {
      const [a, b] = [[Math.cos(0.4), Math.sin(0.4)], [Math.cos(0.4 + da), Math.sin(0.4 + da)]];
      neuf = Math.max(neuf, Math.abs(houleEn(x, z, 3600, ...a) - houleEn(x, z, 3600, ...b)));
      vieux = Math.max(vieux, Math.abs(ancienneHoule(x, z, 3600, ...a, 1) - ancienneHoule(x, z, 3600, ...b, 1)));
    }
    expect(neuf).toBeLessThan(0.03);
    expect(vieux).toBeGreaterThan(0.5);
  });

  it('avancent dans le sens du vent, avec la même force dans toutes les directions', () => {
    for (const a of [0, 1.1, 2.6, 4.2]) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      expect(forcesOndes(c, s).reduce((e, v) => e + (v * v) / 2, 0)).toBeCloseTo(0.25, 6);
      // la surface d'un instant se retrouve, un peu plus tard, un peu plus loin sous le vent
      const suit = (d) => points.reduce((e, [x, z]) => e + houleEn(x, z, 5, c, s) * houleEn(x + c * d, z + s * d, 5.5, c, s), 0);
      expect(suit(3)).toBeGreaterThan(suit(-3));
    }
  });

  it('restent dans des hauteurs sûres pour les bateaux', () => {
    const h = points.flatMap(([x, z]) => [0, 7, 19, 44].map((t) => waveHeightAt(x, z, 16, t, ...V, 1.8, 0.46)));
    expect(Math.max(...h.map(Math.abs))).toBeLessThan(1.3);
    expect(Math.max(...h)).toBeGreaterThan(0.3);
  });
});

describe('ce qui flotte', () => {
  it('une petite coque suit la pente ; une grande ignore les vagues courtes', () => {
    const e = 0.05;
    for (const [x, z] of points.slice(0, 12)) {
      const a = assiette(x, z, 0.9, 0.1, 0.1, 12, ...V, {});
      const [sx, sz] = [Math.sin(0.9), Math.cos(0.9)];
      const pente = (houleEn(x + sx * e, z + sz * e, 12, ...V) - houleEn(x - sx * e, z - sz * e, 12, ...V)) / (2 * e);
      expect(a.proue).toBeCloseTo(pente, 1);
      expect(a.y).toBeCloseTo(houleEn(x, z, 12, ...V), 1);
    }
    const ecart = (l, b) => Math.sqrt(points.reduce((s, [x, z]) => s + assiette(x, z, 0.9, l, b, 12, ...V, {}).y ** 2, 0) / points.length);
    expect(ecart(17, 5)).toBeLessThan(ecart(1, 0.5) * 0.7);
  });

  it('un navire penche du bon côté : proue et bord droit montent avec la vague', () => {
    const cap = 2.1;
    for (const [x, z] of points.slice(0, 12)) {
      const a = { ...assietteEnMer(x, z, cap, 0.5, 0.5) };
      const o = new THREE.Object3D();
      o.rotation.order = 'YXZ';
      o.rotation.set(a.tangage, cap, a.roulis);
      o.position.set(0, a.y, 0);
      o.updateMatrixWorld();
      const proue = o.localToWorld(new THREE.Vector3(0, 0, 1)).y - a.y;
      const bord = o.localToWorld(new THREE.Vector3(1, 0, 0)).y - a.y;
      const brut = assiette(x, z, cap, 0.5, 0.5, 0, 0, 0, {});
      expect(Number.isFinite(brut.y)).toBe(true);
      if (Math.abs(a.tangage) > 1e-3) expect(Math.sign(proue)).toBe(Math.sign(-a.tangage));
      if (Math.abs(a.roulis) > 1e-3) expect(Math.sign(bord)).toBe(Math.sign(a.roulis));
      const h = (l, t) => waveHeightAt(x + Math.sin(cap) * l + Math.cos(cap) * t, z + Math.cos(cap) * l - Math.sin(cap) * t);
      if (Math.abs(a.tangage) > 0.02) expect(Math.sign(proue)).toBe(Math.sign(h(0.3, 0) - h(-0.3, 0)));
      if (Math.abs(a.roulis) > 0.02) expect(Math.sign(bord)).toBe(Math.sign(h(0, 0.3) - h(0, -0.3)));
    }
  });
});

describe('rides et bascule', () => {
  it('découpe la grille : pentes en x (haut) et en z (bas), une couche par image', () => {
    const R = { IMAGES: 4, COLS: 2, TAILLE: 2 };
    const px = new Uint8Array(4 * 8).map((_, i) => i); // 4 de large, 8 de haut, un canal
    expect([...decouperRides(px, R, 1)].slice(8, 16)).toEqual([2, 18, 3, 19, 6, 22, 7, 23]);
    expect(RIDES.IMAGES % RIDES.COLS).toBe(0);
  });

  it('découpe les taches de lumière du fond ; sans l’image, lumière égale partout', () => {
    const px = new Uint8Array(4 * 4).map((_, i) => i); // 2 x 2 images de 2 x 2
    expect([...decouperTaches(px, { IMAGES: 4, COLS: 2, TAILLE: 2 }, 1)]).toEqual([0, 1, 4, 5, 2, 3, 6, 7, 8, 9, 12, 13, 10, 11, 14, 15]);
    expect((4 * taches().image.data[0]) / 255).toBeCloseTo(1, 2);
    const u = waterMaterial().uniforms;
    expect(u.uTaches.value).toBe(taches());
    expect(u.uShadowMap && u.uShadowMatrix2).toBeTruthy(); // ombres des navires et du ponton sur le fond
  });

  it('l’ancienne eau revient telle quelle, physique et image ensemble', () => {
    const m = waterMaterial({ etang: true });
    const neuf = m.fragmentShader;
    reglerEau(0);
    expect(EAU.nouvelle).toBe(false);
    expect(m.fragmentShader).not.toBe(neuf);
    expect(m.uniforms.uWaveAmp.value).toBe(0.025);
    expect(waveHeightAt(40, 12, 16, 9, ...V, 1, 0.18)).toBeCloseTo(ancienneHoule(40, 12, 9, ...V, 1) * 0.18 * 1.1, 6);
    expect(assietteEnMer(0, 0, 0, 10, 4)).toBeNull();
    reglerEau(null);
    expect(m.fragmentShader).toBe(neuf);
    m.dispose();
  });
});

// Nuages en volume (src/world/env/nuages.js), part sans carte graphique : couverture du ciel, hauteur de caméra vue
// par la couche, astre qui éclaire, reprise de la carte quand l'état saute.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { U } from '../src/core/globals.js';
import { COUCHE, QUALITE_NUAGES, hauteurVue, couverture, lumiereNuages, Nuages } from '../src/world/env/nuages.js';

describe('nuages : couverture', () => {
  it('beau temps épars à toute heure, ciel bouché sous la pluie pleine', () => {
    for (let t = 0; t < 8000; t += 97) {
      const c = couverture(t, 0);
      expect(c).toBeGreaterThanOrEqual(0.19);
      expect(c).toBeLessThanOrEqual(0.33 + 1e-9);
      expect(couverture(t, 1)).toBeCloseTo(1, 6);
    }
  });

  it('monte avec la pluie', () => {
    let avant = couverture(500, 0);
    for (let p = 0.1; p <= 1; p += 0.1) {
      const c = couverture(500, p);
      expect(c).toBeGreaterThan(avant);
      avant = c;
    }
  });
});

describe('nuages : caméra', () => {
  it('reste sous le plafond, donc sous la couche, même très haut', () => {
    expect(hauteurVue(-5)).toBe(0);
    expect(hauteurVue(10)).toBeCloseTo(10, 0);
    let avant = 0;
    for (const y of [50, 200, 900, 5000]) {
      const h = hauteurVue(y);
      expect(h).toBeGreaterThan(avant);
      expect(h).toBeLessThan(COUCHE.plafondCamera);
      avant = h;
    }
  });
});

describe('nuages : lumière', () => {
  it('soleil le jour, lune la nuit, direction toujours unitaire', () => {
    const lune = new THREE.Vector3(0.2, 0.5, -0.8).normalize();
    const jour = lumiereNuages(new THREE.Vector3(0.6, 0.8, 0), lune, new THREE.Vector3());
    expect(jour.x).toBeCloseTo(0.6, 5);
    const nuit = lumiereNuages(new THREE.Vector3(0.6, -0.8, 0), lune, new THREE.Vector3());
    expect(nuit.dot(lune)).toBeGreaterThan(0.999);
    expect(nuit.length()).toBeCloseTo(1, 6);
  });
});

describe('nuages : carte', () => {
  it('les tuiles tombent juste à chaque qualité', () => {
    for (const q of Object.values(QUALITE_NUAGES)) {
      expect(q.l % 16).toBe(0);
      expect(q.h % 8).toBe(0);
    }
  });

  it("reprise rapide après un saut, douce pour l'averse, aucune sinon", () => {
    const n = new Nuages();
    const carte = () => ({ cam: new THREE.Vector3(), derive: new THREE.Vector2(), lum: new THREE.Vector3(0, 1, 0), pluie: 0 });
    n.lum = new THREE.Vector3(0, 1, 0);
    n.pluie = 0;
    expect(n.perimee(carte())).toBe(0);
    n.pluie = 0.5;
    const averse = n.perimee(carte());
    n.lum = new THREE.Vector3(1, 1, 0).normalize();
    const saut = n.perimee(carte());
    expect(saut).toBeGreaterThan(0);
    expect(averse).toBeGreaterThan(saut);
  });

  it('une carte relancée en plein fondu ne fait pas reculer le fondu', () => {
    const n = new Nuages();
    n.seule = false;
    n.tuile = 64;
    const f = n.fondu();
    n.fonduDe = f;
    n.tuile = 0;
    expect(n.fondu()).toBeCloseTo(f, 6);
    n.tuile = 128;
    expect(n.fondu()).toBeCloseTo(1, 6);
  });

  // la vraie boucle (rendre, tuiles, fondu) avec une carte graphique factice ; ce qui est à l'écran est le mélange des
  // deux cartes affichées
  it("l'averse arrive et repart sans à-coup, une heure qui saute est vite rattrapée", () => {
    const n = new Nuages();
    const val = (v) => ({ value: v });
    n.forme = {};
    n.passe = {
      mat: {
        defines: {},
        uniforms: {
          uCam: val(new THREE.Vector3()), uDerive: val(new THREE.Vector2()), uEvol: val(0), uLum: val(new THREE.Vector3()),
          uCouv: val(0), uOrage: val(0), uTuile: val(new THREE.Vector4()), uCoin: val(new THREE.Vector2()),
        },
      },
      rendre() {},
    };
    const r = {
      getContext: () => ({ copyTexSubImage2D() {} }),
      properties: { get: () => ({}) },
      initRenderTarget() {},
      state: { activeTexture() {}, bindTexture() {}, unbindTexture() {} },
    };
    const camera = { position: new THREE.Vector3(0, 10, 0) };
    const garde = [U.uRain.value, U.uSunSkyDir.value.clone()];
    U.uSunSkyDir.value.set(0, 1, 0);
    const vu = (k) => {
      const [a, b] = n.cartes;
      return k(a) + (k(b) - k(a)) * n.u.uNuFondu.value;
    };
    let avant = null;
    let pire = 0;
    const image = (pluie) => {
      U.uRain.value = pluie;
      n.rendre(r, camera, 'low', 1);
      const p = vu((c) => c.pluie);
      if (avant !== null) pire = Math.max(pire, Math.abs(p - avant));
      avant = p;
    };
    // même loi qu'en jeu (weather.js) : constante de 6 s à 60 images par seconde
    for (let i = 0; i < 1500; i++) image(1 - Math.exp(-i / 360));
    expect(avant).toBeGreaterThan(0.9);
    for (let i = 0; i < 2000; i++) image(Math.exp(-i / 360));
    expect(avant).toBeLessThan(0.1);
    expect(pire).toBeLessThan(0.02);
    U.uSunSkyDir.value.set(1, 0.2, 0).normalize();
    for (let i = 0; i < 40; i++) image(0);
    expect(vu((c) => c.lum.x)).toBeGreaterThan(0.95);
    U.uRain.value = garde[0];
    U.uSunSkyDir.value.copy(garde[1]);
  });
});

// Copie de la scène lue par l'eau (src/world/env/copieScene.js) et textures cuites par Blender
import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { COPIE, copierScene, libererCopie } from '../src/world/env/copieScene.js';
import { waterMaterial, planEau } from '../src/world/env/water.js';

// moteur factice : note les cibles branchées et les copies
function moteur(rt) {
  const appels = [];
  const gl = {
    FRAMEBUFFER: 1, READ_FRAMEBUFFER: 2, DRAW_FRAMEBUFFER: 3, COLOR_ATTACHMENT0: 4, COLOR_BUFFER_BIT: 8, DEPTH_BUFFER_BIT: 16, NEAREST: 5,
    bindFramebuffer: (ou, quoi) => appels.push(['cible', ou, quoi]),
    readBuffer: () => {},
    blitFramebuffer: (...a) => appels.push(['copie', ...a]),
  };
  const props = new Map();
  const r = {
    info: { render: { frame: 1 } },
    getRenderTarget: () => rt,
    initRenderTarget: (c) => props.set(c, { __webglFramebuffer: 'copie' }),
    properties: { get: (c) => props.get(c) || { __webglFramebuffer: 'scene' } },
    getContext: () => gl,
  };
  return { r, gl, appels, copies: () => appels.filter((a) => a[0] === 'copie').length };
}
function scene(w = 64, h = 32) {
  const rt = new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType });
  rt.depthTexture = new THREE.DepthTexture(w, h);
  rt.depthTexture.type = THREE.UnsignedIntType;
  return rt;
}

describe('copie de la scène pour l’eau', () => {
  it('copie l’image et la profondeur une fois par tracé, puis rend sa cible à la scène', () => {
    const m = moteur(scene());
    expect(copierScene(m.r)).toBe(true);
    expect(copierScene(m.r)).toBe(true); // deuxième plan d'eau de la même image
    expect(m.copies()).toBe(1);
    expect(m.appels.find((a) => a[0] === 'copie')[9]).toBe(m.gl.COLOR_BUFFER_BIT | m.gl.DEPTH_BUFFER_BIT);
    expect(m.appels.at(-1)).toEqual(['cible', m.gl.FRAMEBUFFER, 'scene']);
    expect([COPIE.uFondTaille.value.x, COPIE.uFondTaille.value.y]).toEqual([64, 32]);
    expect(COPIE.uFondImage.value.type).toBe(THREE.HalfFloatType);
    m.r.info.render.frame = 2;
    copierScene(m.r);
    expect(m.copies()).toBe(2);
    libererCopie();
  });

  it('ne fait rien hors de la scène du pipeline (écran, ombres, vues à part)', () => {
    for (const rt of [null, new THREE.WebGLRenderTarget(8, 8)]) {
      const m = moteur(rt);
      m.r.info.render.frame = 9;
      expect(copierScene(m.r)).toBe(false);
      expect(m.copies()).toBe(0);
    }
  });

  it('dessine l’eau après tous les objets opaques', () => {
    expect(planEau(new THREE.BufferGeometry(), waterMaterial()).renderOrder).toBeGreaterThan(30);
  });

  it('a ses textures cuites, légères', () => {
    for (const n of ['rides', 'ecume', 'bruit', 'taches']) {
      const f = new URL(`../public/textures/eau/${n}.webp`, import.meta.url);
      expect(existsSync(f)).toBe(true);
      expect(statSync(f).size).toBeLessThan(700e3);
    }
  });
});

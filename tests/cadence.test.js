// Cadence (22/12/2026) : ce qui a été allégé doit donner exactement la même image. Matrices comparées à celles de three,
// paliers d'herbe comparés à la règle du shader, ordre de dessin et matières percées.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { majMatrices } from '../src/render/matrices.js';
import { bande, ordreOpaque, perce, rang } from '../src/render/ordre.js';
import { BLADES, CELL, HERBE_PRESETS, PALIERS, bladesAt, brinsPalier, brinsUtiles, densitesMax, palier, placeBrin, ringOf } from '../src/render/herbe/placement.js';
import { ESPECES_PRESETS, PALIERS_PLANTES, PLEIN, bornesPlantes } from '../src/render/herbe/especes.js';
import { mulberry32 } from '../src/core/random.js';

describe('matrices du monde', () => {
  it('donnent le résultat de three, image après image, quoi qu’on bouge, déplace ou écrive à la main', () => {
    const rnd = mulberry32(7);
    const tous = [];
    const scene = new THREE.Scene();
    for (let i = 0; i < 120; i++) {
      const o = i % 17 === 3 ? new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()) : new THREE.Group();
      if (i % 5 === 0) o.matrixAutoUpdate = false;
      (tous.length && rnd() < 0.8 ? tous[Math.floor(rnd() * tous.length)] : scene).add(o);
      tous.push(o);
    }
    for (let image = 0; image < 60; image++) {
      for (let k = 0; k < 6; k++) {
        const o = tous[Math.floor(rnd() * tous.length)];
        const v = [rnd() * 9, rnd() * 9, rnd() * 9];
        const quoi = Math.floor(rnd() * 7);
        if (!o.matrixAutoUpdate) o.matrix.makeRotationY(v[0]).setPosition(...v);
        else if (quoi === 0) o.position.set(...v);
        else if (quoi === 1) o.rotation.set(...v);
        else if (quoi === 2) o.scale.set(...v);
        else if (quoi === 3) scene.attach(o);
        else if (quoi === 4) {
          // place provisoire, lue puis rendue sans prévenir
          const p = o.position.clone();
          o.position.set(...v);
          o.updateMatrixWorld();
          o.position.copy(p);
        } else if (quoi === 5) {
          const n = new THREE.Group();
          n.matrixAutoUpdate = rnd() < 0.5;
          n.matrix.setPosition(...v);
          o.add(n);
          tous.push(n);
        }
      }
      majMatrices(scene);
      const ici = tous.map((o) => o.matrixWorld.toArray());
      scene.updateMatrixWorld();
      tous.forEach((o, i) => expect(ici[i], `image ${image}, objet ${i}`).toEqual(o.matrixWorld.toArray()));
    }
  });
});

describe('paliers d’herbe', () => {
  it('aucun brin que le shader garderait n’est laissé de côté, et le total baisse nettement', () => {
    const rnd = mulberry32(3);
    let avant = 0;
    let apres = 0;
    for (const P of Object.values(HERBE_PRESETS)) {
      for (let essai = 0; essai < 900; essai++) {
        const [ax, az] = [Math.floor(rnd() * 70 - 35) * CELL, Math.floor(rnd() * 70 - 35) * CELL];
        const dc = Math.hypot(ax + 1, az + 1);
        const r = ringOf(dc, P);
        if (r < 0) continue;
        const part = [1, 224 / 255, 0.5, 0.1][essai % 4];
        const p = palier(brinsUtiles(dc, P, part), P.blades[r]);
        const dessines = p < 0 ? 0 : brinsPalier(P.blades[r], p);
        avant += P.blades[r];
        apres += dessines;
        // joueur déplacé de 25 cm depuis le rangement
        const t = rnd() * 6.28;
        const [jx, jz] = [0.25 * Math.cos(t), 0.25 * Math.sin(t)];
        for (let i = dessines; i < Math.min(BLADES, P.blades[r]); i++) {
          const b = placeBrin(ax, az, i);
          expect(bladesAt(Math.hypot(b.x - jx, b.z - jz), P) * part - i).toBeLessThanOrEqual(0);
        }
      }
    }
    expect(apres).toBeLessThan(avant * 0.7);
  });

  it('densité la plus forte : rien sur une cellule nue, le nœud voisin compris', () => {
    const V = 65;
    const c = new Uint8Array(V * V * 4);
    c[(10 * V + 10) * 4] = 200;
    const d = densitesMax(c, V);
    expect(d[5 * 32 + 5]).toBe(200);
    expect(d[4 * 32 + 4]).toBe(200);
    expect(d[8 * 32 + 8]).toBe(0);
    expect(palier(brinsUtiles(3, HERBE_PRESETS.medium, 0), 800)).toBe(-1);
    expect(PALIERS[0]).toBe(1);
  });

  it('chaque densité de fleurs tombe dans un seul palier, qui dessine toutes ses plantes', () => {
    for (const f of [ESPECES_PRESETS.high[0], ESPECES_PRESETS.medium[0]]) {
      PLEIN.forEach((plein, s) => {
        for (let v = 1; v <= 255; v++) {
          const dans = PALIERS_PLANTES.map((_, p) => bornesPlantes(s, p, f)).map(([a, b]) => v >= a && v <= b);
          const dens = (v / 255) * plein * f;
          let utiles = 0;
          while (utiles < plein && dens - utiles >= 0.02) utiles++;
          expect(dans.filter(Boolean).length, `espèce ${s}, densité ${v}`).toBeLessThanOrEqual(1);
          const p = dans.indexOf(true);
          if (utiles) expect(Math.ceil(plein * PALIERS_PLANTES[p])).toBeGreaterThanOrEqual(utiles);
        }
      });
    }
  });
});

describe('ordre de dessin', () => {
  const mat = (o) => ({ id: 1, name: '', defines: {}, fragmentShader: '', ...o });
  it('reconnaît une matière percée à ses blocs ouverts', () => {
    const f = 'void main() {\n#ifdef TROU\n  if (x) discard;\n#endif\n}';
    expect(perce(mat({ fragmentShader: f }))).toBe(false);
    expect(perce(mat({ fragmentShader: f, defines: { TROU: '' } }))).toBe(true);
    expect(perce(mat({ fragmentShader: '#ifdef A\n#else\ndiscard;\n#endif' }))).toBe(true);
    expect(perce(mat({ fragmentShader: '#ifdef A\n#else\ndiscard;\n#endif', defines: { A: '' } }))).toBe(false);
    expect(perce(mat({ fragmentShader: '// discard\ncol = 1.0;' }))).toBe(false);
    expect(perce(mat({ alphaTest: 0.5 }))).toBe(true);
  });
  it('garde renderOrder, puis herbe, objets proches, lointains, sol, matières percées', () => {
    const it2 = (nom, m, z, renderOrder = 0) => ({ nom, groupOrder: 0, renderOrder, z, id: 1, material: mat(m) });
    const l = [
      it2('feuille', { id: 2, fragmentShader: 'discard;' }, 1),
      it2('sol troué', { id: 3, fragmentShader: 'discard;', defines: { TERRAIN: '' } }, 1),
      it2('sol', { id: 4, defines: { TERRAIN: '' } }, 1),
      it2('loin', { id: 5 }, 900),
      it2('pres', { id: 6 }, 2),
      it2('herbe', { id: 7, name: 'herbe' }, NaN),
      it2('ciel', { id: 8 }, 5000, -10),
      it2('après', { id: 9 }, 1, 3),
    ].sort(ordreOpaque);
    expect(l.map((x) => x.nom)).toEqual(['ciel', 'herbe', 'pres', 'loin', 'sol', 'feuille', 'sol troué', 'après']);
    expect(rang(mat({ name: 'herbe-loin' }))).toBe(0);
    expect([bande(3), bande(8), bande(9), bande(33)]).toEqual([0, 0, 1, 3]);
  });
});

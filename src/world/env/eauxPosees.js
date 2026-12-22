// Dessin des lacs et cours d'eau posés dans l'Atelier (données : world/edition/eauxDonnees.js, lit et berges :
// edition/eaux.js). Une maille par eau, au niveau exact de l'eau, dans le repère du monde : elle ne dépend pas des
// îles chargées, donc elle suit les réglages en direct et se voit de loin. Le relief cache ce qui dépasse la rive.
import * as THREE from 'three';
import { waterMaterial, planEau, WATER_PHYSICS } from './water.js';
import { riverMaterial, buildFallFoam } from './rivers.js';
import { ruban } from './coursEau.js';
import { contourLac, traceCours } from '../edition/eaux.js';
import { findWaterfalls } from '../islands/gen/hydro.js';

// débord (m) sous la berge
const BORD_LAC = 1.2;
const BORD_COURS = 0.35;

// géométrie d'un lac, centrée sur lui : anneaux semblables à la rive
export function mailleLac(L) {
  const n = Math.round(Math.max(48, Math.min(256, L.r * (1 + L.a) * 0.6)));
  const tour = contourLac(L, n, BORD_LAC);
  // anneaux serrés : les vagues sont relevées à chaque sommet, de longs triangles dessineraient des rayons
  const anneaux = Math.round(Math.max(6, Math.min(32, L.r / 6)));
  const pos = [0, L.y, 0];
  for (let a = 1, f; (f = Math.sqrt(a / anneaux)), a <= anneaux; a++) for (const [x, z] of tour) pos.push((x - L.x) * f, L.y, (z - L.z) * f);
  const idx = [];
  for (let k = 0; k < n; k++) {
    const q = (k + 1) % n;
    idx.push(0, 1 + q, 1 + k);
    for (let a = 0; a < anneaux - 1; a++) {
      const i = 1 + a * n;
      idx.push(i + k, i + q, i + n + k, i + q, i + n + q, i + n + k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// ruban d'un cours d'eau, relatif à son premier point ; bouts arrondis (l'eau y a la forme d'un demi-disque)
// morceaux : une géométrie par tronçon (la caméra n'en dessine que quelques-uns)
export function mailleCours(e, morceaux = false) {
  const { P, demi } = traceCours(e);
  const [ox, oz] = P[0];
  return ruban(P.map(([x, z, y]) => [x - ox, z - oz, y]), demi, { debord: e.l0 ? 0.9 : BORD_COURS, morceaux });
}

// chutes d'un cours d'eau, relatives à son premier point (écume au pied)
export function chutesCours(e) {
  const { P, demi } = traceCours(e);
  const pts = P.flatMap(([x, z, y], k) => [x - P[0][0], z - P[0][1], y, demi[k] * 2]);
  return findWaterfalls([{ id: 0, pts }]).filter((f) => f.bottom > 0);
}

export class EauxPosees {
  constructor({ root }) {
    this.groupe = new THREE.Group();
    this.groupe.name = 'eaux-posees';
    root.add(this.groupe);
    this.vues = new Map(); // eau (objet jamais modifié) → son groupe
    this.liste = null;
  }

  // chaque image : rien tant que la liste est la même
  update(eaux) {
    if (eaux === this.liste) return;
    this.liste = eaux;
    const garder = new Set(eaux);
    for (const [e, o] of this.vues) {
      if (garder.has(e)) continue;
      this.vues.delete(e);
      o.removeFromParent();
      o.traverse((m) => {
        m.geometry?.dispose();
        if (m.material && m.material !== riverMaterial()) m.material.dispose();
      });
    }
    for (const e of eaux) if (!this.vues.has(e)) this.vues.set(e, this.dessiner(e));
  }

  dessiner(e) {
    const g = new THREE.Group();
    g.name = `eau-${e.id}`;
    if (e.t === 'lac') {
      g.position.set(e.x, 0, e.z);
      const m = planEau(mailleLac(e), waterMaterial({ level: e.y, waveAmp: WATER_PHYSICS.pondWaveAmplitude, foam: 0.85, etang: true, maille: [6, 0] }));
      m.name = 'lac';
      g.add(m);
    } else {
      g.position.set(e.pts[0][0], 0, e.pts[0][1]);
      for (const geo of mailleCours(e, true)) {
        const m = planEau(geo, riverMaterial());
        m.name = 'rivieres';
        g.add(m);
      }
      const f = buildFallFoam(chutesCours(e));
      if (f) g.add(f);
    }
    this.groupe.add(g);
    return g;
  }
}

// Dessin des lacs et cours d'eau posés dans l'Atelier (données : world/edition/eauxDonnees.js, lit et berges :
// edition/eaux.js). Une maille par eau, au niveau exact de l'eau, dans le repère du monde : elle ne dépend pas des
// îles chargées, donc elle suit les réglages en direct et se voit de loin. Le relief cache ce qui dépasse la rive.
import * as THREE from 'three';
import { waterMaterial } from './water.js';
import { riverMaterial, buildFallFoam } from './rivers.js';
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
export function mailleCours(e) {
  const { P, demi } = traceCours(e);
  const [ox, oz] = P[0];
  const n = P.length;
  const pos = [];
  const uv = [];
  const flow = [];
  const large = [];
  const idx = [];
  let dist = 0;
  const travers = (x, z, y, tx, tz, r, d, pente, demiL) => {
    const v = pos.length / 3;
    for (const c of [-1, 1]) {
      pos.push(x - ox - tz * r * c, y + 0.02, z - oz + tx * r * c);
      uv.push(c < 0 ? 0 : 1, 0);
      flow.push(d, pente);
      large.push(demiL);
    }
    if (v) idx.push(v - 2, v, v - 1, v - 1, v, v + 1);
  };
  for (let k = 0; k < n; k++) {
    const a = P[Math.max(0, k - 1)];
    const b = P[Math.min(n - 1, k + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tx = (b[0] - a[0]) / l;
    const tz = (b[1] - a[1]) / l;
    const [x, z, y] = P[k];
    if (k) dist += Math.hypot(x - P[k - 1][0], z - P[k - 1][1]);
    const pente = (a[2] - b[2]) / Math.max(0.5, l);
    const R = demi[k] + BORD_COURS;
    const bout = (sens, angles) => {
      for (const t of angles) travers(x + sens * tx * R * Math.sin(t), z + sens * tz * R * Math.sin(t), y, tx, tz, R * Math.cos(t), dist + sens * R * Math.sin(t), pente, demi[k]);
    };
    if (!k) bout(-1, [1.5, 1.1, 0.7, 0.35]);
    travers(x, z, y, tx, tz, R, dist, pente, demi[k]);
    if (k === n - 1) bout(1, [0.35, 0.7, 1.1, 1.5]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
  g.setAttribute('aDemi', new THREE.Float32BufferAttribute(large, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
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
      const m = new THREE.Mesh(mailleLac(e), waterMaterial({ level: e.y, waveAmp: 0.025, foam: 0.85 }));
      m.name = 'lac';
      g.add(m);
    } else {
      g.position.set(e.pts[0][0], 0, e.pts[0][1]);
      const m = new THREE.Mesh(mailleCours(e), riverMaterial());
      m.name = 'rivieres';
      m.renderOrder = 2;
      g.add(m);
      const f = buildFallFoam(chutesCours(e));
      if (f) g.add(f);
    }
    this.groupe.add(g);
    return g;
  }
}

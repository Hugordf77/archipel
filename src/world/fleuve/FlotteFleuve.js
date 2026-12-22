// Les navires simples du fleuve (essai du 22/12/2026 : réglages et places dans navires.js). Créés et mis à jour par
// IslandManager. Tous partagent deux géométries : de près (v 0) en deçà de PRES, allégée (v 1) au-delà ; cachés au-delà de
// LOIN. Une pièce est construite par image, à l'approche seulement. On ne monte pas à bord.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { partModel } from '../../models/lieux.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { addObstacles } from '../navigation.js';
import { FLOTTE, NAVIRES, PIECES, GABARIT, cercles } from './navires.js';
import { assietteEnMer } from '../env/water.js';

const PRES = 190;
const LOIN = 2600;
const MARGE = 25; // m : pas de va-et-vient entre les deux versions

export function piece(e, v) {
  const m = partModel({ t: e.t, forme: e.forme, v, simple: e.simple, x: 0, z: 0, y: 0, rot: 0 });
  const k = e.k || 1;
  return m.solid.build().scale(k, k, k).translate(e.dx, e.dy - FLOTTE.flottaison, e.dz);
}

export class FlotteFleuve {
  constructor({ root, material }) {
    this.t = 0;
    this.geos = [null, null];
    this.file = [];
    this.pieces = [];
    this.demande = [false, false];
    this.groupe = new THREE.Group();
    this.groupe.name = 'navires-fleuve';
    root.add(this.groupe);
    this.navires = NAVIRES.map((n) => {
      const m = new THREE.Mesh(undefined, material);
      m.position.set(n.x, 0, n.z);
      m.rotation.order = 'YXZ';
      m.rotation.y = n.cap;
      m.scale.setScalar(n.ech);
      m.visible = false;
      this.groupe.add(m);
      return { n, m, v: 1 };
    });
    addObstacles(NAVIRES.flatMap(cercles));
  }

  preparer(v) {
    if (this.demande[v]) return;
    this.demande[v] = true;
    for (const e of PIECES) this.file.push({ e, v });
  }

  avancer() {
    const job = this.file.shift();
    if (!job) return;
    this.pieces.push(piece(job.e, job.v));
    if (this.pieces.length < PIECES.length) return;
    const g = mergeGeometries(this.pieces, false);
    g.computeBoundingSphere();
    for (const p of this.pieces) p.dispose();
    this.pieces = [];
    this.geos[job.v] = g;
  }

  // dt (s), position du joueur (monde)
  update(dt, px, pz) {
    this.t += dt;
    this.avancer();
    for (const b of this.navires) {
      const { n, m } = b;
      const d = Math.hypot(px - n.x, pz - n.z);
      if (d < LOIN + 300) this.preparer(1);
      if (d < PRES + 120 && this.geos[1]) this.preparer(0);
      b.v = d < PRES + (b.v ? 0 : MARGE) && this.geos[0] ? 0 : 1;
      const g = this.geos[b.v];
      m.visible = d < LOIN && !!g;
      if (!m.visible) continue;
      if (m.geometry !== g) {
        m.geometry = g;
        if (b.v) m.layers.disable(LAYER_SHADOW);
        else m.layers.enable(LAYER_SHADOW);
      }
      // houle : au loin, elle ne se voit pas
      if (d > 700) continue;
      const t = this.t + n.phase;
      m.position.y = FLOTTE.houle * Math.sin(t * 0.8);
      m.rotation.z = FLOTTE.roulis * Math.sin(t * 0.55);
      m.rotation.x = FLOTTE.tangage * Math.sin(t * 0.7 + 1);
      // posé sur les vagues dessinées (env/vagues.js), moyennées sur la coque ; reste un peu de son balancement propre
      const a = assietteEnMer(n.x, n.z, n.cap, GABARIT.arriere * n.ech, GABARIT.demi * n.ech);
      if (a) {
        m.position.y = a.y;
        m.rotation.z = a.roulis + m.rotation.z * 0.4;
        m.rotation.x = a.tangage + m.rotation.x * 0.4;
      }
    }
  }
}

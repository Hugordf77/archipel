// Atelier du monde : aperçu des terres nouvelles sous le pinceau, avant que le Worker ne rende les vraies sections.
// Des carrés de 512 m au pas de 16 m (relief de gen/mer.js, couleurs simples), refaits dans un budget par image, les
// plus proches du pinceau d'abord. Un carré cache la section du moteur qu'il remplace et s'efface quand elle est à
// jour (IslandManager.sectionAJour).
import * as THREE from 'three';
import { contexteMer, hauteurMerPinceau, zoneMer, cleSection } from '../../world/islands/gen/mer.js';
import { SECTION, snowLine } from '../../world/islands/gen/forme.js';
import { BIOMES } from '../../world/islands/biomes.js';
import { COUCHE } from '../../world/edition/terrain.js';

const PAS = 16;
const N = SECTION / PAS + 1;
const GROS = 2; // premier jet : une hauteur sur deux (32 m), trois fois plus vite ; affiné ensuite
const BUDGET = 6; // ms par image
const PATIENCE = 30000; // ms : une section qui ne vient pas ne laisse pas un aperçu pour toujours
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const PALETTES = Object.fromEntries(Object.entries(BIOMES).map(([b, { pal }]) => [b, { sable: hex(pal.sand), herbe: hex(pal.grass[1]), roche: hex(pal.rock), neige: hex(pal.snow || '#f7fbff') }]));

export class ApercuTerre {
  constructor(game) {
    this.g = game;
    this.carres = new Map(); // clé de section → { i, j, mesh, sale, req }
    this.index = null;
  }

  // sections touchées par la boîte absolue : à refaire
  salir(boite, garder = () => true) {
    for (let j = Math.floor(boite[1] / SECTION); j <= Math.floor(boite[3] / SECTION); j++) {
      for (let i = Math.floor(boite[0] / SECTION); i <= Math.floor(boite[2] / SECTION); i++) {
        const cle = cleSection(i, j);
        if (!garder(cle)) continue;
        const c = this.carres.get(cle);
        if (c) {
          c.sale = true;
          c.req = Infinity;
        } else this.carres.set(cle, { cle, i, j, mesh: null, sale: true, req: Infinity, t0: 0 });
      }
    }
  }

  // geste fini : chaque carré attend la version `req` de sa section
  attendre(req) {
    for (const c of this.carres.values()) {
      if (c.req !== Infinity) continue;
      c.req = req;
      c.t0 = performance.now();
    }
  }

  // point : centre du pinceau (ordre de fabrication)
  update(point) {
    if (!this.carres.size) return;
    const t0 = performance.now();
    let sales = [...this.carres.values()].filter((c) => c.sale);
    const affiner = !sales.length;
    if (affiner) sales = [...this.carres.values()].filter((c) => c.gros);
    const d = (c) => (point ? Math.hypot((c.i + 0.5) * SECTION - point.x, (c.j + 0.5) * SECTION - point.z) : 0) - (c.mesh ? 0 : SECTION);
    sales.sort((p, q) => d(p) - d(q));
    for (const c of sales) {
      this.batir(c, !affiner);
      if (performance.now() - t0 > BUDGET) break;
    }
    const isl = this.g.islands;
    for (const c of this.carres.values()) {
      if (c.sale || c.req === Infinity) continue;
      if (!isl.sectionAJour(c.cle, c.req) && t0 - c.t0 < PATIENCE) continue;
      this.retirer(c);
    }
  }

  batir(c, gros = false) {
    const cx = (c.i + 0.5) * SECTION;
    const cz = (c.j + 0.5) * SECTION;
    const ctx = contexteMer(COUCHE);
    const W = N + 2;
    const H = new Float32Array(W * W);
    const pas = gros ? GROS : 1;
    for (let b = 0; b < W; b += pas) for (let a = 0; a < W; a += pas) H[b * W + a] = hauteurMerPinceau(ctx, cx - SECTION / 2 + (a - 1) * PAS, cz - SECTION / 2 + (b - 1) * PAS);
    if (gros) {
      // nœuds sautés : milieu de leurs voisins (W est impair)
      for (let b = 0; b < W; b += 2) for (let a = 1; a < W; a += 2) H[b * W + a] = (H[b * W + a - 1] + H[b * W + a + 1]) / 2;
      for (let b = 1; b < W; b += 2) for (let a = 0; a < W; a++) H[b * W + a] = (H[(b - 1) * W + a] + H[(b + 1) * W + a]) / 2;
    }
    if (!c.mesh) {
      const g = new THREE.BufferGeometry();
      for (const nom of ['position', 'normal', 'color']) g.setAttribute(nom, new THREE.BufferAttribute(new Float32Array(N * N * 3), 3));
      if (!this.index) {
        const idx = [];
        for (let b = 0; b < N - 1; b++) for (let a = 0; a < N - 1; a++) {
          const k = b * N + a;
          idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
        }
        this.index = new THREE.BufferAttribute(Uint16Array.from(idx), 1);
      }
      g.setIndex(this.index);
      c.mesh = new THREE.Mesh(g, this.g.islands.mats.silhouette);
      c.mesh.name = 'apercu-terre';
      c.mesh.position.set(cx, 0, cz);
      this.g.islands.root.add(c.mesh);
      this.g.islands.cacherSection(c.cle, true);
    }
    const { position, normal, color } = c.mesh.geometry.attributes;
    for (let b = 0; b < N; b++) {
      for (let a = 0; a < N; a++) {
        const k = b * N + a;
        const q = (b + 1) * W + a + 1;
        const h = H[q];
        const nx = (H[q - 1] - H[q + 1]) / (2 * PAS);
        const nz = (H[q - W] - H[q + W]) / (2 * PAS);
        const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        const x = -SECTION / 2 + a * PAS;
        const z = -SECTION / 2 + b * PAS;
        position.setXYZ(k, x, h, z);
        normal.setXYZ(k, nx * inv, inv, nz * inv);
        let col = PALETTES.prairie.sable;
        if (h > -2) {
          const biome = ctx.zones[zoneMer(ctx, cx + x, cz + z)].biome;
          const P = PALETTES[biome];
          col = h > snowLine(cz + z, biome) ? P.neige : 1 - inv > 0.22 ? P.roche : h < 1.4 || biome === 'dunes' ? P.sable : P.herbe;
        }
        color.setXYZ(k, col[0], col[1], col[2]);
      }
    }
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
    c.mesh.geometry.computeBoundingSphere();
    c.sale = false;
    c.gros = gros;
  }

  retirer(c) {
    if (c.mesh) {
      c.mesh.removeFromParent();
      c.mesh.geometry.setIndex(null);
      c.mesh.geometry.dispose();
    }
    this.g.islands.cacherSection(c.cle, false);
    this.carres.delete(c.cle);
  }

  vider() {
    for (const c of [...this.carres.values()]) this.retirer(c);
  }
}

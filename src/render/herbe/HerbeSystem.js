// Herbe en tapis des îles : brins procéduraux dessinés par anneaux autour du joueur (placement.js,
// materiau.js). Pour chaque tuile au mètre active : trois textures 65 × 65 (carte d'herbe du Worker,
// hauteur et couleur du sol, lues dans le maillage de la tuile) et trois maillages instanciés, un par
// anneau, au même semis de brins (de moins en moins de triangles au loin) et au nombre de brins dessinés
// par cellule (drawRange) et la liste de leurs cellules (attribut d'instance aCell). Les listes ne
// sont recalculées que si le joueur ou la caméra bouge de plus de MOVE m, ou si la caméra tourne de
// plus de TURN rad. Herbe couchée par des pousseurs (joueur, animaux, aigle) et fauchée à l'épée
// (masque par tuile qui repousse).
import * as THREE from 'three';
import { ORIGIN, U } from '../../core/globals.js';
import { herbeMaterial, materiauxCuisson } from './materiau.js';
import { Four } from './cuisson.js';
import { FLEURS_PRESETS, cellulesFleuries, fleursGeometrie, fleursMaterial } from './fleurs.js';
import { ESPECES, ESPECES_PRESETS, PALIERS_PLANTES, PLEIN, chargerFleurs, densitesEspeces, especesMaillage, especesMaterial, bornesPlantes, modele, reglerAnneaux, remplir, uniformesAnneau } from './especes.js';
import { paletteHerbe } from '../../world/islands/biomes.js';
import { BLADES, RANGS, brinSommets, brinTriangles, BLADE_WIDTH, CELL, HERBE_PRESETS, PALIERS, brinsPalier, brinsUtiles, cellsForTile, densitesMax, palier } from './placement.js';

const V = 65; // nœuds par côté d'une tuile (TILE + 1)
const MOVE = 0.25;
const TURN = (1 * Math.PI) / 180;
// herbe fauchée : masque de 129 × 129 sur la tuile (au demi-mètre), qui repousse en REGROW s
const CUT_N = 129;
const CUT_STEP = 0.5;
const REGROW = 120;
const PUSHERS = 8;
// préréglages du plus léger au plus dense
const PRESET_ORDER = ['low', 'medium', 'high'];
// la résolution adaptative ne descend pas l'herbe sous « Moyen » (sauf qualité choisie plus basse)
const PRESET_FLOOR = 1;
// masque vide partagé par les tuiles jamais fauchées
const NO_CUT = (() => {
  const tex = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  tex.needsUpdate = true;
  return tex;
})();

// patch d'un anneau : BLADES brins à la suite (côté, hauteur relative, rang du brin), au profil de cet anneau
// (placement.js, RANGS) ; il dessine les n premiers (drawRange)
export function patchGeometry(anneau) {
  const S = brinSommets(anneau);
  const I = brinTriangles(anneau) * 3;
  const pos = new Float32Array(BLADES * S * 3);
  const idx = new Uint16Array(BLADES * I);
  const prof = [];
  const tri = [];
  RANGS[anneau].forEach((t, k, R) => {
    if (k === R.length - 1) {
      prof.push([0, t]);
      tri.push(2 * k - 2, 2 * k - 1, 2 * k);
      return;
    }
    prof.push([-1, t], [1, t]);
    if (k) tri.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
  });
  for (let b = 0; b < BLADES; b++) {
    for (let v = 0; v < S; v++) {
      const k = (b * S + v) * 3;
      pos[k] = prof[v][0];
      pos[k + 1] = prof[v][1];
      pos[k + 2] = b;
    }
    for (let q = 0; q < I; q++) idx[b * I + q] = b * S + tri[q];
  }
  return { position: new THREE.BufferAttribute(pos, 3), index: new THREE.BufferAttribute(idx, 1) };
}

// Carte d'herbe de secours, pour une tuile sans champ du Worker : herbe là où le sol est peint en
// vert (ni chemin, ni sable, ni roche), densité (0,88) et hauteur (0,37 m) de prairie ordinaire.
export function champDeSecours(tile) {
  const out = new Uint8Array(V * V * 4);
  for (let k = 0; k < V * V; k++) {
    const r = tile.colors[k * 3];
    const g = tile.colors[k * 3 + 1];
    const b = tile.colors[k * 3 + 2];
    const green = g > r * 1.03 && g > b * 1.05 && tile.positions[k * 3 + 1] > 0.6;
    out[k * 4] = green ? 224 : 0;
    out[k * 4 + 1] = 79;
    out[k * 4 + 2] = 30;
  }
  return out;
}

function dataTexture(data, format, type, filter) {
  const tex = new THREE.DataTexture(data, V, V, format, type);
  tex.magFilter = filter;
  tex.minFilter = filter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// cellules d'une tuile : toute la place est réservée dès la création d'un anneau. Agrandir ensuite ne sert à rien :
// three garde le nombre d'instances du premier tampon (geometry._maxInstanceCount) et n'affiche que les premières
// rangées de cellules, d'où des rectangles sans herbe ni fleurs autour du joueur (corrigé le 17/12/2026)
export const CELLULES = ((V - 1) / CELL) ** 2;

// maillages des fleurs des prés d'une tuile (aucun tant que le modèle n'est pas chargé)
function especesMaillages(H) {
  return H?.especes?.anneaux ? H.especes.anneaux.flat(2) : [];
}

export class HerbeSystem {
  constructor({ id }) {
    this.id = id;
    this.patch = [0, 1, 2].map(patchGeometry);
    // nappes de fleurs blanches (fleurs.js) : une géométrie par anneau, créée à la première tuile fleurie
    this.fleurs = null;
    this.uFleursN = { value: new THREE.Vector4() };
    // fleurs des prés (especes.js) : modèle chargé une fois, maillages créés à la première image où il est prêt
    this.uEsp = [0, 1, 2].map(uniformesAnneau);
    chargerFleurs().then(() => (this.dirty = true));
    this.enabled = true;
    this.preset = HERBE_PRESETS.medium;
    this.presetName = 'medium';
    this.wanted = 'medium';
    this.camera = null;
    // uniformes communs à toutes les tuiles (par référence)
    this.shared = {
      uFocus: { value: new THREE.Vector3() },
      uRings: { value: new THREE.Vector4() },
      uCounts: { value: new THREE.Vector4() },
      uWidth: { value: BLADE_WIDTH },
      uPushers: { value: Array.from({ length: PUSHERS }, () => new THREE.Vector4()) },
    };
    this.regrowT = 0;
    this.applyPreset();
    this.tiles = new Set();
    // chemins du mode Création : voir appliquerMasque
    this.masque = null;
    this.zone = null;
    this.versionMasque = 0;
    this.lastFocus = new THREE.Vector3(Infinity, 0, Infinity);
    this.lastCam = new THREE.Vector3(Infinity, 0, Infinity);
    this.lastQuat = new THREE.Quaternion();
    this.dirty = true;
    this.frustum = new THREE.Frustum();
    this._m = new THREE.Matrix4();
    this._s = new THREE.Sphere(new THREE.Vector3(), 2.5);
    this._lists = [[], [], []];
    this._paliers = PALIERS.map(() => []);
    this.four = new Four(this.shared); // brins calculés une fois par image (cuisson.js)
    this.stats = { cells: 0, blades: 0, fleurs: 0, especes: 0, updateMs: 0, updates: 0 };
  }

  applyPreset() {
    const P = this.preset;
    this.shared.uRings.value.set(P.rings[0], P.rings[1], P.rings[2], P.fade);
    this.shared.uCounts.value.set(P.blades[0], P.blades[1], P.blades[2], BLADES);
    const F = FLEURS_PRESETS[this.presetName];
    this.uFleursN.value.set(F[0], F[1], F[2], 0);
    reglerAnneaux(this.uEsp, this.presetName);
    this.dirty = true;
  }

  // préréglage voulu (qualité du jeu) ; la résolution adaptative peut descendre en dessous (stepDown)
  setPreset(name) {
    if (!HERBE_PRESETS[name]) return;
    this.wanted = name;
    this.use(name);
  }

  use(name) {
    if (name === this.presetName) return;
    this.presetName = name;
    this.preset = HERBE_PRESETS[name];
    this.applyPreset();
  }

  // Le jeu ralentit : un cran d'herbe en moins (rend false s'il n'y en a plus à enlever). Plancher
  // « Moyen » : l'herbe coûte peu au GPU (≈ 0,1 ms pour 36 000 brins, 21/11/2026) et l'anneau
  // lointain de « Bas » manque ; c'est la résolution qui prend le relais (Pipeline.adapt).
  stepDown() {
    if (!this.enabled) return false;
    const i = PRESET_ORDER.indexOf(this.presetName);
    if (i <= Math.min(PRESET_FLOOR, PRESET_ORDER.indexOf(this.wanted || 'medium'))) return false;
    this.use(PRESET_ORDER[i - 1]);
    return true;
  }

  // Le jeu a de la marge : un cran de plus, sans dépasser la qualité choisie
  stepUp() {
    const i = PRESET_ORDER.indexOf(this.presetName);
    const max = PRESET_ORDER.indexOf(this.wanted || 'medium');
    if (i >= max) return false;
    this.use(PRESET_ORDER[i + 1]);
    return true;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!on) for (const t of this.tiles) for (const r of [...t.herbe.rings, ...(t.herbe.fleurs || []), ...especesMaillages(t.herbe)]) r.mesh.visible = false;
    this.dirty = true;
  }

  // Tuile au mètre ajoutée par IslandManager (t : sa tuile, tile : les données du Worker) ; id :
  // identifiant du terrain sous l'herbe (sans contour entre brins et sol), celui des îles par défaut ;
  // palette du biome de la tuile, sinon de l'île
  addTile(e, t, tile, id = this.id) {
    const champ = dataTexture(tile.herbe ? new Uint8Array(tile.herbe) : champDeSecours(tile), THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
    const haut = new Float32Array(V * V);
    const sol = new Uint8Array(V * V * 4);
    const hautTex = dataTexture(haut, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter);
    const solTex = dataTexture(sol, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
    const palette = paletteHerbe(tile.biome || e.desc.biome || 'prairie');
    // biome voisin mêlé au nœud (canal A de la carte d'herbe) ; le même sinon
    const palette2 = paletteHerbe(tile.biome2 || tile.biome || e.desc.biome || 'prairie');
    const material = herbeMaterial({ id, shared: this.shared, champ, sol: solTex, haut: hautTex, coupe: NO_CUT, x0: t.x0, z0: t.z0, palette, palette2 });
    const cuits = materiauxCuisson(material);
    // un maillage par anneau et par palier de densité (placement.js, PALIERS)
    const rings = [0, 1, 2].flatMap((r) => PALIERS.map(() => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', this.patch[r].position);
      geo.setIndex(this.patch[r].index);
      const cells = new THREE.InstancedBufferAttribute(new Float32Array(2 * CELLULES), 2);
      cells.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aCell', cells);
      const cases = new THREE.InstancedBufferAttribute(new Float32Array(CELLULES), 1);
      cases.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aCase', cases);
      geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = `herbe-anneau-${r}`;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.visible = false;
      t.group.add(mesh);
      return { mesh, geo, cells, cases, points: this.four.points(cells, cases, cuits.cuisson) };
    }));
    const semis = this.semer(e, t, material);
    t.herbe = { ...semis, e, champ, champData: champ.image.data, hautTex, solTex, haut, sol, material, cuits, rings, densMax: null, densVue: -1, coupe: null, coupeTex: null, densite: null };
    this.appliquerMasque(t);
    this.readGround(t);
    this.tiles.add(t);
    this.dirty = true;
  }

  // Fleurs blanches de la tuile : un maillage par anneau, aux seules cellules touchées par une nappe (fleurs.js)
  semer(e, t, material) {
    const dens = densitesEspeces(e.desc.x + t.x0, e.desc.z + t.z0, (V - 1) / CELL);
    const especes = dens && { dens, anneaux: null, mats: null };
    const nappes = cellulesFleuries(e.desc.x + t.x0, e.desc.z + t.z0, (V - 1) / CELL);
    if (!nappes) return { nappes: null, fleurs: null, matFleurs: null, especes };
    this.fleurs ||= [0, 1, 2].map(fleursGeometrie);
    const matFleurs = fleursMaterial(material, this.uFleursN);
    const fleurs = this.fleurs.map((g, r) => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', g.position);
      geo.setAttribute('normal', g.normal);
      geo.setAttribute('aInfo', g.aInfo);
      const R = { mesh: null, geo, cells: null, sommets: g.sommets };
      this.cellules(R, CELLULES);
      geo.instanceCount = 0;
      R.mesh = new THREE.Mesh(geo, matFleurs);
      R.mesh.name = `fleurs-anneau-${r}`;
      R.mesh.frustumCulled = false;
      R.mesh.visible = false;
      t.group.add(R.mesh);
      return R;
    });
    return { nappes, fleurs, matFleurs, especes };
  }

  // Fleurs des prés de la tuile (especes.js) : premier anneau, une plante en relief par espèce ; deux autres, les
  // portraits de toutes les espèces
  planter(t) {
    const H = t.herbe;
    const E = H.especes;
    E.mats = this.uEsp.map((u) => especesMaterial(H.material, u));
    E.anneaux = [
      modele.plantes.map((g, s) => PALIERS_PLANTES.map((part) => especesMaillage(g, E.mats[0], CELLULES, `fleurs-${ESPECES[s]}`, part * PLEIN[s], PLEIN[s]))),
      especesMaillage(modele.portraits, E.mats[1], CELLULES, 'fleurs-portraits-1'),
      especesMaillage(modele.portraits, E.mats[2], CELLULES, 'fleurs-portraits-2'),
    ];
    for (const R of especesMaillages(H)) t.group.add(R.mesh);
  }

  // place pour n cellules dans un anneau
  cellules(R, n) {
    R.cells = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    R.cells.setUsage(THREE.DynamicDrawUsage);
    R.geo.setAttribute('aCell', R.cells);
  }

  // hauteur et couleur du sol lues dans le maillage de la tuile (à l'arrivée et après un terrassement)
  readGround(t) {
    const H = t.herbe;
    const pos = t.mesh.geometry.attributes.position.array;
    const col = t.mesh.geometry.attributes.color.array;
    for (let k = 0; k < V * V; k++) {
      H.haut[k] = pos[k * 3 + 1];
      H.sol[k * 4] = Math.round(Math.min(1, col[k * 3]) * 255);
      H.sol[k * 4 + 1] = Math.round(Math.min(1, col[k * 3 + 1]) * 255);
      H.sol[k * 4 + 2] = Math.round(Math.min(1, col[k * 3 + 2]) * 255);
      H.sol[k * 4 + 3] = 255;
    }
    H.hautTex.needsUpdate = true;
    H.solTex.needsUpdate = true;
  }

  // Chemins posés en mode Création (world/chemins/) : l'herbe disparaît sous les dalles. masque(x, z)
  // (absolu) → vrai sous un chemin ; zone(x0, z0, x1, z1) → vrai si un chemin touche la zone (évite le
  // parcours des tuiles sans chemin). Un nœud de la carte d'herbe (canal R, densité) est vidé si l'un des
  // quatre points à ± 0,45 m autour est couvert ; la densité d'origine est gardée pour revenir en arrière.
  appliquerMasque(t) {
    const H = t.herbe;
    if (!H) return;
    const ox = H.e.desc.x + t.x0;
    const oz = H.e.desc.z + t.z0;
    const m = this.masque;
    const actif = m && (!this.zone || this.zone(ox - 1, oz - 1, ox + V, oz + V));
    if (!actif && !H.densite) return;
    const d = H.champData;
    if (!H.densite) {
      H.densite = new Uint8Array(V * V);
      for (let k = 0; k < V * V; k++) H.densite[k] = d[k * 4];
    }
    let change = false;
    for (let j = 0; j < V; j++) {
      for (let i = 0; i < V; i++) {
        const k = j * V + i;
        const x = ox + i;
        const z = oz + j;
        const couvert = actif && (m(x - 0.45, z - 0.45) || m(x + 0.45, z - 0.45) || m(x - 0.45, z + 0.45) || m(x + 0.45, z + 0.45));
        const v = couvert ? 0 : H.densite[k];
        if (d[k * 4] !== v) {
          d[k * 4] = v;
          change = true;
        }
      }
    }
    if (change) H.champ.needsUpdate = true;
    if (!actif) H.densite = null;
  }

  // tuiles qui touchent la zone (absolue) : masque réappliqué
  remasquer(x0, z0, x1, z1) {
    this.versionMasque++; // l'herbe lointaine (herbeLoin.js) relit aussi ses chemins
    for (const t of this.tiles) {
      const ox = t.herbe.e.desc.x + t.x0;
      const oz = t.herbe.e.desc.z + t.z0;
      if (ox > x1 + 1 || ox + V < x0 - 1 || oz > z1 + 1 || oz + V < z0 - 1) continue;
      this.appliquerMasque(t);
    }
  }

  removeTile(t) {
    const H = t.herbe;
    if (!H) return;
    for (const r of [...H.rings, ...(H.fleurs || []), ...especesMaillages(H)]) {
      t.group.remove(r.mesh);
      r.geo.dispose();
    }
    for (const r of H.rings) this.four.retirer(r.points);
    H.cuits.cuisson.dispose();
    H.cuits.cuit.dispose();
    H.material.dispose();
    H.matFleurs?.dispose();
    for (const m of H.especes?.mats || []) m.dispose();
    H.coupeTex?.dispose();
    H.champ.dispose();
    H.hautTex.dispose();
    H.solTex.dispose();
    t.herbe = null;
    this.tiles.delete(t);
  }

  // Pousseurs de l'image : liste de { x, z (absolus), r (m), s (0 à 1) }, PUSHERS au plus
  setPushers(list) {
    const P = this.shared.uPushers.value;
    for (let k = 0; k < PUSHERS; k++) {
      const p = list[k];
      if (p) P[k].set(p.x - ORIGIN.x, p.z - ORIGIN.z, p.r, p.s);
      else P[k].set(0, 0, 0, 0);
    }
  }

  // Herbe au point absolu (x, z) : densité (0 à 1, moins la fauche) et hauteur (m). Le même objet est rendu à chaque appel
  herbeA(x, z) {
    const out = (this._herbeA ||= { d: 0, h: 0 });
    out.d = out.h = 0;
    if (!this.enabled) return out;
    for (const t of this.tiles) {
      const H = t.herbe;
      const lx = x - H.e.desc.x - t.x0;
      const lz = z - H.e.desc.z - t.z0;
      if (!t.active || lx < 0 || lz < 0 || lx > V - 1 || lz > V - 1) continue;
      const k = (Math.round(lz) * V + Math.round(lx)) * 4;
      const fauche = H.coupe ? H.coupe[Math.round(lz / CUT_STEP) * CUT_N + Math.round(lx / CUT_STEP)] / 255 : 0;
      out.d = (H.champData[k] / 255) * (1 - fauche);
      out.h = (H.champData[k + 1] / 255) * 1.2;
      break;
    }
    return out;
  }

  // Fauche l'herbe dans un disque (x, z absolus, rayon r) : rend la part de l'herbe touchée qui
  // était haute (0 si le disque ne touche que du sol nu ou de l'herbe déjà fauchée).
  cut(x, z, r) {
    let cells = 0;
    let grass = 0;
    for (const t of this.tiles) {
      if (!t.active) continue;
      const H = t.herbe;
      const lx = x - H.e.desc.x - t.x0;
      const lz = z - H.e.desc.z - t.z0;
      if (lx < -r || lz < -r || lx > V - 1 + r || lz > V - 1 + r) continue;
      if (!H.coupe) {
        H.coupe = new Uint8Array(CUT_N * CUT_N);
        H.coupeTex = new THREE.DataTexture(H.coupe, CUT_N, CUT_N, THREE.RedFormat, THREE.UnsignedByteType);
        H.coupeTex.unpackAlignment = 1;
        H.coupeTex.magFilter = H.coupeTex.minFilter = THREE.LinearFilter;
        this.coupe(H, H.coupeTex);
      }
      const i0 = Math.max(0, Math.floor((lx - r) / CUT_STEP));
      const i1 = Math.min(CUT_N - 1, Math.ceil((lx + r) / CUT_STEP));
      const j0 = Math.max(0, Math.floor((lz - r) / CUT_STEP));
      const j1 = Math.min(CUT_N - 1, Math.ceil((lz + r) / CUT_STEP));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(i * CUT_STEP - lx, j * CUT_STEP - lz);
          if (d > r) continue;
          const k = j * CUT_N + i;
          const v = Math.round(255 * Math.min(1, (r - d) / 0.4));
          const ci = Math.min(V - 1, Math.round(i * CUT_STEP));
          const cj = Math.min(V - 1, Math.round(j * CUT_STEP));
          const dens = H.champData[(cj * V + ci) * 4] / 255;
          cells++;
          grass += dens * (1 - H.coupe[k] / 255);
          if (v > H.coupe[k]) H.coupe[k] = v;
        }
      }
      H.coupeTex.needsUpdate = true;
    }
    return cells ? grass / cells : 0;
  }

  // masque de fauche de la tuile (les brins et les fleurs ont chacun leur jeu d'uniformes)
  coupe(H, tex) {
    H.material.uniforms.uCoupe.value = tex;
    if (H.matFleurs) H.matFleurs.uniforms.uCoupe.value = tex;
  }

  // Repousse de l'herbe fauchée (appelée à chaque image, travail une fois par seconde)
  regrow(dt) {
    this.regrowT += dt;
    if (this.regrowT < 1) return;
    const step = Math.max(1, Math.round((255 * this.regrowT) / REGROW));
    this.regrowT = 0;
    for (const t of this.tiles) {
      const H = t.herbe;
      if (!H.coupe) continue;
      let any = false;
      const c = H.coupe;
      for (let k = 0; k < c.length; k++) {
        if (!c[k]) continue;
        c[k] = c[k] > step ? c[k] - step : 0;
        if (c[k]) any = true;
      }
      if (any) H.coupeTex.needsUpdate = true;
      else {
        H.coupeTex.dispose();
        H.coupe = null;
        H.coupeTex = null;
        this.coupe(H, NO_CUT);
      }
    }
  }

  // Juste avant la scène (Pipeline.avantScene), une fois les ombres faites : calcule chaque brin une fois. Le style peint
  // et les cartes graphiques sans cibles flottantes gardent le calcul sur place
  cuire(renderer, camera) {
    if (!this.enabled) return;
    const oui = U.uStyle.value > 0.5 && this.four.possible(renderer);
    let brins = false;
    for (const t of this.tiles) {
      const H = t.herbe;
      const mat = oui ? H.cuits.cuit : H.material;
      for (const R of H.rings) {
        if (R.mesh.material !== mat) R.mesh.material = mat;
        R.points.visible = oui && R.mesh.visible && t.group.visible;
        if (!R.points.visible) continue;
        R.points.matrixWorld.copy(R.mesh.matrixWorld);
        brins = true;
      }
    }
    if (brins) this.four.cuire(renderer, camera, this.stats.blades);
  }

  // Une fois par image : focus = joueur (coordonnées de la scène)
  update(focus) {
    const cam = this.camera;
    if (!cam) return;
    this.shared.uFocus.value.copy(focus);
    U.uTapis.value.set(focus.x, focus.z, this.preset.rings[2], this.enabled && this.tiles.size ? 1 : 0);
    if (!this.enabled) return;
    const moved = focus.distanceTo(this.lastFocus) > MOVE || cam.position.distanceTo(this.lastCam) > MOVE || cam.quaternion.angleTo(this.lastQuat) > TURN;
    if (!moved && !this.dirty) return;
    const t0 = performance.now();
    this.lastFocus.copy(focus);
    this.lastCam.copy(cam.position);
    this.lastQuat.copy(cam.quaternion);
    this.dirty = false;
    cam.updateMatrixWorld();
    this._m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this._m);
    const P = this.preset;
    let cells = 0;
    let blades = 0; // brins dessinés ; c'est aussi la place du prochain dans l'image de travail (cuisson.js)
    let fleurs = 0;
    let especes = 0;
    const nF = FLEURS_PRESETS[this.presetName];
    const nE = ESPECES_PRESETS[this.presetName] || ESPECES_PRESETS.medium;
    const nC = (V - 1) / CELL;
    for (const t of this.tiles) {
      const H = t.herbe;
      const show = t.active && t.group.visible !== false;
      if (!show) {
        for (const r of H.rings) r.mesh.visible = false;
        for (const r of H.fleurs || []) r.mesh.visible = false;
        for (const r of especesMaillages(H)) r.mesh.visible = false;
        continue;
      }
      const e = H.e;
      // densité la plus forte par cellule, relue quand la carte d'herbe change (chemins)
      if (H.densVue !== H.champ.version) {
        H.densMax = densitesMax(H.champData, V);
        H.densVue = H.champ.version;
      }
      // repère de l'île : scène = île + desc − ORIGIN
      const ox = e.desc.x - ORIGIN.x;
      const oz = e.desc.z - ORIGIN.z;
      const fx = focus.x - ox;
      const fz = focus.z - oz;
      const s = this._s;
      const visible = (cx, cz) => {
        const i = Math.max(0, Math.min(V - 1, Math.round(cx - t.x0)));
        const j = Math.max(0, Math.min(V - 1, Math.round(cz - t.z0)));
        s.center.set(cx + ox, H.haut[j * V + i] + 0.5, cz + oz);
        return this.frustum.intersectsSphere(s);
      };
      cells += cellsForTile(t.x0, t.z0, V - 1, fx, fz, P, this._lists, visible);
      for (let r = 0; r < 3; r++) {
        const list = this._lists[r];
        // cellules rangées par nombre de brins utiles
        const G = this._paliers;
        for (const g of G) g.length = 0;
        for (let q = 0; q < list.length; q += 2) {
          const part = H.densMax[((list[q + 1] - t.z0) / CELL) * nC + (list[q] - t.x0) / CELL] / 255;
          const p = palier(brinsUtiles(Math.hypot(list[q] + CELL / 2 - fx, list[q + 1] + CELL / 2 - fz), P, part), P.blades[r]);
          if (p >= 0) G[p].push(list[q], list[q + 1]);
        }
        for (let p = 0; p < G.length; p++) {
          const R = H.rings[r * G.length + p];
          const count = G[p].length / 2;
          const n = brinsPalier(P.blades[r], p);
          R.mesh.visible = count > 0 && n > 0;
          R.geo.instanceCount = count;
          if (!R.mesh.visible) continue;
          R.cells.array.set(G[p]);
          R.cells.clearUpdateRanges();
          R.cells.addUpdateRange(0, count * 2);
          R.cells.needsUpdate = true;
          R.geo.setDrawRange(0, n * brinTriangles(r) * 3);
          for (let c = 0; c < count; c++) R.cases.array[c] = blades + c * n;
          R.cases.clearUpdateRanges();
          R.cases.addUpdateRange(0, count);
          R.cases.needsUpdate = true;
          R.points.geometry.instanceCount = count;
          R.points.geometry.setDrawRange(0, n);
          blades += count * n;
        }
        // fleurs des prés : les mêmes cellules, réduites à celles où l'espèce pousse
        const E = H.especes;
        if (E && modele.pret) {
          if (!E.anneaux) this.planter(t);
          const A = E.anneaux[r];
          if (!nE[r]) for (const R of [A].flat(2)) R.mesh.visible = false;
          else if (r === 0) A.forEach((L, s) => L.forEach((R, p) => (especes += remplir(R, list, E.dens, nC, t.x0, t.z0, s, bornesPlantes(s, p, nE[0])))));
          else especes += remplir(A, list, E.dens, nC, t.x0, t.z0, -1);
        }
        if (!H.fleurs) continue;
        // fleurs : les mêmes cellules, réduites à celles d'une nappe
        const F = H.fleurs[r];
        let k = 0;
        for (let q = 0; nF[r] && q < list.length; q += 2) {
          if (!H.nappes[((list[q + 1] - t.z0) / CELL) * nC + (list[q] - t.x0) / CELL]) continue;
          F.cells.array[k * 2] = list[q];
          F.cells.array[k * 2 + 1] = list[q + 1];
          k++;
        }
        F.cells.clearUpdateRanges();
        F.cells.addUpdateRange(0, k * 2);
        F.cells.needsUpdate = k > 0;
        F.geo.instanceCount = k;
        F.geo.setDrawRange(0, nF[r] * F.sommets);
        F.mesh.visible = k > 0;
        fleurs += k * nF[r];
      }
    }
    this.stats.cells = cells;
    this.stats.blades = blades;
    this.stats.fleurs = fleurs;
    this.stats.especes = especes;
    this.stats.updateMs = performance.now() - t0;
    this.stats.updates++;
  }
}


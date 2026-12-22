// Gestionnaire des îles de l'archipel : toutes les silhouettes dès le démarrage, puis
// trois niveaux de détail (silhouette, île entière à 4 m, tuiles au mètre), lieux
// fusionnés par île, eau douce, végétation instanciée, faune, planchers, obstacles,
// relief pour la marche, découvertes et fenêtre de profondeur pour l'océan.
// La construction passe par une file de travaux plafonnée (4 ms par image).
import * as THREE from 'three';
import { U, ORIGIN, LAYER_SHADOW, nextId } from '../../core/globals.js';
import { toonMaterial, foliageMaterial, grassMaterial, feuilleMaterial } from '../../render/shaders/materials.js';
import { feuillesAtlas, ecorceTexture, grappesAtlas } from '../../render/textures.js';
import { ArbresProches } from './arbresProches.js';
import { ISLANDS, ISLAND_BY_ID, islandsInRange } from './regions.js';
import { KINDS, KIND_RADIUS, STRIDE, TREES } from './gen/kinds.js';
import { Surface, TILE, MARGE_LOIN } from './gen/surface.js';
import { bloomColorOf } from './gen/zones.js';
import { BIOMES, PALETTES_HERBE, paletteHerbe } from './biomes.js';
import { kindModel, CAP_COLORS, ROCKY } from '../../models/vegetation.js';
// rochers à matière de pierre (les filons et l'obsidienne gardent la leur)
const ROCHES = new Set(['rocher', 'rocher_mousse']);
import { GRIMPE } from '../../models/physique.gen.js';
import { HerbeSystem } from '../../render/herbe/HerbeSystem.js';
import { FleursLoin } from '../../render/herbe/fleursLoin.js';
import { partModel, rotY, recolorPart } from '../../models/lieux.js';
import { NavireVolant } from '../plateau/NavireVolant.js';
import { FlotteFleuve } from '../fleuve/FlotteFleuve.js';
import { FLOTTE } from '../fleuve/navires.js';
import { Dirigeables } from '../ciel/Dirigeables.js';
import { MAT } from '../../models/kit/materials.js';
import { trierParCellule, decouper, majCellule, decouperMaillage } from './cellules.js';
import { buildRivers, buildLake, buildFallFoam } from '../env/rivers.js';
import { setGroundProvider, addObstacles, removeObstacles } from '../navigation.js';
import { valeur, unirBoites, PAS } from '../edition/couche.js';
import { COUCHE } from '../edition/terrain.js';
import { distanceTerre } from '../edition/terres.js';
import { decalage } from '../edition/formes.js';
import { solEaux, niveauEaux, toucheEaux, procheEaux, coupeEaux } from '../edition/eaux.js';
import { EauxPosees } from '../env/eauxPosees.js';
import { contexteMer, hauteurMer, merPorte } from './gen/mer.js';

export const LOD_DIST = [220, 1100]; // au-delà : silhouette (LOD2) ; 600 jusqu'au 17/12/2026 (lieux et rivières vus de plus loin)
// île entière : relief au pas double (8 m) au-delà de cette distance de son bord
const RELIEF_LOIN = 260;
// clé stable d'un lieu généré (type et place au décimètre) : retraits du mode Création (poses.json)
export const cleLieu = (p) => `${p.t}@${Math.round(p.x * 10) / 10},${Math.round(p.z * 10) / 10}`;
const HYST = 30;
const DEPTH_SIZE = 1536;
const DEPTH_RES = 512;
const SMALL_DIST = 90; // petite végétation visible jusqu'à cette distance du centre des tuiles
const BUDGET_MS = 4;

const SHADOW_KINDS = new Set([...TREES, 'rocher', 'rocher_mousse', 'filon_cuivre', 'filon_fer', 'obsidienne', 'souche']);
const GRASSY = new Set(['herbe']);
// obstacles bas : on peut trébucher dessus en courant trop vite (les arbres, eux, arrêtent)
const LOW_KINDS = new Set(['arbuste', 'buisson_baies', 'buisson_fleuri', 'rocher', 'rocher_mousse', 'souche', 'bois_mort', 'filon_cuivre', 'filon_fer', 'obsidienne', 'cristal', 'potiron']);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

function composeItem(items, k, grass, out) {
  const sc = items[k + 5];
  const vr = items[k + 6];
  _p.set(items[k + 1], items[k + 2] - 0.04, items[k + 3]);
  _q.setFromAxisAngle(_up, items[k + 4]);
  if (grass) _s.set(sc * 1.3, sc * (1.1 + vr * 0.5), sc * 1.3);
  else _s.set(sc, sc, sc);
  return out.compose(_p, _q, _s);
}

function meshGeometry(d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3));
  g.setAttribute('color', new THREE.BufferAttribute(d.colors, 3));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.computeBoundingSphere();
  return g;
}

// géométries des éléments de lieux mises en cache (maisons, lanternes… se répètent)
const BLOOMS = [];
const bloomColor = (i) => (BLOOMS[i] ||= new THREE.Color(bloomColorOf(i)));
const partCache = new Map();
const flat = (g) => (g.index ? g.toNonIndexed() : g);
function partGeometries(p) {
  const key = JSON.stringify([p.t, p.v, p.forme, p.len && Math.round(p.len), p.w && Math.round(p.w), p.d && Math.round(p.d), p.size && Math.round(p.size * 10), p.kind, p.stone, p.sand, p.rise && Math.round(p.rise * 2), p.count, p.merchant, p.x1 !== undefined ? Math.round(Math.hypot(p.x1 - p.x, p.z1 - p.z)) : 0, p.y1 !== undefined ? Math.round((p.y1 - p.y) * 2) : 0]);
  let c = partCache.get(key);
  if (c) return c;
  const m = partModel(p);
  if (!m) return null;
  // bâtiment visitable (kit/interieur.js) posé par la génération : salle et vantail fermé fondus dans le
  // maillage du lieu, porte fermée (les portes ne s'ouvrent que sur les poses du mode Création)
  if (m.portes?.length && m.solid) {
    if (m.interieur?.parts.length) m.solid.addBuilt(m.interieur.build());
    for (const d of m.portes) m.solid.addBuilt(d.geo, { p: d.pivot });
    m.obstacles = [...(m.obstacles || []), ...m.portes.flatMap((d) => d.ferme || [])];
  }
  c = {
    solid: m.solid?.parts.length ? flat(m.solid.build()) : null,
    glow: m.glow?.parts.length ? flat(m.glow.build()) : null,
    anim: (m.anim || []).map((a) => ({ ...a, geo: a.builder.build() })),
    wheel: m.wheel ? m.wheel.build() : null,
    obstacles: m.obstacles || [],
    decks: m.decks || [],
  };
  if (partCache.size > 900) partCache.delete(partCache.keys().next().value);
  partCache.set(key, c);
  return c;
}

// Accumulateur de géométrie : les éléments de lieux sont transformés directement dans des tampons
// qui grossissent, ce qui évite un clone par élément et la fusion finale (≈ 40 ms sur un village).
const ACC_ATTRS = [['position', 3], ['normal', 3], ['color', 3], ['aId', 1], ['aTint', 1], ['aSway', 1]];
const _nm = new THREE.Matrix3();
const _bc = new THREE.Vector3();
const _bp = new THREE.Vector3();
class GeoAcc {
  constructor() {
    this.n = 0;
    this.cap = 0;
    this.a = {};
    // boîte englobante tenue à jour élément par élément (pas de passe complète à l'assemblage)
    this.box = new THREE.Box3();
  }

  reserve(n) {
    if (this.n + n <= this.cap) return;
    const cap = Math.max(4096, (this.n + n) * 2);
    for (const [name, size] of ACC_ATTRS) {
      const next = new Float32Array(cap * size);
      if (this.a[name]) next.set(this.a[name].subarray(0, this.n * size));
      this.a[name] = next;
    }
    this.cap = cap;
  }

  push(g, m, p) {
    const pos = g.attributes.position.array;
    const n = pos.length / 3;
    this.reserve(n);
    if (!g.boundingSphere) g.computeBoundingSphere();
    const bs = g.boundingSphere;
    _bc.copy(bs.center).applyMatrix4(m);
    this.box.expandByPoint(_bp.copy(_bc).addScalar(bs.radius));
    this.box.expandByPoint(_bp.copy(_bc).addScalar(-bs.radius));
    const o = this.n;
    const e = m.elements;
    const P = this.a.position;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3];
      const y = pos[i * 3 + 1];
      const z = pos[i * 3 + 2];
      const j = (o + i) * 3;
      P[j] = e[0] * x + e[4] * y + e[8] * z + e[12];
      P[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      P[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const nor = g.attributes.normal?.array;
    if (nor) {
      const ne = _nm.getNormalMatrix(m).elements;
      const N = this.a.normal;
      for (let i = 0; i < n; i++) {
        const x = nor[i * 3];
        const y = nor[i * 3 + 1];
        const z = nor[i * 3 + 2];
        const j = (o + i) * 3;
        N[j] = ne[0] * x + ne[3] * y + ne[6] * z;
        N[j + 1] = ne[1] * x + ne[4] * y + ne[7] * z;
        N[j + 2] = ne[2] * x + ne[5] * y + ne[8] * z;
      }
    }
    for (const [name, size] of ACC_ATTRS) {
      if (name === 'position' || name === 'normal') continue;
      const src = g.attributes[name]?.array;
      if (src) this.a[name].set(src, o * size);
      else this.a[name].fill(name === 'color' ? 1 : 0, o * size, (o + n) * size);
    }
    if (p) recolorPart(p, this.a.color, this.a.aTint, o, o + n);
    this.n += n;
  }

  build() {
    const g = new THREE.BufferGeometry();
    // tampon presque plein : on garde une vue (pas de copie) ; sinon on copie pour rendre la mémoire
    const view = this.n > this.cap * 0.75;
    for (const [name, size] of ACC_ATTRS) {
      const arr = view ? this.a[name].subarray(0, this.n * size) : this.a[name].slice(0, this.n * size);
      g.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    g.boundingSphere = this.box.getBoundingSphere(new THREE.Sphere());
    g.boundingBox = this.box.clone();
    this.a = {};
    return g;
  }
}

export class IslandManager {
  constructor({ root, leafTex, onDiscover = null, hiddenItems = null, lieuxRetires = null, terraDiffs = null, onNear = null, onPoi = null }) {
    // terrain aplani sous les chemins (mode Création) : aplatDe(e) → { "i,j": décalage } ou null (Chemins.js)
    this.aplatDe = null;
    this.root = root;
    this.onDiscover = onDiscover;
    this.hiddenItems = hiddenItems;
    // lieux générés retirés en mode Création (src/world/poses.json) : Set des clés cleLieu() d'une île,
  // assemblés puis effacés (setLieuVisible), planchers écartés
    this.lieuxRetires = lieuxRetires;
    this.terraDiffs = terraDiffs;
    this.onNear = onNear;
    this.onPoi = onPoi;
    // découvertes (îles, lieux) : coupées par la carte 3D et le mode Création, qui survolent le monde
    this.decouvrir = true;
    // Atelier du monde : îles touchées par l'aperçu du geste en cours, dernier envoi de la couche au Worker
    this.gesteIds = new Set();
    this.coucheReq = 0;
    this.onRelief = null; // (boîte absolue) : relief final en place (chênes, chemins, objets à reposer)
    this.alt = 0; // hauteur de la caméra de la carte 3D au-dessus du point visé (0 en jeu)
    this.fauna = null;
    this.entries = new Map();
    this.jobs = [];
    this.inflight = 0;
    this.req = 0;
    this.last = { x: Infinity, z: Infinity };
    this.refreshT = 0;
    this.stats = { jobs: 0, jobMs: 0, maxFrameMs: 0, workerMs: [], tileMs: [], requests: 0, errors: 0 };
    this.discovered = new Set();
    this.seenPois = new Set();
    this.player = { x: 0, z: 0 };

    this.terrainId = nextId();
    this.mats = {
      tile: toonMaterial({ vertexColors: true, terrain: true, paths: false, id: this.terrainId, rim: 0.6 }),
      solid: toonMaterial({ ...MAT.solid }),
      glow: toonMaterial({ ...MAT.glow }),
      // touffes des buissons et des autres végétaux : un peu de translucidité vers le soleil
      // buissons et autres touffes : grappes de feuilles (bord découpé) plutôt que pompons ronds
      foliage: foliageMaterial({ leafTex: grappesAtlas(), ...MAT.foliage, vitrail: 0.45 }),
      grass: grassMaterial({ id: this.terrainId, palette: paletteHerbe('prairie') }),
      flower: toonMaterial({ ...MAT.flower }),
      far: toonMaterial({ vertexColors: true, rim: 0.4, outline: 0.6 }),
      silhouette: toonMaterial({ vertexColors: true, terrain: true, paths: false, id: this.terrainId, rim: 0.4 }),
      struct: toonMaterial({ ...MAT.struct }),
      structGlow: toonMaterial({ ...MAT.structGlow }),
      proxy: new THREE.MeshBasicMaterial(),
    };
    // feuillus (arbre fractal, kit/arbreFractal.js) : écorce peinte ; version forêt (touffes, qui s'effacent
    // près du joueur) et version proche (feuilles une à une), voir arbresProches.js
    const ecorce = ecorceTexture();
    const atlas = feuillesAtlas();
    this.mats.solidArbre = toonMaterial({ ...MAT.solid, ecorce, lod: 'loin' });
    // rochers et rochers moussus : matière de pierre (ROCHE, materials.js)
    this.mats.solidRoche = toonMaterial({ ...MAT.solid, roche: true });
    this.mats.solidMousse = toonMaterial({ ...MAT.solid, roche: 'mousse' });
    // version forêt : grappes de feuilles (bord découpé, trouées) au lieu du pompon rond
    this.mats.foliageArbre = foliageMaterial({ leafTex: grappesAtlas(), ...MAT.foliage, lod: 'loin', vitrail: 0.7 });
    this.proches = new ArbresProches({
      root,
      mats: {
        bois: toonMaterial({ ...MAT.solid, ecorce, lod: 'proche' }),
        feuilles: feuilleMaterial({ leafTex: atlas, wind: MAT.solid.wind, vitrail: 0.8 }),
        chute: feuilleMaterial({ leafTex: atlas, wind: MAT.solid.wind, lod: null, chute: true }),
      },
    });
    // herbe en tapis des tuiles au mètre (brins procéduraux, render/herbe/)
    this.herbe = new HerbeSystem({ id: this.terrainId });
    // nappes de fleurs blanches au-delà du tapis, jusqu'à 750 m
    this.fleursLoin = new FleursLoin({ id: this.terrainId, herbe: this.herbe });
    this._focus = new THREE.Vector3();
    // lacs et cours d'eau posés dans l'Atelier ; eauxH : ceux que porte déjà le relief chargé (apercuFormes)
    this.eaux = new EauxPosees({ root });
    this.eauxH = COUCHE.eaux;
    // silhouettes d'ombre des couronnes : 20 triangles (80 en détail 1), 30 000 par île proche dans les ombres
    this.proxyGeo = new THREE.IcosahedronGeometry(1, 0);
    this.anims = []; // ailes de moulin, roues à aubes
    // le Navire-forteresse qui vole autour du Plateau venté (décor), et l'essai du 22/12/2026 qui le remplace : des navires
    // simples à flot sur le fleuve (réglages et retour en arrière : fleuve/navires.js)
    this.navire = FLOTTE.navireVolant ? new NavireVolant({ root, material: this.mats.struct }) : null;
    this.flotte = FLOTTE.active ? new FlotteFleuve({ root, material: this.mats.struct }) : null;
    // les dirigeables qui croisent vers 400 m au-dessus de l'archipel (décor)
    this.dirigeables = new Dirigeables({ root, material: this.mats.struct });

    this.worker = new Worker(new URL('./worldWorker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e) => this.onMessage(e.data);
    this.worker.onerror = (e) => console.error('worker', e.message);

    this.depth = { cx: Infinity, cz: Infinity, pending: false, tex: null };
    setGroundProvider((x, z) => this.heightAt(x, z));
  }

  // ---------------------------------------------------------------------------
  update(dt, px, pz) {
    const t0 = performance.now();
    this.player.x = px;
    this.player.z = pz;
    this.refreshT -= dt;
    if (this.refreshT <= 0 || Math.hypot(px - this.last.x, pz - this.last.z) > 20) {
      this.refreshT = 0.25;
      this.last.x = px;
      this.last.z = pz;
      this.refresh(px, pz);
    }
    if (!this.depth.pending && Math.hypot(px - this.depth.cx, pz - this.depth.cz) > 220) this.requestDepth(px, pz);
    for (const e of this.entries.values()) if (e.want === 0 && e.plan) this.updateTiles(e, px, pz);
    this.eaux.update(COUCHE.eaux);
    this.herbe.update(this._focus.set(px - ORIGIN.x, 0, pz - ORIGIN.z));
    this.fleursLoin.update(px, pz);
    this.proches.update(this.entries, px, pz, dt);
    this.herbe.regrow(dt);
    this.smallT = (this.smallT || 0) - dt;
    if (this.smallT <= 0) {
      this.smallT = 0.3;
      this.updateSmall(px, pz);
    }
    this.pump();
    // travaux de construction, dans la limite du budget
    while (this.jobs.length && performance.now() - t0 < BUDGET_MS) {
      const job = this.jobs.shift();
      const j0 = performance.now();
      try {
        job();
      } catch (err) {
        this.stats.errors++;
        console.error('île : construction', err);
      }
      const jm = performance.now() - j0;
      this.stats.jobs++;
      this.stats.jobMs += jm;
      if (jm > 8) {
        (this.stats.slow ||= []).push([job.label || job.toString().slice(6, 60), Math.round(jm)]);
        if (this.stats.slow.length > 30) this.stats.slow.shift();
      }
    }
    // ailes des moulins et roues à aubes
    const wind = U.uWindStrength.value;
    for (const a of this.anims) {
      if (!a.obj.parent?.visible) continue;
      a.obj.rotation[a.axis] += dt * a.speed * (a.wind ? 0.4 + wind * 0.7 : 1);
    }
    this.navire?.update(dt, px, pz, wind);
    this.flotte?.update(dt, px, pz);
    this.dirigeables.update(dt, px, pz);
    const fm = performance.now() - t0;
    this.stats.maxFrameMs = Math.max(this.stats.maxFrameMs, fm);
    // répartition des images : combien dépassent le budget de 4 ms (et 8 ms)
    this.stats.frames = (this.stats.frames || 0) + 1;
    if (fm > BUDGET_MS + 0.5) this.stats.over4 = (this.stats.over4 || 0) + 1;
    if (fm > 8) this.stats.over8 = (this.stats.over8 || 0) + 1;
  }

  refresh(px, pz) {
    for (const desc of ISLANDS) {
      let e = this.entries.get(desc.id);
      if (!e) {
        const group = new THREE.Group();
        group.name = `ile-${desc.id}`;
        group.position.set(desc.x, 0, desc.z);
        this.root.add(group);
        e = { desc, group, want: -1, lod1: null, lod2: null, near: null, pending: [false, false, false], plan: null, surf: null, tiles: new Map(), tilePending: new Set(), window: null, hole: null, hidden: new Set(), obstacles: [], decks: [], items: null };
        this.entries.set(desc.id, e);
      }
      const d = Math.hypot(desc.x - px, desc.z - pz) - desc.r;
      // carte 3D (carte3d/Carte3D.js) : vue d'en haut, les niveaux suivent la distance à la caméra (alt : hauteur
      // de la caméra au-dessus du point visé, 0 en jeu)
      e.d = this.alt > 0 ? Math.hypot(Math.max(0, d), this.alt) : d;
      // l'archipel est fini : au pire, une île reste en silhouette (jamais déchargée)
      let want = 2;
      for (let l = 0; l < 2; l++) {
        const lim = LOD_DIST[l] + (e.want !== -1 && e.want <= l ? HYST : 0);
        if (e.d < lim) {
          want = l;
          break;
        }
      }
      e.want = want;
      if (want === 0 && e.plan && !e.near && !e.nearQueued) {
        e.nearQueued = true;
        this.queueNear(e);
      }
      // carte 3D ouverte (alt > 0) : rien n'est jeté, seul l'affichage change de niveau. Le relief chargé reste
      // en mémoire (sol du joueur au retour, hauteurs des repères et des épingles, pas de rechargement en redescendant)
      if (!this.alt) {
        if (want !== 0 && e.near && e.d > 300) this.dropNear(e);
        if (e.lod1 && want === 2 && e.d > LOD_DIST[1] + 300) this.dropLod1(e);
      }
      this.applyVisibility(e);
      if (this.decouvrir && !desc.mer && d < 70 && !this.discovered.has(desc.id)) {
        this.discovered.add(desc.id);
        this.onDiscover?.(desc);
      }
      // lieux découverts à pied
      if (this.decouvrir && e.plan && d < 60) {
        const lx = px - desc.x;
        const lz = pz - desc.z;
        for (const p of e.plan.pois) {
          if (this.seenPois.has(p.id) || !p.r && p.type !== 'oasis' && p.type !== 'rocher_baleine') continue;
          if (Math.hypot(p.x - lx, p.z - lz) < Math.max(25, p.r + 15)) {
            this.seenPois.add(p.id);
            this.onPoi?.(e, p);
          }
        }
      }
    }
  }

  applyVisibility(e) {
    const w = e.want;
    const has1 = !!e.lod1;
    if (e.lod2) e.lod2.visible = w === 2 || (w >= 0 && !has1);
    if (has1) {
      e.lod1.group.visible = w >= 0 && w <= 1;
      if (e.lod1.far) e.lod1.far.visible = !(w === 0 && e.near);
      if (e.lod1.terrainLoin) {
        const loin = w === 1 && e.d > RELIEF_LOIN + (e.lod1.terrainLoin.visible ? 0 : HYST);
        e.lod1.terrainLoin.visible = loin;
        e.lod1.terrain.visible = !loin;
      }
    }
    if (e.near) e.near.visible = w === 0;
    for (const t of e.tiles.values()) t.group.visible = w === 0 && t.active;
    // le trou suit l'affichage des tuiles (carte 3D : île au niveau 1 avec ses tuiles cachées)
    this.applyHole(e);
  }

  pump(max = 2) {
    if (this.inflight >= max) return;
    let best = null;
    for (const e of this.entries.values()) {
      if (e.want < 0) continue;
      let lod = -1;
      if (!e.lod2 && !e.pending[2] && e.want === 2) lod = 2;
      if (e.want <= 1 && !e.lod1 && !e.pending[1]) lod = 1;
      if (lod < 0) continue;
      const score = e.d + (lod === 2 ? 60 : 0);
      if (!best || score < best.score) best = { e, lod, score };
    }
    // tuiles au mètre : priorité aux plus proches
    let tile = null;
    for (const e of this.entries.values()) {
      if (e.want !== 0 || !e.plan || !e.window) continue;
      for (const key of e.window.keys) {
        // tuiles à refaire après une retouche de l'Atelier : l'ancienne reste affichée jusqu'à la nouvelle
        if ((e.tiles.has(key) && !e.refaire?.has(key)) || e.tilePending.has(key)) continue;
        const [tx, tz] = key.split(',').map(Number);
        const cx = e.desc.x + (tx + 0.5) * TILE;
        const cz = e.desc.z + (tz + 0.5) * TILE;
        const d = Math.hypot(cx - this.player.x, cz - this.player.z);
        if (!tile || d < tile.d) tile = { e, tx, tz, key, d };
      }
    }
    if (tile && (!best || tile.d < best.score + 50)) {
      tile.e.tilePending.add(tile.key);
      this.inflight++;
      this.worker.postMessage({ type: 'tile', desc: tile.e.desc, tx: tile.tx, tz: tile.tz, terra: this.terraTuile(tile.e), req: ++this.req });
      if (tile.e.refaire?.delete(tile.key) && !tile.e.refaire.size) tile.e.refaire = null;
      return;
    }
    if (!best) return;
    best.e.pending[best.lod] = true;
    this.inflight++;
    this.stats.requests++;
    this.worker.postMessage({ type: 'island', desc: best.e.desc, lod: best.lod, req: ++this.req });
    // silhouettes d'une terre nouvelle (3 ms chacune, par dizaines) : plusieurs à la fois
    if (best.lod === 2 && best.e.desc.mer) this.pump(8);
  }

  requestDepth(px, pz) {
    const cx = Math.round(px / 64) * 64;
    const cz = Math.round(pz / 64) * 64;
    const islands = islandsInRange(cx, cz, DEPTH_SIZE * 0.75);
    this.depth.pending = true;
    this.worker.postMessage({ type: 'depth', islands, cx, cz, size: DEPTH_SIZE, res: DEPTH_RES, req: ++this.req });
  }

  onMessage(m) {
    if (m.type === 'error') {
      this.inflight = Math.max(0, this.inflight - 1);
      this.stats.errors++;
      console.error('Worker de génération :', m.message);
      const e = this.entries.get(m.id);
      if (e && m.lod !== undefined) e.pending[m.lod] = false;
      return;
    }
    if (m.type === 'depth') {
      this.depth.pending = false;
      this.depth.cx = m.cx;
      this.depth.cz = m.cz;
      this.depth.size = m.size;
      if (!this.depth.tex || this.depth.res !== m.res) {
        this.depth.tex?.dispose();
        const tex = new THREE.DataTexture(m.data, m.res, m.res, THREE.RedFormat, THREE.HalfFloatType);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        this.depth.tex = tex;
        this.depth.res = m.res;
        U.uDepthTex.value = tex;
      } else this.depth.tex.image.data = m.data;
      this.depth.tex.needsUpdate = true;
      this.applyOrigin();
      return;
    }
    this.inflight = Math.max(0, this.inflight - 1);
    const e = this.entries.get(m.id);
    if (m.type === 'couche') {
      this.coucheFaite(m);
      return;
    }
    if (m.type === 'tile') {
      this.stats.tileMs.push(m.ms);
      if (this.stats.tileMs.length > 200) this.stats.tileMs.shift();
      if (m.planMs) this.stats.planMiss = (this.stats.planMiss || 0) + 1;
      if (!e) return;
      const key = `${m.tile.tx},${m.tile.tz}`;
      e.tilePending.delete(key);
      if (e.want !== 0) return;
      // tuile refaite (Atelier) : remplace l'ancienne d'un coup, sans trou
      this.job('tuile', () => {
        if (e.tiles.has(key)) this.remplacerTuile(e, key, m.tile);
        else this.buildTile(e, m.tile);
        // demandée avant la dernière retouche de l'Atelier : affichée, puis refaite
        if (m.req < (e.coucheReq || 0) && e.tiles.has(key)) (e.refaire ||= new Set()).add(key);
      });
      return;
    }
    this.stats.workerMs.push(m.ms);
    if (this.stats.workerMs.length > 200) this.stats.workerMs.shift();
    if (!e) return;
    // le LOD1 reste « en cours » jusqu'à son assemblage (lod1-assemblage), plusieurs travaux plus
    // tard : sinon pump le redemande entre-temps et l'île reçoit un second groupe « ile-4m »
    // relief retouché par l'Atelier : remplacé sur place, après l'assemblage d'un LOD1 encore en cours
    if (m.retouche) {
      if (m.lod === 2) this.job('lod2-retouche', () => this.retoucherLod2(e, m));
      else {
        const attente = this.coucheAttente;
        this.job('lod1-retouche', () => this.retoucherLod1(e, m, attente));
      }
      return;
    }
    if (m.lod === 2 || e.want < 0) e.pending[m.lod] = false;
    if (e.want < 0) return;
    if (m.lod === 2) this.job('lod2', () => this.buildLod2(e, m));
    else this.queueLod1(e, m);
  }

  // ajoute un travail nommé (les travaux lents sont relevés avec leur nom dans stats.slow)
  job(label, fn) {
    fn.label = label;
    this.jobs.push(fn);
  }

  applyOrigin() {
    if (this.depth.size) {
      const s = this.depth.size;
      U.uDepthBounds.value.set(this.depth.cx - s / 2 - ORIGIN.x, this.depth.cz - s / 2 - ORIGIN.z, s, s);
    }
    for (const e of this.entries.values()) this.applyHole(e);
  }

  // ---------------------------------------------------------------------------
  // LOD2 : silhouette
  buildLod2(e, m) {
    if (!this.entries.has(e.desc.id) || e.lod2) return;
    const mesh = new THREE.Mesh(meshGeometry(m.mesh), this.mats.silhouette);
    mesh.name = 'silhouette';
    e.group.add(mesh);
    e.lod2 = mesh;
    e.vu2 = m.req;
    this.applyVisibility(e);
  }

  // LOD1 : plan reçu, île entière au pas de 4 m, lieux, eau douce, végétation lointaine
  queueLod1(e, m) {
    const plan = m.plan;
    const group = new THREE.Group();
    group.name = 'ile-4m';
    group.visible = false;
    const L = { group, terrain: null, terrainLoin: null, far: null, pois: null, req: m.req };
    // relief et végétation lointaine découpés en morceaux de 160 m (cellules.js, decouperMaillage) : trois
    // n'en dessine que ce qui est dans le champ ; material porté par le groupe (applyHole)
    const morceaux = (geo, mt, nom) => {
      const G = new THREE.Group();
      G.name = nom;
      G.material = mt;
      for (const gm of decouperMaillage(geo)) {
        const me = new THREE.Mesh(gm, mt);
        me.name = nom;
        G.add(me);
      }
      return G;
    };
    // découpé en quatre travaux (06/12/2026, lag en ville : « lod1-relief » d'un bloc prenait jusqu'à 290 ms) :
    // surface, ponts et planchers, relief, végétation lointaine ; un par image au pire
    this.job('lod1-surface', () => {
      if (!this.entries.has(e.desc.id)) return;
      e.plan = plan;
      e.surf = new Surface(plan, this.terraDiffs?.(e.desc.id) || null);
      e.surf.aplat = e.aplat = this.aplatDe?.(e) || null;
    });
    this.job('lod1-planchers', () => {
      if (!this.entries.has(e.desc.id)) return;
      e.decks = this.collectDecks(e, plan);
    });
    this.job('lod1-relief', () => {
      if (!this.entries.has(e.desc.id)) return;
      const mat = toonMaterial({ vertexColors: true, terrain: true, paths: false, id: this.terrainId, rim: 0.6 });
      const geo = meshGeometry(m.mesh);
      // gardés pour l'aperçu du pinceau de l'Atelier (sommets partagés par tous les morceaux)
      L.geo = geo;
      L.morceaux = morceaux;
      L.terrain = morceaux(geo, mat, 'relief-4m');
      group.add(L.terrain);
      if (!m.mesh.indexLoin?.length) return;
      // pas double : les sommets du relief fin (mêmes tampons), un autre index
      const loin = new THREE.BufferGeometry();
      for (const [nom, attr] of Object.entries(geo.attributes)) loin.setAttribute(nom, attr);
      loin.setIndex(new THREE.BufferAttribute(m.mesh.indexLoin, 1));
      loin.boundingSphere = geo.boundingSphere;
      L.terrainLoin = morceaux(loin, mat, 'relief-8m');
      L.terrainLoin.visible = false;
      group.add(L.terrainLoin);
    });
    this.job('lod1-loin', () => {
      if (!this.entries.has(e.desc.id)) return;
      if (m.far && m.far.index.length) {
        L.far = morceaux(meshGeometry(m.far), this.mats.far, 'vegetation-lointaine');
        group.add(L.far);
      }
    });
    this.job('lod1-fleurs', () => {
      if (this.entries.has(e.desc.id) && m.fleurs?.length) L.fleurs = this.fleursLoin.ajouter(group, e.desc, m.fleurs);
    });
    this.job('lod1-eau', () => {
      if (!this.entries.has(e.desc.id)) return;
      const r = buildRivers(plan.rivers);
      if (r) group.add(r);
      for (const lake of plan.lakes) {
        const mesh = buildLake(lake, plan);
        if (mesh) group.add(mesh);
      }
      const f = buildFallFoam(plan.falls);
      if (f) group.add(f);
    });
    // lieux : un travail par lieu, puis fusion par matériau
    const acc = { solid: new GeoAcc(), glow: new GeoAcc(), anim: [], obstacles: [], lieux: [] };
    const all = [...plan.pois.map((p) => ({ parts: p.parts })), { parts: plan.pathParts }, { parts: plan.micro.map((q) => ({ ...q, t: q.t })) }];
    const queue = all.flatMap((c) => c.parts);
    let cursor = 0;
    // découpé en tranches de 3 ms : le travail se remet en tête de file tant qu'il reste des éléments
    const collect = () => {
      cursor = this.collectParts(e, queue, cursor, acc);
      if (cursor < queue.length) this.jobs.unshift(collect);
    };
    collect.label = 'lieux';
    this.jobs.push(collect);
    this.job('lod1-assemblage', () => {
      if (!this.entries.has(e.desc.id)) return;
      e.lieux = acc.lieux;
      e.lieuxMesh = e.lieuxGlow = null;
      if (acc.solid.n) {
        const mesh = new THREE.Mesh(acc.solid.build(), this.mats.struct);
        mesh.name = 'lieux';
        mesh.layers.enable(LAYER_SHADOW);
        group.add(mesh);
        e.lieuxMesh = mesh;
      }
      if (acc.glow.n) group.add((e.lieuxGlow = new THREE.Mesh(acc.glow.build(), this.mats.structGlow)));
      for (const a of acc.anim) {
        group.add(a.holder);
        this.anims.push(a);
      }
      e.poiObstacles = acc.obstacles;
      // lieux retirés en mode Création : assemblés puis effacés (on peut les remettre sans tout refaire)
      const retires = this.lieuxRetires?.(e.desc.id);
      if (retires) for (const rec of e.lieux) if (retires.has(rec.cle)) this.setLieuVisible(e, rec, false);
      e.pending[1] = false;
      // jamais deux groupes « ile-4m » : l'ancien, que plus rien ne cacherait, s'en va
      if (e.lod1) this.dropLod1(e);
      e.lod1 = L;
      e.group.add(group);
      this.applyHole(e);
      if (e.want === 0 && !e.near && !e.nearQueued) {
        e.nearQueued = true;
        this.queueNear(e);
      }
      this.applyVisibility(e);
    });
  }

  collectParts(e, parts, start, acc) {
    if (!this.entries.has(e.desc.id)) return parts.length;
    const surf = e.surf;
    const t0 = performance.now();
    let k = start;
    for (; k < parts.length; k++) {
      if (k > start && performance.now() - t0 > 3) break;
      const p = parts[k];
      const cle = cleLieu(p);
      const c = partGeometries(p);
      if (!c) continue;
      // plages du lieu dans les tampons fusionnés : sélection et retrait en mode Création
      const rec = { cle, p, solid: [acc.solid.n, 0], glow: [acc.glow.n, 0], anim: [acc.anim.length], obs: [], box: null };
      const ry = rotY(p.t, p.rot || 0);
      // posé sur le relief au mètre (sauf ce qui a sa propre hauteur : plates-formes, ponts, jetées…)
      const y = p.t === 'jetee' || p.t === 'barque_amarree' || p.t === 'casiers' ? 0 : p.y && p.y !== 0 ? p.y : surf.height(p.x, p.z);
      _m.compose(_p.set(p.x, y, p.z), _q.setFromAxisAngle(_up, ry), _s.set(1, 1, 1));
      if (c.solid) acc.solid.push(c.solid, _m, p);
      if (c.glow) acc.glow.push(c.glow, _m, null);
      for (const a of c.anim) {
        const holder = new THREE.Group();
        holder.position.set(a.pivot[0], a.pivot[1], a.pivot[2]).applyMatrix4(_m);
        holder.quaternion.setFromAxisAngle(_up, ry);
        const spin = new THREE.Group();
        spin.add(new THREE.Mesh(a.geo, this.mats.struct));
        holder.add(spin);
        acc.anim.push({ holder, obj: spin, axis: a.axis, speed: a.speed, wind: a.wind });
      }
      if (c.wheel && p.wx !== undefined) {
        const holder = new THREE.Group();
        holder.position.set(p.wx, p.wy + 0.4, p.wz);
        holder.quaternion.setFromAxisAngle(_up, ry);
        const spin = new THREE.Group();
        spin.add(new THREE.Mesh(c.wheel, this.mats.struct));
        holder.add(spin);
        acc.anim.push({ holder, obj: spin, axis: 'x', speed: 1.2, wind: false });
      }
      const cs = Math.cos(ry);
      const sn = Math.sin(ry);
      for (const [ox, oz, r] of c.obstacles) {
        const o = { x: e.desc.x + p.x + ox * cs + oz * sn, z: e.desc.z + p.z - ox * sn + oz * cs, r };
        acc.obstacles.push(o);
        rec.obs.push(o);
      }
      rec.solid[1] = acc.solid.n;
      rec.glow[1] = acc.glow.n;
      rec.holders = acc.anim.slice(rec.anim[0]).map((a) => a.holder);
      // boîte englobante en coordonnées absolues (survol et clic du mode Création)
      const g = c.solid || c.glow;
      if (g) {
        if (!g.boundingBox) g.computeBoundingBox();
        rec.box = g.boundingBox.clone().applyMatrix4(_m);
        rec.box.min.x += e.desc.x;
        rec.box.max.x += e.desc.x;
        rec.box.min.z += e.desc.z;
        rec.box.max.z += e.desc.z;
      }
      rec.y = y;
      rec.ry = ry;
      acc.lieux.push(rec);
    }
    return k;
  }

  // planchers praticables (jetées, ponts, dallages et marches des ruines…) en coordonnées locales à l'île
  collectDecks(e, plan) {
    const decks = [];
    const parts = [...plan.pois.flatMap((p) => p.parts), ...plan.pathParts];
    const retires = this.lieuxRetires?.(e.desc.id);
    const caches = new Set((e.lieux || []).filter((r) => r.cache).map((r) => r.cle));
    for (const p of parts) {
      const cle = cleLieu(p);
      if (retires?.has(cle) || caches.has(cle)) continue;
      const c = partGeometries(p);
      if (!c?.decks.length) continue;
      const ry = rotY(p.t, p.rot || 0);
      const cs = Math.cos(ry);
      const sn = Math.sin(ry);
      // même hauteur de pose que collectParts (un lieu sans hauteur propre est posé sur le relief)
      const base = p.t === 'jetee' ? 0 : p.y ?? e.surf.height(p.x, p.z);
      for (const d of c.decks) {
        decks.push({
          x0: p.x + d.x0 * cs + d.z0 * sn, z0: p.z - d.x0 * sn + d.z0 * cs,
          x1: p.x + d.x1 * cs + d.z1 * sn, z1: p.z - d.x1 * sn + d.z1 * cs,
          w: d.w, y0: base + d.y0, y1: base + d.y1, sag: d.sag || 0,
        });
      }
    }
    return decks;
  }

  // ---------------------------------------------------------------------------
  // Premier plan : végétation complète, obstacles, faune, interactions
  queueNear(e) {
    const plan = e.plan;
    // refait avant d'être fini (retouches de l'Atelier à la suite) : seul le dernier va au bout
    const gen = (e.nearGen = (e.nearGen || 0) + 1);
    const near = new THREE.Group();
    near.name = 'premier-plan';
    near.visible = false;
    const { items, ids } = plan;
    const byKind = new Map();
    for (let k = 0; k < items.length; k += STRIDE) {
      const kind = items[k];
      let l = byKind.get(kind);
      if (!l) byKind.set(kind, (l = []));
      l.push(k);
    }
    // rangés par cellule de 96 m : une cellule occupe des rangs contigus (découpage, cellules.js)
    for (const l of byKind.values()) trierParCellule(l, items);
    const ctx = { kinds: new Map(), slotOf: new Map(), crowns: [], proxyOf: new Map(), obstacles: [], idx: new Map() };
    for (let k = 0; k < ids.length; k++) ctx.idx.set(ids[k], k);
    for (const [ki, list] of byKind) {
      // rempli par tranches de 3 ms : le travail se remet en tête de file jusqu'à la dernière instance
      const st = { i: 0, meshes: null };
      const job = () => {
        if (gen !== e.nearGen) return;
        if (this.buildKind(e, near, plan, ki, list, ctx, st)) this.jobs.unshift(job);
      };
      job.label = 'vegetation';
      this.jobs.push(job);
    }
    this.job('premier-plan', () => {
      if (gen !== e.nearGen) return;
      if (!this.entries.has(e.desc.id) || e.want !== 0 && e.d > 300) {
        if (!e.near) e.nearQueued = false;
        return;
      }
      if (ctx.crowns.length) {
        const cnt = ctx.crowns.length / 5;
        const px = new THREE.InstancedMesh(this.proxyGeo, this.mats.proxy, cnt);
        for (let i = 0; i < cnt; i++) {
          const o = i * 5;
          _m.compose(_p.set(ctx.crowns[o], ctx.crowns[o + 1], ctx.crowns[o + 2]), _q.identity(), _s.set(ctx.crowns[o + 3] * 0.9, ctx.crowns[o + 3] * 0.9 * ctx.crowns[o + 4], ctx.crowns[o + 3] * 0.9));
          px.setMatrixAt(i, _m);
        }
        px.layers.set(LAYER_SHADOW);
        px.computeBoundingSphere();
        near.add(px);
        // cellules : la carte d'ombre fine (± 34 m) n'en dessine plus que quelques-unes
        decouper(px, near);
        ctx.proxy = px;
      }
      // premier plan refait après une retouche de l'Atelier : l'ancien s'en va maintenant (troupeaux et habitants
      // gardés)
      const remplace = !!e.near;
      if (remplace) {
        e.near.traverse((o) => o.isInstancedMesh && o.dispose());
        e.group.remove(e.near);
        removeObstacles(e.obstacles);
        e.hidden = new Set();
      }
      e.items = ctx;
      e.near = near;
      e.group.add(near);
      e.obstacles = [...ctx.obstacles, ...(e.poiObstacles || [])];
      addObstacles(e.obstacles);
      const hidden = this.hiddenItems?.(e.desc.id);
      if (hidden) for (const id of hidden) this.setItemVisibleById(e, Number(id), false);
      if (!remplace) {
        this.fauna?.addIsland(e);
        this.onNear?.(e, true);
      }
      this.applyVisibility(e);
    });
  }

  // touffes d'herbe récoltables : peintes dans la palette du tapis de leur biome (une par biome)
  grassMat(biome) {
    if (!biome || !PALETTES_HERBE[biome] || biome === 'prairie') return this.mats.grass;
    this.grassMats ||= new Map();
    let m = this.grassMats.get(biome);
    if (!m) this.grassMats.set(biome, (m = grassMaterial({ id: this.terrainId, palette: paletteHerbe(biome) })));
    return m;
  }

  buildKind(e, near, plan, ki, list, ctx, st) {
    if (!this.entries.has(e.desc.id)) return false;
    const items = plan.items;
    const kind = KINDS[ki];
    const model = kindModel(kind);
    const biome = BIOMES[e.desc.biome] || BIOMES.prairie;
    const rock = new THREE.Color(biome.pal.rock);
    const flowers = biome.flowers.map((c) => new THREE.Color(c));
    const count = list.length;
    const first = !st.meshes;
    const meshes = (st.meshes ||= []);
    const add = (geo, mat, shadow = false) => {
      if (!first) return meshes[st.slot++];
      const im = new THREE.InstancedMesh(geo, mat, count);
      // fixe : positions dans instanceMatrix, transformation locale identité (pas de matrice recomposée à
      // chaque image : 6 500 objets dans la scène, audit du 06/12/2026)
      im.matrixAutoUpdate = false;
      im.name = kind;
      if (shadow) im.layers.enable(LAYER_SHADOW);
      meshes.push(im);
      near.add(im);
      return im;
    };
    st.slot = 0;
    // feuillus à version proche : matériaux de la version forêt (effacée près du joueur)
    const arbre = typeof model.detail === 'function';
    const solid = model.solid ? add(model.solid, arbre ? this.mats.solidArbre : kind === 'rocher_mousse' ? this.mats.solidMousse : ROCHES.has(kind) ? this.mats.solidRoche : model.glow ? this.mats.glow : this.mats.solid, SHADOW_KINDS.has(kind)) : null;
    const leaves = model.clumpGeo ? add(model.clumpGeo, arbre ? this.mats.foliageArbre : this.mats.foliage) : null;
    const grass = model.grassGeo ? add(model.grassGeo, this.grassMat(e.desc.biome)) : null;
    const flower = model.flowerGeo ? add(model.flowerGeo, this.mats.flower) : null;
    const rad = KIND_RADIUS[kind] || 0;
    const grimpe = GRIMPE[kind];
    if (first) ctx.kinds.set(ki, { meshes, grass: !!grass });
    const t0 = performance.now();
    let i = st.i;
    for (; i < count; i++) {
      if (i > st.i && (i & 63) === 0 && performance.now() - t0 > 3) break;
      const k = list[i];
      const idx = k / STRIDE;
      ctx.slotOf.set(idx, i);
      const x = items[k + 1];
      const y = items[k + 2];
      const z = items[k + 3];
      const rot = items[k + 4];
      const sc = items[k + 5];
      const vr = items[k + 6];
      composeItem(items, k, !!grass, _m);
      for (const im of meshes) im.setMatrixAt(i, _m);
      const b = 0.9 + vr * 0.18;
      if (solid) {
        if (ROCKY.has(kind)) _c.copy(rock).multiplyScalar(b);
        else if (kind === 'champi_geant' || kind === 'champi_petit') _c.copy(CAP_COLORS[Math.floor(vr * CAP_COLORS.length) % CAP_COLORS.length]);
        else _c.setRGB(b, b, b);
        solid.setColorAt(i, _c);
      }
      if (leaves) leaves.setColorAt(i, _c.setRGB(b, b * 1.01, b * 0.98));
      if (grass) grass.setColorAt(i, _c.setRGB(0.8 * b, 0.9 * b, 0.65 * b));
      if (flower) flower.setColorAt(i, flowers[Math.floor(vr * 997) % flowers.length]);
      if (rad > 0) {
        const o = { x: e.desc.x + x, z: e.desc.z + z, r: rad * sc, low: LOW_KINDS.has(kind) && sc < 1.15 };
        // tronc grimpable : pied du modèle (4 cm sous le sol, comme composeItem), rotation et échelle ;
        // il disparaît avec l'obstacle (île déchargée, arbre coupé)
        if (grimpe) o.grimpe = { kind, x: o.x, y: y - 0.04, z: o.z, rot, sc, def: grimpe };
        // modèle posé à cet endroit : la lame cherche son point de contact sur sa géométrie (gameplay/contactLame.js)
        o.modele = o.grimpe || { kind, x: o.x, y: y - 0.04, z: o.z, rot, sc };
        if (solid && ROCKY.has(kind)) o.teinte = _c.copy(rock).multiplyScalar(b).getHex();
        ctx.obstacles.push(o);
        ctx.idxObs ||= new Map();
        ctx.idxObs.set(idx, o);
      }
      if (model.crowns) {
        const pids = [];
        for (const [cx, cy, cz, cr, sq] of model.crowns) {
          pids.push(ctx.crowns.length / 5);
          ctx.crowns.push(x + (cx * Math.cos(rot) + cz * Math.sin(rot)) * sc, y + cy * sc, z + (-cx * Math.sin(rot) + cz * Math.cos(rot)) * sc, cr * sc, sq);
        }
        ctx.proxyOf.set(idx, pids);
      }
    }
    st.i = i;
    if (i < count) return true;
    for (const im of meshes) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      // dessiné par cellules : ce qui sort du champ (caméra, ombres) n'est plus envoyé à la carte graphique
      decouper(im, near);
    }
    return false;
  }

  dropNear(e) {
    if (!e.near) return;
    e.near.traverse((o) => o.isInstancedMesh && o.dispose());
    e.group.remove(e.near);
    e.near = null;
    e.nearQueued = false;
    e.nearGen = (e.nearGen || 0) + 1;
    removeObstacles(e.obstacles);
    e.obstacles = [];
    e.items = null;
    e.hidden = new Set();
    for (const t of e.tiles.values()) this.disposeTile(e, t);
    e.tiles.clear();
    e.window = null;
    e.hole = null;
    this.applyHole(e);
    this.fauna?.removeIsland(e.desc.id);
    this.onNear?.(e, false);
  }

  dropLod1(e) {
    if (!e.lod1) return;
    e.lod1.group.traverse((o) => {
      if (o.isMesh && !o.isInstancedMesh && o.geometry && !partCacheHas(o.geometry)) o.geometry.dispose();
      if (o.material?.uniforms?.uHole) o.material.dispose();
    });
    if (e.lod1.fleurs) this.fleursLoin.retirer(e.lod1.fleurs);
    this.anims = this.anims.filter((a) => !isAncestor(e.lod1.group, a.obj));
    e.group.remove(e.lod1.group);
    e.lod1 = null;
    e.plan = null;
    e.surf = null;
    e.decks = [];
  }

  // ---------------------------------------------------------------------------
  // Tuiles au mètre (3 × 3 autour du joueur) : quand toutes sont prêtes, elles
  // remplacent d'un coup le relief à 4 m (trou découpé dans son shader).
  updateTiles(e, px, pz) {
    const lx = px - e.desc.x;
    const lz = pz - e.desc.z;
    const ext = e.plan.ext;
    // sections des grandes îles : les tuiles de leur carré seulement
    const tmax = e.plan.tmax || Math.ceil(ext / TILE);
    const ctx = Math.floor(lx / TILE);
    const ctz = Math.floor(lz / TILE);
    const keyW = `${ctx},${ctz}`;
    if (e.window?.center === keyW) {
      if (!e.window.active) this.tryActivate(e);
      return;
    }
    const keys = [];
    for (let tz = ctz - 1; tz <= ctz + 1; tz++) {
      for (let tx = ctx - 1; tx <= ctx + 1; tx++) {
        if (tx < -tmax || tz < -tmax || tx >= tmax || tz >= tmax) continue;
        if (!this.tileHasLand(e.plan, tx, tz)) continue;
        keys.push(`${tx},${tz}`);
      }
    }
    e.window = { center: keyW, keys, active: false, rect: [(ctx - 1) * TILE, (ctz - 1) * TILE, (ctx + 2) * TILE, (ctz + 2) * TILE] };
    this.tryActivate(e);
  }

  tileHasLand(plan, tx, tz) {
    const { H, n, s, ext } = plan;
    const i0 = Math.max(0, Math.floor((tx * TILE + ext) / s));
    const i1 = Math.min(n - 1, Math.ceil(((tx + 1) * TILE + ext) / s));
    const j0 = Math.max(0, Math.floor((tz * TILE + ext) / s));
    const j1 = Math.min(n - 1, Math.ceil(((tz + 1) * TILE + ext) / s));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (H[j * n + i] > -1.5) return true;
    return false;
  }

  tryActivate(e) {
    const w = e.window;
    if (!w || w.active || !e.lod1) return;
    if (!w.keys.every((k) => e.tiles.has(k))) return;
    w.active = true;
    for (const [key, t] of e.tiles) {
      t.active = w.keys.includes(key);
      if (!t.active) {
        this.disposeTile(e, t);
        e.tiles.delete(key);
      }
    }
    e.hole = w.keys.length ? w.rect : null;
    this.applyHole(e);
    this.applyVisibility(e);
  }

  applyHole(e) {
    const mat = e.lod1?.terrain?.material;
    if (!mat) return;
    const v = mat.uniforms.uHole.value;
    // trou seulement si les tuiles au mètre qui le remplissent sont affichées (niveau 0)
    const troue = !!e.hole && e.want === 0;
    // sans trou, un shader sans « discard » : la carte graphique saute alors les pixels cachés (22/12/2026, cadence)
    if (troue !== 'TERRAIN_HOLE' in mat.defines) {
      if (troue) mat.defines.TERRAIN_HOLE = '';
      else delete mat.defines.TERRAIN_HOLE;
      mat.needsUpdate = true;
    }
    if (!troue) v.set(1e9, 1e9, -1e9, -1e9);
    else v.set(e.desc.x + e.hole[0] - ORIGIN.x, e.desc.z + e.hole[1] - ORIGIN.z, e.desc.x + e.hole[2] - ORIGIN.x, e.desc.z + e.hole[3] - ORIGIN.z);
  }

  buildTile(e, tile) {
    if (!this.entries.has(e.desc.id) || e.want !== 0) return;
    const key = `${tile.tx},${tile.tz}`;
    if (e.tiles.has(key)) return;
    const group = new THREE.Group();
    group.name = `tuile-${key}`;
    const mesh = new THREE.Mesh(meshGeometry(tile), this.mats.tile);
    mesh.layers.enable(LAYER_SHADOW);
    group.add(mesh);
    // petite végétation (herbe, fleurs des champs, roseaux, blé, nénuphars) : matrices et
    // couleurs calculées par le Worker, simplement branchées ici
    const small = new THREE.Group();
    small.name = 'petite-vegetation';
    const kinds = new Map();
    const span = Math.max(1, tile.maxTop - tile.minTop);
    const sphere = new THREE.Sphere(new THREE.Vector3(tile.x0 + TILE / 2, (tile.maxTop + tile.minTop) / 2, tile.z0 + TILE / 2), Math.hypot(TILE / 2, TILE / 2, span / 2) + 3);
    for (const gq of tile.groups) {
      const kind = KINDS[gq.ki];
      const model = kindModel(kind);
      const geo = model.grassGeo || model.flowerGeo || model.solid;
      if (!geo) continue;
      const mat = model.grassGeo ? this.grassMat(e.desc.biome) : model.flowerGeo ? this.mats.flower : this.mats.solid;
      const im = new THREE.InstancedMesh(geo, mat, 0);
      im.matrixAutoUpdate = false; // fixe (voir plus haut)
      im.instanceMatrix = new THREE.InstancedBufferAttribute(gq.mats, 16);
      im.instanceColor = new THREE.InstancedBufferAttribute(gq.cols, 3);
      im.count = gq.offs.length;
      im.boundingSphere = sphere;
      small.add(im);
      kinds.set(gq.ki, { im, list: gq.offs });
    }
    group.add(small);
    const t = { key, tx: tile.tx, tz: tile.tz, x0: tile.x0, z0: tile.z0, group, mesh, small, kinds, data: tile, active: false, hidden: new Set() };
    // index construits à la demande (récolte, éléments cachés) : rien à payer à l'arrivée de la tuile
    let slots = null;
    let idIndex = null;
    Object.defineProperty(t, 'slots', {
      get: () => {
        if (!slots) {
          slots = new Map();
          for (const [ki, rec] of kinds) rec.list.forEach((k, i) => slots.set(k / STRIDE, { ki, i }));
        }
        return slots;
      },
    });
    Object.defineProperty(t, 'idIndex', {
      get: () => {
        if (!idIndex) {
          idIndex = new Map();
          for (let k = 0; k < tile.ids.length; k++) idIndex.set(tile.ids[k], k);
        }
        return idIndex;
      },
    });
    group.visible = false;
    e.group.add(group);
    e.tiles.set(key, t);
    this.herbe.addTile(e, t, tile);
    const hidden = this.hiddenItems?.(e.desc.id);
    if (hidden && hidden.length) for (const id of hidden) if (t.idIndex.has(Number(id))) this.setTileItemVisible(t, t.idIndex.get(Number(id)), false);
    this.masquerPetits(e, t);
    this.tryActivate(e);
  }

  remplacerTuile(e, key, data) {
    const old = e.tiles.get(key);
    if (!old || !this.entries.has(e.desc.id) || e.want !== 0) return;
    this.disposeTile(e, old);
    e.tiles.delete(key);
    this.buildTile(e, data);
    const t = e.tiles.get(key);
    if (t && e.window?.active) t.active = e.window.keys.includes(key);
    this.applyVisibility(e);
  }

  disposeTile(e, t) {
    this.herbe.removeTile(t);
    t.mesh.geometry.dispose();
    t.small.traverse((o) => o.isInstancedMesh && o.dispose());
    e.group.remove(t.group);
  }

  // petite végétation visible seulement de près
  updateSmall(px, pz) {
    for (const e of this.entries.values()) {
      for (const t of e.tiles.values()) {
        const cx = e.desc.x + t.x0 + TILE / 2;
        const cz = e.desc.z + t.z0 + TILE / 2;
        t.small.visible = Math.hypot(cx - px, cz - pz) < SMALL_DIST + TILE * 0.5;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Récolte : éléments de l'île (arbres, rochers…) et des tuiles (fleurs, herbes…)
  setItemVisibleById(e, id, vis) {
    if (e.items?.idx.has(id)) return this.setItemVisible(e, { tile: null, idx: e.items.idx.get(id) }, vis);
    for (const t of e.tiles.values()) if (t.idIndex.has(id)) return this.setTileItemVisible(t, t.idIndex.get(id), vis);
    return false;
  }

  setItemVisible(e, ref, vis) {
    if (ref.tile) {
      const t = e.tiles.get(ref.tile);
      return t ? this.setTileItemVisible(t, ref.idx, vis) : false;
    }
    const ctx = e.items;
    if (!ctx) return false;
    const idx = ref.idx;
    if (!vis === e.hidden.has(idx)) return true;
    const items = e.plan.items;
    const rec = ctx.kinds.get(items[idx * STRIDE]);
    if (!rec) return false;
    const i = ctx.slotOf.get(idx);
    if (vis) composeItem(items, idx * STRIDE, rec.grass, _m);
    else _m.makeScale(0, 0, 0);
    for (const im of rec.meshes) {
      im.setMatrixAt(i, _m);
      im.instanceMatrix.needsUpdate = true;
      majCellule(im, i);
    }
    const o = ctx.idxObs?.get(idx);
    if (o) (vis ? addObstacles : removeObstacles)([o]);
    const pids = ctx.proxyOf.get(idx);
    if (pids && ctx.proxy) {
      for (const p of pids) {
        const c = p * 5;
        const cr = ctx.crowns;
        if (vis) _m.compose(_p.set(cr[c], cr[c + 1], cr[c + 2]), _q.identity(), _s.set(cr[c + 3] * 0.9, cr[c + 3] * 0.9 * cr[c + 4], cr[c + 3] * 0.9));
        else _m.makeScale(0, 0, 0);
        ctx.proxy.setMatrixAt(p, _m);
        majCellule(ctx.proxy, p);
      }
      ctx.proxy.instanceMatrix.needsUpdate = true;
    }
    if (vis) e.hidden.delete(idx);
    else e.hidden.add(idx);
    return true;
  }

  setTileItemVisible(t, idx, vis) {
    if (!vis === t.hidden.has(idx)) return true;
    const slot = t.slots.get(idx);
    if (!slot) return false;
    const rec = t.kinds.get(slot.ki);
    if (vis) composeItem(t.data.items, idx * STRIDE, GRASSY.has(KINDS[slot.ki]), _m);
    else _m.makeScale(0, 0, 0);
    rec.im.setMatrixAt(slot.i, _m);
    rec.im.instanceMatrix.needsUpdate = true;
    if (vis) t.hidden.delete(idx);
    else t.hidden.add(idx);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Mode Création : lieux générés (maisons, puits, clôtures…) retirés ou remis à la main. Le lieu est
  // effacé du maillage fusionné (sommets ramenés en un point, copie gardée pour le remettre), ses pièces
  // animées cachées, ses obstacles et ses planchers retirés. Aux assemblages suivants de l'île, les lieux
  // de lieuxRetires() sont effacés dès l'assemblage.
  setLieuVisible(e, rec, vis) {
    if (!rec || !!rec.cache === !vis) return false;
    for (const [mesh, [a, b], cle] of [[e.lieuxMesh, rec.solid, 'sauveSolid'], [e.lieuxGlow, rec.glow, 'sauveGlow']]) {
      if (!mesh || b <= a) continue;
      const P = mesh.geometry.attributes.position;
      if (vis) {
        if (rec[cle]) P.array.set(rec[cle], a * 3);
        rec[cle] = null;
      } else {
        rec[cle] = P.array.slice(a * 3, b * 3);
        const x = P.array[a * 3];
        const y = P.array[a * 3 + 1];
        const z = P.array[a * 3 + 2];
        for (let i = a; i < b; i++) P.array.set([x, y, z], i * 3);
      }
      P.needsUpdate = true;
    }
    for (const h of rec.holders || []) h.visible = vis;
    if (vis) {
      addObstacles(rec.obs);
      e.poiObstacles?.push(...rec.obs);
      if (e.near) e.obstacles.push(...rec.obs);
    } else {
      removeObstacles(rec.obs);
      const sans = (l) => l.filter((o) => !rec.obs.includes(o));
      if (e.poiObstacles) e.poiObstacles = sans(e.poiObstacles);
      if (e.obstacles) e.obstacles = sans(e.obstacles);
    }
    rec.cache = !vis;
    if (e.plan) e.decks = this.collectDecks(e, e.plan);
    return true;
  }

  // lieu d'une île par sa clé (cleLieu)
  lieuParCle(e, cle) {
    return e.lieux?.find((r) => r.cle === cle) || null;
  }

  // lieux visibles dont la boîte approche (x, z) à moins de r (coordonnées absolues)
  lieuxProches(x, z, r) {
    const out = [];
    for (const e of this.entries.values()) {
      if (!e.lieux) continue;
      if (Math.abs(x - e.desc.x) > (e.plan?.ext || 0) + r || Math.abs(z - e.desc.z) > (e.plan?.ext || 0) + r) continue;
      for (const rec of e.lieux) {
        if (rec.cache || !rec.box) continue;
        const b = rec.box;
        if (x < b.min.x - r || x > b.max.x + r || z < b.min.z - r || z > b.max.z + r) continue;
        out.push({ e, rec });
      }
    }
    return out;
  }

  // Chemins posés (mode Création) : petits éléments des tuiles (fleurs, touffes) masqués sous les dalles,
  // remis si le chemin s'en va (jamais une récolte : seuls ceux que le chemin a cachés reviennent)
  masquerPetits(e, t) {
    const m = this.herbe.masque;
    const avant = t.sousChemin;
    if (!m && !avant) return;
    const it = t.data.items;
    const now = new Set();
    if (m) {
      for (let k = 0; k < it.length; k += STRIDE) {
        const idx = k / STRIDE;
        if (t.hidden.has(idx) && !avant?.has(idx)) continue;
        if (m(e.desc.x + it[k + 1], e.desc.z + it[k + 3])) now.add(idx);
      }
    }
    if (avant) for (const idx of avant) if (!now.has(idx)) this.setTileItemVisible(t, idx, true);
    for (const idx of now) this.setTileItemVisible(t, idx, false);
    t.sousChemin = now.size ? now : null;
  }

  // différences de relief envoyées au Worker pour une tuile : terrassements de la sauvegarde + aplat des chemins
  terraTuile(e) {
    const t = this.terraDiffs?.(e.desc.id) || null;
    if (!e.aplat) return t;
    const out = { ...e.aplat };
    if (t) for (const [k, v] of Object.entries(t)) out[k] = (out[k] || 0) + v;
    return out;
  }

  // chemins changés : aplat recalculé pour les îles chargées qui touchent la zone, sommets des tuiles relevés
  majAplat(x0, z0, x1, z1) {
    const changes = [];
    for (const e of this.entries.values()) {
      if (!e.surf || !e.plan) continue;
      const ext = e.plan.ext;
      if (x1 < e.desc.x - ext - 4 || x0 > e.desc.x + ext + 4 || z1 < e.desc.z - ext - 4 || z0 > e.desc.z + ext + 4) continue;
      const avant = e.aplat || {};
      e.surf.aplat = null;
      const apres = this.aplatDe?.(e) || null;
      e.surf.aplat = e.aplat = apres;
      const pts = new Set(Object.keys(avant));
      for (const [k, v] of Object.entries(apres || {})) if (avant[k] !== v) pts.add(k);
      for (const k of Object.keys(avant)) if (apres?.[k] === avant[k]) pts.delete(k);
      if (pts.size) {
        this.releverSommets(e, [...pts].map((k) => k.split(',').map(Number)));
        changes.push(e.desc.id);
      }
    }
    return changes;
  }

  // sommets des tuiles au mètre (et leurs voisins, pour les normales) recalculés d'après e.surf
  releverSommets(e, points) {
    const S = e.surf;
    const touche = new Set();
    for (const [pi, pj] of points) {
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) touche.add(`${pi + di},${pj + dj}`);
    }
    for (const t of e.tiles.values()) {
      const pos = t.mesh.geometry.attributes.position;
      const nor = t.mesh.geometry.attributes.normal;
      let fait = false;
      for (const k of touche) {
        const [x, z] = k.split(',').map(Number);
        const vi = x - t.x0;
        const vj = z - t.z0;
        if (vi < 0 || vj < 0 || vi > TILE || vj > TILE) continue;
        const n = vj * (TILE + 1) + vi;
        pos.setY(n, S.height(x, z));
        const nx = (S.height(x - 1, z) - S.height(x + 1, z)) / 2;
        const nz = (S.height(x, z - 1) - S.height(x, z + 1)) / 2;
        const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        nor.setXYZ(n, nx * inv, inv, nz * inv);
        fait = true;
      }
      if (fait) {
        pos.needsUpdate = true;
        nor.needsUpdate = true;
        t.mesh.geometry.computeBoundingSphere();
        if (t.herbe) this.herbe.readGround(t);
      }
    }
  }

  // zone (absolue) dont les chemins ont changé : herbe et petits éléments des tuiles chargées
  remasquerSol(x0, z0, x1, z1) {
    this.herbe.remasquer(x0, z0, x1, z1);
    this.fleursLoin.remasquer(x0, z0, x1, z1);
    for (const e of this.entries.values()) {
      for (const t of e.tiles.values()) {
        const ax = e.desc.x + t.x0;
        const az = e.desc.z + t.z0;
        if (ax > x1 + 1 || ax + TILE < x0 - 1 || az > z1 + 1 || az + TILE < z0 - 1) continue;
        this.masquerPetits(e, t);
      }
    }
  }

  // éléments récoltables à portée d'un point (coordonnées absolues)
  itemsNear(x, z, r) {
    const out = [];
    for (const e of this.entries.values()) {
      if (!e.items || !e.plan) continue;
      const lx = x - e.desc.x;
      const lz = z - e.desc.z;
      if (Math.abs(lx) > e.plan.ext + r || Math.abs(lz) > e.plan.ext + r) continue;
      const it = e.plan.items;
      const ids = e.plan.ids;
      for (let k = 0; k < it.length; k += STRIDE) {
        const dx = it[k + 1] - lx;
        const dz = it[k + 3] - lz;
        if (dx * dx + dz * dz > r * r) continue;
        const idx = k / STRIDE;
        if (e.hidden.has(idx)) continue;
        out.push({ e, ref: { tile: null, idx }, id: ids[idx], kind: KINDS[it[k]], x: e.desc.x + it[k + 1], y: it[k + 2], z: e.desc.z + it[k + 3], scale: it[k + 5], variant: it[k + 6], d: Math.sqrt(dx * dx + dz * dz) });
      }
      for (const t of e.tiles.values()) {
        if (!t.active) continue;
        if (lx < t.x0 - r || lx > t.x0 + TILE + r || lz < t.z0 - r || lz > t.z0 + TILE + r) continue;
        const ti = t.data.items;
        for (let k = 0; k < ti.length; k += STRIDE) {
          const dx = ti[k + 1] - lx;
          const dz = ti[k + 3] - lz;
          if (dx * dx + dz * dz > r * r) continue;
          const idx = k / STRIDE;
          if (t.hidden.has(idx)) continue;
          out.push({ e, ref: { tile: t.key, idx }, id: t.data.ids[idx], kind: KINDS[ti[k]], x: e.desc.x + ti[k + 1], y: ti[k + 2], z: e.desc.z + ti[k + 3], scale: ti[k + 5], variant: ti[k + 6], d: Math.sqrt(dx * dx + dz * dz) });
        }
      }
    }
    return out;
  }

  // espèce d'un identifiant d'élément (pour la repousse)
  kindOfId(e, id) {
    const k = e.items?.idx.get(id);
    if (k !== undefined) return KINDS[e.plan.items[k * STRIDE]];
    for (const t of e.tiles.values()) {
      const q = t.idIndex.get(id);
      if (q !== undefined) return KINDS[t.data.items[q * STRIDE]];
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Terrassement à la pelle : un point entier du maillage au mètre, par pas de 0,5 m
  vertexAt(x, z) {
    const e = this.entryAt(x, z);
    if (!e) return null;
    const lx = x - e.desc.x;
    const lz = z - e.desc.z;
    const i = Math.round(lx);
    const j = Math.round(lz);
    const t = e.tiles.get(`${Math.floor(i / TILE)},${Math.floor(j / TILE)}`);
    if (!t || !t.active) return null;
    return { e, i, j, h: e.surf.height(i, j) };
  }

  terraform(e, i, j) {
    // la surface lit les différences de la sauvegarde ; on recalcule les sommets voisins
    e.surf.terraCount = (e.surf.terraCount || 0) + 1;
    for (const t of e.tiles.values()) {
      const pos = t.mesh.geometry.attributes.position;
      const nor = t.mesh.geometry.attributes.normal;
      const col = t.mesh.geometry.attributes.color;
      let touched = false;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const vi = i + di - t.x0;
          const vj = j + dj - t.z0;
          if (vi < 0 || vj < 0 || vi > TILE || vj > TILE) continue;
          const k = vj * (TILE + 1) + vi;
          const x = i + di;
          const z = j + dj;
          const h = e.surf.height(x, z);
          pos.setY(k, h);
          const hl = e.surf.height(x - 1, z);
          const hr = e.surf.height(x + 1, z);
          const hd = e.surf.height(x, z - 1);
          const hu = e.surf.height(x, z + 1);
          const nx = (hl - hr) / 2;
          const nz = (hd - hu) / 2;
          const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
          nor.setXYZ(k, nx * inv, inv, nz * inv);
          if (di === 0 && dj === 0) col.setXYZ(k, 0.79, 0.64, 0.5);
          touched = true;
        }
      }
      if (touched) {
        pos.needsUpdate = true;
        nor.needsUpdate = true;
        col.needsUpdate = true;
        // l'herbe suit le sol creusé (hauteur et couleur)
        if (t.herbe) this.herbe.readGround(t);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Atelier du monde (docs/atelier-monde/PLAN.md, 2.4) : couche d'édition du relief.
  //
  // apercuCouche : aperçu immédiat d'un coup de pinceau, sur le fil principal. avant, apres : couche d'avant et
  // d'après le coup (avant : copie des seuls carreaux touchés) ; boite : boîte absolue du coup. Le relief chargé
  // (plan.H, lu par la surface au mètre et heightAt) est décalé selon le masque du plan, puis les sommets du
  // relief à 4 m et des tuiles au mètre sont relevés. Le résultat exact arrive ensuite du Worker (envoyerCouche).
  apercuCouche(boite, avant, apres) {
    // l'eau garde son lit : le relief est repris depuis celui d'avant la couche
    if (toucheEaux(COUCHE.eaux, ...boite)) return void this.apercuFormes(boite);
    const touchees = [];
    for (const e of this.entries.values()) {
      const P = e.plan;
      if (!P?.M) continue;
      const { n, s, ext, H, M } = P;
      const lx0 = boite[0] - PAS - e.desc.x;
      const lz0 = boite[1] - PAS - e.desc.z;
      const lx1 = boite[2] + PAS - e.desc.x;
      const lz1 = boite[3] + PAS - e.desc.z;
      if (lx1 < -ext || lz1 < -ext || lx0 > ext || lz0 > ext) continue;
      const i0 = Math.max(0, Math.floor((lx0 + ext) / s));
      const j0 = Math.max(0, Math.floor((lz0 + ext) / s));
      const i1 = Math.min(n - 1, Math.ceil((lx1 + ext) / s));
      const j1 = Math.min(n - 1, Math.ceil((lz1 + ext) / s));
      let fait = false;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const k = j * n + i;
          if (!M[k]) continue;
          const x = e.desc.x - ext + i * s;
          const z = e.desc.z - ext + j * s;
          const d = valeur(apres, x, z) - valeur(avant, x, z);
          if (d === 0) continue;
          H[k] += (M[k] / 255) * d;
          fait = true;
        }
      }
      if (!fait) continue;
      touchees.push(e.desc.id);
      this.gesteIds.add(e.desc.id);
      this.releverLod1(e, i0 - 1, j0 - 1, i1 + 1, j1 + 1);
      // relief au mètre : bicubique sur la grille de 4 m (deux cases de portée)
      this.releverTuiles(e, -ext + (i0 - 2) * s, -ext + (j0 - 2) * s, -ext + (i1 + 2) * s, -ext + (j1 + 2) * s);
    }
    return touchees;
  }

  // Aperçu immédiat des formes de l'Atelier (outilFormes.js) dans une boîte absolue : relief recalculé depuis celui
  // d'avant la couche (plan.Hb), que la forme ait bougé, grandi ou disparu. Au-delà d'un kilomètre carré, une case
  // sur deux est calculée, les autres sont leur milieu : le Worker rend le relief exact au lâcher.
  // Lacs et cours d'eau viennent en dernier, comme dans le plan (gen/edition.js) ; eauSeule : seuls eux ont changé.
  apercuFormes(boite, eauSeule = false) {
    const eaux = COUCHE.eaux;
    const vieilles = this.eauxH;
    this.eauxH = eaux;
    const mouille = toucheEaux(eaux, ...boite) || toucheEaux(vieilles, ...boite);
    const saut = !eauSeule && (boite[2] - boite[0]) * (boite[3] - boite[1]) > 1e6 ? 2 : 1;
    for (const e of this.entries.values()) {
      const P = e.plan;
      if (!P?.M || !P.Hb) continue;
      const { n, s, ext, H, M, Hb } = P;
      const i0 = Math.max(0, Math.floor((boite[0] - e.desc.x + ext) / s));
      const j0 = Math.max(0, Math.floor((boite[1] - e.desc.z + ext) / s));
      const i1 = Math.min(n - 1, Math.ceil((boite[2] - e.desc.x + ext) / s));
      const j1 = Math.min(n - 1, Math.ceil((boite[3] - e.desc.z + ext) / s));
      if (i0 > i1 || j0 > j1) continue;
      for (let j = j0; j <= j1 && !eauSeule; j++) {
        for (let i = i0; i <= i1; i++) {
          const k = j * n + i;
          if (saut === 2 && (i % 2 || j % 2) && i > i0 && j > j0 && i < i1 && j < j1) continue;
          if (M[k]) H[k] = Hb[k] + (M[k] / 255) * decalage(COUCHE, e.desc.x - ext + i * s, e.desc.z - ext + j * s, Hb[k]);
        }
      }
      if (saut === 2) {
        const milieu = (k, a, b) => {
          if (M[k] && M[a] && M[b]) H[k] = Hb[k] + ((M[k] / 255) * (H[a] - Hb[a] + H[b] - Hb[b])) / 2;
        };
        for (let j = j0 + 1; j < j1; j++) {
          if (j % 2) continue;
          for (let i = i0 + 1; i < i1; i++) if (i % 2) milieu(j * n + i, j * n + i - 1, j * n + i + 1);
        }
        for (let j = j0 + 1; j < j1; j++) if (j % 2) for (let i = i0 + 1; i < i1; i++) milieu(j * n + i, (j - 1) * n + i, (j + 1) * n + i);
      }
      for (let j = j0; j <= j1 && mouille; j++) {
        const z = e.desc.z - ext + j * s;
        for (let i = i0; i <= i1; i++) {
          const k = j * n + i;
          const x = e.desc.x - ext + i * s;
          const eu = procheEaux(vieilles, x, z);
          const part = P.Me ? P.Me[k] / 255 : 1;
          if (!eu && !procheEaux(eaux, x, z)) continue;
          // sol sans eau ; place protégée (lieu aplani) : le sol chargé, si l'ancienne eau n'y changeait rien
          let h = H[k];
          if (M[k]) {
            if (eauSeule) h = Hb[k] + (M[k] / 255) * decalage(COUCHE, x, z, Hb[k]);
          } else if (eu && solEaux(vieilles, x, z, Hb[k], { part }) !== Hb[k]) h = Hb[k];
          H[k] = solEaux(eaux, x, z, h, e.desc.mer ? { digue: M[k] < 128 ? Infinity : 0.1 } : { part });
        }
      }
      this.gesteIds.add(e.desc.id);
      this.releverLod1(e, i0 - 1, j0 - 1, i1 + 1, j1 + 1);
      this.releverTuiles(e, -ext + (i0 - 2) * s, -ext + (j0 - 2) * s, -ext + (i1 + 2) * s, -ext + (j1 + 2) * s);
    }
  }

  // places où la couche n'agit pas ou peu (lieux posés, bords de l'eau) dans une boîte absolue : disques [x, z, rayon]
  protegees(boite) {
    const out = [];
    for (const e of this.entries.values()) {
      const P = e.plan;
      if (!P?.M || e.desc.mer) continue;
      const r = P.core || P.ext - 4;
      // une case sur deux
      const bas = (b, o) => Math.max(1, Math.ceil((Math.max(b - o, -r) + P.ext) / P.s / 2)) * 2;
      const haut = (b, o) => Math.floor((Math.min(b - o, r) + P.ext) / P.s);
      const i0 = bas(boite[0], e.desc.x);
      const i1 = haut(boite[2], e.desc.x);
      for (let j = bas(boite[1], e.desc.z), j1 = haut(boite[3], e.desc.z); j <= j1; j += 2) {
        for (let i = i0; i <= i1; i += 2) if (P.M[j * P.n + i] < 128) out.push([e.desc.x - P.ext + i * P.s, e.desc.z - P.ext + j * P.s, P.s]);
      }
    }
    return out;
  }

  // relief d'avant la couche d'édition en un point absolu (m) ; null : pas chargé
  solDeBase(x, z) {
    let h = null;
    for (const e of this.entries.values()) {
      const P = e.plan;
      const r = P && (P.core || P.ext - 4);
      if (!P?.Hb || Math.abs(x - e.desc.x) > r || Math.abs(z - e.desc.z) > r) continue;
      const v = P.Hb[Math.round((z - e.desc.z + P.ext) / P.s) * P.n + Math.round((x - e.desc.x + P.ext) / P.s)];
      if (h === null || v > h) h = v;
    }
    if (h === null && (merPorte(x, z) || distanceTerre(COUCHE, x, z) > 0)) h = hauteurMer(contexteMer(COUCHE), x, z).h;
    return h;
  }

  // relief avec le pinceau et les formes, sans les lacs et cours d'eau de l'Atelier (outilEaux.js) ; null : pas chargé
  solSansEau(x, z) {
    const h = this.solDeBase(x, z);
    return h === null ? null : h + (this.masqueAt(x, z) ?? 1) * decalage(COUCHE, x, z, h);
  }

  // niveau de l'eau douce générée (lacs et rivières d'origine), 0 sinon
  eauGeneree(x, z) {
    const e = this.entryAt(x, z);
    return e ? e.surf.niveauGenere(x - e.desc.x, z - e.desc.z) : 0;
  }

  // part du pinceau permise en un point absolu (masque du plan : 0 protégé, 1 libre) ; null : hors de la grille
  // d'une île, ou relief pas encore chargé
  masqueAt(x, z) {
    // le masque d'une île passe avant celui de la mer, qui la longe par en dessous
    const e = this.entreeEn(x, z, (q) => !q.desc.mer) || this.entreeEn(x, z, (q) => q.desc.mer);
    const P = e?.plan;
    if (!P?.M) return null;
    const i = Math.round((x - e.desc.x + P.ext) / P.s);
    const j = Math.round((z - e.desc.z + P.ext) / P.s);
    return P.M[j * P.n + i] / 255;
  }

  // Sol des pinceaux lisser et aplanir (edition/pinceaux.js) : relief du plan, sans le relief fin, retouches en cours
  // comprises. Rend sol(x, z) pour les points d'une boîte absolue ; null là où l'île n'est pas chargée. Au large, une
  // section pas encore chargée répond par sa formule ; `large` (Map, une par geste) garde ces calculs.
  lecteurSol(boite, large) {
    const iles = [];
    const mers = [];
    for (const e of this.entries.values()) {
      const P = e.plan;
      if (!P) continue;
      const r = P.core || P.ext - 4;
      if (e.desc.x + r < boite[0] || e.desc.x - r > boite[2] || e.desc.z + r < boite[1] || e.desc.z - r > boite[3]) continue;
      (e.desc.mer ? mers : iles).push({ P, x: e.desc.x, z: e.desc.z, r });
    }
    const lire = (liste, x, z) => {
      let h = null;
      for (const q of liste) {
        const lx = x - q.x;
        const lz = z - q.z;
        if (Math.abs(lx) > q.r || Math.abs(lz) > q.r) continue;
        const { H, n, s, ext } = q.P;
        const fi = (lx + ext) / s;
        const fj = (lz + ext) / s;
        const i = Math.min(n - 2, Math.floor(fi));
        const j = Math.min(n - 2, Math.floor(fj));
        const u = fi - i;
        const v = fj - j;
        const k = j * n + i;
        const y = (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v;
        if (h === null || y > h) h = y;
      }
      return h;
    };
    return (x, z) => {
      const ile = lire(iles, x, z);
      const mer = lire(mers, x, z);
      if (mer !== null && ile !== null) return Math.max(ile, mer);
      // section de la mer absente : utile au large et sur une terre nouvelle (sous une île pas encore chargée, le
      // fond de la mer tromperait le pinceau)
      if (ile !== null && !COUCHE.terres.size) return ile;
      const cle = `${x},${z}`;
      let q = large.get(cle);
      if (q === undefined) {
        q = null;
        if (merPorte(x, z) || distanceTerre(COUCHE, x, z) > 0) {
          const { h, part } = hauteurMer(contexteMer(COUCHE), x, z);
          q = { h, part };
        }
        large.set(cle, q);
      }
      if (!q) return ile;
      const large1 = mer === null ? solEaux(COUCHE.eaux, x, z, q.h + q.part * decalage(COUCHE, x, z, q.h)) : mer;
      return ile === null ? large1 : Math.max(ile, large1);
    };
  }

  // sommets du relief à 4 m (positions, normales) d'un rectangle de cases, d'après plan.H
  releverLod1(e, i0, j0, i1, j1) {
    const L = e.lod1;
    if (!L?.geo) return;
    const { H, n, s } = e.plan;
    const pos = L.geo.attributes.position;
    const nor = L.geo.attributes.normal;
    if (pos.count !== n * n) return;
    const { x: ax, z: az } = e.desc;
    const { ext } = e.plan;
    const eaux = toucheEaux(COUCHE.eaux, ax - ext, az - ext, ax + ext, az + ext) ? COUCHE.eaux : null;
    i0 = Math.max(0, i0);
    j0 = Math.max(0, j0);
    i1 = Math.min(n - 1, i1);
    j1 = Math.min(n - 1, j1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * n + i;
        const nx = (H[j * n + Math.max(0, i - 1)] - H[j * n + Math.min(n - 1, i + 1)]) / (2 * s);
        const nz = (H[Math.max(0, j - 1) * n + i] - H[Math.min(n - 1, j + 1) * n + i]) / (2 * s);
        const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        pos.setY(k, eaux ? coupeEaux(eaux, ax - ext + i * s, az - ext + j * s, H[k], s * MARGE_LOIN) : H[k]);
        nor.setXYZ(k, nx * inv, inv, nz * inv);
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    // les boîtes des morceaux ne suivent pas l'aperçu : pas d'élimination hors champ jusqu'au relief du Worker
    for (const G of [L.terrain, L.terrainLoin]) if (G) for (const me of G.children) me.frustumCulled = false;
  }

  // sommets des tuiles au mètre dans un rectangle (coordonnées de l'île, m), d'après e.surf
  releverTuiles(e, x0, z0, x1, z1) {
    const S = e.surf;
    if (!S) return;
    for (const t of e.tiles.values()) {
      const vi0 = Math.max(0, Math.floor(x0 - t.x0));
      const vj0 = Math.max(0, Math.floor(z0 - t.z0));
      const vi1 = Math.min(TILE, Math.ceil(x1 - t.x0));
      const vj1 = Math.min(TILE, Math.ceil(z1 - t.z0));
      if (vi0 > vi1 || vj0 > vj1) continue;
      // cachée (carte 3D) : jetée à la fin du geste (coucheFaite), rien à montrer
      if (!t.group.visible) continue;
      const pos = t.mesh.geometry.attributes.position;
      const nor = t.mesh.geometry.attributes.normal;
      for (let vj = vj0; vj <= vj1; vj++) {
        const z = t.z0 + vj;
        for (let vi = vi0; vi <= vi1; vi++) {
          const x = t.x0 + vi;
          const k = vj * (TILE + 1) + vi;
          pos.setY(k, S.height(x, z));
          const nx = (S.height(x - 1, z) - S.height(x + 1, z)) / 2;
          const nz = (S.height(x, z - 1) - S.height(x, z + 1)) / 2;
          const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
          nor.setXYZ(k, nx * inv, inv, nz * inv);
        }
      }
      pos.needsUpdate = true;
      nor.needsUpdate = true;
      t.mesh.frustumCulled = false;
      if (t.herbe) this.herbe.readGround(t);
    }
  }

  // carreaux changés ([[clé, Float32Array | null]]) et boîte absolue changée : envoyés au Worker, qui retouche ses
  // plans ; la réponse (coucheFaite) fait refaire relief, végétation et tuiles des îles touchées
  // terres : carreaux de terre gagnée sur la mer ([[clé, { d, n } | null]]) et leur boîte ; les sections neuves sont
  // déjà dans ISLANDS (regions.js, majSectionsMer), le Worker crée les siennes en recevant le message
  envoyerCouche(carreaux, boite, terres = [], boiteTerres = null) {
    this.refreshT = 0;
    this.coucheReq = ++this.req;
    this.coucheT0 = performance.now();
    for (const id of this.gesteIds) {
      const e = this.entries.get(id);
      if (e) e.coucheReq = this.coucheReq;
    }
    this.gesteIds.clear();
    const tampons = [...carreaux.filter((q) => q[1]).map((q) => q[1].buffer), ...terres.filter((q) => q[1]).flatMap((q) => [q[1].d.buffer, q[1].n.buffer])];
    this.worker.postMessage({ type: 'couche', carreaux, boite, terres, boiteTerres, formes: COUCHE.formes, eaux: COUCHE.eaux, req: this.coucheReq }, tampons);
    return this.coucheReq;
  }

  // section de la mer affichée au moins dans la version `req` (aperçu des terres nouvelles, apercuTerre.js) ; une
  // section qui n'existe pas (terre annulée avant d'être née) n'a rien à montrer
  sectionAJour(id, req) {
    if (!ISLAND_BY_ID.has(id)) return this.coucheVue >= req;
    const e = this.entries.get(id);
    if (!e || e.want < 0) return false;
    if (e.lod1 && e.want <= 1) return e.lod1.req >= req;
    return !!e.lod2 && e.vu2 >= req;
  }

  // section remplacée à l'écran par son aperçu
  cacherSection(id, cachee) {
    const e = this.entries.get(id);
    if (e) e.group.visible = !cachee;
  }

  coucheFaite(m) {
    this.stats.coucheMs = m.ms;
    this.coucheVue = m.req;
    // un envoi plus récent suit : sa réponse refera tout
    const ids = new Set(m.ids);
    this.coucheAttente = { boite: m.boite, reste: 0, t0: this.coucheT0 };
    const demander = (e, lod) => {
      this.inflight++;
      if (lod === 1) this.coucheAttente.reste++;
      this.worker.postMessage({ type: 'island', desc: e.desc, lod, retouche: true, req: ++this.req });
    };
    const b = m.boite;
    const joueur = this.posJoueur?.() || this.player; // (player : point visé, quand la carte est ouverte)
    // les plus proches d'abord
    const touchees = [...this.entries.values()].filter((e) => ids.has(e.desc.id)).sort((p, q) => p.d - q.d);
    // vues de loin : la silhouette d'abord (quelques ms), le relief fin ensuite
    for (const e of touchees) if (e.lod2 && e.want === 2) demander(e, 2);
    for (const e of touchees) {
      e.coucheReq = Math.max(e.coucheReq || 0, m.req);
      // section de la mer vue de loin (carte 3D) : sa silhouette suffit. Son relief détaillé est jeté, rechargé en
      // s'approchant ; le refaire tout de suite (0,1 s par section, par dizaines) retarderait le geste suivant.
      // Celle du joueur est gardée : son sol.
      const loin = e.desc.mer && e.want === 2 && !e.pending[1] && Math.max(Math.abs(joueur.x - e.desc.x), Math.abs(joueur.z - e.desc.z)) > 300;
      if (loin && e.lod1) {
        this.dropNear(e);
        this.dropLod1(e);
        this.applyVisibility(e);
      } else if (e.lod1 || e.pending[1]) demander(e, 1);
      // tuiles au mètre qui touchent la zone : refaites si on les voit, jetées sinon (le trou se referme)
      const x0 = b[0] - 8 - e.desc.x;
      const z0 = b[1] - 8 - e.desc.z;
      const x1 = b[2] + 8 - e.desc.x;
      const z1 = b[3] + 8 - e.desc.z;
      let jetee = false;
      for (const [key, t] of [...e.tiles]) {
        if (t.x0 > x1 || t.x0 + TILE < x0 || t.z0 > z1 || t.z0 + TILE < z0) continue;
        if (e.want === 0) (e.refaire ||= new Set()).add(key);
        else {
          this.disposeTile(e, t);
          e.tiles.delete(key);
          jetee = true;
        }
      }
      if (jetee) {
        e.window = null;
        e.hole = null;
        this.applyHole(e);
      }
    }
    for (const e of touchees) if (e.lod2 && e.want !== 2) demander(e, 2);
    if (!this.coucheAttente.reste) this.finirRelief(this.coucheAttente);
    if (!this.depth.pending) this.requestDepth(this.player.x, this.player.z);
  }

  finirRelief(attente) {
    this.stats.retoucheMs = performance.now() - attente.t0;
    this.onRelief?.(attente.boite);
  }

  // un aperçu plus récent que ce résultat ? (geste en cours, ou envoyé après la demande) : sa réponse suivra
  retouchePerimee(e, m) {
    return this.gesteIds.has(e.desc.id) || m.req < (e.coucheReq || 0);
  }

  // LOD1 retouché : nouveau plan (relief, couleurs, végétation), mêmes lieux, même eau (protégés par le masque).
  // Découpé en travaux (une image chacun au pire) ; l'ancien maillage reste affiché jusqu'au nouveau.
  retoucherLod1(e, m, attente) {
    const fini = () => {
      if (attente && --attente.reste === 0) this.finirRelief(attente);
    };
    const L = e.lod1;
    if (!this.entries.has(e.desc.id) || !L?.terrain || this.retouchePerimee(e, m)) return fini();
    const plan = m.plan;
    e.plan = plan;
    e.surf = new Surface(plan, this.terraDiffs?.(e.desc.id) || null);
    e.surf.aplat = e.aplat = this.aplatDe?.(e) || null;
    const remplacer = (nom, G) => {
      const vieux = L[nom];
      if (vieux) {
        for (const me of vieux.children) me.geometry.dispose();
        L.group.remove(vieux);
        if (G) G.visible = vieux.visible;
      }
      L[nom] = G;
      if (G) L.group.add(G);
    };
    const la = () => this.entries.has(e.desc.id) && e.lod1 === L;
    // travaux à la suite, en tête de file (avant la végétation du premier plan)
    this.enTete([
      ['lod1-retouche-relief', () => {
        if (!la()) return;
        const mat = L.terrain.material;
        const geo = meshGeometry(m.mesh);
        L.geo = geo;
        remplacer('terrain', L.morceaux(geo, mat, 'relief-4m'));
        let loin = null;
        if (m.mesh.indexLoin?.length) {
          loin = new THREE.BufferGeometry();
          for (const [nom, attr] of Object.entries(geo.attributes)) loin.setAttribute(nom, attr);
          loin.setIndex(new THREE.BufferAttribute(m.mesh.indexLoin, 1));
          loin.boundingSphere = geo.boundingSphere;
        }
        remplacer('terrainLoin', loin && L.morceaux(loin, mat, 'relief-8m'));
        // un geste commencé entre-temps : son aperçu, déjà dans le plan, passe au nouveau maillage
        if (this.retouchePerimee(e, m)) this.releverLod1(e, 0, 0, plan.n - 1, plan.n - 1);
        L.req = m.req;
      }],
      ['lod1-retouche-loin', () => {
        if (!la()) return;
        remplacer('far', m.far?.index.length ? L.morceaux(meshGeometry(m.far), this.mats.far, 'vegetation-lointaine') : null);
      }],
      ['lod1-retouche-fleurs', () => {
        if (!la()) return;
        if (L.fleurs) this.fleursLoin.retirer(L.fleurs);
        L.fleurs = m.fleurs?.length ? this.fleursLoin.ajouter(L.group, e.desc, m.fleurs) : null;
        this.applyVisibility(e);
        this.applyHole(e);
        // premier plan (arbres, buissons, rochers) : refait, l'ancien reste affiché jusqu'au nouveau
        if (e.near || e.nearQueued) this.queueNear(e);
        fini();
      }],
    ]);
  }

  enTete(travaux) {
    const fns = travaux.map(([label, fn]) => Object.assign(fn, { label }));
    this.jobs.unshift(...fns);
  }

  retoucherLod2(e, m) {
    if (!this.entries.has(e.desc.id) || !e.lod2) return;
    e.lod2.geometry.dispose();
    e.lod2.geometry = meshGeometry(m.mesh);
    e.vu2 = m.req;
  }

  // ---------------------------------------------------------------------------
  // Requêtes du jeu
  // île (ou section) qui porte ce point : le carré propre d'une section passe avant les marges
  // (terre nouvelle : la mer ne l'emporte que là où son sol est le plus haut)
  entryAt(x, z) {
    const mer = this.entreeEn(x, z, (e) => e.desc.mer);
    const ile = this.entreeEn(x, z, (e) => !e.desc.mer);
    if (!mer || !ile) return ile || mer;
    const h = (e) => e.surf.height(x - e.desc.x, z - e.desc.z);
    return h(mer) > h(ile) ? mer : ile;
  }

  entreeEn(x, z, filtre) {
    let fallback = null;
    for (const e of this.entries.values()) {
      if (!e.surf || !filtre(e)) continue;
      const lx = Math.abs(x - e.desc.x);
      const lz = Math.abs(z - e.desc.z);
      if (lx >= e.plan.ext || lz >= e.plan.ext) continue;
      const core = e.plan.core;
      if (!core || (lx < core && lz < core)) return e;
      fallback ||= e;
    }
    return fallback;
  }

  // sol pour la marche : maximum des îles qui couvrent le point (ponts compris). Pour une section, le relief
  // est celui de la section de la MÊME île (desc.parent) dont le carré propre porte le point : au-delà de 4 m
  // hors du carré, la marge de deux cases (gen/sections.js) fausse le bicubique et passait au-dessus du relief
  // rendu (marches invisibles aux raccords). La marge ne donne le relief que si cette section n'est pas
  // chargée. Deux îles sectionnées qui se recouvrent gardent chacune leur relief (maximum entre îles).
  // Carré fermé : sur un raccord ou un bord extérieur, le relief de la section est encore exact (marge à 0 m).
  heightAt(x, z) {
    // île parente → relief de sa section dont le carré porte le point (table réutilisée : appel fréquent)
    const own = (this._own ||= new Map());
    own.clear();
    for (const e of this.entries.values()) {
      const c = e.surf && e.plan.core;
      if (!c || own.has(e.desc.parent)) continue;
      const lx = x - e.desc.x;
      const lz = z - e.desc.z;
      if (Math.abs(lx) <= c && Math.abs(lz) <= c) own.set(e.desc.parent, e.surf.height(lx, lz));
    }
    let best = null;
    for (const e of this.entries.values()) {
      if (!e.surf) continue;
      const lx = x - e.desc.x;
      const lz = z - e.desc.z;
      const ext = e.plan.ext - 1;
      if (Math.abs(lx) > ext || Math.abs(lz) > ext) continue;
      const o = e.plan.core ? own.get(e.desc.parent) : undefined;
      let h = o !== undefined ? o : e.surf.height(lx, lz);
      for (const d of e.decks) {
        const dx = d.x1 - d.x0;
        const dz = d.z1 - d.z0;
        const l2 = dx * dx + dz * dz || 1e-9;
        const t = ((lx - d.x0) * dx + (lz - d.z0) * dz) / l2;
        if (t < 0 || t > 1) continue;
        const ex = lx - d.x0 - dx * t;
        const ez = lz - d.z0 - dz * t;
        if (ex * ex + ez * ez > (d.w / 2) * (d.w / 2)) continue;
        const y = d.y0 + (d.y1 - d.y0) * t - Math.sin(t * Math.PI) * d.sag;
        if (y > h - 0.4) h = Math.max(h, y);
      }
      if (best === null || h > best) best = h;
    }
    // planchers qui débordent de leur section (château du Sommet, 20/12/2026 : sa moitié avant est dans la
    // section voisine, qui ne les porte pas) : comptés aussi hors de la section, filtrés par leur boîte
    if (best === null) return best;
    for (const e of this.entries.values()) {
      if (!e.surf || !e.decks.length) continue;
      if (e._boiteDecksDe !== e.decks) {
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (const d of e.decks) {
          const r = d.w / 2;
          x0 = Math.min(x0, d.x0 - r, d.x1 - r); x1 = Math.max(x1, d.x0 + r, d.x1 + r);
          z0 = Math.min(z0, d.z0 - r, d.z1 - r); z1 = Math.max(z1, d.z0 + r, d.z1 + r);
        }
        e._boiteDecks = [x0, z0, x1, z1];
        e._boiteDecksDe = e.decks;
      }
      const lx = x - e.desc.x;
      const lz = z - e.desc.z;
      const ext = e.plan.ext - 1;
      if (Math.abs(lx) <= ext && Math.abs(lz) <= ext) continue; // déjà compté
      const b = e._boiteDecks;
      if (lx < b[0] || lz < b[1] || lx > b[2] || lz > b[3]) continue;
      for (const d of e.decks) {
        const dx = d.x1 - d.x0;
        const dz = d.z1 - d.z0;
        const l2 = dx * dx + dz * dz || 1e-9;
        const t = ((lx - d.x0) * dx + (lz - d.z0) * dz) / l2;
        if (t < 0 || t > 1) continue;
        const ex = lx - d.x0 - dx * t;
        const ez = lz - d.z0 - dz * t;
        if (ex * ex + ez * ez > (d.w / 2) * (d.w / 2)) continue;
        const y = d.y0 + (d.y1 - d.y0) * t - Math.sin(t * Math.PI) * d.sag;
        if (y > best - 0.4) best = Math.max(best, y);
      }
    }
    return best;
  }

  // niveau de l'eau (lacs et rivières), sinon la mer
  waterLevelAt(x, z) {
    const e = this.entryAt(x, z);
    return e ? e.surf.waterLevel(x - e.desc.x, z - e.desc.z) : niveauEaux(COUCHE.eaux, x, z);
  }

  nearest(x, z) {
    let best = null;
    for (const e of this.entries.values()) {
      const d = Math.hypot(e.desc.x - x, e.desc.z - z) - e.desc.r;
      if (!best || d < best.d) best = { desc: e.desc, d, entry: e };
    }
    return best;
  }

  // Au-delà de timeout, on n'attend plus que le sol sous (px, pz) et son herbe (tuiles au mètre), jusqu'à
  // timeoutSol : sans eux, la partie s'ouvrirait sur un pré nu, le joueur sans sol. Un long travail du fil
  // principal (façades des bâtiments posés) ne compte que pour 200 ms : le Worker n'avançait pas pendant ce temps
  async preload(px, pz, timeout = 7000, timeoutSol = 25000) {
    let t = performance.now();
    let attendu = 0;
    this.player.x = px;
    this.player.z = pz;
    // préchauffage pendant l'écran de chargement : modèles de végétation et maisons, construits une fois
    for (const kind of KINDS) {
      try {
        kindModel(kind);
      } catch {
        /* espèce sans modèle */
      }
    }
    for (let v = 0; v < 3; v++) for (const merchant of [false, true]) partGeometries({ t: 'maison', v, merchant });
    for (const t of ['moulin', 'feu_camp', 'cairn', 'ruines', 'cabane', 'epave', 'barque_echouee', 'phare', 'ruche', 'banc_vue', 'tonneaux', 'panneau', 'potager', 'etal', 'totem', 'puits', 'arbre_geant', 'tour_guet', 'temple', 'arche']) {
      try {
        partGeometries({ t, x: 0, z: 0, y: 0, rot: 0 });
      } catch {
        /* modèle qui exige d'autres paramètres : construit à la demande */
      }
    }
    this.refresh(px, pz);
    for (;;) {
      for (const e of this.entries.values()) if (e.want === 0 && e.plan) this.updateTiles(e, px, pz);
      this.pump();
      while (this.jobs.length) {
        try {
          this.jobs.shift()();
        } catch (err) {
          console.error(err);
        }
      }
      const missing = [...this.entries.values()].some((e) => (e.want >= 0 && e.want <= 1 && !e.lod1) || (e.want === 2 && !e.lod2));
      const sol = this.solPret(px, pz);
      if (sol && !missing && !this.depth.pending && this.depth.tex) return true;
      const now = performance.now();
      attendu += Math.min(now - t, 200);
      t = now;
      if (attendu > (sol ? timeout : timeoutSol)) return false;
      if (!this.depth.pending && !this.depth.tex) this.requestDepth(px, pz);
      await new Promise((r) => setTimeout(r, 30));
    }
  }

  // relief et tuiles au mètre prêts sous (x, z) ; vrai en pleine mer, où il n'y a rien à attendre
  solPret(x, z) {
    for (const e of this.entries.values()) {
      if (e.want !== 0) continue;
      const c = e.plan && (e.plan.core || e.plan.ext);
      if (c ? Math.abs(x - e.desc.x) > c || Math.abs(z - e.desc.z) > c : e.d >= 0) continue;
      if (!e.lod1 || !e.window?.active) return false;
    }
    return true;
  }

  info() {
    const shown = [0, 0, 0];
    let tiles = 0;
    for (const e of this.entries.values()) {
      if (e.want === 0 && e.near) shown[0]++;
      else if (e.lod1?.group.visible) shown[1]++;
      else if (e.lod2?.visible) shown[2]++;
      tiles += [...e.tiles.values()].filter((t) => t.active).length;
    }
    const w = this.stats.workerMs;
    const tm = this.stats.tileMs;
    return {
      islands: this.entries.size,
      shown,
      tiles,
      inflight: this.inflight,
      jobs: this.jobs.length,
      workerAvg: w.length ? w.reduce((a, b) => a + b, 0) / w.length : 0,
      workerMax: w.length ? Math.max(...w) : 0,
      tileAvg: tm.length ? tm.reduce((a, b) => a + b, 0) / tm.length : 0,
      tileMax: tm.length ? Math.max(...tm) : 0,
      jobAvg: this.stats.jobs ? this.stats.jobMs / this.stats.jobs : 0,
      maxFrameMs: this.stats.maxFrameMs,
      frames: this.stats.frames || 0,
      over4: this.stats.over4 || 0,
      over8: this.stats.over8 || 0,
      errors: this.stats.errors,
    };
  }
}

function partCacheHas(geo) {
  for (const c of partCache.values()) if (c.solid === geo || c.glow === geo || c.wheel === geo || c.anim.some((a) => a.geo === geo)) return true;
  return false;
}
function isAncestor(parent, obj) {
  for (let o = obj; o; o = o.parent) if (o === parent) return true;
  return false;
}

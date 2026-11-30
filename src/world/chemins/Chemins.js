// Chemins au sol posés en mode Création : données du monde (src/world/chemins.json, versionné), maillages
// par morceaux de MORCEAU m, herbe effacée dessous, terrain aplani dessous (aplat.js : décalages du relief au
// mètre, comme le terrassement, déduits des cases). Marchables : aucun obstacle, le sol est le relief aplani.
//
// Fichier : { version: 1, calques: [{ style, taille, cases: [[i, j], …] }] } ; un calque par couple
// (style, taille de case en m). Une case n'appartient qu'à un calque : peindre une case retire celles des
// autres calques qu'elle recouvre. La forme de chaque case (autotile) se lit dans son seul calque.
// Rendu : géométrie fusionnée par morceau, posée sur le relief (groundAt + surélévation), trois niveaux
// (blocs chanfreinés des styles en relief à moins de LOD[0] m, détail à dessus plats jusqu'à LOD[1] m,
// fond uni et bordure plate jusqu'à LOD[2] m, rien au-delà).
// En dev, chaque changement est écrit par le serveur (POST /__chemins, vite.config.js).
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';
import { groundAt, isHome } from '../navigation.js';
import { geometrieCase, bitsVoisins, cleCase } from './autotile.js';
import { aplanir, coeurDeCases, RAYON, BORD } from './aplat.js';
import CHEMINS_FICHIER from '../chemins.json';

const MORCEAU = 16;
const LOD = [80, 180, 420];
// reconstructions au plus par passe (une passe toutes les 0,2 s)
const PAR_PASSE = 3;

const cleCalque = (style, taille) => `${style}@${taille}`;
const cleMorceau = (mx, mz) => `${mx},${mz}`;

export class Chemins {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'chemins';
    game.scene.add(this.group);
    this.mat = toonMaterial({ vertexColors: true, rim: 0.45 });
    this.calques = new Map();
    // morceau → { cases: Set("calque|i,j"), mesh, lod, sale }
    this.morceaux = new Map();
    this.t = 0;
    const isl = game.islands;
    if (isl?.herbe) {
      isl.herbe.masque = (x, z) => this.couvre(x, z);
      isl.herbe.zone = (x0, z0, x1, z1) => this.zoneOccupee(x0, z0, x1, z1);
      isl.aplatDe = (e) => this.aplatPour(e);
    }
  }

  async charger() {
    let data = CHEMINS_FICHIER;
    if (import.meta.env.DEV) {
      try {
        const r = await fetch('/__chemins');
        if (r.ok) data = await r.json();
      } catch { /* fichier importé */ }
    }
    this.depuisDonnees(data);
  }

  depuisDonnees(data) {
    for (const m of this.morceaux.values()) this.jeter(m);
    this.morceaux.clear();
    this.calques.clear();
    for (const c of data?.calques || []) {
      for (const [i, j] of c.cases || []) this.ajouterCase(c.style, c.taille || 1, i, j);
    }
    this.remasquer(null);
  }

  donnees() {
    const calques = [];
    for (const c of this.calques.values()) {
      if (!c.cases.size) continue;
      const cases = [...c.cases.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      calques.push({ style: c.style, taille: c.taille, cases });
    }
    return { version: 1, calques };
  }

  async enregistrer() {
    if (!import.meta.env.DEV) return;
    try {
      const r = await fetch('/__chemins', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(this.donnees()) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      this.game.ui?.toast('Chemins non enregistrés (serveur injoignable).', { icon: 'leaf' });
      console.warn('[chemins]', e);
    }
  }

  calque(style, taille) {
    const k = cleCalque(style, taille);
    let c = this.calques.get(k);
    if (!c) this.calques.set(k, (c = { cle: k, style, taille, cases: new Map() }));
    return c;
  }

  // morceau d'une case : celui de son centre
  morceauDe(taille, i, j) {
    return cleMorceau(Math.floor(((i + 0.5) * taille) / MORCEAU), Math.floor(((j + 0.5) * taille) / MORCEAU));
  }

  // la case et ses huit voisines changent de forme : leurs morceaux sont à refaire
  salir(taille, i, j) {
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const m = this.morceaux.get(this.morceauDe(taille, i + di, j + dj));
        if (m) m.sale = true;
      }
    }
  }

  ajouterCase(style, taille, i, j) {
    const c = this.calque(style, taille);
    const k = cleCase(i, j);
    if (c.cases.has(k)) return false;
    c.cases.set(k, [i, j]);
    const mk = this.morceauDe(taille, i, j);
    let m = this.morceaux.get(mk);
    if (!m) this.morceaux.set(mk, (m = { cle: mk, cases: new Set(), mesh: null, lod: null, sale: true }));
    m.cases.add(`${c.cle}|${k}`);
    this.salir(taille, i, j);
    return true;
  }

  retirerCase(cleC, i, j) {
    const c = this.calques.get(cleC);
    const k = cleCase(i, j);
    if (!c?.cases.has(k)) return false;
    c.cases.delete(k);
    const mk = this.morceauDe(c.taille, i, j);
    const m = this.morceaux.get(mk);
    if (m) {
      m.cases.delete(`${c.cle}|${k}`);
      m.sale = true;
      if (!m.cases.size) {
        this.jeter(m);
        this.morceaux.delete(mk);
      }
    }
    this.salir(c.taille, i, j);
    return true;
  }

  // cases (tous calques) qui recouvrent le carré [x0, x1] × [z0, z1] (absolu)
  casesSous(x0, z0, x1, z1) {
    const out = [];
    for (const c of this.calques.values()) {
      const s = c.taille;
      for (let j = Math.floor(z0 / s); j * s < z1 - 1e-6; j++) {
        for (let i = Math.floor(x0 / s); i * s < x1 - 1e-6; i++) if (c.cases.has(cleCase(i, j))) out.push({ calque: c.cle, i, j });
      }
    }
    return out;
  }

  // Peint (style) ou efface (style null) des cases de taille donnée ; rend la liste des changements
  // [{ calque, i, j, ajout }] (annulation : appliquer(diff, true))
  peindre(style, taille, cases) {
    const diff = [];
    const cible = style ? cleCalque(style, taille) : null;
    for (const [i, j] of cases) {
      for (const q of this.casesSous(i * taille, j * taille, (i + 1) * taille, (j + 1) * taille)) {
        if (q.calque === cible && q.i === i && q.j === j) continue;
        if (this.retirerCase(q.calque, q.i, q.j)) diff.push({ calque: q.calque, i: q.i, j: q.j, ajout: false });
      }
      if (style && this.ajouterCase(style, taille, i, j)) diff.push({ calque: cible, i, j, ajout: true });
    }
    if (diff.length) this.remasquer(diff);
    return diff;
  }

  appliquer(diff, inverse = false) {
    const l = inverse ? [...diff].reverse() : diff;
    for (const d of l) {
      const ajout = inverse ? !d.ajout : d.ajout;
      const [style, t] = d.calque.split('@');
      if (ajout) this.ajouterCase(style, Number(t), d.i, d.j);
      else this.retirerCase(d.calque, d.i, d.j);
    }
    this.remasquer(diff);
  }

  // Décalages du relief d'une île sous ses chemins (rappel IslandManager.aplatDe) : { "i,j": m } locaux
  aplatPour(e) {
    const ext = e.plan?.ext;
    if (!ext || !e.surf) return null;
    const x0 = e.desc.x - ext;
    const z0 = e.desc.z - ext;
    const x1 = e.desc.x + ext;
    const z1 = e.desc.z + ext;
    if (!this.zoneOccupee(x0, z0, x1, z1)) return null;
    const coeur = new Map();
    for (const c of this.calques.values()) {
      const s = c.taille;
      const dans = [];
      for (const q of c.cases.values()) {
        const [i, j] = q;
        if ((i + 1) * s < x0 || i * s > x1 || (j + 1) * s < z0 || j * s > z1) continue;
        dans.push(q);
      }
      for (const [k, v] of coeurDeCases(dans, s, e.desc.x, e.desc.z)) coeur.set(k, v);
    }
    if (!coeur.size) return null;
    const S = e.surf;
    const garde = S.aplat;
    S.aplat = null;
    const out = aplanir(coeur, (i, j) => S.height(i, j));
    S.aplat = garde;
    return Object.keys(out).length ? out : null;
  }

  // herbe, petits éléments et relief réappliqués sur la zone des changements (partout sans liste)
  remasquer(diff) {
    const isl = this.game.islands;
    if (!isl?.remasquerSol) return;
    if (!diff) {
      isl.majAplat?.(-1e9, -1e9, 1e9, 1e9);
      isl.remasquerSol(-1e9, -1e9, 1e9, 1e9);
      return;
    }
    let x0 = Infinity;
    let z0 = Infinity;
    let x1 = -Infinity;
    let z1 = -Infinity;
    for (const d of diff) {
      const s = Number(d.calque.split('@')[1]);
      x0 = Math.min(x0, d.i * s);
      z0 = Math.min(z0, d.j * s);
      x1 = Math.max(x1, (d.i + 1) * s);
      z1 = Math.max(z1, (d.j + 1) * s);
    }
    // le relief aplani bouge jusqu'à RAYON + BORD m autour : les morceaux voisins sont à reposer
    const m = RAYON + BORD + 1;
    if (isl.majAplat?.(x0 - m, z0 - m, x1 + m, z1 + m)?.length) this.salirZone(x0 - m, z0 - m, x1 + m, z1 + m);
    isl.remasquerSol(x0, z0, x1, z1);
  }

  salirZone(x0, z0, x1, z1) {
    for (let mz = Math.floor(z0 / MORCEAU); mz <= Math.floor(z1 / MORCEAU); mz++) {
      for (let mx = Math.floor(x0 / MORCEAU); mx <= Math.floor(x1 / MORCEAU); mx++) {
        const mo = this.morceaux.get(cleMorceau(mx, mz));
        if (mo) mo.sale = true;
      }
    }
  }

  // vrai si (x, z) est sous une case
  couvre(x, z) {
    for (const c of this.calques.values()) {
      if (c.cases.size && c.cases.has(cleCase(Math.floor(x / c.taille), Math.floor(z / c.taille)))) return true;
    }
    return false;
  }

  zoneOccupee(x0, z0, x1, z1) {
    for (let mz = Math.floor(z0 / MORCEAU) - 1; mz <= Math.floor(z1 / MORCEAU) + 1; mz++) {
      for (let mx = Math.floor(x0 / MORCEAU) - 1; mx <= Math.floor(x1 / MORCEAU) + 1; mx++) if (this.morceaux.has(cleMorceau(mx, mz))) return true;
    }
    return false;
  }

  // relief prêt sous le morceau (île chargée, ou île de départ)
  pret(m) {
    const [mx, mz] = m.cle.split(',').map(Number);
    const x = (mx + 0.5) * MORCEAU;
    const z = (mz + 0.5) * MORCEAU;
    if (isHome(x, z)) return true;
    const isl = this.game.islands;
    return !isl?.heightAt || isl.heightAt(x, z) !== null;
  }

  construire(m, lod) {
    const [mx, mz] = m.cle.split(',').map(Number);
    const ox = mx * MORCEAU;
    const oz = mz * MORCEAU;
    const pos = [];
    const col = [];
    const idx = [];
    for (const ck of m.cases) {
      const [cc, k] = ck.split('|');
      const c = this.calques.get(cc);
      if (!c) continue;
      const [i, j] = k.split(',').map(Number);
      const bits = bitsVoisins((a, b) => c.cases.has(cleCase(a, b)), i, j);
      const g = geometrieCase({ style: c.style, i, j, taille: c.taille, bits, lod });
      const base = pos.length / 3;
      // sommets (x, z, dy) posés sur le relief
      for (let v = 0; v < g.pos.length; v += 3) {
        const x = g.pos[v];
        const z = g.pos[v + 1];
        pos.push(x - ox, groundAt(x, z).y + g.pos[v + 2], z - oz);
      }
      for (const n of g.col) col.push(n);
      for (const n of g.idx) idx.push(base + n);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    this.jeter(m);
    const mesh = new THREE.Mesh(geo, this.mat);
    mesh.name = `chemin-${m.cle}`;
    mesh.position.set(ox, 0, oz);
    this.group.add(mesh);
    m.mesh = mesh;
    m.lod = lod;
    m.sale = false;
    m.tris = idx.length / 3;
  }

  jeter(m) {
    if (!m.mesh) return;
    this.group.remove(m.mesh);
    m.mesh.geometry.dispose();
    m.mesh = null;
    m.lod = null;
  }

  // reconstruit tout de suite les morceaux salis proches (après un coup de pinceau, sous les yeux)
  rafraichir(fx, fz) {
    this.passe(fx, fz, Infinity);
  }

  passe(fx, fz, max = PAR_PASSE) {
    const todo = [];
    for (const m of this.morceaux.values()) {
      const [mx, mz] = m.cle.split(',').map(Number);
      const d = Math.hypot((mx + 0.5) * MORCEAU - fx, (mz + 0.5) * MORCEAU - fz);
      const lod = d < LOD[0] ? 'relief' : d < LOD[1] ? 'detail' : d < LOD[2] ? 'simple' : null;
      if (!lod) {
        this.jeter(m);
        continue;
      }
      if (m.lod === lod && !m.sale) continue;
      todo.push({ m, lod, d });
    }
    todo.sort((a, b) => a.d - b.d);
    let n = 0;
    for (const { m, lod } of todo) {
      if (n >= max) break;
      if (!this.pret(m)) continue;
      this.construire(m, lod);
      n++;
    }
  }

  update(dt, focus) {
    this.t -= dt;
    if (this.t > 0 || !this.morceaux.size) return;
    this.t = 0.2;
    this.passe(focus.x, focus.z);
  }

  stats() {
    let tris = 0;
    let maillages = 0;
    for (const m of this.morceaux.values()) {
      if (!m.mesh) continue;
      maillages++;
      tris += m.tris || 0;
    }
    let cases = 0;
    for (const c of this.calques.values()) cases += c.cases.size;
    return { cases, morceaux: this.morceaux.size, maillages, tris };
  }
}

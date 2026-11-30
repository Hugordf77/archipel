// Îles du ciel posées en mode Création (outil « 5 · Ciel ») : données de src/world/ciel.json (posees.js),
// relief et sol de relief.js (setIlesPosees : cielAt, donc cielSous et groundAt de navigation.js, les porte
// comme les îles célestes de l'archipel), rendu : roche (≤ 10 000 triangles), arbres et décor instanciés
// (IlesCelestes.planter, obstacles réservés à qui marche dessus), ruisseaux (buildRivers) et cascades
// (cascade.js). Une île n'est reconstruite que si ses réglages ou ses cascades changent.
//
// Chargement : au démarrage, avant la mise en place du joueur (qui peut se trouver sur une île posée). En
// dev, relu au serveur (le fichier n'est pas surveillé par Vite : l'import peut dater du lancement du
// serveur), d'une requête synchrone ; sinon le fichier importé.
import * as THREE from 'three';
import CIEL_FICHIER from '../ciel.json';
import { buildCielMesh, placeCiel, ruisseauDe, cielContext, setIlesPosees } from './relief.js';
import { lireCiel, descripteur, resolution, chuteDe, normaliserIle, normaliserCascade } from './posees.js';
import { buildCascade, disposeCascade } from './cascade.js';
import { buildRivers } from '../env/rivers.js';
import { addObstacles, removeObstacles, groundAt, getGroundRef, setGroundRef } from '../navigation.js';
import { hashString } from '../../core/random.js';
import { LAYER_SHADOW } from '../../core/globals.js';

function lireAuDemarrage() {
  if (import.meta.env?.DEV && typeof XMLHttpRequest !== 'undefined') {
    try {
      const r = new XMLHttpRequest();
      r.open('GET', '/__ciel', false);
      r.send();
      if (r.status === 200) return JSON.parse(r.responseText);
    } catch { /* fichier importé */ }
  }
  return CIEL_FICHIER;
}

// hauteur du sol ou de la mer sous un point, sans les îles du ciel (le pied d'une cascade)
function solSous(x, z) {
  const ref = getGroundRef();
  setGroundRef(-1e4);
  const y = groundAt(x, z).y;
  setGroundRef(ref);
  return y;
}

export class IlesPosees {
  // ciel : IlesCelestes (matériaux, plantation des arbres)
  constructor({ root, ciel, donnees = null }) {
    this.ciel = ciel;
    this.group = new THREE.Group();
    this.group.name = 'iles-posees';
    root.add(this.group);
    this.vues = new Map();
    this.touchees = new Set();
    Object.assign(this, lireCiel(donnees ?? lireAuDemarrage()));
    this.tSol = 0;
    this.appliquer();
  }

  // --- données ---
  ile(id) {
    return this.iles.find((d) => d.id === id) || null;
  }
  cascadesDe(id) {
    return this.cascades.filter((c) => c.ile === id);
  }
  // état d'une île (copie) : { ile, cascades } ou null
  etat(id) {
    const d = this.ile(id);
    return d ? { ile: { ...d }, cascades: this.cascadesDe(id).map((c) => ({ ...c })) } : null;
  }
  // remplace l'état d'une île (null : la retire, avec ses cascades) ; garde sa place dans la liste
  fixer(id, etat) {
    this.touchees.add(id);
    const i = this.iles.findIndex((d) => d.id === id);
    const autres = this.cascades.filter((c) => c.ile !== id);
    if (!etat) {
      if (i >= 0) this.iles.splice(i, 1);
      this.cascades = autres;
    } else {
      const d = normaliserIle({ ...etat.ile, id });
      if (i >= 0) this.iles[i] = d;
      else this.iles.push(d);
      this.cascades = [...autres, ...etat.cascades.map((c) => normaliserCascade({ ...c, ile: id }))];
    }
    this.appliquer();
  }

  async charger() {
    if (!import.meta.env?.DEV) return;
    try {
      const r = await fetch('/__ciel');
      if (!r.ok) return;
      const neuf = lireCiel(await r.json());
      if (JSON.stringify(neuf) === JSON.stringify({ iles: this.iles, cascades: this.cascades })) return;
      Object.assign(this, neuf);
      this.appliquer();
    } catch { /* gardé */ }
  }

  // enregistre (serveur de dev) les îles touchées depuis la dernière écriture (fixer les note) : le serveur
  // ne remplace qu'elles, le reste du fichier est gardé (un autre onglet peut poser ses îles) ; regroupé :
  // une écriture au plus toutes les 300 ms
  enregistrer() {
    if (!import.meta.env?.DEV) return Promise.resolve(false);
    clearTimeout(this.tEcrire);
    return new Promise((res) => {
      this.tEcrire = setTimeout(async () => {
        const fixes = [...this.touchees].map((id) => ({ id, etat: this.etat(id) }));
        this.touchees.clear();
        if (!fixes.length) return res(true);
        try {
          const r = await fetch('/__ciel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fixes }) });
          res(r.ok);
        } catch {
          res(false);
        }
      }, 300);
    });
  }

  // --- rendu ---
  // met les vues à jour : construit ce qui a changé, retire ce qui n'existe plus, puis la liste du sol
  appliquer() {
    const vus = new Set();
    for (const d of this.iles) {
      vus.add(d.id);
      const cascades = this.cascadesDe(d.id);
      const cle = JSON.stringify([d, cascades]);
      const v = this.vues.get(d.id);
      if (v && v.cle === cle) continue;
      if (v) this.retirerVue(d.id);
      this.vues.set(d.id, this.construire(d, cascades, cle));
    }
    for (const id of [...this.vues.keys()]) if (!vus.has(id)) this.retirerVue(id);
    setIlesPosees(this.iles.map((d) => this.vues.get(d.id).desc));
  }

  construire(d, cascades, cle) {
    const desc = descripteur(d);
    const k = cielContext(desc);
    const g = new THREE.Group();
    g.name = `ciel-pose-${d.id}`;
    g.position.set(desc.x, 0, desc.z);
    const { NR, NS } = resolution(desc, k.rmax);
    const m = buildCielMesh(desc, NR, NS);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(m.colors, 3));
    geo.setIndex(new THREE.BufferAttribute(m.index, 1));
    geo.computeBoundingSphere();
    const roche = new THREE.Mesh(geo, this.ciel.terrainMat);
    roche.name = 'roche-celeste';
    roche.layers.enable(LAYER_SHADOW);
    g.add(roche);
    let tris = m.index.length / 3;
    // ruisseaux des cascades, arbres et décor à l'écart
    const rs = cascades.map((c) => ruisseauDe(desc, c.angle, c.largeur));
    const obstacles = [];
    this.ciel.planter(g, desc, placeCiel(desc, rs).items, obstacles);
    addObstacles(obstacles);
    if (rs.length) {
      const riv = buildRivers(rs.map((r) => ({ pts: Float32Array.from(r.pts) })));
      if (riv) {
        g.add(riv);
        tris += riv.geometry.index.count / 3;
      }
    }
    const sols = [];
    const chutes = [];
    cascades.forEach((c, i) => {
      const f = rs[i].chute;
      const sol = solSous(desc.x + f.x, desc.z + f.z);
      sols.push(sol);
      const ch = chuteDe({ x: f.x, y: f.y, z: f.z, dir: f.dir }, c, sol);
      chutes.push(ch);
      const cg = buildCascade(ch, c, hashString(c.id));
      g.add(cg);
      tris += cg.userData.tris;
    });
    this.group.add(g);
    return { cle, desc, group: g, obstacles, sols, chutes, ruisseaux: rs, tris, trisRoche: m.index.length / 3 };
  }

  retirerVue(id) {
    const v = this.vues.get(id);
    if (!v) return;
    this.vues.delete(id);
    removeObstacles(v.obstacles);
    this.group.remove(v.group);
    for (const o of v.group.children) {
      if (o.name === 'roche-celeste' || o.name === 'rivieres') o.geometry.dispose();
      else if (o.isInstancedMesh) o.dispose();
      else if (o.isGroup) disposeCascade(o);
    }
  }

  // le pied des cascades suit le sol chargé après coup (tuiles des îles) : revu toutes les 3 s
  update(dt) {
    this.tSol -= dt;
    if (this.tSol > 0) return;
    this.tSol = 3;
    let change = false;
    for (const d of this.iles) {
      const v = this.vues.get(d.id);
      if (!v?.sols.length) continue;
      if (v.ruisseaux.some((r, i) => Math.abs(solSous(v.desc.x + r.chute.x, v.desc.z + r.chute.z) - v.sols[i]) > 0.75)) {
        v.cle = null;
        change = true;
      }
    }
    if (change) this.appliquer();
  }

  // île posée sous un rayon (coordonnées absolues) : la plus proche dont on traverse le plan du dessus dans
  // son contour, ou le plan du milieu de la roche (vue d'en dessous) ; { id, d }
  viser(ray, portee = 1500) {
    let best = null;
    const p = new THREE.Vector3();
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    for (const d of this.iles) {
      const v = this.vues.get(d.id);
      if (!v) continue;
      const k = cielContext(v.desc);
      for (const [y, f] of [[d.alt, 1], [d.alt - d.r * 0.3 * d.prof, 0.8]]) {
        const t = (y - ray.origin.y) / ray.direction.y;
        if (t < 0 || t > portee) continue;
        p.copy(ray.direction).multiplyScalar(t).add(ray.origin);
        if (Math.hypot(p.x - d.x, p.z - d.z) > k.rmax * f) continue;
        if (!best || t < best.d) best = { id: d.id, d: t };
        break;
      }
    }
    return best;
  }

  // triangles d'une île (mesure) : { roche, total }
  triangles(id) {
    const v = this.vues.get(id);
    return v ? { roche: v.trisRoche, total: v.tris } : null;
  }
}

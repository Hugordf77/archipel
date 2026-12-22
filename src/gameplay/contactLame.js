// Point de contact réel de la lame (chantier des particules de l'épée) : au départ d'un coup, les triangles des
// modèles à portée (rochers, troncs, bâtiments, lieux, objets posés) sont copiés dans un tampon fixe, quelques
// milliers par image ; pendant la frappe, chaque position de la lame est croisée avec eux, puis avec le sol et l'eau.
// Aucune allocation pendant un coup. Coordonnées absolues en entrée et en sortie ; le tampon est relatif à son centre.
import * as THREE from 'three';
import { ORIGIN } from '../core/globals.js';
import { groundAt, waterDepth, waterLevelAt, obstaclesProches } from '../world/navigation.js';
import { kindModel } from '../models/vegetation.js';
import { MATIERES_COUP, matiereDeCode, matiereDeCouleur, matiereDeKind, matiereDuSol } from '../world/matieres.js';

const PORTEE = 2.5; // m autour du joueur : longueur du bras et de la lame, et pas du coup
const DERIVE = 0.9; // m : le joueur s'est trop éloigné du centre (coup sauté), on recommence
const MAX = 8000; // triangles gardés
const PAR_IMAGE = 24000; // triangles examinés par image pendant l'élan
const CONTACTS = 3; // par coup, sur des objets différents
const ECART = 0.4; // m entre deux contacts du même coup
const CODE = new Map(MATIERES_COUP.map((m, i) => [m, i]));
const HORS = 1e9;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const HAUT = new THREE.Vector3(0, 1, 0);

/**
 * Segment a → b (rel. au tampon) contre le triangle k de T (9 nombres) : place du croisement sur le segment (0 à 1),
 * ou −1. Les deux faces comptent.
 */
export function croise(T, k, ax, ay, az, bx, by, bz) {
  const x0 = T[k], y0 = T[k + 1], z0 = T[k + 2];
  const ux = T[k + 3] - x0, uy = T[k + 4] - y0, uz = T[k + 5] - z0;
  const vx = T[k + 6] - x0, vy = T[k + 7] - y0, vz = T[k + 8] - z0;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx;
  const det = ux * px + uy * py + uz * pz;
  if (Math.abs(det) < 1e-12) return -1;
  const i = 1 / det;
  const tx = ax - x0, ty = ay - y0, tz = az - z0;
  const u = (tx * px + ty * py + tz * pz) * i;
  if (u < 0 || u > 1) return -1;
  const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux;
  const v = (dx * qx + dy * qy + dz * qz) * i;
  if (v < 0 || u + v > 1) return -1;
  const t = (vx * qx + vy * qy + vz * qz) * i;
  return t >= 0 && t <= 1 ? t : -1;
}

const travail = () => ({ pos: null, idx: null, coul: null, mat: null, i: 0, fin: 0, M: new Float64Array(12), c: [0, 0, 0], r: 0, matiere: null, teinte: null });
// contact rendu : point et normale (contre la lame), vitesse de la lame à cet endroit (m/s), matière, couleur (0 à 1)
const contact = () => ({ x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0, matiere: 'pierre', r: 1, g: 1, b: 1, sol: false, objet: -1 });

export class ContactLame {
  constructor(game) {
    this.game = game;
    this.tri = new Float32Array(MAX * 9);
    this.infos = new Float32Array(MAX * 3);
    this.matiere = new Uint8Array(MAX);
    this.objet = new Uint16Array(MAX);
    this.pres = new Uint16Array(MAX);
    this.n = 0;
    this.centre = [HORS, 0, 0];
    this.travaux = Array.from({ length: 64 }, travail);
    this.nT = 0;
    this.iT = 0;
    this.reserve = Array.from({ length: CONTACTS }, contact);
    this.nC = 0;
    this.sol = false;
    this.maillages = new WeakMap(); // objet posé → ses maillages (le parcours de l'arbre, une seule fois)
    this.obstacles = [];
    this._g = new THREE.Group();
  }

  // nouveau coup : les contacts du précédent sont oubliés
  nouveau() {
    this.nC = 0;
    this.sol = false;
    this.centre[0] = HORS;
  }

  // à chaque image d'un coup, avant la frappe : rassemble les triangles autour du joueur
  preparer(P, active) {
    const c = this.centre;
    const d = Math.hypot(P.x - c[0], P.y - c[1], P.z - c[2]);
    if (d > DERIVE && (!active || d > PORTEE)) this.chercher(P);
    this.avancer(active ? Infinity : PAR_IMAGE);
  }

  ajouter(geo, M, matiere = null, teinte = null, debut = 0, fin = Infinity) {
    const pos = geo?.attributes?.position;
    if (!pos?.array || pos.isInterleavedBufferAttribute || this.nT === this.travaux.length) return;
    const t = this.travaux[this.nT++];
    const e = M.elements;
    for (let k = 0; k < 4; k++) for (let i = 0; i < 3; i++) t.M[k * 3 + i] = e[k * 4 + i];
    // centre de recherche dans le repère du modèle (rotation et échelle uniforme)
    const sc = Math.hypot(e[0], e[1], e[2]) || 1;
    const x = -e[12], y = -e[13], z = -e[14];
    for (let k = 0; k < 3; k++) t.c[k] = (e[k * 4] * x + e[k * 4 + 1] * y + e[k * 4 + 2] * z) / (sc * sc);
    t.r = PORTEE / sc;
    t.pos = pos.array;
    t.idx = geo.index?.array ?? null;
    const col = geo.attributes.color;
    t.coul = col && col.itemSize === 3 && col.array instanceof Float32Array ? col.array : null;
    t.mat = geo.attributes.aMat?.array ?? null;
    t.matiere = matiere;
    t.teinte = teinte;
    const n = t.idx ? t.idx.length : pos.count;
    t.i = debut;
    t.fin = Math.min(n, fin) - 2;
  }

  // maillages d'un objet posé, transformation du monde comprise (matrixWorld est en coordonnées de scène)
  ajouterObjet(obj, matiere = null) {
    let l = this.maillages.get(obj);
    if (!l) {
      l = [];
      obj.traverse((o) => {
        if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh) l.push(o);
      });
      this.maillages.set(obj, l);
    }
    const c = this.centre;
    for (const o of l) {
      if (!o.visible) continue;
      _m.copy(o.matrixWorld);
      _m.elements[12] += ORIGIN.x - c[0];
      _m.elements[13] += ORIGIN.y - c[1];
      _m.elements[14] += ORIGIN.z - c[2];
      this.ajouter(o.geometry, _m, matiere);
    }
  }

  chercher(P) {
    const g = this.game;
    const c = this.centre;
    c[0] = P.x;
    c[1] = P.y + 0.8;
    c[2] = P.z;
    this.n = this.nT = this.iT = 0;
    const dans = (b) => b && c[0] > b.min.x - PORTEE && c[0] < b.max.x + PORTEE && c[1] > b.min.y - PORTEE && c[1] < b.max.y + PORTEE && c[2] > b.min.z - PORTEE && c[2] < b.max.z + PORTEE;
    // rochers, troncs, souches : le modèle de l'espèce, à la place de l'obstacle
    for (const o of obstaclesProches(P.x, P.z, PORTEE, this.obstacles)) {
      const m = o.modele;
      if (!m) continue;
      const geo = kindModel(m.kind)?.solid;
      if (!geo) continue;
      _m.compose(_p.set(m.x - c[0], m.y - c[1], m.z - c[2]), _q.setFromAxisAngle(HAUT, m.rot), _s.setScalar(m.sc));
      this.ajouter(geo, _m, matiereDeKind(m.kind), o.teinte ?? null);
    }
    // modèles posés en mode Création (bâtiments de la ville, murs)
    if (g.poses?.vues) {
      for (const v of g.poses.vues.values()) {
        if (!dans(v.box)) continue;
        this.ajouterObjet(v.obj, v.m?.ref?.startsWith('kind:') ? matiereDeKind(v.m.ref.slice(5)) : null);
      }
    }
    // lieux générés des îles, fusionnés par île : la plage de chacun
    if (g.islands?.entries) {
      for (const e of g.islands.entries.values()) {
        if (!e.lieuxMesh || !e.lieux) continue;
        _m.makeTranslation(e.desc.x - c[0], -c[1], e.desc.z - c[2]);
        for (const rec of e.lieux) if (!rec.cache && dans(rec.box)) this.ajouter(e.lieuxMesh.geometry, _m, null, null, rec.solid[0], rec.solid[1]);
      }
    }
    // mobilier du départ et ponton
    for (const l of g.placeDepart?.lieux ?? []) {
      if (l.lieu && Math.hypot(l.x - c[0], l.z - c[2]) < 60) this.ajouterObjet(l.lieu.group.children[0]);
    }
    // objets posés par le joueur
    if (g.decor?.views) for (const v of g.decor.views.values()) if (Math.hypot(v.d.x - c[0], v.d.z - c[2]) < PORTEE + 2) this.ajouterObjet(v.obj);
  }

  // examine au plus max triangles, garde ceux qui passent à portée
  avancer(max) {
    while (max > 0 && this.iT < this.nT) {
      const t = this.travaux[this.iT];
      const { pos, idx, coul, mat, M } = t;
      const x0 = t.c[0] - t.r, x1 = t.c[0] + t.r, y0 = t.c[1] - t.r, y1 = t.c[1] + t.r, z0 = t.c[2] - t.r, z1 = t.c[2] + t.r;
      let i = t.i;
      for (; i < t.fin && max > 0 && this.n < MAX; i += 3, max--) {
        const a = (idx ? idx[i] : i) * 3;
        const b = (idx ? idx[i + 1] : i + 1) * 3;
        const d = (idx ? idx[i + 2] : i + 2) * 3;
        const ax = pos[a], bx = pos[b], dx = pos[d];
        if ((ax < x0 && bx < x0 && dx < x0) || (ax > x1 && bx > x1 && dx > x1)) continue;
        const az = pos[a + 2], bz = pos[b + 2], dz = pos[d + 2];
        if ((az < z0 && bz < z0 && dz < z0) || (az > z1 && bz > z1 && dz > z1)) continue;
        const ay = pos[a + 1], by = pos[b + 1], dy = pos[d + 1];
        if ((ay < y0 && by < y0 && dy < y0) || (ay > y1 && by > y1 && dy > y1)) continue;
        const k = this.n * 9;
        const T = this.tri;
        for (let j = 0; j < 3; j++) {
          T[k + j] = M[j] * ax + M[3 + j] * ay + M[6 + j] * az + M[9 + j];
          T[k + 3 + j] = M[j] * bx + M[3 + j] * by + M[6 + j] * bz + M[9 + j];
          T[k + 6 + j] = M[j] * dx + M[3 + j] * dy + M[6 + j] * dz + M[9 + j];
        }
        let r = coul ? coul[a] : 0.7, v = coul ? coul[a + 1] : 0.66, u = coul ? coul[a + 2] : 0.6;
        if (t.teinte !== null) {
          _c.setHex(t.teinte);
          r *= _c.r;
          v *= _c.g;
          u *= _c.b;
        }
        this.infos[this.n * 3] = r;
        this.infos[this.n * 3 + 1] = v;
        this.infos[this.n * 3 + 2] = u;
        this.matiere[this.n] = CODE.get(t.matiere ?? (mat ? matiereDeCode(mat[a / 3]) : null) ?? matiereDeCouleur(r, v, u));
        this.objet[this.n] = this.iT;
        this.n++;
      }
      t.i = i;
      if (i < t.fin && this.n < MAX) return;
      t.pos = t.idx = t.coul = t.mat = null; // ne retient pas une géométrie déchargée
      this.iT++;
    }
  }

  // place et vitesse d'un contact au point s (0 talon, 1 pointe) de l'échantillon e, f étant le précédent
  poser(o, e, f, s, parS) {
    const B = e.base, P = e.pointe, b = f.base, p = f.pointe;
    o.x = B[0] + (P[0] - B[0]) * s;
    o.y = B[1] + (P[1] - B[1]) * s;
    o.z = B[2] + (P[2] - B[2]) * s;
    o.vx = (o.x - (b[0] + (p[0] - b[0]) * s)) * parS;
    o.vy = (o.y - (b[1] + (p[1] - b[1]) * s)) * parS;
    o.vz = (o.z - (b[2] + (p[2] - b[2]) * s)) * parS;
  }

  /**
   * Contacts nouveaux de l'arc balayé en dt s (avant : segment de l'image précédente). Appelle fait(contact) pour
   * chacun ; le contact est réutilisé au coup suivant.
   */
  chercherContacts(arc, avant, dt, fait, chocSol = false) {
    if (!arc.length) return;
    const parS = arc.length / Math.max(dt, 1e-4);
    if (this.nC < CONTACTS && this.n) this.surTriangles(arc, avant, parS, fait);
    if (!this.sol) this.surSol(arc, avant, parS, fait, chocSol);
  }

  surTriangles(arc, avant, parS, fait) {
    const c = this.centre;
    const T = this.tri;
    // triangles dans la boîte de tout l'arc de l'image
    let x0 = HORS, y0 = HORS, z0 = HORS, x1 = -HORS, y1 = -HORS, z1 = -HORS;
    for (const s of arc) {
      for (let k = 0; k < 2; k++) {
        const q = k ? s.pointe : s.base;
        x0 = Math.min(x0, q[0] - c[0]); x1 = Math.max(x1, q[0] - c[0]);
        y0 = Math.min(y0, q[1] - c[1]); y1 = Math.max(y1, q[1] - c[1]);
        z0 = Math.min(z0, q[2] - c[2]); z1 = Math.max(z1, q[2] - c[2]);
      }
    }
    let n = 0;
    for (let i = 0, k = 0; i < this.n; i++, k += 9) {
      if ((T[k] < x0 && T[k + 3] < x0 && T[k + 6] < x0) || (T[k] > x1 && T[k + 3] > x1 && T[k + 6] > x1)) continue;
      if ((T[k + 1] < y0 && T[k + 4] < y0 && T[k + 7] < y0) || (T[k + 1] > y1 && T[k + 4] > y1 && T[k + 7] > y1)) continue;
      if ((T[k + 2] < z0 && T[k + 5] < z0 && T[k + 8] < z0) || (T[k + 2] > z1 && T[k + 5] > z1 && T[k + 8] > z1)) continue;
      this.pres[n++] = i;
    }
    if (!n) return;
    let f = avant;
    for (const e of arc) {
      const B = e.base, P = e.pointe;
      let s = 2;
      let quoi = -1;
      for (let j = 0; j < n; j++) {
        const i = this.pres[j];
        if (this.dejaTouche(this.objet[i])) continue;
        const t = croise(T, i * 9, B[0] - c[0], B[1] - c[1], B[2] - c[2], P[0] - c[0], P[1] - c[1], P[2] - c[2]);
        if (t >= 0 && t < s) {
          s = t;
          quoi = i;
        }
      }
      if (quoi >= 0) {
        const o = this.reserve[this.nC];
        this.poser(o, e, f, s, parS);
        if (this.assezLoin(o)) {
          const k = quoi * 9;
          const ux = T[k + 3] - T[k], uy = T[k + 4] - T[k + 1], uz = T[k + 5] - T[k + 2];
          const vx = T[k + 6] - T[k], vy = T[k + 7] - T[k + 1], vz = T[k + 8] - T[k + 2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const l = Math.hypot(nx, ny, nz) || 1;
          // la surface regarde vers le talon de la lame : le joueur est dehors
          const sens = (nx * (B[0] - P[0]) + ny * (B[1] - P[1]) + nz * (B[2] - P[2]) < 0 ? -1 : 1) / l;
          o.nx = nx * sens;
          o.ny = ny * sens;
          o.nz = nz * sens;
          o.matiere = MATIERES_COUP[this.matiere[quoi]];
          o.r = this.infos[quoi * 3];
          o.g = this.infos[quoi * 3 + 1];
          o.b = this.infos[quoi * 3 + 2];
          o.sol = false;
          o.objet = this.objet[quoi];
          this.nC++;
          fait(o);
          if (this.nC === CONTACTS) return;
        }
      }
      f = e;
    }
  }

  dejaTouche(objet) {
    for (let i = 0; i < this.nC; i++) if (this.reserve[i].objet === objet) return true;
    return false;
  }

  assezLoin(o) {
    for (let i = 0; i < this.nC; i++) {
      const q = this.reserve[i];
      if (Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) < ECART) return false;
    }
    return true;
  }

  // la pointe passe sous le sol ou sous l'eau (choc : coup sauté, la lame vient de frapper le sol)
  surSol(arc, avant, parS, fait, choc) {
    const e = arc[arc.length - 1];
    const P = e.pointe;
    const bas = this.game.player?.pos?.y ?? P[1];
    if (!choc && P[1] > bas + 0.6) return;
    const g = groundAt(P[0], P[2], bas + 0.3);
    const prof = g.deck ? 0 : waterDepth(P[0], P[2]);
    const haut = prof > 0.03 ? waterLevelAt(P[0], P[2]) : g.y;
    if (!choc && P[1] > haut + 0.02) return;
    this.sol = true;
    const o = (this._sol ||= contact());
    const B = e.base;
    // là où la lame entre : entre le talon et la pointe
    const s = choc || B[1] <= haut || B[1] - P[1] < 1e-4 ? 1 : Math.min(1, (B[1] - haut) / (B[1] - P[1]));
    this.poser(o, e, arc.length > 1 ? arc[arc.length - 2] : avant, s, parS);
    o.y = haut;
    const D = 0.35;
    const gx = (groundAt(P[0] + D, P[2], bas + 0.3).y - groundAt(P[0] - D, P[2], bas + 0.3).y) / (2 * D);
    const gz = (groundAt(P[0], P[2] + D, bas + 0.3).y - groundAt(P[0], P[2] - D, bas + 0.3).y) / (2 * D);
    const l = prof > 0.03 ? 0 : 1 / Math.hypot(gx, 1, gz);
    o.nx = -gx * l;
    o.ny = l || 1;
    o.nz = -gz * l;
    o.matiere = matiereDuSol(g.surface, { chemin: g.deck ? null : this.game.chemins?.styleEn?.(P[0], P[2]), eau: prof, pente: Math.hypot(gx, gz) });
    o.r = o.g = o.b = -1; // couleur : celle du sol de l'endroit (effetsCoup.js)
    o.sol = true;
    fait(o);
  }
}

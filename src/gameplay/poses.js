// Modifications du monde faites en mode Création (src/gameplay/creation/Creation.js), hors de la
// sauvegarde du joueur : ce sont des données du monde, dans src/world/poses.json (versionné) :
//   { version, poses: [{ id, modele, params, x, y, z, rot }],
//     retraits: [{ ile, id, kind, x, z }],      arbres, rochers… générés retirés (id stable du plan)
//     lieux: [{ ile, cle, t, x, z }] }          lieux générés retirés (maisons, puits… ; IslandManager.cleLieu)
// Coordonnées absolues en mètres, rot en radians (rotation.y du modèle, façade +Z).
//
// Poses : modèles du catalogue (registre) construits par le build() de leur fiche, avec leurs obstacles
// (physique.js d'un élément de lieu, encombrement d'une espèce, sinon un cercle tiré de la taille).
// Retraits : masqués comme une récolte (IslandManager.hiddenItems / setItemVisibleById), obstacle compris.
// Lieux : effacés du maillage fusionné de l'île, obstacles et planchers compris (setLieuVisible), puis
// écartés de l'assemblage aux chargements suivants (lieuxRetires). Pas le mobilier du départ ni le port (world/PlaceDepart.js).
// En dev, chaque changement est écrit par le serveur (POST /__poses, vite.config.js).
//
// Outil « Pose » du mode Création : un fantôme du modèle choisi suit le sol visé ; clic : poser ;
// R / Maj+R : tourner de 15°. Le même fantôme sert à déplacer ou dupliquer une sélection (Creation.js).
// Pièces du kit de murs (fiches « grille », STR-030 à STR-037) : aimantées aux nœuds de la grille de 1 m et
// tournées par quarts de tour (aimant), une géométrie partagée par réglage (matériau, dimensions,
// couleurs), version allégée au-delà de LOIN_MUR m ; leurs réglages se changent après coup (reglerPose).
// Faces d'un modèle posé (paramètre faces, gameplay/faces.js) : couleur ou habillage en relief d'un matériau
// du kit, face par face ; au-delà de LOIN_MUR m, la version allégée garde les couleurs sans le relief.
import * as THREE from 'three';
import { arbrePoseRetire } from '../world/arbres.js';
import { U, ORIGIN, LAYER_SHADOW } from '../core/globals.js';
import { groundAt, addObstacles, removeObstacles, addPlanchers, removePlanchers, addMurs, removeMurs, pickGround } from '../world/navigation.js';
import { xz, obstaclesBattant } from '../models/kit/salle.js';
import { uid } from '../core/state.js';
import { ENCOMBREMENT } from '../models/physique.gen.js';
import POSES_FICHIER from '../world/poses.json';
import { appliquerFaces, reporterFaces } from './faces.js';

const PAS = Math.PI / 12;
const MODELE_DEFAUT = 'BAT-025';

// obstacles en coordonnées absolues d'une pose : locaux [[x, z, r]] tournés de rot autour de Y
// (même convention que rotation.y de Three et que IslandManager.collectParts). Quatrième valeur ou haut :
// hauteur au-dessus du pied où l'obstacle s'arrête, cinquième : où il commence (navigation.js) ; mur : repère du bâtiment grimpable
export function obstaclesDePose(locaux, pose, { haut, mur } = {}) {
  const cs = Math.cos(pose.rot || 0);
  const sn = Math.sin(pose.rot || 0);
  return locaux.map(([ox, oz, r, h = haut, bas]) => {
    const o = { x: pose.x + ox * cs + oz * sn, z: pose.z - ox * sn + oz * cs, r };
    if (h !== undefined) o.haut = (pose.y || 0) + h;
    if (bas !== undefined) o.bas = (pose.y || 0) + bas;
    if (mur) o.mur = mur;
    return o;
  });
}

// Escalade d'un bâtiment posé (physique.js : escalade.murs, escalade.toits) en coordonnées absolues ; mur :
// repère partagé entre ses pans et ses obstacles
export function escaladeDePose(E, pose, mur = {}) {
  const cs = Math.cos(pose.rot || 0);
  const sn = Math.sin(pose.rot || 0);
  const y = pose.y || 0;
  const X = (x, z) => x * cs + z * sn;
  const Z = (x, z) => -x * sn + z * cs;
  return {
    mur,
    murs: E.murs.map((p) => ({
      kind: 'mur', mur, ax: pose.x + X(...p.a), az: pose.z + Z(...p.a), bx: pose.x + X(...p.b), bz: pose.z + Z(...p.b), nx: X(...p.n), nz: Z(...p.n),
      bas: y + p.bas, ya: y + p.ya, yb: y + p.yb, debord: p.debord, pente: p.pente, portee: p.portee, sous: p.sous,
    })),
    toits: E.toits.map((d) => ({
      x0: pose.x + X(d.x0, d.z0), z0: pose.z + Z(d.x0, d.z0), x1: pose.x + X(d.x1, d.z1), z1: pose.z + Z(d.x1, d.z1), w: d.w, y0: y + d.y0, y1: y + d.y1, toit: true,
      ...(d.courbe ? { courbe: { ...d.courbe, c: [pose.x + X(...d.courbe.c), pose.z + Z(...d.courbe.c)] } } : {}),
    })),
  };
}

// obstacles locaux d'un modèle : physique.js des lieux, sinon un cercle (≈ 40 % de la plus petite
// emprise) pour ce qui dépasse 0,8 m ; rien pour les petits objets
export function obstaclesLocaux(m, params, partModel) {
  if (m.ref?.startsWith('part:') && partModel) {
    const md = partModel({ t: m.ref.slice(5), x: 0, y: 0, z: 0, rot: 0, ...(m.defaults || {}), ...params });
    return md?.obstacles || [];
  }
  // végétation et ressources : encombrement du physique.js de l'espèce (le tronc, pas la couronne)
  if (m.ref?.startsWith('kind:')) {
    const r = ENCOMBREMENT[m.ref.slice(5)];
    return r > 0 ? [[0, 0, r]] : [];
  }
  const [w, , d] = m.size || [0, 0, 0];
  const e = Math.min(w, d);
  return e > 0.8 ? [[0, 0, e * 0.4]] : [];
}

// rayon d'emprise au sol (anneau du fantôme)
export function rayonEmprise(m) {
  const [w, , d] = m.size || [0, 0, 0];
  return Math.max(1, Math.hypot(w, d) / 2);
}

// Fichier des modifications du monde : listes recopiées, champs manquants remis à vide
export function lireFichier(data) {
  return {
    poses: [...(data?.poses || [])],
    retraits: [...(data?.retraits || [])],
    lieux: [...(data?.lieux || [])],
  };
}

// Paramètres d'une pose tirés d'un lieu généré (sa variante, ses couleurs) : tout sauf la place
export function paramsDeLieu(p) {
  const out = {};
  for (const [k, v] of Object.entries(p || {})) {
    if (['t', 'x', 'y', 'z', 'rot', 'wx', 'wy', 'wz'].includes(k)) continue;
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

const tour = (r) => +((((r || 0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toFixed(4);

// pièces du kit de murs : aimantées à la grille de 1 m, tournées par quarts de tour
export const estMur = (m) => !!m?.tags?.includes('grille');
const QUART = Math.PI / 2;
export const quart = (r) => tour(Math.round((r || 0) / QUART) * QUART);
export const LOIN_MUR = 120;
// bâtiments à variante allégée : version allégée au-delà de LOIN_BAT m (30/11/2026)
export const LOIN_BAT = 45;
// bâtiment habillé de blocs en relief (faces v ≥ 0, plus de 100 000 triangles ; 06/12/2026) : plus loin, à 32 m
// l'appareil de pierre se voyait disparaître
export const LOIN_RELIEF = 60;
const cleReglage = (id, q) => `${id}|${JSON.stringify(Object.keys(q).sort().map((k) => [k, q[k]]))}`;

export class Poses {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'poses';
    game.scene.add(this.group);
    this.poses = [];
    this.retraits = [];
    this.lieux = [];
    this.vues = new Map();
    this.reg = null;
    this.actif = false;
    this.modele = MODELE_DEFAUT;
    this.params = {};
    this.rot = 0;
    this.fantome = null;
    this.t = 0;
    // pièces de mur : aimant à la grille, géométries partagées par réglage, bascule fin / allégé
    this.aimant = true;
    this.cacheMurs = new Map();
    this.tLoin = 0;
    this._lieuxParIle = null;
    const ring = new THREE.RingGeometry(0.94, 1.0, 48);
    ring.rotateX(-Math.PI / 2);
    this.anneau = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0x9fdcc8, transparent: true, opacity: 0.9, depthWrite: false }));
    this.anneau.visible = false;
    game.overlayScene.add(this.anneau);
  }

  // registre chargé à la demande (toutes les fiches : hors du chargement initial du jeu)
  async registre() {
    if (!this.reg) {
      const [r, l] = await Promise.all([import('../models/registry.js'), import('../models/lieux.js')]);
      // modèle du catalogue d'un lieu (part:<type>) ou d'une espèce (kind:<espèce>)
      const parRef = new Map();
      for (const m of r.MODELS) if (m.ref && m.status !== 'retire' && m.build && !parRef.has(m.ref)) parRef.set(m.ref, m);
      this.reg = { ...r, partModel: l.partModel, parRef };
    }
    return this.reg;
  }

  // poses du fichier : en dev, relu au serveur (le fichier n'est pas surveillé par Vite)
  async charger() {
    let data = POSES_FICHIER;
    if (import.meta.env.DEV) {
      try {
        const r = await fetch('/__poses');
        if (r.ok) data = await r.json();
      } catch { /* fichier importé */ }
    }
    Object.assign(this, lireFichier(data));
    this._lieuxParIle = null;
    // îles déjà chargées : retraits appliqués tout de suite (les suivantes passent par hiddenItems et
    // lieuxRetires)
    const isl = this.game.islands;
    for (const r of this.retraits) {
      const e = isl?.entries.get(r.ile);
      if (e) isl.setItemVisibleById(e, r.id, false);
    }
    for (const l of this.lieux) {
      const e = isl?.entries.get(l.ile);
      if (e?.lieux) isl.setLieuVisible(e, isl.lieuParCle(e, l.cle), false);
    }
    if (!this.poses.length) return;
    await this.registre();
    // arbres et buissons posés à la main : gardés dans le fichier, pas montrés tant qu'ils sont retirés (world/arbres.js)
    for (const p of this.poses) if (!arbrePoseRetire(p)) this.ajouterVue(p);
  }

  // identifiants retirés d'une île (rappel IslandManager.hiddenItems)
  retiresDe(ile) {
    return this.retraits.filter((r) => r.ile === ile).map((r) => r.id);
  }

  // clés des lieux retirés d'une île (rappel IslandManager.lieuxRetires)
  lieuxRetiresDe(ile) {
    if (!this._lieuxParIle) {
      this._lieuxParIle = new Map();
      for (const l of this.lieux) {
        let s = this._lieuxParIle.get(l.ile);
        if (!s) this._lieuxParIle.set(l.ile, (s = new Set()));
        s.add(l.cle);
      }
    }
    return this._lieuxParIle.get(ile) || null;
  }

  async enregistrer() {
    if (!import.meta.env.DEV) return;
    try {
      const r = await fetch('/__poses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, poses: this.poses, retraits: this.retraits, lieux: this.lieux }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      this.game.ui?.toast('Modifications du monde non enregistrées (serveur injoignable).', { icon: 'leaf' });
      console.warn('[poses]', e);
    }
  }

  construire(id, params, { leger = false } = {}) {
    const m = this.reg.BY_ID.get(id);
    if (!m?.build) return null;
    const q = { ...this.reg.defaultParams(m), ...params };
    if (estMur(m)) {
      // une seule géométrie par réglage, partagée par toutes les poses (clones)
      const k = cleReglage(id, q);
      let b = this.cacheMurs.get(k);
      if (!b) this.cacheMurs.set(k, (b = m.build(q)));
      return { m, q, obj: b.object3d.clone(), anim: null };
    }
    const b = m.build(q);
    if (q.faces?.length) appliquerFaces(b.object3d, q.faces, { leger });
    return { m, q, obj: b.object3d, anim: b.anim, portes: b.portes, salle: b.salle, decks: b.decks, escalade: b.escalade };
  }

  // --- bâtiments visitables (kit/interieur.js, kit/salle.js) : planchers, portes, salle ----------------
  // repère d'une pose : local (x, z) → absolu, et l'inverse
  static repere(p) {
    const cs = Math.cos(p.rot || 0);
    const sn = Math.sin(p.rot || 0);
    return {
      abs: (x, z) => [p.x + x * cs + z * sn, p.z - x * sn + z * cs],
      loc: (x, z) => [(x - p.x) * cs - (z - p.z) * sn, (x - p.x) * sn + (z - p.z) * cs],
    };
  }

  ajouterSalle(p, c, mur) {
    if (!c.portes?.length || !c.salle) return null;
    const R = Poses.repere(p);
    const S = c.salle;
    const planchers = (c.decks || []).map((d) => {
      const [x0, z0] = R.abs(d.x0, d.z0);
      const [x1, z1] = R.abs(d.x1, d.z1);
      return { x0, z0, x1, z1, w: d.w, y0: p.y + d.y0, y1: p.y + d.y1, sag: d.sag || 0 };
    });
    addPlanchers(planchers);
    // portes d'un bâtiment grimpable : sans effet sur qui marche sur le toit
    const opt = mur ? { haut: c.escalade.hautPorte, mur } : undefined;
    const portes = c.portes.map((d, i) => {
      const P = d.obj.userData.porte;
      const ferme = obstaclesDePose(P.ferme || [], p, opt);
      addObstacles(ferme);
      const [cx, cz] = R.abs(...xz(S.porte.cote, S.porte.u, S.porte.plan));
      // côté d'approche (clic) : devant la porte, du côté où se tient le joueur
      const [nx, nz] = xz(S.porte.cote, 0, S.porte.cote === 'S' || S.porte.cote === 'E' ? 1 : -1);
      const dehors = R.abs(...xz(S.porte.cote, S.porte.u, S.porte.plan + (nx + nz) * 0.9));
      const dedans = R.abs(...xz(S.porte.cote, S.porte.u, S.porte.plan - (nx + nz) * 0.9));
      const joueur = () => this.game.player?.pos;
      const cote = () => {
        const j = joueur();
        if (!j) return dehors;
        return Math.hypot(j.x - dehors[0], j.z - dehors[1]) <= Math.hypot(j.x - dedans[0], j.z - dedans[1]) ? dehors : dedans;
      };
      const etat = { id: `porte:${p.id}:${i}`, obj: d.obj, angle: d.angle, k: 0, ouvrir: false, ferme, battant: [], p, S, R, opt };
      this.game.interactions?.add({
        id: etat.id, pos: new THREE.Vector3(cx, p.y + S.y0 + 1.2, cz), radius: 2.2, promptHeight: 0.4,
        approach: { get x() { return cote()[0]; }, get z() { return cote()[1]; } },
        label: () => (etat.ouvrir ? 'Fermer la porte' : 'Ouvrir la porte'),
        action: () => this.basculerPorte(etat),
      });
      return etat;
    });
    return { planchers, portes, S, R, y: p.y };
  }

  retirerSalle(s) {
    if (!s) return;
    removePlanchers(s.planchers);
    for (const e of s.portes) {
      removeObstacles(e.ferme);
      removeObstacles(e.battant);
      this.game.interactions?.remove(e.id);
    }
  }

  // ouvre ou ferme une porte ; refuse de la refermer sur le joueur (dans l'arc du vantail ou le passage)
  basculerPorte(e) {
    if (e.ouvrir) {
      const j = this.game.player?.pos;
      if (j) {
        const [lx, lz] = e.R.loc(j.x, j.z);
        const g = e.obj.userData.porte.pivot;
        if (Math.hypot(lx - g[0], lz - g[2]) < e.S.porte.w + 0.4) {
          const [px, pz] = xz(e.S.porte.cote, e.S.porte.u, e.S.porte.plan);
          const [nx, nz] = xz(e.S.porte.cote, 0, e.S.porte.cote === 'S' || e.S.porte.cote === 'E' ? -1 : 1);
          if ((lx - px) * nx + (lz - pz) * nz > -0.4) {
            this.game.ui?.toast('Écarte-toi pour refermer la porte.', { icon: 'leaf', duration: 1800 });
            return;
          }
        }
      }
      removeObstacles(e.battant);
      e.battant = [];
      addObstacles(e.ferme);
    } else removeObstacles(e.ferme);
    e.ouvrir = !e.ouvrir;
    this.game.audio?.woodKnock?.(e.ouvrir ? 2 : 4);
  }

  // salle où se tient le point (x, y, z) (pieds du joueur), pour la caméra : boîte locale et repère
  salleA(x, y, z) {
    for (const v of this.vues.values()) {
      const s = v.salle;
      if (!s || Math.abs(v.x - x) > 12 || Math.abs(v.z - z) > 12) continue;
      const [lx, lz] = s.R.loc(x, z);
      const S = s.S;
      const m = 0.25; // jusque dans l'embrasure de la porte
      if (lx < S.x0 - m || lx > S.x1 + m || lz < S.z0 - m || lz > S.z1 + m) continue;
      if (y < s.y + S.y0 - 0.4 || y > s.y + S.y1) continue;
      return s;
    }
    return null;
  }

  // éléments générés de l'île (buissons, fleurs, touffes…) restés dans une salle à moins de 60 m du joueur :
  // masqués comme une récolte, sans rien écrire (ils reviennent si la maison est retirée et l'île rechargée)
  viderSalles() {
    const isl = this.game.islands;
    const j = this.game.player?.pos;
    if (!isl?.itemsNear || !j) return;
    for (const v of this.vues.values()) {
      const s = v.salle;
      if (!s || Math.hypot(v.x - j.x, v.z - j.z) > 60) continue;
      const S = s.S;
      const r = Math.hypot(Math.max(-S.x0, S.x1), Math.max(-S.z0, S.z1)) + 0.5;
      for (const it of isl.itemsNear(v.x, v.z, r)) {
        const [lx, lz] = s.R.loc(it.x, it.z);
        if (lx > S.x0 - 0.3 && lx < S.x1 + 0.3 && lz > S.z0 - 0.3 && lz < S.z1 + 0.3) isl.setItemVisibleById(it.e, it.id, false);
      }
    }
  }

  // vantaux : ouverture et fermeture en 0,6 s (départ et arrivée en douceur) ; le vantail ouvert devient
  // un obstacle le long de sa position finale
  animerPortes(dt) {
    for (const v of this.vues.values()) {
      for (const e of v.salle?.portes || []) {
        const k = Math.min(1, Math.max(0, e.k + (e.ouvrir ? dt : -dt) / 0.6));
        if (k === e.k) continue;
        e.k = k;
        e.obj.rotation.y = e.angle * (k * k * (3 - 2 * k));
        if (k === 1 && !e.battant.length) {
          e.battant = obstaclesDePose(obstaclesBattant(e.S, e.angle), e.p, e.opt);
          addObstacles(e.battant);
        }
      }
    }
  }

  ajouterVue(p) {
    const c = this.construire(p.modele, p.params);
    if (!c) {
      console.warn(`[poses] modèle inconnu : ${p.modele}`);
      return;
    }
    c.obj.position.set(p.x, p.y, p.z);
    c.obj.rotation.y = p.rot || 0;
    // boîte en coordonnées absolues : calculée avant l'ajout au groupe (décalé de l'origine flottante)
    c.obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(c.obj);
    this.group.add(c.obj);
    const esc = c.escalade ? escaladeDePose(c.escalade, p) : null;
    if (esc) {
      addMurs(esc.murs);
      addPlanchers(esc.toits);
    }
    const obstacles = obstaclesDePose([...obstaclesLocaux(c.m, c.q, this.reg.partModel), ...(c.escalade?.obstacles || [])], p, { mur: esc?.mur });
    addObstacles(obstacles);
    // pièce de mur : version allégée posée au même endroit, montrée au loin (update) ; bâtiment qui a une
    // variante allégée (v : 1, DA : au-delà de 4 000 triangles) et pas de faces personnalisées (leurs
    // repères ne valent que pour la version fine) : cette variante, au-delà de LOIN_BAT m
    let leger = null;
    const faces = !!c.q.faces?.length;
    const relief = faces && c.q.faces.some((f) => f.v >= 0);
    const allegee = !estMur(c.m) && c.q.v !== 1 && c.m.variants?.some((x) => x.params?.v === 1 && /allég/i.test(x.label || ''));
    if (allegee) {
      // faces personnalisées (06/12/2026) : leurs couleurs reportées sur la variante allégée (faces.js, reporterFaces)
      leger = this.construire(p.modele, { ...p.params, v: 1, faces: undefined })?.obj || null;
      if (leger && faces) reporterFaces(c.obj, leger);
    } else if ((estMur(c.m) && !c.q.lod) || relief) {
      leger = (relief ? this.construire(p.modele, p.params, { leger: true }) : this.construire(p.modele, { ...p.params, lod: 1 }))?.obj || null;
    }
    if (leger) {
      leger.position.copy(c.obj.position);
      leger.rotation.y = c.obj.rotation.y;
      this.group.add(leger);
      // ombre portée : toujours par la version allégée (la carte d'ombre a 24 cm de tolérance : les détails n'y
      // changent rien) ; la version fine n'en projette plus, la version allégée garde son calque d'affichage au loin
      leger.traverse((o) => o.isMesh && o.layers.enable(LAYER_SHADOW));
      c.obj.traverse((o) => o.isMesh && o.layers.disable(LAYER_SHADOW));
    }
    if (leger) Poses.niveau({ obj: c.obj, leger }, false);
    const salle = this.ajouterSalle(p, c, esc?.mur);
    this.vues.set(p.id, { obj: c.obj, anim: c.anim, obstacles, r: rayonEmprise(c.m), box, m: c.m, leger, loin: allegee ? (relief ? LOIN_RELIEF : LOIN_BAT) : LOIN_MUR, x: p.x, z: p.z, salle, esc });
  }

  // version montrée : fine, ou allégée au loin ; de près, la version allégée reste dans la scène pour sa seule
  // ombre (calque d'ombre, pas le calque d'affichage)
  static niveau(v, loin) {
    v.estLoin = loin;
    v.obj.visible = !loin;
    v.leger.visible = true;
    v.leger.traverse((o) => {
      if (!o.isMesh) return;
      if (loin) o.layers.enable(0);
      else o.layers.disable(0);
    });
  }

  retirerVue(id) {
    const v = this.vues.get(id);
    if (!v) return;
    this.group.remove(v.obj);
    if (v.leger) this.group.remove(v.leger);
    removeObstacles(v.obstacles);
    if (v.esc) {
      removeMurs(v.esc.murs);
      removePlanchers(v.esc.toits);
    }
    this.retirerSalle(v.salle);
    this.vues.delete(id);
  }

  // --- modifications (chacune rend de quoi l'annuler ; l'historique vit dans Creation.js) ---
  async nouvellePose(modele, params, x, y, z, rot) {
    await this.registre();
    const p = { id: uid('pose'), modele, params: { ...params }, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), rot: tour(rot) };
    this.ajouterPose(p);
    return p;
  }

  ajouterPose(p, index = this.poses.length) {
    this.poses.splice(Math.min(index, this.poses.length), 0, p);
    this.ajouterVue(p);
    this.enregistrer();
  }

  // rend { pose, index } pour la remettre
  supprimerPose(id) {
    const i = this.poses.findIndex((p) => p.id === id);
    if (i < 0) return null;
    const [pose] = this.poses.splice(i, 1);
    this.retirerVue(id);
    this.enregistrer();
    return { pose, index: i };
  }

  // déplace (et tourne) une pose ; rend l'ancienne place
  deplacerPose(id, x, y, z, rot) {
    const p = this.poses.find((q) => q.id === id);
    if (!p) return null;
    const avant = { x: p.x, y: p.y, z: p.z, rot: p.rot };
    this.retirerVue(id);
    Object.assign(p, { x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), rot: tour(rot) });
    this.ajouterVue(p);
    this.enregistrer();
    return avant;
  }

  // change les réglages d'une pose (matériau, dimensions, couleurs d'une pièce de mur…) ; rend les anciens
  reglerPose(id, params) {
    const p = this.poses.find((q) => q.id === id);
    if (!p) return null;
    const avant = { ...(p.params || {}) };
    this.retirerVue(id);
    p.params = { ...params };
    this.ajouterVue(p);
    this.enregistrer();
    return avant;
  }

  // élément généré (c : IslandManager.itemsNear) retiré ; rend l'entrée du fichier
  retirerElement(c) {
    if (!this.game.islands.setItemVisible(c.e, c.ref, false)) return null;
    const r = { ile: c.e.desc.id, id: c.id, kind: c.kind, x: +c.x.toFixed(2), z: +c.z.toFixed(2) };
    this.retraits.push(r);
    this.enregistrer();
    return r;
  }

  remettreElement(r) {
    this.retraits = this.retraits.filter((q) => !(q.ile === r.ile && q.id === r.id));
    const isl = this.game.islands;
    const e = isl?.entries.get(r.ile);
    if (e) isl.setItemVisibleById(e, r.id, true);
    this.enregistrer();
  }

  // lieu généré (rec : IslandManager, e.lieux) retiré ; rend l'entrée du fichier
  retirerLieu(e, rec) {
    if (!this.game.islands.setLieuVisible(e, rec, false)) return null;
    const l = { ile: e.desc.id, cle: rec.cle, t: rec.p.t, x: +(e.desc.x + rec.p.x).toFixed(2), z: +(e.desc.z + rec.p.z).toFixed(2) };
    this.lieux.push(l);
    this._lieuxParIle = null;
    this.enregistrer();
    return l;
  }

  remettreLieu(l) {
    this.lieux = this.lieux.filter((q) => !(q.ile === l.ile && q.cle === l.cle));
    this._lieuxParIle = null;
    const isl = this.game.islands;
    const e = isl?.entries.get(l.ile);
    if (e?.lieux) isl.setLieuVisible(e, isl.lieuParCle(e, l.cle), true);
    this.enregistrer();
  }

  // --- fantôme (outil Pose ; déplacer ou dupliquer une sélection) ---
  async activer(modele = this.modele, params = {}, rot = this.rot) {
    await this.registre();
    this.actif = true;
    this.rot = rot;
    this.choisir(modele, params);
  }

  desactiver() {
    this.actif = false;
    if (this.fantome) this.game.scene.remove(this.fantome.obj);
    this.fantome = null;
    this.anneau.visible = false;
  }

  choisir(id, params = {}) {
    if (this.fantome) this.game.scene.remove(this.fantome.obj);
    this.fantome = null;
    const c = this.construire(id, params);
    if (!c) return;
    this.modele = id;
    this.params = { ...params };
    if (this.aimant && estMur(c.m)) this.rot = quart(this.rot);
    this.fantome = { ...c, r: rayonEmprise(c.m), x: 0, y: 0, z: 0, ok: false };
    c.obj.visible = false;
    this.game.scene.add(c.obj);
    this.anneau.scale.setScalar(this.fantome.r);
  }

  // pièce de mur aimantée : un quart de tour ; sinon 15°
  get aimante() {
    return this.aimant && estMur(this.fantome?.m);
  }

  tourner(sens = 1) {
    const t = Math.PI * 2;
    if (this.aimante) {
      this.rot = quart(this.rot + sens * QUART);
      return;
    }
    this.rot = (((this.rot + sens * PAS) % t) + t) % t;
  }

  update(dt) {
    this.t += dt;
    for (const v of this.vues.values()) v.anim?.(dt, this.t);
    this.animerPortes(dt);
    // pièces de mur : version allégée au-delà de LOIN_MUR m du point de vue
    this.tLoin -= dt;
    if (this.tLoin <= 0) {
      this.tLoin = 0.4;
      if ((this._vider = (this._vider || 0) + 1) % 3 === 0) this.viderSalles();
      const c = this.game.player?.pos;
      if (c) {
        for (const v of this.vues.values()) {
          if (!v.leger || v.masque) continue;
          const loin = Math.hypot(v.x - c.x, v.z - c.z) > (v.loin || LOIN_MUR);
          if (loin !== v.estLoin) Poses.niveau(v, loin);
        }
      }
    }
    const f = this.fantome;
    if (!this.actif || !f) return;
    const ptr = this.game.input.pointer;
    const ndc = new THREE.Vector2((ptr.x / window.innerWidth) * 2 - 1, -(ptr.y / window.innerHeight) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, this.game.camera);
    const hit = pickGround(rc);
    f.ok = !!hit;
    if (hit) {
      // pièce de mur : pivot sur le nœud de grille le plus proche
      f.x = this.aimante ? Math.round(hit.x) : hit.x;
      f.z = this.aimante ? Math.round(hit.z) : hit.z;
      f.y = groundAt(f.x, f.z).y;
    }
    f.obj.visible = f.ok;
    f.obj.position.set(f.x, f.y, f.z);
    f.obj.rotation.y = this.rot;
    f.anim?.(dt, this.t);
    // anneau dans la scène d'incrustation (repère local, courbure du monde appliquée à la main)
    const o = U.uCurveOrigin.value;
    const cd = U.uCurveDir.value;
    const along = Math.max((f.x - ORIGIN.x - o.x) * cd.x + (f.z - ORIGIN.z - o.z) * cd.y, 0);
    this.anneau.visible = f.ok;
    this.anneau.position.set(f.x - ORIGIN.x, f.y + 0.06 - U.uCurvature.value * along * along, f.z - ORIGIN.z);
  }
}

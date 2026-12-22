// Mode Création (édition du monde, dev seulement), séparé du mode Aventure (le jeu normal).
//
// Bascule : touche K (libre au clavier, dans l'inventaire, l'écran-titre et la manette), ou Réglages ›
// Déplacements › Mode de jeu (seul accès à la manette). Un bandeau en haut de l'écran dit le mode.
// En entrant : la partie est sauvegardée une dernière fois puis verrouillée (game.skipSave), la place du
// joueur notée, les découvertes coupées ; en sortant : le joueur est reposé au sol à sa place d'aventure,
// la sauvegarde rouverte. Rien du mode Création n'entre dans la sauvegarde du joueur : les modifications
// du monde vont dans src/world/poses.json (poses, retraits) et src/world/chemins.json (chemins).
//
// Vol libre : ZQSD / stick, Espace / R2 monter, C / L2 descendre, Maj / L3 turbo (× 4), Alt lent (× 0,25),
// Page haut / bas ou L1 / R1 : vitesse de base ; sans gravité, sans dégâts, sans endurance ; collisions
// (sol et obstacles) désactivables dans le panneau.
// Outils : 1 Sélection (survol en surbrillance, clic : sélection ; Suppr : supprimer ; G : déplacer ;
// H : dupliquer ; R : tourner une pose ; une pièce de mur sélectionnée se règle dans le panneau), 2 Pose
// (catalogue ; pièces de mur STR-030 à STR-037 : aimant à la grille de 1 m, quarts de tour, réglages de
// matériau, dimensions et couleurs, L : outil « Ligne de mur », deux clics enchaînables) ; F : mode Faces
// sur la pose sélectionnée (gameplay/faces.js : survol, clic, couleur ou habillage en relief de chaque face ;
// un lieu généré devient d'abord une pose au même endroit), 3 Chemins (quadrillage, world/chemins/ :
// pinceau, ligne, gomme ; E bascule gomme / pinceau), 4 PNJ (périmètre des bourgs : clic pose le centre,
// curseur du rayon ; src/world/bourgs.json), 5 Ciel (îles flottantes et cascades : OutilCiel.js ;
// src/world/ciel.json), 6 Monde (pinceau de relief, aussi depuis la carte 3D : OutilMonde.js ;
// src/world/terrain.json).
// Ctrl+Z annule (pile de HISTO pas), Ctrl+Maj+Z ou Ctrl+Y rétablit ; Échap lâche ce qui est en cours.
// L'historique est fait de données (opérations rejouables, voir executer) gardées pour l'onglet dans
// sessionStorage : après un rechargement, Ctrl+Z remet encore ce qui a été supprimé.
import * as THREE from 'three';
import { U, ORIGIN } from '../../core/globals.js';
import { BTN } from '../../core/Gamepad.js';
import { groundAt, pickGround, pushOut, setGroundRef } from '../../world/navigation.js';
import { TREES } from '../../world/islands/gen/kinds.js';
import { kindModel } from '../../models/vegetation.js';
import { casesLigne, casesPinceau, cleCase } from '../../world/chemins/autotile.js';
import { Poses, paramsDeLieu, estMur, quart } from '../poses.js';
import { faceVisee, region, sommetsFace, avecFace } from '../faces.js';
import { CreationUI } from './CreationUI.js';
import { OutilCiel } from './OutilCiel.js';
import { OutilMonde } from './OutilMonde.js';

export const TOUCHE_MODE = 'KeyK';
const HISTO = 200;
const CLE_HISTO = 'archipel.creation.historique';
// historique gardé par l'onglet : au plus 3 Mo (les gestes de relief pèsent) ; au-delà, les plus anciens restent en mémoire
const HISTO_OCTETS = 3e6;
const PAS_ROT = Math.PI / 12;
// touches laissées au déplacement (tenues) : ne sont pas consommées
const TENUES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight']);
// touches de l'aventure encore permises : carte, réglages, son
const PERMISES = new Set(['KeyM', 'KeyP', 'KeyN']);

const COUL = { survol: 0x9fdcc8, selection: 0xf6d78a, grille: 0xfbf0dc, pinceau: 0x9fdcc8, gomme: 0xf4a28c };

// boîte locale d'une espèce générée, d'après les géométries de son modèle (mise en cache)
const BOITES = new Map();
function boiteEspece(kind) {
  let b = BOITES.get(kind);
  if (b !== undefined) return b;
  b = null;
  try {
    const m = kindModel(kind);
    for (const v of Object.values(m || {})) {
      if (!v?.isBufferGeometry) continue;
      if (!v.boundingBox) v.computeBoundingBox();
      b = b ? b.union(v.boundingBox) : v.boundingBox.clone();
    }
  } catch {
    b = null;
  }
  BOITES.set(kind, b);
  return b;
}

function memeCible(a, b) {
  if (a.type !== b.type) return false;
  if (a.type === 'pose') return a.id === b.id;
  if (a.type === 'lieu') return a.rec === b.rec;
  return a.c.e === b.c.e && a.c.id === b.c.id;
}

export class Creation {
  constructor(game) {
    this.game = game;
    this.actif = false;
    this.outil = 'selection';
    this.vitesse = 12;
    this.collisions = true;
    this.vel = new THREE.Vector3();
    this.memo = null;
    this.pile = [];
    this.refaites = [];
    this.lireHistorique();
    this.survol = null;
    this.selection = null;
    this.port = null;
    this.tViser = 0;
    // outil Chemins
    this.chemin = { style: 'paves', mode: 'pinceau', largeur: 1, taille: 1 };
    this.trait = null;
    this.ligneDebut = null;
    this.curseur = null;
    this.captureGlisser = false;
    // outil Pose, pièces de mur : ligne de mur (deux clics enchaînés : debut, direction de la ligne d'avant)
    this.ligneMur = { actif: false, debut: null, dir: null, tours: new Set() };
    // ligne de rempart : une tour tous les N m (0 : aux coins et aux bouts seulement), créneaux à gauche
    this.rempart = { espacement: 8, gauche: false };
    // outil Sélection, mode Faces : face survolée et face choisie de la pose sélectionnée ({ o, t }), étendue
    this.faces = { actif: false, survol: null, sel: null, etendue: 0, t: 0 };
    this.ui = new CreationUI(this);
    this._mv = new THREE.Vector3();
    this._rc = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    // incrustations (scène d'incrustation : repère local, courbure appliquée à la main)
    const ov = game.overlayScene;
    const cube = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const cadre = (c) => {
      const l = new THREE.LineSegments(cube, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthTest: false }));
      l.renderOrder = 20;
      l.visible = false;
      ov.add(l);
      return l;
    };
    this.cadreSurvol = cadre(COUL.survol);
    this.cadreSel = cadre(COUL.selection);
    const ligne = (c, n, op) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setDrawRange(0, 0);
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: op, depthTest: false }));
      l.renderOrder = 19;
      l.frustumCulled = false;
      l.visible = false;
      ov.add(l);
      return l;
    };
    this.grille = ligne(COUL.grille, 4 * 12 * 11, 0.45);
    this.apercu = ligne(COUL.pinceau, 8 * 600, 0.95);
    // outil PNJ : périmètres des bourgs
    this.bourgSel = null;
    this.bourgAvant = null;
    this.perimetres = ligne(COUL.pinceau, 6 * (2 * 72 + 4), 0.7);
    this.perimetreSel = ligne(COUL.selection, 2 * 72 + 4, 1);
    // mode Faces : face survolée (menthe) et face choisie (beurre)
    const voile = (c, op) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 18000), 3));
      g.setDrawRange(0, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 18;
      m.frustumCulled = false;
      m.visible = false;
      ov.add(m);
      return m;
    };
    this.surFace = voile(COUL.survol, 0.35);
    this.selFace = voile(COUL.selection, 0.45);
    // outil Ciel : îles flottantes et cascades
    this.ciel = new OutilCiel(this);
    // outil Monde : pinceau de relief (vol libre et carte 3D)
    this.monde = new OutilMonde(this);
  }

  // souris de l'outil Chemins : branchée à la première entrée (l'entrée du jeu est créée après ce module)
  brancher() {
    if (this.branche || !this.game.input) return;
    this.branche = true;
    this.game.input.canvas.addEventListener('pointerdown', (e) => this.pointeurBas(e));
    window.addEventListener('pointermove', (e) => this.pointeurBouge(e));
    window.addEventListener('pointerup', () => this.pointeurHaut());
  }

  // ---------------------------------------------------------------------------
  // Bascule Aventure / Création
  basculer() {
    return this.actif ? this.sortir() : this.entrer();
  }

  async entrer() {
    const g = this.game;
    if (this.actif || !import.meta.env.DEV || g.titre?.actif) return false;
    if (g.airRide?.riding || g.sailing?.aboard) {
      g.ui.toast('Pose-toi d’abord à terre pour passer en mode Création.', { icon: 'leaf' });
      return false;
    }
    this.brancher();
    if (g.decor?.placing) g.decor.cancelPlacement();
    if (g.player.mode === 'seated' && !g.player.locked) g.player.stand();
    // dernière sauvegarde de l'aventure, puis verrou
    g.saveNow();
    const P = g.player.pos;
    const sp = g.player.savePosition ? g.player.savePosition({ x: 0, z: 0 }) : P;
    this.memo = {
      x: sp.x, y: P.y, z: sp.z, facing: g.player.facing, skipSave: !!g.skipSave,
      decouvrir: g.islands.decouvrir, limites: { ...g.rig.limits },
    };
    g.skipSave = true;
    g.islands.decouvrir = false;
    g.rig.limits.maxDist = Math.max(g.rig.limits.maxDist, 140);
    this.vel.set(0, 0, 0);
    this.actif = true;
    g.player.vel.set(0, 0, 0);
    g.player.mode = 'free';
    g.character.setPose?.('idle');
    this.ui.ouvrir();
    await g.poses.registre();
    this.choisirOutil(this.outil);
    g.audio?.pop(1.4);
    return true;
  }

  sortir() {
    const g = this.game;
    if (!this.actif) return false;
    this.lacher();
    this.monde.activer(false);
    this.trait = null;
    this.captureGlisser = false;
    this.selection = null;
    this.survol = null;
    g.poses.desactiver();
    this.cacherIncrustations();
    this.actif = false;
    const m = this.memo;
    if (m) {
      // reposé au sol, à sa place d'aventure
      setGroundRef(m.y + 1);
      g.player.place(m.x, m.z, m.facing);
      g.player.vel.set(0, 0, 0);
      g.player.mode = 'free';
      g.rig.target.copy(g.player.pos);
      g.rig.focus.copy(g.player.pos);
      g.rig.limits = m.limites;
      g.rig.distance = Math.min(g.rig.distance, m.limites.maxDist);
      g.islands.decouvrir = m.decouvrir;
      g.skipSave = m.skipSave;
    }
    this.memo = null;
    this.ui.fermer();
    g.audio?.pop(1);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Vol libre (à la place de la locomotion du joueur)
  voler(dt) {
    const g = this.game;
    const input = g.input;
    const P = g.player.pos;
    const mv = input.moveVector(g.rig.forward, this._mv);
    const vy = (input.held('Space') ? 1 : 0) - (input.held('KeyC') ? 1 : 0);
    const lent = input.keys.has('AltLeft') || input.keys.has('AltRight') ? 0.25 : 1;
    const v = this.vitesse * (input.run ? 4 : 1) * lent;
    const k = 1 - Math.exp(-dt * 9);
    this.vel.x += (mv.x * v - this.vel.x) * k;
    this.vel.z += (mv.z * v - this.vel.z) * k;
    this.vel.y += (vy * v - this.vel.y) * k;
    P.addScaledVector(this.vel, dt);
    if (this.collisions) {
      const sol = groundAt(P.x, P.z).y;
      if (P.y < sol + 0.1) {
        P.y = sol + 0.1;
        if (this.vel.y < 0) this.vel.y = 0;
      }
      // murs : obstacles (cercles) près du sol seulement
      if (P.y < sol + 4) pushOut(P, 0.4);
    }
    P.y = THREE.MathUtils.clamp(P.y, -40, 1600);
    if (Math.hypot(this.vel.x, this.vel.z) > 0.4) g.player.facing = Math.atan2(this.vel.x, this.vel.z);
    g.player.vel.set(0, 0, 0);
    g.player.actualSpeed = 0;
    g.player.sync();
  }

  // ---------------------------------------------------------------------------
  // Clavier : true consommée, false laissée au déplacement, undefined laissée au jeu (carte, réglages…)
  touche(code, e) {
    const ctrl = e.ctrlKey || e.metaKey;
    const lettre = (e.key || '').toLowerCase();
    if (ctrl && lettre === 'z') {
      if (e.shiftKey) this.refaire();
      else this.annuler();
      return true;
    }
    if (ctrl && lettre === 'y') {
      this.refaire();
      return true;
    }
    if (TENUES.has(code)) return false;
    if (PERMISES.has(code)) return undefined;
    if (e.repeat) return true;
    if (this.outil === 'monde' && this.monde.touche(code)) return true;
    switch (code) {
      case 'Digit1':
        this.choisirOutil('selection');
        break;
      case 'Digit2':
        this.choisirOutil('pose');
        break;
      case 'Digit3':
        this.choisirOutil('chemins');
        break;
      case 'Digit4':
        this.choisirOutil('pnj');
        break;
      case 'Digit5':
        this.choisirOutil('ciel');
        break;
      case 'Digit6':
        this.choisirOutil('monde');
        break;
      // outil Chemins : E bascule entre la gomme et le pinceau
      case 'KeyE':
        if (this.outil === 'chemins') this.modeChemin(this.chemin.mode === 'gomme' ? 'pinceau' : 'gomme');
        break;
      case 'Delete':
      case 'Backspace':
        this.supprimer();
        break;
      case 'KeyG':
        if (this.outil === 'ciel') this.ciel.deplacer();
        else this.porter('deplacer');
        break;
      case 'KeyH':
        this.porter('dupliquer');
        break;
      case 'KeyR':
        this.tourner(e.shiftKey ? -1 : 1);
        break;
      // outil Sélection : F bascule le mode Faces de la pose (ou du lieu) sélectionné
      case 'KeyF':
        if (this.outil === 'selection') this.basculerFaces();
        break;
      // outil Pose, pièce de mur : L bascule l'outil « Ligne de mur »
      case 'KeyL':
        if (this.outil === 'pose' && estMur(this.game.poses.fantome?.m)) this.basculerLigneMur();
        break;
      case 'PageUp':
        this.regler({ vitesse: this.vitesse * 1.5 });
        break;
      case 'PageDown':
        this.regler({ vitesse: this.vitesse / 1.5 });
        break;
      default:
        break;
    }
    // toute autre touche de l'aventure (épée, aigle, inventaire, barre rapide…) est avalée
    return true;
  }

  // Échap : lâche le transport, la ligne en cours, puis la sélection
  echap() {
    if (this.outil === 'ciel' && this.ciel.echap()) return true;
    if (this.port) this.lacher();
    else if (this.faces.sel) {
      this.faces.sel = null;
      this.ui.majSelection();
    } else if (this.faces.actif) this.basculerFaces(false);
    else if (this.ligneDebut) this.ligneDebut = null;
    else if (this.ligneMur.debut) {
      this.ligneMur.debut = null;
      this.ligneMur.dir = null;
      this.ui.majPose();
    }
    else if (this.selection) {
      this.selection = null;
      this.ui.majSelection();
    }
    return true;
  }

  regler({ vitesse, collisions }) {
    if (vitesse !== undefined) this.vitesse = THREE.MathUtils.clamp(vitesse, 1, 200);
    if (collisions !== undefined) this.collisions = !!collisions;
    this.ui.majVol();
  }

  choisirOutil(o) {
    this.lacher();
    this.outil = o;
    this.survol = null;
    this.ligneDebut = null;
    this.faces = { ...this.faces, actif: false, survol: null, sel: null };
    this.ligneMur.debut = null;
    this.ligneMur.dir = null;
    if (o === 'pose') this.game.poses.activer();
    else this.game.poses.desactiver();
    this.ciel.activer(o === 'ciel');
    this.monde.activer(o === 'monde');
    this.ui.majOutil();
  }

  // ---------------------------------------------------------------------------
  // Historique : entrées { nom, ops: [op…] } ; op (données seulement) :
  //   { t: 'poseAjout', pose, index }  { t: 'poseSuppr', pose, index }  { t: 'poseDepl', id, avant, apres }
  //   { t: 'lieu', l }  { t: 'element', r }  (retraits)   { t: 'chemin', diff }
  //   { t: 'bourg', id, avant, apres }  (périmètre des PNJ : { x, z, rayon })
  //   { t: 'poseParams', id, avant, apres }  (réglages d'une pose : matériau, dimensions, couleurs)
  //   { t: 'relief', carreaux: [{ cle, r, avant, apres }] }  (geste du pinceau, world/edition/couche.js)
  //   { t: 'terre', carreaux: [{ cle, avant, apres }] }  (terre gagnée sur la mer, world/edition/terres.js)
  //   { t: 'forme', id, index, avant, apres }  (forme de relief posée ou null, world/edition/formesDonnees.js)
  //   { t: 'eau', id, index, avant, apres }  (lac ou cours d'eau, world/edition/eauxDonnees.js)
  //   { t: 'ciel', id, avant, apres }  (île du ciel posée et ses cascades : { ile, cascades } ou null)
  pousser(nom, ops) {
    this.pile.push({ nom, ops });
    if (this.pile.length > HISTO) this.pile.shift();
    this.refaites = [];
    this.ecrireHistorique();
    this.ui.majHisto();
  }

  // rejoue une entrée dans un sens ('annuler' : ops à l'envers, inversées ; 'refaire' : telles quelles)
  async executer(entree, sens) {
    const P = this.game.poses;
    const C = this.game.chemins;
    await P.registre();
    const ops = sens === 'annuler' ? [...entree.ops].reverse() : entree.ops;
    let chemins = false;
    let bourgs = false;
    let ciel = false;
    for (const op of ops) {
      const a = sens === 'annuler';
      if (op.t === 'poseAjout') {
        if (a) P.supprimerPose(op.pose.id);
        else P.ajouterPose(op.pose, op.index);
      } else if (op.t === 'poseSuppr') {
        if (a) P.ajouterPose(op.pose, op.index);
        else P.supprimerPose(op.pose.id);
      } else if (op.t === 'poseDepl') {
        const q = a ? op.avant : op.apres;
        P.deplacerPose(op.id, q.x, q.y, q.z, q.rot);
      } else if (op.t === 'poseParams') {
        P.reglerPose(op.id, a ? op.avant : op.apres);
      } else if (op.t === 'lieu') {
        if (a) P.remettreLieu(op.l);
        else this.reRetirerLieu(op.l);
      } else if (op.t === 'element') {
        if (a) P.remettreElement(op.r);
        else this.reRetirerElement(op.r);
      } else if (op.t === 'chemin') {
        C.appliquer(op.diff, a);
        chemins = true;
      } else if (op.t === 'bourg') {
        this.game.habitants?.regler(op.id, a ? op.avant : op.apres);
        bourgs = true;
      } else if (op.t === 'ciel') {
        this.ciel.appliquerOp(op, a);
        ciel = true;
      } else if (op.t === 'relief' || op.t === 'terre' || op.t === 'forme' || op.t === 'eau') this.monde.appliquerOp(op, a);
    }
    if (ciel) this.game.cielPose.enregistrer();
    if (bourgs) {
      this.game.habitants.enregistrer();
      this.ui.majPnj?.();
    }
    if (chemins) {
      const pos = this.game.player.pos;
      C.rafraichir(pos.x, pos.z);
      C.enregistrer();
    }
  }

  async annuler() {
    const a = this.pile.pop();
    if (!a) return;
    this.lacher();
    await this.executer(a, 'annuler');
    this.refaites.push(a);
    if (!this.faces.actif) this.selection = null;
    this.game.audio?.pop(0.9);
    this.ecrireHistorique();
    this.ui.majHisto();
    this.ui.majSelection();
  }

  async refaire() {
    const a = this.refaites.pop();
    if (!a) return;
    this.lacher();
    await this.executer(a, 'refaire');
    this.pile.push(a);
    if (!this.faces.actif) this.selection = null;
    this.game.audio?.pop(1.1);
    this.ecrireHistorique();
    this.ui.majHisto();
    this.ui.majSelection();
  }

  lireHistorique() {
    try {
      const h = JSON.parse(sessionStorage.getItem(CLE_HISTO) || 'null');
      if (Array.isArray(h?.pile)) this.pile = h.pile;
      if (Array.isArray(h?.refaites)) this.refaites = h.refaites;
    } catch {
      this.pile = [];
      this.refaites = [];
    }
  }

  ecrireHistorique() {
    try {
      let pile = this.pile;
      let texte = JSON.stringify({ pile, refaites: this.refaites });
      while (texte.length > HISTO_OCTETS && pile.length) {
        pile = pile.slice(Math.ceil(pile.length / 4));
        texte = JSON.stringify({ pile, refaites: pile.length ? this.refaites : [] });
      }
      sessionStorage.setItem(CLE_HISTO, texte);
    } catch { /* stockage plein ou refusé : l'historique reste en mémoire */ }
  }

  // ---------------------------------------------------------------------------
  // Visée : rayon de la caméra (coordonnées absolues) et cible la plus proche le long du rayon
  rayon(x, y) {
    this._ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this._rc.setFromCamera(this._ndc, this.game.camera);
    const ray = this._rc.ray.clone();
    ray.origin.add(ORIGIN);
    return ray;
  }

  viser(x, y) {
    const g = this.game;
    const isl = g.islands;
    const ray = this.rayon(x, y);
    const sol = pickGround(this._rc);
    const dSol = sol ? ray.origin.distanceTo(sol) : Infinity;
    const portee = Math.min(260, dSol + 20);
    let best = null;
    const p = new THREE.Vector3();
    const essayer = (box, cible) => {
      if (!box || !ray.intersectBox(box, p)) return;
      const d = ray.origin.distanceTo(p);
      // derrière le sol visé (une colline devant) : caché
      if (d > portee || d > dSol + 2) return;
      if (!best || d < best.d) best = { ...cible, box, d };
    };
    for (const [id, v] of g.poses.vues) essayer(v.box, { type: 'pose', id });
    const o = ray.origin;
    for (const { e, rec } of isl.lieuxProches(o.x, o.z, portee)) essayer(rec.box, { type: 'lieu', e, rec });
    for (const c of isl.itemsNear(o.x, o.z, portee)) if (!c.ref.tile) essayer(this.boiteElement(c), { type: 'element', c });
    return best;
  }

  boiteElement(c) {
    const s = c.scale || 1;
    const b = boiteEspece(c.kind);
    if (b && Number.isFinite(b.min.x)) {
      const r = Math.max(0.35, Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) * s * 0.8);
      return new THREE.Box3(new THREE.Vector3(c.x - r, c.y + Math.min(0, b.min.y * s), c.z - r), new THREE.Vector3(c.x + r, c.y + Math.max(0.4, b.max.y * s), c.z + r));
    }
    const arbre = TREES.has(c.kind);
    const r = (arbre ? 1.6 : 0.6) * s;
    return new THREE.Box3(new THREE.Vector3(c.x - r, c.y, c.z - r), new THREE.Vector3(c.x + r, c.y + (arbre ? 6 : 1.4) * s, c.z + r));
  }

  // description d'une cible pour le panneau : { nom, id, genre, x, y, z, rot }
  decrire(s) {
    const g = this.game;
    const reg = g.poses.reg;
    if (!s) return null;
    if (s.type === 'pose') {
      const p = g.poses.poses.find((q) => q.id === s.id);
      if (!p) return null;
      const m = reg?.BY_ID.get(p.modele);
      return { nom: m?.name || p.modele, id: p.modele, genre: 'modèle posé à la main', x: p.x, y: p.y, z: p.z, rot: p.rot };
    }
    if (s.type === 'lieu') {
      const p = s.rec.p;
      const m = reg?.parRef.get(`part:${p.t}`);
      return { nom: m?.name || `lieu « ${p.t} »`, id: m?.id || '—', genre: `lieu généré · ${s.e.desc.name || s.e.desc.id}`, x: s.e.desc.x + p.x, y: s.rec.y, z: s.e.desc.z + p.z, rot: s.rec.ry };
    }
    const c = s.c;
    const m = reg?.parRef.get(`kind:${c.kind}`);
    return { nom: m?.name || c.kind, id: m?.id || '—', genre: `élément généré · ${c.e.desc.name || c.e.desc.id}`, x: c.x, y: c.y, z: c.z, rot: null };
  }

  // ---------------------------------------------------------------------------
  // Actions sur la sélection
  supprimer() {
    if (this.outil === 'monde') return undefined;
    if (this.outil === 'ciel') return this.ciel.supprimer();
    const s = this.selection;
    if (!s || this.outil !== 'selection' || this.port) return false;
    const P = this.game.poses;
    if (s.type === 'pose') {
      const r = P.supprimerPose(s.id);
      if (!r) return false;
      this.pousser('Suppression', [{ t: 'poseSuppr', pose: r.pose, index: r.index }]);
    } else if (s.type === 'lieu') {
      const l = P.retirerLieu(s.e, s.rec);
      if (!l) return false;
      this.pousser('Suppression', [{ t: 'lieu', l }]);
    } else {
      const r = P.retirerElement(s.c);
      if (!r) return false;
      this.pousser('Suppression', [{ t: 'element', r }]);
    }
    this.game.audio?.pop(0.7);
    this.selection = null;
    this.survol = null;
    this.ui.majSelection();
    return true;
  }

  reRetirerLieu(l) {
    const isl = this.game.islands;
    const e = isl.entries.get(l.ile);
    const rec = e && isl.lieuParCle(e, l.cle);
    if (rec) this.game.poses.retirerLieu(e, rec);
  }

  reRetirerElement(r) {
    const isl = this.game.islands;
    const P = this.game.poses;
    const e = isl.entries.get(r.ile);
    if (e) isl.setItemVisibleById(e, r.id, false);
    P.retraits.push(r);
    P.enregistrer();
  }

  // R : tourne le fantôme (outil Pose, transport) ou la pose sélectionnée (un lieu ou un élément généré
  // se tourne en le déplaçant : G)
  tourner(sens) {
    const P = this.game.poses;
    if (this.port || this.outil === 'pose') {
      P.tourner(sens);
      this.ui.majPose();
      return;
    }
    const s = this.selection;
    if (s?.type !== 'pose') return;
    const p = P.poses.find((q) => q.id === s.id);
    if (!p) return;
    const avant = P.deplacerPose(p.id, p.x, p.y, p.z, p.rot + sens * PAS_ROT);
    const q = P.poses.find((x) => x.id === s.id);
    this.pousser('Rotation', [{ t: 'poseDepl', id: p.id, avant, apres: { x: q.x, y: q.y, z: q.z, rot: q.rot } }]);
    this.ui.majSelection();
  }

  // G : déplacer, H : dupliquer — un fantôme du modèle suit le sol visé, clic pour le poser. Un lieu ou un
  // élément généré déplacé devient une pose (modèle de sa fiche au catalogue) et l'original est retiré.
  async porter(mode) {
    const s = this.selection;
    if (!s || this.outil !== 'selection' || this.port) return false;
    const P = this.game.poses;
    await P.registre();
    let modele;
    let params = {};
    let rot = 0;
    if (s.type === 'pose') {
      const p = P.poses.find((q) => q.id === s.id);
      if (!p) return false;
      modele = p.modele;
      params = p.params || {};
      rot = p.rot;
    } else if (s.type === 'lieu') {
      modele = P.reg.parRef.get(`part:${s.rec.p.t}`)?.id;
      params = paramsDeLieu(s.rec.p);
      rot = s.rec.ry;
    } else {
      modele = P.reg.parRef.get(`kind:${s.c.kind}`)?.id;
      if (Number.isFinite(s.c.variant)) params = { v: s.c.variant };
    }
    if (!modele) {
      this.game.ui.toast('Pas de fiche au catalogue pour cet élément : suppression seulement.', { icon: 'leaf' });
      return false;
    }
    this.port = { mode, cible: s, modele, params };
    await P.activer(modele, params, rot);
    // l'original déplacé disparaît pendant le transport
    if (mode === 'deplacer' && s.type === 'pose') {
      const v = P.vues.get(s.id);
      if (v) {
        v.obj.visible = false;
        if (v.leger) v.leger.visible = false;
        v.masque = true;
      }
    }
    this.ui.majSelection();
    return true;
  }

  lacher() {
    if (!this.port) return;
    const P = this.game.poses;
    const s = this.port.cible;
    if (s.type === 'pose') {
      const v = P.vues.get(s.id);
      if (v) {
        v.obj.visible = true;
        if (v.leger) Poses.niveau(v, v.estLoin);
        v.masque = false;
      }
    }
    this.port = null;
    if (this.outil !== 'pose') P.desactiver();
    this.ui.majSelection();
  }

  async deposer() {
    const P = this.game.poses;
    const f = P.fantome;
    const port = this.port;
    if (!port || !f?.ok) return;
    const s = port.cible;
    const rot = P.rot;
    this.port = null;
    if (port.mode === 'deplacer' && s.type === 'pose') {
      const v = P.vues.get(s.id);
      if (v) {
        v.obj.visible = true;
        if (v.leger) Poses.niveau(v, v.estLoin);
        v.masque = false;
      }
      const avant = P.deplacerPose(s.id, f.x, f.y, f.z, rot);
      const q = P.poses.find((x) => x.id === s.id);
      if (avant) this.pousser('Déplacement', [{ t: 'poseDepl', id: s.id, avant, apres: { x: q.x, y: q.y, z: q.z, rot: q.rot } }]);
      this.selection = { type: 'pose', id: s.id };
    } else {
      const p = await P.nouvellePose(port.modele, port.params, f.x, f.y, f.z, rot);
      const ops = [{ t: 'poseAjout', pose: p, index: P.poses.length - 1 }];
      if (port.mode === 'deplacer') {
        if (s.type === 'lieu') {
          const l = P.retirerLieu(s.e, s.rec);
          if (l) ops.push({ t: 'lieu', l });
        } else {
          const r = P.retirerElement(s.c);
          if (r) ops.push({ t: 'element', r });
        }
      }
      this.pousser(port.mode === 'deplacer' ? 'Déplacement' : 'Duplication', ops);
      this.selection = { type: 'pose', id: p.id };
    }
    this.game.audio?.pop(1.2);
    if (this.outil !== 'pose') P.desactiver();
    this.ui.majSelection();
  }

  // ---------------------------------------------------------------------------
  // Clic (bouton gauche, sans glisser) : sélection, pose, dépôt d'un transport
  async clic(x, y) {
    const P = this.game.poses;
    if (this.port) return this.deposer();
    if (this.outil === 'ciel') return this.ciel.clic(x, y);
    if (this.outil === 'monde') return undefined; // pinceau : pointeurBas / pointeurHaut
    if (this.outil === 'selection') {
      // mode Faces : un clic sur la pose sélectionnée choisit une face ; ailleurs, on sort du mode
      if (this.faces.actif) {
        const f = this.faceSous(x, y);
        if (f) {
          this.faces.sel = { o: f.o, t: f.t };
          this.ui.majSelection();
          this.game.audio?.pop(1.4);
          return undefined;
        }
        this.basculerFaces(false);
      }
      this.selection = this.viser(x, y);
      this.ui.majSelection();
      if (this.selection) this.game.audio?.pop(1.3);
      return undefined;
    }
    if (this.outil === 'pose') {
      const f = P.fantome;
      if (!f?.ok) return undefined;
      if (this.ligneMur.actif && P.aimante) return this.clicLigneMur([f.x, f.z]);
      const p = await P.nouvellePose(P.modele, P.params, f.x, f.y, f.z, P.rot);
      this.game.audio?.pop(1.2);
      this.pousser('Pose', [{ t: 'poseAjout', pose: p, index: P.poses.length - 1 }]);
      this.ui.majPose();
    }
    // outil PNJ : le clic pose le centre du périmètre du bourg choisi sur le sol visé
    if (this.outil === 'pnj') {
      this.rayon(x, y);
      const hit = pickGround(this._rc);
      if (hit) this.reglerBourg({ x: Math.round(hit.x * 10) / 10, z: Math.round(hit.z * 10) / 10 }, 'Centre des PNJ');
    }
    // outil Chemins : géré par pointeurBas / pointeurHaut
    return undefined;
  }

  // ---------------------------------------------------------------------------
  // Mode Faces (outil Sélection) : chaque face de la pose sélectionnée se choisit et se règle

  async basculerFaces(on = !this.faces.actif) {
    if (on && this.selection?.type === 'lieu') await this.convertirEnPose();
    const s = this.selection;
    const P = this.game.poses;
    const pose = s?.type === 'pose' ? P.poses.find((q) => q.id === s.id) : null;
    if (on && (!pose || estMur(P.reg?.BY_ID.get(pose.modele)))) on = false;
    this.faces = { actif: on, survol: null, sel: null, etendue: this.faces.etendue, t: 0 };
    this.surligner(this.surFace, null);
    this.surligner(this.selFace, null);
    this.ui.majSelection();
  }

  // un lieu généré devient une pose au même endroit (même modèle, mêmes réglages) ; une seule entrée
  // d'historique : Ctrl+Z remet le lieu
  async convertirEnPose() {
    const s = this.selection;
    if (s?.type !== 'lieu') return false;
    const P = this.game.poses;
    await P.registre();
    const modele = P.reg.parRef.get(`part:${s.rec.p.t}`)?.id;
    if (!modele) {
      this.game.ui.toast('Pas de fiche au catalogue pour ce lieu : faces non modifiables.', { icon: 'leaf' });
      return false;
    }
    const d = this.decrire(s);
    const p = await P.nouvellePose(modele, paramsDeLieu(s.rec.p), d.x, d.y, d.z, s.rec.ry);
    const ops = [{ t: 'poseAjout', pose: p, index: P.poses.length - 1 }];
    const l = P.retirerLieu(s.e, s.rec);
    if (l) ops.push({ t: 'lieu', l });
    this.pousser('Bâtiment personnalisable', ops);
    this.selection = { type: 'pose', id: p.id };
    return true;
  }

  // face de la pose sélectionnée sous le pointeur : { o, t, mesh } ou null
  faceSous(x, y) {
    const s = this.selection;
    const v = s?.type === 'pose' ? this.game.poses.vues.get(s.id) : null;
    if (!v || !v.obj.visible) return null;
    this.rayon(x, y);
    return faceVisee(this._rc, v.obj);
  }

  // réglage de la face choisie : e = { c?, v?, cb?, cj? } (vide : face d'origine) ; étendue courante
  reglerFace(e) {
    const s = this.selection;
    const f = this.faces.sel;
    const P = this.game.poses;
    const pose = s?.type === 'pose' ? P.poses.find((q) => q.id === s.id) : null;
    if (!pose || !f) return;
    const faces = avecFace(pose.params?.faces, { o: f.o, t: f.t, m: this.faces.etendue, ...e });
    const params = { ...(pose.params || {}), faces };
    if (!faces.length) delete params.faces;
    this.reglerSelection(params);
  }

  // entrée de la face choisie dans la pose (ou null)
  entreeFace() {
    const s = this.selection;
    const f = this.faces.sel;
    const pose = s?.type === 'pose' ? this.game.poses.poses.find((q) => q.id === s.id) : null;
    return (f && pose?.params?.faces?.find((q) => q.o === f.o && q.t === f.t)) || null;
  }

  // surbrillance d'une face (maillage d'incrustation : sommets passés dans le repère courbé)
  surligner(m, f) {
    if (!f) {
      m.visible = false;
      return;
    }
    const v = this.game.poses.vues.get(this.selection?.id);
    const mesh = v && faceMaillage(v.obj, f.o);
    if (!mesh) {
      m.visible = false;
      return;
    }
    const pts = sommetsFace(mesh, region(mesh.geometry, f.t, f.m ?? this.faces.etendue));
    const n = Math.min(pts.length / 3, m.geometry.attributes.position.count);
    const pa = m.geometry.attributes.position;
    const w = new THREE.Vector3();
    for (let k = 0; k < n; k++) {
      this.local(pts[k * 3] + ORIGIN.x, pts[k * 3 + 1], pts[k * 3 + 2] + ORIGIN.z, w);
      pa.setXYZ(k, w.x, w.y, w.z);
    }
    pa.needsUpdate = true;
    m.geometry.setDrawRange(0, n);
    m.visible = n > 0;
  }

  majFaces(dt) {
    const F = this.faces;
    if (!F.actif || this.outil !== 'selection') {
      this.surFace.visible = this.selFace.visible = false;
      return;
    }
    F.t -= dt;
    if (F.t > 0) return;
    F.t = 0.1;
    const ptr = this.game.input.pointer;
    const h = this.game.ui.panelOpen ? null : this.faceSous(ptr.x, ptr.y);
    F.survol = h && !(F.sel && h.o === F.sel.o && h.t === F.sel.t) ? { o: h.o, t: h.t } : null;
    this.surligner(this.surFace, F.survol);
    this.surligner(this.selFace, F.sel && { ...F.sel, m: this.entreeFace()?.m ?? F.etendue });
  }

  // ---------------------------------------------------------------------------
  // Pièces de mur : réglages d'une pose sélectionnée, outil « Ligne de mur »

  // réglages (matériau, dimensions, chaperon, couleurs) de la pièce de mur sélectionnée, annulables
  reglerSelection(params) {
    const s = this.selection;
    if (s?.type !== 'pose') return;
    const P = this.game.poses;
    const apres = { ...params };
    const avant = P.reglerPose(s.id, apres);
    if (!avant) return;
    this.pousser('Réglages du mur', [{ t: 'poseParams', id: s.id, avant, apres }]);
    this.ui.majSelection();
  }

  basculerLigneMur(on = !this.ligneMur.actif) {
    this.ligneMur = { actif: on, debut: null, dir: null, tours: new Set() };
    this.ui.majPose();
  }

  // premier clic : départ (nœud) ; clics suivants : une ligne droite jusqu'au nœud visé, le long de l'axe
  // dominant, qui repart de son bout (un L en trois clics, avec une pièce d'angle au coude)
  async clicLigneMur(noeud) {
    const L = this.ligneMur;
    if (!L.debut) {
      L.debut = noeud;
      L.dir = null;
      this.ui.majPose();
      return;
    }
    const fin = await this.poserLigneMur(L.debut, noeud);
    if (fin) L.debut = fin;
    this.ui.majPose();
  }

  // tracé d'une ligne de mur sur la grille : { fin, dir, n } (n mètres, axe dominant)
  traceLigneMur(a, b) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const enX = Math.abs(dx) >= Math.abs(dz);
    const fin = enX ? [b[0], a[1]] : [a[0], b[1]];
    const dir = enX ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    return { fin, dir, n: Math.abs(fin[0] - a[0]) + Math.abs(fin[1] - a[1]) };
  }

  // pose la ligne : pans de 2 m (un pan de 1 m pour un reste impair), une pièce d'angle au départ si la
  // ligne tourne ; une seule entrée d'historique. Pan : le modèle choisi s'il a une longueur (pan droit,
  // muret), sinon le pan droit STR-030 aux mêmes réglages ; angle : STR-031.
  // Rempart (une pièce STR-038 à STR-040 choisie) : droite d'un nœud à l'autre, à n'importe quel angle,
  // courtines STR-038 de longueur égale (1 à 2 m), tours STR-039 aux bouts et tous les rempart.espacement m
  // (une seule tour par nœud ; une tour déjà posée est rejointe) ; créneaux à droite du sens du tracé, ou à
  // gauche (rempart.gauche : pans retournés).
  async poserLigneMur(a, b) {
    const P = this.game.poses;
    const { fin, dir, n } = this.traceLigneMur(a, b);
    if (!n) return null;
    await P.registre();
    const m = P.reg.BY_ID.get(P.modele);
    const rempart = !!m?.ref?.startsWith('part:rempart_');
    const pan = rempart ? 'STR-038' : m?.defaults && 'l' in m.defaults ? P.modele : 'STR-030';
    // réglages du modèle choisi (valeurs par défaut comprises : la hauteur d'un muret suit), sans longueur
    const base = { ...(m ? P.reg.defaultParams(m) : {}), ...P.params };
    delete base.l;
    delete base.lod;
    if (m?.ref === 'part:pilier') delete base.h;
    if (rempart) {
      if (m.ref === 'part:rempart_tour') {
        for (const k of ['d', 'f', 'toit', 'cc']) delete base[k];
        base.h = Math.max(4, Math.min(12, (base.h || 10) - 2));
      }
      return this.poserLigneRempart(a, b, base);
    }
    // +X : 0 ; −X : π ; +Z : 3π/2 ; −Z : π/2 (rotation.y : le pan court le long de son +X local)
    const rot = dir[0] > 0 ? 0 : dir[0] < 0 ? Math.PI : dir[1] > 0 ? (3 * Math.PI) / 2 : Math.PI / 2;
    const ops = [];
    const poser = async (id, params, x, z, r) => {
      const p = await P.nouvellePose(id, params, x, groundAt(x, z).y, z, quart(r));
      ops.push({ t: 'poseAjout', pose: p, index: P.poses.length - 1 });
    };
    const prec = this.ligneMur.dir;
    if (prec && (prec[0] !== dir[0] || prec[1] !== dir[1])) await poser('STR-031', base, a[0], a[1], 0);
    for (let k = 0; k < n;) {
      const l = n - k >= 2 ? 2 : 1;
      await poser(pan, { ...base, l }, a[0] + dir[0] * k, a[1] + dir[1] * k, rot);
      k += l;
    }
    this.pousser('Ligne de mur', ops);
    this.game.audio?.pop(1.2);
    this.ligneMur.dir = dir;
    return fin;
  }

  // tracé d'une ligne de rempart : droite d'un nœud à l'autre, à n'importe quel angle (elle rejoint les
  // deux tours), en n pans égaux de 1 à 2 m ; { D, u, n, l, rot } (rot : rotation.y, le +X du pan le long
  // de la ligne)
  traceRempart(a, b) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const D = Math.hypot(dx, dz);
    if (D < 0.5) return null;
    const u = [dx / D, dz / D];
    const n = Math.max(1, Math.ceil(D / 2 - 1e-6));
    return { D, u, n, l: D / n, rot: Math.atan2(-u[1], u[0]) };
  }

  async poserLigneRempart(a, b, base) {
    const P = this.game.poses;
    const L = this.ligneMur;
    const R = this.rempart;
    const T = this.traceRempart(a, b);
    if (!T) return null;
    const { D, u, n, l, rot } = T;
    const ops = [];
    const poser = async (id, params, x, z, r) => {
      const p = await P.nouvellePose(id, params, x, groundAt(x, z).y, z, r);
      ops.push({ t: 'poseAjout', pose: p, index: P.poses.length - 1 });
    };
    const e = +base.e || 1.6;
    const tour = { v: base.v, h: Math.min(12, (+base.h || 8) + 2), d: e >= 2 ? 5 : 4, f: 0, toit: 0, c: base.c ?? 1 };
    for (const k of ['cb', 'cj']) if (base[k]) tour[k] = base[k];
    // une tour par nœud : ni deux fois dans la ligne, ni sur une tour déjà posée (on la rejoint)
    const tourEn = async (x, z) => {
      const cle = `${x.toFixed(2)},${z.toFixed(2)}`;
      if (L.tours.has(cle)) return;
      L.tours.add(cle);
      if (P.poses.some((q) => q.modele === 'STR-039' && Math.hypot(q.x - x, q.z - z) < 0.75)) return;
      await poser('STR-039', tour, x, z, 0);
    };
    await tourEn(a[0], a[1]);
    for (let k = 0; k < n; k++) {
      // créneaux à gauche : le pan est retourné, son pivot passe à l'autre bout
      const s0 = (R.gauche ? k + 1 : k) * l;
      await poser('STR-038', { ...base, l: +l.toFixed(3) }, a[0] + u[0] * s0, a[1] + u[1] * s0, rot + (R.gauche ? Math.PI : 0));
      // tour intermédiaire à la jointure qui passe un multiple de l'espacement, sauf trop près du bout
      const s = (k + 1) * l;
      if (R.espacement > 0 && k < n - 1 && Math.floor(s / R.espacement + 1e-6) > Math.floor((s - l) / R.espacement + 1e-6) && D - s >= R.espacement / 2) {
        await tourEn(a[0] + u[0] * s, a[1] + u[1] * s);
      }
    }
    await tourEn(b[0], b[1]);
    this.pousser('Ligne de rempart', ops);
    this.game.audio?.pop(1.2);
    L.dir = null;
    return b;
  }

  // grille de 1 m autour du fantôme d'une pièce de mur aimantée ; aperçu de la ligne de mur en cours
  dessinerGrilleMur() {
    const P = this.game.poses;
    const f = P.fantome;
    const on = this.outil === 'pose' && P.actif && P.aimante && f?.ok && !this.game.ui.panelOpen;
    this.grille.visible = on;
    this.apercu.visible = on && !!this.ligneMur.debut;
    if (!on) return;
    const N = 11;
    const h = (N - 1) / 2;
    const v = new THREE.Vector3();
    const seg = (x0, z0, x1, z1, attr, k, dy = 0.08) => {
      this.local(x0, groundAt(x0, z0).y + dy, z0, v);
      attr.setXYZ(k, v.x, v.y, v.z);
      this.local(x1, groundAt(x1, z1).y + dy, z1, v);
      attr.setXYZ(k + 1, v.x, v.y, v.z);
    };
    const pa = this.grille.geometry.attributes.position;
    let n = 0;
    const cx = Math.round(f.x);
    const cz = Math.round(f.z);
    for (let a = 0; a <= N; a++) {
      for (let b = 0; b < N; b++) {
        const gx = cx - h - 0.5 + a;
        const gz0 = cz - h - 0.5 + b;
        seg(gx + 0.5, gz0 + 0.5, gx + 0.5, gz0 + 1.5, pa, n);
        n += 2;
        const gz = cz - h + a - 0.5;
        const gx0 = cx - h - 0.5 + b;
        seg(gx0 + 0.5, gz + 0.5, gx0 + 1.5, gz + 0.5, pa, n);
        n += 2;
      }
    }
    pa.needsUpdate = true;
    this.grille.geometry.setDrawRange(0, n);
    if (!this.apercu.visible) return;
    // aperçu : la ligne qui sera posée, ses nœuds marqués d'une petite croix (rempart : droite jusqu'au nœud
    // visé, croix aux jointures des pans)
    const pb = this.apercu.geometry.attributes.position;
    let m = 0;
    const a = this.ligneMur.debut;
    if (P.reg?.BY_ID.get(P.modele)?.ref?.startsWith('part:rempart_')) {
      const T = this.traceRempart(a, [cx, cz]);
      if (T) {
        seg(a[0], a[1], cx, cz, pb, m, 0.3);
        m += 2;
        for (let k = 0; k <= Math.min(T.n, 200); k++) {
          const x = a[0] + T.u[0] * T.l * k;
          const z = a[1] + T.u[1] * T.l * k;
          seg(x - 0.15, z, x + 0.15, z, pb, m, 0.3);
          seg(x, z - 0.15, x, z + 0.15, pb, m + 2, 0.3);
          m += 4;
        }
      }
      pb.needsUpdate = true;
      this.apercu.geometry.setDrawRange(0, m);
      this.apercu.material.color.setHex(COUL.pinceau);
      return;
    }
    const { fin, dir, n: lg } = this.traceLigneMur(this.ligneMur.debut, [cx, cz]);
    if (lg) {
      seg(a[0], a[1], fin[0], fin[1], pb, m, 0.3);
      m += 2;
    }
    for (let k = 0; k <= Math.min(lg, 200); k++) {
      const x = a[0] + dir[0] * k;
      const z = a[1] + dir[1] * k;
      seg(x - 0.15, z, x + 0.15, z, pb, m, 0.3);
      seg(x, z - 0.15, x, z + 0.15, pb, m + 2, 0.3);
      m += 4;
    }
    pb.needsUpdate = true;
    this.apercu.geometry.setDrawRange(0, m);
    this.apercu.material.color.setHex(COUL.pinceau);
  }

  // ---------------------------------------------------------------------------
  // Outil PNJ : périmètre des bourgs (centre et rayon), enregistré dans src/world/bourgs.json
  // bourg choisi : celui qu'on a choisi, sinon le plus proche de la caméra
  bourgChoisi() {
    const H = this.game.habitants;
    if (!H) return null;
    let b = this.bourgSel && H.bourg(this.bourgSel);
    if (!b) {
      const P = this.game.player.pos;
      b = [...H.bourgs].sort((u, v) => Math.hypot(u.x - P.x, u.z - P.z) - Math.hypot(v.x - P.x, v.z - P.z))[0];
      this.bourgSel = b?.id ?? null;
    }
    return b;
  }

  choisirBourg(id) {
    this.bourgSel = id;
    this.ui.majPnj?.();
  }

  // règle le bourg choisi ({ x, z, rayon }) ; nom : entrée de l'historique (sans nom : réglage en cours,
  // pas encore dans l'historique ni enregistré : le curseur du rayon pendant qu'on le tire)
  reglerBourg(vals, nom = null) {
    const H = this.game.habitants;
    const b = this.bourgChoisi();
    if (!b) return;
    const avant = this.bourgAvant || { x: b.x, z: b.z, rayon: b.rayon };
    H.regler(b.id, vals);
    if (!nom) {
      this.bourgAvant = avant;
      this.ui.majPnj?.(false);
      return;
    }
    this.bourgAvant = null;
    const apres = { x: b.x, z: b.z, rayon: b.rayon };
    if (avant.x !== apres.x || avant.z !== apres.z || avant.rayon !== apres.rayon) {
      this.pousser(nom, [{ t: 'bourg', id: b.id, avant, apres }]);
      H.enregistrer();
      this.game.audio?.pop(1.2);
    }
    this.ui.majPnj?.();
  }

  // vole au-dessus du centre du bourg choisi
  allerAuBourg() {
    const b = this.bourgChoisi();
    if (!b) return;
    const P = this.game.player.pos;
    P.set(b.x, groundAt(b.x, b.z).y + Math.max(12, b.rayon * 0.9), b.z + b.rayon * 0.6);
    this.vel.set(0, 0, 0);
    this.game.player.sync();
  }

  // outil Chemins : pinceau, ligne ou gomme
  modeChemin(m) {
    this.chemin.mode = m;
    this.ligneDebut = null;
    this.ui.majOutil();
  }

  // ---------------------------------------------------------------------------
  // Outil Chemins : pinceau (clic-glisser), gomme (clic droit), ligne (deux clics, enchaînables)
  caseSous(x, y) {
    this.rayon(x, y);
    const hit = pickGround(this._rc);
    if (!hit) return null;
    const s = this.chemin.taille;
    return [Math.floor(hit.x / s), Math.floor(hit.z / s)];
  }

  pointeurBas(e) {
    if (this.actif && this.outil === 'monde') return this.monde.pointeurBas(e);
    if (!this.actif || this.outil !== 'chemins' || this.game.ui.panelOpen) return;
    if (e.button !== 0 && e.button !== 2) return;
    const c = this.caseSous(e.clientX, e.clientY);
    if (!c) return;
    this.captureGlisser = true;
    const ch = this.chemin;
    if (ch.mode === 'ligne' && e.button === 0) {
      if (!this.ligneDebut) {
        this.ligneDebut = c;
        return;
      }
      const diff = this.game.chemins.peindre(ch.style, ch.taille, casesLigne(this.ligneDebut, c, ch.largeur));
      this.finirTrait(diff, 'Chemin (ligne)');
      // la ligne suivante part d'ici : un L se trace en trois clics
      this.ligneDebut = c;
      return;
    }
    if (ch.mode === 'ligne' && e.button === 2 && this.ligneDebut) {
      this.ligneDebut = null;
      return;
    }
    // gomme : outil Gomme (clic gauche) ou clic droit avec le pinceau
    this.trait = { efface: e.button === 2 || ch.mode === 'gomme', derniere: null, diff: [] };
    this.peindreVers(c);
  }

  pointeurBouge(e) {
    if (this.actif && this.outil === 'monde') return this.monde.pointeurBouge(e);
    if (!this.trait) return;
    const c = this.caseSous(e.clientX, e.clientY);
    if (c) this.peindreVers(c);
  }

  pointeurHaut() {
    this.captureGlisser = false;
    if (this.actif && this.outil === 'monde') return this.monde.pointeurHaut();
    if (!this.trait) return;
    const t = this.trait;
    this.trait = null;
    this.finirTrait(t.diff, t.efface ? 'Gomme' : 'Chemin');
  }

  // peint de la dernière case du trait à c (pas de trou quand la souris va vite)
  peindreVers(c) {
    const t = this.trait;
    const ch = this.chemin;
    if (t.derniere && t.derniere[0] === c[0] && t.derniere[1] === c[1]) return;
    const cases = t.derniere ? casesLigne(t.derniere, c, ch.largeur) : casesPinceau(c[0], c[1], ch.largeur);
    t.derniere = c;
    t.diff.push(...this.game.chemins.peindre(t.efface ? null : ch.style, ch.taille, cases));
    const P = this.game.player.pos;
    this.game.chemins.rafraichir(P.x, P.z);
  }

  finirTrait(diff, nom) {
    const C = this.game.chemins;
    const P = this.game.player.pos;
    C.rafraichir(P.x, P.z);
    if (!diff.length) return;
    C.enregistrer();
    this.game.audio?.pop(1.15);
    this.pousser(nom, [{ t: 'chemin', diff }]);
  }

  // ---------------------------------------------------------------------------
  // Manette : stick gauche voler, stick droit caméra (Gamepad.js), R2 / L2 monter / descendre, L3 turbo,
  // L1 / R1 vitesse, ✕ agir au centre de l'écran, □ supprimer, ◯ annuler, △ outil suivant
  manette(pad) {
    if (pad.trig.r > 0.25) pad.held.add('Space');
    if (pad.trig.l > 0.25) pad.held.add('KeyC');
    if (pad.pressed(BTN.L3)) pad.sprint = !pad.sprint;
    if (pad.pressed(BTN.L1)) this.regler({ vitesse: this.vitesse / 1.5 });
    if (pad.pressed(BTN.R1)) this.regler({ vitesse: this.vitesse * 1.5 });
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    if (pad.pressed(BTN.CROSS) || pad.pressed(BTN.SQUARE) || pad.pressed(BTN.CIRCLE) || pad.pressed(BTN.TRIANGLE)) {
      this.game.input.pointer.x = cx;
      this.game.input.pointer.y = cy;
    }
    const chemins = this.outil === 'chemins';
    // outil Chemins : ✕ peint (efface avec la gomme), □ efface
    const tamponner = (efface) => {
      const c = this.caseSous(cx, cy);
      if (c) this.finirTrait(this.game.chemins.peindre(efface ? null : this.chemin.style, this.chemin.taille, casesPinceau(c[0], c[1], this.chemin.largeur)), efface ? 'Gomme' : 'Chemin');
    };
    if (pad.pressed(BTN.CROSS)) {
      if (chemins) tamponner(this.chemin.mode === 'gomme');
      else if (this.outil === 'monde') this.monde.coup(cx, cy);
      else this.clic(cx, cy);
    }
    if (pad.pressed(BTN.SQUARE)) {
      if (chemins) tamponner(true);
      else if (this.outil === 'monde') this.monde.coup(cx, cy, -this.monde.sens);
      else this.supprimer();
    }
    if (pad.pressed(BTN.CIRCLE)) this.annuler();
    if (pad.pressed(BTN.TRIANGLE)) {
      const o = ['selection', 'pose', 'chemins', 'pnj', 'ciel', 'monde'];
      this.choisirOutil(o[(o.indexOf(this.outil) + 1) % o.length]);
    }
  }

  // ---------------------------------------------------------------------------
  // Chaque image : survol, cadres, curseur de chemins
  update(dt) {
    this.monde.suivre();
    if (!this.actif) return;
    const g = this.game;
    const ptr = g.input.pointer;
    this.majFaces(dt);
    if (this.outil === 'selection' && !this.port && !this.faces.actif) {
      this.tViser -= dt;
      if (this.tViser <= 0) {
        this.tViser = 0.1;
        this.survol = g.ui.panelOpen ? null : this.viser(ptr.x, ptr.y);
        this.ui.majSurvol();
      }
    } else this.survol = null;
    // la sélection suit sa cible (une pose déplacée change de boîte)
    const s = this.selection;
    if (s?.type === 'pose') s.box = g.poses.vues.get(s.id)?.box || null;
    if (s?.type === 'lieu' && s.rec.cache) this.selection = null;
    this.placerCadre(this.cadreSurvol, this.survol && !(s && memeCible(s, this.survol)) ? this.survol.box : null);
    this.placerCadre(this.cadreSel, this.selection?.box || null);
    if (this.outil === 'chemins' && !g.ui.panelOpen) {
      this.tCurseur = (this.tCurseur || 0) - dt;
      if (this.tCurseur <= 0) {
        this.tCurseur = 0.05;
        this.curseur = this.caseSous(ptr.x, ptr.y);
      }
      this.dessinerChemins();
    } else if (this.outil === 'pose') this.dessinerGrilleMur();
    else {
      this.grille.visible = false;
      this.apercu.visible = false;
    }
    this.dessinerPerimetres(this.outil === 'pnj' && !g.ui.panelOpen);
    if (this.outil === 'ciel') this.ciel.update(dt);
    if (this.outil === 'monde') this.monde.update(dt);
    // liste des habitants du bourg choisi (ils apparaissent après un déplacement du centre)
    if (this.outil === 'pnj') {
      this.tPnj = (this.tPnj || 0) - dt;
      if (this.tPnj <= 0) {
        this.tPnj = 1;
        this.ui.majPnj?.(false);
      }
    }
  }

  // outil PNJ : cercle du périmètre de chaque bourg proche, posé sur le relief (le bourg choisi en beurre)
  dessinerPerimetres(on) {
    this.perimetres.visible = this.perimetreSel.visible = on;
    if (!on) return;
    const H = this.game.habitants;
    const P = this.game.player.pos;
    const sel = this.bourgChoisi();
    const v = new THREE.Vector3();
    const N = 72;
    const cercle = (b, attr, k0) => {
      let k = k0;
      const pt = (a) => {
        const x = b.x + Math.cos(a) * b.rayon;
        const z = b.z + Math.sin(a) * b.rayon;
        this.local(x, Math.max(groundAt(x, z).y, 0) + 0.35, z, v);
        attr.setXYZ(k++, v.x, v.y, v.z);
      };
      for (let s = 0; s < N; s++) {
        pt((s / N) * Math.PI * 2);
        pt(((s + 1) / N) * Math.PI * 2);
      }
      // croix au centre
      const c = (dx, dz) => {
        this.local(b.x + dx, Math.max(groundAt(b.x + dx, b.z + dz).y, 0) + 0.35, b.z + dz, v);
        attr.setXYZ(k++, v.x, v.y, v.z);
      };
      c(-1.2, 0);
      c(1.2, 0);
      c(0, -1.2);
      c(0, 1.2);
      return k;
    };
    const pa = this.perimetres.geometry.attributes.position;
    let n = 0;
    for (const b of H?.bourgs || []) {
      if (b === sel || Math.hypot(b.x - P.x, b.z - P.z) > 600 || n + 2 * N + 4 > pa.count) continue;
      n = cercle(b, pa, n);
    }
    pa.needsUpdate = true;
    this.perimetres.geometry.setDrawRange(0, n);
    const pb = this.perimetreSel.geometry.attributes.position;
    const m = sel ? cercle(sel, pb, 0) : 0;
    pb.needsUpdate = true;
    this.perimetreSel.geometry.setDrawRange(0, m);
  }

  // point absolu → repère de la scène d'incrustation, courbure du monde comprise
  local(x, y, z, out) {
    const o = U.uCurveOrigin.value;
    const d = U.uCurveDir.value;
    const lx = x - ORIGIN.x;
    const lz = z - ORIGIN.z;
    const dx = lx - o.x;
    const dz = lz - o.z;
    const along = Math.max(dx * d.x + dz * d.y, 0);
    const side = dx * -d.y + dz * d.x;
    return out.set(lx, y - U.uCurvature.value * (along * along + U.uCurveSide.value * side * side), lz);
  }

  placerCadre(l, box) {
    l.visible = !!box;
    if (!box) return;
    const c = box.getCenter(new THREE.Vector3());
    const t = box.getSize(new THREE.Vector3());
    this.local(c.x, c.y, c.z, l.position);
    l.scale.set(Math.max(0.2, t.x + 0.15), Math.max(0.2, t.y + 0.15), Math.max(0.2, t.z + 0.15));
  }

  // grille de 11 × 11 cases autour du curseur, posée sur le relief ; aperçu du pinceau ou de la ligne
  dessinerChemins() {
    const c = this.curseur;
    this.grille.visible = this.apercu.visible = !!c;
    if (!c) return;
    const s = this.chemin.taille;
    const N = 11;
    const h = (N - 1) / 2;
    const v = new THREE.Vector3();
    const seg = (x0, z0, x1, z1, attr, k) => {
      this.local(x0, groundAt(x0, z0).y + 0.12, z0, v);
      attr.setXYZ(k, v.x, v.y, v.z);
      this.local(x1, groundAt(x1, z1).y + 0.12, z1, v);
      attr.setXYZ(k + 1, v.x, v.y, v.z);
    };
    const pa = this.grille.geometry.attributes.position;
    let n = 0;
    for (let a = 0; a <= N; a++) {
      for (let b = 0; b < N; b++) {
        const gx = (c[0] - h + a) * s;
        const gz0 = (c[1] - h + b) * s;
        seg(gx, gz0, gx, gz0 + s, pa, n);
        n += 2;
        const gz = (c[1] - h + a) * s;
        const gx0 = (c[0] - h + b) * s;
        seg(gx0, gz, gx0 + s, gz, pa, n);
        n += 2;
      }
    }
    pa.needsUpdate = true;
    this.grille.geometry.setDrawRange(0, n);
    // aperçu : contour des cases que le prochain clic touchera
    const ch = this.chemin;
    const cases = ch.mode === 'ligne' && this.ligneDebut ? casesLigne(this.ligneDebut, c, ch.largeur) : casesPinceau(c[0], c[1], ch.largeur);
    const pb = this.apercu.geometry.attributes.position;
    const max = Math.floor(pb.count / 8);
    const dans = new Set(cases.map(([i, j]) => cleCase(i, j)));
    let m = 0;
    for (const [i, j] of cases.slice(0, max)) {
      const x0 = i * s;
      const z0 = j * s;
      if (!dans.has(cleCase(i, j - 1))) {
        seg(x0, z0, x0 + s, z0, pb, m);
        m += 2;
      }
      if (!dans.has(cleCase(i + 1, j))) {
        seg(x0 + s, z0, x0 + s, z0 + s, pb, m);
        m += 2;
      }
      if (!dans.has(cleCase(i, j + 1))) {
        seg(x0, z0 + s, x0 + s, z0 + s, pb, m);
        m += 2;
      }
      if (!dans.has(cleCase(i - 1, j))) {
        seg(x0, z0, x0, z0 + s, pb, m);
        m += 2;
      }
    }
    pb.needsUpdate = true;
    this.apercu.geometry.setDrawRange(0, m);
    this.apercu.material.color.setHex(this.trait?.efface || ch.mode === 'gomme' ? COUL.gomme : COUL.pinceau);
  }

  cacherIncrustations() {
    this.cadreSurvol.visible = this.cadreSel.visible = this.grille.visible = this.apercu.visible = false;
    this.perimetres.visible = this.perimetreSel.visible = false;
    this.surFace.visible = this.selFace.visible = false;
    this.ciel.cacher();
  }
}

// maillage personnalisable de rang o d'un modèle posé (voir gameplay/faces.js : maillages)
function faceMaillage(obj, o) {
  let k = 0;
  let out = null;
  obj.traverse((m) => {
    if (out || !m.isMesh || m.userData.faces || !m.geometry?.attributes?.color || !m.geometry.attributes.aId) return;
    if (k++ === o) out = m;
  });
  return out;
}

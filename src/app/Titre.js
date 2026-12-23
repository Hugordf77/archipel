// Écran-titre (menu de démarrage), refait le 22/12/2026 d'après l'idée de l'utilisateur : l'enfant est adossé au vieux
// chêne le plus proche de l'endroit où la partie s'est arrêtée ; « Continuer l'aventure », et il se relève pendant que la
// caméra passe derrière lui : on joue, sans écran de chargement ni coupure. Thème au piano (src/audio/pianoTitre.js).
//
// C'est le vrai jeu qui tourne derrière le menu (Game.frame), pas un décor : seuls s'arrêtent les commandes, le golem, les
// découvertes, les collectes et la sauvegarde de la position. Le nom du jeu et le menu s'affichent d'abord sur fond noir ;
// le noir se lève quand l'arbre est là et que l'image est fluide.
// Aucun chêne à portée : il attend assis là où il est. Impossible aussi (en mer, dans une maison) : le fond reste noir et
// la partie s'ouvre derrière l'écran de chargement, comme une nouvelle partie.
//
// Logique pure : ui/titreLogic.js (menu), ui/titrePlan.js (caméra), world/chenes/adossoir.js (place au pied de l'arbre),
// entities/locomotion/adosse.js (pose et relevé) ; habillage : ui/titreScreen.js.
import * as THREE from 'three';
import { BTN } from '../core/Gamepad.js';
import { writeSave } from '../core/db.js';
import { EcranTitre } from '../ui/titreScreen.js';
import { cacherChargement, imageFluide, montrerChargement } from '../ui/chargement.js';
import { etatNouvellePartie, creerMenu, eveiller, deplacer, choisir, valider, retour, entreesVisibles } from '../ui/titreLogic.js';

import { ASSIS, planTitre, viser, noterVue, DUREE_PLAN } from '../ui/titrePlan.js';
import { chenesProches, choisirPlace, COTES } from '../world/chenes/adossoir.js';
import { DUREE as DUREE_LEVER, JAMBES } from '../entities/locomotion/adosse.js';
import { groundAt, waterDepth, solCharge, setGroundRef, obstacleAt, obstaclesProches } from '../world/navigation.js';

const RETARD = 0.3; // s : la caméra part la première
const LOIN = 9; // m : passé cette distance de l'arbre, la caméra reprend peu à peu son recul habituel
const SANS_TITRE = 'archipel:sans-titre';

// Le titre est-il à passer ? ?titre=0 dans l'adresse (outils, captures), ou une nouvelle partie qui
// vient de recharger la page (une seule fois)
export function titreAPasser() {
  if (new URLSearchParams(location.search).get('titre') === '0') return true;
  try {
    if (sessionStorage.getItem(SANS_TITRE)) {
      sessionStorage.removeItem(SANS_TITRE);
      return true;
    }
  } catch {
    /* stockage de session indisponible */
  }
  return false;
}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const HAUT = new Set(['ArrowUp', 'KeyW', 'Numpad8']);
const BAS = new Set(['ArrowDown', 'KeyS', 'Numpad2']);
const VALIDER = new Set(['Enter', 'NumpadEnter', 'Space']);
const RETOUR = new Set(['Escape', 'Backspace']);
const MODIFS = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock', 'Tab']);

export class Titre {
  constructor(game, { sauvegarde = false } = {}) {
    this.game = game;
    this.menu = creerMenu({ sauvegarde });
    this.actif = true;
    this.minuteries = [];
    this.t = 0;
    this.place = null; // où il est assis ; null : fond noir
    this.montre = false; // le noir est levé
    this.depart = -1; // s depuis « Continuer », −1 avant
    this.plan = { point: new THREE.Vector3(), vel: new THREE.Vector3(), vif: 30, roulis: 0, sol: (x, z) => groundAt(x, z).y + waterDepth(x, z) };
  }

  // Avant le préchargement : la musique du jeu et son interface (heure, minicarte, barre rapide…) attendent la partie
  preparer() {
    this.game.audio.retenirMusique();
    this.game.uiRoot.dataset.titre = '1';
  }

  // Après le préchargement, l'écran de chargement s'efface : le nom apparaît, puis l'invite
  ouvrir() {
    this.ecran = new EcranTitre(this.game.uiRoot, {
      onAppui: () => this.appliquer(eveiller(this.menu)),
      onSurvol: (i) => this.appliquer(choisir(this.menu, i)),
      onChoix: (i) => {
        this.appliquer(choisir(this.menu, i), true);
        this.appliquer(valider(this.menu));
      },
    });
    this.ecran.majMenu(entreesVisibles(this.menu), this.menu.curseur);
    this.plus(() => this.ecran.montrerLogo(), 150);
    this.plus(() => {
      if (this.menu.etape === 'intro') this.appliquer({ ...this.menu, etape: 'attente', action: null });
    }, 1300);
    this.pret = this.installer().catch((e) => {
      console.warn('[titre]', e);
      this.quitterScene();
    });
  }

  // ---------------------------------------------------------------------------
  // Scène : l'enfant au pied de son arbre
  async installer() {
    const g = this.game;
    // les chênes sont lus à part ; sans eux, il s'assied sur place
    await Promise.race([g.chenes?.pret, attendre(9000)]);
    if (!this.actif || this.menu.etape === 'depart') return;
    this.place = this.trouver();
    if (!this.place) return;
    const r = g.rig;
    this.vue = { yaw: r.yaw, pitch: r.pitch, distance: r.distance };
    g.islands.decouvrir = false;
    g.character.adosse = { u: 0, pente: this.place.pente, assise: this.place.assise || 0 };
    g.player.adosser(this.place);
    this.cadrer(0);
    // d'emblée au bon endroit, sans glissement
    r.cur.yaw = this.plan.yaw;
    r.cur.pitch = this.plan.pitch;
    r.cur.distance = this.plan.dist;
    r.focus.copy(this.plan.point);
    r.sceneK = 1;
    // les premières images compilent les shaders, sous le noir
    await imageFluide({ suite: 8, seuil: 120, max: 7000 });
    if (!this.actif || !this.place) return;
    this.montre = true;
    this.ecran.montrerMonde();
  }

  trouver() {
    const g = this.game;
    const P = g.player.pos;
    if (!solCharge(P.x, P.z) || g.poses?.salleA(P.x, P.y, P.z)) return null;
    setGroundRef(P.y + 1);
    const sol = (x, z) => (solCharge(x, z) ? groundAt(x, z).y : NaN);
    const troncs = new Set();
    const autour = (x, z) => {
      for (let i = 0; i < 9; i++) {
        const a = (i * Math.PI) / 4;
        const d = i ? 10 : 0;
        for (const o of obstaclesProches(x + Math.sin(a) * d, z + Math.cos(a) * d, 6)) troncs.add(o);
      }
      for (const o of g.chenes?.obstacles || []) if (Math.hypot(o.x - x, o.z - z) < 40) troncs.add(o);
    };
    const M = {
      sol,
      libre: (x, z) => waterDepth(x, z) < 0.02 && !obstacleAt(x, z, 0.32) && Math.abs(sol(x, z) - P.y) < 25,
      vue: (p) => {
        troncs.clear();
        autour(p.x, p.z);
        return noterVue(p, { sol, troncs: [...troncs], arbre: M.arbre });
      },
    };
    for (const a of chenesProches(g.chenes?.arbres || [], P)) {
      if (!a.pose && !g.chenes.poser(a)) continue;
      if (a.noye) continue;
      M.arbre = a.obstacle;
      const place = choisirPlace([a], M, { jambes: JAMBES });
      if (place) return place;
    }
    // pas d'arbre : assis sur place, tourné du côté le plus ouvert
    M.arbre = null;
    let mieux = null;
    if (M.libre(P.x, P.z)) {
      for (const [az] of COTES) {
        const p = { x: P.x, y: sol(P.x, P.z), z: P.z, cap: az, pente: 0.1, assise: sol(P.x - Math.sin(az) * JAMBES, P.z - Math.cos(az) * JAMBES) - sol(P.x, P.z) };
        p.note = Math.abs(p.assise) < 0.2 ? M.vue(p) : -Infinity;
        if (p.note > (mieux?.note ?? -Infinity)) mieux = p;
      }
    }
    return mieux;
  }

  // plan de caméra à l'instant u du départ (0 : titre), donné à CameraRig
  cadrer(u) {
    const g = this.game;
    const P = planTitre(u, this.t, g.camera.aspect);
    const p = g.player.pos;
    const v = viser({ x: p.x, y: p.y, z: p.z, cap: this.place.cap }, P);
    // angle continu, pour le ressort de la caméra
    const S = Object.assign(this.plan, { yaw: v.yaw, pitch: P.pitch, dist: P.dist, champ: P.champ, leve: P.leve });
    S.point.set(v.vise.x, v.vise.y, v.vise.z);
    S.vel.copy(g.player.vel);
    g.rig.scene = S;
  }

  // herbe et fleurs couchées autour de lui et vers la caméra (Game.updateGrass) ; elles se relèvent quand il se lève
  coucher(add) {
    if (!this.place) return;
    const p = this.game.player.pos;
    const s = 1 - Math.max(0, Math.min(1, this.depart / DUREE_PLAN));
    const yaw = this.place.cap + ASSIS.az;
    for (const [d, r] of [[0.6, 1.5], [1.7, 1.5], [2.8, 1.3]]) add(p.x + Math.sin(yaw) * d, p.z + Math.cos(yaw) * d, r, s);
  }

  // la scène est retirée : le joueur retrouve sa place, la caméra son cadrage
  quitterScene() {
    const g = this.game;
    if (!this.place) return;
    this.place = null;
    g.player.relever();
    g.rig.scene = null;
    g.rig.sceneK = 0;
    Object.assign(g.rig, this.vue);
    Object.assign(g.rig.cur, this.vue);
    g.poserJoueur();
    g.islands.decouvrir = true;
  }

  plus(fn, ms) {
    this.minuteries.push(setTimeout(fn, ms));
  }

  // nouvel état du menu : sons, actions, affichage
  appliquer(m, silencieux = false) {
    this.menu = m;
    const g = this.game;
    const a = m.action;
    if (a === 'eveil') {
      // premier geste : le son peut naître (règle des navigateurs), le thème commence
      g.audio.resume();
      g.audio.jouerTheme();
      this.ecran.montrerLogo();
    } else if (a === 'curseur' && !silencieux) g.audio.menu('tick');
    else if (a === 'confirmer') g.audio.menu('open');
    else if (a === 'annuler') g.audio.menu('close');
    else if (a === 'options') {
      g.audio.menu('open');
      g.openSettings();
    } else if (a === 'continuer' || a === 'nouvelle') {
      g.audio.menu('open');
      this.partir(a);
    }
    this.ecran.etape(m.etape);
    this.ecran.majMenu(entreesVisibles(m), m.curseur);
  }

  // ---------------------------------------------------------------------------
  // Entrées
  touche(code, e) {
    // raccourcis du navigateur (F5, F12, ⌘R…) : laissés passer
    if (e.metaKey || e.ctrlKey || e.altKey || /^F\d+$/.test(code)) return false;
    const m = this.menu;
    if (m.etape === 'intro' || m.etape === 'attente') {
      if (MODIFS.has(code)) return false;
      this.appliquer(eveiller(m));
      return true;
    }
    if (m.etape !== 'menu' && m.etape !== 'confirmer') return true;
    if (HAUT.has(code)) this.appliquer(deplacer(m, -1));
    else if (BAS.has(code)) this.appliquer(deplacer(m, 1));
    else if (VALIDER.has(code)) {
      if (!e.repeat) this.appliquer(valider(m));
    } else if (RETOUR.has(code)) this.appliquer(retour(m));
    // la partie n'a pas commencé : aucune touche ne parvient au jeu
    return true;
  }

  // manette (Gamepad.dispatch, quand aucun panneau n'est ouvert)
  manette(pad, dt) {
    const m = this.menu;
    if (m.etape === 'intro' || m.etape === 'attente') {
      for (let b = 0; b <= BTN.TOUCHPAD; b++) {
        if (pad.pressed(b)) {
          this.appliquer(eveiller(m));
          return;
        }
      }
      return;
    }
    if (m.etape !== 'menu' && m.etape !== 'confirmer') return;
    let d = pad.pressed(BTN.UP) ? -1 : pad.pressed(BTN.DOWN) ? 1 : 0;
    if (!d) {
      const s = pad.stickNav(dt);
      if (s && s[1]) d = s[1];
    }
    if (d) this.appliquer(deplacer(this.menu, d));
    if (pad.pressed(BTN.CROSS)) {
      pad.rumble(0.08, 0.2, 40);
      this.appliquer(valider(this.menu));
    } else if (pad.pressed(BTN.CIRCLE)) this.appliquer(retour(this.menu));
  }

  // ---------------------------------------------------------------------------
  // Avant chaque image (Game.frame) ; rend faux tant que le fond est noir : rien à calculer ni à dessiner
  frame(dt) {
    const g = this.game;
    g.pad.poll(dt);
    // panneau des réglages refermé : retour au menu
    if (this.menu.etape === 'options' && !g.ui.panelOpen) this.appliquer(retour(this.menu));
    if (!this.place) return false;
    this.t += dt;
    if (this.depart >= 0) this.depart += dt;
    g.character.adosse.u = Math.min(1, Math.max(0, (this.depart - RETARD) / DUREE_LEVER));
    this.cadrer(this.depart / DUREE_PLAN);
    // debout : il est à nous, la caméra finit son mouvement
    if (g.character.adosse.u >= 1) this.jouer();
    return true;
  }

  // il est debout : la partie commence dans la même image
  jouer() {
    const g = this.game;
    g.player.relever();
    g.islands.decouvrir = true;
    const { x, z } = g.player.pos;
    const r = g.rig;
    let u = this.depart / DUREE_PLAN;
    let garde = null; // cadrage laissé par le titre, tant que le joueur n'y touche pas
    const suite = (dt) => {
      if (g.airRide.riding || g.sailing.aboard || (garde && (r.pitch !== garde.pitch || r.distance !== garde.distance))) return finir();
      if (!garde) {
        u += dt / DUREE_PLAN;
        if (u < 1 && r.yaw === yaw) return this.cadrer(u);
        // la caméra du jeu repart de l'angle et de la distance atteints ; un geste du joueur l'interrompt
        const geste = r.yaw - yaw;
        r.scene = null;
        r.sceneK = 0;
        r.yaw = r.cur.yaw + geste;
        r.distance = Math.max(r.limits.minDist, r.cur.distance);
        r.pitch = r.cur.pitch;
      } else if (Math.hypot(g.player.pos.x - x, g.player.pos.z - z) > LOIN) {
        r.pitch += (g.defaultCam.pitch - r.pitch) * damp(0.5, dt);
        r.distance += (g.defaultCam.dist - r.distance) * damp(0.5, dt);
        if (Math.abs(g.defaultCam.pitch - r.pitch) < 0.01) return finir();
      }
      garde = { pitch: r.pitch, distance: r.distance };
    };
    const yaw = r.yaw;
    const finir = () => {
      if (r.scene === this.plan) r.scene = null;
      g.updateHooks.splice(g.updateHooks.indexOf(suite), 1);
    };
    (g.updateHooks ||= []).push(suite);
    this.terminer(false, 4);
  }

  // ---------------------------------------------------------------------------
  // Départ
  async partir(mode) {
    const g = this.game;
    for (const id of this.minuteries) clearTimeout(id);
    const efface = mode === 'nouvelle' && this.menu.sauvegarde;
    g.audio.arreterTheme(efface ? 1.2 : 3);
    this.ecran.fermer();
    if (mode === 'continuer') {
      // scène encore sous le noir : l'emblème attend avec nous, puis on assiste au réveil
      if (!this.montre) {
        montrerChargement();
        await this.pret;
        cacherChargement();
      }
      if (this.place) {
        this.depart = 0;
        return;
      }
    }
    montrerChargement();
    await attendre(600);
    if (efface) {
      // nouvelle partie à la place de l'ancienne : monde vierge, réglages gardés ; la page recharge
      // et passe le titre une fois
      g.skipSave = true;
      await writeSave(etatNouvellePartie(g.state));
      try {
        sessionStorage.setItem(SANS_TITRE, '1');
      } catch {
        /* stockage de session indisponible : le titre s'affichera de nouveau */
      }
      location.reload();
      return;
    }
    this.quitterScene();
    await this.terminer(true);
  }

  // la partie commence ; avecChargement : derrière l'écran de chargement, levé quand l'image est fluide ; sinon, la
  // musique du jeu entre en `fondu` secondes
  async terminer(avecChargement, fondu = 0) {
    const g = this.game;
    this.menu = { ...this.menu, etape: 'depart', action: null };
    for (const id of this.minuteries) clearTimeout(id);
    delete g.uiRoot.dataset.titre;
    // l'interface du jeu apparaît en douceur
    if (fondu) {
      g.uiRoot.classList.add('entree');
      setTimeout(() => g.uiRoot.classList.remove('entree'), 1200);
    }
    g.input.taps.clear();
    this.actif = false;
    this.ecran?.detruire();
    g.titre = null;
    g.demarrerPartie();
    if (!avecChargement) {
      g.audio.libererMusique(fondu);
      return;
    }
    await Promise.all([imageFluide(), attendre(700)]);
    cacherChargement();
    g.audio.libererMusique(4);
  }

  // outils de développement : la partie commence tout de suite, sans chargement ni thème
  passer() {
    if (!this.actif || this.menu.etape === 'depart') return;
    this.game.audio.arreterTheme(0.1);
    this.quitterScene();
    this.terminer(false);
  }
}

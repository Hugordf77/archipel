// Écran-titre (menu de démarrage) : fond noir, l'emblème, le nom du jeu, « Appuyez sur une touche », puis le menu
// (Continuer si une partie existe, Nouvelle partie, Options), au clavier, à la souris et à la manette ; thème au piano
// en boucle (src/audio/pianoTitre.js). Refait simple le 22/12/2026, à la demande de l'utilisateur : la scène 3D à l'aube
// et ses quatre plans de caméra sont retirés (dernière version : commit 272222c).
//
// Pendant le titre, la partie n'avance pas et rien n'est dessiné : ni sauvegarde, ni découverte d'île. Le héros est déjà à
// sa place ; au lancement, l'écran de chargement (ui/chargement.js) couvre les premières images.
// Logique pure : src/ui/titreLogic.js ; habillage : src/ui/titreScreen.js.
import { BTN } from '../core/Gamepad.js';
import { writeSave } from '../core/db.js';
import { EcranTitre } from '../ui/titreScreen.js';
import { cacherChargement, imageFluide, montrerChargement } from '../ui/chargement.js';
import { etatNouvellePartie, creerMenu, eveiller, deplacer, choisir, valider, retour, entreesVisibles } from '../ui/titreLogic.js';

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
  // Image du titre (appelée par Game.frame à la place de la boucle de jeu) : le fond est noir, rien à dessiner
  frame(dt) {
    const g = this.game;
    g.pad.poll(dt);
    // panneau des réglages refermé : retour au menu
    if (this.menu.etape === 'options' && !g.ui.panelOpen) this.appliquer(retour(this.menu));
  }

  // ---------------------------------------------------------------------------
  // Départ
  async partir(mode) {
    const g = this.game;
    for (const id of this.minuteries) clearTimeout(id);
    const efface = mode === 'nouvelle' && this.menu.sauvegarde;
    g.audio.arreterTheme(efface ? 1.2 : 3);
    this.ecran.fermer();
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
    await this.terminer(true);
  }

  // la partie commence ; avecChargement : derrière l'écran de chargement, levé quand l'image est fluide
  async terminer(avecChargement) {
    const g = this.game;
    this.menu = { ...this.menu, etape: 'depart', action: null };
    for (const id of this.minuteries) clearTimeout(id);
    delete g.uiRoot.dataset.titre;
    g.input.taps.clear();
    this.actif = false;
    this.ecran?.detruire();
    g.titre = null;
    g.demarrerPartie();
    if (!avecChargement) {
      g.audio.libererMusique(0);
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
    this.terminer(false);
  }
}

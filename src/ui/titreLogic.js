// Écran-titre, logique pure (tests/titre.test.js) : le menu.
// L'orchestration vit dans src/app/Titre.js, l'habillage dans src/ui/titreScreen.js.
import { createDefaultState } from '../core/state.js';

// ---------------------------------------------------------------------------
// Menu. Étapes : intro (le titre apparaît) → attente (« Appuyez sur une touche ») → menu ; confirmer
// (nouvelle partie alors qu'une partie existe) ; options (panneau des réglages ouvert) ; depart.
export const LIBELLES = {
  continuer: 'Continuer l’aventure',
  nouvelle: 'Nouvelle partie',
  options: 'Options',
  recommencer: 'Tout effacer et recommencer',
  annuler: 'Annuler',
};

export function entreesMenu(sauvegarde) {
  return sauvegarde ? ['continuer', 'nouvelle', 'options'] : ['nouvelle', 'options'];
}

export function creerMenu({ sauvegarde = false } = {}) {
  return { etape: 'intro', sauvegarde, entrees: entreesMenu(sauvegarde), curseur: 0, action: null };
}

// entrées affichées à l'étape courante
export function entreesVisibles(m) {
  return m.etape === 'confirmer' ? ['recommencer', 'annuler'] : m.entrees;
}

// premier appui (touche, clic, bouton) : le menu s'ouvre
export function eveiller(m) {
  if (m.etape !== 'intro' && m.etape !== 'attente') return { ...m, action: null };
  return { ...m, etape: 'menu', curseur: 0, action: 'eveil' };
}

export function deplacer(m, d) {
  if (m.etape !== 'menu' && m.etape !== 'confirmer') return { ...m, action: null };
  const n = entreesVisibles(m).length;
  return { ...m, curseur: (m.curseur + d + n) % n, action: 'curseur' };
}

// curseur posé sur une entrée (survol de la souris)
export function choisir(m, i) {
  if (m.etape !== 'menu' && m.etape !== 'confirmer') return { ...m, action: null };
  const n = entreesVisibles(m).length;
  const c = Math.max(0, Math.min(n - 1, i));
  return { ...m, curseur: c, action: c === m.curseur ? null : 'curseur' };
}

// valider l'entrée sous le curseur ; action : 'eveil' | 'continuer' | 'nouvelle' | 'options' |
// 'confirmer' | 'annuler'
export function valider(m) {
  if (m.etape === 'intro' || m.etape === 'attente') return eveiller(m);
  if (m.etape === 'menu') {
    const id = m.entrees[m.curseur];
    // une partie existe : on demande avant de l'effacer (Annuler sous le curseur)
    if (id === 'nouvelle' && m.sauvegarde) return { ...m, etape: 'confirmer', curseur: 1, action: 'confirmer' };
    if (id === 'options') return { ...m, etape: 'options', action: 'options' };
    return { ...m, etape: 'depart', action: id };
  }
  if (m.etape === 'confirmer') {
    if (m.curseur === 0) return { ...m, etape: 'depart', action: 'nouvelle' };
    return retour(m);
  }
  return { ...m, action: null };
}

// retour (Échap, ◯) : de la confirmation au menu, des options au menu
export function retour(m) {
  if (m.etape === 'confirmer') return { ...m, etape: 'menu', curseur: m.entrees.indexOf('nouvelle'), action: 'annuler' };
  if (m.etape === 'options') return { ...m, etape: 'menu', curseur: m.entrees.indexOf('options'), action: 'annuler' };
  return { ...m, action: null };
}

// Nouvelle partie à la place d'une partie existante : monde vierge, réglages du joueur gardés (volumes,
// qualité, commandes)
export function etatNouvellePartie(ancien) {
  const neuf = createDefaultState();
  if (ancien?.settings) neuf.settings = JSON.parse(JSON.stringify(ancien.settings));
  return neuf;
}

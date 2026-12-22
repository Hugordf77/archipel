// Sous-titre de ce que dit le personnage : du texte écrit en bas de l'image, sans bulle ni cadre. Le texte d'origine en
// petit, la traduction dessous. Il s'affiche même quand le son est coupé.
import { h } from './dom.js';

export class SousTitre {
  constructor() {
    this.origine = h('div', { class: 'sous-titre-origine', lang: 'ja' });
    this.texte = h('div', { class: 'sous-titre-texte' });
    this.el = h('div', { class: 'sous-titre', role: 'status', 'aria-live': 'polite' }, this.origine, this.texte);
  }

  montrer({ ja, fr }) {
    this.origine.textContent = ja;
    this.texte.textContent = fr;
    this.el.classList.add('on');
  }

  // le texte reste en place pendant qu'il s'efface
  cacher() {
    this.el.classList.remove('on');
  }
}

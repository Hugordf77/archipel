// Barre de vie de l'ennemi qu'on affronte, en bas de l'image : une gouttière d'argent entre deux cornes, un grenat couché dedans,
// de la même matière que la jauge de cœurs (coeurs.js, dont elle reprend l'argent). Elle paraît quand le combat commence. Chaque
// coup en retire un morceau, qui reste pâle un instant puis fond : on voit ce qu'on vient d'ôter. Le losange marque la mi-vie, où il
// change de visage. Rien n'est écrit dans la page tant que rien ne bouge.
import { h } from './dom.js';

const G = 46; // bords du grenat dans la boîte de dessin
const D = 594;
const TIENT = 0.5; // s : le morceau perdu reste
const FOND = 0.55; // part de la barre qui fond par seconde
const CORNE = 'M58 21C36 22 17 17 9 1C5 21 17 41 58 39Z';
const CADRE = 'M44 20H596L608 30L596 40H44L32 30Z';
const CREUX = 'M48 24H592L600 30L592 36H48L40 30Z';

const SVG = `<svg viewBox="0 0 640 46" aria-hidden="true">
<defs>
<clipPath id="ennemi-creux"><path d="${CREUX}"/></clipPath>
<linearGradient id="ennemi-grenat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6a62"/><stop offset=".3" stop-color="#d3202f"/><stop offset="1" stop-color="#6d0a22"/></linearGradient>
<linearGradient id="ennemi-argent" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf6"/><stop offset=".45" stop-color="#cfc6da"/><stop offset="1" stop-color="#857a97"/></linearGradient>
<linearGradient id="ennemi-corne" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#857a97"/><stop offset=".5" stop-color="#d8cfe2"/><stop offset="1" stop-color="#fffdf6"/></linearGradient>
</defs>
<g class="ennemi-encre"><path d="${CORNE}"/><path d="${CORNE}" transform="matrix(-1 0 0 1 640 0)"/><path d="${CADRE}"/></g>
<path d="${CORNE}" fill="url(#ennemi-corne)"/><path d="${CORNE}" fill="url(#ennemi-corne)" transform="matrix(-1 0 0 1 640 0)"/>
<path d="${CADRE}" fill="url(#ennemi-argent)"/>
<path d="${CREUX}" fill="#3d3049"/>
<g clip-path="url(#ennemi-creux)">
<rect class="ennemi-perdu" x="36" y="22" height="16" width="568" fill="#ffe3b3"/>
<rect class="ennemi-vie" x="36" y="22" height="16" width="568" fill="url(#ennemi-grenat)"/>
<rect class="ennemi-reflet" x="36" y="25.2" height="1.8" width="568" fill="#fff" opacity=".5"/>
<path d="M36 22H604V25H36Z" fill="#3d3049" opacity=".45"/>
</g>
<path class="ennemi-mi" d="M320 17L327 30L320 43L313 30Z"/>
</svg>`;

export class BarreEnnemi {
  constructor() {
    this.nom = h('div', { class: 'ennemi-nom' });
    const dessin = h('div', { class: 'ennemi-dessin' });
    dessin.innerHTML = SVG;
    this.el = h('div', { class: 'hud ennemi', role: 'img' }, this.nom, dessin);
    this.rects = ['vie', 'reflet', 'perdu'].map((n) => dessin.querySelector(`.ennemi-${n}`));
    this.vie = this.perdu = 1; // parts affichées
    this.attend = 0;
    this.on = false;
  }

  largeur(r, k) {
    r.setAttribute('width', String(k <= 0 ? 0 : +(G - 36 + (D - G) * k + (k >= 1 ? 10 : 0)).toFixed(1)));
  }

  montrer(oui) {
    if (oui === this.on) return;
    this.on = oui;
    this.el.classList.toggle('on', oui);
  }

  // e : l'ennemi (entities/buffle/Buffle.js) : { nom, vie (0 à 1), colere, enCombat, mortDepuis (s) }
  suivre(e, dt, permis = true) {
    const vif = permis && !!e?.enCombat;
    const fin = permis && this.on && e?.mortDepuis > 0 && e.mortDepuis < 2.2;
    this.montrer(vif || fin);
    if (!e?.cerveau || (!this.on && this.vie === e.vie && this.perdu === e.vie)) return;
    if (this.titre !== e.nom) this.nom.textContent = this.titre = e.nom;
    const v = e.vie;
    if (v !== this.vie) {
      const perte = v < this.vie && this.on;
      if (perte) {
        this.attend = TIENT;
        this.el.classList.remove('coup');
        void this.el.offsetWidth;
        this.el.classList.add('coup');
      } else this.perdu = v; // il a guéri, loin de nous
      this.vie = v;
      this.largeur(this.rects[0], v);
      this.largeur(this.rects[1], v);
      this.largeur(this.rects[2], this.perdu);
      this.el.classList.toggle('bas', v > 0 && v <= 0.2);
      this.el.setAttribute('aria-label', `${e.nom} : ${Math.ceil(v * 100)} % de vie`);
    }
    if (this.colere !== e.colere) this.el.classList.toggle('colere', (this.colere = e.colere));
    if (this.perdu > v) {
      this.attend -= dt;
      if (this.attend <= 0) {
        this.perdu = Math.max(v, this.perdu - FOND * dt * (0.35 + 2 * (this.perdu - v)));
        this.largeur(this.rects[2], this.perdu);
      }
    }
  }
}

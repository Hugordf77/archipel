// Roulette d'armes (18/12/2026) : huit cases en cercle au milieu de l'écran, le monde ralenti derrière.
//   Clavier  Tab maintenu ouvre ; la souris, ZQSD ou les flèches visent ; relâcher Tab prend l'arme visée. Un appui
//            bref sur Tab la laisse ouverte : un clic, Entrée, E ou Tab prend, Échap ou un clic au centre annule.
//   Manette  L1 maintenu ouvre (un appui bref garde l'objet précédent de la barre rapide) ; un stick vise ;
//            relâcher L1 ou ✕ prend, ◯ annule.
// Le catalogue et la case visée par une direction sont dans gameplay/armes.js ; Game.choisirArme applique le choix.
import { h } from './dom.js';
import { ARMES, CASES, arme, armeEnCase, caseVisee, angleCase } from '../gameplay/armes.js';

// Portraits des armes : le vrai modèle du jeu rendu détouré (fond transparent) ; une arme sans portrait prend son
// icône dessinée. L'épée : public/modeles/epee.glb rendu par scripts/modeles/epee/blender/icone.py (18/12/2026).
const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
export const IMAGES_ARMES = {
  epee: `${BASE}textures/interface/arme-epee.png`,
  hache: `${BASE}textures/interface/arme-hache.png`,
  bouclier: `${BASE}textures/interface/arme-bouclier.png`, // scripts/modeles/bouclier/blender/bouclier.py, icone.py … expo=-2.5 // scripts/modeles/hache/blender/hache.py, puis icone.py … tete expo=-2.5
};
const T_IMAGE = 88; // côté du portrait dans la figure (boîte de 400)

// icônes dessinées pour la roulette (boîte de 32), dans le style de ui/icons.js
export const ICONES_ARMES = {
  epee: `<g transform="rotate(45 16 16)">
    <path d="M16 2.2l2.3 3.1v13.9h-4.6V5.3z" fill="#eef2f5" stroke="#66778a" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M17.2 6.5l-.6 1.3.7.9" stroke="#66778a" stroke-width="0.9" fill="none"/>
    <rect x="14.6" y="9.2" width="2.8" height="6.2" rx="0.9" fill="#7cc08f" stroke="#4f8a62" stroke-width="0.9"/>
    <rect x="9.2" y="19.1" width="13.6" height="2.8" rx="1.4" fill="#c49465" stroke="#7a5236" stroke-width="1.2"/>
    <rect x="14.6" y="21.9" width="2.8" height="5.2" rx="0.6" fill="#8a5a3a" stroke="#5e3b25" stroke-width="0.9"/>
    <circle cx="16" cy="28.4" r="2" fill="#f2a93b" stroke="#a8641e" stroke-width="1"/>
  </g>`,
  hache: `<g stroke="#3a3640" stroke-width="1.2" stroke-linejoin="round">
    <path d="M15 6h2v22h-2z" fill="#8a5a36"/>
    <path d="M17 7c5-2 9 0 10 5-1 5-5 7-10 5z" fill="#c9ced6"/>
    <path d="M15 7c-5-2-9 0-10 5 1 5 5 7 10 5z" fill="#c9ced6"/>
  </g>`,
  bouclier: `<g stroke="#3a3640" stroke-width="1.2"><circle cx="16" cy="16" r="12" fill="#8a5a36"/><circle cx="16" cy="16" r="3.5" fill="#9aa0a8"/></g>`,
  mains: `<g fill="#e9d8c8" stroke="#6d5446" stroke-width="1.35" stroke-linejoin="round">
    <rect x="5.2" y="13.6" width="3.4" height="9.5" rx="1.7" transform="rotate(-38 6.9 18.4)"/>
    <rect x="9.6" y="6.4" width="3.4" height="12" rx="1.7"/>
    <rect x="13.3" y="4.3" width="3.4" height="13" rx="1.7"/>
    <rect x="17" y="5.3" width="3.4" height="12.5" rx="1.7"/>
    <rect x="20.7" y="8.3" width="3.2" height="10.5" rx="1.6"/>
    <path d="M9.6 14.6h14.3v5.6c0 4.3-3.1 7.6-7.2 7.6s-7.1-3.3-7.1-7.6z"/>
  </g>`,
};

const C = 200; // centre de la figure (boîte de 400)
const R_IN = 80;
const R_OUT = 184;
const R_ICONE = 132;
const ECART = 0.035; // jour entre deux cases (radians)
const xy = (r, a) => [C + r * Math.sin(a), C - r * Math.cos(a)];
const pt = (r, a) => xy(r, a).map((v) => v.toFixed(2)).join(' ');

function secteur(i) {
  const pas = (Math.PI * 2) / CASES;
  const a0 = angleCase(i) - pas / 2 + ECART;
  const a1 = angleCase(i) + pas / 2 - ECART;
  return `M${pt(R_OUT, a0)}A${R_OUT} ${R_OUT} 0 0 1 ${pt(R_OUT, a1)}L${pt(R_IN, a1)}A${R_IN} ${R_IN} 0 0 0 ${pt(R_IN, a0)}Z`;
}

function figure() {
  let s = `<svg class="roulette-figure" viewBox="0 0 400 400" aria-hidden="true">
    <circle cx="${C}" cy="${C}" r="${R_OUT + 10}" class="roulette-anneau"/>`;
  for (let i = 0; i < CASES; i++) {
    const a = armeEnCase(i);
    const [x, y] = xy(R_ICONE, angleCase(i));
    const [tx, ty] = xy(R_OUT - 15, angleCase(i));
    s += `<g class="roulette-case${a ? '' : ' vide'}" data-case="${i}">
      <path d="${secteur(i)}"/>
      <g class="roulette-icone" data-pos="${x.toFixed(2)} ${y.toFixed(2)}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})">
        ${!a ? '<circle r="13" class="roulette-trou"/>'
    : IMAGES_ARMES[a.id] ? `<image href="${IMAGES_ARMES[a.id]}" x="${-T_IMAGE / 2}" y="${-T_IMAGE / 2}" width="${T_IMAGE}" height="${T_IMAGE}"/>`
      : `<svg x="-30" y="-30" width="60" height="60" viewBox="0 0 32 32">${ICONES_ARMES[a.id] || ''}</svg>`}
      </g>
      <circle cx="${tx}" cy="${ty}" r="4" class="roulette-tenue"/>
    </g>`;
  }
  return `${s}</svg>`;
}

export class RouletteArmes {
  constructor(game) {
    this.game = game;
    this.ouverte = false;
    this.vise = null;
    this.ralenti = 1; // facteur de temps du monde (1 : normal), lu par Game.frame
    this.source = 'clavier';
    this.nom = h('div', { class: 'roulette-nom' });
    this.texte = h('div', { class: 'roulette-texte' });
    this.centre = h('div', { class: 'roulette-centre' }, this.nom, this.texte);
    this.aide = h('div', { class: 'roulette-aide' });
    this.disque = h('div', { class: 'roulette-disque', html: figure() });
    this.disque.append(this.centre);
    this.el = h('div', { class: 'roulette', role: 'dialog', 'aria-label': 'Roulette des armes', 'aria-hidden': 'true' }, this.disque, this.aide);
    this.cases = [...this.disque.querySelectorAll('.roulette-case')];
    // souris : la direction depuis le centre vise ; un clic prend (au centre : annule)
    this.el.addEventListener('pointermove', (e) => this.pointeur(e));
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const i = this.pointeur(e);
      this.fermer(i !== null);
    });
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    game.uiRoot.append(this.el);
  }

  get tenue() {
    return arme(this.game.state.player.arme).id;
  }

  ouvrir(source = 'clavier') {
    if (this.ouverte) return;
    this.ouverte = true;
    this.source = source;
    this.depuis = performance.now();
    this.libre = false; // appui bref sur Tab : elle reste ouverte
    const t = ARMES.find((a) => a.id === this.tenue);
    this.vise = null;
    this.viser(t ? t.case : null, true);
    this.aide.textContent = source === 'manette'
      ? 'Stick : viser · relâcher L1 ou ✕ : prendre · ◯ : annuler'
      : 'Souris, ZQSD ou flèches : viser · relâcher Tab ou clic : prendre · Échap : annuler';
    this.el.classList.add('on');
    this.el.setAttribute('aria-hidden', 'false');
    this.game.audio?.pop(1.1);
  }

  // prend l'arme visée (valider) ou garde la sienne ; une case vide ne change rien
  fermer(valider = true) {
    if (!this.ouverte) return;
    this.ouverte = false;
    this.el.classList.remove('on');
    this.el.setAttribute('aria-hidden', 'true');
    const a = valider && this.vise !== null ? armeEnCase(this.vise) : null;
    if (a && a.id !== this.tenue) this.game.choisirArme?.(a.id);
    else this.game.audio?.pop(0.8);
  }

  viser(i, force = false) {
    if (i === null || (i === this.vise && !force)) return;
    const change = i !== this.vise;
    this.vise = i;
    const a = armeEnCase(i);
    this.cases.forEach((c, k) => {
      c.classList.toggle('visee', k === i);
      // agrandie en attribut : une transformation CSS déplace un SVG imbriqué
      const ic = c.querySelector('.roulette-icone');
      ic.setAttribute('transform', `translate(${ic.dataset.pos})${k === i ? ' scale(1.08)' : ''}`);
      c.classList.toggle('en-main', !!armeEnCase(k) && armeEnCase(k).id === this.tenue);
    });
    this.nom.textContent = a ? a.nom : 'Emplacement libre';
    this.texte.textContent = a ? (a.id === this.tenue ? `En main. ${a.texte}` : a.texte) : "D'autres armes viendront ici.";
    this.disque.classList.toggle('sur-vide', !a);
    if (change && !force) this.game.audio?.pop(a ? 1.7 : 1.35);
  }

  pointeur(e) {
    const r = this.disque.getBoundingClientRect();
    const rayon = r.width / 2;
    const i = caseVisee((e.clientX - r.left - rayon) / rayon, (e.clientY - r.top - rayon) / rayon, R_IN / 200);
    this.viser(i);
    return i;
  }

  // Touches pendant que la roulette est ouverte ; faux laisse passer (ZQSD et flèches : lues par update)
  touche(code, e) {
    if (code === 'Escape') this.fermer(false);
    else if (code === 'Tab') {
      if (!e.repeat) this.fermer(true);
    } else if (code === 'Enter' || code === 'NumpadEnter' || code === 'KeyE' || code === 'Space') this.fermer(true);
    else return false;
    return true;
  }

  // Manette, à la place de ses commandes en jeu (Gamepad.dispatch)
  manette(pad, BTN) {
    const s = pad.move;
    const l = pad.look;
    const ly = pad.settings?.invertY ? -l.y : l.y;
    if (Math.hypot(s.x, s.y) > 0.5) this.viser(caseVisee(s.x, -s.y));
    else if (Math.hypot(l.x, ly) > 0.5) this.viser(caseVisee(l.x, ly));
    if (pad.pressed(BTN.CIRCLE)) this.fermer(false);
    else if (pad.pressed(BTN.CROSS) || (this.source === 'manette' && !pad.down(BTN.L1))) {
      this.fermer(true);
      pad.hapticTap?.();
    }
  }

  // À chaque image (temps réel, avant le monde) : ralenti du monde, visée au clavier, Tab relâché
  update(dt) {
    const cible = this.ouverte ? 0.18 : 1;
    this.ralenti += (cible - this.ralenti) * Math.min(1, dt * 14);
    if (Math.abs(this.ralenti - cible) < 0.004) this.ralenti = cible;
    if (!this.ouverte) return;
    const input = this.game.input;
    const ax = input.axes();
    if (Math.hypot(ax.x, ax.y) > 0.5) this.viser(caseVisee(ax.x, -ax.y));
    if (this.source === 'clavier' && !this.libre && !input.keys.has('Tab')) {
      // appui bref : la roulette reste ouverte, on vise et on clique sans tenir la touche
      if (performance.now() - this.depuis < 260) this.libre = true;
      else this.fermer(true);
    }
  }
}

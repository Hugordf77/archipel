// Jauge de vie en cœurs (seul élément permanent de l'interface épurée).
// Dessin original en SVG : cœur corail bombé (dégradé, ombre propre en bas à droite, reflet crème en
// haut à gauche), contour d'encre prune ; cœur vide en crème rosée creusée. Demi-cœur : moitié gauche
// pleine. Perte : le cœur tressaille, blanchit et lâche un éclat ; gain : il palpite et brille ; vie
// basse : le dernier cœur bat. Couleurs de la DA (pastel chaud, rien sous #3d3049).

const NS = 'http://www.w3.org/2000/svg';
const W = 32;
const H = 30;
// forme du cœur (lobes ronds, pointe douce)
const FORME = 'M16 28.4C9.6 24 1.8 17.6 1.8 10.2 1.8 5.4 5.3 1.9 9.6 1.9c2.8 0 5 1.4 6.4 3.6 1.4-2.2 3.6-3.6 6.4-3.6 4.3 0 7.8 3.5 7.8 8.3 0 7.4-7.8 13.8-14.2 18.2z';
// ombre propre (bas droit) et reflet (lobe gauche)
const OMBRE = 'M27.6 9.6c.9 6.6-5.6 12.6-11.6 16.6-2.6-1.8-5.4-4-7.6-6.4 5.4 2.6 15.4-1.4 19.2-10.2z';
const REFLET = 'M4.6 10.6c-.3-3.2 1.6-5.9 4.4-6.4 1.2-.2 1.7 1 .8 1.6-1.9 1.2-3.1 3-3.4 5.1-.2 1.2-1.7 1.1-1.8-.3z';
// creux du cœur vide : ombre douce sous le bord haut
const CREUX = 'M4.4 9.4c.6-3.4 3.6-5.2 6.6-4.6 2 .4 3.6 1.8 5 3.6 1.4-1.8 3-3.2 5-3.6 3-.6 6 1.2 6.6 4.6-2.4-2.2-5.4-2.2-7.8 0-1.6 1.4-2.6 2.2-3.8 2.2s-2.2-.8-3.8-2.2c-2.4-2.2-5.4-2.2-7.8 0z';

function el(tag, attrs) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

// dégradés partagés par tous les cœurs (une seule fois dans la page)
function defs() {
  const svg = el('svg', { width: '0', height: '0', 'aria-hidden': 'true', class: 'coeurs-defs' });
  svg.innerHTML = `<defs>
    <linearGradient id="coeur-plein" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#ffc0ad"/>
      <stop offset="0.45" stop-color="#f7927f"/>
      <stop offset="1" stop-color="#e0706d"/>
    </linearGradient>
    <linearGradient id="coeur-vide" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="#e2c6c0"/>
      <stop offset="1" stop-color="#f4e2d8"/>
    </linearGradient>
  </defs>`;
  return svg;
}

// Un cœur : fond vide, remplissage coupé par un rectangle (0, 16 ou 32 de large), reflets, contour
function coeur(i) {
  const wrap = document.createElement('span');
  wrap.className = 'coeur';
  wrap.style.setProperty('--i', String(i));
  const svg = el('svg', { viewBox: `-2 -2 ${W + 4} ${H + 4}`, 'aria-hidden': 'true' });
  const clipId = `coeur-coupe-${i}`;
  const clip = el('clipPath', { id: clipId });
  const coupe = el('rect', { x: '-2', y: '-2', width: String(W + 4), height: String(H + 4) });
  clip.append(coupe);
  const plein = el('g', { 'clip-path': `url(#${clipId})`, class: 'coeur-plein' });
  plein.append(
    el('path', { d: FORME, fill: 'url(#coeur-plein)' }),
    el('path', { d: OMBRE, fill: '#c9606a', opacity: '0.45' }),
    el('path', { d: FORME, fill: 'none', stroke: '#fff3e6', 'stroke-width': '1.2', opacity: '0.45', transform: 'translate(1.1 1.2) scale(0.93)' }),
    // bombé : halo clair sur le lobe gauche, reflet en croissant, point de brillance
    el('ellipse', { cx: '9.6', cy: '8.6', rx: '5.6', ry: '3.8', transform: 'rotate(-28 9.6 8.6)', fill: '#fff8ec', opacity: '0.3' }),
    el('path', { d: REFLET, fill: '#fff8ec', opacity: '0.95' }),
    el('circle', { cx: '12.5', cy: '5.5', r: '1.3', fill: '#fff8ec', opacity: '0.95' }),
  );
  svg.append(
    clip,
    el('path', { d: FORME, fill: 'url(#coeur-vide)' }),
    el('path', { d: CREUX, fill: '#d9bcb6', opacity: '0.55' }),
    plein,
    el('path', { d: FORME, fill: 'none', stroke: '#5b4a63', 'stroke-width': '2.3', 'stroke-linejoin': 'round' }),
  );
  wrap.append(svg);
  return { wrap, coupe, etat: -1, t: 0 };
}

function rejouer(n, cls) {
  n.classList.remove(cls);
  void n.offsetWidth;
  n.classList.add(cls);
}

export class Coeurs {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'hud coeurs';
    this.el.setAttribute('role', 'img');
    this.el.append(defs());
    this.liste = [];
    this.pv = -1;
    this.visible = true;
  }

  // pv et max en demi-cœurs ; delta : changement à animer (négatif : perte, 0 : sans animation)
  regler(pv, max, delta = 0) {
    const n = Math.ceil(max / 2);
    while (this.liste.length < n) {
      const c = coeur(this.liste.length);
      this.liste.push(c);
      this.el.append(c.wrap);
    }
    while (this.liste.length > n) this.liste.pop().wrap.remove();
    const premier = this.pv < 0;
    this.pv = pv;
    const txt = (v) => String(v / 2).replace('.', ',');
    this.el.setAttribute('aria-label', `Vie : ${txt(pv)} cœur${pv > 2 ? 's' : ''} sur ${n}`);
    let dernier = -1;
    this.liste.forEach((c, i) => {
      const etat = Math.max(0, Math.min(2, pv - i * 2)); // 0 vide, 1 moitié, 2 plein
      if (etat > 0) dernier = i;
      if (etat === c.etat) return;
      const ancien = c.etat;
      c.etat = etat;
      c.coupe.setAttribute('width', String(etat === 2 ? W + 4 : etat === 1 ? 2 + W / 2 : 0));
      c.wrap.dataset.etat = ['vide', 'moitie', 'plein'][etat];
      if (!premier && delta && ancien >= 0) this.animer(c, etat < ancien ? 'perte' : 'gain', i);
    });
    // vie basse (un cœur et demi ou moins) : le dernier cœur bat
    this.liste.forEach((c, i) => c.wrap.classList.toggle('battement', pv > 0 && pv <= 3 && i === dernier));
    if (delta < 0 && !premier) rejouer(this.el, 'secousse');
  }

  animer(c, sorte, i) {
    const w = c.wrap;
    w.classList.remove('perte', 'gain');
    void w.offsetWidth;
    w.classList.add(sorte);
    clearTimeout(c.t);
    c.t = setTimeout(() => w.classList.remove(sorte), 900);
    // perte : éclat qui saute et retombe ; gain : lueur qui s'ouvre
    const e = document.createElement('span');
    e.className = sorte === 'perte' ? 'coeur-eclat' : 'coeur-lueur';
    if (sorte === 'perte') e.style.setProperty('--dx', `${(i % 2 ? 1 : -1) * (6 + Math.random() * 8)}px`);
    w.append(e);
    setTimeout(() => e.remove(), 900);
  }

  montrer(oui) {
    if (oui === this.visible) return;
    this.visible = oui;
    this.el.classList.toggle('cache', !oui);
  }
}

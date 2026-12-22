// Jauge de vie en cœurs (seul élément permanent de l'interface épurée).
// Dessin original en SVG : un écrin d'argent ciselé en forme de cœur (relief éclairé d'en haut à gauche,
// arête vive), hérissé d'épines fines, effilées et recourbées qui filent vers la pointe, une perle à la
// fente du haut ; au creux de l'écrin, un rubis grenat bombé comme une gemme (dégradé radial, bords
// assombris, ombre portée de l'écrin, lumière nette et reflet vif en haut à gauche, rebond en bas).
// Vide : l'écrin garde sa place et son creux devient verre prune sombre. Demi-cœur : moitié gauche du
// rubis. Perte : le cœur tressaille, blanchit et lâche un éclat ; gain : il palpite et brille ; vie
// basse : le dernier cœur bat. Rien sous #3d3049. Tout le dessin est calculé une fois, au chargement.

const NS = 'http://www.w3.org/2000/svg';
// boîte de dessin : le cœur va de -16 à 16 en x, de -11,7 à 17 en y ; les épines débordent
const VB = { x: -23, y: -17, w: 46, h: 39 };
const CENTRE_Y = 3; // centre des réductions (écrin, creux, rubis)
const ECHELLE = { creux: 0.89, rubis: 0.79, reflet: 0.64 };

// courbe de cœur classique ; t de 0 (fente du haut) à π (pointe) pour la moitié droite
function point(t, s = 1) {
  const x = 16 * Math.sin(t) ** 3;
  const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
  return [x * s, CENTRE_Y + (y - CENTRE_Y) * s];
}

const f = (v) => +v.toFixed(2);
const P = ([x, y]) => `${f(x)} ${f(y)}`;

function trace(s, t0 = 0, t1 = 2 * Math.PI, n = 96, ferme = true) {
  let d = '';
  for (let k = 0; k <= n; k++) d += (k ? 'L' : 'M') + P(point(t0 + ((t1 - t0) * k) / n, s));
  return ferme ? `${d}Z` : d;
}

// Une épine : base posée sur le bord, qui sort droit de l'écrin puis se recourbe en griffe le long du
// bord (biais > 0 : vers la pointe du cœur, < 0 : vers la fente). Dos bombé, ventre creusé, pointe fine.
function epine(t, long, biais, larg = 0.3 + long * 0.07) {
  const e = 0.01;
  const [ax, ay] = point(t - e);
  const [bx, by] = point(t + e);
  const nt = Math.hypot(bx - ax, by - ay);
  const tx = (bx - ax) / nt;
  const ty = (by - ay) / nt;
  const nx = ty; // normale sortante (parcours horaire, y vers le bas)
  const ny = -tx;
  const [px, py] = point(t);
  const at = (u, v) => P([px + tx * u + nx * (v - 0.8), py + ty * u + ny * (v - 0.8)]); // base enfoncée
  const sg = Math.sign(biais) || 1;
  const pu = long * Math.sin(biais);
  const pv = long * Math.cos(biais) + 0.8;
  const w = larg * sg; // le dos est du côté opposé au biais
  return `M${at(-w, 0)}C${at(-w * 1.1, pv * 0.75)} ${at(pu * 0.3, pv * 1.12)} ${at(pu, pv)}`
    + `C${at(pu * 0.45 + w * 0.2, pv * 0.72)} ${at(w * 1.2, pv * 0.45)} ${at(w, 0)}Z`;
}

// épines de la moitié droite [t, longueur, biais en radians] ; la gauche est leur miroir
const EPINES = [
  [0.5, 3.4, -1.0], // bord intérieur du lobe : se recourbe vers la fente
  [0.98, 4.6, -0.75], // sommet du lobe : penche aussi vers la fente
  [1.36, 6, 1.0], // épaule : la grande griffe, qui file vers le bas
  [1.74, 2.4, 0.8],
  [2.05, 5.4, 1.1], // flanc
  [2.42, 2.2, 0.9],
  [2.74, 3.8, 0.95], // vers la pointe
];

// symétrique gauche d'un tracé (paires « x y » séparées par une espace)
function miroir(d) {
  return d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${f(-x)} ${y}`);
}

// pointe du bas : une épine droite qui pend
const PENDANT = 'M-0.75 15.8Q-0.3 19.6 0 22Q0.3 19.6 0.75 15.8Z';

const DESSIN = (() => {
  const droite = EPINES.map(([t, l, b]) => epine(t, l, b)).join('');
  const creux = trace(ECHELLE.creux);
  return {
    ecrin: trace(1),
    // anneau d'argent : le cœur, percé du creux (règle evenodd)
    anneau: trace(1) + creux,
    epines: droite + miroir(droite) + PENDANT,
    creux,
    rubis: trace(ECHELLE.rubis),
    // croissant de lumière sur le lobe gauche du rubis
    reflet: trace(ECHELLE.reflet, -1.75, -0.55, 18, false),
    // lumière de rebond : filet clair au bas droit du rubis
    rebond: trace(ECHELLE.rubis * 0.93, 1.75, 2.85, 16, false),
  };
})();

function el(tag, attrs) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

// Dégradés, découpe et filtres partagés par tous les cœurs (une seule fois dans la page), en
// coordonnées du dessin. Le métal : relief tiré de la silhouette (flou de l'alpha), éclairé d'en haut
// à gauche (diffus pour l'ombre des bords, spéculaire pour l'arête vive). Le rubis : dégradé radial
// grenat, bords assombris, ombre portée de l'écrin, reflets.
function defs() {
  const svg = el('svg', { width: '0', height: '0', 'aria-hidden': 'true', class: 'coeurs-defs' });
  svg.innerHTML = `<defs>
    <linearGradient id="coeur-argent" gradientUnits="userSpaceOnUse" x1="-14" y1="-16" x2="6" y2="22">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.3" stop-color="#e4e1eb"/>
      <stop offset="0.44" stop-color="#9a94ac"/>
      <stop offset="0.5" stop-color="#7a7390"/>
      <stop offset="0.56" stop-color="#e2dfe9"/>
      <stop offset="0.75" stop-color="#f4f2f8"/>
      <stop offset="1" stop-color="#aaa4bb"/>
    </linearGradient>
    <radialGradient id="coeur-plein" gradientUnits="userSpaceOnUse" cx="-3" cy="-1" r="17" fx="-6" fy="-4">
      <stop offset="0" stop-color="#ff8f86"/>
      <stop offset="0.2" stop-color="#ee3d52"/>
      <stop offset="0.52" stop-color="#c01d40"/>
      <stop offset="0.8" stop-color="#8c1535"/>
      <stop offset="1" stop-color="#6c1430"/>
    </radialGradient>
    <radialGradient id="coeur-vide" gradientUnits="userSpaceOnUse" cx="-3" cy="-1" r="17" fx="-6" fy="-4">
      <stop offset="0" stop-color="#77658c"/>
      <stop offset="0.45" stop-color="#54466b"/>
      <stop offset="1" stop-color="#3d3049"/>
    </radialGradient>
    <clipPath id="coeur-forme"><path d="${DESSIN.creux}"/></clipPath>
    <filter id="coeur-flou" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="0.7"/>
    </filter>
    <filter id="coeur-flou-large" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="1.3"/>
    </filter>
    <filter id="coeur-metal" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="0.5" result="relief"/>
      <feDiffuseLighting in="relief" surfaceScale="2.4" diffuseConstant="1" lighting-color="#ffffff" result="diffus">
        <feDistantLight azimuth="225" elevation="58"/>
      </feDiffuseLighting>
      <feSpecularLighting in="relief" surfaceScale="2.4" specularConstant="1.3" specularExponent="18"
        lighting-color="#ffffff" result="vif">
        <feDistantLight azimuth="225" elevation="40"/>
      </feSpecularLighting>
      <feComposite in="vif" in2="SourceAlpha" operator="in" result="arete"/>
      <feComposite in="SourceGraphic" in2="diffus" operator="arithmetic" k1="0.8" k2="0.42" result="ombre"/>
      <feComposite in="ombre" in2="SourceAlpha" operator="in" result="metal"/>
      <feComposite in="metal" in2="arete" operator="arithmetic" k2="1" k3="0.85"/>
    </filter>
  </defs>`;
  return svg;
}

// Un cœur : silhouette d'encre, écrin et épines d'argent ciselés, creux, rubis coupé par un rectangle
// (moitié gauche ou entier), ombre portée de l'écrin, reflets
let jauges = 0; // plusieurs jauges dans une page : identifiants de découpe distincts

function coeur(i, j) {
  const wrap = document.createElement('span');
  wrap.className = 'coeur';
  wrap.style.setProperty('--i', String(i));
  const svg = el('svg', { viewBox: `${VB.x} ${VB.y} ${VB.w} ${VB.h}`, 'aria-hidden': 'true' });
  const clipId = `coeur-coupe-${j}-${i}`;
  const clip = el('clipPath', { id: clipId });
  const coupe = el('rect', { x: String(VB.x), y: String(VB.y), width: String(VB.w), height: String(VB.h) });
  clip.append(coupe);
  const D = DESSIN;
  const blanc = '#fffaf6';
  // rubis plein : volume (dégradé radial), bords assombris, rebond en bas, lumière nette en haut à gauche
  const rubis = el('g', { 'clip-path': 'url(#coeur-forme)' });
  rubis.append(
    el('path', { d: D.rubis, fill: 'url(#coeur-plein)' }),
    el('path', { d: D.rubis, fill: 'none', stroke: '#5c1230', 'stroke-width': '2.6', opacity: '0.55', filter: 'url(#coeur-flou)' }),
    el('ellipse', { cx: '4', cy: '8.5', rx: '5', ry: '2.6', transform: 'rotate(-38 4 8.5)', fill: '#ff6d72', opacity: '0.5', filter: 'url(#coeur-flou-large)' }),
    el('path', { d: D.rebond, fill: 'none', stroke: '#ff9d94', 'stroke-width': '0.6', 'stroke-linecap': 'round', opacity: '0.45' }),
    el('path', { d: D.reflet, fill: 'none', stroke: '#ffe1db', 'stroke-width': '2.6', 'stroke-linecap': 'round', opacity: '0.45', filter: 'url(#coeur-flou)' }),
    el('path', { d: D.reflet, fill: 'none', stroke: blanc, 'stroke-width': '0.9', 'stroke-linecap': 'round', opacity: '0.9' }),
    el('ellipse', { cx: '-5.6', cy: '-3.4', rx: '1.6', ry: '0.95', transform: 'rotate(-38 -5.6 -3.4)', fill: blanc }),
    el('circle', { cx: '-2.6', cy: '-5.4', r: '0.55', fill: blanc, opacity: '0.95' }),
  );
  const plein = el('g', { 'clip-path': `url(#${clipId})`, class: 'coeur-plein' });
  plein.append(rubis);
  const encre = { fill: '#3d3049', stroke: '#3d3049', 'stroke-width': '1.3', 'stroke-linejoin': 'round' };
  const metal = el('g', { filter: 'url(#coeur-metal)' });
  metal.append(
    el('path', { d: D.epines, fill: 'url(#coeur-argent)' }),
    el('path', { d: D.anneau, fill: 'url(#coeur-argent)', 'fill-rule': 'evenodd' }),
    el('circle', { cx: '0', cy: '-6.4', r: '1.5', fill: 'url(#coeur-argent)' }),
  );
  svg.append(
    clip,
    // silhouette d'encre sous tout le reste : un seul contour net, sans couture entre épines et écrin
    el('path', { d: D.ecrin + D.epines, ...encre }),
    el('circle', { cx: '0', cy: '-6.4', r: '1.5', ...encre }),
    metal,
    // creux vide : verre prune sombre, même volume que le rubis
    el('path', { d: D.creux, fill: '#3d3049' }),
    el('path', { d: D.rubis, fill: 'url(#coeur-vide)', class: 'coeur-fond' }),
    el('path', { d: D.reflet, fill: 'none', stroke: '#c9bbdc', 'stroke-width': '0.8', 'stroke-linecap': 'round', opacity: '0.4' }),
    plein,
    // ombre portée de l'écrin sur le creux (lumière en haut à gauche)
    el('path', { d: D.anneau, 'fill-rule': 'evenodd', fill: '#3d3049', opacity: '0.6', transform: 'translate(0.6 0.8)', filter: 'url(#coeur-flou)', 'clip-path': 'url(#coeur-forme)' }),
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
    this.j = jauges++;
  }

  // pv et max en demi-cœurs ; delta : changement à animer (négatif : perte, 0 : sans animation)
  regler(pv, max, delta = 0) {
    const n = Math.ceil(max / 2);
    while (this.liste.length < n) {
      const c = coeur(this.liste.length, this.j);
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
      // le rubis est coupé au milieu du cœur (x = 0)
      c.coupe.setAttribute('width', String(etat === 2 ? VB.w : etat === 1 ? -VB.x : 0));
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

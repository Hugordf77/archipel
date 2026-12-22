// Mini-carte ronde, en bas à droite : le monde peint vu du dessus (carteFond.js), nord en haut, qui glisse avec le
// joueur ; brume sur ce qui n'est pas découvert, cône du regard, repères (ville, port, bateau, golem, épingles, trésors,
// lieux vus) ramenés au bord quand ils comptent et sont loin. Cadre d'argent assorti à la jauge de cœurs (coeurs.js),
// nom de la zone sur un ruban. L'échelle s'élargit en bateau et en vol. Réglage : settings.minicarte (UI.setHud).
import { ARCHIPEL } from '../world/archipel.js';
import { isRevealed, FOG_CELL } from '../world/fog.js';
import { PORT, VILLE } from '../world/depart.js';
import { CarteFond, TUILE } from './carteFond.js';

const COTE = 190; // px, diamètre du dessin
const IMAGE = 1 / 30; // s entre deux images de la carte
const TAILLE_MAX = 640; // px de l'image, même sur un très grand écran
// m par px : à pied, en bateau, en vol
export const ECHELLES = { pied: 0.95, mer: 2.4, vol: 3.2 };
const BORD = 15; // px entre un repère ramené au bord et le cadre

// place d'un repère à (dx, dz) m du joueur, en px depuis le centre ; colle : ramené au bord s'il est trop loin
// (sinon null)
export function placer(dx, dz, mpp, rayon, colle = false) {
  const x = dx / mpp;
  const y = dz / mpp;
  const d = Math.hypot(x, y);
  if (d <= rayon) return { x, y, bord: false };
  return colle ? { x: (x / d) * rayon, y: (y / d) * rayon, bord: true } : null;
}

// cap du jeu (0 vers +Z, le sud) → rotation d'une flèche dessinée pointe en haut
export const rotationCap = (cap) => Math.PI - cap;

const CADRE = (() => {
  const R = 104;
  const pt = (a, r) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
  // épines d'argent recourbées, par paires, autour des points cardinaux
  let epines = '';
  for (const [a, l, s] of [[0.2, 11, 1], [0.36, 7, 1], [1.37, 7, -1], [1.77, 7, 1], [2.78, 7, -1], [2.94, 11, -1]]) {
    for (const c of [1, -1]) {
      const t = a * c;
      const k = s * c;
      epines += `M${pt(t - 0.034, R - 1)}Q${pt(t + 0.01 * k, R + l * 0.55)} ${pt(t + 0.1 * k, R + l)}Q${pt(t + 0.055 * k, R + l * 0.35)} ${pt(t + 0.034, R - 1)}Z`;
    }
  }
  let crans = '';
  for (let k = 0; k < 72; k++) if (k % 18) crans += `M${pt((k * Math.PI) / 36, 96.5)}L${pt((k * Math.PI) / 36, k % 6 ? 94.4 : 92)}`;
  return `<svg class="minimap-cadre" viewBox="-120 -120 240 240" aria-hidden="true">
    <defs>
      <linearGradient id="carte-argent" gradientUnits="userSpaceOnUse" x1="-80" y1="-90" x2="70" y2="100">
        <stop offset="0" stop-color="#ffffff"/><stop offset="0.28" stop-color="#e4e1eb"/><stop offset="0.43" stop-color="#9a94ac"/>
        <stop offset="0.5" stop-color="#7a7390"/><stop offset="0.57" stop-color="#e2dfe9"/><stop offset="0.76" stop-color="#f4f2f8"/><stop offset="1" stop-color="#aaa4bb"/>
      </linearGradient>
      <radialGradient id="carte-ombre" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="97">
        <stop offset="0.74" stop-color="#2f2748" stop-opacity="0"/><stop offset="0.93" stop-color="#2f2748" stop-opacity="0.2"/><stop offset="1" stop-color="#2f2748" stop-opacity="0.55"/>
      </radialGradient>
      <radialGradient id="carte-rubis" cx="0.4" cy="0.32" r="0.75">
        <stop offset="0" stop-color="#ff8f86"/><stop offset="0.35" stop-color="#ee3d52"/><stop offset="0.7" stop-color="#a81839"/><stop offset="1" stop-color="#6c1430"/>
      </radialGradient>
    </defs>
    <circle r="97" fill="url(#carte-ombre)"/>
    <path d="${crans}" stroke="#fffaf0" stroke-opacity="0.75" stroke-width="1.1"/>
    <path d="${epines}" fill="url(#carte-argent)" stroke="#3d3049" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke"/>
    <circle r="101" fill="none" stroke="#3d3049" stroke-width="11"/>
    <circle r="101" fill="none" stroke="url(#carte-argent)" stroke-width="8.4"/>
    <circle r="104" fill="none" stroke="#ffffff" stroke-opacity="0.75" stroke-width="0.9"/>
    <circle r="98.2" fill="none" stroke="#5b4f72" stroke-opacity="0.8" stroke-width="0.9"/>
    <path d="M-62 -70A93 93 0 0 1 -8 -92.5" fill="none" stroke="#ffffff" stroke-opacity="0.3" stroke-width="4" stroke-linecap="round"/>
    ${[1, 2, 3].map((k) => `<g transform="rotate(${k * 90}) translate(0 -101)"><path d="M0 -7.5L5 0L0 7.5L-5 0Z" fill="url(#carte-argent)" stroke="#3d3049" stroke-width="1.5"/></g>`).join('')}
    <g transform="translate(0 -102)">
      <path d="M0 -17.5Q3 -10 12 -1Q7 10 0 13Q-7 10 -12 -1Q-3 -10 0 -17.5Z" fill="url(#carte-argent)" stroke="#3d3049" stroke-width="1.7" stroke-linejoin="round"/>
      <circle r="7.6" cy="0.4" fill="url(#carte-rubis)" stroke="#3d3049" stroke-width="1.1"/>
      <text y="4.2" text-anchor="middle" class="minimap-nord">N</text>
    </g>
  </svg>`;
})();

const ENCRE = '#3d3049';

export class MiniMap {
  constructor(game) {
    this.game = game;
    this.el = document.createElement('div');
    this.el.className = 'hud minimap';
    this.el.setAttribute('role', 'img');
    this.canvas = document.createElement('canvas');
    this.ruban = document.createElement('div');
    this.ruban.className = 'minimap-zone';
    this.el.append(this.canvas);
    this.el.insertAdjacentHTML('beforeend', CADRE);
    this.el.append(this.ruban);
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.fond = null; // au premier dessin : les îles, les poses et les chemins existent alors
    this.brume = document.createElement('canvas');
    this.mpp = ECHELLES.pied;
    this.zone = null; // zone nommée où se trouve le joueur (donnée par le jeu)
    this.t = { image: 0, peindre: 0, brume: 0, releve: 0 };
    this.nommer();
  }

  nommer() {
    const nom = this.zone?.name || '';
    if (this.nom === nom) return;
    this.nom = nom;
    this.ruban.textContent = nom;
    this.ruban.classList.toggle('vide', !nom);
    this.el.setAttribute('aria-label', `Mini-carte vue du dessus, nord en haut${nom ? ` : ${nom}` : ''}`);
  }

  update(dt) {
    const { t, game } = this;
    t.image -= dt;
    t.peindre -= dt;
    t.brume -= dt;
    t.releve -= dt;
    const vol = !!game.airRide?.riding;
    const mer = !!game.sailing?.aboard;
    const voulue = vol ? ECHELLES.vol : mer ? ECHELLES.mer : ECHELLES.pied;
    this.mpp += (voulue - this.mpp) * (1 - Math.exp(-dt * 1.8));
    if (t.image > 0) return;
    t.image = IMAGE;
    this.nommer();
    this.fond ??= new CarteFond(game);
    const { x, z } = game.player.pos;
    if (t.releve <= 0) {
      t.releve = 2;
      this.net = null; // l'écran a pu changer de taille
      this.fond.relever();
    }
    if (t.peindre <= 0) {
      // rien à peindre : on ne cherche de nouveau qu'un peu plus tard
      t.peindre = this.fond.peindre(x, z, (COTE / 2) * this.mpp + 12) ? 0 : 0.25;
    }
    this.dessiner(x, z, { vol, mer });
  }

  // brume : une case de 32 m par pixel, agrandie en douceur
  majBrume(x, z, rayon) {
    const n = Math.ceil(rayon / FOG_CELL) * 2 + 4;
    const ci = Math.floor(x / FOG_CELL) - n / 2;
    const cj = Math.floor(z / FOG_CELL) - n / 2;
    const b = this.brume;
    if (this.t.brume > 0 && b.width === n && this.bx === ci && this.bz === cj) return;
    this.t.brume = 0.5;
    this.bx = ci;
    this.bz = cj;
    b.width = b.height = n;
    const g = b.getContext('2d');
    const img = g.createImageData(n, n);
    const { minX, maxX, minZ, maxZ } = ARCHIPEL.bounds;
    const { fog } = this.game.state.explorer;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const wx = (ci + i + 0.5) * FOG_CELL;
        const wz = (cj + j + 0.5) * FOG_CELL;
        const k = (j * n + i) * 4;
        img.data[k] = 236;
        img.data[k + 1] = 226;
        img.data[k + 2] = 222;
        // au-delà de l'archipel : le large, sans brume
        const dedans = wx >= minX && wx <= maxX && wz >= minZ && wz <= maxZ;
        img.data[k + 3] = dedans && !isRevealed(fog, wx, wz) ? 244 : 0;
      }
    }
    g.putImageData(img, 0, 0);
  }

  dessiner(x, z, { vol, mer }) {
    const { ctx: g, game, mpp } = this;
    // pixels réels par px de dessin : écran fin, et carte agrandie sur les grands écrans (style.css, --mini)
    this.net ??= Math.min(TAILLE_MAX / COTE, (window.devicePixelRatio || 1) * (parseFloat(getComputedStyle(this.el).getPropertyValue('--mini')) || 1));
    const dpr = this.net;
    const W = Math.round(COTE * dpr);
    if (this.canvas.width !== W) this.canvas.width = this.canvas.height = W;
    const R = COTE / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#38799c';
    g.fillRect(0, 0, W, W);
    // carreaux, posés au pixel près pour que leurs bords ne se voient pas
    const e = dpr / mpp;
    const X = (wx) => Math.round(W / 2 + (wx - x) * e);
    const Z = (wz) => Math.round(W / 2 + (wz - z) * e);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'medium';
    const portee = R * mpp;
    for (const t of this.fond.tuiles.values()) {
      if (t.x > x + portee || t.x + TUILE < x - portee || t.z > z + portee || t.z + TUILE < z - portee) continue;
      const a = X(t.x);
      const b = Z(t.z);
      g.drawImage(t.c, a, b, X(t.x + TUILE) - a, Z(t.z + TUILE) - b);
    }
    this.majBrume(x, z, portee);
    const cote = this.brume.width * FOG_CELL * e;
    g.drawImage(this.brume, W / 2 + (this.bx * FOG_CELL - x) * e, W / 2 + (this.bz * FOG_CELL - z) * e, cote, cote);

    g.setTransform(dpr, 0, 0, dpr, W / 2, W / 2); // px de l'écran, joueur au centre
    this.ilesDuCiel(g, x, z);
    this.regard(g);
    this.reperes(g, x, z, R - BORD, mer);
    const cap = mer ? game.sailing.heading : vol ? game.airRide.heading : game.player.facing;
    this.fleche(g, cap);
  }

  // îles célestes : silhouettes claires au-dessus du monde, quand on les a vues
  ilesDuCiel(g, x, z) {
    for (const c of ARCHIPEL.ciel) {
      const r = (c.r * 0.9) / this.mpp;
      const p = placer(c.x - x, c.z - z, this.mpp, COTE / 2 + r);
      if (!p || !isRevealed(this.game.state.explorer.fog, c.x, c.z)) continue;
      g.fillStyle = 'rgba(214, 240, 220, 0.5)';
      g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      g.lineWidth = 1.3;
      g.setLineDash([4, 3]);
      g.beginPath();
      g.ellipse(p.x, p.y, r, r * 0.85, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.setLineDash([]);
    }
  }

  // ce que voit la caméra
  regard(g) {
    const f = this.game.rig?.forward;
    if (!f) return;
    this.cone ??= (() => {
      const d = g.createRadialGradient(0, 0, 6, 0, 0, 62);
      d.addColorStop(0, 'rgba(255, 250, 226, 0.62)');
      d.addColorStop(1, 'rgba(255, 250, 226, 0)');
      return d;
    })();
    const a = Math.atan2(f.y, f.x);
    g.fillStyle = this.cone;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 62, a - 0.52, a + 0.52);
    g.closePath();
    g.fill();
  }

  reperes(g, x, z, rayon, mer) {
    const { game, mpp } = this;
    const ex = game.state.explorer;
    const poser = (wx, wz, dessin, colle = false) => {
      const p = placer(wx - x, wz - z, mpp, rayon, colle);
      if (!p) return;
      g.save();
      g.translate(p.x, p.y);
      if (p.bord) g.scale(0.84, 0.84);
      dessin(p);
      g.restore();
    };
    for (const p of Object.values(ex.pois || {})) poser(p.x, p.z, () => this.point(g, p.type === 'village' ? '#e2604f' : '#3fa39a'));
    poser(PORT.x, PORT.z, () => this.medaillon(g, '#3f86a8', 'ancre'));
    if (Math.hypot(VILLE.x - x, VILLE.z - z) > 45) poser(VILLE.x, VILLE.z, () => this.medaillon(g, '#c25f4c', 'maison'), true);
    for (const t of ex.treasures || []) if (!t.found) poser(t.x, t.z, () => this.croix(g));
    const golem = game.golem?.charge ? game.golem.objet.position : null;
    if (golem) poser(golem.x, golem.z, () => this.medaillon(g, '#7b7f74', 'golem'));
    const b = game.sailing?.pos;
    if (b && !mer) poser(b.x, b.z, () => this.medaillon(g, '#a8744f', 'voile'), Math.hypot(b.x - x, b.z - z) < 900);
    for (const p of ex.pins || []) poser(p.x, p.z, () => this.epingle(g), true);
  }

  point(g, couleur) {
    g.fillStyle = couleur;
    g.strokeStyle = '#fffaf0';
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(0, 0, 3.6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  // pastille ronde cerclée d'ivoire, pictogramme au milieu
  medaillon(g, couleur, signe) {
    g.fillStyle = 'rgba(47, 39, 72, 0.35)';
    g.beginPath();
    g.arc(0.6, 1.6, 9.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = couleur;
    g.strokeStyle = '#fffaf0';
    g.lineWidth = 1.9;
    g.beginPath();
    g.arc(0, 0, 8.6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.strokeStyle = g.fillStyle = '#fffaf0';
    g.lineWidth = 1.5;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    if (signe === 'maison') {
      g.moveTo(-5, 0);
      g.lineTo(0, -4.8);
      g.lineTo(5, 0);
      g.lineTo(3.4, 0);
      g.lineTo(3.4, 4);
      g.lineTo(-3.4, 4);
      g.lineTo(-3.4, 0);
      g.closePath();
      g.fill();
    } else if (signe === 'voile') {
      g.moveTo(0.5, -5.2);
      g.lineTo(4.4, 1.2);
      g.lineTo(0.5, 1.2);
      g.closePath();
      g.moveTo(-0.6, -3.4);
      g.lineTo(-0.6, 1.2);
      g.lineTo(-3.8, 1.2);
      g.closePath();
      g.moveTo(-5, 2.4);
      g.lineTo(5, 2.4);
      g.lineTo(3, 4.8);
      g.lineTo(-3, 4.8);
      g.closePath();
      g.fill();
    } else if (signe === 'ancre') {
      g.arc(0, -3.6, 1.3, 0, Math.PI * 2);
      g.moveTo(0, -2.2);
      g.lineTo(0, 4.6);
      g.moveTo(-2.4, -0.6);
      g.lineTo(2.4, -0.6);
      g.moveTo(-4.3, 1.4);
      g.quadraticCurveTo(-3.4, 4.8, 0, 4.8);
      g.quadraticCurveTo(3.4, 4.8, 4.3, 1.4);
      g.stroke();
    } else {
      // golem : tête de pierre, deux yeux
      g.roundRect(-4.4, -4.2, 8.8, 8.4, 2);
      g.fill();
      g.fillStyle = '#4c5148';
      g.fillRect(-3, -1.4, 2, 2);
      g.fillRect(1, -1.4, 2, 2);
      g.fillRect(-2, 2, 4, 1);
    }
  }

  croix(g) {
    g.lineCap = 'round';
    for (const [c, l] of [['#fffaf0', 5.4], ['#c5394a', 2.8]]) {
      g.strokeStyle = c;
      g.lineWidth = l;
      g.beginPath();
      g.moveTo(-4.5, -4.5);
      g.lineTo(4.5, 4.5);
      g.moveTo(4.5, -4.5);
      g.lineTo(-4.5, 4.5);
      g.stroke();
    }
  }

  epingle(g) {
    g.fillStyle = '#f0a13c';
    g.strokeStyle = ENCRE;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(0, 5);
    g.bezierCurveTo(-7, -3, -5.6, -10, 0, -10);
    g.bezierCurveTo(5.6, -10, 7, -3, 0, 5);
    g.fill();
    g.stroke();
    g.fillStyle = '#fffaf0';
    g.beginPath();
    g.arc(0, -4.8, 2, 0, Math.PI * 2);
    g.fill();
  }

  fleche(g, cap) {
    g.save();
    g.rotate(rotationCap(cap));
    g.lineJoin = 'round';
    const contour = () => {
      g.beginPath();
      g.moveTo(0, -11);
      g.lineTo(7.6, 8);
      g.lineTo(0, 4.4);
      g.lineTo(-7.6, 8);
      g.closePath();
    };
    contour();
    g.strokeStyle = ENCRE;
    g.lineWidth = 5.4;
    g.stroke();
    g.strokeStyle = '#fffaf0';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#e8394f';
    g.fill();
    // moitié dans l'ombre : la flèche a un pli
    g.fillStyle = '#a81839';
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(7.6, 8);
    g.lineTo(0, 4.4);
    g.closePath();
    g.fill();
    g.restore();
  }
}

// Visage peint du joueur (aventurier), aux traits de la planche du 06/12/2026 : grands yeux ronds, iris ambre bordé de
// brun, cils épais en haut, sourcils en fuseau, joues roses, sourire fin. Même usage que FaceAtlas (face.js, gardé pour
// le chibi et les habitants) et mêmes cases (EYE, MOUTH, cellUV) : une case d'yeux et une case de bouche superposées.
// Tout se dessine en mètres affichés, vu de face, dans le cadre CADRE_VISAGE ; les cotes sont celles du relief sculpté
// (scripts/modeles/personnage/blender/tete.py : OEIL, BOUCHE, JOUE, couleurs) : les traits tombent sur les volumes.
import * as THREE from 'three';
import { EYE, MOUTH } from './face.js';
import { CADRE_VISAGE as C } from '../../models/personnage/corps/sculpte.js';

const COLS = 4;
const ROWS = 5;
const CELL = 512;
const OEIL = { x: 0.07, y: 1.185, a: 0.0365, b: 0.036 };
const BOUCHE = { y: 1.1075, demi: 0.0285, releve: 0.0048 };
const CILS = '#1c1113';
const LEVRE = '#7d3527';
const FORMES = { ovale: { a: 1, b: 1, paupiere: 0 }, rond: { a: 1.03, b: 1.03, paupiere: 0 }, amande: { a: 1.04, b: 0.92, paupiere: 0.1 } };
const TAU = Math.PI * 2;

export class VisageJoueur {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = COLS * CELL;
    this.canvas.height = ROWS * CELL;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.premultiplyAlpha = true;
    this.texture.anisotropy = 8;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.key = '';
  }

  draw({ eyes = 'ovale', brow = '#42231d' } = {}) {
    const key = `${eyes}|${brow}`;
    if (key === this.key) return;
    this.key = key;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const forme = FORMES[eyes] || FORMES.ovale;
    for (const [nom, i] of Object.entries(EYE)) this.case(i, () => this.yeux(nom, forme, brow));
    for (const [nom, i] of Object.entries(MOUTH)) this.case(i, () => this.bouche(nom));
    this.texture.needsUpdate = true;
  }

  // dessine dans la case i, en mètres (x à droite, y vers le haut) ; bord vide : les UV hors du cadre s'y bloquent
  case(i, dessin) {
    const ctx = this.ctx;
    const x0 = (i % COLS) * CELL;
    const y0 = Math.floor(i / COLS) * CELL;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(x0 + 4, y0 + 4, CELL - 8, CELL - 8);
    ctx.clip();
    const sx = CELL / (2 * C.x);
    const sy = CELL / (C.y1 - C.y0);
    ctx.setTransform(sx, 0, 0, -sy, x0 + CELL / 2, y0 + C.y1 * sy);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    dessin();
    ctx.restore();
  }

  ellipse(x, y, a, b, couleur) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.ellipse(x, y, a, b, 0, 0, TAU);
    if (couleur) {
      ctx.fillStyle = couleur;
      ctx.fill();
    }
  }

  // tache douce (rose des joues, du nez)
  halo(x, y, a, b, rgb, alpha) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(a, b);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) g.addColorStop(t, `rgba(${rgb}, ${(alpha * (Math.exp(-4 * t * t) - Math.exp(-4))).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  // trait plein de largeur variable : pts = [[x, y, demi-épaisseur], …] (courbe échantillonnée)
  fuseau(pts, couleur) {
    const ctx = this.ctx;
    const bord = (s) => pts.map(([x, y, e], i) => {
      const [ax, ay] = pts[Math.max(0, i - 1)];
      const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      return [x - (s * e * (by - ay)) / l, y + (s * e * (bx - ax)) / l];
    });
    ctx.fillStyle = couleur;
    ctx.beginPath();
    [...bord(1), ...bord(-1).reverse()].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }

  // œil ouvert. coupe : part de l'œil couverte par la paupière (0 à 1) ; iris : taille ; regard : [x, y] en m ;
  // k : taille de l'œil
  ouvert(sx, f, { coupe = 0, iris = 1, regard = [0, 0], k = 1 } = {}) {
    const ctx = this.ctx;
    const cx = sx * OEIL.x;
    const cy = OEIL.y;
    const a = OEIL.a * f.a * k;
    const b = OEIL.b * f.b * k;
    const c = Math.max(coupe, f.paupiere);
    // bord de la paupière en x : le haut de l'ovale, ou une courbe presque droite qui descend avec elle
    const haut = (x) => {
      const u = Math.min(1, Math.abs(x - cx) / a);
      const ovale = Math.sqrt(1 - u * u) * b;
      return cy + Math.min(ovale, b * (1 - 2 * c) + 0.006 * (1 - u * u) + (c > 0 ? 0 : 1));
    };
    const N = 40;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const x = cx - a + (2 * a * i) / N;
      if (i) ctx.lineTo(x, haut(x));
      else ctx.moveTo(x, haut(x));
    }
    ctx.ellipse(cx, cy, a, b, 0, 0, Math.PI, true);
    ctx.closePath();
    ctx.clip();
    this.ellipse(cx, cy, a * 1.1, b * 1.1, '#f4f1ee');
    // iris : grand ovale, un peu vers le nez ; bord brun, ambre en bas, sombre en haut
    const ix = cx - sx * 0.005 + regard[0];
    const iy = cy + 0.0005 + regard[1];
    this.ellipse(ix, iy, 0.0248 * iris, 0.0345 * iris * f.b, '#2a1510');
    const g = ctx.createLinearGradient(0, iy - 0.03 * iris, 0, iy + 0.016 * iris);
    g.addColorStop(0, '#e58a2a');
    g.addColorStop(0.35, '#b5621f');
    g.addColorStop(1, '#3a1a12');
    this.ellipse(ix, iy, 0.0226 * iris, 0.0322 * iris * f.b, g);
    this.ellipse(ix, iy + 0.0005, 0.0108 * iris, 0.0165 * iris, '#120b0c');
    // ombre de la paupière sur le haut de l'œil
    const top = haut(cx);
    const o = ctx.createLinearGradient(0, top, 0, top - 0.02);
    o.addColorStop(0, 'rgba(42, 21, 16, 0.6)');
    o.addColorStop(1, 'rgba(42, 21, 16, 0)');
    ctx.fillStyle = o;
    ctx.fillRect(cx - a, top - 0.02, 2 * a, 0.03);
    // reflets, du même côté pour les deux yeux : un grand, un petit
    const bas = Math.min(0, top - (iy + 0.024));
    this.ellipse(ix + 0.0085, iy + 0.014 + bas, 0.0052, 0.0056, '#ffffff');
    ctx.globalAlpha = 0.75;
    this.ellipse(ix - 0.011, iy - 0.013, 0.0026, 0.003, '#f6c9a0');
    ctx.restore();
    // cils : trait épais sur la paupière, plus fort vers le dehors ; deux pointes au coin ; liseré fin en bas
    const cils = [];
    for (let i = 0; i <= N; i++) {
      const u = -1 + (2 * i) / N;
      const x = cx + sx * a * Math.sin((u * Math.PI) / 2);
      const fort = 0.35 + 0.65 * Math.sin((Math.PI * (u + 1)) / 2) ** 0.6 + 0.25 * Math.max(0, u);
      cils.push([x, haut(x) + (c > 0 ? 0 : 0.0006), Math.min(0.0034 * fort, 0.0038) * (u > 0.96 ? 0.8 : 1)]);
    }
    this.fuseau(cils, CILS);
    const yc = Math.min(cy, haut(cx + sx * a * 0.9));
    for (const [dy, l] of [[0.0055, 0.0075], [-0.0025, 0.0055]]) {
      const x = cx + sx * a * 0.965;
      this.fuseau([[x - sx * 0.002, yc + dy - 0.001, 0.0019], [x + sx * l * 0.5, yc + dy + l * 0.16, 0.0014], [x + sx * l, yc + dy + l * 0.46, 0.0003]], CILS);
    }
    ctx.strokeStyle = 'rgba(60, 28, 24, 0.5)';
    ctx.lineWidth = 0.0013;
    ctx.beginPath();
    ctx.ellipse(cx, cy, a, b, 0, -Math.PI * 0.06, -Math.PI * 0.94, true);
    ctx.stroke();
  }

  // paupières closes : arc de cils, vers le bas (sommeil, clignement) ou vers le haut (joie)
  clos(sx, joie) {
    const cx = sx * OEIL.x;
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const u = -1 + i / 12;
      const y = joie ? OEIL.y - 0.012 + 0.02 * (1 - u * u) : OEIL.y - 0.008 - 0.012 * (1 - u * u);
      pts.push([cx + sx * u * 0.034, y, 0.0008 + 0.0024 * (1 - u * u) ** 0.5]);
    }
    this.fuseau(pts, CILS);
    if (!joie) {
      for (const u of [0.62, 0.9]) {
        const x = cx + sx * u * 0.034;
        const y = OEIL.y - 0.008 - 0.012 * (1 - u * u);
        this.fuseau([[x, y, 0.0017], [x + sx * 0.0045, y - 0.003, 0.0011], [x + sx * 0.008, y - 0.0035, 0.0003]], CILS);
      }
    }
  }

  // sourcils en fuseau arqué, épais vers le nez. dy : hauteur ; fronce > 0 : bout intérieur plus bas ; arc : bombé ;
  // droit : le sourcil de droite plus haut de tant
  sourcils(couleur, { dy = 0, fronce = 0, arc = 0.0125, droit = 0 } = {}) {
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const u = i / 28;
        const y = 1.229 + dy + (sx > 0 ? droit : 0) + arc * Math.sin(Math.PI * u ** 0.82) - 0.002 * u - fronce * (1 - u) ** 1.5;
        pts.push([sx * (0.0365 + 0.072 * u), y, 0.0056 * (1 - u) ** 0.5 * Math.min(1, 0.45 + u * 7) + 0.0002]);
      }
      this.fuseau(pts, couleur);
    }
  }

  yeux(nom, f, brow) {
    const reglages = {
      ouverts: {}, grands: { iris: 0.78, k: 1.05 }, micl: { coupe: 0.46, regard: [0, -0.004] }, concentre: { coupe: 0.17 },
      effort: { coupe: 0.36 }, pensif: { coupe: 0.04, regard: [0.007, 0.006] },
    };
    for (const sx of [-1, 1]) this.halo(sx * 0.09, 1.133, 0.046, 0.037, '233, 112, 84', nom === 'joie' ? 0.75 : 0.6);
    for (const sx of [-1, 1]) {
      if (reglages[nom]) this.ouvert(sx, f, reglages[nom]);
      else this.clos(sx, nom === 'joie');
    }
    this.sourcils(brow, {
      grands: { dy: 0.008, arc: 0.016 }, concentre: { dy: -0.004, fronce: 0.009, arc: 0.008 }, effort: { dy: -0.005, fronce: 0.012, arc: 0.006 },
      micl: { dy: -0.002, fronce: -0.003, arc: 0.009 }, fermes: { dy: -0.002, arc: 0.011 }, joie: { dy: 0.006, arc: 0.015 }, pensif: { dy: 0.002, fronce: -0.002, droit: 0.006 },
    }[nom]);
  }

  // trait entre les lèvres : demi-largeur, relevé des coins, décalage de chaque côté
  trait(demi, releve, { e = 0.00125, penche = 0, y = BOUCHE.y } = {}) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const u = -1 + i / 12;
      pts.push([u * demi, y + releve * Math.abs(u) ** 2.2 + penche * u, e * (1 - 0.55 * u * u)]);
    }
    this.fuseau(pts, LEVRE);
  }

  // bouche ouverte : contour plein, fond sombre, langue
  fente(a, haut, bas, { langue = false, dents = false } = {}) {
    const ctx = this.ctx;
    const y = BOUCHE.y;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-a, y + haut);
    ctx.quadraticCurveTo(0, y + haut * 0.4, a, y + haut);
    ctx.bezierCurveTo(a * 0.92, y - bas * 0.75, a * 0.45, y - bas, 0, y - bas);
    ctx.bezierCurveTo(-a * 0.45, y - bas, -a * 0.92, y - bas * 0.75, -a, y + haut);
    ctx.closePath();
    ctx.fillStyle = '#5a1f1c';
    ctx.fill();
    ctx.strokeStyle = LEVRE;
    ctx.lineWidth = 0.0016;
    ctx.stroke();
    ctx.clip();
    if (dents) {
      ctx.fillStyle = '#f7efe6';
      ctx.fillRect(-a, y + haut * 0.4 - 0.0035, 2 * a, 0.01);
    }
    if (langue) this.ellipse(0, y - bas * 0.95, a * 0.62, bas * 0.5, '#d9695f');
    ctx.restore();
  }

  bouche(nom) {
    this.halo(0, 1.146, 0.022, 0.02, '226, 120, 88', 0.45);
    const { demi, releve } = BOUCHE;
    const ouverte = { ouverte: [0.025, 0.004, 0.019, { langue: true, dents: true }], o: [0.0075, 0.004, 0.0085], baille: [0.0125, 0.007, 0.019, { langue: true }], souffle: [0.0095, 0.0025, 0.007], detendue: [0.008, 0.001, 0.0035] }[nom];
    if (ouverte) {
      this.fente(...ouverte);
      return;
    }
    this.halo(0, BOUCHE.y - 0.0055, 0.026, 0.0085, '214, 112, 88', 0.42); // lèvre du bas
    if (nom === 'sourire') this.trait(demi, releve);
    else if (nom === 'grandSourire') this.trait(demi * 1.12, releve * 1.9, { e: 0.0015 });
    else if (nom === 'petite') this.trait(demi * 0.6, releve * 0.4);
    else if (nom === 'plate') this.trait(demi * 0.8, -0.0008, { e: 0.0015 });
    else this.trait(demi * 0.95, releve * 0.7, { penche: 0.003, e: 0.0014 }); // coin
  }
}

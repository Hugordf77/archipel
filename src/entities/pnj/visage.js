// Visage peint des PNJ : même famille que le héros (entities/character/face.js : œil à iris en dégradé,
// pupille d'encre, un seul reflet, trait de cils en haut ; sourcils en fuseau ; joues rosées ; bouche peinte
// sur le pli des lèvres du visage sculpté), avec cinq formes d'yeux, seize iris, cinq sourcils, cinq
// bouches, rides et taches de rousseur. Peint dans un canvas à la disposition de l'atlas du héros (4 × 5
// cases ; case 0 : yeux ouverts, 1 : yeux fermés, 8 : bouche), en cases de 128 px : le shader du visage
// (toonMaterial, FACE) s'en sert tel quel, sur la même calotte sculptée (tete.js, visageGeometry).
// Un visage = une clé (traits du génome) ; les PNJ aux mêmes traits partagent la texture (cache).
import * as THREE from 'three';
import { FACE, cellUV } from '../character/face.js';
import { CHEVEUX, IRIS } from './catalogue.js';
import { mulberry32 } from '../../core/random.js';

const COLS = 4;
const ROWS = 5;
const CELL = 128;
export const CASE = { ouverts: 0, fermes: 1, bouche: 8 };
// repère « mètres du crâne de référence » de l'atlas (face.js : ATLAS_R = 0,28)
const ATLAS_R = 0.28;
const SPAN_X = FACE.PHI * ATLAS_R * FACE.SX;
const TOP_M = FACE.TOP * ATLAS_R * FACE.SY;
const SPAN_Y = (FACE.TOP + FACE.BOT) * ATLAS_R * FACE.SY;

const INK = '#3d3049';
const MOUTH_INK = '#7b4f5e';
const SCLERA = '#fdf8f0';
const CREME = '#fbf0dc';
const EYE_X = 0.11;
const EYE_Y = -0.04;
const MOUTH_Y = -0.176;
const CHEEK = { x: 0.16, y: -0.12, rx: 0.046, ry: 0.028 };

// Formes d'yeux : largeur, hauteur, paupière haute (part cachée), bas relevé (rieurs), pente du coin
// extérieur (> 0 relevé, < 0 tombant)
export const FORMES = {
  amande: { w: 0.112, h: 0.094, lid: 0.12, bas: 0, pente: 0.14 },
  ronds: { w: 0.104, h: 0.112, lid: 0, bas: 0, pente: 0.02 },
  tombants: { w: 0.11, h: 0.096, lid: 0.18, bas: 0, pente: -0.16 },
  rieurs: { w: 0.11, h: 0.1, lid: 0.06, bas: 0.32, pente: 0.08 },
  miclos: { w: 0.11, h: 0.1, lid: 0.44, bas: 0.06, pente: 0 },
};

const mix = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

// traits d'un génome qui changent la peinture
export function traitsVisage(g) {
  return {
    forme: g.yeux.forme, iris: g.yeux.iris, taille: g.yeux.taille, ecart: g.yeux.ecart,
    sourcils: g.sourcils, bouche: g.bouche, rides: g.peau.rides, taches: g.peau.taches, joues: g.peau.joues,
    sourcil: mix(CHEVEUX[g.cheveux.couleur], INK, 0.22), graine: g.peau.taches ? g.graine % 997 : 0,
  };
}
export const cleVisage = (t) => JSON.stringify(t);

class Peintre {
  constructor(ctx) {
    this.ctx = ctx;
  }

  cell(i) {
    const ctx = this.ctx;
    const x0 = (i % COLS) * CELL;
    const y0 = Math.floor(i / COLS) * CELL;
    ctx.restore();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(x0 + 1, y0 + 1, CELL - 2, CELL - 2);
    ctx.clip();
    ctx.setTransform(CELL / SPAN_X, 0, 0, -CELL / SPAN_Y, x0 + CELL / 2, y0 + TOP_M * (CELL / SPAN_Y));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  joues(alpha) {
    const ctx = this.ctx;
    for (const sx of [-1, 1]) {
      ctx.save();
      ctx.translate(sx * CHEEK.x, CHEEK.y);
      ctx.scale(1, CHEEK.ry / CHEEK.rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, CHEEK.rx);
      g.addColorStop(0, `rgba(244, 150, 146, ${alpha})`);
      g.addColorStop(0.55, `rgba(244, 150, 146, ${alpha * 0.6})`);
      g.addColorStop(1, 'rgba(244, 150, 146, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, CHEEK.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // taches de rousseur : points doux sur les pommettes et l'arête du nez (graine du génome)
  taches(n, graine) {
    const ctx = this.ctx;
    const r = mulberry32(graine + 17);
    ctx.fillStyle = 'rgba(176, 112, 82, 0.55)';
    for (let i = 0; i < n; i++) {
      const sx = i % 2 ? 1 : -1;
      const x = sx * (0.05 + r() * 0.12);
      const y = -0.1 - r() * 0.05 + Math.abs(x) * 0.12;
      ctx.beginPath();
      ctx.arc(x, y, 0.0045 + r() * 0.003, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // sourcils : fuseau (fins, droits, arqués), large (épais), ou mèches (broussailleux)
  sourcils(t, F, dy = 0) {
    const ctx = this.ctx;
    const ep = { fins: 0.005, droits: 0.0065, arques: 0.006, epais: 0.011, broussailleux: 0.012 }[t.sourcils];
    const arc = { fins: 0.008, droits: 0.001, arques: 0.017, epais: 0.006, broussailleux: 0.004 }[t.sourcils];
    const pente = F.pente < 0 ? -0.006 : 0.002;
    ctx.fillStyle = t.sourcil;
    ctx.strokeStyle = t.sourcil;
    for (const sx of [-1, 1]) {
      const cx = sx * (EYE_X + t.ecart * 0.01 + 0.006);
      const y = EYE_Y + (F.h * t.taille) / 2 + 0.03 + dy;
      const xi = cx - sx * 0.04;
      const xo = cx + sx * 0.048;
      const yo = y - 0.007 + pente;
      if (t.sourcils === 'broussailleux') {
        ctx.lineWidth = 0.0045;
        for (let k = 0; k < 7; k++) {
          const u = k / 6;
          const x = xi + (xo - xi) * u;
          const yy = y + (yo - y) * u + arc * Math.sin(Math.PI * u);
          ctx.beginPath();
          ctx.moveTo(x - sx * 0.006, yy - 0.007);
          ctx.lineTo(x + sx * 0.008, yy + 0.006);
          ctx.stroke();
        }
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(xi, y + ep);
      ctx.quadraticCurveTo(cx, y + arc + ep, xo, yo + ep * 0.2);
      ctx.quadraticCurveTo(cx, y + arc - ep * 0.7, xi, y - ep * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(xi, y, ep * 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // œil ouvert de forme F
  oeil(cx, sx, F, t) {
    const ctx = this.ctx;
    const w = F.w * t.taille;
    const h = F.h * t.taille;
    const xi = cx - (sx * w) / 2;
    const xo = cx + (sx * w) / 2;
    const yi = EYE_Y - h * 0.04;
    const yo = EYE_Y + h * F.pente * 1.6;
    const haut = EYE_Y + h / 2;
    const bas = EYE_Y - h / 2 + h * F.bas;
    const contour = () => {
      ctx.beginPath();
      ctx.moveTo(xi, yi);
      ctx.bezierCurveTo(xi + sx * w * 0.06, haut - h * 0.06, cx - sx * w * 0.2, haut, cx + sx * w * 0.06, haut);
      ctx.bezierCurveTo(cx + sx * w * 0.3, haut, xo - sx * w * 0.06, yo + h * 0.3, xo, yo);
      ctx.bezierCurveTo(xo - sx * w * 0.04, yo - h * 0.28, cx + sx * w * 0.24, bas, cx, bas);
      ctx.bezierCurveTo(cx - sx * w * 0.3, bas, xi + sx * w * 0.02, yi - h * 0.3, xi, yi);
      ctx.closePath();
    };
    const paupiere = haut - h * F.lid;
    ctx.save();
    contour();
    ctx.clip();
    if (F.lid > 0) {
      ctx.beginPath();
      ctx.rect(cx - w, EYE_Y - h, w * 2, paupiere - (EYE_Y - h));
      ctx.clip();
    }
    ctx.fillStyle = SCLERA;
    ctx.fillRect(cx - w, EYE_Y - h, w * 2, h * 2);
    const base = IRIS[t.iris];
    const irx = w * 0.37;
    const iry = h * 0.47;
    const iy = EYE_Y + h * 0.05;
    const g = ctx.createLinearGradient(0, iy + iry, 0, iy - iry);
    g.addColorStop(0, mix(base, INK, 0.5));
    g.addColorStop(0.45, base);
    g.addColorStop(1, mix(base, CREME, 0.38));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, iy, irx, iry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(cx, iy + iry * 0.06, irx * 0.42, iry * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx + sx * irx * 0.34, iy + iry * 0.36, irx * 0.28, iry * 0.2, sx * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // trait de cils : suit la paupière (le haut de l'œil, ou la paupière baissée), dépasse le coin extérieur
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.0075 * t.taille;
    ctx.beginPath();
    const yl = F.lid > 0 ? paupiere : haut;
    ctx.moveTo(xi, yi + 0.002);
    ctx.bezierCurveTo(cx - sx * w * 0.2, yl, cx + sx * w * 0.25, yl, xo + sx * w * 0.08, yo + h * 0.08);
    ctx.stroke();
    // rieurs : petit pli sous l'œil
    if (F.bas > 0.2) {
      ctx.lineWidth = 0.004;
      ctx.strokeStyle = mix(INK, '#f4a28c', 0.45);
      ctx.beginPath();
      ctx.moveTo(cx - sx * w * 0.38, bas - 0.006);
      ctx.quadraticCurveTo(cx, bas - 0.016, cx + sx * w * 0.42, bas - 0.002);
      ctx.stroke();
    }
  }

  // yeux fermés : arcs de la paupière
  oeilFerme(cx, sx, F, t) {
    const ctx = this.ctx;
    const w = F.w * t.taille;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.008 * t.taille;
    ctx.beginPath();
    ctx.moveTo(cx - (sx * w) / 2, EYE_Y);
    ctx.quadraticCurveTo(cx, EYE_Y - 0.02, cx + (sx * w) / 2 + sx * 0.006, EYE_Y + F.pente * 0.08);
    ctx.stroke();
  }

  // rides : pattes d'oie (1), plus cernes, plis de la bouche et front (2)
  rides(n, F, t) {
    if (!n) return;
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(150, 96, 92, 0.5)';
    ctx.lineWidth = 0.0035;
    for (const sx of [-1, 1]) {
      const x = sx * (EYE_X + t.ecart * 0.01 + (F.w * t.taille) / 2 + 0.012);
      for (const dy of [0.006, -0.008]) {
        ctx.beginPath();
        ctx.moveTo(x, EYE_Y + dy);
        ctx.lineTo(x + sx * 0.016, EYE_Y + dy * 1.8);
        ctx.stroke();
      }
      if (n > 1) {
        ctx.beginPath();
        ctx.arc(sx * (EYE_X + t.ecart * 0.01), EYE_Y - 0.03, 0.03, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sx * 0.052, -0.13);
        ctx.quadraticCurveTo(sx * 0.07, -0.16, sx * 0.064, -0.19);
        ctx.stroke();
      }
    }
    if (n > 1) {
      for (const y of [0.075, 0.093]) {
        ctx.beginPath();
        ctx.moveTo(-0.07, y);
        ctx.quadraticCurveTo(0, y + 0.008, 0.07, y);
        ctx.stroke();
      }
    }
  }

  yeux(t, ferme) {
    const F = FORMES[t.forme];
    this.joues(0.25 + t.joues * 0.4);
    if (t.taches) this.taches(t.taches * 9, t.graine);
    this.rides(t.rides, F, t);
    for (const sx of [-1, 1]) {
      const cx = sx * (EYE_X + t.ecart * 0.01);
      if (ferme) this.oeilFerme(cx, sx, F, t);
      else this.oeil(cx, sx, F, t);
    }
    this.sourcils(t, F, ferme ? -0.006 : 0);
  }

  bouche(t) {
    const ctx = this.ctx;
    const y = MOUTH_Y;
    ctx.strokeStyle = MOUTH_INK;
    ctx.fillStyle = MOUTH_INK;
    ctx.lineWidth = 0.008;
    const arc = (w, d) => {
      ctx.beginPath();
      ctx.moveTo(-w, y + d * 0.2);
      ctx.quadraticCurveTo(0, y - d, w, y + d * 0.2);
      ctx.stroke();
    };
    if (t.bouche === 'sourire') arc(0.034, 0.016);
    else if (t.bouche === 'petite') arc(0.02, 0.01);
    else if (t.bouche === 'moue') {
      ctx.beginPath();
      ctx.moveTo(-0.024, y - 0.004);
      ctx.quadraticCurveTo(0, y + 0.006, 0.024, y - 0.004);
      ctx.stroke();
    } else {
      // large et rieuse : bouche ouverte en D, langue rose ; rieuse plus large et plus haute
      const w = t.bouche === 'rieuse' ? 0.044 : 0.036;
      const d = t.bouche === 'rieuse' ? 0.036 : 0.028;
      ctx.beginPath();
      ctx.moveTo(-w, y + 0.004);
      ctx.quadraticCurveTo(0, y + 0.012, w, y + 0.004);
      ctx.quadraticCurveTo(w * 0.7, y - d, 0, y - d);
      ctx.quadraticCurveTo(-w * 0.7, y - d, -w, y + 0.004);
      ctx.fill();
      ctx.fillStyle = '#e98a8a';
      ctx.beginPath();
      ctx.ellipse(0, y - d * 0.72, w * 0.45, d * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// cache : clé du visage → { texture, canvas, n } (n : PNJ qui s'en servent)
const CACHE = new Map();

export function peindreVisage(t) {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;
  const ctx = canvas.getContext('2d');
  const P = new Peintre(ctx);
  ctx.save();
  P.cell(CASE.ouverts);
  P.yeux(t, false);
  P.cell(CASE.fermes);
  P.yeux(t, true);
  P.cell(CASE.bouche);
  P.bouche(t);
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.premultiplyAlpha = true;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return { canvas, texture };
}

// texture du visage d'un génome (partagée entre PNJ aux mêmes traits)
export function texturePnj(g) {
  const t = traitsVisage(g);
  const k = cleVisage(t);
  let e = CACHE.get(k);
  if (!e) {
    e = { ...peindreVisage(t), n: 0 };
    CACHE.set(k, e);
  }
  e.n++;
  return { texture: e.texture, cle: k };
}
export function relacherVisage(k) {
  const e = CACHE.get(k);
  if (!e) return;
  if (--e.n <= 0) {
    e.texture.dispose();
    CACHE.delete(k);
  }
}
export const casesVisage = (ferme) => ({ yeux: cellUV(ferme ? CASE.fermes : CASE.ouverts), bouche: cellUV(CASE.bouche) });

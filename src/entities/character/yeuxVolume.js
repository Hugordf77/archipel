// Yeux du joueur en volume (14/12/2026 ; avant : peints sur le visage, visageJoueur.js).
// La peau est percée de deux fentes (shader du visage, define FENTES) ; derrière, deux globes portent l'iris, creusé sous
// la cornée (define OEIL) ; le bord des paupières et les cils sont de petites bandes refaites quand la fente change.
// Fermer l'œil, c'est refermer la fente : la peau revient d'elle-même, d'un mouvement continu.
// Cotes en mètres affichés, vues de face, comme le relief sculpté (scripts/modeles/personnage/blender/tete.py, OEIL).
// Dans un œil, u va de −1 (nez) à +1 (tempe). La forme de la fente (bordsOeil) existe deux fois : ici et dans
// render/shaders/materials.js (OEIL_GLSL) ; tests/yeux.test.js vérifie qu'elles disent la même chose.
import * as THREE from 'three';
import { GABARIT, B, ID } from '../../models/personnage/index.js';
import { CADRE_VISAGE } from '../../models/personnage/corps/sculpte.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { EYE } from './face.js';

// ouverture relevée sur la planche (14/12/2026 ; le relief de tete.py est taillé un peu plus large : 0,0365 × 0,0360)
export const OEIL = { x: 0.07, y: 1.185, a: 0.0335, b: 0.0326 };
const FORMES = { ovale: { a: 1, b: 1, c: 0 }, rond: { a: 1.03, b: 1.03, c: 0 }, amande: { a: 1.04, b: 0.92, c: 0.08 } };
const CILS = new THREE.Color('#1c0e0b');
// cils du haut, dessin validé dans Blender (visage.py, cils) : épaisseur de la bande (m) le long du bord de l'œil, en degrés
// (0 la tempe, 90 le haut, 180 le nez) ; elle naît fine au nez, s'épaissit en haut et s'efface sous le coin de la tempe
const EPAIS = [[-42, 0.00005], [-24, 0.0016], [-6, 0.0038], [14, 0.005], [45, 0.0058], [90, 0.0062], [128, 0.0046], [155, 0.0027], [176, 0.001], [188, 0.00005]];
function epaisseur(deg) {
  let i = 0;
  while (i < EPAIS.length - 2 && deg > EPAIS[i + 1][0]) i++;
  const [[a, u], [b, v]] = [EPAIS[i], EPAIS[i + 1]];
  const t = Math.min(1, Math.max(0, (deg - a) / (b - a)));
  // pentes moyennes aux nœuds (Hermite)
  const pente = (j) => (j <= 0 || j >= EPAIS.length - 1 ? 0 : (EPAIS[j + 1][1] - EPAIS[j - 1][1]) / (EPAIS[j + 1][0] - EPAIS[j - 1][0]));
  const [p, q] = [pente(i) * (b - a), pente(i + 1) * (b - a)];
  return Math.max(0.00005, u + t * (p + t * (3 * (v - u) - 2 * p - q + t * (p + q - 2 * (v - u)))));
}
// pointes courtes au coin de la tempe : place sur la bande, sens (degrés), longueur, épaisseur (m)
const POINTES = [[28, 32, 0.0034, 0.0016], [8, 12, 0.0044, 0.0019], [-10, -12, 0.002, 0.0012]];

// Gestes, par case d'yeux (face.js, EYE). c : fermeture (0 à 1) ; y0, k : ligne des paupières closes, y0 + k (1 − u²) ;
// fronce : paupière baissée vers le nez ; bas : paupière du bas remontée (0 à 1) ; clin : fermeture en plus [gauche, droite] ; iris, taille : échelles ; regard : [x, y] en m
const SOMMEIL = { y0: -0.008, k: -0.012 };
const BASE = { c: 0, ...SOMMEIL, fronce: 0, bas: 0, clin: [0, 0], iris: 1, taille: 1, regard: [0, 0] };
export const GESTES = {
  [EYE.ouverts]: BASE,
  [EYE.grands]: { ...BASE, iris: 0.8, taille: 1.05 },
  [EYE.micl]: { ...BASE, c: 0.46, regard: [0, -0.004] },
  [EYE.concentre]: { ...BASE, c: 0.11, fronce: 0.006 },
  [EYE.effort]: { ...BASE, c: 0.33, fronce: 0.007 },
  [EYE.pensif]: { ...BASE, c: 0.03, regard: [0.007, 0.006] },
  [EYE.fermes]: { ...BASE, c: 1 },
  [EYE.joie]: { ...BASE, c: 1, y0: -0.012, k: 0.02 },
};

// bords de la fente en u : [haut, bas], en m depuis le centre de l'œil. f : { a, b, c, y0, k, fronce, bas }
export function bordsOeil(u, f) {
  const s = Math.sqrt(Math.max(0, 1 - u * u));
  const clos = f.y0 + f.k * (1 - u * u);
  const haut = f.b * s * (1 - f.c) + clos * f.c - f.fronce * s * (0.5 - 0.5 * u) * (1 - f.c);
  const bas = -f.b * s * (1 - f.c ** 3) * (1 - (f.bas || 0)) + clos * f.c ** 3;
  return [haut, bas];
}

// Relief de la peau autour de l'œil droit (x > 0), lu une fois sur le maillage de la tête : z affiché sur une grille
const G = 33;
const CADRE_OEIL = { x0: 0.012, x1: 0.132, y0: 1.125, y1: 1.245 };
export function reliefPeau(geo, CADRE = CADRE_OEIL) {
  const e = GABARIT.tete;
  const p = GABARIT.REST[B.HEAD];
  const dy = GABARIT.HC - p[1];
  const P = geo.attributes.position;
  const z = new Float32Array(G * G).fill(-1);
  const t = [0, 1, 2].map(() => [0, 0, 0]);
  for (let i = 0; i < geo.index.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const j = geo.index.getX(i + k);
      t[k][0] = P.getX(j) * e[0] + p[0];
      t[k][1] = (P.getY(j) + dy) * e[1] + p[1];
      t[k][2] = P.getZ(j) * e[2] + p[2];
    }
    const [a, b, c] = t;
    const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(det) < 1e-12 || Math.max(a[2], b[2], c[2]) < 0.03) continue;
    const gx = (x) => ((x - CADRE.x0) / (CADRE.x1 - CADRE.x0)) * (G - 1);
    const gy = (y) => ((y - CADRE.y0) / (CADRE.y1 - CADRE.y0)) * (G - 1);
    const i0 = Math.max(0, Math.ceil(gx(Math.min(a[0], b[0], c[0])) - 1e-6));
    const i1 = Math.min(G - 1, Math.floor(gx(Math.max(a[0], b[0], c[0])) + 1e-6));
    const j0 = Math.max(0, Math.ceil(gy(Math.min(a[1], b[1], c[1])) - 1e-6));
    const j1 = Math.min(G - 1, Math.floor(gy(Math.max(a[1], b[1], c[1])) + 1e-6));
    for (let jy = j0; jy <= j1; jy++) {
      for (let ix = i0; ix <= i1; ix++) {
        const x = CADRE.x0 + (ix / (G - 1)) * (CADRE.x1 - CADRE.x0);
        const y = CADRE.y0 + (jy / (G - 1)) * (CADRE.y1 - CADRE.y0);
        const l0 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det;
        const l1 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det;
        const l2 = 1 - l0 - l1;
        if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue;
        const h = l0 * a[2] + l1 * b[2] + l2 * c[2];
        if (h > z[jy * G + ix]) z[jy * G + ix] = h;
      }
    }
  }
  return (x, y) => {
    const fx = Math.min(G - 1.001, Math.max(0, ((x - CADRE.x0) / (CADRE.x1 - CADRE.x0)) * (G - 1)));
    const fy = Math.min(G - 1.001, Math.max(0, ((y - CADRE.y0) / (CADRE.y1 - CADRE.y0)) * (G - 1)));
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const u = fx - ix;
    const v = fy - iy;
    const A = iy * G + ix;
    return (z[A] * (1 - u) + z[A + 1] * u) * (1 - v) + (z[A + G] * (1 - u) + z[A + G + 1] * u) * v;
  };
}

// Surface du globe, en hauteur devant le visage : le plan moyen de la peau sur l'œil, en retrait, bombé comme une
// bille ; toujours derrière la peau, pour que la paupière le couvre en se fermant
const RETRAIT = 0.0022;
const MARGE = 0.0016;
export function surfaceGlobe(peau) {
  // plan moyen (moindres carrés ; grille symétrique : les pentes se lisent séparément)
  let n = 0;
  let sz = 0;
  let sxz = 0;
  let syz = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = -6; i <= 6; i++) {
    for (let j = -6; j <= 6; j++) {
      const u = i / 6;
      const v = j / 6;
      if (u * u + v * v > 1) continue;
      const x = u * OEIL.a;
      const y = v * OEIL.b;
      const z = peau(OEIL.x + x, OEIL.y + y);
      n++;
      sz += z;
      sxz += x * z;
      syz += y * z;
      sxx += x * x;
      syy += y * y;
    }
  }
  const px = sxz / sxx;
  const py = syz / syy;
  const z0 = Math.max(sz / n, peau(OEIL.x, OEIL.y)) - RETRAIT;
  return (dx, dy) => {
    const q = Math.min(0.9, (dx / 0.078) ** 2 + (dy / 0.09) ** 2);
    const bille = z0 + px * dx + py * dy - 0.055 * (1 - Math.sqrt(1 - q));
    return Math.min(bille, peau(OEIL.x + dx, OEIL.y + dy) - MARGE);
  };
}

const COL = 28; // colonnes d'une bande, d'un coin à l'autre
const RANGS = 10; // cils (4), liseré de peau qui les borde (3), bord du bas (3)
const PAS = 4; // points le long d'une pointe de cils

// grille N × N vue une case sur trois (la dernière, sur deux)
function indexGrossier(idx, N) {
  const pasG = [];
  for (let i = 0; i < N; i += 3) pasG.push(i);
  pasG.push(N);
  const out = [];
  for (let o = 0; o < idx.length; o += N * N * 6) {
    const base = idx[o];
    const inverse = idx[o + 1] !== base + 1; // œil gauche : triangles retournés
    for (let j = 0; j < pasG.length - 1; j++) {
      for (let i = 0; i < pasG.length - 1; i++) {
        const s = (a, b) => base + pasG[b] * (N + 1) + pasG[a];
        const q = [s(i, j), s(i + 1, j), s(i + 1, j + 1), s(i, j + 1)];
        out.push(...(inverse ? [q[0], q[2], q[1], q[0], q[3], q[2]] : [q[0], q[1], q[2], q[0], q[2], q[3]]));
      }
    }
  }
  return new THREE.BufferAttribute(Uint16Array.from(out), 1);
}

export class YeuxVolume {
  constructor(tete) {
    // relief autour de chaque œil (le maillage n'est pas exactement symétrique), x vers la tempe
    const { x0, x1, y0, y1 } = CADRE_OEIL;
    const [droit, gauche] = [reliefPeau(tete), reliefPeau(tete, { x0: -x1, x1: -x0, y0, y1 })];
    this.peau = (x, y, s = 1) => (s < 0 ? gauche(-x, y) : droit(x, y));
    this.globe = surfaceGlobe(this.peau);
    const e = GABARIT.tete;
    const p = GABARIT.REST[B.HEAD];
    const dy = GABARIT.HC - p[1];
    this.local = (x, y, z, out, i) => {
      out[i] = (x - p[0]) / e[0];
      out[i + 1] = (y - p[1]) / e[1] - dy;
      out[i + 2] = (z - p[2]) / e[2];
    };
    // partagés par la peau (fentes) et les globes
    this.uniforms = {
      uOeil: { value: new THREE.Vector4(OEIL.x, OEIL.y, OEIL.a, OEIL.b) },
      uPaupiere: { value: new THREE.Vector4(0, SOMMEIL.y0, SOMMEIL.k, 0) },
      uPaupiere2: { value: new THREE.Vector4(0, 0, 0, 0) },
      uRegard: { value: new THREE.Vector4(0, 0, 1, 1) }, // x, y, taille de l'iris, sa hauteur relative
      uCadreVisage: { value: new THREE.Vector3(CADRE_VISAGE.x, CADRE_VISAGE.y0, CADRE_VISAGE.y1) },
    };
    this.flamme = 0; // flamme voulue au fond des yeux (0 à 1)
    this.group = new THREE.Group();
    this.group.name = 'yeux';
    const oeil = toonMaterial({ color: '#ffffff', id: ID.head, rim: 0, pigment: 0, outline: 0, character: true, rough: 0.35, oeil: true });
    Object.assign(oeil.uniforms, this.uniforms, { uFlamme: { value: (this.feu = new THREE.Vector2()) } });
    this.globes = new THREE.Mesh(this.geometrieGlobes(), oeil);
    const bord = toonMaterial({ vertexColors: true, id: ID.head, rim: 0.4, pigment: 0, outline: 0, character: true, chair: true, side: THREE.DoubleSide });
    this.bords = new THREE.Mesh(this.geometrieBords(), bord);
    this.bords.frustumCulled = false;
    this.group.add(this.globes, this.bords);
    this.forme = FORMES.ovale;
    this.geste = { ...BASE, regard: [0, 0], clin: [0, 0] };
    this.teinte = new THREE.Color('#e0a070');
    this.creux = new THREE.Color(); // peau au-dessus de l'œil, un peu plus rose et sombre (mesurée sur la carte de la tête)
    this.cligne = 1; // temps depuis le début du clignement, en part de sa durée (1 : fini)
    this.saccade = { t: 1, x: 0, y: 0, vx: 0, vy: 0 };
    this.cle = '';
    this.appliquer();
  }

  // perce la peau : mêmes uniformes que les globes
  percer(matiere) {
    Object.assign(matiere.uniforms, this.uniforms);
  }

  regler({ forme = 'ovale', peau = null } = {}) {
    this.forme = FORMES[forme] || FORMES.ovale;
    if (peau !== null) this.teinte.set(peau);
    this.cle = '';
    this.appliquer();
  }

  geometrieGlobes() {
    const N = 17;
    const n = (N + 1) * (N + 1);
    const pos = new Float32Array(n * 6);
    const uv = new Float32Array(n * 4);
    const idx = [];
    let k = 0;
    for (const s of [1, -1]) {
      const k0 = k;
      for (let j = 0; j <= N; j++) {
        for (let i = 0; i <= N; i++) {
          // carré vers disque : pas de coins qui dépasseraient de la joue
          const a = (i / N) * 2 - 1;
          const b = (j / N) * 2 - 1;
          const dx = a * Math.sqrt(1 - (b * b) / 2) * OEIL.a * 1.14;
          const dy = b * Math.sqrt(1 - (a * a) / 2) * OEIL.b * 1.14;
          this.local(s * (OEIL.x + dx), OEIL.y + dy, this.globe(dx, dy), pos, k * 3);
          uv[k * 2] = s * dx + s; // le côté dans l'unité : décodé par le shader
          uv[k * 2 + 1] = dy;
          k++;
        }
      }
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const a = k0 + j * (N + 1) + i;
          const q = [a, a + 1, a + N + 2, a, a + N + 2, a + N + 1];
          idx.push(...(s > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]));
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  geometrieBords() {
    const parOeil = (COL + 1) * RANGS + POINTES.length * PAS * 2;
    const g = new THREE.BufferGeometry();
    const attr = () => new THREE.BufferAttribute(new Float32Array(parOeil * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', attr());
    g.setAttribute('normal', attr());
    g.setAttribute('color', attr());
    const idx = [];
    for (const o of [0, parOeil]) {
      for (const r of [0, 1, 2, 4, 5, 7, 8]) { // rien d'une bande à l'autre
        for (let i = 0; i < COL; i++) {
          const a = o + r * (COL + 1) + i;
          const b = a + COL + 1;
          idx.push(a, a + 1, b + 1, a, b + 1, b);
        }
      }
      for (let m = 0; m < POINTES.length; m++) {
        for (let i = 0; i < PAS - 1; i++) {
          const a = o + (COL + 1) * RANGS + (m * PAS + i) * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
    }
    g.setIndex(idx);
    return g;
  }

  // forme courante de la fente (bordsOeil) ; cote : −1 gauche, 1 droite
  fente(cote = 0) {
    const { geste: q, forme: f } = this;
    const clin = cote ? q.clin[cote > 0 ? 1 : 0] : 0;
    const c = f.c + (1 - f.c) * Math.max(q.c, clin, this.paupiere ?? 0);
    return { a: OEIL.a * f.a * q.taille, b: OEIL.b * f.b * q.taille, c, y0: q.y0, k: q.k, fronce: q.fronce, bas: q.bas };
  }

  // uniformes, et bandes des paupières si la fente a bougé
  appliquer() {
    const f = this.fente();
    const u = this.uniforms;
    u.uOeil.value.set(OEIL.x, OEIL.y, f.a, f.b);
    u.uPaupiere.value.set(f.c, f.y0, f.k, f.fronce);
    const q = this.geste;
    const s = this.saccade;
    const [g, d] = [this.fente(-1), this.fente(1)];
    u.uPaupiere2.value.set(q.bas, g.c, d.c, 0);
    u.uRegard.value.set(q.regard[0] + s.x, q.regard[1] + s.y, q.iris, this.forme.b);
    const cle = [f.a, f.b, g.c, d.c, f.y0, f.k, f.fronce, f.bas].map((x) => x.toFixed(5)).join();
    if (cle === this.cle) return;
    this.cle = cle;
    this.tracer(d, g);
  }

  tracer(droite, gauche) {
    const g = this.bords.geometry;
    const P = g.attributes.position.array;
    const C = g.attributes.color.array;
    const c = this._c ??= new THREE.Color();
    this.creux.copy(this.teinte).multiply(c.setRGB(0.93, 0.875, 0.85));
    const parOeil = (COL + 1) * RANGS + POINTES.length * PAS * 2;
    const poser = (k, s, dx, dy, z, teinte, ton) => {
      this.local(s * (OEIL.x + dx), OEIL.y + dy, z, P, k * 3);
      c.copy(teinte).multiplyScalar(ton).toArray(C, k * 3);
    };
    for (const [o, s, f] of [[0, 1, droite], [parOeil, -1, gauche]]) {
      // point à la distance d du bord (vers le dehors) à l'angle deg ; l'œil clos, le bord se couche sur la ligne des paupières
      const bord = (deg, d, haut) => {
        const t = (deg * Math.PI) / 180;
        const u = Math.cos(t);
        let [h, b] = bordsOeil(u, f);
        if (h < b) h = b = (h + b) / 2;
        let nx = u * f.b * (1 - f.c);
        let ny = Math.sin(t) * f.a * (1 - f.c);
        const l = Math.hypot(nx, ny) || 1;
        const pente = (2 * f.k * u) / f.a; // ligne close : sa normale, vers le haut ou le bas
        const q = Math.hypot(pente, 1) * (haut ? 1 : -1);
        nx = (nx / l) * (1 - f.c) + (pente / q) * f.c;
        ny = (ny / l) * (1 - f.c) + (1 / q) * f.c;
        const m = Math.hypot(nx, ny) || 1;
        return [u * f.a + (nx / m) * d, (Math.sin(t) >= 0 ? h : b) + (ny / m) * d];
      };
      const point = (r, i, deg, d, z, teinte, ton, haut) => {
        const [x, y] = bord(deg, d, haut);
        poser(o + r * (COL + 1) + i, s, x, y, z === null ? this.globe(x, y) - 0.0008 : this.peau(OEIL.x + x, OEIL.y + y, s) + z, teinte, ton);
      };
      // sous les coins, la bande rentre quand l'œil se ferme
      const place = (h) => (h < 0 ? h * (1 - f.c) : h > 180 ? 180 + (h - 180) * (1 - f.c) : h);
      for (let i = 0; i <= COL; i++) {
        const h = -42 + (230 * i) / COL;
        const E = epaisseur(h);
        const k = Math.min(1, E / 0.003);
        const fin = Math.min(1, E / 0.0012);
        const a = place(h);
        point(0, i, a, -0.0012 * fin, null, CILS, 0.86, true);
        point(1, i, a, -0.0004 * fin + 0.1 * E, 0.0004 * fin + 0.0009 * k, CILS, 1, true);
        point(2, i, a, 0.55 * E, 0.0004 * fin + 0.0015 * k, CILS, 1.12, true);
        point(3, i, a, E, 0.0001, CILS, 1.4, true);
        point(4, i, a, 0.92 * E, 0.0002, this.creux, 0.92, true);
        point(5, i, a, E + 0.0006 * k, 0.0005 * k + 0.0001, this.creux, 1.01, true);
        point(6, i, a, E + 0.0012 * k + 0.0002, -0.0002, this.creux, 1, true);
        // en bas, la peau touche le globe sans trait
        const b = -180 + (180 * i) / COL;
        point(7, i, b, -0.001, null, this.teinte, 0.75, false);
        point(8, i, b, 0.0002, 0.0002, this.teinte, 0.92, false);
        point(9, i, b, 0.0018, -0.0002, this.teinte, 1, false);
      }
      POINTES.forEach(([deg, sens, l, ep], m) => {
        // elles sortent du bord de la bande, montent l'œil ouvert, retombent l'œil clos
        const [x0, y0] = bord(place(deg), epaisseur(deg) - 0.0016, true);
        for (let i = 0; i < PAS; i++) {
          const t = i / (PAS - 1);
          const a = ((sens + 16 * t) * (1 - 1.5 * f.c) * Math.PI) / 180;
          const x = x0 + (l + 0.0016) * t * Math.cos(a);
          const y = y0 + (l + 0.0016) * t * Math.sin(a);
          const e = ep * (1 - t) ** 0.85 + 0.00008;
          const k = o + (COL + 1) * RANGS + (m * PAS + i) * 2;
          const z = this.peau(OEIL.x + x, OEIL.y + y, s) + 0.0015 - 0.0005 * t;
          poser(k, s, x + e * Math.sin(a), y - e * Math.cos(a), z, CILS, 1.08);
          poser(k + 1, s, x - e * Math.sin(a), y + e * Math.cos(a), z, CILS, 1.08);
        }
      });
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.computeVertexNormals();
  }

  // de loin : globes à gros grains, cils sans leur liseré de peau ni leurs pointes
  finesse(niveau) {
    const g = this.globes.geometry;
    const b = this.bords.geometry;
    if (!this._index) {
      const parOeil = (COL + 1) * RANGS + POINTES.length * PAS * 2;
      const cils = (v) => [0, 1, 2, 3, 7, 8, 9].includes(Math.floor((v % parOeil) / (COL + 1)));
      const loin = [];
      for (let i = 0; i < b.index.count; i += 3) {
        const t = [0, 1, 2].map((k) => b.index.getX(i + k));
        if (t.every(cils)) loin.push(...t);
      }
      this._index = [[g.index, b.index], [indexGrossier(g.index.array, 17), new THREE.BufferAttribute(Uint16Array.from(loin), 1)]];
    }
    const [globes, bords] = this._index[niveau];
    g.setIndex(globes);
    b.setIndex(bords);
  }

  // flamme au fond des yeux (combat) : elle monte vite, retombe lentement ; à redire quand elle change
  flamber(force) {
    this.flamme = Math.min(1, Math.max(0, force));
  }

  cligner() {
    if (this.cligne >= 1) this.cligne = 0;
  }

  // va tout de suite à un geste (bancs de capture)
  figer(oeil) {
    const q = typeof oeil === 'object' ? { ...BASE, ...oeil } : GESTES[oeil] || BASE;
    this.geste = { ...q, regard: [...q.regard], clin: [...q.clin] };
    this.cligne = 1;
    this.paupiere = 0;
    Object.assign(this.saccade, { x: 0, y: 0, vx: 0, vy: 0, t: 1 });
    this.appliquer();
  }

  // oeil : geste voulu (champs de BASE), ou case EYE de l'expression ; tourne : la tête qui tourne (rad/s), les yeux la devancent
  update(dt, oeil, tourne = 0) {
    const but = typeof oeil === 'object' ? oeil : GESTES[oeil] || BASE;
    this.feu.x += (this.flamme - this.feu.x) * (1 - Math.exp(-dt * (this.flamme > this.feu.x ? 6 : 1.4)));
    if (this.feu.x < 0.002 && !this.flamme) this.feu.set(0, 0);
    else this.feu.y += dt;
    const q = this.geste;
    const k = 1 - Math.exp(-dt * 20);
    // ligne des paupières : choisie avant de se fermer, pas en pleine fermeture
    const kl = q.c < 0.15 ? 1 : k;
    q.y0 += (but.y0 - q.y0) * kl;
    q.k += (but.k - q.k) * kl;
    for (const n of ['c', 'fronce', 'bas', 'iris', 'taille']) q[n] += (but[n] - q[n]) * k;
    for (const n of [0, 1]) {
      q.regard[n] += (but.regard[n] - q.regard[n]) * k;
      q.clin[n] += (but.clin[n] - q.clin[n]) * k;
    }
    // clignement : descend vite, remonte plus doucement
    if (this.cligne < 1) this.cligne = Math.min(1, this.cligne + dt / 0.2);
    const t = this.cligne;
    const x = t < 0.35 ? t / 0.35 : t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
    this.paupiere = t >= 1 ? 0 : x * x * (3 - 2 * x);
    // petits sauts du regard : un œil ne reste jamais fixe
    const s = this.saccade;
    s.t -= dt;
    if (s.t < 0) {
      s.t = 0.5 + Math.random() * 2.2;
      const loin = Math.random() < 0.3 ? 1 : 0.35;
      s.vx = (Math.random() - 0.5) * 0.009 * loin;
      s.vy = (Math.random() - 0.5) * 0.004 * loin;
    }
    const ks = 1 - Math.exp(-dt * 45);
    const devance = Math.max(-0.006, Math.min(0.006, tourne * 0.006));
    s.x += (s.vx + devance - s.x) * ks;
    s.y += (s.vy - s.y) * ks;
    this.appliquer();
  }
}

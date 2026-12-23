// Relief au mètre et maillages d'une île. Le même code tourne dans le Worker
// (construction des tuiles) et sur le fil principal (sol pour la marche) : les
// deux voient exactement le même terrain.
//  - hauteur = bicubique de la grille de 4 m + relief fin (amplitude par zone)
//    + lit des rivières au mètre + terrassements du joueur
//  - LOD1 : grille de 4 m ; LOD2 : silhouette 32 × 32 ; LOD0 : tuiles de 64 m
import { makeNoise, fbm } from '../../../core/noise.js';
import { mulberry32 } from '../../../core/random.js';
import { bilinear, bicubic, stableId, smooth } from './grid.js';
import { Z, bloomBand, BLOOM_IDS, bloomColorOf } from './zones.js';
import { KINDS, KIND_INDEX, STRIDE } from './kinds.js';
import { reliefContext, baseHeight } from './relief.js';
import { COUCHE } from '../../edition/terrain.js';
import { decalage } from '../../edition/formes.js';
import { solEaux, niveauEaux, coupeEaux, toucheEaux } from '../../edition/eaux.js';
import { contexteMer, hauteurMerPinceau } from './mer.js';
import { BIOME_IDS, formeZone, snowLine, laveVive } from './forme.js';
import { BIOMES } from '../biomes.js';
import { sansArbres } from '../../arbres.js';
import { herbeTile, biomesTuile } from './herbe.js';

export const TILE = 64;
const BUCKET = 16;
// eau et berge au mètre, sans digue : la grille de 4 m la porte déjà (celle de la mer passe sous celle d'une île)
const PRES = { pres: true, digue: Infinity };
// relief à 4 m et silhouettes : l'eau de l'Atelier n'est jamais couverte par leurs triangles (part de leur pas)
export const MARGE_LOIN = 0.7;

export class Surface {
  // d : { H, A, n, s, ext, seed, rivers: [{ pts }], lakes: [{ level, cells }], Z?, ax?, az? (centre absolu) }
  // couche : lacs et cours d'eau de l'Atelier, relus à chaque appel (ils suivent les réglages en direct)
  constructor(d, terra = null, couche = COUCHE) {
    this.couche = d.ax === undefined ? null : couche;
    this.ax = d.ax;
    this.az = d.az;
    this.H = d.H;
    this.A = d.A;
    this.n = d.n;
    this.s = d.s;
    this.ext = d.ext;
    this.Z = d.Z || null;
    this.noise = makeNoise(d.seed ^ 0xde7a11);
    // sections des grandes îles : centre de la section dans l'île (les bruits restent ceux de l'île)
    this.ox = d.ox || 0;
    this.oz = d.oz || 0;
    // différences de terrassement (objet vivant de la sauvegarde) ; compteur pour éviter tout coût sans elles
    this.terra = terra || null;
    this.terraCount = terra ? Object.keys(terra).length : 0;
    // terrain aplani sous les chemins du mode Création (world/chemins/aplat.js), mêmes points ; null sinon
    this.aplat = null;
    // lacs : niveau par cellule
    this.lakeLevel = new Float32Array(this.n * this.n).fill(NaN);
    for (const L of d.lakes || []) for (const c of L.cells) this.lakeLevel[c] = L.level;
    // segments de rivière rangés par cases de 16 m
    this.bn = Math.ceil((2 * this.ext) / BUCKET) + 1;
    this.buckets = new Map();
    for (const rv of d.rivers || []) {
      const p = rv.pts;
      for (let a = 0; a < p.length - 4; a += 4) {
        const half = Math.max(p[a + 3], p[a + 7]) * 0.75 + 1;
        const x0 = Math.min(p[a], p[a + 4]) - half;
        const x1 = Math.max(p[a], p[a + 4]) + half;
        const z0 = Math.min(p[a + 1], p[a + 5]) - half;
        const z1 = Math.max(p[a + 1], p[a + 5]) + half;
        for (let bj = this.bk(z0); bj <= this.bk(z1); bj++) {
          for (let bi = this.bk(x0); bi <= this.bk(x1); bi++) {
            const key = bj * this.bn + bi;
            let l = this.buckets.get(key);
            if (!l) this.buckets.set(key, (l = []));
            l.push(p, a);
          }
        }
      }
    }
  }

  bk(v) {
    return Math.max(0, Math.min(this.bn - 1, Math.floor((v + this.ext) / BUCKET)));
  }

  // segment de rivière le plus proche : { d, level, half } ou null
  river(lx, lz) {
    const l = this.buckets.get(this.bk(lz) * this.bn + this.bk(lx));
    if (!l) return null;
    let best = null;
    for (let q = 0; q < l.length; q += 2) {
      const p = l[q];
      const a = l[q + 1];
      const ax = p[a];
      const az = p[a + 1];
      const dx = p[a + 4] - ax;
      const dz = p[a + 5] - az;
      const l2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((lx - ax) * dx + (lz - az) * dz) / l2));
      const ex = lx - ax - dx * t;
      const ez = lz - az - dz * t;
      const d = Math.sqrt(ex * ex + ez * ez);
      if (!best || d < best.d) best = { d, level: p[a + 2] + (p[a + 6] - p[a + 2]) * t, half: (p[a + 3] + (p[a + 7] - p[a + 3]) * t) * 0.5 };
    }
    return best;
  }

  // hauteur du sol (m) en coordonnées locales à l'île
  height(lx, lz) {
    // sous un chemin aplani : interpolation des points entiers du maillage (comme la tuile au mètre rendue),
    // sans le bruit fin entre deux points
    if (this.aplat) {
      const i = Math.floor(lx);
      const j = Math.floor(lz);
      const a = this.aplat;
      if (`${i},${j}` in a || `${i + 1},${j}` in a || `${i},${j + 1}` in a || `${i + 1},${j + 1}` in a) {
        const u = lx - i;
        const v = lz - j;
        const n = (x, z) => this.hauteurBrute(x, z);
        return (n(i, j) * (1 - u) + n(i + 1, j) * u) * (1 - v) + (n(i, j + 1) * (1 - u) + n(i + 1, j + 1) * u) * v;
      }
    }
    return this.hauteurBrute(lx, lz);
  }

  hauteurBrute(lx, lz) {
    const fi = (lx + this.ext) / this.s;
    const fj = (lz + this.ext) / this.s;
    let h = bicubic(this.H, this.n, fi, fj);
    const amp = bilinear(this.A, this.n, fi, fj) / 100;
    if (amp > 0.005) {
      const wx = lx + this.ox;
      const wz = lz + this.oz;
      h += amp * (fbm(this.noise, wx / 6.5, wz / 6.5, 2) * 0.75 + this.noise(wx / 2.3, wz / 2.3) * 0.25);
    }
    const rv = this.river(lx, lz);
    if (rv && rv.d < rv.half * 1.5) {
      const depth = 0.35 + rv.half * 0.18;
      const bed = rv.level - depth + Math.pow(Math.min(1.5, rv.d / rv.half), 2) * depth * 1.05;
      if (bed < h) h = bed;
    }
    if (this.couche?.eaux.length) h = solEaux(this.couche.eaux, this.ax + lx, this.az + lz, h, PRES);
    if (this.terraCount || this.aplat) h += this.terraAt(lx, lz);
    return h;
  }

  // terrassements : un décalage par point entier du maillage au mètre
  terraAt(lx, lz) {
    const i = Math.floor(lx);
    const j = Math.floor(lz);
    const u = lx - i;
    const v = lz - j;
    const t = this.terra || {};
    const p = this.aplat || {};
    const g = (a, b) => (t[`${a},${b}`] || 0) + (p[`${a},${b}`] || 0);
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  }

  // niveau de l'eau douce (lac, rivière) au-dessus de ce point, sinon la mer (0)
  waterLevel(lx, lz) {
    const n = this.niveauGenere(lx, lz);
    return this.couche?.eaux.length ? Math.max(n, niveauEaux(this.couche.eaux, this.ax + lx, this.az + lz)) : n;
  }

  // sans les lacs et cours d'eau de l'Atelier
  niveauGenere(lx, lz) {
    const i = Math.round((lx + this.ext) / this.s);
    const j = Math.round((lz + this.ext) / this.s);
    if (i >= 0 && j >= 0 && i < this.n && j < this.n) {
      const L = this.lakeLevel[j * this.n + i];
      if (L === L) return L;
    }
    const rv = this.river(lx, lz);
    if (rv && rv.d < rv.half) return rv.level;
    return 0;
  }

  zoneAt(lx, lz) {
    if (!this.Z) return -1;
    const i = Math.max(0, Math.min(this.n - 1, Math.round((lx + this.ext) / this.s)));
    const j = Math.max(0, Math.min(this.n - 1, Math.round((lz + this.ext) / this.s)));
    return this.Z[j * this.n + i];
  }
}

// ---------------------------------------------------------------------------
// Peinture des chemins (couleur terre, bord irrégulier, lisière plus foncée)
const PATH = [0.93, 0.85, 0.7];
const PATH_EDGE = [0.8, 0.7, 0.55];
// dist (facultatif) : reçoit en dist[k] la distance au bord du chemin le plus proche, mesurée
// jusqu'à 4,5 m (carte d'herbe) ; la peinture, elle, ne dépend que des chemins à moins de 1,2 m
function pathPaint(paths, x, z, noise, out, dist = null, k = 0) {
  let dmin = Infinity;
  let w = 0;
  let terre = false; // sentier : sa terre est dessinée par le shader (render/shaders/terre.js), rien n'est peint ici
  const pad = dist ? 4.5 : 1.2;
  for (const p of paths) {
    const pts = p.pts;
    const reach = p.w / 2 + pad;
    if (x < p.box[0] - reach || x > p.box[2] + reach || z < p.box[1] - reach || z > p.box[3] + reach) continue;
    for (let q = 0; q < pts.length - 2; q += 2) {
      const ax = pts[q];
      const az = pts[q + 1];
      const dx = pts[q + 2] - ax;
      const dz = pts[q + 3] - az;
      if (Math.abs(ax - x) > 8 + Math.abs(dx) && Math.abs(az - z) > 8 + Math.abs(dz)) continue;
      const l2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const ex = x - ax - dx * t;
      const ez = z - az - dz * t;
      const d = Math.sqrt(ex * ex + ez * ez) - p.w / 2;
      if (d < dmin) {
        dmin = d;
        w = p.w;
        terre = p.kind === 'sentier';
      }
    }
  }
  if (dist) dist[k] = dmin;
  if (dmin > 1.2) return 0;
  const wob = (noise(x / 1.7, z / 1.7) - 0) * 0.35;
  const inner = smooth(0.15, -0.15, dmin + wob);
  if (terre) return inner;
  const rim = smooth(0.9, 0.1, dmin + wob) - inner;
  for (let c = 0; c < 3; c++) out[c] = out[c] * (1 - rim * 0.45) + PATH_EDGE[c] * rim * 0.45;
  for (let c = 0; c < 3; c++) out[c] = out[c] * (1 - inner) + PATH[c] * inner;
  return inner;
}
export function prepPaths(paths) {
  return paths.map((p) => {
    let x0 = Infinity;
    let z0 = Infinity;
    let x1 = -Infinity;
    let z1 = -Infinity;
    for (let q = 0; q < p.pts.length; q += 2) {
      x0 = Math.min(x0, p.pts[q]);
      x1 = Math.max(x1, p.pts[q]);
      z0 = Math.min(z0, p.pts[q + 1]);
      z1 = Math.max(z1, p.pts[q + 1]);
    }
    return { ...p, box: [x0, z0, x1, z1] };
  });
}

// ---------------------------------------------------------------------------
// LOD1 : grille de 4 m, couleurs des zones + chemins
export function buildLOD1(plan, couche = COUCHE) {
  const { H, C, n, s, ext, ax, az } = plan;
  const eaux = ax !== undefined && toucheEaux(couche.eaux, ax - ext, az - ext, ax + ext, az + ext) ? couche.eaux : null;
  const N = n * n;
  const positions = new Float32Array(N * 3);
  const normals = new Float32Array(N * 3);
  const colors = new Float32Array(N * 3);
  const noise = makeNoise(plan.seed ^ 0x9a7);
  const paths = prepPaths(plan.paths.filter((p) => p.kind !== 'sentier'));
  const col = [0, 0, 0];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const x = -ext + i * s;
      const z = -ext + j * s;
      const h = H[k];
      const hl = H[j * n + Math.max(0, i - 1)];
      const hr = H[j * n + Math.min(n - 1, i + 1)];
      const hd = H[Math.max(0, j - 1) * n + i];
      const hu = H[Math.min(n - 1, j + 1) * n + i];
      let nx = (hl - hr) / (2 * s);
      let nz = (hd - hu) / (2 * s);
      const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
      positions.set([x, eaux ? coupeEaux(eaux, ax + x, az + z, h, s * MARGE_LOIN) : h, z], k * 3);
      normals.set([nx * inv, inv, nz * inv], k * 3);
      col[0] = C[k * 3];
      col[1] = C[k * 3 + 1];
      col[2] = C[k * 3 + 2];
      pathPaint(paths, x, z, noise, col);
      colors.set(col, k * 3);
    }
  }
  // (pas de « heights » ici : le tableau du plan reste dans le cache du Worker, il ne doit pas être transféré)
  // sections : seul le carré de la section est dessiné (les marges appartiennent aux voisines)
  const c0 = plan.core ? Math.round((ext - plan.core) / s) : 0;
  // indexLoin : le même relief au pas double (8 m), quatre fois moins de triangles, mêmes sommets (vue étendue)
  const c1 = c0 ? n - 1 - c0 : n - 1;
  return { n, s, ext, positions, normals, colors, index: gridIndex(H, n, -1.2, c0, c1), indexLoin: gridIndex(H, n, -1.2, c0, c1, 2, litsDe(plan)) };
}

// sommets proches d'une rivière : le lit y garde la maille fine, sinon l'eau passe sous le relief simplifié
function litsDe({ rivers = [], n, s, ext }) {
  const lit = new Uint8Array(n * n);
  for (const { pts } of rivers) {
    for (let k = 0; k < pts.length; k += 4) {
      const r = Math.ceil((pts[k + 3] * 0.5) / s) + 2;
      const ci = Math.round((pts[k] + ext) / s);
      const cj = Math.round((pts[k + 1] + ext) / s);
      for (let j = Math.max(0, cj - r); j <= Math.min(n - 1, cj + r); j++) {
        for (let i = Math.max(0, ci - r); i <= Math.min(n - 1, ci + r); i++) lit[j * n + i] = 1;
      }
    }
  }
  return lit;
}

// pas : 1, ou 2 pour un sommet sur deux (la dernière maille, plus étroite, s'arrête toujours au bord) ; fin : sommets
// autour desquels la maille reste au pas simple
function gridIndex(H, n, minTop, a0 = 0, a1 = n - 1, pas = 1, fin = null) {
  const all = n * n > 65535 ? new Uint32Array((n - 1) * (n - 1) * 6) : new Uint16Array((n - 1) * (n - 1) * 6);
  let m = 0;
  const maille = (i, j, di, dj) => {
    const a = j * n + i;
    const b = a + di;
    const d = a + n * dj;
    const e = d + di;
    if (Math.max(H[a], H[b], H[d], H[e]) < minTop) return;
    all[m++] = a;
    all[m++] = d;
    all[m++] = b;
    all[m++] = b;
    all[m++] = d;
    all[m++] = e;
  };
  for (let j = a0; j < a1; j += pas) {
    const dj = Math.min(pas, a1 - j);
    for (let i = a0; i < a1; i += pas) {
      const di = Math.min(pas, a1 - i);
      if (!fin?.[j * n + i]) maille(i, j, di, dj);
      else for (let v = 0; v < dj; v++) for (let u = 0; u < di; u++) maille(i + u, j + v, 1, 1);
    }
  }
  return all.slice(0, m);
}

// ---------------------------------------------------------------------------
// LOD2 : silhouette 32 × 32 depuis le relief de base (pas besoin du plan complet).
// Les sommets prennent un mélange moyenne / maximum : les pics restent visibles de loin.
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const LAVE_VIVE = hex('#ff7a2e');
const BASALTE = hex('#544851');
// parent : île entière d'une section (la silhouette de la section est prise dans son relief)
// couche : couche d'édition de l'Atelier (décalage du relief, sans masque : silhouette lointaine)
export function buildLOD2(desc, parent = null, couche = COUCHE) {
  // la mer (mer.js) : relief complet au point, pinceau compris ; un seul relevé par sommet
  const c = desc.mer ? contexteMer(couche) : reliefContext(parent || desc);
  const ile = parent || desc;
  const n = 32;
  // section : son carré seulement (pas de marge, pas de recouvrement entre voisines)
  const ext = desc.section ? 256 : c.ext;
  const ox = desc.section ? desc.section.cx : 0;
  const oz = desc.section ? desc.section.cz : 0;
  const s = (2 * ext) / (n - 1);
  const H = new Float32Array(n * n);
  const loin = { marge: s * MARGE_LOIN };
  const palOf = (b) => {
    const pal = (BIOMES[b] || BIOMES.prairie).pal;
    return { sand: hex(pal.sand), grass: hex(pal.grass[1]), rock: hex(pal.rock), snow: hex(pal.snow || '#f7fbff') };
  };
  const pals = c.zones.map((z) => palOf(z.biome));
  // neige sous la ligne des neiges de la latitude, couleurs du biome de chaque zone
  const zw = (parent || desc).z;
  const ZB = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = ox - ext + i * s;
      const z = oz - ext + j * s;
      ZB[j * n + i] = formeZone(c, x, z);
      if (c.mer) {
        H[j * n + i] = hauteurMerPinceau(c, x, z);
        if (couche.eaux.length) H[j * n + i] = solEaux(couche.eaux, x, z, H[j * n + i], loin);
        continue;
      }
      let mx = -99;
      let sum = 0;
      for (const [dx, dz] of [[0, 0], [0.35, 0.35], [-0.35, 0.35], [0.35, -0.35], [-0.35, -0.35]]) {
        const hb = baseHeight(c, x + dx * s, z + dz * s);
        const h = hb + decalage(couche, ile.x + x + dx * s, ile.z + z + dz * s, hb);
        mx = Math.max(mx, h);
        sum += h;
      }
      const avg = sum / 5;
      const h = avg > 1 ? avg * 0.35 + mx * 0.65 : avg;
      H[j * n + i] = couche.eaux.length ? solEaux(couche.eaux, ile.x + x, ile.z + z, h, loin) : h;
    }
  }
  const N = n * n;
  const positions = new Float32Array(N * 3);
  const normals = new Float32Array(N * 3);
  const colors = new Float32Array(N * 3);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const h = H[k];
      const nx = (H[j * n + Math.max(0, i - 1)] - H[j * n + Math.min(n - 1, i + 1)]) / (2 * s);
      const nz = (H[Math.max(0, j - 1) * n + i] - H[Math.min(n - 1, j + 1) * n + i]) / (2 * s);
      const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
      positions.set([-ext + i * s, h, -ext + j * s], k * 3);
      normals.set([nx * inv, inv, nz * inv], k * 3);
      const q = pals[ZB[k]];
      let cc = h < 1.4 ? q.sand : q.grass;
      if (h > 40 || 1 - inv > 0.5) cc = q.rock;
      if (h > snowLine(zw + oz - ext + j * s, c.zones[ZB[k]].biome)) cc = q.snow;
      // volcan éveillé (île à coulées) : basalte sombre du grand cône et lave vive, comme le plan complet
      // (zones.js), sinon on le voit beige de la plaine
      if (c.coulees && c.volcan) {
        const x = ox - ext + i * s;
        const z = oz - ext + j * s;
        if (laveVive(c, x, z)) cc = LAVE_VIVE;
        else if (h > 40 && Math.hypot(x - c.volcan.x, z - c.volcan.z) < c.volcan.r * 0.9) cc = BASALTE;
      }
      colors.set(cc, k * 3);
    }
  }
  return { n, s, ext, positions, normals, colors, index: gridIndex(H, n, -1.2) };
}

// ---------------------------------------------------------------------------
// LOD0 : tuile de 64 m au mètre (+ jupe contre les fissures) et petite végétation
// petite végétation au mètre carré (tuiles LOD0) : herbe dense, vraies nappes de fleurs
const SMALL_TABLE = {
  [Z.PRAIRIE]: [['herbe', 0.32], ['fleur_champ', 0.05]],
  [Z.FLEURS]: [['fleur_champ', 3.2], ['herbe', 0.04]],
  [Z.CLAIRIERE]: [['herbe', 0.26], ['fleur_champ', 0.1]],
  [Z.LISIERE]: [['herbe', 0.16], ['fleur_champ', 0.02]],
  [Z.VILLAGE]: [['herbe', 0.1], ['fleur_champ', 0.03]],
  [Z.VERGER]: [['herbe', 0.26], ['fleur_champ', 0.08]],
  [Z.ALPAGE]: [['herbe', 0.22], ['fleur_champ', 0.08]],
  [Z.MARAIS]: [['herbe', 0.16], ['roseau', 0.12]],
  [Z.ROSELIERE]: [['roseau', 0.45]],
  [Z.MAQUIS]: [['herbe', 0.08]],
  [Z.DUNE]: [['herbe', 0.03]],
  [Z.FORET]: [['herbe', 0.06]],
  [Z.CULTURES]: [['herbe', 0.03]],
};

// Sol d'une tuile : relief au mètre (avec une bordure d'un sommet), sommets, normales, couleurs
// peintes (zones au fondu bruité, roche des fortes pentes, chemins) ; garde aussi, par sommet, le
// poids de peinture et la distance des chemins et les indices du fondu des zones (carte d'herbe).
export function tileGround(plan, surf, tx, tz) {
  const T = TILE;
  const x0 = tx * T;
  const z0 = tz * T;
  const V = T + 1;
  const W = V + 2; // bordure d'un sommet pour les normales
  const Hb = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) Hb[j * W + i] = surf.height(x0 + i - 1, z0 + j - 1);
  const NS = 4 * T; // sommets de jupe
  const NV = V * V + NS;
  const positions = new Float32Array(NV * 3);
  const normals = new Float32Array(NV * 3);
  const colors = new Float32Array(NV * 3);
  const { C, n, s, ext } = plan;
  const noise = makeNoise(plan.seed ^ 0x51ab);
  const ox = plan.ox || 0;
  const oz = plan.oz || 0;
  const paths = plan._paths || (plan._paths = prepPaths(plan.paths));
  const col = [0, 0, 0];
  // poids « chemin » de chaque sommet : la petite végétation l'évite sans recalculer les distances
  const pathW = new Float32Array(V * V);
  // pour la carte d'herbe : distance aux chemins et indices du fondu bruité des zones, par sommet
  const pathD = new Float32Array(V * V);
  const zfi = new Float64Array(V * V);
  const zfj = new Float64Array(V * V);
  let minTop = Infinity;
  let maxTop = -Infinity;
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) {
      const k = j * V + i;
      const b = (j + 1) * W + (i + 1);
      const h = Hb[b];
      const x = x0 + i;
      const z = z0 + j;
      const nx = (Hb[b - 1] - Hb[b + 1]) / 2;
      const nz = (Hb[b - W] - Hb[b + W]) / 2;
      const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
      positions[k * 3] = x;
      positions[k * 3 + 1] = h;
      positions[k * 3 + 2] = z;
      normals[k * 3] = nx * inv;
      normals[k * 3 + 1] = inv;
      normals[k * 3 + 2] = nz * inv;
      minTop = Math.min(minTop, h);
      maxTop = Math.max(maxTop, h);
      // couleur des zones, échantillonnée avec un léger décalage bruité : bords peints
      const wx = x + ox;
      const wz = z + oz;
      const jx = noise(wx / 3.1, wz / 3.1) * 1.8;
      const jz = noise(wz / 3.1 + 7, wx / 3.1 - 4) * 1.8;
      const fi = (x + jx + ext) / s;
      const fj = (z + jz + ext) / s;
      zfi[k] = fi;
      zfj[k] = fj;
      sampleColor(C, n, fi, fj, col);
      // roche qui affleure sur les fortes pentes au mètre (pas sous la neige)
      const slope = 1 - inv;
      if (slope > 0.25 && h > 1 && surf.zoneAt(x, z) !== Z.NEIGE) {
        const k2 = smooth(0.25, 0.45, slope) * 0.6;
        col[0] = col[0] * (1 - k2) + 0.8 * k2;
        col[1] = col[1] * (1 - k2) + 0.74 * k2;
        col[2] = col[2] * (1 - k2) + 0.78 * k2;
      }
      pathW[k] = pathPaint(paths, x, z, noise, col, pathD, k);
      colors[k * 3] = col[0];
      colors[k * 3 + 1] = col[1];
      colors[k * 3 + 2] = col[2];
    }
  }
  return { T, x0, z0, V, W, Hb, NS, NV, positions, normals, colors, pathW, pathD, zfi, zfj, minTop, maxTop };
}

export function buildTile(plan, surf, tx, tz) {
  const g = tileGround(plan, surf, tx, tz);
  const { T, x0, z0, V, W, Hb, NS, NV, positions, normals, colors, pathW, minTop, maxTop } = g;
  // jupe : on duplique le bord 1,5 m plus bas (aucune fissure avec le LOD1 voisin)
  const edge = [];
  for (let i = 0; i < T; i++) edge.push(i);
  for (let j = 0; j < T; j++) edge.push(j * V + T);
  for (let i = T; i > 0; i--) edge.push(T * V + i);
  for (let j = T; j > 0; j--) edge.push(j * V);
  edge.forEach((src, q) => {
    const d = V * V + q;
    positions[d * 3] = positions[src * 3];
    positions[d * 3 + 1] = positions[src * 3 + 1] - 1.5;
    positions[d * 3 + 2] = positions[src * 3 + 2];
    normals.set(normals.subarray(src * 3, src * 3 + 3), d * 3);
    colors.set(colors.subarray(src * 3, src * 3 + 3), d * 3);
  });
  const idx = [];
  for (let j = 0; j < T; j++) {
    for (let i = 0; i < T; i++) {
      const a = j * V + i;
      const b = a + 1;
      const d = a + V;
      const e = d + 1;
      if (Math.max(positions[a * 3 + 1], positions[b * 3 + 1], positions[d * 3 + 1], positions[e * 3 + 1]) < -1.5) continue;
      idx.push(a, d, b, b, d, e);
    }
  }
  for (let q = 0; q < NS; q++) {
    const a = edge[q];
    const b = edge[(q + 1) % NS];
    const sa = V * V + q;
    const sb = V * V + ((q + 1) % NS);
    idx.push(a, b, sa, b, sb, sa);
  }
  const index = NV > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  // petite végétation de la tuile
  // seulement sur une île qui décrit ses lieux (étape « bases » : ni touffes, ni fleurs, ni roseaux)
  const small = plan.lieux ? sansArbres(smallVegetation(plan, surf, x0, z0, T, Hb, W, pathW, V)) : { items: new Float32Array(0), ids: new Uint32Array(0) };
  const groups = instanceGroups(small.items, colors, x0, z0, V);
  // carte d'herbe (densité, hauteur, sécheresse par sommet) : bruits propres, après le tirage
  // de la petite végétation, qu'elle ne modifie pas
  const herbe = herbeTile(plan, surf, x0, z0, T, g);
  return { tx, tz, x0, z0, positions, normals, colors, index, items: small.items, ids: small.ids, groups, herbe, minTop, maxTop, biome: tileBiome(plan, x0 + T / 2, z0 + T / 2), biome2: tileBiome2(plan, x0, z0, T) };
}

// biome d'une tuile (palette de l'herbe) : celui du centre de la tuile sur les îles à plusieurs biomes
export function tileBiome(plan, x, z) {
  if (!plan.B) return plan.biome;
  const i = Math.max(0, Math.min(plan.n - 1, Math.round((x + plan.ext) / plan.s)));
  const j = Math.max(0, Math.min(plan.n - 1, Math.round((z + plan.ext) / plan.s)));
  return BIOME_IDS[plan.B[j * plan.n + i]];
}

// biome secondaire d'une tuile, mêlé à l'herbe par le canal A de sa carte (herbe.js, biomesTuile)
export function tileBiome2(plan, x0, z0, T) {
  if (!plan.B) return plan.biome;
  return BIOME_IDS[biomesTuile(plan, x0, z0, T).s];
}

function sampleColor(C, n, fi, fj, out) {
  const i = Math.max(0, Math.min(n - 1.0001, fi));
  const j = Math.max(0, Math.min(n - 1.0001, fj));
  const i0 = Math.floor(i);
  const j0 = Math.floor(j);
  const u = i - i0;
  const v = j - j0;
  const k = (j0 * n + i0) * 3;
  const k1 = k + 3;
  const k2 = k + n * 3;
  const k3 = k2 + 3;
  for (let c = 0; c < 3; c++) out[c] = (C[k + c] * (1 - u) + C[k1 + c] * u) * (1 - v) + (C[k2 + c] * (1 - u) + C[k3 + c] * u) * v;
}

// matrices et couleurs d'instances par espèce, prêtes pour les InstancedMesh du jeu
const GRASSY = new Set(['herbe']);
// couleurs de palette utilisées telles quelles (ColorManagement désactivé, voir setup.js)
const BLOOM_RGB = BLOOM_IDS.map((_, i) => {
  const h = bloomColorOf(i);
  return [1, 3, 5].map((o) => parseInt(h.slice(o, o + 2), 16) / 255);
});
function instanceGroups(items, colors, x0, z0, V) {
  const byKind = new Map();
  for (let k = 0; k < items.length; k += STRIDE) {
    let l = byKind.get(items[k]);
    if (!l) byKind.set(items[k], (l = []));
    l.push(k);
  }
  const out = [];
  for (const [ki, list] of byKind) {
    const kind = KINDS[ki];
    const grass = GRASSY.has(kind);
    const n = list.length;
    const mats = new Float32Array(n * 16);
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const k = list[i];
      const sc = items[k + 5];
      const vr = items[k + 6];
      const c = Math.cos(items[k + 4]);
      const sn = Math.sin(items[k + 4]);
      const sx = grass ? sc * 1.3 : sc;
      const sy = grass ? sc * (1.1 + vr * 0.5) : sc;
      // rotation autour de y, échelle, translation (même convention que Matrix4.compose)
      const m = i * 16;
      mats[m] = c * sx;
      mats[m + 2] = -sn * sx;
      mats[m + 5] = sy;
      mats[m + 8] = sn * sx;
      mats[m + 10] = c * sx;
      mats[m + 12] = items[k + 1];
      mats[m + 13] = items[k + 2] - 0.04;
      mats[m + 14] = items[k + 3];
      mats[m + 15] = 1;
      let r;
      let g;
      let b;
      if (kind === 'fleur_champ') [r, g, b] = BLOOM_RGB[Math.floor(vr * 5) % 5];
      else if (grass) {
        // la touffe prend la couleur du sol sous elle
        const ci = Math.max(0, Math.min(V - 1, Math.round(items[k + 1] - x0))) + Math.max(0, Math.min(V - 1, Math.round(items[k + 3] - z0))) * V;
        const f = 0.94 + (vr % 0.1);
        r = colors[ci * 3] * f;
        g = colors[ci * 3 + 1] * f;
        b = colors[ci * 3 + 2] * f;
      } else r = g = b = 0.92 + vr * 0.12;
      cols[i * 3] = r;
      cols[i * 3 + 1] = g;
      cols[i * 3 + 2] = b;
    }
    out.push({ ki, offs: Uint32Array.from(list), mats, cols });
  }
  return out;
}

function smallVegetation(plan, surf, x0, z0, T, Hb, W, pathW, V) {
  const rng = mulberry32(plan.seed ^ Math.imul(x0 + 7919, 31) ^ Math.imul(z0 + 104729, 17));
  const nb = makeNoise(plan.seed ^ 0x0b100);
  const items = [];
  const ids = [];
  // un identifiant par case de 10 cm (stableId) : pas de doublon dans la tuile ni avec la voisine
  const used = new Set();
  const x1 = (x0 + T) * 10;
  const z1 = (z0 + T) * 10;
  const { Z: zone, n, s, ext } = plan;
  const fields = [];
  for (const p of plan.pois) for (const f of p.fields || []) if (f.crop === 'ble') fields.push(f);
  const inField = (x, z) => fields.find((f) => {
    const dx = x - f.x;
    const dz = z - f.z;
    const u = dx * Math.cos(f.rot) + dz * Math.sin(f.rot);
    const v = -dx * Math.sin(f.rot) + dz * Math.cos(f.rot);
    return Math.abs(u) < f.w / 2 - 0.6 && Math.abs(v) < f.d / 2 - 0.6;
  });
  const hAt = (x, z) => {
    const fi = Math.max(0, Math.min(W - 1.001, x - x0 + 1));
    const fj = Math.max(0, Math.min(W - 1.001, z - z0 + 1));
    return bilinear(Hb, W, fi, fj);
  };
  for (let j = 0; j < T; j++) {
    for (let i = 0; i < T; i++) {
      const cx = x0 + i;
      const cz = z0 + j;
      const zi = Math.max(0, Math.min(n - 1, Math.round((cx + ext) / s)));
      const zj = Math.max(0, Math.min(n - 1, Math.round((cz + ext) / s)));
      const zn = zone[zj * n + zi];
      let table = SMALL_TABLE[zn];
      const f = zn === Z.CULTURES ? inField(cx, cz) : null;
      if (f) table = [['ble', 1.1]];
      if (zn === Z.LAC) table = [['nenuphar', 0.03]];
      if (!table) continue;
      for (const [kind, dens] of table) {
        const patch = kind === 'fleur_champ' && zn === Z.FLEURS
          ? smooth(-0.3, 0.3, nb(cx / 15, cz / 15))
          : 0;
        const localDensity = kind === 'fleur_champ' && zn === Z.FLEURS
          ? dens * (0.7 + patch * 0.6)
          : dens;
        let count = Math.floor(localDensity) + (rng() < localDensity - Math.floor(localDensity) ? 1 : 0);
        while (count-- > 0) {
          const x = cx + rng();
          const z = cz + rng();
          const rot = rng() * Math.PI * 2;
          const sc = kind === 'fleur_champ' && zn === Z.FLEURS
            ? 0.9 + rng() * 0.5
            : 0.75 + rng() * 0.6;
          let vr = rng();
          let y = hAt(x, z);
          if (kind === 'nenuphar') {
            const lvl = surf.waterLevel(x, z);
            if (lvl - y < 0.3 || lvl - y > 2.5) continue;
            y = lvl + 0.02;
          } else {
            if (y < 0.5) continue;
            if (surf.waterLevel(x, z) > y - 0.05 && surf.waterLevel(x, z) > 0) continue;
            // pas d'herbe ni de fleurs sur les chemins
            if (pathW[Math.round(z - z0) * V + Math.round(x - x0)] > 0.3) continue;
          }
          if (kind === 'fleur_champ') vr = (bloomBand(plan.traits, x, z, nb) + vr * 0.9) / BLOOM_IDS.length;
          if (kind === 'ble') vr = 0.5 + vr * 0.5;
          const ki = KIND_INDEX[kind];
          if (Math.round(x * 10) >= x1 || Math.round(z * 10) >= z1) continue;
          const id = stableId(plan.seed, ki, x, z);
          if (used.has(id)) continue;
          used.add(id);
          items.push(ki, x, y, z, rot, sc, vr);
          ids.push(id);
        }
      }
    }
  }
  return { items: Float32Array.from(items), ids: Uint32Array.from(ids) };
}

// ---------------------------------------------------------------------------
// Fenêtre de profondeur (demi-flottants) : relief des plans en cache, sinon relief de base
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
export function toHalf(v) {
  f32[0] = v;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  const e = ((x >>> 23) & 0xff) - 112;
  if (e <= 0) return sign;
  if (e >= 31) return sign | 0x7c00;
  return sign | (e << 10) | ((x & 0x7fffff) >>> 13);
}
export function halfToFloat(hv) {
  const sg = hv & 0x8000 ? -1 : 1;
  const e = (hv >> 10) & 0x1f;
  const m = hv & 0x3ff;
  if (e === 0) return sg * m * 2 ** -24;
  if (e === 31) return sg * Infinity;
  return sg * (1 + m / 1024) * 2 ** (e - 15);
}
// parentOf : île entière d'une section (relief de base quand le plan de la section n'est pas prêt)
const avecCouche = (h, x, z) => solEaux(COUCHE.eaux, x, z, h + decalage(COUCHE, x, z, h));
export function buildDepthWindow(islands, cx, cz, size, res, planOf, parentOf = () => null) {
  const out = new Uint16Array(res * res);
  const sc = size / res;
  const x0 = cx - size / 2;
  const z0 = cz - size / 2;
  const low = toHalf(-16);
  out.fill(low);
  const vals = new Float32Array(res * res).fill(-16);
  for (const desc of islands) {
    const plan = planOf(desc);
    const parent = desc.parent ? parentOf(desc) : null;
    const c = plan ? null : desc.mer ? contexteMer(COUCHE) : reliefContext(parent || desc);
    const ox = parent ? desc.section.cx : 0;
    const oz = parent ? desc.section.cz : 0;
    const reach = plan ? plan.ext : parent ? 264 : c.ext;
    const i0 = Math.max(0, Math.floor((desc.x - reach - x0) / sc));
    const i1 = Math.min(res - 1, Math.ceil((desc.x + reach - x0) / sc));
    const j0 = Math.max(0, Math.floor((desc.z - reach - z0) / sc));
    const j1 = Math.min(res - 1, Math.ceil((desc.z + reach - z0) / sc));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const lx = x0 + (i + 0.5) * sc - desc.x;
        const lz = z0 + (j + 0.5) * sc - desc.z;
        const h = plan ? bilinear(plan.H, plan.n, (lx + plan.ext) / plan.s, (lz + plan.ext) / plan.s) : c.mer ? hauteurMerPinceau(c, lx + ox, lz + oz) : avecCouche(baseHeight(c, lx + ox, lz + oz), desc.x + lx, desc.z + lz);
        const k = j * res + i;
        if (h > vals[k]) {
          vals[k] = h;
          out[k] = toHalf(h);
        }
      }
    }
  }
  return out;
}

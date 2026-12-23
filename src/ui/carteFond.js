// Fond de la mini-carte : le monde vu du dessus, peint par carreaux de 128 m gardés en mémoire. Un carreau est peint
// une fois (relief éclairé du nord-ouest, courbes de niveau, couleurs du biome, mer par profondeur, rivières, lacs,
// chemins, bâtiments, arbres), par petites étapes (peindre, environ 1 ms) : la carte ne retient jamais l'image du jeu.
// Un carreau peint avant le chargement de son île (relief de base) est repris quand elle arrive.
import { sentiersDuPlan } from '../world/chemins/sentiers.js';
import { ILES } from '../world/islands/regions.js';
import { islandContext, islandHeight } from '../world/islands/islandgen.js';
import { formeZone, snowLine } from '../world/islands/gen/forme.js';
import { bilinear } from '../world/islands/gen/grid.js';
import { BIOMES } from '../world/islands/biomes.js';
import { CHENES, SAPINS } from '../world/arbres.js';
import { PORT } from '../world/depart.js';
import { COUCHE } from '../world/edition/terrain.js';
import { solEaux, natureEaux, toucheEaux, traceCours } from '../world/edition/eaux.js';
import { contexteMer, coteTerre, hauteurMerPinceau, zoneMer } from '../world/islands/gen/mer.js';

export const TUILE = 128; // m
const PX = 2; // pixels par mètre du carreau
const FIN = 128; // pixels du relief, agrandis ensuite
const PAS = 2; // m entre deux hauteurs relevées
const GROS = 8; // m entre deux hauteurs d'une île pas encore chargée
const NZ = 16; // m entre deux couleurs de biome
const COURBE = 5; // m entre deux courbes de niveau
const GARDES = 110; // carreaux en mémoire (256 ko chacun)
const LARGE = -16; // m, fond du large

export const cleTuile = (i, j) => `${i},${j}`;
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mele = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const doux = (a, b, v) => {
  const t = borne((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// mer : du turquoise de la rive au bleu du large
const MER = [[-0.3, [183, 232, 220]], [-1.6, [135, 211, 208]], [-5, [91, 176, 192]], [-11, [66, 140, 171]], [LARGE, [56, 121, 156]]];
export function couleurMer(h) {
  for (let k = 1; k < MER.length; k++) {
    if (h > MER[k][0]) return mele(MER[k][1], MER[k - 1][1], borne((h - MER[k][0]) / (MER[k - 1][0] - MER[k][0]), 0, 1));
  }
  return MER[MER.length - 1][1];
}

// terre : sable, herbe qui fonce en montant, roche sur les pentes et les hauteurs, neige ; pente : m par m
export function couleurTerre(h, pente, pal, neige = 1e6) {
  let c = mele(pal.sable, pal.herbe, doux(0.9, 2.2, h));
  c = mele(c, pal.herbe2, doux(6, 40, h) * 0.8);
  c = mele(c, pal.roche, Math.max(doux(0.55, 1.1, pente), doux(62, 90, h) * 0.8));
  return mele(c, pal.neige, doux(neige - 4, neige + 6, h) * (1 - doux(0.9, 1.6, pente) * 0.6));
}

const palettes = new Map();
function palette(biome) {
  let p = palettes.get(biome);
  if (!p) {
    const b = BIOMES[biome]?.pal || BIOMES.prairie.pal;
    // herbe un peu plus soutenue que dans le jeu : la carte est petite
    p = { sable: hex(b.sand), herbe: mele(hex(b.grass[0]), [112, 184, 78], 0.55), herbe2: mele(hex(b.grass[1]), [66, 138, 72], 0.6), roche: mele(hex(b.rock), [140, 128, 140], 0.35), neige: hex(b.snow || '#f7fbff') };
    palettes.set(biome, p);
  }
  return p;
}

// lacs d'un plan : grille de 4 m, 1 sur l'eau
const lacs = new WeakMap();
function masqueLacs(plan) {
  if (!plan.lakes?.length) return null;
  let m = lacs.get(plan);
  if (!m) {
    m = new Float32Array(plan.n * plan.n);
    for (const l of plan.lakes) for (const k of l.cells) m[k] = 1;
    lacs.set(plan, m);
  }
  return m;
}

const CHEMIN = { schiste: ['#c9cad3', '#8d8a9c'], arc: ['#ecdcc0', '#a98d70'], planches: ['#c79a6c', '#80583c'], plancher: ['#c79a6c', '#80583c'] };
const CHEMIN_DEFAUT = ['#eadcc6', '#a58d78'];
const TOITS = ['#c4674f', '#b85a52', '#cf7a55'];

export class CarteFond {
  constructor(game) {
    this.game = game;
    this.tuiles = new Map(); // clé → { c: canevas, x, z, iles: plans pris en compte, version }
    this.chantier = null; // carreau en cours : étapes de peindreTuile
    this.version = 0; // change quand les chemins ou les poses changent
    this.empreinte = '';
    this.arbres = new Map();
    for (const a of CHENES) this.ranger(this.arbres, a.x, a.z, 8, a);
    for (const a of SAPINS) this.ranger(this.arbres, a.x, a.z, 6, { ...a, sapin: true });
    this.relever();
  }

  // range un objet dans chaque carreau que son disque touche
  ranger(index, x, z, r, o) {
    for (let j = Math.floor((z - r) / TUILE); j <= Math.floor((z + r) / TUILE); j++) {
      for (let i = Math.floor((x - r) / TUILE); i <= Math.floor((x + r) / TUILE); i++) {
        const k = cleTuile(i, j);
        if (!index.has(k)) index.set(k, []);
        index.get(k).push(o);
      }
    }
  }

  // chemins et poses par carreau ; à redire de temps en temps (mode Création, chargement)
  relever() {
    const { chemins, poses } = this.game;
    let n = 0;
    for (const c of chemins?.calques.values() || []) n += c.cases.size;
    const e = `${n}|${poses?.vues.size || 0}|${COUCHE.version}`;
    if (e === this.empreinte) return;
    this.empreinte = e;
    this.version++;
    this.chemins = new Map();
    for (const c of chemins?.calques.values() || []) {
      for (const [i, j] of c.cases.values()) this.ranger(this.chemins, (i + 0.5) * c.taille, (j + 0.5) * c.taille, 2, [c.style, c.taille, i, j]);
    }
    this.batis = new Map();
    for (const p of poses?.poses || []) {
      const taille = poses.vues.get(p.id)?.m?.size;
      if (!taille || !/^(BAT|STR)-/.test(p.modele)) continue;
      this.ranger(this.batis, p.x, p.z, Math.hypot(taille[0], taille[2]) / 2 + 2, { p, w: taille[0], d: taille[2], h: taille[1], bat: p.modele.startsWith('BAT') });
    }
  }

  // îles chargées qui touchent le carré (x0, z0) de côté TUILE ; plan retenu : l'île peut être déchargée pendant
  // la peinture, qui dure plusieurs images
  plans(x0, z0) {
    const out = [];
    for (const e of this.game.islands?.entries.values() || []) {
      if (!e.plan) continue;
      const r = (e.plan.core || e.plan.ext - 4) + 4;
      if (x0 < e.desc.x + r && x0 + TUILE > e.desc.x - r && z0 < e.desc.z + r && z0 + TUILE > e.desc.z - r) out.push({ desc: e.desc, plan: e.plan });
    }
    return out;
  }

  // une étape de peinture ; faux s'il n'y a rien à peindre autour de (x, z)
  peindre(x, z, rayon) {
    this.chantier ??= this.choisir(x, z, rayon);
    if (!this.chantier) return false;
    if (this.chantier.next().done) this.chantier = null;
    return true;
  }

  // le carreau le plus utile : manquant d'abord, puis à reprendre
  choisir(x, z, rayon) {
    let choix = null;
    for (let j = Math.floor((z - rayon) / TUILE); j <= Math.floor((z + rayon) / TUILE); j++) {
      for (let i = Math.floor((x - rayon) / TUILE); i <= Math.floor((x + rayon) / TUILE); i++) {
        const t = this.tuiles.get(cleTuile(i, j));
        let d = Math.hypot((i + 0.5) * TUILE - x, (j + 0.5) * TUILE - z);
        if (t) {
          if (t.version === this.version && this.plans(i * TUILE, j * TUILE).length <= t.iles) continue;
          d += 1e4;
        }
        if (!choix || d < choix.d) choix = { i, j, d };
      }
    }
    return choix && this.peindreTuile(choix.i, choix.j);
  }

  *peindreTuile(i, j) {
    const k = cleTuile(i, j);
    const x0 = i * TUILE;
    const z0 = j * TUILE;
    const plans = this.plans(x0, z0);
    const { version } = this;
    const relief = yield* this.relief(x0, z0, plans);
    const c = this.tuiles.get(k)?.c || document.createElement('canvas');
    c.width = c.height = TUILE * PX;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(relief, 0, 0, c.width, c.height);
    g.setTransform(PX, 0, 0, PX, -x0 * PX, -z0 * PX); // ensuite, tout en mètres du monde
    this.rivieres(g, plans);
    this.sentiers(g, x0, z0);
    this.dessinerChemins(g, this.chemins.get(k) || []);
    this.ponton(g, x0, z0);
    this.ombresEtArbres(g, this.arbres.get(k) || []);
    for (const b of this.batis.get(k) || []) this.bati(g, b);
    this.tuiles.delete(k);
    this.tuiles.set(k, { c, x: x0, z: z0, iles: plans.length, version });
    // les plus anciens s'en vont
    while (this.tuiles.size > GARDES) this.tuiles.delete(this.tuiles.keys().next().value);
  }

  // hauteurs tous les PAS m, une case de marge ; lac : part de lac
  *hauteurs(x0, z0, plans) {
    const n = TUILE / PAS + 3;
    const H = new Float32Array(n * n);
    const L = new Float32Array(n * n);
    const iles = ILES.filter((d) => {
      const r = islandContext(d).ext;
      return x0 - GROS < d.x + r && x0 + TUILE + GROS > d.x - r && z0 - GROS < d.z + r && z0 + TUILE + GROS > d.z - r;
    });
    // terres nouvelles de l'Atelier (couche d'édition) : leur relief compte partout, chargé ou non
    const mer = COUCHE.terres.size || COUCHE.formes.length ? contexteMer(COUCHE) : null;
    const grosMer = new Map();
    const noeudMer = (a, b) => {
      if (!mer) return LARGE;
      const cle = a * 4096 + b;
      let h = grosMer.get(cle);
      if (h === undefined) grosMer.set(cle, (h = hauteurMerPinceau(mer, x0 + a * GROS, z0 + b * GROS)));
      return h;
    };
    // lacs et cours d'eau de l'Atelier (les cours sont tracés ensuite : rivieres)
    const eaux = COUCHE.eaux.filter((e) => toucheEaux([e], x0 - GROS, z0 - GROS, x0 + TUILE + GROS, z0 + TUILE + GROS));
    const lacs = eaux.filter((e) => e.t === 'lac');
    // relief de base, sur une grille large : seulement là où aucune île chargée ne répond
    const gros = new Map();
    const noeud = (a, b) => {
      const cle = a * 4096 + b;
      let h = gros.get(cle);
      if (h === undefined) {
        h = LARGE;
        const x = x0 + a * GROS;
        const z = z0 + b * GROS;
        for (const d of iles) {
          const ctx = islandContext(d);
          if (Math.abs(x - d.x) < ctx.ext && Math.abs(z - d.z) < ctx.ext) h = Math.max(h, islandHeight(ctx, x - d.x, z - d.z));
        }
        h = Math.max(h, noeudMer(a, b));
        gros.set(cle, h);
      }
      return h;
    };
    const lu = (f, x, z) => {
      const u = (x - x0) / GROS;
      const v = (z - z0) / GROS;
      const p = Math.floor(u);
      const q = Math.floor(v);
      const s = u - p;
      const t = v - q;
      return (f(p, q) * (1 - s) + f(p + 1, q) * s) * (1 - t) + (f(p, q + 1) * (1 - s) + f(p + 1, q + 1) * s) * t;
    };
    for (let b = 0; b < n; b++) {
      if (b % 8 === 7) yield;
      for (let a = 0; a < n; a++) {
        const x = x0 + (a - 1) * PAS;
        const z = z0 + (b - 1) * PAS;
        let h = null;
        let hm = null; // la mer passe où son sol dépasse celui de l'île
        for (const { desc, plan } of plans) {
          const lx = x - desc.x;
          const lz = z - desc.z;
          const r = plan.core || plan.ext - 4;
          if (Math.abs(lx) > r || Math.abs(lz) > r) continue;
          const fi = (lx + plan.ext) / plan.s;
          const fj = (lz + plan.ext) / plan.s;
          if (desc.mer) {
            hm = bilinear(plan.H, plan.n, fi, fj);
            continue;
          }
          h = bilinear(plan.H, plan.n, fi, fj);
          const m = masqueLacs(plan);
          if (m) L[b * n + a] = bilinear(m, plan.n, fi, fj);
          break;
        }
        // île ou mer pas encore chargée : grille large (les eaux de l'Atelier sont déjà dans le relief chargé)
        const charge = h !== null;
        if (h === null) h = lu(noeud, x, z);
        if (hm === null && mer) hm = lu(noeudMer, x, z);
        if (hm !== null) h = Math.max(h, hm);
        H[b * n + a] = eaux.length && !charge ? solEaux(eaux, x, z, h) : h;
        if (lacs.length && natureEaux(lacs, x, z)) L[b * n + a] = 1;
      }
    }
    return { H, L, n, iles };
  }

  // palette mêlée et ligne des neiges aux nœuds d'une grille de NZ m
  biomes(x0, z0, iles) {
    const n = TUILE / NZ + 1;
    const out = [];
    for (let b = 0; b < n; b++) {
      for (let a = 0; a < n; a++) {
        const x = x0 + a * NZ;
        const z = z0 + b * NZ;
        let d = iles[0];
        for (const e of iles) if (Math.hypot(x - e.x, z - e.z) - e.r < Math.hypot(x - d.x, z - d.z) - d.r) d = e;
        const ctx = d && islandContext(d);
        const mer = COUCHE.terres.size || COUCHE.formes.length ? contexteMer(COUCHE) : null;
        const neuve = mer && coteTerre(mer, x, z) > -20 && !(d && Math.hypot(x - d.x, z - d.z) < d.r * 0.8);
        const biome = neuve ? mer.zones[zoneMer(mer, x, z)].biome : ctx ? ctx.zones[formeZone(ctx, x - d.x, z - d.z)].biome : 'prairie';
        out.push({ ...palette(biome), ligne: Math.min(400, snowLine(z, biome)) });
      }
    }
    return (px, pz) => {
      const u = px / NZ;
      const v = pz / NZ;
      const p = Math.min(n - 2, Math.floor(u));
      const q = Math.min(n - 2, Math.floor(v));
      const coins = [out[q * n + p], out[q * n + p + 1], out[(q + 1) * n + p], out[(q + 1) * n + p + 1]];
      if (coins.every((c) => c.herbe === coins[0].herbe)) return coins[0];
      const m = {};
      for (const t of ['sable', 'herbe', 'herbe2', 'roche', 'neige']) m[t] = mele(mele(coins[0][t], coins[1][t], u - p), mele(coins[2][t], coins[3][t], u - p), v - q);
      m.ligne = (coins[0].ligne * (1 - u + p) + coins[1].ligne * (u - p)) * (1 - v + q) + (coins[2].ligne * (1 - u + p) + coins[3].ligne * (u - p)) * (v - q);
      return m;
    };
  }

  *relief(x0, z0, plans) {
    const { H, L, n, iles } = yield* this.hauteurs(x0, z0, plans);
    yield;
    const pal = this.biomes(x0, z0, iles);
    yield;
    this.tampon ??= document.createElement('canvas');
    const c = this.tampon;
    c.width = c.height = FIN;
    const g = c.getContext('2d');
    const img = g.createImageData(FIN, FIN);
    const m = TUILE / FIN; // m par pixel
    const lire = (A, u, v) => {
      const p = Math.floor(u);
      const q = Math.floor(v);
      const s = u - p;
      const t = v - q;
      const k = q * n + p;
      return (A[k] * (1 - s) + A[k + 1] * s) * (1 - t) + (A[k + n] * (1 - s) + A[k + n + 1] * s) * t;
    };
    const bord = n - 1.001;
    let haut = new Float32Array(FIN);
    for (let b = 0; b < FIN; b++) {
      if (b % 16 === 15) yield;
      let gauche = null;
      const ligne = new Float32Array(FIN);
      for (let a = 0; a < FIN; a++) {
        const u = ((a + 0.5) * m) / PAS + 1;
        const v = ((b + 0.5) * m) / PAS + 1;
        const h = lire(H, u, v);
        const gx = (lire(H, Math.min(bord, u + 1), v) - lire(H, u - 1, v)) / (2 * PAS);
        const gz = (lire(H, u, Math.min(bord, v + 1)) - lire(H, u, v - 1)) / (2 * PAS);
        const pente = Math.hypot(gx, gz);
        let col;
        if (h < -0.3) {
          col = couleurMer(h);
          // écume le long de la rive
          col = mele(col, [244, 252, 246], doux(-0.95, -0.4, h) * 0.7);
        } else {
          const p = pal((a + 0.5) * m, (b + 0.5) * m);
          col = couleurTerre(h, pente, p, p.ligne);
          // lumière du nord-ouest
          const l = (gx + gz) / Math.sqrt(1 + pente * pente);
          const k = borne(l * 0.62, -0.42, 0.34);
          col = k > 0 ? mele(col, [255, 250, 226], k) : mele(col, [52, 58, 98], -k);
          // courbes de niveau, une sur quatre plus marquée
          const niv = Math.floor(h / COURBE);
          const voisin = gauche !== null && Math.floor(gauche / COURBE) !== niv ? gauche : b && Math.floor(haut[a] / COURBE) !== niv ? haut[a] : null;
          if (voisin !== null && h > 3) col = mele(col, [92, 74, 99], Math.max(niv, Math.floor(voisin / COURBE)) % 4 === 0 ? 0.3 : 0.15);
        }
        const eau = lire(L, u, v);
        if (eau > 0.35) col = mele(mele(col, [228, 247, 240], doux(0.35, 0.5, eau)), [112, 193, 206], doux(0.5, 0.7, eau));
        gauche = h;
        ligne[a] = h;
        const k = (b * FIN + a) * 4;
        img.data[k] = col[0];
        img.data[k + 1] = col[1];
        img.data[k + 2] = col[2];
        img.data[k + 3] = 255;
      }
      haut = ligne;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  rivieres(g, plans) {
    g.lineCap = g.lineJoin = 'round';
    for (const bordure of [true, false]) {
      g.strokeStyle = bordure ? 'rgba(232, 248, 240, 0.75)' : '#74c3d2';
      for (const e of COUCHE.eaux) {
        if (e.t !== 'cours') continue;
        const { P, demi } = traceCours(e);
        for (let a = 0; a + 1 < P.length && P[a][2] > 0; a += 4) {
          g.lineWidth = Math.max(1.6, demi[a] * 2) + (bordure ? 1.8 : 0.4);
          g.beginPath();
          g.moveTo(P[a][0], P[a][1]);
          for (let q = a + 1; q <= Math.min(P.length - 1, a + 4); q++) g.lineTo(P[q][0], P[q][1]);
          g.stroke();
        }
      }
    }
    for (const { desc, plan } of plans) {
      for (const bordure of [true, false]) {
        g.strokeStyle = bordure ? 'rgba(232, 248, 240, 0.75)' : '#74c3d2';
        for (const { pts } of plan.rivers || []) {
          // par tronçons : la largeur change le long du cours
          for (let a = 0; a + 4 < pts.length; a += 32) {
            const fin = Math.min(pts.length - 4, a + 32);
            g.lineWidth = Math.max(1.6, pts[a + 3]) + (bordure ? 1.8 : 0.4);
            g.beginPath();
            g.moveTo(desc.x + pts[a], desc.z + pts[a + 1]);
            for (let q = a + 4; q <= fin; q += 4) g.lineTo(desc.x + pts[q], desc.z + pts[q + 1]);
            g.stroke();
          }
        }
      }
    }
  }

  // sentiers de montagne : trait clair bordé de brun
  sentiers(g, x0, z0) {
    for (const { pts } of sentiersDuPlan(COUCHE, x0 + TUILE / 2, z0 + TUILE / 2, TUILE / 2 + 4)) {
      for (const [l, c] of [[4.4, '#8a6f55'], [2.8, '#f0dfc0']]) {
        g.lineWidth = l;
        g.strokeStyle = c;
        g.lineCap = g.lineJoin = 'round';
        g.beginPath();
        for (let k = 0; k < pts.length; k += 2) g.lineTo(pts[k] + x0 + TUILE / 2, pts[k + 1] + z0 + TUILE / 2);
        g.stroke();
      }
    }
  }

  dessinerChemins(g, cases) {
    for (const [s, t, i, j] of cases) {
      g.fillStyle = (CHEMIN[s] || CHEMIN_DEFAUT)[1];
      g.fillRect(i * t - 0.5, j * t - 0.5, t + 1, t + 1);
    }
    for (const [s, t, i, j] of cases) {
      g.fillStyle = (CHEMIN[s] || CHEMIN_DEFAUT)[0];
      g.fillRect(i * t - 0.04, j * t - 0.04, t + 0.08, t + 0.08);
    }
  }

  ponton(g, x0, z0) {
    const p = PORT.ponton;
    if (p.x + 3 < x0 || p.x - 3 > x0 + TUILE || p.z1 + 3 < z0 || p.z0 - 3 > z0 + TUILE) return;
    g.fillStyle = '#7d573d';
    g.fillRect(p.x - p.w / 2 - 0.5, p.z0 - 0.5, p.w + 1, p.z1 - p.z0 + 1);
    g.fillStyle = '#cd9f70';
    g.fillRect(p.x - p.w / 2, p.z0, p.w, p.z1 - p.z0);
  }

  ombresEtArbres(g, arbres) {
    const rond = (x, z, r) => {
      g.beginPath();
      g.arc(x, z, r, 0, Math.PI * 2);
      g.fill();
    };
    g.fillStyle = 'rgba(48, 56, 84, 0.28)';
    // sapins : plus étroits et plus sombres que les chênes
    const rayon = (a) => (a.sapin ? 3.7 : 5) * a.sc;
    for (const a of arbres) rond(a.x + 1.5, a.z + 1.7, rayon(a));
    for (const a of arbres) {
      const r = rayon(a);
      const teintes = a.sapin ? ['#234a3c', '#356350', '#54856a'] : ['#3f7350', '#5b9a61', '#8cc47c'];
      g.fillStyle = teintes[0];
      rond(a.x, a.z, r);
      g.fillStyle = teintes[1];
      rond(a.x - r * 0.12, a.z - r * 0.14, r * 0.78);
      g.fillStyle = teintes[2];
      rond(a.x - r * 0.3, a.z - r * 0.32, r * 0.4);
    }
  }

  // bâtiment : ombre portée, toit à deux pans ; construction (mur, colonne, lampadaire) : bloc de pierre
  bati(g, { p, w, d, h, bat }) {
    if (!bat && Math.max(w, d) < 1.4) return;
    g.save();
    const ombre = Math.min(5, h * 0.28);
    for (const pied of [true, false]) {
      g.save();
      g.translate(p.x + (pied ? ombre : 0), p.z + (pied ? ombre : 0));
      g.rotate(-(p.rot || 0));
      if (pied) {
        g.fillStyle = 'rgba(48, 46, 84, 0.3)';
        g.fillRect(-w / 2, -d / 2, w, d);
      } else if (!bat) {
        g.fillStyle = '#857c90';
        g.fillRect(-w / 2 - 0.3, -d / 2 - 0.3, w + 0.6, d + 0.6);
        g.fillStyle = '#d8d1d6';
        g.fillRect(-w / 2, -d / 2, w, d);
      } else {
        const toit = TOITS[Math.abs(Math.round(p.x * 7 + p.z * 3)) % TOITS.length];
        g.fillStyle = '#5a3444';
        g.fillRect(-w / 2 - 0.6, -d / 2 - 0.6, w + 1.2, d + 1.2);
        g.fillStyle = toit;
        g.fillRect(-w / 2, -d / 2, w, d);
        // pan éclairé, faîtage dans la longueur
        g.fillStyle = 'rgba(255, 226, 190, 0.34)';
        if (w >= d) g.fillRect(-w / 2, -d / 2, w, d / 2);
        else g.fillRect(-w / 2, -d / 2, w / 2, d);
        g.strokeStyle = 'rgba(255, 244, 222, 0.9)';
        g.lineWidth = 0.6;
        g.beginPath();
        if (w >= d) {
          g.moveTo(-w / 2, 0);
          g.lineTo(w / 2, 0);
        } else {
          g.moveTo(0, -d / 2);
          g.lineTo(0, d / 2);
        }
        g.stroke();
      }
      g.restore();
    }
    g.restore();
  }
}

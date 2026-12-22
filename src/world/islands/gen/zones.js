// Passe 2 — micro-zones écologiques (grille de 4 m) : plage, prairie, champ de fleurs,
// forêt et lisière, clairière, marais, roselière, maquis, roche, alpage, neige, lave,
// jardin de champignons ; puis couleurs peintes et amplitude du relief fin par zone.
import { makeNoise, fbm } from '../../../core/noise.js';
import { slopeAt, distanceField, smooth } from './grid.js';
import { BIOMES, paletteHerbe, densiteHerbeBiome } from '../biomes.js';
import { BIOME_IDS, formeZone, snowLine, laveVive, amasAt } from './forme.js';

export const Z = {
  MER: 0, PLAGE: 1, DUNE: 2, PRAIRIE: 3, FLEURS: 4, VERGER: 5, FORET: 6, LISIERE: 7, CLAIRIERE: 8, MARAIS: 9,
  ROSELIERE: 10, MAQUIS: 11, ROCHE: 12, ALPAGE: 13, NEIGE: 14, LAVE: 15, CHAMPIGNONS: 16, CULTURES: 17, VILLAGE: 18,
  LAC: 19, RIVIERE: 20,
};
export const ZONE_NAMES = Object.keys(Z);

// Herbe en tapis par zone : [densité (0 à 1), hauteur des brins (m), sécheresse (0 à 1), touffes
// (contraste du bruit fin)], avant le facteur du biome (densiteHerbeBiome). Partagé par la couleur
// du sol sous l'herbe (zoneColors) et la carte d'herbe des tuiles (gen/herbe.js). Hauteurs pour un
// personnage de 1,1 m : prairie au mollet, alpage et bords de chemin ras.
export const ZONE_HERBE = {
  [Z.PRAIRIE]: [0.95, 0.37, 0.08, 0],
  [Z.FLEURS]: [0.75, 0.32, 0.06, 0],
  [Z.CLAIRIERE]: [0.9, 0.37, 0.06, 0],
  [Z.VERGER]: [0.85, 0.32, 0.08, 0],
  [Z.MARAIS]: [0.9, 0.55, 0, 0],
  [Z.LISIERE]: [0.7, 0.42, 0.06, 0],
  [Z.FORET]: [0.15, 0.28, 0.12, 0],
  [Z.CHAMPIGNONS]: [0.15, 0.25, 0.04, 0],
  [Z.MAQUIS]: [0.3, 0.32, 0.45, 1],
  [Z.ALPAGE]: [0.7, 0.18, 0.2, 0],
  [Z.VILLAGE]: [0.85, 0.26, 0.1, 0],
  [Z.ROSELIERE]: [0.2, 0.55, 0.02, 0],
  [Z.DUNE]: [0.08, 0.32, 0.85, 1],
  [Z.CULTURES]: [0.2, 0.2, 0.3, 0],
  // sans herbe : hauteur et sécheresse ne servent qu'au fondu avec les zones voisines
  [Z.PLAGE]: [0, 0.25, 0.75, 0],
  [Z.ROCHE]: [0, 0.2, 0.4, 0],
  [Z.NEIGE]: [0, 0.15, 0.35, 0],
  [Z.LAVE]: [0, 0.2, 0.6, 0],
  [Z.LAC]: [0, 0.55, 0, 0],
  [Z.RIVIERE]: [0, 0.55, 0, 0],
  [Z.MER]: [0, 0.25, 0.7, 0],
};

// seuil tel qu'une fraction « frac » des valeurs soit au-dessus
function quantile(values, frac) {
  if (!values.length) return Infinity;
  const v = Float32Array.from(values).sort();
  return v[Math.max(0, Math.min(v.length - 1, Math.floor(v.length * (1 - frac))))];
}

// ---------------------------------------------------------------------------
// Couleurs peintes par zone
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const BLOOM_COLORS = { rose: '#ed78a5', jaune: '#ffd34f', bleue: '#72b5ed', blanche: '#fff8e8', mauve: '#b887e8' };
const BLOOM_ORDER = ['rose', 'jaune', 'bleue', 'blanche', 'mauve'];

// couleur (indice) de la bande de fleurs à cet endroit : bandes orientées par le vent
export function bloomBand(traits, x, z, nb) {
  const a = traits.windAngle;
  const alongWind = x * -Math.sin(a) + z * Math.cos(a);
  const curved = alongWind + nb(x / 48, z / 48) * 7.5;
  const k = curved / 22;
  const idx = Math.floor(k);
  const main = BLOOM_ORDER.indexOf(traits.bloom);
  // une bande sur deux reprend la couleur dominante de l'île
  return idx % 2 === 0 ? main : (main + 1 + (((idx >> 1) % 4) + 4) % 4) % 5;
}
export const bloomColorOf = (i) => BLOOM_COLORS[BLOOM_ORDER[i]];
export const BLOOM_IDS = BLOOM_ORDER;

// palette peinte d'un biome (couleurs du sol, sol sous l'herbe, densité d'herbe)
function palSet(pal, biome) {
  const g1 = hex(pal.grass[1]);
  return {
    g0: hex(pal.grass[0]),
    g1,
    acc: hex(pal.accent),
    sand: hex(pal.sand),
    wet: hex(pal.wet),
    rock: hex(pal.rock),
    cliff: hex(pal.cliff),
    snow: hex(pal.snow || '#f7fbff'),
    floor: hex(pal.floor),
    forestFloor: [g1[0] * 0.82, g1[1] * 0.9, g1[2] * 0.86],
    // sol sous l'herbe en tapis : « milieu ombré » de la palette, en proportion de la densité
    solH: paletteHerbe(biome).sol,
    fH: densiteHerbeBiome(biome),
  };
}

// P.B : un biome par case (celui de la zone de l'île)
// Couleurs : réglages communs à toutes les cases (palettes, teintes fixes, bruit de l'île)
function contexteCouleurs(desc) {
  return {
    nn: makeNoise(desc.seed ^ 0x6a1e77),
    sets: BIOME_IDS.map((b) => palSet(BIOMES[b].pal, b)),
    lava: hex('#8a7a96'),
    // lave vive peinte en aplat ; flancs du grand cône : basalte sombre et lits de cendre plus clairs
    // (sombres exprès : shaders/roche.js garde ce ton sur les parois au lieu de sa pierre grise)
    lavaHot: hex('#ff7a2e'),
    ash: hex('#4b4048'),
    ashClair: hex('#6c5c62'),
    marsh: hex('#a8c8a0'),
    reeds: hex('#c9d39a'),
    maquis: hex('#c4c79a'),
    alp: hex('#bfe0c4'),
    mush: hex('#c7b6e0'),
    crop: hex('#e8d494'),
    soil: hex('#cfae86'),
    villageG: hex('#d6d9a6'),
    orchard: hex('#bfdc9c'),
    // gravier et vase des lits : sombres, le sol nu sous 0,75 m garde sa couleur telle quelle (materials.js)
    bed: hex('#3a3225'),
    vase: hex('#352c1d'),
    c: [0, 0, 0],
    t2: [0, 0, 0],
  };
}
const AMP = [0, 12, 25, 40, 30, 35, 50, 45, 35, 15, 20, 55, 100, 50, 40, 80, 40, 6, 5, 10, 10];
const mix = (a, b, t, o) => {
  o[0] = a[0] + (b[0] - a[0]) * t;
  o[1] = a[1] + (b[1] - a[1]) * t;
  o[2] = a[2] + (b[2] - a[2]) * t;
  return o;
};

// couleur peinte (avant le fondu des biomes) de la case k, rangée dans K.c ; amplitude du relief fin renvoyée
function couleurCase(K, P, k, i, j) {
  const { zone, H, s, ext, slope } = P;
  const { nn, c, t2 } = K;
  // ox, oz : centre du plan dans son île (sections de la mer, gen/mer.js ; 0 sinon) : les bruits suivent l'île
  const x = -(ext - (P.ox || 0)) + i * s;
  const z = -(ext - (P.oz || 0)) + j * s;
  const h = H[k];
  const q = K.sets[P.B[k]];
  const { g0, g1, acc, sand, wet, rock, cliff, snow, forestFloor, solH } = q;
  const patch = 0.5 + 0.5 * fbm(nn, x / 30, z / 30, 2);
  mix(g0, g1, smooth(0.35, 0.7, patch), c);
  mix(c, acc, smooth(0.62, 0.82, 0.5 + 0.5 * nn(x / 18 + 4, z / 18 - 2)) * 0.5, c);
  const dH = Math.min(1, (ZONE_HERBE[zone[k]]?.[0] ?? 0) * q.fH);
  switch (zone[k]) {
    case Z.MER: mix(q.floor, wet, Math.max(0, Math.min(1, (h + 3) / 3)) * 0.5, c); break;
    case Z.PLAGE: mix(wet, sand, smooth(0.05, 0.6, h), c); break;
    case Z.DUNE: mix(sand, c, 0.12 * patch, c); c[0] *= 1.02; break;
    case Z.VERGER: mix(c, K.orchard, 0.5, c); break;
    case Z.FORET: mix(c, forestFloor, 0.7, c); break;
    case Z.LISIERE: mix(c, forestFloor, 0.35, c); break;
    case Z.CLAIRIERE: mix(c, acc, 0.25, c); break;
    case Z.MARAIS: mix(c, K.marsh, 0.65, c); if (h < 1.6) mix(c, K.vase, 0.8 * (1 - smooth(0.7, 1.3, h)), c); break;
    // berge basse : terre humide, le vert des prés ne commence que vers 0,75 m (materials.js)
    case Z.ROSELIERE: mix(c, K.reeds, 0.6, c); if (h < 1.6) mix(c, K.vase, 1 - smooth(0.7, 1.3, h), c); break;
    case Z.MAQUIS: mix(c, K.maquis, 0.55, c); break;
    case Z.ROCHE: {
      const strata = 0.5 + 0.5 * Math.sin(h * 0.9 + nn(x / 25, z / 25) * 3);
      mix(cliff, rock, 0.3 + strata * 0.4, c);
      // parois au-dessus de la ligne des neiges : roche givrée
      if (P.givre?.[k]) mix(c, snow, 0.55, c);
      if (P.cendre?.[k]) mix(K.ash, K.ashClair, smooth(0.45, 0.8, 0.5 + 0.5 * Math.sin(h * 0.07 + nn(x / 40, z / 40) * 2.5)) * 0.8 + 0.2 * patch, c);
      break;
    }
    case Z.ALPAGE: mix(c, K.alp, 0.55, c); break;
    case Z.NEIGE: mix(snow, rock, slope[k] > 0.8 ? 0.4 : 0.05, c); break;
    case Z.LAVE: if (P.chaud?.[k]) mix(K.lavaHot, K.lavaHot, 0, c); else mix(K.lava, rock, 0.25 * patch, c); break;
    case Z.CHAMPIGNONS: mix(c, K.mush, 0.6, c); break;
    case Z.CULTURES: {
      // sillons : rangées alternées blé / terre retournée
      const rows = Math.sin((x * Math.cos(P.traits.windAngle) + z * Math.sin(P.traits.windAngle)) * 1.6) > 0;
      mix(rows ? K.crop : K.soil, c, 0.15, c);
      break;
    }
    case Z.VILLAGE: mix(c, K.villageG, 0.5, c); break;
    case Z.LAC:
    case Z.RIVIERE: mix(K.bed, sand, 0.07 * patch, c); break;
    default: break;
  }
  // sol sous l'herbe ; les prés fleuris aussi : plus de bandes aux couleurs des fleurs peintes sur le
  // sol (taches roses et bleues là où aucune fleur ne pousse, 21/11/2026), les fleurs donnent la couleur
  mix(c, solH, dH, c);
  // pentes raides de toute zone : roche qui affleure
  // (la neige tient jusqu'à des pentes plus fortes)
  // lit et berge basse : gravier et vase, même en pente
  const cl = zone[k] === Z.RIVIERE || (zone[k] === Z.ROSELIERE && h < 1.6) ? 0 : zone[k] === Z.NEIGE ? smooth(1.3, 1.9, slope[k]) * 0.6 : smooth(0.62, 0.9, slope[k]);
  if (cl > 0 && zone[k] !== Z.ROCHE) mix(c, mix(cliff, rock, 0.5, t2), cl * (P.givre?.[k] ? 0.45 : 0.8), c);
  return P.chaud?.[k] ? 0 : P.cendre?.[k] ? 20 : AMP[zone[k]] ?? 30;
}

export function zoneColors(P, desc) {
  const { n } = P;
  const C = new Float32Array(n * n * 3);
  const A = new Uint8Array(n * n);
  const K = contexteCouleurs(desc);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      A[k] = couleurCase(K, P, k, i, j);
      C[k * 3] = K.c[0];
      C[k * 3 + 1] = K.c[1];
      C[k * 3 + 2] = K.c[2];
    }
  }
  blendBiomes(C, P.B, n);
  return { C, A };
}

// fondu des couleurs aux frontières des biomes (deux flous 3 × 3 sur une bande de 3 cases)
function blendBiomes(C, B, n) {
  const edge = new Uint8Array(n * n);
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      if (B[k] !== B[k + 1] || B[k] !== B[k + n]) {
        for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
          const ii = i + di;
          const jj = j + dj;
          if (ii > 0 && jj > 0 && ii < n - 1 && jj < n - 1) edge[jj * n + ii] = 1;
        }
      }
    }
  }
  const tmp = new Float32Array(C.length);
  for (let pass = 0; pass < 2; pass++) {
    tmp.set(C);
    for (let k = 0; k < edge.length; k++) {
      if (!edge[k]) continue;
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) sum += tmp[(k + dj * n + di) * 3 + ch];
        C[k * 3 + ch] = sum / 9;
      }
    }
  }
}

// Couleurs et amplitudes recalculées sur un rectangle de cases [i0, j0, i1, j1] (bornes comprises) : même
// résultat, au bit près, que zoneColors sur toute la grille (retouche de l'Atelier, gen/edition.js). Les couleurs
// brutes sont refaites sur le rectangle élargi de 2 cases (les deux flous du fondu des biomes).
export function couleursFenetre(P, desc, rect, C, A) {
  const { n, B } = P;
  const [ri0, rj0, ri1, rj1] = rect;
  const K = contexteCouleurs(desc);
  // couleurs brutes sur le rectangle + 2 (+ 1 pour le flou de la première passe)
  const bi0 = Math.max(0, ri0 - 2);
  const bj0 = Math.max(0, rj0 - 2);
  const bi1 = Math.min(n - 1, ri1 + 2);
  const bj1 = Math.min(n - 1, rj1 + 2);
  const bw = bi1 - bi0 + 1;
  const bh = bj1 - bj0 + 1;
  const brut = new Float32Array(bw * bh * 3);
  for (let j = bj0; j <= bj1; j++) {
    for (let i = bi0; i <= bi1; i++) {
      const k = j * n + i;
      const a = couleurCase(K, P, k, i, j);
      if (i >= ri0 && i <= ri1 && j >= rj0 && j <= rj1) A[k] = a;
      const o = ((j - bj0) * bw + (i - bi0)) * 3;
      brut[o] = K.c[0];
      brut[o + 1] = K.c[1];
      brut[o + 2] = K.c[2];
    }
  }
  // bande du fondu : case intérieure à moins de 3 cases d'une frontière de biomes (comme blendBiomes)
  const frontiere = (i, j) => {
    const k = j * n + i;
    return B[k] !== B[k + 1] || B[k] !== B[k + n];
  };
  const bord = (i, j) => {
    if (i <= 0 || j <= 0 || i >= n - 1 || j >= n - 1) return false;
    for (let dj = -3; dj <= 3; dj++) {
      for (let di = -3; di <= 3; di++) {
        const ci = i - di;
        const cj = j - dj;
        if (ci >= 1 && cj >= 1 && ci < n - 1 && cj < n - 1 && frontiere(ci, cj)) return true;
      }
    }
    return false;
  };
  const lire = (buf, i, j, ch) => buf[((j - bj0) * bw + (i - bi0)) * 3 + ch];
  // première passe sur le rectangle + 1 ; seconde sur le rectangle
  const p1 = brut.slice();
  for (let j = Math.max(0, rj0 - 1); j <= Math.min(n - 1, rj1 + 1); j++) {
    for (let i = Math.max(0, ri0 - 1); i <= Math.min(n - 1, ri1 + 1); i++) {
      if (!bord(i, j)) continue;
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) sum += lire(brut, i + di, j + dj, ch);
        p1[((j - bj0) * bw + (i - bi0)) * 3 + ch] = sum / 9;
      }
    }
  }
  for (let j = rj0; j <= rj1; j++) {
    for (let i = ri0; i <= ri1; i++) {
      const k = j * n + i;
      const fondu = bord(i, j);
      for (let ch = 0; ch < 3; ch++) {
        if (!fondu) {
          C[k * 3 + ch] = lire(p1, i, j, ch);
          continue;
        }
        let sum = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) sum += lire(p1, i + di, j + dj, ch);
        C[k * 3 + ch] = sum / 9;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Micro-zones des îles de la carte : biome, forêt et fleurs de la zone nommée de chaque case
// (forme.js), neige sous la ligne des neiges de la latitude, coulées autour du volcan.
// Renvoie aussi B (indice du biome par case) et ZI (indice de la zone de l'île par case).

// distances à l'eau et à la mer plafonnées (m) : aucune passe ne lit plus loin que 45 m, et une retouche de
// l'Atelier (couche d'édition) les recalcule sur une fenêtre avec cette marge, au bit près
export const DIST_MAX = 100;
const plafonner = (D) => {
  for (let k = 0; k < D.length; k++) if (D[k] > DIST_MAX) D[k] = DIST_MAX;
  return D;
};

// réglages communs à toutes les cases
function contexteZones(T, desc) {
  const c = T.ctx;
  return {
    c, desc,
    nz: makeNoise(desc.seed ^ 0x2017e5),
    nf: makeNoise(desc.seed ^ 0x5f10e1),
    V: c.volcan,
    feu: !!c.coulees,
  };
}

// premier classement de la case k (avant la forêt) : zone renvoyée ; givre, chaud, cendre et bruit de forêt
// rangés dans O ; h, sl : relief et pente de la case
function classerCase(E, O, k, x, z, h, sl, water, coast, wet, zi) {
  const { c, desc, nz, V, feu } = E;
  const zd = c.zones[zi];
  const biome = zd.biome;
  // ligne des neiges irrégulière (langues de neige dans les combes)
  const snow = snowLine(desc.z + z, biome) + 14 * fbm(nz, x / 45 + 7, z / 45, 2);
  let zn = Z.PRAIRIE;
  O.givre[k] = 0;
  O.chaud[k] = 0;
  O.cendre[k] = 0;
  if (water === 1) zn = Z.LAC;
  else if (water === 2) zn = Z.RIVIERE;
  else if (h < -0.3) zn = Z.MER;
  // plage : au bord de la mer, pas le long d'une rivière plus proche qu'elle
  else if (h < 1.45 && sl < 0.5 && coast < 45 && !(wet < 40 && wet <= coast + 4)) zn = biome === 'dunes' ? Z.DUNE : Z.PLAGE;
  // berge basse d'une rivière, même raide : terre humide et roseaux
  else if (h < 1.6 && wet < 8 && wet <= coast + 4) zn = Z.ROSELIERE;
  else if (feu && laveVive(c, x, z)) {
    zn = Z.LAVE;
    O.chaud[k] = 1;
  } else if (feu && h > 60 && Math.hypot(x - V.x, z - V.z) < V.r * 0.9) {
    // flancs du cône principal : cendres et scories claires au-dessus du socle
    zn = Z.ROCHE;
    O.cendre[k] = 1;
  } else if (feu && amasAt(c, x, z) > 3) zn = Z.LAVE;
  // neige : tient jusqu'à des pentes fortes (sommets givrés), la roche seulement sur les parois
  else if (h > snow) {
    zn = sl > 1.7 ? Z.ROCHE : Z.NEIGE;
    O.givre[k] = 1;
  }
  else if (sl > 0.68) zn = Z.ROCHE;
  else if (V && biome === 'volcan' && h > 28 && Math.hypot(x - V.x, z - V.z) < V.r * 0.8) {
    // coulées de lave refroidie : rubans rayonnants depuis le cratère
    const a = Math.atan2(z - V.z, x - V.x);
    const flow = Math.sin(a * 5 + fbm(nz, x / 60, z / 60, 2) * 4);
    zn = flow > 0.55 ? Z.LAVE : h > V.h * 0.55 ? Z.ROCHE : Z.MAQUIS;
  } else if (h > snow * 0.72 && h > 45) zn = Z.ALPAGE;
  else if (biome === 'dunes') zn = wet < 28 ? Z.PRAIRIE : Z.DUNE;
  else if (wet < 4.5 && sl < 0.3) zn = Z.ROSELIERE;
  else if (wet < 12 && sl < 0.12 && h < 30) zn = Z.MARAIS;
  else if (sl > 0.34 && wet > 30 && (biome === 'tropical' || biome === 'volcan' || nz(x / 90, z / 90) > 0.2)) zn = Z.MAQUIS;
  O.forestN[k] = zn === Z.PRAIRIE || zn === Z.MAQUIS || zn === Z.ALPAGE ? fbm(nz, x / 75 + 11, z / 75 - 7, 3) - (zn === Z.ALPAGE ? 0.25 : 0) : 0;
  return zn;
}

// forêt devenue clairière, lisière ou jardin de champignons (case intérieure, voisins lus dans Zs)
function finirForet(E, Zs, k, n, x, z, zi) {
  if (Zs[k] !== Z.FORET) return Zs[k];
  if (fbm(E.nf, x / 34 + 3, z / 34 - 9, 2) > 0.42) return Z.CLAIRIERE;
  const edge = [k - 1, k + 1, k - n, k + n].some((q) => Zs[q] === Z.PRAIRIE || Zs[q] === Z.MAQUIS || Zs[q] === Z.PLAGE);
  if (edge) return Z.LISIERE;
  if (E.c.zones[zi].biome === 'champignons' && fbm(E.nf, x / 50, z / 50, 2) > 0) return Z.CHAMPIGNONS;
  return Z.FORET;
}

// seuils : { fq, bq } (forêt et fleurs par zone de l'île). Donnés, ils remplacent ceux que l'on calculerait sur
// ce relief : un plan avec couche d'édition garde ceux de son relief d'origine (gen/plan.js), sans quoi une
// retouche locale déplacerait les forêts de toute l'île.
export function computeZonesForme(T, desc, seuils = null) {
  const { H, n, s, water } = T;
  // origine de la grille dans l'île (T.ox, T.oz : sections de la mer, 0 sinon)
  const ext = T.ext - (T.ox || 0);
  const extZ = T.ext - (T.oz || 0);
  const c = T.ctx;
  const N = n * n;
  const E = contexteZones(T, desc);
  const zone = new Uint8Array(N);
  const slope = new Float32Array(N);
  const B = new Uint8Array(N);
  const ZI = new Uint8Array(N);
  // au-dessus de la ligne des neiges (les parois y sont peintes en roche givrée)
  const givre = new Uint8Array(N);
  // montagne de feu (île à coulées) : lave vive, cendres des flancs du cône principal
  const chaud = new Uint8Array(N);
  const cendre = new Uint8Array(N);
  const forestN = new Float32Array(N);
  const O = { givre, chaud, cendre, forestN };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) slope[j * n + i] = slopeAt(H, n, s, i, j);
  const coastDist = plafonner(distanceField(n, s, (k) => H[k] < 0 && water[k] === 0));
  const wetDist = plafonner(distanceField(n, s, (k) => water[k] > 0));
  const bloomN = new Float32Array(N);
  const nzn = c.zones.length;
  const cand = c.zones.map(() => []);
  const bcand = c.zones.map(() => []);
  const open = new Float64Array(nzn);
  // zone de l'île : calculée au pas de 8 m (frontières bruitées à grande échelle), case la plus proche
  const m = Math.ceil(n / 2);
  const Z8 = new Uint8Array(m * m);
  if (nzn > 1) for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) Z8[j * m + i] = formeZone(c, -ext + (i * 2 + 0.5) * s, -extZ + (j * 2 + 0.5) * s);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const zi = Z8[(j >> 1) * m + (i >> 1)];
      ZI[k] = zi;
      B[k] = c.zones[zi].bi;
      const zn = classerCase(E, O, k, -ext + i * s, -extZ + j * s, H[k], slope[k], water[k], coastDist[k], wetDist[k], zi);
      zone[k] = zn;
      if (zn === Z.PRAIRIE || zn === Z.MAQUIS || zn === Z.ALPAGE) cand[zi].push(forestN[k]);
    }
  }
  // forêt : une part exacte des terres de chaque zone (quantile), lisières et clairières
  const fq = seuils ? seuils.fq : c.zones.map((zd, zi) => quantile(cand[zi], zd.foret));
  for (let k = 0; k < N; k++) {
    const zn = zone[k];
    if ((zn === Z.PRAIRIE || zn === Z.MAQUIS || zn === Z.ALPAGE) && forestN[k] >= fq[ZI[k]]) zone[k] = Z.FORET;
  }
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      zone[k] = finirForet(E, zone, k, n, -ext + i * s, -extZ + j * s, ZI[k]);
    }
  }
  // champs de fleurs (couleur du sol) : grandes taches sur les pentes douces, part propre à chaque zone
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      if (zone[k] !== Z.PRAIRIE) continue;
      open[ZI[k]]++;
      if (slope[k] > 0.28) continue;
      bloomN[k] = fbm(E.nf, (-ext + i * s) / 55 - 5, (-extZ + j * s) / 55 + 13, 3);
      bcand[ZI[k]].push(bloomN[k]);
    }
  }
  const bq = seuils ? seuils.bq : c.zones.map((zd, zi) => {
    const share = bcand[zi].length ? Math.min(1, (zd.fleurs * open[zi]) / bcand[zi].length) : 0;
    return quantile(bcand[zi], share);
  });
  for (let k = 0; k < N; k++) if (zone[k] === Z.PRAIRIE && slope[k] <= 0.28 && bloomN[k] !== 0 && bloomN[k] >= bq[ZI[k]]) zone[k] = Z.FLEURS;
  return { zone, slope, coastDist, wetDist, B, ZI, givre, chaud, cendre, seuils: { fq, bq } };
}

// Zones recalculées sur un rectangle de cases [i0, j0, i1, j1] (retouche de l'Atelier, gen/edition.js) : même
// résultat, au bit près, que computeZonesForme avec les seuils du plan, pourvu que tout ce qui a changé soit à
// plus de 12 cases (48 m) du bord du rectangle. Hp(i, j) : relief avant l'aplanissement des lieux (celui que
// lisent les zones) ; P : plan dont zone, givre, chaud, cendre sont mis à jour sur le rectangle, et coastDist
// sur rectMer (changements à plus de DIST_MAX de son bord).
// eauChange : des cases d'eau douce ont changé (lacs et cours d'eau de l'Atelier) ; wetDist est refait sur rectMer.
export function zonesFenetre(T, desc, P, Hp, rect, rectMer = rect, eauChange = false) {
  const { n, s, ext, water } = T;
  const [ri0, rj0, ri1, rj1] = rect;
  const E = contexteZones(T, desc);
  // classement sur le rectangle + 1 (voisins des lisières), distances à la mer sur + DIST_MAX
  const ci0 = Math.max(0, ri0 - 1);
  const cj0 = Math.max(0, rj0 - 1);
  const ci1 = Math.min(n - 1, ri1 + 1);
  const cj1 = Math.min(n - 1, rj1 + 1);
  const marge = Math.ceil(DIST_MAX / s) + 1;
  const di0 = Math.max(0, Math.min(ci0, rectMer[0]) - marge);
  const dj0 = Math.max(0, Math.min(cj0, rectMer[1]) - marge);
  const di1 = Math.min(n - 1, Math.max(ci1, rectMer[2]) + marge);
  const dj1 = Math.min(n - 1, Math.max(cj1, rectMer[3]) + marge);
  const dw = di1 - di0 + 1;
  const dh = dj1 - dj0 + 1;
  const Hd = new Float32Array(dw * dh);
  for (let j = dj0; j <= dj1; j++) for (let i = di0; i <= di1; i++) Hd[(j - dj0) * dw + (i - di0)] = Hp(i, j);
  const mer = distanceRect(dw, dh, s, (q) => {
    const i = di0 + (q % dw);
    const j = dj0 + Math.floor(q / dw);
    return Hd[q] < 0 && water[j * n + i] === 0;
  });
  if (eauChange) {
    const doux = distanceRect(dw, dh, s, (q) => water[(dj0 + Math.floor(q / dw)) * n + di0 + (q % dw)] > 0);
    for (let j = rectMer[1]; j <= rectMer[3]; j++) for (let i = rectMer[0]; i <= rectMer[2]; i++) P.wetDist[j * n + i] = Math.min(DIST_MAX, doux[(j - dj0) * dw + (i - di0)]);
  }
  const hAt = (i, j) => Hd[(j - dj0) * dw + (i - di0)];
  const cw = ci1 - ci0 + 1;
  const Zs = new Uint8Array(n * n);
  const O = { givre: P.givre, chaud: P.chaud, cendre: P.cendre, forestN: new Float32Array(n * n) };
  const pentes = new Float32Array(cw * (cj1 - cj0 + 1));
  const { fq, bq } = P.seuils;
  for (let j = cj0; j <= cj1; j++) {
    for (let i = ci0; i <= ci1; i++) {
      const k = j * n + i;
      // pente : même calcul que slopeAt, sur le relief d'avant les lieux
      const sl = penteAt(hAt, n, s, i, j);
      pentes[(j - cj0) * cw + (i - ci0)] = sl;
      const coast = Math.min(DIST_MAX, mer[(j - dj0) * dw + (i - di0)]);
      let zn = classerCase(E, O, k, -ext + i * s, -ext + j * s, hAt(i, j), sl, water[k], coast, P.wetDist[k], P.ZI[k]);
      if ((zn === Z.PRAIRIE || zn === Z.MAQUIS || zn === Z.ALPAGE) && O.forestN[k] >= fq[P.ZI[k]]) zn = Z.FORET;
      Zs[k] = zn;
    }
  }
  for (let j = rj0; j <= rj1; j++) {
    for (let i = ri0; i <= ri1; i++) {
      const k = j * n + i;
      const x = -ext + i * s;
      const z = -ext + j * s;
      let zn = i >= 1 && j >= 1 && i < n - 1 && j < n - 1 ? finirForet(E, Zs, k, n, x, z, P.ZI[k]) : Zs[k];
      if (zn === Z.PRAIRIE && pentes[(j - cj0) * cw + (i - ci0)] <= 0.28) {
        // arrondi en flottant 32 bits, comme le tableau du calcul complet
        const b = Math.fround(fbm(E.nf, x / 55 - 5, z / 55 + 13, 3));
        if (b !== 0 && b >= bq[P.ZI[k]]) zn = Z.FLEURS;
      }
      P.zone[k] = zn;
    }
  }
  for (let j = rectMer[1]; j <= rectMer[3]; j++) for (let i = rectMer[0]; i <= rectMer[2]; i++) P.coastDist[j * n + i] = Math.min(DIST_MAX, mer[(j - dj0) * dw + (i - di0)]);
}

// pente d'une case (même formule que grid.js slopeAt), relief lu par hAt(i, j)
function penteAt(hAt, n, s, i, j) {
  const il = Math.max(0, i - 1);
  const ir = Math.min(n - 1, i + 1);
  const jd = Math.max(0, j - 1);
  const ju = Math.min(n - 1, j + 1);
  const gx = (hAt(ir, j) - hAt(il, j)) / ((ir - il) * s);
  const gz = (hAt(i, ju) - hAt(i, jd)) / ((ju - jd) * s);
  return Math.sqrt(gx * gx + gz * gz);
}

// champ de distance (chanfrein 3 × 3, comme grid.js distanceField) sur une grille w × h
function distanceRect(w, h, s, isSeed) {
  const D = new Float32Array(w * h).fill(1e9);
  for (let k = 0; k < w * h; k++) if (isSeed(k)) D[k] = 0;
  const a = s;
  const b = s * Math.SQRT2;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      let d = D[k];
      if (i > 0) d = Math.min(d, D[k - 1] + a);
      if (j > 0) {
        d = Math.min(d, D[k - w] + a);
        if (i > 0) d = Math.min(d, D[k - w - 1] + b);
        if (i < w - 1) d = Math.min(d, D[k - w + 1] + b);
      }
      D[k] = d;
    }
  }
  for (let j = h - 1; j >= 0; j--) {
    for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i;
      let d = D[k];
      if (i < w - 1) d = Math.min(d, D[k + 1] + a);
      if (j < h - 1) {
        d = Math.min(d, D[k + w] + a);
        if (i < w - 1) d = Math.min(d, D[k + w + 1] + b);
        if (i > 0) d = Math.min(d, D[k + w - 1] + b);
      }
      D[k] = d;
    }
  }
  return D;
}

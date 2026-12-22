// La mer, île virtuelle sans limite de l'Atelier du monde (docs/atelier-monde/PLAN.md, 2.6) : elle porte les terres
// gagnées sur l'eau (edition/terres.js) et le pinceau de relief au large des îles. Le moteur la charge par sections
// de 512 m, créées seulement là où il y a quelque chose (sectionsMer) ; chacune se calcule seule, avec les mêmes
// passes que les îles (plan.js, buildPlanMer), en coordonnées du monde : deux sections voisines se raccordent au
// bit près.
//
// Composition avec les îles : le sol le plus haut gagne, comme entre deux îles qui se recouvrent. Au large, le fond
// suit les hauts-fonds des îles, un peu en dessous ; sur la côte d'une île, la terre nouvelle descend sous la
// sienne en une cinquantaine de mètres : elle la prolonge sans recouvrir l'intérieur.
// Module pur et déterministe (Worker, jeu, tests).
import { makeNoise, fbm } from '../../../core/noise.js';
import { ARCHIPEL, ZONE_BY_ID } from '../../archipel.js';
import { BIOMES } from '../biomes.js';
import { CARREAU, PAS } from '../../edition/couche.js';
import { decalage } from '../../edition/formes.js';
import { solEaux } from '../../edition/eaux.js';
import { boiteForme } from '../../edition/formesDonnees.js';
import { distanceTerre, noeudN, noeudD, biomeDe, reliefDe, AUTO, LOIN, PAS_T, CARREAU_T } from '../../edition/terres.js';
import { reliefContext } from './relief.js';
import { BIOME_IDS, SEA_FLOOR, SECTION, coastDist, formeExt, formeHeightL, formeZone, collinesZone } from './forme.js';
import { smooth, clamp } from './grid.js';

export const ID_MER = 'mer';
const GRAINE = 0x3e12a7;
// au-delà de cette distance dans une île, la mer n'a plus de relief (ni de pinceau)
const SOUS_ILE = 75;

// zones nommées des terres nouvelles, une par biome (bandeau d'entrée, herbe, forêts)
const NOMS = {
  prairie: 'Les Prairies neuves', pins: 'La Pinède neuve', tropical: 'Les Tropiques neufs', dunes: 'Les Dunes neuves',
  volcan: 'Les Cendres neuves', glace: 'Les Neiges neuves', champignons: 'Le Bois neuf aux champignons', atoll: 'Les Lagons neufs',
};
const FORET = { prairie: 0.22, pins: 0.6, tropical: 0.4, dunes: 0.02, volcan: 0.08, glace: 0.25, champignons: 0.5, atoll: 0.2 };
export const ZONES_TERRE = BIOME_IDS.map((b) => ({ id: `terre-${b}`, name: NOMS[b] || 'Terres nouvelles', sous: 'Une terre gagnée sur la mer', biome: b, foret: FORET[b] ?? 0.2, fleurs: b === 'prairie' ? 0.12 : 0.04, terre: true }));
for (const z of ZONES_TERRE) ZONE_BY_ID.set(z.id, z);

export const MER = {
  id: ID_MER, mer: true, name: 'Terres nouvelles', zone: 'terre-prairie', biome: 'prairie', seed: GRAINE, ilot: true,
  x: 0, z: 0, r: 1e5, dist: 0, big: true,
  forme: { cote: [], rEq: 400, base: { h: 7, larg: 160 }, plage: 12, falaise: 0.25, immerge: false, reliefs: [], zones: ZONES_TERRE.map((z) => ({ id: z.id, x: 0, z: 0, rx: 1, rz: 1 })) },
};

// relief et couche d'une île sous un point ; la côte la plus proche : distance signée L (positive à terre) et île
const PORTEE_ILE = 340;
function coteIle(x, z) {
  let L = -Infinity;
  let ile = null;
  for (const d of ARCHIPEL.islands) {
    if (Math.abs(x - d.x) > d.r + PORTEE_ILE || Math.abs(z - d.z) > d.r + PORTEE_ILE) continue;
    const l = coastDist(reliefContext(d), x - d.x, z - d.z);
    if (l > L) {
      L = l;
      ile = d;
    }
  }
  return { L, ile };
}

const contextes = new WeakMap();
export function contexteMer(couche) {
  let c = contextes.get(couche);
  if (c) return c;
  const n = (k) => makeNoise(GRAINE ^ k);
  c = {
    desc: MER, mer: true, forme: true, arch: 'forme', couche, biome: BIOMES.prairie, r: MER.r, ext: SECTION / 2 + 8, F: MER.forme,
    zones: ZONES_TERRE.map((z, bi) => ({ id: z.id, x: 0, z: 0, rx: 1, rz: 1, biome: z.biome, bi, foret: z.foret, fleurs: z.fleurs, arbres: null, palmiers: z.biome === 'tropical' || z.biome === 'atoll', collines: null, decor: null })),
    reliefs: [], volcan: null, coulees: null, lacsLave: [], flat: false, top: 60,
    n1: n(0x11), n2: n(0x22), n3: n(0x33), n4: n(0x44), n5: n(0x55), n6: n(0x66), nz: n(0x20e5),
  };
  c.hauteurEn = (x, z) => hauteurMer(c, x, z).h;
  c.zoneEn = (x, z) => zoneMer(c, x, z);
  contextes.set(couche, c);
  return c;
}

// biome d'une case : celui qui est peint (bord bruité), sinon celui de la côte la plus proche
export function zoneMer(c, x, z) {
  const jx = x + 22 * fbm(c.nz, x / 90, z / 90, 2);
  const jz = z + 22 * fbm(c.nz, x / 90 + 31, z / 90 - 17, 2);
  const n = noeudN(c.couche, Math.round(jx / PAS_T), Math.round(jz / PAS_T));
  if (n !== AUTO && biomeDe(n) < BIOME_IDS.length) return biomeDe(n);
  const { ile } = coteIle(x, z);
  if (!ile) return 0;
  const ci = reliefContext(ile);
  return ci.zones[formeZone(ci, x - ile.x, z - ile.z)].bi;
}

// nature fondue autour d'un point : poids de chaque biome et relief (0 à 1), sur 56 m (aucune marche entre deux
// biomes). Cas courant : tout le voisinage est pareil, une seule valeur, retenue par case de 16 m.
const PORTEE_N = 56;
const KN = Math.ceil(PORTEE_N / PAS_T);
const poidsB = new Float64Array(16);
function melange(c, x, z) {
  const ci = Math.floor(x / PAS_T);
  const cj = Math.floor(z / PAS_T);
  const m = (c.mel ||= { ci: NaN, cj: NaN, v: -1, uni: -1, r: 0 });
  if (m.ci !== ci || m.cj !== cj || m.v !== c.couche.version) {
    m.ci = ci;
    m.cj = cj;
    m.v = c.couche.version;
    let uni = -2;
    for (let dj = -KN; dj <= KN + 1 && uni !== -1; dj++) {
      for (let di = -KN; di <= KN + 1; di++) {
        const n = noeudN(c.couche, ci + di, cj + dj);
        if (n === AUTO) continue;
        if (uni === -2) uni = n;
        else if (uni !== n) {
          uni = -1;
          break;
        }
      }
    }
    m.uni = uni;
  }
  poidsB.fill(0);
  if (m.uni === -2) {
    poidsB[0] = 1;
    return 4 / 15;
  }
  if (m.uni >= 0) {
    poidsB[biomeDe(m.uni)] = 1;
    return reliefDe(m.uni) / 15;
  }
  let sw = 0;
  let sr = 0;
  for (let dj = -KN; dj <= KN + 1; dj++) {
    for (let di = -KN; di <= KN + 1; di++) {
      const n = noeudN(c.couche, ci + di, cj + dj);
      if (n === AUTO) continue;
      const ex = (ci + di) * PAS_T - x;
      const ez = (cj + dj) * PAS_T - z;
      const q = 1 - (ex * ex + ez * ez) / (PORTEE_N * PORTEE_N);
      if (q <= 0) continue;
      const w = q * q;
      poidsB[biomeDe(n)] += w;
      sr += w * reliefDe(n);
      sw += w;
    }
  }
  if (sw < 1e-9) {
    poidsB[0] = 1;
    return 4 / 15;
  }
  for (let b = 0; b < 16; b++) poidsB[b] /= sw;
  return sr / sw / 15;
}

// arêtes et vallées des montagnes (même principe que les massifs des îles, forme.js)
function alpin(n, x, z) {
  let somme = 0;
  let amp = 0.55;
  let f = 1;
  let w = 1;
  let norme = 0;
  for (let o = 0; o < 6; o++) {
    let v = 1 - Math.abs(n(x * f, z * f));
    v *= v;
    somme += v * amp * w;
    norme += amp;
    w = clamp(v * 1.7, 0, 1);
    f *= 2.03;
    amp *= 0.5;
  }
  return somme / norme;
}

// hauteur (m) d'une terre nouvelle à L mètres de sa côte ; calme (0 à 1) : relief réduit près d'une île
function hauteurTerre(c, x, z, L, calme) {
  if (L < 0) return Math.max(SEA_FLOOR, -0.35 + L * 0.1);
  const r = melange(c, x, z);
  const falaise = clamp(smooth(-0.1, 0.35, c.n5(x / 300 + 7, z / 300 - 3)) * (0.15 + r * 1.3), 0, 1) * calme;
  const bw = MER.forme.plage * (1 - falaise * 0.95);
  if (L < bw) return -0.35 + (L / Math.max(bw, 1e-3)) * 1.55;
  const u = smooth(0, MER.forme.base.larg, L - bw);
  const env = smooth(0, 44 - falaise * 36, L - bw);
  const wx = x + 45 * fbm(c.n5, x / 260 + 1.3, z / 260 - 4.1, 2);
  const wz = z + 45 * fbm(c.n5, x / 260 - 7.7, z / 260 + 2.2, 2);
  // plaine, puis collines de chaque biome (celles des zones des îles), au niveau de relief peint
  let h = MER.forme.base.h * u * (0.7 + 0.6 * (0.5 + 0.5 * fbm(c.n4, x / 260, z / 260, 3)));
  for (let b = 0; b < c.zones.length; b++) {
    if (poidsB[b] < 1e-4) continue;
    const [hc, ec] = collinesZone(c.zones[b]);
    if (hc > 0.5) h += poidsB[b] * hc * (0.15 + 2.6 * r) * Math.pow(0.5 + 0.5 * fbm(c.n2, wx / ec + 9.1 + b, wz / ec - 3.7, 3), 1.7) * 1.6;
    if (c.zones[b].biome === 'dunes') h += poidsB[b] * (3 + 14 * r) * u * Math.pow(Math.max(0, Math.sin(((x * 0.82 + z * 0.57) / 46 + fbm(c.n4, x / 140, z / 140, 2) * 2.2) * Math.PI)), 2);
  }
  // grands reliefs, loin de la côte seulement : hautes collines, puis montagnes
  const large = smooth(50, 400, L);
  if (large > 0 && r > 0.05) {
    h += 60 * r * large * Math.pow(0.5 + 0.5 * fbm(c.n6, wx / 520, wz / 520, 2), 1.7);
    const mont = smooth(0.38, 1, r) * large;
    if (mont > 0) h += 260 * mont * Math.pow(0.5 + 0.5 * fbm(c.n1, wx / 950 + 4.2, wz / 950, 2), 1.5) * (0.35 + 0.85 * alpin(c.n4, wx / 300, wz / 300));
  }
  const bosses = (fbm(c.n3, x / 26, z / 26, 3) * 0.9 + fbm(c.n6, x / 9, z / 9, 2) * 0.25) * Math.min(1, u * 3);
  return 1.2 + h * (0.3 + 0.7 * calme) * env + bosses * env;
}

// distance à la côte des terres nouvelles, côte finement découpée (la grande découpe est dans le pinceau)
export function coteTerre(c, x, z) {
  const d = distanceTerre(c.couche, x, z);
  if (d <= LOIN) return LOIN;
  return d + 9 * fbm(c.n1, x / 120, z / 120, 2) + 3 * c.n2(x / 38, z / 38);
}

// relief de la mer au point absolu (x, z), sans le pinceau de relief : { h, Li, Lt } (distance à la côte de l'île la
// plus proche, distance à celle de la terre nouvelle)
// part : part du pinceau de relief. Là où la grille de l'île couvre déjà le fond et où rien de neuf ne le dépasse, la
// mer reste dessous (part 0) : sinon les mêmes hauts-fonds, relevés, porteraient deux fois herbe et rochers.
// digue : baisse (m) des berges relevées d'un lac (edition/eaux.js) ; dans la grille d'une île, qui porte la sienne,
// celle de la mer passe 10 cm dessous, et sous l'île il n'y en a pas
const R = { h: 0, Li: 0, Lt: 0, part: 1, digue: 0 };
// recul (m) depuis le bord de la grille d'une île : 0 dehors ; l'île porte seule son relief au-delà de RECUL
const RECUL = [24, 72];
const dansGrille = (ile, x, z) => formeExt(ile) - Math.max(Math.abs(x - ile.x), Math.abs(z - ile.z));
export function hauteurMer(c, x, z) {
  const { L: Li, ile } = coteIle(x, z);
  const Lt = coteTerre(c, x, z);
  R.Li = Li;
  R.Lt = Lt;
  R.digue = !ile || dansGrille(ile, x, z) < 0 ? 0 : 0.1;
  // haut-fond englouti : rien n'en dépasse, la terre nouvelle le recouvre
  const noye = !!ile?.forme?.immerge && Lt > LOIN;
  if (Li >= SOUS_ILE && !noye) {
    R.h = SEA_FLOOR;
    R.part = 0;
    R.digue = Infinity;
    return R;
  }
  R.part = partPinceau(Li);
  if (noye) R.part = Math.max(R.part, smooth(-20, 20, Lt));
  const calme = ile && !noye ? smooth(0, 160, -Li) : 1;
  let h = Lt > LOIN ? hauteurTerre(c, x, z, Lt, calme) : SEA_FLOOR;
  if (ile && Li > -300) {
    const hi = formeHeightL(reliefContext(ile), x - ile.x, z - ile.z, Li);
    // hauts-fonds de l'île, 10 cm en dessous (le relief de l'île reste celui que l'on voit)
    if (Li <= 0) {
      const couvert = smooth(RECUL[0], RECUL[1], dansGrille(ile, x, z)) * smooth(0.3, 4, hi - h);
      h = Math.max(h, hi - 0.1) * (1 - couvert) + h * couvert;
      R.part = 1 - couvert;
    } else {
      const dessous = Math.max(SEA_FLOOR, hi - 0.6 - 24 * smooth(10, SOUS_ILE, Li));
      h = noye ? Math.max(h, dessous) : Lt > 0 ? h + (dessous - h) * smooth(0, 50, Li) : dessous;
    }
  }
  R.h = Math.max(SEA_FLOOR, h);
  if (R.part < 0.5) R.digue = Infinity;
  return R;
}

// part du pinceau de relief à Li mètres de la côte d'une île : tout au large, rien sous l'île
const partPinceau = (Li) => 1 - smooth(45, SOUS_ILE, Li);

// relief complet (pinceau, lacs et cours d'eau compris) : aperçu, silhouettes, carte de profondeur
export function hauteurMerPinceau(c, x, z) {
  const { h, part, digue } = hauteurMer(c, x, z);
  const v = part > 0 ? decalage(c.couche, x, z, h) : 0;
  const y = v === 0 ? h : h + v * part;
  return c.couche.eaux.length ? solEaux(c.couche.eaux, x, z, y, { digue }) : y;
}

// ---------------------------------------------------------------------------
// Sections : carrés de 512 m alignés sur l'origine du monde. Identifiant stable « mer~i_j ».
export const cleSection = (i, j) => `${ID_MER}~${i}_${j}`;
export function descSection(i, j) {
  const cx = (i + 0.5) * SECTION;
  const cz = (j + 0.5) * SECTION;
  return {
    id: cleSection(i, j), parent: ID_MER, mer: true, name: MER.name, zone: MER.zone, biome: MER.biome, seed: GRAINE, ilot: true,
    x: cx, z: cz, r: (SECTION / 2) * Math.SQRT2, dist: Math.hypot(cx, cz), big: true, section: { cx, cz, i, j },
  };
}

// la mer porte-t-elle le pinceau de relief en ce point ? (au large, ou au bord de la grille d'une île)
export function merPorte(x, z) {
  const { L, ile } = coteIle(x, z);
  return !ile || (L < 0 && dansGrille(ile, x, z) < RECUL[1]);
}

// sections utiles à la couche : terre ou haut-fond nouveau (à 60 m de la côte au plus), ou pinceau de relief hors
// de l'intérieur des îles
export function sectionsMer(couche) {
  const vues = new Set();
  const ajouter = (x, z) => {
    // bord compris : un nœud sur un raccord sert aux deux sections
    for (const dx of [-8, 8]) for (const dz of [-8, 8]) vues.add(`${Math.floor((x + dx) / SECTION)},${Math.floor((z + dz) / SECTION)}`);
  };
  for (const cle of couche.terres.keys()) {
    const [ti, tj] = cle.split(',').map(Number);
    for (let b = 0; b < CARREAU_T; b++) {
      for (let a = 0; a < CARREAU_T; a++) {
        const gi = ti * CARREAU_T + a;
        const gj = tj * CARREAU_T + b;
        if (noeudD(couche, gi, gj) > -60) ajouter(gi * PAS_T, gj * PAS_T);
      }
    }
  }
  for (const [cle, t] of couche.carreaux) {
    const [ti, tj] = cle.split(',').map(Number);
    // un nœud sur quatre suffit (16 m)
    for (let b = 0; b < CARREAU; b += 4) {
      for (let a = 0; a < CARREAU; a += 4) {
        if (t[b * CARREAU + a] === 0) continue;
        const x = (ti * CARREAU + a) * PAS;
        const z = (tj * CARREAU + b) * PAS;
        const k = `${Math.floor(x / SECTION)},${Math.floor(z / SECTION)}`;
        if (!vues.has(k) && merPorte(x, z)) ajouter(x, z);
      }
    }
  }
  // formes posées au large ou à cheval sur une côte
  for (const f of couche.formes) {
    const [x0, z0, x1, z1] = boiteForme(f);
    for (let z = z0; z <= z1; z += 64) {
      for (let x = x0; x <= x1; x += 64) {
        const k = `${Math.floor(x / SECTION)},${Math.floor(z / SECTION)}`;
        if (!vues.has(k) && merPorte(x, z)) ajouter(x, z);
      }
    }
  }
  return [...vues].map((k) => k.split(',').map(Number)).sort((p, q) => p[1] - q[1] || p[0] - q[0]).map(([i, j]) => descSection(i, j));
}

// parts de forêt et de fleurs : seuils fixes (quantiles des bruits de classement sur une grande surface), et non
// ceux d'une île entière : les forêts d'une section ne dépendent pas des autres
let seuils = null;
export function seuilsMer() {
  if (seuils) return seuils;
  const nz = makeNoise(GRAINE ^ 0x2017e5);
  const nf = makeNoise(GRAINE ^ 0x5f10e1);
  const f = [];
  const b = [];
  for (let j = 0; j < 120; j++) {
    for (let i = 0; i < 120; i++) {
      const x = i * 37;
      const z = j * 37;
      f.push(fbm(nz, x / 75 + 11, z / 75 - 7, 3));
      b.push(fbm(nf, x / 55 - 5, z / 55 + 13, 3));
    }
  }
  f.sort((p, q) => p - q);
  b.sort((p, q) => p - q);
  const q = (t, part) => (part <= 0 ? Infinity : t[Math.max(0, Math.min(t.length - 1, Math.floor((1 - part) * t.length)))]);
  seuils = { fq: ZONES_TERRE.map((z) => q(f, z.foret)), bq: ZONES_TERRE.map((z) => q(b, z.fleurs)) };
  return seuils;
}

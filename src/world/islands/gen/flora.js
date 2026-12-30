// Passe 5 — végétation de l'île (grands éléments, identifiants stables) : tirage par
// zone avec bosquets ; avec des lieux (plan.js), haies le long des chemins, vergers en rangées,
// cultures. La petite végétation dense (herbe, fleurs des champs, roseaux, blé) est tirée
// par tuile au moment de construire le relief au mètre (voir surface.js).
import { makeNoise, fbm } from '../../../core/noise.js';
import { mulberry32 } from '../../../core/random.js';
import { bilinear, stableId, smooth } from './grid.js';
import { Z } from './zones.js';
import { KIND_INDEX, KIND_RADIUS, STRIDE, TREES } from './kinds.js';

// densités : éléments pour 100 m² ; « g » = 1 : espèce en bosquets épars, 2 : futaie continue
const FOREST_TREES = {
  prairie: [['arbre_pompon', 1.6, 1], ['bouleau', 0.5, 1], ['erable', 0.25, 1], ['arbre_fruitier', 0.08, 0]],
  pins: [['pin', 2.4, 1], ['bouleau', 0.3, 1]],
  tropical: [['palmier', 0.8, 1], ['fougere_arbo', 0.6, 1], ['bambou', 0.6, 1]],
  glace: [['sapin_neige', 1.6, 1], ['pin_givre', 0.6, 1]],
  champignons: [['champi_geant', 1.0, 1], ['erable', 0.2, 1]],
  volcan: [['fougere_arbo', 0.5, 1], ['pin', 0.6, 1]],
  dunes: [['palmier', 0.4, 1]],
  atoll: [['palmier', 1.0, 1]],
};
const ZONE_TABLE = {
  // buissons fleuris semés partout (25/11/2026, demande de l'utilisateur : roses, blancs… sur toute la carte)
  [Z.PRAIRIE]: [['arbre_pompon', 0.3, 1], ['bouleau', 0.07, 1], ['arbuste', 0.3, 0], ['buisson_fleuri', 0.45, 0], ['rocher', 0.1, 0], ['souche', 0.02, 0], ['filon_cuivre', 0.03, 0]],
  [Z.FLEURS]: [['arbre_cerisier', 0.04, 1], ['buisson_fleuri', 0.3, 0], ['rocher', 0.02, 0]],
  [Z.LISIERE]: [['arbuste', 0.6, 0], ['buisson_fleuri', 0.3, 0], ['buisson_baies', 0.35, 0], ['bouleau', 0.15, 1], ['TREE', 0.7, 2]],
  [Z.CLAIRIERE]: [['souche', 0.05, 0], ['buisson_fleuri', 0.4, 0], ['rocher_mousse', 0.08, 0]],
  [Z.MARAIS]: [['saule', 0.15, 1], ['arbuste', 0.1, 0]],
  [Z.ROSELIERE]: [['saule', 0.08, 1]],
  [Z.MAQUIS]: [['arbuste', 0.4, 0], ['buisson_fleuri', 0.15, 0], ['rocher', 0.35, 0], ['lavande', 0.4, 1], ['cactus', 0.12, 0], ['bois_mort', 0.06, 0], ['filon_cuivre', 0.06, 0]],
  [Z.ROCHE]: [['rocher', 0.4, 0], ['rocher_mousse', 0.15, 0], ['filon_cuivre', 0.12, 0], ['filon_fer', 0.08, 0]],
  [Z.ALPAGE]: [['rocher', 0.25, 0], ['sapin_neige', 0.05, 1], ['filon_fer', 0.05, 0]],
  [Z.NEIGE]: [['sapin_neige', 0.08, 1], ['cristal', 0.12, 0], ['rocher', 0.08, 0]],
  [Z.LAVE]: [['obsidienne', 0.4, 0], ['rocher', 0.25, 0]],
  [Z.CHAMPIGNONS]: [['champi_geant', 0.5, 1], ['champi_petit', 1.2, 1]],
  [Z.VILLAGE]: [['arbre_fruitier', 0.03, 0], ['buisson_fleuri', 0.25, 0]],
  [Z.PLAGE]: [['PALM', 0.25, 1], ['rocher', 0.03, 0], ['bois_mort', 0.03, 0]],
  [Z.DUNE]: [['cactus', 0.15, 0], ['cactus_fleur', 0.08, 0], ['bois_mort', 0.06, 0]],
  [Z.FORET]: [['TREE', 2.2, 2], ['fougere', 1.6, 0], ['arbuste', 0.3, 0], ['buisson_fleuri', 0.12, 0], ['champi_petit', 0.4, 0], ['rocher_mousse', 0.18, 0], ['souche', 0.05, 0]],
};
// limites par espèce : pente max, hauteur min
const SLOPE_MAX = { rocher: 1.2, rocher_mousse: 1.0, filon_cuivre: 1.3, filon_fer: 1.3, cristal: 1.3, obsidienne: 1.3, cactus: 0.6 };

export { STRIDE };

// ---------------------------------------------------------------------------
// Arbres par zone nommée (table d'arbres de la zone, sinon celle de son biome ; forêts en futaie,
// arbres épars en bosquets ailleurs) et décor naturel de chaque micro-zone (buissons, rochers,
// fougères, souches…), simple décor : rien ne s'y récolte (Gather.js). Rien ne pousse sur l'emprise
// des lieux ni sur les chemins (pois, paths : vides tant qu'une île n'a pas de lieux).
// DENSITE : facteur commun des densités (budget de rendu d'un monde de 6 × 4 km).
export const DENSITE_FORME = 0.5;
export const DENSITE_DECOR = 0.55;
// décor des îles de la carte (ni ressources, ni nourriture : pas de filons, de cristaux, de baies)
export const DECOR = new Set(['arbuste', 'buisson_fleuri', 'rocher', 'rocher_mousse', 'fougere', 'souche', 'champi_petit', 'lavande']);
// décor lourd (triangles par pièce : fougère 600, petits champignons 600, rochers et buissons fleuris
// 360 à 380, contre 32 pour l'arbuste) : moins dense
const POIDS = { fougere: 0.22, champi_petit: 0.3, rocher: 0.6, rocher_mousse: 0.6, buisson_fleuri: 0.6 };
// espèces trop lourdes pour une forêt continue (bouleau : environ 1 800 triangles, les autres arbres
// 100 à 180) : écartées en attendant les arbres V2 (branche claude/arbres-v2-11841d)
const LOURDS = new Set(['bouleau']);
const OUVERT = new Set([Z.PRAIRIE, Z.FLEURS, Z.CLAIRIERE, Z.ALPAGE, Z.MAQUIS, Z.MARAIS, Z.ROSELIERE]);

// bâtiments et pièces qui gardent leur emprise dégagée
const BLOQUANTS = new Set(['maison', 'moulin', 'moulin_eau', 'phare', 'tour_guet', 'cabane', 'temple', 'puits', 'etal', 'jetee', 'epave', 'epave_geante']);

// Végétation tirée par blocs de 25 × 25 cases de 2,5 m (62,5 m, décision D3 de docs/atelier-monde/PLAN.md) :
// chaque bloc a son générateur et sa propre occupation du sol. Un bloc ne dépend que du relief, des zones et des
// lieux qui le couvrent : une retouche de l'Atelier refait les blocs touchés, au bit près comme un plan complet
// (gen/edition.js). Deux éléments de blocs voisins peuvent se toucher au bord d'un bloc (rare, sans effet visible).
export const BLOC_CASES = 25;
const STEP = 2.5;
const BLOC_M = BLOC_CASES * STEP;
// sections de la mer (gen/mer.js) : pas de 2,56 m, un bloc fait 64 m et se range dans les sections de 512 m
const STEP_MER = 2.56;

const graineBloc = (seed, bi, bj) => ((seed ^ 0xf10a17) ^ Math.imul(bi + 0x9e37, 0x85ebca6b) ^ Math.imul(bj + 0x632b, 0xc2b2ae35)) >>> 0;
// cases du réseau d'occupation (1 m) d'un bloc : celles dont le centre est dans le bloc
const debutOcc = (b, blocM = BLOC_M) => Math.ceil(b * blocM - 0.5);

// préparation commune à tous les blocs (tables par zone, bosquets, distance aux chemins)
export function preparerFlore(P, pois = [], paths = []) {
  const { n, s, ext, desc } = P;
  // centre du plan dans son île (sections de la mer ; 0 sinon) : bruits, graines et identifiants suivent l'île
  const ox = P.ox || 0;
  const oz = P.oz || 0;
  const step = desc.mer ? STEP_MER : STEP;
  const blocM = BLOC_CASES * step;
  const zones = P.ctx.zones;
  const nc = makeNoise(desc.seed ^ 0xc1a5e7);
  const occN = Math.ceil(2 * ext);
  // distance aux chemins, tramée au mètre (0 = sur le chemin, 255 = loin)
  const pathD = paths.length ? new Uint8Array(occN * occN).fill(255) : null;
  for (const p of paths) {
    const pts = p.pts;
    const reach = p.w / 2 + 3;
    for (let q = 0; q < pts.length - 2; q += 2) {
      const ax = pts[q];
      const az = pts[q + 1];
      const dx = pts[q + 2] - ax;
      const dz = pts[q + 3] - az;
      const l2 = dx * dx + dz * dz || 1e-9;
      const i0 = Math.max(0, Math.floor(Math.min(ax, ax + dx) - reach + ext));
      const i1 = Math.min(occN - 1, Math.ceil(Math.max(ax, ax + dx) + reach + ext));
      const j0 = Math.max(0, Math.floor(Math.min(az, az + dz) - reach + ext));
      const j1 = Math.min(occN - 1, Math.ceil(Math.max(az, az + dz) + reach + ext));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const x = i - ext + 0.5;
          const z = j - ext + 0.5;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
          const ex = x - ax - dx * t;
          const ez = z - az - dz * t;
          const d = Math.sqrt(ex * ex + ez * ez) - p.w / 2;
          const v = Math.max(0, Math.min(254, Math.round(d * 20)));
          const o = j * occN + i;
          if (v < pathD[o]) pathD[o] = v;
        }
      }
    }
  }
  // emprises des lieux : rien n'y pousse (disques [x, z, rayon])
  const emprises = [];
  for (const p of pois) if (p.r) emprises.push([p.x, p.z, p.r * (p.type === 'village' ? 0.92 : 1)]);
  for (const p of pois) for (const pt of p.parts) if (BLOQUANTS.has(pt.t)) emprises.push([pt.x, pt.z, pt.t === 'maison' ? 4.2 : pt.t === 'jetee' ? 2 : 4]);
  for (const p of pois) for (const e of p.emprise || []) emprises.push(e); // château-cité : toute la ville
  // prés dégagés de l'île (desc.pres, archipel.js) : les pâturages des troupeaux
  for (const [x, z, r] of desc.pres || []) emprises.push([x, z, r]);
  // tables par zone de l'île et par micro-zone : [espèce, densité, bosquet]
  const tables = zones.map((zd) => {
    const forest = (zd.arbres || FOREST_TREES[zd.biome] || FOREST_TREES.prairie).map(([k, d]) => [k, d, 1]);
    const palms = zd.palmiers || zd.biome === 'tropical' || zd.biome === 'atoll';
    const out = {};
    for (const [zk, table] of Object.entries(ZONE_TABLE)) {
      const list = [];
      for (const [kind, dens, grove] of table) {
        if (kind === 'TREE') for (const [k2, d2] of forest) list.push([k2, d2 * dens, grove]);
        else if (kind === 'PALM') {
          if (palms) list.push(['palmier', dens, grove]);
        } else if (TREES.has(kind) && !zd.arbres) list.push([kind, dens, grove]);
        else if (DECOR.has(kind)) list.push([kind, dens * (POIDS[kind] ?? 1) * (DENSITE_DECOR / DENSITE_FORME), grove]);
      }
      // prés et landes : quelques arbres de la zone, en bosquets ; décor propre à la zone
      if (OUVERT.has(Number(zk))) for (const [k2, d2] of forest) list.push([k2, d2 * 0.12, 1]);
      for (const [k2, d2] of zd.decor || []) if (OUVERT.has(Number(zk)) || Number(zk) === Z.FORET) list.push([k2, d2 * (POIDS[k2] ?? 1) * (DENSITE_DECOR / DENSITE_FORME), 1]);
      out[zk] = list.filter(([k]) => !LOURDS.has(k)).map(([k, d, g]) => [k, d * DENSITE_FORME, g]);
    }
    return out;
  });
  const cl = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) cl[j * n + i] = smooth(-0.15, 0.45, fbm(nc, (-(ext - ox) + i * s) / 46, (-(ext - oz) + j * s) / 46, 2));
  const NC = Math.ceil((2 * ext) / step);
  const NB = Math.ceil(NC / BLOC_CASES);
  return { P, pois, paths, zones, tables, cl, pathD, occN, emprises, NC, NB, step, blocM, ox, oz, gi: Math.round((ox - ext) / blocM) * (desc.mer ? 1 : 0), gj: Math.round((oz - ext) / blocM) * (desc.mer ? 1 : 0) };
}

const pathNearDe = (F) => (x, z, pad) => {
  if (!F.pathD) return false;
  const i = Math.floor(x + F.P.ext);
  const j = Math.floor(z + F.P.ext);
  if (i < 0 || j < 0 || i >= F.occN || j >= F.occN) return false;
  return F.pathD[j * F.occN + i] < pad * 20;
};

// un bloc de végétation : { items: [], ids: [] } (items par 7 nombres, ordre des cases du bloc)
export function floraBloc(F, bi, bj) {
  const { P, zones, tables, cl, step, blocM, ox, oz } = F;
  const { H, n, s, ext, zone, slope, water, wetDist, desc, ZI } = P;
  const rng = mulberry32(graineBloc(desc.seed, bi + F.gi, bj + F.gj));
  const items = [];
  const ids = [];
  // occupation du sol, au mètre, du bloc seulement
  const oi0 = debutOcc(bi, blocM);
  const oj0 = debutOcc(bj, blocM);
  const oi1 = Math.min(F.occN, debutOcc(bi + 1, blocM));
  const oj1 = Math.min(F.occN, debutOcc(bj + 1, blocM));
  const ow = oi1 - oi0;
  const occ = new Uint8Array(Math.max(0, ow * (oj1 - oj0)));
  const marquer = (x, z, rad, verifier) => {
    const i0 = Math.max(oi0, Math.floor(x + ext - rad));
    const i1 = Math.min(oi1 - 1, Math.floor(x + ext + rad));
    const j0 = Math.max(oj0, Math.floor(z + ext - rad));
    const j1 = Math.min(oj1 - 1, Math.floor(z + ext + rad));
    if (verifier) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (occ[(j - oj0) * ow + (i - oi0)]) return false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[(j - oj0) * ow + (i - oi0)] = 1;
    return true;
  };
  for (const [x, z, r] of F.emprises) marquer(x, z, r, false);
  const pathNear = pathNearDe(F);
  // berge d'un cours d'eau (pas d'un lac) : une case de cours à 2 cases au plus
  const berge = (i, j) => {
    for (let b = Math.max(0, j - 2); b <= Math.min(n - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(n - 1, i + 2); a++) if (water[b * n + a] === 2) return true;
    return false;
  };
  const hAt = (x, z) => bilinear(H, n, (x + ext) / s, (z + ext) / s);
  const area = step * step;
  const ci0 = bi * BLOC_CASES;
  const cj0 = bj * BLOC_CASES;
  const ci1 = Math.min(F.NC, ci0 + BLOC_CASES);
  const cj1 = Math.min(F.NC, cj0 + BLOC_CASES);
  for (let cj = cj0; cj < cj1; cj++) {
    const gz = -ext + cj * step;
    for (let ci = ci0; ci < ci1; ci++) {
      const gx = -ext + ci * step;
      const x = gx + rng() * step;
      const z = gz + rng() * step;
      const roll = rng();
      const rot = rng() * Math.PI * 2;
      const vr = rng();
      const sr = rng();
      const fi = (x + ext) / s;
      const fj = (z + ext) / s;
      const i = Math.round(fi);
      const j = Math.round(fj);
      if (i < 1 || j < 1 || i >= n - 1 || j >= n - 1) continue;
      const k = j * n + i;
      if (H[k] < 0.6) continue;
      // blocs roulés dans les cours d'eau et sur leurs berges : rares au calme, serrés dans les torrents
      if (water[k] === 2 || (!water[k] && wetDist[k] < 12 && berge(i, j))) {
        const torrent = Math.max(0, Math.min(1, (slope[k] - 0.05) / 0.3));
        if (roll < (area / 100) * (0.35 + 6 * torrent) * (water[k] ? 1 : 0.6) && slope[k] < 1.3 && !pathNear(x, z, 1)) {
          const pierre = vr < 0.4 ? 'rocher_mousse' : 'rocher';
          const ki = KIND_INDEX[pierre];
          const gros = 0.45 + 1.5 * sr * sr;
          if (marquer(x, z, KIND_RADIUS[pierre] * gros + 0.2, true)) {
            items.push(ki, x, hAt(x, z), z, rot, gros, vr);
            ids.push(stableId(desc.seed, ki, x + ox, z + oz));
          }
          continue;
        }
      }
      if (water[k]) continue;
      const zn = zone[k];
      const table = tables[ZI[k]][zn];
      if (!table || !table.length) continue;
      const cluster = bilinear(cl, n, fi, fj);
      let acc = 0;
      let chosen = null;
      for (let q = 0; q < table.length; q++) {
        const t = table[q];
        acc += (t[1] / 100) * area * (t[2] === 2 ? 0.75 + cluster * 0.7 : t[2] ? 0.25 + cluster * 1.9 : 1);
        if (roll < acc) {
          chosen = t[0];
          break;
        }
      }
      // palmiers autour des oasis du désert
      if (!chosen && zones[ZI[k]].biome === 'dunes' && zn === Z.PRAIRIE && wetDist[k] < 25 && roll > 0.9) chosen = 'palmier';
      if (!chosen) continue;
      const tree = TREES.has(chosen);
      if (slope[k] > (SLOPE_MAX[chosen] ?? (tree ? 0.55 : 0.75))) continue;
      if (pathNear(x, z, tree ? 1.4 : 0.6)) continue;
      const scale = tree ? 0.78 + sr * 0.55 : 0.7 + sr * 0.6;
      const ki = KIND_INDEX[chosen];
      if (ki === undefined || !marquer(x, z, KIND_RADIUS[chosen] * scale + 0.3, true)) continue;
      items.push(ki, x, hAt(x, z), z, rot, scale, vr);
      ids.push(stableId(desc.seed, ki, x + ox, z + oz));
    }
  }
  return { items, ids };
}

// éléments posés après les blocs : haies des chemins, vergers et champs des lieux (occupation à part, qui ne
// voit que les lieux) ; { items: [], ids: [] }
export function floraSuite(F) {
  const { P, pois } = F;
  // les sentiers de montagne n'ont pas de haies
  const paths = F.paths.filter((p) => p.kind !== 'sentier');
  const { n, s, ext, zone, desc, H } = P;
  const items = [];
  const ids = [];
  const aFaire = paths.length || pois.some((p) => p.orchard || (p.fields || []).some((f) => f.crop !== 'ble'));
  if (!aFaire) return { items, ids };
  const rng = mulberry32(desc.seed ^ 0xf10a17);
  const occN = F.occN;
  const occ = new Uint8Array(occN * occN);
  const marquer = (x, z, rad, verifier) => {
    const i0 = Math.floor(x + ext - rad);
    const i1 = Math.floor(x + ext + rad);
    const j0 = Math.floor(z + ext - rad);
    const j1 = Math.floor(z + ext + rad);
    if (verifier) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (i >= 0 && j >= 0 && i < occN && j < occN && occ[j * occN + i]) return false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (i >= 0 && j >= 0 && i < occN && j < occN) occ[j * occN + i] = 1;
    return true;
  };
  for (const [x, z, r] of F.emprises) marquer(x, z, r, false);
  const pathNear = pathNearDe(F);
  const hAt = (x, z) => bilinear(H, n, (x + ext) / s, (z + ext) / s);
  // rad : rayon d'encombrement (null : rangées des champs, posées sans contrôle de place)
  const push = (kind, x, z, rot, scale, variant, rad) => {
    const ki = KIND_INDEX[kind];
    if (ki === undefined || (rad !== null && !marquer(x, z, rad + 0.3, true))) return;
    items.push(ki, x, hAt(x, z), z, rot, scale, variant);
    ids.push(stableId(desc.seed, ki, x, z));
  };
  // haies le long des chemins
  for (const p of paths) {
    const pts = p.pts;
    let acc = 0;
    for (let q = 0; q < pts.length - 2; q += 2) {
      const ax = pts[q];
      const az = pts[q + 1];
      const dx = pts[q + 2] - ax;
      const dz = pts[q + 3] - az;
      const len = Math.hypot(dx, dz);
      for (let t = 0; t < len; t += 0.5) {
        acc += 0.5;
        if (acc < 3.5) continue;
        acc = 0;
        const x0 = ax + (dx * t) / len;
        const z0 = az + (dz * t) / len;
        const zn = zone[Math.round((z0 + ext) / s) * n + Math.round((x0 + ext) / s)];
        if (zn !== Z.PRAIRIE && zn !== Z.VILLAGE && zn !== Z.FLEURS && zn !== Z.CULTURES && zn !== Z.VERGER) continue;
        for (const side of [-1, 1]) {
          if (rng() > 0.32) continue;
          const off = p.w / 2 + 1.3;
          const x = x0 - (dz / len) * off * side;
          const z = z0 + (dx / len) * off * side;
          if (pathNear(x, z, 0.4)) continue;
          push(rng() < 0.6 ? 'arbuste' : 'buisson_fleuri', x, z, rng() * 6.28, 0.7 + rng() * 0.3, rng(), 0.4);
        }
      }
    }
  }
  // vergers : arbres fruitiers en rangées ; champs : tournesols et potirons alignés
  for (const p of pois) {
    if (p.orchard) {
      const o = p.orchard;
      const ca = Math.cos(o.rot);
      const sa = Math.sin(o.rot);
      for (let u = -o.r; u <= o.r; u += 5) {
        for (let v = -o.r; v <= o.r; v += 5) {
          if (u * u + v * v > o.r * o.r) continue;
          const x = o.x + u * ca - v * sa;
          const z = o.z + u * sa + v * ca;
          push(rng() < 0.8 ? 'arbre_fruitier' : 'arbre_cerisier', x, z, rng() * 6.28, 0.85 + rng() * 0.2, rng(), 0.5);
        }
      }
    }
    for (const f of p.fields || []) {
      if (f.crop === 'ble') continue; // le blé est dense : tiré par tuile
      const step = f.crop === 'tournesol' ? 1.6 : 2.4;
      const ca = Math.cos(f.rot);
      const sa = Math.sin(f.rot);
      for (let u = -f.w / 2 + 1; u < f.w / 2 - 0.5; u += step) {
        for (let v = -f.d / 2 + 1; v < f.d / 2 - 0.5; v += step) {
          const x = f.x + u * ca - v * sa + (rng() - 0.5) * 0.3;
          const z = f.z + u * sa + v * ca + (rng() - 0.5) * 0.3;
          push(f.crop, x, z, rng() * 6.28, 0.85 + rng() * 0.3, rng(), null);
        }
      }
    }
  }
  return { items, ids };
}

// blocs (rangés ligne par ligne) puis suite, mis bout à bout
export function assemblerFlore(blocs, suite) {
  let total = suite.ids.length;
  for (const b of blocs) total += b.ids.length;
  const items = new Float32Array(total * 7);
  const ids = new Uint32Array(total);
  let o = 0;
  for (const b of [...blocs, suite]) {
    items.set(b.items, o * 7);
    ids.set(b.ids, o);
    o += b.ids.length;
  }
  return { items, ids };
}

// végétation de toute l'île : { items, ids, flore } (flore : blocs gardés pour les retouches de l'Atelier)
export function placeFloraForme(P, pois = [], paths = []) {
  const F = preparerFlore(P, pois, paths);
  const blocs = [];
  // section de la mer : les blocs de son carré seulement (P.coeur : premier et dernier bloc)
  const [b0, b1] = P.coeur || [0, F.NB - 1];
  for (let bj = b0; bj <= b1; bj++) for (let bi = b0; bi <= b1; bi++) blocs.push(floraBloc(F, bi, bj));
  const suite = floraSuite(F);
  return { ...assemblerFlore(blocs, suite), flore: { F, blocs, suite } };
}

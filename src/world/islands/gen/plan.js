// Plan d'île (Worker) : enchaîne toutes les passes et renvoie une description complète et
// déterministe — relief, eau douce, zones, végétation ; et, pour une île qui décrit ses lieux
// (desc.lieux, voir pois.js), lieux, chemins, petites découvertes et faune. Aucune île du jeu n'en
// décrit encore (étape « bases ») : elles n'ont que ce qui est posé à la main (desc.poses, lieux ;
// desc.terrassements ; desc.faune, troupeaux). Le plan garde aussi le biome (B) et la zone de l'île
// (ZI) de chaque case.
import { buildTerrain } from './terrain.js';
import { computeZonesForme, zoneColors, Z } from './zones.js';
import { placePOIs, placeMicro, applyStamps, traitsLieux, poserLieux } from './pois.js';
import { buildPaths } from './paths.js';
import { sealLakes } from './hydro.js';
import { placeFloraForme } from './flora.js';
import { placeSpawners, poserTroupeaux } from './spawns.js';
import { slopeAt } from './grid.js';
import { terrasser } from './forme.js';
import { COUCHE } from '../../edition/terrain.js';
import { toucheBoite } from '../../edition/couche.js';
import { decalage } from '../../edition/formes.js';
import { solEaux, natureEaux } from '../../edition/eaux.js';
import { poserSocles, masqueEdition, masqueEaux, appliquerCouche, appliquerEaux, eauxDuPlan, relever, amplitudeFinale } from './edition.js';
import { MER, contexteMer, hauteurMer, seuilsMer } from './mer.js';
import { SECTION, CELL } from './forme.js';
import { cropPlan } from './sections.js';
import { sentiersDuPlan, masqueSentiers } from '../../chemins/sentiers.js';

// couche : couche d'édition de l'Atelier (src/world/terrain.json par défaut ; gen/edition.js pour l'ordre des passes)
export function buildPlan(desc, couche = COUCHE) {
  const tm = {};
  let t = performance.now();
  const lap = (name) => {
    const now = performance.now();
    tm[name] = (tm[name] || 0) + now - t;
    t = now;
  };
  const T = buildTerrain(desc, tm);
  t = performance.now();
  // terrassements posés à la main (desc.terrassements : corniche du Plateau venté), après l'érosion et
  // les rivières, avant les zones (la roche des parois retouchées redevient prairie)
  const terre = terrasser(T, desc);
  if (terre) lap('terrassements');
  // lieux posés à la main (desc.poses) : hauteur et marches lues sur le relief d'avant la couche d'édition
  const avantCouche = { H: T.H, n: T.n, s: T.s, ext: T.ext, desc };
  const posees = desc.poses ? poserLieux(avantCouche) : null;
  // couche d'édition : relief d'origine gardé, masque (lieux posés, bords de l'eau), seuils des zones du relief
  // d'origine ; le tout reste dans le plan (cache du Worker) pour les retouches en direct
  const Hbase = T.H.slice();
  const M = masqueEdition(T.n, T.s, T.ext, T.water, avantCouche.stamps);
  const Me = masqueEaux(M, T.water, T.n, T.s);
  let seuils = null;
  const socles = (avantCouche.stamps || []).filter((st) => st.socle);
  const touchee = couche && toucheBoite(couche, desc.x - T.ext, desc.z - T.ext, desc.x + T.ext, desc.z + T.ext);
  if (touchee || socles.length) seuils = computeZonesForme(T, desc).seuils;
  for (const H of socles.length ? [Hbase, T.H] : []) poserSocles(H, socles, T.n, T.s, T.ext);
  if (touchee) {
    appliquerCouche(T.H, Hbase, M, couche, desc, T.n, T.s, T.ext);
  }
  // lacs et cours d'eau de la couche : les zones lisent le relief avec eux ; le relief final les reçoit en dernier
  const eaux = couche ? eauxDuPlan(couche.eaux, desc, T.ext) : [];
  const tout = [0, 0, T.n - 1, T.n - 1];
  let Hz = T.H;
  const water = T.water.slice();
  if (eaux.length) appliquerEaux(eaux, desc, T.n, T.s, T.ext, T.H, Me, T.water, tout, (Hz = new Float32Array(T.H.length)), water);
  lap('couche');
  const lieux = desc.lieux || null;
  const traits = { windAngle: ((desc.seed % 6283) / 1000), bloom: 'rose', ...(lieux ? traitsLieux(lieux) : {}) };
  const P = {
    desc, ctx: T.ctx, traits,
    H: T.H, n: T.n, s: T.s, ext: T.ext, water, lakes: T.lakes, rivers: T.rivers, falls: T.falls, hmax: T.hmax,
  };
  Object.assign(P, computeZonesForme({ ...T, H: Hz, water }, desc, seuils));
  lap('zones');
  let pois = [];
  let net = null;
  if (lieux) {
    // plage d'arrivée prévue (repère de l'île) : celle de la description, sinon face au départ
    const a = Math.atan2(-desc.z, -desc.x);
    P.accostage = lieux.accostage ? { x: lieux.accostage[0], z: lieux.accostage[1] } : { x: Math.cos(a) * desc.r, z: Math.sin(a) * desc.r };
    pois = placePOIs(P);
  }
  // lieux posés à la main (desc.poses), aplanis avec ceux du tirage
  if (posees) {
    P.stamps ||= [];
    P.placed ||= [];
    P.stamps.push(...avantCouche.stamps);
    P.placed.push(...avantCouche.placed);
    pois.push(...posees);
  }
  // relief changé par l'aplanissement des lieux, les chemins et le scellement des lacs (« fixes » de la couche)
  const Havant = P.H.slice();
  if (lieux || desc.poses) {
    applyStamps(P);
    lap('lieux');
  }
  if (lieux) net = buildPaths(P, pois);
  const rim = sealLakes(P.H, P.n, P.lakes, T.water);
  const fixes = relever(Havant, P.H);
  if (eaux.length) appliquerEaux(eaux, desc, P.n, P.s, P.ext, P.H, Me, T.water, tout, P.H, water);
  // pentes à jour après aplanissement et chemins (la végétation en dépend)
  for (let j = 0; j < P.n; j++) for (let i = 0; i < P.n; i++) P.slope[j * P.n + i] = slopeAt(P.H, P.n, P.s, i, j);
  lap('chemins');
  const { C, A } = zoneColors(P, desc);
  // pas de relief fin sur les plates-formes (ni sur les lacs scellés) ; chemins et terrassements : amplitudeFinale
  const Anul = new Uint8Array(A.length);
  if (P.stamps) {
    for (const st of P.stamps) {
      const reach = st.r + 2;
      for (let j = Math.max(0, Math.floor((st.z - reach + P.ext) / P.s)); j <= Math.min(P.n - 1, Math.ceil((st.z + reach + P.ext) / P.s)); j++) {
        for (let i = Math.max(0, Math.floor((st.x - reach + P.ext) / P.s)); i <= Math.min(P.n - 1, Math.ceil((st.x + reach + P.ext) / P.s)); i++) {
          const dx = -P.ext + i * P.s - st.x;
          const dz = -P.ext + j * P.s - st.z;
          if (dx * dx + dz * dz < reach * reach) Anul[j * P.n + i] = 1;
        }
      }
    }
  }
  for (const k of rim) Anul[k] = 1;
  // chemins : relief fin réduit ; bande des terrassements : sans relief fin, fondu sur leur talus
  // tirage : lieux tirés (desc.lieux) ; leurs zones (village, champs, vergers) et leurs chemins dépendent du
  // relief de toute l'île : une retouche de l'Atelier refait alors le plan entier (gen/edition.js)
  // sentiers de montagne (world/chemins/sentiers.js) : peints au sol, dégagés, relief fin réduit
  const sentiers = sentiersDuPlan(couche, desc.x, desc.z, P.ext);
  const pathMask = sentiers.length ? masqueSentiers(sentiers, P.n, P.s, P.ext, net ? net.pathMask : null) : net ? net.pathMask : null;
  const edition = { P, Hbase, M, Me, fixes, Anul, terre: terre || null, pathMask, tirage: !!lieux, water0: T.water, eaux: eaux.length > 0 };
  amplitudeFinale(edition, A);
  P.A = A;
  P.C = C;
  lap('couleurs');
  const micro = lieux ? placeMicro(P, pois) : [];
  const paths = [...(net ? net.paths : []), ...sentiers];
  const flora = placeFloraForme(P, pois, paths);
  edition.flore = flora.flore;
  lap('végétation');
  // sans lieux décrits : seulement les troupeaux posés à la main (desc.faune)
  const spawners = lieux ? placeSpawners(P, pois) : poserTroupeaux(desc);
  lap('faune');
  let flowerCells = 0;
  for (let k = 0; k < P.zone.length; k++) if (P.zone[k] === Z.FLEURS) flowerCells++;
  let hmax = 0;
  for (let k = 0; k < P.H.length; k++) hmax = Math.max(hmax, P.H[k]);
  return {
    id: desc.id,
    seed: desc.seed,
    archetype: 'forme',
    biome: desc.biome,
    name: desc.name,
    // vrai si l'île décrit ses lieux : lieux, chemins et petite végétation des tuiles (surface.js)
    lieux: !!lieux,
    n: P.n,
    s: P.s,
    ext: P.ext,
    // centre absolu du plan (lacs et cours d'eau de la couche, lus en coordonnées du monde)
    ax: desc.x,
    az: desc.z,
    H: P.H,
    A,
    Z: P.zone,
    C,
    B: P.B,
    ZI: P.ZI,
    zones: T.ctx.zones.map((z) => z.id),
    rivers: T.rivers.map((rv) => ({ id: rv.id, end: rv.end, pts: Float32Array.from(rv.pts) })),
    lakes: T.lakes.map((L) => ({ id: L.id, level: L.level, cells: L.cells, box: L.box, area: L.area })),
    falls: T.falls,
    pois,
    micro,
    paths: paths.map((p) => ({ ...p, pts: Float32Array.from(p.pts) })),
    pathParts: net ? net.parts : [],
    landing: net ? net.landing : null,
    items: flora.items,
    ids: flora.ids,
    spawners,
    traits,
    // distances (m) à l'eau douce et à la mer sur la grille de 4 m : carte d'herbe des tuiles
    // (restent dans le cache du Worker, comme H et C)
    wetDist: P.wetDist,
    coastDist: P.coastDist,
    failedLinks: P.failedLinks || [],
    stats: { hmax, flowerCells, pathFailed: net ? net.failed : 0, nodes: net ? net.nodes : 0, rivers: T.rivers.length, lakes: T.lakes.length, falls: T.falls.length, pois: pois.length, micro: micro.length, items: flora.ids.length, spawners: spawners.length },
    timings: tm,
    // masque de la couche d'édition (0 : protégé) et relief d'avant elle, publiés pour l'aperçu des outils de
    // l'Atelier sur le fil principal
    M,
    Me,
    Hb: Hbase,
    // données des retouches en direct (gen/edition.js) : restent dans le cache du Worker
    edition,
  };
}

// Plan d'une section de la mer (gen/mer.js) : mêmes passes de zones, couleurs et végétation que les îles, sur le carré
// de la section et une marge (distances à la côte, lisières, fondu des biomes) retirée à la fin. Ni érosion ni
// rivière : elles liraient toute la terre. Environ cent fois plus petit qu'une grande île : refait en entier à
// chaque retouche.
const MARGE_MER = 128; // m, deux blocs de végétation ; au moins DIST_MAX (zones.js) et ses deux flous
export function buildPlanMer(desc, couche = COUCHE) {
  const t0 = performance.now();
  const c = contexteMer(couche);
  const { cx, cz } = desc.section;
  const ext = SECTION / 2 + MARGE_MER;
  const s = CELL;
  const n = (2 * ext) / s + 1;
  const N = n * n;
  const H = new Float32Array(N);
  const Hb = new Float32Array(N);
  const M = new Uint8Array(N);
  const water = new Uint8Array(N);
  const eaux = eauxDuPlan(couche.eaux, { x: cx, z: cz }, ext);
  let hmax = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = cx - ext + i * s;
      const z = cz - ext + j * s;
      const { h, part, digue } = hauteurMer(c, x, z);
      const k = j * n + i;
      M[k] = Math.round(255 * part);
      Hb[k] = h;
      const v = M[k] ? decalage(couche, x, z, h) : 0;
      H[k] = v === 0 ? h : h + (M[k] / 255) * v;
      if (eaux.length) {
        H[k] = solEaux(eaux, x, z, H[k], { digue });
        water[k] = natureEaux(eaux, x, z);
      }
      if (H[k] > hmax) hmax = H[k];
    }
  }
  const t1 = performance.now();
  const T = { ctx: c, H, n, s, ext, ox: cx, oz: cz, water, lakes: [], rivers: [], falls: [], hmax };
  const P = { ...T, desc: MER, traits: { windAngle: 0.8, bloom: 'rose' }, coeur: [MARGE_MER / 64, (MARGE_MER + SECTION) / 64 - 1] };
  Object.assign(P, computeZonesForme(T, MER, seuilsMer()));
  const { C, A } = zoneColors(P, MER);
  const paths = sentiersDuPlan(couche, cx, cz, ext);
  if (paths.length) {
    const sur = masqueSentiers(paths, n, s, ext);
    for (let k = 0; k < N; k++) if (sur[k]) A[k] = Math.min(A[k], 4);
  }
  const flora = placeFloraForme(P, [], paths);
  const entier = {
    id: desc.id, seed: MER.seed, archetype: 'forme', biome: MER.biome, name: MER.name, lieux: false, n, s, ext, H, Hb, M, A, C, Z: P.zone, B: P.B, ZI: P.ZI,
    zones: c.zones.map((z) => z.id), rivers: [], lakes: [], falls: [], pois: [], micro: [], paths, pathParts: [], landing: null,
    items: flora.items, ids: flora.ids, spawners: [], traits: P.traits, wetDist: P.wetDist, coastDist: P.coastDist, failedLinks: [], stats: { rivers: 0, lakes: 0, falls: 0, pois: 0, micro: 0, spawners: 0 }, timings: {},
  };
  const p = cropPlan(entier, { id: desc.id, section: { cx: 0, cz: 0 } });
  p.ox = p.ax = cx;
  p.oz = p.az = cz;
  p.timings = { relief: t1 - t0, total: performance.now() - t0 };
  return p;
}

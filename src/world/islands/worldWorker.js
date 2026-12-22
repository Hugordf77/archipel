// Worker de génération (v2) : plans d'îles en cache, maillages LOD1 / LOD2, tuiles
// au mètre (LOD0) et fenêtre de profondeur. Les tableaux sont transférés au fil principal.
import { buildPlan, buildPlanMer } from './gen/plan.js';
import { Surface, buildLOD1, buildLOD2, buildTile, buildDepthWindow } from './gen/surface.js';
import { buildFarVeg } from './farveg.js';
import { BIOMES } from './biomes.js';
import { cropPlan } from './gen/sections.js';
import { GEN_VERSION, ILE_BY_ID, ISLANDS, ISLAND_BY_ID, majSectionsMer } from './regions.js';
import { sansArbres } from '../arbres.js';
import { semerLoin } from '../../render/herbe/nappes.js';
import { COUCHE } from '../edition/terrain.js';
import { poserCarreaux, unirBoites } from '../edition/couche.js';
import { poserTerres } from '../edition/terres.js';
import { retoucher } from './gen/edition.js';
import { formeExt } from './gen/forme.js';

const plans = new Map();
// plans des grandes îles entières : gardés tant que le Worker vit (leurs sections s'y taillent)
const parents = new Map();
// arbres et buissons générés : retirés ici d'un coup (vue proche, vue lointaine, ombre sur l'herbe), world/arbres.js
const planter = (p) => Object.assign(p, sansArbres(p));
const keyOf = (d) => `${d.id}:${d.seed}:${GEN_VERSION}`;
function planOf(desc) {
  const key = keyOf(desc);
  let p = plans.get(key);
  if (p) {
    plans.delete(key);
    plans.set(key, p);
    return p;
  }
  if (desc.mer) p = planter(buildPlanMer(desc));
  else if (desc.parent) {
    let whole = parents.get(desc.parent);
    if (!whole) parents.set(desc.parent, (whole = planter(buildPlan(ILE_BY_ID.get(desc.parent)))));
    p = cropPlan(whole, desc);
  } else p = planter(buildPlan(desc));
  plans.set(key, p);
  // assez large pour toutes les îles en LOD1 (39 au plus à moins de LOD_DIST[1]) : une tuile ne doit jamais reconstruire son plan
  if (plans.size > 60) plans.delete(plans.keys().next().value);
  return p;
}

const views = (o, out = []) => {
  for (const v of Object.values(o)) if (ArrayBuffer.isView(v)) out.push(v.buffer);
  return out;
};

// ce que le jeu doit connaître du plan (copies : le cache du Worker garde les originaux)
function publicPlan(p) {
  return {
    n: p.n, s: p.s, ext: p.ext, seed: p.seed, core: p.core, ax: p.ax, az: p.az, tmax: p.tmax, ox: p.ox, oz: p.oz, zones: p.zones, archetype: p.archetype, traits: p.traits, stats: p.stats, timings: p.timings,
    H: p.H.slice(), A: p.A.slice(), Z: p.Z.slice(), M: p.M ? p.M.slice() : null, Me: p.Me ? p.Me.slice() : null, Hb: p.Hb ? p.Hb.slice() : null,
    rivers: p.rivers.map((rv) => ({ id: rv.id, end: rv.end, pts: rv.pts.slice() })),
    lakes: p.lakes.map((L) => ({ id: L.id, level: L.level, cells: L.cells.slice(), box: L.box, area: L.area })),
    falls: p.falls, pois: p.pois, micro: p.micro, pathParts: p.pathParts, landing: p.landing, spawners: p.spawners,
    paths: p.paths.map((q) => ({ w: q.w, kind: q.kind, pts: q.pts.slice() })),
    items: p.items.slice(), ids: p.ids.slice(),
  };
}

// Atelier du monde (docs/atelier-monde/PLAN.md, 2.3) : carreaux de la couche d'édition changés par le pinceau
// (ou annulés). Les plans entiers en cache sont retouchés sur place (gen/edition.js), les sections des grandes îles
// qui touchent la zone sont retaillées à la demande suivante ; les autres plans, construits plus tard, liront la
// couche à jour. Renvoie les îles et sections dont le relief a pu changer, et la boîte absolue changée.
// ISLANDS : ce que le jeu charge (îles, sections des grandes îles) ; ILE_BY_ID : îles entières
const descDe = (key) => ISLAND_BY_ID.get(key.slice(0, key.indexOf(':')));
const recouvre = (b, x, z, r) => b[0] <= x + r && b[2] >= x - r && b[1] <= z + r && b[3] >= z - r;
// terres : carreaux de terre gagnée sur la mer (edition/terres.js) ; leurs sections naissent ici comme sur le fil
// principal. Une section de la mer se refait en entier (gen/plan.js, buildPlanMer) : son plan est seulement oublié.
function appliquerCouche(carreaux, boite, terres, boiteTerres, formes, eaux) {
  if (formes) COUCHE.formes = formes;
  // eau inchangée : l'objet d'avant est gardé, avec ses calculs (edition/eaux.js)
  if (eaux) {
    const textes = new Map(COUCHE.eaux.map((e) => [JSON.stringify(e), e]));
    COUCHE.eaux = eaux.map((e) => textes.get(JSON.stringify(e)) || e);
  }
  poserCarreaux(COUCHE, carreaux);
  if (terres?.length) poserTerres(COUCHE, terres);
  majSectionsMer();
  let change = null;
  const touchees = new Set();
  const unir = (b) => {
    change = change ? [Math.min(change[0], b[0]), Math.min(change[1], b[1]), Math.max(change[2], b[2]), Math.max(change[3], b[3])] : b.slice();
  };
  const retouche = (desc, p, rebatir) => {
    if (!recouvre(boite, desc.x, desc.z, p.ext)) return p;
    const b = retoucher(p, COUCHE, boite);
    if (b === null) return p;
    if (b === 'complet') {
      p = planter(buildPlan(desc));
      rebatir(p);
      unir([desc.x - p.ext, desc.z - p.ext, desc.x + p.ext, desc.z + p.ext]);
      return p;
    }
    planter(p);
    p._surf = null;
    unir(b);
    return p;
  };
  // les îles ne dépendent que du pinceau de relief (boite), pas des terres nouvelles
  if (boite) for (const [id, whole] of parents) retouche(ILE_BY_ID.get(id), whole, (q) => parents.set(id, q));
  if (boite) for (const [key, p] of [...plans]) {
    const desc = descDe(key);
    if (!desc || desc.parent) continue;
    retouche(desc, p, (q) => plans.set(key, q));
  }
  for (const desc of ISLANDS) {
    if (!desc.mer || !((boite && recouvre(boite, desc.x, desc.z, 392)) || (boiteTerres && recouvre(boiteTerres, desc.x, desc.z, 392)))) continue;
    plans.delete(keyOf(desc));
    touchees.add(desc.id);
  }
  // îles et sections touchées (chargées ou non) ; sections retaillées dans le plan entier retouché
  for (const desc of ISLANDS) {
    const r = desc.section ? 264 : formeExt(desc);
    if (desc.mer || !change || !recouvre(change, desc.x, desc.z, r)) continue;
    touchees.add(desc.id);
    if (desc.parent) plans.delete(keyOf(desc));
  }
  // îles pas encore en cache : leur plan, construit plus tard, lira la couche à jour ; silhouette à refaire
  if (boite) for (const desc of ISLANDS) if (!desc.mer && recouvre(boite, desc.x, desc.z, desc.section ? 264 : formeExt(desc))) touchees.add(desc.id);
  return { ids: [...touchees], boite: unirBoites(change || boite, boiteTerres) };
}

self.onmessage = (e) => {
  const m = e.data;
  const t0 = performance.now();
  try {
    if (m.type === 'island') {
      let out;
      if (m.lod === 2) out = { mesh: buildLOD2(m.desc, m.desc.parent ? ILE_BY_ID.get(m.desc.parent) : null) };
      else {
        const p = planOf(m.desc);
        const mesh = buildLOD1(p);
        out = { mesh, far: buildFarVeg(p.items, BIOMES[m.desc.biome].pal), plan: publicPlan(p), fleurs: semerLoin(p, mesh, m.desc.x, m.desc.z, COUCHE.eaux) };
      }
      out.type = 'island';
      out.id = m.desc.id;
      out.lod = m.lod;
      out.req = m.req;
      // relief retouché par l'Atelier : le fil principal remplace relief, couleurs et végétation, garde le reste
      out.retouche = !!m.retouche;
      out.ms = performance.now() - t0;
      const list = views(out.mesh);
      if (out.far) views(out.far, list);
      for (const f of out.fleurs || []) list.push(f.data.buffer);
      if (out.plan) {
        const pp = out.plan;
        list.push(pp.H.buffer, pp.A.buffer, pp.Z.buffer, pp.items.buffer, pp.ids.buffer);
        if (pp.M) list.push(pp.M.buffer);
        if (pp.Me) list.push(pp.Me.buffer);
        if (pp.Hb) list.push(pp.Hb.buffer);
        for (const rv of pp.rivers) list.push(rv.pts.buffer);
        for (const L of pp.lakes) list.push(L.cells.buffer);
        for (const q of pp.paths) list.push(q.pts.buffer);
      }
      self.postMessage(out, list);
    } else if (m.type === 'tile') {
      const hit = plans.has(keyOf(m.desc));
      const p = planOf(m.desc);
      const tp = performance.now();
      const surf = m.terra && Object.keys(m.terra).length ? new Surface(p, m.terra) : (p._surf ||= new Surface(p));
      const tile = buildTile(p, surf, m.tx, m.tz);
      const list = views(tile);
      for (const gq of tile.groups) list.push(gq.offs.buffer, gq.mats.buffer, gq.cols.buffer);
      // carte d'herbe (RGBA par sommet) : déjà relevée par views() ; jamais deux fois dans la liste
      if (!list.includes(tile.herbe.buffer)) list.push(tile.herbe.buffer);
      self.postMessage({ type: 'tile', id: m.desc.id, req: m.req, tile, ms: performance.now() - tp, planMs: hit ? 0 : tp - t0 }, list);
    } else if (m.type === 'couche') {
      self.postMessage({ type: 'couche', req: m.req, ...appliquerCouche(m.carreaux, m.boite, m.terres, m.boiteTerres, m.formes, m.eaux), ms: performance.now() - t0 });
    } else if (m.type === 'depth') {
      const data = buildDepthWindow(m.islands, m.cx, m.cz, m.size, m.res, (d) => plans.get(keyOf(d)), (d) => ILE_BY_ID.get(d.parent));
      self.postMessage({ type: 'depth', req: m.req, data, cx: m.cx, cz: m.cz, size: m.size, res: m.res, ms: performance.now() - t0 }, [data.buffer]);
    }
  } catch (err) {
    self.postMessage({ type: 'error', req: m.req, id: m.desc?.id, lod: m.lod, tx: m.tx, tz: m.tz, message: String(err && err.stack ? err.stack : err) });
  }
};

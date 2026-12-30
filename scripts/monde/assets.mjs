// Inventaire des assets en place dans la carte, tiré des vraies données du jeu : plans des îles (générateur du monde),
// tables de placement et poses du mode Création. Rien n'est écrit à la main ici, sauf le lien entre un asset et ses fichiers.
// Usage : node scripts/monde/assets.mjs > inventaire.json   (≈ 15 s) ; appelé par scripts/monde/graphe.py
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { installCanvasStub } from '../../tests/helpers/canvas.js';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
installCanvasStub();
// Vite sert seulement à lire les modules et les JSON comme le jeu : aucun port ouvert
const vite = await createServer({
  root: RACINE, configFile: false, appType: 'custom', logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
const lire = (f) => vite.ssrLoadModule(`/src/${f}`);

const { ILES, ISLANDS } = await lire('world/islands/regions.js');
const { ARCHIPEL } = await lire('world/archipel.js');
const { COUCHE } = await lire('world/edition/terrain.js');
const { TAILLE_T } = await lire('world/edition/terres.js');
const { contexteMer, coteTerre } = await lire('world/islands/gen/mer.js');
const { chenesDeSection } = await lire('world/chenes/neufs.js');
const { buildPlan, buildPlanMer } = await lire('world/islands/gen/plan.js');
const { reliefContext, baseHeight } = await lire('world/islands/gen/relief.js');
const { formeExt, SECTION } = await lire('world/islands/gen/forme.js');
const { KINDS, STRIDE } = await lire('world/islands/gen/kinds.js');
const { sansArbres, BUISSONS, CHENES, SAPINS } = await lire('world/arbres.js');
const { TYPES_DE_LIEUX } = await lire('models/lieux.js');
const { SPECIES } = await lire('models/animaux/index.js');
const { MODELS, BY_ID } = await lire('models/registry.js');
const { DEPART, MOBILIER, GOLEM, BUFFLE_CAMP, PORT } = await lire('world/depart.js');
const { CHATEAU } = await lire('world/env/chateau.js');
const { NAVIRES } = await lire('world/fleuve/navires.js');
const { DIRIGEABLES } = await lire('world/ciel/Dirigeables.js');
const { PLANTES } = await lire('world/sapins/sousbois.gen.js');
const { SENTIERS } = await lire('world/chemins/sentiers.js');
const { PONTS } = await lire('world/ponts/ponts.js');
const { placesCairns } = await lire('world/chemins/Balises.js');
const { placeCiel } = await lire('world/ciel/relief.js');
const { lireCiel, descripteur } = await lire('world/ciel/posees.js');
const { ESPECES } = await lire('render/herbe/especes.js');
const { cleLieu } = await lire('world/islands/IslandManager.js');
const json = (f) => JSON.parse(fs.readFileSync(path.join(RACINE, 'src/world', f)));
const POSES = json('poses.json');

const assets = new Map();
// nb null : semé en continu, ou présent sans place fixe
function asset(id, nom, famille, { code = [], fichiers = [], blender = null, modele = null, note = '' }) {
  if (!assets.has(id)) assets.set(id, { id, nom, famille, code: [], fichiers, blender, modele, note, nb: 0, ou: {} });
  const a = assets.get(id);
  for (const c of code) if (!a.code.includes(c)) a.code.push(c); // posé par le générateur et à la main : les deux codes
  return a;
}
function poser(a, ile, n = 1) {
  a.nb += n;
  a.ou[ile] = (a.ou[ile] || 0) + n;
}
// lieu d'un point : l'île dont le relief y est le plus haut ; sinon une terre ajoutée dans l'Atelier du monde ; sinon
// (ponton) l'île au bord le plus proche
const terres = COUCHE.terres.size ? contexteMer(COUCHE) : null;
const reliefs = new Map(ILES.map((d) => [d, reliefContext(d)]));
function ileDe(x, z) {
  let best = null;
  let haut = -2;
  for (const d of ILES) {
    if (Math.hypot(x - d.x, z - d.z) > formeExt(d) * Math.SQRT2) continue;
    const h = baseHeight(reliefs.get(d), x - d.x, z - d.z);
    if (h > haut) [haut, best] = [h, d.id];
  }
  if (best) return best;
  if (terres && coteTerre(terres, x, z) > 0) return 'terres';
  return ILES.reduce((a, d) => (Math.hypot(x - d.x, z - d.z) - d.r < Math.hypot(x - a.x, z - a.z) - a.r ? d : a)).id;
}
const semer = (a, pts) => pts.forEach((p) => poser(a, ileDe(p.x, p.z)));
const source = (m) => m.source.replace(/^src\//, '');
const parRef = new Map(MODELS.filter((m) => m.ref && m.status !== 'retire').map((m) => [m.ref, m]));

// --- ce que le générateur pose sur les îles : rochers, lieux, troupeaux ---------------------------------
const BETES = { mouton: 'Moutons', vache: 'Vaches', cochon: 'Cochons' };
const bete = (sp, code = []) => asset(`bete-${sp}`, BETES[sp] ?? sp, 'animaux', {
  code: ['entities/fauna/islandFauna.js', 'entities/fauna/BetesModeles.js', `models/animaux/${sp}/index.js`, ...code],
  fichiers: [`${sp}/${sp}.glb`], blender: sp === 'vache' ? 'scripts/modeles/vache/blender' : 'scripts/modeles/animaux/blender',
});
const ROCHES = { rocher: 'Rochers', rocher_mousse: 'Rochers moussus' };
const retires = new Set((POSES.lieux || []).map((l) => l.cle));
// les îles entières, puis les sections de mer qui portent les terres ajoutées
for (const d of [...ILES, ...ISLANDS.filter((i) => i.mer)]) {
  const p = d.mer ? buildPlanMer(d) : buildPlan(d);
  const ici = d.mer ? 'terres' : d.id;
  const { items } = sansArbres(p);
  for (let i = 0; i < items.length; i += STRIDE) {
    const k = KINDS[items[i]];
    if (k === 'herbe') continue;
    poser(asset(`espece-${k}`, ROCHES[k] ?? k, 'rochers', {
      code: ['world/islands/IslandManager.js', 'models/rochers/blocs/index.js', 'models/rochers/blocs/sculptes.js'],
      blender: 'scripts/modeles/rochers/blender', modele: parRef.get(`kind:${k}`)?.id,
    }), ici);
  }
  for (const q of [...p.pois.flatMap((o) => o.parts), ...p.pathParts, ...p.micro]) {
    // le château a son propre fichier : ses fondations font partie de lui
    if (!TYPES_DE_LIEUX.includes(q.t) || q.t === 'chateau_fondations' || retires.has(cleLieu(q))) continue;
    const m = parRef.get(`part:${q.t}`);
    if (!m) throw new Error(`lieu sans fiche : ${q.t}`);
    poser(asset(`modele-${m.id}`, m.nom, m.category, { code: ['world/islands/IslandManager.js', source(m)], modele: m.id }), ici);
  }
  for (const s of p.spawners) if (SPECIES[s.sp]) poser(bete(s.sp), ici, s.count);
}
// rochers retirés à la main (mode Création)
for (const r of POSES.retraits || []) {
  const a = assets.get(`espece-${r.kind}`);
  const ile = r.ile.split('~')[0].replace(/^mer$/, 'terres');
  if (a?.ou[ile]) poser(a, ile, -1);
}

// --- objets posés à la main (mode Création) ----------------------------------------------------------------
const orphelines = {};
for (const p of POSES.poses) {
  const m = BY_ID.get(p.modele);
  if (!m?.build) {
    orphelines[p.modele] = (orphelines[p.modele] || 0) + 1;
    continue;
  }
  const sp = Object.keys(SPECIES).find((k) => source(m) === `models/animaux/${k}/index.js`);
  poser(sp ? bete(sp, ['gameplay/poses.js']) : asset(`modele-${m.id}`, m.nom, m.category === 'pnj' ? 'personnages' : m.category, { code: ['gameplay/poses.js', source(m)], modele: m.id }), ileDe(p.x, p.z));
}

// --- modèles Blender chargés par le jeu ----------------------------------------------------------------------
semer(asset('chenes', 'Chênes', 'arbres', { code: ['world/chenes/Chenes.js', 'world/chenes/formes.js', 'world/chenes/silhouette.js', 'world/chenes/places.js', 'world/arbres.js'], fichiers: ['chene.glb', ...['tors', 'fourche', 'penche', 'coude', 'etage'].map((n) => `chenes/${n}.glb`)], blender: 'scripts/modeles/chene/blender' }), CHENES);
semer(asset('buissons', 'Buissons des prés', 'plantes', { code: ['world/chenes/buissons.js', 'world/chenes/places.js', 'world/arbres.js'], fichiers: ['chene.glb'] }), BUISSONS);
// chênes semés sur les terres ajoutées (Chenes.semerZone)
for (const cle of COUCHE.terres.keys()) {
  const [ti, tj] = cle.split(',').map(Number);
  const n = TAILLE_T / SECTION;
  for (let j = tj * n; j < (tj + 1) * n; j++) for (let i = ti * n; i < (ti + 1) * n; i++) poser(asset('chenes', '', '', { code: ['world/chenes/neufs.js'] }), 'terres', chenesDeSection(COUCHE, i, j).length);
}
semer(asset('sapins', 'Grands sapins', 'arbres', { code: ['world/sapins/Sapins.js', 'world/sapins/places.js', 'world/arbres.js'], fichiers: ['sapin.glb'], blender: 'scripts/modeles/sapin/blender' }), SAPINS);
const { BLOCS } = await lire('world/massif/places.js');
semer(asset('blocs-chaine', 'Blocs de la Grande Chaîne', 'rochers', { code: ['world/massif/Blocs.js', 'world/massif/places.js', 'models/rochers/blocs/sculptes.js'], blender: 'scripts/modeles/rochers/blender' }), BLOCS);
const NOMS = { mousse: 'Mousses', racine: 'Racines', fougere: 'Fougères', myrtille: 'Myrtilliers', branche: 'Branches mortes', cepe: 'Cèpes', girolle: 'Girolles', amanite: 'Amanites', cone_: 'Cônes' };
for (const [piece, liste] of Object.entries(PLANTES)) {
  const k = Object.keys(NOMS).find((n) => piece.startsWith(n));
  const a = asset(`sousbois-${(k ?? piece).replace('_', '')}`, `${NOMS[k] ?? piece} du bois de sapins`, 'plantes', {
    code: ['world/sapins/SousBois.js', 'world/sapins/sousbois.gen.js'], fichiers: ['sousbois.glb'], blender: 'scripts/modeles/sousbois/blender',
  });
  for (const q of liste) poser(a, ileDe(q[0], q[1]));
}
const FLEURS = { coquelicot: 'Coquelicots', bleuet: 'Bleuets', marguerite: 'Marguerites', lupin: 'Lupins', bouton_or: "Boutons d'or" };
for (const e of ESPECES) asset(`fleur-${e}`, FLEURS[e] ?? e, 'plantes', { code: ['render/herbe/especes.js', 'render/herbe/HerbeSystem.js'], fichiers: ['fleurs.glb'], blender: 'scripts/modeles/fleurs/blender', note: 'semé dans les prés fleuris' }).nb = null;
asset('herbe', 'Herbe des prés', 'plantes', { code: ['render/herbe/HerbeSystem.js', 'models/plantes/herbe/index.js'], note: 'semée partout où le sol est herbu' }).nb = null;

poser(asset('chateau', 'Château-cité du Sommet', 'monuments', { code: ['world/env/chateau.js', 'world/cite/Cite.js', 'world/cite/plan.js', 'world/cite/murs.js'], fichiers: ['cite/cite.glb'], blender: 'scripts/modeles/chateau/blender', modele: parRef.get('part:chateau_fondations')?.id }), ileDe(CHATEAU.x, CHATEAU.z));
poser(asset('golem', 'Golem de pierre', 'personnages', { code: ['entities/golem/Golem.js', 'world/depart.js'], fichiers: ['golem.glb'], blender: 'scripts/modeles/golem/blender' }), ileDe(GOLEM.x, GOLEM.z));
poser(asset('buffle', 'Guerrier buffle à la hache', 'personnages', { code: ['entities/buffle/Buffle.js', 'gameplay/effetsBuffle.js', 'world/depart.js'], fichiers: ['buffle.glb'], blender: 'scripts/modeles/buffle' }), ileDe(BUFFLE_CAMP.x, BUFFLE_CAMP.z));
poser(asset('cheval', "Cheval d'essai", 'animaux', { code: ['entities/cheval/Cheval.js'], fichiers: ['cheval.glb'], blender: 'scripts/modeles/cheval' }), ileDe(DEPART.x, DEPART.z));
const GREEMENTS = { gonflee: 'voiles gonflées', roulee: 'voiles à demi roulées', serree: 'voiles serrées, au mouillage' };
for (const n of NAVIRES) {
  poser(asset(`navire-${n.port}`, `Navires médiévaux, ${GREEMENTS[n.port] ?? n.port}`, 'bateaux', {
    code: ['world/fleuve/FlotteFleuve.js', 'world/fleuve/NaviresMedievaux.js', 'world/fleuve/navires.js'], fichiers: ['navire/navire.glb'], blender: 'scripts/modeles/navire/blender',
  }), 'mer');
}

// --- départ, port, sentiers, ciel ------------------------------------------------------------------------------
const mobilier = 'models/ouvrages/mobilier-depart/index.js';
const place = (id, nom, famille, pts, code) => semer(asset(id, nom, famille, { code }), pts);
const enPoint = ([x, z]) => ({ x, z });
place('echoppe', 'Échoppe', 'batiments', [MOBILIER.echoppe], ['world/PlaceDepart.js', 'models/batiments/echoppe/index.js']);
place('hibou', 'Hibou cartographe et son pupitre', 'animaux', [MOBILIER.hibou], ['world/PlaceDepart.js', 'models/animaux/hibou/index.js', mobilier]);
place('miroir', 'Miroir sur pied', 'ouvrages', [MOBILIER.miroir], ['world/PlaceDepart.js', mobilier]);
place('lanternes', 'Lanternes du départ et du port', 'ouvrages', [...MOBILIER.lanternes, ...PORT.lanternes].map(enPoint), ['world/PlaceDepart.js', mobilier]);
place('bancs', 'Bancs de bois', 'ouvrages', [MOBILIER.banc, ...SENTIERS.flatMap((s) => s.belvederes)], ['world/PlaceDepart.js', 'world/chemins/Balises.js', mobilier]);
place('panneaux', 'Panneaux de bois', 'ouvrages', [MOBILIER.panneau, ...SENTIERS.filter((s) => !s.relie).map((s) => enPoint(s.pts))], ['world/PlaceDepart.js', 'world/chemins/Balises.js', mobilier]);
place('cairns', 'Cairns des sentiers', 'ouvrages', SENTIERS.flatMap((s) => placesCairns(s)), ['world/chemins/Balises.js', 'world/chemins/sentiers.js']);
place('ponton', 'Ponton du port', 'ouvrages', [PORT], ['world/PlaceDepart.js', 'models/ouvrages/ponton/index.js']);
const NOMS_PONTS = { 'grand-pont': 'Grand Pont du fleuve', 'pont-de-pierre': 'Pont de pierre de la rivière', passerelle: 'Passerelle de chêne' };
for (const p of PONTS) place(`pont-${p.id}`, NOMS_PONTS[p.id] ?? p.id, 'ouvrages', [enPoint(p.A)], ['world/ponts/PontsEnJeu.js', 'world/ponts/ponts.js', `world/ponts/${p.id === 'passerelle' ? 'bois' : 'pierre'}.js`, ...(p.royal ? ['world/ponts/ornements.js'] : [])]);
asset('bateau-joueur', 'Bateau du joueur (radeau, barque, voilier, goélette)', 'bateaux', { code: ['entities/Sailing.js', 'models/bateaux/index.js', ...['radeau', 'barque', 'voilier', 'goelette'].map((b) => `models/bateaux/${b}/index.js`)], note: 'un seul à la fois, au port' }).nb = null;
DIRIGEABLES.forEach(() => poser(asset('dirigeables', 'Dirigeables', 'bateaux', { code: ['world/ciel/Dirigeables.js', 'models/bateaux/dirigeable/index.js'], modele: parRef.get('part:dirigeable')?.id }), 'ciel'));
// archipel céleste sculpté (world/ciel/capitale) : la capitale, qui se visite, les îles du décor autour d'elle et leurs chutes,
// comptées dans les fichiers du jeu
const celeste = (n) => gunzipSync(fs.readFileSync(new URL(`../../public/modeles/capitale/${n}.bin`, import.meta.url)));
const entete = (b) => JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString());
const eaux = JSON.parse(celeste('eaux').toString());
const ilesCelestes = entete(celeste('archipel')).iles;
const parIle = { blender: 'scripts/modeles/ile-ciel/blender' };
poser(asset('capitale-celeste', 'Capitale céleste', 'monuments', { code: ['world/ciel/capitale/Capitale.js', 'world/ciel/capitale/sol.js'], ...parIle }), 'ciel');
poser(asset('archipel-celeste', 'Îles et cités célestes du décor', 'monuments', { code: ['world/ciel/capitale/Archipel.js'], ...parIle }), 'ciel', ilesCelestes.length);
const chutesCelestes = eaux.capitale.length + entete(celeste('capitale')).chutesVille.length + ilesCelestes.reduce((n, [t, , , , e]) => n + eaux[t].filter((f) => f.l * e > 0.9).length, 0);
const ciel = lireCiel(json('ciel.json'));
// celles de l'archipel (IlesCelestes), puis celles posées en mode Création (IlesPosees)
for (const d of [...ARCHIPEL.ciel, ...ciel.iles.map(descripteur)]) {
  poser(asset('iles-ciel', 'Îles du ciel', 'monuments', { code: ['world/ciel/IlesCelestes.js', 'world/ciel/IlesPosees.js', 'world/ciel/posees.js', 'world/archipel.js'] }), 'ciel');
  const { items } = placeCiel(d);
  for (let k = 0; k < items.length; k += STRIDE) {
    const a = assets.get(`espece-${KINDS[items[k]]}`);
    if (a) poser(a, 'ciel');
  }
}
poser(asset('cascades-ciel', 'Cascades des îles du ciel', 'monuments', { code: ['world/ciel/capitale/chutes.js', 'world/ciel/cascade.js', 'world/ciel/IlesPosees.js'] }), 'ciel', chutesCelestes + ciel.cascades.length + ARCHIPEL.ciel.filter((c) => c.cascade != null).length);

// --- présents sans place fixe ------------------------------------------------------------------------------------
const vivant = (id, nom, famille, note, extra) => { asset(id, nom, famille, { note, ...extra }).nb = null; };
vivant('joueur', "L'enfant (joueur)", 'personnages', 'mené par le joueur', { code: ['entities/character/persoModele.js', 'entities/character/Character.js'], fichiers: ['perso.glb', 'perso_loin.glb'], blender: 'scripts/modeles/personnage/blender' });
vivant('armes', 'Épée, hache et bouclier', 'personnages', 'portés par le joueur', { code: ['entities/character/epeeModele.js', 'entities/character/hacheModele.js'], fichiers: ['epee.glb', 'epee_loin.glb', 'hache.glb', 'bouclier.glb'], blender: 'scripts/modeles/epee/blender' });
vivant('aigle', 'Aigle géant', 'animaux', 'vient à l’appel du joueur', { code: ['entities/aigle/Aigle.js'], fichiers: ['aigle/aigle.glb'], blender: 'scripts/modeles/aigle/blender' });
vivant('habillage', 'Lierre, jardinières et cordes à fanions', 'ouvrages', 'sur les bâtiments proches du joueur', { code: ['world/decor/Habillage.js', 'models/kit/lierre.js'] });
vivant('tresors', 'Trésors de la plage et pêches du jour', 'objets', 'places tirées chaque jour', { code: ['gameplay/collectibles.js', 'models/objets/tresors/index.js'] });
vivant('petite-faune', 'Sauterelles, passereaux et moucherons', 'animaux', 'autour du joueur, dans les prés', { code: ['entities/fauna/PetiteFaune.js', 'entities/fauna/petiteFauneModeles.js'] });

// --- contrôles et sortie ---------------------------------------------------------------------------------------------
const liste = [...assets.values()].filter((a) => a.nb === null || a.nb > 0);
for (const a of liste) {
  for (const f of a.code) if (!fs.existsSync(path.join(RACINE, 'src', f))) throw new Error(`${a.id} : src/${f} n'existe pas`);
  for (const f of a.fichiers) if (!fs.existsSync(path.join(RACINE, 'public/modeles', f))) throw new Error(`${a.id} : ${f} n'existe pas`);
  if (a.blender && !fs.existsSync(path.join(RACINE, a.blender))) throw new Error(`${a.id} : ${a.blender} n'existe pas`);
}
// fichiers 3D que rien n'emploie ici, et fiches du catalogue absentes de la carte
const pris = new Set(liste.flatMap((a) => a.fichiers));
const glb = fs.readdirSync(path.join(RACINE, 'public/modeles'), { recursive: true }).filter((f) => f.endsWith('.glb'));
const codes = new Set(liste.flatMap((a) => a.code.map((c) => `src/${c}`)));
const sortie = {
  assets: liste,
  iles: ILES.map((d) => ({ id: d.id, nom: d.name })),
  glbHorsCarte: glb.filter((f) => !pris.has(f)),
  posesSansModele: orphelines,
  fichesHorsCarte: MODELS.filter((m) => m.status !== 'retire' && !codes.has(m.source) && !['personnage', 'pnj'].includes(m.category)).map((m) => ({ id: m.id, nom: m.nom, source: m.source })),
};
await vite.close();
fs.writeFileSync(1, JSON.stringify(sortie));
process.exit(0);

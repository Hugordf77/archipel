// Modèle de sauvegarde d'Archipel (version 2 ; la version 1 était « Île d'étude »).
// Horodatages : millisecondes epoch. Jours : chaînes locales « YYYY-MM-DD ».

import { defaultAvatar, sanitizeAvatar, sanitizeWardrobe, STARTER } from '../entities/character/avatar.js';
import { GEN_VERSION, ILE_BY_ID } from '../world/islands/regions.js';
import { ARCHIPEL } from '../world/archipel.js';
import { boundFog } from '../world/fog.js';
import { DEPART, surAncienneIle } from '../world/depart.js';
import { Inventory } from '../gameplay/Inventory.js';
import { ITEMS } from '../data/items.js';
import { APPAREIL } from './appareil.js';

export const SAVE_VERSION = 2;

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dayKeyOf(ts) {
  return todayKey(new Date(ts));
}

// Graine lisible du monde (« coquille-azur-4821 »)
const SEED_A = ['coquille', 'corail', 'lagon', 'embrun', 'phare', 'mouette', 'brise', 'galet', 'ressac', 'algue', 'perle', 'ancre'];
const SEED_B = ['azur', 'nacre', 'ambre', 'menthe', 'lilas', 'corail', 'sable', 'brume', 'aube', 'lune', 'opale', 'soleil'];
export function randomSeed() {
  const pick = (l) => l[Math.floor(Math.random() * l.length)];
  return `${pick(SEED_A)}-${pick(SEED_B)}-${1000 + Math.floor(Math.random() * 9000)}`;
}

export function createDefaultState() {
  const now = Date.now();
  return {
    version: SAVE_VERSION,
    createdAt: now,
    updatedAt: now,
    // monde : graine (tout l'archipel en découle), nom et lieu de départ (« ville » depuis le 08/12/2026 ; une
    // sauvegarde sans cette marque vient du temps de la petite île, voir quitterAncienneIle)
    world: { seed: randomSeed(), name: 'Mon archipel', createdAt: now, genVersion: GEN_VERSION, depart: 'ville' },
    // position absolue du joueur (l'origine flottante est gérée au rendu)
    // arme : choix de la roulette (gameplay/armes.js) ; 'epee' par défaut
    player: { name: 'Mochi', x: DEPART.x, z: DEPART.z, arme: 'epee' },
    shells: 10,
    shellsEarned: 10,
    settings: {
      quality: APPAREIL.qualite,
      // style de rendu : 'realiste' (par défaut depuis le 05/12/2026) ou 'peint' (ancien style)
      // (Pipeline.settings.style) ; styleV : version du choix par défaut, voir migrate()
      style: 'realiste',
      styleV: 2,
      curvature: 1,
      paint: 1,
      outline: 1,
      paper: 0.85,
      weather: 'auto',
      season: 'auto',
      timeMode: 'real',
      timeOverride: 12,
      volumes: { master: 0.8, ambience: 0.7, nature: 0.6, weather: 0.6, sfx: 0.8, music: 0.25 },
      pad: { rumble: true, stepRumble: true, invertY: false, sensitivity: 1 },
      motion: { profile: 'realiste', shake: true },
      // interface en jeu : 'epure' (le monde et les cœurs) ou 'complet' (ancien HUD) ; ui/UI.js setHud
      hud: 'epure',
      minicarte: true, // mini-carte en bas à droite (ui/minimap.js)
      // densité des habitants des bourgs (× villageois de bourgs.json, de 0,5 à 12) ; world/pnj/Habitants.js
      pnj: 1,
      // habillage des bourgs (lierre, fleurs, fanions, rigoles) ; world/decor/Habillage.js
      habillage: true,
    },
    // vie du joueur en demi-cœurs (gameplay/Vie.js)
    vie: { coeurs: 5, pv: 10 },
    inventory: {}, // décorations achetées, pas encore posées
    bag: [], // barre rapide + sac de ressources
    decor: [],
    collect: { day: '', taken: [], totals: {} },
    // éléments marins uniques déjà récupérés ; le reste est recalculé par graine
    marine: { taken: [] },
    intro: false,
    // apparence du joueur et garde-robe possédée
    avatar: defaultAvatar(),
    wardrobe: [...STARTER],
    avatarIntro: false,
    // exploration : îles découvertes, distance parcourue, brouillard levé de la carte
    explorer: { islands: {}, distance: 0, fog: {}, pins: [], pois: {}, animals: {} },
    // différences par rapport au monde généré : récoltes (identifiants stables), terrassements, coffres ouverts
    harvest: {},
    terra: {},
    opened: {},
    // bateau : modèle actuel, flotte possédée, mouillage (absolu)
    boat: { type: 'radeau', owned: ['radeau'], x: null, z: null, heading: 0 },
    sailTips: false,
  };
}

// Ce qui relevait de l'ancienne « Île d'étude » : conservé intact, plus utilisé
const LEGACY_KEYS = ['subjects', 'sessions', 'plants', 'cards', 'reviewLog', 'tasks', 'timer', 'cycle', 'knowledge'];
const LEGACY_SETTINGS = ['focusMin', 'breakMin', 'longBreakMin', 'longBreakEvery', 'autoBreak', 'notifications', 'lastSubjectId'];

// Sauvegarde d'avant le 08/12/2026 : la petite île de départ, en (0, 0), a été supprimée. Le joueur et le
// bateau qui s'y trouvaient vont devant la ville et au port ; ce qui y était posé est rendu : décorations dans
// l'inventaire, ateliers et pousses (une par arbre planté) dans le sac ; sac plein, ils sont reposés dans le pré
// du départ. Modifie s ; renvoie ce qui a été déplacé (null si rien).
function quitterAncienneIle(s) {
  const bilan = { joueur: false, decor: 0, pousses: 0 };
  if (surAncienneIle(s.player.x, s.player.z)) {
    Object.assign(s.player, { x: DEPART.x, z: DEPART.z });
    delete s.player.y;
    bilan.joueur = true;
  }
  if (s.boat.x !== null && surAncienneIle(s.boat.x, s.boat.z)) Object.assign(s.boat, { x: null, z: null, heading: 0 });
  const sac = new Inventory(s.bag);
  let n = 0;
  // pré dégagé au sud du départ, une place tous les 3 m
  const place = () => ({ x: DEPART.x - 12 + (n % 9) * 3, z: DEPART.z + 12 + Math.floor(n++ / 9) * 3 });
  s.inventory = { ...s.inventory };
  s.decor = s.decor.flatMap((d) => {
    if (!d || !surAncienneIle(d.x, d.z)) return [d];
    bilan.decor++;
    if (ITEMS[d.type]?.station) return sac.add(d.type, 1) ? [{ ...d, ...place() }] : [];
    s.inventory[d.type] = (s.inventory[d.type] || 0) + 1;
    return [];
  });
  if (Array.isArray(s.planted)) {
    s.planted = s.planted.flatMap((p) => {
      if (!p || !surAncienneIle(p.x, p.z)) return [p];
      bilan.pousses++;
      return sac.add('pousse', 1) ? [{ ...p, ...place() }] : [];
    });
  }
  if (bilan.decor || bilan.pousses) s.bag = sac.serialize();
  return bilan.joueur || bilan.decor || bilan.pousses ? bilan : null;
}

// Complète une sauvegarde ancienne ou partielle avec les valeurs par défaut
export function migrate(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;
  const s = { ...base, ...raw };
  // données d'étude rangées dans legacy, sans rien effacer
  if (raw.legacy && typeof raw.legacy === 'object') s.legacy = raw.legacy;
  else {
    const legacy = {};
    for (const k of LEGACY_KEYS) if (k in raw) legacy[k] = raw[k];
    const ls = {};
    for (const k of LEGACY_SETTINGS) if (raw.settings && k in raw.settings) ls[k] = raw.settings[k];
    if (Object.keys(ls).length) legacy.settings = ls;
    if (Object.keys(legacy).length) s.legacy = { ...legacy, archivedAt: Date.now() };
  }
  for (const k of LEGACY_KEYS) delete s[k];
  s.settings = { ...base.settings, ...(raw.settings || {}) };
  for (const k of LEGACY_SETTINGS) delete s.settings[k];
  s.settings.volumes = { ...base.settings.volumes, ...((raw.settings || {}).volumes || {}) };
  s.settings.pad = { ...base.settings.pad, ...((raw.settings || {}).pad || {}) };
  s.settings.motion = { ...base.settings.motion, ...((raw.settings || {}).motion || {}) };
  // 05/12/2026 : le réaliste devient le style par défaut ; une sauvegarde d'avant y passe une seule fois,
  // ensuite le choix du joueur (Options › Style) est gardé
  if (!(raw.settings && raw.settings.styleV >= 2)) s.settings.style = 'realiste';
  s.settings.styleV = 2;
  s.world = raw.world && typeof raw.world.seed === 'string' ? { ...base.world, ...raw.world } : base.world;
  // un monde existant garde sa version de générateur (1 si absente) : le jeu rattache ensuite le journal
  if (raw.world && typeof raw.world.seed === 'string') s.world.genVersion = raw.world.genVersion || 1;
  s.player = { ...base.player, ...(raw.player || {}) };
  s.collect = { ...base.collect, ...(raw.collect || {}) };
  const marine = raw.marine && typeof raw.marine === 'object' ? raw.marine : {};
  // éléments marins ramassés : seuls comptent ceux de l'archipel (positions fixes)
  s.marine = { taken: Array.isArray(marine.taken) ? marine.taken.filter((id) => MARINE_IDS.has(id)) : [] };
  const bo = raw.boat && typeof raw.boat === 'object' ? raw.boat : {};
  const BOAT_TYPES = ['radeau', 'barque', 'voilier', 'goelette'];
  const owned = Array.isArray(bo.owned) ? bo.owned.filter((t) => BOAT_TYPES.includes(t)) : [];
  if (!owned.includes('radeau')) owned.unshift('radeau');
  s.boat = {
    type: owned.includes(bo.type) ? bo.type : 'radeau',
    owned,
    x: Number.isFinite(bo.x) ? bo.x : null,
    z: Number.isFinite(bo.z) ? bo.z : null,
    heading: Number.isFinite(bo.heading) ? bo.heading : 0,
  };
  const ex = raw.explorer && typeof raw.explorer === 'object' ? raw.explorer : {};
  s.explorer = {
    islands: ex.islands && typeof ex.islands === 'object' ? ex.islands : {},
    distance: Number.isFinite(ex.distance) ? ex.distance : 0,
    fog: ex.fog && typeof ex.fog === 'object' ? ex.fog : {},
    pins: Array.isArray(ex.pins) ? ex.pins : [],
    pois: ex.pois && typeof ex.pois === 'object' ? ex.pois : {},
    animals: ex.animals && typeof ex.animals === 'object' ? ex.animals : {},
  };
  // générateur d'îles plus ancien : l'open world (génération 4) redessine tout l'archipel, le monde
  // repart de zéro (brouillard, îles notées, lieux, récoltes, terrassements, épingles) ; l'inventaire,
  // les bateaux et le reste du journal sont gardés ; le joueur revient au départ et le bateau au port
  const oldGen = (raw.world?.genVersion || 1) < GEN_VERSION;
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  s.harvest = oldGen ? {} : obj(raw.harvest);
  s.terra = oldGen ? {} : obj(raw.terra);
  if (oldGen) {
    Object.assign(s.explorer, { fog: {}, pins: [], pois: {}, animals: {}, islands: {} });
    Object.assign(s.boat, { x: null, z: null, heading: 0 });
    Object.assign(s.player, { x: DEPART.x, z: DEPART.z });
    delete s.player.y;
  } else s.explorer.fog = boundFog(s.explorer.fog);
  s.opened = obj(raw.opened);
  if (!Array.isArray(s.decor)) s.decor = [];
  if (typeof s.inventory !== 'object' || !s.inventory) s.inventory = {};
  s.bag = Array.isArray(raw.bag) ? raw.bag : [];
  // une seule fois (marque world.depart) : ensuite, passer en (0, 0) à la nage ou en bateau ne déplace rien
  delete s.demenagement;
  if (raw.world?.depart !== 'ville') {
    const bilan = quitterAncienneIle(s);
    // dit au joueur à l'ouverture de la partie (Game.demarrerPartie), puis effacé
    if (bilan) s.demenagement = bilan;
  }
  s.world.depart = 'ville';
  // anciennes sauvegardes (ourson) : look par défaut, garde-robe de départ
  s.avatar = sanitizeAvatar(raw.avatar);
  s.wardrobe = sanitizeWardrobe(raw.wardrobe, s.avatar);
  s.avatarIntro = raw.avatarIntro === true;
  s.version = SAVE_VERSION;
  return s;
}

const MARINE_IDS = new Set(ARCHIPEL.marine.map((m) => m.id));

// Ancienne génération d'îles : les îles notées n'existent plus (open world, génération 4) ; on garde
// seulement celles de l'archipel courant, puis la sauvegarde passe à la génération courante.
// Renvoie true si quelque chose a changé.
export function relinkDiscoveries(state) {
  const ex = state.explorer;
  if ((state.world.genVersion || 1) >= GEN_VERSION) return false;
  ex.islands = Object.fromEntries(Object.entries(ex.islands).filter(([id]) => ILE_BY_ID.has(id)));
  state.world.genVersion = GEN_VERSION;
  return true;
}

// Vérification minimale d'un fichier importé
export function validateImport(obj) {
  if (!obj || typeof obj !== 'object') return 'Fichier illisible.';
  if (!['archipel', 'ile-etude'].includes(obj.app) || !obj.data || typeof obj.data !== 'object') return "Ce fichier ne vient pas d'Archipel.";
  return null;
}

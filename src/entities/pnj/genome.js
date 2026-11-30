// Génome d'un PNJ : tout ce qui décrit un habitant (âge, corps, visage, cheveux, tenue en couches, métier,
// démarche), en données JSON simples et bornées. Module pur (ni THREE ni DOM) : le jeu, le catalogue, les
// tests et plus tard le Worker de la foule tirent les mêmes PNJ.
//   genererGenome(graine, contraintes)  → génome tiré au hasard, déterministe (même graine, même PNJ)
//   composerGenome(graine, fixe)       → génome tiré puis complété par des choix imposés (PNJ nommés)
//   validerGenome(g)                   → liste des erreurs (vide : génome valide)
//   SCHEMA_GENOME                      → schéma JSON (draft-07) du génome, tiré des mêmes listes
// Les tirages se font toujours dans le même ordre, quelles que soient les contraintes : fixer un champ ne
// décale pas les autres tirages.
import { mulberry32, hashString } from '../../core/random.js';
import {
  CARNATIONS, CHEVEUX, IRIS, TISSUS_ILE, COULEURS_TISSU, ILES, AGES, CORPULENCES, FORMES_YEUX, SOURCILS,
  BOUCHES, BARBES, PIECES, COUCHES, METIERS, VESTIAIRES, BORNES,
} from './catalogue.js';

export const VERSION_GENOME = 1;
// couches de la tenue, dans l'ordre du dessin
export const EMPLACEMENTS = ['haut', 'bas', 'robe', 'chaussures', 'couvreChef', 'main', 'visage'];
// couches qui peuvent porter la signature (l'élément qu'on reconnaît de loin)
export const SIGNATURES = ['couvreChef', 'main', 'visage', 'haut', 'robe', 'bas'];

// --- hasard ----------------------------------------------------------------------------------------
function tireur(graine) {
  const r = mulberry32(graine);
  return {
    r,
    entre: (a, b) => a + (b - a) * r(),
    // tirage pondéré dans { clé: poids } (ordre des clés fixe)
    poids(table) {
      const cles = Object.keys(table);
      let total = 0;
      for (const k of cles) total += table[k];
      let x = r() * total;
      for (const k of cles) {
        x -= table[k];
        if (x < 0) return k;
      }
      return cles[cles.length - 1];
    },
    un: (liste) => liste[Math.floor(r() * liste.length) % liste.length],
    oui: (p) => r() < p,
  };
}
const arrondi = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;
const uniforme = (obj) => Object.fromEntries(Object.keys(obj).map((k) => [k, 1]));

// options d'une pièce : la valeur par défaut (première) le plus souvent, sinon une autre
function tirerOptions(t, def) {
  const out = {};
  for (const [k, vals] of Object.entries(def.options || {})) out[k] = t.oui(0.6) ? vals[0] : t.un(vals);
  return out;
}

// pièce d'une couche : clé tirée dans le vestiaire, couleur de l'île, seconde couleur différente
function tirerPiece(t, famille, table, palette) {
  const cle = t.poids(table);
  const def = PIECES[famille][cle];
  const couleurs = Object.values(palette);
  const couleur = t.un(couleurs);
  let couleur2 = t.un(couleurs);
  if (couleur2 === couleur) couleur2 = couleurs[(couleurs.indexOf(couleur) + 3) % couleurs.length];
  return { cle, couleur, couleur2, options: tirerOptions(t, def) };
}

// --- génération -----------------------------------------------------------------------------------
// contraintes : { ile, age, corpulence, metier, nom } (toutes facultatives)
export function genererGenome(graine, contraintes = {}) {
  const g0 = graine >>> 0;
  const t = tireur(g0 ^ 0x9e3779b9);
  // le tirage a toujours lieu (ordre fixe) ; la contrainte, si elle est donnée, le remplace
  const tir = (cle, fn) => {
    const v = fn();
    return contraintes[cle] !== undefined ? contraintes[cle] : v;
  };
  const ile = tir('ile', () => t.un(Object.keys(ILES)));
  const age = tir('age', () => t.poids({ enfant: 2, ado: 1.5, adulte: 4.5, aine: 2 }));
  const jeune = age === 'enfant' || age === 'ado';
  const corpulence = tir('corpulence', () => t.poids(age === 'enfant' ? { fine: 3, moyenne: 4, ronde: 2, trapue: 1 } : { fine: 3, moyenne: 4, ronde: 3, trapue: 2 }));
  const taille = arrondi(t.entre(...BORNES.taille));
  const carnation = Math.floor(t.r() * CARNATIONS.length);

  // visage
  const yeux = {
    forme: t.un(Object.keys(FORMES_YEUX)),
    iris: t.un(Object.keys(IRIS)),
    taille: arrondi(age === 'enfant' ? t.entre(1, 1.15) : t.entre(0.9, 1.08)),
    ecart: arrondi(t.entre(-0.6, 0.6)),
  };
  const sourcils = t.poids(age === 'aine' ? { fins: 1, droits: 2, arques: 1, epais: 2, broussailleux: 4 } : age === 'enfant' ? { fins: 3, droits: 1, arques: 3, epais: 1, broussailleux: 0 } : uniforme(SOURCILS));
  const bouche = t.un(Object.keys(BOUCHES));
  const rideTirage = t.r();
  const peau = {
    rides: age === 'aine' ? (rideTirage < 0.7 ? 2 : 1) : age === 'adulte' ? (rideTirage < 0.25 ? 1 : 0) : 0,
    taches: t.oui(0.25) ? (t.oui(0.5) ? 2 : 1) : 0,
    joues: arrondi(age === 'enfant' ? t.entre(0.6, 1) : t.entre(0.2, 0.7)),
  };
  const barbeP = age === 'adulte' ? 0.3 : age === 'aine' ? 0.45 : 0;
  const barbeOui = t.oui(barbeP);
  const barbeType = t.poids({ courte: 3, pleine: 2, longue: age === 'aine' ? 2 : 0.5, moustache: 2 });
  const barbe = barbeOui ? barbeType : 'aucune';

  // cheveux
  const cheveuxCouleur = t.poids(age === 'aine'
    ? { 'brun nuit': 0.3, brun: 0.3, châtain: 0.3, roux: 0.2, cuivre: 0.2, 'blond miel': 0.2, 'blond paille': 0.3, 'poivre et sel': 3, gris: 3, blanc: 3 }
    : { 'brun nuit': 2, brun: 3, châtain: 3, roux: 1.5, cuivre: 1, 'blond miel': 2, 'blond paille': 1.5, 'poivre et sel': age === 'adulte' ? 0.5 : 0, gris: 0, blanc: 0 });
  const coupe = t.poids(age === 'aine' ? { court: 3, carre: 1, queue: 1, chignon: 3, boucles: 1, longs: 0.5 } : { court: 3, carre: 2, queue: 2, chignon: 1, boucles: 2, longs: 2 });

  // métier
  const vest = VESTIAIRES[ile];
  const metier = tir('metier', () => (age === 'enfant' ? t.poids({ ecolier: 4, apprenti: 1, villageois: 1 }) : t.poids(vest.metiers)));

  // tenue en couches : robe, ou haut + bas (toutes les pièces sont tirées, l'ordre ne change pas)
  const palette = TISSUS_ILE[ile];
  const enRobe = t.oui(age === 'enfant' ? 0.25 : 0.3);
  const robe = tirerPiece(t, 'robe', vest.robe, palette);
  const haut = tirerPiece(t, 'haut', vest.haut, palette);
  const bas = tirerPiece(t, 'bas', vest.bas, palette);
  const chaussures = tirerPiece(t, 'chaussures', vest.chaussures, palette);
  const couvreChef = tirerPiece(t, 'couvreChef', vest.couvreChef, palette);
  const main = tirerPiece(t, 'accessoire', vest.main, palette);
  const visage = { cle: 'visage', couleur: t.un(Object.values(palette)), couleur2: '#f2c14e', options: { forme: t.poids({ lunettes: 6, aviateur: 1, pipe: jeune ? 0 : 1 }) } };
  // signature : un couvre-chef ou un accessoire en main, toujours ; l'autre parfois
  const sigCouche = t.oui(0.5) ? 'couvreChef' : 'main';
  const avecCouvreChef = t.oui(0.3) || sigCouche === 'couvreChef';
  const avecMain = t.oui(0.3) || sigCouche === 'main';
  const avecVisage = t.oui(age === 'aine' ? 0.25 : 0.06);
  const tenue = {
    haut: enRobe ? null : haut,
    bas: enRobe ? null : bas,
    robe: enRobe ? robe : null,
    chaussures,
    couvreChef: avecCouvreChef ? couvreChef : null,
    main: avecMain ? main : null,
    // au plus deux accessoires parmi couvre-chef, main et visage : une signature lisible (et le budget)
    visage: avecVisage && !(avecCouvreChef && avecMain) ? visage : null,
  };
  // couleur signature : celle de l'élément signature, distincte de la couleur du vêtement principal
  const principal = (tenue.robe || tenue.haut).couleur;
  const sig = tenue[sigCouche];
  if (sig.couleur === principal) {
    const c = Object.values(palette);
    sig.couleur = c[(c.indexOf(principal) + 2) % c.length];
  }

  const demarche = {
    allure: arrondi(age === 'enfant' ? t.entre(1.05, 1.2) : age === 'aine' ? t.entre(0.75, 0.9) : t.entre(0.9, 1.08)),
    bras: arrondi(age === 'aine' ? t.entre(0.6, 0.8) : t.entre(0.8, 1.2)),
    voute: arrondi(age === 'aine' ? t.entre(0.55, 1) : jeune ? (t.r(), 0) : t.entre(0, 0.15)),
  };

  return {
    v: VERSION_GENOME,
    graine: g0,
    nom: contraintes.nom ?? null,
    ile, age, taille, corpulence, carnation,
    yeux, sourcils, bouche, peau,
    pilosite: { barbe },
    cheveux: { coupe, couleur: cheveuxCouleur },
    tenue,
    signature: { couche: sigCouche, couleur: sig.couleur },
    metier,
    demarche,
  };
}

// options d'une pièce imposée : celles données, les autres à leur valeur par défaut
function optionsCompletes(emplacement, p) {
  const def = PIECES[COUCHES[emplacement]][p.cle];
  return Object.fromEntries(Object.entries(def?.options || {}).map(([k, v]) => [k, p.options?.[k] ?? v[0]]));
}

// Génome d'un PNJ nommé : tiré sur la graine (par défaut celle du nom), puis complété par les choix
// imposés. Fusion profonde, sauf pour les couches de la tenue : une pièce imposée remplace la pièce
// tirée (couleur2 et options par défaut si elles manquent), null retire la couche. Une robe imposée retire
// haut et bas ; un haut ou un bas imposé retire la robe (et tire l'autre moitié s'il manque). La couleur
// signature suit sa couche, sauf si elle est imposée. Lève une erreur si le génome est invalide.
export function composerGenome(graine, fixe = {}) {
  const g = genererGenome(graine ?? hashString(fixe.nom || ''), { ile: fixe.ile, age: fixe.age, corpulence: fixe.corpulence, metier: fixe.metier, nom: fixe.nom });
  const fusion = (a, b) => {
    if (b === undefined) return a;
    if (b === null || typeof b !== 'object' || Array.isArray(b) || a === null || typeof a !== 'object') return b;
    const out = { ...a };
    for (const k of Object.keys(b)) out[k] = fusion(a[k], b[k]);
    return out;
  };
  const { tenue: tFixe = {}, ...reste } = fixe;
  const out = fusion(g, reste);
  out.tenue = { ...g.tenue };
  // couches tirées pour compléter (haut et bas d'un PNJ tiré en robe, et inversement)
  const secours = genererGenome(out.graine ^ 0x5bd1e995, { ile: out.ile, age: out.age });
  for (const e of EMPLACEMENTS) {
    if (!(e in tFixe)) continue;
    const p = tFixe[e];
    out.tenue[e] = p === null ? null : { couleur2: p.couleur, ...p, options: optionsCompletes(e, p) };
  }
  if (tFixe.robe) Object.assign(out.tenue, { haut: null, bas: null });
  else if (tFixe.haut || tFixe.bas) {
    out.tenue.robe = null;
    const comp = secours.tenue.haut ? secours.tenue : { haut: { cle: 'chemise', couleur: '#f6ead2', couleur2: '#e6d4bd', options: { manches: 'longues', torchon: false } }, bas: { cle: 'pantalon', couleur: '#c9a27a', couleur2: '#f6ead2', options: {} } };
    if (!out.tenue.haut) out.tenue.haut = comp.haut;
    if (!out.tenue.bas) out.tenue.bas = comp.bas;
  }
  if (!tFixe.chaussures && !out.tenue.chaussures) out.tenue.chaussures = secours.tenue.chaussures;
  // signature : sa couche doit être portée
  if (!out.tenue[out.signature.couche]) out.signature.couche = out.tenue.main ? 'main' : out.tenue.couvreChef ? 'couvreChef' : out.tenue.robe ? 'robe' : 'haut';
  if (!fixe.signature?.couleur) out.signature.couleur = out.tenue[out.signature.couche].couleur;
  const erreurs = validerGenome(out);
  if (erreurs.length) throw new Error(`génome de ${fixe.nom || graine} invalide : ${erreurs.join(' ; ')}`);
  return out;
}

// --- validation -----------------------------------------------------------------------------------
const estNombre = (v) => typeof v === 'number' && Number.isFinite(v);
export function validerGenome(g) {
  const e = [];
  const dans = (v, obj, nom) => { if (!(typeof v === 'string' && Object.hasOwn(obj, v))) e.push(`${nom} inconnu : ${JSON.stringify(v)}`); };
  const borne = (v, [a, b], nom, entier = false) => {
    if (!estNombre(v) || v < a || v > b || (entier && !Number.isInteger(v))) e.push(`${nom} hors bornes [${a}, ${b}] : ${JSON.stringify(v)}`);
  };
  if (!g || typeof g !== 'object') return ['génome absent'];
  if (g.v !== VERSION_GENOME) e.push(`version ${g.v} (attendue ${VERSION_GENOME})`);
  if (!Number.isInteger(g.graine) || g.graine < 0 || g.graine > 0xffffffff) e.push(`graine invalide : ${g.graine}`);
  if (g.nom !== null && typeof g.nom !== 'string') e.push('nom : chaîne ou null');
  dans(g.ile, ILES, 'île');
  dans(g.age, AGES, 'âge');
  borne(g.taille, BORNES.taille, 'taille');
  dans(g.corpulence, CORPULENCES, 'corpulence');
  borne(g.carnation, [0, CARNATIONS.length - 1], 'carnation', true);
  if (!g.yeux) e.push('yeux absents');
  else {
    dans(g.yeux.forme, FORMES_YEUX, 'forme des yeux');
    dans(g.yeux.iris, IRIS, 'iris');
    borne(g.yeux.taille, BORNES.yeuxTaille, 'taille des yeux');
    borne(g.yeux.ecart, BORNES.yeuxEcart, 'écart des yeux');
  }
  dans(g.sourcils, SOURCILS, 'sourcils');
  dans(g.bouche, BOUCHES, 'bouche');
  if (!g.peau) e.push('peau absente');
  else {
    borne(g.peau.rides, BORNES.rides, 'rides', true);
    borne(g.peau.taches, BORNES.taches, 'taches de rousseur', true);
    borne(g.peau.joues, BORNES.joues, 'joues');
  }
  dans(g.pilosite?.barbe, BARBES, 'barbe');
  if ((g.age === 'enfant' || g.age === 'ado') && g.pilosite?.barbe !== 'aucune') e.push(`barbe sur un ${g.age}`);
  dans(g.cheveux?.coupe, PIECES.coupe, 'coupe');
  dans(g.cheveux?.couleur, CHEVEUX, 'couleur des cheveux');
  dans(g.metier, METIERS, 'métier');
  // tenue
  const T = g.tenue;
  if (!T || typeof T !== 'object') e.push('tenue absente');
  else {
    for (const k of Object.keys(T)) if (!EMPLACEMENTS.includes(k)) e.push(`couche inconnue : ${k}`);
    for (const em of EMPLACEMENTS) {
      const p = T[em];
      if (p === null || p === undefined) continue;
      const def = PIECES[COUCHES[em]][p.cle];
      if (!def) { e.push(`${em} : pièce inconnue ${JSON.stringify(p.cle)}`); continue; }
      if (COUCHES[em] === 'accessoire' && def.emplacement !== em) e.push(`${em} : ${p.cle} se porte en « ${def.emplacement} »`);
      for (const c of ['couleur', 'couleur2']) if (!COULEURS_TISSU.has(p[c])) e.push(`${em} : ${c} hors de la palette ${JSON.stringify(p[c])}`);
      for (const [k, v] of Object.entries(p.options || {})) {
        if (!def.options?.[k]) e.push(`${em} : option inconnue ${k}`);
        else if (!def.options[k].includes(v)) e.push(`${em} : ${k} = ${JSON.stringify(v)} non permis`);
      }
    }
    if (!T.chaussures) e.push('chaussures absentes');
    if (T.robe && (T.haut || T.bas)) e.push('robe portée avec un haut ou un bas');
    if (!T.robe && !(T.haut && T.bas)) e.push('ni robe, ni haut et bas');
  }
  // signature : un élément porté (couche) et une couleur portée (celle d'une pièce de la tenue)
  if (!g.signature || !SIGNATURES.includes(g.signature.couche)) e.push('signature : couche invalide');
  else if (T && !T[g.signature.couche]) e.push(`signature : couche ${g.signature.couche} non portée`);
  else if (T && !EMPLACEMENTS.some((em) => T[em] && (T[em].couleur === g.signature.couleur || T[em].couleur2 === g.signature.couleur))) e.push('signature : couleur que la tenue ne porte pas');
  if (!g.demarche) e.push('démarche absente');
  else {
    borne(g.demarche.allure, BORNES.allure, 'allure');
    borne(g.demarche.bras, BORNES.bras, 'balancement des bras');
    borne(g.demarche.voute, BORNES.voute, 'voûte');
  }
  return e;
}

// --- schéma JSON ----------------------------------------------------------------------------------
const enumDe = (obj) => ({ type: 'string', enum: Object.keys(obj) });
const nombre = ([minimum, maximum], entier = false) => ({ type: entier ? 'integer' : 'number', minimum, maximum });
const couleur = { type: 'string', enum: [...COULEURS_TISSU] };
const piece = (famille, emplacement) => ({
  type: ['object', 'null'],
  required: ['cle', 'couleur', 'couleur2', 'options'],
  properties: {
    cle: { type: 'string', enum: Object.keys(PIECES[famille]).filter((k) => !emplacement || PIECES[famille][k].emplacement === emplacement) },
    couleur,
    couleur2: couleur,
    options: { type: 'object' },
  },
});
export const SCHEMA_GENOME = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'Génome de PNJ (Archipel)',
  type: 'object',
  required: ['v', 'graine', 'nom', 'ile', 'age', 'taille', 'corpulence', 'carnation', 'yeux', 'sourcils', 'bouche', 'peau', 'pilosite', 'cheveux', 'tenue', 'signature', 'metier', 'demarche'],
  properties: {
    v: { type: 'integer', enum: [VERSION_GENOME] },
    graine: { type: 'integer', minimum: 0, maximum: 0xffffffff },
    nom: { type: ['string', 'null'] },
    ile: enumDe(ILES),
    age: enumDe(AGES),
    taille: nombre(BORNES.taille),
    corpulence: enumDe(CORPULENCES),
    carnation: nombre([0, CARNATIONS.length - 1], true),
    yeux: { type: 'object', required: ['forme', 'iris', 'taille', 'ecart'], properties: { forme: enumDe(FORMES_YEUX), iris: enumDe(IRIS), taille: nombre(BORNES.yeuxTaille), ecart: nombre(BORNES.yeuxEcart) } },
    sourcils: enumDe(SOURCILS),
    bouche: enumDe(BOUCHES),
    peau: { type: 'object', required: ['rides', 'taches', 'joues'], properties: { rides: nombre(BORNES.rides, true), taches: nombre(BORNES.taches, true), joues: nombre(BORNES.joues) } },
    pilosite: { type: 'object', required: ['barbe'], properties: { barbe: enumDe(BARBES) } },
    cheveux: { type: 'object', required: ['coupe', 'couleur'], properties: { coupe: enumDe(PIECES.coupe), couleur: enumDe(CHEVEUX) } },
    tenue: {
      type: 'object',
      required: ['chaussures'],
      properties: {
        haut: piece('haut'), bas: piece('bas'), robe: piece('robe'), chaussures: piece('chaussures'),
        couvreChef: piece('couvreChef'), main: piece('accessoire', 'main'), visage: piece('accessoire', 'visage'),
      },
    },
    signature: { type: 'object', required: ['couche', 'couleur'], properties: { couche: { type: 'string', enum: SIGNATURES }, couleur } },
    metier: enumDe(METIERS),
    demarche: { type: 'object', required: ['allure', 'bras', 'voute'], properties: { allure: nombre(BORNES.allure), bras: nombre(BORNES.bras), voute: nombre(BORNES.voute) } },
  },
};

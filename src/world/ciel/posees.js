// Îles du ciel posées en mode Création (outil « 5 · Ciel », gameplay/creation/OutilCiel.js) : données du
// monde hors sauvegarde (src/world/ciel.json, écrit par le serveur de dev : route /__ciel de vite.config.js),
// défauts, bornes, palettes, végétations, et passage d'une île des données au descripteur de relief.js.
// Module pur.
//
// Île : { id, nom, x, z, alt, r, forme, orient, ratio, lobes, dessous, prof, relief, ampl, vegetation,
//         densite, graine, herbe, haut, bas }  (x, z : centre, m ; alt : hauteur du dessus, m ; r : rayon)
// Cascade : { id, ile, angle, largeur, debit, chute, bas }  (angle : bord d'où l'eau tombe, rad ; chute :
//         hauteur de la chute, m, 0 : jusqu'en bas ; bas : 'ecume' | 'brume' | 'aucun')
import { hashString } from '../../core/random.js';

export const FORMES = [['ronde', 'Ronde'], ['ovale', 'Ovale'], ['trefle', 'Trèfle'], ['larme', 'Larme'], ['etoile', 'Étoile douce']];
export const DESSOUS = [['pointe', 'Pointe'], ['socle', 'Socle épais'], ['grappe', 'Grappe de stalactites']];
export const RELIEFS = [['vallons', 'Vallons'], ['plat', 'Plat'], ['dome', 'Dôme'], ['cuvette', 'Cuvette'], ['terrasses', 'Terrasses']];
export const BAS = [['ecume', 'Écume (sur la mer ou le sol)'], ['brume', 'Nuage de brume'], ['aucun', 'Rien']];
// végétations : arbres [espèce, densité pour 100 m²] ; decor : arbustes, buissons, rochers moussus
export const VEGETATIONS = {
  jardin: { nom: 'Verger fleuri', arbres: [['arbre_cerisier', 1.2], ['arbre_pompon', 1.0], ['pin', 0.4]] },
  pinede: { nom: 'Pinède', arbres: [['pin', 2.0], ['sapin_neige', 0.5]] },
  erables: { nom: 'Érables', arbres: [['erable', 1.0], ['arbre_cerisier', 0.6]] },
  saules: { nom: 'Saules', arbres: [['saule', 0.8], ['arbre_pompon', 0.6]] },
  prairie: { nom: 'Prairie', arbres: [] },
  nue: { nom: 'Roche nue', arbres: [], decor: false },
};
// palettes de roche et d'herbe (DA : pastel, rien sous #3d3049)
export const PALETTES = [
  { nom: 'Ocre et lavande', herbe: '#9cd6a3', haut: '#d9b69c', bas: '#a596b6' },
  { nom: 'Grès rose', herbe: '#a8d89a', haut: '#e3b1a4', bas: '#b98fa8' },
  { nom: 'Granit bleuté', herbe: '#8fcfa8', haut: '#c4c8d4', bas: '#8e98b4' },
  { nom: 'Calcaire doré', herbe: '#b5dc93', haut: '#ecd3a0', bas: '#c2a487' },
  { nom: 'Basalte', herbe: '#86c49a', haut: '#9e93a8', bas: '#6b6382' },
  { nom: 'Givre', herbe: '#d8eee6', haut: '#dfe4ee', bas: '#a9b4cf' },
];

const P0 = PALETTES[0];
export const ILE_DEFAUT = {
  nom: 'Île du ciel', alt: 140, r: 36, forme: 'ronde', orient: 0, ratio: 1.8, lobes: 3, dessous: 'pointe', prof: 1,
  relief: 'vallons', ampl: 1, vegetation: 'jardin', densite: 1, graine: 1, herbe: P0.herbe, haut: P0.haut, bas: P0.bas,
};
export const CASCADE_DEFAUT = { angle: 0, largeur: 4, debit: 1, chute: 0, bas: 'ecume' };
// bornes des réglages : [min, max, pas]
export const BORNES = {
  alt: [20, 900, 1], r: [8, 160, 1], prof: [0.3, 2.5, 0.05], ampl: [0, 2.5, 0.05], densite: [0, 2.5, 0.05],
  ratio: [1, 3, 0.05], lobes: [3, 6, 1], orient: [-Math.PI, Math.PI, 0.01],
  largeur: [1, 14, 0.5], debit: [0.3, 2.5, 0.05], chute: [0, 600, 1],
};

const cl = (v, [a, b], def) => (v !== null && v !== '' && Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : def);
const r2 = (v) => Math.round(v * 100) / 100;
const dans = (liste, v, def) => (liste.some(([k]) => k === v) ? v : def);
const COULEUR = /^#[0-9a-f]{6}$/i;
// angle ramené dans [-π, π]
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function normaliserIle(d) {
  const D = ILE_DEFAUT;
  const B = BORNES;
  return {
    id: String(d.id),
    nom: typeof d.nom === 'string' && d.nom.trim() ? d.nom.trim().slice(0, 60) : D.nom,
    x: r2(Number.isFinite(+d.x) ? +d.x : 0),
    z: r2(Number.isFinite(+d.z) ? +d.z : 0),
    alt: r2(cl(d.alt, B.alt, D.alt)),
    r: r2(cl(d.r, B.r, D.r)),
    forme: dans(FORMES, d.forme, D.forme),
    orient: r2(angle(Number.isFinite(+d.orient) ? +d.orient : 0)),
    ratio: r2(cl(d.ratio, B.ratio, D.ratio)),
    lobes: Math.round(cl(d.lobes, B.lobes, D.lobes)),
    dessous: dans(DESSOUS, d.dessous, D.dessous),
    prof: r2(cl(d.prof, B.prof, D.prof)),
    relief: dans(RELIEFS, d.relief, D.relief),
    ampl: r2(cl(d.ampl, B.ampl, D.ampl)),
    vegetation: VEGETATIONS[d.vegetation] ? d.vegetation : D.vegetation,
    densite: r2(cl(d.densite, B.densite, D.densite)),
    graine: Math.max(1, Math.round(Number.isFinite(+d.graine) ? +d.graine : 1)),
    herbe: COULEUR.test(d.herbe) ? d.herbe.toLowerCase() : D.herbe,
    haut: COULEUR.test(d.haut) ? d.haut.toLowerCase() : D.haut,
    bas: COULEUR.test(d.bas) ? d.bas.toLowerCase() : D.bas,
  };
}

export function normaliserCascade(d) {
  const D = CASCADE_DEFAUT;
  const B = BORNES;
  return {
    id: String(d.id),
    ile: String(d.ile),
    angle: r2(angle(Number.isFinite(+d.angle) ? +d.angle : 0)),
    largeur: r2(cl(d.largeur, B.largeur, D.largeur)),
    debit: r2(cl(d.debit, B.debit, D.debit)),
    chute: Math.round(cl(d.chute, B.chute, D.chute)),
    bas: dans(BAS, d.bas, D.bas),
  };
}

// fichier → { iles, cascades } (identifiants uniques, cascades sans île retirées)
export function lireCiel(data) {
  const iles = [];
  const vus = new Set();
  for (const d of Array.isArray(data?.iles) ? data.iles : []) {
    if (!d || d.id === undefined || vus.has(String(d.id))) continue;
    vus.add(String(d.id));
    iles.push(normaliserIle(d));
  }
  const cascades = [];
  const vuesC = new Set();
  for (const d of Array.isArray(data?.cascades) ? data.cascades : []) {
    if (!d || d.id === undefined || !vus.has(String(d.ile)) || vuesC.has(String(d.id))) continue;
    vuesC.add(String(d.id));
    cascades.push(normaliserCascade(d));
  }
  return { iles, cascades };
}

let compteur = 0;
export function nouvelId(prefixe) {
  compteur = (compteur + 1) % 1296;
  return `${prefixe}_${Date.now().toString(36)}${compteur.toString(36).padStart(2, '0')}`;
}

// descripteur de relief.js (même forme que ARCHIPEL.ciel, avec les réglages des îles posées)
export function descripteur(d) {
  const V = VEGETATIONS[d.vegetation] || VEGETATIONS.jardin;
  return {
    id: d.id,
    name: d.nom,
    zone: 'iles-celestes',
    x: d.x,
    z: d.z,
    r: d.r,
    alt: d.alt,
    cascade: null,
    arbres: V.arbres,
    decor: V.decor !== false,
    densite: d.densite,
    seed: (hashString(d.id) ^ Math.imul(d.graine, 0x9e3779b1)) >>> 0,
    forme: { type: d.forme, orient: d.orient, ratio: d.ratio, lobes: d.lobes },
    dessous: d.dessous,
    prof: d.prof,
    relief: d.relief,
    ampl: d.ampl,
    couleurs: { herbe: d.herbe, haut: d.haut, bas: d.bas },
    posee: true,
  };
}

// résolution du maillage d'une île posée : budget de 10 000 triangles de roche (anneaux NR du dessus et du
// dessous, NS secteurs selon la taille)
export const BUDGET_ROCHE = 10000;
export function resolution(desc, rmax) {
  const NR = desc.dessous === 'grappe' ? 26 : 18;
  const NS = Math.max(48, Math.min(Math.round(rmax * 1.2), Math.floor(BUDGET_ROCHE / (2 * (2 * NR + 1)))));
  return { NR, NS };
}

// Chute d'une cascade (coordonnées locales à l'île, y absolu) : départ au bord { x, y, z, dir }, hauteur de
// chute h, et si l'eau atteint le sol (sol : hauteur du sol ou de la mer sous le pied, absolue)
export function chuteDe(depart, cascade, sol) {
  const bas = Math.max(0, sol);
  const jusquEnBas = depart.y - bas;
  const h = cascade.chute > 0 ? Math.min(cascade.chute, jusquEnBas) : jusquEnBas;
  return { ...depart, h: Math.max(4, h), touche: cascade.chute === 0 || cascade.chute >= jusquEnBas - 0.5, sol: bas };
}

// Profil de la nappe : l'eau sort du bord à plat (vitesse selon le débit) puis tombe ; points [avancée, chute]
// (m) pour u de 0 à 1 (plus serrés en haut), avancée freinée par l'air
export function profilChute(h, debit, n = 28) {
  const g = 9.8;
  const v0 = 1.2 + 2.2 * debit;
  const T = Math.sqrt((2 * h) / g);
  const tau = 1.1;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const t = T * (u * u * 0.35 + u * 0.65);
    pts.push([v0 * tau * (1 - Math.exp(-t / tau)), Math.min(h, 0.5 * g * t * t)]);
  }
  pts[n][1] = h;
  return pts;
}

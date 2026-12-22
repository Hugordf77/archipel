// Apparence du joueur : palettes, garde-robe, look par défaut et validation
// des données sauvegardées (state.avatar, state.wardrobe).

// Teintes de peau chaudes, de très claire à très foncée (jamais grises)
export const SKINS = ['#fde3cf', '#f6cfae', '#e8b48c', '#c98d63', '#9c6644', '#6e4530'];

export const HAIR_COLORS = ['#3b3340', '#5a3d36', '#8a5a3c', '#c46a3f', '#e0b56a', '#f2a7b8', '#a99be0', '#8fd6c3', '#6f3b29'];

// Couleurs de tissu : chaque pièce existe dans toutes ces teintes
export const CLOTH_COLORS = ['#e8705f', '#5b7fc4', '#8a5a8f', '#3f8f8a', '#d4574a', '#e0a93b', '#ef9bb5', '#7cc8b0', '#f6ead2', '#4d4766', '#6aa898', '#e07a4f', '#c6352d', '#3a62ad', '#4f9c82', '#1f1d23'];
export const CLOTH_NAMES = ['corail', 'denim', 'prune', 'sarcelle', 'brique', 'moutarde', 'rose', 'menthe', 'crème', 'ardoise', 'sauge', 'orange', 'rouge', 'denim brut', 'vert sauge', 'noir'];
export const NOIR = CLOTH_NAMES.indexOf('noir');
export const DENIM = CLOTH_NAMES.indexOf('denim brut');

// Bijoux : les METAUX premières teintes sont du métal poli, les autres de l'émail (anneaux) ou du cuir (bracelet)
export const BIJOU_COLORS = ['#e3b341', '#cdd3da', '#dd9a80', '#1f1d23', '#8f4f26', '#c6352d', '#3a62ad', '#4f9c82'];
export const BIJOU_NAMES = ['or', 'argent', 'or rose', 'noir', 'fauve', 'rouge', 'bleu', 'vert sauge'];
export const METAUX = 3;

// (les sauvegardes stockent des indices : une couleur nouvelle s'ajoute à la fin, jamais au milieu)
export const SHOE_COLORS = ['#f6ead2', '#e8705f', '#5b7fc4', '#f2c14e', '#d4574a', '#3f8f8a', '#8a5a8f', '#9c6644', '#8f4f26'];
// cuir fauve des bottes de marche (couleur du look par défaut)
const CUIR = SHOE_COLORS.indexOf('#8f4f26');

// Une seule coupe : les sauvegardes qui en portent une autre (bol, carré, queue, macarons, boucles,
// longs) retombent sur elle (sanitizeAvatar).
export const HAIRS = { pics: 'En pics' };

export const EYES = { ovale: 'Ovales', rond: 'Ronds', amande: 'En amande' };

// Garde-robe. La salopette se range avec les bas (elle se porte sur un haut) ;
// la robe remplace le bas tant qu'elle est portée.
export const PIECES = {
  tshirt: { slot: 'top', name: 'T-shirt oversize', price: 0 },
  pull: { slot: 'top', name: 'Pull rayé', price: 0 },
  gilet: { slot: 'top', name: 'Gilet', price: 14 },
  robe: { slot: 'top', name: 'Robe trapèze', price: 18 },
  short: { slot: 'bottom', name: 'Short', price: 8 },
  jupe: { slot: 'bottom', name: 'Jupe', price: 10 },
  pantalon: { slot: 'bottom', name: 'Jean', price: 0 },
  salopette: { slot: 'bottom', name: 'Salopette', price: 0 },
  baskets: { slot: 'shoes', name: 'Baskets rondes', price: 0 },
  bottes: { slot: 'shoes', name: 'Bottes de pluie', price: 12 },
  sandales: { slot: 'shoes', name: 'Sandales', price: 8 },
  marche: { slot: 'shoes', name: 'Bottes de marche', price: 0 },
  echarpe: { slot: 'accessory', name: 'Écharpe sauge', price: 0 },
  casquette: { slot: 'head', name: 'Casquette à l’envers', price: 0 },
  bob: { slot: 'head', name: 'Bob', price: 10 },
  barrette: { slot: 'accessory', name: 'Barrette', price: 6 },
  lunettes: { slot: 'accessory', name: 'Lunettes rondes', price: 10 },
  sac: { slot: 'back', name: 'Sac à dos', price: 14 },
  anneaux: { slot: 'ears', name: 'Deux anneaux', price: 0 },
  anneau: { slot: 'ears', name: 'Un seul anneau', price: 0 },
  bracelet: { slot: 'wrist', name: 'Bracelet tressé', price: 0 },
};

export const SLOT_NAMES = { head: 'Tête', top: 'Haut', bottom: 'Bas', shoes: 'Chaussures', accessory: 'Accessoire', ears: 'Oreilles', wrist: 'Poignet', back: 'Dos' };

export const piecesOf = (slot) => Object.keys(PIECES).filter((k) => PIECES[k].slot === slot);

// Pièces offertes : celles du look par défaut, plus les baskets rondes (chaussures de départ avant le
// personnage 2.0 : une ancienne sauvegarde qui les porte les garde, et elles restent hors de la boutique)
export const STARTER = ['pull', 'salopette', 'marche', 'echarpe', 'sac', 'baskets', 'tshirt', 'casquette', 'pantalon', 'anneaux', 'anneau', 'bracelet'];

// Emplacements qui peuvent rester vides (on retire la pièce)
export const FACULTATIFS = ['head', 'accessory', 'ears', 'wrist', 'back'];

export function defaultAvatar() {
  return {
    v: 2,
    skin: 1,
    hair: 'pics',
    hairColor: 8, // châtain de la planche
    eyes: 'ovale',
    top: 'pull',
    topColor: 12, // rouge
    bottom: 'salopette',
    bottomColor: 13, // denim brut
    shoes: 'marche',
    shoesColor: CUIR,
    accessory: 'echarpe',
    accessoryColor: 14, // vert sauge
    head: null, // tête nue
    headColor: NOIR,
    ears: null,
    earsColor: 0, // or
    wrist: null,
    wristColor: 4, // cuir fauve
    // dos : rien sur la planche du 06/12/2026 (l'épée y est rangée) ; le sac se met au miroir
    back: null,
    backColor: 11, // orange
  };
}

// Look par défaut d'avant la planche du 06/12/2026 (version 1) : une sauvegarde qui porte encore une de ses
// pièces dans sa couleur d'origine reçoit celle de la planche ; tout ce qui a été choisi au miroir reste
const AVANT = [
  [{ hairColor: 1 }, ['hairColor']],
  [{ top: 'pull', topColor: 0 }, ['topColor']],
  [{ bottom: 'salopette', bottomColor: 1 }, ['bottomColor']],
  [{ shoes: 'marche', shoesColor: 7 }, ['shoesColor']],
  [{ accessory: 'echarpe', accessoryColor: 10 }, ['accessoryColor']],
  [{ back: 'sac', backColor: 11 }, ['back']],
];
function versPlanche(raw, d) {
  const out = { ...raw };
  for (const [si, champs] of AVANT) {
    if (Object.entries(si).every(([k, v]) => raw[k] === v)) for (const k of champs) out[k] = d[k];
  }
  return out;
}

const index = (v, n, d) => (Number.isInteger(v) && v >= 0 && v < n ? v : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);

// Remplace toute valeur inconnue par celle du look par défaut
export function sanitizeAvatar(raw) {
  const d = defaultAvatar();
  if (!raw || typeof raw !== 'object') return d;
  if (raw.v === 1) raw = versPlanche(raw, d);
  const oldSac = raw.accessory === 'sac';
  // le bob se portait en accessoire avant l'emplacement « tête » (21/12/2026) : il passe sur la tête, avec sa couleur
  const oldBob = raw.accessory === 'bob';
  return {
    v: 2,
    skin: index(raw.skin, SKINS.length, d.skin),
    hair: pick(raw.hair, Object.keys(HAIRS), d.hair),
    hairColor: index(raw.hairColor, HAIR_COLORS.length, d.hairColor),
    eyes: pick(raw.eyes, Object.keys(EYES), d.eyes),
    top: pick(raw.top, piecesOf('top'), d.top),
    topColor: index(raw.topColor, CLOTH_COLORS.length, d.topColor),
    bottom: pick(raw.bottom, piecesOf('bottom'), d.bottom),
    bottomColor: index(raw.bottomColor, CLOTH_COLORS.length, d.bottomColor),
    shoes: pick(raw.shoes, piecesOf('shoes'), d.shoes),
    shoesColor: index(raw.shoesColor, SHOE_COLORS.length, d.shoesColor),
    // le sac se portait en accessoire avant l'emplacement « dos » : une ancienne sauvegarde qui le porte le
    // retrouve au dos (avec sa couleur), sans accessoire ; une ancienne sauvegarde sans sac n'en reçoit pas
    accessory: raw.accessory === null || oldSac || oldBob ? null : pick(raw.accessory, piecesOf('accessory'), d.accessory),
    accessoryColor: index(raw.accessoryColor, CLOTH_COLORS.length, d.accessoryColor),
    head: oldBob ? 'bob' : raw.head === null ? null : pick(raw.head, piecesOf('head'), d.head),
    headColor: index(oldBob ? raw.accessoryColor : raw.headColor, CLOTH_COLORS.length, d.headColor),
    ears: pick(raw.ears, piecesOf('ears'), null),
    earsColor: index(raw.earsColor, BIJOU_COLORS.length, d.earsColor),
    wrist: pick(raw.wrist, piecesOf('wrist'), null),
    wristColor: index(raw.wristColor, BIJOU_COLORS.length, d.wristColor),
    back: raw.back === undefined ? (oldSac ? 'sac' : null) : raw.back === null ? null : pick(raw.back, piecesOf('back'), d.back),
    backColor: index(raw.back === undefined && oldSac ? raw.accessoryColor : raw.backColor, CLOTH_COLORS.length, d.backColor),
  };
}

// Garde-robe possédée : pièces de départ + achats + ce que porte l'avatar
export function sanitizeWardrobe(raw, avatar) {
  const owned = new Set(STARTER);
  if (Array.isArray(raw)) for (const k of raw) if (PIECES[k]) owned.add(k);
  for (const k of [avatar.top, avatar.bottom, avatar.shoes, avatar.accessory, avatar.head, avatar.ears, avatar.wrist, avatar.back]) if (k && PIECES[k]) owned.add(k);
  return [...owned];
}

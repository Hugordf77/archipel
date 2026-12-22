// Onglet « Tenue » de l'inventaire (21/12/2026) : logique pure (aucun DOM), testée par Vitest. Changer de vêtements à
// tout moment, partout, sans passer par le miroir.
import {
  PIECES, SLOT_NAMES, FACULTATIFS, CLOTH_COLORS, CLOTH_NAMES, SHOE_COLORS, BIJOU_COLORS, BIJOU_NAMES, NOIR, DENIM, piecesOf, defaultAvatar, sanitizeAvatar,
} from '../entities/character/avatar.js';

// Tenues toutes prêtes : elles ne touchent qu'aux emplacements qu'elles nomment
const d = defaultAvatar();
export const TENUES = [
  {
    id: 'aventure', name: 'Tenue d\'aventure', icon: 'pull', text: 'Pull rayé, salopette, bottes de marche et écharpe.',
    porte: Object.fromEntries(['head', 'top', 'topColor', 'bottom', 'bottomColor', 'shoes', 'shoesColor', 'accessory', 'accessoryColor'].map((k) => [k, d[k]])),
  },
  {
    id: 'noire', name: 'Tenue noire', icon: 'casquette', text: 'Casquette à l\'envers et t-shirt oversize noirs, jean, sans écharpe.',
    porte: { head: 'casquette', headColor: NOIR, top: 'tshirt', topColor: NOIR, bottom: 'pantalon', bottomColor: DENIM, accessory: null },
  },
];

export const CATS_TENUE = [
  { id: 'tenues', label: 'Tenues', icon: 'pull' },
  { id: 'head', label: SLOT_NAMES.head, icon: 'casquette' },
  { id: 'top', label: SLOT_NAMES.top, icon: 'tshirt' },
  { id: 'bottom', label: SLOT_NAMES.bottom, icon: 'salopette' },
  { id: 'shoes', label: SLOT_NAMES.shoes, icon: 'marche' },
  { id: 'accessory', label: SLOT_NAMES.accessory, icon: 'echarpe' },
  { id: 'ears', label: SLOT_NAMES.ears, icon: 'anneaux' },
  { id: 'wrist', label: SLOT_NAMES.wrist, icon: 'bracelet' },
  { id: 'back', label: SLOT_NAMES.back, icon: 'sac' },
];

const BIJOUX = ['ears', 'wrist'];
export const palette = (slot) => (slot === 'shoes' ? SHOE_COLORS : BIJOUX.includes(slot) ? BIJOU_COLORS : CLOTH_COLORS);
export const nomCouleur = (slot, i) => (slot === 'shoes' ? `Teinte ${i + 1}` : (BIJOUX.includes(slot) ? BIJOU_NAMES : CLOTH_NAMES)[i]);

// Cases d'une catégorie : les tenues, ou « Rien » (là où c'est permis) puis les pièces, possédées d'abord
export function casesTenue(cat, avatar, garde) {
  if (cat === 'tenues') {
    return TENUES.map((t) => ({
      tenue: t, slot: null, icon: t.icon, n: 1, item: { name: t.name }, verrou: false,
      couleur: CLOTH_COLORS[t.icon === 'casquette' ? t.porte.headColor : t.porte.topColor],
      porte: Object.entries(t.porte).every(([k, v]) => avatar[k] === v),
    }));
  }
  const couleur = palette(cat)[avatar[`${cat}Color`]];
  const pieces = piecesOf(cat).map((k) => ({
    piece: k, slot: cat, icon: k, couleur, n: 1, item: { name: PIECES[k].name }, prix: PIECES[k].price, verrou: !garde.includes(k), porte: avatar[cat] === k,
  }));
  pieces.sort((a, b) => a.verrou - b.verrou);
  if (FACULTATIFS.includes(cat)) pieces.unshift({ piece: null, slot: cat, icon: null, couleur, n: 1, item: { name: 'Rien' }, verrou: false, porte: avatar[cat] === null });
  return pieces;
}

// L'avatar une fois la case choisie ; null si la pièce n'est pas dans la garde-robe
export function porter(avatar, e) {
  if (!e || e.verrou) return null;
  return sanitizeAvatar({ ...avatar, ...(e.tenue ? e.tenue.porte : { [e.slot]: e.piece }) });
}

// La même pièce dans une autre couleur (elle est mise si elle ne l'était pas) ; null si la case n'a pas de couleur
export function teindre(avatar, e, i) {
  if (!e?.piece || e.verrou) return null;
  const n = palette(e.slot).length;
  return sanitizeAvatar({ ...avatar, [e.slot]: e.piece, [`${e.slot}Color`]: ((i % n) + n) % n });
}

// Matière de ce que la lame touche (chantier des particules de l'épée) : d'après le code de matière des sommets
// (render/builder.js, MATIERES), l'espèce (gen/kinds.js), la couleur à défaut, ou le sol. Module pur.

export const MATIERES_COUP = ['pierre', 'metal', 'bois', 'enduit', 'brique', 'vegetal', 'herbe', 'terre', 'sable', 'eau'];

// MATIERES : pierre 2, enduit 3, bois 4, ardoise 5, fer 6, mousse 7, boisH 8, laiton 9, brique 10, puis les
// matières cuites 11 à 17 (17 : mortier) ; la partie décimale porte la mousse
const CODES = { 2: 'pierre', 3: 'enduit', 4: 'bois', 5: 'pierre', 6: 'metal', 7: 'vegetal', 8: 'bois', 9: 'metal', 10: 'brique', 11: 'pierre', 12: 'pierre', 13: 'enduit', 14: 'bois', 15: 'pierre', 16: 'metal', 17: 'enduit' };
export const matiereDeCode = (code) => CODES[Math.floor(code + 1e-3)] ?? null;

const PIERRES = new Set(['rocher', 'rocher_mousse', 'cristal', 'corail', 'filon_cuivre', 'filon_fer', 'obsidienne']);
const VEGETAUX = new Set(['cactus', 'cactus_fleur', 'champi_geant', 'champi_petit', 'potiron', 'fougere', 'tournesol', 'nenuphar', 'roseau', 'ble', 'lavande', 'fleurs', 'fleur_champ', 'herbe']);
export const matiereDeKind = (kind) => (PIERRES.has(kind) ? 'pierre' : VEGETAUX.has(kind) ? 'vegetal' : 'bois');

// modèles sans code de matière (couleur affichée, 0 à 1) : gris = pierre, presque blanc = enduit, vert = plante,
// rouge brique = brique, le reste = bois
export function matiereDeCouleur(r, g, b) {
  const mx = Math.max(r, g, b);
  const d = mx - Math.min(r, g, b);
  const s = mx > 0 ? d / mx : 0;
  if (s < 0.16) return mx > 0.88 ? 'enduit' : 'pierre';
  const h = 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
  if (h > 65 && h < 175) return 'vegetal';
  if (h >= 175 && h < 320) return 'pierre';
  if (s > 0.35 && (h < 17 || h >= 320)) return 'brique';
  return mx > 0.85 && s < 0.32 ? 'enduit' : 'bois';
}

// chemins peints (chemins/autotile.js, STYLES) : planches, gravier, briques ; tout le reste est en pierre
const CHEMINS = { planches: 'bois', plancher: 'bois', gravier: 'terre', chevrons: 'brique', panneresses: 'brique', tomettes: 'brique' };

// sol : surface de navigation (groundAt), chemin peint, eau (m au-dessus du fond) et pente (hauteur / longueur) ;
// au-delà de 50°, le relief est une paroi
export function matiereDuSol(surface, { chemin = null, eau = 0, pente = 0 } = {}) {
  if (eau > 0.03 || surface === 'water') return 'eau';
  if (surface === 'wood') return 'bois';
  if (surface === 'stone') return 'pierre';
  if (chemin) return CHEMINS[chemin] ?? 'pierre';
  if (pente > 1.2) return 'pierre';
  return surface === 'sand' ? 'sable' : 'herbe';
}

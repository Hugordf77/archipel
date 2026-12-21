// ARMES DU JOUEUR ET ROULETTE (18/12/2026, demande de l'utilisateur : « une roulette d'arme qu'on peut ouvrir pour
// choisir d'autres armes ; pour l'instant il n'y a que l'épée »).
// Module pur : le catalogue, la case visée par une direction, le choix gardé dans la sauvegarde (state.player.arme).
// La roulette elle-même est dans ui/rouletteArmes.js ; Game.peutCombattre lit armeCombat().
//
// Ajouter une arme : une entrée dans ARMES, avec sa case libre (0 en haut, puis dans le sens des aiguilles d'une
// montre), son icône (ui/rouletteArmes.js, ICONES_ARMES) et, si elle frappe, combat: true.

export const CASES = 8;

export const ARMES = [
  { id: 'epee', nom: 'Épée', texte: 'Lame ébréchée au panneau gravé. V ou □ : frapper ; X ou L2 : garde.', case: 0, combat: true },
  { id: 'hache', nom: 'Hache', texte: 'Double tranchant, faite vite. Mêmes coups et même garde que l’épée.', case: 2, combat: true },
  { id: 'bouclier', nom: 'Bouclier', texte: 'Rond, cerclé de fer, fait vite. Garde et coups de bouclier.', case: 6, combat: true },
  { id: 'mains', nom: 'Mains libres', texte: 'Les armes restent au dos : ni coup ni garde.', case: 4, combat: false },
];

export const ARME_PAR_DEFAUT = 'epee';

const PAR_ID = new Map(ARMES.map((a) => [a.id, a]));
const PAR_CASE = new Map(ARMES.map((a) => [a.case, a]));

export const arme = (id) => PAR_ID.get(id) || PAR_ID.get(ARME_PAR_DEFAUT);
export const armeEnCase = (i) => PAR_CASE.get(i) || null;

// l'arme tenue frappe-t-elle ? (une sauvegarde sans choix, ou avec une arme disparue, garde l'épée)
export const armeCombat = (id) => arme(id).combat;

// modèle porté (Character.porterArme) : l'arme si elle en a un, sinon l'épée, qui reste au dos
export const modelePorte = (id) => (['hache', 'bouclier'].includes(arme(id).id) ? arme(id).id : 'epee');

// Armes portées : toutes visibles sur le dos, trois au plus (18/12/2026, demande : « les armes que tu portes sur toi
// sont visibles, trois armes maximum sur le dos » ; « la position des armes sur le dos doit être esthétique »).
// Chaque arme portée garde SA place sur le dos (son rang : 0 diagonale, 1 en croix, 2 droite au milieu) ; seule
// l'arme tenue la quitte pour la main (Character.porterArme). Pour l'instant le joueur porte toutes les armes à modèle.
export const PORTEES_MAX = 3;
export const MODELES = ['epee', 'hache', 'bouclier'];
export function rangementDos(id, portees = MODELES) {
  const liste = portees.filter((m, i) => portees.indexOf(m) === i).slice(0, PORTEES_MAX);
  return { actif: modelePorte(id), portees: liste };
}

// Case visée par une direction à l'écran (dx vers la droite, dy vers le bas) : 0 en haut, sens des aiguilles d'une
// montre ; null au centre (zone morte), pour qu'un petit geste ne choisisse rien
export function caseVisee(dx, dy, zoneMorte = 0.35, n = CASES) {
  if (Math.hypot(dx, dy) < zoneMorte) return null;
  const a = Math.atan2(dx, -dy); // 0 en haut, positif vers la droite
  const pas = (Math.PI * 2) / n;
  return ((Math.round(a / pas) % n) + n) % n;
}

// angle (radians, 0 en haut, sens des aiguilles d'une montre) du milieu d'une case
export const angleCase = (i, n = CASES) => (i * Math.PI * 2) / n;

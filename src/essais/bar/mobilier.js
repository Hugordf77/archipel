// Mobilier et occupants d'essai du bar (demande de l'utilisateur, 24/12/2026 : « un bar avec un serveur (mannequin) et des gens
// assis sur les chaises, un mannequin en train de jouer aux dart », puis « une ambiance de bon vivant »). Module pur, à part de l'architecture (plan.js) :
// /monde-blanc.html?vide ouvre la structure seule. Hauteurs depuis le plancher du bar (SOL).
import { COTES, SOL } from './plan.js';

const C = COTES.comptoir;
export const COMPTOIR = { ...C, h: 1.08 };
export const BUFFET = { x0: 7.08, x1: 7.5, z0: 1.4, z1: 5, h: 0.95 }; // meuble bas du serveur, contre le mur
export const ETAGERES = { x0: 7.26, x1: 7.5, z0: 2.2, z1: 3.5, h: [1.45, 1.85] }; // entre les deux fenêtres
export const SERVEUR = { comptoir: C.x1 + 0.27, buffet: BUFFET.x0 - 0.36 }; // x où il se tient
// tabourets du comptoir (client : false, place libre)
export const TABOURETS = [
  { x: C.x0 - 0.44, z: 1.75, client: true },
  { x: C.x0 - 0.44, z: 2.95, client: true },
  { x: C.x0 - 0.44, z: 4.15, client: false },
];
export const HAUT_TABOURET = 0.74;
// tables rondes ; chaises : direction depuis le centre (rad, 0 vers +z), client assis ou non
export const TABLE = { r: 0.42, h: 0.74, chaise: 0.74, assise: 0.44 };
export const TABLES = [
  { x: 0, z: -3.1, chaises: [{ a: 0.3, client: true }, { a: 0.3 + 2.094, client: true }, { a: 0.3 + 4.189, client: true }] },
  { x: -4.4, z: 1.6, chaises: [{ a: 1.35, client: true }, { a: 1.35 + 2.094, client: false }, { a: 1.35 + 4.189, client: true }] },
  // table haute : on y boit debout
  { x: 1.7, z: 1.75, debout: true, h: 1.06, r: 0.3, place: 0.6, chaises: [{ a: 0.2, client: true }, { a: 0.2 + 1.95, client: true }, { a: 0.2 - 1.95, client: true }] },
];
export const DANSE = { x: -0.9, z: -0.35, r: 0.6 }; // le couple tourne dans ce rond
export const GUITARE = { x: 1.75, z: -4.85, cap: -0.55, assise: 0.5 };
export const chaise = (t, c) => ({ x: t.x + Math.sin(c.a) * (t.place ?? TABLE.chaise), z: t.z + Math.cos(c.a) * (t.place ?? TABLE.chaise), cap: c.a + Math.PI });
// cible au mur du fond, lancer à la distance réglementaire (centre à 1,73 m, ligne à 2,37 m)
export const CIBLE = { x: -2.4, z: COTES.salle.z0 + 0.04, h: 1.73, r: 0.2255 };
export const LANCER = { x: CIBLE.x - 0.13, z: COTES.salle.z0 + 2.37 + 0.12 };

const boite = (x0, x1, z0, z1, h) => ({ piece: 'mobilier', x0, x1, y0: SOL, y1: SOL + h, z0, z1, fin: true });
const autour = (x, z, r, h = 1.35) => boite(x - r, x + r, z - r, z + r, h);
// ce qui arrête le joueur ; la caméra voit au travers
export function volumesMobilier() {
  return [
    boite(COMPTOIR.x0, COMPTOIR.x1, COMPTOIR.z0, COMPTOIR.z1, 1.3),
    boite(BUFFET.x0, BUFFET.x1, BUFFET.z0, BUFFET.z1, 1.3),
    ...TABOURETS.map((t) => autour(t.x, t.z, 0.19)),
    ...TABLES.flatMap((t) => [autour(t.x, t.z, (t.r ?? TABLE.r) - 0.05), ...t.chaises.map((c) => { const p = chaise(t, c); return autour(p.x, p.z, t.debout ? 0.18 : 0.22, t.debout ? 1.7 : 1.35); })]),
    autour(DANSE.x, DANSE.z, DANSE.r, 1.8),
    autour(GUITARE.x, GUITARE.z, 0.3),
  ];
}
// ceux qui marchent : leur boîte les suit (vie.js)
export const corpsMobiles = () => ({ serveur: autour(SERVEUR.comptoir, 2, 0.2, 1.7), lanceur: autour(LANCER.x, LANCER.z, 0.2, 1.7) });
export function suivre(b, x, z, r = 0.2) {
  [b.x0, b.x1, b.z0, b.z1] = [x - r, x + r, z - r, z + r];
}

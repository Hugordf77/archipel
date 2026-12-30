// Où l'on vit dans la taverne (demande de l'utilisateur, 25/12/2026 : « après remet tout les pnj et la porte les dialogues »). La vie, la porte,
// les échecs, la fête et les sons sont ceux du bar d'essai (../bar), qui lisent leurs places dans des tables de cotes : cette page y écrit celles
// de la taverne, avant de les charger. Le bar d'essai, ouvert sans ?taverne, garde les siennes.
// À importer AVANT tout autre module de ../bar : porte.js, vie.js et sons.js calculent des places dès leur lecture.
import { COTES, ECHECS, PLACES, SOL } from '../bar/plan.js';
import { BUFFET, CIBLE, COMPTOIR, DANSE, GUITARE, LANCER, SERVEUR, TABLE, TABLES, TABOURETS } from '../bar/mobilier.js';
import PLAN from './salle.json';
import MAISON from './dehors.json';

// Blender bâtit la salle plancher à 0 ; ici elle est deux marches au-dessus de la rue, comme le bar
if (!PLAN.montee) {
  PLAN.montee = SOL;
  for (const b of [...PLAN.boites, ...MAISON.boites]) {
    b[2] += SOL;
    b[3] += SOL;
  }
  for (const l of [PLAN.poses, MAISON.poses, MAISON.plantes].flatMap(Object.values)) for (const p of l) p[1] += SOL;
  for (const w of PLAN.fenetres) w.c[1] += SOL;
  PLAN.lueurs.origine[1] += SOL;
  for (const k of ['egout', 'faite', 'galerie']) PLAN.salle[k] += SOL;
}
export { MAISON, PLAN, SOL }; // la salle ; la maison autour d'elle (dehors.py)
export const S = PLAN.salle;
export const PORTE = { x: -1.6, mur: 0.47 }; // batir.py, rue.py
export const RUE = S.z1 + PORTE.mur; // nu extérieur de la façade
export const DEPART = { x: PORTE.x, z: 27.5, cap: Math.PI }; // sur l'allée, la maison entière devant soi

Object.assign(COTES.salle, { x0: S.xr, x1: S.x1, z0: S.z0, z1: S.z1 });
Object.assign(COTES.portes.entree, { a: PORTE.x, l: 1.7, h: 2.4 });
COTES.mur = PORTE.mur;

// comptoir le long de x, clients côté salle (+z), serveur et arrière-bar côté mur (meubler.py)
Object.assign(COMPTOIR, { x0: -5.92, x1: 0.22, z0: -10.78, z1: -9.85, h: 1.12 });
Object.assign(BUFFET, { x0: -6, x1: 0.15, z0: -12.7, z1: -12.26, h: 0.95 });
Object.assign(SERVEUR, { comptoir: COMPTOIR.z0 - 0.27, buffet: BUFFET.z1 + 0.36 }); // z où il se tient
TABOURETS.splice(0, 9, { x: -4.95, z: -9.42, client: true }, { x: -2.85, z: -9.42, client: true });
Object.assign(TABLE, { h: 0.76, assise: 0.455 });
TABLES.splice(
  0, 9,
  // près de la porte
  { x: 2.7, z: 0.6, r: 0.72, place: 0.82, chaises: [{ a: 2.3, client: true }, { a: 3.9, client: true }, { a: 5.4, client: true }] },
  // devant le feu : deux amis d'un même côté d'une grande table ; le point qu'ils partagent n'en est pas le milieu
  { x: -5.377, z: -4.209, r: 0.7, place: 0.8, chaises: [{ a: 1.98, client: true }, { a: 4.42, client: true }] },
  // debout autour du tonneau
  { x: 0.18, z: -5.15, debout: true, h: 0.835, r: 0.44, place: 0.78, chaises: [{ a: -0.9, client: true }, { a: 3.1, client: true }, { a: 1.35, client: true }] },
);
Object.assign(DANSE, { x: -2.9, z: -7.0 }); // sur le tapis
Object.assign(GUITARE, { x: -4.25, z: -5.75, cap: 2.4 });
Object.assign(CIBLE, { x: 4.5, z: S.z0 + 0.1 });
Object.assign(LANCER, { x: CIBLE.x - 0.13, z: S.z0 + 2.49 });
Object.assign(ECHECS, { x: -7.75, z: 0.45, y: SOL }); // au coin de la cheminée
Object.assign(PLACES[0], { x: 2.15, z: 7.75 });
Object.assign(PLACES[1], { x: 3.45, z: 7.85 });

// Terrasses (demande du 25/12/2026 : « des gens sur la terrasse ») : tables et sièges de dehors.py. gens : direction de chacun depuis le milieu
// de la table (rad, 0 vers +z), tourné vers elle ; libres : chaises vides ; verre : distance de son verre
const [DU, DW] = [0.38, 0.72]; // sur un banc, à gauche ou à droite, d'un côté ou de l'autre
const banc = (x, z, cap, gens) => ({ x, z, h: 0.77, assise: 0.46, place: Math.hypot(DU, DW), verre: 0.46, gens: gens.map(([u, w]) => cap + Math.atan2(u * DU, w * DW)), libres: [] });
const ronde = (x, z, gens, libres = []) => ({ x, z, h: 0.76, assise: 0.455, place: 0.97, verre: 0.42, gens, libres });
export const TERRASSES = [
  banc(8.6, 2.1, 0, [[-1, -1], [1, -1], [-1, 1]]),
  banc(9, -1.9, Math.PI / 2, [[-1, 1], [1, -1]]),
  banc(9, -6.3, Math.PI / 2, [[1, 1], [-1, -1], [1, -1]]),
  ronde(-12.4, 0.9, [0.7, 2.8, 4.7]),
  ronde(-12.2, -2.6, [0.7, 2.8], [4.7]),
  // devant, au niveau de la rue (y) : tables à l'italienne (trattoria.py) où l'on dîne ; assiettes entre les mains, verre plus loin
  ...MAISON.tables.filter((t) => t.gens.length).map((t) => ({ ...t, y: 0, assise: 0.445, verre: 0.53, mains: 0.36, vin: true, libres: [] })),
];
export const siege = (t, a) => ({ x: t.x + Math.sin(a) * t.place, z: t.z + Math.cos(a) * t.place, cap: a + Math.PI });
// debout à la balustrade, une main sur la lisse, face à l'allée
export const GUETTEURS = [{ x: 9.3, z: 3.66, cap: -0.12 }, { x: -10.85, z: 3.66, cap: 0.14 }];
export const LISSE = { y: SOL + 0.95, z: 4.05 };
// la serveuse va d'une table à l'autre : étapes, puis où elle s'arrête et où elle pose le verre
export const SERVICE = [
  { table: 0, par: [[8, -4.75], [7.3, -4.2], [7.2, 0.9]], x: 7.42, z: 2.1, cap: Math.PI / 2, pose: [7.9, 2.23] },
  { table: 1, par: [[7.2, 0.5], [8.2, -0.25]], x: 9, z: -0.7, cap: Math.PI, pose: [9.13, -1.2] },
  { table: 2, par: [[8, -0.35], [7.3, -1], [7.3, -4.4], [8.2, -4.75]], x: 9, z: -5.1, cap: Math.PI, pose: [9.13, -5.6] },
];

const autour = (x, z, r, h, y = SOL) => ({ piece: 'mobilier', x0: x - r, x1: x + r, y0: y, y1: y + h, z0: z - r, z1: z + r, fin: true });
// ce que la vie ajoute aux obstacles de Blender : ceux qui ne quittent pas leur place
export const volumesHabitants = () => [
  ...TABLES.filter((t) => t.debout).flatMap((t) => t.chaises.map((c) => autour(t.x + Math.sin(c.a) * t.place, t.z + Math.cos(c.a) * t.place, 0.18, 1.7))),
  ...TABOURETS.map((t) => autour(t.x, t.z, 0.2, 1.35)),
  autour(DANSE.x, DANSE.z, DANSE.r, 1.8),
  autour(GUITARE.x, GUITARE.z, 0.3, 1.35),
  ...TERRASSES.flatMap((t) => [...t.gens, ...t.libres].map((a) => { const p = siege(t, a); return autour(p.x, p.z, 0.2, 1.35, t.y); })),
  ...GUETTEURS.map((g) => autour(g.x, g.z, 0.2, 1.7)),
];
export const corpsServeuse = () => autour(SERVICE[0].x, SERVICE[0].z, 0.2, 1.7); // sa boîte la suit (terrasses.js)

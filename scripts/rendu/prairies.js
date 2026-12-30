// Banc des prairies, des plages et de l'écume. Outil de développement, dans la console du jeu :
//   const P = await import('/scripts/rendu/prairies.js');
//   await P.vues(__ile, 'prairies-avant');               // toutes les vues → captures/prairies-avant-<vue>.png
//   await P.vues(__ile, 'prairies-avant', ['plage']);    // une seule
// Page visible, personne ne joue. Pose skipSave : la partie n'est pas enregistrée ; recharger la page ensuite.
import { figer } from '/scripts/rendu/foret.js';
import { BUISSONS, CHENES } from '/src/world/arbres.js';

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
// joueur [x, z], point regardé [x, z], recul (m), inclinaison (rad), hauteur du point fixé au-dessus du sol (m)
export const VUES = {
  plaine: { p: [60, -640], vers: [200, -480], dist: 9, pitch: 0.1 },
  bosquet: { p: [-120, -560], vers: [-40, -470], dist: 8, pitch: 0.06 },
  colline: { p: [0, -600], vers: [-160, -380], dist: 60, pitch: 0.28 },
  aerien: { p: [0, -640], vers: [60, -420], dist: 190, pitch: 0.45 },
  herbe: { p: [20, -650], vers: [120, -520], dist: 14, pitch: 0.2 },
  depart: { p: [0, -700], vers: [0, -780], dist: 9, pitch: 0.12 },
  // bois et buissons de près : grand bosquet, et fourré
  bois: { p: [0, 0], vers: [0, 0], dist: 9, pitch: 0.08, pres: 'bosquet' },
  buissons: { p: [0, 0], vers: [0, 0], dist: 4, pitch: 0.14, pres: 'fourre' },
  plage: { p: [-216, -212], vers: [-300, -190], dist: 7, pitch: 0.16 },
  sable: { p: [-216, -206], vers: [-240, -200], dist: 3, pitch: 0.45 },
  rivage: { p: [-270, -204], vers: [-120, -190], dist: 16, pitch: 0.25 },
  cascade: { p: [88, 262], vers: [76, 330], dist: 9, pitch: 0.02 },
};

// joueur devant le bosquet le plus fourni, ou devant un fourré de buissons
function lieu(quoi) {
  const l = quoi === 'bosquet' ? CHENES.filter((a) => a.bosquet) : BUISSONS;
  const n = l.map((a) => l.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < (quoi === 'bosquet' ? 22 : 6)).length);
  const a = l[n.indexOf(Math.max(...n))];
  const d = quoi === 'bosquet' ? 27 : 7;
  return { p: [a.x - d * 0.6, a.z - d * 0.8], vers: [a.x, a.z] };
}

export async function aller(ile, vue, heure = 10.5) {
  const g = ile.game;
  const v = { ...VUES[vue] };
  if (v.pres) Object.assign(v, lieu(v.pres));
  figer(ile);
  ile.setHour(heure);
  ile.tp(...v.p);
  await g.islands.preload(...v.p);
  g.player.place(v.p[0], v.p[1], Math.atan2(v.vers[0] - v.p[0], v.vers[1] - v.p[1]));
  await attendre(600);
  ile.look(...v.vers, { fx: v.p[0], fz: v.p[1], pitch: v.pitch, dist: v.dist });
  await ile.settle(4000);
}

export async function vues(ile, prefixe, noms = Object.keys(VUES), heure = 10.5) {
  for (const n of noms) {
    await aller(ile, n, heure);
    await ile.capture(`${prefixe}-${n}`);
  }
  return noms;
}

// Banc de la Grande Chaîne (scripts/monde/massif.mjs). Outil de développement, dans la console du jeu :
//   const M = await import('/scripts/rendu/massif.js?v=' + Date.now()); await M.vues(__ile, 'massif-m1', ['village']);
// Pose skipSave : la partie n'est pas enregistrée ; recharger la page ensuite. brume : part gardée (1 : celle du jeu)
import { figer } from '/scripts/rendu/foret.js';

// de : joueur et caméra [x, z] ; vers : point visé ; h : hauteur au-dessus de la mer (absente : au sol, derrière le joueur)
export const VUES = {
  village: { de: [0, -560], vers: [130, 520], h: 60, pitch: -0.16 },
  fleuve: { de: [180, -10], vers: [130, 560], h: 34, pitch: -0.34 },
  chute: { de: [110, 285], vers: [78, 440], h: 62, pitch: -0.3 },
  lac: { de: [172, 470], vers: [30, 600], h: 206, pitch: -0.22 },
  baie: { de: [560, 1560], vers: [250, 600], h: 150, pitch: -0.1 },
  gorge: { de: [282, 812], vers: [380, 712], h: 112, pitch: 0.12 },
  piemont: { de: [180, 1010], vers: [160, 760], h: 60, pitch: -0.08 },
  foret: { de: [-560, 170], vers: [-330, 420], h: 62, pitch: -0.1 },
  bassin: { de: [96, 318], vers: [74, 400], h: null, pitch: 0.12 },
  pres: { de: [40, -640], vers: [-300, -1700], h: 60, pitch: -0.1 },
  aigle: { de: [-420, 60], vers: [180, 560], h: 420, pitch: 0.06 },
};
export async function vues(ile, prefixe, noms = Object.keys(VUES), { heure = 15, brume = 1, attente = 5000 } = {}) {
  const g = ile.game;
  figer(ile);
  ile.setHour(heure);
  const P = g.pipeline;
  const lumiere = Object.getPrototypeOf(P).lumiere;
  P.lumiere = (k) => lumiere.call(P, k) * (k === 'brume' ? brume : 1);
  for (const n of noms) {
    const v = VUES[n];
    ile.tp(...v.de);
    await g.islands.preload(...v.de);
    ile.look(...v.vers, { fx: v.de[0], fz: v.de[1], h: v.h, pitch: v.pitch, dist: 6 });
    await ile.settle(attente);
    await ile.capture(`${prefixe}-${n}`);
  }
  delete P.lumiere;
  return noms;
}

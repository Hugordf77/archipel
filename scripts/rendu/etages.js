// Banc de la scène étagée (scripts/monde/scene-etagee.mjs). Outil de développement, dans la console du jeu :
//   const E = await import('/scripts/rendu/etages.js?v=' + Date.now()); await E.vues(__ile, 'etages-e1', ['cible']);
// Pose skipSave : la partie n'est pas enregistrée ; recharger la page ensuite. brume : part gardée (1 : celle du jeu)
import { figer } from '/scripts/rendu/foret.js';

// caméra en l'air : départ [x, z], point visé [x, z], altitude (m), inclinaison
export const VUES = {
  cible: { de: [1420, 1760], vers: [-200, 1370], h: 210, pitch: 0.15 },
  haut: { de: [1000, 2050], vers: [250, 1300], h: 420, pitch: 0.42 },
  etages: { de: [900, 1720], vers: [300, 1250], h: 120, pitch: 0.06 },
  iles: { de: [700, 1450], vers: [-350, 1640], h: 130, pitch: 0.12 },
};
export async function vues(ile, prefixe, noms = Object.keys(VUES), { heure = 18.2, brume = 1, attente = 5000 } = {}) {
  const g = ile.game;
  figer(ile);
  ile.setHour(heure);
  const P = g.pipeline;
  const lumiere = Object.getPrototypeOf(P).lumiere;
  P.lumiere = (k) => lumiere.call(P, k) * (k === 'brume' ? brume : 1);
  for (const n of noms) {
    const v = VUES[n];
    // joueur sous la caméra : les niveaux de détail suivent le joueur
    ile.tp(...v.de);
    await g.islands.preload(...v.de);
    ile.look(...v.vers, { fx: v.de[0], fz: v.de[1], h: v.h, pitch: v.pitch, dist: 6 });
    await ile.settle(attente);
    await ile.capture(`${prefixe}-${n}`);
  }
  delete P.lumiere;
  return noms;
}

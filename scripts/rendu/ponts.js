// Banc des ponts (src/world/ponts/). Outil de développement, dans la console du jeu :
//   const P = await import('/scripts/rendu/ponts.js');
//   await P.vues(__ile, 'ponts-e1');               // toutes les vues → captures/ponts-e1-<vue>.png
//   await P.vues(__ile, 'ponts-e1', ['navire']);   // une seule
// Page visible, personne ne joue. Pose skipSave : la partie n'est pas enregistrée ; recharger la page ensuite.
import { figer } from '/scripts/rendu/foret.js';
import { PONTS, repere } from '/src/world/ponts/ponts.js';
import { FLOTTE, NAVIRES, naviguer } from '/src/world/fleuve/navires.js';

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
// pont (rang), point regardé [u, v, hauteur], recul (m), cap de la caméra autour du pont (rad, 0 : de face), plongée (rad)
export const VUES = {
  grand: { pont: 0, vise: [0, 0, 11], recul: 165, cap: 0.35, haut: 0.1 },
  navire: { pont: 0, vise: [0, 0, 13], recul: 85, cap: 0.5, haut: 0.03, navire: 14 },
  dessous: { pont: 0, vise: [-26, 0, 11], recul: 46, cap: -0.45, haut: 0.02 },
  tablier: { pont: 0, vise: [-70, 0, 0.6], recul: 5, cap: Math.PI / 2, haut: 0.12, sur: true },
  porte: { pont: 0, vise: [8, 0, 1.6], recul: 7, cap: -Math.PI / 2, haut: 0.04, sur: true },
  tourelles: { pont: 0, vise: [25.7, 5, 33], recul: 34, cap: 0.55, haut: 0.02 },
  aerien: { pont: 0, vise: [0, 0, 16], recul: 175, cap: 0.75, haut: 0.32 },
  sommet: { pont: 0, vise: [0, 0, 1], recul: 7, cap: Math.PI / 2 + 0.5, haut: 0.12, sur: true },
  boutnord: { pont: 0, vise: [-108, 0, 5], recul: 26, cap: 0.95, haut: 0.2 },
  boutsud: { pont: 0, vise: [113, 0, 8], recul: 26, cap: -0.95, haut: 0.2 },
  loin: { pont: 0, vise: [0, 0, 14], recul: 390, cap: 0.6, haut: 0.05 },
  pierre: { pont: 1, vise: [2, 0, 9.4], recul: 30, cap: 0.4, haut: 0.12 },
  pierreduhaut: { pont: 1, vise: [0, 0, 10], recul: 34, cap: Math.PI - 0.5, haut: 0.4 },
  bois: { pont: 2, vise: [0, 0, 28.6], recul: 17, cap: 0.5, haut: 0.18 },
  boispres: { pont: 2, vise: [-11, 0, 0.5], recul: 5, cap: Math.PI / 2 - 0.2, haut: 0.2, sur: true },
};

export async function aller(ile, nom, heure = 10.5) {
  const g = ile.game;
  const V = VUES[nom];
  const P = PONTS[V.pont];
  const R = repere(P);
  figer(ile);
  ile.setHour(heure);
  const [u, v, h] = V.vise;
  const [tx, tz] = R.monde(u, v);
  const y = V.sur ? R.y(u) + h : h;
  if (V.navire !== undefined) {
    // un navire sous l'arche, la flotte arrêtée
    const f = g.islands.flotte;
    const n = NAVIRES[V.navire];
    f.allure = 0;
    let [mieux, a] = [0, Infinity];
    for (let t = 0; t < 1500; t++) {
      naviguer(n, t);
      const d = Math.hypot(n.x - R.ox, n.z - R.oz);
      if (d < a) [mieux, a] = [t, d];
    }
    f.route = mieux - 4;
    for (const q of NAVIRES) naviguer(q, f.route);
  } else if (g.islands.flotte) g.islands.flotte.allure = 1;
  // le joueur sur le tablier, sinon près du bout A
  const [jx, jz] = V.sur ? R.monde(u + 1.5, 0.3) : R.monde(R.a - 4, 0);
  ile.tp(jx, jz);
  await g.islands.preload(jx, jz);
  // yaw : de la cible vers la caméra ; cap 0 regarde le mur de tête v > 0
  const [cx, cz] = R.monde(u + Math.sin(V.cap) * 10, v + Math.cos(V.cap) * 10);
  ile.look(tx - (cx - tx), tz - (cz - tz), { fx: tx, fz: tz, pitch: V.haut, dist: V.recul, h: y });
  await ile.settle(5000);
  return g.islands.ponts.stats;
}

export async function vues(ile, prefixe, noms = Object.keys(VUES), heure = 10.5) {
  const out = [];
  for (const n of noms) {
    await aller(ile, n, heure);
    await ile.capture(`${prefixe}-${n}`);
    out.push(n);
  }
  return out;
}

// hauteurs du relief et du tablier aux deux bouts de chaque pont (m)
export const bouts = (ile) => PONTS.map((P) => [P.id, ...[P.A, P.B].map(([x, z, y]) => [+ile.nav.groundAt(x, z).y.toFixed(2), y])]);

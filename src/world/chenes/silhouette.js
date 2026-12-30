// Quelle sculpture (rang dans FORMES, formes.js) pour quel chêne : selon sa place, jamais la même que ses voisins, et toujours
// la même au même endroit. Module pur (Worker, jeu, tests).
const hasard = (x, z) => Math.abs(Math.sin(x * 41.3 + z * 289.1) * 24634.63) % 1;

// port d'un chêne planté sans qu'on l'ait choisi : 0 rond, 1 élancé, 2 étalé (dernière colonne des places.js)
export function formeDe(x, z) {
  const h = hasard(x, z);
  return h < 0.4 ? 0 : h < 0.68 ? 1 : 2;
}
const PORTS = [[0, 5], [1, 3, 4], [2, 5]];

// poids des sculptures : rond, tors, fourche, penché, coudé, étagé
const POIDS = {
  isole: [0.8, 2.4, 3, 1.6, 1.2, 3], // seul dans son pré, on en fait le tour : les plus spectaculaires
  bosquet: [3, 1.3, 1.6, 2, 0.5, 2.2], // il faut des houppiers pleins
  clair: [2.2, 1.6, 2, 1.8, 0.9, 2.4], // bois clairs des terres nouvelles
  jeune: [2.2, 1.6, 0.4, 2, 2.6, 0.8], // lisières : petits et légers
  bord: [1.4, 2, 2, 2, 1, 2.4], // premier rang de la clairière du golem
  fond: [3, 0.8, 2, 1, 0.2, 2.2], // derrière, ils ferment la vue
};
const VOISIN = 22; // m
const JEUNE = 0.57; // échelle

const situation = (a) => (a.fond === 0 ? 'bord' : a.fond ? 'fond' : a.sc < JEUNE ? 'jeune' : a.bosquet ? 'bosquet' : a.bosquet === 0 ? 'isole' : 'clair');

// donne sa sculpture à chaque arbre { x, z, sc, forme : son port, bosquet, fond } ; rond(a) : garde le chêne d'origine
export function repartir(arbres, rond = () => false) {
  arbres.forEach((a, i) => {
    const port = PORTS[a.forme ?? 0];
    if (rond(a)) {
      a.forme = 0;
      return;
    }
    const poids = POIDS[situation(a)].map((p, f) => (port.includes(f) ? p * 1.6 : p));
    for (let j = 0; j < i; j++) {
      const d = Math.hypot(arbres[j].x - a.x, arbres[j].z - a.z);
      if (d < VOISIN) poids[arbres[j].forme] *= 0.12 + 0.6 * (d / VOISIN) ** 2;
    }
    let t = hasard(a.z + 7.7, a.x - 3.1) * poids.reduce((s, p) => s + p, 0);
    a.forme = poids.findIndex((p) => (t -= p) < 0);
    if (a.forme < 0) a.forme = 0;
  });
  return arbres;
}

// Physique : remparts de ville (STR-038 courtine, STR-039 tour, STR-040 porte).
// Données pures, sans import (lisibles par le Worker) : cotes partagées avec le constructeur et obstacles
// [[x, z, r]] en mètres, dans le repère de la pièce. Courtine et porte : pivot au sol au début du pan, le
// long de +X, épaisseur centrée sur z = 0, face extérieure (créneaux) vers +Z ; tour centrée sur son nœud.

// hauteurs (m) : courtine, tour, porte ; épaisseurs de la courtine ; diamètres de la tour
export const HAUTEURS = { courtine: [4, 6, 8, 10, 12], tour: [6, 8, 10, 12], porte: [6, 8, 10] };
export const EPAISSEURS = [1.2, 1.6, 2, 2.4];
export const DIAMETRES = [3, 4, 5, 6];
// parapet : épaisseur, hauteur de l'allège, merlons (période 1 m : merlon de 60 cm, créneau de 40 cm)
export const PARAPET = { ep: 0.45, allege: 0.6, merlon: 0.8, largeur: 0.6 };
// mâchicoulis : saillie du parapet sur ses consoles
export const MACHICOULIS = 0.32;
// porte : passage voûté (x de 0,8 à 3,2 m), piédroits jusqu'à 2,6 m, arc en plein cintre de 1,2 m
export const PORTE = { l: 4, x0: 0.8, x1: 3.2, naissance: 2.6, rayon: 1.2 };
export const FONDATION = 0.6;

const ep = (p) => (Number.isFinite(+p.e) && +p.e > 0 ? +p.e : 1.6);
const diam = (p) => (Number.isFinite(+p.d) && +p.d > 0 ? +p.d : 4);

// cercles d'un mur épais [x0, x1] × [−e/2, e/2] : petits cercles (rayon 0,24 m, centre à 10 cm sous la
// face, tous les 30 cm) qui épousent les deux faces et les deux bouts : barrière continue, aucun cercle à
// plus de 0,4 m d'une face (le cœur de la maçonnerie, inaccessible, n'en a pas besoin)
export function massif(x0, x1, e) {
  const r = 0.24;
  const pas = 0.28;
  const le = (a, b) => {
    const n = Math.max(1, Math.ceil((b - a) / pas));
    return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  };
  const xs = le(x0 + 0.1, x1 - 0.1);
  const zs = le(-e / 2 + 0.1, e / 2 - 0.1);
  const out = new Map();
  const ajoute = (x, z) => out.set(`${x.toFixed(3)},${z.toFixed(3)}`, [+x.toFixed(3), +z.toFixed(3), r]);
  for (const x of xs) for (const z of [zs[0], zs[zs.length - 1]]) ajoute(x, z);
  for (const x of [xs[0], xs[xs.length - 1]]) for (const z of zs) ajoute(x, z);
  return [...out.values()];
}

// longueur d'une courtine : 1 ou 2 m sur la grille ; quelconque (0,5 à 4 m) le long d'une ligne en biais
export const longueur = (p) => (Number.isFinite(+p.l) && +p.l > 0 ? Math.min(4, Math.max(0.5, +p.l)) : 2);
export const courtine = { obstacles: (p) => massif(0, longueur(p), ep(p)) };
export const porte = { obstacles: (p) => [...massif(0, PORTE.x0, ep(p)), ...massif(PORTE.x1, PORTE.l, ep(p))] };
// tour ronde : un cercle jusqu'aux angles du polygone à dix pans ; carrée : un massif
export const tour = {
  obstacles: (p) => (+p.f === 1 ? massif(-diam(p) / 2, diam(p) / 2, diam(p)) : [[0, 0, +(diam(p) / 2 / Math.cos(Math.PI / 10) + 0.08).toFixed(3)]]),
};

export default { courtine, porte, tour };

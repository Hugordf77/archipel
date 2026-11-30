// Physique : kit de murs modulaires (STR-030 à STR-037).
// Données pures, sans import (lisibles par le Worker) : cotes partagées avec le constructeur et obstacles
// [[x, z, r]] en mètres, dans le repère de la pièce. Repère des pans : pivot au sol au début du pan, le pan
// court le long de +X de 0 à l (1 ou 2 m), épaisseur centrée sur la ligne z = 0 ; angle, bout et pilier
// sont centrés sur leur nœud (pivot). Les nœuds tombent sur la grille de 1 m du mode Création.

// épaisseur totale du mur (m) par matériau v : brique, pierre de taille, moellons, colombages, planches, pisé
export const EPAISSEUR = [0.3, 0.32, 0.36, 0.26, 0.16, 0.4];
// fondation : le mur descend sous le sol (pentes douces sans jour)
export const FONDATION = 0.45;
// saillie de l'angle et du bout sur chaque face du mur (pilastre)
export const SAILLIE = 0.05;
// largeur du bout (le long du mur), côté du pilier
export const BOUT = 0.3;
export const PILIER = 0.5;
// hauteur du soubassement de pierre des colombages
export const SOCLE = 0.6;
// baies d'un pan de 2 m : fenêtre et porte (porte abaissée sur un mur bas, voir porteDe)
export const FENETRE = { x0: 0.6, x1: 1.4, y0: 0.9, y1: 1.9 };
export const PORTE = { x0: 0.5, x1: 1.5, y0: 0, y1: 2.1 };
export const porteDe = (h) => ({ ...PORTE, y1: Math.min(PORTE.y1, h - 0.38) });
// fenêtre selon la hauteur du mur : plus haute sur un mur de 3 m, plus basse sur un mur de 2 m
export const fenetreDe = (h) => (h >= 2.5 ? { ...FENETRE, y1: FENETRE.y1 + (h - 2.5) * 0.7 } : { ...FENETRE, y0: 0.75, y1: h - 0.45 });
// hauteurs proposées (m) : pans et muret
export const HAUTEURS = [2, 2.5, 3];
export const MURET = 0.8;

const ep = (p) => EPAISSEUR[p.v | 0] ?? EPAISSEUR[0];

// cercles le long d'un segment [x0, x1] de la ligne z = 0 : rayon e/2 + 9 cm (les cellules de 10 cm de la
// mesure d'emprise arrondissent la face à ± 5 cm), pas choisi pour que la face soit couverte d'un bout à
// l'autre (couverture ≥ 85 %, débord ≈ 0,1 m)
export function ligne(x0, x1, e) {
  const r = e / 2 + 0.09;
  const demi = Math.sqrt(r * r - (e / 2 + 0.05) ** 2);
  const n = Math.max(1, Math.ceil((x1 - x0 - 0.1) / (demi * 1.8)));
  const out = [];
  for (let k = 0; k <= n; k++) out.push([+(x0 + 0.05 + ((x1 - x0 - 0.1) * k) / n).toFixed(3), 0, +r.toFixed(3)]);
  return out;
}

// pan droit, pan à fenêtre (le mur reste plein pour la collision), muret, chaperon (porté en hauteur : rien)
export const pan = { obstacles: (p) => ligne(0, p.l || 2, ep(p)) };
export const fenetre = { obstacles: (p) => ligne(0, 2, ep(p)) };
export const muret = { obstacles: (p) => ligne(0, p.l || 2, ep(p) + 0.06) };
// pan à porte : de part et d'autre du passage seulement
export const porte = { obstacles: (p) => [...ligne(0, PORTE.x0, ep(p)), ...ligne(PORTE.x1, 2, ep(p))] };
// angle, bout, pilier : quatre cercles, un par quart du pilastre (sx × sz centré sur le nœud)
export function quarts(sx, sz) {
  const r = +(Math.hypot(sx / 4, sz / 4) + 0.1).toFixed(3);
  return [[-sx / 4, -sz / 4, r], [sx / 4, -sz / 4, r], [sx / 4, sz / 4, r], [-sx / 4, sz / 4, r]].map(([x, z, rr]) => [+x.toFixed(3), +z.toFixed(3), rr]);
}
export const angle = { obstacles: (p) => quarts(ep(p) + 2 * SAILLIE, ep(p) + 2 * SAILLIE) };
export const bout = { obstacles: (p) => quarts(BOUT, ep(p) + 2 * SAILLIE) };
export const pilier = { obstacles: () => quarts(PILIER, PILIER) };
export const chaperon = { obstacles: () => [] };

export default { pan, fenetre, porte, muret, angle, bout, pilier, chaperon };

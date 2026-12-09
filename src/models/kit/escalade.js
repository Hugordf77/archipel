// Escalade des bâtiments : aides pures des physique.js (aucun import). Un bâtiment grimpable exporte
// escalade = { hautPorte, murs, toits, obstacles? } dans son repère (pied à l'origine, façade vers +Z) :
// - murs : pans grimpables { a: [x, z], b: [x, z], n: [x, z], bas, ya, yb, debord, pente, portee?, sous? } : segment au
//   nu du mur (le corps tient entre a et b, marges comprises), normale vers le dehors, dessus du bord du toit au
//   droit de a et de b, débord (du nu au bout des tuiles), pente du toit depuis le bord vers l'intérieur (0 sous
//   une rive de pignon) ; portee : accroche en l'air par-dessus une clôture ; sous : m de plus
//   gardés au-dessus de la tête, contre le mur (pannes, corniche sous le débord) ;
// - toits : pans marchables (panToit) ; là où deux pans se croisent (noues), le plus haut compte.
// - obstacles : [x, z, r, haut?, bas] qui n'arrêtent que le joueur aux pieds au-dessus de bas (souche de cheminée,
//   tour qui sort du toit : auDessus). À part des obstacles du bâtiment : un lecteur qui ne connaît que [x, z, r]
//   les mettrait au milieu de la salle.
// Obstacles du bâtiment : [x, z, r, haut?], ignorés par un joueur aux pieds au-dessus de haut (jusque).

// Pan du haut (x0, z0, hauteur y0 du plan) vers le bas (x1, z1), pente k, largeur w autour de l'axe. tuile : dessus
// moyen des rangs au-dessus du plan, le long de sa normale. courbe { c: [x, z], demi, k } : toit retroussé, relevé de
// k · (distance à c le long du faîtage / demi)² au faîtage, de rien à l'égout.
export function panToit(x0, z0, x1, z1, w, y0, k, { tuile = 0.06, courbe } = {}) {
  const dy = tuile * Math.hypot(1, k);
  return { x0, z0, x1, z1, w, y0: y0 + dy, y1: y0 + dy - k * Math.hypot(x1 - x0, z1 - z0), toit: true, ...(courbe ? { courbe } : {}) };
}
// deux pans de part et d'autre d'un faîtage le long de X (en z = c) ou de Z (en x = c), de a à b, demi-portée d
export const deuxPans = (axe, c, a, b, d, y, k, o) => [-1, 1].map((s) => (axe === 'x' ? panToit((a + b) / 2, c, (a + b) / 2, c + s * d, b - a, y, k, o) : panToit(c, (a + b) / 2, c + s * d, (a + b) / 2, b - a, y, k, o)));

export const jusque = (haut, list) => list.map(([x, z, r]) => [x, z, r, haut]);
export const auDessus = (bas, list) => list.map(([x, z, r]) => [x, z, r, undefined, bas]);

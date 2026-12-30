// Fracassé : l'ennemi tient sa proie par les chevilles et la frappe au sol, à sa gauche, à sa droite, devant lui, puis la jette.
// Pur (sans THREE) : où va le corps pendu à cette main, instant par instant, dans le repère de l'ennemi (+X sa gauche, +Z devant lui).
// Les instants sont ceux de la fiche « fracas » (buffle/gestes.js).

// [instant, direction des chevilles à la tête, élan] ; élan > 1 : il part lentement et arrive vite
const CLES = [
  [0, [0, 1, 0], 1],
  [0.18, [0, -0.1, 1], 1.7], // fauché : il tombe sur le dos
  [0.42, [0.22, 0.97, 0.1], 0.75],
  [0.62, [0.94, -0.3, 0.2], 1.9],
  [0.73, [0.94, -0.3, 0.2], 1],
  [0.95, [0.1, 0.99, 0.05], 0.75],
  [1.13, [-0.9, -0.3, 0.32], 1.9],
  [1.24, [-0.9, -0.3, 0.32], 1],
  [1.48, [-0.05, 0.99, -0.12], 0.7],
  [1.65, [0.04, -0.3, 0.95], 2.1],
  [1.86, [0.04, -0.3, 0.95], 1],
  [2.1, [0.9, 0.16, -0.4], 0.9],
  [2.26, [0.15, 0.12, 0.98], 1.5],
];
export const FRACAS = {
  // instant, ce qui se passe, demi-cœurs : en tout, autant que l'ancienne prise
  ordres: [[0.18, 'fauche', 1], [0.62, 'choc', 1], [1.13, 'choc', 1], [1.65, 'fracas', 1], [2.26, 'jette', 0]],
  jet: { v: 11, vy: 5.5 },
  prise: 0.1, // s : la main se ferme sur ses chevilles
  taille: 1.34, // m des chevilles au sommet du crâne
  epais: 0.17, // m : la tête ne passe pas sous le sol
};

/** Direction du corps à l'instant t ; main : hauteur de la main au-dessus du sol. Rend out [x, y, z], unitaire. */
export function corpsTenu(t, main, out) {
  let i = 1;
  while (i < CLES.length - 1 && t > CLES[i][0]) i++;
  const [t0, a] = CLES[i - 1];
  const [t1, b, elan] = CLES[i];
  const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) ** elan;
  const la = Math.hypot(...a);
  const lb = Math.hypot(...b);
  const c = Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb));
  const w = Math.acos(c);
  const s = Math.sin(w);
  const ka = s < 1e-4 ? 1 - u : Math.sin((1 - u) * w) / s;
  const kb = s < 1e-4 ? u : Math.sin(u * w) / s;
  for (let k = 0; k < 3; k++) out[k] = (a[k] / la) * ka + (b[k] / lb) * kb;
  // couché, il ne s'enfonce pas : la tête reste au-dessus du sol
  const bas = Math.min(0.98, (FRACAS.epais - main) / FRACAS.taille);
  if (out[1] < bas) out[1] = bas;
  const plat = Math.hypot(out[0], out[2]) || 1;
  const r = Math.sqrt(Math.max(0, 1 - out[1] * out[1])) / plat;
  out[0] *= r;
  out[2] *= r;
  return out;
}

// Feuilles du nom du jeu (logo3d.js), logique pure (tests/logo.test.js) : où est chaque feuille à l'instant t. Elles arrivent
// au vent et se posent une à une, frémissent aux rafales et au passage de la souris ; de temps en temps l'une d'elles se
// détache, traverse l'écran et repousse ; au départ de la partie, une bourrasque les emporte toutes.
// Repère du logo : largeur 2, x vers la droite, y vers le haut, z vers l'œil. Une feuille au repos est à { 0, 0, 0 } de son attache.

export const VOL = 1.9; // s, de l'arrivée d'une feuille
export const ARRIVEE = 2.6; // s, avant que la dernière soit posée… moins VOL : l'étalement des départs
export const ENVOL = 1.5; // s, pour quitter l'écran dans la bourrasque
export const RAFALE = 7; // s, d'une rafale à l'autre
export const CHUTE = 6.5; // s, du vol d'une feuille détachée
const TAU = Math.PI * 2;

const borne = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
// nombre stable entre 0 et 1, propre à la feuille i
export const sort = (i, k = 0) => {
  const x = Math.sin(i * 127.1 + k * 311.7 + 7.3) * 43758.5453;
  return x - Math.floor(x);
};

// force de la rafale (0 à 1) à l'abscisse x : elle traverse le nom de gauche à droite
export function rafale(t, x) {
  const s = (t % RAFALE) - 0.6 - (x + 1) * 0.45;
  return s <= 0 || s > 2.4 ? 0 : Math.sin(Math.min(1, s / 0.5) * (Math.PI / 2)) * Math.exp(-s * 1.4);
}

// arrivée : t depuis l'apparition du nom ; x : place de l'attache ; o : objet rempli { x, y, z, rx, ry, rz, e }
export function arriver(i, x, t, o) {
  const debut = (0.65 * ((x + 1) / 2) + 0.35 * sort(i)) * (ARRIVEE - VOL);
  const s = borne((t - debut) / VOL);
  const r = (1 - s) ** 2.2; // reste du chemin : vite d'abord, puis elle se pose
  const a = s * (5 + 3 * sort(i, 1)) + sort(i, 2) * TAU;
  const boucle = 0.3 * r * Math.sqrt(s);
  o.x = -(2.3 + 0.7 * sort(i, 3)) * r + boucle * Math.cos(a);
  o.y = (0.25 + 0.75 * sort(i, 4)) * r + boucle * Math.sin(a);
  o.z = (0.2 + 0.5 * sort(i, 5)) * r;
  o.rx = r * (4 + 5 * sort(i, 6));
  o.ry = r * (5 + 6 * sort(i, 7));
  o.rz = r * 5 * (sort(i, 8) - 0.5);
  // posée : un dernier frisson, qui s'éteint
  const apres = t - debut - VOL;
  if (apres > 0) o.rz += 0.3 * Math.exp(-apres * 3.2) * Math.sin(apres * 13);
  o.e = Math.min(1, s * 6);
  return o;
}

// frémissement : force = rafale + souris (0 à 1 et plus)
export function fremir(i, t, force, o) {
  const p = sort(i, 9) * TAU;
  const f = 0.035 + 0.3 * force;
  o.rz += f * (0.6 * Math.sin(t * (2.1 + sort(i, 10)) + p) + 0.4 * force * Math.sin(t * 17 + p));
  o.ry += f * 1.8 * Math.sin(t * (1.7 + sort(i, 11)) + p * 1.7) + 0.35 * force;
  o.rx += f * 0.8 * Math.sin(t * 2.6 + p * 0.6);
  return o;
}

// feuille détachée, portée vers la droite (l'enfant, le paysage) en tombant par balancements ; s : 0 à 1
export function planer(i, s, o) {
  s = borne(s);
  const a = s * TAU * (1.7 + 0.8 * sort(i, 12)) + sort(i, 13) * TAU;
  const f = Math.min(1, s * 5); // elle quitte sa branche sans saut
  o.x = 3.4 * s ** 1.25 + 0.16 * f * (Math.sin(a) - Math.sin(sort(i, 13) * TAU) * (1 - f));
  o.y = 0.22 * Math.sin(Math.min(1, s * 2.2) * Math.PI) - (0.75 + 0.5 * sort(i, 14)) * s ** 1.5 + 0.07 * f * Math.cos(a * 2);
  o.z = 0.35 * Math.sin(s * Math.PI);
  o.rx = f * s * 7 * (0.6 + sort(i, 15));
  o.ry = f * (s * 9 + 0.5 * Math.sin(a));
  o.rz = 0.8 * f * Math.sin(a) * (1 - 0.3 * s);
  o.e = Math.min(1, (1 - s) * 8);
  return o;
}
// taille de la feuille qui repousse sur la branche, s secondes après l'envol de l'ancienne
export function repousser(s) {
  const k = borne((s - 1.6) / 1.5);
  return k <= 0 ? 0 : 1 - (1 - k) ** 3 * Math.cos(k * 6);
}

// bourrasque du départ : t depuis le choix ; de gauche à droite, toutes hors de l'écran à ENVOL + 0,5 s
export function emporter(i, x, t, o) {
  const s = Math.max(0, t - (0.7 * ((x + 1) / 2) + 0.3 * sort(i, 16)) * 0.5) / ENVOL;
  const a = s * (6 + 4 * sort(i, 17)) + sort(i, 18) * TAU;
  const c = Math.min(s, 1) * 0.35;
  o.x += 4.6 * s ** 1.9 + c * (Math.cos(a) - Math.cos(sort(i, 18) * TAU));
  o.y += (1.1 * sort(i, 19) - 0.25) * s ** 1.5 + c * (Math.sin(a) - Math.sin(sort(i, 18) * TAU));
  o.z += 0.9 * sort(i, 20) * s;
  o.rx += s * 8 * (sort(i, 21) + 0.3);
  o.ry += s * 10 * (sort(i, 22) + 0.3);
  o.rz += s * 6 * (sort(i, 23) - 0.5);
  return o;
}

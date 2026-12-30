// Où s'adosser au pied d'un vieux chêne (écran-titre, src/app/Titre.js) : l'arbre le plus proche d'un point, le côté du
// tronc et la place exacte. Module pur : le sol et les obstacles sont donnés (jeu : navigation.js ; tests : au choix).
//
// Le tronc s'évase en grosses racines qui descendent en pente : on s'assied devant l'une d'elles, le dos incliné contre
// elle. Côtés mesurés sur le tronc de public/modeles/chene.glb, à l'échelle 1 : [azimut autour du tronc (rad, 0 : +z),
// rayon de l'écorce aux HAUTEURS]. Les racines les plus larges seulement. Les cinq autres sculptures : pieds.js.
import { FORMES } from './formes.js';

export const HAUTEURS = [0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1, 1.3];
export const COTES = [
  [5.31, [1.95, 1.93, 1.89, 1.77, 1.64, 1.38, 1.23, 1]],
  [1.76, [1.97, 1.97, 1.94, 1.84, 1.67, 1.39, 1.26, 1.08]],
  [2.95, [2.06, 2.04, 1.99, 1.87, 1.71, 1.46, 1.24, 1.08]],
  [4.12, [1.92, 1.9, 1.85, 1.72, 1.64, 1.52, 1.33, 1.14]],
  [0.46, [2, 1.98, 1.94, 1.84, 1.7, 1.5, 1.33, 1.13]],
  [6.21, [1.98, 1.98, 1.98, 1.86, 1.6, 1.39, 1.24, 1.01]],
];
// côtés de la sculpture de cet arbre
export const cotesDe = (a) => FORMES[a.forme || 0]?.cotes || COTES;
export const PORTEE = 80; // m : plus loin, ce n'est plus « là où tu t'es arrêté »
const PENTE = 0.3; // m : dénivelé accepté entre l'assise et les pieds

// chênes debout (ni noyés, ni dans la clairière du golem) à moins de `portee`, du plus proche au plus loin
export function chenesProches(arbres, { x, z }, portee = PORTEE) {
  return arbres
    .filter((a) => !a.noye && a.fond === undefined)
    .map((a) => ({ a, d: Math.hypot(a.x - x, a.z - z) }))
    .filter((e) => e.d < portee)
    .sort((p, q) => p.d - q.d)
    .map((e) => e.a);
}

// rayon de l'écorce à la hauteur h (échelle 1)
export function rayonEcorce(profil, h) {
  const n = HAUTEURS.length - 1;
  let i = 0;
  while (i < n - 1 && h > HAUTEURS[i + 1]) i++;
  const t = Math.min(1, Math.max(0, (h - HAUTEURS[i]) / (HAUTEURS[i + 1] - HAUTEURS[i])));
  return profil[i] + (profil[i + 1] - profil[i]) * t;
}

// Place devant un côté du tronc. dos : du bassin à l'arrière du dos (sac, armes) ; jambes : du bassin aux pieds ;
// sol(x, z) : le chêne est posé au plus bas de ses racines, donc à demi enterré côté montée, où l'écorce est plus mince.
// Rend { x, z (pieds), cap (dos au tronc), pente (inclinaison du dos, rad) }
export function placeDevant(a, [az, profil], { dos = 0.27, jambes = 0.32, sol = null } = {}) {
  const cap = az + (a.rot || 0);
  const sc = a.sc || 1;
  const s = Math.sin(cap);
  const c = Math.cos(cap);
  let r = profil[0] * sc;
  let pente = 0.3;
  for (let k = 0; k < 3; k++) {
    const enterre = sol && Number.isFinite(a.y) ? sol(a.x + s * (r + dos), a.z + c * (r + dos)) - a.y : 0;
    const ecorce = (y) => rayonEcorce(profil, (enterre + y) / sc) * sc;
    pente = Math.min(0.5, Math.max(0.1, Math.atan2(ecorce(0.15) - ecorce(0.55), 0.4)));
    // le dos touche l'écorce en un point au moins, sans jamais y entrer
    r = 0;
    for (let y = 0.1; y < 0.7; y += 0.1) r = Math.max(r, ecorce(y) + (y - 0.1) * Math.tan(pente));
  }
  r += dos + jambes;
  return { x: a.x + s * r, z: a.z + c * r, cap, pente };
}

/**
 * La meilleure place au pied des chênes `arbres` (déjà triés) : le premier arbre qui en a une.
 * M : { sol(x, z) → hauteur, libre(x, z) → rien n'arrête le joueur, vue(place) → note du cadrage (−Infinity : bouché) }
 */
export function choisirPlace(arbres, M, options) {
  for (const arbre of arbres) {
    let mieux = null;
    for (const cote of cotesDe(arbre)) {
      const p = placeDevant(arbre, cote, { ...options, sol: M.sol });
      p.y = M.sol(p.x, p.z);
      const d = options?.jambes ?? 0.32;
      const assise = M.sol(p.x - Math.sin(p.cap) * d, p.z - Math.cos(p.cap) * d);
      if (!Number.isFinite(p.y) || Math.abs(assise - p.y) > PENTE || !M.libre(p.x, p.z)) continue;
      p.assise = assise - p.y;
      p.note = M.vue(p);
      if (p.note > (mieux?.note ?? -Infinity)) mieux = p;
    }
    if (mieux) return { ...mieux, arbre };
  }
  return null;
}

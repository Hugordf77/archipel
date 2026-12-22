// Revers du golem : le joueur s'approche, il arme un bras en travers du torse (on a le temps de fuir), puis fauche au
// ras du sol vers le côté et l'envoie en l'air. Ici le déroulé, sans THREE : à l'instant t, où va la main et comment le
// corps l'accompagne. Golem.js en tire les angles. Angles autour de la verticale : 0 devant lui, + vers le côté du bras.
export const REVERS = {
  portee: 12.5, // m, du milieu du golem : il arme
  dos: 2.0, // rad : au-delà (dans son dos), il ne frappe pas
  elan: 1.15, // s : le bras se charge
  tenue: 0.22, // s : suspendu, la cible est verrouillée au début
  frappe: 0.24, // s jusqu'à l'impact
  suivi: 0.5, // s : le bras emporté par son poids
  retour: 1.5, // s
  repos: 3.5, // s avant de pouvoir recommencer
  souffle: 3.2, // m : au-delà de la main, le déplacement d'air suffit
  souffleHaut: 4.4, // m : et sous elle (pentes raides, où le bras ne descend pas jusqu'en bas)
  vol: 26, // m/s au sol
  envol: 25, // m/s vers le haut : une quinzaine de mètres
  ecart: 0.6, // rad : le départ n'est jamais deux fois le même, de part et d'autre du sens du bras
  degats: 4, // demi-cœurs : deux cœurs entiers
};
const R = REVERS;
export const IMPACT = R.elan + R.tenue + R.frappe;
export const FIN = IMPACT + R.suivi + R.retour;

const borne = (v, a, b) => Math.min(b, Math.max(a, v));
const lisse = (u) => u * u * (3 - 2 * u);

// main { ang, rayon, haut } (m, repère du fichier) ; tient : part du geste dans le bras (0 à 1) ; penche, lacetB (bassin),
// lacetT (torse), accroupi (m), avance (m, vers la cible), poing (0 à 1)
const NEUTRE = { ang: 0.9, rayon: 1.55, haut: 1.25, tient: 0, penche: 0, lacetB: 0, lacetT: 0, accroupi: 0, avance: 0, poing: 0 };
function cles(ang, rayon, bas) {
  const tourne = borne(ang - 0.6, -0.6, 1.25);
  return [
    [0, NEUTRE],
    [R.elan, { ang: -0.75, rayon: 1.2, haut: 2.55, tient: 1, penche: 0.06, lacetB: -0.16, lacetT: -0.62, accroupi: 0.14, avance: -0.12, poing: 1 }],
    [R.elan + R.tenue, { ang: -0.9, rayon: 1.15, haut: 2.65, tient: 1, penche: 0.03, lacetB: -0.2, lacetT: -0.72, accroupi: 0.2, avance: -0.16, poing: 1 }],
    [IMPACT, { ang, rayon, haut: 0.42 - bas, tient: 1, penche: 1.2 + 0.25 * bas, lacetB: tourne * 0.3, lacetT: tourne * 0.7, accroupi: 0.66 + 0.2 * Math.max(0, bas), avance: 0.2 + 0.1 * Math.max(0, bas), poing: 1 }],
    [IMPACT + R.suivi, { ang: ang + 1.0, rayon: 1.75, haut: 2.3, tient: 1, penche: 0.22, lacetB: tourne * 0.3 + 0.12, lacetT: tourne * 0.7 + 0.35, accroupi: 0.08, avance: 0.08, poing: 0.6 }],
    [FIN, NEUTRE],
  ];
}
// allure de chaque segment : élan qui se tend, frappe qui accélère, suivi qui s'épuise, retour posé
const ALLURES = [lisse, lisse, (u) => u ** 1.9, (u) => 1 - (1 - u) ** 2.4, lisse];

// bas : de combien la proie est sous les pieds du golem (repère du fichier)
export function poseRevers(t, ang, rayon, bas = 0) {
  const K = cles(ang, borne(rayon, 1.35, 1.95), bas);
  let i = 0;
  while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const u = ALLURES[i](borne((t - K[i][0]) / (K[i + 1][0] - K[i][0]), 0, 1));
  const o = {};
  for (const c in NEUTRE) o[c] = K[i][1][c] + (K[i + 1][1][c] - K[i][1][c]) * u;
  // la main plonge avant d'arriver et remonte après : elle fauche au lieu de piquer
  if (i === 2) o.haut = K[2][1].haut + (K[3][1].haut - K[2][1].haut) * borne(u * 1.35, 0, 1);
  return o;
}

// la main peut-elle toucher à l'instant t ?
export const tranchant = (t) => t > IMPACT - R.frappe * 0.55 && t < IMPACT + 0.14;

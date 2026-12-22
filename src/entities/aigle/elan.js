// Élan du piqué, en calcul pur : plonger charge de la vitesse, le redressement la rend d'un coup, puis elle s'use lentement.
// Remonter la dépense (elle devient de la hauteur), virer serré aussi. AirRide.js l'ajoute à la vitesse de vol.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const ELAN = {
  max: 58, // m/s en plus de la vitesse de vol (28, ou 52 en accélérant)
  plafond: 95, // m/s en tout : au-delà, le décor n'aurait pas le temps de se charger
  gain: 27, // m/s² en plein piqué
  coup: 0.3, // part gagnée au redressement
  coupMin: 12, // m/s : en dessous, un redressement ne claque pas
  usure: 0.13, // 1/s, à plat : la moitié reste après cinq secondes
  montee: 0.38, // 1/s de plus en montant
  virage: 0.3, // 1/s de plus, penché à fond
  garde: 5, // m : hauteur où l'oiseau rase le sol
  anticipe: 0.42, // s : il se redresse de lui-même, au dernier moment
  angle: 1.2, // rad : bec vers le sol, presque à la verticale
  chute: 36, // m/s vers le bas dès l'entrée du piqué ; l'élan s'y ajoute
  frein: 2, // 1/s : près du sol, il ne descend jamais plus vite que sa hauteur × frein
  fronde: 0.9, // s : après le redressement, il est lancé comme par une fronde
};

/** v : élan (m/s) ; pique : 0 à 1, plein piqué ; arme : le prochain redressement claque. */
export const creerElan = () => ({ v: 0, pique: 0, arme: false });

/**
 * Avance d'un pas. e : { pique (0 à 1), montee (0 à 1), roulis (rad), chute (m/s vers le bas) }. Rend la force du redressement (0 à 1) à
 * l'instant où il claque, sinon 0.
 */
export function pasElan(E, dt, e) {
  E.pique = e.pique;
  if (e.pique > 0.02) {
    // il faut vraiment descendre : pas d'élan en rasant le sol
    E.v += ELAN.gain * e.pique * clamp(e.chute / 14, 0, 1) * dt;
    if (e.pique > 0.7 && E.v > ELAN.coupMin) E.arme = true;
  }
  let claque = 0;
  if (E.arme && e.pique < 0.45) {
    E.arme = false;
    claque = clamp(E.v / ELAN.max, 0, 1);
    E.v *= 1 + ELAN.coup;
  }
  const perte = (1 - e.pique) * (ELAN.usure + ELAN.montee * e.montee + ELAN.virage * clamp(Math.abs(e.roulis) / 0.6, 0, 1));
  E.v = clamp(E.v * Math.exp(-perte * dt), 0, ELAN.max * (1 + ELAN.coup));
  if (E.v < 0.05) E.v = 0;
  return claque;
}

/** Vrille à l'entrée du piqué : un tour entier sur lui-même. t (s) depuis le début ; rend l'angle (rad), 0 quand c'est fini. */
export const VRILLE = { duree: 0.85, hauteur: 45 }; // s ; m au-dessus du sol, au moins
export function angleVrille(t) {
  const u = clamp(t / VRILLE.duree, 0, 1);
  return u >= 1 ? 0 : 2 * Math.PI * u * u * (3 - 2 * u);
}

/** Trop bas pour continuer à piquer : h (m au-dessus du sol), chute (m/s vers le bas). */
export const redresseSeul = (h, chute) => h < ELAN.garde + Math.max(0, chute) * ELAN.anticipe;

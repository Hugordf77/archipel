// La force d'un coup d'épée qui porte, d'un seul endroit : arrêt sur image des deux corps (s), secousse (m), champ qui se resserre
// (degrés), poussée de la caméra dans le sens de la lame. Quatre coups, quatre forces : chacun pèse plus que le précédent, et le
// quatrième les écrase tous. Partagé par le jeu et le simulateur de duels.
// diagonal, latéral, inverse, ample, sauté
export const CHOC_EPEE = [
  { gel: 0.04, secousse: 0.04, champ: 0, pousse: 0.02 },
  { gel: 0.05, secousse: 0.06, champ: 0.8, pousse: 0.03 },
  { gel: 0.065, secousse: 0.09, champ: 2, pousse: 0.05 },
  { gel: 0.1, secousse: 0.2, champ: 4.5, pousse: 0.12 },
  { gel: 0.11, secousse: 0.24, champ: 5, pousse: 0.14 },
];
// la lame glisse sur lui : l'acier sonne, rien ne s'enfonce
const GLISSE = { gel: 0.035, secousse: 0.03, champ: 0, pousse: 0.02 };

// reponse : ce qu'en dit l'ennemi (Buffle.recevoir) ; 'tient' : il ne bronche pas
export const chocEpee = (coup = 1, reponse = null) => (reponse === 'tient' ? GLISSE : CHOC_EPEE[Math.min(CHOC_EPEE.length, Math.max(1, coup)) - 1]);

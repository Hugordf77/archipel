// DISTANCE D'AFFICHAGE (17/12/2026, demande de l'utilisateur : « étendre la distance d'affichage, mais brouillée,
// sans que ça consomme »). Réglages communs de la vue étendue, en mètres. Données pures (ni Three.js ni rendu).
//
// Ce qui la rend légère : au loin, un relief à pas double (IslandManager), des chênes réduits à quelques cartes
// (Chenes), et des matières qui ne calculent plus les motifs plus fins qu'un pixel (terrain et mer) ; un flou
// progressif (Pipeline.rendreFlou, shaders/flouLointain.js) cache ces allègements.
export const VUE = {
  plan: 7600, // plan lointain de la caméra : d'une côte de l'archipel (6 × 4 km) à l'autre
  brume: 5200, // brouillard entier
  mer: 7000, // rayon du disque de l'océan
  decor: 5900, // premier anneau des reliefs factices (lointain.js) : derrière les vraies îles
  flou: [320, 3000], // début et plein effet du flou
};

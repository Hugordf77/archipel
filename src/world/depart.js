// Départ de la partie (08/12/2026) : devant l'entrée sud de la ville du Plateau venté. La petite île où l'on
// commençait, en (0, 0), n'existe plus. Données pures (ni Three.js ni rendu) : lues par la sauvegarde, la
// navigation, la carte et les tests. Coordonnées absolues en mètres, nord = −Z ; cap : 0 vers +Z.

// où commence une nouvelle partie, face à la ville ; vue : caméra d'arrivée, assez basse pour montrer la ville
export const DEPART = { x: 0, z: -718, cap: Math.PI, vue: { yaw: 0, pitch: 0.26 } };

// repère de la ville (boussole, carte)
export const VILLE = { x: 8, z: -780, nom: 'La ville' };

// mobilier du départ, posé au sol quand l'île est chargée (world/PlaceDepart.js) ; rot autour de y
export const MOBILIER = {
  echoppe: { x: 15, z: -719.5, rot: 0 },
  hibou: { x: -6, z: -723, rot: 0.7 },
  miroir: { x: 11, z: -714.5, rot: -1.3 },
  banc: { x: -8, z: -714.5, rot: 2.2 },
  panneau: { x: 7.4, z: -724.5, rot: 0 },
  lanternes: [[3.2, -724.5], [10.6, -719], [-11, -719]],
};

// golem de pierre (entities/golem/Golem.js), gardien de la ville, sur le replat à gauche de l'entrée sud ; face
// au sud, un peu tourné vers le départ ; hauteur en mètres (les maisons en font 7 à 9)
export const GOLEM = { x: -19, z: -742, rot: 0.4, hauteur: 18 };
// sa ronde (entities/golem/marche.js) : boucle fermée dans la plaine à l'ouest du départ, [x, z] dans le sens de la marche ;
// haltes : part de la ronde (0 à 1) et durée (s). Aucun chêne à moins de 16 m (scripts/modeles/chene/planter.mjs)
export const RONDE_GOLEM = {
  points: [[-25, -730], [-34, -745], [-46, -752], [-59, -748], [-68, -736], [-73, -717], [-71, -698], [-62, -683], [-50, -676], [-37, -680], [-28, -692], [-23, -711]],
  haltes: [{ part: 0, duree: 9 }, { part: 0.5, duree: 12 }],
};

// guerrier buffle (entities/buffle/Buffle.js), premier ennemi : son camp, dans la plaine ; rayon de sa garde (m)
export const BUFFLE_CAMP = { x: 70, z: -650, rot: 2.6, rayon: 9 };

// port du joueur, sur la plage sud de la Grande Île : ponton (STR-002, le long de z), mouillage du bateau.
// Les zones des bateaux (BOATS.zone) et le rappel de tempête se mesurent d'ici
export const PORT = {
  x: -8,
  z: -127,
  ponton: { x: -8, z0: -147, z1: -127, w: 2.4, h: 0.86 },
  bateau: { x: -5.6, z: -128.6, cap: 0 },
  lanternes: [[-7, -127.4, 0.86], [-9.8, -148.4]],
  // où la mer dépose les trésors du jour (gameplay/collectibles.js)
  plage: { x0: -60, x1: 48, z0: -192, z1: -134 },
};

// distance au port (m)
export const distancePort = (x, z) => Math.hypot(x - PORT.x, z - PORT.z);

// Ancienne île de départ, pour les sauvegardes d'avant : elle tenait, hauts-fonds compris, dans ce rayon
// autour de (0, 0)
export const ANCIENNE_ILE = { x: 0, z: 0, rayon: 64 };
export const surAncienneIle = (x, z) => Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x - ANCIENNE_ILE.x, z - ANCIENNE_ILE.z) < ANCIENNE_ILE.rayon;

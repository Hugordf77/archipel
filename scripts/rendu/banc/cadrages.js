// Cadrages fixes et nommés du banc de rendu (scripts/rendu/banc/banc.js). Coordonnées absolues du monde
// (mètres) ; le banc retire l'origine courante du monde, lue dans le jeu (__ile.U.uWorldOffset).
//   joueur : [x, z] où le joueur est posé (charge les îles, l'herbe et les niveaux de détail autour)
//   cam, vise : position de la caméra et point visé ; vise peut être remplacé par visee: 'soleil'
//     (caméra tournée vers l'astre) ou 'dos-soleil' (astre dans le dos), avec distance et pente
//   perso : cadrage centré sur le personnage (yaw relatif à son orientation, 0 = de face)
//   sol: true : hauteurs de cam et vise comptées depuis le sol sous chacun (relief chargé)
//   heure : heure figée ; exige : seuils de rejet automatique d'une capture vide (parts de l'image) :
//     decor (tout sauf ciel et mer), herbe (brins d'herbe), ecart (écart type de la luminance)
export const CADRAGES = {
  gameplay: {
    titre: 'Vue de jeu, Grande Île',
    joueur: [-100, -400], cam: [-100, 31.07, -361.79], vise: [-100, 14.31, -419.4],
    heure: 10, exige: { decor: 0.45, herbe: 0.04, ecart: 0.05 },
  },
  'face-soleil': {
    titre: 'Soleil dans le dos, sujets éclairés de face',
    joueur: [-100, -400], cam: [-100, 14, -400], sol: true, visee: 'dos-soleil', distance: 60, pente: -0.22,
    heure: 15.5, exige: { decor: 0.45, herbe: 0.03, ecart: 0.05 },
  },
  'contre-jour': {
    titre: 'Contre-jour, soleil bas devant la caméra',
    joueur: [-100, -400], cam: [-100, 22, -380], visee: 'soleil', distance: 60, pente: -0.12,
    heure: 17.6, exige: { decor: 0.3, herbe: 0.01, ecart: 0.04 },
  },
  foret: {
    titre: 'Forêt des souvenirs vue du coteau',
    joueur: [-700, -1490], cam: [-706, 1.8, -1476], vise: [-690, 2.6, -1510], sol: true,
    heure: 11, exige: { decor: 0.5, herbe: 0.0, ecart: 0.05 },
  },
  montagnes: {
    titre: 'Sommet givré depuis le sud, à 520 m',
    joueur: [-280, -1340], cam: [-262, 22, -1330], vise: [-280, -40, -1860], sol: true,
    heure: 9, exige: { decor: 0.4, herbe: 0.0, ecart: 0.04 },
  },
  nuit: {
    titre: 'Nuit au départ, devant la ville',
    joueur: [0, -718], cam: [0, 4.5, -704], vise: [2, 5, -750], sol: true,
    heure: 23, exige: { decor: 0.45, herbe: 0.02, ecart: 0.02 },
  },
  personnage: {
    titre: 'Personnage de trois quarts',
    perso: { at: [0, -718, 0.6], yaw: -0.7, dist: 2.9, pitch: 0.12, ty: 0.2 },
    heure: 11, exige: { decor: 0.5, herbe: 0.0, ecart: 0.05 },
  },
  // ajoutés pour le rendu réaliste (28/11/2026) : la mer au premier plan, puis un coucher de soleil sur la mer
  // (la mer et le ciel écrivent l'identifiant 0 : peu de « décor » exigé)
  mer: {
    titre: 'La mer au sud de la Grande Île (caméra au-dessus de l’eau), la côte au fond',
    joueur: [-8, -150], cam: [4, 4, -32], vise: [-30, 2, -220],
    heure: 11, exige: { decor: 0.06, herbe: 0.0, ecart: 0.03 },
  },
  coucher: {
    titre: 'Coucher de soleil sur la mer, depuis le port',
    joueur: [-8, -150], cam: [-12, 3.2, -118], visee: 'soleil', distance: 60, pente: -0.07,
    heure: 19, exige: { decor: 0.04, herbe: 0.0, ecart: 0.02 },
  },
  // ajoutés pour le chantier des falaises (28/11/2026) : la paroi sud du Sommet givré de près (pied à 100 m,
  // crête à 171 m), puis le massif vu en vol (joueur sous la caméra : les tuiles au mètre suivent le joueur)
  paroi: {
    titre: 'Paroi sud du Sommet givré, à 40 m',
    joueur: [-325, -1663], cam: [-327, 103.5, -1660], vise: [-300, 132, -1702],
    heure: 10, exige: { decor: 0.5, herbe: 0.0, ecart: 0.03 },
  },
  avion: {
    titre: 'Sommet givré vu en vol, à 380 m',
    joueur: [-120, -1250], cam: [-120, 380, -1250], vise: [-280, 140, -1820],
    heure: 10, exige: { decor: 0.3, herbe: 0.0, ecart: 0.03 },
  },
  // bourg du Plateau venté (06/12/2026) : place, maisons à colombages, moulins ; couleurs des enduits, des
  // toits et de la peau, reflets des vitres et du métal
  bourg: {
    titre: 'Place du bourg, Plateau venté',
    joueur: [10.6, -750.2], cam: [13, 29.5, -733], vise: [4, 24.5, -790],
    heure: 11, exige: { decor: 0.5, herbe: 0.0, ecart: 0.05 },
  },
  // façade du manoir BAT-024 sur la place (06/12/2026) : enduits, pierre, verre ancien, lierre
  facade: {
    titre: 'Façade du manoir aux tourelles, bourg',
    joueur: [10.6, -750.2], cam: [7, 24.6, -750], vise: [-5, 26.5, -762],
    heure: 11, exige: { decor: 0.5, herbe: 0.0, ecart: 0.05 },
  },
  // lampadaire STR-028 en contre-jour d'après-midi (06/12/2026) : fonte et laiton métalliques
  lampe: {
    titre: 'Lampadaire de la place, après-midi',
    joueur: [10.6, -750.2], cam: [4.2, 24.0, -765.2], vise: [1.16, 24.9, -768.4],
    heure: 16, exige: { decor: 0.3, herbe: 0.0, ecart: 0.03 },
  },
  // ruelle du bourg (06/12/2026) : habillage des bourgs (world/decor/Habillage.js), corde à fanions entre
  // deux maisons, lierre, jardinières, rigole d'eau
  ruelle: {
    titre: 'Ruelle habillée du bourg : fanions, lierre, rigole',
    joueur: [-15, -806], cam: [-15.5, 24.2, -806], vise: [-15, 26.4, -824],
    heure: 11, exige: { decor: 0.5, herbe: 0.0, ecart: 0.05 },
  },
};

export const NOMS = Object.keys(CADRAGES);

// point visé d'un cadrage tourné vers l'astre (ou à l'opposé) : direction horizontale du soleil, pente
// donnée (radians, négative = vers le bas)
export function viseeSoleil(c, sunDir, cam = c.cam) {
  const k = c.visee === 'soleil' ? 1 : -1;
  const h = Math.hypot(sunDir[0], sunDir[2]) || 1;
  const dx = (sunDir[0] / h) * k;
  const dz = (sunDir[2] / h) * k;
  const d = c.distance || 60;
  return [cam[0] + dx * d, cam[1] + Math.tan(c.pente || 0) * d, cam[2] + dz * d];
}

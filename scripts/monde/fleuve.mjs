// Plan du fleuve et des massifs qui le bordent (22/12/2026, demande de l'utilisateur : « vers le fleuve […] chaînes de
// montagnes très impressionnantes »). Données lues par montagnes.mjs. Mètres absolus, nord = −Z.

// région sculptée [x0, z0, x1, z1], au pas de 4 m
export const REGION = [-1500, -900, 1900, 1200];

// axe du fleuve, du port vers l'est : [x, z, demi-largeur]. À l'ouest, le bras d'origine est déjà assez large
export const FLEUVE = [[-420, -95, 80], [-200, -60, 92], [0, -48, 96], [180, -48, 96], [360, -66, 98], [600, -112, 104], [820, -186, 122], [960, -248, 128], [1120, -345, 112], [1300, -468, 104], [1480, -585, 100]];

// embouchures des deux rivières de l'est, que les terres neuves avaient enfermées
export const ESTUAIRES = [
  [[372, -366, 14], [398, -260, 24], [384, -140, 36]],
  [[648, -548, 12], [694, -430, 22], [728, -250, 38]],
];

// rive sud : une seule terre, sans les trous ni les baies laissés par les essais (x, z)
export const RIVE_SUD = [
  [-1090, -110], [-930, 20], [-620, 70], [-340, 72], [-120, 92], [80, 100], [300, 88], [520, 62], [700, 34], [830, 60], [900, 170], [1080, 262], [1340, 290], [1560, 380],
  [1690, 560], [1660, 780], [1440, 900], [1040, 940], [640, 975], [260, 1000], [-90, 965], [-380, 915], [-700, 905], [-1010, 985], [-1330, 960], [-1530, 830], [-1545, 620], [-1400, 330], [-1240, 40],
];

// massifs : contour du soulèvement et sommets [x, z, hauteur (m), rayon (m)] ; pied (m) : largeur
// du piémont ; socle (m) et fondu (m) : exhaussement du cœur du massif. Les rivières y gardent leurs vallées
export const MASSIFS = [
  {
    id: 'grande-chaine', nom: 'La Grande Chaîne', socle: 190, fondu: 390, pied: 190,
    contour: [[-930, 500], [-760, 440], [-480, 420], [-300, 300], [-240, 190], [-60, 165], [160, 170], [400, 160], [620, 150], [780, 230], [830, 420], [810, 640], [840, 800], [700, 885], [420, 905], [160, 920], [-120, 880], [-420, 840], [-700, 790], [-900, 680]],
    sommets: [[-640, 610, 330, 170], [-390, 640, 410, 180], [-110, 490, 520, 210], [110, 640, 440, 180], [300, 450, 560, 210], [540, 620, 450, 190], [640, 390, 380, 170]],
  },
  {
    id: 'aiguilles-du-couchant', nom: 'Les Aiguilles du Couchant', socle: 120, fondu: 170, pied: 90,
    contour: [[-860, -680], [-760, -745], [-600, -690], [-420, -580], [-310, -530], [-250, -430], [-255, -310], [-330, -240], [-500, -262], [-620, -320], [-740, -440], [-830, -580]],
    sommets: [[-720, -590, 270, 130], [-450, -400, 310, 140], [-340, -400, 230, 110]],
  },
  {
    id: 'cimes-de-l-aube', nom: 'Les Cimes de l’Aube', socle: 120, fondu: 170, pied: 90,
    contour: [[415, -480], [520, -560], [640, -590], [760, -620], [900, -690], [1060, -700], [1200, -640], [1170, -500], [1000, -400], [860, -325], [740, -285], [560, -225], [430, -225], [412, -340]],
    sommets: [[500, -430, 220, 110], [860, -490, 320, 150], [1030, -560, 270, 140]],
  },
];

// terrains plats gardés dans la montagne [x, z, rayon plat, largeur du raccord] : bâtiments de l'utilisateur
export const REPLATS = [[591, -405, 26, 40], [598, -553, 26, 40], [564, -282, 24, 40]];

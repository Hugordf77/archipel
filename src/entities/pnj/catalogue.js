// PNJ : palettes de la DA et catalogue des pièces (noms, emplacements, options). Module pur (ni THREE ni
// DOM) : le génome (genome.js) le lit pour tirer et valider ; les dessins vivent dans src/models/pnj/
// (une fonction par clé, mêmes clés : tests/pnj.test.js le vérifie).
//
// Couleurs : palette pastel chaude de docs/DA.md, jamais de noir (le plus sombre reste l'encre des yeux,
// #3d3049). Les génomes stockent les couleurs en hexadécimal : une couleur retirée d'ici rend invalides les
// génomes qui la portent (validerGenome) ; on n'en retire donc jamais, on en ajoute.

// Carnations : les six du héros (entities/character/avatar.js, SKINS), plus deux intermédiaires
export const CARNATIONS = ['#fde3cf', '#f6cfae', '#e8b48c', '#d9a179', '#c98d63', '#b07a52', '#9c6644', '#6e4530'];

// Cheveux : du brun nuit au blanc ; les aînés tirent surtout les trois derniers (poivre et sel, gris, blanc)
export const CHEVEUX = {
  'brun nuit': '#463842', brun: '#5a3d36', châtain: '#8a5a3c', roux: '#c46a3f', cuivre: '#d98a52',
  'blond miel': '#e0b56a', 'blond paille': '#efd596', 'poivre et sel': '#a79c9f', gris: '#c9c0c2', blanc: '#f3eee8',
};

// Iris : une teinte de base par nom ; le dessin (entities/pnj/visage.js) en tire le dégradé (haut foncé
// vers l'encre, bas clair vers la crème)
export const IRIS = {
  noisette: '#a07444', "vert d'eau": '#7cc0b0', ambre: '#d39a3e', lilas: '#a88fd0', 'brun chaud': '#8a5634',
  'gris-bleu': '#7f97b0', brun: '#6e4a36', prune: '#8a5a7f', 'acier doux': '#8ea2b4', turquoise: '#3fb5b0',
  miel: '#c99a4e', gris: '#9a9aa4', 'bleu pâle': '#9cc4e4', 'vert mousse': '#7f9c5a', 'violet nuit': '#5f4f8f', bleu: '#5b8fd0',
};

// Tissus : une palette par île (vestiaire), toutes pastel et chaudes ; TISSUS les réunit (validation)
export const TISSUS_ILE = {
  cote: { corail: '#e8705f', sable: '#ead6b0', menthe: '#7cc8b0', ciel: '#9cc8ec', beurre: '#f6d78a', marine: '#5b7fc4', crème: '#f6ead2', rose: '#ef9bb5' },
  plateau: { sauge: '#6aa898', moutarde: '#e0a93b', brique: '#d4574a', ocre: '#c98f5f', lin: '#e6d4bd', olive: '#9aa86a', 'cuir clair': '#c9a27a', crème: '#f6ead2' },
  sommet: { 'bleu ciel': '#9cc8ec', lilas: '#c7b2e6', ardoise: '#4d4766', neige: '#f4f1ea', 'gris-bleu': '#8ea2b4', 'rose poudré': '#e9b7b9', 'bleu nuit': '#5b6fa8', crème: '#f6ead2' },
  englouti: { écaille: '#6ec3a8', nacre: '#efe6dc', lagon: '#5aa6c8', algue: '#6f9a7a', corail: '#e8705f', sable: '#ead6b0', 'perle lilas': '#c9b8d8', turquoise: '#4fb8b0' },
};
// couleurs communes à toutes les îles (cuirs, laines, bois, métaux des accessoires) : jamais tirées comme
// couleur principale d'un vêtement, mais permises partout
export const TISSUS_COMMUNS = { cuir: '#9c6644', 'cuir miel': '#b98a5a', laine: '#efe3cf', bois: '#c98f5f', laiton: '#f2c14e', 'gris doux': '#b8b0b4', blanc: '#fff8ee', 'violet doux': '#8a5a8f' };
export const TISSUS = Object.assign({}, ...Object.values(TISSUS_ILE), TISSUS_COMMUNS);
export const COULEURS_TISSU = new Set(Object.values(TISSUS));

export const ILES = { cote: 'Côte aux villages', plateau: 'Plateau venté', sommet: 'Sommet givré', englouti: 'Village englouti' };
export const AGES = { enfant: 'Enfant', ado: 'Adolescent', adulte: 'Adulte', aine: 'Aîné' };
export const CORPULENCES = { fine: 'Fine', moyenne: 'Moyenne', ronde: 'Ronde', trapue: 'Trapue' };
export const FORMES_YEUX = { amande: 'En amande', ronds: 'Ronds', tombants: 'Tombants', rieurs: 'Rieurs', miclos: 'Mi-clos' };
export const SOURCILS = { fins: 'Fins', droits: 'Droits', arques: 'Arqués', epais: 'Épais', broussailleux: 'Broussailleux' };
export const BOUCHES = { sourire: 'Sourire', petite: 'Petite', large: 'Large sourire', moue: 'Moue', rieuse: 'Rieuse' };
export const BARBES = { aucune: 'Aucune', courte: 'Courte', pleine: 'Pleine', longue: 'Longue', moustache: 'Moustache' };

// Pièces : clé → { nom, options : { option: [valeurs permises] } }, rangées par famille. La première valeur
// d'une option est sa valeur par défaut. Tenue en couches : haut + bas, ou robe (qui remplace les deux) ;
// puis chaussures, couvre-chef et accessoires (main, visage), facultatifs.
export const PIECES = {
  coupe: {
    court: { nom: 'Courte en épis' },
    carre: { nom: 'Carré' },
    queue: { nom: 'Queue de cheval' },
    chignon: { nom: 'Chignon' },
    boucles: { nom: 'Boucles' },
    longs: { nom: 'Longs lâchés' },
  },
  haut: {
    tshirt: { nom: 'T-shirt' },
    chemise: { nom: 'Chemise', options: { manches: ['longues', 'roulees'], torchon: [false, true] } },
    mariniere: { nom: 'Marinière' },
    gilet: { nom: 'Gilet', options: { garniture: ['aucune', 'couturiere', 'chale'] } },
    blouson: { nom: 'Blouson' },
    manteau: { nom: 'Manteau', options: { cape: [false, true], etoiles: [false, true] } },
    cire: { nom: 'Ciré' },
    tablier: { nom: 'Tablier', options: { matiere: ['toile', 'cuir'] } },
  },
  bas: {
    pantalon: { nom: 'Pantalon' },
    pantalon_roule: { nom: 'Pantalon roulé' },
    short: { nom: 'Short' },
    salopette: { nom: 'Salopette' },
    jupe: { nom: 'Jupe' },
    jupe_longue: { nom: 'Jupe longue' },
  },
  robe: {
    robe: { nom: 'Robe simple' },
    robe_longue: { nom: 'Robe longue' },
    robe_tablier: { nom: 'Robe à tablier' },
    combinaison: { nom: 'Combinaison', options: { ecailles: [false, true] } },
  },
  chaussures: {
    bottines: { nom: 'Bottines' },
    sabots: { nom: 'Sabots' },
    sandales: { nom: 'Sandales' },
    bottes: { nom: 'Bottes' },
    espadrilles: { nom: 'Espadrilles' },
    souliers: { nom: 'Souliers à boucle' },
  },
  couvreChef: {
    bob: { nom: 'Bob' },
    toque: { nom: 'Toque' },
    bonnet: { nom: 'Bonnet', options: { motif: ['uni', 'raye'] } },
    chapeau: { nom: 'Chapeau de paille', options: { fleuri: [false, true] } },
    casquette: { nom: 'Casquette', options: { grande: [false, true] } },
    foulard: { nom: 'Foulard' },
  },
  // accessoires : tenus en main (emplacement « main ») ou portés au visage (« visage »)
  accessoire: {
    cerf_volant: { nom: 'Cerf-volant', emplacement: 'main' },
    seau: { nom: 'Seau', emplacement: 'main' },
    panier: { nom: 'Panier', emplacement: 'main', options: { contenu: ['fleurs', 'coquillages', 'pains'] } },
    baton: { nom: 'Bâton', emplacement: 'main', options: { forme: ['berger', 'canne'] } },
    lanterne: { nom: 'Lanterne', emplacement: 'main' },
    arrosoir: { nom: 'Arrosoir', emplacement: 'main' },
    outil: { nom: 'Objet porté', emplacement: 'main', options: { forme: ['marteau', 'balance', 'lunette', 'sac'] } },
    visage: { nom: 'Objet du visage', emplacement: 'visage', options: { forme: ['lunettes', 'aviateur', 'pipe'] } },
  },
};
// emplacement de la tenue → famille de pièces
export const COUCHES = { haut: 'haut', bas: 'bas', robe: 'robe', chaussures: 'chaussures', couvreChef: 'couvreChef', main: 'accessoire', visage: 'accessoire' };

export const METIERS = {
  villageois: 'Villageois', ecolier: 'Écolier', pecheur: 'Pêcheur', boulanger: 'Boulanger', forgeron: 'Forgeron',
  couturier: 'Couturier', garde: 'Garde', berger: 'Berger', plongeur: 'Plongeur', aubergiste: 'Aubergiste',
  conteur: 'Conteur', meunier: 'Meunier', jardinier: 'Jardinier', navigateur: 'Navigateur', marchand: 'Marchand',
  messager: 'Messager', herboriste: 'Herboriste', astronome: 'Astronome', gardien: 'Gardien du phare',
  marin: 'Marin', apprenti: 'Apprenti',
};

// Vestiaire de chaque île : pièces tirées (avec leur poids) et métiers courants. Une pièce absente d'un
// vestiaire reste permise (un PNJ nommé peut venir d'ailleurs) : le vestiaire oriente le tirage.
export const VESTIAIRES = {
  cote: {
    haut: { tshirt: 3, mariniere: 4, chemise: 2, cire: 2, gilet: 1, tablier: 1 },
    bas: { pantalon_roule: 4, short: 3, salopette: 2, jupe: 2, pantalon: 1 },
    robe: { robe: 3, robe_tablier: 2 },
    chaussures: { espadrilles: 4, sandales: 3, bottes: 2, bottines: 1 },
    couvreChef: { bob: 3, casquette: 2, foulard: 2, chapeau: 1, bonnet: 1 },
    main: { seau: 3, panier: 3, cerf_volant: 2, lanterne: 1, outil: 1 },
    metiers: { pecheur: 4, marin: 3, marchand: 2, villageois: 4, aubergiste: 1, ecolier: 2 },
  },
  plateau: {
    haut: { chemise: 3, gilet: 3, blouson: 3, tablier: 2, tshirt: 1 },
    bas: { pantalon: 4, salopette: 2, jupe_longue: 2, short: 1 },
    robe: { robe_tablier: 3, robe_longue: 2, robe: 1 },
    chaussures: { bottines: 4, sabots: 3, souliers: 1 },
    couvreChef: { chapeau: 3, casquette: 2, bonnet: 2, foulard: 2 },
    main: { baton: 3, panier: 2, outil: 3, arrosoir: 2 },
    metiers: { berger: 3, meunier: 2, forgeron: 2, jardinier: 2, messager: 1, villageois: 4, apprenti: 1 },
  },
  sommet: {
    haut: { manteau: 4, gilet: 2, blouson: 2, chemise: 1 },
    bas: { pantalon: 4, jupe_longue: 2 },
    robe: { robe_longue: 3, robe: 1 },
    chaussures: { bottes: 4, bottines: 3, souliers: 2 },
    couvreChef: { bonnet: 4, foulard: 2, toque: 1 },
    main: { lanterne: 3, baton: 2, outil: 2 },
    metiers: { garde: 3, astronome: 1, conteur: 1, marchand: 2, villageois: 4 },
  },
  englouti: {
    haut: { tshirt: 2, cire: 3, mariniere: 2, chemise: 2 },
    bas: { short: 3, pantalon_roule: 3, jupe: 2 },
    robe: { combinaison: 4, robe: 2 },
    chaussures: { sandales: 4, espadrilles: 2, bottes: 2 },
    couvreChef: { bob: 2, foulard: 3, bonnet: 1 },
    main: { panier: 3, seau: 2, lanterne: 2 },
    metiers: { plongeur: 4, pecheur: 3, gardien: 1, villageois: 4 },
  },
};

// Bornes des nombres du génome (validerGenome, SCHEMA_GENOME)
export const BORNES = {
  taille: [0.94, 1.06], // facteur sur la taille de l'âge
  yeuxTaille: [0.9, 1.15],
  yeuxEcart: [-1, 1],
  rides: [0, 2],
  taches: [0, 2],
  joues: [0, 1],
  allure: [0.75, 1.2], // vitesse de marche (× celle de l'âge)
  bras: [0.6, 1.2], // ampleur du balancement des bras
  voute: [0, 1], // dos voûté (0 : droit)
};

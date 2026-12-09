// Noms et répliques des habitants (PNJ).
//
// Noms : les 20 PNJ nommés gardent le leur (nommes.js) ; les villageois tirés reçoivent un prénom du
// recueil PRENOMS, choisi sur la graine de leur génome (déterministe : même villageois, même nom), sans
// reprendre un nom déjà porté dans l'archipel (nomsVillageois).
//
// Répliques : une conversation = une salutation (selon l'heure) puis deux répliques, tirées de la fiche du
// PNJ nommé, de son métier et de son île. Chaque nouvelle conversation avec le même PNJ fait tourner les
// répliques (numéro de visite), pour qu'il ne répète pas toujours la même chose.
import { mulberry32, hashString } from '../../core/random.js';
import { METIERS } from '../../entities/pnj/catalogue.js';

export const PRENOMS = [
  'Adèle', 'Albin', 'Alix', 'Amandine', 'Anatole', 'Apolline', 'Arsène', 'Aurèle', 'Basile', 'Bérénice', 'Blanche',
  'Brune', 'Capucine', 'Célestin', 'Clémence', 'Côme', 'Daphné', 'Désiré', 'Éliane', 'Élie', 'Émile', 'Ernest',
  'Fanchon', 'Faustine', 'Félicie', 'Flore', 'Gabin', 'Gustave', 'Héloïse', 'Honorine', 'Isidore', 'Jasmin',
  'Joséphine', 'Jules', 'Juliette', 'Léonie', 'Lucien', 'Lou', 'Madeleine', 'Marcel', 'Margot', 'Marius',
  'Mathurin', 'Mélie', 'Nestor', 'Ninon', 'Octave', 'Olympe', 'Paulin', 'Pélagie', 'Philomène', 'Prosper',
  'Rémi', 'Romane', 'Salomé', 'Séraphin', 'Solange', 'Suzon', 'Théodore', 'Timothée', 'Ulysse', 'Valentin',
  'Victoire', 'Violette', 'Zélie', 'Zéphyr',
];

// prénoms des villageois (graines → prénoms), uniques et différents des noms déjà pris
export function nomsVillageois(graines, pris = []) {
  const deja = new Set(pris);
  return graines.map((g) => {
    const r = mulberry32((g >>> 0) ^ 0x2c1b3c6d);
    let i = Math.floor(r() * PRENOMS.length);
    for (let n = 0; n < PRENOMS.length && deja.has(PRENOMS[i]); n++) i = (i + 1) % PRENOMS.length;
    const nom = deja.has(PRENOMS[i]) ? `${PRENOMS[i]} ${deja.size}` : PRENOMS[i];
    deja.add(nom);
    return nom;
  });
}

// répliques propres aux PNJ nommés
const NOMMES = {
  Maëlle: ['Mon cerf-volant monte plus haut que les mouettes, regarde !', 'Quand le vent tourne, il faut courir contre lui. C\'est le secret.'],
  Tibo: ['J\'ai trouvé un crabe à six pattes. Enfin, il en avait huit avant.', 'Mon seau est plein de trésors : des galets, un bouchon, et un caillou qui chante.'],
  Noa: ['Une lettre pour le Plateau ? Je cours plus vite que le vent, même quand il souffle fort.', 'Mes lunettes d\'aviateur, c\'est pour le jour où je volerai sur la forteresse.'],
  Lise: ['Les fleurs du plateau ne poussent que face au vent. Elles ont du caractère.', 'Une infusion de bruyère, et le cœur se remet à l\'endroit.'],
  Ambroise: ['Le pain du matin sent le sel de la mer. C\'est la farine du moulin du plateau.', 'Reviens à l\'aube, la première fournée est toujours la meilleure.'],
  Sora: ['Le large a des humeurs. Ce matin, il était tendre.', 'Si tu prends la mer, garde toujours une île à l\'œil.'],
  Hector: ['Le fer, c\'est comme les gens : il faut le chauffer avant de le plier.', 'Si ton épée s\'émousse, passe à la forge. Je la remettrai d\'aplomb.'],
  Camille: ['Un ourlet de travers, et toute la journée penche.', 'Je couds les voiles des bateaux et les robes de fête. Les deux doivent prendre le vent.'],
  Inès: ['Le Sommet est sûr tant que je veille. Le givre, lui, ne demande pas la permission.', 'Couvre-toi bien : là-haut, le froid mord les oreilles.'],
  Baptiste: ['Mes moutons connaissent le chemin mieux que moi. Je les suis, surtout.', 'Le vent du plateau peigne la laine. Elle n\'est jamais aussi douce qu\'ici.'],
  Yuna: ['Sous l\'eau, le vieux village dort encore. On entend parfois sonner sa cloche.', 'Les coquillages gardent la voix des maisons englouties. Écoute.'],
  Oscar: ['Une soupe chaude et une place près du feu ? L\'auberge est toujours ouverte.', 'On raconte plus d\'histoires vraies à mes tables que dans tous les livres.'],
  Rosalie: ['Assieds-toi, que je te raconte l\'archipel du temps où il n\'avait pas encore de nom.', 'Chaque île est un souvenir que la mer n\'a pas voulu reprendre.'],
  Gaspard: ['Le moulin tourne depuis que je suis né. Je crois qu\'il me connaît.', 'Quand les ailes grincent, c\'est que l\'orage approche. Elles ne mentent jamais.'],
  Odette: ['Un jardin, c\'est de la patience avec de la terre autour.', 'Mes radis ont gagné le concours trois années de suite. Ne le répète pas, ça les rend fiers.'],
  Firmin: ['J\'ai fait le tour de l\'archipel avant que tes parents ne soient nés.', 'Les étoiles ne bougent pas, mon petit. C\'est nous qui nous perdons.'],
  Léon: ['Maître Hector m\'apprend à frapper juste. Pour l\'instant je frappe surtout mes doigts.', 'Un jour je forgerai une ancre si lourde que la mer elle-même s\'arrêtera.'],
  Mira: ['Cette nuit, une étoile filante est tombée derrière le Sommet. Je la cherche.', 'Ma lunette voit jusqu\'aux îles du ciel. Elles bougent, tu sais.'],
  Jeanne: ['Des fruits du jour, pesés juste ! Ma balance ne triche jamais.', 'Les potirons du plateau, cette année, ils sont gros comme des barques.'],
  Barnabé: ['Ma tunique a plus d\'hivers que toi, et ma barbe en a encore davantage.', 'Dans ma sacoche ? Des noix, une ficelle, et trois souvenirs que je prête volontiers.', 'La pièce au genou, c\'est le plateau qui me l\'a demandée. À force de le saluer de trop près.'],
  Guilhem: ['Je fais le tour du village chaque soir, une lanterne à la fois. Quand toutes les fenêtres sont allumées, je peux dormir.', 'Les enfants disent que je les protège. Entre nous, ce sont eux qui me donnent du courage.', 'Ce petit cheval ? Je l\'ai taillé dans un vieux pommier. J\'en fais un pour chaque enfant d\'ici, et celui-là attend le prochain.'],
  Anselme: ['Je garde le phare du village englouti. Même sous l\'eau, quelqu\'un doit veiller.', 'Ma lanterne a guidé plus de barques que je ne compte de rides.'],
};

// répliques par métier (villageois et PNJ nommés)
const PAR_METIER = {
  villageois: ['Belle journée pour flâner, non ?', 'On se connaît ? Tu as un air de famille avec quelqu\'un d\'ici.', 'Ici, tout le monde se dit bonjour. Même les mouettes.'],
  ecolier: ['La maîtresse dit que l\'archipel bouge un peu chaque année. Moi je l\'ai vu !', 'Tu veux jouer à chat ? Je suis très rapide.', 'J\'ai appris à compter les vagues. Après cent, je m\'endors.'],
  pecheur: ['Ça mord mieux à marée montante. Retiens bien ça.', 'Le plus gros poisson, c\'est toujours celui qui s\'est échappé.', 'Une bonne canne, de la patience, et un bout de pain pour toi.'],
  boulanger: ['Le levain, c\'est vivant. Faut lui parler gentiment.', 'Rien ne vaut une miche encore tiède.'],
  forgeron: ['Clang ! Pardon, l\'habitude.', 'Un bon outil dure plus longtemps que son maître.'],
  couturier: ['Ton habit a vécu de belles aventures, ça se voit aux coutures.', 'Un fil, une aiguille, et le monde se raccommode.'],
  garde: ['Tout est calme. Trop calme, peut-être.', 'Je veille sur le chemin. Passe en paix.', 'Les nuits sont longues, mais les étoiles tiennent compagnie.'],
  berger: ['Si tu vois un mouton perdu, dis-lui que je l\'attends.', 'Le vent sait toujours où sont mes bêtes.'],
  plongeur: ['Retenir son souffle, c\'est écouter la mer.', 'Il y a des rues entières sous l\'eau. Avec des pavés et tout.', 'Les poissons d\'ici sont curieux, comme toi.'],
  aubergiste: ['Une chambre ? Une soupe ? Une histoire ? J\'ai les trois.', 'Les voyageurs laissent toujours un peu d\'eux à mon comptoir.'],
  conteur: ['Il était une fois une île qui voulait voler…', 'Les meilleures histoires sont celles qu\'on n\'a pas encore vécues.'],
  meunier: ['La farine, c\'est du vent qui a travaillé.', 'Écoute tourner les ailes : c\'est la chanson du plateau.'],
  jardinier: ['Ne marche pas sur les semis, s\'il te plaît !', 'Le soleil, l\'eau, et un peu de bavardage : voilà le secret des fleurs.'],
  navigateur: ['Une carte, c\'est une promesse. La mer, elle, ne promet rien.', 'Au large, on apprend à écouter le silence.'],
  marchand: ['Tout est fait main, et à bon prix !', 'Reviens quand tu veux, je garde le meilleur pour les habitués.', 'Ce panier ? Tressé ce matin même.'],
  messager: ['Pas le temps, pas le temps ! Enfin… deux minutes, alors.', 'Je connais tous les raccourcis de l\'île. Presque tous.'],
  herboriste: ['Cette feuille soigne les rhumes. Celle-là, non : elle pique.', 'Les plantes d\'ici ont gardé des souvenirs de pluie.'],
  astronome: ['La nuit, l\'archipel ressemble à une carte du ciel posée sur l\'eau.', 'Tu as déjà compté les étoiles ? Moi j\'en suis à quatre mille.'],
  gardien: ['La lumière doit toujours briller. C\'est ma promesse.', 'Les barques me saluent en passant. Je leur réponds toujours.'],
  marin: ['Le vent tourne, il faudra bientôt reprendre la mer.', 'Un bon nœud vaut mieux qu\'une longue corde.', 'J\'ai vu des îles flotter dans les nuages. Si, si.'],
  apprenti: ['J\'apprends un métier. Lequel ? Tous, un peu.', 'Mon maître dit que je progresse. Il le dit en soupirant.'],
};

// un mot sur l'île où l'on vit
const PAR_ILE = {
  cote: ['La Côte aux villages, c\'est le meilleur endroit pour voir le soleil se coucher.', 'Les cloches du port sonnent quand un bateau revient.'],
  plateau: ['Ici, le vent ne s\'arrête jamais. On finit par l\'aimer.', 'Tu as vu le grand navire qui vole au-dessus du plateau ? Personne ne sait qui le mène.'],
  sommet: ['Le Sommet touche presque le ciel. Le château, lui, le touche pour de bon.', 'Le givre dessine des fougères sur les vitres, chaque matin.'],
  englouti: ['Le village englouti n\'est pas triste. Il rêve, voilà tout.', 'À marée basse, on aperçoit les toits du vieux bourg.'],
};

const salut = (heure) => {
  if (heure >= 5 && heure < 12) return 'Bonjour !';
  if (heure >= 12 && heure < 18) return 'Bonne après-midi !';
  if (heure >= 18 && heure < 22) return 'Bonsoir !';
  return 'Tu ne dors pas, toi non plus ?';
};

// libellé du métier (« Boulanger »)
export const metierDe = (genome) => genome?.titre || METIERS[genome?.metier] || METIERS.villageois;

// Répliques d'une conversation : [salutation, réplique, réplique]. visite : numéro de la conversation
// avec ce PNJ (0, 1, 2…), heure : heure du jeu.
export function repliques({ nom, genome }, { visite = 0, heure = 10 } = {}) {
  const propres = NOMMES[genome?.nom] || [];
  const metier = PAR_METIER[genome?.metier] || PAR_METIER.villageois;
  const ile = PAR_ILE[genome?.ile] || [];
  // réserve ordonnée, propre au PNJ : ses répliques d'abord, puis métier et île mêlés sur sa graine
  const r = mulberry32(hashString(`${nom}:${genome?.graine ?? 0}`));
  const autres = [...metier, ...ile];
  for (let i = autres.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [autres[i], autres[j]] = [autres[j], autres[i]];
  }
  const reserve = [...propres, ...autres];
  const n = reserve.length;
  const a = reserve[(visite * 2) % n];
  const b = reserve[(visite * 2 + 1) % n];
  const debut = visite === 0 ? `${salut(heure)} Je m'appelle ${nom}.` : `${salut(heure)} Te revoilà !`;
  return b && b !== a ? [debut, a, b] : [debut, a];
}

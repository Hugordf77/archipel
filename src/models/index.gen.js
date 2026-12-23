// Généré par « npm run modeles:index » (scripts/modeles/index.mjs) : ne pas modifier à la main.
// Une entrée par dossier de modèle : sa fiche (ou celles de sa famille), avec son fichier source.
import plantes_herbe from './plantes/herbe/index.js';
import rochers_blocs from './rochers/blocs/index.js';
import batiments_echoppe from './batiments/echoppe/index.js';
import batiments_manoir_beffroi from './batiments/manoir-beffroi/index.js';
import batiments_manoir_tourelles from './batiments/manoir-tourelles/index.js';
import batiments_moulin from './batiments/moulin/index.js';
import batiments_moulin_eau from './batiments/moulin-eau/index.js';
import batiments_moulin_tour from './batiments/moulin-tour/index.js';
import batiments_navire_coque from './batiments/navire-coque/index.js';
import batiments_navire_mat from './batiments/navire-mat/index.js';
import batiments_navire_moulin from './batiments/navire-moulin/index.js';
import ouvrages_mobilier_depart from './ouvrages/mobilier-depart/index.js';
import ouvrages_ponton from './ouvrages/ponton/index.js';
import monuments_chateau_sommet from './monuments/chateau-sommet/index.js';
import monuments_muret_effondre from './monuments/muret-effondre/index.js';
import monuments_ruines from './monuments/ruines/index.js';
import monuments_ruines_alternative from './monuments/ruines-alternative/index.js';
import bateaux_barque from './bateaux/barque/index.js';
import bateaux_dirigeable from './bateaux/dirigeable/index.js';
import bateaux_goelette from './bateaux/goelette/index.js';
import bateaux_radeau from './bateaux/radeau/index.js';
import bateaux_voilier from './bateaux/voilier/index.js';
import decor_ateliers from './decor/ateliers/index.js';
import decor_curiosites from './decor/curiosites/index.js';
import decor_jardin from './decor/jardin/index.js';
import objets_flotteur_peche from './objets/flotteur-peche/index.js';
import objets_tresors from './objets/tresors/index.js';
import animaux_cochon from './animaux/cochon/index.js';
import animaux_hibou from './animaux/hibou/index.js';
import animaux_mouton from './animaux/mouton/index.js';
import animaux_vache from './animaux/vache/index.js';
import personnage_accessoires from './personnage/accessoires/index.js';
import personnage_corps from './personnage/corps/index.js';
import personnage_coupes from './personnage/coupes/index.js';
import personnage_crayon from './personnage/crayon/index.js';
import personnage_outils from './personnage/outils/index.js';
import personnage_tenues from './personnage/tenues/index.js';
import pnj_guilhem from './pnj/guilhem/index.js';
import pnj_vieux_villageois from './pnj/vieux-villageois/index.js';

// source : fichier de la fiche ; physique : son physique.js, quand le dossier en a un
const avec = (f, source, physique) => (Array.isArray(f) ? f : [f]).map((m) => ({ source, ...(physique && { physique }), ...m }));

export const FICHES = [
  ...avec(plantes_herbe, 'src/models/plantes/herbe/index.js', 'src/models/plantes/herbe/physique.js'),
  ...avec(rochers_blocs, 'src/models/rochers/blocs/index.js', 'src/models/rochers/blocs/physique.js'),
  ...avec(batiments_echoppe, 'src/models/batiments/echoppe/index.js', 'src/models/batiments/echoppe/physique.js'),
  ...avec(batiments_manoir_beffroi, 'src/models/batiments/manoir-beffroi/index.js', 'src/models/batiments/manoir-beffroi/physique.js'),
  ...avec(batiments_manoir_tourelles, 'src/models/batiments/manoir-tourelles/index.js', 'src/models/batiments/manoir-tourelles/physique.js'),
  ...avec(batiments_moulin, 'src/models/batiments/moulin/index.js', 'src/models/batiments/moulin/physique.js'),
  ...avec(batiments_moulin_eau, 'src/models/batiments/moulin-eau/index.js', 'src/models/batiments/moulin-eau/physique.js'),
  ...avec(batiments_moulin_tour, 'src/models/batiments/moulin-tour/index.js', 'src/models/batiments/moulin-tour/physique.js'),
  ...avec(batiments_navire_coque, 'src/models/batiments/navire-coque/index.js', 'src/models/batiments/navire-coque/physique.js'),
  ...avec(batiments_navire_mat, 'src/models/batiments/navire-mat/index.js', 'src/models/batiments/navire-mat/physique.js'),
  ...avec(batiments_navire_moulin, 'src/models/batiments/navire-moulin/index.js', 'src/models/batiments/navire-moulin/physique.js'),
  ...avec(ouvrages_mobilier_depart, 'src/models/ouvrages/mobilier-depart/index.js', 'src/models/ouvrages/mobilier-depart/physique.js'),
  ...avec(ouvrages_ponton, 'src/models/ouvrages/ponton/index.js', 'src/models/ouvrages/ponton/physique.js'),
  ...avec(monuments_chateau_sommet, 'src/models/monuments/chateau-sommet/index.js', 'src/models/monuments/chateau-sommet/physique.js'),
  ...avec(monuments_muret_effondre, 'src/models/monuments/muret-effondre/index.js', 'src/models/monuments/muret-effondre/physique.js'),
  ...avec(monuments_ruines, 'src/models/monuments/ruines/index.js', 'src/models/monuments/ruines/physique.js'),
  ...avec(monuments_ruines_alternative, 'src/models/monuments/ruines-alternative/index.js', 'src/models/monuments/ruines-alternative/physique.js'),
  ...avec(bateaux_barque, 'src/models/bateaux/barque/index.js'),
  ...avec(bateaux_dirigeable, 'src/models/bateaux/dirigeable/index.js', 'src/models/bateaux/dirigeable/physique.js'),
  ...avec(bateaux_goelette, 'src/models/bateaux/goelette/index.js'),
  ...avec(bateaux_radeau, 'src/models/bateaux/radeau/index.js'),
  ...avec(bateaux_voilier, 'src/models/bateaux/voilier/index.js'),
  ...avec(decor_ateliers, 'src/models/decor/ateliers/index.js', 'src/models/decor/ateliers/physique.js'),
  ...avec(decor_curiosites, 'src/models/decor/curiosites/index.js', 'src/models/decor/curiosites/physique.js'),
  ...avec(decor_jardin, 'src/models/decor/jardin/index.js', 'src/models/decor/jardin/physique.js'),
  ...avec(objets_flotteur_peche, 'src/models/objets/flotteur-peche/index.js'),
  ...avec(objets_tresors, 'src/models/objets/tresors/index.js'),
  ...avec(animaux_cochon, 'src/models/animaux/cochon/index.js'),
  ...avec(animaux_hibou, 'src/models/animaux/hibou/index.js'),
  ...avec(animaux_mouton, 'src/models/animaux/mouton/index.js'),
  ...avec(animaux_vache, 'src/models/animaux/vache/index.js'),
  ...avec(personnage_accessoires, 'src/models/personnage/accessoires/index.js'),
  ...avec(personnage_corps, 'src/models/personnage/corps/index.js'),
  ...avec(personnage_coupes, 'src/models/personnage/coupes/index.js'),
  ...avec(personnage_crayon, 'src/models/personnage/crayon/index.js'),
  ...avec(personnage_outils, 'src/models/personnage/outils/index.js'),
  ...avec(personnage_tenues, 'src/models/personnage/tenues/index.js'),
  ...avec(pnj_guilhem, 'src/models/pnj/guilhem/index.js'),
  ...avec(pnj_vieux_villageois, 'src/models/pnj/vieux-villageois/index.js'),
];

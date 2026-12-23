# Ménage du catalogue (23/12/2026)

Demande de l'utilisateur : « supprime je pense tout les anciens objet pas du tout realiste du catalogue on va tout refaire mais les trucs
realiste qu'on a fait depuis quelque semaine garde », puis « touche pas aux manoirs, moulin et ruines, les autres tu peux supprimer ».

**Retiré : 207 modèles, 100 dossiers.** Restent 82 modèles, dont la géométrie n'a pas changé.

## Récupérer un modèle

Tout est dans git, au commit `0df472a` (poussé). Un dossier :

```bash
git checkout 0df472a -- src/models/arbres/arbre-pompon
```

Puis `npm run modeles:index`, et remettre son type dans la table qui le construit (`src/models/vegetation.js`, `lieux.js`, `animaux/index.js`
ou `objets/index.js`) ; pour une plante, l'ôter de `SANS_MODELE` (`src/world/islands/gen/kinds.js`).

## Rangé ici

- `references/` : sept images de référence des bâtiments retirés, pour les refaire.
- `poses-retirees.json` : 21 objets que l'utilisateur avait posés en mode Création (remparts, tours, filons…).
- `notes-retirees.json` : notes du catalogue des modèles retirés.

## Ce qui change dans le jeu

- Les espèces gardent leur numéro (`KINDS`, sauvegardes) mais ne sont plus dessinées tant qu'elles n'ont pas de nouveau modèle.
- Plus de bois à récolter sur les arbres, plus de pousse à planter (elle reste dans le sac).
- Mode Création : plus de murs ni de remparts à poser. L'outil dort et se réveillera avec de nouveaux modèles.
- Plus de navire volant ni d'animaux ou d'éléments marins anciens ; page `pnj.html` retirée (noms et répliques des habitants gardés).
- Le muret effondré est gardé (ruine) ; menhir, cercle de pierres et arche basse sont retirés.
- Le dirigeable (NAV-012) est gardé en attendant l'avis de l'utilisateur : deux volent dans le ciel (`src/world/ciel/Dirigeables.js`).

## Dossiers retirés (sous `src/models/`)

| Dossier | Modèles |
| --- | --- |
| `arbres/arbre-pompon/` | ARB-001 Arbre pompon |
| `arbres/arbre-fruitier/` | ARB-002 Arbre fruitier |
| `arbres/cerisier/` | ARB-003 Cerisier |
| `arbres/coniferes/` | ARB-004 Pin, ARB-005 Pin givré, ARB-006 Sapin enneigé |
| `arbres/palmier/` | ARB-007 Palmier |
| `arbres/bouleau/` | ARB-008 Bouleau |
| `arbres/saule/` | ARB-009 Saule |
| `arbres/erable/` | ARB-010 Érable |
| `arbres/bambou/` | ARB-011 Bambou |
| `arbres/fougere-arborescente/` | ARB-012 Fougère arborescente |
| `arbres/champignon-geant/` | ARB-013 Champignon géant |
| `arbres/grand-arbre/` | ARB-014 Grand arbre de l'île de départ |
| `arbres/arbre-geant/` | ARB-015 Arbre géant (lieu) |
| `plantes/buissons/` | PLA-001 Arbuste, PLA-002 Buisson à baies, PLA-003 Buisson fleuri |
| `plantes/cactus/` | PLA-004 Cactus, PLA-005 Cactus fleuri |
| `plantes/sous-bois/` | PLA-006 Fougère, PLA-013 Petit champignon |
| `plantes/champs/` | PLA-007 Lavande, PLA-008 Tournesol, PLA-009 Blé, PLA-012 Potiron |
| `plantes/bord-de-l-eau/` | PLA-010 Roseau, PLA-011 Nénuphar |
| `plantes/fleurs/` | PLA-014 Massif de fleurs, PLA-015 Fleur des champs |
| `plantes/fleur-geante/` | PLA-017 Fleur géante |
| `plantes/raretes/` | PLA-018 Lavande géante (rareté), PLA-019 Arche de glycine (rareté) |
| `rochers/mineraux/` | ROC-003 Cristal, ROC-004 Filon de cuivre, ROC-005 Filon de fer, ROC-006 Obsidienne |
| `rochers/bois/` | ROC-007 Souche, ROC-008 Bois mort, ROC-009 Pile de bois, ROC-010 Rondin |
| `rochers/falaises/` | ROC-011 Banc de falaise |
| `batiments/maison-village/` | BAT-001 Maison de village |
| `batiments/chaumiere/` | BAT-002 Chaumière du joueur |
| `batiments/bibliotheque-souche/` | BAT-003 Bibliothèque-souche du hibou |
| `batiments/phare/` | BAT-006 Phare |
| `batiments/tour-guet/` | BAT-007 Tour de guet |
| `batiments/temple/` | BAT-008 Temple |
| `batiments/cabane-ermite/` | BAT-009 Cabane d'ermite |
| `batiments/observatoire/` | BAT-010 Observatoire |
| `batiments/etal-marche/` | BAT-011 Étal du marché |
| `batiments/navire-maison/` | BAT-015 Maison de pont du navire-forteresse |
| `batiments/navire-tourelle/` | BAT-016 Tourelle du navire-forteresse |
| `batiments/navire-escalier/` | BAT-019 Escalier et passerelle du navire-forteresse |
| `batiments/navire-fort/` | BAT-020 Habillage de forteresse du navire |
| `batiments/navire-machinerie/` | BAT-021 Hélices et encombrement du navire |
| `batiments/maison-colombages/` | BAT-022 Maison à colombages |
| `batiments/maison-balcon/` | BAT-023 Maison au balcon |
| `batiments/etal-primeur/` | BAT-026 Étal du primeur |
| `ouvrages/jetee/` | STR-001 Jetée |
| `ouvrages/chemins/` | STR-003 Pont, STR-004 Pont de corde, STR-005 Escalier, STR-013 Panneau |
| `ouvrages/puits/` | STR-006 Puits |
| `ouvrages/champs/` | STR-007 Clôture de champ, STR-008 Potager, STR-009 Épouvantail, STR-012 Arche fleurie |
| `ouvrages/bassin-chaud/` | STR-010 Bassin chaud |
| `ouvrages/arche/` | STR-011 Arche |
| `ouvrages/mobilier/` | STR-014 Corde à linge, STR-015 Lanterne, STR-016 Lanterne de pierre, STR-017 Banc, STR-018 Banc avec vue, STR-019 Casiers |
| `ouvrages/cascade/` | STR-027 Cascade |
| `ouvrages/lampadaire/` | STR-028 Lampadaire du village |
| `ouvrages/fontaine-place/` | STR-029 Fontaine de la place |
| `ouvrages/murs/` | STR-030 Pan de mur, STR-031 Angle de mur, STR-032 Bout de mur, STR-033 Pan de mur à fenêtre, STR-034 Pan de mur à porte, STR-035 Muret, STR-036 Chaperon de mur, STR-037 Pilier |
| `ouvrages/remparts/` | STR-038 Courtine de rempart, STR-039 Tour de rempart, STR-040 Porte de rempart |
| `monuments/grotte/` | MON-003 Grotte |
| `monuments/cercle-pierres/` | MON-004 Cercle de pierres |
| `monuments/statue-geante/` | MON-005 Statue géante |
| `monuments/curiosites/` | MON-006 Totem, MON-007 Autel, MON-008 Cairn |
| `monuments/menhir/` | MON-009 Menhir |
| `monuments/arche-basse/` | MON-011 Arche basse |
| `bateaux/canots/` | NAV-005 Barque amarrée, NAV-006 Barque échouée |
| `bateaux/epaves/` | NAV-007 Épave, NAV-008 Grande épave |
| `bateaux/mouillage/` | NAV-009 Ancre, NAV-010 Bouée, NAV-011 Bouée échouée |
| `objets/coffre/` | OBJ-001 Coffre, OBJ-002 Coffre caché |
| `objets/curiosites/` | OBJ-003 Tonneaux, OBJ-004 Charrette, OBJ-008 Nid, OBJ-009 Cercle de champignons, OBJ-023 Nichoir (lieu) |
| `objets/campement/` | OBJ-005 Feu de camp, OBJ-006 Tente |
| `objets/ruche/` | OBJ-007 Ruche |
| `objets/lagon/` | OBJ-010 Récif, OBJ-011 Corail |
| `objets/mer/` | OBJ-017 Bouteille à la mer, OBJ-018 Caisse flottante, OBJ-019 Algue, OBJ-021 Récif marin, OBJ-022 Banc de poissons |
| `animaux/chevre/` | ANI-002 Chèvre |
| `animaux/cerf/` | ANI-004 Cerf |
| `animaux/renard/` | ANI-005 Renard |
| `animaux/lapin/` | ANI-006 Lapin |
| `animaux/herisson/` | ANI-007 Hérisson |
| `animaux/ecureuil/` | ANI-008 Écureuil |
| `animaux/tortue/` | ANI-009 Tortue |
| `animaux/crabe/` | ANI-010 Crabe |
| `animaux/mouette/` | ANI-011 Mouette |
| `animaux/perroquet/` | ANI-012 Perroquet |
| `animaux/flamant/` | ANI-013 Flamant rose |
| `animaux/canard/` | ANI-014 Canard |
| `animaux/grenouille/` | ANI-015 Grenouille |
| `animaux/poisson/` | ANI-016 Poisson |
| `animaux/papillon/` | ANI-017 Papillon |
| `animaux/abeille/` | ANI-018 Abeille |
| `animaux/luciole/` | ANI-019 Luciole |
| `animaux/phoque/` | ANI-020 Phoque |
| `animaux/pingouin/` | ANI-021 Pingouin |
| `animaux/lezard/` | ANI-022 Lézard |
| `animaux/escargot/` | ANI-023 Escargot géant |
| `animaux/faune-depart/` | ANI-024 Mouette (île de départ), ANI-025 Crabe (île de départ), ANI-026 Papillon (île de départ) |
| `animaux/albatros/` | ANI-028 Grand albatros (monture) |
| `pnj/corps/` | PNJ-001 Corps et âges |
| `pnj/coupes/` | PNJ-002 Courte en épis, PNJ-003 Carré, PNJ-004 Queue de cheval, PNJ-005 Chignon, PNJ-006 Boucles, PNJ-007 Longs lâchés |
| `pnj/hauts/` | PNJ-008 T-shirt, PNJ-009 Chemise, PNJ-010 Marinière, PNJ-011 Gilet, PNJ-012 Blouson, PNJ-013 Manteau, PNJ-014 Ciré, PNJ-015 Tablier |
| `pnj/bas/` | PNJ-016 Pantalon, PNJ-017 Pantalon roulé, PNJ-018 Short, PNJ-019 Salopette, PNJ-020 Jupe, PNJ-021 Jupe longue |
| `pnj/robes/` | PNJ-022 Robe simple, PNJ-023 Robe longue, PNJ-024 Robe à tablier, PNJ-025 Combinaison |
| `pnj/chaussures/` | PNJ-026 Bottines, PNJ-027 Sabots, PNJ-028 Sandales, PNJ-029 Bottes, PNJ-030 Espadrilles, PNJ-031 Souliers à boucle |
| `pnj/couvre-chefs/` | PNJ-032 Bob, PNJ-033 Toque, PNJ-034 Bonnet, PNJ-035 Chapeau de paille, PNJ-036 Casquette, PNJ-037 Foulard |
| `pnj/accessoires/` | PNJ-038 Cerf-volant, PNJ-039 Seau, PNJ-040 Panier, PNJ-041 Bâton, PNJ-042 Lanterne, PNJ-043 Arrosoir, PNJ-044 Objet porté, PNJ-045 Objet du visage |
| `pnj/yeux/` | PNJ-046 Yeux en amande, PNJ-047 Yeux ronds, PNJ-048 Yeux tombants, PNJ-049 Yeux rieurs, PNJ-050 Yeux mi-clos |

Retirés d'un dossier qui reste : STR-020 Parasol et transats (`ouvrages/mobilier-depart/`), STR-021 Bureau d'étude (`ouvrages/mobilier-depart/`), STR-022 Pont de la rivière (`ouvrages/mobilier-depart/`), PER-002 Coupe : Bol court (`personnage/coupes/`), PER-003 Coupe : Carré frangé (`personnage/coupes/`), PER-004 Coupe : Queue haute (`personnage/coupes/`), PER-005 Coupe : Deux macarons (`personnage/coupes/`), PER-006 Coupe : Boucles (`personnage/coupes/`), PER-007 Coupe : Longs lisses (`personnage/coupes/`).

Autres fichiers retirés : `src/models/animals/albatros.js`, `src/models/kit/arbreFractal.js`, `src/models/kit/vegetal.js`, `src/models/pnj/assemble.js`, `src/models/pnj/fiche.js`, `src/entities/pnj/visage.js`, `src/entities/pnj/ossature.js`, `src/world/marine.js`, `src/world/plateau/NavireVolant.js`, `src/world/plateau/forteresse-navire.js`, `pnj.html`, `catalogue/pnj.js`, `tests/marine.test.js`, `tests/banc-falaise.test.js`, `tests/zones/navire-volant.test.js`.

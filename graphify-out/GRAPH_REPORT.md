# Graph Report - src  (2026-12-23)

## Mémoire graphique : à lire avant tout travail visible

**Toujours monter en qualité graphique : tout travail visible fait gagner un niveau à l'asset travaillé, ou corrige son prochain pas ; jamais il ne redescend.**

Échelle : 1 = formes simples, couleurs unies ; 2 = détail construit pièce par pièce, encore en couleurs unies ; 3 = sculpté, ou détaillé avec de vraies matières ; 4 = sculpté, avec matières, relief et version lointaine ; 5 = niveau 4, validé en jeu par Hugo. Du plus bas au plus haut :

| Niveau | Asset | Prochain pas |
| --- | --- | --- |
| 1 | Échoppe | La refaire avec les pièces communes et les matières du catalogue : première construction vue au départ. |
| 1 | Hibou cartographe et son pupitre | Le sculpter sous Blender (plumes, regard) avec les outils communs des animaux : premier personnage rencontré. |
| 1 | Miroir sur pied, Lanternes du départ et du port, Bancs de bois, Panneaux de bois | Refaire le mobilier du départ avec le chêne et le fer du catalogue de matières. |
| 1 | Cairns des sentiers | Reprendre les pierres sculptées des rochers au lieu de formes simples. |
| 1 | Ponton du port | Le refaire en planches et pilotis de chêne, avec usure et trace de l'eau. |
| 1 | Bateau du joueur (radeau, barque, voilier, goélette) | Refaire les quatre bateaux avec les matières et la méthode des navires médiévaux : Hugo les voit de tout près. |
| 1 | Îles du ciel | Donner à la roche suspendue la matière et le relief des falaises. |
| 1 | Trésors de la plage et pêches du jour | Sculpter coquillage, étoile de mer et perle : on les ramasse de tout près. |
| 1 | Sauterelles, passereaux et moucherons | Donner plumes et matière au passereau ; peu visible, à faire en dernier. |
| 2 | Moulin-tour du plateau | Remonter avec les pièces communes (src/models/kit/maison) et les matières du catalogue, comme BAT-024 : tout est encore en couleurs unies. |
| 2 | Nef effondrée du plateau | Pierres sculptées et matière de pierre avec relief : la nef est encore en couleurs unies. |
| 2 | Tour-moulin centrale du navire-forteresse | Même reprise que le moulin-tour : pièces communes et matières du catalogue, aujourd'hui en couleurs unies. |
| 2 | Dirigeables | Leur donner toile, bois et cordage en matières avec relief : encore en couleurs unies. |
| 2 | Cascades des îles du ciel | Reprendre l'eau des rivières refaites (écume, transparence, soleil). |
| 3 | Rochers, Rochers moussus | Sculpter d'autres formes (une seule par espèce aujourd'hui) et remplacer la boule qui les représente au loin. |
| 3 | Manoir au beffroi | Le remonter avec les pièces communes de BAT-024 (suite prévue du chantier atelier). |
| 3 | Coquelicots, Bleuets, Marguerites, Lupins, Boutons d'or | Pétales délavés au soleil : leur donner matière, transparence et relief. |
| 3 | Château du Sommet | Étape 7 de docs/chateau/PLAN.md : cuire textures et relief, brancher une version lointaine (chateau_loin.glb n'est chargé par rien). |
| 3 | Cheval d'essai | Le refaire sous Blender avec la méthode de la vache : aujourd'hui modèle d'essai externe, couleurs par sommet, sans texture. |
| 3 | Épée, hache et bouclier | Refaire la hache au niveau de l'épée et du bouclier : elle n'a aucune texture. |
| 3 | Lierre, jardinières et cordes à fanions | Sculpter pots et jardinières sous Blender ; varier les feuilles du lierre. |
| 3 | Montagnes et parois | Pics lointains un peu mous : leur donner une silhouette nette et de la matière au loin. |
| 4 | Moutons | Quand il broute, la laine de la nuque s'étire et paraît peignée : corriger ce passage. |
| 4 | Vaches, Cochons | Validation en jeu par Hugo ; garder le style cartoon, juste plus crédible. |
| 4 | Manoir aux tourelles | Refaire les fleurs et les pots, encore simples ; revoir en jeu avec Hugo. |
| 4 | Chênes | Tous les chênes se ressemblent : sculpter une deuxième silhouette et les grouper en bosquets. |
| 4 | Grands sapins | Ajouter les modèles prévus (élancé, jeune, de crête) pour casser la répétition. |
| 4 | Amanites du bois de sapins, Branches mortes du bois de sapins, Cèpes du bois de sapins, Cônes du bois de sapins, Fougères du bois de sapins, Girolles du bois de sapins, Mousses du bois de sapins, Myrtilliers du bois de sapins, Racines du bois de sapins | Étendre du carré de 40 m à tout le bois, puis ajouter le bois mort et les rochers (docs/foret-sapins/PROMPT.md, étape 3). |
| 4 | Herbe des prés | Sol « camouflage » entre les touffes vu de près : raccorder la couleur du sol aux brins. |
| 4 | Golem de pierre | Rendus de présentation, puis validation en jeu par Hugo. |
| 4 | L'enfant (joueur) | Validation en jeu par Hugo du visage de près (peau, lèvres, yeux). |
| 4 | Aigle géant | Validation en jeu par Hugo : ailes, assise, battements, piqué. |
| 4 | Mer, fleuve et rivières | Avis de Hugo sur les rivières, puis étape 5 (version allégée, cadence). |
| 4 | Terre des sentiers | Validation en jeu par Hugo. |
| 5 | Navires médiévaux, voiles gonflées, Navires médiévaux, voiles à demi roulées, Navires médiévaux, voiles serrées, au mouillage | Tenir le niveau ; ne reprendre que sur un défaut vu en jeu. |

## Corpus Check
- Large corpus: 458 files · ~917,396 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 5914 nodes · 15628 edges · 236 communities (215 shown, 21 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 487 edges (avg confidence: 0.76)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0df472a4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Après un changement : `python3 scripts/monde/graphe.py` (sans coût).

## Community Hubs (Navigation)
- manoir-beffroi/index.js
- .x()
- globals.js
- mer.js
- groundAt()
- OutilMonde.js
- plan.js
- Game.js
- coupes/index.js
- Character.js
- etat.js
- builder.js
- corps/index.js
- surface.js
- IlesPosees.js
- zones.js
- Creation
- pose.js
- AudioEngine
- AirRide.js
- contactLame.js
- rig.js
- .a()
- sky.js
- edition/formes.js
- .add()
- nextId()
- IslandManager
- jardin/index.js
- epeeEnMain.js
- GamepadInput
- water.js
- manoir-tourelles/index.js
- poses.js
- HerbeSystem.js
- Habillage.js
- mulberry32()
- Rochers (30 425)
- persoModele.js
- yeuxVolume.js
- Game
- Carte3D.js
- motor.js
- appareils.js
- SousBois.js
- Golem.js
- CreationUI.js
- avatar.js
- falaises.js
- autotile.js
- pnj/genome.js
- combatPose.js
- maison.js
- inventoryScreen.js
- PlaceDepart.js
- corps/sculpte.js
- Chemins
- p()
- vache/index.js
- IslandManager.js
- accessoires/casquette.js
- airBois.js
- state.js
- h()
- faces.js
- Habitants
- rouletteArmes.js
- pasPoses.js
- OutilEaux
- vieux-villageois/maillage.js
- BetesModeles.js
- vegetation.js
- OutilCiel
- ciel/relief.js
- herbeLoin.js
- HerbeSystem
- AudioEngine.js
- stateStep()
- PnjSculpte.js
- Pipeline.js
- Chenes.js
- repos.js
- eaux.js
- cochon/index.js
- nappes.js
- Habitants.js
- expressions.js
- emit()
- Titre
- entre()
- mouton/index.js
- OutilCiel.js
- Sailing
- matiere.js
- Titre.js
- Moutons (12)
- Assets en place dans la carte
- MusiqueJeu
- JupeTissu
- Pipeline
- carteFond.js
- YeuxVolume
- .build()
- Golem
- maison/pieces.js
- .push()
- coeurs.js
- rivers.js
- CameraRig
- muret-effondre/index.js
- daycycle.js
- removeObstacles()
- navire-moulin/index.js
- shaders/materials.js
- items.js
- Cheval
- marche.js
- course.js
- LocoFeedback
- dirigeable/index.js
- coupes/chibi.js
- pianoTitre.js
- Aigle.js
- toonMaterial()
- PetiteFaune.js
- climbStep()
- Inventory
- gen/terrain.js
- Gather.js
- VisageMobile
- outilEaux.js
- Vie
- textures.js
- hacheModele.js
- IslandFauna
- clamp()
- physique-blender.js
- MiniMap
- IlesPosees
- semerModele()
- m()
- registry.js
- IlesCelestes.js
- Logo3d
- sentiers.js
- lierre.js
- .constructor()
- grab()
- salle.js
- logo3d.js
- shopPanel.js
- visageMobile.js
- VoixEnfant
- accessoires.js
- terre.js
- Niveau graphique 3 sur 5 : sculpté, ou détaillé avec de vraies matières
- projectCurved()
- salto.js
- tuning.js
- Golem de pierre (1)
- Input
- appareil.js
- Balises.js
- SousBois
- EcranTitre
- traceur.js
- SonsForet
- FaceAtlas
- Cheval.js
- Coque et berceau du navire-forteresse — BAT-014
- inventoryPreview.js
- Chemins.js
- lointain.js
- Filaments
- ordre.js
- virage.js
- Moulin-tour du plateau — BAT-013
- Mât et voile du navire-forteresse — BAT-018
- Tour-moulin centrale du navire-forteresse — BAT-017
- Nef effondrée du plateau — MON-014
- titrePlan.js
- PansModele
- Espece
- FleursLoin
- SunShadow
- adossoir.js
- World
- PetiteFaune
- Dirigeable — NAV-012
- Manoir au beffroi — BAT-025
- Moulin à vent — BAT-004
- Château du Sommet givré — MON-015
- Muret effondré — MON-010
- nommes.js
- season.js
- Cochon — ANI-029
- Hibou cartographe — ANI-027
- Mouton — ANI-001
- Vache — ANI-003
- Barque — NAV-002
- Goélette — NAV-004
- Radeau — NAV-001
- Voilier — NAV-003
- Échoppe — BAT-012
- Manoir aux tourelles — BAT-024
- Moulin à eau — BAT-005
- Ateliers — DEC-014 à DEC-017
- Curiosites — DEC-010 à DEC-018
- Jardin — DEC-001 à DEC-009
- Ruines — MON-001 à MON-002
- Flotteur de pêche — OBJ-020
- Tresors — OBJ-012 à OBJ-016
- Mobilier depart — STR-020 à STR-026
- Ponton — STR-002
- Accessoires — PER-020 à PER-023, PER-028 à PER-031
- Corps et visage — PER-001
- Coupes — PER-026 (PER-002 à PER-007 retirées)
- Crayon d'étude — PER-024
- Outils — PER-025
- Tenues — PER-008 à PER-019, PER-027
- physique.gen.js
- Herbe — PLA-016
- Blocs — ROC-001 à ROC-002
- Adaptation
- matrices.js
- .deborde()
- budgets.js
- GRADE_KEYS

## God Nodes (most connected - your core abstractions)
1. `groundAt()` - 93 edges
2. `AudioEngine` - 90 edges
3. `toonMaterial()` - 74 edges
4. `Game` - 71 edges
5. `IslandManager` - 70 edges
6. `h()` - 67 edges
7. `mulberry32()` - 66 edges
8. `nextId()` - 64 edges
9. `Creation` - 63 edges
10. `maison()` - 56 edges

## Surprising Connections (you probably didn't know these)
- `grilleZones()` --indirect_call--> `tint()`  [INFERRED]
  src/models/kit/formes.js → src/models/personnage/commun.js
- `Rochers (30 425)` --a_pour_niveau--> `Niveau graphique 3 sur 5 : sculpté, ou détaillé avec de vraies matières`  [EXTRACTED]
  src/world/islands/IslandManager.js → scripts/monde/niveaux.json
- `Rochers (30 425)` --prochain_pas--> `Prochain pas graphique, Rochers (niveau 3 sur 5) : Sculpter d'autres formes (une seule par espèce aujourd'hui) et remplacer la boule qui les représente au loin.`  [EXTRACTED]
  src/world/islands/IslandManager.js → scripts/monde/niveaux.json
- `Rochers moussus (19 504)` --a_pour_niveau--> `Niveau graphique 3 sur 5 : sculpté, ou détaillé avec de vraies matières`  [EXTRACTED]
  src/world/islands/IslandManager.js → scripts/monde/niveaux.json
- `Rochers moussus (19 504)` --prochain_pas--> `Prochain pas graphique, Rochers (niveau 3 sur 5) : Sculpter d'autres formes (une seule par espèce aujourd'hui) et remplacer la boule qui les représente au loin.`  [EXTRACTED]
  src/world/islands/IslandManager.js → scripts/monde/niveaux.json

## Import Cycles
- 3-file cycle: `src/entities/character/Character.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/jupeTissu.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/cheveuxVivants.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/echarpeTissu.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/epeeEnMain.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/visageMobile.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 5-file cycle: `src/entities/character/Character.js -> src/entities/character/chevelureModele.js -> src/entities/character/cheveuxVivants.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 5-file cycle: `src/entities/character/Character.js -> src/entities/character/chevelureModele.js -> src/entities/character/filaments.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 5-file cycle: `src/entities/character/Character.js -> src/entities/character/visageMobile.js -> src/entities/character/yeuxVolume.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 5-file cycle: `src/entities/character/Character.js -> src/entities/character/cheveuxVivants.js -> src/entities/character/filaments.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`

## Communities (236 total, 21 thin omitted)

### Community 0 - "manoir-beffroi/index.js"
Cohesion: 0.04
Nodes (116): ancrer(), ARDOISES, atelier(), _ax, barre(), Bati, boite(), bouquet() (+108 more)

### Community 1 - ".x()"
Cohesion: 0.05
Nodes (95): ballonNavire(), dirigeable(), _a, autres(), _b, barre(), bloc(), CACHE (+87 more)

### Community 2 - "globals.js"
Cohesion: 0.03
Nodes (49): DISTANCES, ORIGIN, U, _d, TraineesAiles, TraineeLame, _sens, TraitsVent (+41 more)

### Community 3 - "mer.js"
Cohesion: 0.05
Nodes (72): ApercuTerre, PALETTES, islandShape(), shapeExt(), ZONE_BY_ID, bosquets, chenesDeSection(), PART (+64 more)

### Community 4 - "groundAt()"
Cohesion: 0.04
Nodes (52): climbable(), createMotor(), angleDelta(), damp(), lerpAngle(), Player, SLIDE_ANGLES, BOITES (+44 more)

### Community 5 - "OutilMonde.js"
Cohesion: 0.06
Nodes (54): borner(), el(), fmt(), FORCE, OutilMonde, RAYON, RAYON_TERRE, RELIEFS (+46 more)

### Community 6 - "plan.js"
Cohesion: 0.06
Nodes (74): weighted(), masqueSentiers(), sentiersDuPlan(), tracer(), toucheBoite(), natureEaux(), solEaux(), toucheEaux() (+66 more)

### Community 7 - "Game.js"
Cohesion: 0.05
Nodes (53): JOURS, MOIS, BrumeCarte, el(), Reperes, ITEMS, damp(), Owl (+45 more)

### Community 8 - "coupes/index.js"
Cohesion: 0.05
Nodes (62): HAIRS, AXES, ChevelureSimulee, CheveuxVivants, CORPS, _mI, _mT, _p (+54 more)

### Community 9 - "Character.js"
Cohesion: 0.05
Nodes (50): ARM_BONES, BASE, BOUCHE, buildDust(), Character, CLOTH_POINT, _crown, damp() (+42 more)

### Community 10 - "etat.js"
Cohesion: 0.05
Nodes (71): def(), itemId(), itemsDeZone(), MODELE, MODELE_CHECKLIST, MODELE_PAR_CLE, SECTIONS, actives (+63 more)

### Community 11 - "builder.js"
Cohesion: 0.07
Nodes (44): Bateau du joueur (radeau, barque, voilier, goélette) (un seul à la fois, au port), Prochain pas graphique, Bateau du joueur (radeau, barque, voilier, goélette) (niveau 1 sur 5) : Refaire les quatre bateaux avec les matières et la méthode des navires médiévaux : Hugo les voit de tout près., build(), buildHibou(), caracteristiques, dessin(), boat(), construire() (+36 more)

### Community 12 - "corps/index.js"
Cohesion: 0.06
Nodes (63): CHAR_IDS, CLOTH_COLORS, drape(), etoffe(), lisse(), pli(), profondeur(), _v (+55 more)

### Community 13 - "surface.js"
Cohesion: 0.05
Nodes (55): CHENES, CHENES_CLAIRIERE, sansArbres(), SAPINS, CLAIRIERE, PLACES, buildFarVeg(), hex() (+47 more)

### Community 14 - "IlesPosees.js"
Cohesion: 0.05
Nodes (54): Cascades des îles du ciel (7), Dirigeables (2), Assets : Bateaux et dirigeables, Le ciel, La mer et le fleuve, Îles du ciel (10), Navires médiévaux, voiles gonflées (20), Navires médiévaux, voiles à demi roulées (20) (+46 more)

### Community 15 - "zones.js"
Cohesion: 0.06
Nodes (60): fbm(), GX, GY, makeNoise(), BIOMES, couleurRebond(), densiteHerbeBiome(), paletteHerbe() (+52 more)

### Community 16 - "Creation"
Cohesion: 0.08
Nodes (7): Creation, faceMaillage(), memeCible(), PERMISES, paramsDeLieu(), casesLigne(), casesPinceau()

### Community 17 - "pose.js"
Cohesion: 0.07
Nodes (61): enfoncement(), airPose(), APPUI, ARM_DYN, _ax, bankAngle(), bankDrop(), bodyBank() (+53 more)

### Community 18 - "AudioEngine"
Cohesion: 0.09
Nodes (3): AudioEngine, midiToHz(), rand()

### Community 19 - "AirRide.js"
Cohesion: 0.08
Nodes (27): angleVrille(), clamp(), creerElan(), ELAN, pasElan(), redresseSeul(), VRILLE, creerRythme() (+19 more)

### Community 20 - "contactLame.js"
Cohesion: 0.06
Nodes (31): arcLame(), ciblesTouchees(), distanceVerticale(), lerp(), reserveArc(), tourner(), Combat, lameActive() (+23 more)

### Community 21 - "rig.js"
Cohesion: 0.05
Nodes (56): _but, cavalierOs(), cavalierPose(), CHEVILLE, clamp(), MAIN, SELLE, adosseOs() (+48 more)

### Community 22 - ".a()"
Cohesion: 0.08
Nodes (39): ChoixRepliques, TABLE, couNu(), ecart(), FORME, lisse(), POIGNET, poignetNu() (+31 more)

### Community 23 - "sky.js"
Cohesion: 0.06
Nodes (31): bruit3D(), CAM, COUCHE, couverture(), hauteurVue(), lumiereNuages(), Nuages, NUAGES_VUS (+23 more)

### Community 24 - "edition/formes.js"
Cohesion: 0.08
Nodes (28): fmt(), OutilFormes, tirer(), poserForme(), amplitude(), appliquerFormes(), champ(), champs (+20 more)

### Community 25 - ".add()"
Cohesion: 0.12
Nodes (53): ailes(), angles(), ANNEXE, archivolte(), AVANCEE, barre(), CACHE, cadre() (+45 more)

### Community 26 - "nextId()"
Cohesion: 0.10
Nodes (52): nextId(), taille(), _a, autres(), _b, baieOgivale(), bloc(), blocLibre() (+44 more)

### Community 27 - "IslandManager"
Cohesion: 0.09
Nodes (4): isAncestor(), IslandManager, meshGeometry(), partCacheHas()

### Community 28 - "jardin/index.js"
Cohesion: 0.06
Nodes (45): Moulin à vent (BAT-004, pas dans la carte), Moulin à eau (BAT-005, pas dans la carte), Coque et berceau du navire-forteresse (BAT-014, pas dans la carte), Mât et voile du navire-forteresse (BAT-018, pas dans la carte), Pierres de chemin (DEC-001, pas dans la carte), Pot de fleurs (DEC-002, pas dans la carte), Bout de clôture (DEC-003, pas dans la carte), Lanterne en papier (DEC-004, pas dans la carte) (+37 more)

### Community 29 - "epeeEnMain.js"
Cohesion: 0.06
Nodes (36): ARM0, _b, BRAS, COUDE, COUDE_DOS, COUDE_HAUT, damp(), DEMI (+28 more)

### Community 30 - "GamepadInput"
Cohesion: 0.08
Nodes (13): _aim, BTN, center(), GamepadInput, identifyController(), PAD_DEFAULTS, padName(), pickFocus() (+5 more)

### Community 31 - "water.js"
Cohesion: 0.07
Nodes (39): _zero, SPECIES, COPIE, copierScene(), preparer(), ancienneHoule(), NUAGES_CARTE, OPTIQUE (+31 more)

### Community 32 - "manoir-tourelles/index.js"
Cohesion: 0.07
Nodes (41): CERCLES, FAITS, fige(), FR, FUT, manoirTourelles(), PORTES, POT_G (+33 more)

### Community 33 - "poses.js"
Cohesion: 0.09
Nodes (15): uid(), reporterFaces(), cleReglage(), escaladeDePose(), estMur(), lireFichier(), obstaclesDePose(), obstaclesLocaux() (+7 more)

### Community 34 - "HerbeSystem.js"
Cohesion: 0.08
Nodes (38): bornesPlantes(), chargerFleurs(), ESPECES, ESPECES_PRESETS, especesFragment(), especesMaillage(), especesMaterial(), HAUTEURS (+30 more)

### Community 35 - "Habillage.js"
Cohesion: 0.07
Nodes (39): boiteGeo(), _c4, carteCote(), coteDansLeMonde(), Cumul, _e4, FANIONS, FEUILLAGE (+31 more)

### Community 36 - "mulberry32()"
Cohesion: 0.08
Nodes (33): mulberry32(), mousseTouffes(), _cr, _cw, LIEUX, partModel(), TYPES_DE_LIEUX, chateauFondations() (+25 more)

### Community 37 - "Rochers (30 425)"
Cohesion: 0.08
Nodes (43): Rochers (30 425), Rochers moussus (19 504), Île : Banc des os [banc-des-os-1], Île : Banc des os [banc-des-os-2], Île : Banc des os [banc-des-os-3], Île : Les Cascades sacrées, Île : La Grande Falaise, Île : Falaise oubliée [falaise-oubliee-2] (+35 more)

### Community 38 - "persoModele.js"
Cohesion: 0.07
Nodes (27): _a, BALANCE, balancer(), BAS, Boucles, _d, _m, _mr (+19 more)

### Community 39 - "yeuxVolume.js"
Cohesion: 0.07
Nodes (37): BLINKABLE, cellUV(), CHEEK, EXPRESSIONS, EYE, faceGeometry(), IRIS, MOUTH (+29 more)

### Community 41 - "Carte3D.js"
Cohesion: 0.11
Nodes (19): Carte3D, damp(), nuit(), ZOOM_MOINS, ZOOM_PLUS, angleCourt(), borner(), CARTE (+11 more)

### Community 42 - "motor.js"
Cohesion: 0.08
Nodes (41): AIR, arriveIntent(), backOrSide(), BANKING, bankStep(), BASE, canJump(), CLIMBING (+33 more)

### Community 43 - "appareils.js"
Cohesion: 0.12
Nodes (39): aCheval(), adoucir(), aire2(), ame(), appareil(), appareilLeger(), assise(), bloc() (+31 more)

### Community 44 - "SousBois.js"
Cohesion: 0.11
Nodes (39): Chênes (7 209), Assets : Arbres, Assets : Plantes et fleurs, Herbe des prés (semée partout où le sol est herbu), Terres ajoutées (Atelier du monde), Manoir aux tourelles (3), Grands sapins (369), Amanites du bois de sapins (8) (+31 more)

### Community 45 - "Golem.js"
Cohesion: 0.06
Nodes (36): AVANT, AXES, _bassin, _but, _cheville, COTES, _dir, DOIGTS (+28 more)

### Community 46 - "CreationUI.js"
Cohesion: 0.13
Nodes (22): actif(), ajouterCouleurs(), bouton(), CHAPERONS, couleursMur(), CreationUI, deg(), DIAMETRES (+14 more)

### Community 47 - "avatar.js"
Cohesion: 0.11
Nodes (33): randomSeed(), AVANT, BIJOU_COLORS, BIJOU_NAMES, CLOTH_NAMES, CUIR, defaultAvatar(), DENIM (+25 more)

### Community 48 - "falaises.js"
Cohesion: 0.09
Nodes (21): FAL, FAL_U, falStrate(), falStrateInv(), falWarp(), _o, warpGLSL, BANDES (+13 more)

### Community 49 - "autotile.js"
Cohesion: 0.11
Nodes (36): decaler(), hash(), aire(), assombrir(), B, coinDroit(), COINS, coinsCase() (+28 more)

### Community 50 - "pnj/genome.js"
Cohesion: 0.10
Nodes (32): AGES, BARBES, BORNES, BOUCHES, CARNATIONS, CHEVEUX, CORPULENCES, COUCHES (+24 more)

### Community 51 - "combatPose.js"
Cohesion: 0.10
Nodes (35): abat, BAS, BUT, caches, CANAUX, clamp(), COMBAT, combatPose() (+27 more)

### Community 52 - "maison.js"
Cohesion: 0.11
Nodes (34): construire(), moellon(), tonneau(), baieArc(), deformer(), ANNEAU, CHEVILLE, chevron() (+26 more)

### Community 53 - "inventoryScreen.js"
Cohesion: 0.12
Nodes (34): actionsFor(), badgeOf(), byName(), CAT_LABEL, CAT_ORDER, clampCursor(), collator, entries() (+26 more)

### Community 54 - "PlaceDepart.js"
Cohesion: 0.12
Nodes (26): Bancs de bois (5), Cairns des sentiers (192), Échoppe (1), Assets : Ouvrages et mobilier, Hibou cartographe et son pupitre (1), Île : La Grande Île, Lanternes du départ et du port (5), Miroir sur pied (1) (+18 more)

### Community 55 - "corps/sculpte.js"
Cohesion: 0.11
Nodes (28): CASES, VisageJoueur, bottes(), _c, cache, CADRE_VISAGE, ceinture(), clarte() (+20 more)

### Community 56 - "Chemins"
Cohesion: 0.13
Nodes (4): cleCase(), Chemins, cleCalque(), cleMorceau()

### Community 57 - "p()"
Cohesion: 0.13
Nodes (3): Gather, aUnModele(), p()

### Community 58 - "vache/index.js"
Cohesion: 0.08
Nodes (33): ARRIERE, AVANT, AXE_TETE, axis, CC, COL, CORPS, CR (+25 more)

### Community 59 - "IslandManager.js"
Cohesion: 0.09
Nodes (27): PALETTES_HERBE, cleCellule(), decouper(), decouperMaillage(), majCellule(), trierParCellule(), bloomColorOf(), ACC_ATTRS (+19 more)

### Community 60 - "accessoires/casquette.js"
Cohesion: 0.12
Nodes (26): Casquette, CHARNIERE, _m, SAUT, _v, maillageMatrices(), bas(), bordY() (+18 more)

### Community 61 - "airBois.js"
Cohesion: 0.08
Nodes (23): c, carte, carteCouvert(), CONTACT, LITIERE_U, AIR_U, AirBois, boisAutour() (+15 more)

### Community 62 - "state.js"
Cohesion: 0.11
Nodes (27): exportSave(), loadSave(), openDB(), readImportFile(), writeSave(), createDefaultState(), dayKeyOf(), LEGACY_KEYS (+19 more)

### Community 63 - "h()"
Cohesion: 0.11
Nodes (4): h(), replay(), SousTitre, UI

### Community 64 - "faces.js"
Cohesion: 0.12
Nodes (23): appliquerFaces(), avecFace(), cache(), COS_SEED, COS_VOISIN, couleurMoyenne(), dansTriangle(), dot3() (+15 more)

### Community 65 - "Habitants"
Cohesion: 0.14
Nodes (5): angle(), arrondi(), bornerRayon(), damp(), Habitants

### Community 66 - "rouletteArmes.js"
Cohesion: 0.15
Nodes (18): angleCase(), arme(), armeCombat(), armeEnCase(), ARMES, caseVisee(), modelePorte(), MODELES (+10 more)

### Community 67 - "pasPoses.js"
Cohesion: 0.14
Nodes (21): _a, avanceCheville(), borne(), chevilleSur(), DEBOUT, DERAPE, doux(), FAMILLES (+13 more)

### Community 68 - "OutilEaux"
Cohesion: 0.18
Nodes (4): borner(), OutilEaux, poserEau(), niveauLac()

### Community 69 - "vieux-villageois/maillage.js"
Cohesion: 0.12
Nodes (22): PARENT, cache, geometrieGuilhem(), MASSE, RESTE, LOIN, PAUPIERE, PRES (+14 more)

### Community 70 - "BetesModeles.js"
Cohesion: 0.13
Nodes (20): amorti(), avancerVue(), creerVue(), ecartAngle(), foulee(), frac(), lisse(), PAS (+12 more)

### Community 71 - "vegetation.js"
Cohesion: 0.11
Nodes (16): boiteEspece(), TABLES, herbe(), BUILDERS, CAP_COLORS, kindModel(), modelCache, buildClumpGeometry() (+8 more)

### Community 72 - "OutilCiel"
Cohesion: 0.20
Nodes (9): actif(), bouton(), choix(), curseur(), deg(), el(), fmt(), ligne() (+1 more)

### Community 73 - "ciel/relief.js"
Cohesion: 0.17
Nodes (23): chuteDe(), resolution(), buildCielMesh(), cache, cielContext(), DECOR, dessousAt(), dessousQ() (+15 more)

### Community 74 - "herbeLoin.js"
Cohesion: 0.12
Nodes (12): Four, rangsDe(), BRINS, cellulesLoin(), HerbeLoin, PALIERS_LOIN, partHerbe(), patchTouffes() (+4 more)

### Community 75 - "HerbeSystem"
Cohesion: 0.11
Nodes (9): reglerAnneaux(), uniformesAnneau(), champDeSecours(), dataTexture(), especesMaillages(), HerbeSystem, PRESET_ORDER, herbeMaterial() (+1 more)

### Community 76 - "AudioEngine.js"
Cohesion: 0.13
Nodes (21): CHANNEL_LABELS, CHANNELS, PENTA, allureLame(), bande(), COUPS_LAME, hasard(), MODES (+13 more)

### Community 77 - "stateStep()"
Cohesion: 0.22
Nodes (25): advance(), airStep(), bonkStep(), dodgeAdvance(), dodgeStep(), endMove(), fallenStep(), flipStep() (+17 more)

### Community 78 - "PnjSculpte.js"
Cohesion: 0.12
Nodes (16): applyJoints(), BASE, _c, REGARD, _t, viser(), ALLURE, ALLURE_GUILHEM (+8 more)

### Community 79 - "Pipeline.js"
Cohesion: 0.10
Nodes (17): _c, CIEL, CIEL_ON, _dir, fsCam, fsGeo, FSPass, _fwd (+9 more)

### Community 80 - "Chenes.js"
Cohesion: 0.09
Nodes (17): prepasseFeuille(), boule, CARTE, cartesFeuilles(), champ, CHENE, FACES, _m (+9 more)

### Community 81 - "repos.js"
Cohesion: 0.14
Nodes (16): AVANT, BRAS, clamp(), GESTES, _h, lisse(), _m, NOMS (+8 more)

### Community 82 - "eaux.js"
Cohesion: 0.18
Nodes (21): coursRelies(), refusEau(), berge(), contourLac(), coupeEaux(), doux(), eauSous(), mesurer() (+13 more)

### Community 83 - "cochon/index.js"
Cohesion: 0.12
Nodes (20): cochon(), corps, espece, OREILLE, OREILLE_LITE, PIVOT, T(), tete (+12 more)

### Community 84 - "nappes.js"
Cohesion: 0.18
Nodes (18): abondance(), communaute, densite(), densitesEspeces(), massif(), fleur(), FLEURS_PRESETS, fleursGeometrie() (+10 more)

### Community 85 - "Habitants.js"
Cohesion: 0.12
Nodes (19): hashString(), GENOME, source, metierDe(), NOMMES, nomsVillageois(), PAR_ILE, PAR_METIER (+11 more)

### Community 86 - "expressions.js"
Cohesion: 0.13
Nodes (13): CALMES, copie(), GESTES_NUIT, GESTES_VIE, melange(), miroir(), PAIRES, REPOS (+5 more)

### Community 87 - "emit()"
Cohesion: 0.17
Nodes (22): bonk(), clearClimb(), emit(), freezeMotor(), land(), leapDown(), leapStep(), leapTime() (+14 more)

### Community 88 - "Titre"
Cohesion: 0.17
Nodes (8): game, attendre(), damp(), Titre, cacherChargement(), ecran(), imageFluide(), montrerChargement()

### Community 89 - "entre()"
Cohesion: 0.22
Nodes (7): adouci(), ecartAngle(), entre(), Essaims, placeHerbe(), Sauterelles, Volees

### Community 90 - "mouton/index.js"
Cohesion: 0.14
Nodes (20): buildRig(), CURL_COAT, CURL_COAT_LITE, EAR, EAR_IN, EAR_IN_LITE, EAR_LITE, mouton() (+12 more)

### Community 91 - "OutilCiel.js"
Cohesion: 0.18
Nodes (19): couleur, COUL, angle(), BAS, BORNES, CASCADE_DEFAUT, cl(), dans() (+11 more)

### Community 92 - "Sailing"
Cohesion: 0.15
Nodes (8): damp(), idealTrim(), lerpAngle(), pointOfSail(), Sailing, smoothDamp(), setSeaConditions(), waterLevelAt()

### Community 93 - "matiere.js"
Cohesion: 0.11
Nodes (20): deuxFaces(), ARDOISES, borne(), BuilderM, C, CHAINE, FAMILLES, FEUILLES (+12 more)

### Community 94 - "Titre.js"
Cohesion: 0.23
Nodes (15): BAS, HAUT, MODIFS, RETOUR, titreAPasser(), VALIDER, choisir(), creerMenu() (+7 more)

### Community 95 - "Moutons (12)"
Cohesion: 0.10
Nodes (21): Aigle géant (vient à l’appel du joueur), Cochons (34), Moutons (12), Vaches (46), Cheval d'essai (1), Assets : Animaux, Sauterelles, passereaux et moucherons (autour du joueur, dans les prés), scripts/modeles/aigle/blender (+13 more)

### Community 96 - "Assets en place dans la carte"
Cohesion: 0.11
Nodes (21): Assets en place dans la carte, Château du Sommet (1), Assets : Bâtiments, Assets : Monuments, ruines et ciel, Assets : Objets, Assets : Rochers, Moulin-tour du plateau (5), Tour-moulin centrale du navire-forteresse (1) (+13 more)

### Community 97 - "MusiqueJeu"
Cohesion: 0.17
Nodes (6): affronte, choisirMoment(), MOMENTS, MusiqueJeu, NUIT, PISTES

### Community 98 - "JupeTissu"
Cohesion: 0.17
Nodes (11): distSegment(), JupeTissu, collisions(), creerTissu(), mesurerCompression(), normalesTissu(), pasTissuSim(), placer() (+3 more)

### Community 99 - "Pipeline"
Cohesion: 0.20
Nodes (3): lin(), makeRT(), Pipeline

### Community 100 - "carteFond.js"
Cohesion: 0.16
Nodes (17): borne(), CHEMIN, CHEMIN_DEFAUT, couleurMer(), couleurTerre(), doux(), hex(), lacs (+9 more)

### Community 102 - "YeuxVolume"
Cohesion: 0.16
Nodes (6): bordsOeil(), epaisseur(), indexGrossier(), POINTES, surfaceGlobe(), YeuxVolume

### Community 103 - ".build()"
Cohesion: 0.19
Nodes (16): AILE_O, AILE_S, aileOiseau(), aileSauterelle(), corpsOiseau(), corpsSauterelle(), miroir(), modeleOiseau() (+8 more)

### Community 104 - "Golem"
Cohesion: 0.21
Nodes (3): Golem, plierGenou(), rotuleGeo()

### Community 105 - "maison/pieces.js"
Cohesion: 0.21
Nodes (18): ardoiseFendue(), boisBoite(), boisCourbe(), boisPlaque(), boisPlein(), choix(), COS_USE, CYC (+10 more)

### Community 106 - ".push()"
Cohesion: 0.13
Nodes (8): DIRX, DIRZ, recolorPart(), rotY(), cleLieu(), flat(), GeoAcc, partGeometries()

### Community 107 - "coeurs.js"
Cohesion: 0.16
Nodes (15): coeur(), Coeurs, defs(), DESSIN, ECHELLE, el(), epine(), EPINES (+7 more)

### Community 108 - "rivers.js"
Cohesion: 0.24
Nodes (14): traceCours(), ruban(), chutesCours(), EauxPosees, mailleCours(), mailleLac(), buildFallFoam(), buildLake() (+6 more)

### Community 109 - "CameraRig"
Cohesion: 0.12
Nodes (5): CameraRig, damp(), lerpAngle(), wrapAngle(), computeHorizonDip()

### Community 111 - "muret-effondre/index.js"
Cohesion: 0.22
Nodes (12): lerp(), vnoise(), patch(), surface(), moellon(), mousse(), pierreLevee(), profil() (+4 more)

### Community 112 - "daycycle.js"
Cohesion: 0.14
Nodes (15): HEURE, BERGER, canonicalHour(), COLOR_FIELDS, DayCycle, etoileDuBerger(), GRADE_FIELDS, grey (+7 more)

### Community 113 - "removeObstacles()"
Cohesion: 0.16
Nodes (6): Chenes, limiterOmbre(), niveauPour(), removeMurs(), removeObstacles(), removePlanchers()

### Community 114 - "navire-moulin/index.js"
Cohesion: 0.17
Nodes (17): archivolte(), coque(), segmentDisque(), BAIES, CAPOT, F, tete(), TOILE_AILE (+9 more)

### Community 115 - "shaders/materials.js"
Cohesion: 0.20
Nodes (13): assembleBuilder(), assembleCreature(), assembleKind(), assemblePart(), flat(), _id, materiaux(), shadowed() (+5 more)

### Community 116 - "items.js"
Cohesion: 0.15
Nodes (9): BUGS, FISH, FLOWER_COLORS, itemIcon(), SHAPES, STATION_NAMES, TIERS, TOOLS (+1 more)

### Community 117 - "Cheval"
Cohesion: 0.25
Nodes (3): angle(), Cheval, damp()

### Community 118 - "marche.js"
Cohesion: 0.17
Nodes (8): borne(), CHEVILLES, HAUT, lisse(), Marche, poserPied(), Ronde, SEMELLE

### Community 119 - "course.js"
Cohesion: 0.20
Nodes (17): allure(), ALLURES, appui(), BIAIS, borne(), cheville(), doux(), hauteurHanche() (+9 more)

### Community 121 - "dirigeable/index.js"
Cohesion: 0.16
Nodes (16): AILE, ballon(), BANDE, CREME, F, helice(), rayon(), troncon() (+8 more)

### Community 122 - "coupes/chibi.js"
Cohesion: 0.13
Nodes (16): CAP_C, COUCHEE, DRESSEE, FRANGE, HAIR_STYLES, _m, _n, NUQUE (+8 more)

### Community 123 - "pianoTitre.js"
Cohesion: 0.20
Nodes (8): ACCORDS, clamp(), evenements(), GAMME, hz(), MESURES, partiels(), PianoTitre

### Community 124 - "Aigle.js"
Cohesion: 0.20
Nodes (10): Aigle, AXE, _e, clamp(), clignement(), ETAT_VOL, lisse(), portance() (+2 more)

### Community 125 - "toonMaterial()"
Cohesion: 0.20
Nodes (12): charger(), EPEE, equiperEpee(), finesse(), hauteurEpee(), placerEpee(), article(), decor() (+4 more)

### Community 126 - "PetiteFaune.js"
Cohesion: 0.13
Nodes (10): _a, _e, Lot, _m, nuees(), _q, _s, _t (+2 more)

### Community 127 - "climbStep()"
Cohesion: 0.22
Nodes (17): abscisseMur(), approach(), bordMur(), climbStep(), ecartMur(), hautMur(), longueurMur(), murBase() (+9 more)

### Community 129 - "gen/terrain.js"
Cohesion: 0.26
Nodes (14): hydraulic(), thermal(), accumulate(), carveRivers(), chaikin(), DI, DJ, findLakes() (+6 more)

### Community 130 - "Gather.js"
Cohesion: 0.20
Nodes (14): flowerItemFor(), HARVEST, rollBug(), rollDrops(), rollFish(), strikeTime(), TIER_NAMES, TOOL_NAMES (+6 more)

### Community 131 - "VisageMobile"
Cohesion: 0.19
Nodes (3): gesteYeux(), VisageMobile, reliefPeau()

### Community 132 - "outilEaux.js"
Cohesion: 0.23
Nodes (12): hasard(), REFUS, ALLONGE_LAC, arrondi(), borner(), creerEau(), LARGEUR, MODELES_EAU (+4 more)

### Community 133 - "Vie"
Cohesion: 0.19
Nodes (5): ACCROCHE, degatsChute(), SOL, Vie, vieValide()

### Community 134 - "textures.js"
Cohesion: 0.26
Nodes (13): feuilleMaterial(), canvas(), contourFeuille(), ecorceTexture(), feuillesAtlas(), grappesAtlas(), leafAtlas(), matieresTextures() (+5 more)

### Community 135 - "hacheModele.js"
Cohesion: 0.19
Nodes (14): Épée, hache et bouclier (portés par le joueur), scripts/modeles/epee/blender, cartesDe(), chargements, charger(), equiperHache(), equiperSimple(), HACHE (+6 more)

### Community 137 - "clamp()"
Cohesion: 0.22
Nodes (15): clamp(), doux(), gripAt(), hopAt(), lerp(), LOCO, locoStep(), longitudinal() (+7 more)

### Community 138 - "physique-blender.js"
Cohesion: 0.15
Nodes (11): APPROCHE, BLOC, COURTINES, disque(), ENCEINTE, FRONT, GRAND, rang() (+3 more)

### Community 140 - "IlesPosees"
Cohesion: 0.22
Nodes (4): IlesPosees, lireAuDemarrage(), lireCiel(), setIlesPosees()

### Community 141 - "semerModele()"
Cohesion: 0.21
Nodes (6): _d, GRILLE, _k, Peau, semerModele(), SEMIS

### Community 142 - "m()"
Cohesion: 0.31
Nodes (4): matieresSalle(), m(), zoneM(), Habillage

### Community 143 - "registry.js"
Cohesion: 0.18
Nodes (9): FICHES, BY_ID, CATEGORIES, categoryOf(), MODELS, ORDRE, STATUTS, TAILLES (+1 more)

### Community 144 - "IlesCelestes.js"
Cohesion: 0.19
Nodes (9): ROCKY, _c, cascadeTexture(), IlesCelestes, _m, _p, _q, _s (+1 more)

### Community 145 - "Logo3d"
Cohesion: 0.21
Nodes (3): fondu(), Logo3d, studio()

### Community 146 - "sentiers.js"
Cohesion: 0.24
Nodes (13): BOITES, CASES, CIMES, cle(), horsSentier(), massifEn(), montagnes(), pasPermis() (+5 more)

### Community 147 - "lierre.js"
Cohesion: 0.21
Nodes (12): Lierre, jardinières et cordes à fanions (sur les bâtiments proches du joueur), Prochain pas graphique, Lierre, jardinières et cordes à fanions (niveau 3 sur 5) : Sculpter pots et jardinières sous Blender ; varier les feuilles du lierre., AUTOMNE, baieEn(), _e, feuilleGeo(), JEUNES, lierre() (+4 more)

### Community 148 - ".constructor()"
Cohesion: 0.23
Nodes (8): EcharpeTissu, reposPan(), creerRuban(), normales(), pasTissu(), placer(), TISSU, versMonde()

### Community 149 - "grab()"
Cohesion: 0.28
Nodes (12): climbBase(), grab(), trunkLimits(), tryGrab(), climbRootFrame(), CACHE, geo(), trunkClosest() (+4 more)

### Community 150 - "salle.js"
Cohesion: 0.35
Nodes (11): axeMur(), chaine(), dedans(), gondPorte(), obstaclesBattant(), obstaclesPorteFermee(), obstaclesSalle(), planchersSalle() (+3 more)

### Community 151 - "logo3d.js"
Cohesion: 0.38
Nodes (10): CADRE, ETOILE, arriver(), borne(), emporter(), fremir(), planer(), rafale() (+2 more)

### Community 152 - "shopPanel.js"
Cohesion: 0.26
Nodes (10): STARTER, CATALOG_ORDER, ICON, ILLU, PIECE_PATHS, pieceIcon(), S(), ACC_COLORS (+2 more)

### Community 153 - "visageMobile.js"
Cohesion: 0.30
Nodes (7): Bandes, bordsBouche(), borne(), bosse(), deplacerPeau(), mix(), pas()

### Community 154 - "VoixEnfant"
Cohesion: 0.32
Nodes (3): AU_SOL, lecture(), VoixEnfant

### Community 155 - "accessoires.js"
Cohesion: 0.29
Nodes (10): anneauGeo(), BELL, clocheSuisse(), collier(), onglonGeo(), profilCarre(), skinMesh(), birdParts() (+2 more)

### Community 156 - "terre.js"
Cohesion: 0.18
Nodes (8): Assets : Paysage, Mer, fleuve et rivières, Terre des sentiers, Prochain pas graphique, Mer, fleuve et rivières (niveau 4 sur 5) : Avis de Hugo sur les rivières, puis étape 5 (version allégée, cadence)., Prochain pas graphique, Terre des sentiers (niveau 4 sur 5) : Validation en jeu par Hugo., carte, sdf, TERRE_U

### Community 157 - "Niveau graphique 3 sur 5 : sculpté, ou détaillé avec de vraies matières"
Cohesion: 0.33
Nodes (11): Bleuets (semé dans les prés fleuris), Boutons d'or (semé dans les prés fleuris), Coquelicots (semé dans les prés fleuris), Lupins (semé dans les prés fleuris), Marguerites (semé dans les prés fleuris), Montagnes et parois, scripts/modeles/fleurs/blender, fleurs.glb (+3 more)

### Community 159 - "salto.js"
Cohesion: 0.33
Nodes (10): angleSalto(), clamp(), finSalto(), graviteVol(), lisse(), pasSalto(), saltoPose(), saltoZero() (+2 more)

### Community 160 - "tuning.js"
Cohesion: 0.24
Nodes (10): BASE_TUNING, bras(), cache, epauleX(), epauleY(), lateralAt(), os(), REACTIF (+2 more)

### Community 161 - "Golem de pierre (1)"
Cohesion: 0.22
Nodes (10): Assets : Personnages, Golem de pierre (1), L'enfant (joueur) (mené par le joueur), scripts/modeles/golem/blender, scripts/modeles/personnage/blender, golem.glb, perso.glb, perso_loin.glb (+2 more)

### Community 163 - "appareil.js"
Cohesion: 0.47
Nodes (9): aire(), aplat(), aretes(), baieRect(), couper(), panPerce(), pierreAjustee(), pierresAjustees() (+1 more)

### Community 164 - "Balises.js"
Cohesion: 0.33
Nodes (5): bancBois(), panneauPlace(), Balises, cairn(), placesCairns()

### Community 165 - "SousBois"
Cohesion: 0.29
Nodes (3): sousboisMaterial(), regleDe(), SousBois

### Community 167 - "traceur.js"
Cohesion: 0.29
Nodes (8): adoucir(), decroiser(), ecarter(), LONG, PASSES, regulier(), TOURNER, VIRAGE

### Community 168 - "SonsForet"
Cohesion: 0.44
Nodes (4): forceCascade(), rand(), SonsForet, tambour()

### Community 170 - "Cheval.js"
Cohesion: 0.25
Nodes (8): ALLURES, _axe, CLIPS, lecture(), NAV, _q, _r, vitesseClip()

### Community 171 - "Coque et berceau du navire-forteresse — BAT-014"
Cohesion: 0.22
Nodes (8): Captures (27/10/2026, catalogue), Coque et berceau du navire-forteresse — BAT-014, DA retenue, Historique, Mesures, Physique (`physique.js`), Proportions face à la référence, Écarts restants

### Community 172 - "inventoryPreview.js"
Cohesion: 0.28
Nodes (7): REALISTE, build(), characterPreview(), dessiner(), etapeFinale(), STUDIO, _taille

### Community 173 - "Chemins.js"
Cohesion: 0.39
Nodes (7): aplanir(), cle(), coeurDeCases(), planLocal(), bitsVoisins(), LOD, NIVEAUX

### Community 174 - "lointain.js"
Cohesion: 0.31
Nodes (5): Lointain, PLANS, profil(), ruban(), VUE

### Community 176 - "ordre.js"
Cohesion: 0.36
Nodes (6): reglerPerso(), bande(), ordreOpaque(), perce(), rang(), rangs

### Community 177 - "virage.js"
Cohesion: 0.46
Nodes (7): borne(), doux(), fouleeVirage(), pasVirage(), ressort(), serrage(), VIRAGE

### Community 178 - "Moulin-tour du plateau — BAT-013"
Cohesion: 0.25
Nodes (7): Captures (26/10/2026, catalogue, rendu « jeu »), DA retenue, Historique, Mesures (26/10/2026, après la revue d'Evis-critique), Moulin-tour du plateau — BAT-013, Proportions face à la référence, Écarts restants

### Community 179 - "Mât et voile du navire-forteresse — BAT-018"
Cohesion: 0.25
Nodes (7): Captures (31/10/2026, catalogue), DA retenue, Historique, Mesures, Mât et voile du navire-forteresse — BAT-018, Physique (`physique.js`), Écarts restants et notes pour la pose (E8)

### Community 180 - "Tour-moulin centrale du navire-forteresse — BAT-017"
Cohesion: 0.25
Nodes (7): Captures (27/10/2026, catalogue), DA retenue, Historique, Mesures, Physique (`physique.js`), Tour-moulin centrale du navire-forteresse — BAT-017, Écarts restants et notes pour la pose (E8)

### Community 181 - "Nef effondrée du plateau — MON-014"
Cohesion: 0.25
Nodes (7): Captures (26/10/2026, catalogue, rendu « jeu »), DA retenue, Historique, Mesures (26/10/2026, après le 1er tour de revue), Nef effondrée du plateau — MON-014, Physique, Écarts restants

### Community 182 - "titrePlan.js"
Cohesion: 0.43
Nodes (7): ASSIS, clamp(), JEU, noterVue(), planTitre(), souple(), viser()

### Community 187 - "adossoir.js"
Cohesion: 0.38
Nodes (6): chenesProches(), choisirPlace(), COTES, HAUTEURS, placeDevant(), rayonEcorce()

### Community 191 - "Dirigeable — NAV-012"
Cohesion: 0.33
Nodes (5): DA retenue, Dirigeable — NAV-012, Historique, Mesures (`node scripts/modeles/mesure.mjs NAV-012 --json`), Écarts restants

### Community 192 - "Manoir au beffroi — BAT-025"
Cohesion: 0.33
Nodes (5): DA retenue, Historique, Manoir au beffroi — BAT-025, Mesures (`node scripts/modeles/mesure.mjs BAT-025 --json`, 29/11/2026), Écarts restants

### Community 193 - "Moulin à vent — BAT-004"
Cohesion: 0.33
Nodes (5): DA retenue, Historique, Mesures (25/10/2026), Moulin à vent — BAT-004, Écarts restants

### Community 194 - "Château du Sommet givré — MON-015"
Cohesion: 0.33
Nodes (5): Château du Sommet givré — MON-015, DA retenue, Historique, Pose et rendu, Écarts restants

### Community 195 - "Muret effondré — MON-010"
Cohesion: 0.33
Nodes (5): DA retenue, Historique, Mesures (25/10/2026), Muret effondré — MON-010, Écarts restants

### Community 196 - "nommes.js"
Cohesion: 0.40
Nodes (4): C, genomeNomme(), GENOMES_NOMMES, PNJ_NOMMES

### Community 197 - "season.js"
Cohesion: 0.50
Nodes (3): seasonOf(), SEASONS, seasonSnow()

### Community 200 - "Cochon — ANI-029"
Cohesion: 0.40
Nodes (4): Cochon — ANI-029, DA retenue, Historique, Écarts restants

### Community 201 - "Hibou cartographe — ANI-027"
Cohesion: 0.40
Nodes (4): DA retenue, Hibou cartographe — ANI-027, Historique, Écarts restants

### Community 202 - "Mouton — ANI-001"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Mouton — ANI-001, Écarts restants

### Community 203 - "Vache — ANI-003"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Vache — ANI-003, Écarts restants

### Community 204 - "Barque — NAV-002"
Cohesion: 0.40
Nodes (4): Barque — NAV-002, DA retenue, Historique, Écarts restants

### Community 205 - "Goélette — NAV-004"
Cohesion: 0.40
Nodes (4): DA retenue, Goélette — NAV-004, Historique, Écarts restants

### Community 206 - "Radeau — NAV-001"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Radeau — NAV-001, Écarts restants

### Community 207 - "Voilier — NAV-003"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Voilier — NAV-003, Écarts restants

### Community 208 - "Échoppe — BAT-012"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Écarts restants, Échoppe — BAT-012

### Community 209 - "Manoir aux tourelles — BAT-024"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Manoir aux tourelles — BAT-024, Écarts restants

### Community 210 - "Moulin à eau — BAT-005"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Moulin à eau — BAT-005, Écarts restants

### Community 211 - "Ateliers — DEC-014 à DEC-017"
Cohesion: 0.40
Nodes (4): Ateliers — DEC-014 à DEC-017, DA retenue, Historique, Écarts restants

### Community 212 - "Curiosites — DEC-010 à DEC-018"
Cohesion: 0.40
Nodes (4): Curiosites — DEC-010 à DEC-018, DA retenue, Historique, Écarts restants

### Community 213 - "Jardin — DEC-001 à DEC-009"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Jardin — DEC-001 à DEC-009, Écarts restants

### Community 214 - "Ruines — MON-001 à MON-002"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Ruines — MON-001 à MON-002, Écarts restants

### Community 215 - "Flotteur de pêche — OBJ-020"
Cohesion: 0.40
Nodes (4): DA retenue, Flotteur de pêche — OBJ-020, Historique, Écarts restants

### Community 216 - "Tresors — OBJ-012 à OBJ-016"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Tresors — OBJ-012 à OBJ-016, Écarts restants

### Community 217 - "Mobilier depart — STR-020 à STR-026"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Mobilier depart — STR-020 à STR-026, Écarts restants

### Community 218 - "Ponton — STR-002"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Ponton — STR-002, Écarts restants

### Community 219 - "Accessoires — PER-020 à PER-023, PER-028 à PER-031"
Cohesion: 0.40
Nodes (4): Accessoires — PER-020 à PER-023, PER-028 à PER-031, DA retenue, Historique, Écarts restants

### Community 220 - "Corps et visage — PER-001"
Cohesion: 0.40
Nodes (4): Corps et visage — PER-001, DA retenue, Historique, Écarts restants

### Community 221 - "Coupes — PER-026 (PER-002 à PER-007 retirées)"
Cohesion: 0.40
Nodes (4): Coupes — PER-026 (PER-002 à PER-007 retirées), DA retenue, Historique, Écarts restants

### Community 222 - "Crayon d'étude — PER-024"
Cohesion: 0.40
Nodes (4): Crayon d'étude — PER-024, DA retenue, Historique, Écarts restants

### Community 223 - "Outils — PER-025"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Outils — PER-025, Écarts restants

### Community 224 - "Tenues — PER-008 à PER-019, PER-027"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Tenues — PER-008 à PER-019, PER-027, Écarts restants

### Community 226 - "Herbe — PLA-016"
Cohesion: 0.40
Nodes (4): DA retenue, Herbe — PLA-016, Historique, Écarts restants

### Community 227 - "Blocs — ROC-001 à ROC-002"
Cohesion: 0.40
Nodes (4): Blocs — ROC-001 à ROC-002, DA retenue, Historique, Écarts restants

### Community 229 - "matrices.js"
Cohesion: 0.60
Nodes (4): _e, etat(), majMatrices(), monde()

## Knowledge Gaps
- **1126 isolated node(s):** `DISTANCES`, `JOURS`, `MOIS`, `HAUT`, `BAS` (+1121 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `groundAt()` connect `groundAt()` to `globals.js`, `Gather.js`, `Game.js`, `IlesPosees.js`, `m()`, `Creation`, `AirRide.js`, `contactLame.js`, `GamepadInput`, `projectCurved()`, `poses.js`, `Habillage.js`, `Balises.js`, `Game`, `Carte3D.js`, `Cheval.js`, `motor.js`, `SousBois.js`, `Golem.js`, `Chemins.js`, `PlaceDepart.js`, `Chemins`, `p()`, `airBois.js`, `Habitants`, `Chenes.js`, `Habitants.js`, `OutilCiel.js`, `Titre.js`, `.build()`, `.markDirty()`, `removeObstacles()`, `PetiteFaune.js`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Why does `mulberry32()` connect `mulberry32()` to `manoir-beffroi/index.js`, `.x()`, `gen/terrain.js`, `mer.js`, `plan.js`, `Game.js`, `IslandFauna`, `builder.js`, `surface.js`, `m()`, `zones.js`, `IlesPosees.js`, `lierre.js`, `nextId()`, `water.js`, `Habillage.js`, `falaises.js`, `pnj/genome.js`, `maison.js`, `Habitants`, `ciel/relief.js`, `PnjSculpte.js`, `Habitants.js`, `maison/pieces.js`, `.markDirty()`, `navire-moulin/index.js`, `pianoTitre.js`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Why does `AudioEngine` connect `AudioEngine` to `.init()`, `.bell()`, `.mixParole()`, `Game.js`, `AudioEngine.js`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **What connects `DISTANCES`, `JOURS`, `MOIS` to the rest of the system?**
  _1126 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `manoir-beffroi/index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.04051612903225806 - nodes in this community are weakly interconnected._
- **Should `.x()` be split into smaller, more focused modules?**
  _Cohesion score 0.04683038263849229 - nodes in this community are weakly interconnected._
- **Should `globals.js` be split into smaller, more focused modules?**
  _Cohesion score 0.03212121212121212 - nodes in this community are weakly interconnected._

## Assets en place dans la carte

Relevé par `python3 scripts/monde/graphe.py` dans les données du jeu.

| Famille | Asset | Nombre | Où | Fichiers |
| --- | --- | --- | --- | --- |
| Arbres | Chênes | 7 209 | terres ajoutées, La Grande Île | chene.glb |
| Arbres | Grands sapins | 369 | terres ajoutées | sapin.glb |
| Plantes et fleurs | Mousses du bois de sapins | 349 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Cônes du bois de sapins | 280 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Myrtilliers du bois de sapins | 273 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Branches mortes du bois de sapins | 230 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Fougères du bois de sapins | 213 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Racines du bois de sapins | 34 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Girolles du bois de sapins | 12 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Cèpes du bois de sapins | 9 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Amanites du bois de sapins | 8 | terres ajoutées | sousbois.glb |
| Plantes et fleurs | Coquelicots | semé dans les prés fleuris |  | fleurs.glb |
| Plantes et fleurs | Bleuets | semé dans les prés fleuris |  | fleurs.glb |
| Plantes et fleurs | Marguerites | semé dans les prés fleuris |  | fleurs.glb |
| Plantes et fleurs | Lupins | semé dans les prés fleuris |  | fleurs.glb |
| Plantes et fleurs | Boutons d'or | semé dans les prés fleuris |  | fleurs.glb |
| Plantes et fleurs | Herbe des prés | semée partout où le sol est herbu |  | models/plantes/herbe/index.js |
| Rochers | Rochers | 30 425 | terres ajoutées, La Grande Île et 39 autres | models/rochers/blocs/index.js |
| Rochers | Rochers moussus | 19 504 | terres ajoutées, La Grande Île et 35 autres | models/rochers/blocs/index.js |
| Bâtiments | Moulin-tour du plateau | 5 | La Grande Île | models/batiments/moulin-tour/index.js |
| Bâtiments | Manoir aux tourelles | 3 | La Grande Île, terres ajoutées | models/batiments/manoir-tourelles/index.js |
| Bâtiments | Manoir au beffroi | 1 | La Grande Île | models/batiments/manoir-beffroi/index.js |
| Bâtiments | Tour-moulin centrale du navire-forteresse | 1 | terres ajoutées | models/batiments/navire-moulin/index.js |
| Bâtiments | Échoppe | 1 | La Grande Île | models/batiments/echoppe/index.js |
| Ouvrages et mobilier | Cairns des sentiers | 192 | La Grande Île, terres ajoutées | world/chemins/Balises.js |
| Ouvrages et mobilier | Panneaux de bois | 8 | La Grande Île, terres ajoutées | models/ouvrages/mobilier-depart/index.js |
| Ouvrages et mobilier | Lanternes du départ et du port | 5 | La Grande Île | models/ouvrages/mobilier-depart/index.js |
| Ouvrages et mobilier | Bancs de bois | 5 | terres ajoutées, La Grande Île | models/ouvrages/mobilier-depart/index.js |
| Ouvrages et mobilier | Miroir sur pied | 1 | La Grande Île | models/ouvrages/mobilier-depart/index.js |
| Ouvrages et mobilier | Ponton du port | 1 | La Grande Île | models/ouvrages/ponton/index.js |
| Ouvrages et mobilier | Lierre, jardinières et cordes à fanions | sur les bâtiments proches du joueur |  | models/kit/lierre.js |
| Monuments, ruines et ciel | Îles du ciel | 10 | ciel | world/ciel/IlesCelestes.js |
| Monuments, ruines et ciel | Cascades des îles du ciel | 7 | ciel | world/ciel/cascade.js |
| Monuments, ruines et ciel | Nef effondrée du plateau | 2 | La Grande Île | models/monuments/ruines-alternative/index.js |
| Monuments, ruines et ciel | Château du Sommet | 1 | La Grande Île | chateau.glb |
| Bateaux et dirigeables | Navires médiévaux, voiles gonflées | 20 | mer et fleuve | navire/navire.glb |
| Bateaux et dirigeables | Navires médiévaux, voiles à demi roulées | 20 | mer et fleuve | navire/navire.glb |
| Bateaux et dirigeables | Navires médiévaux, voiles serrées, au mouillage | 8 | mer et fleuve | navire/navire.glb |
| Bateaux et dirigeables | Dirigeables | 2 | ciel | models/bateaux/dirigeable/index.js |
| Bateaux et dirigeables | Bateau du joueur (radeau, barque, voilier, goélette) | un seul à la fois, au port |  | models/bateaux/index.js |
| Animaux | Vaches | 46 | La Grande Île | vache/vache.glb |
| Animaux | Cochons | 34 | La Grande Île | cochon/cochon.glb |
| Animaux | Moutons | 12 | La Grande Île | mouton/mouton.glb |
| Animaux | Cheval d'essai | 1 | La Grande Île | cheval.glb |
| Animaux | Hibou cartographe et son pupitre | 1 | La Grande Île | models/animaux/hibou/index.js |
| Animaux | Aigle géant | vient à l’appel du joueur |  | aigle/aigle.glb |
| Animaux | Sauterelles, passereaux et moucherons | autour du joueur, dans les prés |  | entities/fauna/PetiteFaune.js |
| Personnages | Golem de pierre | 1 | La Grande Île | golem.glb |
| Personnages | L'enfant (joueur) | mené par le joueur |  | perso.glb, perso_loin.glb |
| Personnages | Épée, hache et bouclier | portés par le joueur |  | epee.glb, epee_loin.glb, hache.glb, bouclier.glb |
| Objets | Trésors de la plage et pêches du jour | places tirées chaque jour |  | models/objets/tresors/index.js |

Fichiers 3D hors de la carte : chateau_loin.glb, logo.glb.

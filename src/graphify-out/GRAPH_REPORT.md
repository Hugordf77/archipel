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
| 3 | Grand Pont du fleuve | Pierres des tourelles et des arches sculptées sous Blender (éclats, coulures) et un lion brodé sur les bannières ; garder la silhouette, validée. |
| 3 | Pont de pierre de la rivière | Sculpter sous Blender les pierres des piles et des arches (éclats, coulures, algues à la ligne d'eau) : murs encore réguliers de près. |
| 3 | Passerelle de chêne | Sculpter sous Blender les poteaux et les planches (fentes, bords usés, mousse) : pièces encore trop droites. |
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
| 4 | L'enfant (joueur) | Validation en jeu par Hugo du visage de près (peau, lèvres, yeux) et du sifflet entre deux doigts (G). |
| 4 | Aigle géant | Validation en jeu par Hugo : ailes, assise, battements, piqué. |
| 4 | Mer, fleuve et rivières | Avis de Hugo sur les rivières, puis étape 5 (version allégée, cadence). |
| 4 | Terre des sentiers | Validation en jeu par Hugo. |
| 5 | Navires médiévaux, voiles gonflées, Navires médiévaux, voiles à demi roulées, Navires médiévaux, voiles serrées, au mouillage | Tenir le niveau ; ne reprendre que sur un défaut vu en jeu. |

## Corpus Check
- Large corpus: 468 files · ~933,361 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 6053 nodes · 16041 edges · 248 communities (220 shown, 28 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 507 edges (avg confidence: 0.76)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7ab4424a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Après un changement : `python3 scripts/monde/graphe.py` (sans coût).

## Community Hubs (Navigation)
- navire-coque/index.js
- vache/index.js
- mulberry32()
- OutilMonde.js
- IslandManager.js
- mer.js
- IslandManager
- AirRide.js
- corps/index.js
- etat.js
- builder.js
- coupes/index.js
- .x()
- PlaceDepart.js
- Game.js
- pose.js
- AudioEngine
- globals.js
- rig.js
- jardin/index.js
- Creation
- Character.js
- pierre.js
- persoModele.js
- epeeEnMain.js
- manoir-tourelles/index.js
- moulin-tour/index.js
- zones.js
- ruines-alternative/index.js
- inventoryScreen.js
- GamepadInput
- motor.js
- p()
- sifflet.js
- maison.js
- avatar.js
- yeuxVolume.js
- Rochers (30 424)
- Chemins
- Carte3D.js
- Player.js
- stateStep()
- appareils.js
- Chenes.js
- HerbeSystem.js
- CreationUI.js
- autotile.js
- falaises.js
- SousBois.js
- pnj/genome.js
- carteFond.js
- combatPose.js
- navigation.js
- manoir-beffroi/index.js
- BetesModeles.js
- toonMaterial()
- water.js
- Habitants
- models/lieux.js
- airBois.js
- Gather
- manoirBeffroi()
- h()
- PetiteFaune.js
- Sailing.js
- edition/formes.js
- faces.js
- Game
- rouletteArmes.js
- Character
- OutilCiel
- AudioEngine.js
- Gather.js
- chateau-sommet/index.js
- echarpeTissu.js
- Cheval.js
- Golem.js
- pasPoses.js
- ciel/relief.js
- OutilFormes
- vieux-villageois/maillage.js
- nappes.js
- herbeLoin.js
- state.js
- accessoires/casquette.js
- Habillage.js
- boucles.js
- PnjSculpte.js
- tshirtAmple.js
- HerbeSystem
- OutilCiel.js
- jupeTissu.js
- MiniMap
- expressions.js
- climbStep()
- repos.js
- Pipeline.js
- entre()
- Golem
- maison/pieces.js
- Habitants.js
- CameraRig
- Titre.js
- MusiqueJeu
- effetsCoup.js
- contactLame.js
- interieur.js
- Pipeline
- .init()
- m()
- YeuxVolume
- groundAt()
- coeurs.js
- sentiers.js
- sky.js
- daycycle.js
- grab()
- vegetation.js
- coupes/chibi.js
- placement.js
- rivers.js
- Titre
- IlesPosees.js
- marche.js
- manoir-beffroi/physique.js
- nuages.js
- Combat.js
- LocoFeedback
- Inventory
- PontsEnJeu.js
- VisageMobile
- course.js
- Vie
- physique-blender.js
- CarteFond
- NaviresMedievaux.js
- .trouver()
- semerModele()
- IslandFauna
- ContactLame
- VoixEnfant
- registry.js
- Logo3d
- lierre.js
- visageMobile.js
- tuning.js
- salle.js
- logo3d.js
- IlesCelestes.js
- IlesPosees
- nuitCeleste.js
- navires.js
- Épée, hache et bouclier (portés par le joueur)
- Navires médiévaux, voiles gonflées (20)
- .u()
- .add()
- Nuages
- vagues.js
- sonSifflet.js
- Creation.js
- Habillage
- FlotteFleuve.js
- Chaleur.js
- .handleKey()
- Input
- salto.js
- EffetsCoup
- appareil.js
- SousBois
- traceur.js
- SonsForet
- FaceAtlas
- .a()
- Coque et berceau du navire-forteresse — BAT-014
- inventoryPreview.js
- poserFleurs()
- lointain.js
- hacheModele.js
- .constructor()
- revers.js
- virage.js
- Owl.js
- Moulin-tour du plateau — BAT-013
- Mât et voile du navire-forteresse — BAT-018
- Tour-moulin centrale du navire-forteresse — BAT-017
- partModel()
- Nef effondrée du plateau — MON-014
- Four
- titrePlan.js
- EcranTitre
- NaviresMedievaux
- cacherChargement()
- Assets : Paysage
- TraineeLame
- visageJoueur.js
- FleursLoin
- SunShadow
- epeeModele.js
- PetiteFaune
- Dirigeable — NAV-012
- Manoir au beffroi — BAT-025
- Moulin à vent — BAT-004
- Château du Sommet givré — MON-015
- Muret effondré — MON-010
- nommes.js
- World
- Nef effondrée du plateau (2)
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
- Herbe — PLA-016
- Blocs — ROC-001 à ROC-002
- Adaptation
- matrices.js
- budgets.js
- Sillages
- .poser()
- FSPass
- GRADE_KEYS

## God Nodes (most connected - your core abstractions)
1. `groundAt()` - 93 edges
2. `AudioEngine` - 91 edges
3. `toonMaterial()` - 74 edges
4. `Game` - 71 edges
5. `mulberry32()` - 70 edges
6. `h()` - 70 edges
7. `IslandManager` - 70 edges
8. `nextId()` - 64 edges
9. `Creation` - 63 edges
10. `maison()` - 56 edges

## Surprising Connections (you probably didn't know these)
- `ruinesAlternative()` --indirect_call--> `cap()`  [INFERRED]
  src/models/monuments/ruines-alternative/index.js → src/models/personnage/coupes/chibi.js
- `Assets en place dans la carte` --suit--> `RÈGLE GRAPHIQUE : Toujours monter en qualité graphique : tout travail visible fait gagner un niveau à l'asset travaillé, ou corrige son prochain pas ; jamais il ne redescend.`  [EXTRACTED]
  src/world/World.js → scripts/monde/niveaux.json
- `Rochers (30 424)` --a_pour_niveau--> `Niveau graphique 3 sur 5 : sculpté, ou détaillé avec de vraies matières`  [EXTRACTED]
  src/world/islands/IslandManager.js → scripts/monde/niveaux.json
- `Rochers (30 424)` --prochain_pas--> `Prochain pas graphique, Rochers (niveau 3 sur 5) : Sculpter d'autres formes (une seule par espèce aujourd'hui) et remplacer la boule qui les représente au loin.`  [EXTRACTED]
  src/world/islands/IslandManager.js → scripts/monde/niveaux.json
- `Rochers moussus (19 503)` --a_pour_niveau--> `Niveau graphique 3 sur 5 : sculpté, ou détaillé avec de vraies matières`  [EXTRACTED]
  src/world/islands/IslandManager.js → scripts/monde/niveaux.json

## Import Cycles
- 3-file cycle: `src/entities/character/Character.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/cheveuxVivants.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/echarpeTissu.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/epeeEnMain.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/jupeTissu.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 4-file cycle: `src/entities/character/Character.js -> src/entities/character/visageMobile.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 5-file cycle: `src/entities/character/Character.js -> src/entities/character/cheveuxVivants.js -> src/entities/character/filaments.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 5-file cycle: `src/entities/character/Character.js -> src/entities/character/chevelureModele.js -> src/entities/character/cheveuxVivants.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 5-file cycle: `src/entities/character/Character.js -> src/entities/character/chevelureModele.js -> src/entities/character/filaments.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`
- 5-file cycle: `src/entities/character/Character.js -> src/entities/character/visageMobile.js -> src/entities/character/yeuxVolume.js -> src/models/personnage/index.js -> src/models/personnage/corps/index.js -> src/entities/character/Character.js`

## Communities (248 total, 28 thin omitted)

### Community 0 - "navire-coque/index.js"
Cohesion: 0.05
Nodes (123): nextId(), _a, angles(), archivolte(), autres(), _b, barre(), bloc() (+115 more)

### Community 1 - "vache/index.js"
Cohesion: 0.04
Nodes (94): lerp(), vnoise(), buildRig(), cochon(), corps, espece, OREILLE, OREILLE_LITE (+86 more)

### Community 2 - "mulberry32()"
Cohesion: 0.05
Nodes (88): mulberry32(), weighted(), masqueSentiers(), sentiersDuPlan(), tracer(), toucheBoite(), toucheEaux(), amplitude() (+80 more)

### Community 3 - "OutilMonde.js"
Cohesion: 0.06
Nodes (55): borner(), el(), fmt(), FORCE, OutilMonde, RAYON, RAYON_TERRE, RELIEFS (+47 more)

### Community 4 - "IslandManager.js"
Cohesion: 0.04
Nodes (68): ENCOMBREMENT, GRIMPE, CAP_COLORS, sansArbres(), BIOMES, PALETTES_HERBE, REBOND_PAVE, buildFarVeg() (+60 more)

### Community 5 - "mer.js"
Cohesion: 0.06
Nodes (69): ApercuTerre, PALETTES, ZONE_BY_ID, bosquets, chenesDeSection(), PART, decalage(), biomeDe() (+61 more)

### Community 6 - "IslandManager"
Cohesion: 0.05
Nodes (19): recolorPart(), cleCellule(), decouper(), decouperMaillage(), majCellule(), trierParCellule(), cleLieu(), composeItem() (+11 more)

### Community 7 - "AirRide.js"
Cohesion: 0.06
Nodes (41): Aigle, angleVrille(), clamp(), creerElan(), ELAN, pasElan(), redresseSeul(), VRILLE (+33 more)

### Community 8 - "corps/index.js"
Cohesion: 0.06
Nodes (73): CHAR_IDS, HAIR_COLORS, SKINS, grilleZones(), limb(), ANNEAU, anneauGeometry(), bracelet() (+65 more)

### Community 9 - "etat.js"
Cohesion: 0.05
Nodes (71): def(), itemId(), itemsDeZone(), MODELE, MODELE_CHECKLIST, MODELE_PAR_CLE, SECTIONS, actives (+63 more)

### Community 10 - "builder.js"
Cohesion: 0.07
Nodes (44): Bateau du joueur (radeau, barque, voilier, goélette) (un seul à la fois, au port), Mât et voile du navire-forteresse (BAT-018, pas dans la carte), Prochain pas graphique, Bateau du joueur (radeau, barque, voilier, goélette) (niveau 1 sur 5) : Refaire les quatre bateaux avec les matières et la méthode des navires médiévaux : Hugo les voit de tout près., caracteristiques, dessin(), boat(), construire(), hull() (+36 more)

### Community 11 - "coupes/index.js"
Cohesion: 0.05
Nodes (60): HAIRS, AXES, ChevelureSimulee, CheveuxVivants, CORPS, _mI, _mT, _p (+52 more)

### Community 12 - ".x()"
Cohesion: 0.08
Nodes (41): borner(), coursRelies(), fmt(), hasard(), OutilEaux, REFUS, refusEau(), poserEau() (+33 more)

### Community 13 - "PlaceDepart.js"
Cohesion: 0.05
Nodes (61): Aigle géant (vient à l’appel du joueur), Bancs de bois (5), Cochons (34), Moutons (12), Vaches (46), Cairns des sentiers (193), Assets en place dans la carte, Cheval d'essai (1) (+53 more)

### Community 14 - "Game.js"
Cohesion: 0.05
Nodes (55): JOURS, MOIS, BrumeCarte, ORIGIN, KINDS, species(), v3(), CARNET (+47 more)

### Community 15 - "pose.js"
Cohesion: 0.06
Nodes (67): damp(), enfoncement(), airPose(), APPUI, appuiMarche(), ARM_DYN, _ax, axisPoint() (+59 more)

### Community 16 - "AudioEngine"
Cohesion: 0.08
Nodes (3): AudioEngine, midiToHz(), rand()

### Community 17 - "globals.js"
Cohesion: 0.05
Nodes (28): U, AXE, _e, _d, _sens, CATALOGUE, LOD_ARBRES, AUCUN (+20 more)

### Community 18 - "rig.js"
Cohesion: 0.05
Nodes (59): _but, cavalierOs(), cavalierPose(), CHEVILLE, clamp(), MAIN, SELLE, adosseOs() (+51 more)

### Community 19 - "jardin/index.js"
Cohesion: 0.06
Nodes (51): Moulin à vent (BAT-004, pas dans la carte), Moulin à eau (BAT-005, pas dans la carte), Coque et berceau du navire-forteresse (BAT-014, pas dans la carte), Pierres de chemin (DEC-001, pas dans la carte), Pot de fleurs (DEC-002, pas dans la carte), Bout de clôture (DEC-003, pas dans la carte), Lanterne en papier (DEC-004, pas dans la carte), Lampe champignon (DEC-005, pas dans la carte) (+43 more)

### Community 20 - "Creation"
Cohesion: 0.08
Nodes (5): Creation, PERMISES, paramsDeLieu(), casesLigne(), casesPinceau()

### Community 21 - "Character.js"
Cohesion: 0.06
Nodes (45): ARM_BONES, BASE, buildDust(), CLOTH_POINT, _crown, DOS_ARMES, DOS_ARMES_SAC, HAUT (+37 more)

### Community 22 - "pierre.js"
Cohesion: 0.10
Nodes (52): Grand Pont du fleuve (1), Prochain pas graphique, Grand Pont du fleuve (niveau 3 sur 5) : Pierres des tourelles et des arches sculptées sous Blender (éclats, coulures) et un lion brodé sur les bannières ; garder la silhouette, validée., aplat(), nuance(), calculer(), GRIS, HUMIDE, PLANS (+44 more)

### Community 23 - "persoModele.js"
Cohesion: 0.06
Nodes (28): L'enfant (joueur) (mené par le joueur), scripts/modeles/personnage/blender, Casquette, CHARNIERE, _m, SAUT, _v, CheveuxModele (+20 more)

### Community 24 - "epeeEnMain.js"
Cohesion: 0.06
Nodes (38): ARM0, _b, BRAS, COUDE, COUDE_DOS, COUDE_HAUT, damp(), DEMI (+30 more)

### Community 25 - "manoir-tourelles/index.js"
Cohesion: 0.06
Nodes (48): CERCLES, FAITS, fige(), FR, FUT, manoirTourelles(), moellon(), PORTES (+40 more)

### Community 26 - "moulin-tour/index.js"
Cohesion: 0.11
Nodes (52): ailes(), angles(), ANNEXE, archivolte(), AVANCEE, barre(), CACHE, cadre() (+44 more)

### Community 27 - "zones.js"
Cohesion: 0.08
Nodes (49): fbm(), GX, GY, makeNoise(), densiteHerbeBiome(), amasAt(), laveVive(), distanceField() (+41 more)

### Community 28 - "ruines-alternative/index.js"
Cohesion: 0.10
Nodes (50): _a, autres(), _b, baieOgivale(), bloc(), blocLibre(), chanfrein(), claveaux() (+42 more)

### Community 29 - "inventoryScreen.js"
Cohesion: 0.08
Nodes (40): BUGS, FISH, FLOWER_COLORS, itemIcon(), ITEMS, SHAPES, STATION_NAMES, TIERS (+32 more)

### Community 30 - "GamepadInput"
Cohesion: 0.08
Nodes (13): _aim, BTN, center(), GamepadInput, identifyController(), PAD_DEFAULTS, padName(), pickFocus() (+5 more)

### Community 31 - "motor.js"
Cohesion: 0.07
Nodes (49): AIR, backOrSide(), BANKING, bankStep(), BASE, canJump(), CLIMBING, coupDe() (+41 more)

### Community 32 - "p()"
Cohesion: 0.09
Nodes (18): uid(), reporterFaces(), cleReglage(), escaladeDePose(), estMur(), lireFichier(), obstaclesDePose(), obstaclesLocaux() (+10 more)

### Community 33 - "sifflet.js"
Cohesion: 0.05
Nodes (40): evasement(), FIN, lireMain(), MainSifflet, POING, ROSE, TENDU, AXE (+32 more)

### Community 34 - "maison.js"
Cohesion: 0.09
Nodes (45): construire(), tris(), ANNEAU, CHEVILLE, chevron(), CLOU, CYC, DESSOUS() (+37 more)

### Community 35 - "avatar.js"
Cohesion: 0.10
Nodes (40): AVANT, BIJOU_COLORS, BIJOU_NAMES, CLOTH_COLORS, CLOTH_NAMES, CUIR, DENIM, EYES (+32 more)

### Community 36 - "yeuxVolume.js"
Cohesion: 0.07
Nodes (38): BLINKABLE, cellUV(), CHEEK, EXPRESSIONS, EYE, FACE, faceGeometry(), IRIS (+30 more)

### Community 37 - "Rochers (30 424)"
Cohesion: 0.08
Nodes (43): Rochers (30 424), Rochers moussus (19 503), Île : Banc des os [banc-des-os-1], Île : Banc des os [banc-des-os-2], Île : Banc des os [banc-des-os-3], Île : Les Cascades sacrées, Île : La Grande Falaise, Île : Falaise oubliée [falaise-oubliee-2] (+35 more)

### Community 38 - "Chemins"
Cohesion: 0.11
Nodes (11): aplanir(), cle(), coeurDeCases(), planLocal(), bitsVoisins(), cleCase(), Chemins, cleCalque() (+3 more)

### Community 39 - "Carte3D.js"
Cohesion: 0.11
Nodes (19): Carte3D, damp(), nuit(), ZOOM_MOINS, ZOOM_PLUS, angleCourt(), borner(), CARTE (+11 more)

### Community 40 - "Player.js"
Cohesion: 0.08
Nodes (20): arriveIntent(), climbable(), COUPS, ESQUIVES, interpolate(), resetMotor(), resteCap(), stepMotor() (+12 more)

### Community 41 - "stateStep()"
Cohesion: 0.17
Nodes (41): advance(), airStep(), bonk(), bonkStep(), clamp(), dodgeAdvance(), dodgeStep(), emit() (+33 more)

### Community 42 - "appareils.js"
Cohesion: 0.13
Nodes (37): aCheval(), adoucir(), aire2(), ame(), appareil(), appareilLeger(), assise(), bloc() (+29 more)

### Community 43 - "Chenes.js"
Cohesion: 0.07
Nodes (22): prepasseFeuille(), boule, CARTE, cartesFeuilles(), champ, CHENE, Chenes, FACES (+14 more)

### Community 44 - "HerbeSystem.js"
Cohesion: 0.11
Nodes (35): Bleuets (semé dans les prés fleuris), Boutons d'or (semé dans les prés fleuris), Coquelicots (semé dans les prés fleuris), Lupins (semé dans les prés fleuris), Marguerites (semé dans les prés fleuris), scripts/modeles/fleurs/blender, fleurs.glb, Niveau graphique 3 sur 5 : sculpté, ou détaillé avec de vraies matières (+27 more)

### Community 45 - "CreationUI.js"
Cohesion: 0.13
Nodes (21): actif(), ajouterCouleurs(), bouton(), CHAPERONS, couleursMur(), CreationUI, deg(), DIAMETRES (+13 more)

### Community 46 - "autotile.js"
Cohesion: 0.11
Nodes (36): decaler(), hash(), aire(), assombrir(), B, coinDroit(), COINS, coinsCase() (+28 more)

### Community 47 - "falaises.js"
Cohesion: 0.09
Nodes (21): FAL, FAL_U, falStrate(), falStrateInv(), falWarp(), _o, warpGLSL, BANDES (+13 more)

### Community 48 - "SousBois.js"
Cohesion: 0.13
Nodes (36): Assets : Arbres, Assets : Plantes et fleurs, Herbe des prés (semée partout où le sol est herbu), Terres ajoutées (Atelier du monde), Manoir aux tourelles (3), Grands sapins (369), Amanites du bois de sapins (8), Branches mortes du bois de sapins (230) (+28 more)

### Community 49 - "pnj/genome.js"
Cohesion: 0.10
Nodes (32): AGES, BARBES, BORNES, BOUCHES, CARNATIONS, CHEVEUX, CORPULENCES, COUCHES (+24 more)

### Community 50 - "carteFond.js"
Cohesion: 0.09
Nodes (29): Chênes (7 209), scripts/modeles/chene/blender, chene.glb, Prochain pas graphique, Chênes (niveau 4 sur 5) : Tous les chênes se ressemblent : sculpter une deuxième silhouette et les grouper en bosquets., borne(), CHEMIN, CHEMIN_DEFAUT, couleurMer() (+21 more)

### Community 51 - "combatPose.js"
Cohesion: 0.10
Nodes (34): abat, BAS, BUT, caches, CANAUX, clamp(), COMBAT, combatPose() (+26 more)

### Community 52 - "navigation.js"
Cohesion: 0.08
Nodes (25): Interactions, addObstacle(), cellKey(), cielSous(), _co, _d, distanceMer(), grid (+17 more)

### Community 53 - "manoir-beffroi/index.js"
Cohesion: 0.06
Nodes (32): ARDOISES, _ax, Bati, _c, _c2, C_TERRE, [cA, sA], CERCLES (+24 more)

### Community 54 - "BetesModeles.js"
Cohesion: 0.10
Nodes (22): amorti(), avancerVue(), creerVue(), ecartAngle(), foulee(), frac(), lisse(), PAS (+14 more)

### Community 55 - "toonMaterial()"
Cohesion: 0.14
Nodes (28): assembleBuilder(), assembleCreature(), assembleKind(), assembleMesh(), assemblePart(), flat(), _id, materiaux() (+20 more)

### Community 56 - "water.js"
Cohesion: 0.09
Nodes (26): COPIE, copierScene(), preparer(), ancienneHoule(), NUAGES_CARTE, OPTIQUE, reglerCamera(), boucle() (+18 more)

### Community 57 - "Habitants"
Cohesion: 0.13
Nodes (6): canStand(), angle(), arrondi(), bornerRayon(), damp(), Habitants

### Community 58 - "models/lieux.js"
Cohesion: 0.11
Nodes (29): AILE, ballon(), ballonNavire(), BANDE, CREME, dirigeable(), F, helice() (+21 more)

### Community 59 - "airBois.js"
Cohesion: 0.08
Nodes (23): c, carte, carteCouvert(), CONTACT, LITIERE_U, AIR_U, AirBois, boisAutour() (+15 more)

### Community 61 - "manoirBeffroi()"
Cohesion: 0.17
Nodes (31): atelier(), barre(), boite(), bouquet(), chambranle(), cl(), cm(), courbe() (+23 more)

### Community 62 - "h()"
Cohesion: 0.11
Nodes (4): h(), replay(), SousTitre, UI

### Community 63 - "PetiteFaune.js"
Cohesion: 0.11
Nodes (25): Sauterelles, passereaux et moucherons (autour du joueur, dans les prés), _a, _e, _m, nuees(), _q, _s, _t (+17 more)

### Community 64 - "Sailing.js"
Cohesion: 0.13
Nodes (12): damp(), idealTrim(), lerpAngle(), pointOfSail(), Sailing, smoothDamp(), BOAT_ORDER, BOATS (+4 more)

### Community 65 - "edition/formes.js"
Cohesion: 0.15
Nodes (25): amplitude(), appliquerFormes(), champ(), champs, dunes(), fonduForme(), grouperGardes(), lire() (+17 more)

### Community 66 - "faces.js"
Cohesion: 0.12
Nodes (25): appliquerFaces(), cache(), COS_SEED, COS_VOISIN, couleurMoyenne(), dansTriangle(), dot3(), ecart() (+17 more)

### Community 68 - "rouletteArmes.js"
Cohesion: 0.15
Nodes (17): angleCase(), arme(), armeEnCase(), ARMES, caseVisee(), modelePorte(), MODELES, PAR_CASE (+9 more)

### Community 69 - "Character"
Cohesion: 0.12
Nodes (7): Character, hairSpring(), modelePerso(), teteModele(), axisInRoot(), createArmDynamics(), creerVirage()

### Community 70 - "OutilCiel"
Cohesion: 0.18
Nodes (9): actif(), bouton(), choix(), curseur(), deg(), el(), fmt(), ligne() (+1 more)

### Community 71 - "AudioEngine.js"
Cohesion: 0.11
Nodes (21): CHANNEL_LABELS, CHANNELS, PENTA, allureLame(), bande(), COUPS_LAME, hasard(), MODES (+13 more)

### Community 72 - "Gather.js"
Cohesion: 0.13
Nodes (19): flowerItemFor(), HARVEST, rollBug(), rollDrops(), rollFish(), strikeTime(), TIER_NAMES, TOOL_NAMES (+11 more)

### Community 73 - "chateau-sommet/index.js"
Cohesion: 0.14
Nodes (23): Château du Sommet (1), scripts/modeles/chateau/blender, chateau.glb, Prochain pas graphique, Château du Sommet (niveau 3 sur 5) : Étape 7 de docs/chateau/PLAN.md : cuire textures et relief, brancher une version lointaine (chateau_loin.glb n'est chargé par rien)., chateauFondations(), donjon(), enceinte(), F (+15 more)

### Community 74 - "echarpeTissu.js"
Cohesion: 0.13
Nodes (18): defaultAvatar(), drape(), EcharpeTissu, etoffe(), lisse(), pli(), profondeur(), reposPan() (+10 more)

### Community 75 - "Cheval.js"
Cohesion: 0.15
Nodes (11): ALLURES, angle(), _axe, Cheval, CLIPS, damp(), lecture(), NAV (+3 more)

### Community 76 - "Golem.js"
Cohesion: 0.08
Nodes (26): AVANT, AXES, _bassin, _but, _cheville, COTES, _dir, DOIGTS (+18 more)

### Community 77 - "pasPoses.js"
Cohesion: 0.16
Nodes (19): cheville(), _a, avanceCheville(), borne(), chevilleSur(), DEBOUT, DERAPE, doux() (+11 more)

### Community 78 - "ciel/relief.js"
Cohesion: 0.17
Nodes (23): buildCielMesh(), cache, cielAt(), cielContext(), DECOR, dessousAt(), dessousQ(), dessusAt() (+15 more)

### Community 79 - "OutilFormes"
Cohesion: 0.16
Nodes (4): fmt(), OutilFormes, tirer(), poserForme()

### Community 80 - "vieux-villageois/maillage.js"
Cohesion: 0.13
Nodes (21): cache, geometrieGuilhem(), MASSE, RESTE, LOIN, PAUPIERE, PRES, REST (+13 more)

### Community 81 - "nappes.js"
Cohesion: 0.15
Nodes (21): abondance(), communaute, densite(), massif(), fleur(), FLEURS_PRESETS, fleursGeometrie(), fleursMaterial() (+13 more)

### Community 82 - "herbeLoin.js"
Cohesion: 0.11
Nodes (14): BRINS, cellulesLoin(), HerbeLoin, PALIERS_LOIN, partHerbe(), patchTouffes(), smooth(), TOUFFES (+6 more)

### Community 83 - "state.js"
Cohesion: 0.15
Nodes (22): exportSave(), loadSave(), openDB(), readImportFile(), writeSave(), createDefaultState(), LEGACY_KEYS, LEGACY_SETTINGS (+14 more)

### Community 84 - "accessoires/casquette.js"
Cohesion: 0.16
Nodes (23): DEFAUT_PERSO, PERSO, bas(), bordY(), _c, calotte(), CASQUETTE, casquetteGeometry() (+15 more)

### Community 85 - "Habillage.js"
Cohesion: 0.10
Nodes (25): MATIERES, _c4, carteCote(), coteDansLeMonde(), _e4, FANIONS, FEUILLAGE, fini() (+17 more)

### Community 86 - "boucles.js"
Cohesion: 0.10
Nodes (14): _a, BALANCE, balancer(), BAS, Boucles, _d, _m, _mr (+6 more)

### Community 87 - "PnjSculpte.js"
Cohesion: 0.12
Nodes (16): applyJoints(), BASE, _c, REGARD, _t, viser(), ALLURE, ALLURE_GUILHEM (+8 more)

### Community 88 - "tshirtAmple.js"
Cohesion: 0.16
Nodes (24): bord(), cle(), COL, CORPS, corpsAmple(), coupe(), coupeA(), crete() (+16 more)

### Community 89 - "HerbeSystem"
Cohesion: 0.12
Nodes (6): champDeSecours(), dataTexture(), especesMaillages(), HerbeSystem, PRESET_ORDER, materiauxCuisson()

### Community 90 - "OutilCiel.js"
Cohesion: 0.17
Nodes (21): hashString(), couleur, COUL, angle(), BAS, BORNES, CASCADE_DEFAUT, cl() (+13 more)

### Community 91 - "jupeTissu.js"
Cohesion: 0.16
Nodes (13): CAGE, distSegment(), JAMBES, JupeTissu, collisions(), creerTissu(), mesurerCompression(), normalesTissu() (+5 more)

### Community 92 - "MiniMap"
Cohesion: 0.15
Nodes (5): el(), Reperes, MiniMap, placer(), rotationCap()

### Community 93 - "expressions.js"
Cohesion: 0.13
Nodes (13): CALMES, copie(), GESTES_NUIT, GESTES_VIE, melange(), miroir(), PAIRES, REPOS (+5 more)

### Community 94 - "climbStep()"
Cohesion: 0.16
Nodes (23): abscisseMur(), approach(), bordMur(), clearClimb(), climbStep(), doux(), ecartMur(), hautMur() (+15 more)

### Community 95 - "repos.js"
Cohesion: 0.14
Nodes (15): AVANT, BRAS, clamp(), GESTES, _h, lisse(), _m, NOMS (+7 more)

### Community 96 - "Pipeline.js"
Cohesion: 0.11
Nodes (17): _c, CIEL, CIEL_ON, _dir, fsCam, fsGeo, _fwd, LUMIERE (+9 more)

### Community 97 - "entre()"
Cohesion: 0.22
Nodes (7): adouci(), ecartAngle(), entre(), Essaims, placeHerbe(), Sauterelles, Volees

### Community 98 - "Golem"
Cohesion: 0.18
Nodes (5): Golem, plierGenou(), rotuleGeo(), viseeGolem(), tranchant()

### Community 99 - "maison/pieces.js"
Cohesion: 0.19
Nodes (20): pierreAjustee(), ardoiseFendue(), boisBoite(), boisCourbe(), boisPlaque(), boisPlein(), choix(), COS_USE (+12 more)

### Community 100 - "Habitants.js"
Cohesion: 0.12
Nodes (18): GENOME, source, metierDe(), NOMMES, nomsVillageois(), PAR_ILE, PAR_METIER, PRENOMS (+10 more)

### Community 101 - "CameraRig"
Cohesion: 0.12
Nodes (6): CameraRig, damp(), DISTANCES, lerpAngle(), wrapAngle(), computeHorizonDip()

### Community 102 - "Titre.js"
Cohesion: 0.19
Nodes (15): BAS, damp(), HAUT, MODIFS, RETOUR, titreAPasser(), VALIDER, creerMenu() (+7 more)

### Community 103 - "MusiqueJeu"
Cohesion: 0.17
Nodes (6): affronte, choisirMoment(), MOMENTS, MusiqueJeu, NUIT, PISTES

### Community 104 - "effetsCoup.js"
Cohesion: 0.12
Nodes (14): _blanc, CHAUD, FORCE, LAME, LUEUR, PALE, POUSSIERE, ageAuSol() (+6 more)

### Community 105 - "contactLame.js"
Cohesion: 0.13
Nodes (17): _c, CODE, contact(), HAUT, _m, _p, _q, _s (+9 more)

### Community 106 - "interieur.js"
Cohesion: 0.15
Nodes (19): NP, _a, AXE_U, _b, _c, contourBaie(), COULEURS, etendue() (+11 more)

### Community 107 - "Pipeline"
Cohesion: 0.20
Nodes (3): lin(), makeRT(), Pipeline

### Community 109 - "m()"
Cohesion: 0.16
Nodes (11): ACCORDS, clamp(), evenements(), GAMME, hz(), MESURES, partiels(), PianoTitre (+3 more)

### Community 110 - "YeuxVolume"
Cohesion: 0.16
Nodes (6): bordsOeil(), epaisseur(), indexGrossier(), POINTES, surfaceGlobe(), YeuxVolume

### Community 111 - "groundAt()"
Cohesion: 0.18
Nodes (3): Decor, groundAt(), pickGround()

### Community 112 - "coeurs.js"
Cohesion: 0.16
Nodes (15): coeur(), Coeurs, defs(), DESSIN, ECHELLE, el(), epine(), EPINES (+7 more)

### Community 113 - "sentiers.js"
Cohesion: 0.17
Nodes (13): Balises, BOITES, CASES, CIMES, cle(), horsSentier(), massifEn(), montagnes() (+5 more)

### Community 114 - "sky.js"
Cohesion: 0.17
Nodes (12): axesGalaxie(), preparerVoute(), Sky, direction(), ETOILES_COULEURS, GALAXIES, genererVoute(), NEBULEUSES_COULEURS (+4 more)

### Community 115 - "daycycle.js"
Cohesion: 0.14
Nodes (15): HEURE, BERGER, canonicalHour(), COLOR_FIELDS, DayCycle, etoileDuBerger(), GRADE_FIELDS, grey (+7 more)

### Community 116 - "grab()"
Cohesion: 0.17
Nodes (13): Lot, climbBase(), grab(), rebase(), trunkLimits(), tryGrab(), CACHE, geo() (+5 more)

### Community 117 - "vegetation.js"
Cohesion: 0.18
Nodes (12): kind(), herbe(), rocher(), rocherMousse(), sculpte(), BUILDERS, kindModel(), modelCache (+4 more)

### Community 118 - "coupes/chibi.js"
Cohesion: 0.12
Nodes (17): cap(), CAP_C, COUCHEE, DRESSEE, FRANGE, HAIR_STYLES, _m, _n (+9 more)

### Community 119 - "placement.js"
Cohesion: 0.16
Nodes (15): BLADE_AREA, bladesAt(), bladeWidth(), brinsUtiles(), cellsForTile(), couverture(), fract(), hash12() (+7 more)

### Community 120 - "rivers.js"
Cohesion: 0.25
Nodes (13): ruban(), chutesCours(), EauxPosees, mailleCours(), mailleLac(), buildFallFoam(), buildLake(), buildRivers() (+5 more)

### Community 121 - "Titre"
Cohesion: 0.24
Nodes (5): attendre(), Titre, imageFluide(), choisir(), entreesVisibles()

### Community 122 - "IlesPosees.js"
Cohesion: 0.17
Nodes (16): Cascades des îles du ciel (7), Assets : Monuments, ruines et ciel, Le ciel, Îles du ciel (10), solSous(), Prochain pas graphique, Cascades des îles du ciel (niveau 2 sur 5) : Reprendre l'eau des rivières refaites (écume, transparence, soleil)., Prochain pas graphique, Îles du ciel (niveau 1 sur 5) : Donner à la roche suspendue la matière et le relief des falaises., bouffees() (+8 more)

### Community 123 - "marche.js"
Cohesion: 0.17
Nodes (8): borne(), CHEVILLES, HAUT, lisse(), Marche, poserPied(), Ronde, SEMELLE

### Community 124 - "manoir-beffroi/physique.js"
Cohesion: 0.12
Nodes (15): ATELIER, chaine(), CHEMINEE, CORPS, ESCALADE, GALERIE, murs(), PERRON (+7 more)

### Community 125 - "nuages.js"
Cohesion: 0.16
Nodes (13): CAM, COUCHE, couverture(), hauteurVue(), lumiereNuages(), NUAGES_VUS, Passe, QUALITE_NUAGES (+5 more)

### Community 126 - "Combat.js"
Cohesion: 0.24
Nodes (9): arcLame(), ciblesTouchees(), distanceVerticale(), lerp(), reserveArc(), tourner(), Combat, lameActive() (+1 more)

### Community 129 - "PontsEnJeu.js"
Cohesion: 0.20
Nodes (12): Passerelle de chêne (1), Prochain pas graphique, Passerelle de chêne (niveau 3 sur 5) : Sculpter sous Blender les poteaux et les planches (fentes, bords usés, mousse) : pièces encore trop droites., reprendreHasard(), piecesBois(), piecesPierre(), plancher(), chantier(), piecesDe() (+4 more)

### Community 130 - "VisageMobile"
Cohesion: 0.19
Nodes (3): gesteYeux(), VisageMobile, reliefPeau()

### Community 131 - "course.js"
Cohesion: 0.23
Nodes (15): allure(), ALLURES, appui(), BIAIS, borne(), doux(), hauteurHanche(), JAMBE (+7 more)

### Community 132 - "Vie"
Cohesion: 0.19
Nodes (5): ACCROCHE, degatsChute(), SOL, Vie, vieValide()

### Community 133 - "physique-blender.js"
Cohesion: 0.15
Nodes (11): APPROCHE, BLOC, COURTINES, disque(), ENCEINTE, FRONT, GRAND, rang() (+3 more)

### Community 135 - "NaviresMedievaux.js"
Cohesion: 0.15
Nodes (12): BOUTS, BAS, BOIS, carteLueur(), FONDU, matieres(), MATS, NIVEAUX (+4 more)

### Community 136 - ".trouver()"
Cohesion: 0.20
Nodes (11): chenesProches(), choisirPlace(), COTES, HAUTEURS, placeDevant(), rayonEcorce(), near(), obstacleAt() (+3 more)

### Community 138 - "semerModele()"
Cohesion: 0.21
Nodes (6): _d, GRILLE, _k, Peau, semerModele(), SEMIS

### Community 140 - "ContactLame"
Cohesion: 0.25
Nodes (3): ContactLame, croise(), matiereDuSol()

### Community 141 - "VoixEnfant"
Cohesion: 0.27
Nodes (4): AU_SOL, lecture(), MOMENTS, VoixEnfant

### Community 142 - "registry.js"
Cohesion: 0.18
Nodes (9): FICHES, BY_ID, CATEGORIES, categoryOf(), MODELS, ORDRE, STATUTS, TAILLES (+1 more)

### Community 143 - "Logo3d"
Cohesion: 0.21
Nodes (3): fondu(), Logo3d, studio()

### Community 144 - "lierre.js"
Cohesion: 0.21
Nodes (12): Lierre, jardinières et cordes à fanions (sur les bâtiments proches du joueur), Prochain pas graphique, Lierre, jardinières et cordes à fanions (niveau 3 sur 5) : Sculpter pots et jardinières sous Blender ; varier les feuilles du lierre., AUTOMNE, baieEn(), _e, feuilleGeo(), JEUNES, lierre() (+4 more)

### Community 145 - "visageMobile.js"
Cohesion: 0.27
Nodes (8): CASES, Bandes, bordsBouche(), borne(), bosse(), deplacerPeau(), mix(), pas()

### Community 146 - "tuning.js"
Cohesion: 0.21
Nodes (11): CLIMB_STATES, BASE_TUNING, bras(), cache, epauleX(), epauleY(), lateralAt(), os() (+3 more)

### Community 147 - "salle.js"
Cohesion: 0.35
Nodes (11): axeMur(), chaine(), dedans(), gondPorte(), obstaclesBattant(), obstaclesPorteFermee(), obstaclesSalle(), planchersSalle() (+3 more)

### Community 148 - "logo3d.js"
Cohesion: 0.38
Nodes (10): CADRE, ETOILE, arriver(), borne(), emporter(), fremir(), planer(), rafale() (+2 more)

### Community 149 - "IlesCelestes.js"
Cohesion: 0.19
Nodes (8): _c, cascadeTexture(), IlesCelestes, _m, _p, _q, _s, _up

### Community 151 - "nuitCeleste.js"
Cohesion: 0.21
Nodes (8): Aurores, _c, CAM, forceAurore(), passe(), peindreGalaxies(), QUALITE_AURORES, TRI

### Community 152 - "navires.js"
Cohesion: 0.19
Nodes (12): [_a, _b, _c], AXE, BOIS, dansNavire(), demiA(), EAU, ecarter(), LARGE (+4 more)

### Community 153 - "Épée, hache et bouclier (portés par le joueur)"
Cohesion: 0.21
Nodes (12): Épée, hache et bouclier (portés par le joueur), Assets : Personnages, Golem de pierre (1), scripts/modeles/epee/blender, scripts/modeles/golem/blender, bouclier.glb, epee.glb, epee_loin.glb (+4 more)

### Community 154 - "Navires médiévaux, voiles gonflées (20)"
Cohesion: 0.29
Nodes (12): Dirigeables (2), Assets : Bateaux et dirigeables, La mer et le fleuve, Navires médiévaux, voiles gonflées (20), Navires médiévaux, voiles à demi roulées (20), Navires médiévaux, voiles serrées, au mouillage (8), scripts/modeles/navire/blender, navire/navire.glb (+4 more)

### Community 155 - ".u()"
Cohesion: 0.39
Nodes (10): couNu(), ecart(), FORME, lisse(), poignetNu(), relief(), colAmple(), poser() (+2 more)

### Community 156 - ".add()"
Cohesion: 0.20
Nodes (6): boiteGeo(), Cumul, GEO, NON_INDEXEES, poserCrochets(), poserRigole()

### Community 158 - "vagues.js"
Cohesion: 0.23
Nodes (10): _amp, assiette(), FORCES, forcesOndes(), houleEn(), lisse(), LONGUEURS, LU (+2 more)

### Community 159 - "sonSifflet.js"
Cohesion: 0.29
Nodes (8): bande(), bas(), CHANTS, ECHOS, hasard(), hauteur(), lisse(), sonSifflet()

### Community 160 - "Creation.js"
Cohesion: 0.18
Nodes (7): boiteEspece(), BOITES, COUL, faceMaillage(), memeCible(), TENUES, avecFace()

### Community 162 - "FlotteFleuve.js"
Cohesion: 0.25
Nodes (6): FlotteFleuve, cercles(), FLOTTE, GABARIT, naviguer(), pointA()

### Community 163 - "Chaleur.js"
Cohesion: 0.29
Nodes (6): ILE_BY_ID, ChaleurVolcan, eventsVolcan(), N_VOILE, quad(), tirage()

### Community 166 - "salto.js"
Cohesion: 0.38
Nodes (9): angleSalto(), clamp(), finSalto(), graviteVol(), lisse(), pasSalto(), saltoPose(), V (+1 more)

### Community 168 - "appareil.js"
Cohesion: 0.42
Nodes (9): aire(), aretes(), baieArc(), baieRect(), couper(), deformer(), panPerce(), pierresAjustees() (+1 more)

### Community 169 - "SousBois"
Cohesion: 0.29
Nodes (3): sousboisMaterial(), regleDe(), SousBois

### Community 170 - "traceur.js"
Cohesion: 0.29
Nodes (8): adoucir(), decroiser(), ecarter(), LONG, PASSES, regulier(), TOURNER, VIRAGE

### Community 171 - "SonsForet"
Cohesion: 0.44
Nodes (4): forceCascade(), rand(), SonsForet, tambour()

### Community 173 - ".a()"
Cohesion: 0.28
Nodes (3): ChoixRepliques, TABLE, ancrer()

### Community 174 - "Coque et berceau du navire-forteresse — BAT-014"
Cohesion: 0.22
Nodes (8): Captures (27/10/2026, catalogue), Coque et berceau du navire-forteresse — BAT-014, DA retenue, Historique, Mesures, Physique (`physique.js`), Proportions face à la référence, Écarts restants

### Community 175 - "inventoryPreview.js"
Cohesion: 0.28
Nodes (7): REALISTE, build(), characterPreview(), dessiner(), etapeFinale(), STUDIO, _taille

### Community 176 - "poserFleurs()"
Cohesion: 0.28
Nodes (9): feuilleGeo(), fleurGeo(), ouvertEn(), poserFleurs(), poserLierre(), potGeo(), surMur(), touffe() (+1 more)

### Community 177 - "lointain.js"
Cohesion: 0.31
Nodes (5): Lointain, PLANS, profil(), ruban(), VUE

### Community 179 - "hacheModele.js"
Cohesion: 0.36
Nodes (7): cartesDe(), chargements, charger(), equiperHache(), equiperSimple(), HACHE, PLACEMENTS

### Community 180 - ".constructor()"
Cohesion: 0.36
Nodes (6): reglerPerso(), bande(), ordreOpaque(), perce(), rang(), rangs

### Community 181 - "revers.js"
Cohesion: 0.36
Nodes (6): ALLURES, borne(), cles(), NEUTRE, poseRevers(), REVERS

### Community 182 - "virage.js"
Cohesion: 0.46
Nodes (7): borne(), doux(), fouleeVirage(), pasVirage(), ressort(), serrage(), VIRAGE

### Community 183 - "Owl.js"
Cohesion: 0.32
Nodes (4): damp(), Owl, build(), buildHibou()

### Community 184 - "Moulin-tour du plateau — BAT-013"
Cohesion: 0.25
Nodes (7): Captures (26/10/2026, catalogue, rendu « jeu »), DA retenue, Historique, Mesures (26/10/2026, après la revue d'Evis-critique), Moulin-tour du plateau — BAT-013, Proportions face à la référence, Écarts restants

### Community 185 - "Mât et voile du navire-forteresse — BAT-018"
Cohesion: 0.25
Nodes (7): Captures (31/10/2026, catalogue), DA retenue, Historique, Mesures, Mât et voile du navire-forteresse — BAT-018, Physique (`physique.js`), Écarts restants et notes pour la pose (E8)

### Community 186 - "Tour-moulin centrale du navire-forteresse — BAT-017"
Cohesion: 0.25
Nodes (7): Captures (27/10/2026, catalogue), DA retenue, Historique, Mesures, Physique (`physique.js`), Tour-moulin centrale du navire-forteresse — BAT-017, Écarts restants et notes pour la pose (E8)

### Community 187 - "partModel()"
Cohesion: 0.39
Nodes (4): partModel(), cap(), Dirigeables, placer()

### Community 188 - "Nef effondrée du plateau — MON-014"
Cohesion: 0.25
Nodes (7): Captures (26/10/2026, catalogue, rendu « jeu »), DA retenue, Historique, Mesures (26/10/2026, après le 1er tour de revue), Nef effondrée du plateau — MON-014, Physique, Écarts restants

### Community 190 - "titrePlan.js"
Cohesion: 0.43
Nodes (7): ASSIS, clamp(), JEU, noterVue(), planTitre(), souple(), viser()

### Community 192 - "NaviresMedievaux"
Cohesion: 0.32
Nodes (3): geometrie(), NaviresMedievaux, niveauA()

### Community 193 - "cacherChargement()"
Cohesion: 0.43
Nodes (4): game, cacherChargement(), ecran(), montrerChargement()

### Community 194 - "Assets : Paysage"
Cohesion: 0.29
Nodes (7): Assets : Paysage, Mer, fleuve et rivières, Montagnes et parois, Terre des sentiers, Prochain pas graphique, Mer, fleuve et rivières (niveau 4 sur 5) : Avis de Hugo sur les rivières, puis étape 5 (version allégée, cadence)., Prochain pas graphique, Montagnes et parois (niveau 3 sur 5) : Pics lointains un peu mous : leur donner une silhouette nette et de la matière au loin., Prochain pas graphique, Terre des sentiers (niveau 4 sur 5) : Validation en jeu par Hugo.

### Community 200 - "epeeModele.js"
Cohesion: 0.47
Nodes (5): charger(), EPEE, finesse(), hauteurEpee(), placerEpee()

### Community 203 - "Dirigeable — NAV-012"
Cohesion: 0.33
Nodes (5): DA retenue, Dirigeable — NAV-012, Historique, Mesures (`node scripts/modeles/mesure.mjs NAV-012 --json`), Écarts restants

### Community 204 - "Manoir au beffroi — BAT-025"
Cohesion: 0.33
Nodes (5): DA retenue, Historique, Manoir au beffroi — BAT-025, Mesures (`node scripts/modeles/mesure.mjs BAT-025 --json`, 29/11/2026), Écarts restants

### Community 205 - "Moulin à vent — BAT-004"
Cohesion: 0.33
Nodes (5): DA retenue, Historique, Mesures (25/10/2026), Moulin à vent — BAT-004, Écarts restants

### Community 206 - "Château du Sommet givré — MON-015"
Cohesion: 0.33
Nodes (5): Château du Sommet givré — MON-015, DA retenue, Historique, Pose et rendu, Écarts restants

### Community 207 - "Muret effondré — MON-010"
Cohesion: 0.33
Nodes (5): DA retenue, Historique, Mesures (25/10/2026), Muret effondré — MON-010, Écarts restants

### Community 208 - "nommes.js"
Cohesion: 0.40
Nodes (4): C, genomeNomme(), GENOMES_NOMMES, PNJ_NOMMES

### Community 211 - "Nef effondrée du plateau (2)"
Cohesion: 0.40
Nodes (5): Tour-moulin centrale du navire-forteresse (1), Nef effondrée du plateau (2), Niveau graphique 2 sur 5 : détail construit pièce par pièce, encore en couleurs unies, Prochain pas graphique, Tour-moulin centrale du navire-forteresse (niveau 2 sur 5) : Même reprise que le moulin-tour : pièces communes et matières du catalogue, aujourd'hui en couleurs unies., Prochain pas graphique, Nef effondrée du plateau (niveau 2 sur 5) : Pierres sculptées et matière de pierre avec relief : la nef est encore en couleurs unies.

### Community 212 - "Cochon — ANI-029"
Cohesion: 0.40
Nodes (4): Cochon — ANI-029, DA retenue, Historique, Écarts restants

### Community 213 - "Hibou cartographe — ANI-027"
Cohesion: 0.40
Nodes (4): DA retenue, Hibou cartographe — ANI-027, Historique, Écarts restants

### Community 214 - "Mouton — ANI-001"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Mouton — ANI-001, Écarts restants

### Community 215 - "Vache — ANI-003"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Vache — ANI-003, Écarts restants

### Community 216 - "Barque — NAV-002"
Cohesion: 0.40
Nodes (4): Barque — NAV-002, DA retenue, Historique, Écarts restants

### Community 217 - "Goélette — NAV-004"
Cohesion: 0.40
Nodes (4): DA retenue, Goélette — NAV-004, Historique, Écarts restants

### Community 218 - "Radeau — NAV-001"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Radeau — NAV-001, Écarts restants

### Community 219 - "Voilier — NAV-003"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Voilier — NAV-003, Écarts restants

### Community 220 - "Échoppe — BAT-012"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Écarts restants, Échoppe — BAT-012

### Community 221 - "Manoir aux tourelles — BAT-024"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Manoir aux tourelles — BAT-024, Écarts restants

### Community 222 - "Moulin à eau — BAT-005"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Moulin à eau — BAT-005, Écarts restants

### Community 223 - "Ateliers — DEC-014 à DEC-017"
Cohesion: 0.40
Nodes (4): Ateliers — DEC-014 à DEC-017, DA retenue, Historique, Écarts restants

### Community 224 - "Curiosites — DEC-010 à DEC-018"
Cohesion: 0.40
Nodes (4): Curiosites — DEC-010 à DEC-018, DA retenue, Historique, Écarts restants

### Community 225 - "Jardin — DEC-001 à DEC-009"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Jardin — DEC-001 à DEC-009, Écarts restants

### Community 226 - "Ruines — MON-001 à MON-002"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Ruines — MON-001 à MON-002, Écarts restants

### Community 227 - "Flotteur de pêche — OBJ-020"
Cohesion: 0.40
Nodes (4): DA retenue, Flotteur de pêche — OBJ-020, Historique, Écarts restants

### Community 228 - "Tresors — OBJ-012 à OBJ-016"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Tresors — OBJ-012 à OBJ-016, Écarts restants

### Community 229 - "Mobilier depart — STR-020 à STR-026"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Mobilier depart — STR-020 à STR-026, Écarts restants

### Community 230 - "Ponton — STR-002"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Ponton — STR-002, Écarts restants

### Community 231 - "Accessoires — PER-020 à PER-023, PER-028 à PER-031"
Cohesion: 0.40
Nodes (4): Accessoires — PER-020 à PER-023, PER-028 à PER-031, DA retenue, Historique, Écarts restants

### Community 232 - "Corps et visage — PER-001"
Cohesion: 0.40
Nodes (4): Corps et visage — PER-001, DA retenue, Historique, Écarts restants

### Community 233 - "Coupes — PER-026 (PER-002 à PER-007 retirées)"
Cohesion: 0.40
Nodes (4): Coupes — PER-026 (PER-002 à PER-007 retirées), DA retenue, Historique, Écarts restants

### Community 234 - "Crayon d'étude — PER-024"
Cohesion: 0.40
Nodes (4): Crayon d'étude — PER-024, DA retenue, Historique, Écarts restants

### Community 235 - "Outils — PER-025"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Outils — PER-025, Écarts restants

### Community 236 - "Tenues — PER-008 à PER-019, PER-027"
Cohesion: 0.40
Nodes (4): DA retenue, Historique, Tenues — PER-008 à PER-019, PER-027, Écarts restants

### Community 237 - "Herbe — PLA-016"
Cohesion: 0.40
Nodes (4): DA retenue, Herbe — PLA-016, Historique, Écarts restants

### Community 238 - "Blocs — ROC-001 à ROC-002"
Cohesion: 0.40
Nodes (4): Blocs — ROC-001 à ROC-002, DA retenue, Historique, Écarts restants

### Community 240 - "matrices.js"
Cohesion: 0.60
Nodes (4): _e, etat(), majMatrices(), monde()

## Knowledge Gaps
- **1181 isolated node(s):** `DISTANCES`, `JOURS`, `MOIS`, `HAUT`, `BAS` (+1176 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `mulberry32()` connect `mulberry32()` to `navire-coque/index.js`, `PontsEnJeu.js`, `IslandManager.js`, `mer.js`, `builder.js`, `IslandFauna`, `PlaceDepart.js`, `Game.js`, `lierre.js`, `pierre.js`, `navires.js`, `manoir-tourelles/index.js`, `zones.js`, `ruines-alternative/index.js`, `.add()`, `Habillage`, `maison.js`, `falaises.js`, `poserFleurs()`, `pnj/genome.js`, `manoir-beffroi/index.js`, `toonMaterial()`, `Habitants`, `models/lieux.js`, `partModel()`, `manoirBeffroi()`, `chateau-sommet/index.js`, `ciel/relief.js`, `Habillage.js`, `PnjSculpte.js`, `maison/pieces.js`, `Habitants.js`, `.init()`, `m()`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Why does `toonMaterial()` connect `toonMaterial()` to `navire-coque/index.js`, `VisageMobile`, `IslandManager.js`, `IslandManager`, `AirRide.js`, `NaviresMedievaux.js`, `builder.js`, `coupes/index.js`, `IslandFauna`, `PlaceDepart.js`, `globals.js`, `visageMobile.js`, `jardin/index.js`, `Character.js`, `IlesCelestes.js`, `persoModele.js`, `Habillage`, `yeuxVolume.js`, `Chemins`, `Chenes.js`, `hacheModele.js`, `BetesModeles.js`, `Owl.js`, `Gather`, `PetiteFaune.js`, `Character`, `epeeModele.js`, `Gather.js`, `echarpeTissu.js`, `Cheval.js`, `Golem.js`, `Habillage.js`, `boucles.js`, `PnjSculpte.js`, `Golem`, `YeuxVolume`, `grab()`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Why does `AudioEngine` connect `AudioEngine` to `AudioEngine.js`, `.applyVolumes()`, `Game.js`, `.epee()`, `sonSifflet.js`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **What connects `DISTANCES`, `JOURS`, `MOIS` to the rest of the system?**
  _1181 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `navire-coque/index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.045199761478831244 - nodes in this community are weakly interconnected._
- **Should `vache/index.js` be split into smaller, more focused modules?**
  _Cohesion score 0.039366138448707254 - nodes in this community are weakly interconnected._
- **Should `mulberry32()` be split into smaller, more focused modules?**
  _Cohesion score 0.047257979192382296 - nodes in this community are weakly interconnected._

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
| Rochers | Rochers | 30 424 | terres ajoutées, La Grande Île et 39 autres | models/rochers/blocs/index.js |
| Rochers | Rochers moussus | 19 503 | terres ajoutées, La Grande Île et 35 autres | models/rochers/blocs/index.js |
| Bâtiments | Moulin-tour du plateau | 5 | La Grande Île | models/batiments/moulin-tour/index.js |
| Bâtiments | Manoir aux tourelles | 3 | La Grande Île, terres ajoutées | models/batiments/manoir-tourelles/index.js |
| Bâtiments | Manoir au beffroi | 1 | La Grande Île | models/batiments/manoir-beffroi/index.js |
| Bâtiments | Tour-moulin centrale du navire-forteresse | 1 | terres ajoutées | models/batiments/navire-moulin/index.js |
| Bâtiments | Échoppe | 1 | La Grande Île | models/batiments/echoppe/index.js |
| Ouvrages et mobilier | Cairns des sentiers | 193 | La Grande Île, terres ajoutées | world/chemins/Balises.js |
| Ouvrages et mobilier | Panneaux de bois | 8 | La Grande Île, terres ajoutées | models/ouvrages/mobilier-depart/index.js |
| Ouvrages et mobilier | Lanternes du départ et du port | 5 | La Grande Île | models/ouvrages/mobilier-depart/index.js |
| Ouvrages et mobilier | Bancs de bois | 5 | terres ajoutées, La Grande Île | models/ouvrages/mobilier-depart/index.js |
| Ouvrages et mobilier | Miroir sur pied | 1 | La Grande Île | models/ouvrages/mobilier-depart/index.js |
| Ouvrages et mobilier | Ponton du port | 1 | La Grande Île | models/ouvrages/ponton/index.js |
| Ouvrages et mobilier | Grand Pont du fleuve | 1 | La Grande Île | world/ponts/PontsEnJeu.js |
| Ouvrages et mobilier | Pont de pierre de la rivière | 1 | La Grande Île | world/ponts/PontsEnJeu.js |
| Ouvrages et mobilier | Passerelle de chêne | 1 | terres ajoutées | world/ponts/PontsEnJeu.js |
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

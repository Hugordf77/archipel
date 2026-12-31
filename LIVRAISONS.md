# Livraisons — Archipel

Point d'entrée pour une IA ou un nouvel arrivant : ce qui est livré, où ça vit, comment le vérifier, ce
qui est en cours. Mis à jour le 29/11/2026. À tenir à jour à chaque livraison (section « État courant »
et domaine concerné).

## Démarrer

- Jeu : `npm run dev`, puis http://localhost:5173 (les agents utilisent la configuration `ile` de
  `.claude/launch.json`, port 5174, pour ne pas gêner la partie de l'utilisateur).
- Catalogue des modèles : `/catalogue.html` ; tableau de bord de production : `/dashboard.html`.
- Tests : `npm test` (47 fichiers) ; build : `npm run build`.
- Outils de développement en jeu : `window.__ile` (`tp`, `setHour`, `frame`, `look`, `settle`, `capture`,
  `game.skipSave`).

## Où trouver le contexte

| Besoin | Lire |
| --- | --- |
| Vue d'ensemble, commandes, déplacements, sauvegarde, arborescence | `README.md` |
| Carte du code : communautés, nœuds centraux, liens inattendus | `graphify-out/GRAPH_REPORT.md`, `graphify-out/graph.html` ; requête : `graphify query "<question>"` |
| Règles de direction artistique des modèles | `docs/DA.md` |
| Rangement des modèles (un dossier par modèle) | `docs/modeles-arborescence.md` |
| Équipe d'agents et qui modifie quoi | `.claude/agents/equipe-production.md`, puis le fichier de chaque agent |
| Méthode pour créer ou reprendre un modèle | `.claude/skills/modele-3d/SKILL.md` |
| Fiche d'un modèle (DA retenue, écarts, historique) | `src/models/<catégorie>/<modèle>/FICHE.md` |

## Livré, par domaine

### Physique et locomotion du joueur

- **Moteur pur et déterministe** (ni THREE ni DOM) : `src/entities/locomotion/motor.js`. Modèle « cap +
  vitesse » : inertie de rotation par ressort amorti borné, glisse latérale, dérapage et demi-tour,
  roulade et enchaînement, saut, chute, rebords, pentes. Pas fixe de 1/120 s avec accumulateur : même
  trajectoire quelle que soit la cadence d'image.
- **Réglages** : `locomotion/tuning.js` (une table en unités SI ; profil `realiste` par défaut, `reactif`
  avec moins d'inertie ; `SURFACES` : vitesse, accélération et adhérence par sol).
- **Pose et retours** : `locomotion/pose.js` (`locomotionPose`, inclinaison, tête en course),
  `locomotion/feedback.js` (`LocoFeedback` : pas, poussière, sons), `locomotion/movement.js`
  (`approachVelocity`, `normalizePlanarInput`).
- **Raccord au monde** : `src/entities/Player.js` (sol, eau, nage, obstacles, glissement le long d'un
  obstacle) ; navigation `src/world/navigation.js` (`groundAt`, `obstacleAt`, `waterDepth`).
- **Épée, garde et esquives** : états du même moteur, voir « Coup d'épée ».
- **Tests** : `tests/locomotion.test.js` (cadence, allures, inertie, dérapage, roulade, saut, chute et
  rebords, pentes, clic pour aller, pose, trébucher, tête en course), `tests/player-movement.test.js`,
  `tests/water-physics.test.js`, `tests/collisions.test.js`.
- **Agent** : `locomotion-physique` (défauts reproductibles de déplacement, saut, chute, roulade, pente,
  collision ; ne touche pas aux modèles).
- **Course et virages** (22/12/2026, non commité) :
  - Pieds plantés : `locomotion/pasPoses.js` (`PasPoses`, réglages `PAS`, `DERAPE`), appelé par `Character.js` après
    `applyJoints` et la pose de repos. Chaque pied reste où il tombe jusqu'à sa poussée, sur terrain plat, en pente et en
    virage ; le départ part des pieds debout, l'arrêt finit par un petit pas qui les ramène sous les hanches.
  - Corps mené par la tête : `locomotion/virage.js` (`VIRAGE`, `pasVirage`) : tête, puis épaules, puis bassin ;
    inclinaison avancée pour pencher au début du virage ; foulée plus courte en virage serré (`fouleeVirage`, lue par
    `Player.js`).
  - Demi-tour : le corps se met en travers pendant le freinage, pivote sur le pied planté, toujours du même côté
    (`m.sens`, `resteCap` de `motor.js`), puis relance ; poses `skidPose` et `pivotPose`.
  - Déplacement : en course seulement, jusqu'à 6 % de vitesse en moins dans une courbe tenue (`turnLoss`). Le sprint, le
    dérapage et le temps du demi-tour gardent leurs réglages. Cadence : 3,5 appuis/s en course, 4,2 au sprint (`CADENCE`).
  - Mesurer : `npx vite-node scripts/rendu/mesure_course.js [parcours…]` (glissement, pied sous le sol, à-coups ; parcours
    de référence dans `parcours_course.js`) ; planches d'images : `scripts/rendu/course.js` dans `/catalogue.html`.
    Tests : `tests/virages.test.js` (22).
- **Salto dans le vide** (22/12/2026, non commité). Demande : « quand je saute de la falaise le personnage fasse une saute de
  salto decontracté et style ».
  - Un tour avant, groupé sans raideur, puis ouverture bras écartés et chute détendue ; les jambes se préparent au sol. Un
    seul tour, quelle que soit la hauteur.
  - Quand : au saut, ou en quittant le bord en courant (pas en marchant), si la trajectoire prévue passe à plus de 4 m
    au-dessus du sol ou de l'eau avec le temps de finir le tour. Vaut aussi depuis un rempart ou un toit. Jamais sur le plat,
    une marche, un talus de 3 m, en portant un objet, ni en sautant d'un tronc ou d'un mur.
  - Où : `locomotion/salto.js` (`volPrevu`, `pasSalto`, `angleSalto`, `saltoPose`, calcul pur) ; réglages `saltoVide`,
    `saltoElan`, `saltoLent`… de `tuning.js`. Ce n'est pas un état du moteur (toujours `JUMP` et `FALL`), donc réception,
    eau, prises, attaque et oiseau ne changent pas. `Player` : `env.niveau` (sol ou eau), `loco.saltoU`, `loco.saltoSol`.
    Coupé en plein tour, le corps finit sa rotation vers l'avant (`tourReste`, `Character.js`).
  - Images : `scripts/rendu/salto.js` (`studio` dans `/catalogue.html`, léger ; `planche` dans le jeu, jamais
    avec un deuxième jeu ou Blender ouvert : la mémoire sature). Tests : `tests/salto.test.js` (15).
- **Planchers posés et bâtiments visitables** (30/11/2026) : `navigation.js` `addPlanchers` / `removePlanchers`
  (segments de largeur, format des decks des lieux, lus par `groundAt` : sol « wood », marches de moins de 0,4 m
  montées seules) ; portes et salles des poses dans `src/gameplay/poses.js` (ci-dessous) ; caméra d'intérieur
  `CameraRig.distSalle` (rapprochée, plus à l'horizontale, entre les murs et sous le plafond ; posée par
  `Game.frame` via `Poses.salleA`). Tests : `tests/interieurs.test.js` (le vrai Player : porte fermée qui bloque,
  entrer, quatre coins, pousser contre chaque mur, ressortir ; trois maisons).
- **Grimper aux arbres, données des troncs** (partie C) : `grimpe: { tronc: [[x, y, z, r], …], sommet }`
  dans le `physique.js` des espèces grimpables (palmier pour l'instant), table `GRIMPE` de
  `physique.gen.js` ; l'obstacle de chaque arbre d'île porte `grimpe: { kind, x, y, z, rot, sc, def }`
  (`IslandManager.js`, `buildKind`), les 6 palmiers de la maison aussi (`world/home/props.js`,
  `PALMIER_MAISON`) ; `troncMonde()` (`world/navigation.js`) donne l'axe en coordonnées du monde. Format :
  `docs/modeles-arborescence.md`. Tests : `tests/troncs.test.js` (polyligne à moins de 1 cm du maillage :
  5,2 mm pour le palmier d'île, 3,7 mm pour la maison ; tronc qui disparaît avec son obstacle).
- **Grimper aux palmiers, moteur** (partie A, agent `locomotion-physique`) : états `CLIMB` et `CLIMB_TOP`
  dans `motor.js` (pas fixe), géométrie pure du tronc `locomotion/trunk.js` (`trunkFrame`, n(θ)), réglages
  « grimper aux troncs » de `tuning.js` (montée 1,5, descente 1,8, glissade 4 m/s, tour 2,4 rad/s,
  accroche au bord du corps à 0,45 m, saut arrière 4,5 m/s ± 60°, saut du sommet × 1,15,
  `regrabDelay` 0,35 s). `Player` : `env.trunks` (`troncsProches` de `navigation.js`), `climbing`,
  `savePosition()` (jamais sur un tronc), champs `climb*` de `loco`. Commandes : saut = s'accrocher puis
  sauter, roulade = lâcher, stick brut (`intent.stick`) haut/bas = monter/descendre, gauche/droite =
  tourner. Tests : `tests/grimpe.test.js` (23, dont l'intégration réelle `Player` + `navigation.js`).
- **Grimper aux palmiers, pose et retours** (partie B) : familles `climb` et `perch` (`pose.js` :
  `climbPose`, `perchPose`, cibles des mains `climbHandTarget` sur la vraie courbe de l'axe, corps
  incliné selon la corde pieds → mains `trunkChord`) ; `Character.js` : mains sur l'écorce par
  cinématique inverse (`reachHand` en charnière « côté » avec mémoire, `rig.js`), cycle lié à la
  position sur le tronc (interpolée à l'image), bascule du poirier en 0,4 s, glissement des prises,
  vitesse des bras bornée aux changements de prise, saut arrière dos cambré, vitesse verticale lissée en
  l'air (saut relâché tôt). Caméra : `CameraRig.climbFollow` (trois quarts, tourne avec θ, recul,
  visée relevée, en suivi seulement). Retours : `feedback.js` (toc boisé, frottement d'écorce, copeaux,
  bruissement des palmes, vibrations), `AudioEngine.woodKnock`, `barkRub`, `palmRustle`, rappel des
  commandes aux 3 premières accroches (`state.player.aideGrimpe`). Sur un tronc : ni épée, ni aigle, ni
  récolte, ni interaction (`Game.js`, `Gather.js`, `AirRide.js`). Tests : `tests/grimpe-pose.test.js`
  (7, sur le vrai personnage et le vrai moteur). Captures : `captures/grimpe-*.png` (non versionnées).
- **Escalader les bâtiments** (08/12/2026, BAT-022 à BAT-025, non commité) : saut face au mur = s'accrocher, stick
  = grimper, bord du toit, se hisser, marcher sur le toit ; saut = sauter dos au mur, roulade = lâcher ; sur le
  toit, roulade face au vide près du bord = se suspendre. Moteur : états `WALL_CLIMB`, `LEDGE`, `MANTLE`
  (`motor.js`, section « Murs » ; réglages `wall*`, `ledge*`, `mantle*` de `tuning.js`). Données pures :
  `escalade = { murs, toits, obstacles }` du `physique.js` de chaque bâtiment (format et aides :
  `models/kit/escalade.js`), passées au monde par `gameplay/poses.js` (`escaladeDePose`). `navigation.js` :
  `groundAt(x, z, pieds)` rend la plus haute surface atteignable depuis les pieds ; sans `pieds` (habitants,
  caméra, pose d'objets), les toits n'existent pas ; obstacles à hauteur `haut` / `bas` en option. Jamais de
  sauvegarde ni de « dernier sol sûr » sur un mur ou un toit. Tests : `tests/escalade.test.js` (chaque pan de mur
  est grimpé devant le vrai maillage). Limites : pans choisis à la main (pas de passage d'angle), galeries du manoir
  et tourelles non grimpables. Captures : `captures/escalade-toit-*.jpg` (non versionnées).

### Coup d'épée

Refait le 08/12/2026 : enchaînement, saut vertical, garde et esquives, en poses clés écrites pour notre squelette
(aucune animation, aucun son ni modèle extrait d'un jeu). L'épée est tenue par `HAND_R`, donc dans SA main gauche
(x > 0) : « côté épée » = sa gauche.

- **Commandes** : V ou □ (l'outil de récolte reste prioritaire sur □ quand une cible est visée) ; garde X ou L2
  maintenu ; en garde, saut + côté = esquive, saut + arrière = salto, saut + attaque = saut vertical (aussi en
  attaquant en l'air). À pied, R2 passe d'une distance de caméra à l'autre (`CameraRig.cycleZoom` : 10, 17, 25 m) ;
  voile, vol et menus inchangés. Attaque refusée à bord, en vol, à la nage, assis, en escalade, pendant une action et en
  pose de décor (`Game.peutCombattre`).
- **Moteur** (`locomotion/motor.js`, pas fixe) : états `SLASH`, `LEAP` puis `SLAM`, `GUARD`, `DODGE`, `FLIP` ; durées,
  distances et fenêtres dans `tuning.js`. Quatre coups (diagonal, latéral, inverse, ample) ; appui gardé 0,2 s à partir
  du moment où le coup suivant est permis, donc jamais perdu pendant un coup ; saut, roulade et esquive coupent le
  retour, pas la frappe. `player.invincible` (et `loco.invincible`) : 0,03 à 0,34 s de l'esquive, 0,05 à 0,46 s du
  salto (depuis le 30/12/2026). Pendant ces gestes, `Player.update` sort des obstacles au même rayon que le balayage : contre un mur,
  l'arrivée ne dépend plus de la cadence d'affichage.
- **Poses** : `locomotion/combatPose.js` (pur : poses clés, hanches puis torse puis bras, appuis des pieds) ;
  `character/epeeEnMain.js` (mains, lame et pieds par cinématique inverse, tirer et ranger l'épée) ; `rig.js` (bras,
  main, jambe). L'ancienne pose `swordAttack` est retirée. Rangement après 3 s sans attaque ni garde, ou dès le sprint.
- **Lame dans le monde** : `locomotion/arcLame.js` (pur : arc réel entre deux images, cibles traversées) et
  `gameplay/Combat.js` (`game.combat`) : traînée (`character/traineeLame.js`), herbe fauchée sous la lame, `touches`.
  Pas d'ennemis : un futur système inscrit ses cibles par `game.combat.cibles.add({ x, y, z, r, h, onCoup })`.
- **Retours** : `feedback.js` et `AudioEngine` (`epee(coup)`, `impactEpee`, `toucheEpee`, `esquive`) ; arrêt sur image de
  0,05 s et secousse seulement si un coup touche ou à l'impact du saut vertical, coupés par « Caméra stable ».
- **Acrobaties de kung-fu** (30/12/2026 ; demande : « des vraies acrobaties de kung fu très stylées, inspire-toi de Wukong ») :
  `locomotion/figures.js`, six figures inventées ici à partir du wushu. De côté : pas de flèche (bond rasant sans tour), balayage au ras du
  sol, coup de pied de l'ouragan. En arrière : saut du nuage, flic-flac, double coup de pied en croissant. Papillon, vrille du dragon et roue
  retirés à la demande de Hugo. Jamais deux fois
  la même de suite. Chacune finit dans une posture (fente, accroupi du singe, grue…), tenue 0,42 s, que la marche ou toute commande
  efface. Élan : la vitesse d'entrée allonge la figure, deux esquives liées vont plus loin, la vitesse de sortie passe dans la
  marche ; le corps tourne plus vite groupé qu'étendu. Aucune commande ajoutée. Images : `captures/acrobaties/`.
- **Tests** : `tests/combat.test.js` (52 : durées, distances, enchaînement, appuis gardés, murs de face et en biais,
  pentes, refus, lame hors du corps, pieds sans glisse, rangement, arc et cibles, à 30, 60 et 120 images par seconde),
  banc `tests/helpers/combat.js` ; `tests/gamepad.test.js` (L2, R2, ✕ en garde, □).

### Épée du joueur (sculptée sous Blender) et ses sons

- **But** : épée de l'image de l'utilisateur (4 vues) : lame ébréchée, panneau vert gravé d'un oiseau, racines en spirale,
  poignée de cuir, pommeau d'ambre. Elle remplace l'ancienne épée du personnage principal.
- **Modèle** : `scripts/modeles/epee/blender/` ; `cotes.py` (mesures relevées sur l'image), `etape.sh` (sculpture), `rendu.sh`
  (matières et rendus), `jeu.sh etape4/epee_04.blend [epee|epee_loin]` (allège, déplie, cuit, exporte), `verifie.py` (relit un
  .glb et le rend). Sorties non versionnées dans `captures/blender/epee/`.
- **Version jeu** : `public/modeles/epee.glb` (11 749 triangles, 2,6 Mo, textures 2 048 px) et `epee_loin.glb` (1 448, 0,8 Mo),
  relayées à 14 m ; quatre cartes : couleur, relief, masques (occlusion, rugosité, métal), lumière (ambre).
- **En jeu** : `src/entities/character/epeeModele.js` (`EPEE` : longueur 0,9 m, carrure, prise) ; `LAME` (`epeeEnMain.js`) en découle,
  donc la portée des coups aussi ; place au dos dans `gabarit.js` (`epee`, `epeeSac`). Matière : `toonMaterial`, option `cartes` avec
  `lumiere` (define `CARTES_PBR`) : acier poli qui renvoie ciel et soleil, sol reflété presque gris (sinon la lame se fond
  dans l'herbe), racines éclaircies.
- **Son de la lame** : `src/audio/sonLame.js`, calculé d'après la physique (tourbillons de chaque tranche de lame) ; cinq
  gestes, quatre prises chacun. **Voix d'effort du garçon** : `src/audio/voixEffort.js`, sept cris poussés (« hya », « tya », « hyaaa »…), synthétisés, deux
  voix chacun, jamais le même deux fois de suite. Mixage : `mixCombat()` dans
  `AudioEngine.js` (voix dans le médium avec son propre écho de cour, `echoCri`, lame dans l'aigu et effacée pendant le cri,
  compresseur commun) ; niveaux `NIVEAU_LAME` et
  `NIVEAU_VOIX`, canal « Effets ».
- **Vérifier** : `npx vitest run tests/epee.test.js tests/son-lame.test.js tests/voix-effort.test.js tests/combat.test.js tests/echarpe-sac.test.js`.
- **Limites** : avec le sac, une branche de la garde frôle les cheveux ; silhouette un peu anguleuse en très gros plan ; voix de synthèse,
  pas un enregistrement ; rendus 4K de présentation non faits.

### Sauvegarde

- **Stockage** : `src/core/db.js`, IndexedDB (base `ile-etude`, magasin `kv`, clé `save`) avec repli
  localStorage ; `exportSave`, `readImportFile`.
- **Modèle** : `src/core/state.js`, `SAVE_VERSION = 2`, `createDefaultState`, `migrate` (complète les
  anciennes sauvegardes et rattache les îles notées de l'ancienne génération).
- **Écriture** : `Game.markDirty()` puis `saveNow()` (délais de 2 s et 5 s), à la mise en arrière-plan et à
  la fermeture de la page (`pagehide`). `game.skipSave = true` bloque toute écriture : à poser avant tout
  test en jeu.
- **Réglages** : export, import et réinitialisation dans `src/ui/settingsPanel.js`.
- **Tests** : `tests/progression.test.js` (dont une sauvegarde migrée qui garde stations et ressources).

### Fabrication et progression

- Inventaire et fabrication : `src/gameplay/Inventory.js` (`craft`, `discard`, `freeSlot`), recettes
  `src/data/recipes.json`, objets `src/data/items.js`, barre rapide `src/ui/inventoryUI.js`.
- **Inventaire V2 (plein écran, 21/10/2026)** : `src/ui/inventoryScreen.js` (touche I, △ à la manette),
  logique pure `src/ui/inventoryLogic.js` (8 onglets de catégories : Tout, Ressources, Jardin, Nourriture,
  Faune, Artisanat, Outils, Chantier ; tri par catégorie, nombre ou nom ; pages de 5 × 4 ; déplacement
  dans la grille ; actions et fiche tirées des données), aperçu 3D du personnage
  `src/ui/inventoryPreview.js` (second personnage dans un petit canevas, 0,3 ms par image). Le jeu est en
  pause (`game.paused`, `Game.frame`) ; l'atelier est l'onglet voisin dans le même habillage. Pas de
  « manger » ni de cœurs (aucune faim ni santé dans le jeu) ; rareté en étoiles seulement pour poissons
  et insectes (champ `rarity` existant).
- Tests : `tests/inventaire.test.js` (catégories, tri, pagination, grille, pastilles, actions, fiches).
  Captures : `captures/inventaire-v2-*.png` (non versionnées).
- Tests : `tests/progression.test.js` (fabriquer une station depuis les ressources de base, rien n'est
  consommé si le sac est plein, seules les stations posées à portée sont proposées).

### Modèles 3D

- **Rangement** : un dossier par modèle vedette, `src/models/<catégorie>/<modèle>/` (`index.js`,
  `physique.js`, `FICHE.md`, `reference.png`) ; aides partagées `src/models/kit/` ; index générés
  `index.gen.js`, `releves.gen.js`, `physique.gen.js`.
- **Outils** : `npm run modeles:mesure -- <id>`, `modeles:empreinte`, `modeles:index`, `modeles:fiches`,
  `modeles:releve` ; captures `scripts/modeles/planche.js` (catalogue) et `scripts/modeles/jeu.js` (jeu).
- **Repris d'après planche ou description** : vache ANI-003 (commit `0fbb0fe`, troupeau posé à la main),
  cerf ANI-004 (`7252b94`), mouton ANI-001 (`10e3a8e`). Chèvre ANI-002 et nouvelle passe sur le mouton :
  en cours, non commitées.
- **Agents** : Evis (production) et Evis-critique (revue en lecture seule), règles `docs/DA.md`.
- **Nef effondrée du plateau MON-014** (26/10/2026, branche `claude/ruine-alternative`) : ruine alternative
  à MON-012, même planche (`production/references/ruines-plateau.png`), autre composition (nef de chapelle,
  colonnade, chevet à baie haute, bannière) ; `src/models/monuments/ruines-alternative/`, type de lieu
  `ruines_alternative`, budget propre 8 000 / 4 000 (7 860 / 3 760) ; Evis-critique valide au 2e tour.
  `forme.js` reprend le code de MON-013 (non commité) : à fusionner.
- **Forteresse-navire du Plateau venté, pièces BAT-014 à BAT-019** (27/10 au 01/11/2026, fusionnées dans
  `v3-archipel` le 01/11) : coque et berceau (`navire-coque`, formes communes `forme.js`), maison de pont
  (3 formes), tourelle (2), tour-moulin centrale, mât et voile (2), escalier du flanc et passerelle (2) ;
  chacune avec son budget propre et sa version allégée ; fiches et mesures dans chaque `FICHE.md`, suivi
  dans `docs/forteresse-navire/memory.md` (tableau de bord §0, journal §14). Evis-critique : toutes
  validées, sauf BAT-019 (1er tour corrigé, fini sans 2e tour à la demande de l'utilisateur). Le 01/11 :
  coque abaissée (pont de 20 à 13 m), variante en vol sans berceau ; **BAT-020** habillage de forteresse
  (échauguettes, créneaux, maisonnettes, tuyaux) et **BAT-021** hélices et encombrement (hélices de poupe,
  rotors, linge, tonneaux, ancres, lanternes), sans revue Evis-critique. L'escalier BAT-019 n'est plus
  utilisé par le navire volant.
- **Maison à colombages BAT-022** (28-29/11/2026, commitée seule) : auberge de village d'après une planche
  quatre vues fournie (`reference.png`) ; `src/models/batiments/maison-colombages/`, type de lieu
  `maison_colombages` ; budget propre 7 000 / 2 500 accordé par l'utilisateur (6 986 détaillée, 2 252
  allégée `v: 1`) ; physique en enceinte de cercles (91 %, débord 0,39 m) ; statut brouillon, non posée
  sur une île. Vérifier : catalogue `/catalogue.html#BAT-022`, `node scripts/modeles/mesure.mjs BAT-022`.
- **Maison au balcon BAT-023** (29/11/2026, commitée seule) : maison de village d'après une planche quatre
  vues fournie (`reference.png`) : toit de tuiles creusé, lucarne, porche à petit pignon, porte cintrée
  dans un encadrement de pierre, perron, cheminée et balcon à balustres au pignon est, rez en moellons à
  l'arrière, appentis à l'ouest ; `src/models/batiments/maison-balcon/`, type de lieu `maison_balcon` ;
  budget propre 7 000 / 2 500 accordé par l'utilisateur (6 996 détaillée, 2 482 allégée `v: 1`) ;
  physique en enceinte de cercles (89 %, débord 0,39 m) ; statut brouillon, non posée sur une île.
  Vérifier : catalogue `/catalogue.html#BAT-023`, `node scripts/modeles/mesure.mjs BAT-023`.
- **Manoir au beffroi BAT-025** (29/11/2026, non commité) : manoir de conte d'après une planche quatre
  vues fournie (`reference.png`), dans la lignée de BAT-023 : toit d'ardoises bleues retroussé, beffroi
  carré à pavillon, lucarnes et lanterne, deux tourelles à poivrière en diagonale, trois pignons sur rue,
  galerie d'étage en équerre, fenêtres éclairées sous auvents bleus, perron, cheminée, enseigne ;
  `src/models/batiments/manoir-beffroi/`, type de lieu `manoir_beffroi` ; budget propre 12 000 / 4 000
  accordé par l'utilisateur (11 762 détaillée, 3 886 allégée `v: 1`) ; physique en enceinte de cercles
  (92 %, débord 0,38 m) ; statut brouillon, non posé sur une île. Vérifier : catalogue
  `/catalogue.html#BAT-025`, `node scripts/modeles/mesure.mjs BAT-025`.
- **Lampadaire STR-028, fontaine STR-029, étal du primeur BAT-026** (29/11/2026, un commit par modèle), éléments de
  lieu (`part:`) posables en mode Création avec leurs obstacles, sans planche de référence :
  **lampadaire du village** (`src/models/ouvrages/lampadaire/`, type `lampadaire`) : socle de pierre
  octogonal, fût de fonte vert sauge, lanterne hexagonale à verre lumineux la nuit (`structGlow`) et halo
  chaud ajouté par la fiche (`glowMaterial`, intensité réglée sur `U.uNight` à chaque image), suspension
  fleurie ; 2 874 triangles (budget 3 000). **Fontaine de la place** (`src/models/ouvrages/fontaine-place/`,
  type `fontaine_place`) : bassin octogonal à panneaux et rosettes, pied à quatre mascarons et becs, grande
  vasque et petite coupe festonnées qui débordent en filets ; eau animée par la fiche (écume qui descend les
  seize filets, rides qui s'élargissent et se fondent sur les trois plans d'eau, jet qui pulse, gouttes en
  parabole) ; 3 790 triangles (budget porté à 4 000 avec l'accord de l'utilisateur, pas de version
  allégée). **Étal du primeur** (`src/models/batiments/etal-primeur/`, type `etal_primeur`,
  variantes d'auvent corail, menthe, lilas) : comptoir à enseigne, cagettes de fruits, gradin, balance,
  auvent rayé à festons, lanterne, abords ; 3 944 triangles (budget 4 000, pas de version allégée). Statut
  brouillon. Vérifier : catalogue `/catalogue.html#STR-028` (lumière Nuit), `#STR-029`, `#BAT-026` ;
  `node scripts/modeles/mesure.mjs STR-028` (idem STR-029, BAT-026).
- **Kit de murs modulaires STR-030 à STR-037** (30/11/2026, commit `4f69fd8` ; `src/models/ouvrages/murs/`) : pan
  droit (1 ou 2 m), angle, bout, pan à fenêtre, pan à porte, muret, chaperon seul, pilier ; six matériaux
  (`v` : brique, pierre de taille, moellons, colombages sur soubassement, planches, pisé enduit) en vraie
  géométrie (chaque bloc chanfreiné sur une âme de mortier, `appareils.js`), hauteur, longueur, chaperon (`c`)
  et couleurs (`cb` blocs, `cj` joints, `cc` chaperon, `cv` volets) en paramètres ; motifs de période 1 m :
  deux pans bout à bout sur la grille se raccordent sans joint ; budget des ouvrages (3 000) tenu par toutes
  les combinaisons (pire : 2 868) ; version allégée `lod: 1` ; physique : cercles le long des pans (100 %,
  débord ≤ 0,22 m). Vérifier : catalogue `/catalogue.html#STR-030` (variantes), `node scripts/modeles/mesure.mjs
  STR-030` (idem STR-031 à STR-037). Fiche : `src/models/ouvrages/murs/FICHE.md`.
- **Remparts de ville STR-038 à STR-040** (30/11/2026, commit `4eca40d` ; `src/models/ouvrages/remparts/`) : courtine
  (1 ou 2 m, 4 à 12 m de haut, 1,2 à 2,4 m d'épaisseur), tour ronde ou carrée (3 à 6 m de diamètre, 6 à 12 m,
  terrasse crénelée ou poivrière, archères), porte voûtée de 4 m ; grand appareil de pierre de taille ou de
  moellons (motifs du kit agrandis), chemin de ronde (décoratif), parapet crénelé, mâchicoulis, cordon ;
  pire cas 2 842 triangles ; physique : petits cercles le long des faces (100 %, débord 0,37 m). Fiche :
  `src/models/ouvrages/remparts/FICHE.md`.
- **Maisons visitables BAT-022, BAT-023, BAT-025** (30/11/2026, non commité) : salle du rez habillée (plancher de
  lames, murs enduits percés des baies, embrasures de 0,2 m, plinthe, cimaise, poteaux d'angle, tablettes, seuil,
  plafond à solives), porte percée dans le corps enduit et vantail mobile ; aides `src/models/kit/interieur.js`
  (géométrie : `salle`, `percer`, `replier`, `vantail`, `marquerVitres`) et `src/models/kit/salle.js` (physique
  pure : murs en chaînes coupées à la porte, porte fermée, vantail ouvert, planchers). Repères des faces
  personnalisées gardés (vantail fixe replié en triangles nuls, pan percé en tête, ajouts en fin de maillage ou
  dans des maillages placés après). Budgets accordés : 8 000 (BAT-022 : 7 752 ; BAT-023 : 7 648), 13 500
  (BAT-025 : 12 478, salle est derrière la porte d'entrée). `mesure.mjs` : la salle et les marches sortent de
  l'emprise à couvrir, le débord se mesure aussi sur elles. Vitres : voir « Rendu des vitres ».

### Personnage (tête, cheveux, visage)

- **Où** : coupe PER-026 `src/models/personnage/coupes/index.js` ; tête, crâne et visage sculpté
  `src/models/personnage/tete.js` ; forme du gabarit `gabarit.js` (`FACE.forme`) ; traits peints et
  expressions `src/entities/character/face.js` ; physique des cheveux `src/entities/character/cheveux.js`
  et `Character.js` ; fiches `coupes/FICHE.md` et `corps/FICHE.md`.
- **Cheveux, lot 1** (21/11/2026, non commité) : mèches en lame (racine épaisse, pointe nulle, courbe en
  S ; 60 triangles par mèche), implantation inchangée.
- **Visage** (21/11/2026, non commité) : visage sculpté d'un seul tenant (nez, arcades, pommettes, lèvres,
  menton ; grille 22 × 20), normales relevées sans perdre leur direction gauche-droite (plus de visage
  blanc de profil), crâne caché retiré ; yeux peints en amande, grands mais sobres ; sourcils fins. Un
  essai d'yeux en volume (globes et paupières sur os) a été retiré à la demande de l'utilisateur.
- **Vent, cheveux et vêtements** (21/11/2026, non commité) : vent du monde en m/s (brise de 4 m/s) ; frange
  sur son os à ressort `HAIR_D` ; réglages par groupe (dessus et épi raides, nuque lourde, frange légère),
  retard des pointes, battement au vent ; roulis du dessus et de la nuque ouverts ; robe et jupe sur la
  physique des cheveux ; écharpe réglée pour la brise ; plis modelés (manches, salopette, robe, jupe).
  Mesures par geste dans `coupes/FICHE.md`.
- **Budget** : 9 500 triangles pour les fiches de l'avatar (hausse accordée le 21/11/2026,
  `src/models/personnage/fiche.js`, `BUDGET_PERSO`) ; lames de cheveux au bout en ogive, épi à 8 côtés.
- **Vérifier** : `node scripts/modeles/mesure.mjs PER-026 --json` (9 137 triangles, pire cas 9 321, budget
  9 500) ; `npx vitest run tests/cheveux.test.js tests/echarpe-sac.test.js` ; captures `S.serie` de
  `scripts/rendu/personnage.js` (vues et expressions) et planche du catalogue.

- **Personnage de la planche** (06/12/2026 ; demandes : « modelise mieux le personnage principal avec ce design a la
  lettre près », « utilise blender ») : corps, vêtements et tête sculptés dans Blender
  (`scripts/modeles/personnage/blender/` → `corps/sculpte.gen.js`, posé par `corps/sculpte.js`) ; visage
  (peint à l'origine, mobile et en volume depuis le 14/12 : « Visage mobile du joueur ») ; matières du joueur `motifJoueur` (`materials.js`) ; pans de l'écharpe
  plissés à franges (`echarpeTissu.js`) ; look par défaut v2, sans sac (les sauvegardes restées au look d'origine y
  passent, les choix du miroir restent). Budget 40 000 accordé, 38 441 utilisés. Les PNJ ne changent pas.
- **Cheveux en filaments** (06/12/2026) : même coupe, une courbe simulée par mèche (`mechesSim.js`,
  `cheveuxVivants.js`), filaments affichés (`filaments.js`, `shaders/fils.js`).
- **Cheveux un par un sur le modèle renforcé** (21/12/2026, non commité ; demande : « remets la physique cheveu par cheveu,
  avec quelques cheveux flous ») : 9 000 cheveux couchés sur les 88 mèches sculptées (`semisModele.js`), dessinés et pliés
  par la carte graphique (`filaments.js`, `shaders/fils.js`) ; chacun suit sa mèche simulée avec son propre retard et sa
  souplesse, et revient à sa place au calme ; environ 900 cheveux fous aux bords flous (`DUVET`, `materials.js`). La coupe
  ne change pas. Moins de cheveux, plus larges, avec la distance (`FILS.pres`). Coût mesuré, jeu ouvert à côté : ≈ 1 ms par
  image à 5 m, ≈ 6 ms en très gros plan (1 m). Bascule `fils`. Test : `tests/cheveux-un-par-un.test.js`.
- **Vérifier** (06/12) : `node scripts/modeles/mesure.mjs PER-001 --json` ; `npx vitest run tests/corps-sculpte.test.js
  tests/meches-sim.test.js tests/avatar-dos.test.js tests/echarpe-sac.test.js` ; vues
  `scripts/rendu/planche_vues.js`.

### Lumières du personnage en réaliste (14/12/2026)

- **But** : reflets et liseré qui donnent du réalisme au personnage (demande, d'après un rendu de jeu récent). En réaliste, il
  n'avait que l'éclairage des murs (`eclaire`) : ses lumières propres ne servaient qu'au style peint.
- **Où** : `personnageReel` dans `src/render/shaders/materials.js` (define `CHARACTER`, donc aussi les PNJ) : peau translucide (ombre
  douce, oreilles et nez traversés à contre-jour), film satiné, œil mouillé, duvet des étoffes, liseré du soleil et du ciel ; carnation un
  peu moins jaune. Tout vient de l'astre et du ciel de la scène ; `uJoueur` à 0 coupe l'ensemble.
- **Limites** : coût non mesuré sur téléphone.

### Visage mobile du joueur : yeux, sourcils et bouche en volume (14/12/2026)

- **But** : de vrais yeux, puis un visage qui vit (froncer les sourcils, ouvrir la bouche pour soupirer, petits détails). Avant, les
  traits étaient des images peintes qu'on échangeait. Le chibi et les habitants gardent leur visage peint (`face.js`).
- **Yeux** (`src/entities/character/yeuxVolume.js`, shader `src/render/shaders/oeil.js`) : la peau est percée de deux fentes ; derrière,
  deux globes (iris creusé sous la cornée, pupille plus profonde, reflets) ; paupières et cils refaits quand la fente change. Regard,
  petits sauts de l'œil, clignement continu, clin d'œil d'un seul côté.
- **Muscles** (`src/entities/character/visageMobile.js`, shader `src/render/shaders/visage.js`) : 14 réglages (`uMuscle`) déplacent la
  peau : coins des lèvres, mâchoire, joues, narines, front. `deplacerPeau`, `bordsBouche` et `bordsOeil` existent en double (GLSL et
  JavaScript) : les changer ensemble, les tests les comparent. Bouche : fente, lèvres, deux rangées de dents, langue. Sourcils en relief.
- **Expressions et vie** (`src/entities/character/expressions.js`, pur) : une expression est un réglage (`VISAGES`), jointe par ressorts ;
  gestes au repos (`GESTES_VIE` : soupir, sourcils froncés, sourcil levé, sourire, moue, joues gonflées, pensif, clin d'œil ; la nuit,
  `GESTES_NUIT` : bâille, pique du nez) ; frémissements, narines et rougeur suivent le souffle. Pour en ajouter : une ligne dans ces tables.
- **Liens** : le coup d'épée ouvre la bouche avec le cri (`Feedback.crier`) ; le soupir soulève la poitrine (`Character.locoPose`) et
  s'entend (`AudioEngine.soupir`). `visageJoueur.js` ne peint plus que le fard (joues, nez, lèvre) : atlas de 2048 × 2560 à 512 × 256.
- **Vérifier** : `tests/yeux.test.js`, `tests/visage.test.js` ; en jeu, `__ile.game.character.visage.vivant.jouer('soupir')` au repos,
  `.visage.figer('cri')` en pause. Coût mesuré sur le Mac : 0,07 ms par image au repos, 0,3 ms quand l'expression change.
- **Limites** : la bouche n'articule pas les dialogues ; pli de la paupière un peu irrégulier de très près ; non essayé sur téléphone.

### Peau, lèvres et yeux du joueur de près (23/12/2026, non commité)

- **But** : « augmenter les shaders du visage avec reflets etc. pour le réalisme ». Matière et lumière seulement : ni la forme, ni les
  expressions ne changent. Style réaliste seulement ; les habitants gardent l'ancien rendu.
- **Où** : `src/render/shaders/peau.js` (peau et reflets de l'œil), `oeil.js` (iris, blanc veiné, coin rose), bloc `PEAU_FINE` de
  `materials.js`. Peau : `zonesPeau` dit où elle brille (nez, pommettes, front, menton), où elle se creuse (ailes du nez, coin de l'œil) et où
  la lumière la traverse (oreilles) ; `grainPeau` ajoute des pores, effacés dès qu'ils sont plus fins qu'un pixel. Yeux : l'éclat suit
  l'astre (coin de ciel à l'ombre), au lieu de points peints fixes. Lèvres un peu humides (`chair: 'levres'`).
- **Teinte de peau** : le rouge et les reflets sont dosés selon la carnation (`clair`), sinon une peau foncée rougit sous un chapeau.
- **Si la tête change de forme** : les zones sont en mètres, à recaler dans `zonesPeau` (`tests/visage.test.js` surveille nez et oreilles).
- **Couper ou comparer** : `__ile.game.pipeline.settings.visage = 0` (avant), `null` (après). Banc : `scripts/rendu/visage.js` (cinq
  lumières, cinq vues, avant en haut et après en bas) ; planches `captures/visage-final-*.png`, tenues `captures/visage-tenue-*.png`.
- **Coût** (Mac, images alternées) : visage plein cadre 22,2 → 23,1 ms ; à distance de jeu, pas d'écart mesurable (25,5 et 25,2 ms). Mesuré
  juste avant les derniers réglages, qui ne changent que des dosages. Scintillement à 4 m, caméra glissante : inchangé (0,66 et 0,66).
- **Limites** : non essayé sur téléphone ; à l'ombre, un léger moucheté et une tache sous la lèvre viennent de l'ombre de contact de
  l'écran et existaient déjà ; seules quelques tenues ont été vues, et les peaux foncées en plein soleil seulement.

### Cheval d'essai (modèle Meshy, rig repris)

- **But** : essayer un modèle externe animé (FBX auto-riggé de Meshy, « Golden Prairie Steed ») dans le jeu,
  avec un rig propre. Premier modèle chargé d'un fichier (GLB) ; tout le reste du jeu est procédural.
- **Préparation** : `scripts/modeles/cheval/preparer.py` (Blender 5.2, sans interface, reproductible) :
  `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python scripts/modeles/cheval/preparer.py -- <fbx> public/modeles/cheval.glb src/entities/cheval/cheval.gen.json`.
  Corrige les poids de peau (selle, étriers et sangles tirés par les épaules et les cuisses ; influences
  gauche/droite croisées au poitrail ; 4 influences, somme 1), redresse le galop (la seule animation livrée
  était un galop en virage à droite, tête déportée de 0,65 m), dérive le pas (latéral, 4 temps) et le trot
  (diagonal) de la foulée du galop avec calage au sol, ajoute repos et broute, cuit la texture en couleurs de
  sommets, place l'origine sous les sabots. Sorties : `public/modeles/cheval.glb` (1,5 Mo, 10 313 triangles,
  55 os, 5 animations, sans texture) et `cheval.gen.json` (vitesses sans glissement, garrot, durées).
- **En jeu** : `src/entities/cheval/Cheval.js` (toonMaterial à couleurs par sommet comme les PNJ, donc
  courbure du monde, encre et brouillard ; AnimationMixer dont la vitesse de lecture suit la vitesse réelle).
  Erre dans un pré trouvé près du départ (`Cheval.prePres`) : repos, broute, pas, trot, galop ; suit le relief
  (tangage avant/arrière), évite eau, mer et obstacles ; détale devant un joueur qui arrive en courant ; tourne
  la tête vers un joueur calme ; interaction « Caresser le cheval ». Échelle 1,45 (garrot 1,38 m, personnage
  1,54 m). Branché dans `Game.js` (construction après les habitants, `update` après eux).
- **Vérifier** : `npx vitest run tests/cheval.test.js` (GLB : 5 clips, 55 os, poids normalisés, sabots à
  l'origine, tête vers +Z ; vitesses de lecture ; errance sans eau ni obstacle, fuite, caresse). En jeu (dev) :
  `__ile.cheval.ici()` amène le cheval devant le joueur, `__ile.cheval.allure('galop')` force une allure.
- **Limites** : le cou du modèle est court, le nez ne descend qu'à 0,5 unité (≈ 0,7 m) en broutant ; pas
  monture (on ne le monte pas encore) ; un seul cheval, pré autour du départ de la Grande Île.

### Vieux chênes, anciens arbres et buissons retirés

- **But** : un chêne sculpté sous Blender d'après l'image de l'utilisateur remplace tous les arbres de la carte.
- **Modèle** : `scripts/modeles/chene/blender/` ; `jeu.sh` donne `public/modeles/chene.glb` (4,3 Mo). Branches ajoutées sur les côtés plats
  (`etoffe.py`).
- **En jeu** : `src/world/chenes/Chenes.js` (quatre niveaux de détail, ombres, un obstacle par tronc) ; places calculées par
  `node_modules/.bin/vite-node scripts/modeles/chene/planter.mjs` (`CARTE=1` : plan en texte) dans un rayon de 420 m autour du départ, et une
  ceinture serrée de 144 autour de la ronde du golem, pour une clairière isolée. Depuis le 23/12/2026 : bosquets et trois silhouettes, voir
  « Prairies, plages et écume ».
- **Anciens arbres et buissons** : masqués, pas effacés ; interrupteurs `ANCIENS_ARBRES` et `BUISSONS` dans `src/world/arbres.js`. Donc plus de
  bois ni de baies à récolter sur eux. Restent cactus, champignons géants, bois mort, fougères et rochers.
- **Vérifier** : `npx vitest run tests/chenes.test.js`.

### Famille de chênes : six sculptures (23/12/2026, non commité)

- **Demande** : « varier la forme des chênes et que ça soit vraiment travaillé », puis « des sculptures au hasard mais extrêmement
  esthétiques », « oui, plante-les ». Cinq arbres retenus sur 180 tirages : tors, fourche, penché, coudé, étagé.
- **Modèles** : `scripts/modeles/chene/blender/famille/` (`CHOIX.md` : graines et façon de refaire) → `public/modeles/chenes/*.glb`, 7,6 Mo pour les
  cinq, 11,9 Mo avec `chene.glb` (l'objectif était 10). Même atlas de feuilles ; 30 à 70 % de triangles en moins, de près, que le chêne d'origine.
- **En jeu** : `src/world/chenes/formes.js` (la famille ; la déformation d'un même arbre a disparu), `pieds.js` (généré : tronc, racines, côtés où
  s'adosser), `silhouette.js` (`repartir` : spectaculaires quand ils sont seuls, pleins dans les bosquets, petits en lisière, rarement deux pareils
  côte à côte). Aucune place n'a bougé. À moins de 130 m du départ, le chêne d'origine (écran-titre) ; ailleurs l'enfant s'adosse à toutes les formes.
- **Vérifier** : `npx vitest run tests/chenes.test.js tests/adosse.test.js` ; images `captures/chenes-apres-*`.
- **Reste** : fluidité pas comparée avant et après dans le monde ; crépuscule et terres lointaines pas regardés.

### Château lisible de loin (23/12/2026, non commité)

- **Demande** : « de loin je veux voir les détails du château ».
- **Causes** : les ombres du jeu s'arrêtent à 170 m du joueur, et les creux se fondaient dans la pierre claire. Plus de triangles n'y changeait rien.
- **Fait** : `src/world/cite/ombre.js`, carte d'ombre propre à la cité (2048 px, retracée quand l'astre tourne de 0,35°, 1,7 ms) ; dans `Cite.js`,
  réglages `LOIN` entre 150 et 600 m : creux, baies et vitraux plus sombres le jour, assises de pierre à la taille de quelques pixels.
- **Mesure** au banc, le jeu tournant à côté (bruitée) : 0,4 à 2 ms de plus par image, médianes comprises.
- **Vérifier** : `/scripts/modeles/chateau/banc_ville.html`, `__ville.vue('loin')` ; images `captures/chateau-loin-*` ; `npx vitest run tests/cite.test.js`.

### Prairies, plages et écume (23/12/2026, non commité)

- **Demande** : bosquets, silhouettes et buissons ; herbe qui garde relief et couleur à moyenne distance ; sable plus chaud, écume plus fine.
  Référence de l'utilisateur pour la vue de haut : `captures/references-realisme/cible-vue-de-haut.webp`.
- **Chênes** : 563 (au lieu de 312) : 504 en 36 bosquets, 44 vieux arbres isolés, 15 gardés à leur place près du départ (écran-titre). La
  ceinture du golem n'a pas bougé. Trois silhouettes (rond, élancé, étalé) tirées du même fichier par une déformation douce,
  `src/world/chenes/formes.js` ; le tronc sous 1,5 m reste intact (l'enfant s'y adosse). Dans un bosquet le détail s'arrête plus tôt (`serre`).
- **Buissons** : 719, au pied des arbres et en fourrés (`src/world/chenes/buissons.js`, places dans `places.js`) ; feuillage calculé, posé avec
  les feuilles du chêne et le même moteur (`Chenes`, champ `heritiers`) ; ils arrêtent le joueur ; plus rien au-delà de 480 m.
- **Arbres enterrés** (défaut plus ancien, corrigé) : au chargement, la mer voisine répondait parfois avant l'île par son fond, et des arbres
  restaient posés à −16 m, invisibles mais solides ; `Chenes.poser` attend maintenant un sol au-dessus de la mer.
- **Herbe lointaine** : `herbeMasses` et `herbeMassesTeinte` (`chunks.js`), les mêmes pour le sol (`materials.js`) et les touffes
  (`herbeLoin.js`) : houles, creux et plages de paille au-delà des brins ; un peu plus de touffes après 140 m.
- **Sable** : `src/render/shaders/sable.js`, style réaliste seulement : teinte dorée, grain, rides, éclats de coquillages, laisse de mer, sable
  mouillé qui suit les vagues. Glace et cendres gardent leur sable.
- **Écume** : dentelle plus fine au bord des plages et dans les torrents (`water.js`, `coursEau.js`) ; pied des cascades en nappes de dentelle
  au lieu de disques blancs (`rivers.js`).
- **Vérifier** : `npx vitest run tests/chenes.test.js` ; banc `scripts/rendu/prairies.js` (12 vues), images `captures/prairies-avant-*` et
  `captures/prairies-fin-*`.
- **Limites** : au-delà de 420 m du départ, les terres ajoutées gardent leur ancien semis (silhouettes variées, mais pas de bosquets
  ni de buissons) ; marguerites très blanches à contre-jour ; en vol, la brume délave le paysage dès 200 m.

### Golem de pierre (sculpté sous Blender)

- **But** : grand golem moussu à runes d'ambre, d'après la planche de l'utilisateur (4 vues) ; 18 m,
  gardien de la ville, qui fait sa ronde et frappe qui s'approche, sur le replat à gauche de l'entrée sud (`GOLEM` dans `src/world/depart.js` : place, sens, hauteur).
- **Modèle détaillé** : `scripts/modeles/golem/blender/` ; `cotes.py` (101 blocs relevés sur l'image), `forge.sh [bloc…]`
  (sculpture, cache par bloc), `complet.sh <échantillons> <%>` (pierre, mousse, lierre, fougère, 90 fleurs ; rendus et
  comparaison à l'image). Sorties non versionnées dans `captures/blender/golem/`.
- **Version jeu** : `jeu.sh [fichier.blend]` (environ 11 min, puis `rig.py`) : retourne les faces (la sculpture sort d'OpenVDB à
  l'envers), allège, déplie chaque bloc en six projections, cuit couleur, relief, masques (R rune, V halo, B occlusion),
  donne `public/modeles/golem.glb` (9,7 Mo, textures WebP) : `golem_corps` 48 000 triangles, `golem_plantes` 42 500
  (couleurs par sommet), `golem_loin` 9 000 (au-delà de 220 m, et ombre portée à toute distance).
- **Squelette** : `rig.py` (`jeu.sh rig`, 1 min 30, sans refaire la cuisson) ; 39 os (racine, bassin, torse, poitrine, tête,
  épaules, bras, avant-bras, mains, deux os par doigt, cuisses, tibias, pieds ; suffixes `_D` et `_G` : côtés du golem).
  Chaque pierre suit un seul os, sans se déformer ; mousse et noyau sont partagés ; feuilles et fleurs suivent d'une pièce.
  Pierre de cou et doublure de la tête ferment les creux qu'elle découvre en tournant. Poses d'essai :
  `captures/blender/golem/etape8/pose_*.png` ; fichier articulé : `golem_09_rig.blend`.
- **Regard** (`REGARD` dans `Golem.js`) : à moins de 70 m, la tête se tourne vers le joueur, jusqu'à 46° de côté et 15° vers
  le bas, en prenant son élan ; elle revient de face s'il s'éloigne ou passe derrière.
- **Animation de repos** (`poseRepos(t)` dans `Golem.js`, calculée, sans clip) : souffle de 6,5 s, bras, avant-bras et mains
  qui balancent en décalé, doigts qui plient, et toutes les 23 s un roulement d'épaules, poings serrés. Rien ne bouge sous le
  bassin ; la tête compense le tronc, le regard ne tangue pas. Figée au-delà de 220 m. Aperçu :
  `captures/blender/golem/etape8/golem_repos.mp4` (non versionné).
- **En jeu** : `src/entities/golem/Golem.js`, branché dans `Game.installerVille` ; `toonMaterial`, option `cartes`
  (couleur, relief sans tangentes, runes qui respirent doucement). Obstacles ronds aux pieds : on passe entre les
  jambes et sous les poings. Sans le fichier, le jeu tourne sans lui.
- **Vérifier** : `npx vitest run tests/golem.test.js` ; en jeu, il est visible dès le départ, à gauche de la ville.
- **Ronde** (`src/entities/golem/marche.js`, `RONDE_GOLEM` dans `depart.js`) : boucle de 200 m à l'ouest du départ, deux haltes ; pieds
  plantés au sol, obstacles qui suivent les pieds ; chaque pas gronde, fait trembler l'image et la manette, lève de la poussière.
- **Revers** (`src/entities/golem/revers.js`, réglages `REVERS`) : à moins de 12,5 m et pas dans son dos, il arme un bras (1,4 s pour
  fuir), se penche et fauche. Touché : deux cœurs, écran bordé de rouge et personnage qui rougit (`Game.blessure`, pour tout dégât),
  envol chahuté par le vent (12 à 17 m de haut, rebonds, ricochets sur les arbres), puis relevé pénible de 4,6 s. Une esquive ou un
  salto au bon moment annule le coup. La chute de l'envol ne coûte rien de plus.
  Moteur : `projeterMotor` (`motor.js`, réglages `proj…`, `sonneTime`, `peine…`) ; pose `PEINE` (`pose.js`) ; sons `golem…`, `souffleVol`, `peine`.
- **Limites** : on ne peut pas le blesser ; on ne l'escalade pas ; couleur en 3 072 px, relief et masques en 2 048 px
  (environ 90 Mo de mémoire graphique), pas essayé sur téléphone ; rendus de présentation Blender (étape 7) non faits.

### Guerrier buffle à la hache (premier ennemi, 30/12/2026)

- **But** : un ennemi fluide, lisible et exigeant. Tout est dans `docs/combat-buffle.md` : intentions, tableau des coups avec leur
  réponse, équité, mise en scène. Camp : `BUFFLE_CAMP` dans `src/world/depart.js`.
- **Code** : `src/entities/combat/` (réutilisable : courbes, décision, lecture du joueur, sans Three.js), `src/entities/buffle/`
  (`gestes.js` les coups, `tirs.js` ce qu'il envoie au loin et sa hache lancée, `cerveau.js` les réglages, `Buffle.js` le corps, `foulee.js` les pas), `src/gameplay/effetsBuffle.js` (monde, cinéma,
  peur), `src/gameplay/feuHache.js`, `src/render/feuCoup.js` et `src/render/etincelles.js` (feu et étincelles).
- **Feu** : calcul de fluide enregistré par `python3 scripts/effets/feu/cuire.py` dans `public/textures/feu-*.webp` (195 Ko).
- **Bancs** : `/captures/blender/buffle/jeu/banc.html` (gestes, dans la console) et `feu.html` (planche du feu).
- **Vérifier** : `npx vitest run tests/buffle.test.js tests/buffle-duel.test.js tests/buffle-apprentissage.test.js` (34 tests, environ 40 s).

### Vache (sculptée sous Blender, 22/12/2026)

- **But** : premier animal refait. Même dessin que ANI-003 (robe tachée, collier bleu, cloche, corps rond, pattes courtes),
  style cartoon gardé, plus crédible de près : poil, mufle, yeux tout noirs sans cils, cornes et toupet.
- **Fabrication** : `scripts/modeles/vache/blender/` ; `jeu.sh tout` refait tout (`construit.sh` maillages, `peinture.sh`
  textures et planche, `jeu.py` squelette de 27 os et export). Sorties de travail dans `captures/blender/vache/`.
- **Fichiers du jeu** : `public/modeles/vache/` (3,6 Mo) : `vache.glb` (`vache_pres` 23 520 triangles, `vache_loin` 5 199) et
  quatre textures ; `robe.webp` dit où va la teinte de la robe (brune, noire, rouge).
- **En jeu** : `src/entities/fauna/BetesModeles.js` (affichage : détaillée à moins de 13 m, légère jusqu'à 62 m, pièces
  d'origine au-delà ou pendant le chargement ; 12 bêtes à squelette au plus) et `betesLogique.js` (réglages par espèce, pas à quatre temps,
  broutage, rumination, regard vers le joueur, oreilles, queue, paupières, sommeil, caresse). Le comportement reste dans
  `islandFauna.js` ; matériau : `CARTES_ROBE` dans `materials.js`.
- **Vérifier** : `tests/betes.test.js` ; en jeu, `__ile.tp(-40, -524)` (quatre vaches, trois robes).

### Mouton et cochon (sculptés sous Blender, 22/12/2026)

- **But** : suite des animaux refaits. Mouton ANI-001 : même dessin, plus crédible, avec une vraie fourrure. Cochon ANI-029 :
  nouvelle espèce, franchement cartoon (corps en boule, grosse tête, groin en bouton, sourire, queue en tire-bouchon).
- **Fabrication** : `scripts/modeles/animaux/blender/` (outils communs aux bêtes, dont la vache). Dans l'ordre :
  `construit.sh <animal>`, `laine.sh` (mouton seulement), `peinture.sh <animal> <teinte>`, `jeu.sh <animal>`. Volumes, squelette
  et poids dans `mouton.py` et `cochon.py`. Sorties de travail : `captures/blender/<animal>/`.
- **Laine** : `laine.py` fait pousser 32 552 brins bouclés dans Blender sur un carré de 11 cm qui se raccorde, et en tire
  `laine.webp` (relief, clarté, hauteur). Le jeu répète la peau de laine (`bete_poil`, 4 399 triangles) en couches de plus en
  plus hautes et ne garde que les points où un brin existe (`COQUES`, `materials.js`) : 18 couches à moins de 7 m, 9 jusqu'à
  24 m, aucune au-delà (laine peinte).
- **Fichiers du jeu** : `public/modeles/mouton/` (4,8 Mo) et `public/modeles/cochon/` (2 Mo).
- **Troupeau** : cinq cochons sur un pré plat à 143 m du départ (`faune` et `pres` de la Grande Île, `archipel.js`).
- **Plus de vaches et de cochons** (23/12/2026, demande de l'utilisateur, non commité) : 13 troupeaux de plus dans les prés plats, du
  départ au Lac céleste. En tout 42 vaches (10 troupeaux) et 34 cochons (7 troupeaux). Les plus proches : vaches à 66 m du départ
  (`__ile.tp(50, -700)`), cochons à 184 m (`__ile.tp(145, -808)`). Au moins 140 m entre deux nouveaux troupeaux et leurs voisins, pour rester sous les
  12 bêtes à squelette affichées à la fois.
- **Limites** : quand le mouton broute, la laine de la nuque s'étire et paraît peignée ; pas essayé sur téléphone.
- **Vérifier** : `tests/betes.test.js`, `tests/zones/troupeaux.test.js` ; en jeu, `__ile.tp(-118, -496)` (cochons) et
  `__ile.tp(466, -773)` (moutons).

### PNJ (fabrication et personnalisation des habitants)

- **Chantier** : peupler les villes de PNJ de la famille du héros, à partir d'un génome déterministe, avec une
  foule à plusieurs niveaux de détail. Fait (29/11/2026) : E0 à E3, génomes des 20 PNJ nommés (préparation de E4).
  Suite : E4 assembleur et planche des 20 au catalogue, E5 foule (instanciation, animation en texture,
  imposteurs ; cible 200 PNJ visibles ≥ 60 i/s), E6 éditeur `/personnages.html` et outil « PNJ » du mode
  Création, E7 déambulation et horaires.
- **Génome** (E1) : `src/entities/pnj/genome.js` (module pur : `genererGenome(graine, contraintes)`,
  `composerGenome(graine, fixe)`, `validerGenome`, `SCHEMA_GENOME` en JSON Schema draft-07) ; palettes de la DA,
  catalogue des pièces, vestiaires des 4 îles, métiers et bornes : `src/entities/pnj/catalogue.js`. Champs :
  graine, île, âge, taille, corpulence, carnation, yeux (forme, iris, taille, écart), sourcils, bouche, peau
  (rides, taches, joues), barbe, coupe et couleur des cheveux, tenue en couches (haut + bas ou robe, chaussures,
  couvre-chef, accessoire en main, objet du visage ; couleur, couleur2, options), signature (élément et couleur),
  métier, démarche (allure, bras, voûte). Tirages dans un ordre fixe : une contrainte ne décale pas les autres.
  Au plus deux accessoires parmi couvre-chef, main et visage.
- **Ossature et âges** (E2) : `src/entities/pnj/ossature.js` (échelles d'os sur le squelette du héros, pivots
  reportés de parent en enfant, `remapper` des sommets) : enfant 0,62 (tête plus grosse), ado 0,85, adulte 1,
  aîné 0,95 voûté ; corpulences fine, moyenne, ronde, trapue. `src/entities/pnj/Pnj.js` : maillage skinné, visage
  peint (`visage.js` : 5 formes d'yeux, 16 iris, sourcils, bouches, rides, taches de rousseur ; texture partagée
  par jeu de traits), poses du héros (`locomotionPose`, `applyJoints`), clignements, matériau commun.
- **Bibliothèque v1** (E3) : 50 fiches `PNJ-001` à `PNJ-050`, catégorie « PNJ (habitants) » du catalogue,
  dossiers `src/models/pnj/` (corps, coupes, hauts, bas, robes, chaussures, couvre-chefs, accessoires, yeux ;
  aides `kit.js`, assemblage `assemble.js`, fabrique des fiches `fiche.js`) : corps et âges, 6 coupes, 8 hauts,
  6 bas, 4 robes, 6 chaussures, 6 couvre-chefs, 8 accessoires, 5 formes d'yeux, chacune en versions détaillée et
  allégée, couleurs par sommet. Mesures dans chaque `FICHE.md` (toutes les règles de `mesure.mjs` OK).
- **Budgets validés par l'utilisateur (29/11/2026)** : détaillé ≈ 3 000 triangles, allégé ≈ 900, imposteur ≈ 150 (E5). Fiches 1 999
  à 2 765 / 527 à 707 ; génomes tirés : médiane 2 611, 99 % ≤ 3 211, pire 3 393 ; allégé médiane 701, 99 % ≤ 897.
- **PNJ nommés** : `src/world/pnj/nommes.js` (20 génomes, carnations et corpulences réparties).
- **Habitants dans le monde** (29/11/2026) : `src/world/pnj/Habitants.js`, créé et mis à jour par `Game.js`
  (`this.habitants`). Bourgs (`BOURGS`) : île de départ (6 villageois tirés), village du Plateau venté en
  (9 ; −773), rue pavée, à la demande de l'utilisateur (7 PNJ nommés du Plateau + 8 villageois), Côte aux
  villages, Sommet givré et Village englouti (repères de zone, `archipel.js`). Un bourg se peuple quand le
  joueur approche à moins de 220 m et que le sol de son île est chargé, se défait au-delà de 260 m.
  Déambulation : repos, marche vers un but libre du rayon d'errance (terre ferme, ni eau ni obstacle, pente
  marchable), arrêt si le joueur barre le passage. Regard (`Pnj.regarder`) : joueur à moins de 9 m dans un
  demi-angle de 1,9 rad → le PNJ s'arrête, tourne la tête (butées 1,15 rad, cou 35 %, tangage 0,45), puis le
  corps quand la tête ne suffit plus ; il le suit des yeux jusqu'à 12 m, 1,6 s encore après. Version allégée
  au-delà de 20 m, rien au-delà de 150 m, une image sur trois au-delà de 60 m. Tests :
  `tests/habitants.test.js` (4). Les PNJ ne bloquent pas encore le joueur (pas d'obstacle).
- **Vérifier** : `npx vitest run tests/pnj.test.js` (12 tests) ; banc `/pnj.html` (`#ages` face, profil, dos ;
  `#planche` 20 génomes tirés, `?graine=` ; `#nommes` ; `#mesures`), page de développement hors du build ;
  `node scripts/modeles/mesure.mjs PNJ-001`.

### Îles et monde

- **Lieux posés à la main** (26/10/2026, branche `claude/ruine-alternative`) : champ `poses` d'une île
  (`archipel.js`, repère de l'île), `poserLieux` (`gen/pois.js`) : un lieu par pose, plate-forme aplanie de
  rayon r, sans tirage. Les sections (`gen/sections.js`) gardent les lieux dont l'ancrage est dans leur
  carré ; `IslandManager.collectDecks` prend les planchers de tout élément qui en déclare. Plateau venté :
  trois moulins-tours BAT-013 sur les sites PV-M1 à M3 du plan, nef effondrée MON-014 sur la traversée
  (local 756, 312). Test `tests/zones/plateau-vente-poses.test.js`. La corniche est faite (voir
  ci-dessous) ; pas encore de chemins (BRF-PV-01, 03 et 04 restent à faire).
- **Montée de la corniche du Vent** (21/11/2026, branche `claude/plateau-corniche`, BRF-PV-02, éléments
  PV-T1 et PV-T2) : le Plateau venté se gravit à pied par une rampe taillée le long de la face ouest de
  l'escarpement, du pied P0 (350, −936, 20,9 m) au palier A (432, −728, 66,3 m), 258 m. Données :
  `terrassements` de la Grande Île (`archipel.js`, repère de l'île : 16 points, demi-largeur 6 m, talus 8 m,
  palier de 6 m). Code : `terrasser`, `traceCorniche` et `arrondir` de `gen/forme.js` (polyligne arrondie par
  Chaikin, hauteur visée linéaire, bande à la hauteur visée, talus fondu, palier plat prioritaire), appelés
  par `buildPlan` après l'érosion et les rivières, avant les zones (la route redevient prairie) ; relief fin
  coupé sur la bande. Seules les cases de la zone `plateau-vente` sont touchées (H identique ailleurs).
  Mesures : pente max 0,192, dévers 0,061, virages de 11,6 m de rayon au moins, aucune roche sur la route ;
  l'escarpement frontal REP-03 reste infranchissable. Test `tests/zones/plateau-corniche.test.js` (7). En jeu
  (serveur `corniche`, port 5183) : marche réelle de P0 à A, touche avant seule, sans chute.
- **Vaches et moutons dans le monde ouvert** (23/11/2026, non commité) : champ `faune` d'une île
  (`archipel.js`, repère de l'île, m : `{ sp, x, z, count, r, robes, nom }`), posé sans tirage par
  `poserTroupeaux` (`gen/spawns.js`), même pour une île qui ne décrit pas ses lieux ; `cropPlan`
  (`gen/sections.js`) garde chaque troupeau dans la section de son point, recentré. Grande Île, cinq
  troupeaux (coordonnées du monde) :
  - moutons ANI-001 sur le haut du Plateau venté : « de la Corniche », 6 dont un noir, en (468, −780),
    sous le Moulin de la Corniche ; « du Large », 5, en (684, −884) ;
  - vaches ANI-003 aux robes mêlées : « de la Côte », 4, en (−32, −532), et « du Bocage », 3, en
    (−196, −420), sur la Côte aux villages ; « du Lac céleste », 3, en (668, −1388).
  Comportement de faune existant (`IslandFauna` : errance dans le rayon r, broutage, fuite, sommeil la
  nuit, caresse, herbe couchée). À l'apparition, les bêtes sont réparties en spirale de tournesol (avant,
  plusieurs naissaient l'une dans l'autre et restaient ainsi tant que le joueur était à plus de 200 m) ;
  la caresse note l'espèce dans le journal de l'île entière (`Game.petAnimal` : section → île). Modèles
  du catalogue inchangés. Test `tests/zones/troupeaux.test.js` (5 : nombre et robes ; pré de prairie ou de
  fleurs, pente ≤ 0,22, hors de l'eau, dans sa zone ; ni arbre ni obstacle dans le rayon d'errance, loin
  des lieux et de la corniche ; une seule section, loin de ses bords ; reste du plan inchangé) ;
  `tests/world.test.js` adapté (la Grande Île n'a pour faune que ses troupeaux). En jeu : 21 bêtes chargées
  sur leurs sections, caresse « Vache » notée sous `grande-ile` ; captures
  `captures/troupeaux-moutons-corniche.png`, `troupeaux-vaches-cote.png`, `troupeaux-vaches-lac.png`.
- **Le Navire-forteresse vole autour du Plateau venté** (01/11/2026, commit `4867f67` ; masqué depuis le 22/12/2026,
  voir « Navires simples sur le fleuve ») : décor, on ne
  monte pas à bord (choix de l'utilisateur ; la pose au sol de `27fd499` est retirée). Éléments et
  trajectoire dans `src/world/plateau/forteresse-navire.js` (`ELEMENTS`, `VOL`, `vol(t)` : cercle de 190 m
  autour du dôme, y 108, un tour en 6 min, houle, roulis, tangage) ; `NavireVolant.js`, créé et mis à jour
  par `IslandManager` : deux versions assemblées un élément par image (de près sous 450 m, cachée au-delà
  de 3 200 m), ailes de la tour-moulin et hélices animées. Vérifier : `npx vitest run
  tests/zones/navire-volant.test.js`, en jeu `__ile.game.islands.navire`.

- **Open world, bases** (22/10/2026, génération 4) : « L'archipel des souvenirs », 6 × 4 km tracé
  d'après la carte de référence de l'utilisateur (4 m par pixel, départ en (0, 0) au sud de la Grande
  Île, nord = −Z). Bases seulement : relief, côtes, eau douce, arbres ; ni lieux, ni villages, ni
  faune, ni ressources (ni petite végétation, ni éléments de la mer) pour l'instant.
  - Données : `src/world/archipel.js`, seule source de vérité. Il contient :
    - 47 îles, dont 25 îlots, pitons et bancs, en pixels de la carte (silhouette en polygone ou en
      cercle, reliefs posés à la main) ;
    - 24 zones nommées (biome, part de forêt, table d'arbres, devise) ;
    - une limite rectangulaire (`worldLimit` : brume dès 100 m avant le bord, courant au-delà,
      demi-tour à 250 m).
  - Relief : `gen/forme.js`. La côte du polygone est déformée par le bruit ; plages et falaises ;
    monts, chaînes, collines, plateaux, cuvettes, volcan, pitons, dunes. Zone et biome par case ; ligne
    des neiges selon la latitude, jamais sur le volcan.
  - Plan : `buildPlanForme` de `gen/plan.js`, `computeZonesForme` de `gen/zones.js`,
    `placeFloraForme` de `gen/flora.js` (arbres seulement, `DENSITE_FORME` 0,5). Seuls les lacs
    voulus restent : Lac céleste, oasis, cuvette de l'Île aux lueurs. Rivières selon la surface des
    terres.
  - Sections : les îles de plus de 420 m de rayon sont découpées en carrés de 512 m (`gen/sections.js`,
    `sectionsOf` de `regions.js`). Chaque section est une île du moteur taillée dans le plan de l'île
    entière, sans raccord visible. Le plan de la Grande Île se calcule une fois dans le Worker (1,2 s
    dans Node) ; une section se taille en 2 ms.
  - Listes de `regions.js` :
    - `ILES` : les îles entières, pour la carte, la minicarte et le journal (les îlots ne comptent pas) ;
    - `ISLANDS` : ce que charge le moteur (117 entrées, dont 30 sections pour la Grande Île) ;
    - `zoneAt(x, z)` : la zone nommée sous un point.
  - Étiquettes :
    - carte (M) : les 24 noms de zones, toujours, pâles tant que la zone n'est pas découverte ;
    - minicarte : la zone courante ;
    - en jeu : un bandeau à l'entrée de chaque zone (`UI.zoneBanner`, `Game.updateZone`).
  - Moteur : caméra et brume portées à 4 km (repères visibles de loin), océan agrandi, palette d'herbe
    par tuile.
  - Sauvegarde : `GEN_VERSION` 4. Le monde repart de zéro (brouillard, îles notées, lieux, récoltes,
    terrassements, épingles) ; inventaire, maison et bateaux sont gardés, joueur et bateau ramenés au
    départ.
  - Captures : `captures/open-world-*.png` (carte, Sommet givré, forêt, Lac céleste, volcan, Îles
    célestes, désert, Île aux lueurs, bandeau d'entrée).
  - Tests : `tests/world.test.js` (zones, chenaux de 70 m au moins, repères, sections, bases, Lac
    céleste, limite, migration v4).
- **Montagnes, collines et nature** (22/10/2026, `gen/forme.js`, `gen/zones.js`, `gen/flora.js`) :
  - Massifs : relief alpin (`alpine`, bruit en crêtes multifractal) sur l'enveloppe des monts et des
    chaînes, avec arêtes, sommets multiples et vallées en arbre.
  - Neige : ligne des neiges de 82 m au nord à 232 m au sud (`snowLine`), au bord irrégulier ; la
    neige tient jusqu'à une pente de 1,7, au-delà les parois sont en roche givrée (`givre`).
  - Volcan : ravines sur les flancs et lac de cratère.
  - Collines propres à chaque zone (`collines` des zones de `archipel.js`, sinon selon le biome),
    fondues d'une zone à l'autre ; bords des plateaux et des lacs déformés.
  - Nature : espèces d'arbres par zone et décor naturel par micro-zone (`DECOR` : arbustes, buissons
    fleuris, rochers, rochers moussus, fougères, souches, lavande, petits champignons), allégé pour
    les espèces lourdes (`POIDS`). Ce décor ne se récolte pas (`Gather.js`) ; les arbres, si.
  - Mesuré en jeu (Forêt des souvenirs) : 2,5 M triangles, ombres comprises.
  - Plan de la Grande Île : 1,5 à 2,2 s dans Node, une fois par partie, dans le Worker.
- **Îles célestes** (22/10/2026), à la place des pitons en mer :
  - Cinq îles flottantes (`ARCHIPEL.ciel`), de 92 à 228 m d'altitude, au nord de la Grande Île.
  - Modules : `src/world/ciel/relief.js` (pur : contour, dessus, dessous, maillage, arbres, ruisseau
    et cascade) et `IlesCelestes.js` (rendu).
  - Praticables : le sol dépend de la hauteur du joueur (`setGroundRef` de `navigation.js`, posée par
    `Player` et `AirRide` ; `cielSous`). On marche dessus, on tombe par le bord, on s'y pose avec
    l'aigle, le bateau passe dessous.
  - Les arbres des îles du ciel ne gênent que qui marche dessus (obstacles avec `ymin`).
  - Sauvegarde : `state.player.y` est enregistré ; au chargement, on revient sur l'île du ciel.
  - Outil de test : `__ile.tp(x, z, y)` ; sans `y`, on se pose sur le dessus.
  - Tests : `tests/ciel.test.js`.
- **Lieux, chemins et faune** (passe des lieux, 25/10/2026) : l'ancien archipel de neuf îles rondes à
  archétypes est supprimé (code, fixtures, textes). Un seul `buildPlan` (`gen/plan.js`) ; lieux et villages
  (`gen/pois.js`), chemins (`gen/paths.js`), petites découvertes, faune (`gen/spawns.js`) et petite
  végétation des tuiles ne tournent que pour une île qui décrit ses lieux, `desc.lieux` :
  - `recette` [[type, probabilité]…] dans l'ordre (1 = obligatoire), `generiques` (petits lieux tirés en
    plus, minimum selon la taille) ;
  - `accostage` [x, z] (plage d'arrivée, vers laquelle descend le village), `village`, `epave` (noms),
    `moulin` (couleur, `MOULINS`), `faune` (troupeaux posés à la main).
  `placeFloraForme` évite alors les lieux et les chemins et plante haies, vergers et cultures. Aucune île du
  jeu n'en décrit encore. Banc d'essai : l'île d'essai à forme `tests/fixtures/ile-essai.js` (absente du
  jeu, 3 zones réelles, 5 variantes). La recette s'applique à l'île entière : pour une zone de la Grande
  Île (Plateau venté), il faudra la borner à la zone.
- Carte : `src/ui/mapPanel.js`, brouillard `src/world/fog.js` ; mini-carte : voir « Manette, audio, interface ».
- **Herbe réaliste et lumière des prés** (21/12/2026, non commité ; remplace la forme, la densité, la lumière et les
  couleurs décrites plus bas, qui restent celles du style peint) :
  - Brins : feuille fine en courbe de Bézier (4 à 6 cm de près, jamais sous un pixel ou deux au loin), profil par anneau
    (`RANGS` de `placement.js` : 9, 7 et 5 sommets), 560 / 230 / 54 brins par carreau de 2 m en Moyen, 800 / 300 / 68 en
    Haut ; brins courts, courants et longs, épis et petites fleurs des champs par plages ; hauteur ondulée par un bruit,
    jamais de touffes rondes. Lumière (`materiau.js`) : pied à l'ombre, pointe claire, contre-jour qui traverse la feuille,
    satin le long de la lame. Sous le tapis, le sol s'assombrit (`uTapis`) ; au-delà, il porte le grain de l'herbe.
  - Ombres des nuages au sol : `src/world/env/ombresNuages.js` (vent, couverture, force) et `ombreNuage` de SHADOW
    (`shaders/chunks.js`), lues par tout ce qui reçoit l'ombre du soleil ; réaliste seulement, rien la nuit ni sous la pluie.
  - Verts : `herbeReel` moins saturé (× 1,3 au lieu de 1,6, plus de bleu gardé), plaques plus contrastées en réaliste.
  - Résolution adaptative : `src/render/adaptation.js` (pur) compte la part d'images lentes. Avant, l'image ne redevenait
    nette que sous 15,2 ms par image, ce qu'un écran à 60 Hz n'atteint jamais ; elle ne baisse plus non plus quand la
    résolution n'est pas ce qui ralentit. Tests : `tests/adaptation.test.js`, `tests/herbe.test.js` (chiffres mis à jour).
  - Éclat du soleil (même jour, demande de l'utilisateur : « il manque des saturations de lumière sur les cheveux, les
    montagnes, et des halos entre les nuages ») : bords éclairés en vue rasante (`eclaire` de `chunks.js`, hors
    personnage), roche plus claire et plus chaude au soleil (`matEclat`), reflets des cheveux doublés et couronne de
    contre-jour (`shaders/cheveux.js`), halo 0,7 → 0,95 (`REALISTE.halo`), rayons entre les nuages jusqu'à 1,8 km
    (`VOLUME_FRAG` de `shaders/lumiere.js`, même motif que les ombres au sol).
  - Captures : `captures/herbe-reelle-{avant,jour,soir,dessus}.jpg`. Suite proposée : lointain, raccords, arbres.
  - Herbe lointaine (même jour, demande : « de loin l'herbe n'est pas visible mais je veux pas que ça consomme de fou ») :
    `src/render/herbe/herbeLoin.js`, branché dans `Game.js`. Des touffes (5 puis 3 brins) sur le relief de 4 m réellement
    dessiné, de la fin du tapis jusqu'à 290 m, par cellules de 16 m triées selon le champ de vue et la part d'herbe (sol
    vert, peu pentu, hors eau et chemins) ; elles apparaissent entre 0,55 et 0,98 fois la fin du tapis. Un relief lu par
    image. Mesuré sur le pré d'essai : 100 000 à 109 000 triangles, placement en 0,2 à 0,5 ms. Pas encore vu sur une
    colline (seulement sur le pré plat, où il ne change rien de visible).
- **Fleurs des prés** (21/12/2026, non commité ; demande : « les plus belles fleurs existantes sur terre, sur mesure, sur
  Blender, partout, très vivant, très Vinland paradise ») : coquelicot, bleuet, marguerite, lupin, bouton d'or.
  - Blender : `scripts/modeles/fleurs/blender/` (`fleurs.sh rendus [vue=especes|gros|pre]`, `fleurs.sh jeu`). Plantes
    construites pièce par pièce (`fleurs.py` : tiges, pétales courbés et froissés, capsules, couronnes d'étamines,
    feuilles), matières procédurales dans le repère de chaque pièce (`matieres.py` : soie froissée et tache noire du
    coquelicot, fleurons frangés du bleuet, rayons crantés de la marguerite, étendard taché du lupin, laque du bouton
    d'or, feuilles découpées), outils de nœuds du bouclier (`noeuds.py` : `uv`, `sin`, `atan2`, sortie `cuire_alpha`).
    Version fine pour les rendus (4 000 à 33 000 triangles), version jeu de 198 à 710 triangles dont le contour vient de
    la découpe de l'image. Une seule image de 2048 px (22 cases de matière et le portrait de profil de chaque plante).
    Modèle : `public/modeles/fleurs.glb` (369 Ko : 5 plantes et 5 portraits sur deux plans croisés).
  - En jeu : `src/render/herbe/especes.js`, branché dans `HerbeSystem.js`. Répartition cohérente (même jour : « pas
    des fleurs partout, que ça garde une certaine cohérence ») : environ un pré sur trois est fleuri (`abondance`), et
    chacun porte une communauté (`communaute`, taches de 340 m) : champ de coquelicots semé de bleuets, massifs de lupins,
    ou pré de fauche de marguerites et de boutons d'or ; dedans, chaque espèce pousse en nappes, avec quelques fleurs
    isolées autour. Ailleurs, l'herbe seule. Carte vue de haut : `captures/fleurs/carte-repartition.png`. Têtes
    agrandies dans Blender (`GROS` de `fleurs.py` : × 1,3 à 1,85, tiges et feuilles inchangées), demande « les pétales
    plus gros et visibles ». Densités calculées une fois par tuile. Premier anneau d'herbe : plantes en relief (une géométrie
    par espèce) ; deux autres anneaux : portraits (un seul tracé par tuile). Chaque plante pousse jusqu'à dépasser
    l'herbe d'à côté (lupin nettement). Même vent, mêmes pas, même fauche que les brins. Au-delà (46 à 66 m), le sol
    prend la couleur des nappes, en touffes (`fleursPres` de `shaders/chunks.js`, appelé dans la branche TERRAIN de
    `materials.js`), aux mêmes places que les plantes.
  - Coût mesuré au pré le plus fleuri (Moyen) : 10 appels de dessin, passe principale 9,1 à 9,3 ms avec contre 9,2 à
    9,8 ms sans (sous le bruit de mesure), image complète + 0,2 à 0,4 ms ; mise à jour des cellules 0,3 à 0,6 ms.
  - Tests : `tests/fleurs-pres.test.js` (couverture, accord du voile du sol avec les nappes, densités, budget du modèle).
    Captures : `captures/blender/fleurs/` (rendus), `captures/fleurs/jeu-{pres,vallee}.jpg`.
- **Herbe en tapis** (refonte « façon Breath of the Wild / Genshin », V2 livrée le 21/10/2026) : brins
  procéduraux générés par le shader (`src/render/herbe/` : `placement.js` pur, `materiau.js`,
  `HerbeSystem.js`), trois anneaux de densité autour du joueur selon la qualité (Haut 96 → 24 → 6
  brins/m² jusqu'à 60 m, Moyen 64 → 16 → 4, Bas 32 → 8), textures 65 × 65 par tuile au mètre.
  - Couleur : palette par biome (`PALETTES_HERBE` de `world/islands/biomes.js` : pied, milieu, pointe,
    sec ; île de départ = prairie), sécheresse vers « sec », couleur du sol à 25 % au plus. Sous l'herbe,
    le sol prend le « milieu ombré » de la palette en proportion de la densité (`ZONE_HERBE` de
    `gen/zones.js` × biome), au relief de 4 m comme au mètre et sur le pré de départ (`champsMaison`).
  - Variation (`HERBE` de `shaders/chunks.js`, partagé par les brins et le terrain) : plaques de 15 à
    40 m, ondes de vent en bandes de 6 à 12 m ; par brin, valeur ± 4 % et hauteur ± 25 % seulement.
  - Forme : 10 cm au pied (anneau A), élargis au loin en part^−0,72 ; pré peigné dans le vent (15 à
    35°). Lumière : ombre à mi-hauteur (× 0,62 en plus de la rampe toon), occlusion au pied, contre-jour.
  - Raccord au loin : le détail du tapis s'estompe avec la distance vers sa couleur moyenne, que prend
    aussi le sol sous l'herbe ; fondus d'anneaux longs (40 %), anneau B plus dense (Haut 32 brins/m²,
    Moyen 24) ; villages herbus jusqu'au pied des murs (maisons au cercle de leurs murs), pentes
    herbues jusqu'à 1 (falaises au-delà).
  - Peint et pastel : touches de pinceau en aplats (traits de 3,5 × 0,7 m dans le vent, ± 9 %) et
    voile de gouache crème (20 %), sur les brins, le sol herbeux et les touffes (`HERBE` de
    `shaders/chunks.js` : `herbePinceau`, `herbePastel`).
  - Touffes récoltables dans la palette du tapis (`grassMaterial` avec palette, un par biome).
  - Carte d'herbe du Worker (`gen/herbe.js`, `tile.herbe`) : zone × biome × pente × eau × ombre des
    couronnes × chemins × lieux × altitude × massifs et trouées ; `champDeSecours` (0,88, 0,37 m) si
    une tuile n'en a pas. Canal A : part du biome voisin (`biomesTuile`, `tile.biome2`), mêlée par le
    shader à la palette de la tuile. Bruits sur réseaux alignés sur le monde (massifs, bruit fin et fissures au pas
    de 2 m, première octave des massifs et trouées au pas de 4 m) ; eau, côte et fissures sautées quand
    la tuile n'en a pas (21/11/2026 : 0,62 ms par tuile seule, 0,68 ms sous la suite complète, Forêt des
    souvenirs ; plafond du test 0,9 ms).
  - Résolution adaptative : l'herbe ne descend plus sous « Moyen » (sauf qualité « Bas » choisie),
    la résolution prend le relais (`HerbeSystem.stepDown`, plancher `PRESET_FLOOR`).
  - Raccord : `IslandManager.js` (tuiles, terrassement, `grassMat`), `Game.js`
    (`state.settings.herbe` : « touffes » pour l'ancienne herbe seule). Tests : `tests/herbe.test.js`,
    `tests/herbe-champ.test.js`. Captures et mesures : `captures/herbe-v2-*.png`,
    `captures/references-herbe/mesure-couleurs.py` (aide de cadrage : `captures/_herbe2.js`).
- Agents : `archipel-calibrateur` (corrections ciblées d'une île) et `archipel-critique` (revue).

### Montagnes du fleuve et sentiers (22/12/2026)

- **Terrain refait** (demande : « refaire un terrain homogène », « vers le fleuve des chaînes de montagnes très
  impressionnantes ») : plaine régulière et trois massifs autour du bras d'eau au sud du village, sommet à 474 m. Fabrique :
  `scripts/monde/` (`base.mjs`, `massifs.mjs`, `erosion.mjs`, `fleuve.mjs`), lancée par
  `npx vite-node scripts/monde/construire.mjs -- --ecrire` (environ 20 s : `terrain.json`, `sentiers.json`, hauteurs de
  `poses.json`). Ancien monde gardé dans `docs/atelier-monde/sauvegardes/2026-12-22-avant-montagnes/`.
- **Moteur de sentiers** : `src/world/chemins/traceur.js` cherche le passage le moins raide, dessine les lacets et taille le
  replat dans le relief ; `sentiers.js` dit où l'on est et ce qui est permis ; `Balises.js` pose panneaux, bancs et cairns.
  Sept sentiers, 6,2 km, pente bornée à 0,34. Dans un massif, hors sentier, une montée de pente supérieure à 0,75 est
  refusée et l'on glisse dès 42° (`Player.js`, `motor.js`) ; descendre ou suivre un replat reste possible.
- **Terre des sentiers** (« une matière procédurale de terre très réaliste », « plus de profondeur sur les grains ») : nœuds
  Blender `scripts/modeles/terre/blender/terre.py` (`terre.sh 2048 apercu`, puis `terre.sh installer`), carreau de 2,4 m sans
  raccord, couleur et relief en 2048². En jeu `src/render/shaders/terre.js` : bord calculé au pixel sur une carte de distance,
  profondeur par parcours du regard jusqu'à 24 m, ombres portées des grains, grain fin à moins de 8 m, creux humides, neige
  foulée en altitude. Coût mesuré, terre en gros plan : environ 1 ms par image. Réglages : `uTerreTon` (valeur, saturation,
  éclat), `uTerreProf` (0 = sans profondeur).
- Vérifier : `tests/sentiers.test.js` ; marche simulée en jeu sur le sentier des Aiguilles (70 points sur 70, 71 m de montée
  en 59 s, au plus 0,5 m du sentier).

### Grande Chaîne, pourtour et lointain vif (23/12/2026, non commité)

- **Demandes** : « modifie drastiquement la zone de la montagne », « autour du massif, un terrain extrêmement riche », « enlever la brume et
  mettre de la vivacité sur le lointain », « la couleur de l'herbe, et que les arbres soient plus visibles », « de loin, plus fleuri, avec des
  fleurs jaunes, un truc vraiment vivant ». Rendu accepté par Hugo (« c'est good plus touche ») : ne plus retoucher sans demande.
- **Relief** : `scripts/monde/massif.mjs` (formes : aiguilles, cirques, collines, deux lacs de plaine) et `poser-massif.mjs` (écrit `terrain.json` et
  `sentiers.json` : sommet à 711 m, bassins, gorge, route de la Grande Chaîne, sentiers de la Corne, de la Grande Chute et des Lacs). Toujours relancer
  ensuite `planter-massif.mjs` (écrit `src/world/massif/places.js` : 3 600 sapins, 156 chênes, 800 buissons, 1 501 blocs). Blocs : `src/world/massif/Blocs.js`.
- **Revenir en arrière** : `ANNULER=1 node_modules/.bin/vite-node scripts/monde/poser-massif.mjs` ; copie de l'ancien relief dans
  `docs/atelier-monde/sauvegardes/2026-12-23-avant-massif/`. Recharger le jeu avant d'ouvrir l'Atelier, sinon il réécrirait l'ancien relief.
- **Lointain vif** : `applyFog` (`chunks.js`), voile d'air plus lent (1 350 m), couleur et contraste gardés au loin.
- **Herbe et arbres** : vert plus frais, taches rousses remplacées par des points de fleurs (`fleursPres`) ; feuillages lointains plus pleins
  et plus foncés dessous, moins mangés par l'air (`materials.js`, « ARBRES LISIBLES » ; `NIVEAUX` de `Chenes.js`).
- **Champs de boutons d'or** : `nappeJaune` (`nappes.js`, miroir GLSL `fleursJaunes`), un cinquième du monde, hors roche, eau et chemins. Boutons d'or
  modélisés de près (`especes.js`, plus hauts, 22 par cellule), vraies fleurs jusqu'à 750 m (`fleursLoin.js`, tirage négatif : fleur jaune), couleur
  au sol au-delà. `OR_VIF` : même jaune partout ; trop clair, l'étalonnage le tirait vers le saumon.
- **Coût mesuré** (995 × 840, image complète forcée, 3 alternances) : 28 à 30 ms ; toutes les fleurs lointaines, blanches et jaunes, 1,6 à 1,7 ms.
  Bruit de la mesure : environ 0,8 ms. Cadence au cœur des nouvelles forêts non mesurée.
- **Vérifier** : bancs `scripts/rendu/massif.js` et `etages.js` ; images `captures/massif-f-*` et `captures/or-*`.
- **Limites** : paroi trop claire et beige en gros plan au soleil ; lupins en taches violettes sur les pentes de la gorge ; fentes blanches au sol
  vues de haut (raccord de détail plus ancien).

### Baie étagée (23/12/2026, non commité, jamais montrée à Hugo)

- Première étape vers `cible-vue-de-haut.webp` : formes de la baie sud en plans successifs, `scripts/monde/scene-etagee.mjs` (annuler : d'abord la Grande
  Chaîne, puis `ANNULER=1` ici ; copie `2026-12-23-avant-scene-etagee/`). Restent les bois, les chemins à ruines et moulins, la brume par plans.

### Navires médiévaux du fleuve (23/12/2026, non commité)

- **Une flotte qui navigue** (prompt `docs/navires-medievaux/PROMPT.md`, étapes 0 à 6 ; remplace l'essai « navires simples » du
  22/12) : 40 navires en route et 8 au mouillage, sculptés sous Blender d'après `reference.webp`. Trois gréements : lion et voiles
  gonflées, fleur de lys à demi roulée, voiles serrées à l'ancre ; cinq teintes de bois. Dragon doré, flammes au vent, voiles qui
  respirent, fenêtres et lanternes allumées la nuit.
- **La route** (demande : « je veux voir la flotte se déplacer […] au loin, une réapparition ») : 4,4 km, du large au sud-est
  jusqu'au nord-ouest, par l'îlot du plateau et devant le village, à 3 m/s (24 min d'un bout à l'autre). Aux deux bouts, le navire
  devient peu à peu transparent sur 120 m, puis réapparaît à l'autre. Sillage d'écume, sauf au mouillage.
- **Régler** : `src/world/fleuve/navires.js` : `FLOTTE` (`nombre`, `vitesse`, `voies`, `fondu`, houle), `ROUTE`, `MOUILLAGES`,
  `LIBRES`. Pour les retirer : `active: false`. Si le relief sous la route change, le test du fleuve dit où un navire toucherait.
- **Où** : `navires.js` (calculs purs), `FlotteFleuve.js` (marche, balancement, collisions), `NaviresMedievaux.js` (dessin en
  instances), `Sillages.js`. Retouches de matière faites dans `NaviresMedievaux.js` : `materials.js` n'est pas modifié ; si un des
  morceaux qu'il attend change, le test « trouvent leurs morceaux dans le shader commun » échoue.
- **Modèle** : `scripts/modeles/navire/navire.sh jeu` écrit `public/modeles/navire/` (6,1 Mo : `navire.glb` et 6 images). Près
  (moins de 60 m) 58 500 à 59 500 triangles, moyen (250 m) 14 500 à 15 000, loin 1 850 à 1 970 ; rien au-delà de 2 600 m.
- **Coût**, au même endroit, en alternant avec les 19 anciens navires : 0,2 à 0,5 ms de plus par image (limite : 3 ms).
- **Collisions** : les cercles suivent le navire à moins de 60 m du joueur ; un navire qui avance pousse le nageur et le bateau
  (`ecarter`, `Sailing.js`) sur le côté. **Limites** : on ne monte pas à bord ; un oiseau ne se pose pas dessus ; les navires ne
  s'arrêtent pas pour le joueur ; la flotte repart de la même place à chaque chargement.
- `navire-coque` et `navire-mat` sont gardés (manoirs, moulin, intérieurs) ; l'ancienne flotte ne vit plus que dans le banc.
- Vérifier : `npx vitest run tests/zones/navires-fleuve.test.js` ; banc `scripts/rendu/navires.js` (captures, coût, comparaison) ;
  mesures dans `docs/navires-medievaux/MESURES.md`.

### Ponts (23/12/2026)

- **Trois ponts** (demande : « créer des ponts en plus, au moins gros selon la taille des navires, ou même de simple passage ») :
  - `grand-pont` : 238 m en travers du fleuve, de (-75 ; -160) à (-93 ; 77), tablier à 28,5 m au sommet ; la flotte passe sous la
    grande arche, voiles comprises, avec plus d'un mètre au-dessus des mâts. Refait le jour même (« refait le gros pont il est pas
    beau ») dans l'esprit du château : pierre claire, neuf arches, deux portes entre des tourelles à toit d'ardoise bleue, échauguettes,
    parapet crénelé sur consoles, bannières, fenêtres et lanternes éclairées ;
  - `pont-de-pierre` : 49 m, sur la rivière, de (361 ; -502) à (409 ; -513) ;
  - `passerelle` : 31 m de chêne, au bois de sapins, de (78 ; 263) à (102 ; 282).
- **Chemins** : `src/world/ponts/chemins.js` relie les deux bouts du Grand Pont au sentier du Passeur (nord) et à la Route de la
  Grande Chaîne (sud), avec la terre des sentiers. Lu par `chemins/sentiers.js` avec `sentiers.json`, que la fabrique du terrain réécrit.
- **Où** : `ponts.js` (données et calculs purs : ajouter un pont se fait dans `PONTS`), `pierre.js` et `bois.js` (dessin),
  `ornements.js` (tourelles, portes, créneaux du Grand Pont : champ `royal`),
  `PontsEnJeu.js` (construction par tronçons d'environ 8 m, 3 ms par image, trois niveaux de détail). Attention : ce disque ne
  distingue pas majuscules et minuscules, d'où ce nom.
- **Marcher dessus, passer dessous** : `navigation.js` ne compte le tablier que pour qui est à sa hauteur ; parapets et piles
  arrêtent le joueur, `Sailing.js` arrête son bateau aux piles. Pas de pierre : surface `stone`.
- **Route des navires** resserrée près du pont (`ROUTE` dans `fleuve/navires.js`). Si on la change, relancer les deux tests.
- **Triangles** (tout le pont, près / moyen / loin) : grand pont 536 000 / 59 000 / 15 000
  (relief à moins de 55 m seulement ; tronçon le plus lourd, une porte : 66 000), pierre 69 000 / 6 300 / 1 400, passerelle
  19 000 / 12 000 / 1 300 ; seuls les tronçons à moins de 70 m sont au niveau proche.
  Le pont entier paraît d'abord au niveau lointain, puis se précise du plus proche au plus loin.
- **Limites** : l'aigle traverse les murs (aucun obstacle en vol, comme ailleurs) ; les hauteurs des chemins sont celles du
  relief du 23/12 : à refaire si le terrain change là.
- Vérifier : `npx vitest run tests/ponts.test.js tests/zones/navires-fleuve.test.js` ; banc `scripts/rendu/ponts.js` (15 vues).

### Graphe et assets en place dans la carte (23/12/2026)

- **Une commande** : `python3 scripts/monde/graphe.py` (≈ 30 s) relit le code de `src`, compte ce qui est vraiment posé dans la
  carte (`scripts/monde/assets.mjs` : plans des îles, terres ajoutées, tables de placement, poses du mode Création) et l'ajoute au
  graphe : asset, nombre, lieu, code qui le pose, fichier 3D, script Blender. Écrit `graphify-out/` et `src/graphify-out/`.
- **Où lire** : tableau « Assets en place dans la carte » à la fin de `graphify-out/GRAPH_REPORT.md` ; vue des assets seuls dans
  `graphify-out/assets.html` ; questions par `graphify query "<question>"`.
- À relancer à la place de `graphify update src` quand la carte change : la mise à jour simple ne recompte rien. Un nouvel asset
  chargé par son propre code (comme le golem) s'ajoute à la main dans `assets.mjs` ; les fichiers 3D oubliés sont listés sous le tableau.
- **Schéma trié** : `docs/carte-assets.html` (versionné, s'ouvre sans Internet) range les assets par famille et par niveau graphique ;
  un clic montre la chaîne script Blender, fichier 3D, code, lieux. Modèle de page : `scripts/monde/schema.html`.
- **Mémoire graphique** (demande : « il faut entrainer l'IA du projet a comprendre qu'il faut toujours level up en graphisme
  via cet memoire graphé ») : chaque asset porte son niveau (1 à 5) et son prochain pas, en tête de `GRAPH_REPORT.md`. Le niveau est
  calculé sur des preuves (fichier 3D, sinon `scripts/monde/niveaux.json`) ; une baisse arrête le script. Règle pour les IA :
  `CLAUDE.md`, skill `modele-3d` ; `rendu-critique` ne traite plus le réalisme comme une régression. Au 23/12 : 12 assets au
  niveau 1, 5 au 2, 13 au 3, 21 au 4, 3 au 5.
- **Relevé du 23/12** : 51 assets en place ; 26 modèles du catalogue absents de la carte ; `chateau_loin.glb` n'est chargé par rien.

### Monde blanc et structure d'essai du bar (24/12/2026, non commité, ESSAI)

Demande de Hugo : « faire un monde test full blanc et le perso et créer une architecture intérieure pour travailler sur un bar pour le jeu
mais pas du tout d'objet juste une structure test ». Ce n'est ni un modèle fini, ni une pièce de la carte.

- **Ouvrir** : `http://localhost:5174/monde-blanc.html` (serveur de développement seulement, absent du build) ; environ une seconde. R : revenir devant la porte.
  Vrai joueur, vraie caméra, vraies collisions ; ni mer, ni ciel, ni île ; aucune sauvegarde lue ni écrite (`core/db.js` et `core/state.js` ne sont pas chargés).
- **Changer les cotes** : `COTES`, en tête de `src/essais/bar/plan.js` (module pur). Volumes, collisions, caméra, plan coté et tests en découlent.
  Salle de 15 × 11 m, entrée basse, comptoir, coin bas, mezzanine, escalier de 17 marches, arrière-salle, cour.
- **Fichiers** (`src/essais/bar/`) : `batisse.js` (collisions, plafonds, recul de la caméra), `vue.js` (caméra du jeu dans la structure), `maquette.js` (dessin),
  `lumiere.js`, `main.js` (page), `discussion.js` : Guilhem et Barnabé parlent devant l'entrée (demande de Hugo ; pas des objets du bar, monde blanc seulement).
- **Partie d'échecs** (24/12/2026, demande de Hugo : « deux personne jouent aux echecs meme si les png ne sont pas modeliser ») : `echecs.js` et `partie.js`,
  dans le coin bas, contre la fenêtre. Deux mannequins blancs articulés, provisoires, rejouent coup par coup une vraie partie (Morphy, Opéra de Paris, 1858,
  33 demi-coups jusqu'au mat), puis recommencent. Table, tabourets, échiquier et pièces en formes simples.
  Place et tailles : `ECHECS` dans `plan.js`. À remplacer par de vrais PNJ assis.
- **Bar vivant** (24/12/2026, demandes de Hugo : « un bar avec un serveur (mannequin) et des gens assis sur les chaises, un mannequin en train de
  joueur aux dart », puis « je veux vraiment une ambiance de bon vivant ») : dix-sept mannequins provisoires dans la salle, échecs compris.
  Le serveur sert, essuie et débarrasse ; deux clients au comptoir (un tabouret libre) ; deux tables assises et une table haute où l'on parle, rit et
  trinque ; un joueur de fléchettes (cible à 1,73 m, ligne à 2,37 m), que la salle acclame s'il vise bien ; un guitariste ; un couple qui danse. Tous se
  retournent et font signe quand le joueur entre. `mobilier.js` (places et collisions), `mannequin.js` (corps, bras et jambes pliés par le calcul,
  formes dessinées en un seul passage), `vie.js` (scénarios), `fete.js` (toasts, rires, danse, guitare).
  `monde-blanc.html?vide` ouvre la structure seule.
- **Objets du bar dans Blender** (24/12/2026, demande de Hugo : « commence a fabriquer sur blender table, chaise en bois realiste, echec, cible
  flechette, pinte de bierre realiste, tabouret ect ») : trois tables, chaise, deux tabourets, cible, fléchette, échiquier, douze pièces d'échecs, pinte.
  Sources `scripts/modeles/bar/blender/` ; `bar.sh rendus <objets|scene>` pour les images (`captures/blender/bar/`), `bar.sh jeu <tables|sieges|jeux|pinte>`
  pour `public/modeles/bar/*.glb`. Chargés par `src/essais/bar/objets.js` ; un fichier illisible laisse les formes blanches.
- **Bois creusé** (24/12/2026, Hugo : « j'aime pas les textures du bois pas de profondeur de gravure ») : bois tendre en creux entre les cernes, rainures
  longues dans le fil, ombre au fond, rien en bout de planche (attribut `bout`). Réglages : `grave` dans `matieres.py` du bar, `veine` et `rain` dans
  `scripts/matieres/planches.py`. La première cuisson avait gommé le creux (1,4 mm par point d'image) : `cuisson.py` donne maintenant 1,9 fois plus
  d'image aux dessus et assises et double les pentes, et `JEU` assombrit le fond des veines.
- **Murs et sol en planches** (24/12/2026, Hugo : « fait mur et sol avec matière procédurale de planche ect ») : plancher, lambris et poutre
  (`scripts/matieres/catalogue/`), avec l'enduit existant ; `scripts/matieres/interieur.py` écrit `public/textures/matieres/interieur/`.
  Branchés par `src/essais/bar/matieres.js` et `maquette.js`. `monde-blanc.html?blanc` garde la structure blanche. La pile de matières du jeu n'est pas touchée.
- **Reflets de la pinte** (24/12/2026, Hugo : « le reflet des verres des bieres sont pas assez realiste ») : `src/essais/bar/pinte.js`. Chaque verre reflète
  les fenêtres du plan depuis sa place, avec un second reflet pour la paroi du dedans, la salle retournée à travers la bière, buée, bulles, culot.
- **Vu dans la page** (24/12/2026, `captures/bar-verres-3.png`) : bois, enduit, objets et verres contrôlés en image, sans erreur de console. Corrigé à cette occasion :
  bière vert-jaune et opaque, reflets qui tombaient sur le plancher (`releveP` les redresse vers les fenêtres, choix de dessin), culot taché, enduit jauni.
  Gros plans des verres : `scripts/rendu/bar-verres.js`. Ces objets ne sont pas dans la carte : pas de niveau graphique.
- **Rendu du jeu dans le bar** (24/12/2026, Hugo : « met le moteur shader du jeu stp pour voir ») : `src/essais/bar/moteur.js` pose le ciel, le soleil, les ombres
  et l'exposition du jeu ; actif à l'ouverture. **L** : rendu du jeu ou lumière blanche ; **T** : heure suivante (8,4 h, 12,5 h, 17,3 h, 19 h, 22 h) ; `?neutre` ouvre en blanc.
- **Jour dans la salle** (24/12/2026, Hugo : « j'aimerais plus de reflet qui rentre dans la piece d'une façon très realiste ») : `src/essais/bar/jour.js`. Chaque
  ouverture du plan éclaire la salle, de moins en moins vers le fond ; le bois ciré reflète fenêtres et porte ; les taches de soleil renvoient une lueur chaude.
  Croisillons aux fenêtres (`croisillons` de `maquette.js`). Le tout s'ajoute aux copies des matériaux dans cette page : le rendu du jeu (`src/render`) n'est pas modifié.
- **Halos refaits** (24/12/2026, Hugo : « les halo sont améliorable ») : les faisceaux du jeu, réglés pour 150 m, hachaient l'air de la salle et viraient au vert sur le
  bois. Un prisme de lumière exact par ouverture (`FAISCEAUX`), bords doux, doré pâle ; éblouissement réduit dedans. Images `captures/bar-halo-*.png`, vues
  `scripts/rendu/bar-jour.js`. Environ 1 ms par image ; 17 à 19 ms par image dans la salle (1270 × 1344, résolution interne à 90 %), un peu sous 60 images par seconde.
  Limite : les reflets du sol ne montrent ni les gens ni les meubles.
- **Plancher plus vivant** (24/12/2026, Hugo : « rend le plancher avec du bois plus vivant ») : `scripts/matieres/catalogue/plancher.py` refait, image de 2 048 points (2,9 Mo).
  Chaque lame a sa teinte (miel, doré, roux, gris, brun), ses nœuds que le fil contourne, ses fentes et ses ondes. Dans la salle, `melerLames` (`matieres.js`) mélange les
  rangs et nuance chaque lame : le dessin ne se répète plus. Sert aussi au comptoir, à l'escalier et à la mezzanine. Lambris et poutres inchangés.
  Refaire : `scripts/matieres/matieres.sh plancher`, puis `python3 scripts/matieres/interieur.py captures/blender/matieres plancher`. Images `captures/bar-plancher-*.png`.
- **Vieille porte** (24/12/2026, Hugo : « une veille porte en bois et en peut l'enfoncer et tout le monde nous regarde ») : `src/essais/bar/porte.js`, modèle Blender
  `porte` et `porte_cadre` (`objets.py`, lot `porte`, `public/modeles/bar/porte.glb`). **E** (ou le bouton d'action de la manette) : au premier coup de pied elle tremble,
  au second elle saute ; en courant dedans (Maj), un coup d'épaule suffit. Éclats, poussière, ralenti bref. Fermée, elle arrête le joueur, la caméra et le jour
  (`ouvrir` dans `jour.js`) ; ouverte, elle reste contre le tambour. **R** la referme. Tout s'arrête (voir « La blague ») et chacun suit le joueur des
  yeux, buste compris (`tord`, `mannequin.js`), puis reprend son geste où il l'avait laissé. Images `captures/bar-porte*.png`, vues `scripts/rendu/bar-porte.js`.
- **Son du bar** (24/12/2026, Hugo : « met sound design de gens qui parlent musique de bar style medieval et tout les autres bruits », puis « les sons
  font très robotique travaille a fond ») : `src/essais/bar/sons.js`. Les premiers sons, calculés, sont remplacés par de VRAIS enregistrements : 25 personnes qui parlent
  en français, une conversation autour de chaque table, rires, applaudissements, verres, pas sur parquet, chaises, portes claquées, bois cassé (BigSoundBank, CC0), et
  trois musiques de taverne qui s'enchaînent avec des applaudissements (RandomMind, OpenGameArt, CC0). Les répliques (santé, bonsoir, causette de Guilhem et Barnabé, blague)
  sont des voix françaises de synthèse (Pocket TTS, Kyutai ; Qwen3-TTS pour le vieux). Seul son encore calculé : le souffle d'une fléchette. Chaque son part de sa place ; dehors, la porte fermée
  étouffe la salle. Les gestes suivent le tempo du morceau. **M** coupe le son ; il commence au premier clic ou à la première touche. Niveaux : `NIVEAUX`.
  Sept fichiers, 4,2 Mo (`public/audio/bar/`). Refaire, depuis `scripts/audio/bar/` : `sh sources.sh <dossier>`, `sh repliques.sh …` (voir son en-tête), puis
  `python3 fabriquer.py <sources> <répliques>` ; `CONTEUR` y choisit la voix de la blague. Contrôlé par mesures et par l'image du son (`scripts/rendu/bar-son.js`,
  `captures/bar-son.png`), jamais à l'oreille.
  Rires adoucis et baissés (Hugo, 24/12 : « les rires on dirait des hurlements ») : longs « haaa » et « ouuuh » coupés, aucun rire accéléré.
- **La taverne** (25/12/2026, Hugo : « commence à créer sur Blender tous les assets », « refasses entierement la piece selon la photo », « remet tout les pnj et la porte
  les dialogues », « avec l'interieur déjà existant fait l'extérieur », « plus clair de fleurit et rajoute le max de détail », « les vitres effet transparent exterieur ») :
  `http://localhost:5174/monde-blanc.html?taverne`, code `src/essais/taverne/`, commande et inventaire `docs/taverne/`. Le bar d'essai, sans `?taverne`, est inchangé.
  Dedans, la salle de `docs/taverne/reference.webp` (cheminée, comptoir, escalier, galerie, lustre), avec les habitants, la porte, la blague et les sons du bar d'essai,
  aux places de `plan.js`. Dehors (`maison.js`), la maison à colombages, son jardin et 2 316 plantes semées (l'arceau de roses de l'allée a été retiré, Hugo : « le portail de fleur devant enleve ») ; vitres transparentes (la pièce derrière est calculée dans le
  carreau, ce n'est pas la vraie salle) ; fumée, papillons et pétales (`vivant.js`). Une seule des deux se dessine, sauf porte ouverte.
  Terrasses (Hugo : « moins de fleur pres des barrières blanche et des gens sur la terasse et accès sur ») : palissade presque nue, chemin de dalles et marche
  dégagée vers chacune ; seize mannequins (`terrasses.js`, places dans `plan.js`) boivent, trinquent, saluent l'enfant et se retournent quand on cogne la porte.
  Matières du dehors (Hugo : « rend les textures de l'extérieur plus realiste ») : enduit à la chaux, bois battu par le temps, ardoises, pierre, pavés, peinture écaillée
  (`scripts/matieres/catalogue/`), gazon (`gazon.py`), puis coulures, mousse et usure à l'échelle du mur (`patine.js`).
  Devant (Hugo : « met des tables devant style un peu italien », « des tables en metal style italien parisien avec architecture belle ») : six tables et quatorze chaises de
  fer forgé vert et or (`bistrot.py`, une pièce de chaque dans `dehors-bistrot.glb`, répétée par le jeu), galettes à carreaux (`vichy.py`), bougies, pâtes et vin, deux parasols,
  deux citronniers (`trattoria.py`) ; six dîneurs à trois tables. L'allée et les chemins des terrasses restent libres.
  Refaire : `scripts/modeles/taverne/blender/taverne.sh salle jeu` (41 s), `dehors jeu` (40 s) ou `dehors bistrot` (8 s, tables et chaises seules) ; `croquis` à la place de `jeu` donne des images de contrôle.
  Fichiers `public/modeles/taverne/` : 16,5 Mo dedans, 8,97 Mo dehors (limite 9). Tests `tests/taverne.test.js`. Vues `scripts/rendu/bar-taverne.js`.
- **La blague** (24/12/2026, Hugo : « ça dure trop longtemps […] detendre avec un mec qui dit "c'est qui ce garçon" et qu'il desamorce avec une blague », puis
  « un vieux avec un accent bon vivant », « la voix plus pris a la gorge et vraiment joviale de grand père ») : `src/essais/bar/blague.js`. 0,4 s de silence au lieu
  de 5,2, puis le vieux de la table haute (béret, moustache et favoris gris, bon ventre : `vieux` dans `mannequin.js`) montre l'enfant, « Eh ben ! C'est qui, ce garçon ? »,
  se tourne vers la salle et lâche une de ses trois blagues ; tout le monde rit, la musique repart. Sous-titres (`#dire`). La scène suit la vraie longueur de la voix.
  Voix (« la voix fait trop IA », puis « il faut encore travailler ») : Qwen3-TTS VoiceDesign (Apache 2.0), à qui l'on décrit le grand-père en mots ;
  les quatre répliques sont jouées d'un seul souffle (`scripts/audio/bar/papi.py`, modèle et prises dans `~/.cache/aurelia-voix`, hors du dépôt), puis découpées dans
  `fabriquer.py` (`PRISES`, `PRISE = 'b1'`, `dire()`) : pauses resserrées, à peine plus grave, rien d'ajouté. Il rit de son propre rire après la blague (`papi`).
  Extrait des trois meilleures prises (a3, b1 en place depuis « essaie un autre papi », b4) : `captures/bar-papi-trois.m4a`. Une vraie voix enregistrée (`<répliques>/moi/question.m4a`, `chute1.m4a`…)
  passe avant, vieillie par `gorge.py`.
- **Page figée, corrigé** (24/12/2026) : sans moteur audio, la file des bruits du visage (`LocoFeedback.update`) ne se vidait jamais et la page se
  bloquait au premier bâillement du joueur immobile. Le monde blanc a maintenant son propre moteur audio (`sons.js`). Le jeu a toujours le sien : non touché.
- **Seul fichier du jeu touché** : une ligne de `src/app/CameraRig.js` (une salle peut donner son propre angle) ; sans elle, même calcul qu'avant.
- **Plan coté** : `docs/bar/plan.svg`, refait par `node scripts/rendu/plan-bar.mjs` ; vues : `scripts/rendu/bar.js`.
- **Limites** : dos à un mur, la caméra monte et regarde de haut ; en travers d'une porte, elle n'a plus de place et le personnage s'efface une fraction de seconde.
  Barnabé garde ses petites taches noires aux mèches (défaut connu de PNJ-051).
- Vérifier : `npx vitest run tests/bar-structure.test.js` (31 tests : blague, porte, son, objets de Blender, murs et sol, reflets, visite complète, vide puis meublée, escalier, murs, plafonds, garde-corps, caméra, discussion, échecs, service, fléchettes, toasts, danse, sauvegarde).

### Refonte de l'eau (22/12/2026, étapes 1 à 4 sur 5 : mouvement, transparence, soleil, rivières)

- **Demande** : « refondes la physique de l'eau avec blender d'une façon ultra realiste + semi transparante avec les rayons du
  soleil ». Étapes : 1. mouvement (fait, validé) ; 2. transparence et reflets (fait, validé) ; 3. rayons et taches de
  lumière (fait) ; 4. rivières et lacs, tracés compris (fait, avis de l'utilisateur attendu) ; 5. version allégée, cadence, tests.
- **Grandes vagues** : `src/world/env/vagues.js`, une seule formule pour l'image (`GLSL_VAGUES`) et la physique (`houleEn`,
  `assiette`) : 24 ondes de 3,6 à 47 m, à leur vraie vitesse, de directions fixes ; le vent répartit la force entre elles.
  L'ancienne houle tournait autour du point (0, 0) et glissait au loin dès que le vent tournait.
- **Rides** : `src/world/env/rides.js`, texture animée cuite par Blender (`scripts/monde/eau/rides.sh`, environ 5 s) : surface du
  modificateur Océan, dont chaque onde avance en boucle de 3,2 s sans raccord ; `public/textures/eau/rides.webp`, 0,6 Mo.
- **Ce qui suit la surface** : bateau du joueur (son roulis penchait du mauvais côté, corrigé), nage, navires du fleuve
  (`assietteEnMer`), bouées et caisses (`marine.js`), oiseaux d'eau (`islandFauna.js`). La tempête lève la mer peu à peu.
- **Transparence** : `src/world/env/optiqueEau.js`. L'eau est dessinée après tous les objets opaques et lit une copie de l'image et
  de la profondeur (`copieScene.js`, une par image). Fond dévié par la surface, rouge absorbé d'abord, couleur selon la profondeur.
- **Sol marin** : le relief n'est maillé que jusqu'à 1,5 m sous la mer (l'ancienne eau cachait le reste). Plus bas, l'eau dessine
  elle-même sable, herbiers et roches d'après la carte des hauteurs, sans triangle de plus. Décor seulement, sans collision.
- **Reflets** : navires et côtes visibles à l'écran, sinon ciel et nuages (carte de `nuages.js`) ; éclat du soleil selon la rugosité.
- **Écume** : dentelle et bruit cuits par Blender (`scripts/monde/eau/ecume.sh`, `ecume.webp` et `bruit.webp`, 45 Ko) : vagues du
  bord, liseré des coques, moutons de tempête.
- **Soleil dans l'eau** : taches de lumière au fond cuites par Blender à partir des mêmes rides (`rides.sh`, `taches.webp`,
  0,4 Mo, boucle de 3,2 s), lues là où le rayon dévié perce la surface (`lumiereFond`) ; rayons visibles de près (moins de 75 m,
  `rayonsSoleil`, 5 pas) ; ombres du ponton, des navires et des nuages sur le fond (`ombreFond`). Force selon la hauteur du
  soleil ; presque rien sous la pluie, faible au clair de lune.
- **Qualité basse** : ni copie, ni reflets du décor, ni rayons ; le fond et ses taches de lumière restent (sol marin dessiné partout).
- **Comparer** : `__ile.game.pipeline.settings.eau = 0` remet l'ancienne eau (`eauAncienne.js`, à supprimer en fin de chantier),
  `null` la nouvelle ; bascule `eau` du banc.
- **Mesure** (tracé de la scène, 1152 × 864, qualité moyenne, médiane de 5, ancienne puis nouvelle) : vue rasante 4,67 et 6,02 ms,
  plongée 3,65 et 4,69, plage 8,65 et 10,29. En jeu, 16,7 ms par image avec les deux eaux au dernier relevé, mais la résolution
  s'adapte à la charge : à confirmer à l'étape 5.
- **Mesure après l'étape 3** (1116 × 1050, qualité moyenne, médiane de 7, ancienne puis nouvelle) : rasante 4,38 et 7,01 ms,
  plongée 3,57 et 5,54, plage 9,06 et 11,94, dont 0,9 à 1,3 ms pour le soleil. Sur la plage, 16,7 ms par image avec les deux eaux,
  à la même résolution. Surcoût à réduire à l'étape 5.
- **Vu en jeu** (22/12) : calme, tempête, pluie, soir, nuit, plage, vue du ciel, nage, radeau, navires, un lac, qualités basse et
  haute. Pas encore vu : style peint.
- **Tracé des rivières (étape 4)** : « même leur placement, je veux un truc vraiment réaliste ». Hydrologie du monde entier :
  la pluie coule sur le relief réel, s'accumule, et la largeur suit le débit ; méandres en plaine, confluents vers l'aval, lacs
  dans les vrais creux avec leur exutoire. 58 cours d'eau (39 km) et 9 lacs. Calcul : `scripts/monde/rivieres.mjs` (pur) ; ce
  qu'ils évitent, lacs et pluie : `scripts/monde/lieux-rivieres.mjs` ; écriture (moins d'une minute, ne touche ni au relief peint
  ni aux eaux posées à la main) : `npx vite-node scripts/monde/construire-rivieres.mjs -- --ecrire`.
- **Relief d'avant** : `docs/atelier-monde/sauvegardes/2026-12-22-avant-rivieres/terrain.json`. Les anciennes rivières tirées par
  île, qui finissaient dans les terres, sont coupées (`rivieres: false`, `archipel.js`). Le bras de mer du sud garde sa place
  (navires, port) ; ses rives sont devenues irrégulières et 18 îlots bordent les côtes (`--cotes`, une seule fois).
- **Lits et berges** : `edition/eaux.js` (`naturel`) : berge raide dehors et douce dedans, fosses et seuils, estuaire évasé, vallée
  fondue dans le relief ; gués à moins de 50 cm là où un sentier traverse (`gues`). Blocs roulés dans les torrents (`gen/flora.js`),
  gravier et vase sans neige de saison (`gen/zones.js`, `materials.js`).
- **Eau courante** : `src/world/env/coursEau.js`, même shader que la mer (`RIVIERE`) : rides emportées par le courant, eau blanche
  aux seuils, voiles des cascades, galets ; tout glisse vers l'eau de mer à l'embouchure, sans couture.
- **Mesure de l'étape 4** (1285 × 1209, qualité haute) : tracé de la scène 2,97 ms au bord d'un fleuve et 2,57 au bord d'un torrent,
  contre 3,03 et 2,17 rivières cachées. Images par seconde en 1428 × 1344 : environ 30 avec la nouvelle eau comme avec
  l'ancienne ; relevés trop dispersés (22 à 34 ms par image) pour les départager, à refaire à l'étape 5.
- **Digue et mer** : la berge d'une rivière ne relève plus le fond marin d'une île voisine (`solEaux`) ; elle avait bouché la
  sortie du port. Les rives gardent leur forme d'origine à moins de 100 m d'un sentier.
- **Limites** : trois gorges de 27 à 31 m de profondeur (riv-5, 7 et 12) ; pas de pont ; une barque ne dérive pas dans le courant.
- **Vérifier** : `npx vitest run tests/vagues.test.js tests/eau-copie.test.js tests/water-physics.test.js tests/zones/navires-fleuve.test.js tests/rivieres.test.js`.

### Production de l’open world (workflow, checklist des 19 zones, carte de chantier)

- **Référence** : `docs/PRODUCTION.md` (architecture, rôles, contrats, statuts, calcul de complétude,
  procédures, schéma Mermaid). Livré le 24/10/2026 sur le monde ouvert (GEN_VERSION 4).
- **Source de vérité** : journal en ajout seul `production/journal.jsonl` (événements chaînés SHA-256, clés
  d’idempotence, lots atomiques, verrou). Définitions : `production/zones.json` (19 zones `ZONE-…`, chacune
  reliée aux identifiants des `ZONES` d’`archipel.js`, `home` pour Ton île ; `cascades-sacrees` sans zone du
  checklist), `production/agents.json` (4 rôles, relecteurs, chemins autorisés), `production/echecs-connus.json`.
- **Modules purs** `src/production/` : `statuts.js` (production / validation / intégration séparés,
  transitions), `checklist.js` (57 éléments par zone, sections B à H), `contrats.js` (tâche, rapport, fiche de
  zone, inventaire, rapport d’intégration), `etat.js` (rejeu et règles : relecteur indépendant, 3 tentatives,
  livrable validé protégé, intégration après validation, périmètre réduit par un humain), `completude.js`
  (conception, production, jouable, statut de zone, non livrable si critique), `orchestrateur.js` (objectif →
  4 tâches, dépendances, clarifications, brief).
- **Node** `scripts/production/` : `depot.mjs` (journal), `controles.mjs` (fichiers, json, perimetre,
  fiche-zone, references-catalogue, tests, suite, build), `actions.mjs` (opérations et middleware
  `/__production` de `vite.config.js`), `audit.mjs` (171 constats vérifiés sur le monde ouvert), `prod.mjs`
  (`npm run prod -- etat | verifier | audit | chantier | brief | demarrer | rapport | valider | revue |
  integrer | perimetre | livraison`).
- **Carte de chantier** : `dashboard/chantier.js` dans le tableau de bord (`/dashboard.html#chantier`) :
  silhouettes réelles du monde ouvert (islandgen, comme la carte M), aires des zones du jeu, statut calculé par
  zone (couleur, motif, icône, libellé), filtres, recherche d’asset, fiche de zone à onglets, centres
  production / validation / agents / assets, actions réelles en dev ; carte de référence alignée (4 m par pixel).
  Le tableau de bord (`dashboard.html`, `dashboard/`) vient de la copie principale, où il n’était pas commité.
- **Agents** (`.claude/agents/`, copiés de la copie principale) : rôles du workflow ajoutés à
  `archipel-calibrateur` (World Designer), `evis` (Asset Artist), `locomotion-physique` (Gameplay) ; nouvel
  agent `archipel-integrateur` (Technical Artist) ; relecteurs `archipel-critique` et `evis-critique`.
- **Tests** : `tests/production-donnees.test.js`, `tests/production-workflow.test.js`,
  `tests/production-carte.test.js` (32).

### Manette, audio, interface

- Manette DualSense : `src/core/Gamepad.js` (vibrations, aide contextuelle), tests `tests/gamepad.test.js`.
  Un panneau peut lire lui-même la manette : `sheet.padScreen(pad, dt)` (utilisé par l'inventaire V2).
- Sons doux de l'inventaire : `AudioEngine.menu(kind)` (ouverture, fermeture, curseur, onglet, refus).
- Audio procédural : `src/audio/AudioEngine.js`.
- **Mini-carte** (16/12 ; demande : « une carte en bas à droite mieux travaillée ») : ronde, en bas à droite, visible
  aussi dans l'interface épurée. Le monde vu du dessus, nord en haut : relief ombré, courbes de niveau, mer par profondeur,
  rivières, lacs, chemins, bâtiments, arbres ; brume sur ce qui n'est pas découvert ; flèche du joueur, cône du regard,
  repères (ville, port, bateau, golem, épingles, trésors, lieux vus), les principaux ramenés au bord quand ils sont loin ;
  cadre d'argent assorti aux cœurs, nom de la zone sur un ruban. L'échelle s'élargit en bateau et en vol ; la taille suit
  celle de l'écran (`--mini`, `style.css`). `src/ui/minimap.js` (dessin, 30 images/s), `src/ui/carteFond.js` (fond par
  carreaux de 128 m, peints par petites étapes et gardés en mémoire). Réglage `settings.minicarte` (Réglages ›
  Déplacements › Mini-carte). Corrigé au passage : l'ancienne flèche tournait à l'envers. Tests : `tests/minicarte.test.js`.
- **Interface épurée et jauge de cœurs** (30/11) : en jeu, l'écran ne montre que le monde et la vie en cœurs.
  `UI.setHud('epure' | 'complet')` (`#ui[data-hud]`) masque tout ce qui porte `.hud` (coquillages, heure, boussole,
  boutons ronds, jauges du bateau, aide des touches, barre rapide, mais plus la mini-carte depuis le 16/12) et les noms des
  PNJ ; restent à la demande : panneaux par leurs touches (I, M, J, P, N) ; Échap (bouton Retour du téléphone),
  rien d'ouvert, ouvre le menu à onglets (`inventoryScreen.js`, onglets Carnet, Carte, nouveau, Inventaire, Atelier,
  Réglages) ; invites d'interaction, toasts, nom de
  zone, pêche, bulles. Réglage `settings.hud` (Réglages › Déplacements › Interface en jeu ; « Complète » rend
  l'ancien HUD, cœurs en bas à gauche). Jauge `src/ui/coeurs.js` : cœurs SVG originaux, redessinés le 09/12
  (écrin d'argent nacré en forme de cœur, hérissé d'épines fines et recourbées, calculées une fois sur la courbe du
  cœur : `EPINES` = position, longueur, biais ; moitié gauche en miroir ; une perle à la fente, une épine qui pend
  à la pointe ; au creux, un rubis bombé à reflet en croissant ; vide : creux prune sombre, l'écrin reste ; un
  seul contour d'encre `#3d3049` sous l'ensemble ; cœurs de 50 × 42 px qui se chevauchent de 7 px), demi-cœurs
  (moitié gauche du rubis), perte (tressaille, blanchit, éclat, secousse),
  gain (palpite, lueur), dernier cœur qui bat à 1,5 cœur ou moins ; masquée en mode Création. Vie
  `src/gameplay/Vie.js` (`state.vie = { coeurs: 5, pv: 10 }`, demi-cœurs) : seules les chutes blessent, à la
  hauteur réelle (sommet suivi sur `player.motor.y` ; le moteur plafonne la vitesse dès 7,4 m) : rien sous 5 m,
  puis un demi-cœur par 2,5 m ; rien en Création, à dos d'aigle, à bord ni dans l'eau ; regain d'un demi-cœur
  toutes les 15 s après 6 s sans coup ; à zéro, fondu, retour au dernier sol sûr (relevé chaque seconde),
  vie pleine (`Game.reposer`). Tests `tests/vie.test.js`.
- Tableau de bord de production : `dashboard.html`, `dashboard/` (`management.json` : relations entre
  agents).

### Aigle géant, la monture du vol (sculpté sous Blender, 22/12/2026, non commité)

- **But** : remplacer l'oiseau simple. Choix de Hugo : aigle géant, roux et crème, fier mais attachant, sans harnais.
  Envergure ≈ 10 m.
- **Fabrication** : `scripts/modeles/aigle/blender/` : `construit.sh` (volumes, plumes, cuisson), puis `jeu.sh` (squelette de
  27 os et export). Contrôles : `apercu.sh` (vues), `vol.sh` (un battement, l'assise, le virage et le piqué, avec les vraies
  poses du jeu). Mesures et os dans `anatomie.py`, plumes et couleurs dans `plumes.py`. Travail : `captures/blender/aigle/`.
- **Fichiers du jeu** : `public/modeles/aigle/` (4,5 Mo) : `aigle.glb` (corps 16 992 triangles, plumes en volume 18 022 ;
  version légère 5 056, seule à porter l'ombre, et seule dessinée au-delà de 75 m) et six textures. L'ancien oiseau (ANI-028)
  ne sert plus que pendant le chargement.
- **En jeu** (`src/entities/aigle/`) : `Aigle.js` (chargement, affichage), `poseAigle.js` (ailes, queue, tête, pattes,
  paupières ; rythme du vol), `cavalier.js` (assise), `elan.js` (piqué). Branché dans `AirRide.js`.
  - Battements : l'abaissement est vif, l'aile se replie en remontant, et le corps se soulève à chaque coup (`portance`).
    En route, sept coups puis 1,3 s de plané ; sans touche, il plane surtout ; en piqué, jamais.
  - Cavalier : à califourchon à la base du cou (`SELLE`), pieds et mains posés par cinématique inverse ; il encaisse les coups
    d'aile et tourne avec l'oiseau.
  - Atterrissage : l'aigle sort ses pattes, se pose debout, le joueur saute à terre, l'aigle repart.
  - **Piqué** (`elan.js`) : Ctrl (L2) maintenu, l'aigle crie, fait un tour sur lui-même (à plus de 45 m du sol) et tombe presque
    à la verticale, ailes repliées, jusqu'à ≈ 100 m/s. Relâcher : les ailes claquent, l'air éclate en couronne, l'image tremble
    et il part à ≈ 95 m/s (28 en vol normal) ; il file encore à ≈ 66 m/s six secondes après. Virer serré ou monter use l'élan.
    Près du sol, il se redresse seul et rase à 3 m, en soulevant la poussière ou l'eau ; lancé, il passe par-dessus le relief.
    Filets blancs au bout des ailes : `trainees.js` (un appel de dessin). Caméra : `_updateCamera` d'`AirRide.js`. Secousses
    coupées dans les réglages : ni vrille, ni tremblement, champ de vision presque fixe. Réglages : `ELAN`, `VRILLE`.
- **Vérifier** : `tests/aigle.test.js` (poses, rythme, assise) et `tests/aigle-vol.test.js` (vol complet joué par le vrai
  `AirRide` avec le vrai fichier : appel, virage, piqué, vrille, cadrage par la vraie
  caméra, relief, atterrissage, départ).

### Appel de l'oiseau (22/12/2026)

Demande : « quand t'appelle l'oiseau pour voler je veux que ça soit spectaculaire, le personnage tombe en chute libre et il
siffle l'oiseau, travelling hyper stylé sur le personnage et l'oiseau le récupère d'un coup sec ».

- **Scène** (≈ 4,7 s) : élan, bond de 75 m, bascule en chute libre, la caméra fait le tour et vient sur son visage, il
  siffle, l'oiseau surgit par-dessous et le prend sur le dos (bref arrêt, secousse, plumes), le vol part aussitôt.
  Depuis une chute (F puis G, saut dans le vide), la scène commence à la chute ou au sifflet selon la hauteur.
  Un deuxième appui sur G (↑ à la manette) fait arriver l'oiseau tout de suite (≈ 1,3 s en tout).
- **Où** : `src/entities/appelOiseau.js` (déroulé, trajectoires et plan de caméra, calcul pur ; réglages `APPEL`) ;
  `src/entities/AirRide.js` (lancement, choc, reprise du vol) ; `src/entities/locomotion/chutePose.js` (poses de chute, de
  sifflet et de choc) ; `src/entities/traitsVent.js` (traits de vent, un seul appel de dessin) ; `CameraRig.scene`
  (plan de cinéma, ressort amorti, jamais sous le sol) ; sons `sifflet`, `bondCiel`, `arriveeOiseau`, `chocOiseau`
  (`AudioEngine.js`, synthèse).
- **Garde-fous** : jamais sous 3,4 m du sol ou de l'eau ; bond raccourci sous une île du ciel ; refus dans une pièce. La
  secousse suit le réglage existant.
- **Corrigé au passage** : l'oiseau piquait du nez selon l'axe du monde et non selon son cap (`rotation.order = 'YXZ'`) ;
  après une chute libre jusqu'au sol, le personnage restait plié en courant ; la caméra de chute libre le laissait
  sortir du cadre.
- **Sifflet entre deux doigts** (23/12/2026). Demande : « refaire la position de sifflement avec les doigts et bruit
  quand il appelle l'oiseau ». Avant, un poing d'un seul bloc posé à côté de la bouche ; et avec G deux fois, le son partait
  pendant qu'il riait, main baissée.
  - Geste : l'index et le majeur se tendent en montant et se glissent entre les lèvres, coude dehors, épaule haussée, tête vers
    la main, joues gonflées ; puis la main s'en va sans saut. Le même dans tous les cas (sol, chute haute ou basse, G deux fois).
  - Son : souffle, attaque qui glisse, deux notes montantes et un coup de langue, trois échos lointains ; une version courte pour G deux
    fois. Il part quand les doigts sont en place (`A.main` à 1) et dure le temps qu'ils y restent (`A.tenue`).
  - Où : `appelOiseau.js` (`pasMain`, durées `APPEL.geste`, `sifflet`, `retour`), `locomotion/chutePose.js` (`gesteSifflet`), `locomotion/sifflet.js`
    (bras, réglages `SIFFLE`), `character/mainSifflet.js` (la main, à la place du poing le temps du geste ; bras nu, l'avant-bras
    s'affine autour), `character/expressions.js` (`siffle`), `audio/sonSifflet.js` (synthèse, réglages `CHANTS`). Main sculptée par
    `scripts/modeles/personnage/blender/main_sifflet.py` (5 007 triangles, dessinée seulement pendant le geste).
  - Vérifier : `scripts/rendu/sifflet.js` dans `/catalogue.html`. Images `captures/sifflet-avant-*.png`, `sifflet-apres-*.png`,
    `sifflet-tshirt-vues.png` ; sons `captures/sifflet-son-avant.wav`, `sifflet-son-apres.wav`, `sifflet-son-apres-court.wav`.
- **Tests** : `tests/appel-oiseau.test.js` (19), `tests/son-sifflet.test.js` (4). Images : `captures/oiseau-avant-*.png`,
  `oiseau-apres-sol.png`, `oiseau-essai-*.png`.

### Écran-titre (menu de démarrage)

- **L'enfant contre l'arbre et le nom Aurelia (22/12/2026, non commité)**. Le jeu s'appelle désormais **Aurelia** (dessin officiel
  de l'utilisateur) ; le dépôt, l'appli Mac et l'APK portent encore « Archipel ».
  - Scène : le vrai jeu, là où la partie s'est arrêtée. L'enfant est assis contre le chêne le plus proche (80 m au plus), du côté
    au meilleur cadrage ; sans chêne, assis sur place ; en mer, dans une maison ou sans sol chargé : fond noir et écran de
    chargement, comme avant. Herbe et fleurs couchées entre lui et la caméra.
  - « Continuer l'aventure » : il se lève (1,9 s), la caméra recule derrière lui (3 s), les commandes répondent dès qu'il est
    debout ; ni coupure ni chargement. « Nouvelle partie » garde l'écran de chargement et le départ habituel.
  - Nom en 3D : or, bronze et feuilles d'émail, éclairé par le soleil et le ciel du moment. Les 24 feuilles arrivent au vent et se
    posent, frémissent aux rafales et à la souris ; à chaque rafale (7 s) l'une d'elles s'envole et repousse ; au départ une
    bourrasque les emporte et les lettres se défont en grains d'or. L'étoile du I scintille. « Mouvement réduit » : tout est fixe.
- **Où** : orchestration `src/app/Titre.js` ; logique pure : menu `src/ui/titreLogic.js`, caméra `src/ui/titrePlan.js`, place au pied
  du chêne `src/world/chenes/adossoir.js`, pose et relevé `src/entities/locomotion/adosse.js`, feuilles `src/ui/logoFeuilles.js` ;
  nom en 3D `src/ui/logo3d.js` (son propre canvas, libéré au départ) ; modèle `public/modeles/logo.glb` (74 416 triangles, 2,4 Mo),
  refait par `python3 scripts/ui/logo/sculpte.py` à partir de `scripts/ui/logo/aurelia.webp` ; habillage `src/ui/titreScreen.js` et
  styles « Écran-titre » ; `Game.js` (`titre`, `demarrerPartie`, `frame`, `updateGrass`) ; manette `Gamepad.dispatch`.
- **Musique** : depuis le 23/12/2026, le titre joue « A Kind Of Hope » (voir « Bande-son ») ; le thème au piano ci-dessous ne sert plus que si
  ce fichier est illisible. Thème original au piano « L'aube sur le plateau » (`src/audio/pianoTitre.js`), mi bémol
  majeur, 3/4, noire à 72, 32 mesures (1 min 21 s en boucle), synthèse additive en Web Audio (environ 14 % d'un
  cœur du fil audio), canal Musique. `AudioEngine` : `retenirMusique`, `jouerTheme`, `arreterTheme`,
  `libererMusique` (Illumoria attend la fin du titre puis entre en fondu de 4 s). Écoute hors jeu :
  `captures/titre-piano-ecoute.wav` (non versionné).
- **Pendant le titre** : aucune sauvegarde de position, ni découverte, ni lancement compté ; commandes, golem, combat et cueillette
  suspendus.
- **Outils** : `?titre=0` passe le titre ; `__ile.tp`, `look`, `frame`, `settle`, `shot` le passent d'eux-mêmes
  (`__ile.passerTitre()`).
- **Vérifier** : `npx vitest run tests/titre.test.js tests/adosse.test.js tests/logo.test.js` (29 tests).

### Android (APK prototype)

- **Publié le 22/11/2026** : coque Android sans dépendance (`android/`, une
  WebView plein écran en paysage qui sert `dist/` depuis l'APK sous `https://appassets.androidplatform.net/` ;
  Retour = Échap, arrière-plan = `pagehide` donc sauvegarde) ; workflow `.github/workflows/apk.yml` (npm ci,
  vite build, Gradle 8.10.2, plugin Android 8.7.3, JDK 17, `assembleDebug` ; artefact à chaque exécution,
  pré-version GitHub pour une étiquette `v*`, notes `android/NOTES-VERSION.md`). Détails et limites :
  `android/LISEZMOI.md`.
- **Version** : `v0.1.0-prototype`, pré-version de https://github.com/Hugordf77/archipel/releases (dépôt public,
  branche par défaut `v3-archipel`), APK de 1,8 Mo construit par le workflow. **Reste** : essai sur un vrai
  téléphone ; actions du workflow à mettre à jour (Node 20 déprécié, `setup-java@v5`) ; APK signé en débogage (clé de
  signature à mettre dans les secrets pour des mises à jour sans désinstaller) ; commandes tactiles réduites.
- **0.3.0-prototype** (30/11/2026, étiquette `v0.3.0-prototype`, notes `android/NOTES-VERSION.md`) :
  interface épurée et cœurs ; au téléphone, Retour ouvre le menu à onglets (dont la carte), seul accès tactile
  aux panneaux maintenant que les boutons ronds sont cachés. Sans le travail non commité des autres sessions.

### macOS (appli prototype)

- **Demande** (22/12/2026) : « commite la nouvelle version sur github en appli mac os ». Coque sans dépendance (`macos/`) : une
  fenêtre `WKWebView` en Swift qui sert `dist/` depuis l'appli sous `archipel://jeu/`, Apple Silicon et Intel, macOS 13 ou plus
  récent ; signature locale seulement (macOS demande une confirmation au premier lancement). Détails : `macos/LISEZMOI.md`.
- **Publication** : `.github/workflows/macos.yml`, étiquette `mac-v*` (à part de `v*`, réservée à l'APK), notes
  `macos/NOTES-VERSION.md`. Première version : `mac-v0.5.0-prototype`.
- **Démarrage** : `piecesDevant` (`gameplay/faces.js`) bloquait le jeu 50 s sous WebKit (toutes les paires de pièces comparées à
  chaque passe) ; réécrite à résultat égal (300 cas comparés) : environ 10 s. Il en reste à gagner dans `habiller`.
- **Version 0.6.0** (23/12/2026, sur le bureau seulement) : ménage du catalogue, plus de vaches et de cochons. Essai : aucune erreur ; jouable
  vers 25 s, contre 50 s pour la 0.5.0 au même essai (Mac chargé). `essai.sh` reste bloqué si la fenêtre est cachée : WebKit suspend les images.
- **Vérifier** : `npm run build && SANS_DMG=1 macos/construire.sh 0.5.0-prototype && macos/essai.sh` (image, erreurs, images par
  seconde dans `macos/sortie/`). Vu le 22/12 : écran-titre et Côte aux villages, aucune erreur, 20 images par seconde en 2352 ×
  1476. **Pas encore vu** : son, manette, sauvegarde au moment de quitter, Mac Intel.

### Ciel nocturne (branche `claude/ciel`)

- **Voûte** : catalogue pur et déterministe `src/world/env/voute.js` (`genererVoute(graine)` : plan galactique
  dont l'arche passe au zénith vers 1 h, 5 nébuleuses pastel, 6 amas, pôle céleste au nord à 38°).
  `src/world/env/sky.js` : carte équirectangulaire 1024 × 512 calculée une fois au chargement
  (`preparerVoute`, appelée par `Game` via `sky.prepare`), peinte avec le reste ; trois couches d'étoiles
  procédurales (`etoiles`) à éclats, couleurs et tailles variés ; rotation d'un tour par jour canonique.
- **Netteté** : le dôme marque les étoiles dans l'alpha des normales du G-buffer (id 0, ≤ 0,2) ;
  `COMPOSITE_FRAG` (`post.js`) les reprend nettes après la peinture Kuwahara.
- **Vie** : scintillement, apparition par éclat à l'heure bleue, étoiles filantes (une toutes les 20 à 60 s),
  étoile du berger (`etoileDuBerger`, `daycycle.js`).
- **Réglages** : `CIEL` dans `src/render/Pipeline.js` (`pipeline.settings.voute`, `vie`, `nettete` ; `null`
  = valeur de la qualité ; low sans `vie`).
- **Vérifier** : `tests/voute.test.js` ; en console, `S = await import('/scripts/rendu/serie.js');
  await S.ciel(__ile, 'apres')` puis `python3 scripts/rendu/planche.py --ciel avant apres`. Plan et mesures :
  `docs/ciel/plan.md` (étoiles au zénith à 23 h : 0 → 2 843 px en medium ; +0,2 ms en medium).

### Rendu des vitres (pièce simulée)

- **Vitres à pièce simulée** (30/11/2026, « interior mapping ») : `render/shaders/materials.js`, define `VITRES`
  (option `vitres` de `toonMaterial`, posée sur `MAT.struct` et `MAT.structGlow`). Les triangles de verre marqués
  `aTint = −1` par `kit/interieur.js` `marquerVitres` (couleur du verre, aire ≥ 0,04 m², verticaux, tournés vers le
  dehors : les lanternes et le dos des vitres vus de l'intérieur restent du verre) montrent une pièce : rayon de
  l'œil prolongé dans une grille de cellules du repère du modèle (3,2 m le long du mur, 2,6 m de haut depuis
  0,5 m, 3 m de profondeur), mur du fond (rayures, buffet, cadre), murs de côté, sol de planches et tapis,
  plafond à poutre, couleurs tirées par pièce ; de jour, lumière de la fenêtre qui baisse au fond ; de nuit, une
  lampe ponctuelle au plafond (trois pièces sur quatre), les autres dans le noir ; reflet du ciel (Fresnel) et
  lustre en biais. Marquées : BAT-001 (maison de village), BAT-022, BAT-023, BAT-024 (06/12), BAT-025 ; les
  autres bâtiments gardent leur verre (à marquer un par un : leur empreinte change).
- **Verre ancien en réaliste** (06/12/2026, `vitreReel`, même fichier) : la pièce passe en linéaire (jour diffus,
  lampes la nuit) ; le verre la reflète à la Fresnel (F0 0,04) ; reflet du ciel tel qu'il s'affiche (`versHDR`)
  et, sous 15°, de la rue d'en face (façades sombres), ce qui coupe chaque vitre en haut clair et bas sombre ;
  carreaux de 45 cm légèrement penchés et ondulés (reflets cassés) ; éclat du soleil GGX (rugosité 0,04) en HDR,
  repris par le halo.

### Rendu réaliste : couleurs, soleil, halo, matières (06/12/2026)

- **Audit** : `docs/direction/AUDIT-GRAPHISME-2026-12-06.md` (pourquoi le jeu n'atteint pas les 4 références :
  mesures du banc, causes avec fichier:ligne, plan en phases 0 à 6).
- **Couleurs** (`REALISTE`, `src/render/Pipeline.js`) : opérateur **neutre** par défaut (AgX ternissait crèmes et
  peaux), soleil 2 et ciel 0,2 (remplacés le soir même, voir « Rendu réaliste : ombres de contact »), albédo physique
  `[0,95, 0,35, 1]` (`albedoReel`, `chunks.js` : la compression 1,5 assombrissait crèmes et peaux en kaki et
  brun), saturation 1. Herbe : `herbeReel` (`chunks.js`, STYLE) tire sol herbeux, tapis et brins vers un vert de
  pré (saturation 1,6, moins de bleu, valeur visée 0,42), en réaliste seulement ; voile pastel de l'herbe coupé
  en réaliste. Séries du banc `c-*`, `d-*`, `e-*`, `f-final` (nouveau cadrage `bourg`, place du Plateau venté).
- **Halo** (bloom HDR, filtre double de Kawase, `HALO_*` dans `post.js`, `Pipeline.rendreHalo`) : seuil doux au
  blanc après exposition, voile léger de 6 %, cinq niveaux du quart au 1/64 de la résolution ; `REALISTE.halo`
  `[seuil 1, force 0,7, voile 0,06]`, réglage `settings.halo` (0 = coupé), bascule A/B `halo`.
- **Métal** : `eclaire` (`chunks.js`) donne aux métaux polis le ciel affiché (`versHDR`) et le sol au soleil en
  reflet ; codes de matière `laiton` (9) et `brique` (10) ajoutés à `MATIERES` (`render/builder.js`) ; en
  réaliste, `fer` est un métal terni (0,85, rugosité 0,32 à 0,7) et `laiton` un métal poli (rugosité 0,2 à 0,45,
  grain de la photo du fer). Lampadaire STR-028 : fonte en fer, bagues et épi en laiton, socle en pierre.
- **Brique et pierre des murs** : `Maille` (`ouvrages/murs/appareils.js`) porte un code de matière par triangle
  (`aMat` posé seulement s'il y en a un) ; les blocs de Brique (STR-030 et variantes) prennent `brique` (terre
  cuite : grain de sable, pores, coups de feu, salpêtre, une brique sur douze vernissée et lisse ; relief de la
  photo de la pierre), ceux de Pierre de taille et Moellons `pierre` ; joints sans matière.
- **Lierre** (`kit/lierre.js`, feuille à 8 triangles, tiges qui se partagent les feuilles) et BAT-024 plus
  détaillé (budget 45 000 / 4 000 accordé, 44 462 triangles).
- **Performances (phase 1 de l'audit)** : matrices du monde une seule fois par image (`Pipeline.render`), cascade
  large d'ombre redessinée seulement si le centre bouge de 12 m, si le soleil tourne ou après 120 images (`SunShadow.largeAFaire`),
  `matrixAutoUpdate = false` sur les maillages instanciés statiques (îles, cellules, falaises, îles du ciel).
- **Empreintes** : changent pour STR-028, STR-030, STR-033, STR-034 (attribut de matière), BAT-024 et BAT-025
  (détail, vitres) ; à réécrire (`npm run modeles:empreinte -- --ecrire`) une fois le rendu validé.

### Rendu réaliste : ombres de contact, lissage, lumière indirecte (06/12/2026)

- **Équilibre des ombres** : soleil 1,5, ciel 0,7, rebond du sol 2,2, saturation 1,15 (`REALISTE`).
- **Ombres de contact**, **lissage et netteté**, **lumière indirecte** : `src/render/shaders/contact.js`, détails et
  réglages dans `docs/RENDU.md`, « Rendu réaliste ». Les enduits crème à l'ombre viraient au vert parce que le sol
  renvoyait la couleur de l'herbe même en ville : `rebondSol` lit les pavés autour du joueur.
- **Bâtiments posés** : ombre portée par la variante allégée ; un manoir recoloré a maintenant sa variante allégée
  (`reporterFaces`, `gameplay/faces.js`), à 60 m s'il est habillé de blocs (`LOIN_RELIEF`) : la teinte reste, le
  dessin des blocs disparaît.
- **Mesures** (banc, ville du plateau, 2829 × 1349, qualité moyenne, M2) : effets seuls environ + 3 ms à résolution
  égale ; avec la scène à 0,65 au lieu de 0,75, 29,7 ms par image contre 30,8 sans les effets.
- **Vérifier** : `captures/rendu-avant-apres.png` ; `tests/lumiere.test.js`, `tests/faces.test.js`.

### Manoir aux tourelles BAT-024 : pièces sculptées et matières procédurales (06/12/2026)

- **Modèle** (`src/models/batiments/manoir-tourelles/`, détails dans sa `FICHE.md`) : moellons, pierres de taille,
  ardoises et poutres sculptés dans Blender (`pieces.gen.js`, posés par `pieces.js`) ; 94 292 triangles (budget
  95 000 / 4 000 accordé). Une seule géométrie pour toutes les poses.
- **Matières** : roche, pierre de taille, enduit, chêne, ardoise et fer calculés par des nœuds Blender, cuits sans
  raccord (`public/textures/matieres/manoir-*.jpg`, 6 Mo). Codes 11 à 16 de `render/builder.js`, lus dans
  `render/shaders/materials.js` selon l'attribut `aLoc` (place dans la pièce, occlusion). Les tableaux de textures
  passent de 6 à 12 couches de 1 024 px : environ 134 Mo de mémoire graphique au lieu de 67.
- **Refaire** : `scripts/modeles/manoir/` (`blender/matieres.py`, `blender/pieces.py`, `empile.py`).
- **Habillage des bourgs** : un modèle peut déclarer ses portes (`geometry.userData.ouvertures`) ; ni lierre ni pot devant.
- **Faces personnalisées** : repères de `src/world/poses.json` reportés sur le nouveau maillage (deux manoirs).
- **Mesures** (1 280 × 960, un manoir fin à l'écran) : 13,5 ms par image contre 12,9 en version allégée, vue de face ;
  13,6 contre 12,6 devant la porte.
- **Vérifier** : `captures/manoir-avant-apres.jpg` ; `node scripts/modeles/mesure.mjs BAT-024 --json` ; en jeu, place du
  Plateau venté (−6 ; −762).

### Ville : fluidité, foule réglable, habillage des bourgs (06/12/2026)

- **Lag en ville** (mesuré : tâches longues de 170 à 316 ms en marchant) : chemins pavés bâtis en étapes de
  4 ms par image et gardés par niveau (`Chemins.etapes`, `ranger`, `passe` ; relief à 52 m au lieu de 80, bascule
  avec 10 m de marge ; un morceau sans maillage à moins de 60 m se bâtit tout de suite) ; travail `lod1` des îles
  coupé en quatre (`IslandManager` : surface, planchers, relief, loin) ; halo calculé du quart au 1/64 de la
  résolution ; grande cascade d'ombre redessinée tous les 12 m ou 120 images. Mesure après le
  découpage des chemins : aucune tâche longue, 95 % des images sous 17 ms ; pas refaite depuis les derniers réglages
  (budget de 4 ms, halo au quart) ni avec la foule et l'habillage : à refaire en jouant.
- **Foule réglable** (`world/pnj/Habitants.js`, `FOULE`) : réglage « Habitants » (`settings.pnj`, × 0,5 à × 12 les
  villageois de chaque bourg, `reglerDensite`) ; au plus 90 PNJ dessinés (les plus proches, revu toutes les
  0,5 s), maillages construits à la demande sous 3 ms par image (version lointaine d'abord), comportement une
  image sur trois au-delà de 60 m. `tests/habitants.test.js` (densité).
- **Habillage des bourgs** (`world/decor/Habillage.js`, réglage « Décor des bourgs », coupé en qualité basse) :
  moteur qui habille les bâtiments posés (BAT-*) et les rues pavées sans toucher aux modèles (empreintes
  inchangées). Relevé des façades par carte de profondeur logicielle (25 cm) de chaque côté de chaque modèle,
  une fois par modèle : plan du mur, étendue, hauteur, ouvertures (vitres `aTint < 0`, renfoncements). Sur ce
  relevé : pans de lierre couverts (`kit/lierre.js`, environ 22 feuilles par m²) avec parfois des fleurs
  grimpantes, jardinières fleuries sous les fenêtres, pots au pied des murs ; cordes entre façades qui se font
  face (3 à 16 m, au-dessus du vide) garnies de fanions médiévaux (triangles ou queues d'aronde, garance, guède,
  ocre, écru…) qui flottent au vent (`aSway` par sommet) ; rigoles au milieu des rues (ligne médiane des cases
  pavées de 3 à 10 m de large, caniveau de pierre balayé, eau grise qui coule vers l'aval, `rigoleMaterial`
  dans `env/rivers.js`, grille d'égout au point bas). Décor fusionné par carreau de 32 m (3 maillages au plus),
  bâti en étapes (budget visé de 2,5 ms par image, une étape ne se coupe pas), montré à moins de 120 m ; ville du Plateau venté : 42 bâtiments, 19 cordes,
  80 tronçons de rigole, environ 90 000 triangles. Étapes encore trop longues par moments : 6,5 ms au
  mieux, 35 à 38 ms souvent, 125 ms (plan) et 406 ms (construction) juste après un rechargement. Cadrage `ruelle` du banc.
  `tests/habillage.test.js`.

### Édition du monde : mode Création (dev)

- **Deux modes** : Aventure (le jeu normal) et Création (`src/gameplay/creation/Creation.js`, interface
  `CreationUI.js`), en dev seulement. Bascule : touche **K** (libre au clavier, dans l'inventaire, l'écran-titre
  et la manette), ou Réglages › Déplacements › Mode de jeu (seul accès à la manette). Bandeau du mode en haut de
  l'écran. En entrant : dernière sauvegarde, puis `game.skipSave` verrouillé, place d'aventure notée,
  découvertes coupées (`islands.decouvrir`), ramassage et récolte coupés ; en sortant : joueur reposé au sol à
  sa place (`setGroundRef`, `player.place`), verrou rendu.
- **Vol libre** (à la place de `player.update`) : ZQSD / stick, Espace / R2 monter, C / L2 descendre, Maj / L3
  turbo × 4, Alt lent × 0,25, Page ↑↓ ou L1 / R1 vitesse (1 à 200 m/s, curseur du panneau), collisions (sol et
  obstacles) à cocher. Ni gravité, ni dégâts, ni endurance.
- **Outils** (1, 2, 3 ; △ à la manette) : **Sélection** (survol en cadre menthe, clic : cadre beurre et fiche
  nom / identifiant catalogue / genre / position / rotation ; Suppr supprimer, G déplacer, H dupliquer, R
  tourner une pose ; un lieu ou un élément généré déplacé devient une pose du modèle de sa fiche) ; **Pose**
  (catalogue filtrable, fantôme, R tourner) ; **Chemins** (ci-dessous). Ctrl+Z / Ctrl+Maj+Z (ou Ctrl+Y) :
  historique de 200 pas fait de données (`executer`), gardé pour l'onglet dans `sessionStorage` (Ctrl+Z
  remet encore après un rechargement). Échap lâche le transport, la ligne, puis la sélection.
- **Données du monde, hors sauvegarde** (écrites par le serveur de dev, `mondePlugin` de `vite.config.js`,
  fichiers non surveillés) : `src/world/poses.json` (`poses`, `retraits` d'arbres / rochers générés, `lieux`
  générés retirés : `{ ile, cle, t, x, z }`, clé `IslandManager.cleLieu` = type et place au décimètre) et
  `src/world/chemins.json` (`calques: [{ style, taille, cases: [[i, j]…] }]`). Gestionnaire :
  `src/gameplay/poses.js` (`Poses` : poses, retraits, lieux, fantôme). Lieux générés : `IslandManager` garde
  pour chacun ses plages dans les tampons fusionnés, sa boîte, ses obstacles, ses pièces animées
  (`collectParts`), et `setLieuVisible` l'efface (sommets ramenés en un point, copie gardée), retire ses
  obstacles et ses planchers ; à l'assemblage suivant, `lieuxRetires` (rappel de `Game`) l'efface d'emblée.
- **Chemins au sol** (`src/world/chemins/autotile.js` pur, `Chemins.js` rendu) : quadrillage de cases de 0,5,
  1 ou 2 m ; pinceau (clic-glisser ; clic droit : gomme) ou ligne (deux clics, enchaînés) de 1 à 4 cases de
  large ; sept styles aux couleurs de la DA (pavés, grandes dalles, opus incertum, galets, pavés en arc,
  planches, gravier bordé). Autotile : forme selon les quatre voisins (isolée, bout, droite, angle, T, croix),
  coins extérieurs arrondis en quart de cercle avec leur bordure, pierre d'angle aux coins intérieurs, bordure
  sur les bords libres ; motifs tirés en coordonnées du monde puis découpés par le contour (raccords sans
  joint). Maillage fusionné par morceau de 16 m, sommets posés sur `groundAt` (+ 4,5 cm à 16 cm), détail
  à moins de 110 m (20 à 150 triangles par case), fond et bordure plats jusqu'à 420 m (≤ 34), rien au-delà.
  Herbe effacée dessous (`HerbeSystem.masque` : canal densité de la carte d'herbe, densité d'origine
  gardée ; `IslandManager.masquerPetits` pour les fleurs et touffes des tuiles). Marchables (aucun obstacle).
- **Sols en relief** (30/11/2026) : sept styles de chemins de plus dans `autotile.js` (briques en chevrons et en
  panneresses, pierre de taille à joints croisés, tomettes hexagonales, dalles de schiste à deux feuillets,
  mosaïque de galets en épi, plancher cloué), avec bordures, coins arrondis et raccords ; de près (moins de
  80 m, niveau `relief` de `Chemins.js`), chaque pierre est un bloc chanfreiné, joints en creux (`decaler`,
  `bloc` : découpé par la case, raccords sans joint) ; 60 à 620 triangles par m² de près, comme les autres
  styles au-delà (dessus plats jusqu'à 180 m, fond uni jusqu'à 420 m).
- **Pièces de mur et de rempart** (fiches « grille », STR-030 à STR-040) : aimantées aux nœuds de 1 m, R tourne
  d'un quart de tour (case « Aimanter » de l'outil Pose), grille affichée sous le fantôme ; réglages dans le
  panneau (matériau, longueur, hauteur, épaisseur, diamètre, forme, toit, chaperon ou créneaux, couleurs) à la
  pose et sur une pièce sélectionnée (Ctrl+Z les remet, op `poseParams`) ; géométrie partagée par réglage et
  version allégée au-delà de 120 m (`poses.js`). **Ligne de mur** (L) : deux clics enchaînés, le long de l'axe
  dominant, pans de 2 m (1 m pour un reste), angle STR-031 à chaque coude, une entrée d'historique. **Ligne
  de rempart** (une pièce STR-038 à STR-040 choisie) : droite d'un nœud à l'autre, à n'importe quel angle (elle
  rejoint les tours, même posées avant), courtines égales de 1 à 2 m, tours aux bouts et tous les 6, 8, 12 ou
  16 m, créneaux à droite ou à gauche du tracé.
- **Faces des bâtiments** (`src/gameplay/faces.js`) : outil Sélection, F (ou « Modifier les faces ») sur une pose
  (un lieu généré devient d'abord une pose au même endroit) ; survol en menthe, clic : la face choisie en
  beurre ; étendue : face, pièce entière, toute la couleur ; couleur, ou habillage en relief d'un matériau du
  kit (blocs découpés par les triangles de la face, coupés net autour des fenêtres, portes et poutres posées
  devant, même dans un autre maillage) ; paramètre `faces` de la pose (`{ o, t, m, c?, v?, cb?, cj? }`),
  annulable ; au loin, couleurs sans relief. Coût : un manoir BAT-025 entièrement habillé de brique passe de
  11 762 à ≈ 130 000 triangles de près.
- **Bâtiments visitables posés** (30/11/2026) : à la pose d'une maison qui a une salle (`kit/salle.js`), planchers,
  porte fermée (cercles), interaction « Ouvrir / Fermer la porte » (touche d'action ou clic, des deux côtés ;
  refusée si le joueur est dans le passage), vantail qui pivote en 0,6 s et devient un obstacle une fois ouvert ;
  éléments générés restés dans la salle (buissons, fleurs) masqués sans rien écrire (`viderSalles`). Rien n'est
  sauvegardé (une porte se referme au rechargement). Bâtiments à variante allégée sans faces personnalisées :
  version allégée au-delà de 45 m (`LOIN_BAT`).
- **Limites** : île de départ, château du Sommet, Navire volant et autres décors hors îles ne se sélectionnent
  pas ; un arbre retiré peut rester dans la végétation lointaine (au-delà de 220 m) ; l'herbe ne repousse pas
  sous l'emprise d'un lieu retiré (carte d'herbe du Worker) ; un chemin au-dessus de la mer ne se construit pas.
- **Vérifier** : `npx vitest run tests/chemins.test.js tests/poses.test.js` (autotile, contour, styles,
  tracés, données peintes / annulées ; retraits écrits puis relus, lieu effacé puis remis) ; en jeu (`ile`,
  5174) : K, voler, K ; outil Sélection sur le moulin BAT-013 de `grande-ile~4-4` (418 ; −786) ; outil Chemins.

### Roulette d'armes, hache et armes au dos

- **But** (18/12/2026 ; demandes : « une roulette d'arme qu'on peut ouvrir pour choisir d'autres armes », « détoure la
  vraie arme », « plus noire », « une hache vite fait pour le switch d'arme », « les armes portées visibles, trois au
  plus sur le dos »).
- **Commandes** : Tab maintenu (appui bref : reste ouverte), souris, ZQSD ou flèches pour viser, relâcher Tab, clic,
  Entrée ou E pour prendre, Échap pour annuler ; manette : L1 maintenu (appui bref : objet précédent, comme avant),
  un stick vise, relâcher L1 ou ✕ prend, ◯ annule. Le monde ralentit (× 0,18) tant qu'elle est ouverte.
- **Code** : `src/gameplay/armes.js` (pur : catalogue, `caseVisee`, `armeCombat`, `rangementDos`, `PORTEES_MAX` = 3) ;
  `src/ui/rouletteArmes.js` (8 cases, noire, portraits) ; `Game.choisirArme`, `peutChoisirArme`, `peutCombattre`
  (« Mains libres » : ni coup ni garde) ; `Gamepad.dispatch` (L1) ; `state.player.arme` (sauvegardé).
- **Armes** : Épée (case du haut), Hache (droite), Bouclier (gauche), Mains libres (bas), 4 cases libres.
- **Armes au dos** (« visibles, trois au plus », « position esthétique ») : chaque arme portée garde SA place
  (`rangementDos` : rang 0 diagonale de l'épée, 1 en croix, 2 droite au milieu), sur le torse ou sur le sac
  (`Character.placeSword`, `fourreaux`) ; seule l'arme tenue quitte sa place pour la main (`backSword`, `placeTenue`).
  Tenue au dos propre à chaque arme (`DOS_ARMES` : la hache tête en haut sur l'omoplate gauche, manche croisé sous
  l'épée) ; en main, la tenue du modèle (`orienterArmes`, appelé par `porterArme`, `drawSword`, `stowSword`).
- **Hache** (provisoire, faite vite, hors catalogue des modèles) : `scripts/modeles/hache/blender/hache.py` →
  `public/modeles/hache.glb` (724 triangles, une matière par partie) ; chargée par `character/hacheModele.js` (0,74 m).
- **Bouclier** (refait deux fois le 21/12/2026 ; « hyper réalisme », puis « une matière de tronc avec profondeur ») :
  cinq rondins de chêne fendus, écorce crevassée devant, bois scié au dos, poignée sur deux tasseaux, fer forgé. Tout est
  procédural, sans image (`scripts/modeles/bouclier/blender/bois.py` : `ecorce` pour le devant, `chene` pour le dos ;
  `noeuds.py` : matières écrites comme des formules). Le grand relief de l'écorce (crevasses jusqu'à 1,6 cm, plaques
  arrachées, coups) est cuit sur une grille fine et vraiment sculpté dans le maillage (`bouclier.py`), puis reporté : les
  bosses larges dans le modèle du jeu, le reste dans les textures. Teintes tirées vers le gris, car la lumière du jeu jaunit le bois.
  `bouclier.sh rendus [vue=face|pres|dos|biais]` (Cycles, environ 40 s) ou `bouclier.sh jeu` (cuisson en 2048 px, environ
  3 minutes, écrit `captures/blender/bouclier/bouclier.glb`, à copier dans `public/modeles/`). 9 988 triangles, 2,1 Mo ;
  chargé par `equiperSimple` (`character/hacheModele.js`). Case de gauche ; au dos à plat, par-dessus les armes croisées
  (`DOS_ARMES.bouclier`) ; en main face en avant et poignée dans le poing (`MAIN_ARMES`, corrigé : il montrait son dos et
  flottait à 20 cm de la main) ; mêmes gestes que l'épée.
- **Portraits détourés** : `scripts/modeles/epee/blender/icone.py <glb> <png> <taille> [tete] [expo=-2.5]` (bouclier : `expo=-3` ; Cycles,
  fond transparent), réduits à 256 px dans `public/textures/interface/arme-epee.png`, `arme-hache.png` et `arme-bouclier.png`.
- **Vérifier** : `npx vitest run tests/armes.test.js tests/gamepad.test.js tests/combat.test.js` ; en jeu, Tab.

### Bande-son

Demande de Hugo (23/12/2026) : « les musiques orchestral style kingdom hearth les plus émouvantes et triste », puis « mets tout ».

- **Quoi** : douze morceaux libres ajoutés aux six premiers (dix-huit en tout, 81 Mo, AAC 128 kbit/s). Auteurs, licences et mentions exigées :
  `public/audio/CREDITS.md` ; crédits lus par le joueur dans Options, Son (`settingsPanel.js`).
- **Quand** (`MOMENTS`, du plus fort au plus faible) :

| Moment | Morceaux |
|---|---|
| écran-titre | A Kind Of Hope |
| golem affronté | Pathfinder |
| vol | Bring Me The Sky |
| mer ; du crépuscule à l'aube | Beautiful Oblivion ; The Great Sea |
| à moins de 330 m du château-cité ; la nuit | This Too Shall Pass ; A Dragon's Lullaby |
| golem quitté après un vrai affrontement (il a armé un coup) | un seul, entier, chacun son tour : Echoes, La mort d'Åse, At Rest |
| sous les sapins | Snowfall |
| Ruines gelées, Royaume des ruines | Memories Of Stone |
| nuit | Undertow, Adrift Among Infinite Stars |
| de jour, à plus de 450 m de la ville | Within Our Nature, Past Tense |
| de jour, vers la ville | Amberlight, Reawakening |

- **Où** : `src/audio/musique.js` (`PISTES`, `MOMENTS`, `LIEUX` pour les distances et l'heure, `choisirMoment`), `AudioEngine.js`
  (`jouerTheme`, `arreterTheme`), `Game.js` (`updateAudio` : heure, château, ville, zone, coup armé).
- **Ajouter un morceau** : fichier dans `public/audio/musique/`, `gain` qui le ramène à −14 LUFS, une place dans `MOMENTS`, sa ligne dans
  `CREDITS.md` et dans les Options ; le test vérifie les quatre.
- **Vérifier** : `npx vitest run tests/musique.test.js tests/titre.test.js` (33 tests).

## État courant (31/12/2026)

- **Version 0.6.1, Android : arrêt brutal corrigé** (31/12/2026, signalé sur AYN Thor, avis de Hugo attendu) : images réduites dans l'APK (`scripts/android/alleger.py`, 1 450 Mo → 783 Mo pour la
  puce graphique en partie), cran d'allègement (`src/core/appareil.js`, `?leger=1` à `3`), relance au lieu d'une fermeture (`MainActivity.arreter`). Essayée dans un Android virtuel
  (`scripts/android/essai.sh`, `sonde.mjs`). Cause sur la Thor supposée (mémoire), sans journal de la console. Détail : `android/LISEZMOI.md`.
- **Version stable 0.6.0, Android** (31/12/2026) : tout le travail en attente enregistré et publié sur `v3-archipel`, étiquette `v0.6.0`, APK construit par GitHub (`.github/workflows/apk.yml` :
  une étiquette sans tiret donne une version stable). Combat et locomotion : 243 tests sur 243. Suite complète : restent les échecs déjà connus (modèles 4, empreintes, herbe-champ, BAT-025,
  taverne (plantes), bar-structure, production-workflow). Images de référence de la taverne non publiées (droits inconnus). Clé de signature fixe créée après la 0.6.0 (secrets du dépôt) : elle sert
  à partir de la version suivante. Reste : essai sur un vrai téléphone.
- **Combat : blessé debout, prise au sol, yeux en feu, course sur la hache** (31/12/2026, publié en 0.6.0, avis de Hugo attendu) : le joueur encaisse les coups moyens debout et reste marqué
  (`locomotion/blesse.js`) ; la prise du buffle le saisit par les chevilles et le fracasse au sol trois fois avant de le jeter (`entities/combat/fracas.js`, `gameplay/moments.js`) ; ses yeux
  brûlent, légers (`gameplay/effetsBuffle.js`, `render/feuCoup.js`) ; course sur la hache : pieds plantés sur le manche réel, caméra qui court avec lui, fer coincé 1,6 s, touche affichée.
  La prise et le séisme ne sortaient presque jamais (séries trop longues) : l'envie monte avec le temps, et la prise peut couper une série
  (`saisir`, `buffle/cerveau.js`). Simulateur : 23 duels gagnés sur 24 par l'expert (4,2 demi-cœurs perdus), 3 sur 24 par le joueur pressé. Vus en images : `captures/combat/fracas.jpg`, `yeux-buffle.jpg`, `course-hache.jpg`, `blesse.jpg`. Vraie manette non faite.
  Dans la nuit, le disque externe s'est débranché quelques instants : rien de perdu, serveur relancé.

- **Combat : exploits, saltos, vitesse et combos du buffle** (30/12/2026 dans la nuit, non commité, avis de Hugo attendu) : coups d'épée environ 15 à 25 % plus courts, douze combos composés
  du buffle, saltos de côté devant les gros coups, et trois exploits sur △ quand le point devient doré (`locomotion/exploits.js`, `gameplay/moments.js`) : courir sur sa hache plantée, attraper
  sa hache lancée et la lui renvoyer, coup final automatique. Arène d'essai : `http://localhost:5174/monde-blanc.html?combat` (`src/essais/arene/main.js`). Vus en images : `captures/combat/exploit-*.jpg`,
  `saltos-cote.jpg`. Tests du combat et de la locomotion verts, construction réussie ; suite complète et vraie manette non faites. Règles de test changées : protection du salto 0,5 s,
  écart du point de contact 0,30 m (lame plus rapide). Connu : brins d'herbe noirs toujours là.

- **Combat : épée, combos, caméra, yeux** (30/12/2026 dans la nuit, non commité, avis de Hugo attendu, RIEN VU EN IMAGES sauf un premier film de l'épée) :
  quatre forces d'épée (`entities/combat/choc.js`), glissade entre les jambes du buffle, appui sur son torse, estoc ; suites □ et △ (V et B au clavier) face à un ennemi
  verrouillé (`motor.js`, « Suites » ; △ n'ouvre plus le sac à ce moment-là) ; la caméra joue les coups (`gameplay/cameraCoups.js`) ; gros plan au ralenti sur un coup
  puissant (`gameplay/portrait.js`) ; flamme au fond de l'iris (`shaders/oeil.js`). « Caméra stable » coupe caméra et gros plan. Tests : `bottes`, `camera-coups`,
  `portrait`, plus combat, manette, pose, verrou, buffle, duel et apprentissage, verts ; suite complète et vraie manette non faites. Construction réussie.
  Suite faite dans l'entrée du dessus.
- **Polissage du combat, premier tour** (30/12/2026 au soir, non commité, avis de Hugo attendu) : `docs/combat/PROMPT-WUKONG.md` et quatre skills
  (`combat-polissage`, `combat-critique`, `combat-mouvement`, `combat-impact`), mesures `scripts/combat/mesures.mjs`, journal `docs/combat/journal.md`.
  Joueur : roue de côté remplacée par le pas de flèche, vrai appel avant le saut, sauts moins hauts et plus longs, jambes qui cherchent le sol, réceptions qui plient.
  Buffle : coudes et genoux qui ne claquent plus (`entities/combat/membre.js`), saltos à élan constant et moins hauts, réactions aux coups, barre de vie
  (`ui/barreEnnemi.js`). Verrouillage automatique (`gameplay/Verrou.js`). Équité : les trois fentes de la faille ne comptent plus trois fois.
  Durées changées : esquive 0,56 s, esquive arrière 0,8 s (mêmes invincibilités). Défaut non résolu : brins d'herbe noirs sur quelques images de combat.

- **Acrobaties du joueur et buffle, second passage** (30/12/2026 au soir, non commité, avis de Hugo attendu) : huit figures de kung-fu pour les esquives (voir « Coup d'épée »),
  vues dans le jeu ; buffle : huit coups de près acrobatiques, attaques à distance (lame de feu, faille, roc, hache lancée), presque plus de pauses. Vus en jeu : toutes les figures,
  lame de feu, faille, roc, hache lancée (aller et retour), esquive au dernier moment. Défaut connu : quand le roc éclate en l'air, ses flammes flottent un peu.
  Objectifs de tests changés avec les nouvelles durées : esquive 0,52 s (0,40 avant), salto 0,72 s (0,65 avant), et leurs hauteurs. Suite complète en six parts : 1 219 réussis, 11 échecs, tous dans des
  domaines que ce chantier ne touche pas et déjà en échec avant : modèles 4, empreintes, herbe-champ, durée de `herbe`, BAT-025, taverne (plantes), bar-structure, production-workflow.
- **Guerrier buffle** (30/12/2026, non commité, avis de Hugo attendu) : combat refait à sa demande (coups rapides et massifs, figures, hache traînée, séries de
  7 à 10 coups, bras et corps qui vont chercher le joueur), feu et étincelles refaits à partir d'un vrai calcul de fluide. Vu dans ses propres combats : 19,4 ms par image
  en médiane (31 ms au 95e centile, qualité moyenne, 890 × 840). Voix calculée PROVISOIRE : de vrais enregistrements demandent son accord. Vus en jeu : bouclier (arrête papillon et sillon, cède
  aux coups lourds), rage et seconde phase, mort du joueur puis retour (le buffle regagne son camp, guéri), mort du buffle. Coût du buffle : 0 à 4 ms par image, plein feu compris (mesure bruitée).
  Suite complète en deux parts : 1 202 réussis, 16 échecs ; 3 venaient de ce chantier (navires du fleuve, corrigés, rejoués 9 sur 9). Les autres : modèles 3 et `part:taverne`, empreintes, herbe-champ, BAT-025,
  production-workflow, `atelier-eaux-outil`, lierre de la taverne, `bar-structure` (taverne.js), et deux mesures au seuil sur machine chargée (`grimpe-pose` réussi rejoué seul, durée de `herbe`).
- **Taverne** (25/12/2026, non commitée, ESSAI, avis de Hugo attendu) : salle, habitants, porte, maison, jardin fleuri, matières du dehors et tables de fer forgé vus dans la page, voir « La taverne ».
  Mesuré sur 60 images calculées à la suite (1 409 × 1 344 points) : 20 à 21 ms dehors et dedans, contre 20,9 ms dans l'ancien bar. Manquent dans la salle : bocaux, bancs à
  dossier, billot du fond, mousse de la galerie, niches à lanterne (`docs/taverne/INVENTAIRE.md`). Les sons n'ont pas été réécoutés, ni ceux de la salle à leurs places, ni ceux des terrasses. Fluidité
  à remesurer sur secteur avec les gens des terrasses : sur batterie, tout était trois fois plus lent, la salle comprise ; avec et sans eux, l'écart allait de 0,4 à 8 ms.
  Matières du dehors et tables de fer (25/12 au soir), mesurées une image sur deux dans la même page, machine très chargée (100 à 165 ms par image) : tables + 1,0 à 1,2 ms (moins de 1 %),
  matières + 3,5 à 4,4 ms (environ 3 %, soit moins de 1 ms à la cadence normale) ; temps absolu à reprendre machine au calme.
  Suite complète du 25/12, en quatre parts : 1 167 réussis, 7 échecs, tous dans les familles déjà connues (modèles 3, empreintes, herbe-champ, BAT-025, production-workflow).
- **Monde blanc et bar** (24/12/2026, non commité, ESSAI, avis de Hugo attendu) : bar vivant en mannequins, puis objets en bois et pinte faits dans Blender,
  murs et sol en planches, bois creusé ; voir la section du même nom. Vu dans la page ; bois et verres VALIDÉS par Hugo le 24/12 (« Oui, c'est bon »). Suite complète en quatre parts :
  1 135 réussis, 9 échecs : les 8 déjà connus (modèles 3, empreintes, herbe-champ, BAT-025, production-workflow, `atelier-eaux-outil` intermittent) et une
  mesure de temps de `herbe.test.js`, prise pendant que deux parts tournaient ensemble (rejouée seule : réussie).

  Puis rendu du jeu (touches L et T), jour par les fenêtres, reflets du sol, halos refaits, plancher plus vivant, vieille porte à enfoncer, son du bar refait avec de vrais enregistrements et blague du client : avis de Hugo attendu sur ces points.
  Suite complète du 24/12 au soir (Mac bridé, batterie à 7 %) : 1 111 réussis ; échecs connus, plus `salto` et `lod1`, en dépassement de temps, réussis seuls.
- **Bande-son** (23/12/2026, non commité, avis de Hugo attendu en jeu) : douze morceaux reliés, voir « Bande-son ». Les dix-huit fichiers sont en
  place ; les nouveaux ont tous été joués par le vrai moteur audio dans le navigateur, sans le jeu. Reste à écouter en jeu : transitions,
  distances, volume face au vent et aux vagues. « Echoes » reste presque muet ses douze premières secondes, c'est sa composition.
  `npm test`, en quatre parts : 1 106 réussis, 6 échecs, tous dans les familles déjà connues (modèles, empreintes, herbe-champ, BAT-025), sans lien avec l'audio.

- **Grande Chaîne, lointain vif et champs de boutons d'or** (23/12/2026, non commité ; Hugo : « c'est good ») : voir la section du même nom.
  Tests ciblés verts (rivières, sentiers, sapins, chênes, fleurs, herbe, poses, visage, banc de rendu). Suite complète NON relancée depuis (arrêtée en cours) ;
  graphe à régénérer.
- **Château net de loin** (23/12/2026, non commité, vu net en jeu) : ni flou du lointain, ni plus de 45 % du voile d'air à moins de 900 m du château
  (`uRepere` : `globals.js`, `chunks.js`, `flouLointain.js`, `Pipeline.js`, `env/chateau.js`) ; plan proche de la caméra de 0,1 à 0,5 m selon son recul
  (`CameraRig.js`), car la profondeur n'avait que 0,9 m de précision à 1,2 km et mélangeait murs et bannières. Hugo trouve ensuite le DESSIN du château
  « moche et pas assez convaincant » : direction « château-cité » choisie, silhouette, morceau témoin et version légère validés, cité entière assemblée et mesurée au banc (`docs/chateau/CITE.md`).
- **Éperon du château-cité** (23/12/2026, non commité, avis de Hugo attendu) : relief creusé en jeu (`scripts/monde/eperon.mjs`, `poser-eperon.mjs`, `terrain.json`),
  « Sentier du Château », ancien château reposé à 146 m sans accès à pied jusqu'au grand pont. Annuler : `ANNULER=1` et l'ancienne pose dans `archipel.js`.
- **Château-cité en jeu** (23/12/2026, non commité) : remplace l'ancien château (« Oui, remplace »). `src/world/cite/` (dessin, plan, murs), `env/chateau.js`,
  `public/modeles/cite/`, `navigation.js` (`setBati`), porte, deux ponts, deux escaliers, lanternes, deux chutes d'eau ; pierre éclaircie après l'avis de Hugo
  (« incroyable seulement c'est sombre »), puis murs blancs, toits d'ardoise en bleu mi-marine et texture d'ardoises lisible de loin à sa demande. Test `tests/cite.test.js`. Reste à vérifier en jeu : marche, nuit, chutes, fluidité (`docs/chateau/CITE.md`, étape 5).
  Tests touchés verts (atelier, zones, sentiers, rivières, monde, arbres, ponts, cartes) ; suite complète NON relancée.
- **Prairies, plages et écume** (23/12/2026, non commité, avis de Hugo attendu en jeu) : voir la section du même nom. Suite complète : 1 087 réussis, 14 échecs, dont 10 déjà connus
  et 4 instables (machine chargée), revérifiés seuls ; tests des arbres relancés après la dernière correction (79 réussis). Cadence à
  1500 × 900 : 33 ms dans un grand bosquet, 32 ms en plaine, 17 ms à la plage ; pas de mesure de l'ancien semis au même endroit.
- **Ponts** (23/12/2026, nouveau Grand Pont validé par Hugo : « Il me plaît ») : trois ponts et deux chemins, voir « Ponts ». Fichiers : `src/world/ponts/`,
  `tests/ponts.test.js`, `scripts/rendu/ponts.js` (nouveaux), `navigation.js`, `Player.js`, `tuning.js`, `matieres.js`, `AudioEngine.js`,
  `AirRide.js`, `Sailing.js`, `fleuve/navires.js`, `IslandManager.js`, `chemins/sentiers.js`, `chemins/Balises.js`. Le bandeau des touches affiché en
  vol est retiré (`Game.js`), puis, à la demande de Hugo, celui de la chute libre et le message affiché au départ du saut (`AirRide.js`).
  `npm test`, en deux parts : les 10 échecs déjà connus, plus `grimpe-pose` (seuil de 0,2 dépassé de 0,001 au plus), qui échoue aussi au
  hasard, environ une fois sur trois, sur la version précédente (7ab4424).
- **Sifflet entre deux doigts** (23/12/2026, avis de Hugo attendu, à voir et à écouter en jeu) : voir « Appel de l'oiseau ».
  Fichiers : `mainSifflet.js`, `mainSifflet.gen.js`, `locomotion/sifflet.js`, `sonSifflet.js`, `main_sifflet.py`, `scripts/rendu/sifflet.js`,
  `tests/son-sifflet.test.js` (nouveaux), `appelOiseau.js`, `chutePose.js`, `expressions.js`, `face.js`, `persoModele.js`, `Character.js`,
  `peauNue.js`, `AudioEngine.js`, `AirRide.js` (ces deux derniers partagés avec les ponts). `npm test`, Mac très chargé :
  les 10 échecs connus des mondes, modèles, empreintes, herbe-champ et BAT-025, plus deux tests sensibles à la lenteur : `lod1` (passe seul) et
  `herbe` (« une mise à jour coûte peu », chronométré : 2 à 3 ms au lieu de 1, à relancer au calme).
- **Visage du joueur de près** (23/12/2026, non commité, avis de Hugo attendu) : peau, lèvres et yeux refaits en lumière et en matière ;
  voir « Peau, lèvres et yeux du joueur de près ». Fichiers : `peau.js` et `scripts/rendu/visage.js` (nouveaux), `materials.js`, `oeil.js`,
  `Pipeline.js`, `globals.js`, `reglagesPerso.js`, `visageMobile.js`, `tests/visage.test.js`. `npm test`, en
  quatre parts : les 10 échecs déjà connus, plus `atelier-eaux-outil` (« étang, lac, puis fleuve »), qui échoue environ une fois sur deux
  à cause de la forme aléatoire du lac, sans lien avec le visage.
- **Ménage du catalogue** (23/12/2026, non commité) : 207 anciens modèles non réalistes retirés du catalogue, du jeu et du code
  (100 dossiers) ; 82 restent, à l'identique. Liste, conséquences en jeu et récupération : `docs/menage-catalogue/README.md`.
  `SANS_MODELE` (`gen/kinds.js`) liste les espèces qui attendent un nouveau modèle. Tests adaptés ; données d'essai dans `tests/fixtures/palmier.js` et
  `maison-essai.js`.
- **Appli Mac 0.6.0** (23/12/2026) : refaite sur ce poste et posée sur le bureau ; ni commitée, ni publiée sur GitHub.
- **Sapins réalistes** (22/12, non commité, **bosquet d'essai en jeu**) : épicéa de 18 m sculpté sous Blender, 369 sapins (173 grands,
  196 jeunes, le même modèle réduit) au pied de la montagne, autour de la cascade face à la Côte aux villages.
  - Modèle : `scripts/modeles/sapin/blender/` (`ramure.py` : aiguilles et charpente ; `sapin.py`, `sapin.sh` : rendus de
    présentation). Version du jeu : `jeu.sh` (photos des rameaux, écorce, puis `public/modeles/sapin.glb`, 3,5 Mo) ; `jeu.sh glb`
    refait le fichier sans repasser par Blender. Images dans `captures/blender/sapin/`.
  - Jeu : `src/world/sapins/Sapins.js` (quatre niveaux selon la distance au joueur, 9, 27 et 110 m, moins pour les jeunes ; deux
    niveaux d'ombre), sur la base des chênes : `Chenes.js` prend maintenant une `espece`. Matière : option `photo` de
    `feuilleMaterial`. Places : `node_modules/.bin/vite-node scripts/modeles/sapin/planter.mjs` écrit `places.js`. Sapins sur la carte.
  - Piège : au loin, une carte dont la normale regarde le ciel reçoit la neige du jeu (`neigeSol`) et blanchit.
  - **Étape 0 de la forêt** (22/12, `docs/foret-sapins/PROMPT.md`, faite). Outil : `scripts/rendu/foret.js` (quatre points de vue,
    mesures alternées, captures, bandeau « Mesure en cours »). Au cœur du bois (186 ; 196), cap est, midi, 1270 × 1344, échelle 1, sans
    aucun appui : avec 36,0 / 38,1 / 34,5 ms, sans 26,8 / 26,4 / 23,6 ms, soit **10,6 ms** pour un budget de 6. Depuis la rive : 0,6 ms
    (échelle 0,65). Captures de référence : `captures/foret-e0-avant-*.png`, planche `captures/foret-e0-avant-planche.jpg`.
  - Le coût vient des pixels, pas des triangles (quatre fois moins de pixels : 3,3 ms) : branches superposées, toutes éclairées.
    Allègement **activé** (`PREPASSE` dans `Sapins.js`) : profondeur des aiguilles d'abord, lumière ensuite (`prepasseFeuille`,
    `materials.js`), du plus proche au plus lointain. Vu en jeu, sans erreur : 0,04 % de pixels différents. Même série, médianes :
    **8,3 → 6,0 ms**, juste au budget, sans marge ; série alternée à part : 5,0 ms. Captures `captures/foret-e0-apres-*.png`.
  - Vérifier : `npx vitest run tests/sapins.test.js tests/chenes.test.js`. Suite complète : 12 échecs, dont
    10 déjà connus (`world` 4, `models` 4, `empreintes` 1, `interieurs` BAT-025) ; `herbe` (temps de calcul) et `grimpe-pose`,
    relancés seuls, passent.
  - Suite : `docs/foret-sapins/PROMPT.md`, brief complet de la forêt tout en Blender (sol, bois mort, cinq sapins, faune, sapin
    creux), en dix étapes validées une à une ; étape 0 faite.
  - **Étape 1, carré témoin** (23/12, non commité, **Blender seulement, rien en jeu**) : `scripts/modeles/sousbois/blender/`
    (`formes.py` géométrie, `temoin.py` scène et matières). Litière d'aiguilles une à une, mousse feuille à feuille (107 000
    pousses), fougère deux fois divisée et crosses, racines fondues au tronc, trois cèpes, cônes, brindilles. Refaire les trois
    vues : `sh scripts/modeles/sousbois/blender/sousbois.sh rendus` (3 min) ; images `captures/blender/sousbois/temoin-final-*.jpg`.
    Défauts connus : dos des racines trop blanc, écailles d'écorce un peu minérales, sol vide entre les pièces à 8 m, fûts du
    fond sans branches. Versions légères : étape 2.
  - **Étape 2, sol du bois en jeu** (23/12, non commité, **carré d'essai de 40 × 40 m** centré en (45 ; 255), au pied de la cascade) :
    27 pièces Blender (mousses, racines, fougères, myrtilliers, champignons, cônes, branches ; 134 à 842 triangles, portraits de 4 au loin)
    dans `public/modeles/sousbois.glb` (2 Mo), 1 408 posées. `sousbois.sh pieces` (planches), `sousbois.sh jeu` (photos, cuissons, fichier) ;
    places et couvert : `node_modules/.bin/vite-node scripts/modeles/sousbois/planter.mjs` écrit `src/world/sapins/sousbois.gen.js`.
    `couvert.js` (grille unique : sol, herbe et fleurs effacées, brume, sons), `SousBois.js` (portées et tri), `shaders/litiere.js`
    (aiguilles sur le terrain, `uLitiereTon`), `shaders/sousbois.js` (matière, vent, plantes qui s'écartent). Le détail complet des sapins
    s'arrête à 9 m (11 avant) pour compenser.
  - **Soleil et brume dans tout le bois** (23/12, avancés de l'étape 6 à la demande de l'utilisateur, non commité) : `sapins/airBois.js`
    (hauteur du sol et ombrage des 369 sapins au pas de 3,2 m, relevés peu à peu ; heure de la brume), brume couchée et rayons entre les troncs dans `shaders/lumiere.js` (`VOLUME_FRAG`, canal b : brume, couleur
    `uBrumeCol`), aiguilles qui tombent (`Aiguilles.js`), sons synthétisés (`audio/foret.js` : vent dans les aiguilles, pic le jour, chouette
    la nuit, cascade selon la distance et le côté, `sapins/chute.js`). Brume pleine de 6 h à 9 h 30, légère à midi (0,22), 0,6 le soir et la nuit.
    Face au soleil, les gerbes entre les branches sont renforcées sous les sapins (`Pipeline.bois`, posé par `Game`) et les aiguilles
    laissent mieux passer la lumière (`vitrail`, `Sapins.js`).
    À 7 h 30 la montagne cache encore le soleil : les rayons se voient vers 9 h.
  - **Retours de l'utilisateur** (23/12) : brume allégée (opacité au plus 0,42 au lieu de 0,72) ; or du soleil éteint passé 20 m et plafonné, il
    effaçait la montagne ; rien dans les 5 premiers mètres. Peau trop orange l'après-midi : la teinte du soleil est en partie corrigée sur
    le personnage (`materials.js`, « soleil chaud » : peau 0,5, reste 0,25, moins à l'ombre ; `personnageReel` : éclats de la peau).
  - Mesures (image entière, GPU comprise, avant ces retours, high, 1270 × 1344, `F.cout`) : air seul −0,95 à +0,2 ms sur six vues (dans le bruit) ; sol, plantes, air et sapins à 9 m
    contre l'ancien état : −0,5 ms en sous-bois, +1,6 ms sur le versant. Captures : `captures/foret-e2-avant-apres.jpg`,
    `captures/foret-e2-ambiance.jpg`, `captures/foret-soleil-brume.jpg`. Sons contrôlés par le calcul (niveaux), pas à l'oreille.
  - Vérifier : `npx vitest run tests/sousbois.test.js tests/air-bois.test.js tests/sapins.test.js`. Reste : étape 3 (bois mort, rochers,
    sol étendu à tout le bois), embruns au pied de la chute. Sapins au-delà de 27 m encore trop simples (étape 4).
- **Atelier des maisons et nouveau manoir BAT-024** (22/12, non commité, **en jeu**) : pièces communes dans
  `src/models/kit/maison/` (murs de moellons ajustés, pans de bois, fenêtres, toits creusés, galeries, lanternes, tourelle à huit
  pans) ; manoir remonté d'après la planche (`batiments/manoir-tourelles/index.js`), 94 863 triangles (budget 95 000), allégé
  3 494 ; vu seul sur `/atelier.html` (de près, de loin, heure). Les matériaux des lieux lisent maintenant le catalogue par défaut
  (`toonMaterial`) ; vitrage au plomb réservé aux sommets `aTint` −2. Escalade et empreinte de BAT-024 à jour. Suite de tests : 12
  échecs, dont 10 déjà connus (`world` 4, `models` 4, `empreintes` 1, `interieurs` BAT-025) et 2 intermittents, aléatoires
  (`atelier-eaux-outil`, `grimpe-pose`). `npm run modeles:releve` ne démarre pas sous Node 22 (import JSON) : cote de BAT-024 mise à
  jour à la main. Suite : BAT-025 avec les mêmes pièces.
- **Catalogue de matières, première série** (22/12, non commité) : huit matières Blender sans photo (roche, pierre de taille,
  mortier, enduit, chêne vieilli, ardoise, fer, verre au plomb), pour refaire le manoir BAT-024. **Le manoir et le monde n'ont pas
  changé** : validation de l'utilisateur attendue sur les échantillons.
  - Sources : `scripts/matieres/` (`noeuds.py` outils communs, `catalogue/<nom>.py` une matière par fichier, `matieres.sh [noms]`
    cuit, `matieres.sh installer` empile). Images `public/textures/matieres/catalogue-*.jpg` (7,7 Mo), chargées seulement par un
    matériau à l'option `catalogue` (`toonMaterial`, define `CATALOGUE`) ; code 17 `mortierP`.
  - Shader : tuiles longues dans le fil du bois, enduit et mortier mêlés à deux endroits (plus de répétition), vitrage au plomb
    avec une lampe derrière le jour comme la nuit.
  - Voir : `/matieres.html` (dev seulement, rendu et soleil du jeu, sans charger le monde ; avant / après, heure) ; planche
    `captures/matieres-avant-apres.jpg`. Pas encore vu dans le monde lui-même (deux jeux ouverts à la fois : trop pour 8 Go).
  - Suite : pièces communes, puis le manoir ; à sa validation, retirer les six anciennes matières (`manoir-*.jpg`).
  - `npm run modeles:empreinte` ne démarre plus (import de `sentiers.json` refusé par Node, antérieur) ; le test `empreintes` marche.

- **Écran-titre à l'arbre et nom Aurelia en 3D** (22/12, non commité) : voir « Écran-titre ».
  - Vu en jeu : neuf endroits du monde, jour et nuit, passage complet du titre au jeu image par image, sans message d'erreur.
    41 images/s au titre avec la suite de tests en fond ; cadence au calme non mesurée.
  - Non essayé : vraie manette, appli Mac (celle du Bureau n'a pas ce titre).
  - Graphe à jour.
  - Suite complète : 1 075 réussis, 10 échecs, tous connus (`world` 4, `models` 4, `empreintes` 1, `interieurs` BAT-025 1).
- **Aigle géant** (22/12, non commité) : voir « Aigle géant, la monture du vol ».
  - Vu en jeu : appel, vol, virage, piqué et atterrissage, avec une première version (ailes plus étroites, cavalier debout).
  - Pas encore vu en jeu : ailes larges, assise, nouveaux battements, piqué et élan (jugés par les tests et des rendus
    Blender) ; sons jamais écoutés. L'ordinateur a planté (8 Go) avec Blender et deux navigateurs ouverts : plus de Chrome.
  - Suite complète (22/12) : 1 042 réussis, 12 échecs, les mêmes qu'avant (liste ci-dessous). Graphe à jour.
  - Cadence avant : 41 à 50 images/s en vol. **Après : à mesurer** (`cadenceVol`, `scripts/rendu/oiseau.js`), surtout à
    pleine vitesse, où le décor doit se charger deux fois plus vite.
- **Tout est commité** (23/12, demande de l'utilisateur) : les mentions « non commité » plus bas et plus haut datent d'avant ce
  commit. Suite complète juste avant : 1 065 réussis, 10 échecs, tous connus. Écartées : les copies datées du graphe (`.gitignore`).
- **Graphe et assets en place dans la carte** (23/12) : voir la section du même nom.
- **Navires médiévaux du fleuve** (23/12, non commité) : voir la section du même nom. Vus en jeu : midi, soir, nuit, trois
  distances, convoi, deux bouts de la route, mouillage, contact avec le nageur et le bateau. Avis de l'utilisateur attendu.
  - Suite complète (23/12) : 1 065 réussis, 10 échecs, tous connus (`world` 4, `models` 3, `empreintes` 1, `herbe-champ` 1,
    `interieurs` BAT-025 1). Graphe à jour.
- **Refonte de l'eau** (22/12, étapes 1 à 4) : voir « Refonte de l'eau ». Avis de l'utilisateur attendu sur les rivières, puis
  étape 5 (version allégée, cadence, suppression de l'ancienne eau).
- **Appli macOS 0.5.0** (22/12) : voir « macOS ». Tout le travail en attente de la copie principale est commité avec elle.
  Suite complète avant ce commit : 1 062 réussis, 11 échecs. Dix sont connus : `world` (4, emprise agrandie à la main), `models`
  (4 : PER-001 et PER-028), `empreintes` (1), `interieurs` BAT-025 (1). Le onzième, `grimpe-pose` (0,2007 rad pour une limite de
  0,2), n'est sorti qu'une fois, machine chargée ; seul, il passe deux fois sur deux. `ile-verte` passe de nouveau.
- **Appel de l'oiseau** (22/12, non commité) : voir « Appel de l'oiseau ».
  - Essayé en jeu : au sol, abrégé, chute haute et basse, en vol, dans l'eau, contre un arbre, lâché de 12 et 90 m, à 2 km de
    l'origine. Au plus près du sol : 8,8 m. Commandes actives dès le choc. Aucun message d'erreur.
  - Cadence : médiane 16,7 ms avant et après ; 95 % des images sous 31 à 34 ms avant, 18 à 21 ms après. Un à-coup isolé
    (100 à 200 ms) reste possible au tout premier appel juste après le chargement.
  - Reste : sons jamais écoutés, vraie manette et saut réel d'une falaise non essayés.
  - Suite complète : 1 007 réussis, 13 échecs : les 12 d'avant (liste ci-dessous) et `atelier-eaux-outil` (« étang, lac, puis
    fleuve… »), qui échoue environ une fois sur deux, y compris sans ces changements (forme du lac tirée au hasard).
- **Course et virages** (22/12, non commité) : voir « Physique et locomotion du joueur ».
  - Glissement d'un pied par appui : course 15,4 → 0,9 cm, sprint 23,5 → 0,9, marche 17,5 → 9, virages 3 à 7 cm. Pied
    enfoncé au demi-tour : 22,5 → 0,8 cm ; en montée : 18,9 → 0.
  - En jeu : 57 à 60 images/s en courant ; `Character.update` 0,60 → 0,50 ms (médiane sur 1 800 images).
  - Attentes changées exprès dans `locomotion.test.js` (pas de marche, cadence du sprint, inclinaison du dérapage) et
    `grimpe-pose.test.js` (élan : genou jusqu'à 0,2 rad par pas ; la grimpe garde 0,15).
  - Reste : la marche glisse encore un peu à la pose du pied ; la caméra ne tourne pas d'elle-même dans les virages.
  - Suite complète : 12 échecs, les mêmes qu'avant (liste ci-dessous). Deux autres (budget d'herbe, plan de l'île d'essai)
    ont dépassé leur temps parce que le jeu tournait à côté ; relancés seuls, ils passent.
- **Mouton et cochon** (22/12) : voir « Mouton et cochon (sculptés sous Blender) ». Six moutons en fourrure : 58 à
  60 images/s, 60 sans la fourrure. Près des cochons : même cadence avec et sans eux. Suite complète : 975 réussis, 12 échecs, les
  mêmes qu'avant (liste ci-dessous). Disque de l'ordinateur presque plein (1,8 Go) ; `captures/` en occupe 7,7 Go.
- **Vache refaite** (22/12) : voir « Vache (sculptée sous Blender) ». Cadence près du troupeau : 53 images/s avec
  ou sans elle. Suite complète : 961 réussis, 12 échecs, les mêmes qu'avant (liste ci-dessous). Suite : les autres animaux.
- **Montagnes, sentiers, terre et clarté** (22/12, non commité) : voir « Montagnes du fleuve et sentiers ».
  - Image éclaircie (« tout est trop sombre ») : `REALISTE` de `Pipeline.js`, exposition de jour 0,85 → 1,12, ciel 0,7 → 0,88,
    lumière du sol 2,2 → 2,85. Contrôlé à 10 h, midi, soir, nuit et sur la neige : aucun blanc brûlé.
  - En altitude, la neige pâle ne reçoit plus les touches vertes de l'herbe (`materials.js`) ; la roche y porte du givre au
    lieu de mousse (`roche.js`).
  - Reste : deux BAT-025 posés dans l'eau du fleuve, à (86 ; −1) et (76 ; 5), déjà ainsi avant.
  - Échecs de `tests/world.test.js` dus au continent agrandi à la main (emprise 9 336 m au lieu de 6 200, `place-des-os`,
    limites du monde) : identiques avec l'ancien terrain ; attentes du test à revoir.
  - Suite complète le 22/12, avant commit : 955 réussis, 12 échecs, tous dans des fichiers déjà signalés : `world` (4,
    ci-dessus), `models` (4 : PER-001 et PER-028), `ile-verte` (2 : POI-11 et `sapin_neige`), `empreintes` (1),
    `interieurs` BAT-025 (1). `echarpe-sac` passe.
- **Petite faune des prés** (22/12, non commité) : sauterelles, moucherons et oiseaux dans l'herbe, `src/entities/fauna/`
  (`PetiteFaune.js`, `petiteFauneLogique.js`, `petiteFauneModeles.js`). Vérifier : `tests/petite-faune.test.js`.
- **PNJ du pré** (22/12, non commité) : Guilhem et Barnabé (PNJ-051) placés dans le champ de départ.
- **Fluidité** (22/12, non commité) : herbe, touffes lointaines et fleurs calculées une fois sur la carte graphique puis relues
  (`render/herbe/cuisson.js`, `herbeLoin.js`, `fleursLoin.js`), matrices et ordre de dessin allégés (`render/matrices.js`),
  sans changement d'image. Mesurer : `scripts/rendu/cadence.js` ; vérifier : `tests/cadence.test.js`.
- **Garde-robe du joueur : tenue noire, jean, t-shirt oversize, casquette, bijoux** (21 et 22/12, non commité) : touche H ou
  onglet « Tenue » de l'inventaire, à tout moment ; mettre, retirer (« Rien ») et teindre chaque pièce.
  - Onglet : `src/ui/tenueLogic.js` (rayons `CATS_TENUE`, tenues toutes prêtes `TENUES`), `inventoryScreen.js` ; aperçu
    `inventoryPreview.js`. Pièces, couleurs, pièces offertes et emplacements facultatifs : `avatar.js` (nouvelle couleur
    toujours à la fin : les sauvegardes gardent des indices).
  - Casquette à l'envers PER-028 : `accessoires/casquette.js` ; elle saute sur la tête (`entities/character/casquette.js`).
  - T-shirt oversize sur le jean ou le short : `corps/tshirtAmple.js`, buste et manches en une seule surface dessinée bras
    écartés ; t-shirt ajusté avec salopette ou jupe. Cou et poignets nus : `corps/peauNue.js`.
  - Bijoux : deux anneaux PER-029, un seul anneau PER-031 (oreille gauche), bracelet tressé PER-030 (poignet gauche), dans
    `accessoires/bijoux.js` ; rayons « Oreilles » et « Poignet », vides par défaut, offerts ; palette `BIJOU_COLORS` (or,
    argent, or rose en métal, puis cinq teintes). Les anneaux pendent et se balancent (`entities/character/boucles.js`).
  Vérifier : `tests/bijoux.test.js`, `casquette.test.js`, `tshirt-ample.test.js` ; planches `bijoux-*`, `course-*`, `ample-*`
  dans `captures/repos/` (`planche` et `course` de `scripts/rendu/repos.js`, depuis `/catalogue.html`).
  Limites : budget du modèle presque atteint (60 000 triangles de près) ; bob, short et baskets moins détaillés.
- **Pose de repos du joueur** (21/12, non commité ; « travailler sur la idle pose, un truc 10x plus convaincant ») :
  `src/entities/locomotion/repos.js` (classe `Repos`, réglages `REPOS`, gestes `GESTES`), appelée par `Character.update` ;
  remplace les petits balancements de `groundPose` et les anciens gestes (`FIDGETS`) de `Character.js` :
  - poids sur une jambe : bassin déporté et incliné, genou libre plié, épaules à l'inverse, pieds posés au sol par
    cinématique inverse (pente comprise) ; changement de jambe toutes les 5 à 11 s ;
  - souffle dans la poitrine et les épaules, regard qui se promène ; tout s'efface en moins de 0,4 s au départ ;
  - sept gestes, un toutes les 7 à 15 s : `bretelles`, `horizon`, `nuque`, `etire`, `pied`, `hanches`, `epaules`. Pas de
    geste des bras quand une arme est en main. En jeu : `__ile.game.character.repos.lancer('etire', 1)`.
  Vérifier : `tests/repos.test.js` ; planches par `scripts/rendu/repos.js` (dans `/catalogue.html`), images
  `captures/repos/`. Séries de rendu (`nextFidget` > 1e8) : appui figé, pour des images comparables. Le test de la jupe
  retire la pose de repos (il compare à la jupe dessinée, corps droit). Limite : la main n'a pas de forme ouverte, la
  visière de `horizon` se fait donc poing fermé ; bras trop courts pour s'étirer au-dessus de la tête.
- **Herbe, brume et raccords** (21/12, non commité ; « Oui, herbe et brume », « Oui, corrige », puis boucle de critique sur
  captures ; références du remake d'Ocarina of Time dans `captures/references-realisme/`) :
  - brins courts et fins (0,026 m, six par pied) en touffes (`herbeTouffe`), plaques rases et sèches (`herbeRase`) ; même
    calcul pour les brins, les touffes lointaines et le sol ; vert moins saturé et moins jaune (`herbeReel`) ;
  - lointains bleuis par le ciel (`applyFog`), bancs de brume au sol (`U.uNappe`, posé par le Pipeline), plafonnés ;
  - raccord herbe / roche : le liseré gris autour des parois est devenu de la pierre (`passage`, `shaders/roche.js`) ; la
    roche perce la neige des pics blancs ; l'éclat des bords s'éteint au loin (`gEclat`, `chunks.js`, `materials.js`) ;
  - fleurs en massifs au lieu d'un semis égal (`massif` dans `especes.js`, `fleursMassif` en GLSL, mêmes valeurs) ;
  - rochers ROC-001 et ROC-002 : granit gris tacheté au lieu de crème (part de lumière `matEclat` ramenée à 0,05).
  Reste à voir : sol « camouflage » entre les touffes de près, pics lointains un peu mous, pétales délavés au soleil,
  taches rouges sur les collines, plaques claires à bords nets, arbres tous semblables. Coût GPU non établi (mesures
  trop bruitées). Images : `captures/herbe-brume/`. Le réglage « brume » du lot lumière coupe tout l'air bleu et les bancs.
- **Rochers sculptés sous Blender** (21/12, non commité ; audit du réalisme, « Oui, les rochers ») : ROC-001 et ROC-002
  refaits en granit sculpté par le calcul (`scripts/modeles/rochers/blender/`, `rochers.sh rendus [vue=pre|gros|jeu]` ou
  `rochers.sh jeu`, qui écrit `src/models/rochers/blocs/sculptes.js`) : plans de fracture, encoches, fissure, strates,
  arêtes usées, pied enfoui, éclat et cailloux ; 764 triangles chacun, occlusion cuite dans la couleur des sommets ; la
  matière reste celle du shader ROCHE. Bloc bas et couché d'après les références (`captures/references-realisme/`).
  Toutes les règles de `mesure.mjs` passent (l'écart de pied de ROC-001 est corrigé). Test : `tests/rochers-sculptes.test.js`.
  Rendus : `captures/blender/rochers/`. Vu en jeu (rocher éclaté) avant l'aplatissement
  et l'éclaircissement, à revoir ; raccords herbe / roche du terrain pas encore faits ; `npm run modeles:empreinte`
  plante sur l'épée (`import.meta.env` hors Vite), et `tests/empreintes.test.js` s'arrête sur le compte du registre
  (284 au lieu de 282) : empreintes non réécrites.
- **Fleurs des prés et herbe lointaine** (21/12, non commité) : voir « Fleurs des prés » et « Herbe réaliste et lumière des
  prés ». Vues en vraie partie, de près et sur la vallée. Reste à voir l'herbe lointaine sur une colline.
- **Bouclier en écorce de tronc** (21/12, non commité) : voir « Roulette d'armes, hache et armes au dos ». Vu en vraie partie,
  au dos et en main. La première version (planches de chêne) et les autres armes sont commitées (`3f12dbe`).
- **Cheveux ramenés au brun** (21/12, non commité) : leurs reflets tiraient à l'orange et au blanc en jeu ; éclat réduit
  (`cheveux.js`, `materials.js`, `filaments.js`).
- **Herbe réaliste, ombres de nuages, image plus nette** (21/12, non commité) : voir « Herbe réaliste et lumière des
  prés ». Premier lot d'un audit du réalisme demandé sur capture ; restent le lointain, les raccords herbe / roche et la
  variété des arbres.
- **Volcan éveillé, refait et reculé** (20/12, non commité) : l'île `volcan-endormi` (`src/world/archipel.js`) porte un cône
  concave d'environ 650 m (900 m de relief, profil 1,9, 17 ravines) qui descend jusqu'à la mer, cratère de 112 m à lac de
  lave, lèvre ébréchée vers la plaine et deux coulées de lave vive sur ce flanc, amas au pied ; île arrondie, reculée au
  nord-est (cratère en 2 300, −2 488 : 2,9 km du départ) ; emprise du monde agrandie à 6,2 × 4,6 km (bounds maxX 3 200,
  minZ −3 400 ; le brouillard de carte est rangé par régions fixes, les sauvegardes ne bougent pas). Repris du chantier
  `.claude/worktrees/volcan` : brèche, lac et coulées de lave, amas (`gen/forme.js`), île sèche (`gen/terrain.js`), lave
  vive et cendres (`gen/zones.js`), lueur du cratère `src/world/volcan/Chaleur.js` (calque superposé, branchée dans
  `Game.js`, halo resserré). Nouveau : basalte sombre gardé par la roche des parois et lave jamais couverte de pierre
  (`shaders/roche.js`), même couleurs dans la silhouette lointaine (`gen/surface.js` buildLOD2). Tests : `world.test.js`
  (emprise, bords), `raccords-grande-ile.test.js` (section `volcan-endormi~0-3`) mis à jour ; `ile-verte` échoue comme
  avant (arbre de neige de rang 2 dans une zone de la Grande Île).
- **Château du Sommet de Blender, version provisoire, posé dans le monde** (20/12) : remplace le dessin v1 de MON-015.
  `public/modeles/chateau.glb` (export `scripts/modeles/chateau/blender/jeu_provisoire.py` : bâti 150 000 triangles,
  neige simplifiée, couleur par sommet « teinte » = famille de pierre ou d'ardoise par pièce, coulures, pied
  encrassé, occlusion cuite), chargé par `world/env/chateau.js` (matières peintes : pierre blanc chaud, ardoise bleu
  nuit, or vif, vitraux qui s'allument la nuit). Physique `chateau-sommet/physique-blender.js` (variante v: 1 :
  tours, courtines, frontispice, logis ; planchers de l'escalier d'approche, de la cour à 10 m, du grand escalier et
  du perron à 22,6 m). Plate-forme portée à 76 m (`archipel.js`). `IslandManager.heightAt` compte aussi les
  planchers d'une section voisine (la moitié avant du château déborde de sa section). Élan « féerique » demandé
  ensuite (« je veux vraiment que ça aille haut ») : tours d'angle rehaussées de 18 à 24 m, second rang de 30 à 32 m,
  tourelles du logis de 24 m, grande tour de 24 m, cônes 2,3 fois plus hauts (poivrières 2,2), flèche de 44 m :
  `REHAUSSE`, `ELAN_TOUR`, `ELAN_CONE` dans `pieces.py`. Murs blancs (`#fcfaf6`). Sommet escarpé : butte de 50 m,
  raccord de 30 m (falaise sous les murs) et arête praticable à 22° devant le portail (option `rampe` des poses,
  `gen/pois.js` ; test `plateau-vente-poses` étendu au couloir de l'arête). Brume réduite sur le château seul
  (option `brume` de `toonMaterial`, 0,55). Non commité. `npm test` : échecs antérieurs à ce travail (`empreintes`, `models`,
  `interieurs` BAT-025, `echarpe-sac`, `ile-verte` pin givré, `herbe` sous charge), aucun nouveau. L'étape 7 du
  plan (textures cuites, version lointaine) remplacera ce glb.

- **Roulette d'armes, hache et armes au dos** (18/12) : voir ce domaine. Commité le 21/12 avec l'épée et le bouclier. Vérifié en jeu (ouvrir, viser,
  prendre, annuler, hache en main et en garde, épée au dos). Tests ciblés verts (armes 9, manette, combat) ; suite
  complète non relancée. Lot « nuit céleste » (aurores, galaxies, reflets de lune) écrit mais interrompu, non vérifié
  en entier : `world/env/nuitCeleste.js`.

- **Mini-carte** (16/12) : voir « Manette, audio, interface ». Non commité. Vérifié en jeu à pied sur le Plateau venté, sans erreur ;
  port, rivière et échelle du vol contrôlés sur des cartes d'essai, pas en naviguant ni en volant. Coût : 0,3 ms par dessin en
  médiane, 16 ms au pire (un carreau). `npm test` complet et graphe : pas relancés.
- **Visage mobile du joueur** (14/12 ; demandes : de vrais yeux, puis un visage articulé, des expressions et de petits détails vivants) :
  voir « Visage mobile du joueur ». Non commité. Vérifié en jeu : expressions, soupir, cri au coup d'épée, gestes au repos. `npm test` :
  les échecs déjà connus (`empreintes`, `interieurs` BAT-025, `models`), plus `herbe` et `pnj` quand la machine est chargée (ils passent seuls).
- **Nouvelle épée du joueur, sons de lame et voix d'effort** (13/12 ; demandes : remplacer l'épée du personnage principal par celle
  sculptée d'après l'image, la grossir, plus de reflets de métal, racines plus claires, bruits de lame réalistes dans le vide, cris
  d'effort du garçon) : voir « Épée du joueur ». Modèle commité le 21/12 ; sons, voix et effets des coups non commités. Vérifié en jeu : au dos, avec le sac, en main, coups et sons.
- **Chênes, golem qui marche et qui frappe** (14 et 15/12 ; demandes : le chêne en jeu à la place de tous les arbres, plus de buissons, golem
  qui marche en faisant trembler le sol, revers qui envoie voler, dégâts visibles, relevé difficile, clairière isolée) : voir « Vieux chênes »
  et « Golem de pierre ». Non commité. Essayés puis abandonnés à sa demande : séquoias, chênes géants. Tests ciblés verts (`chenes`,
  `golem`, `locomotion`, `vie`, `combat`) ; `npm test` complet pas relancé. Pas encore vus en jeu : le relevé pénible, la ceinture de
  chênes à taille normale ni la fluidité avec elle. Connu : avertissement WebGL des cascades célestes (`IlesCelestes.js`), antérieur.
- **Golem de pierre près de la ville** (13/12 ; demande : intégrer la première version, assez grosse, près du village ; puis agrandi de 12 à 18 m,
  articulé, animé au repos, et qui regarde le joueur) :
  voir « Golem de pierre ». Non commité. Vérifié en jeu de jour, de nuit et de loin ; le joueur bute contre les pieds ;
  temps d'image identique avec et sans lui (33 ms). `npm test` : les 3 échecs déjà connus (`empreintes`,
  `interieurs` BAT-025, `models`), identiques sur une copie du dernier commit.
- **Cœurs de vie à épines** (09/12 ; demande : un cœur élégant entouré d'épines fines et courbes, esprit emblème
  d'aventure, sans être trop gothique ni recopier un emblème connu) : voir « Interface épurée » (`src/ui/coeurs.js`,
  section cœurs de `src/ui/style.css`). Non commité. Vérifié en jeu sur ordinateur et en mobile (375 px) : vie
  pleine, demi-cœur, vie basse qui bat, éclat et secousse à la perte, lueur au gain ; captures non versionnées
  `captures/coeurs-epines-*.{jpg,png}`. `npm test` : les 3 échecs déjà connus, aucun nouveau (l'herbe chronométrée
  et deux tests de `world` dépassent leur délai quand la machine est chargée, verts seuls).
- **Épée et esquives refaites** (08/12 ; demande : « refais les attaques à l'épée et les esquives du joueur ») : voir
  « Coup d'épée ». Non commité. Essayé en jeu dans un Chrome sans fenêtre : à l'arrêt, en course, en pente, contre les
  murs de la ville (360 essais, aucun mur traversé, même arrivée à 30, 60 et 120 images par seconde), vraies touches et
  manette simulée. Reste : le ressenti avec une vraie manette (vibrations comprises) et les sons à l'oreille.
  `npm test` : les 3 échecs déjà connus, aucun nouveau.
- **Manoir BAT-024 refait dans Blender** (06/12 ; demande : « correction poussé -> realiste sur blender avec materiaux
  texture procedurale de roche ») : voir « Manoir aux tourelles BAT-024 ». Non commité. Reste : fleurs et pots encore
  simples ; sur le manoir de (−19 ; −202), l'habillage en moellons posé en mode Création se superpose mal aux pierres
  sculptées (à retirer ou à refaire). Empreinte de BAT-024 ajoutée seule. `npm test` : 3 échecs déjà connus (empreintes de
  BAT-025, STR-028, 030, 033 et 034 ; trou MON-012/013 ; salle de BAT-025), plus l'herbe chronométrée quand la machine est
  chargée (verte seule).
- **Personnage sculpté d'après la planche, cheveux en filaments** (06/12) : voir « Personnage ». Reste : revue à l'œil
  des autres tenues et des animations (assis, grimpe, nage) avec ce corps.
- **Ombres de contact, lissage, lumière indirecte** (06/12 ; demande : « Oui, le rendu d'abord ») : voir
  « Rendu réaliste : ombres de contact ». Suite demandée : lierre et cordes posables et modifiables en mode Création,
  densité massive de PNJ. `npm test` : 3 échecs déjà connus (empreintes 282/281, trou MON-012/013, salle de BAT-025).

- **Ville fluide, foule réglable, habillage des bourgs** (06/12 ; demande : « créer u moteur pour
  mettre des lierres sur les batiments, fleur ect.. mais aussi des cordes accroché entre deux batiment de drapeau
  style medievale, des courants d'eau de ruelle style égout et rend la densité de png reglable et vraiment grosse,
  et le plus important regle le probleme de fps et lag dans la ville quand je me deplace ») : voir « Ville :
  fluidité, foule réglable, habillage des bourgs ». Nouveaux fichiers : `src/world/decor/Habillage.js`,
  `tests/habillage.test.js`. L'herbe pâle du monde ouvert est remise à plus tard (demande de l'utilisateur).
  Fluidité à remesurer en jouant, foule et habillage compris. `npm test` : 565 verts, 3 échecs : deux déjà présents
  au commit 4828b34 (empreintes 282/281, trou MON-012/013) et une **régression à corriger**, la salle de BAT-025
  (`tests/interieurs.test.js` : un seul coin du fond atteint au lieu de deux), verte à ce commit. Graphe mis à jour.

- **Directeur général et grille de détail** (05/12 ; demande : « le directeur général (agent AI) qui
  dirige l'équipe ingurgite les données les plus puissantes de développeur ultra connu… j'ai trouvé des idées pour
  le détail des bâtiments et de l'environnement », 7 images). Le coordinateur de session prend le nom de
  **directeur général** (pas de fichier d'agent : c'est lui qui lance les autres). Nouveaux fichiers :
  `docs/direction/SOCLE.md` (méthodes publiques de Miyamoto, Iwata, équipe *Breath of the Wild*, Sid Meier,
  Sakurai, Valve, Romero, Carmack, Lynch, Smith et Worch, etc., paraphrasées et traduites en critères avec une
  question de contrôle ; ordre de priorité ; fiche de brief type), `docs/direction/DETAILS-ENVIRONNEMENT.md`
  (sept couches de détail d'un bâtiment, rue et place, nature, intérieur, combat ; grille de revue 0-1-2 sur 14,
  **proposition à valider**), `docs/direction/references/` (les 7 images, hors dépôt par `.gitignore`).
  Retouches : `CLAUDE.md` (lecture 4), `.claude/agents/equipe-production.md` (section « Le directeur général »),
  `evis.md`, `evis-critique.md`, `archipel-calibrateur.md`, `archipel-critique.md` (renvoi à la grille).
  Aucun code touché, tests non relancés. Limite : la grille vise un détail en géométrie et couleurs de sommets
  (`docs/DA.md`) ; le niveau des références (textures, très haute densité) dépend du changement de DA encore à
  décider (voir « Forge supprimée »).

- **Forge supprimée** (05/12 ; demande : « bon supprime notre forge ça sert a rien », suppression définitive
  choisie) : l'outil dessins → 3D en local (`outils/forge/`, `travail/`, `docs/FORGE.md`, `docs/forge/`, jamais
  commités) est effacé, scripts `forge` de `package.json` et configuration « forge » de `.claude/launch.json`
  retirés. Raison : l'utilisateur veut des assets très détaillés (niveau Meshy), hors de portée d'un outil local
  sur un Mac M2 8 Go. Source des futurs modèles détaillés (Meshy, GPU loué, à la main) et changement de DA
  (budgets, textures, perf de l'APK) à décider. Reste dans `.gitignore` : `.env.local`.

- **Cheval d'essai** (02/12 ; demande : « essayer d'intégrer ce cheval en test… le riguer
  parfaitement et l'intégrer en jeu ») : voir « Cheval d'essai ». Nouveaux fichiers : `scripts/modeles/cheval/`,
  `public/modeles/cheval.glb`, `src/entities/cheval/`, `tests/cheval.test.js` ; `Game.js` modifié. `npm test` :
  560 verts, 2 échecs connus et étrangers (empreintes 282/281, trou MON-012/013). Graphe non mis à jour.
  `src/world/poses.json` modifié par une session du mode Création en parallèle, pas par ce travail.

- **Toute la copie de travail commitée, APK 0.4.0-prototype** (30/11 ; demande : « je veux la dernière version
  où j'avais construit la ville… où je peux edit mode ») : tout le travail jusque-là « non commité » des entrées
  ci-dessous (mode Création et données du monde `src/world/*.json` : 345 poses, 5 calques de chemins, 5 îles du
  ciel et 4 cascades, 2 bourgs ; PNJ ; manoirs ; maisons visitables et vitres ; rendu réaliste, étape 1 ;
  falaises ; écorce ; personnage et tissus ; refontes visuelles) est versionné d'un bloc et poussé sur
  `v3-archipel` ; étiquette `v0.4.0-prototype` (notes `android/NOTES-VERSION.md`). Les données du monde sont
  importées par le code : la ville construite est dans la version compilée et l'APK. Le mode Création reste
  réservé au serveur de dev (`import.meta.env.DEV` : c'est lui qui écrit les fichiers) ; pas dans l'APK.
  `npm test` : 552 verts, échecs connus seulement (empreintes : 282 modèles pour 281 dans la référence ;
  trou MON-012/013). Sauvegardes datées du graphe (`src/graphify-out/2026-11-*`) laissées hors dépôt.

- **Interface épurée, jauge de cœurs** (30/11, commité seul, sans les retouches des autres sessions dans les mêmes fichiers ; demande : « enlève tout de l'interface lors du jeu,
  mets des cœurs style Kingdom Hearts »). Voir « Manette, audio, interface ». Nouveaux fichiers :
  `src/ui/coeurs.js`, `src/gameplay/Vie.js`, `tests/vie.test.js`. Retouches (ajouts seuls, fichiers déjà modifiés
  par d'autres sessions) : `src/ui/UI.js` (`coeurs`, `setHud`), `src/ui/style.css` (section finale),
  `src/app/Game.js` (`vie`, `reposer`, `setHud` dans `applySettings`, mini-carte non redessinée),
  `src/core/state.js` (`settings.hud`, `vie`), `src/ui/settingsPanel.js` (Interface en jeu). Vérifié en jeu (5174,
  sauvegarde verrouillée) : écran nu sauf les cœurs ; chute simulée de 23 m (−4 cœurs, éclats) ; vie à zéro
  (retour au sol sûr, toast) ; I, M, J, P ouvrent leurs panneaux ; mode Complète ; cœurs masqués en Création.
  Captures (non versionnées) : `captures/coeurs-hud-epure.jpg`, `coeurs-jauge.png`, `coeurs-perte.png`,
  `coeurs-hud-complet.jpg`, `coeurs-inventaire.jpg`. Limites : les chutes sont la seule source de dégâts (pas
  d'ennemis) ; seuil de 5 m non éprouvé en jeu sur de vraies falaises ; l'aide des touches n'est plus visible en
  mode épuré (Réglages › Déplacements › Commandes la rappelle).

- **Maisons visitables, vitres à pièce simulée, optimisation hors champ** (30/11, non commité ; demandes : « fais en
  sorte qu'on puisse entrer dans les bâtiments… on peut ouvrir les portes et entrer », puis « travaille
  l'optimisation, surtout masquer ce qui est hors champ… et surtout les vitres des bâtiments transparentes, qu'on ait
  l'illusion de voir à l'intérieur »). Voir « Modèles 3D », « Physique », « Édition du monde » et « Rendu des
  vitres ». Nouveaux fichiers : `src/models/kit/interieur.js`, `src/models/kit/salle.js`, `tests/interieurs.test.js`.
  Retouches : `src/models/batiments/{maison-colombages,maison-balcon,manoir-beffroi}/` (`index.js`, `physique.js`,
  `FICHE.md`), `src/models/batiments/maison-village/index.js` (vitres marquées), `src/models/kit/assemble.js`
  (salle et vantaux), `src/models/kit/materials.js` (`vitres` sur `struct` et `structGlow`),
  `src/render/shaders/materials.js` (`VITRES`), `src/world/navigation.js` (planchers), `src/gameplay/poses.js`
  (portes, salles, version allégée au loin), `src/app/CameraRig.js`, `src/app/Game.js` (une ligne),
  `src/world/islands/IslandManager.js` (maisons visitables générées : salle et porte fermée fondues ; hauteur des
  planchers des lieux sans hauteur ; relief et végétation lointaine découpés), `src/world/islands/cellules.js`
  (`decouperMaillage`), `scripts/modeles/mesure.mjs` (salle et marches hors emprise), empreintes des quatre seules
  maisons (BAT-001, BAT-022, BAT-023, BAT-025), notes du catalogue. `npm test` : échecs connus seulement (empreintes
  BAT-024, trou MON-012/013). Vérifié en jeu (5174, sauvegarde verrouillée) : porte ouverte, entrée au niveau du
  plancher, caméra d'intérieur, vitres de jour et de nuit. Captures (non versionnées) :
  `captures/interieur-bat-022-dehors.png`, `-dedans.png`, `-vers-porte.png` (idem BAT-023, BAT-025),
  `captures/vitres2-bat-022-jour.png`, `captures/vitres3-bat-025-nuit.png`, `captures/vitres4-bat-025-nuit.png`.
  Optimisation mesurée au village (quatre directions, deux cartes d'ombre) : 150 000 à 310 000 triangles de moins
  par image (−4 à −7 %), 30 à 75 appels de moins ; le jeu écartait déjà ≈ 85 % de la scène hors champ (objets et
  cellules de végétation). Limites : l'ouest du rez du manoir, les étages et les autres bâtiments ne se visitent
  pas ; la pièce derrière une vitre est simulée (de dehors, on ne voit pas la vraie salle des maisons visitables) ;
  les pièces simulées sont alignées sur une grille (3,2 × 2,6 m) : un mur de refend peut couper une grande
  fenêtre ; pas de revue Evis-critique ni de chantier de rendu au banc.

- **Matériaux en relief, kit de murs, faces des bâtiments, remparts** (30/11 ; kit de murs et remparts commités, `4f69fd8` et `4eca40d`, faces des bâtiments `gameplay/faces.js` commité à part ; demandes : « bibliothèque
  de matériaux 3D en relief pour le sol et les murs », « changer chaque mur des bâtiments… leur couleur, que
  tout soit entièrement personnalisable », « chaque face des bâtiments sélectionnable et modifiable »,
  « corrige juste les bordures de fenêtre », « un moteur pour construire des murs de château, rempart pour les
  villes »). Voir « Modèles 3D » et « Édition du monde ». Commités : `src/models/ouvrages/murs/`
  (`appareils.js`, `polygones.js`, `index.js`, `physique.js`, `FICHE.md`), `src/models/ouvrages/remparts/`
  (`index.js`, `physique.js`, `FICHE.md`), `src/gameplay/faces.js`, `tests/faces.test.js`, et leurs lignes de
  `lieux.js`, `index.gen.js`, `releves.gen.js`, `tests/models.test.js` (87 types), empreintes et notes. Non
  commité, avec le mode Création encore hors dépôt (fichiers d'une autre session) : `src/world/chemins/autotile.js` (sept styles, niveau `relief` ; `hash`, `decouper`, `decaler` repris de `polygones.js`), `src/world/chemins/Chemins.js`
  (trois niveaux), `src/gameplay/poses.js` (aimant, quarts de tour, cache par réglage, version allégée au loin,
  `reglerPose`, faces), `src/gameplay/creation/Creation.js` (ligne de mur et de rempart, grille, mode Faces,
  `convertirEnPose`, op `poseParams`), `src/gameplay/creation/CreationUI.js` (réglages, couleurs, faces),
  `src/models/lieux.js` (onze types), `tests/chemins.test.js` (styles en relief, raccord), `tests/models.test.js`
  (90 types de lieux), index régénéré, `releves.gen.js` (onze tailles ; lignes cactus et souche remises),
  empreintes des onze seules pièces ajoutées, notes « brouillon » au catalogue. Mesures toutes OK. `npm test` :
  échecs connus seulement (empreintes BAT-024 ; trou MON-012/013 ; herbe chronométrée et `world.test.js` sous
  charge, qui passent seuls). Captures (non versionnées) : `captures/str-030-materiaux.png` (et str-031, 033,
  034, 035, 037), `captures/murs-angles-couleurs.png`, `captures/murs-jeu-facade.png`, `captures/murs-jeu-couleurs.png`,
  `captures/sols-relief-place.png`, `captures/sols-relief-pres.png`, `captures/sols-relief-mosaique.png`,
  `captures/faces-bat025.png`, `captures/faces-bat025-fenetres.png`, `captures/remparts-planche.png`. Testé en
  jeu (5174, sauvegarde verrouillée) : ligne de mur en L, façade de colombages, couleurs et Ctrl+Z, version
  allégée (16 pièces : 24 836 → 966 triangles) ; données du monde remises (les poses de l'utilisateur
  gardées). Pas vu en jeu : remparts et mode Faces (essayés par l'utilisateur ; la ligne de rempart vérifiée
  par un essai hors jeu). Pas de revue Evis-critique.
- **Lampadaire STR-028, fontaine STR-029, étal du primeur BAT-026** (29/11, commités un par un, sans le travail
  en cours des fichiers partagés ; demande : « créer
  un asset 3d de lampadaire avec l'effet de lumière et un asset fontaine très travaillé et stand market »).
  Voir le domaine « Modèles 3D ». Nouveaux dossiers (`index.js`, `physique.js`, `FICHE.md`) :
  `src/models/ouvrages/lampadaire/`, `src/models/ouvrages/fontaine-place/`, `src/models/batiments/etal-primeur/`.
  Retouches : `src/models/lieux.js` (trois imports, entrées `lampadaire`, `fontaine_place`, `etal_primeur`),
  `tests/models.test.js` (un type de lieu de plus par modèle : 76 dans le dépôt, 79 dans la copie de travail), index régénéré (`index.gen.js` : les trois dossiers),
  `releves.gen.js` (trois tailles ; lignes d'usage cactus et souche remises comme avant), empreintes
  des trois seuls modèles ajoutées à `tests/fixtures/empreintes.json`, notes « brouillon » dans
  `catalogue/notes.json`. Mesures toutes OK (`mesure.mjs`). `npm test` : 496 verts, 2 échecs connus et
  étrangers (empreintes : BAT-024 en cours absent de la référence ; trou MON-012/013 du registre). Captures
  (non versionnées) : `captures/str-028-jour-6vues.png`, `captures/str-028-nuit-6vues.png`,
  `captures/str-029-jour-6vues.png`, `captures/bat-026-jour-6vues.png`, `captures/bat-026-nuit-6vues.png`.
  Pas de revue Evis-critique, pas de vue en jeu (non posés). Le halo du lampadaire n'existe que construit par
  sa fiche (catalogue, poses) : posé par la génération des îles, seul le verre s'allume.
  Puis (demande : « juste la fontaine fait une vraie animation avec l'eau ») : eau de la fontaine animée
  (écume qui coule le long des filets, rides, jet qui pulse, gouttes), budget STR-029 porté à 4 000 avec
  l'accord de l'utilisateur (3 790 triangles), becs de laiton tournés vers le dehors ; empreinte de STR-029
  réécrite seule. `npm test` : échecs connus seulement (BAT-024, MON-012/013 ; herbe chronométrée et un
  dépassement de temps de `world.test.js` sous charge, qui passe seul). Capture :
  `captures/str-029-eau-animee.png` (trois instants). Sur une île générée, l'eau ne coule pas.

- **PNJ dans le monde : déambulation et regard** (29/11, non commité ; demandes : « je veux maintenant que les
  png puissent marcher au alentour et quand ils te voient il te regarde », puis « met les pnj ici » au village
  du Plateau venté). Voir le domaine « PNJ », habitants. Nouveaux fichiers : `src/world/pnj/Habitants.js`,
  `tests/habitants.test.js`. Retouches : `src/entities/pnj/Pnj.js` (`regarder`, `REGARD`), `src/app/Game.js`
  (import, `this.habitants`, appel dans `frame` ; trois lignes). Vérifié en jeu (`ile`, 5174, sauvegarde
  verrouillée) : île de départ (6 villageois, la tête suit le joueur à 0,03 rad près), village du Plateau
  (15 PNJ apparus seuls, marchent, Noa et Hector regardent le joueur). Captures (non versionnées) :
  `captures/pnj-habitants-ile.jpg`, `captures/pnj-habitants-regard.jpg`, `captures/pnj-village-plateau.jpg`.
  `npm test` : 495 verts, 3 échecs étrangers (empreintes BAT-024, trou MON-012/013, herbe chronométrée).

- **Chantier PNJ, E0 à E3 et génomes des 20 PNJ nommés** (29/11, non commité ; demande : « moteur de fabrication
  et de personnalisation de PNJ », étapes E0 à E3, préparer E4). Voir le domaine « PNJ ». Choix validés par
  l'utilisateur le 29/11/2026 (« Oui, validés ») : préfixe `PNJ-` (catégorie `pnj`, dossier `src/models/pnj/`, sans toucher la
  numérotation `PER-` du héros) ; budgets ≈ 3 000 / 900 / 150. Héros intact (PER-026 et ses pièces non modifiés,
  empreintes du personnage inchangées). Nouveaux fichiers : `src/entities/pnj/` (`catalogue.js`, `genome.js`,
  `ossature.js`, `visage.js`, `Pnj.js`), `src/models/pnj/` (`kit.js`, `fiche.js`, `assemble.js` et 9 dossiers
  avec `index.js` et `FICHE.md`), `src/world/pnj/nommes.js`, `tests/pnj.test.js`, banc `pnj.html` et
  `catalogue/pnj.js`. Retouches (une ou deux lignes, la partie PNJ seulement) : `src/models/kit/fiches.js`
  (préfixe PNJ), `src/models/kit/budgets.js` (`pnj: 3000`), `src/models/registry.js` (catégorie),
  `scripts/modeles/index.mjs` (catégorie), `scripts/modeles/mesure.mjs` (facettes : PNJ vus de près),
  `catalogue/source.js` (ligne du constructeur des fiches PNJ), `tests/models.test.js` (catégorie pnj), index et
  relevés régénérés (`index.gen.js` : 9 imports PNJ ; `releves.gen.js` : tailles PNJ-001 à 050, lignes d'usage
  cactus et souche remises comme avant), empreintes des seuls PNJ ajoutées à `tests/fixtures/empreintes.json`.
  `npm test` : 492 verts, 2 échecs connus et étrangers (empreintes : BAT-024 en cours ; trou MON-012/013 du
  registre). `vite build` passe. Captures (non versionnées) : `captures/pnj-ages-face.jpg`,
  `captures/pnj-ages-profil.jpg`, `captures/pnj-ages-dos.jpg`, `captures/pnj-dos-bretelles.jpg`,
  `captures/pnj-visage-adulte.jpg`, `captures/pnj-planche-20.jpg`, `captures/pnj-nommes.jpg`,
  `captures/pnj-mesures.jpg`. Pas de revue Evis-critique, pas de vue en jeu (pas encore de foule).

- **Mode Création : édition du monde** (29/11, non commité ; demandes : « construit un moteur 3d très vite fait
  pour pouvoir poser dans l'open world les asset 3d du catalogue », puis deux modes de jeu, sélection et
  suppression de tout, chemins au sol en quadrillage). Voir le domaine « Édition du monde ». Nouveaux
  fichiers : `src/gameplay/poses.js`, `src/gameplay/creation/Creation.js`, `src/gameplay/creation/CreationUI.js`,
  `src/world/chemins/autotile.js`, `src/world/chemins/Chemins.js`, `src/world/poses.json`,
  `src/world/chemins.json`, `tests/poses.test.js`, `tests/chemins.test.js`. Retouches (partie de cette tâche
  seulement, ces fichiers portent aussi le travail d'autres sessions) : `src/app/Game.js` (imports,
  `this.poses` / `this.chemins` / `this.creation`, `hiddenItems` et `lieuxRetires`, vol dans `frame`,
  ramassage et récolte coupés en Création, touche K et touches du mode dans `handleKey`, clic, glisser),
  `src/core/Gamepad.js` (branche Création), `src/ui/settingsPanel.js` (Mode de jeu, onglet Déplacements),
  `src/world/islands/IslandManager.js` (`cleLieu`, lieux enregistrés dans `collectParts`, `setLieuVisible`,
  `lieuParCle`, `lieuxProches`, `masquerPetits`, `remasquerSol`, `collectDecks`), `src/render/herbe/HerbeSystem.js`
  (`masque`, `zone`, `appliquerMasque`, `remasquer`), `vite.config.js` (`mondePlugin` : `/__poses` et
  `/__chemins`). L'ancienne touche B de l'éditeur de pose n'existe plus (tout passe par le mode Création).
  Vérifié en jeu (`ile`, 5174), captures non versionnées `captures/creation-*.png` et `captures/chemins-*.png` :
  (1) Création, vol de 24 m vers le haut et l'avant à 12 m/s, retour : joueur reposé exactement à sa place, au
  sol, sauvegarde IndexedDB inchangée ; (2) moulin BAT-013 généré (13 obstacles) et manoir BAT-025 posé
  sélectionnés (fiche : identifiant, nom, position, rotation) puis supprimés ; après rechargement toujours
  absents, le joueur traverse leur place en ligne droite ; Ctrl+Z (Z d'AZERTY) après rechargement les remet,
  obstacles compris, fichier réécrit ; (3) L en pavés (2 cases, outil Ligne) et T en opus incertum (pinceau) :
  coins extérieurs arrondis, bordures, raccord en T, collés au relief, sans herbe au travers ; toujours là
  après rechargement, en Aventure. `npm test` : 477 verts, 2 échecs connus et étrangers (trou MON-012/013 du
  registre ; empreintes 217 → 218, BAT-024 en cours). `vite build` passe. À trier avant de commiter :
  `src/world/chemins.json` contient le L et le T de test et des cases peintes par l'utilisateur dans l'onglet
  d'aperçu ; `src/world/poses.json` contient les poses faites à la main autour du jardin du Plateau.

- **Manoir au beffroi BAT-025** (29/11, non commité ; demande : « peu tu me construire le bat 024 similaire
  au batiment 23 », planche quatre vues ; numéroté BAT-025 avec l'accord de l'utilisateur, car BAT-024 est
  le manoir aux tourelles d'une autre session, en cours et non commité). Nouveaux fichiers : dossier
  `src/models/batiments/manoir-beffroi/` (`index.js`, `physique.js`, `FICHE.md`, `reference.png`).
  Retouches : `src/models/lieux.js` (import et entrée `manoir_beffroi`), `tests/models.test.js` (76 types
  de lieux, avec `manoir_tourelles` en cours), index régénéré (`index.gen.js`), `releves.gen.js` (taille
  de BAT-025 ; lignes d'usage cactus et souche remises comme dans le dépôt), empreinte de BAT-025 seule
  ajoutée à `tests/fixtures/empreintes.json`, note BAT-025 dans `catalogue/notes.json`. Mesures toutes OK.
  `npm test` : 432 verts, 4 échecs étrangers à BAT-025 : trou MON-012/013 du registre (connu), empreintes
  (BAT-024 en cours absent de la référence, usages ROC-007 du travail en cours sur le monde), herbe (mesure
  de temps, 1,31 ms pour 1 ms, machine chargée). Captures (non versionnées) : `captures/manoir-beffroi-*.png`,
  `captures/beffroi-gp1.png`, `captures/beffroi-gp2.png`. Pas de revue Evis-critique, pas de vue en jeu
  (non posé).

- **Maison au balcon BAT-023** (29/11, commitée seule, sans le travail en cours des fichiers partagés ; demande : « peut tu me créer cette maison médievale
  dans le catalogue en prenant en compte tout les détails comme sur la photo y compris les reliefs 3d »,
  planche quatre vues). Nouveaux fichiers : dossier `src/models/batiments/maison-balcon/` (`index.js`,
  `physique.js`, `FICHE.md`, `reference.png`). Retouches : `src/models/lieux.js` (import et entrée
  `maison_balcon`), `tests/models.test.js` (73 types de lieux, 74 avec le banc de falaise en cours), index et relevés régénérés (`index.gen.js`,
  `physique.gen.js`, `releves.gen.js` : taille de BAT-023 ; les lignes d'usage cactus et souche, que le
  relevé réécrit d'après le travail en cours sur le monde, remises comme dans le dépôt), empreinte de
  BAT-023 seule ajoutée à `tests/fixtures/empreintes.json` (empreinte identique pour les 216 modèles),
  note BAT-023 dans `catalogue/notes.json`. Mesures toutes OK. `npm test` : 435 verts, 1 échec connu
  (trou MON-012/013 du registre). Captures (non versionnées) : `captures/bat-023-v1-*.png`,
  `captures/bat-023-v2-gros.png`, `captures/bat-023-v3-lucarne.png`. Pas de revue Evis-critique, pas de vue
  en jeu (non posée).

- **Maison à colombages BAT-022** (29/11, commitée seule, sans le travail en cours des fichiers partagés ; demande : « peut tu créer cette maison dans le
  catalogue, détaille bien tout », planche quatre vues). Nouveaux fichiers : dossier
  `src/models/batiments/maison-colombages/` (`index.js`, `physique.js`, `FICHE.md`, `reference.png`).
  Retouches : `src/models/lieux.js` (import et entrée `maison_colombages`), `tests/models.test.js` (un type
  de lieu de plus), index et relevés régénérés (`index.gen.js`, `physique.gen.js`, `releves.gen.js` :
  taille de BAT-022 seulement ; les deux lignes d'usage cactus et souche, que le relevé réécrivait d'après
  le travail en cours sur le monde, remises comme dans le dépôt), empreinte de BAT-022 seule ajoutée à
  `tests/fixtures/empreintes.json` (empreinte identique pour les 215 modèles), note BAT-022 dans
  `catalogue/notes.json`. Mesures toutes OK (triangles, gabarit, couleurs, physique). `npm test` : 435
  verts, 1 échec connu (trou MON-012/013 du registre). Captures (non versionnées) : `captures/maison-colombages-v3-*.png`,
  `captures/maison-colombages-v4-allegee-6vues.png`. Pas de revue Evis-critique, pas de vue en jeu (non
  posée). Graphe du code actualisé mais hors du commit (fichiers déjà modifiés par d'autres travaux).

- **Falaises, étapes 0 et 1 : outillage et prototype sur la paroi sud du Sommet givré** (28/11, non commité ;
  demande de l'utilisateur : « refonder les parois des montagnes en amas de roche très réalistes », plan en
  7 étapes validé : « Oui, lance-les »). Décor seulement : champ de hauteurs, groundAt, navigation, physique,
  tests de relief et de poses inchangés. Bascule A/B `pipeline.settings.falaises` (`Pipeline.PASSES`),
  appliquée sur-le-champ (accesseur posé par `Falaises` sur `settings`) ; couches réglables
  (`__ile.game.falaises.reglages` : `matiere`, `corniches`, `blocs`).
  - Cause du « veinage de bois » trouvée (non corrigée hors de la zone du prototype) : `materials.js`,
    branche TERRAIN, `uC = dot(wA.xz, hz)` avec `hz` tiré de la normale du pixel et `wA` absolu (~1 700 m) :
    la coordonnée du bruit des coulées et ravines tourbillonne dès que la normale bouge ; plus le moiré des
    strates `sin(y × 5,5)`.
  - Matière (`src/render/shaders/roche.js`, nouveau ; incluse par la branche TERRAIN, appel en fin de branche,
    rugosité 0,84 en réaliste) : grès stratifié en deux projections fixes (résultats mêlés, jamais les
    coordonnées), strates = altitude + gauchissement doux (`falWarp`, même calcul en JS) remappées en bancs de
    2,1 à 8,6 m (`falStrate`), diaclases ondulées une fois sur deux, sous-caves, formations (crème, ocre, rosé,
    brun), coulées, replats herbus ou givrés ; relief d'ombrage analytique ; grain d'une DataTexture pavable
    256² générée au chargement, mipmaps, niveau choisi d'après l'empreinte du pixel (pas de crénelage).
    Uniformes `uFalaises`, `uFalZone`, `uFalTex` ajoutés à `U` à l'import du module. Zone du prototype :
    disque de 110 m (+ 30 m de fondu) centré en (−300, −1700).
  - Corniches (`src/world/relief/falaises.js`, nouveau ; `Game` : création, `update`, plancher de la caméra) :
    lignes de niveau aux joints des bancs (carrés marchants au mètre sur les pentes de plus de 45°), rubans
    (dessus herbe ou neige de la zone, arête, front, dessous en surplomb), blocs de 2,5 à 6 m ; saillie 0,3 m
    au plus sur les pentes encore praticables (< 55°). 114 rubans, 63 k triangles, matériau du terrain ;
    relief échantillonné en 70 ms par tranches de 3 ms, maillage 78 ms. Plancher de la caméra : surélévation
    au mètre sous les corniches et les blocs (`rig.groundFn`).
  - Blocs ROC-011 « Banc de falaise » (agent Evis, `src/models/rochers/falaises/`, FICHE avec l'exception de
    DA du 28/11 : formes stratifiées à arêtes émoussées ; 3 variantes de 252 à 304 triangles, versions
    simplifiées de 48) : 10 posés sur les corniches larges au-dessus des pentes non praticables, × 1,5 à 2,2,
    enfoncés de 0,8 m, version simplifiée au-delà de 120 m. Lieu `banc_falaise` (`models/lieux.js`), test
    `tests/banc-falaise.test.js`, empreinte de ROC-011 seule ajoutée.
  - Banc : cadrages `paroi` (paroi sud à 40 m) et `avion` (massif vu à 380 m d'altitude) ajoutés (11
    cadrages, test mis à jour). Séries `captures/banc/fal0-*` (avant), `fal1b-realiste`, `fal1c-peint` (A/B) ;
    planche `captures/banc/fal1c-peint/planche-falaises.png` (le réaliste vient de `fal1b`, dont les paires
    étaient inversées avant l'accesseur ; dans `fal1c-realiste`, le style n'a pas été appliqué).
  - Coût (mesure appariée coupé | actif, Haut, 1600 × 900, deux fois) : G-buffer montagnes +0,4 à +0,8 ms,
    avion +0,5 à +1,0 ms, paroi pleine page +1,8 à +1,9 ms (corniches seules ≈ +0,25 ms, le reste est la
    matière) ; triangles +64 k (montagnes, avion) à +132 k (paroi, ombres comprises), appels +4 à +8.
  - Tests : suite complète 418 sur 422 (2 ignorés) ; échecs : numérotation MON (connu) et le chrono de l'herbe
    lancé sous la charge du jeu (repasse seul).
  - Reste : la paroi pleine page dépasse le budget de +1,5 ms (à reprendre avant de généraliser la matière à
    tous les massifs, étape 2) ; joints encore un peu « maçonnés » de près ; blocs à revoir (Evis-critique non
    lancée) ; étapes 2 à 6 du plan (matière partout, corniches sur tous les massifs avec niveaux de détail,
    blocs proches, éboulis et végétation, performance).

- **Rendu réaliste, étape 1 : bascule et lumière de base** (28/11, non commité ; demande de l'utilisateur :
  « saut graphique » vers un réaliste stylisé, plan en 8 étapes validé, voir `docs/RENDU.md`, « Rendu
  réaliste ») : nouveau style `pipeline.settings.style = 'realiste' | 'peint'` (défaut `peint`), dans le menu
  Options (section « Style », sauvegardé : `settings.style`, `core/state.js`, `Game.applySettings`) et
  bascule A/B `style` du banc (`Pipeline.PASSES`). Shaders seulement, aucune géométrie (empreintes intactes).
  - Scène : `eclaire()` (`shaders/chunks.js`, morceau `STYLE`) remplace `toonShade` quand `uStyle` vaut 1 :
    albédo peint passé en linéaire, soleil en Lambert et GGX, ciel en hémisphère (ciel, sol, rebond du
    biome), reflet du ciel ; rugosité par matériau (`toonMaterial({ rough, metal })`) ou par matière
    (`matRough` : terrain 0,92, roche 0,78, écorce 0,9, touffes 0,62, feuilles 0,55, herbe 0,85, joueur
    0,7). Translucidité des feuillages et de l'herbe en lumière linéaire, sans « épaule ». Brouillard et
    perspective aérienne en linéaire (`applyFog`). Lanternes, éclairs et lueurs (`lumiereStyle`). Shaders
    restés peints (ciel, eau, nuages, lointains, écume, fumée, sillage, lueurs) : passés en HDR à la sortie
    (`sortieStyle`, gain `uHdrCiel`). Lumières peintes du joueur (reflet en paliers, liseré, cheveux)
    coupées en réaliste.
  - Pipeline (`render/Pipeline.js`, `REALISTE`) : cible couleur du G-buffer en RGBA16F en réaliste ;
    composition `COMPOSITE_REEL_FRAG` (`shaders/post.js`) : lumière de l'astre en HDR, exposition par moment
    (0,85 le jour, 1,4 la nuit), contraste 1,1 et saturation 1,15 en lumière, tonemapping AgX (look 0,8 ;
    ACES et neutre au choix : `settings.tonemap`), compression douce de la saturation affichée au-delà de
    0,78, vignette, encodage sRGB. Ni peinture, ni encre, ni papier.
  - Banc : cadrages `mer` (mer au nord de Ton île, Grande Île au fond) et `coucher` (soleil sur la mer, 19 h)
    ajoutés (9 cadrages, test mis à jour) ; `gpu.js` mesure la composition réaliste.
  - Calibrage : séries `captures/banc/rea1-cal*` (AgX de base, ACES et neutre comparés ; le reflet du ciel
    calé d'abord sur le ciel affiché voilait toute l'image de blanc). Comparaison : `rea1-peint` | `rea1-reel3`,
    planche `captures/banc/rea1-reel3/planche.png`. Métriques (réaliste) : noir pur ≤ 0,02 %, saturation max
    0,79 à 0,85, ombres plus profondes (centile 1 de 0,30 à 0,16 sur la vue de jeu), plus de détail visible
    (hautes fréquences +10 à +160 %), hautes lumières plus basses (centile 99 de 0,86–0,95 à 0,74–0,83).
  - Coût : mesures faites pendant que la machine était chargée (G-buffer de la vue de jeu à 26–32 ms au lieu
    de 13,9 ms le matin) ; mesure appariée peint | réaliste au même cadrage : post-traitement 2,0–2,9 ms →
    0,15–0,25 ms ; écart du G-buffer dans le bruit (± 2 ms). Référence à vide (`rea0-peint-haut`) : peinture
    et composition 0,6 ms, G-buffer 13,9 ms dont ≈ 8 ms fixes (processeur et sommets).
  - Reste (étape 2) : ombres douces, occlusion ambiante d'écran, brouillard de hauteur ; contre-jour plus
    terne qu'en peint (le peint forçait le liseré doré : rayons et bloom viendront à l'étape 3) ; ciel et
    eau encore peints (étapes 5 et 6) ; portes du banc pour ce style à valider par l'utilisateur.

- **Écorce des feuillus en relief** (28/11, non commité) : relief procédural adapté du tronc de démonstration
  de l'utilisateur, allégé pour le jeu, dans le chemin `ECORCE` du shader toon (`render/shaders/materials.js`,
  `ecorceCellules`, `ecorceRelief`) : crevasses verticales qui serpentent, plaques longues (Worley 2D 3 × 3)
  et fibres, en relief d'ombrage par dérivées (comme les rochers) ; dessus des plaques chauds, sillons sombres
  et froids, mousse dans les sillons du pied ; écorce claire (bouleau) reconnue à sa valeur : lenticelles
  horizontales. Fondu de 14 à 40 m (rien au-delà), pas sur les faces au ciel. Direction : écorce peinte de
  remake stylisé, lisible sous le filtre de peinture. Désormais aussi au catalogue (`kit/assemble.js`,
  `solidArbre` pour les feuillus à version proche) et sur les îles célestes (`ciel/IlesCelestes.js`, qui
  rendaient leurs feuillus sans écorce). Géométrie inchangée (empreintes identiques). Vérifié au catalogue
  (ARB-010, ARB-008) et en jeu (île céleste, 57 i/s) ; pas mesuré au banc de rendu.

- **APK Android 0.2.0-prototype, couleurs fidèles** (24/11) : coque en thème clair, assombrissement forcé
  interdit (`forceDarkAllowed`, `setAlgorithmicDarkeningAllowed(false)` / `FORCE_DARK_OFF`), fenêtre sRGB
  (`colorMode`), page en `color-scheme: only light` ; notes `android/NOTES-VERSION.md`. Construit et publié
  par le workflow sur l'étiquette `v0.2.0-prototype` ; pas essayé sur un téléphone.

- **Nuages dégagés, paysages lointains factices** (24/11) : bouffées de nuages ramenées de 18 à 7 et toutes
  hautes dans le ciel (`sky.js`, `buildClouds` : plus rien sur l'horizon ni devant les reliefs) ; trois anneaux
  de reliefs peints centrés sur la caméra, à 3,8 km (îles et collines coupées par la mer), 4,1 km (chaînes) et
  4,4 km (grands massifs enneigés), fondus dans l'horizon (`world/env/lointain.js`, `Game`), un seul maillage,
  identifiant 0 du G-buffer ; bascule A/B `pipeline.settings.lointain` (`Pipeline.PASSES`). Captures
  `captures/banc/lointain-a|b|c/` (planches). Coût GPU non mesuré au banc (≈ 2 200 triangles, shader simple).

- **Château du Sommet givré, version 1** (24/11, MON-015, `src/models/monuments/chateau-sommet/`, voir la FICHE) :
  très grand château original, low poly, sans détail (enceinte de 76 m, huit tours à toit conique, logis,
  grande tour dont la flèche monte à ~170 m) ; dessiné en permanence comme repère central
  (`world/env/chateau.js`, `Game`), la pose de la Grande Île ne portant que la physique (`v: 1`) ; plate-forme
  surélevée en butte (`haut`, `chute` des poses, `gen/pois.js`) ; massif du Sommet givré abaissé (mont 255 →
  195 m, chaînes à 30–60 %). Tests ajustés à ces choix voulus (repères, poses du plateau, relief des tuiles de
  la forêt). Non vérifié en jeu après le dernier réglage de la butte ; tests de registre (trou MON-012/013,
  accepté) et chrono de l'herbe (sous la charge du jeu) non relancés seuls.

- **Chantier rendu 2 : outillage de la phase 0** (24/11) : méthode `docs/RENDU.md`. Banc de captures
  déterministe `scripts/rendu/banc/` (7 cadrages nommés, 1600 × 900 fixe, qualité Haut, attente du chargement
  réel, origine lue dans le jeu, temps, vent, nuages et météo figés, rejet automatique des captures vides ou
  à caméra enterrée, paires A/B), bascules `Pipeline.PASSES` (nouveau réglage `ombres`), métriques Python
  (`metriques.py`, SSIM par zone), planche, budgets GPU par poste (`budgets.js`, trois passes, médiane),
  machine à états des chantiers dans le journal (`src/production/rendu.js`, événements `rendu.*`, CLI
  `chantier.mjs`), section `/dashboard.html#rendu`, agent `rendu-critique` ; tests `tests/rendu-banc.test.js`
  (10) ; tests chronométrés à part (`npm run test:chronos`). Référence `captures/banc/r0-reference/` :
  aucun noir pur ni blanc brûlé ; ombre/soleil 0,53 à 0,71 (hors cible 0,40–0,60 sur 6 cadrages sur 7) ;
  image de la vue de jeu 18,2 ms en Haut (G-buffer 12,4 à 13,2 ms ; budget 12 ms) : les deux premiers
  constats du chantier 3.

- **Chantier rendu 1 : suite remise au vert, existant commité** (24/11) : 407 tests sur 408 ; seul échec, accepté
  et listé dans `production/echecs-connus.json` : le trou MON-012 / MON-013 du registre (modèles restés non
  commités dans le worktree `claude/plateau-vente-modeles`, décision de l'utilisateur). Relevés des tailles
  et empreintes régénérés (seuls changent les modèles retravaillés : ARB-001, 002, 003, 008, 009, 010,
  PLA-001 à 003, PLA-015, PER-*, NAV-012 qui n'avait pas de référence, obstacles de l'île de départ) ;
  ARB-008 sort des écarts de budget (490 triangles) ; fleur des champs PLA-015 ramenée de 216 à 120
  triangles (tige ouverte, une feuille par tige, quatre pétales élargis : 1,36 M → 0,76 M triangles de
  fleurs dans la tuile la plus fleurie, plafond 0,8 M) ; manches du pull : les deux premiers tronçons de
  l'avant-bras sans bout rond caché (9 641 → 9 401 triangles au pire cas, budget 9 500) ; test des
  empreintes : nombre de modèles lu dans la référence au lieu de 197. Non commités exprès :
  `.claude/launch.json` (serveurs de worktree, contraire au serveur unique), `public/audio/Illumoria.mp3`
  (licence à confirmer), `src/graphify-out/` (sortie générée).

- **Refonte visuelle de l'environnement, passe 1** (23/11, non commité ; brief « ultra visual overhaul »
  de l'utilisateur, à mener par phases) : GLSL seulement, aucun réglage ni gameplay changé.
  - Ombres jamais noires (`toonShade`, `shaders/chunks.js`) : lumière du ciel dans l'ombre (`uSkyAmbient`,
    × 0,14) et plancher (une ombre garde au moins 44 % de la valeur de la même surface au soleil, le jour),
    les deux sous le réglage « rebond » ; herbe : ombre × 0,8 au lieu de × 0,62, occlusion au pied 0,28 au
    lieu de 0,35 (`herbe/materiau.js`). Mesure (Grande Île, 9 h) : ombre d'arbre sur l'herbe 40 % → 49 % de
    la valeur au soleil avec un plancher de 38 % (relevé à 44 % ensuite), bleutée au lieu de bleu nuit.
  - Herbe et sol herbeux (`HERBE`) : étendues de 70 à 150 m plus dorées ou plus fraîches (`herbePlaque`),
    saturation retenue à 90 % (`herbeVarie`) ; brins et sol lisent la même fonction, donc pas de raccord.
  - Terre découverte (`solNu`, `HERBE`) : passé 20° de pente, plaques de terre chaude sourde (bruits de 3
    et 9 m), entière vers 39° ; brins effacés au même masque (`materiau.js`) ; terrain : branche `TERRAIN`
    de `materials.js` (sol vert seulement, lisière un peu sombre). Contredit en partie « pentes herbues
    jusqu'à 1 » de la carte d'herbe : à trancher par l'utilisateur.
  - Roche des falaises et montagnes (`TERRAIN`) : grès chaud en bas, pierre claire lavande en altitude
    (50 → 180 m, limite brouillée de ± 25 m), veines rose poussiéreux, à 40 % sur la couleur peinte, neige
    épargnée.
  - Captures : `captures/ultra-avant-*`, `ultra-apres3-*`, planches `captures/ultra-planche-9.png`,
    `ultra-planche-17h5.png`, `ultra-planche-pente.png`. Coût GPU non mesuré au banc (quelques bruits de
    plus par pixel de terrain et par brin).
  - Tests : 7 échecs, tous connus (empreintes, registre ×2, budgets, champs de fleurs, temps de la carte
    d'herbe et budget du Worker sous charge).
  - Suite du brief : rochers, composition des forêts, profondeur atmosphérique ; silhouettes des arbres
    (géométrie, donc empreintes) non touchées ; l'étalonnage par heure (`daycycle.js`, validé) non plus.
- **Buissons refaits, personnage : manches longues et matières** (23/11, non commité) :
  - Buissons PLA-001 à 003 (`plantes/buissons/index.js`, voir la FICHE) : 4 à 5 masses inégales, tiges
    de bois, baies en grappes, fleurs à cœur jaune ; feuillage de toutes les touffes non arbres en
    grappes de feuilles (`IslandManager.js`, matériau `foliage` : `grappesAtlas`). 320, 886, 814
    triangles (budget 1 000). « Physique / forme » toujours en échec sur PLA-002 et 003 (déjà avant).
    Empreintes : seuls PLA-001 à 003 s'ajoutent aux écarts connus (non écrites).
  - Personnage : pull à manches longues jusqu'au poignet (`corps/index.js` : bande crème à
    mi-avant-bras, revers au poignet) ; matières dans le shader du joueur (`materials.js`, bloc
    `CHARACTER` et `PLIS`, motifs dans le repère de la pose de dessin, `vPosP`, `vNorP`) : tricot côtelé
    à mailles en V, jean en sergé délavé par plaques, cuir à grain et éraflures aux arêtes, joues rosées.
  - Captures `captures/perso-avant-*`, `perso-apres-*` (la fenêtre a changé de taille entre les deux),
    planche `captures/perso-planche.png` ; `captures/buisson-apres-*`, planche `captures/buissons-planche.png`.
  - Tests des modèles et du monde : seuls les échecs connus.
- **Refonte visuelle, passe 5 : touffes des arbres lointains, montagnes** (23/11, non commité ; demande de
  l'utilisateur : « les chunks des feuilles arbre loin et travaille davantage les montagnes ») :
  - Touffes de la version forêt : nouvelle texture `grappesAtlas()` (`render/textures.js` : 60 à 80
    feuilles pointues dans une enveloppe à lobes, sous-couche sombre trouée, valeur claire en haut et au
    bord), à la place du pompon festonné (`leafAtlas`, gardé pour les buissons) ; `foliageArbre`
    (`IslandManager.js`) ; dans `foliageMaterial` (`LOD_LOIN`) bombé de chaque touffe réduit (0,45 → 0,22)
    et valeur peinte de chaque feuille plus marquée. Géométrie et empreintes inchangées.
  - Montagnes (`TERRAIN`) : cause trouvée du peu d'effet des passes 1 et 3 : le test de neige (trois
    canaux au-dessus de 0,72) prenait les parois claires du biome givré (`#c9d8e8`) pour de la neige et y
    coupait roche, coulées, ravines et maquis ; désormais 0,86 à 0,95. Seconde octave fixe dans le monde,
    qui prend le relais de 250 à 700 m (là où la fine fait moins d'un pixel sous la peinture) : ravines de
    40 × 300 m, massifs boisés de 110 m. Ravines larges, maquis et bosquets sur les flancs (20 à 150 m),
    poudre claire sur les replats au-dessus de 170 m ; roche des parois à 55 %. Brouillard classique à
    moitié quand la perspective aérienne est active (il blanchissait les montagnes le matin).
  - Captures `captures/mont-b-*` (avant), `mont-c-*` à `mont-f-*` ; planche
    `captures/montagnes-arbres-planche.png` (montagnes à 9 h et 17 h 30, puis arbres de la Grande Île).
  - Reste : buissons (toujours des boules), silhouettes des montagnes (relief) et des arbres (géométrie).
- **Refonte visuelle, passe 4 : ciel, air, particules, herbe** (23/11, non commité ; second brief de
  l'utilisateur, « la passe précédente ne se voit pas assez ») :
  - Audit : la peinture Kuwahara (0,55 de la résolution) efface les détails fins du sol et de la roche ; le
    ciel atteignait son bleu final dès 12° (aplat sur 80 % du ciel) ; perspective aérienne plafonnée à 16 % ;
    aucune particule d'ambiance ; voile de l'astre (`ASTRE`) qui blanchissait toute l'image face au soleil
    le matin.
  - Ciel (`sky.js`) : dégradé à plusieurs étages (zénith plus profond, bande à peine cyan, ciel plus clair
    côté soleil, creusé à l'opposé), tramage d'un quart de niveau ; deux couches de nuages peintes dans le
    dôme (voiles d'altitude étirés dans le vent, banc bas sur l'horizon), dérives différentes ; bouffées :
    rampe plus douce, dessous froids, sommets chauds, liseré argenté à contre-jour.
  - Air (`applyFog`, `TOON`) : passé 70 m, contraste et saturation baissent et la couleur glisse vers
    l'horizon du ciel (`uSkyHorizon`, désormais déclaré par `TOON` ; doublons retirés de `water.js`,
    `rivers.js` et de la branche `CHARACTER`) ; moins en altitude (sommets lisibles). Voile de l'astre
    (`Pipeline.soleil`) : 0,1 soleil haut, entier au coucher.
  - Particules (`src/world/env/particules.js`, nouveau ; `Game` : création, `update` avant le rendu ;
    réglage `pipeline.settings.particules`, 0 à 1) : poussière dorée proche (900, couche de 9 m autour des
    yeux), poussière lointaine (260, vers l'horizon), lucioles (48, crépuscule, nuit, sous-bois à l'ombre).
    Tout le mouvement dans le shader (vent, errance par bruit, montée et descente), boîtes posées sur le
    monde ; dessinées après la peinture mais cachées par le décor (profondeur de la scène) ; éclairées par
    le soleil, éteintes à l'ombre portée (`sampleShadow`), plus visibles face au soleil ; zones par bruit.
    Coût mesuré 0,05 ms (banc, Haut).
  - Herbe (`herbe/materiau.js`) : lames effilées (plus de triangle tronqué), un peu plus étroites de près ;
    trois sortes de brins (courant, plus court, haut et fin) ; plaques un peu plus rases de 6 à 14 m ; tapis
    10 % plus bas. Un premier essai (brins larges et courts) faisait des copeaux : retiré.
  - Feuillages : translucidité baissée (× 0,6) et plafond doux de la valeur (0,86, teinte gardée) : plus
    de jaune fluo face au soleil ; or des familles moins poussé (`FAMILLE`).
  - Coût de l'image (banc, Haut, Grande Île, 16 h) : 10,15 ms dont G-buffer 7,25 ms (pas de mesure
    « avant » dans la même vue).
  - Captures `captures/ciel-a-*`, `part-*`, `herbe-c-*` (essai retiré), `herbe-d-*`, `final-*` ; planche
    `captures/aurelia-planche.png` (état d'origine | maintenant).
  - Tests : 8 échecs dans la suite complète lancée pendant que le jeu tournait : les 5 connus plus trois
    chronos sous charge ; relancés seuls, seul le chrono de la carte d'herbe (Worker, non touché) échoue.
  - Pas fait : silhouettes des arbres et des montagnes (géométrie : empreintes, relief) ; transitions
    feuilles mortes et mousse au sol.
- **Refonte visuelle, passe 3 : rochers et montagnes** (23/11, non commité) : shaders seulement.
  - Rochers des îles (`rocher`, `rocher_mousse` ; `ROCHE` dans `toonFrag`, `materials.js` ; matériaux
    `solidRoche` et `solidMousse` d'`IslandManager.js`) : relief ciselé en relief d'ombrage (bruits du repère
    du modèle), teinte chaude ou froide et valeur par rocher, strates inclinées, lichen ocre rare, mousse sur
    le dessus, pied plus sombre et plus froid. ROC-002 (`MOUSSU`) : le chapeau de mousse (un couvercle plat
    qui ne dépassait que de 7 cm) n'est plus dessiné, la mousse est peinte sur la pierre et coule un peu sur
    les flancs. Filons et obsidienne inchangés ; rochers des îles célestes (`IlesCelestes.js`) non plus.
  - Falaises et montagnes (`TERRAIN`) : coulées d'érosion verticales (bruit étiré dans la paroi, creux plus
    froids, arêtes plus claires), en plus du grès et de la pierre lavande de la passe 1. Peu visibles de très
    loin (brume et peinture) : voulu discret.
  - Non fait : silhouettes des montagnes (relief du Worker : changerait le terrain, les plans et leurs
    empreintes) et forme des rochers (`G.rock`, aide partagée du kit : accord nécessaire).
  - Captures `captures/roches-avant-*`, `roches-apres2-*` (gros plans d'un rocher et d'un rocher moussu à
    10 h et 17 h 30, pente et plateau) ; planche `captures/roches-planche.png`. Fiche `rochers/blocs/FICHE.md`.
  - Tests : 6 échecs, tous connus.
- **Refonte visuelle, passe 2 : familles de couleur des feuillus** (23/11, non commité) : shaders seulement,
  aucun modèle ni empreinte changé.
  - `FAMILLE` (`shaders/chunks.js`, `familleArbre`) : une famille par arbre, calculée dans le shader d'après
    son origine (version forêt `foliageFrag`, version proche et feuilles qui tombent `feuilleFrag` : même
    couleur aux deux distances). Part chaude surtout par zone (bosquets de 50 à 110 m qui roussissent
    ensemble), un peu par arbre ; famille or, ambre ou rouille (teinte tournée de 32 à 72° depuis le vert ;
    or réchauffé et un peu saturé, rouille plus sourde) ; les arbres restés verts ont des accents d'un côté de
    la couronne, dans les zones chaudes seulement. Seules les couleurs vertes tournent (érable et cerisier
    gardent les leurs).
  - Saison : `U.uAutomne` (`globals.js`), réglé dans `Game.applySettings` d'après `seasonOf` (automne 1,
    hiver 0,4, printemps et été 0,2 : quelques arbres dorés toute l'année).
  - Feuilles qui tombent : `iSol` passe à 4 composantes (`arbresProches.js` : + origine xz de l'arbre).
  - Captures `captures/arbres-apres*-grande-ile-*`, planche `captures/arbres-planche.png` (passe 1 | passe 2,
    9 h et 17 h 30).
  - Tests : 5 échecs, tous connus (empreintes non écrites des arbres fractals, registre ×2, budgets, champs
    de fleurs). Constat : juste après un rechargement et une téléportation, `serie.js` capture parfois sans
    brins d'herbe (tuiles d'herbe pas encore prêtes) ; en jeu, l'herbe revient.

- **Vaches et moutons dans le monde ouvert** (23/11, non commité ; détail dans « Îles et monde ») :
  `archipel.js` (champ `faune` de la Grande Île), `gen/spawns.js`, `gen/plan.js`, `gen/sections.js`,
  `entities/fauna/islandFauna.js` (répartition à l'apparition), `Game.petAnimal` (une ligne),
  `tests/zones/troupeaux.test.js`, `tests/world.test.js`. `npm test` : 7 échecs, tous connus (empreintes,
  numérotation MON, champs de fleurs, budgets ARB-008, tailles du registre, temps de la carte d'herbe et
  d'une mise à jour de l'herbe sous charge ; `herbe.test.js` passe seul). Graphe mis à jour
  (`graphify update src`, copié de `src/graphify-out/` vers `graphify-out/`).

- **Arbres fractals de l'utilisateur** (22/11, non commité) : tous les feuillus des îles (pompon ARB-001,
  fruitier ARB-002, cerisier ARB-003, bouleau ARB-008, saule ARB-009, érable ARB-010) sont l'arbre de
  l'utilisateur (« Jeux vidéo aprentissage/src/arbre.js ») porté dans `src/models/kit/arbreFractal.js`
  (nouveau fichier : `squelette` identique feuille par feuille à l'original, vérifié sur les 20 412 feuilles ;
  ajout `retombee` pour le saule), une recette par espèce dans son `index.js`.
  - Deux versions, bascule par instance dans les shaders (`LOD_ARBRES`, `render/shaders/materials.js`) :
    version forêt au-delà d'environ 30 m (bois jusqu'à la 4e génération, réindexé ; neuf touffes peintes
    tirées vers l'enveloppe du houppier ; 386 à 396 triangles, 778 pour le fruitier) et version proche
    (`world/islands/arbresProches.js`, au plus 40 arbres par espèce, rayon 30 m en Haut, 24 m en Moyen,
    aucun en Bas, `Game.applySettings`) : une feuille de l'original sur huit (2 552), cartes pliées sur la
    nervure, atlas peint (`feuillesAtlas`, `render/textures.js` : ovale, érable, fleurs, lancéolée), bois
    jusqu'à la 2e génération, écorce peinte (`ecorceTexture`, aussi sur la version forêt), teinte
    d'exposition, translucidité vers le soleil (`feuilleMaterial`, aussi `vitrail` sur les touffes).
  - Vent : ramure balancée (bois et feuilles par la même formule, à l'attache), frémissement des feuilles ;
    160 feuilles tombent en spirale des arbres proches (tout le mouvement dans le shader, `CHUTE`).
  - Formes lointaines (`farveg.js`) recalées sur l'enveloppe des nouveaux houppiers (plus larges : 2,4 m
    de rayon pour le pompon).
  - Coût (banc synchrone `scripts/rendu/gpu.js`, Haut, cœur de la Forêt des souvenirs, caméra derrière le
    joueur) : forêt seule ≈ 2,0 ms de G-buffer, version proche + 0,6 ms (54 arbres, 12 400 triangles
    chacun) ; à la vue « grande-ile » de `serie.js` : G-buffer 5,6 ms (5,55 ms avant le changement).
  - Captures : `captures/fractal-a3-especes.png` (catalogue, six espèces), `captures/fractal-b2-*`
    (forêt de près, de loin, le soir ; Grande Île et Plateau venté à 11 h et 18 h 30).
  - Tests : `npm test` : 6 échecs. Les connus : empreintes (non écrites), numérotation MON, champs de
    fleurs, et sous charge le temps de la carte d'herbe (0,92 ms pour 0,9 ; passe seul, marge réduite par
    les couronnes plus larges). Deux attendent l'utilisateur : tailles du registre (`releves.gen.js` à
    régénérer, il porte du travail non commité) et `ARB-008` à retirer de `ECARTS` (`kit/budgets.js` :
    le bouleau tient désormais son budget ; retouche refusée à l'agent).
  - Reste : catalogue (montre la version forêt seule : la version proche demanderait de toucher
    `kit/assemble.js`) ; encombrement des troncs (`physique.js`) plus large que leur pied visible (décision
    de l'utilisateur : changerait le placement des arbres) ; arbres de l'île de départ, Arbre géant
    ARB-015.
- **Joueur : cheveux, écharpe en vrai tissu, plis animés** (22/11, non commité ; fichiers du personnage
  touchés avec l'accord de l'utilisateur, en plus de leur travail non commité) :
  - Cheveux (`materials.js`, `CHEVEUX`) : brins en reflets clairs le long de chaque mèche (environ cinq à
    six par mèche), paquets, racines plus sombres, pointes plus claires, reflet en bande (Kajiya-Kay) qui
    se casse sur les brins, plus de pastille ronde. Les mèches sont marquées à la construction
    (`coupes/index.js` : `sway` 1 à 2 et `tint` = sens de la mèche ; `cap: CAP` dans la coupe) ;
    `Character.setAvatar` passe la calotte au shader (`uCapC`, `uCapR`, `uCheveux`). Planche
    `captures/cheveux-planche.png`.
  - Écharpe : les deux pans sont des rubans simulés (`entities/character/tissu.js`, pur : Verlet à pas fixe
    de 1/120 s, contraintes de longueur, de cisaillement et de pli, gravité, pression du vent sur la face
    avec battement, collisions avec des sphères ; `echarpeTissu.js` : forme de repos des pans dessinés,
    épinglés au nœud, sphères torse, épaules, tête et sac, os SCARF et SCARF_B repliés). Ils tombent le long
    du dos au calme, se soulèvent et claquent au vent. Tests `tests/tissu.test.js` (5) ;
    `tests/echarpe-sac.test.js` adapté (le bout du pan ondule de 4 à 13 cm dans la brise, reste à sa
    longueur du nœud). Captures `captures/echarpe-a1-planche.png`, `echarpe-a2-planche.png` (calme et tempête).
  - Plis du pull et de la salopette (`materials.js`, `PLIS`), repris le 22/11 au soir à la demande de
    l'utilisateur (« corrige les plis ») : la première version donnait un aspect de plastique mouillé (bruit
    fixe en diagonale et vaguelettes de vent permanentes, sur tout ce qui n'est pas la peau, sac, bottes et
    ceinture compris ; ses plis d'articulation ne sortaient presque jamais : les sommets de la salopette au
    genou sont hors du rayon de mélange des os). Désormais : seuls les tissus souples sont marqués
    (`Parts.on(os, id, true)`, `commun.js` : `aSway` −1 ; torse et bassin, manches, avant-bras, cuisses,
    tibias, jupe et robe ; pas la bavette, la poche, les bretelles, la ceinture, le sac, les bottes) ; aux
    jointures qui se plient (taille, coudes, hanches, genoux : `PLI_JOINTURES` de `Character.js`, pivots et
    axes passés par `uPliOs`, `uPliAxe`), trois ou quatre plis en arcs du côté intérieur du pli (le sens où
    l'axe de l'os enfant tourne par rapport au parent), d'autant plus marqués que le membre se plie, creux
    un peu plus sombres ; membres droits : rien (restent les plis modelés). Pas de pli à l'épaule (hachures
    sur les rayures du pull), plus de vent dans ce relief (le vent reste aux cheveux et à l'écharpe).
    Captures `captures/plis-avant-face.png` (avant), `plis-apres-face.png`, `plis-apres-34.png`,
    `plis-apres-dos.png` (repos), `plis-apres-marche.png`, `plis-apres-course.png`, planche
    `plis-apres-planche.png`.
  - Lot 4 (jupe et robe en vrai tissu) abandonné : l'utilisateur ne veut pas de robe (22/11). La jupe et
    la robe gardent leur pendule (`cheveux.js`, `JUPE`). Captures de l'ancien pendule prises avant l'arrêt :
    `captures/jupe-avant-*.png`. Revue Evis-critique non faite.
- **Ombres, lumière du joueur, troncs** (22/11, non commité) :
  - Ombres : la ligne qui recentrait la carte d'ombre sur le joueur avait disparu le 22/10 (commit
    `ace1d3f`, remplacée par un second `islands.update`, qui tournait donc deux fois par image) : les ombres
    restaient centrées sur l'origine flottante, jusqu'à 2 km du joueur (ni ombre des arbres, ni ombre du
    joueur). Rétablie dans `Game.update`, à la hauteur de la cible (Plateau venté), doublon retiré.
    Seconde carte d'ombre, large (± 170 m, `Pipeline.js`, `SunShadow`), qui prend le relais de la fine
    (± 34 m) en fondu (`SHADOW`, `chunks.js` ; herbe : `shadow1`, `render/herbe/materiau.js`) ; centre calé
    sur les texels (pas de scintillement) ; la carte large une image sur deux. Coût des deux cartes
    0,5 à 0,8 ms (banc), environ 0,5 ms par image en Haut.
  - Feuillus : ombre portée en trois lobes (`lobesCouronne`) ; les feuillages lisent l'ombre un peu en
    avant de la couronne (plus d'assombrissement par leur propre volume d'ombre).
  - Joueur (`toonFrag`, branche `CHARACTER`, réglage `U.uJoueur`, 0 à 1) : reflet franc et lustre côté
    soleil, liseré chaud à contre-jour du côté éclairé, ciel sur le dessus et rebond du sol dessous,
    bande chaude de diffusion au terminateur, reflet du ciel en incidence rasante ; tout passe sous les
    ombres portées. Planche `captures/joueur-planche.png` (avant | après, face, contre-jour, ombre d'arbre).
  - Troncs (`troncFractal`, `kit/arbreFractal.js`) : × 1,6 (les grosses branches de moins en moins, via
    `grossit`), cinq contreforts qui se prolongent en racines rondes plongeant dans le sol, fût cannelé à
    16 côtés de près ; 490 à 500 triangles en version forêt (882 pour le fruitier), 2 676 de bois de près.
    Écart encombrement / pied visible réduit (pompon : 135 % → 89 %). Captures `captures/arbres-d2-tronc-*`.
- **Soleil et lumière de l'astre** (22/11, non commité) :
  - Ciel (`sky.js`) : le rendu est en 8 bits (rien ne dépasse le blanc), donc le disque est le seul blanc
    franc du ciel ; net (bord anticrénelé au pixel, rayon 0,036 rad), assombri et réchauffé vers le bord,
    gardé net après la peinture (masque des détails, comme les étoiles) ; halo serré (couronne) et halo
    large mêlés au ciel sous le blanc, saturés et plus chauds ; bas sur l'horizon, l'astre rougit et ses
    halos s'élargissent.
  - Rayons (`post.js`, `ASTRE_FRAG` ; `Pipeline.js`, `astrePass`, quart de résolution) : flou radial vers
    l'astre d'une source « fond de ciel autour de l'astre » tirée de la profondeur : les rayons sont coupés
    par les troncs, feuillages, reliefs et nuages. Composition : rayons et voile en fondu « écran », discrets
    sur le ciel, plus forts sur ce qui se dresse devant l'astre ; voile réglé sur la part visible de l'astre ;
    le disque n'est pas voilé. Coupé la nuit, sous la pluie, astre couché ou dans le dos (réglage
    `pipeline.settings.astre` : null actif, 0 coupé, jusqu'à 1,5).
  - Translucidité vers le soleil : feuilles une à une (0,8), touffes des arbres (0,7), touffes des autres
    végétaux (0,45).
  - Écran-titre : `Titre.cadrer()` recalcule maintenant la courbure et la plongée de l'horizon comme
    `CameraRig` ; elle restait à 0,3 rad (valeur par défaut) : le ciel peint se calait 17° trop bas et le
    soleil d'aube passait sous la mer (d'où le disque « presque invisible »). Le ciel du titre change donc
    aussi (nuages et horizon chaud visibles).
  - Coût : passe des rayons 0,027 ms (409 × 307, Haut) ; image entière inchangée au bruit de mesure près
    (≈ 11,1 ms avec ou sans, vue « grande-ile », 18 h 12).
  - Captures : `captures/soleil-b0-*` (avant), `soleil-b2-*`, `soleil-b4-arbre-contre-jour-*`,
    `soleil-b5-titre-aube.png`, planche `captures/soleil-planche.png`.
  - Non fait : étalonnage en split-tone par heure laissé tel quel (palette `daycycle.js` validée) ; rayons
    invisibles quand l'astre est hors du cadre (effet d'écran).
- **Écran-titre** (22/11) : menu de démarrage sur le Plateau venté avec thème au piano (voir
  « Écran-titre »). Non essayé avec une vraie manette (DualSense simulée) ; le chemin « Tout effacer et
  recommencer » est couvert par les tests, pas joué en vrai (la sauvegarde du navigateur n'a pas été effacée).
- **APK Android** (22/11) : `v0.1.0-prototype` publiée sur GitHub (voir « Android »), pas encore essayée sur
  un téléphone ; le build « HEAD + écran-titre » passe (3,3 Mo, sans Illumoria).
- **Serveur unique** (décision de l'utilisateur, 21/11) : on joue et on travaille sur la copie principale
  seulement, `v3-archipel`, configuration `ile`, port 5174. Les worktrees ne servent plus de version de jeu.
  Fusions du 21/11 : `claude/personnage-2` (avance rapide sur `77c70ac`, travail du worktree `personnage-2`
  commité : gabarit chibi plus grand, visage, tenues, caméra, id d'encre « trim ») et `claude/plateau-corniche`
  (`f7b7d4a`, fusion `bfca952`). Le travail non commité de la copie principale (chèvre, mouton, fleurs PLA-015,
  skill, README, catalogue) est resté en place ; `releves.gen.js` et `empreintes.json` refusionnés à trois voies
  sans conflit.
- **Corniche du Plateau venté** : BRF-PV-02 fait (voir « Îles et monde »). Suite du plan du plateau : BRF-PV-03
  (replats), puis BRF-PV-01 (bornage des lieux) et BRF-PV-04 (chemins). Journal de production non mis à jour.
- **Trait et grain encrés, passe « netteté »** (21/11, `src/render/shaders/post.js`, `Pipeline.js`) :
  - trait stable (`uBoil` 0 : la variation à la main est figée, le trait ne bout plus) ;
  - trait anticrénelé : huit voisins (croix et diagonales), maximum pour le trait, moyenne pour sa
    couverture ; largeur jamais sous un pixel (silhouettes lointaines continues) ; `uOutlineWidth` 1,8 ;
  - aplats nets : accent adaptatif type CAS sur la peinture en basse résolution, borné aux couleurs voisines
    (`uSharp` 0,6, réglage `settings.sharp`) ;
  - papier serré (`uGrainScale` 2,5 : plus de taches de 100 à 200 px), plus léger (± 5,5 %), grain imprimé
    d'un pixel fixe, granulation 0,13.
  Coût mesuré (`scripts/rendu/gpu.js`, même vue) : la composition ne change pas de façon mesurable avec ou
  sans le trait et l'accent. Captures `captures/encre-avant-*`, `encre-apres-*`, `encre-apres2-*`
  (`scripts/rendu/serie.js`, lieux plus le Plateau venté). Reste, pour une image vraiment nette sur un écran
  Retina : la qualité « Moyen » plafonne à 1,25 × et la résolution adaptative descend à 0,7 (image étirée
  d'environ 2,3 fois) ; à traiter avec le coût du G-buffer et de la peinture.
- **Herbe, chantier 1** (21/11, non commité) : audit en jeu (captures `captures/herbe-avant-*`, planche
  `herbe-avant-planche.png` ; lieu `plateau` ajouté à `scripts/rendu/serie.js`). Constats : herbe tombée
  en « Bas » par la résolution adaptative alors qu'elle coûte ≈ 0,1 ms au GPU ; motif régulier (même
  suite R2 dans chaque cellule) ; disque sombre autour du joueur (fondu de détail et occlusion centrés
  sur lui) ; palette par tuile en damier dans `grande-ile~3-3` ; Plateau venté clairsemé (fleurs × 0,75,
  altitude × 0,5) sur sol rose et bleu ; ondes de vent en bandes régulières. Lot 1 fait : carte d'herbe
  0,79 → 0,62 ms par tuile (budget de 0,5 ms pas encore tenu), plancher « Moyen » de l'herbe (captures
  `herbe-lot1-*`, planche `herbe-lot1-planche.png`). Lot 2 fait : touffes et clairières (centres au
  hasard sur une grille de 1,1 m, brins tirés de 30 % vers le leur ; hauteur en dôme, penchant et
  valeur par touffe, une sur dix rase), motif R2 tourné ou retourné par cellule et brins bougés de
  ±16 cm, face des brins tournée au hasard (± 70°) : plus de briques ni de tirets alignés
  (`placement.js` : `placeBrin`, `touffe`, miroir du shader de `materiau.js` ; tests de dispersion,
  1,4 → 7,5, et de motif non répété). Coût GPU de l'herbe 0,11 → 0,38 ms (G-buffer, 36 000 brins,
  Grande Île ; brins effacés avant la recherche de touffe). Captures `herbe-lot2-*`, planche
  `herbe-lot2-planche.png`. Lot 3 fait : plus de disque sombre autour du joueur (le fondu du détail
  et l'occlusion au pied suivent la distance à la caméra, de 14 à 45 m, et non plus au joueur) ; bords
  d'anneaux irréguliers (`ringDist` : distance allongée de 0 à 18 % par un bruit de 7 m, calculée une
  fois par brin). Coût inchangé (0,39 ms). Captures `herbe-lot3-*`, planche `herbe-lot3-planche.png`.
  Lot 4 fait : biomes mêlés au nœud (`gen/herbe.js` : `poidsBiomes`, part lissée de chaque biome par
  case, tente de ± 2 cases soit ± 8 m, dans la marge des sections ; `biomesTuile`, biome principal du
  centre et biome voisin le plus présent, `tile.biome2` ; canal A = part du voisin ; densité, hauteur
  et sécheresse mêlées de même ; seconde palette `uPied2`… dans `materiau.js`). Plus de bloc à bord
  droit dans `grande-ile~3-3` ; test de continuité (couleur à 2,5/255 près, densité à ±1). Coût :
  +0,03 ms par tuile sur la section mêlée, rien ailleurs. Captures `herbe-lot4-*`, planche
  `herbe-lot4-planche.png`. Lot 5 fait : altitude à seuils absolus (`ALT_A` 90 m, `ALT_B` 180 m ; avant,
  moitié du point le plus haut de chaque section, qui jaunissait et clairsemait le Plateau venté à 60 m
  et changeait d'une section à l'autre) ; frange d'herbe haute sur 6 m hors des forêts (canal 7 de la
  base) ; relief : creux plus hauts, crêtes plus rases et plus sèches (courbure au pas du plan, canal 8) ;
  pied des arbres et des rochers plus haut (anneau plus dense × hauteur) ; bord des chemins un peu plus
  ras (test : 0,24 m) ; vent en rafales (`herbeOnde` de `chunks.js` : plaques de 26 × 13 m à 5 m/s,
  vagues de 4 m dedans ; aussi sur le sol herbeux). Coût : carte d'herbe 0,62 → 0,68 ms seule (0,79 ms
  sous la suite complète, plafond 0,9 ms : marge mince) ; GPU inchangé (0,38 ms). Captures
  `herbe-lot5-*`, planche `herbe-lot5-planche.png`. Reste : dans les prés fleuris de la Grande Île, le
  sol est peint aux couleurs des fleurs mais aucune fleur n'y pousse (petite végétation réservée aux îles
  qui décrivent leurs lieux) : rose et bleu entre les touffes. Réglé à la demande de l'utilisateur
  (21/11) : plus de bandes aux couleurs des fleurs peintes sur le sol des prés fleuris (`zoneColors` de
  `zones.js` : le sol y prend le vert sous l'herbe comme ailleurs ; les fleurs posées gardent leurs
  couleurs) ; tapis bien réparti partout (touffes plus légères : `PULL` 0,15, dôme 0,85, touffes rases à
  55 % au lieu de 30 %). Captures `herbe-sol-*`, planche `herbe-sol-planche.png`.
  Pré fourni façon BotW (21/11, demande de l'utilisateur) : Moyen reprend l'ancien Haut (10/32/60 m,
  384/128/32 brins par cellule), Haut va à 12/38/72 m (384/160/40) ; sous-bois herbu (0,5 à 0,8 au lieu de
  0,15 à 0,35) ; aucune zone herbeuse sous 0,85 (hors dunes, cultures, roselière) ; trouées moitié moins
  creusées ; brins 20 % plus hauts. Coût GPU de l'herbe 0,39 → 0,72 ms (56 600 brins, Grande Île) ;
  plafonds du test de brins relevés (Haut 200 000, Moyen 130 000). Planche `herbe-botw-planche.png`.
  Tapis uniforme (21/11, demande de l'utilisateur : plus de groupes ronds) : `PULL` 0, ni dôme ni touffe
  rase, hauteur ± 10 % et valeur ± 2 % par touffe ; test de répartition inversé (aucun regroupement).
  Planche `herbe-uni-planche.png`.
- **Arbres en détail, chantier 2** (21/11, non commité) : audit (captures `captures/arbres-avant-*`, planche
  `arbres-avant-planche.png`) : couronnes en billboards (`render/foliage.js`), tronc sans racines ni
  branches ; Forêt des souvenirs à 4,17 M triangles (troncs 1,3 M, feuillages 0,44 M, ombres 0,96 M).
  Branche `claude/arbres-v2-11841d` : son seul commit (LOD1 en double) est déjà dans `v3-archipel`.
  Lot A : aides `troncRameux` (tronc lisse évasé, racines, branches maîtresses) et `couronneMasses`
  (masses avec trouées, satellites facultatifs) dans `kit/vegetal.js`, autorisées par l'utilisateur ;
  `treeTrunk` inchangé (les autres arbres aussi). Lot B : arbre-pompon repris (374 triangles, voir sa
  `FICHE.md`), revu par Evis-critique ; forêt à 4,94 M triangles (+0,77 M), plateau 2,03 M (+0,16 M).
  Empreinte : seul ARB-001 change (non écrite : `empreintes.json` porte le travail non commité de
  l'utilisateur) ; `modeles:releve` non lancé pour la même raison. Lot C : érable repris (410 triangles,
  quatre racines, houppier plus ovale, voir sa `FICHE.md`) ; branches effilées en pointe dans
  `troncRameux` (pompon inchangé en triangles) ; forêt à 4,89 M triangles. Pas de revue Evis-critique de
  l'érable. Suite : D (variantes et version allégée au loin, budget de la forêt), E (bouleau).
- **Personnage** (21/11/2026, non commité) : cheveux lot 1 (mèches en lame), visage sculpté aux yeux peints
  sobres, vent et physique des cheveux (frange mobile), physique de la robe et de la jupe, plis des
  vêtements, lames de cheveux en ogive (voir « Personnage ») ; 8 688 → 9 137 triangles (pire cas 9 321),
  budget de l'avatar porté à 9 500 (accord de l'utilisateur). Revue Evis-critique : ses trois défauts
  traités (nez, mâchoire, lames), sans second tour de revue. Empreintes : seul le personnage change (fiches PER et table du personnage, nouvel os `HAIR_D` ;
  non écrites, `empreintes.json` porte le travail non commité de l'utilisateur). Test « restent calmes… »
  de `tests/cheveux.test.js` : vert à chaque passage le 21/11 (deux suites complètes, huit passages
  seuls), résidu ramené de 0,032 à 0,012 rad sous un seuil de 0,03 et vent du monde coupé dans ce test ;
  l'échec d'un passage sur trois n'a pas été reproduit. Constat à vérifier : à la grimpe, la peau devant
  les yeux entre jusqu'à 7 à 8 cm dans l'écorce au pire moment du scénario de `tests/grimpe-pose.test.js`.
- Échecs connus seulement : empreintes, numérotation MON, champs de fleurs (PLA-015 en cours). Sous forte
  charge (jeu et agents en parallèle), les tests de temps de l'herbe et du Worker peuvent échouer ; ils
  passent au calme.

## État au 02/11/2026


- **Fusion du 02/11/2026 : assemblage** (`claude/assemblage`, worktree `.claude/worktrees/assemblage`,
  configuration `assemblage`, port 5180), fusionné dans `v3-archipel` par avance rapide. Contenu :
  - lot 1 lumière (`hourGrade`, `scripts/rendu/`), copie conforme du travail non commité du worktree
    `ombres-lumiere` (le commiter à l'identique, ou abandonner cette copie là-bas) ;
  - ciel, lot B (nuit) de `claude/ciel` ; restent le lot A (couchers) et le lot C (nuages du crépuscule,
    reflets), ce dernier après `volcan`, qui réécrit les nuages de `sky.js` ;
  - inventaire V2 de `claude/inventaire-v2-c40733` (écran plein écran, touche I) ;
  - personnage de `claude/keen-hopper-d637c8` : coupe en pics (PER-026), physique des pics
    (`src/entities/character/cheveux.js`, `tests/cheveux.test.js`), yeux peints ;
  - dirigeables NAV-012 (`src/world/ciel/Dirigeables.js`, `src/models/bateaux/dirigeable/`, branchés dans
    `IslandManager`), copie conforme de la part « dirigeables » du travail non commité de `volcan` ; la
    forteresse suspendue à un ballon et le volcan restent dans `volcan`.
  Pas dans l'assemblage : 2 commits de `claude/forteresse-navire` (E9), 1 commit de `claude/arbres-v2-11841d`.
  Le travail non commité de la copie principale est resté en place (`releves.gen.js`, `tests/models.test.js`
  et `.claude/launch.json` portent les deux). Échecs connus seulement : empreintes, numérotation MON.

- **Fusions du 01/11/2026** : `claude/forteresse-navire` fusionnée trois fois dans `v3-archipel` par avance
  rapide (`7af3da8` navire posé, `e48af84` coque abaissée et BAT-020, `43f6a73` navire volant et BAT-021).
  Le travail non commité de la copie principale (mouton, chèvre, fleurs PLA-015, skill `modele-3d`, README,
  catalogue, `.claude/launch.json`) est resté en place à chaque fois ; `releves.gen.js`,
  `tests/models.test.js` et `tests/fixtures/empreintes.json` y portent la branche et ce travail (fusion clé
  par clé de l'empreinte, sans conflit). Échecs connus : numérotation MON sans MON-012/013 ; empreintes
  (PER-001 à 023, `ileDepart.obstacles`, PLA-015 en cours) ; champs de fleurs (PLA-015 en cours) ; coût de
  la carte d'herbe, instable sous charge.
- **Forteresse-navire du Plateau venté** : le navire vole en décor autour du plateau (E8c) ; reste E9
  (réglages en jeu) et E10 ; pas de revue Evis-critique de BAT-020 ni de BAT-021. Tout est dans
  `docs/forteresse-navire/memory.md` (à lire en premier). Serveur du worktree : configuration `forteresse`
  (port 5175).

- **Branche `claude/ruine-alternative`** (worktree `.claude/worktrees/ruine-alternative`, depuis `d33a27a`) :
  MON-014 et la pose des moulins-tours et de la nef sur le Plateau venté. `tests/models.test.js`
  (« numérotés sans trou ») échoue sur cette branche tant que MON-012/013 (non commités, worktree
  `plateau-vente-modeles`) n'y sont pas. Rapport `production/rapports/RUINE-ALTERNATIVE.json`, non
  enregistré dans le journal.

- **Décisions du 25/10/2026** : les 12 rapprochements de zones proposés sont confirmés ; Les Cascades Sacrées
  devient la 20e zone du checklist (`ZONE-CASCADES-SACREES`, 9 constats d’audit) ; pas de PDF, la référence
  du checklist reste la demande initiale. Commits `a2248c9` (équipe d’agents) et `387dc1b` (production).
- **Production de l’open world (24/10/2026)**, commitée le 25/10 : workflow, checklist des 19 zones et carte de
  chantier (voir le domaine « Production de l’open world »). Journal `production/journal.jsonl` : audit initial
  (171 constats) puis chantier pilote OBJ-0001 sur L’Île Verte avec les quatre agents et leurs relecteurs :
  fiche de zone (World Designer, acceptée), inventaire des assets (Asset Artist, refusé deux fois puis accepté
  à la 3e tentative), test de zone `tests/zones/ile-verte.test.js` (Gameplay, 14 tests), rapport
  d’intégration (Technical Artist) ; les quatre tâches sont intégrées (suite sans nouvel échec). Éléments non
  couverts retirés du périmètre par règle de l’utilisateur et laissés en manques. Statut calculé de la zone :
  en construction, non livrable (production 68 %, jouable 50 %).
- **Défaut P01 corrigé (25/10/2026, TASK-ILE-VERTE-005)** : aux raccords des sections de la Grande Île,
  `IslandManager.heightAt` rendait un sol plus haut que le relief affiché (marge de 2 cases de `cropPlan` trop
  étroite pour l’interpolation bicubique, maximum des sections) : marches invisibles jusqu’à 0,465 m dans l’Île
  Verte, 1,2 m au Sommet givré. Correction : relief de la section propre de chaque île parente (carré fermé),
  marge en secours, maximum entre îles conservé (une première version, refusée en revue, écrasait le relief des
  îles qui se recouvrent). Écart aux raccords 1,217 m → 0, 0 marche ; test `tests/zones/raccords-grande-ile.test.js`
  (dont le cas Grande Île + Volcan endormi). Non vérifié en jeu ; le secours (section du carré non chargée) garde
  l’écart d’origine.
- **Nettoyage de l'ancien monde (25/10/2026)**, commits `6f3f0ef` (suppression, passe des lieux, tests) et
  `f3128c5` (relevé `USAGE` par zone du monde ouvert, `usedIn` des empreintes seul mis à jour). Le monde
  généré est identique octet pour octet (178 empreintes : plans, LOD1, LOD2, sections, tuiles). Budget du
  Worker mesuré sur le monde ouvert : 36 îles entières, plan + LOD1 de 14 à 17 ms en moyenne (au pire
  100 ms, Cascades sacrées) ; plan de la Grande Île 1,1 à 1,5 s ; section + LOD1 au plus 13 ms ; tuile
  p95 7 ms. Copie principale : les fichiers non suivis de l'ancien système de production sont déplacés
  dans `/Users/hugo/developer/archipel-sauvegarde-ancien-monde-2026-10-25/` (voir son `LISEZMOI.md`).
- **Fusion (25/10/2026)** : `v3-archipel` avancée (avance rapide) sur `claude/charming-khorana-a24b36` : le
  monde ouvert est la ligne principale. Avant la fusion, les doublons non suivis de la copie principale ont
  rejoint la sauvegarde (`avant-fusion/`, avec le correctif complet du travail en cours) ; le travail en cours
  (chèvre, mouton, fleurs PLA-015, skill `modele-3d`, section Evis du README, notes du catalogue,
  `launch.json`) a été remis puis réappliqué, toujours non commité. Avec la reprise de PLA-015 en cours (216
  triangles par touffe au lieu de 68), « champs de fleurs » de `tests/world.test.js` échoue : 1,36 M
  triangles sur une tuile entièrement fleurie de l'île d'essai pour un plafond de 800 000 (l'ancienne île
  aux Mille Fleurs, moins dense, passait à 0,71 M).
- **Constats sur le monde ouvert, à trancher** (relevés en migrant les tests, non corrigés) :
  - carte d'herbe discontinue entre deux tuiles de biomes différents (palette par tuile) : raccord visible
    possible aux frontières de biomes (section `grande-ile~3-3`, île d'essai) ; continue dans un même biome
    (21/11/2026 : réglé, biomes mêlés au nœud, voir « État courant ») ;
  - carte d'herbe à 0,70–0,83 ms par tuile dans les sections de la Grande Île (0,92–0,94 ms sous la suite
    complète) contre un budget de 0,5 ms mesuré sur l'ancien archipel : plafond provisoire du test à 1,2 ms
    (21/11/2026 : ramenée à 0,62 ms, plafond à 0,9 ms, voir « État courant ») ;
  - l'échec connu des empreintes couvre plus que PER-001 à PER-004 : tout le personnage (PER-005 à PER-023)
    et la grimpe des palmiers de la maison (`ileDepart.obstacles.44` à `49`), déjà avant le nettoyage.
- **Open world, bases** (branche `claude/charming-khorana-a24b36`, fusionnée dans `v3-archipel` le 25/10/2026). Ce qui est livré :
  - les îles de la carte de référence, avec leur relief, leurs côtes, l'eau douce et les arbres ;
  - les 24 zones étiquetées ;
  - les sections de 512 m ;
  - la remise à zéro du monde dans la sauvegarde.

  Reprend le correctif du LOD1 en double (`f888202` de `claude/arbres-v2-11841d`).
- **Montagnes, collines, nature et Îles célestes** livrées le 22/10/2026 (deux commits sur la même
  branche).
- **À faire ensuite** :
  - lieux et villages (Côte aux villages, moulins du Plateau venté, phare de l'Île du silence, ruines) ;
  - routes entre les régions ;
  - grottes ;
  - faune, ressources et éléments de la mer.

  La passe des lieux (`pois`, `paths`, `spawns`) tourne sur les îles à forme qui décrivent leurs lieux
  (`desc.lieux`) ; à borner par zone pour la Grande Île.
- **Bouleau** écarté des forêts du monde ouvert (`LOURDS` de `gen/flora.js`) : son modèle fait
  environ 1 800 triangles contre 100 à 180 pour les autres arbres. À revoir avec les arbres V2.
- **Budget mesuré en jeu** (Forêt des souvenirs, onglet caché) : 4,3 M triangles, ombres comprises.
  L'essentiel vient de la végétation complète des sections proches et de l'herbe.

- **Inventaire V2** (branche `claude/inventaire-v2-c40733`, fusionnée le 02/11/2026 par l'assemblage) : écran
  plein écran à la place du panneau Sac. Choix de DA validés par l'utilisateur le 21/10/2026 :
  regroupement en 8 onglets, voile violet et cases claires, fond bleu pastel pour la barre rapide, aperçu
  3D (gardé plutôt qu'un portrait fixe). Carnet et Réglages, depuis l'écran, ouvrent les panneaux
  existants. Reste à essayer avec une vraie manette (testé avec une DualSense simulée).
- Branche `v3-archipel`. Derniers commits : herbe V2, lettres A à F (palettes et sol, variation, forme
  et couverture, lumière, touffes récoltables, carte d'herbe du Worker) et réglage de l'ombre.
- **Herbe V2** : sol des îles plus foncé et plus saturé sous l'herbe, validé par l'utilisateur le
  21/10/2026 (choix de DA) ; palette glace resaturée (0,45) pour tenir la fourchette des références.
- **Lot 2 de la grimpe à faire** : autres arbres à tronc dégagé (sommet `suspendu`), un commit par
  espèce ; la noix de coco au sommet attend l'accord de l'utilisateur (progression).
- **Non commité** (hors de ce chantier) : tableau de bord (`dashboard.html`, `dashboard/`,
  `vite.config.js`), agents d'équipe et skill `modele-3d`, `README.md`, chèvre, mouton et fleurs
  (PLA-015), `tests/fixtures/empreintes.json`.
- **Tests** : 302 sur 303. Échec connu : `tests/empreintes.test.js` (personnage : 160 triangles de
  l'épée, changement voulu à valider puis `npm run modeles:empreinte -- --ecrire` ; voir aussi les
  constats ci-dessus). « Budget du Worker » (`tests/world.test.js`) et coût de la carte d'herbe
  (`tests/herbe-champ.test.js`) : mesures de temps, sensibles à la charge.
- **Graphe du code** : mis à jour le 25/10/2026 après le nettoyage de l'ancien monde.
  - Commande : `graphify update src`, sans LLM, code seul.
  - Résultat : 2 558 nœuds, 6 605 liens, 179 communautés, nommées automatiquement d’après leur nœud
    central (`forme.js`, `surface.js`, `zones.js`…).
  - Attention : la commande écrit dans `src/graphify-out/`. Il faut déplacer `GRAPH_REPORT.md`,
    `graph.json` et `graph.html` dans `graphify-out/`, puis supprimer `src/graphify-out/`.
  - Les `FICHE.md` et les planches n'y sont pas : lire les dossiers des modèles.
  Seul `graphify-out/GRAPH_REPORT.md` est versionné ; `graph.json` et `graph.html` se régénèrent avec
  `graphify update src` (sortie dans `src/graphify-out/`, à déplacer dans `graphify-out/`) ou
  `/graphify src --update`.

## Règles de travail pour toute IA

- `git add` avec des chemins explicites, jamais `-A` ni `.` ; un commit par changement cohérent ; tests
  verts avant de commiter.
- Modèles 3D : passer par Evis et `docs/DA.md` ; les empreintes des autres modèles restent identiques.
  Les agents de modèles ne touchent pas aux fichiers du jeu et de la manette (liste dans
  `.claude/agents/evis.md`).
- Tests en jeu : `__ile.game.skipSave = true` avant toute téléportation et après chaque rechargement ;
  jamais sur le port où joue l'utilisateur.
- Aucune nouvelle dépendance npm sans accord ; code, commentaires et documents en français.
- À chaque livraison : mettre à jour ce fichier, puis le graphe (`python3 scripts/monde/graphe.py`).

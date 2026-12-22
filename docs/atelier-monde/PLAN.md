# Carte 3D et Atelier du monde : plan de chantier

Rédigé le 20/12/2026 (étape 0). Statut : **en attente de l'accord de l'utilisateur**. Rien n'est codé.

Demande (résumé) : la carte (M) devient une vue d'oiseau du vrai monde en 3D, où l'on entre et dont on sort
sans écran de chargement ; depuis cette carte, accès direct au mode Création pour construire le monde en direct
(relief au pinceau, formes réglables, biomes et zones, nouvelles terres, bord du monde), avec Ctrl+Z / Ctrl+Maj+Z,
et une régénération limitée aux sections touchées, sans recharger la page.

---

## 1. Ce qui existe (lu avant d'écrire ce plan)

| Domaine | Où | Ce qui compte pour le chantier |
| --- | --- | --- |
| Carte 2D (M) | `ui/mapPanel.js` (412 l.), `ui/carteFond.js`, `ui/minimap.js` | Panneau HTML. Silhouettes peintes à partir de `islandgen` (relief de base, avant érosion), brouillard `world/fog.js`, zones, épingles, bateau, trésors, part découverte. |
| Brouillard de carte | `world/fog.js` | Cases de 32 m rangées par régions de 512 m en coordonnées absolues : un bord du monde repoussé ne touche pas aux sauvegardes. `FOG_TOTAL` est calculé une fois au chargement (à rendre dynamique). |
| Données du monde | `world/archipel.js` | Îles en pixels (4 m), converties en mètres ; `bounds` (6,2 × 4,6 km depuis le 20/12), `limit`, `worldLimit()`. |
| Génération | `gen/terrain.js` (relief de base, érosion, rivières, lacs), `gen/plan.js` (terrassements, zones, lieux, aplanissements, couleurs, végétation, faune), `gen/forme.js` (côte, 9 formes), `gen/zones.js`, `gen/surface.js` | Le plan de la Grande Île entière se calcule **une fois** dans le Worker (1,5 à 2,2 s), puis chaque section de 512 m s'y taille (`cropPlan`, 2 ms). `Surface` (relief au mètre) tourne à l'identique dans le Worker et sur le fil principal. |
| Moteur | `IslandManager.js` (1 588 l.) | Niveaux : tuiles au mètre < 220 m, grille de 4 m (LOD1) < 1 100 m, silhouette 32 × 32 (LOD2) au-delà, **jamais déchargée**. Le point de référence des niveaux est le joueur (`update(dt, px, pz)`). Budget des travaux : 4 ms par image. `heightAt` = maximum des îles qui couvrent le point, planchers compris. `releverSommets` sait déjà déplacer des sommets de tuiles en place. |
| Terrassement du joueur | `state.terra`, `Surface.terraAt`, `IslandManager.terraform` | Décalages au mètre, dans la sauvegarde, par île. Ils restent tels quels, par-dessus la nouvelle couche. |
| Mode Création | `gameplay/creation/Creation.js`, `CreationUI.js`, `OutilCiel.js` | Vol libre, outils numérotés, historique de 200 pas fait de données (`pousser`, `executer`), gardé dans `sessionStorage`. `OutilCiel.js` est le modèle d'un outil à part entière. |
| Fichiers du monde | `mondePlugin` (`vite.config.js`), `FICHIERS_MONDE` | Une route par fichier (`/__poses`, `/__chemins`, `/__ciel`, `/__bourgs`), lecture et écriture, fichiers exclus de la surveillance de Vite ; import statique au démarrage (`import POSES from '../world/poses.json'`). |
| Poses | `gameplay/poses.js` | Hauteur `y` **absolue** enregistrée : une pose ne suit pas le sol. Les lieux de `archipel.js` (`poses`, dont `chateau_fondations`) sont aplanis par `applyStamps` à chaque génération. |
| Vue lointaine | `world/env/portee.js` (`VUE.plan` 7 600 m, brume 5 200 m, flou dès 320 m), `IslandManager` (relief à pas double au loin), `Pipeline` | Le moteur montre déjà tout l'archipel de loin (vol à dos d'aigle, cadrage `avion` du banc). |

Deux constats qui orientent l'architecture :

1. **La végétation est tirée par un seul générateur pseudo-aléatoire pour toute l'île** (`placeFloraForme`,
   `mulberry32(seed)` parcouru case par case). Recalculer une fenêtre ne donne donc pas le même résultat
   qu'un recalcul complet : une retouche locale déplacerait au rechargement des éléments loin de la retouche.
   Il faut un tirage **local** (voir D3).
2. Les passes globales (érosion, rivières, lacs) sont coûteuses et non locales. Elles ne sont **pas rejouées**
   sur une retouche : la couche d'édition s'applique après elles. C'est ce qui rend le direct possible.

---

## 2. Architecture

### 2.1 Carte 3D

**Principe : la carte 3D est le jeu lui-même, vu d'en haut.** Pas de second monde : la même scène, les
mêmes îles, l'eau, le château, le volcan, avec une caméra et quelques réglages propres à la carte. C'est ce
qui permet d'entrer sans chargement : les silhouettes (LOD2) de toutes les îles sont toujours en mémoire.

Nouveaux modules :

- `src/carte3d/trajet.js` (pur, testé) : trajectoire d'entrée et de sortie, bornes de la caméra, conversion
  des commandes en mouvement. État `{ cible: {x, z}, azimut, inclinaison, altitude }`.
- `src/carte3d/Carte3D.js` : machine à états `ferme → montee → carte → descente → ferme`, entrées, réglages du
  rendu, repères. Branché dans `Game.frame()` à la place de `rig.update` pendant qu'elle est ouverte.
- `src/carte3d/reperes.js` : repères en surimpression HTML (comme les étiquettes des PNJ), projetés chaque image.
- `src/render/shaders/brumeCarte.js` : brouillard de découverte dessiné à l'écran.

Caméra :

- **Montée** (1,6 s, courbe douce) : de la caméra de jeu exacte jusqu'à la vue d'oiseau au-dessus du joueur
  (altitude 900 m, inclinaison 55°, azimut de la caméra de jeu gardé pour ne pas désorienter). Position et
  visée interpolées séparément (visée d'abord, puis recul), champ de vision de 38° conservé.
- **Carte** : on tourne autour de la cible, on zoome de 60 m à 5 000 m d'altitude, on se déplace (vitesse
  proportionnelle à l'altitude). La caméra ne descend jamais sous le relief (`heightAt` + 25 m) et la cible
  reste dans l'emprise (`bounds` + 300 m).
  - Souris : glisser = déplacer, glisser avec le bouton droit = tourner, molette = zoom, double-clic = centrer.
  - Clavier : ZQSD déplacer, A / E tourner, + / − zoom, Espace = revenir au joueur, M ou Échap = fermer.
  - Manette : stick gauche déplacer, stick droit tourner, L2 / R2 zoom, ◯ fermer, △ Atelier (dev).
  - Tactile (APK) : un doigt déplace, deux doigts zooment et tournent.
- **Descente** : trajectoire inverse vers la caméra de jeu recalculée à ce moment, puis `rig.follow()`.

Rendu pendant la carte (réglages posés à l'entrée, rendus à la sortie, tous dans un seul objet pour ne rien
oublier) :

- point de référence des niveaux de détail = la cible de la caméra et non le joueur (`islands.update(dt, cible)`),
  plus de tuiles au mètre ni d'herbe au-dessus de 180 m d'altitude ; origine flottante recentrée sur la cible ;
- brume et flou lointain allégés selon l'altitude (sinon l'archipel serait noyé au-delà de 3 km) ;
- ombres : zone d'ombre élargie ou ombres coupées au-delà de 1 500 m (à mesurer) ;
- le monde est **en pause** (joueur, PNJ, faune, combat, heure figés), seuls l'eau, les nuages et le vent
  restent animés pour que l'image vive (voir D2).

Repères (portés depuis la carte 2D) : flèche du joueur et cône du regard, noms des 24 zones (pâles si non
découvertes), îles découvertes, lieux vus, ville et port, bateau, épingles, traces de trésor, cadre de la
limite du large, part de l'archipel découverte. Leur taille ne dépend pas de l'altitude ; ceux qui se
chevauchent s'effacent par priorité.

Brouillard de découverte : une texture de l'emprise à une case par 32 m (194 × 144, un octet par case), remplie
depuis `fog.js` à l'ouverture ; une passe à l'écran retrouve pour chaque pixel sa position au sol grâce à la
profondeur et pose dessus un voile de nuages couleur parchemin, au bord adouci par du bruit. Coût visé
< 0,3 ms.

La carte 2D n'est pas supprimée : elle reste l'onglet Carte du menu (Échap) et la carte de secours en qualité
« Bas » / APK si la 3D y est trop lourde (voir D1).

### 2.2 Couche d'édition : `src/world/terrain.json`

Même principe que `poses.json` : données hors sauvegarde, écrites par le serveur de dev, relues au démarrage
par import statique, **une couche par-dessus la génération**.

```jsonc
{
  "version": 1,
  "empreinte": "…",          // somme de contrôle de la couche : clé des caches de plans du Worker
  // relief au pinceau : décalages (m) sur un réseau du monde de 4 m, par carreaux de 64 × 64 cases (256 m)
  "relief": { "carreaux": { "12,-7": "<Float32 en base64>", … } },
  // formes posées : paramètres seulement, recalculées à chaque génération
  "formes": [ { "id": "f-1", "t": "mont", "x": 812, "z": -1490, "y": 12, "h": 140, "r": 220, "a": 1, "rot": 0.4, "graine": 91, "gardes": [[790, -1500, 6]] } ],
  // peinture des zones : indice dans "palette", même réseau de 4 m, carreaux de 64 × 64 (Uint8 en base64)
  "zones": { "palette": ["foret-des-souvenirs", "atelier-desert-1"], "carreaux": { … } },
  "nouvellesZones": [ { "id": "atelier-desert-1", "name": "…", "biome": "dunes", "foret": 0.05, … } ],
  // nouvelles terres : îles décrites directement en mètres (même format que les îles converties d'archipel.js)
  "terres": [ { "id": "terre-1", "name": "…", "zone": "…", "biome": "prairie", "x": …, "z": …, "r": …, "forme": { … } } ],
  // bord du monde (remplace ARCHIPEL.bounds s'il est présent)
  "bounds": { "minX": -3000, "maxX": 3600, "minZ": -3400, "maxZ": 1200 }
}
```

Ordre d'application, **fixe et documenté** (c'est ce qui rend le résultat déterministe) :

1. relief de base, érosion, rivières, lacs (inchangés) ; terrassements de `archipel.js` ;
2. **formes de la couche**, dans l'ordre de la liste : « ajout » (colline, chaîne, mont, volcan, dunes),
   « niveau » (plateau, piton : dessus à une altitude donnée), « creux » (cuvette) ;
3. **décalages du pinceau** ;
4. aplanissement des lieux posés (`applyStamps`) : le château et les lieux de `archipel.js` restent plats ;
5. zones (la peinture remplace la zone de la case), couleurs, relief fin, végétation (tirage local), herbe ;
6. sur le fil principal, terrassements du joueur (`state.terra`) et aplats des chemins, comme aujourd'hui.

Le pinceau (« monter », « creuser », « lisser », « aplanir ») n'écrit que des décalages : « lisser » et
« aplanir » calculent le décalage d'après le sol au moment du geste. Si l'on déplace ensuite une forme sous une
zone aplanie, celle-ci suit la forme (choix assumé, signalé dans l'interface).

Formes, telles que faites le 21/12/2026 (`world/edition/formesDonnees.js` : données et bornes ; `formes.js` : relief ;
`gameplay/creation/outilFormes.js` : outil) : le dessin d'une forme est un champ de 257 × 257 valeurs tiré par type et
par graine avec `reliefs()` de `gen/forme.js` (inchangée, seulement exportée : le relief des îles ne bouge pas), puis
étiré, tourné et posé. `y` est le sol sous le centre à la pose, `a` l'allonge (demi-longueur = r × a), `gardes` les
disques que la forme contourne en talus (objets posés, lieux, bords de l'eau, port). Tous les lecteurs de la couche
passent par `decalage()` : plan, sections de la mer, silhouettes, carte, aperçu.

Écriture : route `/__terrain` dans `FICHIERS_MONDE` (lecture, et écriture par **lots de carreaux** comme
`/__ciel` par îles), fichier exclu de la surveillance, mis en forme un carreau par ligne (diffs lisibles).
Écrit à la fin d'un geste, jamais pendant.

Le même module pur `src/world/edition/couche.js` (lecture, échantillonnage bilinéaire, pinceaux, carreaux,
empreinte) sert au Worker, au fil principal, à la carte 2D, à la minicarte et aux tests. Les fonctions
d'approximation qui ne lisent que le relief de base (`baseHeight` des silhouettes LOD2, de `sectionsOf`, de
`carteFond`, de la carte 2D) y ajoutent la couche, pour que tout le monde voie la même terre.

### 2.3 Régénération partielle

```
geste du pinceau ──► fil principal : couche mise à jour, aperçu immédiat (sommets déplacés en place)
        │                                   │
        └─ message « edition » (fenêtre, carreaux changés) ─► Worker
                                                               │ plan entier en cache (Grande Île)
                                                               │  1. H = H de base + formes + pinceau (fenêtre)
                                                               │  2. lieux aplanis, pentes, zones, couleurs,
                                                               │     végétation, herbe : fenêtre + marge 96 m
                                                               │  3. sections touchées retaillées (cropPlan)
                                                               │  4. LOD1 et LOD2 de ces sections refaits
        ◄─ « edition-faite » : plans et maillages des sections ┘
fil principal : remplacement des maillages, Surface reconstruite, tuiles de la fenêtre refaites,
herbe relue, obstacles et arbres mis à jour, fenêtre de profondeur (bateau) redemandée, carte 2D et
minicarte invalidées sur la fenêtre
```

- Le Worker garde, pour chaque plan, une copie du relief avant la couche (`Hbase`) : une fenêtre se recalcule
  toujours depuis la même base, donc annuler redonne exactement l'état d'avant.
- Les distances à l'eau et à la côte (`distanceField` de `zones.js`) sont recalculées sur la fenêtre avec une
  marge de 96 m, plus grande que tous les seuils qui les lisent (45 m au plus).
- Les gestes s'accumulent : si le Worker est occupé, les fenêtres en attente se fusionnent, une seule
  régénération part ensuite (jamais de file qui gonfle).
- Une île qui n'a pas de plan en mémoire (loin) n'est pas recalculée tout de suite : sa silhouette LOD2 suffit
  et son plan, demandé plus tard, lira la couche.
- Les sections d'une grande île qui n'existaient pas (carré de pure mer) sont créées si la couche y fait
  apparaître de la terre (`sectionsOf` lit la couche) ; leurs identifiants `île~i-j` ne changent pas.
- Ce qui ne se recalcule **pas** : érosion, tracé des rivières, lacs. Une rivière garde son niveau : monter
  le sol dessus creuse une gorge, creuser sous la mer fait entrer la mer. C'est écrit dans l'interface.

### 2.4 Outils de l'Atelier (mode Création)

Nouvel outil **6 · Monde** (`src/gameplay/creation/OutilMonde.js`, sur le modèle de `OutilCiel.js`), avec des
sous-outils :

| Sous-outil | Réglages | Ce qu'il écrit |
| --- | --- | --- |
| Relief | monter, creuser, lisser, aplanir (altitude prise au clic, ou saisie) ; rayon 4 à 300 m, force, douceur du bord | `relief.carreaux` |
| Formes | catalogue des 8 formes ; fantôme ; poignées ou curseurs hauteur, rayon, rotation (et largeur, cratère…) ; G déplacer, Suppr | `formes` |
| Zones | zones existantes et nouvelles (nom, biome : prairie, désert, pins, neige, volcan, tropical, champignons, atoll ; part de forêt, arbres) ; pinceau et gomme | `zones`, `nouvellesZones` |
| Terres | nouvelle île (contour à main levée ou cercle, biome, hauteur de base), puis sculptée au pinceau | `terres` |
| Bord du monde | quatre poignées sur le cadre de l'emprise | `bounds` |

- Visée : rayon lancé sur le relief (`pickGround` existant, au pas adapté à l'altitude) ; anneau du pinceau
  posé sur le sol, avec sa douceur ; la forme est un fantôme coloré.
- Historique : nouvelles opérations de `executer`, une entrée par geste (du clic au lâcher) :
  `{ t: 'relief', carreaux: [{ cle, avant, apres }] }` (cases touchées seulement, compressées avec
  `CompressionStream`, API du navigateur, sans dépendance), `{ t: 'forme', id, avant, apres }`,
  `{ t: 'zones', … }`, `{ t: 'terre', id, avant, apres }`, `{ t: 'bornes', avant, apres }`.
  Le relief pèse lourd : l'historique de terrain a un plafond en octets (3 Mo dans `sessionStorage`), les pas
  les plus anciens tombent d'abord.
- Objets posés sous un geste : voir 2.7.

### 2.5 Passage carte → Création

- Dans la carte 3D (dev seulement), bouton « Atelier » et touche K : on entre en Création **sans quitter la vue**
  (`creation.vue = 'carte'`) ; l'outil Monde est choisi, la caméra garde ses commandes de carte (souris sur le
  relief : le pinceau, glisser droit : tourner, molette : zoom).
- Dans la Création, une bascule « Vue carte / Vol libre » ; le vol libre existant ne change pas.
- En sortant de la Création depuis la carte, on revient à la carte ; en fermant la carte, on redescend sur le
  joueur, reposé au sol à sa place (comme aujourd'hui en sortant de la Création).
- Les règles d'entrée de la Création restent : sauvegarde d'abord, `skipSave` verrouillé, découvertes coupées.

### 2.6 Agrandir le monde

Fait le 21/12/2026, avant les formes et les zones (demande : « rajouter du terrain dans l'eau à énorme
échelle »). La première idée (une île par terre nouvelle, à 70 m des autres) est abandonnée : elle interdisait
de souder une terre à une île existante.

- **Peindre de la terre** (modes Terre et Mer, pinceau de 60 m à 2 km de rayon). La couche `terres` garde, tous
  les 16 m, la distance signée à la côte et la nature du sol (biome, force du relief), par carreaux de 1 024 m
  (`world/edition/terres.js`). Les anciens `terrain.json` sans `terres` se lisent toujours.
- **Une seule île virtuelle, `mer`** (`gen/mer.js`), découpée en sections de 512 m créées là où il y a de la
  terre. Le moteur garde le sol le plus haut : la terre neuve se soude aux îles sans toucher à leurs plans.
- **Bord du monde** : `ARCHIPEL.bounds` suit la terre (`majEmprise`, 300 m de marge) ; la brume du large, la
  limite des bateaux et `fogTotal()` suivent.
- **Port** : gardé libre par une zone protégée de 70 m.
- **Pas encore fait** : la carte 2D du menu ne dessine pas les terres nouvelles ; ni rivières ni érosion dessus.

### 2.7 Objets posés quand le sol change

| Objet | Comportement proposé |
| --- | --- |
| Lieux de `archipel.js` (château, moulins…) | Aplanis après la couche : ils ne bougent pas. Le pinceau a un poids nul sur leur plate-forme et leur talus (anneau rouge dans l'aperçu). |
| Poses de `poses.json` (hauteur absolue) | Protégées par défaut de la même façon (empreinte de la pose + 2 m). Case « Recaler les poses » : la pose suit le sol sous son centre (op d'historique). Toute pose dont le sol a bougé de plus de 0,3 m est **listée** dans le panneau. |
| Chemins | Suivent le sol (aplat recalculé sur la fenêtre, `majAplat`). |
| Bourgs (PNJ) | Les habitants marchent sur le sol ; un bourg dont le centre finit sous l'eau ou sur une pente > 0,4 est signalé. |
| Troupeaux | Signalés s'ils finissent sous l'eau ou sur une pente > 0,22 (règle du test des troupeaux). |
| Îles du ciel, navire volant | Sans sol : rien. |
| Joueur | Reposé au sol en sortant de la Création (existant) et au chargement d'une partie. |

### 2.8 Sauvegardes

- `GEN_VERSION` ne change pas : aucune sauvegarde n'est remise à zéro.
- Brouillard : coordonnées absolues, inchangé ; seul le pourcentage découvert suit l'emprise.
- `state.terra` (terrassements du joueur) s'ajoute toujours par-dessus.
- Récoltes et éléments retirés : rangés par identifiant ; dans une fenêtre régénérée, les éléments changent
  et une récolte ancienne de cette fenêtre est ignorée (sans erreur). Test dédié.
- Le cache des plans du Worker prend l'empreinte de la couche dans sa clé.

---

## 3. Risques

| Risque | Effet | Parade | Mesure |
| --- | --- | --- | --- |
| Carte : trop de géométrie vue d'en haut | Saccades sur M2 8 Go | Niveaux suivant la cible ; LOD2 au loin ; pas d'herbe ni de tuiles en altitude ; ombres réglées | ms par image en Haut sur 5 vues fixes ; plafond 16,7 ms, visé 12 ms |
| Carte : chargement pendant la montée | Trous, apparitions | Les LOD2 sont toujours là ; la montée laisse 1,6 s pour que les LOD1 visés arrivent ; budget 4 ms/image tenu | images > 33 ms pendant la montée : 0 visé |
| Brume, flou, origine flottante pensés pour le sol | Image noyée, tremblements à 5 km | Réglages de carte en un seul objet ; origine recentrée sur la cible | captures + `__ile.U.uWorldOffset` |
| Régénération qui bloque le jeu | Saccade à chaque geste | Tout dans le Worker ; aperçu immédiat léger ; fusion des fenêtres ; remplacement des maillages dans le budget des travaux | durée Worker par geste, images > 25 ms pendant un geste |
| Raccords de sections | Marches ou fentes au bord d'une section retouchée | Fenêtre recalculée dans le plan entier puis retaillée (même chemin que la génération) ; test des raccords étendu aux sections retouchées | `raccords-grande-ile.test.js` |
| Direct ≠ rechargement | Le monde change au rechargement | Ordre d'application fixe ; tirage local de la végétation ; test « fenêtre recalculée = plan complet » au bit près | test de déterminisme |
| Découpage de `reliefs()` | Monde d'origine modifié sans le vouloir | Empreinte des hauteurs de base de toutes les îles avant / après | test d'empreinte |
| Végétation au tirage local (D3) | Une fois, le décor naturel change de place partout | Décision de l'utilisateur ; densités vérifiées par zone | test des densités, captures avant / après |
| Taille de `terrain.json` et de l'historique | Fichier lourd, `sessionStorage` plein | Carreaux seulement là où l'on a retouché ; base64 ; historique plafonné en octets, compressé | taille du fichier ; 30 gestes simulés |
| Objets posés en l'air ou enterrés | Bâtiments flottants | Protection par défaut, liste des objets touchés, recalage optionnel | test : pose protégée, pose recalée |
| Palette d'herbe par tuile (deux biomes au plus par tuile de 64 m) | Raccord net si trois zones se touchent dans une tuile | Accepté au début ; signalé ; amélioration éventuelle plus tard | captures d'un carrefour de trois zones |
| Rivières et lacs figés | Rivière qui coule en gorge, eau qui ne remplit pas un creux | Écrit dans l'interface ; régénération complète d'une île en option (bouton, quelques secondes, dans le Worker) | — |
| Grille d'une île trop petite pour une extension | Terre coupée net | Message et nouvelle terre proposée ; agrandir la grille changerait les identifiants des sections : écarté | — |
| Travail non commité déjà présent dans les mêmes fichiers (`Game.js`, `IslandManager.js`, `Creation.js`…) | Mélange de chantiers | Ajouts dans des modules nouveaux autant que possible ; liste exacte des fichiers touchés à chaque arrêt | `git diff --stat` par étape |

---

## 4. Étapes

Avant l'étape 1 : relever l'état de `npm test` (échecs déjà connus : `echarpe-sac`, `empreintes`, `interieurs`
BAT-025, `models`, `ile-verte` ; `herbe` sous charge) pour comparer ensuite. Tests en jeu : serveur unique
(`ile`, port 5174), `__ile.game.skipSave = true` avant toute téléportation et après chaque rechargement.

### Étape 1 : la carte 3D seule

1. `carte3d/trajet.js` (pur) et ses tests.
2. `Carte3D.js` : machine à états, montée et descente, commandes (souris, clavier, manette), pause du monde.
3. Réglages du rendu en carte (niveaux suivant la cible, brume, flou, ombres, herbe, origine).
4. Repères et brouillard de découverte.
5. M ouvre la carte 3D ; la carte 2D reste dans le menu Échap.

Vérifications :

- Tests : `tests/carte3d.test.js` (trajectoire continue, retour exact à la caméra de départ, bornes d'altitude
  et d'emprise, caméra jamais sous le relief, commandes) ; suite complète.
- Captures en jeu : départ, mi-montée, vue d'oiseau de l'archipel entier, survol bas du château, du volcan,
  d'une zone non découverte (brouillard), retour au joueur.
- Mesures : ms par image (médiane, p95, max) en Haut sur les vues d'oiseau, images > 33 ms pendant la montée,
  mémoire GPU avant / après, rien dans la console.

**ARRÊT : captures, mesures et tests montrés ; accord attendu.**

### Étape 2 : premier outil de relief en direct (monter, creuser)

1. `world/edition/couche.js` (pur) : format, carreaux, pinceau, empreinte ; route `/__terrain` ; lecture au
   démarrage ; branchement dans `buildPlan` (ordre du 2.2).
2. Tirage local de la végétation (selon D3) et test « fenêtre = plan complet ».
3. Worker : message `edition`, `Hbase`, passes locales, sections retaillées, LOD1 et LOD2 refaits.
4. Fil principal : aperçu immédiat, remplacement, `heightAt`, `navigation.js` (fenêtre de profondeur), carte
   3D, minicarte.
5. `OutilMonde.js` (sous-outil Relief : monter, creuser), accès depuis la carte, historique Ctrl+Z /
   Ctrl+Maj+Z, protection des objets posés et liste des objets touchés.

Vérifications :

- Tests : couche (lecture, écriture, carreaux, empreinte) ; déterminisme (plan avec couche = fenêtre
  recalculée, au bit près) ; annuler = état d'origine au bit près ; raccords des sections retouchées ; sol
  physique = maillage rendu sur la fenêtre ; poses protégées ; sauvegarde ancienne relue sans perte ;
  suite complète.
- Captures en jeu : colline montée et trou creusé, vus de la carte et à pied (le joueur marche dessus) ;
  bateau sur une côte creusée ; après Ctrl+Z ; après rechargement de la page.
- Mesures : délai entre le geste et l'aperçu (même image visée), délai jusqu'au résultat final (< 200 ms
  visé pour un rayon de 40 m), durée Worker par geste, images > 25 ms pendant un geste continu de 10 s,
  taille de `terrain.json`.

**ARRÊT : accord attendu.**

### Étape 3 : le reste de l'Atelier, un arrêt par sous-étape

- **3a. Lisser, aplanir** (fait le 21/12/2026 : `world/edition/pinceaux.js`, `tests/atelier-pinceaux.test.js`), réglages de douceur. Tests des deux pinceaux ; captures ; mêmes mesures.
- **3b. Formes** (faite le 21/12/2026, validation attendue : `tests/atelier-formes.test.js`) : montagne, chaîne, colline, plateau, cuvette, volcan, piton, dunes, réglées en direct.
  Découpage de `reliefs()` d'abord, avec le test d'empreinte des hauteurs de base. Tests par forme (hauteur,
  rayon, rotation, déplacement, annulation) ; captures de chaque forme ; durée d'une régénération pendant
  qu'on tire un curseur.
- **3c. Zones et biomes** : peinture, nouvelles zones, bandeau d'entrée, carte et minicarte, herbe, végétation.
  Tests (zone sous un point, densités, palettes) ; captures des six biomes demandés et d'un carrefour de
  trois zones.
- **3d. Agrandir le monde** (avancée, faite avant 3a, voir 2.6) : extension de côte, nouvelle terre (ajout à chaud), bord du monde. Tests
  (chenaux, sections créées, brouillard et sauvegardes, `worldLimit`) ; captures d'une île née dans la mer,
  à pied et en bateau ; mesures de la régénération d'une nouvelle terre.

**ARRÊT après chacune.**

### Étape 4 : livraison

Suite complète, revue (`archipel-critique` sur les captures, `locomotion-physique` sur le sol retouché),
`LIVRAISONS.md` (domaine « Carte 3D et Atelier du monde » et « État courant »), graphe (`/graphify src
--update`), puis question du commit.

---

## 5. Décisions à prendre (avec ma proposition)

- **D1. Carte 2D** : gardée comme onglet Carte du menu Échap et carte de secours en qualité « Bas » / APK.
- **D2. Pendant la carte** : le monde est en pause (joueur, PNJ, faune, heure), seules l'eau et les nuages
  bougent.
- **D3. Végétation** : passer à un tirage par blocs de 64 m (graine = île + bloc). Conséquence : une seule
  fois, rochers, fougères et autres éléments du décor naturel changent de place dans tout le monde (densités
  identiques ; les arbres et buissons générés sont déjà retirés). Sans cela, le direct et le rechargement ne
  donneraient pas le même monde.
- **D4. Accès à l'Atelier** : en dev seulement, comme le mode Création.
- **D5. Objets posés** : protégés par défaut (le pinceau ne les touche pas), recalage au choix, liste des
  objets touchés.

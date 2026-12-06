# Audit graphique : pourquoi l'Archipel n'a pas le niveau des références (06/12/2026)

Demande de l'utilisateur : comprendre, preuves à l'appui, pourquoi le jeu n'atteint pas le niveau de
graphisme et de détail de quatre captures d'un jeu du commerce (village, intérieur du bureau, grange de nuit
en combat, ponton), puis dire quoi faire.

Pièces : références copiées dans `docs/direction/references/audit-1206-ref-01…04.jpg` ; captures du jeu par
le banc de rendu (série `audit-1206`, `captures/banc/audit-1206/`, 1600 × 900, qualité Haut, style
réaliste) ; planche côte à côte `docs/direction/references/audit-1206-planche.jpg`. Ces fichiers ne sont pas
versionnés.

## Verdict en une phrase

L'écart ne vient pas d'un réglage manquant mais de **quatre couches absentes en même temps** : (1) des
valeurs fausses (l'image est deux fois trop claire et n'a pas de noirs), (2) aucune lumière indirecte ni
occlusion, (3) aucune lumière locale, (4) des modèles et des matières faits en primitives et en couleurs
unies là où les références ont des modèles sculptés et texturés à la main. Les deux premières se corrigent
en quelques jours, la troisième en une semaine. La quatrième demande une vraie chaîne de production
d'assets : c'est le plus gros écart et le plus cher. Et rien de tout cela n'a de place tant que l'image
coûte 45 ms.

## 1. Ce qui fait la qualité des références

Les quatre images viennent d'un moteur PC/console (rendu de type Unreal Engine 5 : illumination globale
temps réel, ombres virtuelles, géométrie très dense, anticrénelage temporel), produites par une équipe
d'artistes. Le style : personnages trapus « jouet », mais **matières et lumière réalistes**, l'effet
« diorama ».

| Couche | Ce qu'on voit dans les références |
| --- | --- |
| Valeurs | Médiane sombre (0,19 à 0,41), vrais noirs dans les creux, hautes lumières réservées au soleil et aux lampes. |
| Lumière indirecte | La lumière rebondit : le sol chaud éclaire le dessous des toits, les murs se teintent entre eux. L'occlusion assombrit chaque creux (joints de pierre, dessous des auvents, entre les livres, pieds des personnages). |
| Lumières locales | Image 2 : la lampe de bureau et la lanterne éclairent les visages, les livres et le mur, avec des ombres. Image 3 : torches et feu font des flaques chaudes dans une grange noire, et des ombres longues. Image 4 : lanternes allumées en plein jour, avec un léger halo. |
| Matières | Tout est texturé et vieilli : bois veiné, fendu, aux arêtes usées ; pierres irrégulières avec des joints creux ; laine tricotée, cuir cousu avec des boucles de métal, toile déchirée ; ardoises une à une ; mousse dans les joints du pavé. |
| Géométrie | Arêtes biseautées partout (le biseau accroche la lumière), pierres et tuiles en volume, accessoires en dizaines de milliers de triangles, cheveux en mèches sculptées, plis dans les vêtements. |
| Mise en scène | Lieux serrés et cadrés (rue, place, ponton, pièce) : la falaise ou le mur ferme le fond. Densité narrative (caisses, pots, bannières, enseignes, affiches, bateau). Caméra basse, à hauteur d'épaule. |
| Post-traitement | Halo (bloom) sur les lampes, profondeur de champ douce en dialogue, effets de combat lumineux (traînée d'épée, étincelles, poussière), eau avec réfraction, profondeur et reflets. |

## 2. Ce que montre le jeu, mesuré

### Valeurs de l'image (même méthode pour les deux séries, image ramenée en 1600 × 900)

| Image | p1 | médiane | p99 | pixels < 0,1 | contraste local | haute fréquence | saturation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Réf. village | 0,09 | 0,32 | 0,87 | 1,8 % | 0,060 | 5,2 % | 0,26 |
| Réf. intérieur | 0,03 | 0,19 | 0,83 | 16,5 % | 0,040 | 7,2 % | 0,56 |
| Réf. grange de nuit | 0,03 | 0,21 | 0,77 | 20,3 % | 0,034 | 3,9 % | 0,58 |
| Réf. ponton | 0,11 | 0,41 | 0,91 | 0,5 % | 0,069 | 5,7 % | 0,34 |
| Jeu : gameplay | 0,19 | **0,77** | 0,81 | 0,1 % | 0,042 | 14,7 % | 0,17 |
| Jeu : personnage | 0,12 | **0,66** | 0,83 | 0,8 % | 0,041 | 5,4 % | 0,37 |
| Jeu : face-soleil | 0,20 | **0,76** | 0,80 | 0,0 % | 0,027 | 13,4 % | 0,22 |
| Jeu : forêt | 0,11 | **0,69** | 0,81 | 0,7 % | 0,080 | 14,4 % | 0,37 |
| Jeu : nuit | 0,12 | 0,46 | 0,77 | 0,2 % | 0,051 | 8,8 % | 0,58 |
| Jeu : coucher | 0,17 | 0,60 | 0,77 | 0,0 % | 0,015 | 1,4 % | 0,36 |

Lecture :

- **La médiane du jeu est deux fois trop haute** (0,66 à 0,77 contre 0,19 à 0,41) et touche presque le
  p99 : toute l'image est tassée dans l'épaule du tonemapping. Le sol et l'herbe sortent presque blancs
  (captures gameplay et personnage). **La nuit du jeu (0,46) est plus claire que le village des références
  en plein jour (0,32).**
- **Pas de noirs** : p1 de 0,11 à 0,20 contre 0,03 à 0,11, et presque aucun pixel sous 0,1. Sans valeurs
  sombres, il n'y a ni volume ni profondeur.
- **La haute fréquence du jeu (14 %) est du bruit, pas du détail** : brins d'herbe clairs sur un sol clair,
  feuillage en taches. Celle des références (4 à 7 %) est structurée : joints, veines, arêtes.
- **Saturation trop basse le jour** (0,17 à 0,22 contre 0,26 à 0,34) : délavée par l'exposition et la
  brume presque blanche (`uFogColor` #d9eff2 dès 170 m).

### Coût GPU (banc, qualité Haut, cadrage gameplay, cette machine)

| Poste | Mesure | Budget du banc |
| --- | --- | --- |
| Image entière | **45,5 ms** (≈ 22 images/s) | 12 ms |
| G-buffer (scène) | **25,4 ms** | 8,5 ms |
| Ombres | **12,7 ms** | 1,5 ms |
| Composition | 0,16 ms | — |

Le jeu dépasse déjà son budget de près de quatre fois **avant** toute occlusion, lumière locale, halo ou
profondeur de champ. C'est le verrou de tout le reste.

## 3. Les causes, classées par effet sur l'image

| # | Écart | Cause dans le code | Effet | Coût de la correction |
| --- | --- | --- | --- | --- |
| 1 | Image trop claire, sans noirs | Palettes pastel peintes pour le style toon (albédos très clairs) éclairées par une lumière physique : soleil 2,4 (`src/render/Pipeline.js:17`), ciel 0,45 × 1,55, brume presque blanche ; l'exposition seule ne suffit pas, ce sont les **albédos** qui sont faux (un mur, un sol ou de l'herbe réels réfléchissent 10 à 40 %, pas 70 à 85 %) | Très fort : c'est ce qui fait « jeu mobile délavé » au premier regard | **Faible** (1 à 2 jours) : étalonner les palettes de sol, d'herbe et de murs, puis la brume, au banc |
| 2 | Pas de lumière indirecte ni d'occlusion | L'ambiant est un dégradé ciel/sol identique partout (`src/render/shaders/chunks.js:348-352`), avec une visibilité grossière (0,65 à 1 selon l'ombre) ; aucune occlusion ambiante, ni à l'écran ni cuite dans les sommets | Fort : les objets « flottent », aucun contact au sol, aucun creux | Moyen : occlusion cuite par sommet dans `builder.js` (gratuite à l'exécution, marche sur téléphone) **et** occlusion à l'écran (GTAO en demi-résolution, environ 1 à 2 ms) |
| 3 | Aucune lumière locale | Aucune `PointLight` ni `SpotLight` dans `src/` : les lanternes sont des couleurs émissives et des halos additifs (`src/render/shaders/materials.js:1567`) qui n'éclairent ni les murs, ni le sol, ni les personnages | Fort la nuit et en intérieur (références 2 et 3 impossibles aujourd'hui) | Moyen : 16 à 32 lumières sans ombre, les plus proches, dans `eclaire` ; une lumière ombrée pour un intérieur ; halo HDR |
| 4 | Matières unies | Photos CC0 (6 couches, `src/render/textures.js`) branchées sur **2 modèles seulement** (les manoirs BAT-024 et BAT-025, avec `matieres: true` dans `src/models/kit/materials.js`) ; tout le reste est en couleurs de sommets unies, sans relief ni rugosité propres | Fort de près : bois, pierre, tissu, cuir et métal se ressemblent tous | Moyen et continu : étendre les matières à tous les bâtiments et au sol, passer à 16 couches (pavé, terre, planches, toile, cuir, laine…), user les arêtes et salir le pied des murs |
| 5 | Modèles en primitives | Modèles écrits en code (boîtes, cylindres fusionnés), arêtes vives ; plafonds de 4 000 triangles par bâtiment et de 9 000 par personnage (`docs/DA.md` §8) ; personnage sans texture, cheveux en cônes | **Le plus fort de près**, et la différence de métier la plus nette avec les références | **Élevé** : une chaîne d'assets (sculpture et textures cuites, en GLB ; le chargeur existe déjà, `public/modeles/cheval.glb`) ; budgets de 20 000 à 60 000 triangles par bâtiment avec version allégée, à accorder |
| 6 | Monde dilué | Plaines ouvertes de 6 × 4 km et objets épars (gameplay : 47 % de l'image en herbe) ; caméra haute | Fort en vue de jeu : rien à regarder | Moyen : un bourg vitrine serré et cadré (rue, place, ponton) d'abord, le reste ensuite ; caméra plus basse dans les bourgs |
| 7 | Post-traitement minimal | Composition réaliste (`src/render/shaders/post.js`, `COMPOSITE_REEL_FRAG`) : tonemapping, rayons de l'astre et vignette seulement. Pas de halo, pas de profondeur de champ ; eau sans réfraction | Moyen | Faible à moyen : halo HDR (environ 0,5 ms), profondeur de champ en dialogue, eau (profondeur, réfraction, écume) |
| 8 | Performance | G-buffer à 25 ms (probablement le surcoût de l'herbe dessinée plusieurs fois au même pixel et un shader matériau unique de 1 600 lignes), ombres recalculées à chaque image en Haut | Bloquant pour 2, 3 et 7 | Moyen : profiler par poste avec le banc, viser 16 ms en Haut |

## 4. Le plafond, honnêtement

Les références tournent sur un moteur à illumination globale temps réel et à géométrie virtualisée, et ont
été faites par une équipe d'artistes. Le jeu tourne en WebGL2 (Three.js) et vise aussi un téléphone
Android (APK). Sans changer de plateforme :

- **atteignable** : valeurs justes, occlusion, lumières locales, halo, matières texturées partout, bourgs
  denses, eau crédible ; c'est l'essentiel de l'**impression** que donnent les références ;
- **approchable seulement** : illumination globale (par des sondes ou de l'occlusion cuite, pas en temps
  réel), densité de géométrie (par des versions allégées et des textures de relief) ;
- **hors de portée** sans équipe ni outils de sculpture : le niveau de modelage des personnages et des
  accessoires des références. Il faut une source d'assets (Blender, génération par IA de type Meshy,
  bibliothèques CC0) ; c'est la décision restée ouverte depuis la suppression de la Forge (05/12).

## 5. Plan, dans l'ordre (gain / coût)

Chaque étape passe par le banc (`docs/RENDU.md`), avec une planche avant/après, et ses portes.

| Phase | Contenu | Durée | Critère de sortie |
| --- | --- | --- | --- |
| 0. Valeurs | Albédos réels des sols, de l'herbe et des murs ; brume moins blanche ; exposition | 1 à 2 j | Médiane de jour entre 0,30 et 0,45, p1 ≤ 0,08, au moins 1 % de pixels sous 0,1, saturation ≥ 0,25 |
| 1. Performance | Profil par poste : surcoût de l'herbe, coût du shader, cascades d'ombre | 2 à 4 j | ≤ 16 ms en Haut sur gameplay, ombres ≤ 4 ms |
| 2. Lumière indirecte | Occlusion cuite par sommet (`builder.js`) + GTAO à l'écran + ombre de contact sous les personnages | 3 à 5 j | Contact au sol visible, creux sombres ; ≤ 2 ms |
| 3. Lumières locales | 16 à 32 lumières sans ombre (lanternes, fenêtres, feux), une lumière ombrée en intérieur, halo HDR | 3 à 5 j | Nuit et intérieur éclairés par leurs lampes ; ≤ 2 ms |
| 4. Matières | Matières photo sur tous les bâtiments et le sol, 16 couches, usure des arêtes, saleté au pied | continu | Bois, pierre, tissu et métal reconnaissables à 3 m |
| 5. Assets | **Décision de l'utilisateur** : source des assets (Blender, génération, CC0), cible (téléphone ou PC), budgets. Puis un bâtiment pilote et un personnage pilote en GLB texturé | à décider | Un pilote au niveau des références, de près |
| 6. Mise en scène | Un bourg vitrine dense et cadré, caméra basse, profondeur de champ en dialogue, eau | 1 à 2 sem. | Une capture du bourg qui tient la comparaison avec la référence 1 |

Les phases 0 à 3 améliorent **tout** le jeu d'un coup (chaque modèle en profite) pour environ deux
semaines de travail ; la phase 5 ne paie que modèle par modèle. D'où l'ordre. La demande en cours (« fondre
les lumières », occlusion et halo) correspond aux phases 2 et 3 ; elle ne vaut qu'après les phases 0 et 1.

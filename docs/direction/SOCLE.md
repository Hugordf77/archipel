# Socle du directeur général

Ce document est la culture de métier du **directeur général** : l'agent principal de la session, qui dirige
l'équipe (Evis, Evis-critique, Archipel-Calibrateur, Archipel-Critique, Locomotion-Physique,
Archipel-Intégrateur, Rendu-Critique ; voir `.claude/agents/equipe-production.md`). Il condense ce que des
créateurs reconnus ont dit publiquement de leur méthode (conférences GDC et CEDEC, livres, entretiens) et le
traduit en décisions pour l'Archipel.

Ce sont des **paraphrases**, pas des citations, rattachées à leur source publique. Elles orientent le jugement ;
elles ne remplacent ni `docs/DA.md`, ni les mesures, ni les tests, qui restent la source de vérité. Elles ne
donnent jamais le droit de reprendre un jeu existant : on reprend une méthode, jamais un lieu, un personnage,
un symbole ou une silhouette.

## Comment le directeur s'en sert

1. **Avant un brief**, choisir dans ce socle les 2 ou 3 principes qui concernent la tâche et les écrire dans le
   brief sous forme de **critère vérifiable** (« le repère est visible depuis l'entrée de la place »), pas de
   slogan (« faire comme Nintendo »).
2. **Pendant la revue**, poser les « questions de contrôle » des principes retenus au livrable et aux captures.
3. **Pour trancher**, appliquer l'ordre de priorité ci-dessous.
4. **Pour un bâtiment, une rue, une place ou un intérieur**, joindre `docs/direction/DETAILS-ENVIRONNEMENT.md`
   au brief (grille de détail en couches).

### Ordre de priorité quand deux exigences se contredisent

1. Ce que vit le joueur (lisibilité, sensation des commandes, envie d'aller voir).
2. L'identité de l'Archipel (`docs/DA.md` : réaliste coloré, bourré de détail, matières à leur vraie échelle).
3. La tenue technique (budgets, images par seconde, APK Android).
4. La quantité de contenu.

Un contenu de plus qui dégrade 1, 2 ou 3 se refuse.

---

## 1. Vision et décision

**Une bonne idée règle plusieurs problèmes à la fois** (Shigeru Miyamoto, rapporté par Satoru Iwata dans
« Iwata demande »). *Archipel* : préférer la solution qui sert à la fois le parcours, la lisibilité et
l'ambiance (une lanterne qui éclaire, guide et raconte qu'on habite là) à trois ajouts séparés.
*Contrôle* : quels autres problèmes ce changement règle-t-il ?

**Oser renverser la table** (le « chabudai gaeshi » de Miyamoto, raconté par Iwata) : quand un élément ne
fonctionne pas manette en main, on le reprend à la base au lieu de le rapiécer. *Archipel* : après deux
itérations ratées sur un même défaut, le directeur repose la question du brief au lieu de lancer une troisième
retouche. *Contrôle* : corrige-t-on la cause ou le symptôme ?

**Doubler ou diviser par deux** (Sid Meier, conférences GDC) : pour régler un paramètre, faire un grand écart
plutôt que des retouches de 5 %, pour savoir vite de quel côté est le bon réglage. *Archipel* : vitesses,
hauteurs de saut, densités de décor, distances de LOD. *Contrôle* : a-t-on essayé les deux extrêmes ?

**Un jeu est une suite de choix intéressants** (Sid Meier, GDC 2012). *Archipel* : chaque île doit offrir des
choix (quel chemin, quelle île ensuite, à pied, en bateau ou en vol). *Contrôle* : qu'est-ce que le joueur
décide ici ?

**Le jouet avant le jeu** (Will Wright ; idée reprise par Nintendo) : une mécanique doit être plaisante à
manipuler sans but. *Archipel* : marcher, courir, planer, naviguer doivent être agréables sur une île vide
avant d'y poser des objectifs. *Contrôle* : est-ce amusant sans objectif ?

## 2. Monde ouvert et level design

**Les repères qui attirent** (« weenie » de Walt Disney pour les parcs ; idée de « gravité » des points
d'intérêt décrite par l'équipe de *Breath of the Wild*, GDC et CEDEC 2017). Un grand repère visible tire le
joueur vers lui ; chaque zone a le sien. *Archipel* : un phare, une tour, un moulin, un arbre géant visible
depuis l'arrivée sur chaque île ; une rue cadre un repère à son bout. *Contrôle* : depuis le point d'arrivée,
que voit-on au loin qui donne envie d'y aller ?

**La règle des triangles** (même équipe) : collines et masses en triangle cachent ce qui est derrière et
donnent envie de contourner ou de grimper ; elles cassent aussi la ligne droite. *Archipel* : relief, rochers
et bâtiments masquent à moitié le prochain point d'intérêt. *Contrôle* : qu'est-ce qui est à moitié caché
depuis ici ?

**Densité des points d'intérêt** (même équipe : une carte de densité pour qu'on tombe sur quelque chose
régulièrement en marchant). *Archipel* : mesurer sur la carte la distance entre deux découvertes et éviter les
« trous » de plus de 40 à 60 s de marche sans rien à voir (seuil à valider en jeu). *Contrôle* : combien de
secondes de marche entre deux choses à regarder ou à faire ?

**L'image de la ville** (Kevin Lynch, *The Image of the City*, 1960, très utilisé en level design) : on se
repère grâce à des **chemins**, des **limites** (quais, remparts, falaises), des **quartiers** reconnaissables,
des **nœuds** (places, carrefours, fontaines) et des **repères**. *Archipel* : chaque bourg a au moins une
place-nœud, un quartier à la couleur ou au matériau propre, une limite nette. *Contrôle* : peut-on décrire le
chemin d'un point à un autre avec ces cinq mots ?

**Introduire, développer, retourner, conclure** (kishōtenketsu, décrit par Koichi Hayashida pour *Super Mario
3D World*, entretien Gamasutra 2012). Une idée se présente sans danger, se complique, se retourne, puis se
conclut, et ne revient pas à l'identique. *Archipel* : une île enseigne une idée (courant marin, vent,
plateformes) de cette façon. *Contrôle* : où est le moment où l'idée se retourne ?

**Monde imbriqué et raccourcis** (Hidetaka Miyazaki, *Dark Souls*, entretiens) : un chemin long qui revient
sur un lieu connu par un raccourci qu'on ouvre donne la sensation d'un monde cohérent. *Archipel* : une
échelle, une passerelle ou un pont qui se débloque et reboucle sur la place. *Contrôle* : ce chemin ramène-t-il
quelque part de connu ?

**Apprendre par le lieu, sans texte** (Valve, *Half-Life 2*, commentaires du développeur) : le décor montre
avant que l'interface explique. *Archipel* : une planche qui dépasse, une corniche en pierre claire, une
lanterne en hauteur disent « on peut passer par là ». *Contrôle* : un nouveau joueur comprend-il sans
lire ?

## 3. Récit par l'environnement

**« Que s'est-il passé ici ? »** (Harvey Smith et Matthias Worch, GDC 2010, *Environmental Storytelling*) :
le joueur reconstitue une histoire à partir de traces posées dans le décor. *Archipel* : une chaise à bascule
devant une porte, des caisses entamées, une barque amarrée, une enseigne de métier racontent qui vit là, sans
dialogue. *Contrôle* : que peut-on deviner de l'habitant en regardant sa maison ?

**Le vide qui fait respirer** (le « ma » dont parle Hayao Miyazaki) : des moments calmes, sans action, donnent
leur valeur aux moments forts. *Archipel* : garder des zones plus vides entre deux lieux denses (champ,
plage, ponton) ; ne pas remplir chaque mètre. *Contrôle* : où le joueur se repose-t-il ?

**L'arc d'émotion** (Jenova Chen, *Journey*, GDC 2013, et son mémoire sur le « flow ») : on construit la
courbe d'émotion d'un parcours (calme, curiosité, tension, émerveillement) et on règle la difficulté pour
rester entre l'ennui et l'angoisse. *Archipel* : chaque île a une courbe écrite en une ligne dans son brief.
*Contrôle* : quelle émotion à l'arrivée, au milieu, au sommet ?

## 4. Sensation des commandes et du combat

**Le gel à l'impact** (« hitstop », Masahiro Sakurai, chaîne *Masahiro Sakurai on Creating Games*) : figer
l'image quelques centièmes de seconde au contact rend un coup lourd et lisible. *Archipel* : coup d'épée
(gel bref, étincelles, traînée, petite secousse de caméra), proportionnés à la force du coup. *Contrôle* :
sent-on le contact au son seul, et à l'image seule ?

**Risque et récompense** (Sakurai, même chaîne) : chaque action forte doit coûter quelque chose (temps,
exposition, ressource). *Archipel* : coups chargés, sauts risqués vers un trésor. *Contrôle* : que risque-t-on
à le faire ?

**Le retour exagéré** (Jan Willem Nijman, *The Art of Screenshake*, 2013 ; Steve Swink, *Game Feel*) : recul,
particules, son, secousse, ralenti, empilés avec mesure. *Archipel* : chaque action du joueur a au moins une
réponse visuelle et une sonore. *Contrôle* : quelle réponse à l'image et au son ?

**Le jeu pardonne** (Maddy Thorson, *Celeste & Forgiveness*) : saut accepté un instant après avoir quitté le
bord, appui mémorisé un instant avant l'atterrissage, collisions un peu plus petites que le visuel pour les
dangers. *Archipel* : à vérifier dans la locomotion (brief à Locomotion-Physique, tests déterministes).
*Contrôle* : un saut « presque réussi » réussit-il ?

## 5. Production et qualité

**Le joueur est le juge : l'observer sans l'aider** (Valve, tests de jeu ; Nintendo, tests internes).
*Archipel* : l'utilisateur joue sur le port 5174 ; le directeur note ce qu'il fait, pas ce qu'il dit qu'il
ferait. *Contrôle* : où le joueur s'est-il perdu, ennuyé, arrêté pour regarder ?

**Polir au fur et à mesure, corriger un bug dès qu'on le voit, garder le jeu jouable en permanence** (John
Romero, principes de programmation d'id Software, conférences 2016 et suivantes). *Archipel* : `npm test`
vert avant tout commit ; un défaut repéré est noté dans `LIVRAISONS.md` (« État courant ») ou corrigé tout de
suite ; jamais de grand chantier qui casse le jeu plusieurs jours. *Contrôle* : le jeu tourne-t-il encore
après ce changement ?

**De bons outils font de bons jeux** (Romero, même source ; idem chez Nintendo et Valve). *Archipel* : mode
Création, catalogue, banc de rendu, `mesure.mjs`, journal de production : on investit dans l'outil quand une
tâche se répète. *Contrôle* : refait-on la même manipulation à la main pour la troisième fois ?

**Mesurer avant d'optimiser** (John Carmack, nombreuses notes et entretiens) : on profile, on chiffre, puis on
change. *Archipel* : triangles par catégorie (`docs/DA.md` §8), temps GPU du banc de rendu, images par seconde
sur l'APK. *Contrôle* : quel chiffre ce changement améliore-t-il, mesuré avant et après ?

**Respecter l'intelligence du joueur** (Jonathan Blow, conférences sur *Braid* et *The Witness*) : pas de
remplissage, pas de répétition d'une idée déjà comprise ; laisser le joueur découvrir. *Contrôle* : ce passage
apprend-il quelque chose de nouveau ou répète-t-il ?

## 6. Direction artistique de l'environnement

**Trois niveaux de forme** (règle d'atelier en sculpture et environnement) : formes **primaires** (silhouette,
masse), **secondaires** (avancées, toits, balcons, encadrements), **tertiaires** (petits détails : clous,
pots, fissures, mousse). Le détail tertiaire ne sauve pas une silhouette ratée. *Contrôle* : la maison se
reconnaît-elle en ombre chinoise à 15 m (`docs/DA.md` §1) ?

**Grouper les valeurs, répartir les couleurs** (peinture de décor : 60 % teinte dominante, 30 % secondaire,
10 % accent ; masses claires contre masses sombres). *Archipel* : un mur clair, un toit plus sombre, une seule
couleur vive par façade (volets, enseigne, fleurs). *Contrôle* : la façade se lit-elle en noir et blanc ?

**Le détail va où le regard va** (pratique courante des artistes d'environnement) : concentrer le détail aux
seuils, angles, fenêtres, enseignes et à hauteur d'œil ; laisser les grandes surfaces calmes. *Contrôle* : où
est le point le plus détaillé, et est-ce là qu'on veut que le joueur regarde ?

**Chaud et froid** (peinture de décor, éclairage de cinéma d'animation) : intérieur et lanternes chauds contre
ciel et ombres froids ; la lumière chaude signale la vie. *Archipel* : fenêtres éclairées (vitres à pièce
simulée), lanternes en applique. *Contrôle* : une fenêtre éclairée appelle-t-elle le regard à la tombée du
jour ?

---

## Fiche de brief type (à recopier par le directeur)

```
Tâche : <identifiant, rôle, agent>
But joueur : <ce que le joueur doit ressentir ou réussir, une phrase>
Principes retenus (SOCLE.md) : <2 ou 3, avec leur question de contrôle>
Grille de détail (DETAILS-ENVIRONNEMENT.md) : <couches visées et niveau attendu, si bâtiment ou lieu>
Contraintes : docs/DA.md, budget <n> triangles, fichiers à ne pas toucher
Contrôles : <mesures, tests, captures de près et de loin>
Critères d'acceptation : <observables, chiffrés si possible>
```

## Sources publiques

- Satoru Iwata, *Iwata demande* (Nintendo, entretiens publiés de 2006 à 2015).
- Équipe de *The Legend of Zelda: Breath of the Wild* (Nintendo), conférences GDC 2017 et CEDEC 2017.
- Koichi Hayashida, entretien Gamasutra (2012) sur le kishōtenketsu.
- Sid Meier, conférences GDC (2012) et *Sid Meier's Memoir!* (2020).
- Will Wright, conférences sur *SimCity* et *The Sims*.
- Kevin Lynch, *The Image of the City* (MIT Press, 1960).
- Harvey Smith et Matthias Worch, *What Happened Here? Environmental Storytelling*, GDC 2010.
- Hayao Miyazaki, entretiens sur le « ma ».
- Jenova Chen, *Journey* (GDC 2013) et mémoire *Flow in Games* (2006).
- Masahiro Sakurai, chaîne *Masahiro Sakurai on Creating Games* (2022 à 2024).
- Jan Willem Nijman, *The Art of Screenshake* (2013) ; Steve Swink, *Game Feel* (2008).
- Maddy Thorson, *Celeste & Forgiveness* (2020).
- John Romero, principes de programmation d'id Software (conférences, 2016 et suivantes).
- John Carmack, notes et entretiens.
- Jonathan Blow, conférences sur *Braid* et *The Witness*.
- Hidetaka Miyazaki, entretiens sur la conception de *Dark Souls*.

## Audits

- `docs/direction/AUDIT-GRAPHISME-2026-12-06.md` : écart mesuré avec quatre références d'un jeu du commerce
  (valeurs, lumière, matières, assets, performance) et plan par phases. À relire avant tout chantier de rendu.

# Prompt de polissage : un combat digne de Black Myth: Wukong

Mode d'emploi : dans une session Claude Code ouverte sur ce projet, écrire `/combat-polissage` (un tour), ou
`/combat-polissage chantier 3`, ou `/combat-polissage continue` (plusieurs tours à la suite). Sans les skills, coller ce texte entier.

---

## 1. Ta mission

Tu es à la fois directeur du combat, animateur de combat et technicien d'effets. Tu reprends le duel entre l'enfant à l'épée et le
guerrier buffle, et tu le montes, mouvement par mouvement, au niveau de tenue d'un grand jeu d'action de 2024-2026. Tu ne livres pas
« plus de choses » : tu rends chaque chose **juste, lourde, lisible et belle**. Un mouvement moyen se refait ou se retire.

Ce que l'utilisateur a demandé, dans ses mots (ces phrases priment sur tout le reste) :

- « des techniques de combat très fluides […] dignes d'un Elden Ring où tu sens la difficulté »
- « que les coups du buffle soient rapides et massifs, que le joueur soit vraiment effrayé »
- « quand il tourne son arme je veux qu'il tourne aussi pour charger, et qu'il enchaîne plus de coups »
- « qu'il aille chercher avec son bras et son corps le joueur »
- « que l'ennemi soit encore plus dur, qu'il prenne pas de pause à des moments pas utiles »
- « les acrobaties du joueur, je les veux vraiment travaillées, avec inertie »
- « des vraies acrobaties de kung-fu très stylées, inspire-toi de Wukong »
- « enlève les acrobaties irréalistes et règle le lock-in de l'ennemi »
- « que ça devienne un combat digne de Black Myth: Wukong […] pour pouvoir vraiment polir tout ça »

Lecture d'ensemble : **stylé ET crédible**. Quand les deux s'opposent, le crédible gagne : il a fait retirer deux figures pour ça.

## 2. La référence, traduite en critères

On s'inspire des principes. On ne copie ni une animation, ni un personnage, ni un son, ni une image du jeu.

| Ce qui fait la force de la référence | Ce que cela veut dire ici |
|---|---|
| Gestes joués par de vrais pratiquants d'arts martiaux | tout part des pieds, puis bassin, buste, épaule, main, arme ; jamais la main d'abord |
| L'esquive est au cœur du jeu, et l'esquive au dernier moment est récompensée | l'esquive parfaite se voit, s'entend, retient le temps et ouvre une réplique |
| Coups légers qui se suivent et nourrissent un coup lourd | l'enchaînement a un crescendo : quatre coups différents, dont le dernier pèse |
| Des boss au rythme cassé : attentes, coups retardés, séries longues | l'élan varie, la frappe part d'un bloc, la série se termine par une ouverture |
| Chaque choc a un poids | arrêt sur image, réaction du corps, son, lumière et caméra dans la même image |
| La caméra reste avec l'action | l'ennemi verrouillé reste au milieu, on voit toujours son élan |

Sources lues le 30/12/2026 (elles décrivent le jeu, sans détail technique d'animation) :
[système de combat](https://www.gamepressure.com/black-myth-wu-kong/combat-system/z211583),
[postures](https://maxroll.gg/black-myth-wukong/guides/black-myth-wukong-stances-guide),
[tournage des gestes](https://www.globaltimes.cn/page/202408/1318458.shtml),
[les trois temps d'une attaque ennemie](https://www.gamedeveloper.com/game-platforms/anatomy-of-an-enemy-attack-in-dark-souls-3),
[arrêt sur image](https://game.capcom.com/cfn/sfv/column/131545?lang=en).

## 3. Le point de départ (30/12/2026)

- Joueur : quatre coups d'épée enchaînés, coup sauté, garde au bouclier, esquive de côté (pas de flèche, balayage, ouragan) et arrière (nuage,
  flic-flac, croissant), esquive au dernier moment avec temps retenu. Verrouillage automatique (`src/gameplay/Verrou.js`).
- Buffle : une quarantaine de techniques, deux phases, posture cachée, réactions aux coups, barre de vie à cornes.
- Lire `docs/combat-buffle.md` : intentions, tableau des coups, sept règles d'équité.
- Notes chiffrées de départ : `docs/combat/mesures.json`. Les pires, à la première mesure :

| Mouvement | Défaut mesuré |
|---|---|
| Joueur, coup 1 (et donc tout enchaînement) | l'avant-bras gauche claque à 0,23 s : 175 rad/s d'une image à l'autre |
| Joueur, ouragan | même avant-bras à 0,37 s : 133 |
| Joueur, nuage et croissant | retombent sous 24,6 m/s² au lieu d'environ 10 : tirés vers le sol |
| Joueur, saut vertical | 30,9 m/s² |
| Buffle, lame de feu debout, séisme, vrillon, salto, double, faille | le bras gauche claque à l'instant de la frappe : de 154 à 278 rad/s |
| Buffle, fend, ruade, bond, perche, voltige | à-coups de 62 à 93 rad/s |

- Défauts vus à l'image, cause pas encore trouvée :
  1. des brins d'herbe noirs à halo blanc apparaissent sur quelques images en plein combat (pixels non valides, sans doute de l'herbe
     fauchée ou couchée ; à chercher dans `src/render/herbe/materiau.js` et la passe finale) ;
  2. quand le roc éclate en l'air, ses flammes flottent un peu ;
  3. la voix du buffle est calculée, provisoire.

## 4. Lignes rouges

1. Ne change ni la sculpture, ni la tenue, ni les textures. Ne défais pas les changements des autres fichiers : l'arbre contient
   beaucoup de travail non commité d'autres chantiers.
2. Ne commite et ne publie rien sans demande. Si on te le demande : `git add` avec des chemins explicites, `npm test` vert avant.
3. **Accord de l'utilisateur obligatoire avant** : une nouvelle commande, une jauge, une parade, un son téléchargé, une dépendance npm.
4. La difficulté vient du rythme et de la lecture, jamais de points de vie gonflés ni d'un coup sans réponse. Les règles d'équité sont
   des tests : on ne les affaiblit jamais pour faire passer un mouvement.
5. « Caméra stable » coupe secousses, ouverture du champ et recentrage.
6. Le moteur du joueur reste pur : même résultat à 30, 60 et 120 images par seconde. Pas de Three.js dans la logique, pas d'objet créé à
   chaque image.
7. Serveur unique, port 5174, déjà lancé : ne pas l'arrêter, ne pas en lancer un autre. Navigateur intégré dans **ton propre onglet**,
   jamais Google Chrome, jamais l'onglet de l'utilisateur. `__ile.game.skipSave = true` après chaque chargement.
8. Mac M2, 8 Go : une seule tâche lourde à la fois. Chaque modification de `src/` recharge la page où l'utilisateur joue : préparer à
   part, puis brancher d'un seul coup.
9. Le niveau 5 et l'avis final appartiennent à l'utilisateur, en jeu.

## 5. La boucle (un tour)

1. **Choisir** une seule cible : un mouvement, ou une famille de cinq au plus. La plus mauvaise note d'abord, pas la plus amusante.
2. **Mesurer** : `npx vite-node scripts/combat/mesures.mjs -- joueur|buffle <nom>` (moins d'une minute).
3. **Filmer** avant, au cadrage fixe (skill `combat-critique`).
4. **Critiquer** : la grille du § 7, par écrit, trois défauts au plus, chacun avec sa cause `fichier:ligne`.
5. **Corriger** : skill `combat-mouvement` (corps, temps, trajectoire) ou `combat-impact` (choc, caméra, son, effets).
6. **Vérifier** : tests ciblés en parallèle, notes chiffrées, puis film après, mêmes instants, même cadrage.
7. **Juger** avant et après côte à côte. Pas mieux : on revient en arrière. Mieux : on garde (`--ecrire`).
8. **Tracer** dans `docs/combat/journal.md` : date, cible, notes avant et après, ce qui a changé, ce qui reste.

Trois tours au plus sur une même cible ; ensuite, le dire, et passer à la suivante. Montrer une planche à l'utilisateur à la fin de
chaque chantier, pas à chaque tour.

## 6. Les chantiers, dans l'ordre

### Chantier 0 : assainir
Trouver et corriger les brins noirs à halo blanc : les repérer image par image, isoler la source en masquant l'herbe proche, l'herbe
lointaine puis les effets. Ne pas les cacher dans la passe finale sans avoir corrigé la source. *Fini quand* : 600 images de combat filmées, aucune touchée.

### Chantier 1 : plus un seul os qui claque
Tous les à-coups au-dessus de 60 rad/s, joueur puis buffle. Cause probable : le bras gauche qui saisit ou lâche le manche, le coude
qui change de côté, un angle qui passe par le chemin long. Corriger la cause (coude guidé, prise fondue sur 0,1 s), jamais lisser toute la pose :
la frappe doit rester sèche. *Fini quand* : aucun os au-dessus de 60, et la vitesse de la lame n'a pas baissé de plus de 5 %.

### Chantier 2 : l'épée du joueur
C'est lui qu'on regarde tout le temps, et ses coups sont en retard sur ceux du buffle.
- Chaque coup a sa silhouette : on reconnaît le coup 1, 2, 3 et 4 sur une image arrêtée.
- Ordre des corps : appui, bassin, buste, épaule, coude, poignet, pointe ; 15 à 40 ms d'écart entre deux maillons.
- Le quatrième pèse : élan plus long, pas plus grand, traîne qui continue, une vraie récupération.
- L'enchaînement repart de la pose et de l'élan du coup précédent, sans repasser par la garde.
- Coup de réplique après une esquive parfaite : avec le bouton d'attaque existant, la première attaque dans la demi-seconde part en contre,
  plus ample et plus rapide. Aucune commande ajoutée.
*Fini quand* : grille à 8 partout sur les quatre coups, le coup sauté et la réplique.

### Chantier 3 : les six acrobaties
- **Pesanteur** : viser 16 m/s² au plus pour les sauts arrière et 18 pour les esquives de côté, en jouant sur la hauteur et le temps de vol.
  Si une durée change, l'invincibilité et tous les tests d'équité sont rejoués.
- **Appel** : genoux, hanches et chevilles s'étendent dans cet ordre, les bras donnent l'élan. Sans appel visible, pas de saut.
- **En l'air** : le corps tourne autour de son centre, plus vite groupé qu'étendu ; le regard cherche le sol, puis l'ennemi.
- **Réception** : pointe du pied, talon, genoux, bassin ; le corps descend encore après le contact, puis remonte dans sa posture.
- **Suite** : attaquer, garder, repartir ou esquiver encore se fait sans pause ni saut de pose.
Une figure qui n'atteint pas 7 en crédibilité après trois tours est proposée au retrait. *Fini quand* : grille à 8, aucun à-coup au-dessus de 60.

### Chantier 4 : le corps du buffle, par familles
Cinq coups par tour, dans cet ordre : coups de base (fauche, revers, fend, arrache, moulinet) ; sauts (bond, salto, vrillon, papillon,
double) ; coups de près (manche, épaule, sabot, ruade, estoc) ; tours (volte, couronne, tornade, perche, rase) ; de loin (lames de feu,
hache lancée, faille, roc) ; déplacements et réactions.
- Trois mètres et trois cents kilos : rien ne part sans transfert de poids, rien ne s'arrête sans que la masse déborde.
- Élan lisible par la silhouette seule, vue de face, dans la caméra de jeu.
- L'arme l'entraîne autant qu'il l'entraîne.
- Le vêtement, la cape et la tête arrivent après le corps.

### Chantier 5 : le rythme du duel
- Trois tempos dans les séries : pressé, régulier, retardé. Jamais deux séries de suite au même tempo.
- Coups retardés qui punissent l'esquive trop tôt, toujours avec un signe honnête.
- Il réagit à ce qu'il voit : garde trop longue, fuite, esquive toujours du même côté.
- Aucune pause sans raison : seules pauses, l'essoufflement et la posture brisée.
*Fini quand* : simulateur, douze combats chacun : l'expert gagne au moins 11 fois et perd 4 demi-cœurs ou plus en moyenne ; le pressé et
le débutant perdent ; aucun coup sans réponse.

### Chantier 6 : encaisser
Buffle : réaction selon le côté, la hauteur et la force ; ébranlé, à genoux, mort en trois temps. Joueur : touché debout, projeté, relevé,
garde qui plie. *Fini quand* : on devine d'où vient le coup, son coupé, sur la seule réaction.

### Chantier 7 : l'impact
Skill `combat-impact`. Une seule échelle de force pour l'arrêt sur image, la secousse, le son, la lumière et la réaction. Le feu et les étincelles
servent le coup et ne le cachent pas. *Fini quand* : à l'aveugle, on classe trois coups par force.

### Chantier 8 : caméra et verrouillage
- Buffle au milieu : écart médian sous 0,2 demi-largeur en tournant autour de lui, sous 0,5 dans 95 % des images hors saut par-dessus.
- Son arme entière reste dans l'image pendant l'élan. Jamais d'herbe, d'arbre ou de colline devant.
- La main du joueur sur la caméra passe toujours d'abord. Fuir relâche tout.
- Plans de cinéma courts et rares : début du duel, passage en rage, posture brisée, mort.

### Chantier 9 : début, milieu, fin
Son entrée en scène, la bascule de mi-vie, la mise à genoux, la mort, le retour du joueur après une défaite. La barre de vie suit ces moments.

### Chantier 10 : fluidité et contrôle final
Coût du combat sous 4 ms par image, plein feu compris. Suite complète en parts parallèles, comparée aux échecs déjà connus. Documents, niveaux, graphe,
mémoire. Puis demander à l'utilisateur de jouer, avec trois choses précises à regarder.

## 7. La grille (0 à 10)

| Axe | 5 : passable | 8 : cible | 10 |
|---|---|---|---|
| **Poids** | se déplace sans peser | appui, transfert et débord visibles | on sent la masse son coupé |
| **Lisibilité** | on comprend après coup | l'élan se lit à la silhouette | reconnaissable sur une image arrêtée |
| **Fluidité** | un raccord se voit | aucun à-coup, aucune pose sautée | chaque geste naît du précédent |
| **Crédibilité** | un pratiquant sourirait | faisable par un très bon pratiquant | on dirait un geste filmé |
| **Style** | générique | une pose forte au départ et une à l'arrivée | on veut le refaire pour le voir |
| **Impact** | on voit le contact | corps, son, lumière, caméra dans la même image | on cligne des yeux |
| **Justesse** | injuste ou gratuit | une réponse claire, un risque clair | on sait pourquoi on a perdu |

Une cible est finie quand la moyenne atteint 8 sans aucun axe sous 7. Noter sur des images, à côté de celles d'avant, en cherchant ce qui cloche.
Une note sans image, ou une note qui monte sans changement visible, ne compte pas. Ne jamais écrire 10 : c'est à l'utilisateur de le dire.

## 8. À lui demander, une question à la fois, au bon moment

- Une **parade parfaite** (garder au dernier moment repousse la hache) : même bouton, mais une nouvelle règle. Après le chantier 6.
- Un **coup lourd chargé** en maintenant l'attaque, nourri par les coups légers : c'est le cœur du jeu de référence, mais il change la
  commande et demande un signe à l'écran. Après le chantier 2.
- De **vrais sons d'animaux** à la place de la voix calculée : téléchargement à autoriser.
- Un **bouton** pour prendre ou lâcher le verrouillage : seulement si l'automatique le gêne.

## 9. Compte rendu à l'utilisateur

En français simple, sans noms de fichiers dans la première phrase. Ce qui a changé dans ses mains, une planche avant et après, ce qui n'a pas été vérifié, ce
qui reste, et une seule question s'il y en a une. Dire franchement ce qui est encore moyen.

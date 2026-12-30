# Combat du guerrier buffle

Premier ennemi du jeu (30/12/2026). Lourd, fier, brutal, rusé. Demandes de l'utilisateur : des techniques « très fluides »,
« où tu sens la difficulté » ; puis des coups « rapides et massifs », un joueur « vraiment effrayé » ; que son corps tourne avec
son arme pour prendre de l'élan ; plus d'enchaînements ; des étincelles de feu ; une vraie vitesse ; du cinéma et des saltos cohérents ;
une hache traînée avec assurance et davantage de figures ; un feu bien plus réaliste, surtout les étincelles ; des coups où le bras
et tout le corps vont chercher le joueur ; de longues séries qui le mettent en difficulté ; des coups de près acrobatiques et des
attaques à distance ; un ennemi plus dur, sans pause inutile.

## Intentions

- La difficulté vient du rythme et de la lecture, jamais de l'injustice ni de points de vie gonflés.
- Un élan qui se ramasse et se lit, puis un fer qui part d'un bloc : c'est l'écart entre les deux qui pèse.
- Tout part des pieds : bassin, torse, épaules, puis la lame. Un enchaînement part de la pose et de l'élan du coup précédent.
- Au moment où le fer part, tout le corps va chercher sa proie : pas allongé jusqu'à elle, hanche et épaule en avant, bras déplié
  (`FENTE` et `TEND` dans `Buffle.js`). La direction est celle de l'engagement : elle ne se corrige plus ensuite, on peut donc esquiver.
- Sûr de lui, il approche menton haut, la hache qui laboure la terre derrière lui.
- Les saltos restent ceux d'un corps de trois mètres : appel ramassé, corps groupé, réception qui écrase le sol. L'élan de rotation ne
  change plus une fois en l'air (vite groupé, moins vite ouvert), et la pesanteur suivie reste sous 26 m/s².
- Coups reçus : buste, tête et genoux cèdent par ressorts (`entities/combat/encaisse.js`), sauf pendant ses coups lourds ; sa vie s'affiche
  (`ui/barreEnnemi.js`). Verrouillage automatique de 13 à 17 m, lâché quand le joueur fuit (`gameplay/Verrou.js`).
- Un seul coup compte par image : les trois fentes de la faille, tout près, ne font pas trois fois mal.

## Ce que peut le joueur (mesuré sur le vrai moteur)

| Geste | Mesure |
|---|---|
| Vie | 10 demi-cœurs ; + 1 toutes les 15 s après 6 s sans coup |
| Esquive de côté (garde + saut + côté) | 2,4 m en 0,56 s, invincible de 0,03 à 0,34 s ; trois figures de kung-fu à tour de rôle |
| Esquive arrière (garde + saut + arrière) | 2,5 m en 0,8 s, invincible de 0,05 à 0,46 s ; trois figures |
| Esquive au dernier moment | le coup le traverse : souffle, éclair et temps retenu 0,2 s, au plus toutes les 2,4 s |
| Roulade | 0,52 s, **sans** invincibilité |
| Course / garde | 6 m/s / 2,4 m/s |
| Chute | coup moyen : debout en 1,1 s ; coup lourd : environ 6 s (il n'est jamais frappé à terre) |

Aucune commande ni jauge n'a été ajoutée au joueur.

## Tableau des coups

Élan : temps entre le départ et le premier instant qui blesse, phase 1 / phase 2, quand le coup ouvre une série.
Un coup enchaîné ne descend jamais sous 0,36 s, un coup qui ouvre jamais sous 0,46 s.

| Coup | Élan (s) | Demi-cœurs | Bouclier | Réponse |
|---|---|---|---|---|
| Fauche, de sa droite | 0,66 / 0,57 | 3 | arrête | pas de côté au dernier moment, ou bouclier |
| Revers (enchaîné) | 0,46 / 0,46 | 2 | arrête | il suit la fauche : garder la garde ou esquiver deux fois |
| Fend, du ciel au sol | 0,88 / 0,78 | 4 | passe à moitié | un pas de côté, puis frapper : le fer reste planté |
| Arrache (enchaîné) | 0,46 / 0,46 | 3 | arrête | ne pas se jeter sur lui dès que la hache est au sol |
| Moulinet, un tour entier | 1,21 / 1,07 | 4 | passe à moitié | pendant le tour, la hache passe au-dessus ; esquiver quand il revient de face |
| Coup de manche | 0,46 / 0,46 | 1 | arrête | bouclier ; il chasse qui se colle |
| Épaule | 0,46 / 0,46 | 2 | arrête | pas de côté |
| Cornes | 0,58 / 0,50 | 2 | passe à moitié | pas de côté quand la tête plonge |
| Volte, à gauche ou à droite | 0,50 / 0,46 | 3 | arrête | ne pas rester dans son dos ; salto arrière |
| Bond | 0,97 / 0,86 | 4 | passe à moitié | pas de côté à la retombée |
| **Salto avant** | 1,10 / 0,98 | 4 | passe à moitié | le temps se retient au sommet : pas de côté quand il bascule vers le sol |
| **Vrillon**, salto avec une vrille | 1,17 / 1,04 | 4 | passe à moitié | comme le salto : attendre qu'il tombe, puis pas de côté |
| **Papillon**, vrille couchée dans l'air | 0,90 / 0,78 | 3 | arrête | bouclier, ou pas de côté quand il redescend |
| **Double salto** (phase 2) | – / 1,22 | 4 | passe à moitié | le plus long à lire : reculer ne suffit pas, esquiver sur le côté à la chute |
| **Sillon**, la hache traînée puis arrachée du sol | 0,82 / 0,71 | 3 | arrête | regarder les étincelles : elles s'arrêtent juste avant le coup |
| **Ras de terre**, un tour complet accroupi | 1,07 / 0,94 | 2 | passe à moitié | **sauter** par-dessus la lame |
| Séisme (phase 2) | – / 0,82 | 3 + onde 1 | passe à moitié | s'écarter de la lame, puis **sauter** l'onde |
| Empoigne | 0,95 / 0,85 | 4 | ne sert à rien | ses yeux flambent plus haut, un son unique : esquiver. Sinon il te prend par les chevilles et te fracasse au sol à gauche, à droite, devant lui, puis te jette (quatre fois un demi-cœur : `combat/fracas.js`). Il la tente aussi au milieu d'une série, au plus une fois toutes les 18 s |
| **Estoc** | 0,46 / 0,46 | 2 | arrête | pas de côté |
| **Moulin** | 0,51 / 0,46 | 2 | arrête | garder la garde |
| **Taille** (enchaîné) | 0,46 / 0,46 | 3 | arrête | bouclier, ou pas de côté |
| **Coup de sabot** | 0,46 / 0,46 | 1 | arrête | il chasse qui se colle |
| **Ruade**, dans son dos | 0,48 / 0,46 | 3 | arrête | ne pas rester derrière lui |
| **Couronne**, la hache tourne au-dessus de lui | 0,46 / 0,46 | 2 | arrête | bouclier, ou reculer |
| **Perche**, les deux sabots en avant, appuyé sur sa hache | 0,69 / 0,60 | 3 | passe à moitié | pas de côté |
| **Tornade**, coup de pied tournant | 0,62 / 0,55 | 2 | arrête | bouclier, ou pas de côté |
| **Lame de feu** (de loin) | 0,64 / 0,56 | 2 | arrête | pas de côté quand elle arrive ; une seconde suit souvent |
| **Lame de feu debout** (enchaînée) | 0,81 / 0,72 | 3 | passe à moitié | étroite et rapide : pas de côté |
| **Hache lancée** (de loin) | 0,72 / 0,63 | 3 | arrête | elle passe deux fois : une esquive à l'aller, une au retour |
| **Faille**, la terre s'ouvre (de loin) | 1,01 / 0,90 | 3 | passe à moitié | pas de côté ; en phase 2 elle se sépare en trois |
| **Roc** arraché puis frappé (de loin) | 1,02 / 0,90 | 3 | passe à moitié | pas de côté |
| Charge | 0,90 / 0,80 | 4 | passe à moitié | un pas de côté ; contre un arbre ou un mur, il titube |
| Seconde charge (phase 2) | 0,56 | 4 | passe à moitié | ne pas revenir trop vite |

Déplacements : bond en arrière, pas de côté, **roue** en l'air sur le côté, **salto arrière** en faisant tourner sa hache (serré de près, il se rend de la place et repart presque toujours).

## Sa tête

- Il choisit par tirage pondéré : distance, angle, garde tenue, fuite, coups récents. Jamais deux séries qui commencent pareil.
- Il voit l'état du corps du joueur avec 0,28 s de retard ; il ne lit jamais les touches. Passé l'engagement, il ne corrige plus.
- Séries : 9 coups au plus en phase 1, 13 en phase 2, avec peu de temps mort entre deux (`lie`). Si tu t'éloignes au milieu d'une série,
  il franchit la distance par une figure (`POURSUITE`). Une longue série le vide : il souffle 2,4 s, appuyé sur ses cuisses ; c'est ton tour.
- Posture cachée (12) : à bout, il tombe à genoux 3,5 s et prend moitié plus de dégâts.
- Mi-vie : il plante un genou, se relève en rugissant ; plus rapide, séisme, seconde charge, braises sur lui.

## Règles d'équité (tests)

`tests/buffle.test.js`, `tests/buffle-duel.test.js`, `tests/buffle-apprentissage.test.js` :

1. chaque coup s'annonce plus longtemps qu'un temps de réaction (0,30 s), même pressé, dans les deux phases ;
2. chaque coup a une réponse avec les gestes actuels du joueur, sur au moins 0,12 s, même enchaîné au plus vite ;
3. aucune correction de visée après l'engagement ;
4. un joueur à terre n'est jamais touché, et a le temps de se relever ;
5. toute série se termine par une ouverture ;
6. ce qu'il lance part droit vers la place qu'avait le joueur à l'engagement, et ne corrige jamais sa route ;
7. position et vitesse du corps continues, aucun pied posé ne glisse, la lame ne saute pas.

Joueurs artificiels (`tests/aides/duel.js`), douze combats chacun (30/12/2026 au soir) : l'expert gagne douze fois sur douze en perdant
4 demi-cœurs en moyenne ; le joueur qui ne fait que se protéger gagne trois fois sur douze ; le pressé et le débutant qui n'a encore rien
appris perdent toujours ; le fuyard s'en sort sans une égratignure. `buffle-apprentissage` vérifie que le débutant gagne plus souvent après quelques essais. Le buffle a 36 points de vie.
Ce sont des modèles : l'avis du joueur en jeu passe avant. Entre deux séries il ne marque plus que 0,14 s d'arrêt au plus ; ses seules vraies pauses sont l'essoufflement et la posture brisée.

## Le joueur blessé

- Un coup moyen ne le couche plus : il recule, se plie sur ses côtes et reprend la main (état `TOUCHE`, 0,58 s, esquive possible après 0,32 s). Il tombe
  sur un coup lourd, en l'air, ou touché deux fois de suite (`renverse`, `entities/combat/adversaire.js`).
- Tant qu'il a mal (dernier coup récent, ou moins de la moitié de sa vie), il reste voûté, une main sur les côtes, et boite (`locomotion/blesse.js`,
  `douleur` dans `gameplay/Vie.js`).

## Les yeux du buffle

Une prunelle ardente et un filet de flamme par œil, plus vifs quand il arme et en seconde phase (`flammesDesYeux`, `gameplay/effetsBuffle.js`). Les deux
formes `oeil` et `prunelle` (`render/feuCoup.js`) s'effacent à peine près d'une surface : le feu ordinaire, lui, disparaît contre un visage.

## Exploits du joueur

Trois moments forts, sans nouvelle touche. Un point doré sur le buffle dit que △ (B au clavier) est ouvert. Intouchable du début à la fin.
Trajets : `src/entities/locomotion/exploits.js` ; offres, coups et gros plan : `src/gameplay/moments.js` ; tests : `tests/exploits.test.js`.

| Exploit | Quand | Ce qui se passe |
|---|---|---|
| Course sur la hache | il écrase le sol et te manque, à moins de 5,5 m : le fer reste coincé 1,6 s (une fois toutes les 6 s au plus), bref ralenti, la touche s'affiche sur lui ; de 4,2 m au plus, et un △ pressé pendant l'esquive attend 0,5 s | bond sur le manche, trois foulées aux pieds plantés, appui marqué sur l'épaule, salto au ralenti, lame dans le dos, posture brisée |
| Renvoi de la hache | elle vole vers toi, dans les derniers mètres | attrapée au vol, trois tours de plus en plus vite, relancée sur lui, posture brisée |
| Coup final | seul : le coup d'épée qui le tuerait, face à face | lames bloquées en gros plan, passage sous son bras, dernier coup, il s'effondre derrière toi |

**Saltos de côté** : l'esquive latérale devient un salto quand un gros coup arrive (`menaceDe` dans `gestes.js`) : groupé par-dessus un coup large, dos cambré
sous un coup tombant. 0,6 s, protégé jusqu'à 0,5 s (en l'air, pas à la réception).

**Combos** : douze suites composées (`COMBOS` dans `gestes.js`), ouvertes aussi en plein échange. Expert du simulateur : 52 victoires sur 60, 5 demi-cœurs perdus en moyenne.

## Sensation

| Quoi | Où |
|---|---|
| Flammes, explosion, fumée, braises, terre brûlée (décor, ne blesse pas) | `src/render/feuCoup.js` |
| Étincelles : fils courbes qui rebondissent et éclatent en vol | `src/render/etincelles.js` |
| Ce qui naît à chaque coup, choc et mètre de hache traînée | `src/gameplay/feuHache.js` |
| Mottes, herbe couchée et fauchée, onde | `src/gameplay/effetsBuffle.js` |
| Arrêt sur image, secousse, vibrations, sons | `src/entities/locomotion/feedback.js`, `src/audio/AudioEngine.js` |
| Peur : bords qui se ferment, cœur qui cogne, yeux en braise, haleine | `effetsBuffle.menace`, `.peur-ecran` |
| Cinéma : caméra basse et serrée, bandes noires, temps retenu au sommet d'un saut, à la posture brisée, à la mort | `effetsBuffle.scene`, `CameraRig` (`duel`, `cine`) |

**Le feu** vient d'un vrai calcul de fluide (`python3 scripts/effets/feu/cuire.py`, moins d'une minute) : une explosion de 64 images
(`feu-bouffee.webp`) et une nappe de filaments sans raccord (`feu-voile.webp`, 195 Ko à elles deux). Les langues, les flammes et le ruban sont découpés dans
la nappe et rongés avec l'âge ; froid, le feu disparaît au lieu de rougir, ce qui évite le contour dessiné. Banc : `/captures/blender/buffle/jeu/feu.html`.

« Caméra stable » coupe secousses, ouverture du champ et recentrage automatique.

**Vraie vitesse** : sous 20 images par seconde, le jeu ralentissait le monde (0,05 s au plus par image). Contre le buffle,
`Game.pasCombat` rejoue le joueur, l'épée et le buffle une seconde fois dans l'image : ils gardent leur vitesse jusqu'à 10 images par seconde.

**Voix provisoire** : calculée, en attendant de vrais enregistrements d'animaux (accord de l'utilisateur demandé avant tout téléchargement).

## Pour un prochain ennemi

`src/entities/combat/` ne sait rien du buffle ni de Three.js : `courbes.js` (clés reliées sans arrêt), `decision.js` (mémoire,
tirage, préparation d'un coup), `adversaire.js` (état visible du joueur, recul au bouclier). Il reste à écrire ses fiches de techniques, son cerveau et son corps.

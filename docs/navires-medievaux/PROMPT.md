# Prompt : refaire entièrement les navires médiévaux sous Blender

## 1. Mission

Refais de zéro, sous Blender, les navires du fleuve du jeu Aurelia, d'après `docs/navires-medievaux/reference.webp` (ouvre l'image avant
tout). Ils remplacent les navires d'essai de `src/world/fleuve/`. Style : cartoon crédible, matières riches, comme la référence ;
ni low poly, ni photo. Travaille étape par étape : à chaque ARRÊT, montre les images et attends ma réponse.

## 2. Lire d'abord

`CLAUDE.md` ; dans `LIVRAISONS.md`, « Navires simples sur le fleuve » et « Sapins réalistes » ; `docs/DA.md` ; la skill `modele-3d` ;
`src/world/fleuve/navires.js` et `FlotteFleuve.js`. Chaînes Blender à imiter : `scripts/modeles/chateau/blender/` (grand assemblage) et
`scripts/modeles/manoir/blender/` (bois, fenêtres). Si le code contredit ce prompt, le code a raison : signale-le.

## 3. Ce que montre la référence

| Partie | À reproduire |
| --- | --- |
| Coque | ventrue, bordés courbes posés un à un, trois ou quatre ceintures sombres en relief, quille et étrave massives, gouvernail à ferrures |
| Ligne | pont creusé au milieu, avant relevé, arrière très haut : c'est cette courbe qui fait la silhouette |
| Sabords | cinq par côté sur une ligne, deux de plus superposés vers l'arrière, volets de bois relevés, intérieur noir |
| Arrière | château à deux étages de trois fenêtres cintrées à petits carreaux, balustrades, consoles, trois lanternes, celle du milieu plus haute |
| Avant | long beaupré, figure de proue en dragon doré à crinière, ailes repliées le long de l'étrave |
| Mâts | trois : le grand au milieu, avec deux hunes rondes ; misaine et artimon plus petits ; vergues, cerclages |
| Voiles | une voile carrée par mât, gonflée vers l'avant, toile crème cousue en laizes, bords usés ; lion rouge dressé sur la face avant |
| Cordages | haubans à échelons, étais, bras de vergue, poulies ; légèrement détendus, jamais raides comme du fil de fer |
| Flammes | rouges, longues, à deux pointes, fleur de lys crème près du mât |

La vue arrière montre deux voiles l'une sur l'autre et les vues de côté une seule : **les vues de côté font foi**. L'image ne montre pas le pont :
invente-le sobrement (caillebotis, écoutille, cabestan, barre, escaliers, tonneaux, cordages lovés).

## 4. Dimensions et variantes

- Coque d'environ 32 m, 8 à 9 m de large, 2,5 m au plus sous l'eau, sommet du grand mât vers 30 m. Le joueur est un enfant d'environ 1,3 m :
  portes, marches et garde-corps à l'échelle d'un adulte.
- Un seul modèle de base, puis trois navires qu'on distingue de loin : voiles gonflées, voiles à demi roulées, voiles serrées au
  mouillage. Teinte du bois, emblème (lion, fleur de lys, toile nue) et usure varient aussi. Jamais deux jumeaux côte à côte.

## 5. Règles Blender

- Tout vient de Blender, par script Python, graines fixes : `scripts/modeles/navire/blender/`, une commande `navire.sh` avec les modes
  `etude`, `rendus` et `jeu`. Aucun modèle, photo ou texture téléchargés, pas de Meshy ni de générateur d'images.
- Bois : planches de largeurs inégales, joints creux, chevilles, veines, bords usés plus clairs, bas de coque humide et verdi. Dragon : or
  patiné, sombre dans les creux. Textures cuites (couleur, relief, rugosité, creux) ; jamais de lumière ni d'ombre portée cuites.
- Lion et fleur de lys : dessinés en courbes dans Blender, peints sur la toile, un peu passés, plis visibles au travers ; au dos, ils
  se devinent à peine.
- Blender 5.2 en ligne de commande, `--background --factory-startup`, un seul à la fois (Mac de 8 Go). Commandes longues en arrière-plan.
  Travaux dans `captures/blender/navire/`, 500 Mo au plus : le disque est presque plein.
- Refuse toi-même une pièce si une boîte ou un cylindre nu se devine, si un cordage flotte sans attache, si une planche traverse une autre,
  ou si la silhouette, en noir sur blanc, ne se superpose pas à celle de la référence.

## 6. Budget (lancer ce prompt vaut accord)

| Niveau | Triangles par navire | Distance |
| --- | --- | --- |
| Près | 60 000 | moins de 60 m |
| Moyen | 15 000 | 60 à 250 m |
| Loin | 2 000 | au-delà ; cordages en quelques traits, sans scintiller |

Fichiers dans `public/modeles/navire/`, 10 Mo au plus en tout, images WebP de 2048 px au plus, partagées par toutes les variantes. La flotte
entière coûte au plus 3 ms par image de plus que les navires actuels, mesurée au même endroit, en alternant.

## 7. Dans le jeu

- Garde les places, les caps, le nombre et le balancement sur les vagues. Remplace seulement ce qui est dessiné (`PIECES`, `piece()`), avec les
  géométries et textures partagées entre navires et un passage sans saut visible d'un niveau à l'autre.
- Recale sur la nouvelle coque `GABARIT`, `flottaison`, `echelle`, `cercles` et `dansNavire`, qui arrêtent les nageurs et le bateau du joueur.
  Attention : `echelle` réduit aujourd'hui une coque de 64 m ; le nouveau modèle est déjà en vraie grandeur.
- Voiles qui respirent et flammes qui ondulent, dans le sens du vent du jeu. La nuit, lanternes et fenêtres s'allument.
- **Ne supprime pas** `navire-coque` ni `navire-mat` : les manoirs, le moulin et les intérieurs se servent de leurs formes. Ne touche pas aux
  bateaux du joueur (radeau, barque, voilier, goélette).
- Monter à bord ne fait pas partie de ce travail ; prévois quand même un pont propre et des escaliers praticables.

## 8. Étapes

| # | Travail | Ce que tu montres |
| --- | --- | --- |
| 0 | Relevé des proportions sur l'image, captures et cadence des navires actuels | schéma coté, captures. **ARRÊT** |
| 1 | Volumes en argile : coque, châteaux, mâts, voiles | quatre vues, mêmes angles que la référence, côte à côte avec elle. **ARRÊT** |
| 2 | Pièce témoin finie : deux mètres de coque avec un sabord, une fenêtre, une lanterne | trois distances. **ARRÊT** : ce niveau devient la règle |
| 3 | Navire complet : bordés, dragon, arrière, pont, gréement, matières | quatre vues et quatre gros plans. **ARRÊT** |
| 4 | Variantes, trois niveaux de distance, version du jeu | les trois navires côte à côte, poids, triangles. **ARRÊT** |
| 5 | Un seul navire dans le jeu | midi, soir, nuit ; depuis la rive et de près ; cadence. **ARRÊT** |
| 6 | Toute la flotte, collisions, tests, documents | avant et après, bilan |

## 9. Vérifier

- Jeu : serveur `ile`, port 5174, seul autorisé. J'y joue aussi : demande avant de prendre l'onglet, `__ile.game.skipSave = true` avant toute
  téléportation et après chaque rechargement, et recharge la page en me le rendant. Jamais Google Chrome.
- Adapte `tests/zones/navires-fleuve.test.js` : assez d'eau sous toute la coque, écarts, port libre, budgets, collisions. Avant de livrer, la
  suite complète, par quarts, l'un après l'autre : `npx vitest run --shard=1/4 --maxWorkers=2 --minWorkers=1`. Compare aux échecs connus,
  notés dans `LIVRAISONS.md`.
- Sur chaque image, écris « Blender » ou « jeu ». Ne dis jamais « fait » pour une chose que tu n'as pas vue à l'écran.

## 10. Interdits et compte rendu

- Ni commit, ni publication, ni changement de branche, ni suppression, ni dépendance npm sans mon accord. `git add` par chemins explicites.
- D'autres sessions travaillent dans ce dossier : relis un fichier partagé juste avant de le modifier, n'écrase rien.
- À chaque étape, dix lignes simples en français : ce qui se voit, les images, les mesures, les défauts restants, une seule question.
- À la fin : `LIVRAISONS.md` (domaine et « État courant »), puis `graphify update src`.

## 11. C'est réussi quand

1. La silhouette se reconnaît du premier coup d'œil à côté de la référence, de côté, de face et de dos.
2. De près, on voit des planches, des cordages et de la toile, pas des textures plaquées.
3. Depuis la rive, trois navires voisins sont visiblement différents, et rien ne scintille au loin.
4. Le budget de fluidité est tenu et une seule commande refait tout depuis zéro.

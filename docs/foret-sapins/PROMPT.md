# Prompt : la forêt de sapins de la cascade, entièrement modelée sous Blender

À coller tel quel dans une session Claude Code ouverte sur ce dépôt. Écrit le 22/12/2026 d'après le code réel.
Lancer ce prompt vaut accord sur les budgets de la section 6, et sur rien d'autre.

---

## 1. Ta mission

Tu es directeur artistique et artiste technique 3D. Transforme le bosquet d'essai de 369 sapins, au pied de la Grande Chaîne, en
**une forêt de montagne crédible, riche et vivante**, dans le jeu Aurelia (Three.js r170, Vite). L'enfant qui y entre doit
sentir le changement : la lumière baisse, le sol devient roux et moussu, le bruit de l'eau guide vers la cascade.

Le défaut à corriger : aujourd'hui, les sapins sont réussis mais **sortent d'un pré**. Même herbe, mêmes marguerites qu'en plein
champ. La richesse vient d'abord du sol, puis de la variété, puis de la composition. Pas du nombre d'arbres.

Travaille étape par étape. **À chaque ARRÊT, montre les images, donne les mesures, et attends la réponse de l'utilisateur.**

## 2. La règle Blender (non négociable)

**Tout objet visible est modelé dans Blender, par script, et reproductible par une seule commande.**

- Plantes, champignons, mousse, bois mort, rochers, pommes de pin, racines, arbres, animaux, ruine : géométrie Blender.
- Les textures aussi : la litière d'aiguilles est **modelée** (vraies aiguilles, brindilles, écailles dispersées), puis cuite vue de
  dessus en couleur, relief et creux. Même chose pour la mousse, l'écorce et le bois pourri.
- Les images vues de loin (cartes, portraits) sont des **photos du modèle Blender**, sous lumière neutre, jamais des dessins.
- Interdits : formes construites en JavaScript, modèles ou textures téléchargés, photos, Meshy, générateurs d'images.
- Seules exceptions, parce que ce ne sont pas des objets : brume, rayons, vent, embruns et sons. Ils restent dans le moteur.
  Une aiguille ou une graine qui tombe est un objet : elle vient de Blender.
- Les anciens modèles codés à la main (`src/models/plantes/sous-bois`, `src/models/rochers/bois`, cerf, écureuil, hibou de
  `src/models/animaux`) **ne servent pas ici**. Ils ont été retirés le 23/12/2026, sauf le hibou
  (`docs/menage-catalogue/README.md`).

## 3. Lis d'abord, dans cet ordre

1. `CLAUDE.md`, puis dans `LIVRAISONS.md` : « Sapins réalistes », « Fleurs des prés », « Rochers sculptés sous Blender », « Fluidité ».
2. `docs/DA.md` et la skill `modele-3d`.
3. Les trois chaînes à imiter : `scripts/modeles/sapin/blender/` (arbre, cartes, niveaux), `scripts/modeles/fleurs/blender/`
   (petites plantes, une image commune, portraits), `scripts/modeles/rochers/blender/` (sculpture par le calcul).
   Pour cuire une matière de sol : `scripts/modeles/terre/blender/` et `src/render/shaders/terre.js`.
4. Le jeu : `src/world/sapins/Sapins.js`, `src/world/chenes/Chenes.js`, `scripts/modeles/sapin/planter.mjs`.

Pour une question d'architecture, interroge le graphe (`graphify query "…"`) avant d'ouvrir des fichiers. Si le code contredit ce
prompt, **le code a raison** : signale l'écart.

## 4. Le terrain

Coordonnées `(x, z)` en mètres. `z` croît vers la montagne.

| Repère | Position |
| --- | --- |
| Cascade (cours `riv-24`, `src/world/terrain.json`) | haut (72 ; 380), altitude 115 m ; pied vers (81 ; 284), altitude 29 m ; gué à (86 ; 275) |
| Rivière, en aval | serpente par (149 ; 211), (95 ; 161), (41 ; 152), (0 ; 104), et rejoint la mer vers (16 ; 44) |
| Bosquet actuel | trois ellipses `[x, z, rx, rz]` : (18, 226, 52, 44), (186, 214, 74, 46), (−62, 212, 44, 34) |
| Paroi rocheuse | commence vers z = 300 |
| Rive du joueur, point de vue principal | (−6 ; −172), regard vers la montagne |
| Point de vue moyen | (60 ; 105) |
| Cœur du bois | (186 ; 196) |

Cette rive est une « terre nouvelle » de l'Atelier du monde (`COUCHE`, `src/world/edition/terrain.js`) : elle n'est pas dans le plan
de l'île d'origine. Les hauteurs viennent de `hauteurMerPinceau` et `solEaux`, comme dans `planter.mjs`.

## 5. Ce qu'il faut modeler

Chaque pièce existe en plusieurs **formes vraiment différentes**, pas en copies tournées ou réduites.

### A. Le sol (priorité absolue)

| Pièce | Formes | Taille | Ce qui la rend vraie |
| --- | --- | --- | --- |
| Litière d'aiguilles (matière cuite) | 2 : épaisse, clairsemée | carreau de 2 m, 2048 px | aiguilles rousses et grises croisées, brindilles, écailles ; aucune répétition visible à 10 m |
| Coussins de mousse | 5 | 0,2 à 1,2 m | bombés, bord effiloché, vrais brins en silhouette, creux sombres |
| Racines affleurantes | 4 | 0,8 à 2,5 m | partent du tronc, plongent dans le sol, écorce usée sur le dessus |
| Fougères | 4 dont une fanée | 0,4 à 1,1 m | frondes à folioles dégressives, crosses jeunes au centre, port en entonnoir |
| Myrtilliers | 3 | 0,25 à 0,5 m | rameaux anguleux verts, petites feuilles, quelques baies |
| Champignons | 3 espèces : cèpe, girolle, amanite | 4 à 18 cm | lamelles ou pores modelés, pied terreux, groupes d'âges mêlés |
| Pommes de pin | 3 : ouverte, fermée, rongée | 8 à 14 cm | écailles en spirale vraie |
| Brindilles et branches tombées | 5 | 0,3 à 1,8 m | cassures nettes, lichen, aiguilles restantes sur une seule |

### B. Le bois mort et la roche

| Pièce | Formes | Taille | Ce qui la rend vraie |
| --- | --- | --- | --- |
| Troncs couchés | 3 : frais, moussu, pourri creux | 5 à 12 m | écorce décollée, bois nu, mousse sur le dessus seulement, plaques de champignons |
| Galette de racines arrachée | 1 | 3 m de haut | terre prise dans les racines, trou au pied |
| Souches | 3 : sciée, cassée, très vieille | 0,4 à 1,1 m | cernes, fentes radiales, jeune sapin qui pousse sur la plus vieille |
| Rochers moussus | 5 | 0,5 à 4 m | même granit que ROC-001 ; mousse au-dessus et au nord, lichen, aiguilles dans les creux |

### C. Les arbres

Même méthode que le grand sapin : charpente, rameaux à vraies aiguilles, cônes, écorce, puis quatre niveaux de distance.

| Sapin | Hauteur | Silhouette |
| --- | --- | --- |
| Élancé | 12 à 15 m | étroit, tronc nu jusqu'au tiers, branches basses mortes : l'arbre du cœur serré |
| Jeune | 2 à 5 m | fourni jusqu'au sol, flèche claire, pousses tendres au bout |
| Vieux | 15 à 17 m | cime cassée et refaite, tronc penché, barbes de lichen |
| Mort sur pied | 9 à 12 m | bois gris, chicots, loges de pic |
| De crête | 3 à 6 m | rabougri, en drapeau sous le vent, neige posée sur les branches |

### D. La vie

Cerf, écureuil roux, pic épeiche et chouette hulotte, modelés, texturés, armés et animés sous Blender, au niveau de la vache
(`src/models/animaux/vache`). Chacun a au moins trois gestes propres : le cerf lève la tête puis s'enfuit, l'écureuil tourne autour du
tronc, le pic frappe, la chouette tourne la tête.

### E. Le secret

Un très vieux sapin creux, d'environ 24 m de haut et 3 m de large à la base, dont l'enfant peut franchir la fente. Intérieur modelé : bois brûlé, racines, mousse,
rai de lumière par le haut. On doit le deviner depuis le sentier, sans panneau.

## 6. Budgets

Triangles par pièce, niveau proche ; puis niveau lointain. Aucun dépassement sans accord.

| Famille | Proche | Loin | Fichier |
| --- | --- | --- | --- |
| Petites plantes, champignons, cônes, brindilles | 150 à 900 | carte de 4 | `public/modeles/sousbois.glb`, 4 Mo |
| Mousse, racines | 300 à 1 200 | effacées | même fichier |
| Troncs, souches, galette, rochers moussus | 1 500 à 6 000 | 300 à 800 | `public/modeles/boismort.glb`, 5 Mo |
| Chaque nouveau sapin | celui du grand sapin (≈ 64 000) ou moins | 7 000, puis 24 | un fichier par sapin, 3 Mo ; écorce partagée |
| Animaux | 10 000 | 3 500 | 4 Mo chacun, images comprises (comme la vache) |
| Sapin creux | 60 000 | 4 000 | 6 Mo |

- Images : 2048 px au plus, WebP, une image commune par fichier.
- Fluidité : la forêt entière, sapins compris, coûte **au plus 6 ms par image** au cœur du bois, face au même endroit sans elle.
  Référence du 22/12, mesurée pendant que l'utilisateur jouait, donc à refaire : 22 à 26 images/s avec les sapins, 29 sans.
- **Si une étape dépasse, allège avant d'ajouter.** Première économie à chercher : les sapins à moins de 27 m, les plus lourds.

## 7. Méthode Blender

- Blender 5.2, en ligne de commande, `--background --factory-startup`, **un seul à la fois** : la machine est un M2 à 8 Go.
- Un dossier par famille : `scripts/modeles/<famille>/blender/`, avec un script `.sh` qui a deux modes, `rendus [vue]` et `jeu`.
- Graines fixes : deux lancements donnent le même fichier. Un réglage par variable nommée, en tête de script.
- Rendus d'étude : Cycles, 24 à 30 échantillons. D'abord une petite image pour juger la forme, puis la version finale.
- Découpe une commande longue et lance-la en arrière-plan. Garde les étapes lentes en cache.
- Sorties d'étude dans `captures/blender/<famille>/`, 1,5 Go au plus en tout : le disque est presque plein. Pas de `.blend1`.
- L'occlusion est cuite ; la lumière et les ombres portées ne le sont **jamais** : le jeu a un cycle jour et nuit.

**Contrôle de chaque pièce, avant de la montrer.** Trois vues : très près (0,5 m), hauteur d'enfant (1,2 m), distance de jeu (8 m).
Regarde-les, écris les trois défauts les plus visibles, corrige-les, recommence. Trois tours au plus, puis montre avec les défauts restants.

Refuse toi-même une pièce si : un cylindre ou une sphère se devine ; la silhouette est lisse ; deux formes se ressemblent ; la mousse est une simple
couleur ; une carte se voit par la tranche ; la pièce flotte ou s'enfonce ; elle est plus propre que ce qui l'entoure.

## 8. Branchement dans le jeu

- **Une seule carte du couvert.** Fonction pure `couvert(x, z)`, de 0 (pré) à 1 (cœur du bois), dans un nouveau module de
  `src/world/sapins/`, sans Three.js ni page (le Worker de l'herbe la lit), calculée d'après les places réelles des sapins, bord irrégulier sur 6 à 12 m. Tout la lit : sol, herbe, fleurs,
  plantes, faune, son. Pas de second masque ailleurs.
- **Herbe** : la densité se règle dans `src/world/islands/gen/herbe.js` (Worker, module pur). Les fleurs proches suivent la carte
  d'herbe. Vérifie aussi ce qui se voit de loin : `herbeLoin.js`, `fleursLoin.js` et le voile `fleursPres` de `shaders/chunks.js`.
- **Sol** : prends exemple sur `src/render/shaders/terre.js` (part `terreW`, relief, rugosité, humidité). La litière se fond dans l'herbe par
  le relief, pas par un dégradé flou.
- **Semis** : places déterministes, écrites par un script comme `planter.mjs`, ou calculées par cellule. Règles naturelles :
  fougères dans l'humide près de l'eau, mousse au nord et au pied des troncs, myrtilliers dans les trouées, champignons par groupes près
  des souches, cônes sous les grands arbres. Jamais de semis uniforme.
- **Affichage** : instances, niveaux selon la distance **au joueur**, fondu sans saut visible. Réutilise `Chenes.js` par une `espece`.
- **Collisions** : troncs, souches et rochers par `addObstacles` ; dessus des troncs couchés praticable par `addPlanchers`
  (`src/world/navigation.js`). Les plantes se couchent au passage, comme l'herbe, et ne bloquent pas.
- **Composition** : cœur dense et sombre ; lisière de jeunes ; une clairière ; un sentier qui serpente et ne révèle la cascade qu'au
  dernier virage ; les plus grands sapins encadrent la chute ; tailles décroissantes vers la paroi, puis sapins de crête à la limite
  de la neige. La rive du joueur reste ouverte.
- **Air et son** : rayons (déjà dans `Pipeline.js`) mis en valeur par des trouées, brume basse le matin, embruns au pied de la chute, chute
  d'aiguilles rare. Dans `AudioEngine.js` : vent dans les aiguilles, pic, chouette, cascade selon la distance.

### Pièges déjà rencontrés

- **Arbres blancs au loin** : la neige du jeu (`neigeSol`) se pose sur toute normale tournée vers le ciel. Garde `normale.y` sous 0,5 sur les
  cartes lointaines.
- **Arbres lointains bleu sombre** : la carte lit sa propre ombre simplifiée. Décale la lecture hors du volume.
- **Arbre invisible** : un shader qui ne compile pas ne fait rien planter. Lis la console après chaque changement.
- **Arbre qui n'apparaît pas** : une place sur un sentier ou dans l'eau est refusée en silence. Compte posés et refusés.

## 9. Étapes

| # | Travail | Ce que tu montres |
| --- | --- | --- |
| 0 | Référence : cadence au calme, captures des quatre points de vue de la section 4, matin, midi et soir. Alléger les sapins si besoin. | tableau et planche. **ARRÊT** |
| 1 | Pièce témoin : litière, mousse, une fougère, une racine, un cèpe, réunis dans une scène Blender de 3 × 3 m. | trois vues. **ARRÊT** : ce niveau devient la règle |
| 2 | Toute la famille A, puis carte du couvert et sol en jeu, sur 40 × 40 m au pied de la cascade. | avant / après, mesures. **ARRÊT** |
| 3 | Famille B ; sol étendu à tout le bois. | rendus, puis jeu. **ARRÊT** |
| 4 | Famille C : les cinq sapins, un par un. | silhouettes côte à côte. **ARRÊT** |
| 5 | Composition : nouveau semis, sentier, clairière, étages. | carte vue de dessus, puis jeu. **ARRÊT** |
| 6 | Air, lumière et sons. | matin, midi, soir, nuit. **ARRÊT** |
| 7 | Famille D, un animal à la fois. | rendus et gestes en jeu. **ARRÊT** |
| 8 | Famille E. | rendus, puis visite en jeu. **ARRÊT** |
| 9 | Contrôle final, documents. | planche complète et bilan |

Ne commence jamais l'étape suivante sur ton propre jugement.

## 10. Vérifier

- **En jeu** : serveur `ile`, port 5174, seul autorisé. L'utilisateur y joue aussi : **s'il joue, ne touche pas à sa page**. Avant toute
  téléportation, et après chaque rechargement : `__ile.game.skipSave = true`. À la fin, recharge la page pour lui rendre sa partie, et dis-le.
- **Cadence** : page visible, personne ne joue, même place et même cap. Alterne trois fois avec et sans la forêt, quatre secondes
  chacune, et donne les six chiffres. Le détail par poste vient de `scripts/rendu/cadence.js`. Si la mesure est perturbée, dis-le et refais-la.
- **Tests** : un fichier par famille, sur le modèle de `tests/sapins.test.js` : poids, triangles, places hors de l'eau et des sentiers,
  niveaux, attributs attendus par le matériau. À chaque étape, lance en plus :

```bash
npx vitest run tests/sapins.test.js tests/chenes.test.js tests/herbe.test.js tests/herbe-champ.test.js tests/fleurs-pres.test.js
```

- Avant de livrer, la suite complète, en deux moitiés simultanées (`--shard=1/2` et `--shard=2/2`, `--maxWorkers=2 --minWorkers=1`).
  Dix échecs sont connus : `world` 4, `models` 4, `empreintes` 1, `interieurs` 1. Tout autre échec est à toi, sauf preuve
  contraire en relançant le fichier seul.

## 11. Interdits

- Pas de commit, de push ni de changement de branche sans demande. `git add` par chemins explicites, jamais `-A` ni `.`.
- Pas de nouvelle dépendance npm, pas de Google Chrome, pas de suppression définitive sans accord.
- Ne change ni les chênes, ni l'herbe hors du bois, ni les autres modèles. Leurs images doivent rester identiques.
- Ne montre jamais un rendu Blender en laissant croire qu'il vient du jeu : écris « Blender » ou « jeu » sur chaque image.
- N'annonce jamais « fait » pour une chose non vue à l'écran.

## 12. Compte rendu de chaque étape

En français, simple, dix lignes au plus : ce qui est visible maintenant ; les images ; la cadence avant et après ; les défauts restants ;
ce qui n'a pas été vérifié ; **une seule question**. Mets à jour `LIVRAISONS.md`, puis le graphe (`graphify update src`).

## 13. C'est réussi quand

1. À hauteur d'enfant, au cœur du bois, aucune image ne montre de pré ni deux pièces identiques côte à côte.
2. On reconnaît cinq silhouettes de sapins depuis la rive.
3. L'œil est conduit vers la cascade sans indication écrite.
4. On passe du pré à la forêt sans ligne visible au sol.
5. L'ambiance reste belle et lisible le matin, à midi, le soir et la nuit.
6. La fluidité tient le budget de la section 6.
7. Une commande par famille refait tous les modèles depuis zéro.

# Prompt : tous les objets de la taverne sous Blender, d'après l'image de référence

## 1. Mission

Analyse `docs/taverne/reference.webp` (ouvre l'image avant tout), puis fabrique sous Blender **tous** les éléments qu'on y voit, pour le bar du
jeu Aurelia. Demande de Hugo : « voici une première image du bar intérieur, analyse tout et commence à créer sur Blender tous les assets ».
But : une grande taverne médiévale chaleureuse, cartoon crédible, aux volumes généreux et aux matières riches. Ni low poly, ni photo.

L'image donne les **formes, les proportions, les couleurs et l'ambiance**. Le goût de Hugo donne la **matière** : bois vivant, veines creusées
qu'on sent, aucune lame jumelle, vrais reflets, lumière qui entre de façon réaliste, halos doux et sans vert. Un bois lisse est refusé.

## 2. Lire d'abord

`CLAUDE.md` ; dans `LIVRAISONS.md`, « Monde blanc et structure d'essai du bar » en entier ; `docs/DA.md` ; la skill `modele-3d`. Puis le code :

- `scripts/modeles/bar/blender/` : `atelier.py` (tour, planches, assemblage, rendu), `matieres.py` (bois, fer, verre, émail, lueur),
  `objets.py`, `cuisson.py` (lots qui partagent trois images), `bar.sh`. **C'est la chaîne à réutiliser**, pas à réécrire.
- `scripts/matieres/` (plancher, lambris, poutre, enduit) ; `scripts/modeles/chateau/blender/` (pierre) ; `scripts/modeles/fleurs/blender/` ;
  `scripts/modeles/manoir/blender/` (fenêtres, bois) ; `scripts/modeles/navire/blender/` (toile, bannières, lanternes).
- `src/essais/bar/` : `plan.js` (cotes), `mobilier.js` (places, collisions), `objets.js` (chargement), `moteur.js`, `jour.js` (lumière).

Déjà faits et validés par Hugo, à garder : table, table haute, table d'échecs, chaise, tabourets, échiquier, cible, fléchette, pinte, porte.
Si le code contredit ce prompt, le code a raison : signale-le.

## 3. Analyse de l'image (première lecture, à vérifier et compléter)

Recadre et agrandis chaque zone avant de modeler. Ne déduis jamais une forme d'une vignette. Les nombres « environ » sont à recompter.

### Composition et lumière

- Vue depuis une table au premier plan à gauche. Cheminée à gauche, escalier au fond au centre, long comptoir à droite sous une galerie,
  lustre au centre en haut. Très grande hauteur : la salle monte jusqu'à la charpente.
- Lumière chaude orangée (feu, bougies, lanternes) contre jour bleu des hautes fenêtres ; ombres violettes, jamais noires ; rayons visibles ;
  taches de soleil et reflets chauds sur les dalles.
- Emblème répété partout : fleur à trois pétales sur une tige courte, crème, proche d'un lys. Le dessiner **une fois**, en courbes, et le réutiliser.
- Palette : bois brun roux, pierre gris rosé, rouge profond, bleu gris, crème, fer sombre, verre ambré, vert du lierre.

### Inventaire

| Lot | Élément | Ce qu'on voit |
| --- | --- | --- |
| A. Lumières | Lustre | grande roue de bois à ferrures, environ 12 bougies sur coupelles et une au moyeu, suspendue par des chaînes à un anneau |
| | Lanterne | cage de fer à pans, verre ambré, petit toit, anneau ; versions suspendue et murale ; une dizaine dans la salle |
| | Bougies | cire épaisse coulée, trois hauteurs, soucoupe de terre |
| B. Cheminée | Foyer et manteau | arc de pierres taillées, jambages en gros blocs, hotte de pierre qui se resserre, épaisse poutre de bois en tablette |
| | Feu | bûches croisées, braises, flammes en langues larges |
| | Écu | bouclier de bois à bord épais, emblème en relief |
| | Dessus de tablette | bougies, pots, petit tonneau, chopes |
| C. Comptoir | Meuble | long, façade en panneaux de planches, plinthe, plateau épais qui déborde |
| | Arrière-bar | trois travées d'étagères sous arcs de bois, montants à chapiteau |
| | Tabouret rond | quatre pieds, barreaux, assise rouge ; quatre devant le comptoir |
| | Ardoises | deux, cadre de bois, écriture à la craie ; une pendue à la galerie, une au-dessus des étagères |
| | Bouteilles et pots | au moins six silhouettes de bouteilles (verre vert, brun, clair ; bouchon, étiquette), pots, cruches, bols |
| D. Table | Grande table ronde | plateau de planches épaisses, chant cerclé de bois, pied massif |
| | Chaise de taverne | dossier à traverses, montants carrés et robustes |
| | Couvert | chope de bois cerclée de métal, assiette, chemin de table rouge à emblème et liseré crème |
| | Vase | terre ocre à deux anses, bouquet de fleurs blanches à feuilles vertes ; une coupe basse fleurie sur le tonneau |
| E. Réserve | Tonneau | douelles bombées, cercles de fer rivetés, fond ; une version couchée plus petite |
| | Caisses | empilement en bas à droite : bois ou pierre, à trancher sur l'agrandissement |
| | Étagères murales | à droite de la cheminée et au fond à droite, garnies |
| F. Tissus et plantes | Bannières | pointe fendue, liseré crème, emblème ; rouge et bleu gris ; grande et petite |
| | Tapis | rouge, rectangulaire, bordure à motifs crème, emblème au centre |
| | Lierre | retombées sur la galerie et au-dessus de la cheminée, feuilles une à une, plusieurs longueurs |
| G. Architecture | Escalier | volée droite et large, limons épais, deux rampes, poteaux carrés, premières marches sur un socle de pierre |
| | Galerie | poutre de rive épaisse, garde-corps à lisses et poteaux, consoles courbes |
| | Arcs et poteaux | poteaux à base et chapiteau, grands liens courbes |
| | Charpente | poutres, contrefiches courbes, voliges |
| | Fenêtre gothique | arc brisé, petits plombs, encadrement profond ; haute et basse |
| | Murs et sol | pierre de taille ; dalles de pierre inégales, joints creux, usées et un peu luisantes |

Ajoute ce que cette liste oublie. Rien de visible ne doit manquer à la fin : tiens `docs/taverne/INVENTAIRE.md` (élément, zone de l'image,
cotes, quantité, lot, état : à faire, rendu Blender, en jeu, validé). « Validé » ne s'écrit que sur un oui de Hugo.

## 4. Échelle

- Joueur : enfant d'environ 1,3 m (mesure-le). Mobilier à taille d'adulte : table 0,75 m, assise 0,45 m, comptoir 1,05 à 1,10 m,
  tabouret de comptoir 0,72 à 0,78 m, marches 0,17 m. Cale chaque cote sur deux objets voisins de l'image et tiens compte de la perspective.
- Formes généreuses : épaisseurs 1,3 à 1,8 fois celles d'un vrai meuble, arêtes arrondies, légers défauts d'équerre. C'est le style de l'image.
- Salle actuelle : 15 × 11 m, murs de 5,2 m, faîtage à 8 m. Mobilier et objets doivent y tenir ; l'architecture se fait en modules.

## 5. Règles Blender

- Tout par script Python, graines fixes, refaisable d'une commande. Nouveau dossier `scripts/modeles/taverne/blender/`, qui **importe** les outils
  du bar. Ne modifie une fonction partagée que si les objets déjà validés restent identiques. Une commande `taverne.sh` : `etude`, `rendus`, `jeu`.
- Aucun modèle, photo, texture ou police téléchargés ; ni Meshy, ni générateur d'images. Pas de nouvelle dépendance.
- Blender en ligne de commande, `--background --factory-startup`, un seul à la fois. Commandes longues en arrière-plan.
- Bois : veines en creux, bouts en bois debout, chevilles, arêtes frottées plus claires, crasse dans les assemblages. Pierre : blocs inégaux, bords
  ébréchés, suie dans le foyer. Fer : martelé, sombre, poli aux contacts. Cire : translucide près de la flamme. Tissu : épaisseur, plis, ourlet.
- Images cuites : couleur, relief, et une image pour creux, rugosité et métal. **Jamais de lumière ni d'ombre portée cuites** : elles viennent du jeu.
- Origine au point de pose, axes du jeu, noms en français, un nœud par objet, prêt à être répété sans copie.
- Refuse toi-même une pièce si un cube ou un cylindre nu se devine, si deux pièces se traversent, si quelque chose flotte, si le bois paraît lisse,
  si une texture est étirée, ou si la silhouette noire ne se superpose pas à celle de l'image.

## 6. Disque et machine : à respecter avant tout

- Mac de 8 Go de mémoire. Le 25/12/2026 il ne restait que **956 Mo** de libre. Lance `df -h /System/Volumes/Data` avant chaque cuisson.
- Sous 700 Mo libres : n'ouvre pas Blender, arrête-toi et dis-le à Hugo.
- Travaux dans `captures/blender/taverne/`, 150 Mo au plus tant que Hugo n'a pas fait de place. `save_version = 0` (aucun `.blend1`), images
  intermédiaires en 8 bits, et tu effaces **tes** intermédiaires après chaque lot. Tu n'effaces rien d'autre.

## 7. Budgets

| Taille | Exemples | Triangles, près | Triangles, loin |
| --- | --- | --- | --- |
| Petit, répété | bougie, bouteille, assiette, chope | 300 à 1 200 | 80 à 200 |
| Moyen | tabouret, chaise, lanterne, tonneau, vase | 1 500 à 5 000 | 400 à 900 |
| Grand | lustre, table, comptoir (module), étagère | 5 000 à 12 000 | 1 000 à 2 500 |
| Pièce maîtresse | cheminée, escalier | 15 000 à 25 000 | 3 000 à 5 000 |

- Fichiers dans `public/modeles/taverne/`, 18 Mo au plus en tout, un fichier et trois images par lot, 2 048 points au plus.
- Fluidité : la salle est déjà à 17 à 19 ms par image. Au plus 3 ms de plus, tout posé, mesuré au même endroit en alternant avec et sans.
- Lumières : au plus **deux** vraies sources nouvelles (feu, lustre), une seule avec ombres. Bougies et lanternes : matière lumineuse, halo doux et lueur
  calculée sans source réelle. Flammes animées dans le jeu, jamais deux au même rythme.

## 8. Étapes

| # | Travail | Ce que tu montres |
| --- | --- | --- |
| 0 | Agrandissements, analyse complète, inventaire coté, emblème en courbes | inventaire et emblème ; **enchaîne sans attendre** |
| 1 | Pièces témoins finies : lanterne, bougie, tonneau, tabouret rouge, une bannière | chaque pièce à côté de son agrandissement, une vue groupée à la lumière de l'image, et les mêmes en jeu. **ARRÊT** : ce niveau devient la règle |
| 2 | Lots A et B : lustre, bougies, cheminée, feu, écu | rendus, puis en jeu |
| 3 | Lot C : comptoir, arrière-bar, ardoises, bouteilles | rendus, puis en jeu. **ARRÊT** |
| 4 | Lots D et E : table, chaise, couvert, vases, tonneaux, caisses, étagères | rendus, puis en jeu |
| 5 | Lot F : bannières, tapis, lierre | rendus, puis en jeu. **ARRÊT** |
| 6 | Lot G : modules d'architecture, et un plan coté de la salle agrandie comme sur l'image | rendus et plan. **ARRÊT** avant de changer la salle |
| 7 | Salle complète, même cadrage que la référence | image et référence côte à côte, midi, soir et nuit, bilan |

L'image ne ressemble pas au plan actuel : cheminée, escalier central, galerie, dalles de pierre et comptoir n'y sont pas ou sont ailleurs. Fabrique
d'abord les pièces ; ne modifie ni les murs, ni le plancher, ni `plan.js` avant l'accord de l'étape 6.

## 9. Dans le jeu

- Seulement la page d'essai `http://localhost:5174/monde-blanc.html` : rien dans la vraie carte. Jusqu'à l'étape 6, montre les pièces avec une option
  d'adresse (par exemple `?taverne`) pour que le bar actuel reste intact, avec ses clients, sa porte, ses sons et sa blague.
- Une autre session, « Monde test blanc : structure intérieure du bar », travaille dans `src/essais/bar/` : relis chaque fichier juste avant de le
  modifier, n'écrase rien, mets ton code dans de nouveaux fichiers dès que possible.
- Serveur `ile`, port 5174, seul autorisé. Hugo y joue : ne pilote pas son onglet, demande avant de le prendre, regroupe les écritures dans `src/`.
  Jamais Google Chrome.
- Collisions simples et justes pour ce qui arrête le joueur ; rien pour les petits objets. Fichier illisible : la page doit continuer sans lui.

## 10. Vérifier

- Pour chaque pièce : image à côté de son agrandissement, silhouette noire comparée, triangles, poids. Cherche ce qui cloche et corrige avant de montrer.
- Sur chaque image, écris « Blender » ou « jeu ». Ne dis jamais « fait » pour une chose que tu n'as pas vue à l'écran.
- Tests : `npx vitest run tests/bar-structure.test.js` reste vert ; ajoute `tests/taverne.test.js` (inventaire complet, budgets, cotes, noms, collisions).
  Avant de livrer, suite complète par quarts, l'un après l'autre : `npx vitest run --shard=1/4 --maxWorkers=2 --minWorkers=1`.

## 11. Interdits et compte rendu

- Ni commit, ni publication, ni changement de branche, ni suppression de ce que tu n'as pas créé, sans l'accord de Hugo.
- À chaque arrêt, dix lignes simples en français : ce qui se voit, les images, les mesures, les défauts restants, une seule question.
- À la fin de chaque étape : `docs/taverne/INVENTAIRE.md` et `LIVRAISONS.md` ; à la fin d'un lot, `python3 scripts/monde/graphe.py`.

## 12. C'est réussi quand

1. Au même cadrage, la salle se reconnaît du premier coup d'œil à côté de l'image.
2. Chaque ligne de l'inventaire a sa pièce, et chaque pièce supporte un gros plan.
3. Le bois a de la profondeur, la pierre du poids, et la lumière chaude du feu répond au bleu des fenêtres.
4. Les budgets sont tenus et une seule commande refait chaque lot depuis zéro.

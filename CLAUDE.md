# Archipel — consignes pour l'IA

Jeu web 3D (Three.js r170, Vite, Vitest) : un monde ouvert peint, « L'archipel des souvenirs » (6 × 4 km,
`src/world/archipel.js`), exploré à pied, en bateau et en vol. Tout le code, les commentaires et les
documents sont en français.

## Lire d'abord

1. `LIVRAISONS.md` : ce qui est livré (locomotion, épée, sauvegarde, fabrication, modèles, îles, manette,
   audio), où ça vit, comment le vérifier, et l'état courant (travail non commité, tests en échec).
2. `graphify-out/GRAPH_REPORT.md` : carte du code (communautés, nœuds centraux, liens inattendus).
   Pour une question d'architecture (« qu'est-ce qui appelle X ? », « comment Y rejoint Z ? »), interroger
   le graphe avant de parcourir les fichiers : `graphify query "<question>"`. Après un changement :
   `python3 scripts/monde/graphe.py` (code, assets en place dans la carte et niveaux graphiques).
3. Selon la tâche : `README.md` (commandes, déplacements, sauvegarde, arborescence), `docs/DA.md` (règles
   des modèles 3D), `docs/modeles-arborescence.md`, `.claude/agents/equipe-production.md` (équipe
   d’agents : Evis, Evis-critique, archipel-calibrateur, archipel-critique, locomotion-physique,
   archipel-integrateur), `docs/PRODUCTION.md` (workflow des 19 zones : journal `production/journal.jsonl`,
   `npm run prod`, carte de chantier `/dashboard.html#chantier`).
   Rendu : `docs/RENDU.md` (banc de captures, métriques, portes, machine à états des chantiers de rendu,
   `/dashboard.html#rendu`).
4. Quand tu diriges l'équipe (tu es alors le **directeur général**) : `docs/direction/SOCLE.md` (méthodes de
   créateurs reconnus traduites en critères, ordre de priorité, fiche de brief type) ; pour un bâtiment, une rue,
   une place ou un intérieur, `docs/direction/DETAILS-ENVIRONNEMENT.md` (sept couches de détail, grille de revue,
   références dans `docs/direction/references/`).

## Toujours monter en qualité graphique (demande de l'utilisateur, 23/12/2026)

Le graphe est la mémoire graphique du projet : chaque asset en place y porte son niveau (1 à 5) et son prochain pas.
Pour tout travail qui se voit à l'écran :

1. **Avant** : lire le niveau et le prochain pas de l'asset, en tête de `graphify-out/GRAPH_REPORT.md` ou par
   `graphify query "prochain pas graphique <asset>"`. Les écrire dans le plan.
2. **Pendant** : faire monter l'asset travaillé, jamais le laisser redescendre. Un nouvel asset entre dans la carte au
   niveau 3 au moins. Monter, c'est rendre plus crédible (forme, matière, relief, lumière, vue de loin), pas ajouter des
   triangles : le design voulu par l'utilisateur, `docs/DA.md` et la fluidité passent avant.
3. **Juger** sur des images avant et après au même cadrage, à côté de la référence, en cherchant ce qui cloche. Le niveau 5
   demande la validation de l'utilisateur en jeu : ne jamais l'écrire à sa place.
4. **Après** : écrire le nouveau prochain pas (et les preuves) dans `scripts/monde/niveaux.json`, puis lancer
   `python3 scripts/monde/graphe.py`. Le script calcule le niveau et s'arrête s'il baisse.
5. **Limite** : ne travailler que l'asset demandé ; proposer en fin de livraison un seul autre asset, le plus visible
   parmi les plus bas, sans le commencer.

## Règles essentielles

- `git add` avec des chemins explicites, jamais `-A` ni `.` ; tests verts (`npm test`) avant de commiter.
- Modèles 3D : skill `modele-3d` et `docs/DA.md` ; `npm run modeles:empreinte` ne doit changer que pour le
  modèle travaillé.
- Tests en jeu : `__ile.game.skipSave = true` avant toute téléportation et après chaque rechargement ;
  serveur unique (décision du 21/11/2026) : copie principale, configuration `ile`, port 5174, où l'utilisateur
  joue aussi ; plus de version de jeu dans les worktrees.
- Aucune nouvelle dépendance npm sans accord de l'utilisateur.
- À chaque livraison : mettre à jour `LIVRAISONS.md` (domaine et « État courant »), puis le graphe.

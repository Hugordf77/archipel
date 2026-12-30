# Château-cité du Sommet givré : plan

Choix de l'utilisateur, 23/12/2026 (« je trouve le design du château moche et pas assez convaincant », puis « Château-cité »). Remplace la
direction de `PLAN.md` (château de conte), dont les modules restent réutilisables (`modules.py`, `pieces.py`).
Référence : `captures/references-realisme/cible-vue-de-haut.webp`.

## Dessin
- **Éperon** au lieu du disque plat de 76 m : ville basse à 146 m d'altitude (environ 360 × 230 m), palais à 170 m, donjon à 194 m. Vallée abaissée au
  sud et sous le pont, pour que le village voie le pied de la cité. Une falaise à l'est, un rocher au sud-est.
- **Silhouette** : le donjon domine l'ouest (flèche à 358 m), la cité descend vers l'est jusqu'au grand pont (six arches, 136 m). Remparts à arcades et
  contreforts, tours rondes et carrées de hauteurs inégales, 120 maisons et arbres dans la ville basse, quatre chutes d'eau.
- **Couleurs** : pierre miel, ardoise bleu sourd, toits de tuile brune en ville, vitraux dorés, or et rouge en touches rares.

## Étapes
1. **Silhouette (ARRÊT)** : faite et validée le 23/12/2026 (« Oui, continue »). `Blender --background --factory-startup --python
   scripts/modeles/chateau/blender/cite.py -- captures/blender/cite [vues]` (quelques secondes) ; planche `captures/blender/cite/planche.jpg`.
2. **Modules sculptés** : pierre en relief, arcades creusées, toits, maisons ; un morceau témoin fini, à côté de la référence (ARRÊT).
   Morceau témoin fait et validé le 23/12/2026 (« Oui, continue ») : tour ronde, rempart à arcades et contreforts, deux maisons à
   colombages, haut de la falaise. `Blender --background --factory-startup --python scripts/modeles/chateau/blender/cite_temoin.py
   -- captures/blender/cite/temoin [vues] [échantillons] [échelle %]` (environ 3 min) ; planche `captures/blender/cite/temoin/planche.jpg`.
   Source d'environ 8,7 millions de triangles : elle ne va pas telle quelle dans le jeu, elle sert à cuire les images de relief et
   de couleur posées sur des formes légères (étape 3). Reste à faire : tours carrées, donjon, pont, falaise complète.
3. **Assemblage** en trois versions (près, loin, silhouette), budget mesuré en jeu.
   **3a, version légère du morceau témoin** (23/12/2026, validée : « Oui, continue ») : 8 885 triangles de près, 3 693 de loin, au lieu de 8,7 millions.
   - Deux feuilles d'images de 2048 px partagées par toute la cité (1 Mo en tout), plan dans `cite_plan.py` : feuille 0 en bandes répétables
     (pierre, taille, ardoise, tuile, crépi, poutre, pastilles unies), feuille 1 en façades (étages, rez-de-chaussée, pignon, vitrail).
   - Refaire, un Blender à la fois : `cite_matieres.py -- captures/blender/cite/leger 32` (2 min), puis `python3 cite_images.py
     captures/blender/cite/leger captures/blender/cite/leger/jeu`, et `cite_leger.py -- captures/blender/cite/leger/jeu` (3 s).
   - Banc : `/scripts/modeles/chateau/banc_cite.html` (matières dans `cite_rendu.js`), `__cite.comparer()` pour la durée d'image.
   - Mesure (1920 × 1440, ombres refaites à chaque image, cas alternés, médianes de la série la plus stable) : image vide 7,1 ms, trente morceaux
     de près 10,2, château actuel (245 514 triangles) 11,6 ; vus de 260 m : 7,2, 9,0 et 8,8. L'autre série était bruitée, même ordre.
     Banc seulement : ni le monde, ni le donjon, la falaise et les chutes ne sont comptés.
   - Écarts avec le morceau sculpté : pas de lierre, pierre plus régulière et plus jaune, dalles sans relief, pas d'arcature sous la
     couronne de la tour ronde. À reprendre à l'assemblage.
   - Comparaison : `captures/blender/cite/leger/comparaison.jpg` ; nuit : `nuit.jpg`, même dossier.
   **3b, cité entière au banc** (23/12/2026, suite acceptée : « Oui, creuse ») : donjon, palais, cinq nefs, quatre tours carrées, 92 maisons, deux ponts (six et cinq
   arches), falaise, lierre. 31 pièces répétées, `cite.glb` 9,5 Mo ; 854 000 triangles si tout était de près, 273 000 si tout était de loin.
   - Refaire : `cite.py -- captures/blender/cite plan` (relevé de la silhouette et relief), puis `cite_ville.py -- captures/blender/cite
     captures/blender/cite/leger/jeu` (environ 30 s). Classe `Cite` dans `cite_rendu.js` : version près ou loin choisie pièce par pièce, tri par champ.
   - Banc : `/scripts/modeles/chateau/banc_ville.html`, `__ville.vue(nom)`, `__ville.heure(h)`, `__ville.comparer()`.
   - Mesure (1920 × 1216, ombres refaites à chaque image, cas alternés, médianes ; relief seul, cité, château actuel) : de face à 640 m 12,3, 14,8
     et 12,9 ms (série bruitée) ; au pied 7,7, 10,7 et 8,8 ; au-dessus de la ville 7,8, 10,3 et 8,9. Soit 1,4 à 1,9 ms de plus que le château actuel,
     dessiné ici d'une matière unie. 50 à 123 dessins, 260 000 à 335 000 triangles à l'écran. Monde, chutes d'eau et arbres non comptés.
   - Repris de 3a : pierre plus pâle et moins régulière, lierre, pavés en relief, arcature sous la couronne des tours.
   - Restent : chutes d'eau, arbres de la ville et du pied des murs (ceux du jeu, à la mise en place), rues un peu nues (ni étals, ni puits, ni
     lanternes), une tour du donjon qui sort du toit de la nef ouest.
   - Planche : `captures/blender/cite/leger/cite-entiere.jpg`.
4. **Terrain** : fait le 23/12/2026 (« Oui, creuse »), vu en jeu, avis attendu. Forme dans `scripts/monde/eperon.mjs`, écriture par
   `node_modules/.bin/vite-node scripts/monde/poser-eperon.mjs` (`ESSAI=1` : sans écrire ; `ANNULER=1` : relief d'avant).
   - Sauvegarde : `docs/atelier-monde/sauvegardes/2026-12-23-avant-chateau-cite/` (relief, sentiers, objets posés). Le script s'arrête si le
     relief ou les sentiers ont été retouchés depuis.
   - Ville basse plate à 146 m, bord en pente sous les futurs remparts, vallée dégagée, falaise d'en face à 146 m, rocher du petit pont à 112 m,
     quatre gorges prêtes pour les chutes d'eau.
   - « Sentier du Château » : 1,2 km, du lac jusqu'au bout du futur grand pont (belvédère). Il évite les vallons creusés par les rivières.
   - L'ancien château est posé sur l'éperon en attendant (190 → 146 m). Sa pose a une altitude fixe (`y`, `archipel.js`) : seul son disque est
     protégé, sans butte ni rampe (`poserSocles`, `gen/edition.js`). Son accès à pied a disparu avec la rampe : il reviendra avec le grand pont.
   - Reste pour l'étape 5 : collisions de la cité et du pont, pas d'arbres dans la ville hors du disque de l'ancien château.
   - Vues : `captures/eperon-planche.jpg`.
5. **Mise en place** : codée le 23/12/2026 (« Oui, remplace »). Vue de loin par Hugo (« incroyable seulement c'est sombre »), pierre éclaircie ensuite.
   PAS ENCORE vérifié en jeu : marche dans la cité, chutes d'eau, nuit, fluidité, nouvelle clarté.
   - Dessin `src/world/cite/Cite.js` (les bancs le lisent par `cite_rendu.js`), posé par `world/env/chateau.js`, fichiers dans `public/modeles/cite/`.
     L'ancien `public/modeles/chateau.glb` reste dans le dépôt, il n'est plus chargé.
   - Ajouts de `cite_ville.py` : porte ouverte au bout du grand pont, deux grands escaliers (ville → palais → donjon), lanternes.
   - Sols, escaliers, ponts : `cite/plan.js` (mêmes cotes que `cite_ville.py`). Murs : `cite/murs.js`, carte au demi-mètre `murs.bin`, à refaire après
     tout changement du dessin par `node_modules/.bin/vite-node scripts/modeles/chateau/murs.mjs`.
   - Terre à 145,5 m, un demi-mètre sous les pavés. Ni arbres (`emprise` de la pose), ni herbe (`dansVille`) dans la ville.
   - Deux chutes d'eau au pied des remparts (`CHUTES`) ; les deux gorges sous le grand pont restent sèches.
   - Clarté : `REGLAGE` (`clair`, `loin`, `ombre`, `creux`) ; pierre de 0,53 à 0,76 de près et 0,82 de loin, ardoise presque inchangée.
   - Puis « mur plus blanc et bleu mi marine » : pierre blanche (`sature`, `teinte`, `clair`), toits d'ardoise en bleu mi-marine après un essai pastel vif, puis « rajoute la texture sur les toits » : ardoises plus
     contrastées de près, grands rangs dessinés au loin (`rangsToit`, 4 à 8 pixels de haut à toute distance) : `REGLAGE.toit` de près, `toitLoin` plus dense au loin.
     Les tuiles rouges des maisons ne changent pas. Avis de Hugo attendu.
   - Test : `tests/cite.test.js`.

`site.bin` : relief du site sans l'ancien château (351 × 351 points tous les 4 m, coin −964, −2552).

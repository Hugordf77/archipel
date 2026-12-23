# Textures des matières

Pile de 6 couches de 1024 × 1024 (de haut en bas) : pierre, enduit, bois, ardoise, fer, mousse.
`couleur.jpg` : détail de couleur (texel divisé par la couleur moyenne, centré sur 0,5 ; la couleur de base vient
des sommets du modèle), sauf la mousse, gardée en couleur réelle. `relief.jpg` : R, G = normale (OpenGL), B = rugosité.

Sources : Poly Haven (https://polyhaven.com), licence CC0, téléchargées le 05/12/2026 en 1K :
rock_surface (pierre), patterned_clay_plaster (enduit), rough_wood (bois), rock_face_04 (ardoise),
rust_coarse_01 (fer), concrete_moss (mousse).

## Matières procédurales du manoir BAT-024

`manoir-couleur.jpg`, `manoir-relief.jpg`, `manoir-creux.jpg` : six couches de 1024 × 1024 (de haut en bas) : roche, pierre
de taille, enduit, chêne, ardoise, fer. Faites pour le jeu, sans photo : nœuds Blender
(`scripts/modeles/manoir/blender/matieres.py`), empilées par `scripts/modeles/manoir/empile.py`. Couleur et relief : même
codage que ci-dessus, couleur lue × 2 ; creux : R = hauteur, G = occlusion.

## Catalogue de matières (22/12/2026)

`catalogue-couleur.jpg`, `catalogue-relief.jpg`, `catalogue-creux.jpg` : huit couches de 1024 × 1024 (de haut en bas) : roche,
pierre de taille, enduit, chêne, ardoise, fer, mortier, verre au plomb. Faites pour le jeu, sans photo : nœuds Blender
(`scripts/matieres/catalogue/*.py`, cuites par `scripts/matieres/matieres.sh [noms]`, empilées par `matieres.sh installer`).
Même codage que celles du manoir ; verre : couleur vraie, masque du plomb en R de « creux », pentes × 5. Lues par les matériaux à
l'option `catalogue`. Banc avant / après : `/matieres.html`.

## Terre des sentiers

`terre-couleur.jpg` (couleur, creux assombris) et `terre-relief.jpg` (R, G : pente du relief, 128 = plat, pente vraie =
(rg × 2 − 1) / 0,55 ; B : hauteur, de −16 à +34 mm) : 2048 × 2048 pour 2,4 m, sans raccord. Faites pour le jeu, sans photo : nœuds Blender
(`scripts/modeles/terre/blender/terre.py`, lancé par `terre.sh`). Lues par `src/render/shaders/terre.js`.

## Litière du bois de sapins

`litiere-couleur-0.jpg` et `-1.jpg` (épaisse, clairsemée ; 2048 × 2048), `litiere-relief-0.jpg` et `-1.jpg` (R, G : pente du relief,
128 = plat ; B : hauteur ; 1024 × 1024), sans raccord. Faites pour le jeu, sans photo : aiguilles, brindilles et humus modelés dans Blender
(`scripts/modeles/sousbois/blender/jeu.py`, lancé par `sousbois.sh jeu litiere`). Lues par `src/render/shaders/litiere.js`.

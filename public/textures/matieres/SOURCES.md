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

## Terre des sentiers

`terre-couleur.jpg` (couleur, creux assombris) et `terre-relief.jpg` (R, G : pente du relief, 128 = plat, pente vraie =
(rg × 2 − 1) / 0,55 ; B : hauteur, de −16 à +34 mm) : 2048 × 2048 pour 2,4 m, sans raccord. Faites pour le jeu, sans photo : nœuds Blender
(`scripts/modeles/terre/blender/terre.py`, lancé par `terre.sh`). Lues par `src/render/shaders/terre.js`.

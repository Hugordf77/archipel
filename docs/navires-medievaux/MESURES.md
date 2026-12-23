# Navires médiévaux : mesures de l'étape 0 (23/12/2026)

Schéma : `schema-cote.png`, refait par `python3 scripts/modeles/navire/schema.py`. Échelle : 21,94 pixels par mètre sur la vue de
côté du bas (coque de 32 m, de la pointe de l'avant à la galerie). Hauteurs depuis le dessous de la quille ; distances depuis la
pointe de l'avant.

## Référence

| Partie | Mesure |
| --- | --- |
| Longueurs | coque 32,0 m ; hors tout 35,6 m ; quille 21,9 m |
| Largeurs (à 5 % près) | coque 9,6 m de dos, 10,3 m de face ; à la ligne d'eau 8,0 m ; galerie 5,6 m |
| Mâts (distance) | misaine 6,2 m ; grand mât 14,7 m ; artimon 25,2 m |
| Pointes des mâts | misaine 18,5 m (vue du haut) ; grand mât 21,3 m ; artimon 17,6 m |
| Vergues (hauteur) | misaine 14,4 m ; grande 17,6 m ; artimon 15,3 m ; longueur de la grande : environ 9 m |
| Voiles (hauteur) | 5,6 m ; 8,0 m ; 5,8 m |
| Hunes | 13,2 et 18,5 m |
| Ligne | creux du pont 4,5 m ; pointe de l'avant 8,2 m ; dunette 7,8 m ; galerie de 5,7 à 8,8 m |
| Beaupré | bout à 10,1 m, montée d'environ 20° |
| Lanternes | milieu 14,0 m ; côtés 11,9 m |
| Sabords | quatre en ligne tous les 3,0 m, centre à 3,3 m, plus deux superposés vers l'arrière |

- L'image se contredit : sur les vues de côté les vergues sont tournées d'environ 33°, de face et de dos elles sont droites ; la pointe de
  misaine manque sur la vue du bas ; de face et de dos, deux voiles l'une sur l'autre.
- Avec 2,0 m sous l'eau, le bas des sabords est à 0,8 m au-dessus ; avec 2,5 m, il n'est plus qu'à 0,3 m.

## Navires actuels

- 19 navires ; coque de 29 à 39 m ; grand mât de 19 à 25 m au-dessus de l'eau ; 1,4 à 1,9 m sous l'eau. 10 566 triangles de près, 3 698 de loin.
- Eau sous la future coque (32 m), à toutes les places : 4,8 m au moins.
- Coût de toute la flotte (`scripts/rendu/navires.js`, `cout` : image entière, montrée et masquée en alternance, 1 280 × 960, qualité moyenne) :

| Vue | Image avec | Écart avec / sans |
| --- | --- | --- |
| Rive (255 ; −160) | 14,4 ms | −0,2 ms |
| Port (−8 ; −127) | 10,5 ms | 0,0 ms |
| Trois quarts, à 46 m | 10,8 ms | −1,5 ms (le navire cache de l'eau, plus chère à dessiner) |

- En vue de trois quarts, la flotte ajoute 10 appels de dessin et 78 000 triangles. Cadence dans le navigateur intégré : 30 à 36 images par
  seconde, avec 33 ms entre deux images le plus souvent ; cause du palier non établie, comparer donc les millisecondes de `cout`.
- Captures : `captures/navires-e0-*.png`, planche `captures/navires-e0-planche.jpg` (`scripts/rendu/planche_navires.py`).

## Nouvelle flotte (étape 6, 23/12/2026)

- 40 navires en route (un tous les 109 m) et 8 au mouillage ; coque à la vraie grandeur, plus ou moins 5 %.
- Route : 4,4 km ; au moins 17 m d'eau de plus de 2,9 m de fond de chaque côté de la ligne ; virage le plus serré : 72 m de rayon.
- Coût (`cout(__ile, { quoi: 'ancien' })` : nouvelle flotte et 19 anciens navires en alternance, 1 125 × 1 050, qualité moyenne) :

| Vue | Image avec la nouvelle flotte | Écart avec l'ancienne |
| --- | --- | --- |
| Derrière un navire, sillage | 12,2 ms | +0,2 ms |
| Mouillage | 12,9 ms | +0,2 ms |
| Convoi | 11,5 ms | +0,3 ms |
| Rive (255 ; −160) | 14,2 ms | +0,5 ms |

- Contact : un navire lancé sur le nageur et sur le bateau du joueur les écarte ; ni l'un ni l'autre n'est entré dans la coque.
- Captures : `captures/navires-e6*.png`, planche `captures/navires-e6-bilan.jpg`.

# Fontaine de la place — STR-029

Dossier `src/models/ouvrages/fontaine-place/` · Ouvrages et aménagements · sans planche de référence

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| STR-029 | Fontaine de la place | Brouillon | `part:fontaine_place` | 3,33 × 2,92 × 3,33 | 4 000 triangles (accordé le 29/11/2026 pour l'eau animée) |

## DA retenue

Fontaine de place « très travaillée », demandée le 29/11/2026 ; distincte de la petite fontaine de
l'échoppe (DEC-018). Repère : pied à l'origine, face vers +Z ; cotes dans `physique.js` (`BASSIN`,
`VASQUE`, `COUPE`, `EPI`).

- **Bassin octogonal** (profils tournés à facettes franches) sur une marche de 12 cm : mur extérieur,
  margelle moulurée (tore et bec), mur intérieur ; huit panneaux de pierre rose en relief, une rosette au
  centre de chacun ; pommes de pin à quatre angles de la margelle.
- **Pied central** tourné en balustre, quatre mascarons de pierre rose et quatre becs de laiton tournés
  vers le dehors, qui crachent un filet d'eau courbe dans le bassin.
- **Grande vasque** (r 0,95 m) au bord festonné : six lobes (le rayon ondule au-dessus du bord,
  `festonner`), un filet par lobe qui retombe dans le bassin.
- **Fût** à bague de pierre rose, **petite coupe** festonnée (r 0,5 m, six lobes) qui déborde en six filets
  dans la grande vasque, **épi** en bouton et **jet** d'eau.
- **Eau animée** (demande du 29/11/2026 : « une vraie animation avec l'eau ») : la fiche construit la
  pierre et les plans d'eau par l'élément de lieu (`eauAnimee: true`), puis ajoute l'eau vivante
  (`eauAnimee()`), animée à chaque image (catalogue, poses du mode Création) :
  - **écume qui coule** : une bouffée claire descend chacun des seize filets (couleurs des sommets mises à
    jour, demi-sinus de 32 % de la longueur, 0,9 longueur par seconde, phases décalées) ;
  - **rides** : anneaux plats qui partent du pied, du fût et de l'épi, s'élargissent sur les trois plans
    d'eau (périodes 3,2 s, 2,6 s, 2 s ; trois, deux et une rides décalées), pâlissent vers la couleur de
    l'eau et s'enfoncent sous la surface en fin de course ; même identifiant de contour que les plans
    d'eau, donc sans trait d'encre ;
  - **jet qui pulse** (deux sinus, ± 14 % en hauteur) ;
  - **huit gouttes** qui jaillissent du jet en parabole et retombent dans la coupe (période 1,1 s).
  Sans la fiche (élément de lieu seul : îles générées, mesures de physique), l'eau reste immobile avec une
  couronne de gouttes qui tourne (pièce `anim` du contrat des lieux).
- **Couleurs** : eau `#8fd3e8`, filets `#bfe9f4`, écume `#f0fbff` ; pierre crème `#e3d8c6`, foncée
  `#c4b49b`, rose `#e7c3b3`, laiton `#d8b06a` ; aucun noir.
- **Physique** : un cercle de 1,52 m sur le bassin (on ne marche pas dans l'eau) ; la marche reste libre.

Règles communes : `docs/DA.md`.

## Mesures (`node scripts/modeles/mesure.mjs STR-029 --json`, 29/11/2026)

| Mesure | Valeur | Règle | ok |
| --- | --- | --- | --- |
| Triangles | 3 790 fin · budget 4 000 (pierre 2 142, filets 1 024, rides 336, jet 80, gouttes 288) | ≤ budget ; ≤ 4 000 : pas de version allégée | oui |
| Gabarit | 3,33 × 2,92 × 3,33 m (registre identique) | ± 25 % du registre | oui |
| Couleurs | aucun noir | jamais de noir pur | oui |
| Physique / forme | 1 obstacle : 93 % de l'emprise, débord 0,12 m | débord ≤ 0,4 m | oui |
| Facettes | gouttes à 6 segments ; pommes de pin à 6 pans | indicatif | — |

## Écarts restants

- Posée par la génération des îles (géométrie fusionnée), l'eau ne coule pas : seule la couronne de gouttes
  tourne. L'eau vivante n'existe que construite par la fiche (catalogue, mode Création).
- 17 appels de dessin (filets, 6 rides, jet, 8 gouttes) : à regrouper si la fontaine se multiplie.
- Pas de son.
- Vue de très bas, la marche (claire, 12 cm) ne se lit que par son trait d'encre.

## Historique

- 29/11/2026 : création (2 986 triangles) ; la nappe de la petite coupe, trop opaque, remplacée par six
  filets ; brouillon au catalogue.
- 29/11/2026 : eau animée (écume qui coule, rides, jet qui pulse, gouttes), budget porté à 4 000 avec
  l'accord de l'utilisateur (3 790) ; becs de laiton tournés vers le dehors.

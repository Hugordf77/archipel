# Manoir aux tourelles — BAT-024

Dossier `src/models/batiments/manoir-tourelles/` · Bâtiments · planche de référence : `reference.png`

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| BAT-024 | Manoir aux tourelles | Brouillon | `part:manoir_tourelles` | 13,98 × 17,09 × 11,53 | 95 000 triangles (allégé : 4 000) |

## DA retenue

Manoir de conte asymétrique d'après la planche quatre vues fournie le 29/11/2026, en style réaliste détaillé
(05/12/2026). Le plan, les corps de bâtiment, les baies et les abords sont décrits en tête d'`index.js` ; les cotes sont
dans `physique.js`.

**Pièces communes** (22/12/2026, `src/models/kit/maison/`) : le manoir est assemblé avec les pièces de l'atelier des maisons
(`maison.js` : murs de moellons ajustés et leur mortier, pans de bois, fenêtres, toits creusés, galeries, appentis, lanternes,
cheminées, tourelle à huit pans ; `appareil.js`, `matiere.js`). Chaque pierre, ardoise et poutre reste une pièce sculptée dans
Blender (`pieces.js`, données `pieces.gen.js`, source `scripts/modeles/manoir/blender/pieces.py`), étirée aux cotes voulues.

**Matières du catalogue** (`scripts/matieres`, codes 11 à 17) : roche, pierre de taille, enduit, chêne, ardoise, fer, mortier, plus
le vitrage au plomb (sommets `aTint` −2 ; les autres bâtiments gardent −1). Elles se posent dans le repère de chaque pièce
(`aLoc`) ; la couleur reste celle du modèle. Vue seule du modèle : `/atelier.html`.

**Physique** : les pans se creusent de 0 à 13 cm (`courber`) ; `physique.js` les abaisse de la moyenne (`CREUX`, 7 cm). Les petits
toits des galeries de façade sont marchables (`AUVENTS`).

**Géométrie partagée** : une seule par version, pour toutes les poses (`FAITS`). Les faces personnalisées du mode Création
sont repérées par rang de triangle : si le maillage change, reporter les repères de `src/world/poses.json`.

## Écarts restants

- Mains courantes du perron sans balustres.
- Version allégée : mêmes matières, pierres et ardoises d'un bloc par rang.
- Pas d'intérieur visitable.

## Historique

- 29/11/2026 : création d'après la planche.
- 05/12/2026 : style réaliste (pierres et ardoises une à une, photos de matières, lierre), budget 45 000.
- 06/12/2026 : pièces sculptées et matières procédurales faites dans Blender, portes en planches, marches en dalles, coyau
  en ardoises ; budget 95 000 accordé par l'utilisateur ; 44 462 → 94 292 triangles.
- 22/12/2026 : remonté d'après la planche avec les pièces communes et les matières du catalogue ; galeries couvertes, tourelles à huit
  pans, vitrage au plomb ; volets, bannière et gouttière retirés (absents de la planche) ; 94 292 → 94 863 triangles (allégé
  3 494). La face repeinte d'une pose (−18,64 ; −201,51), repérée par rang de triangle, a été retirée de `poses.json`.

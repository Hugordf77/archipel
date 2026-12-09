# Manoir aux tourelles — BAT-024

Dossier `src/models/batiments/manoir-tourelles/` · Bâtiments · planche de référence : `reference.png`

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| BAT-024 | Manoir aux tourelles | Brouillon | `part:manoir_tourelles` | 13,68 × 16,7 × 11,46 | 95 000 triangles (allégé : 4 000) |

## DA retenue

Manoir de conte asymétrique d'après la planche quatre vues fournie le 29/11/2026, en style réaliste détaillé
(05/12/2026). Le plan, les corps de bâtiment, les baies et les abords sont décrits en tête d'`index.js` ; les cotes sont
dans `physique.js`.

**Pièces sculptées dans Blender** (06/12/2026, `pieces.js`, données `pieces.gen.js`) : chaque pierre, ardoise et poutre
est une pièce sculptée, étirée aux cotes voulues.

| Pièce | Modèles | Triangles | Où |
| --- | --- | --- | --- |
| moellon (angles cassés par des plans, face bosselée) | 16 | 33 à 34 | murs du rez, pied des tourelles |
| pierre de taille (arêtes nettes, coins épaufrés) | 8 | 29 à 30 | chaînes d'angle, piédroits, linteaux, appuis |
| ardoise clivée (bord bas rongé, dessus gauchi) | 10 | 12 | tous les toits, flèches et coyaux |
| bois équarri à l'herminette, plaqué ou plein | 5 + 5 | 28 / 44 | pans de bois, poteaux, rives, galeries |
| bloc chanfreiné taillé sur mesure (`bloc`) | — | 60 environ | claveaux, contreforts, murets, marches, cheminées, planches des portes |

**Matières procédurales** (codes 11 à 16 de `render/builder.js`) : roche, pierre de taille, enduit, chêne, ardoise, fer,
calculées par des nœuds Blender et cuites sans raccord en 1 024 px (relief vrai en millimètres, rugosité, hauteur,
occlusion). Elles se posent dans le repère de chaque pièce (attribut `aLoc`) : le fil suit chaque poutre, chaque pierre
montre un autre morceau de roche. La couleur reste celle du modèle (sommets) ; la mousse part des creux.

**Refaire les pièces ou les matières** : `scripts/modeles/manoir/` (`blender/matieres.py`, `blender/pieces.py`,
`empile.py`).

**Géométrie partagée** : une seule par version, pour toutes les poses (`FAITS`). Les faces personnalisées du mode Création
sont repérées par rang de triangle : si le maillage change, reporter les repères de `src/world/poses.json` (deux poses).

## Écarts restants

- Fleurs des jardinières et pots : volumes simples, sans matière.
- Petites fenêtres des tourelles : arc en deux planches.
- Version allégée : mêmes matières, pierres et ardoises d'un bloc par rang.
- Pas d'intérieur visitable.

## Historique

- 29/11/2026 : création d'après la planche.
- 05/12/2026 : style réaliste (pierres et ardoises une à une, photos de matières, lierre), budget 45 000.
- 06/12/2026 : pièces sculptées et matières procédurales faites dans Blender, portes en planches, marches en dalles, coyau
  en ardoises ; budget 95 000 accordé par l'utilisateur ; 44 462 → 94 292 triangles.

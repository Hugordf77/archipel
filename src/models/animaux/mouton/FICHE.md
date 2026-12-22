# Mouton — ANI-001

Dossier `src/models/animaux/mouton/` · Animaux · modèle vedette · planche de référence : `reference.png`

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| ANI-001 | Mouton | Validé | `species:mouton` | 0,50 × 0,89 × 1,11 | 10 000 triangles (allégé : 3 400) |

## DA retenue

- **ANI-001** (note du 18/10/2026) : Repris le 18/10/2026 : laine en boucles rondes (dômes lisses à 12 côtés posés à intervalle régulier), visage rose d'un seul tenant (museau tiré du visage, joues pleines), nez en triangle et bouche en Y, frange de boucles sur le front, oreilles en feuille creusée, yeux et sabots plus lisses. 9 898 triangles de près ; au-delà de 20 m du joueur, version allégée aux mêmes pièces (3 334 triangles).
- **19/10/2026** : touffes du manteau réduites de 15 % pour une laine moins en écailles, sans augmenter le nombre de triangles ; sabots harmonisés avec la peau rose des pattes. Relevé mesuré : 0,50 × 0,89 × 1,11 m ; budgets inchangés.

Règles communes : `docs/DA.md`.

## Écarts restants

Aucun relevé pour l’instant.

## Historique

- 18/10/2026 : ANI-001 validé au catalogue.
- 19/10/2026 : boucles du manteau affinées, teinte des sabots harmonisée ; mesures et contrôle visuel revus.
- 18/10/2026 : fiche créée.
- 22/12/2026 : de près, le jeu montre une version sculptée sous Blender d'après ce modèle, avec une vraie fourrure
  (`scripts/modeles/animaux/blender/mouton.py` et `laine.py`, `src/entities/fauna/BetesModeles.js`). Ce modèle, inchangé, reste
  celui du catalogue et des moutons à plus de 62 m.

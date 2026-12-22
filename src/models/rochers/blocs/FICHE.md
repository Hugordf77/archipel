# Blocs — ROC-001 à ROC-002

Dossier `src/models/rochers/blocs/` · Rochers, bois et minerais · famille

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| ROC-001 | Rocher | Validé | `kind:rocher` | 1,89 × 1,02 × 1,43 | — |
| ROC-002 | Rocher moussu | Validé | `kind:rocher_mousse` | 1,5 × 1,17 × 1,46 | — |

## DA retenue

Blocs de granit sculptés dans Blender par le calcul (`scripts/modeles/rochers/blender/rochers.py`, `rochers.sh jeu`
écrit `sculptes.js`). Références : plaine du remake d'Ocarina of Time (blocs bas, couchés, à moitié enfouis, mousse sur
le dessus, cailloux autour), rangées dans `captures/references-realisme/`.
- ROC-001 : bloc éclaté par le gel, bas et large (0,76 m hors sol), plans de fracture nets, encoches, une fissure, un
  éclat tombé à son pied et cinq cailloux.
- ROC-002 : vieux bloc arrondi, dessus plat où la mousse prend (peinte par le shader `MOUSSU`), trois cailloux.
- Jeu : 764 triangles chacun (Decimate de la version fine de 80 000 faces), arêtes franches au-delà de 38°, occlusion
  ambiante par rayons (sol compris) dans la couleur des sommets, entre 0,72 et 1 (jamais noir). Teinte du biome, grain,
  lichen et mousse : shader `ROCHE` (`render/shaders/materials.js`), inchangé.

Règles communes : `docs/DA.md`.

## Écarts restants

- La végétation lointaine (LOD1, `world/islands/farveg.js`) garde une boule pour chaque rocher ; elle n'est montrée
  qu'au-delà de la zone proche.
- Deux formes seulement (une par espèce) : la rotation et l'échelle de chaque instance font la variété.

## Historique

- 18/10/2026 : fiche créée.
- 23/11/2026 : en jeu (îles du monde ouvert), matière de pierre par le shader `ROCHE` de `render/shaders/materials.js` (relief ciselé au pixel, teinte chaude ou froide par rocher, strates, lichen, mousse sur le dessus, pied plus sombre) ; ROC-002 (`MOUSSU`) : le chapeau de mousse du modèle n'est plus dessiné, la mousse est peinte sur la pierre. Géométrie et empreinte inchangées ; catalogue et îles célestes gardent l'ancien rendu.
- 21/12/2026 : ROC-001 et ROC-002 refaits en granit sculpté sous Blender (764 triangles, occlusion cuite) ; l'écart de pied de ROC-001 (−24 %) est corrigé (−2 %).

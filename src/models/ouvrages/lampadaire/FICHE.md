# Lampadaire du village — STR-028

Dossier `src/models/ouvrages/lampadaire/` · Ouvrages et aménagements · sans planche de référence

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| STR-028 | Lampadaire du village | Brouillon | `part:lampadaire` | 1,18 × 3,89 × 0,74 | 3 000 triangles (ouvrages) |

## DA retenue

Lampadaire de place de village, demandé le 29/11/2026 avec « l'effet de lumière ». Repère : pied à
l'origine, face vers +Z ; cotes dans `physique.js` (`SOCLE`, `FUT`, `LANTERNE`, `LUMIERE`).

- **Socle** : dé de pierre octogonal (profil tourné à facettes franches) mouluré en pied et en tête, quatre
  panneaux en relief sur les faces principales.
- **Fût de fonte** vert sauge (`#5b7a72`) : pied tourné en balustre, bague de laiton, colonne fine (r 6,5 cm)
  à bague claire, chapiteau évasé à anneau de laiton, quatre volutes enroulées sous la lanterne.
- **Lanterne hexagonale** évasée vers le haut (de 0,15 à 0,22 m de rayon) : plateau, verre lumineux, six
  montants, bague, toit à six pans au débord retroussé (pendeloques de laiton), épi en boule et pointe.
- **Bras en crosse** vers +X (volute de soutien, bout en boule) d'où pendent trois chaînettes de laiton et
  une suspension d'osier : feuillage, cinq fleurs pastel, trois retombées de feuilles.
- **Lumière** : le verre est dans le maillage lumineux (`glow` → `structGlow`, `emissiveNight`) : éteint
  le jour, il s'allume à la nuit tombée. La fiche ajoute un halo chaud (`glowMaterial`, 1,9 m, `#ffc27a`)
  centré sur le verre, dont l'intensité suit `U.uNight` à chaque image (`onBeforeRender`) comme les halos
  des lanternes de l'île de départ (`World.js`). Le plan du halo est réduit à 1 cm (le shader multiplie sa
  taille par l'échelle) pour que la boîte englobante (gabarit, emprise des poses) ne le compte pas.
- **Couleurs** : pierre `#ddd2c2` / `#c9bca9`, fonte `#5b7a72` / `#6f9084`, laiton `#d8b06a`, verre
  `#ffd88a`, osier `#c9955e` ; aucun noir.
- **Physique** : un cercle de 0,42 m au socle ; fût, lanterne et suspension sont dans son aplomb ou en
  hauteur (on passe sous la suspension).

Règles communes : `docs/DA.md`.

## Mesures (`node scripts/modeles/mesure.mjs STR-028 --json`, 29/11/2026)

| Mesure | Valeur | Règle | ok |
| --- | --- | --- | --- |
| Triangles | 2 874 fin · budget 3 000 | ≤ budget | oui |
| Gabarit | 1,18 × 3,89 × 0,74 m (registre identique) | ± 25 % du registre | oui |
| Couleurs | aucun noir | jamais de noir pur | oui |
| Physique / forme | 1 obstacle : 57 % de l'emprise, débord 0,16 m | débord ≤ 0,4 m | oui |
| Facettes | lanterne et son plateau à 6 pans (voulu : lanterne hexagonale), fleurs et feuilles à 8 segments | indicatif | — |

## Écarts restants

- Le halo n'existe que là où le modèle est construit par sa fiche (catalogue, poses du mode Création) :
  posé par la génération des îles (`part:lampadaire` fusionné), seul le verre s'allume.
- La lumière n'éclaire pas le sol autour (les lumières de lanternes du jeu, `uLanternPos`, ne servent qu'à
  l'île de départ).

## Historique

- 29/11/2026 : création (2 874 triangles), verre lumineux et halo de nuit ; brouillon au catalogue.

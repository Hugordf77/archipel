# Étal du primeur — BAT-026

Dossier `src/models/batiments/etal-primeur/` · Bâtiments · sans planche de référence

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| BAT-026 | Étal du primeur | Brouillon | `part:etal_primeur` | 3,76 × 2,66 × 2,45 | 4 000 triangles (bâtiments) |

## DA retenue

Stand de marché demandé le 29/11/2026, plus fourni que l'étal du marché BAT-011 (gardé tel quel).
Repère : pied à l'origine, face des clients vers +Z ; cotes dans `physique.js` (`COMPTOIR`, `POTEAUX`,
`AUVENT`). Variantes : couleur de l'auvent (`v` : corail, menthe, lilas).

- **Comptoir** de 2,4 × 0,78 m sur plinthe, couvre-joints verticaux, plateau en débord ; enseigne crème
  peinte d'une pomme et d'une poire.
- **Quatre cagettes** inclinées vers les clients : pommes, oranges, poires, prunes (tas et un fruit dessus).
- **Gradin arrière** : panier d'osier de carottes (fanes), salade, balance de laiton à deux plateaux.
- **Poteaux et auvent** : quatre poteaux (2,22 m devant, 2,56 m derrière), poutres et longerons ; auvent
  de huit bandes rayées (couleur / crème) qui penche vers les clients, creusé entre les poteaux ; festons
  en demi-disques aux couleurs des bandes, devant et sur les deux côtés.
- **Sous la poutre avant** : lanterne pendue (verre lumineux la nuit, `glow`) et tresse d'ail.
- **Abords** : deux cagettes de potirons empilées (gauche), sac de toile de pommes de terre (droite),
  ardoise des prix sur chevalet devant.
- **Économie** : boîtes chanfreinées extrudées (28 triangles, `cb`) au lieu des boîtes rondes du kit
  (108) ; fruits et légumes à 8 ou 10 segments.
- **Couleurs** : bois du kit (`WOOD`, `WOOD_L`, `WOOD_D`), crème, bandes `#f19b86` / `#86c6bb` /
  `#c4a8e0`, ardoise `#5f6f69`, laiton `#d8b06a` ; aucun noir.
- **Physique** : chaîne de quatre cercles de 0,48 m le long du comptoir, un cercle par poteau (les
  poteaux ont deux étages de sommets pour que leur emprise se lise à mi-hauteur), un pour les cagettes, le
  sac et l'ardoise ; on passe sous la lanterne et l'ail (1,7 m).

Règles communes : `docs/DA.md`.

## Mesures (`node scripts/modeles/mesure.mjs BAT-026 --json`, 29/11/2026)

| Mesure | Valeur | Règle | ok |
| --- | --- | --- | --- |
| Triangles | 3 944 fin · budget 4 000 (les trois variantes) | ≤ budget ; au-delà de 4 000, version allégée | oui |
| Gabarit | 3,76 × 2,66 × 2,45 m (registre identique) | ± 25 % du registre | oui |
| Couleurs | aucun noir | jamais de noir pur | oui |
| Physique / forme | 11 obstacles : 88 % de l'emprise, débord 0,22 m | ≥ 85 %, débord ≤ 0,4 m | oui |
| Facettes | fruits du dessus des cagettes, fane, ail, pommes de terre à 8 segments | indicatif | — |

## Écarts restants

- Budget presque plein (3 944 / 4 000) : un ajout demande d'alléger ailleurs ; au-delà de 4 000, une
  version allégée deviendrait obligatoire.
- La lanterne s'allume (verre lumineux) mais n'a pas de halo, contrairement au lampadaire STR-028.

## Historique

- 29/11/2026 : création (3 944 triangles), trois couleurs d'auvent ; brouillon au catalogue.

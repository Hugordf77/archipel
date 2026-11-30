# Falaises — ROC-011

Dossier `src/models/rochers/falaises/` · Rochers, bois et minerais · famille

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| ROC-011 | Banc de falaise | Brouillon | `part:banc_falaise` | 5,03 × 3,52 × 3,01 | 500 triangles (allégé : 60) |

## DA retenue

- **ROC-011, banc de falaise** (28/11/2026) : morceau de paroi de grès stratifié, posé et instancié contre
  les parois des montagnes par `world/relief/falaises.js` (la génération des îles ne le place pas).
  - Repère : x centré, y = 0 au pied, z = 0 au plan de la paroi, +Z vers l'extérieur ; environ 1 m enfoncé
    dans la paroi (z de −1 à +2). Encombrement mesuré : 5,03 × 3,52 × 3,01 m (trois bancs),
    4,96 × 3,50 × 2,96 m (bancs épais), 5,15 × 3,52 × 3,04 m (banc supérieur rompu).
  - Trois bancs horizontaux empilés (1 à 1,36 m chacun), fronts décalés de 0,22 à 0,38 m d'un banc à
    l'autre, banc du haut en léger surplomb ; des diaclases un peu obliques (fente de 6 cm) fendent les
    bancs en blocs ; dessus du banc supérieur presque plat (±2 cm), pour y poser des touffes.
  - Chaque bloc est l'enveloppe convexe (`ConvexGeometry` de three/examples) d'une boîte aux arêtes du
    front biseautées (0,08 à 0,2 m), front un peu penché et vrillé, coins tirés au hasard, un point de
    cassure sur chaque arête et un sur le front : faces de cassure planes, pas d'icosphère bruitée.
    Le dos, caché dans la paroi, garde des coins vifs. Hasard propre à chaque variante (graine fixe) :
    même géométrie à chaque instance.
  - Couleurs de sommets : grès neutre clair `#d8c6ae`, à ±3,5 % de valeur selon le banc ; faces au ciel
    (normale verticale > 0,8) en vert pré `#8fae6a`, traitées comme de l'herbe par le shader du terrain.
    Ni noir ni ombre peinte : grain et strates viennent du shader (projection triplanaire). `aTint` vaut 1
    sur la roche (peut prendre une teinte d'instance) et 0 sur l'herbe.
  - Variantes (`v`) : trois bancs (280 triangles), bancs épais (304), banc supérieur rompu, qui laisse à
    nu le dessus du banc du milieu sur un tiers de la largeur (252). Version simplifiée (`lod: true`) :
    une boîte par banc, arête du dessus du front biseautée, même silhouette, 48 triangles, pour la
    distance au-delà de 120 m.
  - Pour le jeu : `bancFalaiseGeo(v, { lod })` (géométrie d'un seul tenant), `bancFalaiseBlocs(v, { lod })`
    (bloc par bloc), `bancFalaise(p)` (lieu, catalogue) ; données : `BANCS_FALAISE`, `LOD_DISTANCE`.
- **Exception de DA accordée par l'utilisateur le 28/11/2026 pour la famille falaises** : formes
  anguleuses stratifiées (bancs, blocs, diaclases) au lieu des volumes « ronds » du § 2 de `docs/DA.md`,
  à condition que les arêtes soient émoussées (biseau de 0,08 à 0,2 m sur toutes les arêtes vues).

Règles communes : `docs/DA.md`.

## Écarts restants

- Exception de forme ci-dessus (anguleux, arêtes biseautées) : voulue, accordée le 28/11/2026.
- Biseaux plans (un pan par arête), pas d'arrondi : les arêtes se lisent en facettes de près ; la
  matière du shader doit les adoucir. À juger sur la capture en jeu.
- Sans collision (décor purement visuel) : `mesure.mjs` signale « aucun obstacle : on passe au travers »
  (passage voulu, la paroi du terrain porte la collision).
- Pas de physique.js (rien à déclarer : ni obstacle, ni plancher, ni encombrement).
- Dans le catalogue, le matériau des lieux (toon) peint les faces à l'ombre en bleu-violet : sans rapport
  avec le rendu en jeu, où le shader du terrain fait la matière.
- Capture en jeu de près et de loin non faite ici (session principale, après la pose par `falaises.js`).

## Historique

- 28/11/2026 : fiche créée ; ROC-011 construit (3 variantes, version simplifiée), inscrit au registre
  comme lieu `banc_falaise`, brouillon en attente de la revue d'Evis-critique.
- 28/11/2026 : posé en jeu par `world/relief/falaises.js` (prototype de la paroi sud du Sommet givré) : 10 blocs
  sur les corniches larges au-dessus des pentes non praticables, × 1,5 à 2,2, enfoncés de 0,8 m (à l'échelle)
  dans la paroi, matériau du terrain (roche de `shaders/roche.js`), version simplifiée au-delà de 120 m.
  Capture : de près, le bloc forme un pilier en saillie lisible ; à l'échelle × 1, il se lisait comme une caisse.

# Manoir au beffroi — BAT-025

Dossier `src/models/batiments/manoir-beffroi/` · Bâtiments · planche de référence : `reference.png`

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| BAT-025 | Manoir au beffroi | Brouillon | `part:manoir_beffroi` | 14,7 × 15,01 × 9,7 | 13 500 triangles (allégé : 4 000) |

## DA retenue

Manoir de conte d'après la planche quatre vues fournie le 29/11/2026 (`reference.png`), dans la lignée de
la maison au balcon BAT-023 (mêmes aides copiées, même pan de bois). Repère : pied à l'origine, façade
vers +Z ; cotes dans `physique.js` (`CORPS`, `TOUR`, `TOURELLE(S)`, `PIGNONS`, `GALERIE`, `PERRON`,
`CHEMINEE`).

- **Corps de logis** : 11 × 6 m, soubassement de moellons de 0,55 m, plancher de l'étage à 3,1 m, égout
  à 5,7 m, toit à 45° (faîtage le long de X, débords de 0,45 m) **retroussé** : les bouts du faîtage se
  relèvent de 0,5 m (`courber`), pignons sur rue compris. Pan de bois brun sur enduit crème : sablières,
  plancher, poteaux, écharpes, décharges courbes aux pignons.
- **Ardoises bleues** (cinq bleus) en rangs de 0,4 m qui se recouvrent, coupées en ardoises de 1,6 m
  décalées d'un rang à l'autre ; planches de rive épaisses, faîtière en tronçons, abouts de pannes. Le
  pan est privé de ses ardoises au droit du beffroi, des pignons sur rue (à leur intersection exacte) et
  des tourelles ; sous l'égout, la volige est percée au pied des pignons sur rue.
- **Beffroi** carré de 3,5 m, en saillie de 0,5 m au milieu de la façade, sur quatre niveaux (égout à
  10,2 m) : pan de bois, deux fenêtres au dernier niveau en façade ; **pavillon** d'ardoises à 58° sur
  un noyau, arêtiers, une **lucarne** par face (fronton enduit, fenêtre éclairée, toit à deux pans) ;
  **lanterne** vitrée lumineuse sur quatre poteaux, chapeau d'ardoises, épi (sommet à 15 m).
- **Tourelles** rondes de 1,35 m de rayon, posées en diagonale sur les angles avant droit et arrière
  gauche (ainsi chaque vue trois-quarts de la planche en montre au moins une, la vue de face les deux) :
  pied de pierre à fruit et moellons en saillie, fût enduit, bandeau, trois fenêtres vers le dehors ;
  **poivrière** de 4,2 m en sept rangs de douze ardoises trapézoïdales à joints décalés sur un noyau
  sombre, épi.
- **Pignons sur rue** : deux en façade (de part et d'autre du beffroi), un à l'arrière ; comble enduit,
  deux pans d'ardoises qui filent sous le toit du corps, noues, faîtière, fenêtre de comble, poinçon et
  décharges courbes.
- **Galerie** d'étage en équerre (façade et pignon ouest, saillie 1,25 m, passe devant le beffroi) :
  plancher, rive, solives sur aisseliers, garde-corps à poteaux chapeautés, main courante, lisse basse
  et balustres ; deux portes y donnent, une lanterne pendue dessous.
- **Fenêtres** éclairées (verre lumineux, `glow`) à appui et croisée sous un **auvent bleu** incliné à 30°,
  comme sur la planche ; porte d'entrée cintrée ferrée sous auvent bleu à consoles, sur un **perron** de
  quatre marches entre deux murets, lanterne murale ; porte de service à l'arrière sur trois marches.
- **Cheminée** de pierre sur le pan arrière (assises à joints croisés, couronnement, deux mitres) ;
  **enseigne** pendue à une potence au pignon est ; tonneaux sous la galerie, caisse, bûcher et tonneau à
  l'ouest.
- **Couleurs** : enduit `#f2e3c1`, poutres `#8c5a37` / `#764a2e`, ardoises `#3f68a2` à `#5784be`,
  auvents `#5585c2`, pierres `#a89d87` à `#c8bea8`, fer `#5f554e` (aucun noir).
- **Version allégée** (`v: 1`, au loin) : planches en chevron, ardoises de 2,8 m (corps) et 1,9 m
  (pavillon) en rangs de 1 à 1,2 m, poivrières lisses, fenêtres réduites au verre et à l'auvent en plans,
  maçonnerie d'un bloc par assise, garde-corps plein, sans abords : 3 886 triangles.
- **Physique** : enceinte de cercles de 0,3 m tous les 0,4 m dans l'épaisseur du soubassement, qui
  contourne la saillie du beffroi ; un cercle de 1,62 m par tourelle ; murets du perron, tonneaux,
  caisse, bûcher. Le perron et les marches de service se montent ; la galerie n'est pas accessible.

Règles communes : `docs/DA.md`.

- **Intérieur visitable** (30/11/2026, `kit/interieur.js`, `kit/salle.js`) : grande salle est du rez, de la cloison contre le pied du beffroi au pignon est (3,45 × 5,6 m, plancher à 0,55 m, plafond à solives à 3 m), la tourelle d'angle avant en renflement rond dans le coin ; porte d'entrée cintrée percée dans le corps enduit, vantail mobile (gond à l'ouest, ouvert à 105°), embrasures, vitres claires vues du dedans (le verre lumineux du dehors est un simple plan). L'ouest du rez, le pied du beffroi, l'étage et la galerie restent fermés ; habillage : plancher de lames décalées, murs enduits, plinthe et cimaise, poteaux d'angle, tablettes et linteaux de fenêtre, seuil de bois, plafond à solives sur poutre maîtresse. Le vantail fixe d'origine est replié (triangles nuls) et le pan de façade percé garde ses triangles en tête : les repères des faces personnalisées restent valides.
- **Physique de la salle** : enceinte de cercles de 0,3 m coupée à la porte d'entrée, cloison ouest en chaîne de 0,2 m ; planchers : salle, passage de la porte, quatre marches du perron (qui se chevauchent) ; 92 % de l'emprise hors salle, débord 0,4 m.

## Mesures (`node scripts/modeles/mesure.mjs BAT-025 --json`, 29/11/2026)

| Mesure | Valeur | Règle | ok |
| --- | --- | --- | --- |
| Triangles | 11 762 fin · budget 12 000 / 4 000 (allégée : 3 886) | ≤ budget ; au-delà de 4 000, version allégée | oui |
| Gabarit | 14,7 × 15,01 × 9,7 m (registre identique) | ± 25 % du registre | oui |
| Couleurs | aucun noir | jamais de noir pur | oui |
| Physique / forme | 95 obstacles : 92 % de l'emprise, débord 0,38 m | ≥ 85 %, débord ≤ 0,4 m | oui |
| Facettes | chapeaux pyramidaux (4 pans, voulus), faîtières, bûches et mitres à 6-7 pans | indicatif | — |

Premier jet, avant réglage : 12 596 triangles (vitres en boîtes, ardoises de 1,3 m), allégée 4 800,
emprise 81 % (moellons des tourelles hors du cercle).

## Écarts restants

- Mesure « Plancher » d'une marche du milieu du perron en échec (≈ 15 cm) : la mesure prend la marche du dessus, à moins de 0,3 m, pour le dessus des planches ; les hauteurs des marches sont justes.

- La planche n'est pas cohérente d'une vue à l'autre (une tourelle ou deux, galerie à gauche ou à
  droite). Lecture retenue : tourelles en diagonale, beffroi au milieu de la façade, galerie en équerre
  façade et ouest, cheminée sur le pan arrière.
- Ardoises groupées par 1,6 m (corps) et 1,1 m (pavillon) pour tenir le budget : la planche les montre
  plus petites et arrondies ; les rangs serrés, les joints décalés et les cinq bleus les font lire.
- Soubassement du corps plus bas (0,55 m) que sur la planche, où les pierres montent plus haut.
- Les rangs des pignons sur rue finissent en gradins sous les noues (de près, vu de dessus).
- Pas de revue Evis-critique, pas de vue en jeu : non posé sur une île (la pose n'était pas demandée).

## Historique

- 29/11/2026 : création d'après la planche quatre vues ; budget 12 000 (allégée 4 000) accordé par
  l'utilisateur ; numéroté BAT-025 (BAT-024 était pris par le manoir aux tourelles en cours) ; version
  allégée, physique en enceinte ; brouillon au catalogue.
- 30/11/2026 : intérieur visitable (salle du rez, porte qui s'ouvre, planchers, collisions de la salle) ; budget porté à 13 500 avec l'accord de l'utilisateur (12 478 triangles fins, version allégée inchangée) ; tests `tests/interieurs.test.js`.

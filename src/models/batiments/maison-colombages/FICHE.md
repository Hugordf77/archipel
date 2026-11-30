# Maison à colombages — BAT-022

Dossier `src/models/batiments/maison-colombages/` · Bâtiments · modèle vedette · planche de référence : `reference.png`

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| BAT-022 | Maison à colombages | Brouillon | `part:maison_colombages` | 9,35 × 6,79 × 6,09 | 8 000 triangles (allégé : 2 500) |

## DA retenue

Auberge de village d'après la planche quatre vues fournie le 28/11/2026 (`reference.png` : façade, côté
droit, arrière, côté gauche). Repère : pied à l'origine, façade vers +Z ; cotes dans `physique.js` (`CORPS`,
`APPENTIS`).

- **Volumes** : corps de logis de 6 × 4,6 m, soubassement de pierre de 0,55 m, sablière à 3 m, toit à
  deux pans à 45° (faîtage à 5,3 m le long de X, débords de 0,42 m). En façade, grand pignon sur rue de
  3,4 m de large en encorbellement de 0,2 m, faîtage à 5,75 m (plus haut que le faîtage principal : son
  petit pignon se voit de l'arrière, comme sur la planche) ; noues calculées, sans recouvrement visible.
- **Toits** : rangs de tuiles qui se recouvrent (bord bas épais, tête fine), coupés en groupes de tuiles
  décalés d'un rang à l'autre, cinq rouges terre cuite, contours alternés en damier ; voliges brunes sous
  les débords, planches de rive, faîtières rondes, abouts de pannes sous les rives des pignons.
- **Pan de bois** : sablières, poteaux, décharges et lisses brun chaud sur enduit crème, dessinés face par
  face ; pignon sur rue avec poutre de jet sur quatre consoles, décharges en Λ, poinçon et épi.
- **Façade** : porte cintrée de planches (couvre-joints, deux pentures, anneau) sous un arc de bois,
  auvent à deux pans de tuiles sur consoles, perron de deux marches, deux fenêtres à croisée, deux
  lanternes murales sur potence, enseigne en écu pendue à une potence au coin ouest. Emblème original :
  un soleil d'or (pas de symbole repris d'un jeu existant).
- **Pignon est** : grande cheminée de pierre de fond (11 assises de deux pierres à joints croisés,
  couronnement, souche), lanterne, bûcher en appentis à l'arrière (deux poteaux, tonneau, caisse,
  lanterne pendue), fenêtre sous l'appentis.
- **Pignon ouest** : fenêtres au rez et au comble, porche en appentis sur deux poteaux à aisseliers et dés
  de pierre, garde-corps, tonneau, caisse, lanterne pendue.
- **Arrière** : long pan, une fenêtre, décharges, trappe de cave sur le soubassement.
- **Abords** : tonneaux cerclés (profil tourné), caisses à croix de Saint-André, clôtures basses, cailloux,
  touffes d'herbe au pied des murs.
- **Couleurs** : enduit `#f3e0bb`, poutres `#a96b40` / `#8f5836`, tuiles `#c95a3f` à `#e07656`, pierres
  grises chaudes, fer `#62574f` (aucun noir). Vitres et lanternes en verre lumineux (`glow`).
- **Version allégée** (`v: 1`, au loin) : rangs de tuiles d'une pièce, pas de menuiseries de fenêtre ni de
  ferrures, lanternes réduites au verre, cheminée en 5 assises, soubassement d'un bloc par face, sans
  abords : 2 252 triangles.
- **Physique** : enceinte de cercles de 0,38 m tous les 0,5 m sur le nu du soubassement (l'intérieur,
  sans géométrie, est fermé), cheminée, appentis, tonneaux, caisses et clôtures ; le perron (marches de
  19 cm) reste praticable.

Règles communes : `docs/DA.md`.

- **Intérieur visitable** (30/11/2026, `kit/interieur.js`, `kit/salle.js`) : salle de 5,6 × 4,2 m au rez (plancher à 0,55 m, plafond à solives à 2,85 m), porte cintrée de la façade percée dans le corps enduit, vantail mobile (gond à l'ouest, ouvert à 105° vers l'intérieur), embrasures de 0,2 m à la porte et aux cinq fenêtres du rez ; habillage : plancher de lames décalées, murs enduits, plinthe et cimaise, poteaux d'angle, tablettes et linteaux de fenêtre, seuil de bois, plafond à solives sur poutre maîtresse. Le vantail fixe d'origine est replié (triangles nuls) et le pan de façade percé garde ses triangles en tête : les repères des faces personnalisées restent valides.
- **Physique de la salle** : murs en chaînes de cercles de 0,32 m sur l'axe des murs (poussé de 0,12 m vers le dehors pour couvrir le soubassement), coupées à la porte ; porte fermée et vantail ouvert ajoutés par le jeu ; planchers : salle, passage de la porte, deux marches du perron et seuil (qui se chevauchent) ; 89 % de l'emprise hors salle, débord 0,37 m.

## Mesures (`node scripts/modeles/mesure.mjs BAT-022 --json`, 29/11/2026)

| Mesure | Valeur | Règle | ok |
| --- | --- | --- | --- |
| Triangles | 6 986 fin · budget 7 000 / 2 500 (allégée : 2 252) | ≤ budget ; au-delà de 4 000, version allégée | oui |
| Gabarit | 9,35 × 6,79 × 6,09 m (registre identique) | ± 25 % du registre | oui |
| Couleurs | aucun noir | jamais de noir pur | oui |
| Physique / forme | 89 obstacles : 91 % de l'emprise, débord 0,39 m | ≥ 85 %, débord ≤ 0,4 m | oui |
| Facettes | chapeau des lanternes (pyramide à 4 pans, voulue), brins d'herbe à 3 pans | indicatif | — |

## Écarts restants

- Mesure « Plancher » d'une marche du milieu du perron en échec (≈ 15 cm) : la mesure prend la marche du dessus, à moins de 0,3 m, pour le dessus des planches ; les hauteurs des marches sont justes.

- La planche montre un porche sur les deux vues de côté ; le modèle le répartit en un porche (ouest) et un
  bûcher (est), seule lecture cohérente avec la vue arrière qui n'en montre aucun.
- Tuiles groupées par 1,5 m (et non une à une) pour tenir le budget ; les joints décalés et les teintes
  font lire les tuiles.
- Talon visible des planches de rive aux coins d'égout du pignon sur rue (de près seulement).
- Non posée sur une île : la pose n'était pas demandée.

## Historique

- 28/11/2026 : création d'après la planche quatre vues ; budget 7 000 (allégée 2 500) accordé par
  l'utilisateur ; version allégée, physique en enceinte ; brouillon au catalogue.
- 30/11/2026 : intérieur visitable (salle du rez, porte qui s'ouvre, planchers, collisions de la salle) ; budget porté à 8 000 avec l'accord de l'utilisateur (7 752 triangles fins, version allégée inchangée) ; tests `tests/interieurs.test.js`.

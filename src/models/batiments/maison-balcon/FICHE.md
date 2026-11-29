# Maison au balcon — BAT-023

Dossier `src/models/batiments/maison-balcon/` · Bâtiments · planche de référence : `reference.png`

| Identifiant | Nom | Statut | Référence du jeu | Taille (m) | Budget |
| --- | --- | --- | --- | --- | --- |
| BAT-023 | Maison au balcon | Brouillon | `part:maison_balcon` | 8,65 × 8,72 × 7,06 | 7 000 triangles (allégé : 2 500) |

## DA retenue

Maison de village d'après la planche quatre vues fournie le 29/11/2026 (`reference.png`). Repère : pied à
l'origine, façade vers +Z ; cotes dans `physique.js` (`CORPS`, `PORCHE`, `APPENTIS`, `BALCON`, `CHEMINEE`).

- **Volumes** : corps de 6 × 4,8 m, soubassement de pierre de 0,5 m, plancher de l'étage à 2,65 m, égout
  à 4,4 m, toit à deux pans à 50° (faîtage le long de X, débords de 0,45 m).
- **Toit creusé** : les bouts du faîtage se relèvent de 0,42 m (en x², de rien à l'égout au plein au
  faîtage, `courber`), comme sur la planche ; pans, comble, pignons, faîtière et lucarne suivent la
  courbe (voliges, comble et faîtière en tronçons). Tuiles en coin (bord bas épais, tête glissée sous le
  rang du dessus, sans dessous) en rangs de 0,35 m, coupées en tuiles de 1,25 m décalées d'un rang à
  l'autre, cinq rouges terre cuite, contours alternés ; planches de rive, abouts de pannes.
- **Lucarne** au-dessus de la porte : jouées enduites, poteaux, fenêtre à croisée, toit à deux pans et
  noues sur la jonction avec le toit.
- **Façade** : porche en appentis sur trois poteaux à aisseliers et dés de pierre, coupé au droit de la
  porte par un petit pignon à ferme apparente (entrait, tympan enduit, poinçon, contrefiches) ; porte
  cintrée de planches (couvre-joints, pentures, anneau) dans un encadrement de pierre en relief
  (piédroits harpés, sept claveaux, clé plus haute) ; perron de trois marches de 17 cm entre deux joues
  de pierre ; fenêtres à volets de planches ouverts (rez et étage) ; lanterne murale ; tonneau et seau.
- **Pignon est** : grande cheminée de pierre (pied élargi de 1,4 m, ressaut en glacis, fût de 1 m en
  assises de deux pierres à joints croisés et un peu saillantes, couronnement, souche) qui traverse le
  faîtage ; balcon de l'étage sur trois solives et aisseliers, plancher, garde-corps à poteaux chapeautés,
  main courante et balustres sur trois côtés ; porte du balcon ; fenêtre du rez ; décharges courbes.
- **Arrière** : rez-de-chaussée en moellons (assises à joints croisés sur fond de mortier) traversé de
  deux poteaux, étage à pan de bois avec deux fenêtres, comme la vue arrière de la planche.
- **Pignon ouest** : appentis sur deux poteaux (lanterne pendue, tonneau), fenêtres à volets, fenêtre de
  comble, poinçon et décharges courbes.
- **Couleurs** : enduit `#f2dfba`, poutres `#8f5d3b` / `#7a4d31`, tuiles `#bf553a` à `#d9704f`, pierres
  grises chaudes (`#a7a195` à `#cbc5b9`), mortier clair, fer `#5f554e` (aucun noir). Vitres sombres
  (`#6d7f8e`) comme sur la planche ; seules les lanternes sont lumineuses (`glow`).
- **Version allégée** (`v: 1`, au loin) : planches en chevron, rangs de 1,1 m et tuiles de 2,2 m sur le
  toit principal, fenêtres sans chambranle ni croisée ni volets, maçonnerie d'un bloc par assise,
  cheminée d'une pierre par assise, garde-corps plein, sans abords ni noues : 2 482 triangles.
- **Physique** : enceinte de cercles de 0,3 m tous les 0,4 m dans l'épaisseur du soubassement
  (l'intérieur, sans géométrie, est fermé), cheminée, poteaux du porche et de l'appentis, joues du
  perron, tonneaux ; le perron (marches de 17 cm) se monte ; le balcon n'est pas accessible.

Règles communes : `docs/DA.md`.

## Mesures (`node scripts/modeles/mesure.mjs BAT-023 --json`, 29/11/2026)

| Mesure | Valeur | Règle | ok |
| --- | --- | --- | --- |
| Triangles | 6 996 fin · budget 7 000 / 2 500 (allégée : 2 482) | ≤ budget ; au-delà de 4 000, version allégée | oui |
| Gabarit | 8,65 × 8,72 × 7,06 m (registre identique) | ± 25 % du registre | oui |
| Couleurs | aucun noir | jamais de noir pur | oui |
| Physique / forme | 72 obstacles : 89 % de l'emprise, débord 0,39 m | ≥ 85 %, débord ≤ 0,4 m | oui |
| Facettes | chapeau des lanternes (pyramide à 4 pans, voulue), faîtières à 6 pans | indicatif | — |

## Écarts restants

- La planche n'est pas cohérente d'une vue à l'autre (balcon et appentis changent de côté selon la vue,
  arrière tantôt en pierre, tantôt en pan de bois). Lecture retenue : porche et lucarne en façade,
  cheminée et balcon à l'est, rez en moellons à l'arrière, appentis à l'ouest.
- Tuiles groupées par 1,25 m (et non une à une) pour tenir le budget ; les rangs serrés, les joints
  décalés et les teintes font lire les tuiles.
- Les rangs de la lucarne finissent en gradins sous les noues (de près, vu de dessus).
- Non posée sur une île : la pose n'était pas demandée.

## Historique

- 29/11/2026 : création d'après la planche quatre vues ; budget 7 000 (allégée 2 500) accordé par
  l'utilisateur ; version allégée, physique en enceinte ; brouillon au catalogue.

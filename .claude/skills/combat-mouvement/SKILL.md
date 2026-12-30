---
name: combat-mouvement
description: Corrige ou recompose un mouvement de combat de l'Archipel (coup d'épée, esquive, acrobatie du joueur, technique ou réaction du buffle) pour qu'il soit lourd, fluide et crédible. À utiliser pour un geste raide, irréaliste, flottant, sans poids, qui claque, qui glisse ou qui s'enchaîne mal.
---

# Corriger un mouvement

## Où ça vit

| Quoi | Fichier |
|---|---|
| Temps, distances, vol, invincibilité du joueur | `src/entities/locomotion/tuning.js` |
| Trajectoire et enchaînements du joueur (pur) | `src/entities/locomotion/motor.js` |
| Six acrobaties et postures d'arrivée | `src/entities/locomotion/figures.js` |
| Poses des coups, garde, pas et appuis | `src/entities/locomotion/combatPose.js` (`GESTES`, `HAUT`, `IMPACT`, `GARDE`, `pasAppuis`) |
| Application aux os du joueur | `src/entities/locomotion/rig.js`, `src/entities/character/epeeEnMain.js` |
| Techniques du buffle, clé par clé | `src/entities/buffle/gestes.js` (`cles`, `actif`, `pas`, `moulins`, `suites`) |
| Son corps : os, hache, mains, pieds | `src/entities/buffle/Buffle.js`, `foulee.js` |
| Son choix de coups | `src/entities/buffle/cerveau.js` |
| Ressorts d'un corps touché | `src/entities/combat/encaisse.js` |

Clés d'une figure : `u` temps (0 décollage, 1 réception, au-delà posture), `b` bassin, `t` buste, `c` corps, `m` main de l'épée
(azimut, élévation, allonge), `l` lame, `f` main libre, `A` et `B` jambes, `h` tête, `p` pointe des pieds ; `haut` hauteur, `inertie` au départ, au milieu, à l'arrivée.

## Composer dans cet ordre

1. **Une phrase.** Ce que le corps veut faire et avec quel poids. Sans phrase, pas de geste.
2. **Quatre images fortes** : armé, départ de la frappe ou décollage, contact ou sommet, arrivée. Chacune lisible en silhouette noire.
3. **Les appuis.** Quel pied porte, quand le poids passe. Le bassin se déplace vers le pied d'appui avant que le bras ne parte.
4. **Le temps.** Armé long, frappe d'un bloc, débord, retour. L'écart entre l'élan et la frappe fait la force, pas la vitesse seule.
5. **La chaîne.** Pieds, bassin, buste, épaule, coude, poignet, pointe : 15 à 40 ms entre deux maillons ; la tête regarde la cible avant tout le reste.
6. **Les traînes** en dernier : main libre, cape, cheveux, arme.
7. **Les raccords.** Le geste part de la pose et de la vitesse du moment, et finit dans une pose d'où tout peut repartir.

## Acrobatie : les lois à tenir

- Pas de vol sans appel : flexion, puis hanches, genoux, chevilles ; les bras montent avant les pieds.
- Pesanteur `8 × hauteur / vol²` : 16 m/s² au plus en arrière, 18 de côté. Trop haute, baisser la hauteur ou allonger le vol.
- Moment gardé : la vitesse de rotation ne change en l'air que si le corps se groupe ou s'ouvre (`inertieA`, `tourA`).
- Une vrille se prépare au sol ou par une dissymétrie des bras. Une seule rotation franche vaut mieux que deux mêlées.
- Réception : pointe, talon, genou, bassin ; le bassin continue de descendre 0,08 à 0,15 s après le contact.
- Un enfant de cette taille, l'épée en main : si un très bon pratiquant ne le ferait pas, on ne le garde pas.

## Un os qui claque

Lire l'os et l'instant dans les mesures, puis chercher dans l'ordre : main qui prend ou lâche le manche d'un coup ; coude ou genou qui change de côté
(vecteur de pli presque aligné avec le membre) ; angle qui prend le chemin long (passer par l'écart le plus court) ; deux clés trop proches ; raccord
d'état qui remet la pose à zéro. Corriger la cause sur 0,08 à 0,12 s. Ne jamais lisser toute la pose : la frappe deviendrait molle.

## Contrôles

- `npx vite-node scripts/combat/mesures.mjs -- <camp> <nom>` : aucun os au-dessus de 60 rad/s ; glisse sous 1 cm ; jour lame et corps au-dessus de
  2 cm ; la vitesse de la lame ne perd pas plus de 5 %.
- Tests du camp touché. Un test change seulement si la **règle voulue** change, et cela se dit dans le compte rendu.
- `actif`, élan, invincibilité ou distance modifiés : `tests/buffle-duel.test.js` et `tests/buffle-apprentissage.test.js` obligatoires.
- Le film a le dernier mot (skill `combat-critique`) : une bonne note chiffrée ne rend pas un geste beau.

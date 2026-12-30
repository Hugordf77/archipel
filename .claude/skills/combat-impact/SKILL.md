---
name: combat-impact
description: Règle ce qui fait sentir un combat de l'Archipel autour du mouvement - arrêt sur image, secousse, son, feu, étincelles, lumière, traînée, réaction du corps, barre de vie, caméra et verrouillage de l'ennemi. À utiliser quand un coup manque de poids, quand les effets cachent l'action, ou quand la caméra perd l'ennemi.
---

# Régler l'impact

## Où ça vit

| Quoi | Fichier |
|---|---|
| Arrêt sur image, secousse, vibration, poussière | `src/entities/locomotion/feedback.js` |
| Contact de l'épée, traînée, herbe | `src/gameplay/Combat.js`, `src/entities/character/traineeLame.js` |
| Marques dans le monde, peur, cinéma, plaie | `src/gameplay/effetsBuffle.js` |
| Feu et étincelles de la hache | `src/gameplay/feuHache.js`, `src/render/feuCoup.js`, `src/render/etincelles.js` |
| Sons | `src/audio/AudioEngine.js` |
| Verrouillage | `src/gameplay/Verrou.js`, `I.vise` dans `motor.js` |
| Caméra du duel | `duel`, `cine` dans `src/app/CameraRig.js` ; `majBuffle` dans `src/app/Game.js` |
| Barre de vie | `src/ui/barreEnnemi.js` |

## L'échelle de force

Une seule force par coup, de 0 à 1, règle tout à la fois. Repères de départ, à juger en jeu :

| Coup | Force | Arrêt | Secousse | Lumière et son |
|---|---|---|---|---|
| Léger du joueur (1 à 3) | 0,3 | 0,04 à 0,05 s | à peine | éclat bref, son sec |
| Ample ou sauté du joueur | 0,6 | 0,08 à 0,09 s | nette | éclat, grave ajouté |
| Coup moyen du buffle reçu | 0,6 | 0,08 s | nette | étincelles |
| Coup lourd du buffle | 1 | 0,12 à 0,14 s | forte, brève | flamme, grave, monde assourdi un instant |

- Tout arrive **dans la même image** que le contact. Un son en retard de deux images suffit à tout affaiblir.
- L'arrêt fige les deux corps. Le corps touché garde un tremblement de un à deux centimètres, la lumière et les étincelles continuent.
- Le contraste fait la force : si tout secoue, rien ne pèse. Baisser les petits coups avant de monter les gros.
- Le coup dans le vide a son poids aussi : souffle, traîne, corps emporté.

## Feu, étincelles, traînées

- L'effet suit la lame et s'éteint avec elle. L'ennemi et son élan restent visibles à travers.
- Élan : presque rien. Frappe : tout. Après : deux ou trois restes qui vivent leur vie (braise, terre noircie, fumée).
- Aucun contour dessiné, aucune forme répétée deux fois côte à côte.

## Caméra et verrouillage

- Automatique, sans bouton. Le personnage fait face à l'ennemi en garde, en esquive et en frappant ; fuir relâche tout.
- La main du joueur sur la caméra passe d'abord, puis la caméra revient sans à-coup.
- Mesure : `verrou('nom')` de `scripts/combat/prises.js` rend l'écart de cap et la place du buffle à l'image. Cible : médiane sous 0,2, 95 % sous 0,5.
- Regarder aussi à la main : buffle qui saute par-dessus, dos à un arbre, dans une pente, tout près.
- « Caméra stable » : ni secousse, ni ouverture du champ, ni recentrage. À revérifier à chaque changement.

## Contrôles

`npx vitest run tests/verrou.test.js tests/effets-epee.test.js`, puis film d'un coup léger, d'un ample et d'un lourd côte à côte : on doit les classer
sans lire leur nom. Coût du combat sous 4 ms par image, plein feu compris. Aucun son téléchargé sans accord.

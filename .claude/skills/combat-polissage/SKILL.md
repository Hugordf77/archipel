---
name: combat-polissage
description: Mène un tour (ou plusieurs) de polissage du combat de l'Archipel, joueur à l'épée contre guerrier buffle, vers le niveau de Black Myth Wukong. À utiliser dès qu'on demande de reprendre, améliorer, polir ou rendre plus stylés les combats, les coups, les esquives ou les acrobaties. Choisit la cible, mesure, filme, critique, fait corriger, vérifie et trace.
---

# Polir le combat : chef d'orchestre

Argument : rien (un tour), `chantier N`, `cible <mouvement>`, ou `continue` (tours à la suite jusqu'à la fin du chantier).

## 1. Se mettre au courant (une fois par session)

- `docs/combat/PROMPT-WUKONG.md` en entier : mission, lignes rouges (§ 4), chantiers (§ 6), grille (§ 7).
- `docs/combat-buffle.md` : tableau des coups et règles d'équité.
- La fin de `docs/combat/journal.md` : où en est-on, ce qui a déjà été essayé et rejeté.
- `graphify query "prochain pas graphique buffle"` et `graphify query "prochain pas graphique personnage"`.

## 2. Un tour

1. **Cible.** Le premier chantier non fini, et dedans la plus mauvaise note. Une famille de cinq mouvements au plus. L'annoncer en une phrase.
2. **Mesurer.** `npx vite-node scripts/combat/mesures.mjs -- joueur|buffle [nom…]`.
3. **Filmer et noter l'avant** : skill `combat-critique`. Trois défauts au plus, avec leur cause dans le code.
4. **Corriger** :
   - corps, temps, trajectoire, appuis, réception : skill `combat-mouvement` ;
   - choc, arrêt sur image, son, feu, lumière, caméra, verrouillage : skill `combat-impact`.
   Préparer toutes les modifications, puis les écrire d'un coup : chaque écriture dans `src/` recharge la page où l'utilisateur joue.
5. **Vérifier**, en parallèle et chacun dans son propre fichier de sortie : `npx vitest run tests/combat.test.js` ;
   `tests/verrou.test.js tests/buffle.test.js` ; `tests/buffle-duel.test.js tests/buffle-apprentissage.test.js` ; plus `tests/pose.test.js
   tests/locomotion.test.js tests/player-locomotion.test.js` si le joueur a changé. Puis de nouveau les mesures.
6. **Filmer et noter l'après**, mêmes instants, même cadrage. Pas mieux : défaire **ses propres** changements, et l'écrire au journal.
7. **Tracer** (§ 3). Mieux : `mesures.mjs -- <camp> <nom> --ecrire` pour garder la nouvelle référence.

Trois tours au plus sur la même cible. Une durée ou une invincibilité qui change impose de rejouer tous les tests d'équité et le simulateur.

## 3. Journal

Ajouter à `docs/combat/journal.md`, cinq lignes au plus :

```
### AAAA-MM-JJ · chantier N · cible
Avant : grille P/L/F/C/S/I/J, à-coup, pesanteur. Après : …
Changé : …   Rejeté : … (pourquoi)   Reste : …
Images : captures/combat/<cible>-avant.png, -apres.png
```

## 4. Fin d'un chantier

- Planche avant et après montrée à l'utilisateur, avec une seule question et ce qu'il doit regarder en jouant.
- `docs/combat-buffle.md` (tableau), `LIVRAISONS.md` (domaine et « État courant »), `scripts/monde/niveaux.json` (prochain pas), puis
  `python3 scripts/monde/graphe.py` en arrière-plan.
- Proposer le chantier suivant sans le commencer, sauf en mode `continue`.

## 5. S'arrêter et demander

Nouvelle commande, jauge, parade, son à télécharger, dépendance, retrait d'un mouvement, commit : une question simple, puis attendre. Tout le reste se décide seul.

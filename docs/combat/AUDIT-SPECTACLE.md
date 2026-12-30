# Audit : rendre le combat plus spectaculaire (30/12/2026)

Demande : « fait un audit comment rendre le combat plus spectaculaire ». Rien n'a été modifié dans le jeu pour cet audit.

**Méthode.** Vrai jeu, vraie caméra, 1280 × 720 : quatre coups d'épée qui portent, 24 s d'échange contre le buffle libre de ses coups (joueur en garde qui
tourne et esquive), un salto reçu, son cri, sa rage, sa mort. Images : `captures/combat/audit-*.jpg`. Les planches `audit-coup-lourd` et `audit-entree-rage` viennent
d'un cadre étroit, rogné en haut et en bas : ne pas y juger la place du joueur dans l'image. Pas jugé : la fluidité, la manette, et les sons
(lus dans le code, pas écoutés).

## Le verdict

**Le spectacle est presque tout du côté du buffle.** Ses grands coups sont forts. Les tiens ne se voient presque pas, alors que ce sont ceux que tu fais tout le
temps. Et les grands moments (à genoux, mort) passent sans mise en scène.

| Moment | Note /10 | Pourquoi |
|---|---|---|
| Coup lourd du buffle | 8 | feu, lumière, sursaut du champ, corps projeté : à garder |
| Sa rage | 7 | belle explosion, mais la boule de feu le cache et le monde n'en garde rien |
| Tes esquives | 7 | lisibles et crédibles ; une esquive parfaite ne débouche sur rien |
| Tes coups d'épée | 4 | petits, de dos, sans traînée visible, tous pareils |
| Sa mort | 3 | il s'affaisse derrière ton dos, sans bruit de chute |

## Ce qui a été mesuré

| | Tes coups 1 à 3 | Ton coup 4 | Coup lourd du buffle |
|---|---|---|---|
| Secousse de l'image | 0,05 | 0,08 | 0,8 |
| Arrêt du temps, de ton côté | 0,05 s | 0,05 s | 0,14 s |
| Sursaut du champ | 0 | 0 | 9° |
| Son | deux sons calculés | les mêmes, plus graves | vrais chocs enregistrés |

Taille à l'écran (médiane sur 24 s) : le buffle, trois mètres, 30 % de la hauteur ; toi, 20 %. Le reste est du ciel et de l'herbe.

## Les défauts, du plus coûteux au moins coûteux

1. **Tes coups n'ont pas de force visible.** Une seule force pour trois coups, pas d'arrêt plus long au quatrième.
   Cause : `feedback.js:613` (`touche`), `tuning.js:320` (`gelImpact`), `AudioEngine.js:924` (`toucheEpee`).
2. **Le buffle devient tout rouge quand tu le touches.** L'aplat efface sa sculpture et fait jouet. Cause : `effetsBuffle.js:141` (`rougir`).
3. **La caméra est trop loin et s'élargit en duel** (+5° de champ), ce qui rapetisse le géant. Cause : `CameraRig.js:284` et `:411`.
4. **Le flou de mouvement salit le buffle lui-même** dès que la caméra tourne : environ un tiers des vingt images de l'échange. Cause : `Pipeline.js:922`.
5. **La mort n'est pas un événement.** Caméra dans ton dos, aucun choc au sol, aucun effet : seulement un ralenti et une voix. Cause : `feedback.js:360`, `effetsBuffle.js:65`.
6. **À genoux, il ne se passe rien d'unique.** C'est ta récompense, et tu y donnes les mêmes coups, 1,5 fois plus forts. Cause : `cerveau.js:12`.
7. **Le monde ne réagit pas au duel.** Même ciel bleu et même morceau du début à la fin, rage comprise. Le feu se perd sur le ciel clair.
8. **La poussière est faite de boules blanches**, comme du coton, à chaque appui et chaque réception. Cause : `feedback.js:46`.
9. **Brins d'herbe noirs et blancs** encore visibles sur quelques images : défaut connu, cause inconnue.

## Le plan

### Lot 1 : ton épée (le plus gros gain)
- Quatre coups, quatre forces : arrêt 0,04, 0,05, 0,06 puis 0,10 s ; petit sursaut du champ au troisième, net au quatrième.
- Une vraie traînée de lame, large et brève, lisible de dos ; étincelles et poils arrachés au point touché.
- L'éclair rouge remplacé par une lueur locale à l'endroit de la plaie.
- Un son plein par coup, avec les chocs déjà présents dans le jeu : aucun téléchargement.
- *Réussi quand* : son coupé, on classe les quatre coups par force sur une image chacun.

### Lot 2 : la caméra
- Plus basse et plus proche : buffle à 40 à 45 % de la hauteur, sans perdre sa hache ni tes pieds. Champ de duel resserré au lieu d'élargi.
- Buffle et joueur nets pendant que le décor file.
- Recul quand il saute, plongée quand il retombe. « Caméra stable » coupe toujours tout cela.

### Lot 3 : les grands moments
- **À genoux** : ton premier coup devient un coup unique, filmé de côté, avec le même bouton.
- **Mort** : dernier coup au ralenti, caméra de côté, il tombe et la terre tremble, l'herbe se couche, silence.
- **Esquive parfaite** : ta première attaque dans la demi-seconde part en contre, plus ample, avec le même bouton.
- **Rage** : l'explosion s'ouvre autour de lui, il en sort, visible, au lieu d'être caché derrière.

### Lot 4 : le monde du duel
- En rage, lumière plus basse, nuages sombres, braises au vent ; le feu ressort et éclaire vraiment. Retour au calme à sa mort.
- Poussière en nappes basses teintées par le sol, à la place des boules.
- L'arène garde les traces : terre noircie, herbe couchée, jusqu'à la fin du duel.

### Lot 5 : l'herbe noire
Trouver la source, sans la masquer dans l'image finale.

## Ce qu'il ne faut pas faire
- Ajouter du feu ou des secousses au buffle : il est déjà au plafond, et si tout secoue, rien ne pèse.
- Ajouter des acrobaties : tu en as déjà retiré trois ; le manque est dans l'épée.
- Gonfler sa vie pour faire durer.

## Demande ton accord
- De vrais sons de bête et de lame à télécharger.
- Un coup lourd chargé en maintenant l'attaque : c'est une nouvelle commande.
- Une parade parfaite avec le bouton de garde : c'est une nouvelle règle.

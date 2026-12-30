---
name: combat-critique
description: Filme image par image un mouvement ou un échange du combat de l'Archipel dans le vrai jeu, puis le note sans complaisance sur sept axes face à la référence, avec au plus trois défauts et leur cause. À utiliser avant et après chaque correction de combat, ou quand on demande un avis sur un coup, une esquive ou le buffle. Ne modifie rien dans src/.
---

# Filmer et critiquer

## 1. Ouvrir le banc

Le serveur du projet est la configuration `ile`, port 5174 : ne pas l'arrêter ; s'il ne répond pas, `preview_start` avec `ile`. Navigateur intégré, dans
**son propre onglet** (jamais celui de l'utilisateur, jamais Google Chrome). Aller sur `http://localhost:5174/`, puis lancer dans la page, sans attendre la
fin dans l'appel (il est coupé au bout de 30 s) :

```js
(async () => {
  window.R = null;
  for (let i = 0; i < 120 && !window.__ile?.game?.titre; i++) await new Promise((r) => setTimeout(r, 250));
  __ile.game.skipSave = true;
  const P = await import('/scripts/combat/prises.js');
  const passe = setInterval(() => { try { __ile.game.skipSave = true; if (__ile.game.titre?.actif) __ile.game.titre.passer(); } catch {} }, 500);
  (async () => {
    await P.monter(); clearInterval(passe);
    window.R = await P.figures(8, ['fleche', 'nuage'], 'zz-fleche-avant');
  })().catch((e) => (window.R = 'ERR ' + e.stack));
  return 'lancé';
})()
```

Puis lire `window.R` dans un second appel. Les planches arrivent dans `captures/<nom>.png`.

| Fonction | Filme |
|---|---|
| `figures(n, noms, fichier)` | les acrobaties du joueur : fleche, balayage, ouragan, nuage, flic-flac, croissant |
| `coups([[technique, distance, [instants], options]…], fichier)` | un coup du buffle sur un joueur immobile |
| `plaies([[titre, coup 1-5, côté ±1, [instants], options]…], fichier)` | le buffle qui encaisse |
| `verrou(fichier, images, pas, options)` | un vrai échange, caméra du jeu, avec les mesures de cadrage |

`monter()` fige la boucle de la page : à la fin, recharger l'onglet ou le fermer, sinon l'utilisateur trouve un jeu gelé. Une modification dans `src/` pendant
le film recharge la page et l'interrompt. Banc sans le monde, plus rapide, pour les seules poses du joueur : `/scripts/combat/figures.html`, `planche(…)`.

## 2. Bien filmer

- Huit images au moins par geste, dont l'armé, le départ, le contact et l'arrivée. Deux angles : la caméra du jeu, et le profil.
- Mêmes instants et même cadrage avant et après, sinon la comparaison ne vaut rien.
- Un geste se juge aussi **dans un échange**, pas seulement seul.
- Le buffle encaisse sans broncher pendant ses coups lourds : c'est voulu, ne pas le noter comme un défaut.

## 3. Noter

Regarder d'abord les images, ensuite les chiffres. Sept notes de 0 à 10 : poids, lisibilité, fluidité, crédibilité, style, impact, justesse (repères :
`docs/combat/PROMPT-WUKONG.md`, § 7).

Questions qui tranchent :
- En silhouette noire, sais-tu quel coup c'est, et à quel moment on en est ?
- Où est le poids sur chaque image ? Si tu hésites, il n'y en a pas.
- Qu'est-ce qui part en premier ? Si c'est la main, c'est faux.
- Un très bon pratiquant ferait-il ce geste, à cette hauteur, dans ce temps ?
- Quelle image garderais-tu pour une affiche ? Aucune : le style est sous 6.
- L'effet montre-t-il le coup, ou le remplace-t-il ?

Être dur : 7 veut dire « bien », et la première version d'un geste mérite rarement plus de 6. Jamais de 10.

## 4. Rendre

1. Les sept notes, la moyenne, et la phrase qui résume.
2. **Trois défauts au plus**, du plus visible au moins visible : ce qu'on voit, sur quelle image, la cause `fichier:ligne`, la correction proposée.
3. Ce qui est réussi et ne doit pas bouger.
4. Ce qui n'a pas pu être jugé (son, vitesse ressentie, manette) : le dire, ne pas le noter.

# Archipel sur macOS (prototype)

Une appli légère, sans dépendance : une fenêtre `WKWebView` (le moteur de Safari, fourni par macOS) qui sert le jeu construit
(`dist/`) depuis l'appli, sous l'adresse `archipel://jeu/`. Même principe que la coque Android (`android/`).

- `Archipel.swift` : fenêtre, menus, fichiers du jeu, sauvegarde avant de quitter (`pagehide`).
- `icone.swift` : l'icône, d'après celle d'Android.
- `construire.sh` : `npm run build`, puis `macos/construire.sh 0.5.0-prototype` ; sortie dans `macos/sortie/` (non versionnée).
- `essai.sh` : lance l'appli 45 s dans une petite fenêtre, garde une image et relève les erreurs (`macos/sortie/essai.*`).
- `NOTES-VERSION.md` : notes de la version publiée.
- `.github/workflows/macos.yml` : à la pose d'une étiquette `mac-v*`, construit le `.dmg` et publie la version GitHub.

## Installer

Ouvrir le `.dmg` et glisser Archipel dans Applications. L'appli n'est pas signée par un compte développeur Apple : au premier
lancement, macOS la bloque. Aller alors dans Réglages Système › Confidentialité et sécurité, puis « Ouvrir quand même ».

## Limites

- La sauvegarde est propre à l'appli : elle ne reprend pas celle du jeu ouvert dans un navigateur.
- Le mode Création (édition du monde) n'existe qu'avec le serveur de développement.
- Mises à jour à la main : télécharger la nouvelle version et remplacer l'appli ; la sauvegarde reste.

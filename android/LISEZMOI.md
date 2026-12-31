# Archipel sur Android (prototype)

Coque Android du jeu : une seule activité (`app/src/main/java/fr/archipel/jeu/MainActivity.java`) qui
affiche le jeu web construit (`dist/`) dans une WebView plein écran, en paysage. Aucune dépendance : ni
npm, ni bibliothèque Android, rien que le SDK.

## Comment l'APK est fabriqué

Par GitHub Actions (`.github/workflows/apk.yml`), sans rien installer sur l'ordinateur :

1. `npm ci` puis `npm run build` (le jeu seul : le catalogue et le tableau de bord sont retirés) ;
2. `dist/` est copié dans `android/app/src/main/assets/www/` (non versionné) ;
3. Gradle 8.10.2, plugin Android 8.7.3, JDK 17 : `gradle -p android assembleDebug` ;
4. l'APK (`archipel-<version>.apk`) est joint à l'exécution (artefact) ; pour une étiquette `v*`, il est
   publié dans Releases avec `android/NOTES-VERSION.md` : version stable (`v0.6.0`), ou pré-version si le nom porte
   un tiret (`v0.7.0-prototype`).

Lancer une construction : onglet Actions → « APK Android » → « Run workflow ». Publier une version :

```bash
git tag v0.6.0
git push origin v0.6.0
```

## Comment le jeu tourne dans l'APK

- Les fichiers sont servis depuis l'APK sous `https://appassets.androidplatform.net/` (interception des
  requêtes de la WebView, `servir`) : modules JavaScript, Worker de génération, polices et sons se chargent
  comme sur le serveur de développement, les chemins absolus du jeu (`/audio/…`) compris.
- La sauvegarde (IndexedDB) reste attachée à cette adresse ; une désinstallation l'efface.
- Retour = Échap ; passage en arrière-plan = `pagehide` (le jeu enregistre la partie).
- Couleurs : thème clair, `forceDarkAllowed=false`, `colorMode` sRGB par défaut, assombrissement de la
  WebView coupé (`setAlgorithmicDarkeningAllowed(false)` dès Android 13, `FORCE_DARK_OFF` sur 10 à 12), page
  en `color-scheme: only light` (`index.html`) : le mode sombre du téléphone ne touche plus au jeu.
- Version de débogage : la page s'inspecte depuis `chrome://inspect` sur l'ordinateur (câble USB, débogage
  USB activé sur le téléphone).

## Mémoire et arrêts du moteur

La 0.6.0 se fermait d'un coup sur une AYN Thor (signalé le 31/12/2026). Android arrête le moteur de la WebView, un
processus à part, quand la mémoire manque ; sans `onRenderProcessGone`, il ferme alors toute l'application.

- `scripts/android/alleger.py` réduit les images de `dist/` avant l'emballage (1024 px au plus, piles de matières
  divisées par deux) ; `public/` n'est jamais touché. En partie, au départ : 1 450 Mo → 783 Mo pour la puce graphique.
- `src/core/appareil.js` : cran d'allègement. 1 sur Android (qualité « Bas » pour une partie neuve) ; 2 et 3 après un
  arrêt (images à 512 puis 256 px, moins d'habitants). Essai sur l'ordinateur : `?leger=2` dans l'adresse.
- `MainActivity.arreter` : message avec la cause, l'appareil et la mémoire, puis relance un cran plus bas. Une nouvelle
  version repart du cran 1. Arrêt pendant que l'application est cachée : relance sans alléger.
- Essai : « Run workflow » lance aussi `scripts/android/essai.sh` dans un Android virtuel (démarrage, moteur tué
  exprès, relance, puis une vraie partie ouverte et dessinée par `sonde.mjs`) ; captures et journal dans les artefacts
  `essai-android-*`. Réussi le 31/12/2026 ; la fluidité, elle, ne se juge que sur un vrai appareil.

## Limites du prototype

- Signature : clé fixe depuis le 31/12/2026 (secrets du dépôt `ARCHIPEL_SIGNATURE_P12` et `ARCHIPEL_SIGNATURE_MDP`, jamais
  versionnés ; copies gardées hors du dépôt par le propriétaire). Les versions suivantes s'installent les unes sur les
  autres sans perdre la sauvegarde. Jusqu'à la 0.6.0 comprise, clé jetable : il faut désinstaller une dernière fois.
- Commandes tactiles réduites à celles du jeu (toucher pour aller, glisser pour la caméra).
- Construit seulement sur GitHub (ni JDK ni SDK Android sur l'ordinateur de développement) : première version
  `v0.1.0-prototype` publiée le 22/11/2026 (https://github.com/Hugordf77/archipel/releases), pas encore
  essayée sur un téléphone.
- Avertissements du workflow à traiter : actions en Node 20 (dépréciées), `setup-java@v4` à passer en v5.

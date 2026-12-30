# Journal du polissage du combat

Un tour, une entrée (forme : skill `combat-polissage`, § 3). Plan : `PROMPT-WUKONG.md`. Notes chiffrées : `mesures.json`.

### 2026-12-30 · avant le chantier 0 · état de départ
Fait : papillon et vrille du dragon retirés, sauts abaissés (roue 0,42 m, saut du nuage 0,82 m) ; verrouillage automatique ; réactions du buffle et barre de vie.
Mesuré : 14 mouvements du joueur, une cinquantaine du buffle. Pires à-coups : lame de feu debout 278 rad/s, coup d'épée 1 : 175 rad/s.
Reste : brins d'herbe noirs à halo blanc sur quelques images, cause inconnue ; aucune grille notée pour l'instant.

### 2026-12-30 · chantiers des acrobaties · les six du joueur, douze du buffle
Mesures, à-coup le plus fort (rad/s) : joueur 175 → 52 ; buffle 278 → 63 (séisme), saltos 198 et 229 → 53 et 30. Pesanteur : joueur 21 à 25 → 9 à 17 m/s² ; buffle 30 à 42 → 23 à 26.
Changé : mémoire du coude et de l'os (`membre.js`) ; appel de 0,08 à 0,12 s ; jambes qui cherchent le sol 0,075 s avant ; réceptions plus basses ; ouragan au pied haut ; élan constant des saltos du buffle ; faille qui ne touche qu'une fois.
Rejeté : roue de côté (Hugo : « pas fan »), remplacée par le pas de flèche. Départ du buffle à pleine rotation : la hache sautait, il part donc plus ouvert.
Reste : ruade 61 et séisme 63 (cible 60) ; saut vertical du joueur 31 m/s² ; brins d'herbe noirs. Grille /10 : à faire noter par un regard neuf.
Images : `captures/combat/joueur-*.jpg`, `buffle-*.jpg` (pas de vue « avant » cadrée pour le buffle).

### 2026-12-30 · audit du spectacle · tout le duel
Mesuré en jeu : secousse 0,05 à 0,08 pour l'épée contre 0,8 pour le buffle ; buffle à 30 % de la hauteur d'image. Notes : coup lourd du buffle 8, rage 7, esquives 7, épée 4, mort 3.
Reste : cinq lots, l'épée d'abord. Voir `docs/combat/AUDIT-SPECTACLE.md`. Images : `captures/combat/audit-*.jpg`.

### 2026-12-30 · Lot 1 de l'audit et combos du joueur
Changé : quatre forces d'épée (`combat/choc.js`), sillage strié, étincelles et lueur à la plaie, chocs enregistrés ; bottes PASSE (glissade entre ses jambes),
APPUI (pied sur son torse, salto, lame qui retombe), coups 6 (remontée) et 7 (estoc) ; suites □ et △ (B au clavier) face à un ennemi verrouillé.
Reste : filmer et noter les bottes (rien n'a encore été vu en images), avis de l'utilisateur en jeu, mesures de référence, LIVRAISONS et graphe.

### 2026-12-30 · caméra des coups, gros plan et yeux
Changé : la caméra joue chaque coup (`gameplay/cameraCoups.js`) : elle part à l'opposé de la lame, tourne encore pendant l'arrêt du choc, se couche au sol pour la
glissade, penche avec le salto, se calme avant un coup ennemi ; gros plan au ralenti sur un coup puissant (`gameplay/portrait.js`) ; braise au fond de l'iris (`oeil.js`).
Vérifié par calcul : joueur et buffle à l'image à chaque instant des cinq suites, stick inchangé, « Caméra stable » coupe tout. Rien n'a été vu en images.
Reste : filmer (à la demande de l'utilisateur), son avis en jeu, LIVRAISONS, niveaux et graphe.

### 2026-12-30 · exploits, saltos de côté, vitesse
Changé : coups d'épée plus courts ; 12 combos du buffle ; saltos `vent` et `arc` ; course sur la hache, toupie et renvoi, coup final.
Mesuré : bras du salto 67 → 50 rad/s ; expert 49 → 52 victoires sur 60 en protégeant le salto jusqu'à 0,5 s ; glisse 3,2 cm sur la seule image du décollage (sans effet visible).
Rejeté : salto de 0,74 s (l'expert tombait à 10 sur 30) ; gros plan trop serré (le visage du buffle sortait de l'image).
Reste : pieds un peu au-dessus du manche à la première foulée ; avis en jeu ; vrais sons ; herbe noire. Images : `captures/combat/exploit-*.jpg`, `saltos-cote.jpg`.

### 2026-12-31 · blessé debout, prise au sol, yeux, course sur la hache
Changé : état TOUCHE et douleur ; `fracas` (corps pendu à la main du buffle, 4 demi-cœurs en quatre fois) ; yeux en feu ; course refaite (`piedCourse`, `hampeMonde`), fer coincé 0,75 → 1,6 s.
Mesuré : yeux à 9,6 cm du milieu et 36,5 cm devant (le code visait 13 et 30, dans le crâne) ; expert 56 victoires sur 60, 5,2 demi-cœurs perdus.
Rejeté : grandes flammes aux yeux (Hugo : « léger ») ; chemin tiré de la pointe de la lame (pieds 20 cm au-dessus du bois : la pointe n'est pas dans l'axe du manche).
Règle de test changée : le fer se coince dès que le coup manque, plus seulement après une esquive. Reste : avis en jeu, vrais sons, herbe noire. Images : `captures/combat/fracas.jpg`, `course-hache.jpg`.

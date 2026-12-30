#!/bin/sh
# Télécharge les vrais enregistrements du bar : sh sources.sh <dossier vide>   (environ 122 Mo ; accord de l'utilisateur le 24/12/2026)
# BigSoundBank (Joseph Sardin) et OpenGameArt (RandomMind), tous en CC0. Les originaux ne sont pas gardés dans le dépôt.
set -e
cd "$1"
for k in 0684 0685 3542; do curl -sfL -A Mozilla/5.0 -O "https://bigsoundbank.com/UPLOAD/mp3/$k.mp3"; done
for k in 0015 0103 0165 0223 0475 0488 0490 0518 0548 0666 1204 1205 1299 1323 1324 1391 1516 1588 1657 2479 2482 3205; do curl -sfL -A Mozilla/5.0 -O "https://bigsoundbank.com/UPLOAD/bwf-en/$k.wav"; done
for m in Loop_The_Old_Tower_Inn Loop_Minstrel_Dance_0 Loop_The_Bards_Tale; do curl -sfL -O "https://opengameart.org/sites/default/files/$m.wav"; done

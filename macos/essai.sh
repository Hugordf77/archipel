#!/bin/bash
# Contrôle de l'appli construite : la lance 45 s, garde une image de la fenêtre et l'état du jeu dans macos/sortie/essai.*
cd "$(dirname "$0")/.."
rm -f macos/sortie/essai.*
ARCHIPEL_ESSAI="$PWD/macos/sortie/essai" macos/sortie/Archipel.app/Contents/MacOS/Archipel 2> macos/sortie/essai.txt
cat macos/sortie/essai.json

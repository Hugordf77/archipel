#!/bin/sh
# compare.sh <échantillons> <vues,…> [blend=…] : rend tout le buffle dans les vues demandées.
cd "$(dirname "$0")" && ./b.sh rendu.py "$1" 80 "$2" tete,torse,bras,poings,jambes,arme,etoffes,cape,ceinture,collier,socle,poil $3 $4

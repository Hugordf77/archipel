#!/bin/sh
# Rendus de contrôle : apercu.sh [vues séparées par des virgules] [pose : {"os": [x, y, z]}] ; planche.png les réunit
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/aigle; F=base.blend; [ -n "$2" ] && F=jeu.blend
V=${1:-trois_quarts,dessus,profil,face,tete,tete_profil,dessous,dos,aile}
/Applications/Blender.app/Contents/MacOS/Blender -b $O/$F --python-exit-code 1 --python scripts/modeles/aigle/blender/apercu.py -- "$PWD/$O" 16 "$V" ${2:+"$2"} 2>&1 | grep -E "Error|line |rror:"
cd $O && n=$(echo "$V" | tr ',' '\n' | wc -l | tr -d ' ') && c=$([ "$n" -gt 2 ] && echo 3 || echo "$n") && set -- && for v in $(echo "$V" | tr ',' ' '); do set -- "$@" -i "vue_$v.png"; done
ffmpeg -v error -y "$@" -filter_complex "concat=n=$n:v=1,tile=${c}x$(( (n + c - 1) / c )),scale='min(2100,iw)':-1" -frames:v 1 planche.png

#!/usr/bin/env bash
# Essai de l'APK sur un Android virtuel déjà démarré : bash scripts/android/essai.sh <apk>. Captures dans essai/.
set -uo pipefail
APP=fr.archipel.jeu
mkdir -p essai
rate=0
juge() { if [ "$2" = oui ]; then echo "OK    $1"; else echo "ÉCHEC $1"; rate=1; fi; }
photo() { adb exec-out screencap -p > "essai/$1.png"; }
ecran() { adb shell uiautomator dump /sdcard/e.xml > /dev/null 2>&1; adb exec-out cat /sdcard/e.xml; }
moteur() { adb shell ps -A -o PID,NAME | grep -E 'webview.*sandboxed_process|sandboxed_process.*webview' | awk '{print $1}' | tail -1; }
appli() { adb shell pidof $APP | tr -d '\r'; }

adb root > /dev/null; sleep 3; adb wait-for-device
adb shell settings put system user_rotation 1
# sans l'aide d'Android sur le plein écran, qui se pose par-dessus le jeu et ses messages
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell dumpsys package com.google.android.webview | grep -m1 versionName
adb install -r "$1" || exit 1
adb logcat -c
if [ -z "${PARTIE_SEULE:-}" ]; then
adb shell am start -W -n $APP/.MainActivity
sleep 60; photo 1-demarrage; sleep 30; photo 2-titre
juge "l'application tourne encore après 1 min 30" "$([ -n "$(appli)" ] && echo oui)"
ecran > essai/2-titre.xml
juge "aucun arrêt au démarrage" "$(grep -q "est arrêté" essai/2-titre.xml || echo oui)"
adb shell dumpsys meminfo $APP | head -40 > essai/memoire.txt
grep -E 'TOTAL PSS' essai/memoire.txt

avant=$(appli); m=$(moteur); echo "moteur : $m"
adb shell "grep -E 'VmRSS|VmHWM' /proc/$m/status"
adb shell kill -9 "$m"; sleep 6; photo 3-arret; ecran > essai/3-arret.xml
juge "moteur tué : l'application reste ouverte" "$([ -n "$avant" ] && [ "$(appli)" = "$avant" ] && echo oui)"
juge "moteur tué : le message s'affiche" "$(grep -q "est arrêté" essai/3-arret.xml && echo oui)"
xy=$(python3 - <<'P'
import re
t = open('essai/3-arret.xml', encoding='utf-8', errors='ignore').read()
m = re.search(r'text="relancer"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', t, re.I)
print(*( ((int(m[1]) + int(m[3])) // 2, (int(m[2]) + int(m[4])) // 2) if m else (0, 0) ))
P
)
echo "bouton Relancer : $xy"; adb shell input tap $xy
sleep 60; photo 4-relance; n=$(moteur)
juge "le jeu est relancé avec un nouveau moteur" "$([ -n "$n" ] && [ "$n" != "$m" ] && [ "$(appli)" = "$avant" ] && echo oui)"
adb shell cat /data/data/$APP/shared_prefs/archipel.xml | tee essai/reglages.xml
juge "cran d'images 2 gardé" "$(grep -q 'name="leger" value="2"' essai/reglages.xml && echo oui)"
adb logcat -d > essai/journal.txt
grep -E 'CONSOLE|FATAL|AndroidRuntime|lowmemory|Fatal signal' essai/journal.txt | tail -40
fi

if [ -n "${SANS_PARTIE:-}" ]; then exit $rate; fi
# une vraie partie, ouverte par le port de débogage de la page. Écran de 640 × 360 : sans puce graphique,
# le plein écran est trop lent. L'imitation swiftshader_indirect éteint l'Android virtuel (« bad color buffer handle »,
# 31/12/2026) : la partie s'essaie avec swangle_indirect et host (Mesa)
adb shell am force-stop $APP; adb shell pm clear $APP > /dev/null
adb shell wm size 360x640; adb shell wm density 160
adb logcat -c; adb shell am start -W -n $APP/.MainActivity; sleep 6
adb forward tcp:9222 "localabstract:webview_devtools_remote_$(appli)"
partie=$(timeout 560 node scripts/android/sonde.mjs 9222 >&2 && echo oui)
free -m | head -2; sudo dmesg | grep -iE 'out of memory|killed process|segfault|trap|general protection' | tail -3
if ! timeout 20 adb shell true; then echo "SANS AVIS l'Android virtuel s'est éteint (défaut de l'essai, pas du jeu)"; exit 3; fi
juge "une partie s'ouvre et dessine le monde, sans erreur" "$partie"
photo 5-partie
juge "l'application tourne encore après la partie" "$([ -n "$(appli)" ] && [ -n "$(moteur)" ] && echo oui)"
adb logcat -d > essai/journal-partie.txt
exit $rate

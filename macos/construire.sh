#!/bin/bash
# Appli macOS de l'Archipel : macos/construire.sh <version> [dossier de sortie]   (après `npm run build`)
# Emballe dist/ dans Archipel.app (Apple Silicon et Intel, macOS 13 ou plus récent), signature locale, puis en fait un .dmg.
set -euo pipefail
cd "$(dirname "$0")/.."
V="$1"; S="${2:-macos/sortie}"; A="$S/Archipel.app"
[ -f dist/index.html ] || { echo "dist/ absent : lancer d'abord npm run build"; exit 1; }
rm -rf "$A"
mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources/www"
# seul le jeu : ni catalogue des modèles, ni tableau de bord
# (DEPLACER=1 : dist/ est déplacé, pas copié, quand le disque manque de place)
if [ -n "${DEPLACER:-}" ]; then rmdir "$A/Contents/Resources/www"; mv dist "$A/Contents/Resources/www"; else cp -R dist/. "$A/Contents/Resources/www/"; fi
rm -f "$A/Contents/Resources/www/catalogue.html" "$A/Contents/Resources/www/dashboard.html"
for m in arm64 x86_64; do swiftc -O -target "$m-apple-macos13.0" macos/Archipel.swift -o "$S/archipel-$m"; done
lipo -create "$S/archipel-arm64" "$S/archipel-x86_64" -output "$A/Contents/MacOS/Archipel"
swift macos/icone.swift "$S/Archipel.iconset"
iconutil -c icns "$S/Archipel.iconset" -o "$A/Contents/Resources/Archipel.icns"
rm -rf "$S/Archipel.iconset" "$S/archipel-arm64" "$S/archipel-x86_64"
cat > "$A/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Archipel</string>
  <key>CFBundleDisplayName</key><string>Archipel</string>
  <key>CFBundleIdentifier</key><string>fr.archipel.jeu</string>
  <key>CFBundleExecutable</key><string>Archipel</string>
  <key>CFBundleIconFile</key><string>Archipel</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleDevelopmentRegion</key><string>fr</string>
  <key>CFBundleShortVersionString</key><string>${V%%-*}</string>
  <key>CFBundleVersion</key><string>${V%%-*}</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.adventure-games</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSSupportsAutomaticGraphicsSwitching</key><false/>
</dict></plist>
P
# signature locale (sans compte développeur Apple) : au premier lancement, macOS demande une confirmation (macos/LISEZMOI.md)
codesign --force --deep --sign - "$A"
codesign --verify --deep --strict "$A"
[ -z "${SANS_DMG:-}" ] || { du -sh "$A"; exit 0; } # essai local : l'appli seule
D="$S/dmg"; rm -rf "$D"; mkdir "$D"; mv "$A" "$D/"; ln -s /Applications "$D/Applications"
hdiutil create -quiet -ov -volname Archipel -srcfolder "$D" -format UDZO "$S/archipel-$V.dmg"
mv "$D/Archipel.app" "$A"; rm -rf "$D"
du -sh "$A" "$S/archipel-$V.dmg"

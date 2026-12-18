#!/bin/bash
# Qareen v1.5.0 — package deliverables into /home/z/my-project/download/
set -e
PROJ=/home/z/my-project/qareen-mobile
OUT=/home/z/my-project/download
cd "$PROJ"

# 1. APK + AAB
cp android/app/build/outputs/apk/release/app-release.apk "$OUT/QAREEN-v1.5.0-release-signed.apk"
cp android/app/build/outputs/bundle/release/app-release.aab "$OUT/QAREEN-v1.5.0-release.aab"

# 2. Web PWA zip (dist/ at the root of the zip)
STAGE=/tmp/qareen-pwa && rm -rf "$STAGE" && mkdir -p "$STAGE/qareen-web"
cp -r dist/* "$STAGE/qareen-web/"
cd "$STAGE" && rm -f "$OUT/QAREEN-v1.5.0-Web-PWA.zip"
zip -qr "$OUT/QAREEN-v1.5.0-Web-PWA.zip" qareen-web

# 3. Complete source zip (no node_modules / build outputs)
SRC=/tmp/qareen-src && rm -rf "$SRC" && mkdir -p "$SRC"
rsync -a --exclude node_modules --exclude .git --exclude dist --exclude \
  "android/app/build" --exclude "android/.gradle" --exclude android/local.properties \
  --exclude "android/capacitor-cordova-android-plugins" . "$SRC/qareen-mobile/" 2>/dev/null || \
  cp -r . "$SRC/qareen-mobile"
rm -rf "$SRC/qareen-mobile/node_modules" "$SRC/qareen-mobile/dist" "$SRC/qareen-mobile/android/app/build" "$SRC/qareen-mobile/android/.gradle" "$SRC/qareen-mobile/android/local.properties" 2>/dev/null
mkdir -p "$SRC/qareen-mobile/dist" && cp -r "$PROJ/dist"/* "$SRC/qareen-mobile/dist/"   # ship built web bundle too
cd "$SRC" && rm -f "$OUT/QAREEN-v1.5.0-complete.zip"
zip -qr "$OUT/QAREEN-v1.5.0-complete.zip" qareen-mobile

ls -la "$OUT" | grep v1.5.0

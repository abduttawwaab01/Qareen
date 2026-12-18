#!/usr/bin/env bash
# Package Qareen v1.3.0 final: APK + Web/PWA zip + complete zip (everything).
set -e
cd /home/z/my-project
DL=download
PROJ=qareen-mobile

mkdir -p $DL
rm -f $DL/QAREEN-v1.3.0-Web-PWA.zip $DL/QAREEN-v1.3.0-Complete.zip $DL/QAREEN-v1.3.0-Android.apk

# ---------- 0. APK ----------
cp $PROJ/android/app/build/outputs/apk/release/app-release.apk $DL/QAREEN-v1.3.0-Android.apk

# ---------- 1. Web PWA zip (host-ready dist) ----------
rm -rf /tmp/pwa-stage && mkdir -p /tmp/pwa-stage/qareen-web
cp -r $PROJ/dist/* /tmp/pwa-stage/qareen-web/
cat > /tmp/pwa-stage/qareen-web/HOW-TO-HOST.txt <<'EOF'
Qareen v1.3.0 — Web / PWA build
===============================

This folder is a static site: upload it to any HTTPS host (Netlify, Vercel,
Cloudflare Pages, GitHub Pages, nginx...) and it is fully live.

PWA features included:
- manifest.webmanifest + service worker (offline app shell)
- install banner: Chrome/Edge/Android show "Add Qareen to your device";
  iOS users get Add-to-Home-Screen instructions inside the app
- daily reminder notifications (Settings -> Goals & reminders);
  on the web they fire while the app is open or installed
- soft basmala on launch (Al-Husary) — Settings -> Audio lets you turn it off
- keep-screen-on while reading/memorizing (Screen Wake Lock API)

Requirements: serve over HTTPS (localhost is fine for testing).
All recitation audio streams from EveryAyah / QuranCentral / MP3Quran;
everything else (text, translations, tafsir, tajweed, fonts) is bundled offline.
EOF
cd /tmp/pwa-stage && zip -qr /home/z/my-project/$DL/QAREEN-v1.3.0-Web-PWA.zip qareen-web
cd /home/z/my-project

# ---------- 2. Complete zip: APK + PWA + release notes ----------
rm -rf /tmp/all-stage && mkdir -p /tmp/all-stage/qareen-v1.3.0
cp $DL/QAREEN-v1.3.0-Android.apk /tmp/all-stage/qareen-v1.3.0/
cp -r /tmp/pwa-stage/qareen-web /tmp/all-stage/qareen-v1.3.0/

cat > /tmp/all-stage/qareen-v1.3.0/RELEASE-NOTES.txt <<'EOF'
=====================================================
 QAREEN v1.3.0 — complete package (Android + Web/PWA)
=====================================================

WHAT'S IN THIS FOLDER
---------------------
QAREEN-v1.3.0-Android.apk   Signed release APK (install directly on Android 5.0+).
                            If your device warns about unknown sources, allow
                            "install from this source" — the APK is signed with
                            the same Qareen release key as previous versions
                            (SHA-256 9dcd54bc…374881), so it also updates cleanly
                            over v1.2.0 without uninstalling.
qareen-web/                 Ready-to-host PWA build (see HOW-TO-HOST.txt).

WHAT'S NEW IN v1.3.0
--------------------
1. KEEP SCREEN ON — while reading the Qur'an and during memorization sessions.
   Toggle it on the reader toolbar ("Screen on" chip), in the memorize screen
   header, or in Settings. The screen stays awake until you leave those pages
   or turn the toggle off. (Android uses a native keep-awake flag; web uses the
   Screen Wake Lock API.)
2. "PLAY WHOLE SURAH" FIXED — with ayah-level reciters (the default), the whole
   surah now plays to the end with ayah highlighting. Previously it stopped
   after the first ayah.
3. RECITERS SCREEN REBUILT — the search box is now at the very top, every row
   has a "Listen" button that starts a surah instantly WITHOUT changing your
   default reciter, and Abdullahi (Gwani) Abba Zaria — Hafs and Khalaf — are
   now listed, searchable and playable (they were hidden before).
4. QUIZ — "5" questions-per-session option added alongside 10/20/30.
5. BASMALA ON OPEN — Al-Husary recites the Basmala softly each time the app
   opens (once per launch, no UI). Turn it off in Settings -> Audio.
6. DONATE (subtle) — a dedicated "Donate" item in More opens the support page
   with a WhatsApp button (+234 903 346 0322) and a pre-filled message. A slim
   reminder banner appears at most every 3 days, never before your 3rd launch,
   and stops asking entirely after 5 dismissals.
7. STREAMING FIX (major) — QuranCentral audio links fail when the browser/WebView
   sends a Referer header; the app now never sends one, so Abba Zaria Hafs &
   Khalaf, Ahmad Sulaiman and every other QuranCentral reciter actually play
   (this also makes downloads work on those reciters).
8. Noreen Mohammad Siddiq and Ahmad Sulaiman are pinned as Community favourites.

SOURCES & LICENSES
------------------
Qur'an text (Tanzil Uthmani), translations and tafsir ship inside the app,
unmodified; recitation audio streams from EveryAyah / QuranCentral / MP3Quran.
EOF

cd /tmp/all-stage && zip -qr /home/z/my-project/$DL/QAREEN-v1.3.0-Complete.zip qareen-v1.3.0
cd /home/z/my-project

echo "---- outputs ----"
ls -la $DL | grep -E "QAREEN-v1.3.0"
echo "---- zip contents ----"
unzip -l $DL/QAREEN-v1.3.0-Complete.zip | head -12

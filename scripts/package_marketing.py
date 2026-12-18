"""Stage the Qareen marketing kit and package it as a zip in download/."""
import os, shutil, zipfile

M = "/home/z/my-project/qareen-mobile/marketing"
K = f"{M}/kit"
DL = "/home/z/my-project/download"

# 1. main media
shutil.copy2(f"{M}/video/QAREEN-TikTok-Ad-1080x1920.mp4", f"{K}/video/QAREEN-TikTok-Ad-1080x1920.mp4")
shutil.copy2(f"{M}/out/poster-1080x1920.png", f"{K}/poster/QAREEN-App-Poster-1080x1920.png")
shutil.copy2(f"{M}/out/social-square-1080x1080.png", f"{K}/social/QAREEN-Square-1080x1080.png")
shutil.copy2(f"{M}/out/social-story-1080x1920.png", f"{K}/social/QAREEN-Story-1080x1920.png")
shutil.copy2(f"{M}/out/social-card-1200x675.png", f"{K}/social/QAREEN-Link-Card-1200x675.png")

# 2. screenshots with friendly names
renames = {
    "01-home.png": "01-home-dashboard.png",
    "02-reader.png": "02-quran-reader-al-mulk.png",
    "03-reciters.png": "03-reciters-library.png",
    "03b-reciters-zaria.png": "04-reciters-abba-zaria-hafs-khalaf.png",
    "04-quiz-select.png": "05-quiz-follows-your-memorization.png",
    "05-quiz-run.png": "06-quiz-next-word-with-audio.png",
    "06-tajweed-index.png": "07-tajweed-academy-10-modules.png",
    "07-tajweed-lesson.png": "08-tajweed-lesson-qalqalah.png",
    "08-hifz.png": "09-hifz-dashboard.png",
    "09-memorize.png": "10-memorize-8-step-session.png",
    "10-achievements.png": "11-achievements-badges.png",
    "11-stats.png": "12-stats-progress.png",
    "12-settings.png": "13-settings-arabic-fonts.png",
}
for src, dst in renames.items():
    shutil.copy2(f"{M}/shots/{src}", f"{K}/screenshots/{dst}")

# 3. assets: icon + backgrounds
shutil.copy2("/home/z/my-project/qareen-mobile/public/icon-512.png", f"{K}/assets/QAREEN-icon-512.png")
for b in ["bg_poster.png", "bg_video.png", "bg_square.png", "bg_quran.png"]:
    shutil.copy2(f"{M}/ai/{b}", f"{K}/assets/backgrounds/{b}")

# 4. kit README
readme = """# QAREEN Marketing Kit — v1.2.0

Everything you need to promote the Qareen APK on TikTok and beyond.
All phone screens are real app screenshots; details in POSTING-GUIDE.md.

    video/    QAREEN-TikTok-Ad-1080x1920.mp4   — 56 s vertical ad, voiceover + music
    poster/   QAREEN-App-Poster-1080x1920.png  — feature poster (portrait)
    social/   Square 1080x1080 · Story 1080x1920 · Link card 1200x675
    screenshots/  13 real app screenshots (3x resolution, dark theme)
    captions/ CAPTIONS.txt — ready-to-paste captions + hashtags
    assets/   App icon + 4 matching background artworks (no text)

Start with POSTING-GUIDE.md: what to post where, best times (WAT),
ad-campaign settings, and how the video is structured.
"""
with open(f"{K}/README.md", "w") as f:
    f.write(readme)

# 5. zip
zp = f"{DL}/QAREEN-v1.2.0-Marketing-Kit.zip"
with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for root, _, files in os.walk(K):
        for fn in sorted(files):
            fp = os.path.join(root, fn)
            arc = os.path.relpath(fp, K)
            z.write(fp, os.path.join("QAREEN-Marketing-Kit", arc))

# 6. loose preview copies in download/
shutil.copy2(f"{M}/video/QAREEN-TikTok-Ad-1080x1920.mp4", f"{DL}/QAREEN-TikTok-Ad-1080x1920.mp4")
shutil.copy2(f"{M}/out/poster-1080x1920.png", f"{DL}/QAREEN-App-Poster-1080x1920.png")
shutil.copy2(f"{M}/out/social-square-1080x1080.png", f"{DL}/QAREEN-Square-1080x1080.png")
shutil.copy2(f"{M}/out/social-story-1080x1920.png", f"{DL}/QAREEN-Story-1080x1920.png")
shutil.copy2(f"{M}/out/social-card-1200x675.png", f"{DL}/QAREEN-Link-Card-1200x675.png")

# report
n_items = 0
with zipfile.ZipFile(zp) as z:
    n_items = len(z.namelist())
    bad = z.testzip()
print("zip:", zp, os.path.getsize(zp), "bytes,", n_items, "items, corrupt:", bad)
for root, _, files in os.walk(K):
    for fn in sorted(files):
        fp = os.path.join(root, fn)
        print(f"  {os.path.relpath(fp, K):60s} {os.path.getsize(fp):>10,d}")

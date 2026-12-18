#!/usr/bin/env bash
# Qareen asset pipeline: Arabic fonts (OFL-licensed) + everyayah reciter folder verification.
set -u
FONTS_DIR=/home/z/my-project/public/fonts
DATA_DIR=/home/z/my-project/scripts/data
mkdir -p "$FONTS_DIR" "$DATA_DIR"

fetch() { # url dest
  if [ -s "$2" ]; then echo "cached: $2"; return 0; fi
  echo "GET $1"
  curl -fsSL --max-time 60 -o "$2" "$1" && echo "saved: $2 ($(stat -c%s "$2") bytes)" || echo "FAILED: $1"
}

# Scheherazade New (OFL) — full Arabic + Uthmani diacritic support
fetch "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/scheherazadenew/ScheherazadeNew-Regular.ttf" "$FONTS_DIR/ScheherazadeNew-Regular.ttf"
fetch "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/scheherazadenew/ScheherazadeNew-Bold.ttf"      "$FONTS_DIR/ScheherazadeNew-Bold.ttf"
# Amiri + Amiri Quran (OFL) — classical Naskh, Quranic glyph coverage
fetch "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/amiri/Amiri-Regular.ttf" "$FONTS_DIR/Amiri-Regular.ttf"
fetch "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/amiri/Amiri-Bold.ttf"    "$FONTS_DIR/Amiri-Bold.ttf"
fetch "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/amiriquran/AmiriQuran-Regular.ttf" "$FONTS_DIR/AmiriQuran-Regular.ttf"

echo "--- everyayah reciter verification ---"
python3 - <<'EOF'
import json, urllib.request
cands = [
 ("Abdul_Basit_Mujawwad_128kbps","Abdul Basit Abdus-Samad","Mujawwad"),
 ("Abdul_Basit_Murattal_192kbps","Abdul Basit Abdus-Samad","Murattal"),
 ("Abdullah_Basfar_192kbps","Abdullah Basfar","Murattal"),
 ("Abdurrahmaan_As-Sudais_192kbps","Abdurrahman As-Sudais","Murattal"),
 ("Abu_Bakr_Ash-Shaatree_128kbps","Abu Bakr Ash-Shatri","Murattal"),
 ("Ahmed_ibn_Ali_al-Ajamy_128kbps","Ahmed ibn Ali al-Ajamy","Murattal"),
 ("Ahmed_Neana_128kbps","Ahmed Neana","Murattal"),
 ("Alafasy_128kbps","Mishary Rashid Alafasy","Murattal"),
 ("Ali_Hajjaj_AlSuesy_128kbps","Ali Hajjaj AlSuesy","Murattal"),
 ("Ayman_Sowaid_64kbps","Ayman Suwaid","Tajweed-oriented"),
 ("Fares_Abbad_64kbps","Fares Abbad","Murattal"),
 ("Ghamadi_40kbps","Saad Al-Ghamdi","Murattal"),
 ("Hani_Rifai_192kbps","Hani Ar-Rifai","Murattal"),
 ("Hudhaify_128kbps","Ali Al-Hudhaify","Murattal"),
 ("Husary_128kbps","Mahmoud Khalil Al-Husary","Murattal"),
 ("Husary_Mujawwad_64kbps","Mahmoud Khalil Al-Husary","Mujawwad"),
 ("Ibrahim_Akhdar_32kbps","Ibrahim Al-Akhdar","Murattal"),
 ("Karim_Mansoori_40kbps","Karim Mansoori","Murattal"),
 ("khalefa_al_tunaiji_64kbps","Khalefa Al-Tunaiji","Murattal"),
 ("mahmoud_ali_al_banna_mujawwad_64kbps","Mahmoud Ali Al-Banna","Mujawwad"),
 ("Mahmood_Ali_Al_Bana_128kbps","Mahmoud Ali Al-Banna","Murattal"),
 ("Menshawi_16kbps","Muhammad Siddiq Al-Minshawi","Murattal"),
 ("Minshawy_Mujawwad_192kbps","Muhammad Siddiq Al-Minshawi","Mujawwad"),
 ("Minshawy_Murattal_128kbps","Muhammad Siddiq Al-Minshawi","Murattal"),
 ("Mohammad_al_Tablawi_128kbps","Mohammad al-Tablawi","Murattal"),
 ("Muhammad_AbdulKareem_128kbps","Muhammad AbdulKareem","Murattal"),
 ("Muhammad_Ayyoub_128kbps","Muhammad Ayyoub","Murattal"),
 ("Muhammad_Jibreel_128kbps","Muhammad Jibreel","Murattal"),
 ("Muhsin_Al_Qasim_192kbps","Muhsin Al-Qasim","Murattal"),
 ("Mustafa_Ismail_48kbps","Mustafa Ismail","Mujawwad"),
 ("Nasser_Alqatami_128kbps","Nasser Al-Qatami","Murattal"),
 ("Parhizgar_48kbps","Shaykh Parhizgar","Murattal"),
 ("Salaah_AbdulRahman_Bukhatir_128kbps","Salaah AbdulRahman Bukhatir","Murattal"),
 ("Salah_Al_Budair_128kbps","Salah Al-Budair","Murattal"),
 ("Saood_ash-Shuraym_128kbps","Saood ash-Shuraym","Murattal"),
 ("Yaser_Salamah_128kbps","Yaser Salamah","Murattal"),
 ("Yasser_Ad-Dussary_128kbps","Yasser Ad-Dussary","Murattal"),
 ("aziz_alili_128kbps","Aziz Alili","Murattal"),
 ("ibrahim_al_dussary_128kbps","Ibrahim Al-Dussary","Murattal"),
]
verified = []
for folder, name, style in cands:
    url = f"https://everyayah.com/data/{folder}/001001.mp3"
    try:
        req = urllib.request.Request(url, method="HEAD")
        with urllib.request.urlopen(req, timeout=15) as r:
            ok = r.status == 200 and (r.headers.get("Content-Type","").startswith("audio") or r.headers.get("Content-Length","0").isdigit())
            size = r.headers.get("Content-Length","?")
            if ok:
                verified.append({"folder":folder,"name":name,"style":style,"urlTemplate":f"https://everyayah.com/data/{folder}/"+"SSSAAA.mp3","verified":True})
                print(f"OK   {folder} ({size} bytes)")
            else:
                print(f"SKIP {folder} status={r.status}")
    except Exception as e:
        print(f"FAIL {folder}: {e}")
with open("/home/z/my-project/scripts/data/reciters.json","w") as f:
    json.dump(verified, f, indent=1)
print(f"verified reciters: {len(verified)}")
EOF

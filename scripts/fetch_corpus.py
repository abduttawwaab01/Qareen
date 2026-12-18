#!/usr/bin/env python3
"""Qareen content pipeline: fetch verified Qur'an text editions from AlQuran.cloud
(Tanzil.net Uthmani Hafs text), build a compact corpus file, and run integrity checks.

The canonical text is NEVER modified — only packaged for seeding.
"""
import json, os, sys, urllib.request

DATA = os.path.join(os.path.dirname(__file__), "data")
os.makedirs(DATA, exist_ok=True)

EDITIONS = {
    "quran-uthmani": "https://api.alquran.cloud/v1/quran/quran-uthmani",
    "en.sahih": "https://api.alquran.cloud/v1/quran/en.sahih",
    "en.transliteration": "https://api.alquran.cloud/v1/quran/en.transliteration",
}

def fetch(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 10000:
        print(f"skip (cached): {dest}")
        return
    print(f"GET {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "QareenContentPipeline/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r, open(dest, "wb") as f:
        f.write(r.read())
    print(f"saved {dest} ({os.path.getsize(dest)} bytes)")

def load(edition):
    with open(os.path.join(DATA, edition + ".json")) as f:
        doc = json.load(f)
    assert doc.get("code") == 200, f"bad response for {edition}"
    return doc["data"]["surahs"]

def main():
    for code, url in EDITIONS.items():
        fetch(url, os.path.join(DATA, code + ".json"))

    uth, sah, trl = load("quran-uthmani"), load("en.sahih"), load("en.transliteration")

    # ---- integrity checks ----
    assert len(uth) == 114, f"expected 114 surahs, got {len(uth)}"
    total = sum(len(s["ayahs"]) for s in uth)
    assert total == 6236, f"expected 6236 ayat, got {total}"
    known_counts = {1: 7, 2: 286, 9: 129, 18: 110, 36: 83, 55: 78, 67: 30, 108: 3, 110: 3, 112: 4, 113: 5, 114: 6}
    for sid, n in known_counts.items():
        got = len(uth[sid - 1]["ayahs"])
        assert got == n, f"surah {sid}: expected {n} ayat, got {got}"
    # ayah numbers sequential per surah
    for s in uth:
        nums = [a["numberInSurah"] for a in s["ayahs"]]
        assert nums == list(range(1, len(nums) + 1)), f"non-sequential ayat in surah {s['number']}"
    # text non-empty everywhere
    for s in uth:
        for a in s["ayahs"]:
            assert a["text"].strip(), f"empty text {s['number']}:{a['numberInSurah']}"
    # spot checks against the authoritative edition (codepoint-exact to avoid
    # normalization ambiguity when this script is edited)
    a255 = uth[1]["ayahs"][254]["text"]
    frag_ilaahu = "\u0625\u0650\u0644\u064e\u0670\u0647\u064e \u0625\u0650\u0644\u0651\u064e\u0627 \u0647\u064f\u0648\u064e"  # ilaaha illaa huwa
    assert frag_ilaahu in a255, "2:255 missing core phrase"
    qul_huwa = "\u0642\u064f\u0644\u0652 \u0647\u064f\u0648\u064e"  # qul huwa
    assert qul_huwa in uth[111]["ayahs"][0]["text"], "112:1 mismatch"  # bismillah is embedded before it in this edition
    bism = "\u0628\u0650\u0633\u0652\u0645\u0650"  # bism
    a11 = uth[0]["ayahs"][0]["text"].lstrip("\ufeff")  # source ships a BOM artifact on 1:1
    assert a11.startswith(bism), "1:1 must be Bismillah"

    # does ayah 1 of ordinary surahs embed Bismillah? (affects reader rendering)
    bismillah_in_first = uth[1]["ayahs"][0]["text"].startswith(bism)

    # ---- compact corpus ----
    surahs, ayahs = [], []
    g = 0
    for i, s in enumerate(uth):
        sid = s["number"]
        surahs.append({
            "id": sid,
            "nameArabic": s["name"],
            "nameEnglish": s["englishName"],
            "nameTranslation": s["englishNameTranslation"],
            "revelationType": s["revelationType"],
            "ayahCount": len(s["ayahs"]),
        })
        for a in s["ayahs"]:
            g += 1
            en = sah[i]["ayahs"][a["numberInSurah"] - 1]["text"]
            tr = trl[i]["ayahs"][a["numberInSurah"] - 1]["text"]
            sajda = a.get("sajda", False)
            # strip only the U+FEFF BOM packaging artifact; canonical text untouched
            txt = a["text"].replace("\ufeff", "")
            ayahs.append({
                "s": sid, "a": a["numberInSurah"], "g": g,
                "t": txt,
                "j": a["juz"], "h": a["hizbQuarter"], "p": a["page"],
                "m": a["manzil"], "sj": (sajda["id"] if isinstance(sajda, dict) else 0),
                "en": en, "tr": tr,
            })
            assert en.strip() and tr.strip()

    corpus = {
        "meta": {
            "source": "AlQuran.cloud API (text: Tanzil.net, Uthmani Hafs script)",
            "editions": {
                "quran-uthmani": "Qur'an (Uthmani script), Tanzil.net via AlQuran.cloud",
                "en.sahih": "Saheeh International translation, via AlQuran.cloud",
                "en.transliteration": "Transliteration, via AlQuran.cloud",
            },
            "bismillahEmbeddedInFirstAyah": bool(bismillah_in_first),
            "ayahsTotal": len(ayahs),
            "generatedAt": __import__("datetime").datetime.utcnow().isoformat() + "Z",
        },
        "surahs": surahs,
        "ayahs": ayahs,
    }
    out = os.path.join(DATA, "corpus.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(corpus, f, ensure_ascii=False)
    print(f"OK: {len(surahs)} surahs, {len(ayahs)} ayat -> {out} ({os.path.getsize(out)} bytes)")
    print("bismillah embedded in first ayah:", bismillah_in_first)

if __name__ == "__main__":
    main()

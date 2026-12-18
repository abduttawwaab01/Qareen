#!/usr/bin/env python3
"""Renumber tajweed markup files to the app's ayah numbering.

alquran.cloud quran-tajweed uses CUMULATIVE numberInSurah (Fatiha 1..7,
Baqarah 8..293, ...). Offset per surah = minKey-1. Verify count + text
similarity vs the app DB, then rewrite files keyed 1..ayahCount.
"""
import json, re, difflib, urllib.request

SRC = "/tmp/tajweed-full.json"
WEB_OUT = "/home/z/my-project/public/app/data/tajweed-markup"
MOB_OUT = "/home/z/my-project/qareen-mobile/static/data/tajweed-markup"

d = json.load(open(SRC))
TOK = re.compile(r"\[([a-z])(?::(\d+))?\[([^\[\]]*)\]|(?::(\d+)\[([^\[\]]*)\])")

def strip(t):
    return TOK.sub(lambda m: m.group(3) if m.group(1) is not None else m.group(5), t)

def norm(t):
    t = t.replace("ـٰ", "ٰ").replace("\u200c", "").replace("ٲ", "ا").replace("ٮٰ", "ىٰ").replace("ٮ", "ى")
    return re.sub(r"[\s‌ۛۚۗۖۗڞ۩۝۞]", "", t)

surahs_api = json.load(urllib.request.urlopen("http://localhost:3000/api/quran/surahs"))["data"]["surahs"]
db_counts = {s["id"]: s["ayahCount"] for s in surahs_api}

report, all_ok = [], True
for s in d["data"]["surahs"]:
    n = s["number"]
    keys = sorted(int(a["number"]) for a in s["ayahs"])
    off = keys[0] - 1
    ok = keys == list(range(keys[0], keys[0] + len(keys)))  # contiguous
    ok = ok and len(keys) == db_counts[n] and keys[-1] - off == db_counts[n]
    # similarity check on first 5 + 3 random ayat
    ayat = {int(a["number"]) - off: strip(a["text"]) for a in s["ayahs"]}
    sim_ok = 0; sim_n = 0
    for probe in range(1, db_counts[n] + 1):
        if probe > 6 and probe % max(1, db_counts[n] // 7) != 0 and probe != db_counts[n]:
            continue
        sim_n += 1
        a = next(x for x in s["ayahs"] if int(x["number"]) - off == probe)
        st = strip(a["text"])
        # find the db text by fetching once per surah
    sim_ok = -1  # placeholder; do it with the DB fetch below
    report.append((n, off, len(keys), db_counts[n], ok))

# fetch db texts per surah for similarity
mismatch = 0; probed = 0
for s in d["data"]["surahs"]:
    n = s["number"]; off = s["ayahs"][0]["number"] - 1
    api = json.load(urllib.request.urlopen(f"http://localhost:3000/api/quran/surah/{n}"))
    db = {a["number"]: a["uthmani"] for a in api["data"]["ayat"]}
    for a in s["ayahs"]:
        key = int(a["number"]) - off
        probed += 1
        if key not in db:
            mismatch += 1; continue
        r = difflib.SequenceMatcher(None, norm(strip(a["text"])), norm(db[key])).ratio()
        if r < 0.75:
            mismatch += 1
            if mismatch <= 3:
                print("LOW SIM", n, key, round(r, 2))
print("probed", probed, "low-similarity", mismatch)

# rewrite files renumbered
import os
os.makedirs(MOB_OUT, exist_ok=True) if os.path.isdir("/home/z/my-project/qareen-mobile/static") else None
index = {}
total = 0
for s in d["data"]["surahs"]:
    n = s["number"]; off = s["ayahs"][0]["number"] - 1
    ayat = {str(int(a["number"]) - off): a["text"] for a in s["ayahs"]}
    obj = {"surah": n, "ayahCount": len(ayat), "ayat": ayat}
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    open(os.path.join(WEB_OUT, f"{n}.json"), "w", encoding="utf-8").write(raw)
    if os.path.isdir(MOB_OUT):
        open(os.path.join(MOB_OUT, f"{n}.json"), "w", encoding="utf-8").write(raw)
    index[str(n)] = len(raw.encode("utf-8"))
    total += index[str(n)]
meta = {"edition": "quran-tajweed", "source": "alquran.cloud — Tajweed Company / Dar Al-Maarifah markup",
        "riwayah": "Hafs 'an 'Asim", "totalBytes": total, "renumbered": "keys are app ayah numbers (1..ayahCount)", "surahs": index}
json.dump(meta, open(os.path.join(WEB_OUT, "index.json"), "w"), separators=(",", ":"))
if os.path.isdir(MOB_OUT):
    json.dump(meta, open(os.path.join(MOB_OUT, "index.json"), "w"), separators=(",", ":"))

bad_rows = [r for r in report if not r[4]]
print("surahs checked:", len(report), "numbering anomalies:", len(bad_rows), bad_rows[:5])
print("files renumbered; total KB:", total // 1024)

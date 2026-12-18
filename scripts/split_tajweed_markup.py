#!/usr/bin/env python3
"""Split alquran.cloud quran-tajweed full JSON into 114 per-surah files.

Output (web):  public/app/data/tajweed-markup/{surah}.json
Output (mob):  qareen-mobile/static/data/tajweed-markup/{surah}.json  (if mobile static dir exists)
Each file: {"surah":N,"ayahCount":X,"ayat":{"<ayahInSurah>":"markup text"}}
Also writes an index.json with byte sizes, and runs a parse sanity check.
"""
import json, os, re, shutil, sys

SRC = "/tmp/tajweed-full.json"
WEB_OUT = "/home/z/my-project/public/app/data/tajweed-markup"
MOB_OUT = "/home/z/my-project/qareen-mobile/static/data/tajweed-markup"

d = json.load(open(SRC))
surahs = d["data"]["surahs"]

os.makedirs(WEB_OUT, exist_ok=True)
if os.path.isdir("/home/z/my-project/qareen-mobile/static"):
    MOB = MOB_OUT
else:
    MOB = None
if MOB:
    os.makedirs(MOB, exist_ok=True)

TOK = re.compile(r"\[([a-z])(?::(\d+))?\[([^\[\]]*)\]|(?::(\d+)\[([^\[\]]*)\])")

def strip_markup(t):
    def repl(m):
        return m.group(3) if m.group(1) is not None else m.group(5)
    return TOK.sub(repl, t)

index = {}
codes_used = {}
total_bytes = 0
for s in surahs:
    n = s["number"]
    ayat = {}
    for a in s["ayahs"]:
        ayat[str(a["number"])] = a["text"]
        for m in TOK.finditer(a["text"]):
            c = m.group(1) or "ham_wasl_bare"
            codes_used[c] = codes_used.get(c, 0) + 1
    obj = {"surah": n, "ayahCount": len(s["ayahs"]), "ayat": ayat}
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    p = os.path.join(WEB_OUT, f"{n}.json")
    open(p, "w", encoding="utf-8").write(raw)
    if MOB:
        open(os.path.join(MOB, f"{n}.json"), "w", encoding="utf-8").write(raw)
    index[str(n)] = len(raw.encode("utf-8"))
    total_bytes += index[str(n)]

json.dump({"edition": "quran-tajweed", "source": "alquran.cloud (Tajweed Company / Dar Al-Maarifah markup)",
           "riwayah": "Hafs 'an 'Asim", "totalBytes": total_bytes, "surahs": index},
          open(os.path.join(WEB_OUT, "index.json"), "w"), separators=(",", ":"))
if MOB:
    json.dump({"edition": "quran-tajweed", "source": "alquran.cloud (Tajweed Company / Dar Al-Maarifah markup)",
               "riwayah": "Hafs 'an 'Asim", "totalBytes": total_bytes, "surahs": index},
              open(os.path.join(MOB, "index.json"), "w"), separators=(",", ":"))

# sanity: parse all ayat, ensure no stray brackets and non-empty
bad = 0
for s in surahs:
    for a in s["ayahs"]:
        t = a["text"]
        if t.count("[") != t.count("]"):
            bad += 1
        stripped = strip_markup(t)
        if "[" in stripped or "]" in stripped or not stripped.strip():
            bad += 1
print("files written:", len(index), "total KB:", total_bytes // 1024, "bad:", bad)
print("codes:", {k: v for k, v in sorted(codes_used.items())})

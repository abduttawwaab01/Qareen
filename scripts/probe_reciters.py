#!/usr/bin/env python3
"""Probe reciter audio URL availability (HEAD/GET) with concurrency.
Usage: probe_reciters.py <mode>   mode: ea | qc | featured | custom
Writes results to marketing/probe-<mode>.json"""
import json, sys, os
from concurrent.futures import ThreadPoolExecutor
import urllib.request, urllib.error

BASE = "/home/z/my-project/qareen-mobile"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) QareenAudioCheck/1.0"}

def head(url, timeout=12):
    req = urllib.request.Request(url, method="HEAD", headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.headers.get("Content-Length"), r.headers.get("Content-Type")
    except urllib.error.HTTPError as e:
        return e.code, None, None
    except Exception as e:
        return 0, str(e)[:60], None

def build_ea():
    doc = json.load(open(f"{BASE}/dist/data/reciters.json"))
    out = []
    for r in doc["everyayah"]:
        url = r["urlTemplate"].replace("SSSAAA", "001001")
        out.append({"id": r["id"], "url": url, "name": r["name"]})
    return out

def build_qc():
    doc = json.load(open(f"{BASE}/dist/data/reciters.json"))
    out = []
    for r in doc["qurancentral"]:
        url = r["urlTemplate"].replace("SSS", "001")
        out.append({"id": r["id"], "url": url, "name": r["name"]})
    for f in doc["featured"]:
        it = f["items"][0]
        out.append({"id": f["id"], "url": it["url"], "name": f["name"] + " [featured]"})
    return out

def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "ea"
    if mode == "ea":
        items = build_ea()
    elif mode == "qc":
        items = build_qc()
    else:
        items = [{"id": p[0], "url": p[1], "name": p[0]} for p in
                 (l.split(" ", 2) for l in open(sys.argv[2]))]
    print(f"probing {len(items)} urls ({mode})...")
    results = []
    def work(it):
        st, cl, ct = head(it["url"])
        return {**it, "status": st, "len": cl, "ctype": ct}
    with ThreadPoolExecutor(max_workers=20) as ex:
        for res in ex.map(work, items):
            results.append(res)
            if res["status"] != 200:
                print("  BAD", res["status"], res["id"], res["url"][:90], res["len"] or "")
    ok = [r for r in results if r["status"] == 200]
    bad = [r for r in results if r["status"] != 200]
    print(f"OK {len(ok)} / BAD {len(bad)}")
    os.makedirs("/home/z/my-project/qareen-mobile/marketing", exist_ok=True)
    json.dump(results, open(f"/home/z/my-project/qareen-mobile/marketing/probe-{mode}.json", "w"), indent=1)
    json.dump([r["id"] for r in bad], open(f"/home/z/my-project/qareen-mobile/marketing/probe-{mode}-bad.json", "w"), indent=1)

if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Verify reciter URLs from reciters.json actually resolve (HTTP HEAD/GET with Range)."""
import json, urllib.request, ssl, sys, concurrent.futures

ctx = ssl.create_default_context()

def check(url):
    try:
        req = urllib.request.Request(url, method='GET')
        req.add_header('Range', 'bytes=0-1023')
        req.add_header('User-Agent', 'Mozilla/5.0 (X11; Linux x86_64) QareenCheck/1.0')
        with urllib.request.urlopen(req, timeout=15, context=ctx) as r:
            code = r.getcode()
            ct = r.headers.get('Content-Type', '')
            cl = r.headers.get('Content-Range', '')
            ok = code in (200, 206)
            return (ok, code, ct, cl)
    except urllib.error.HTTPError as e:
        return (False, e.code, '', '')
    except Exception as e:
        return (False, str(e)[:60], '', '')

def main():
    d = json.load(open('/home/z/my-project/qareen-mobile/dist/data/reciters.json'))
    out = []
    # test everyayah reciters: surah 1 ayah 1 and surah 114 ayah 6
    for r in d['everyayah']:
        tpl = r['urlTemplate']
        u1 = tpl.replace('SSSAAA', '001001')
        u2 = tpl.replace('SSSAAA', '114006')
        ok1, c1, ct1, _ = check(u1)
        ok2, c2, _, _ = check(u2)
        status = 'OK' if (ok1 and ok2) else ('PARTIAL' if ok1 or ok2 else 'FAIL')
        out.append(f"EA\t{status}\t{c1}/{c2}\t{r['id']}\t{r['name']}")
    # test qurancentral: sample every reciter with surah 1
    for r in d['qurancentral']:
        u = r['urlTemplate'].replace('SSS', '001')
        ok1, c1, ct1, _ = check(u)
        status = 'OK' if ok1 else 'FAIL'
        out.append(f"QC\t{status}\t{c1}\t{r['id']}\t{r['name']}")
    # featured
    for f in d.get('featured', []):
        it = f['items'][0] if f['items'] else None
        if it:
            ok1, c1, ct1, _ = check(it['url'])
            out.append(f"FT\t{'OK' if ok1 else 'FAIL'}\t{c1}\t{f['id']}\t{f['name']}")
    open('/home/z/my-project/scripts/reciter_check.txt', 'w').write('\n'.join(out))
    fails = [l for l in out if 'FAIL' in l]
    part = [l for l in out if 'PARTIAL' in l]
    print(f"total={len(out)} ok={len(out)-len(fails)-len(part)} fails={len(fails)} partial={len(part)}")

main()

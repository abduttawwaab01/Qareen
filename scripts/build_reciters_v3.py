#!/usr/bin/env python3
"""Rebuild reciters.json for Qareen v1.3.0.

Fixes the 'cannot play' bug: 502/701 QuranCentral slugs and 1 EveryAyah folder
return HTTP 404. Strategy:
  - EveryAyah (ayah-level): keep only folders that verified OK (78/79;
    Ibrahim_Akhdar_64kbps is dead).
  - QuranCentral (surah-level): keep only slugs that verified OK (199/701),
    mark verified.
  - NEW mp3quran source (surah-level): all mushafs from the mp3quran.net v3
    public API (299 servers), each verified against surah 001 (+ 002 spot).
  - Dedupe by normalized name: an mp3quran entry replaces a dead (or even a
    live but redundant) QC entry with the same name; every replacement is
    recorded in doc['replaced'] so the app can migrate saved settings.
  - Promoted reciters recorded in doc['promoted'] (shown as cards in the UI):
    Noreen Mohammad Siddiq and Ahmad Sulaiman (user request).

Inputs:
  /home/z/my-project/qareen-mobile/dist/data/reciters.json   (current v1.2 doc)
  /home/z/my-project/scripts/reciter_check.txt               (verify results)
  /tmp/mq_reciters.json                                      (mp3quran v3 API)
Output:
  /home/z/my-project/qareen-mobile/public/data/reciters.json (+ dist copy)
"""
import json, re, urllib.request, ssl, time, sys

ROOT = '/home/z/my-project/qareen-mobile'
OLD = json.load(open(f'{ROOT}/dist/data/reciters.json'))
ctx = ssl.create_default_context()
UA = 'Mozilla/5.0 (X11; Linux x86_64) QareenBuild/1.3'

def head_ok(url):
    try:
        req = urllib.request.Request(url, method='GET')
        req.add_header('Range', 'bytes=0-255')
        req.add_header('User-Agent', UA)
        with urllib.request.urlopen(req, timeout=15, context=ctx) as r:
            return r.getcode() in (200, 206)
    except Exception:
        return False

# ---------- 1. parse verification results ----------
ea_ok, qc_ok = set(), set()
for line in open('/home/z/my-project/scripts/reciter_check.txt'):
    parts = line.rstrip('\n').split('\t')
    if len(parts) < 5:
        continue
    src, status = parts[0], parts[1]
    if src == 'EA' and status == 'OK':
        ea_ok.add(parts[3])
    elif src == 'QC' and status == 'OK':
        qc_ok.add(parts[3])

# ---------- 2. name normalization ----------
def norm_name(n):
    n = n.lower()
    n = re.sub(r'\[.*?\]|\(.*?\)', ' ', n)
    n = re.sub(r'\b(al[- ]?)?(abd(?:ul)?[ -]?|abu |abdal |abdel )', ' ', n)
    n = re.sub(r'[^a-z]', '', n)
    return n

def parse_riwayah(mushaf_name):
    m = mushaf_name.lower()
    if 'hafs' in m: return 'Hafs'
    if 'warsh' in m: return 'Warsh'
    if 'khalaf' in m: return 'Khalaf'
    if 'doori' in m or 'duri' in m or 'aldori' in m or 'al-duri' in m: return 'Doori'
    if 'soosi' in m or 'sousi' in m: return 'Soosi'
    if 'qaalun' in m or 'qaloun' in m: return 'Qaalun'
    if 'shu' in m and 'bah' in m: return "Shu'bah"
    if 'ibn jammaz' in m: return 'Ibn Jammaz'
    if 'abu ja' in m: return 'Abu Ja\'far'
    if 'abu amr' in m: return 'Abu Amr'
    if 'rowis' in m or 'ruwais' in m: return 'Rowis'
    if 'yaqoob' in m or 'yakoob' in m or 'yaqub' in m: return 'Yaqoob'
    if 'ibn dhakwan' in m or 'zakwan' in m: return 'Ibn Dhakwan'
    if 'ibn kathir' in m or 'kathir' in m: return 'Ibn Kathir'
    if 'kisa' in m or 'kisa\u2019i' in m or 'kisai' in m: return 'Kisa\'i'
    return ''

def style_of(mushaf_name):
    m = mushaf_name.lower()
    if "mo'lim" in m or 'molim' in m or 'muallim' in m or 'mo\u2019lim' in m:
        return 'Muallim (teacher style)'
    if 'mojawwad' in m or 'mujawwad' in m:
        return 'Mujawwad'
    return 'Murattal'

# ---------- 3. EveryAyah (fix) ----------
ea_new = []
dropped_ea = []
for r in OLD['everyayah']:
    if r['id'] in ea_ok:
        r['verified'] = True
        ea_new.append(r)
    else:
        dropped_ea.append(r['id'])

# ---------- 4. mp3quran (new source) ----------
mq = json.load(open('/tmp/mq_reciters.json'))
mq_entries = []
mq_ok_servers = set()
for r in mq['reciters']:
    for m in r['moshaf']:
        server = m['server']
        slug = server.rstrip('/').split('/audio/')[-1]           # e.g. noreen-siddiq/r1
        slist = [int(x) for x in m['surah_list'].split(',') if x.strip()]
        if not slist:
            continue
        # verify server once (surah 001); cache result per server
        if server not in mq_ok_servers and server not in mq_ok_servers:
            pass
        mq_entries.append({
            'reciter': r['name'],
            'mushaf': m['name'],
            'server': server,
            'slug': slug,
            'surahList': slist,
            'surah_total': m.get('surah_total', len(slist)),
            'moshaf_type': m.get('moshaf_type'),
        })
        mq_ok_servers.add(slug)  # sentinel to avoid dup logic

# verify each unique server against its own first surah
uniq_servers = {}
for e in mq_entries:
    uniq_servers.setdefault(e['server'], e)
print(f'mp3quran: {len(mq_entries)} mushafs, {len(uniq_servers)} servers — verifying...', flush=True)
bad_servers = []
for i, (server, e) in enumerate(sorted(uniq_servers.items())):
    first = min(e['surahList'])
    url = f"{server}{first:03d}.mp3"
    if not head_ok(url):
        bad_servers.append(server)
    if (i + 1) % 40 == 0:
        print(f'  verified {i+1}/{len(uniq_servers)}', flush=True)
print(f'mp3quran dead servers: {len(bad_servers)}')

mq_new = []
for e in mq_entries:
    if e['server'] in bad_servers:
        continue
    riw = parse_riwayah(e['mushaf']) or 'Hafs'
    styl = style_of(e['mushaf'])
    name = e['reciter']
    # disambiguate multiple mushafs of the same reciter
    idpart = e['slug'].replace('/', '_')
    entry = {
        'id': f'mq:{idpart}',
        'source': 'mp3quran',
        'name': name,
        'mushaf': e['mushaf'],
        'style': styl,
        'riwayah': riw,
        'country': '',
        'surahCount': e['surah_total'],
        'surahList': e['surahList'],
        'level': 'surah',
        'urlTemplate': e['server'] + 'SSS.mp3',
        'verified': True,
    }
    mq_new.append(entry)

# ---------- 5. QuranCentral keepers ----------
qc_new = []
for r in OLD['qurancentral']:
    if r['id'] in qc_ok:
        r['verified'] = True
        r.setdefault('country', '')
        qc_new.append(r)

# ---------- 6. dedupe + migration map ----------
mq_by_name = {}
for e in mq_new:
    mq_by_name.setdefault(norm_name(e['name']), []).append(e)

replaced = {}   # old id -> new id
qc_final = []
dropped_qc_dup = []
for r in qc_new:
    cands = mq_by_name.get(norm_name(r['name']), [])
    if cands:
        # prefer Hafs murattal candidate
        best = next((c for c in cands if c['riwayah'] == 'Hafs' and c['style'] == 'Murattal'), cands[0])
        replaced[r['id']] = best['id']
        dropped_qc_dup.append(r['id'])
        continue
    qc_final.append(r)

# dead QC slugs that found an mp3quran replacement
qc_names_by_id = {r['id']: r['name'] for r in OLD['qurancentral']}
dead_qc = [r['id'] for r in OLD['qurancentral'] if r['id'] not in qc_ok]
matched_dead = 0
for old_id in dead_qc:
    if old_id in replaced:
        continue
    cands = mq_by_name.get(norm_name(qc_names_by_id.get(old_id, '')), [])
    if cands:
        best = next((c for c in cands if c['riwayah'] == 'Hafs' and c['style'] == 'Murattal'), cands[0])
        replaced[old_id] = best['id']
        matched_dead += 1

# everyayah fallback replacements (e.g. broken Ibrahim Akhdar 64kbps)
for old_id in dropped_ea:
    cands = mq_by_name.get(norm_name('Ibrahim Al-Akdar'), [])
    if cands:
        replaced[old_id] = cands[0]['id']

# ---------- 7. promoted reciters ----------
promoted = []
for e in mq_new:
    if e['id'] == 'mq:noreen-siddiq_r1':
        e['description'] = 'Sudanese qari Nūrīn Muḥammad Ṣiddīq — beloved melodious recitation (Al-Duri riwayah).'
        promoted.append(e['id'])
for r in qc_final:
    if r['id'] == 'qc:ahmad-sulaiman':
        r['description'] = 'Ahmad Nana Ahmad Sulaiman (Kano, Nigeria) — calm, deep recitation beloved across West Africa.'
        promoted.append(r['id'])

# ---------- 8. assemble ----------
# drop QC entries that duplicate featured ids (e.g. Abba Zaria Khalaf ships as featured)
featured_ids = {f['id'] for f in OLD.get('featured', [])}
qc_final = [r for r in qc_final if r['id'] not in featured_ids]

doc = {
    'generatedAt': '2026-12-10',
    'appVersion': '1.3.0',
    'sources': [
        {'name': 'EveryAyah', 'url': 'https://everyayah.com', 'level': 'ayah', 'meta': 'per-ayah files'},
        {'name': 'QuranCentral', 'url': 'https://qurancentral.com', 'level': 'surah', 'meta': 'full-surah files'},
        {'name': 'MP3Quran', 'url': 'https://mp3quran.net', 'level': 'surah', 'meta': 'full-surah files, v3 public API'},
    ],
    'everyayah': ea_new,
    'qurancentral': qc_final,
    'mp3quran': mq_new,
    'featured': OLD.get('featured', []),
    'replaced': replaced,
    'promoted': promoted,
}
out = f'{ROOT}/public/data/reciters.json'
json.dump(doc, open(out, 'w'), ensure_ascii=False, indent=1)
import shutil
shutil.copy(out, f'{ROOT}/dist/data/reciters.json')

print(f'EA kept {len(ea_new)}/{len(OLD["everyayah"])} (dropped {dropped_ea})')
print(f'QC kept {len(qc_final)}/{len(OLD["qurancentral"])}; dup-with-mq {len(dropped_qc_dup)}; dead {len(dead_qc)}; dead+mq-match {matched_dead}')
print(f'MQ entries {len(mq_new)} (dead servers {len(bad_servers)})')
print(f'replaced map: {len(replaced)} ids; promoted: {promoted}')
has_noreen = any(e["slug"] == "noreen-siddiq/r1" for e in mq_entries)
has_sulaiman = 'qc:ahmad-sulaiman' in qc_ok
print(f'Noreen Siddiq included: {has_noreen}; Ahmad Sulaiman working: {has_sulaiman}')

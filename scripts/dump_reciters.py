import json
d = json.load(open('/home/z/my-project/qareen-mobile/dist/data/reciters.json'))
lines = []
lines.append('generatedAt: %s' % d.get('generatedAt'))
lines.append('=== EVERYAYAH (%d) ===' % len(d['everyayah']))
for r in d['everyayah']:
    lines.append('EA|%s|%s|%s|%s' % (r['id'], r['name'], r.get('urlTemplate'), r.get('verified')))
lines.append('=== QURANCENTRAL (%d) ===' % len(d['qurancentral']))
for r in d['qurancentral']:
    lines.append('QC|%s|%s|%s|%s|%s' % (r['id'], r['name'], r.get('slug'), r.get('urlTemplate'), r.get('surahCount')))
lines.append('=== FEATURED ===')
for f in d.get('featured', []):
    lines.append('F|%s|%s|%d|%s' % (f['id'], f['name'], len(f.get('items', [])), f.get('riwayah')))
open('/home/z/my-project/scripts/reciters_report.txt', 'w').write('\n'.join(lines))
print('written', len(lines), 'lines')

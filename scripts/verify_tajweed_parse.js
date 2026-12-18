// Parser verification over all 6,236 ayat.
// Build first:  npx tsc --outDir /tmp/tjtest --module commonjs --target es2020 --skipLibCheck src/lib/tajweed-markup.ts
// Run:          node scripts/verify_tajweed_parse.js
const { parseTajweedMarkup, segmentsToText, rulesInSegments, stripLeadingBismillah } = require('/tmp/tjtest/tajweed-markup.js')
let bad = 0, checked = 0, ruleCounts = {}, totalSegs = 0
for (let n = 1; n <= 114; n++) {
  const f = require('/home/z/my-project/public/app/data/tajweed-markup/' + n + '.json')
  for (const k of Object.keys(f.ayat)) {
    const raw = f.ayat[k]
    checked++
    const segs = parseTajweedMarkup(raw)
    totalSegs += segs.length
    const txt = segmentsToText(segs)
    if (txt.includes('[') || txt.includes(']') || !txt.trim()) { bad++; if (bad <= 3) console.log('BAD', n, k, JSON.stringify(raw.slice(0, 100))) }
    for (const r of rulesInSegments(segs)) ruleCounts[r.rule] = (ruleCounts[r.rule] || 0) + r.count
    if (n === 2 && k === '1') console.log('2:1 segs:', JSON.stringify(segs.map(s => ({ t: s.text.slice(0, 12), r: s.rule }))))
    if (n === 2 && k === '255') console.log('2:255 first 7 segs:', JSON.stringify(segs.slice(0, 7).map(s => ({ t: s.text.slice(0, 10), r: s.rule }))))
    if (n === 1 && k === '1') console.log('1:1 segs:', JSON.stringify(segs.map(s => ({ t: s.text.slice(0, 12), r: s.rule }))))
  }
}
console.log('checked', checked, 'bad', bad, 'segments', totalSegs)
console.log('rule totals', JSON.stringify(ruleCounts))

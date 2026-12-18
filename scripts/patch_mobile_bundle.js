#!/usr/bin/env node
/* Qareen mobile v1.6.2 — patch the shipped bundle (dist + android assets).
 * The src tree is partial in this repo; the built bundle IS the app. Safe,
 * string-level patches only:
 *   1. Donation first-nudge delay: 20 min → 10 min (user request).
 *   2. Version bump 1.6.1 → 1.6.2.
 *   3. Discoverability labels for the recite/record options in the Check step.
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..', 'qareen-mobile')

const BUNDLES = [
  'dist/assets/index-DZI50p34.js',
  'android/app/src/main/assets/public/assets/index-DZI50p34.js',
]

const REPLACEMENTS = [
  // 1. donation nudge: first message 20 min → 10 min after open (4h cooldown unchanged)
  ['20*6e4', '10*6e4'],
  // 2. version
  ['1.6.1', '1.6.2'],
  // 3. check-step labels — string content only, structure untouched
  ['Option D — verify my recitation', '🎙️ Option D — verify my recitation (live check)'],
  ['Option D — recite & self-verify', '🫥 Option D — recite & self-verify'],
  ['Option C — record & compare', '🎙️ Option C — record & compare with the qari'],
  ['Option B — recite & self-check', '🗣️ Option B — recite & self-check'],
  ['Option A — type it from memory', '✍️ Option A — type it from memory'],
]

let changed = 0
for (const rel of BUNDLES) {
  const f = path.join(ROOT, rel)
  if (!fs.existsSync(f)) {
    console.error('missing:', rel)
    process.exit(1)
  }
  let s = fs.readFileSync(f, 'utf8')
  for (const [from, to] of REPLACEMENTS) {
    const n = s.split(from).length - 1
    if (n === 0) {
      console.error(`  ! "${from}" not found in ${rel}`)
      process.exit(1)
    }
    s = s.split(from).join(to)
    changed += n
    console.log(`  ${rel}: "${from}" ×${n} → "${to}"`)
  }
  fs.writeFileSync(f, s)
}
console.log(`bundle patch complete — ${changed} replacements`)

// sync the whole dist folder to the android web assets
const src = path.join(ROOT, 'dist')
const dst = path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'public')
let files = 0
function cp(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const s = path.join(dir, e.name)
    const d = path.join(dst, path.relative(src, s))
    if (e.isDirectory()) {
      fs.mkdirSync(d, { recursive: true })
      cp(s)
    } else {
      fs.copyFileSync(s, d)
      files++
    }
  }
}
fs.mkdirSync(dst, { recursive: true })
cp(src)
console.log(`android assets synced — ${files} files`)

// Visual + responsiveness test for the new v1.7.0 features.
// Run: node scripts/e2e_v170.mjs
import { chromium } from 'playwright'
import fs from 'fs'

const BASE = 'http://localhost:3000'
const SHOTS = '/tmp/shots'
fs.mkdirSync(SHOTS, { recursive: true })

const results = []
const log = (name, ok, extra = '') => { results.push({ name, ok, extra }); console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' · ' + extra : ''}`) }

async function overflowCheck(page, label) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  log(`no horizontal overflow: ${label}`, o <= 1, `delta=${o}px @${page.viewportSize()?.width}w`)
}

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } })
const page = await ctx.newPage()

async function gotoClean(path, wait = 2000) {
  await page.goto(`${BASE}/#${path}`)
  await page.waitForTimeout(wait)
  // dismiss the admin announcement overlay if present (click backdrop corner, outside the card)
  for (let i = 0; i < 3; i++) {
    const close = page.locator('button[aria-label="Close announcement"]')
    if (!(await close.count())) break
    await close.first().click({ force: true, position: { x: 5, y: 5 } }).catch(() => {})
    await page.waitForTimeout(400)
  }
}

// login as learner via API (sets cookie in the browser context)
const loginRes = await page.request.post(`${BASE}/api/auth/login`, { data: { email: 'guide-student@test.dev', password: 'TestPass!2026' } })
log('learner login', loginRes.ok())
// reset the global tajweed pref so the per-verse flow is exercised deterministically
const prefRes = await page.request.post(`${BASE}/api/prefs`, { data: { tajweed: false } })
log('tajweed pref reset', prefRes.ok())

// ── 1. Reader: per-verse tajweed toggle + colored words + chips + word sheet ──
await gotoClean('/quran/1', 2500)
await page.screenshot({ path: `${SHOTS}/01-reader-plain.png` })

// tap the per-verse tajweed dot on ayah 1
const dotBtn = page.locator('button[aria-label="Tajweed colouring for ayah 1"]')
const dotCount = await dotBtn.count()
log('per-verse tajweed button present', dotCount > 0, `count=${dotCount}`)
if (dotCount) {
  await dotBtn.first().click()
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${SHOTS}/02-reader-tajweed-ayah1.png` })
  const colored = await page.locator('.taj-word span[style*="--tj-"]').count()
  log('tajweed colored segments render', colored > 0, `segments=${colored}`)
  const chips = await page.locator('button[aria-label*="occurrence"]').count()
  log('rules chips row renders', chips > 0, `chips=${chips}`)
  // tap a word to open the word sheet
  const word = page.locator('.taj-word').first()
  if (await word.count()) {
    await word.click()
    await page.waitForTimeout(800)
    await page.screenshot({ path: `${SHOTS}/03-word-sheet.png` })
    const sheetVisible = await page.locator('text=Tajweed in this word').count()
    log('word rule sheet opens', sheetVisible > 0)
    // drill into a rule
    const ruleBtn = page.locator('div.space-y-1\\.5 button').first()
    if (await ruleBtn.count()) {
      await ruleBtn.click()
      await page.waitForTimeout(800)
      await page.screenshot({ path: `${SHOTS}/04-rule-detail.png` })
      log('rule detail sheet opens', (await page.locator('text=Example').count()) > 0)
    }
  }
}

// ── 2. Global tajweed toggle in header ──
await page.keyboard.press('Escape')
await gotoClean('/quran/36', 2200)
const tajChip = page.locator('button[aria-label="Toggle tajweed colouring for the whole surah"]')
log('header tajweed chip present', (await tajChip.count()) > 0)
if (await tajChip.count()) {
  await tajChip.first().click()
  await page.waitForTimeout(1800)
  await page.screenshot({ path: `${SHOTS}/05-yasin-global-tajweed.png` })
  const colored = await page.locator('.taj-word span[style*="--tj-"]').count()
  log('global tajweed colors whole surah', colored > 10, `segments=${colored}`)
}

// ── 3. Share verse → community (in-SPA bridge) ──
await page.keyboard.press('Escape')
await gotoClean('/quran/94?ayah=5', 2000)
const shareBtn = page.locator('button[aria-label^="Share ayah"]').first()
if (await shareBtn.count()) {
  await shareBtn.click()
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${SHOTS}/06-share-dialog.png` })
  const commBtn = page.locator('button:has-text("Share to the community")')
  log('share dialog with community option', (await commBtn.count()) > 0)
  if (await commBtn.count()) {
    await commBtn.first().click()
    await page.waitForTimeout(1800)
    await page.screenshot({ path: `${SHOTS}/07-composer-verse-chip.png` })
    const chip = await page.locator('text=attached — add your reflection').count() + await page.locator('text=open in reader').count()
    log('verse chip prefilled in composer', chip > 0)
    await overflowCheck(page, 'community composer (verse attached)')
  }
}

// ── 4. Feedback page ──
await gotoClean('/feedback', 1500)
await page.screenshot({ path: `${SHOTS}/08-feedback-form.png` })
log('feedback form renders', (await page.locator('h1:has-text("Feedback")').count()) > 0)
const mySubs = await page.locator('text=My submissions').count()
log('my submissions list renders', mySubs > 0)
await overflowCheck(page, 'feedback page')

// ── 5. Admin feedback inbox ──
// login can hit the 1-minute rate limit when the suite runs right after curl tests — retry
let adminLogin = await page.request.post(`${BASE}/api/auth/login`, { data: { email: 'admin@qareen.app', password: 'QareenAdmin!2026' } })
for (let i = 0; i < 3 && !adminLogin.ok(); i++) {
  await page.waitForTimeout(20000)
  adminLogin = await page.request.post(`${BASE}/api/auth/login`, { data: { email: 'admin@qareen.app', password: 'QareenAdmin!2026' } })
}
log('admin login', adminLogin.ok())
// hash-only navigation would NOT reload the document (session store stays learner) — force one
await page.goto('about:blank')
await gotoClean('/admin', 2500)
await page.screenshot({ path: `${SHOTS}/09-admin-feedback.png`, fullPage: false })
const inbox = await page.locator('text=Feedback inbox').count()
log('admin feedback inbox renders', inbox > 0)
await overflowCheck(page, 'admin panel')

// ── 6. Mobile viewport pass ──
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const mp = await mob.newPage()
await mp.request.post(`${BASE}/api/auth/login`, { data: { email: 'guide-student@test.dev', password: 'TestPass!2026' } })

const mobilePages = [
  ['/', 'home-landing'],
  ['/dashboard', 'dashboard'],
  ['/quran', 'quran-index'],
  ['/quran/1', 'reader'],
  ['/community', 'community'],
  ['/feedback', 'feedback'],
  ['/tajweed', 'tajweed-academy'],
  ['/settings', 'settings'],
]
for (const [path, name] of mobilePages) {
  await mp.goto(`${BASE}/#${path}`)
  await mp.waitForTimeout(1800)
  const mclose = mp.locator('button[aria-label="Close announcement"]')
  while (await mclose.count()) { await mclose.first().click({ force: true, position: { x: 5, y: 5 } }).catch(() => {}); await mp.waitForTimeout(400) }
  await mp.screenshot({ path: `${SHOTS}/m-${name}.png` })
  const o = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  log(`mobile no overflow: ${name}`, o <= 1, `delta=${o}px`)
}

// mobile reader with tajweed on
await mp.goto(`${BASE}/#/quran/1`)
await mp.waitForTimeout(1800)
const mdot = mp.locator('button[aria-label="Tajweed colouring for ayah 1"]')
if (await mdot.count()) {
  await mdot.first().click()
  await mp.waitForTimeout(1200)
  await mp.screenshot({ path: `${SHOTS}/m-reader-tajweed.png` })
}
const settings = mp.locator('button[aria-label="Reader settings"]')
if (await settings.count()) {
  await settings.first().click()
  await mp.waitForTimeout(900)
  await mp.screenshot({ path: `${SHOTS}/m-reader-settings.png` })
}

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n== ${results.length - failed.length}/${results.length} checks passed ==`)
if (failed.length) { console.log('FAILED:'); failed.forEach((f) => console.log(' -', f.name, f.extra)) }

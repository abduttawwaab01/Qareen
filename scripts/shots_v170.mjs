// Fresh doc screenshots for the v1.7.0 guide chapters.
import { chromium } from 'playwright'
import fs from 'fs'
const BASE = 'http://localhost:3000'
const OUT = '/home/z/my-project/download/guide-images'
fs.mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } })
const page = await ctx.newPage()

async function clean(path, wait = 2200) {
  await page.goto(`${BASE}/#${path}`)
  await page.waitForTimeout(wait)
  for (let i = 0; i < 3; i++) {
    const close = page.locator('button[aria-label="Close announcement"]')
    if (!(await close.count())) break
    await close.first().click({ force: true, position: { x: 5, y: 5 } }).catch(() => {})
    await page.waitForTimeout(400)
  }
}

// learner flow — tajweed global on Yasin
await page.request.post(`${BASE}/api/auth/login`, { data: { email: 'guide-student@test.dev', password: 'TestPass!2026' } })
await page.request.post(`${BASE}/api/prefs`, { data: { tajweed: true } })
await clean('/quran/36', 2600)
await page.screenshot({ path: `${OUT}/web-14-reader-tajweed.png` })

// word sheet: tap the first coloured word of ayah 2
await page.locator('.taj-word').nth(1).click().catch(() => {})
await page.waitForTimeout(900)
await page.screenshot({ path: `${OUT}/web-15-tajweed-word-sheet.png` })
await page.keyboard.press('Escape')

// rule detail via legend chip in banner
const legendBtn = page.locator('button:has-text("All rules & colours")').first()
if (await legendBtn.count()) {
  await legendBtn.click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${OUT}/web-16-tajweed-legend.png` })
  // open one rule detail
  const ruleBtn = page.locator('button:has-text("Madd Lāzim")').first()
  if (await ruleBtn.count()) { await ruleBtn.click(); await page.waitForTimeout(800) }
  await page.screenshot({ path: `${OUT}/web-17-tajweed-rule-detail.png` })
  await page.keyboard.press('Escape')
}

// share dialog
await clean('/quran/94?ayah=5', 2000)
await page.request.post(`${BASE}/api/prefs`, { data: { tajweed: false } })
await page.locator('button[aria-label^="Share ayah"]').first().click()
await page.waitForTimeout(800)
await page.screenshot({ path: `${OUT}/web-18-share-dialog.png` })
await page.locator('button:has-text("Share to the community")').first().click()
await page.waitForTimeout(1600)
await page.screenshot({ path: `${OUT}/web-19-composer-verse.png` })

// feedback page with an existing submission
await clean('/feedback', 1600)
await page.screenshot({ path: `${OUT}/web-20-feedback.png` })

// admin inbox
await page.goto('about:blank')
await page.request.post(`${BASE}/api/auth/login`, { data: { email: 'admin@qareen.app', password: 'QareenAdmin!2026' } })
await page.goto(`${BASE}/#/admin`)
await page.waitForTimeout(2600)
for (let i = 0; i < 3; i++) {
  const close = page.locator('button[aria-label="Close announcement"]')
  if (!(await close.count())) break
  await close.first().click({ force: true, position: { x: 5, y: 5 } }).catch(() => {})
  await page.waitForTimeout(400)
}
const inbox = page.locator('text=Feedback inbox').first()
if (await inbox.count()) await inbox.scrollIntoViewIfNeeded().catch(() => {})
await page.waitForTimeout(500)
await page.screenshot({ path: `${OUT}/web-21-admin-feedback.png` })

// mobile reader with tajweed
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const mp = await mob.newPage()
await mp.request.post(`${BASE}/api/auth/login`, { data: { email: 'guide-student@test.dev', password: 'TestPass!2026' } })
await mp.request.post(`${BASE}/api/prefs`, { data: { tajweed: true } })
await mp.goto(`${BASE}/#/quran/1`)
await mp.waitForTimeout(2200)
const mc = mp.locator('button[aria-label="Close announcement"]')
while (await mc.count()) { await mc.first().click({ force: true, position: { x: 5, y: 5 } }).catch(() => {}); await mp.waitForTimeout(400) }
await mp.screenshot({ path: `${OUT}/mob-08-reader-tajweed.png` })

await browser.close()
console.log('doc screenshots done')

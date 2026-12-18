#!/usr/bin/env node
/* Qareen screenshots for the user guide PDF.
 * Seeds a small demo dataset via the API, then captures web + mobile shots
 * with Playwright into download/guide-images/.
 */
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const WEB = 'http://localhost:3000'
const MOBILE = 'http://localhost:8080'
const OUT = path.join(__dirname, '..', 'download', 'guide-images')
fs.mkdirSync(OUT, { recursive: true })

// ── tiny wav take ──
const sr = 8000, n = sr
const b = Buffer.alloc(44 + n * 2)
b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12)
b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24)
b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36)
b.writeUInt32LE(n * 2, 40)
for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(2600 * Math.sin(i / 18)), 44 + i * 2)
const TAKE = '/tmp/shots-take.wav'
fs.writeFileSync(TAKE, b)

const ICON = path.join(__dirname, '..', 'qareen-mobile', 'dist', 'icon-512.png')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function login(context, email, password) {
  const res = await context.request.post(WEB + '/api/auth/login', {
    data: { email, password },
  })
  if (!res.ok()) throw new Error(`login ${email}: ${res.status()} ${await res.text()}`)
  return res.json()
}

/** Pre-dismiss all current announcements on this device so shots show the UI, not the overlay. */
async function suppressOverlay(context) {
  const ann = await (await context.request.get(WEB + '/api/community/posts?announcementsOnly=1')).json()
  const ids = (ann.data?.posts ?? []).map((p) => p.id)
  await context.addInitScript((ids) => {
    try { localStorage.setItem('qareen-dismissed-announcements', JSON.stringify(ids)) } catch {}
  }, ids)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const stamp = Date.now()
  const TEACH = `guide-teacher@test.dev`
  const STUD = `guide-student@test.dev`
  const PW = 'GuidePass!9'

  // ───────── seed ─────────
  const ctxAdmin = await browser.newContext()
  await login(ctxAdmin, 'admin@qareen.app', 'QareenAdmin!2026')
  const ctxT = await browser.newContext()
  const regT = await ctxT.request.post(WEB + '/api/auth/register', { data: { email: TEACH, password: PW, name: 'Ustadh Musa', role: 'TEACHER' } })
  await login(ctxT, TEACH, PW)
  const ctxS = await browser.newContext()
  const regS = await ctxS.request.post(WEB + '/api/auth/register', { data: { email: STUD, password: PW, name: 'Yusuf Idris' } })
  await login(ctxS, STUD, PW)

  const existing = (regT.ok() && regS.ok()) ? null : (await (await ctxT.request.get(WEB + '/api/teacher/classes')).json()).data.classes[0]

  // class + assignment (reuse from a previous run when the accounts already exist)
  let classId, code, asmId
  if (existing) {
    classId = existing.id; code = existing.inviteCode
    const subs = await (await ctxS.request.get(WEB + '/api/teacher/submissions')).json()
    console.log('reusing seeded class', classId, '— submissions:', subs.data.submissions.length)
  } else {
    const cls = await (await ctxT.request.post(WEB + '/api/teacher/classes', { data: { name: 'Tajweed Circle — Al-Mulk', description: 'Evening circle after Maghrib' } })).json()
    classId = cls.data.class.id; code = cls.data.class.inviteCode
    await ctxS.request.post(WEB + '/api/teacher/join', { data: { code } })
    const asm = await (await ctxT.request.post(WEB + '/api/teacher/assignments', { data: { classId, title: 'Memorize Al-Mulk 1–10', kind: 'MEMORIZE', surahId: 67, fromAyah: 1, toAyah: 10 } })).json()
    asmId = asm.data.assignment.id

    // student submits a recitation take; teacher approves with feedback
    const sub = await ctxS.request.post(WEB + '/api/teacher/submissions', {
      multipart: { classId, assignmentId: asmId, note: 'My second try — is the madd long enough now?', media: { name: 'take.wav', mimeType: 'audio/wav', buffer: fs.readFileSync(TAKE) } },
    })
    const subId = (await sub.json()).data.id
    await ctxT.request.patch(WEB + `/api/teacher/submissions/${subId}`, { data: { verdict: 'APPROVED', feedback: 'Masha Allah, Yusuf — smooth and confident. Keep this passage in your morning revision.' } })

    // class messages
    await ctxT.request.post(WEB + `/api/teacher/classes/${classId}/messages`, { data: { body: 'Circle meets after Maghrib today — bring your mushaf and your questions.' } })
    await ctxS.request.post(WEB + `/api/teacher/classes/${classId}/messages`, { data: { kind: 'question', body: 'Can we revise Surah Al-Mulk together before the test?' } })
    await ctxT.request.post(WEB + `/api/teacher/classes/${classId}/messages`, { data: { studentId: (await (await ctxS.request.get(WEB + '/api/auth/me')).json()).data.user.id, body: 'Yes — after the circle. Your Al-Fatiha take was lovely.' } })

    // community recitation post with audio + teacher correction
    const post = await ctxS.request.post(WEB + '/api/community/posts', {
      multipart: { body: 'Al-Fatiha from tonight\'s revision — gentle corrections welcome, in sha Allah.', kind: 'recitation', allowFeedback: 'members', hours: '24', media: { name: 'take.wav', mimeType: 'audio/wav', buffer: fs.readFileSync(TAKE) } },
    })
    const postId = (await post.json()).data.id
    await ctxT.request.post(WEB + `/api/community/posts/${postId}/comments`, { data: { kind: 'correction', body: 'Beautiful start! Lengthen the ghunnah on “an-na’im” a little more.' } })
    await ctxS.request.post(WEB + `/api/community/posts/${postId}/like`)

    // rich announcement with art
    await ctxAdmin.request.post(WEB + '/api/community/posts', {
      multipart: {
        body: 'As-salamu alaykum! New memorization circles are open, the recitation studio now checks every word, and the mobile app v1.6.2 is ready. Invite a friend and keep going — may Allah make it easy.',
        kind: 'announcement',
        meta: JSON.stringify({ title: 'A new term of barakah begins', marquee: 'Memorize • Revise • Understand — together', theme: 'emerald' }),
        media: { name: 'icon-512.png', mimeType: 'image/png', buffer: fs.readFileSync(ICON) },
      },
    })
  }

  console.log('seed done — classId', classId)

  // ───────── web screenshots ─────────
  const shot = async (ctx, file, fn) => {
    const page = await ctx.newPage()
    try { await fn(page); console.log('✓', file) } catch (e) { console.log('✗', file, e.message.slice(0, 160)) }
    await page.close()
  }
  const go = async (page, hash, ms = 3000) => {
    await page.goto(WEB + hash, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await sleep(ms)
  }

  // Landing (signed out)
  const ctxAnon = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await shot(ctxAnon, 'web-01-landing', async (page) => {
    await go(page, '/#/', 1500)
    await page.screenshot({ path: path.join(OUT, 'web-01-landing.png') })
  })

  // Donation banner (pre-seeded timers)
  const ctxDon = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await ctxDon.addInitScript(() => {
    localStorage.setItem('qareen-open-at', String(Date.now() - 11 * 60 * 1000))
    localStorage.setItem('qareen-donate-debug', '1') // preview mode for the guide screenshot
    localStorage.removeItem('qareen-donate-cooldown')
  })
  await login(ctxDon, STUD, PW)
  await suppressOverlay(ctxDon)
  await shot(ctxDon, 'web-02-donation-10min', async (page) => {
    await go(page, '/#/dashboard', 2500)
    await page.waitForSelector('[aria-label="Support Qareen"]', { timeout: 15000 })
    await sleep(600)
    await page.screenshot({ path: path.join(OUT, 'web-02-donation-10min.png') })
  })

  // Announcement overlay (fresh context → not dismissed)
  const ctxOvl = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await login(ctxOvl, STUD, PW)
  await shot(ctxOvl, 'web-03-announcement-overlay', async (page) => {
    await go(page, '/#/dashboard', 2000)
    await page.waitForSelector('[aria-label="Announcement"]', { timeout: 20000 })
    await sleep(1500)
    await page.screenshot({ path: path.join(OUT, 'web-03-announcement-overlay.png') })
  })

  const ctxS2 = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await login(ctxS2, STUD, PW)
  await suppressOverlay(ctxS2)
  await shot(ctxS2, 'web-04-dashboard', async (page) => {
    await go(page, '/#/dashboard')
    // dismiss the overlay if it appeared
    try { await page.click('[aria-label="Cancel and close announcement"]', { timeout: 6000 }) } catch {}
    await sleep(800)
    await page.screenshot({ path: path.join(OUT, 'web-04-dashboard.png') })
  })

  await shot(ctxS2, 'web-05-community-feed', async (page) => {
    await go(page, '/#/community')
    await page.screenshot({ path: path.join(OUT, 'web-05-community-feed.png') })
  })

  await shot(ctxS2, 'web-06-community-comments', async (page) => {
    await go(page, '/#/community')
    const btn = page.locator('button', { hasText: '💬 1' }).first()
    await btn.scrollIntoViewIfNeeded()
    await sleep(300)
    await btn.click({ timeout: 10000, force: true })
    await sleep(1500)
    await page.screenshot({ path: path.join(OUT, 'web-06-community-comments.png') })
  })

  await shot(ctxS2, 'web-07-recite-studio', async (page) => {
    await go(page, '/#/recite')
    await page.screenshot({ path: path.join(OUT, 'web-07-recite-studio.png') })
  })

  await shot(ctxS2, 'web-08-my-classes', async (page) => {
    await go(page, '/#/my-classes')
    await page.screenshot({ path: path.join(OUT, 'web-08-my-classes.png') })
  })

  await shot(ctxS2, 'web-09-hifz-dashboard', async (page) => {
    await go(page, '/#/hifz')
    await page.screenshot({ path: path.join(OUT, 'web-09-hifz-dashboard.png') })
  })

  const ctxT2 = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await login(ctxT2, TEACH, PW)
  await suppressOverlay(ctxT2)
  await shot(ctxT2, 'web-10-teacher-classroom', async (page) => {
    await go(page, `/#/teacher/class/${classId}`, 4000)
    await page.screenshot({ path: path.join(OUT, 'web-10-teacher-classroom.png'), fullPage: false })
  })

  const ctxA2 = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await login(ctxA2, 'admin@qareen.app', 'QareenAdmin!2026')
  await suppressOverlay(ctxA2)
  await shot(ctxA2, 'web-11-admin-announcements', async (page) => {
    await go(page, '/#/admin', 4000)
    await page.screenshot({ path: path.join(OUT, 'web-11-admin-announcements.png') })
  })

  // ───────── mobile app screenshots (dist served on :8080) ─────────
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', deviceScaleFactor: 2 })
  await mctx.addInitScript(() => {
    localStorage.setItem('qareen:v1', JSON.stringify({ settings: { onboardingDone: true } }))
  })
  const mshot = async (file, hash, fn) => {
    const page = await mctx.newPage()
    try {
      await page.goto(MOBILE + '/' + hash, { waitUntil: 'load' })
      await sleep(1600)
      if (fn) await fn(page)
      await page.screenshot({ path: path.join(OUT, file) })
      console.log('✓', file)
    } catch (e) { console.log('✗', file, e.message.slice(0, 160)) }
    await page.close()
  }

  await mshot('mob-01-home.png', '#/')
  await mshot('mob-02-hifz.png', '#/hifz')
  await mshot('mob-03-memorize-check.png', '#/memorize?surah=112&ayah=1&count=1', async (page) => {
    // wait for the session to appear, then click through the 8 steps
    await page.waitForSelector('.page .badge', { timeout: 15000 })
    for (let i = 0; i < 8; i++) {
      const body = await page.textContent('.page')
      if (body.includes('Option A — type it')) break
      const btn = page.locator('.page button:has-text("→")').last()
      if (!(await btn.count())) break
      await btn.click({ timeout: 5000 })
      await sleep(600)
    }
  })
  await mshot('mob-03b-memorize-record.png', '#/memorize?surah=112&ayah=1&count=1', async (page) => {
    await page.waitForSelector('.page .badge', { timeout: 15000 })
    for (let i = 0; i < 8; i++) {
      const body = await page.textContent('.page')
      if (body.includes('Option C — record')) break
      const btn = page.locator('.page button:has-text("→")').last()
      if (!(await btn.count())) break
      await btn.click({ timeout: 5000 })
      await sleep(600)
    }
    // scroll so the record & compare + verify cards are in view
    await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.page h3')]
      const c = cards.find((el) => el.textContent.includes('Option C'))
      if (c) c.scrollIntoView({ block: 'start' })
    })
    await sleep(400)
  })
  await mshot('mob-04-donate.png', '#/donate')
  await mshot('mob-05-settings.png', '#/settings', async (page) => {
    await page.evaluate(() => { const el = document.querySelector('.page'); if (el) el.scrollTop = el.scrollHeight })
    await sleep(400)
  })
  await mshot('mob-06-classes.png', '#/classes')
  await mshot('mob-07-community.png', '#/community')

  await browser.close()
  console.log('done →', OUT)
}

main().catch((e) => { console.error(e); process.exit(1) })

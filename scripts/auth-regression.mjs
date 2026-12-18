// Qareen — full account & core-feature regression against a running dev server.
// Usage: node scripts/auth-regression.mjs [baseUrl]
const BASE = process.argv[2] || "http://localhost:3000"
let pass = 0, fail = 0
const results = []

function check(name, cond, extra = "") {
  if (cond) { pass++; results.push(`  PASS  ${name}${extra ? ` — ${extra}` : ""}`) }
  else { fail++; results.push(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`) }
}

function jar() { return { cookie: "" } }
async function call(j, method, path, body, opts = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...(j.cookie ? { cookie: j.cookie } : {}),
      ...(opts.headers || {}),
    },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  })
  const setCookie = res.headers.getSetCookie?.() ?? []
  for (const c of setCookie) {
    const pair = c.split(";")[0]
    if (pair.startsWith("qareen_session=")) j.cookie = pair
  }
  let json = null
  try { json = await res.json() } catch { /* binary/empty */ }
  return { status: res.status, json, res }
}

const ts = Date.now().toString(36)
const A = { email: `reg-a-${ts}@test.dev`, password: "Strong!Pass123", name: "Reg Test A" }
const B = { email: `reg-b-${ts}@test.dev`, password: "Strong!Pass456", name: "Reg Test B" }
const jA = jar(), jB = jar(), jAdmin = jar()

async function main() {
  console.log(`Qareen account regression — ${BASE}\n`)

  // 1. health
  const h = await call(jA, "GET", "/api/health")
  check("health endpoint", h.status === 200 && h.json?.data?.integrity === true, `integrity=${h.json?.data?.integrity}`)

  // 2. register A
  const rA = await call(jA, "POST", "/api/auth/register", { email: A.email, password: A.password, name: A.name, role: "LEARNER" })
  check("register A", rA.status === 200 && rA.json?.ok === true && rA.json?.data?.user?.email === A.email)
  if (!rA.json?.ok) {
    console.log(`  (register A failed with ${rA.status}: ${rA.json?.error} — likely rate-limited; wait 60s and re-run)`)
    console.log(results.join("\n"))
    console.log(`\n${pass} passed, ${fail} failed — aborted early`)
    process.exit(1)
  }
  check("register A returns verify token (dev fallback)", typeof rA.json?.data?.verifyToken === "string" && rA.json.data.verifyToken.length > 20)

  // 3. duplicate register rejected
  const rDup = await call(jar(), "POST", "/api/auth/register", { email: A.email, password: "Whatever!123", name: "Dup" })
  check("duplicate email rejected (409)", rDup.status === 409)

  // 4. weak password rejected
  const rWeak = await call(jar(), "POST", "/api/auth/register", { email: `w-${ts}@test.dev`, password: "short" })
  check("weak password rejected", rWeak.status === 400)

  // 5. verify email
  const vA = await call(jA, "POST", "/api/auth/verify-email", { token: rA.json.data.verifyToken })
  check("verify-email A", vA.status === 200 && vA.json?.data?.verified === true)
  const vAgain = await call(jA, "POST", "/api/auth/verify-email", { token: rA.json.data.verifyToken })
  check("re-verify rejected", vAgain.status === 400)

  // 6. login correct + wrong
  const lGood = await call(jar(), "POST", "/api/auth/login", { email: A.email, password: A.password })
  check("login A (correct password)", lGood.status === 200 && lGood.json?.data?.user?.emailVerified === true)
  const lBad = await call(jar(), "POST", "/api/auth/login", { email: A.email, password: "WrongPass!123" })
  check("login A wrong password → 401", lBad.status === 401)

  // 7. me
  const meA = await call(jA, "GET", "/api/auth/me")
  check("me returns user", meA.json?.data?.user?.email === A.email)
  check("me returns prefs", typeof meA.json?.data?.prefs === "object" && meA.json.data.prefs !== null)

  // 8. prefs update
  const pA = await call(jA, "POST", "/api/prefs", { ...meA.json.data.prefs, theme: "dark", dailyAyatReadGoal: 30 })
  check("prefs saved", pA.status === 200)
  const meA2 = await call(jA, "GET", "/api/auth/me")
  check("prefs persisted", meA2.json?.data?.prefs?.theme === "dark" && meA2.json?.data?.prefs?.dailyAyatReadGoal === 30)

  // 9. register B + bookmarks & notes (core account features)
  await call(jB, "POST", "/api/auth/register", B)
  const bm = await call(jB, "POST", "/api/bookmarks", { surahId: 2, ayahNumber: 255 })
  check("bookmark created", bm.status === 200 || bm.status === 201)
  const bmList = await call(jB, "GET", "/api/bookmarks")
  check("bookmark listed", Array.isArray(bmList.json?.data?.bookmarks) && bmList.json.data.bookmarks.some((b) => b.surahId === 2 && b.ayahNumber === 255))
  const nt = await call(jB, "POST", "/api/notes", { surahId: 2, ayahNumber: 255, body: "The greatest verse — reflect on it weekly." })
  check("note created", nt.status === 200 || nt.status === 201)
  const ntList = await call(jB, "GET", "/api/notes")
  check("note listed", (ntList.json?.data?.notes ?? []).some((n) => n.surahId === 2 && n.ayahNumber === 255))

  // 10. logout
  const lo = await call(jB, "POST", "/api/auth/logout")
  const meB = await call(jB, "GET", "/api/auth/me")
  check("logout clears session", lo.status === 200 && meB.json?.data?.user === null)

  // 11. password reset flow for B
  const rr = await call(jar(), "POST", "/api/auth/request-reset", { email: B.email })
  check("request-reset returns token (dev fallback)", rr.json?.data?.sent === true && typeof rr.json?.data?.resetToken === "string")
  const rst = await call(jB, "POST", "/api/auth/reset", { token: rr.json.data.resetToken, password: "Renewed!Pass789" })
  check("reset sets new password + session", rst.status === 200 && !!jB.cookie)
  const lOld = await call(jar(), "POST", "/api/auth/login", { email: B.email, password: B.password })
  check("old password no longer works", lOld.status === 401)
  const lNew = await call(jB, "POST", "/api/auth/login", { email: B.email, password: "Renewed!Pass789" })
  check("new password works", lNew.status === 200)

  // 12. export data
  const ex = await call(jB, "GET", "/api/auth/export")
  const exBody = typeof ex.json === "object" && ex.json ? ex.json : null
  check("data export contains bookmarks & notes", ex.status === 200 && Array.isArray(exBody?.bookmarks) && Array.isArray(exBody?.notes))

  // 13. admin login + stats + user management
  const la = await call(jAdmin, "POST", "/api/auth/login", { email: "admin@qareen.app", password: "QareenAdmin!2026" })
  check("admin login", la.status === 200 && la.json?.data?.user?.role === "ADMIN", la.json?.data?.user?.name)
  const st = await call(jAdmin, "GET", "/api/admin/stats")
  check("admin stats", st.status === 200 && st.json?.data?.users?.total > 0 && "community" in st.json.data)
  const users = await call(jAdmin, "GET", `/api/admin/users?q=reg-a-${ts}`)
  const userA = users.json?.data?.users?.[0]
  check("admin finds user A", !!userA && userA.email === A.email)
  if (!userA) {
    console.log("  (user A not found — aborting admin section)")
    console.log(results.join("\n"))
    console.log(`\n${pass} passed, ${fail} failed — aborted early`)
    process.exit(1)
  }
  const pr = await call(jAdmin, "PATCH", `/api/admin/users/${userA.id}`, { role: "TEACHER" })
  check("admin changes role", pr.status === 200 && pr.json?.data?.user?.role === "TEACHER")
  const su = await call(jAdmin, "PATCH", `/api/admin/users/${userA.id}`, { status: "DELETED" })
  check("admin suspends user", su.status === 200 && su.json?.data?.user?.status === "DELETED")
  const meSuspended = await call(jA, "GET", "/api/auth/me")
  check("suspended session revoked", meSuspended.json?.data?.user === null)
  const lSuspended = await call(jar(), "POST", "/api/auth/login", { email: A.email, password: A.password })
  check("suspended cannot login", lSuspended.status === 401)
  const re = await call(jAdmin, "PATCH", `/api/admin/users/${userA.id}`, { status: "ACTIVE" })
  check("admin reactivates user", re.status === 200 && re.json?.data?.user?.status === "ACTIVE")
  const lRe = await call(jA, "POST", "/api/auth/login", { email: A.email, password: A.password })
  check("reactivated can login", lRe.status === 200)

  // 14. non-admin blocked from admin APIs
  const blocked = await call(jB, "GET", "/api/admin/stats")
  check("non-admin blocked from admin API (403)", blocked.status === 403)

  // 15. delete A's account (as A) then admin-erase B
  const delWrong = await call(jA, "POST", "/api/auth/delete-account", { password: "Wrong!Pass" })
  check("delete-account wrong password → 403", delWrong.status === 403)
  const delOk = await call(jA, "POST", "/api/auth/delete-account", { password: A.password })
  check("delete-account succeeds", delOk.status === 200)
  const lDeleted = await call(jar(), "POST", "/api/auth/login", { email: A.email, password: A.password })
  check("deleted account cannot login", lDeleted.status === 401)
  const usersB = await call(jAdmin, "GET", `/api/admin/users?q=reg-b-${ts}`)
  const userB = usersB.json?.data?.users?.[0]
  const delB = await call(jAdmin, "DELETE", `/api/admin/users/${userB.id}`)
  check("admin erases account B", delB.status === 200)
  const lBGone = await call(jar(), "POST", "/api/auth/login", { email: B.email, password: "Renewed!Pass789" })
  check("erased account cannot login", lBGone.status === 401)

  // 16. audit trail recorded admin actions
  const audit = await call(jAdmin, "GET", "/api/admin/audit")
  const actions = (audit.json?.data?.logs ?? []).map((l) => l.action)
  check("audit trail has user.update/delete", actions.includes("user.update") && actions.includes("user.delete"))

  console.log(results.join("\n"))
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}

main().catch((e) => { console.error("REGRESSION CRASH:", e); process.exit(1) })

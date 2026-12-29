// Qareen — database seed: editions, verified corpus, reciters, import records.
// Idempotent; safe to re-run. Run: npm run db:seed
import { readFileSync } from "fs"
import { join } from "path"
import { BISMILLAH_UTHMANI } from "../src/lib/arabic"
import { createNodeClient } from "./client"

const db = createNodeClient()
const DATA = join(__dirname, "..", "scripts", "data")

type CorpusAyah = { s: number; a: number; g: number; t: string; j: number; h: number; p: number; m: number; sj: number; en: string; tr: string }
type Corpus = {
  meta: { source: string; editions: Record<string, string>; bismillahEmbeddedInFirstAyah: boolean; ayahsTotal: number }
  surahs: { id: number; nameArabic: string; nameEnglish: string; nameTranslation: string; revelationType: string; ayahCount: number }[]
  ayahs: CorpusAyah[]
}
type ReciterSeed = { folder: string; name: string; style: string; urlTemplate: string }

const ATTR = {
  text: "Qur'an text (Uthmani Hafs): Tanzil.net via AlQuran.cloud — unmodified",
  en: "Saheeh International translation via AlQuran.cloud — interpretation of meanings, not the Qur'an itself",
  tr: "Transliteration learning aid via AlQuran.cloud — not a substitute for the Arabic",
}

async function main() {
  console.log("seeding…")
  const corpus: Corpus = JSON.parse(readFileSync(join(DATA, "corpus.json"), "utf8"))
  const reciters: ReciterSeed[] = JSON.parse(readFileSync(join(DATA, "reciters.json"), "utf8"))

  // ── editions ──
  const editions = [
    { code: "quran-uthmani", kind: "QURAN", language: "ar", name: "Qur'an — Uthmani script (Hafs)", source: "Tanzil.net via AlQuran.cloud", license: "Free use with attribution (no modification)", attribution: ATTR.text, isCanonical: true },
    { code: "en.sahih", kind: "TRANSLATION", language: "en", name: "Saheeh International (English)", source: "AlQuran.cloud", license: "Publicly distributed; attribution required", attribution: ATTR.en, isCanonical: false },
    { code: "en.transliteration", kind: "TRANSLITERATION", language: "en", name: "Transliteration (English)", source: "AlQuran.cloud", license: "Learning aid; attribution required", attribution: ATTR.tr, isCanonical: false },
  ]
  for (const e of editions) {
    await db.edition.upsert({ where: { code: e.code }, create: e, update: e })
  }
  const ed = Object.fromEntries(await Promise.all(editions.map(async (e) => [e.code, (await db.edition.findUnique({ where: { code: e.code } }))!.id])))

  // ── surahs + ayat (wipe content tables first — canonical, user-independent) ──
  await db.ayahText.deleteMany()
  await db.ayah.deleteMany()
  await db.surah.deleteMany()

  // pageStart is the FIRST Mushaf page of the surah (its ayah 1 page),
  // not the last page it spans.
  const firstPage = new Map<number, number>()
  for (const a of corpus.ayahs) firstPage.set(a.s, Math.min(firstPage.get(a.s) ?? 999, a.p))

  await db.surah.createMany({
    data: corpus.surahs.map((s) => ({
      id: s.id,
      nameArabic: s.nameArabic,
      nameEnglish: s.nameEnglish,
      nameTranslation: s.nameTranslation,
      revelationType: s.revelationType,
      ayahCount: s.ayahCount,
      pageStart: firstPage.get(s.id) ?? 1,
    })),
  })
  await db.ayah.createMany({
    data: corpus.ayahs.map((a) => ({
      surahId: a.s,
      numberInSurah: a.a,
      globalNumber: a.g,
      juz: a.j,
      hizbQuarter: a.h,
      page: a.p,
      manzil: a.m,
      sajdaFlag: a.sj,
      bismillahSplit: a.a === 1 && a.s !== 1 && a.s !== 9 && a.t.startsWith(BISMILLAH_UTHMANI) ? 1 : 0,
    })),
  })
  const ayat = await db.ayah.findMany({ select: { id: true, globalNumber: true } })
  const idByGlobal = new Map(ayat.map((a) => [a.globalNumber, a.id]))
  await db.ayahText.createMany({
    data: corpus.ayahs.flatMap((a) => {
      const ayahId = idByGlobal.get(a.g)!
      return [
        { editionId: ed["quran-uthmani"], ayahId, text: a.t },
        { editionId: ed["en.sahih"], ayahId, text: a.en },
        { editionId: ed["en.transliteration"], ayahId, text: a.tr },
      ]
    }),
  })

  // ── reciters ──
  for (let i = 0; i < reciters.length; i++) {
    const r = reciters[i]
    await db.reciter.upsert({
      where: { id: r.folder },
      create: {
        id: r.folder,
        name: r.name,
        style: r.style,
        source: "EVERYAYAH",
        urlTemplate: r.urlTemplate,
        coverage: "FULL_QURAN",
        licenseStatus: "public-library-verified",
        attribution: `Recitation audio: ${r.name} via everyayah.com — attribution preserved`,
        sortIndex: i,
      },
      update: { name: r.name, style: r.style, urlTemplate: r.urlTemplate, isActive: true, sortIndex: i },
    })
  }

  // ── import job record ──
  const report = {
    editions: Object.keys(editions),
    surahs: corpus.surahs.length,
    ayahs: corpus.ayahs.length,
    ayahTexts: corpus.ayahs.length * 3,
    recitersVerified: reciters.length,
    integrity: {
      surahs114: corpus.surahs.length === 114,
      ayat6236: corpus.ayahs.length === 6236,
      bismillahEmbedded: corpus.meta.bismillahEmbeddedInFirstAyah,
      spotChecks: "2:255 phrase, 112:1 qul-huwa, 1:1 bismillah — passed at fetch stage",
    },
  }
  await db.importJob.create({
    data: {
      kind: "quran-text",
      source: "Tanzil.net via AlQuran.cloud",
      status: "done",
      reportJson: JSON.stringify(report),
      finishedAt: new Date(),
    },
  })

  // ── demo accounts ──
  // Super admin defaults are set for first bootstrap; override via env in production.
  // Re-running the seed never overwrites existing passwords.
  const { hashPassword } = await import("../src/lib/password")
  const superAdminEmail = (process.env.SEED_SUPERADMIN_EMAIL || "admin@skoolar.org").toLowerCase()
  const superAdminPassword = process.env.SEED_SUPERADMIN_PASSWORD || "Successor1*"
  const superAdminName = process.env.SEED_SUPERADMIN_NAME || "Odebunmi Tawwaab A."
  const demoPassword = process.env.SEED_DEMO_PASSWORD || "QareenDemo!2026#Setup"
  const admin = await db.user.upsert({
    where: { email: superAdminEmail },
    create: {
      email: superAdminEmail,
      name: superAdminName,
      role: "ADMIN",
      isSuperAdmin: true,
      passwordHash: await hashPassword(superAdminPassword),
      emailVerifiedAt: new Date(),
    },
    update: { role: "ADMIN", isSuperAdmin: true, name: superAdminName },
  })
  const demo = await db.user.upsert({
    where: { email: "demo@qareen.app" },
    create: { email: "demo@qareen.app", name: "Demo Learner", role: "HIFZ_STUDENT", passwordHash: await hashPassword(demoPassword), emailVerifiedAt: new Date() },
    update: {},
  })
  console.log(`Seeded super admin: ${superAdminEmail}  |  demo@qareen.app / ${demoPassword}`)
  for (const u of [admin.id, demo.id]) {
    await db.userPreference.upsert({ where: { userId: u }, create: { userId: u }, update: {} })
    await db.readingProgress.upsert({ where: { userId: u }, create: { userId: u, lastSurahId: 1, lastAyah: 1 }, update: {} })
  }
  await db.auditLog.create({ data: { actorId: admin.id, actorEmail: admin.email, action: "SEED_CONTENT", entity: "system", metaJson: JSON.stringify({ ayahs: corpus.ayahs.length, reciters: reciters.length }) } })

  // ── post-seed verification ──
  const [sCount, aCount, tCount, rCount] = await Promise.all([
    db.surah.count(), db.ayah.count(), db.ayahText.count({ where: { editionId: ed["quran-uthmani"] } }), db.reciter.count(),
  ])
  const checks = sCount === 114 && aCount === 6236 && tCount === 6236 && rCount === reciters.length
  console.log({ surahs: sCount, ayat: aCount, uthmaniTexts: tCount, reciters: rCount, checks })
  if (!checks) throw new Error("post-seed integrity check FAILED")
  console.log("seed OK")
}

main().finally(() => db.$disconnect())

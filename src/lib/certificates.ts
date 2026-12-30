// Qareen — Hifz completion certificates.
// Certificates are earned ONLY through Hifz: every ayah of the scope must have
// a STABLE passage. Reading rewards never call this module.
import { randomBytes } from "crypto"
import { db } from "@/lib/db"
import { getSettings, type AppSettings } from "@/lib/settings"

export type CertificateKind = "SURAH" | "JUZ" | "QURAN"

export type CertificateDTO = {
  id: string
  kind: CertificateKind
  scopeKey: string
  surahId: number | null
  juz: number | null
  serial: string
  title: string
  subtitle: string
  arabicTitle: string
  tierLabel: string
  recipientName: string
  recipientEmail: string | null
  issuedAt: string
  orgName: string
  ceoName: string
  ceoTitle: string
  signerName: string
  signerTitle: string
  signatureUrl: string
  footerNote: string
}

export type SurahProgress = {
  id: number
  nameEnglish: string
  nameArabic: string
  nameTranslation: string
  ayahCount: number
  stable: number
  complete: boolean
}

export type JuzProgress = {
  juz: number
  total: number
  stable: number
  complete: boolean
}

export type HifzProgress = {
  stableAyat: number
  totalAyat: number
  surahs: SurahProgress[]
  juz: JuzProgress[]
  quran: { total: number; stable: number; complete: boolean }
  completedSurahs: number
  completedJuz: number
  quranComplete: boolean
}

type AyahCoord = { surahId: number; numberInSurah: number; juz: number }
type SurahInfo = { id: number; nameEnglish: string; nameArabic: string; nameTranslation: string; ayahCount: number }

let ayahCache: AyahCoord[] | null = null
let surahCache: SurahInfo[] | null = null

async function getAyahCoords(): Promise<AyahCoord[]> {
  if (!ayahCache) {
    ayahCache = await db.ayah.findMany({ select: { surahId: true, numberInSurah: true, juz: true } })
  }
  return ayahCache
}

async function getSurahCache(): Promise<SurahInfo[]> {
  if (!surahCache) {
    surahCache = await db.surah.findMany({
      select: { id: true, nameEnglish: true, nameArabic: true, nameTranslation: true, ayahCount: true },
      orderBy: { id: "asc" },
    })
  }
  return surahCache
}

export function toArabicDigits(n: number): string {
  return String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)])
}

type CertRecord = {
  id: string
  kind: string
  scopeKey: string
  surahId: number | null
  juz: number | null
  serial: string
  recipientName: string
  recipientEmail: string | null
  issuedAt: Date
  orgName: string
  ceoName: string
  ceoTitle: string
  signerName: string
  signerTitle: string
  signatureUrl: string
  footerNote: string
}

async function serializeCertificate(rec: CertRecord, surahMap?: Map<number, SurahInfo>): Promise<CertificateDTO> {
  const map = surahMap ?? new Map((await getSurahCache()).map((s) => [s.id, s]))
  const kind = rec.kind as CertificateKind
  let title = "Hifz Certificate"
  let subtitle = ""
  let arabicTitle = ""
  let tierLabel = "Hifz Certificate"
  if (kind === "SURAH") {
    const s = rec.surahId ? map.get(rec.surahId) : undefined
    title = s ? `Surah ${s.nameEnglish}` : `Surah ${rec.surahId ?? ""}`
    subtitle = s ? `${s.nameTranslation} · ${s.ayahCount} ayat · Complete Hifz` : "Complete Hifz"
    arabicTitle = s?.nameArabic ?? ""
    tierLabel = "Surah Hifz Certificate"
  } else if (kind === "JUZ") {
    title = `Juz ${rec.juz ?? ""}`
    subtitle = `Complete memorization of Juz ${rec.juz ?? ""}`
    arabicTitle = `الجُزْءُ ${toArabicDigits(rec.juz ?? 0)}`
    tierLabel = "Juz Hifz Certificate"
  } else {
    title = "The Noble Qur'an"
    subtitle = "Complete memorization of the entire Qur'an · 114 surahs · 6,236 ayat"
    arabicTitle = "القرآن الكريم"
    tierLabel = "Qur'an Hifz Certificate"
  }
  return {
    id: rec.id,
    kind,
    scopeKey: rec.scopeKey,
    surahId: rec.surahId,
    juz: rec.juz,
    serial: rec.serial,
    title,
    subtitle,
    arabicTitle,
    tierLabel,
    recipientName: rec.recipientName,
    recipientEmail: rec.recipientEmail,
    issuedAt: rec.issuedAt.toISOString(),
    orgName: rec.orgName,
    ceoName: rec.ceoName,
    ceoTitle: rec.ceoTitle,
    signerName: rec.signerName,
    signerTitle: rec.signerTitle,
    signatureUrl: rec.signatureUrl,
    footerNote: rec.footerNote,
  }
}

export async function serializeCertificates(records: CertRecord[]): Promise<CertificateDTO[]> {
  if (!records.length) return []
  const surahMap = new Map((await getSurahCache()).map((s) => [s.id, s]))
  return Promise.all(records.map((r) => serializeCertificate(r, surahMap)))
}

async function computeHifzState(userId: string): Promise<{ progress: HifzProgress; stableSet: Set<string>; surahs: SurahInfo[] }> {
  const [passages, coords, surahs] = await Promise.all([
    db.hifzPassage.findMany({ where: { userId, status: "STABLE" }, select: { surahId: true, fromAyah: true, toAyah: true } }),
    getAyahCoords(),
    getSurahCache(),
  ])

  const stableSet = new Set<string>()
  for (const p of passages) {
    const from = Math.min(p.fromAyah, p.toAyah)
    const to = Math.max(p.fromAyah, p.toAyah)
    for (let a = from; a <= to; a += 1) stableSet.add(`${p.surahId}:${a}`)
  }

  const surahStatus: SurahProgress[] = surahs.map((s) => {
    let stable = 0
    for (let a = 1; a <= s.ayahCount; a += 1) if (stableSet.has(`${s.id}:${a}`)) stable += 1
    return {
      id: s.id,
      nameEnglish: s.nameEnglish,
      nameArabic: s.nameArabic,
      nameTranslation: s.nameTranslation,
      ayahCount: s.ayahCount,
      stable,
      complete: stable >= s.ayahCount,
    }
  })

  const juzTotals = new Map<number, number>()
  const juzStable = new Map<number, number>()
  const coordsByKey = new Map<string, AyahCoord>()
  for (const a of coords) {
    coordsByKey.set(`${a.surahId}:${a.numberInSurah}`, a)
    juzTotals.set(a.juz, (juzTotals.get(a.juz) ?? 0) + 1)
    if (stableSet.has(`${a.surahId}:${a.numberInSurah}`)) {
      juzStable.set(a.juz, (juzStable.get(a.juz) ?? 0) + 1)
    }
  }
  // Only count stable keys that correspond to real ayat.
  let stableAyat = 0
  for (const key of stableSet) if (coordsByKey.has(key)) stableAyat += 1

  const juzStatus: JuzProgress[] = []
  for (let j = 1; j <= 30; j += 1) {
    const total = juzTotals.get(j) ?? 0
    const stable = juzStable.get(j) ?? 0
    juzStatus.push({ juz: j, total, stable, complete: total > 0 && stable >= total })
  }

  const totalAyat = coords.length
  const quranComplete = totalAyat > 0 && stableAyat >= totalAyat

  return {
    progress: {
      stableAyat,
      totalAyat,
      surahs: surahStatus,
      juz: juzStatus,
      quran: { total: totalAyat, stable: stableAyat, complete: quranComplete },
      completedSurahs: surahStatus.filter((s) => s.complete).length,
      completedJuz: juzStatus.filter((j) => j.complete).length,
      quranComplete,
    },
    stableSet,
    surahs,
  }
}

export async function computeHifzProgress(userId: string): Promise<HifzProgress> {
  return (await computeHifzState(userId)).progress
}

function makeSerial(kind: CertificateKind): string {
  const code = kind === "SURAH" ? "S" : kind === "JUZ" ? "J" : "Q"
  const year = new Date().getFullYear()
  return `QRH-${code}-${year}-${randomBytes(4).toString("hex").slice(0, 6).toUpperCase()}`
}

/**
 * Idempotently award every eligible Hifz certificate for the user.
 * Existing certificates are never modified or removed; each scope is issued once.
 */
export async function syncHifzCertificates(
  userId: string,
  settingsArg?: AppSettings,
): Promise<{ newlyIssued: CertificateDTO[]; progress: HifzProgress }> {
  const settings = settingsArg ?? (await getSettings())
  const { progress, surahs } = await computeHifzState(userId)
  if (!settings.certificate.enabled) return { newlyIssued: [], progress }

  const surahMap = new Map(surahs.map((s) => [s.id, s]))
  const eligible: { kind: CertificateKind; scopeKey: string; surahId: number | null; juz: number | null }[] = []
  for (const s of progress.surahs) {
    if (s.complete) eligible.push({ kind: "SURAH", scopeKey: `surah:${s.id}`, surahId: s.id, juz: null })
  }
  for (const j of progress.juz) {
    if (j.complete) eligible.push({ kind: "JUZ", scopeKey: `juz:${j.juz}`, surahId: null, juz: j.juz })
  }
  if (progress.quranComplete) eligible.push({ kind: "QURAN", scopeKey: "quran", surahId: null, juz: null })
  if (!eligible.length) return { newlyIssued: [], progress }

  const existing = await db.hifzCertificate.findMany({
    where: { userId },
    select: { kind: true, scopeKey: true, serial: true },
  })
  const existingKeys = new Set(existing.map((e) => `${e.kind}:${e.scopeKey}`))
  const existingSerials = new Set(existing.map((e) => e.serial))
  const toIssue = eligible.filter((e) => !existingKeys.has(`${e.kind}:${e.scopeKey}`))
  if (!toIssue.length) return { newlyIssued: [], progress }

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true },
  })
  const recipientName = user?.name?.trim() || user?.email?.split("@")[0] || "Student"
  const recipientEmail = user?.email ?? null
  const cert = settings.certificate
  const serials: string[] = []
  const data = toIssue.map((item) => {
    const serial = makeSerial(item.kind)
    serials.push(serial)
    return {
      userId,
      kind: item.kind,
      scopeKey: item.scopeKey,
      surahId: item.surahId,
      juz: item.juz,
      serial,
      recipientName,
      recipientEmail,
      orgName: cert.orgName || "Qareen",
      ceoName: cert.ceoName || "",
      ceoTitle: cert.ceoTitle || "",
      signerName: cert.signerName || "",
      signerTitle: cert.signerTitle || "",
      signatureUrl: cert.signatureUrl || "",
      footerNote: cert.footerNote || "",
    }
  })

  await db.hifzCertificate.createMany({ data, skipDuplicates: true })
  const created = await db.hifzCertificate.findMany({
    where: { userId, serial: { in: serials } },
    orderBy: { issuedAt: "asc" },
  })
  const fresh = created.filter((c) => !existingSerials.has(c.serial))
  const newlyIssued = await Promise.all(fresh.map((c) => serializeCertificate(c, surahMap)))
  return { newlyIssued, progress }
}

/** All certificates for the user, newest first. */
export async function listCertificates(userId: string): Promise<CertificateDTO[]> {
  const rows = await db.hifzCertificate.findMany({
    where: { userId },
    orderBy: { issuedAt: "desc" },
  })
  return serializeCertificates(rows)
}

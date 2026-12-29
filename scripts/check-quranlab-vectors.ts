// Validate the documented engine in src/lib/quranlab-engine.ts against
// Quran Lab's published engine vectors (https://sdk.quranlab.ai/docs/engine).
// Run: npx tsx scripts/check-quranlab-vectors.ts [path-to-vector-json]
//
// Every published number and flag is checked: per-site class evidence,
// flagged classes and site class for EVERY site set, the per-word readout
// (value, label, class and flag) for EVERY word set, and every must_flag.

import { readFileSync } from "node:fs"
import { analyzeTake, siteEvidences, type Calibration, type CtcHead } from "../src/lib/quranlab-engine"

const INDEX_URL = "https://sdk.quranlab.ai/engine-vectors/index.json"

function decodeHead(h: any): CtcHead {
  const buf = Buffer.from(h.float32le_base64, "base64")
  const values = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)
  return { frames: h.frames, classes: h.classes, values }
}

async function load() {
  const arg = process.argv[2]
  if (arg) return JSON.parse(readFileSync(arg, "utf8"))
  const idx = await (await fetch(INDEX_URL)).json()
  const latest = idx.files[idx.files.length - 1]
  console.log(`Fetching vectors for ${latest.model_id} ${latest.version} (${latest.bytes} bytes)`)
  return await (await fetch(latest.url)).json()
}

function applyChanges(cal: any, changes: Record<string, any>) {
  for (const [path, value] of Object.entries(changes || {})) {
    const keys = path.split(".")
    let o = cal
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i]
      o[k] = o[k] || {}
      o = o[k]
    }
    o[keys[keys.length - 1]] = value
  }
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

async function main() {
  const data = await load()
  const tol = data.tolerance || { llr: 0.001 }
  const names = ["<blk>", "|", "ء", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي", "ں", "a", "i", "u", "aa", "ii", "uu", "<foreign>"]
  const cases: any[] = data.cases || []
  const byId = new Map<string, any>()
  for (const c of cases) if (c.heads) byId.set(c.id, c)

  let checkedSites = 0
  let checkedSiteSets = 0
  let checkedWords = 0
  let checkedWordSets = 0
  const failures: string[] = []

  for (const c of cases) {
    let headSource = c
    if (c.heads_from) {
      headSource = byId.get(`${c.context}/${c.heads_from}`)
        || cases.find((x) => x.context === c.context && x.id.endsWith(`/${c.heads_from}`))
    }
    if (!headSource?.heads) continue
    const heads: Record<string, CtcHead> = {}
    for (const [k, v] of Object.entries(headSource.heads as Record<string, any>)) heads[k] = decodeHead(v)

    const cal = JSON.parse(JSON.stringify(typeof data.calibration === "string" ? JSON.parse(data.calibration) : data.calibration))
    applyChanges(cal, c.calibration_changes)

    const wordCount = c.input.words && Array.isArray(c.input.words)
      ? Math.max(...c.input.words) + 1
      : 1

    const got = analyzeTake({
      heads,
      calibration: cal as Calibration,
      context: c.context,
      units: c.input.units,
      wordCount,
      preset: "strict",
      wordPreset: "strict",
      optIn: c.opt_in || [],
      names,
      allPresets: true,
    })

    // Every site's LLRs, labels and word index.
    const evidences = siteEvidences({ heads, calibration: cal as Calibration, context: c.context, units: c.input.units, names })
    const evidenceByI = new Map(evidences.map((e) => [e.i, e]))
    for (const ref of c.sites || []) {
      const ours = evidenceByI.get(ref.i)
      if (!ours) { failures.push(`${c.id}: missing site ${ref.i}`); continue }
      if (typeof ref.word === "number" && ours.word !== ref.word) {
        failures.push(`${c.id}: site ${ref.i} word ${ours.word} vs ${ref.word}`)
      }
      for (const [cls, v] of Object.entries<any>(ref.classes || {})) {
        checkedSites++
        const mine = ours.classes[cls]
        if (!mine) { failures.push(`${c.id}: missing class ${cls} at ${ref.i}`); continue }
        for (const key of ["llr_log_probs", "llr_inter1", "fused"] as const) {
          if (Math.abs(mine[key] - v[key]) > tol.llr) {
            failures.push(`${c.id}: ${key} at ${ref.i}/${cls}: ${mine[key].toFixed(5)} vs ${v[key].toFixed(5)}`)
          }
        }
        if (mine.label !== v.label) {
          failures.push(`${c.id}: label at ${ref.i}/${cls}: ${mine.label} vs ${v.label}`)
        }
      }
    }

    // Every site set: flagged class list (calibration order) and site class.
    const siteSets = new Set<string>()
    for (const s of c.sites || []) for (const p of Object.keys(s.flagged || {})) siteSets.add(p)
    for (const p of siteSets) {
      const oursByI = new Map((got.siteFlaggedClassesByPreset?.[p] || []).map((e) => [e.i, e]))
      if (!got.siteFlaggedClassesByPreset?.[p]) failures.push(`${c.id}: missing site set ${p}`)
      for (const s of c.sites || []) {
        const expected = s.flagged?.[p]
        if (!expected) continue
        checkedSiteSets++
        const ours = oursByI.get(s.i)
        if (!ours) { failures.push(`${c.id}: site ${s.i} not evaluated for ${p}`); continue }
        if (!sameList(ours.classes, expected.classes || [])) {
          failures.push(`${c.id}: site ${s.i} ${p} classes [${ours.classes}] vs [${expected.classes || []}]`)
        }
        if (ours.siteClass !== (expected.site_class ?? null)) {
          failures.push(`${c.id}: site ${s.i} ${p} site_class ${ours.siteClass} vs ${expected.site_class ?? null}`)
        }
      }
      for (const ours of got.siteFlaggedClassesByPreset?.[p] || []) {
        const ref = (c.sites || []).find((s: any) => s.i === ours.i)
        if (!ref && (ours.classes.length || ours.siteClass)) {
          failures.push(`${c.id}: unexpected flag at site ${ours.i} for ${p}`)
        }
      }
    }
    if ((c.sites || []).length) {
      const strictFlags = got.siteFlagsByPreset?.strict || []
      const refStrict = (c.sites || []).filter((s: any) => s.flagged?.strict?.site_class)
      if (strictFlags.length !== refStrict.length) {
        failures.push(`${c.id}: strict flag count ${strictFlags.length} vs ${refStrict.length}`)
      }
    }

    // must_flag for every published set.
    for (const [p, list] of Object.entries<any>(c.must_flag || {})) {
      for (const [i, cls] of list as Array<[number, string]>) {
        const ours = got.siteFlaggedClassesByPreset?.[p]?.find((e) => e.i === i)
        if (!ours || !ours.classes.includes(cls)) {
          failures.push(`${c.id}: must_flag ${p} missing [${i}, ${cls}]`)
        }
      }
    }

    // Per-word readout: value, label, class and flag at every word set.
    if (c.words) {
      const wordSets = new Set<string>()
      for (const w of c.words) for (const p of Object.keys(w.flagged || {})) wordSets.add(p)
      for (const w of c.words) {
        checkedWords++
        const base = got.wordsByPreset?.["strict"]?.[w.word]
        if (!base) { failures.push(`${c.id}: missing word readout ${w.word}`); continue }
        if (typeof w.fused === "number" && Math.abs(w.fused - base.fused) > Math.max(tol.llr * 20, 0.002)) {
          failures.push(`${c.id}: word ${w.word} fused ${base.fused.toFixed(4)} vs ${w.fused.toFixed(4)}`)
        }
        if (w.label !== undefined && base.label !== w.label) {
          failures.push(`${c.id}: word ${w.word} label ${base.label} vs ${w.label}`)
        }
        if (w.class !== undefined && base.siteClass !== w.class) {
          failures.push(`${c.id}: word ${w.word} class ${base.siteClass} vs ${w.class}`)
        }
        for (const p of wordSets) {
          const ours = got.wordsByPreset?.[p]?.[w.word]
          if (!ours) { failures.push(`${c.id}: missing word ${w.word} for set ${p}`); continue }
          checkedWordSets++
          const expected = w.flagged[p]
          const expectedFlag = Array.isArray(expected) ? expected.length > 0 : !!expected
          if (ours.flagged !== expectedFlag) {
            failures.push(`${c.id}: word ${w.word} ${p} flag ${ours.flagged} vs ${expectedFlag}`)
          }
        }
      }
    }
  }

  console.log(`Checked ${cases.length} cases, ${checkedSites} site classes, ${checkedSiteSets} site-set flags, ${checkedWords} word readouts, ${checkedWordSets} word-set flags`)
  if (failures.length) {
    console.error(`${failures.length} mismatches (first 30):`)
    for (const f of failures.slice(0, 30)) console.error(" -", f)
    process.exit(1)
  }
  console.log("All published vector checks passed.")
}

main().catch((e) => { console.error(e); process.exit(1) })

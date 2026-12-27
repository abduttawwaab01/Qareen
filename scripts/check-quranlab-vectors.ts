// Validate the documented engine in src/lib/quranlab-engine.ts against
// Quran Lab's published engine vectors (https://sdk.quranlab.ai/docs/engine).
// Run: npx tsx scripts/check-quranlab-vectors.ts [path-to-vector-json]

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

async function main() {
  const data = await load()
  const tol = data.tolerance || { llr: 0.001 }
  const names = ["<blk>", "|", "ء", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي", "ں", "a", "i", "u", "aa", "ii", "uu", "<foreign>"]
  const cases: any[] = data.cases || []
  const byId = new Map<string, any>()
  for (const c of cases) if (c.heads) byId.set(c.id, c)

  let checkedSites = 0
  let checkedFlags = 0
  let checkedWords = 0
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

    const path = (c.input.units as number[]).filter((u) => u !== 1)
    const wordCount = c.input.words && Array.isArray(c.input.words)
      ? Math.max(...c.input.words) + 1
      : 1

    const got = analyzeTake({
      heads,
      calibration: cal as Calibration,
      context: c.context,
      units: c.input.units,
      wordCount,
      optIn: c.opt_in || [],
      names,
    })

    // Compare every site's LLRs, labels and strict flags with the vectors.
    const evidences = siteEvidences({ heads, calibration: cal as Calibration, context: c.context, units: c.input.units, names })
    for (const ref of c.sites || []) {
      const ours = evidences[ref.i]
      if (!ours) { failures.push(`${c.id}: missing site ${ref.i}`); continue }
      for (const [cls, v] of Object.entries<any>(ref.classes || {})) {
        checkedSites++
        const mine = ours.classes[cls]
        if (!mine) { failures.push(`${c.id}: missing class ${cls} at ${ref.i}`); continue }
        if (Math.abs(mine.llr_log_probs - v.llr_log_probs) > tol.llr) {
          failures.push(`${c.id}: llr_log_probs at ${ref.i}/${cls}: ${mine.llr_log_probs.toFixed(5)} vs ${v.llr_log_probs.toFixed(5)}`)
        }
        if (Math.abs(mine.llr_inter1 - v.llr_inter1) > tol.llr) {
          failures.push(`${c.id}: llr_inter1 at ${ref.i}/${cls}: ${mine.llr_inter1.toFixed(5)} vs ${v.llr_inter1.toFixed(5)}`)
        }
        if (Math.abs(mine.fused - v.fused) > tol.llr) {
          failures.push(`${c.id}: fused at ${ref.i}/${cls}: ${mine.fused.toFixed(5)} vs ${v.fused.toFixed(5)}`)
        }
        if (mine.label !== v.label) {
          failures.push(`${c.id}: label at ${ref.i}/${cls}: ${mine.label} vs ${v.label}`)
        }
      }
    }

    // Compare strict flags with the vectors.
    const siteByPos = new Map<number, any>()
    for (const s of c.sites || []) siteByPos.set(s.i, s)
    for (const flag of got.flags) {
      checkedFlags++
      const ref = siteByPos.get(flag.i)
      const expected = ref?.flagged?.strict?.site_class
      if (expected !== flag.siteClass) {
        failures.push(`${c.id}: strict flag mismatch at ${flag.i}: got ${flag.siteClass}, expected ${expected}`)
      }
    }
    for (const s of c.sites || []) {
      const expected = s.flagged?.strict?.site_class ?? null
      const ours = got.flags.find((f) => f.i === s.i)?.siteClass ?? null
      if (expected !== ours) {
        failures.push(`${c.id}: strict flag mismatch at ${s.i}: got ${ours}, expected ${expected}`)
      }
      for (const [cls, v] of Object.entries<any>(s.classes || {})) {
        checkedSites++
        // Verify fused from LLRs within the published tolerance.
        const a = (cal.contexts[c.context]?.fusion?.a?.[cls] ?? cal.contexts[c.context]?.fusion?.a?.default ?? 0.5)
        const fused = a * v.llr_log_probs + (1 - a) * v.llr_inter1
        if (Math.abs(fused - v.fused) > tol.llr) {
          failures.push(`${c.id}: vector self-check failed at ${s.i}/${cls}`)
        }
      }
    }
    if (c.must_flag?.strict?.length) {
      for (const [i, cls] of c.must_flag.strict) {
        if (!got.flags.some((f) => f.i === i && f.siteClass === cls)) {
          failures.push(`${c.id}: must_flag missing [${i}, ${cls}]`)
        }
      }
    }
    if (c.words) {
      checkedWords += c.words.length
      for (const w of c.words) {
        const ours = got.words[w.word]
        if (!ours) { failures.push(`${c.id}: missing word readout ${w.word}`); continue }
        for (const [preset, expected] of Object.entries<any>(w.flagged || {})) {
          const expectedFlag = Array.isArray(expected) ? expected.length > 0 : !!expected
          if (preset === "strict" && expectedFlag !== ours.flagged) {
            failures.push(`${c.id}: word ${w.word} strict flag mismatch: got ${ours.flagged}, expected ${expectedFlag}`)
          }
        }
        if (typeof w.fused === "number" && Math.abs(w.fused - ours.fused) > tol.llr * 20) {
          failures.push(`${c.id}: word ${w.word} fused ${ours.fused.toFixed(4)} vs ${w.fused.toFixed(4)}`)
        }
      }
    }
  }

  console.log(`Checked ${cases.length} cases, ${checkedSites} site classes, ${checkedFlags} flags, ${checkedWords} word readouts`)
  if (failures.length) {
    console.error(`${failures.length} mismatches (first 30):`)
    for (const f of failures.slice(0, 30)) console.error(" -", f)
    process.exit(1)
  }
  console.log("All published vector checks passed.")
}

main().catch((e) => { console.error(e); process.exit(1) })

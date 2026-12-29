// Unit fixtures for parsing `model.calibration` shapes:
//  - live web SDK wrapper: { sha256, json: <object>, text: "...", contexts: ["c16_l64", ...] }
//  - wrapper whose json is a JSON string
//  - raw calibration object / raw JSON string (Node / vector files)
//  - invalid wrapper whose `contexts` is an array and has no threshold object
// Optional args: vector JSON files whose embedded calibration is also parsed.
// Run: npx tsx scripts/check-quranlab-calibration.ts [vector.json ...]

import { readFileSync } from "node:fs"
import { parseQuranLabCalibration } from "../src/lib/quranlab-calibration"

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`)
}

const MINIMAL_CAL = {
  format: "quranlab-calibration/1",
  default_context: "c16_l64",
  default_preset: "balanced",
  classes: ["vowel_sub", "cons_sub"],
  contexts: {
    c16_l64: {
      fusion: { a: { default: 0.5 }, clip: [-30, 30] },
      sites: {
        vowel_sub: { status: "validated", thresholds: { strict: 5, balanced: 4 } },
        cons_sub: { status: "validated", thresholds: { strict: 6, balanced: 5 } },
      },
      word: {
        status: "validated",
        default_preset: "general",
        floor: 2,
        presets: { strict: { tau: 7 }, general: { tau: 5.5 }, beginner: { tau: 4 } },
      },
    },
    c16_l128: {
      fusion: { a: { default: 0.5 }, clip: [-30, 30] },
      sites: {
        vowel_sub: { status: "validated", thresholds: { strict: 7, balanced: 6 } },
        cons_sub: { status: "validated", thresholds: { strict: 8, balanced: 7 } },
      },
    },
  },
}

function check(label: string, cal: unknown, expectedContext: string, preferred?: string) {
  const got = parseQuranLabCalibration(cal, preferred)
  assert(!!got, `${label}: expected a parsed calibration`)
  assert(got!.context === expectedContext, `${label}: context ${got!.context} != ${expectedContext}`)
  assert(!!got!.calibration.contexts?.[got!.context]?.sites, `${label}: parsed threshold contexts missing`)
  return got!
}

const raw = check("raw object", MINIMAL_CAL, "c16_l64")
assert(!!raw.calibration.contexts.c16_l64.word, "raw object: word block kept")

check(
  "live wrapper (json object, contexts array)",
  {
    format: "quranlab-calibration/1",
    sha256: "deadbeef",
    text: JSON.stringify(MINIMAL_CAL),
    json: MINIMAL_CAL,
    contexts: Object.keys(MINIMAL_CAL.contexts),
    context: () => "c16_l64",
  },
  "c16_l64",
)

check(
  "wrapper (json string, contexts array)",
  { sha256: "deadbeef", json: JSON.stringify(MINIMAL_CAL), contexts: ["c16_l64", "c16_l128"] },
  "c16_l64",
)

check("wrapper (text only)", { text: JSON.stringify(MINIMAL_CAL), contexts: ["c16_l64"] }, "c16_l64")
check("raw JSON string", JSON.stringify(MINIMAL_CAL), "c16_l64")
check("preferred context available", MINIMAL_CAL, "c16_l128", "c16_l128")
check("preferred context missing falls back", MINIMAL_CAL, "c16_l64", "c32_l128")

// The wrapper's `contexts` array must never be mistaken for threshold contexts.
assert(parseQuranLabCalibration({ contexts: ["c16_l64"], json: null }) === null, "invalid wrapper must parse to null")
assert(parseQuranLabCalibration({ json: { contexts: ["c16_l64"] } }) === null, "array contexts is not a calibration")
assert(parseQuranLabCalibration(null) === null, "null calibration")
assert(parseQuranLabCalibration("not json") === null, "bad JSON string")
assert(parseQuranLabCalibration({ contexts: {} }) === null, "empty contexts")

for (const file of process.argv.slice(2)) {
  const data = JSON.parse(readFileSync(file, "utf8"))
  const cal = data.calibration
  const embedded = parseQuranLabCalibration(cal)
  assert(embedded && embedded.calibration.contexts?.[embedded.context]?.sites, `${file}: embedded calibration failed`)
  const wrapper = parseQuranLabCalibration({
    sha256: "fixture",
    json: typeof cal === "string" ? JSON.parse(cal) : cal,
    contexts: Object.keys(embedded!.calibration.contexts),
  })
  assert(wrapper && wrapper.context === embedded!.context, `${file}: wrapper shape failed`)
  console.log(`${file}: parsed context ${embedded!.context} (${Object.keys(embedded!.calibration.contexts).length} contexts)`)
}

console.log("Quran Lab calibration parser fixtures passed.")

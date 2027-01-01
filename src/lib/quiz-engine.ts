// Qareen — quiz engine (SERVER-ONLY).
// Every Arabic question and answer option is derived from the verified corpus
// cache; nothing is invented at generation time. Spoken recitation questions
// supply the canonical ayah text to the client's word-by-word tally checker;
// transcription/alignment happens in recite-check.ts, never here.
import { getCorpus, getSurahAyat, getSurahMeta } from "@/lib/corpus"
import { ayahWords, shuffle, splitForCompletion, rng, normalizeArabic, BISMILLAH_UTHMANI } from "@/lib/arabic"
import { firstArabicLetter, hiddenWordIndices, scrambleWordOrder } from "@/lib/hifz-drills"
import { MIXED_KINDS } from "@/lib/exercise-catalog"

export type QuizKind =
  | "completeAyah" | "nextWord" | "nextAyah" | "previousAyah" | "continuePassage"
  | "missingWord" | "arrangeWords" | "arrangeAyat" | "identifySurah" | "identifyJuz"
  | "listening" | "tajweed" | "translationMatch" | "dailyReview" | "reciteAyah"
  | "scrabble" | "hideWords" | "recall"

export type QuizQuestion = {
  id: string
  kind: QuizKind
  surahId: number
  ayahNumber: number
  prompt: Record<string, unknown> // rendered per kind by the client
  choices: string[]
  correctIndex?: number // absent for arrange kinds (correctOrder is used)
  correctOrder?: number[] // for arrange kinds: indices of `choices` in correct sequence
  hint: string
  explanation: string
  audioRef?: { surahId: number; ayahNumber: number }
}

export type GenerateOptions = {
  kind: QuizKind | "mixed"
  scope: "all" | `surah:${number}` | `juz:${number}` | `range:${number}:${number}` | "review"
  difficulty: "beginner" | "intermediate" | "advanced"
  count: number
  guest?: boolean
}

const GUEST_SURAH_POOL = [1, 112, 113, 114]
const GUEST_EXTRA: [number, number][] = [[2, 255], [2, 256], [2, 257]]

let uid = 0
function qid(kind: string): string {
  uid += 1
  return `q_${Date.now().toString(36)}_${uid}_${Math.floor(Math.random() * 1e6).toString(36)}`
}

type Candidate = { surahId: number; ayahNumber: number; words: string[]; text: string; translation: string; juz: number; globalNumber: number }

function difficultyMaxWords(difficulty: GenerateOptions["difficulty"]): number {
  return difficulty === "beginner" ? 12 : difficulty === "intermediate" ? 22 : 400
}

function isScoped(scope: GenerateOptions["scope"]): boolean {
  return scope.startsWith("surah:") || scope.startsWith("juz:") || scope.startsWith("range:")
}

async function poolFor(opts: GenerateOptions): Promise<Candidate[]> {
  const corpus = await getCorpus()
  let list: Candidate[]
  if (opts.scope.startsWith("surah:")) {
    list = (await getSurahAyat(Number(opts.scope.slice(6)))).map(toCandidate)
  } else if (opts.scope.startsWith("range:")) {
    const [, fromRaw, toRaw] = opts.scope.split(":")
    const from = Math.min(114, Math.max(1, Number(fromRaw) || 1))
    const to = Math.min(114, Math.max(from, Number(toRaw) || from))
    list = corpus.filter((c) => c.surahId >= from && c.surahId <= to).map(toCandidate)
  } else if (opts.scope.startsWith("juz:")) {
    const juz = Number(opts.scope.slice(4))
    list = corpus.filter((c) => c.juz === juz).map(toCandidate)
  } else {
    list = corpus.map(toCandidate)
  }
  const maxWords = difficultyMaxWords(opts.difficulty)
  list = list.filter((c) => c.words.length > 0 && c.words.length <= maxWords)
  if (opts.difficulty === "beginner") {
    // for explicit scope requests, keep scope but still prefer shorter ayat
    const scoped = isScoped(opts.scope)
    if (!scoped) list = list.filter((c) => c.surahId >= 78 || c.words.length <= 12)
  }
  if (opts.guest) {
    const scoped = isScoped(opts.scope)
    if (!scoped) {
      // broad guest quiz: use a friendly default pool
      const extra = GUEST_EXTRA.map(([s, a]) => corpus.filter((c) => c.surahId === s && c.ayahNumber === a)).flat()
      list = [...GUEST_SURAH_POOL.flatMap((s) => corpus.filter((c) => c.surahId === s)), ...extra].map(toCandidate)
      // re-apply difficulty cap for the default pool
      list = list.filter((c) => c.words.length > 0 && c.words.length <= maxWords)
      if (opts.difficulty === "beginner") list = list.filter((c) => c.surahId >= 78 || c.words.length <= 12)
    }
    // scoped guest quiz: honor the requested scope (bugfix: do not override with default pool)
  }
  return list
}

function toCandidate(c: { surahId: number; ayahNumber: number; words: string[]; uthmani: string; translation: string; juz: number; globalNumber: number }): Candidate {
  return { surahId: c.surahId, ayahNumber: c.ayahNumber, words: c.words, text: c.uthmani, translation: c.translation, juz: c.juz, globalNumber: c.globalNumber }
}

function stripBismillahForDisplay(text: string): string {
  return text.startsWith(BISMILLAH_UTHMANI + " ") ? text.slice(BISMILLAH_UTHMANI.length + 1) : text
}

function distinctWords(pool: Candidate[], exclude: string[], rand: () => number, n: number): string[] {
  const seen = new Set(exclude.map((w) => normalizeArabic(w)))
  const out: string[] = []
  const all = pool
  for (let i = 0; i < 200 && out.length < n; i++) {
    const c = all[Math.floor(rand() * all.length)]
    if (!c) break
    const w = c.words[Math.floor(rand() * c.words.length)]
    const nw = normalizeArabic(w)
    if (w && nw && !seen.has(nw)) {
      seen.add(nw)
      out.push(w)
    }
  }
  return out
}

export async function generateQuiz(opts: GenerateOptions): Promise<QuizQuestion[]> {
  const rand = rng(Math.floor(Math.random() * 2 ** 31))
  let pool = await poolFor(opts)
  if (pool.length < 4) return []
  // wide pool: distractors may draw from a broader verified corpus when the
  // scoped pool is tiny (e.g. a 4-ayah surah), keeping questions answerable
  let wide = pool
  if (pool.length < 40) {
    const corpus = await getCorpus()
    const maxWords = difficultyMaxWords(opts.difficulty)
    wide = corpus.filter((c) => c.words.length > 0 && c.words.length <= Math.max(maxWords, 25)).map(toCandidate)
  }
  // keep the pool varied: shuffle then iterate
  pool = shuffle(pool, rand)
  wide = shuffle(wide, rand)
  const count = Math.max(1, Math.min(20, opts.count))
  const questions: QuizQuestion[] = []
  const kinds: QuizKind[] =
    opts.kind === "mixed"
      ? [...MIXED_KINDS]
      : [opts.kind as QuizKind]

  let poolIdx = 0
  let guard = 0
  const offset = Math.floor(rand() * kinds.length)
  while (questions.length < count && guard < count * 24) {
    // Advance the cycle only after a question is produced, so a full mixed
    // round truly covers every scorable exercise type in turn.
    const kind = kinds[(questions.length + offset) % kinds.length]
    const c = pool[poolIdx % pool.length]
    poolIdx += 1
    guard += 1
    const q = await buildQuestion(kind, c, wide, opts, rand)
    if (q) questions.push(q)
  }
  return questions
}

async function buildQuestion(
  kind: QuizKind,
  c: Candidate,
  pool: Candidate[],
  opts: GenerateOptions,
  rand: () => number,
): Promise<QuizQuestion | null> {
  const corpus = await getCorpus()
  const meta = (await getSurahMeta()) ?? []
  const surah = meta.find((m) => m.id === c.surahId)
  const ref = `${surah?.nameEnglish ?? c.surahId} ${c.surahId}:${c.ayahNumber}`
  const displayText = stripBismillahForDisplay(c.text)

  switch (kind) {
    case "completeAyah": {
      const split = splitForCompletion(displayText)
      if (!split) return null
      const others = pool.filter((p) => p !== c).slice(0, 40)
      const distractors: string[] = []
      for (const o of others) {
        const os = splitForCompletion(stripBismillahForDisplay(o.text))
        if (os && normalizeArabic(os.tail) !== normalizeArabic(split.tail) && !distractors.some((d) => normalizeArabic(d) === normalizeArabic(os.tail))) {
          distractors.push(os.tail)
        }
        if (distractors.length >= 3) break
      }
      if (distractors.length < 3) return null
      const choices = shuffle([split.tail, ...distractors], rand)
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { head: split.head, ref, direction: "rtl" },
        choices, correctIndex: choices.indexOf(split.tail),
        hint: "The continuation is from the same ayah — listen to it once and let the rhythm guide you.",
        explanation: `${ref} continues: ${split.tail}`,
      }
    }
    case "nextWord":
    case "missingWord": {
      if (c.words.length < 4) return null
      const hideIdx = kind === "nextWord" ? Math.min(1 + Math.floor(rand() * (c.words.length - 1)), c.words.length - 1) : Math.floor(rand() * c.words.length)
      const answer = c.words[hideIdx]
      const distractors = distinctWords(pool, [answer], rand, 3)
      if (distractors.length < 3) return null
      const shown = [...c.words]
      shown[hideIdx] = "……"
      const choices = shuffle([answer, ...distractors], rand)
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { text: shown.join(" "), ref, hideIdx, direction: "rtl" },
        choices, correctIndex: choices.indexOf(answer),
        hint: kind === "nextWord" ? "Read the words before the gap aloud — the flow suggests the next word." : "Which word belongs in the blank?",
        explanation: `In ${ref}, the word is: ${answer}`,
      }
    }
    case "hideWords":
    case "recall": {
      if (c.words.length < 4) return null
      const target = Math.floor(rand() * c.words.length)
      const answer = c.words[target]
      const distractors = distinctWords(pool, [answer], rand, 3)
      if (distractors.length < 3) return null
      const choices = shuffle([answer, ...distractors], rand)
      let shown: string[]
      if (kind === "hideWords") {
        const hidden = new Set(hiddenWordIndices(c.words.length, 50))
        hidden.add(target)
        shown = c.words.map((w, i) => (i === target || hidden.has(i) ? "……" : w))
      } else {
        shown = c.words.map((w, i) => (i === target ? "……" : firstArabicLetter(w) + "…"))
      }
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { text: shown.join(" "), ref, hideIdx: target, direction: "rtl" },
        choices, correctIndex: choices.indexOf(answer),
        hint: kind === "hideWords"
          ? "Several words are hidden — recover the missing one from the flow of the ayah."
          : "Only first letters remain — use the rhythm of the ayah to recall the word.",
        explanation: `In ${ref}, the word is: ${answer}`,
      }
    }
    case "nextAyah":
    case "continuePassage": {
      const next = corpus.find((x) => x.surahId === c.surahId && x.ayahNumber === c.ayahNumber + 1)
      if (!next) return null
      const distractPool = pool.filter((p) => p.globalNumber !== next.globalNumber && p.globalNumber !== c.globalNumber)
      const distractors = shuffle(distractPool, rand).slice(0, 30).map((p) => stripBismillahForDisplay(p.text).slice(0, 80))
      const correctTail = stripBismillahForDisplay(next.uthmani).slice(0, 80)
      if (distractors.length < 3 || distractors.some((d) => normalizeArabic(d) === normalizeArabic(correctTail))) return null
      const choices = shuffle([correctTail, ...distractors.slice(0, 3)], rand)
      const passage = kind === "continuePassage" ? corpus.filter((x) => x.surahId === c.surahId && x.ayahNumber >= c.ayahNumber - 1 && x.ayahNumber <= c.ayahNumber) : []
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: {
          text: displayText, ref, direction: "rtl",
          passage: passage.map((p) => stripBismillahForDisplay(p.uthmani)),
        },
        choices, correctIndex: choices.indexOf(correctTail),
        hint: "Think of what you recite right after this verse.",
        explanation: `${surah?.nameEnglish} ${c.surahId}:${c.ayahNumber + 1} follows.`,
        audioRef: { surahId: c.surahId, ayahNumber: c.ayahNumber },
      }
    }
    case "previousAyah": {
      if (c.ayahNumber <= 1) return null
      const prev = corpus.find((x) => x.surahId === c.surahId && x.ayahNumber === c.ayahNumber - 1)
      if (!prev) return null
      const distractPool = pool.filter((p) => p.globalNumber !== prev.globalNumber && p.globalNumber !== c.globalNumber)
      const correctTail = stripBismillahForDisplay(prev.uthmani).slice(0, 80)
      const distractors = shuffle(distractPool, rand).slice(0, 30).map((p) => stripBismillahForDisplay(p.text).slice(0, 80)).filter((d) => normalizeArabic(d) !== normalizeArabic(correctTail))
      if (distractors.length < 3) return null
      const choices = shuffle([correctTail, ...distractors.slice(0, 3)], rand)
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { text: displayText, ref, direction: "rtl" },
        choices, correctIndex: choices.indexOf(correctTail),
        hint: "Which verse comes immediately before this one?",
        explanation: `${surah?.nameEnglish} ${c.surahId}:${c.ayahNumber - 1} precedes it.`,
        audioRef: { surahId: c.surahId, ayahNumber: c.ayahNumber },
      }
    }
    case "arrangeWords":
    case "scrabble": {
      const words = kind === "scrabble" ? c.words : (c.words.length <= 8 ? c.words : c.words.slice(0, 8))
      if (words.length < 3) return null
      const { choices: order, correctOrder } = scrambleWordOrder(words.length, Math.floor(rand() * 2 ** 31))
      const choices = order.map((i) => words[i])
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: {
          ref, direction: "rtl",
          exerciseLabel: kind === "scrabble"
            ? "Scrabble — tap the scrambled words in the correct order."
            : "Exercise — the verified text remains the reference, always.",
        },
        choices, correctOrder,
        hint: "Remember how the verse flows when recited aloud.",
        explanation: `The correct order from ${ref}: ${words.join(" ")}`,
        audioRef: { surahId: c.surahId, ayahNumber: c.ayahNumber },
      }
    }
    case "arrangeAyat": {
      if (c.ayahNumber + 2 > (surah?.ayahCount ?? 0)) return null
      const corpusList = corpus.filter((x) => x.surahId === c.surahId && x.ayahNumber >= c.ayahNumber && x.ayahNumber < c.ayahNumber + 3)
      if (corpusList.length < 3) return null
      const texts = corpusList.map((x) => stripBismillahForDisplay(x.uthmani))
      const { choices: order, correctOrder } = scrambleWordOrder(texts.length, Math.floor(rand() * 2 ** 31))
      const choices = order.map((i) => texts[i])
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { ref, direction: "rtl", exerciseLabel: "Exercise — restore the recitation sequence." },
        choices, correctOrder,
        hint: "Recite the passage from memory, then place the verses.",
        explanation: `The sequence from ${ref} has been restored.`,
      }
    }
    case "identifySurah": {
      const correct = surah?.nameEnglish ?? ""
      const distractors = shuffle(meta.filter((m) => m.id !== c.surahId), rand).slice(0, 3).map((m) => m.nameEnglish)
      const choices = shuffle([correct, ...distractors], rand)
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { text: displayText.slice(0, 90), direction: "rtl", question: "Which surah is this verse from?" },
        choices, correctIndex: choices.indexOf(correct),
        hint: "Some surahs open with unique letters or themes you may recognize.",
        explanation: `This verse is from ${surah?.nameEnglish} (${surah?.nameTranslation}), ${ref}.`,
      }
    }
    case "identifyJuz": {
      const correct = String(c.juz)
      const candidates = [c.juz - 1, c.juz + 1, c.juz - 2, c.juz + 2, c.juz - 3, c.juz + 3].filter((j) => j >= 1 && j <= 30 && j !== c.juz)
      const distractNums = shuffle(candidates, rand).slice(0, 3).map(String)
      if (distractNums.length < 3) {
        // edge juz: widen numeric neighbors
        const extra = [1, 2, 15, 20, 25, 29, 30].filter((j) => j !== c.juz && !distractNums.includes(String(j)))
        distractNums.push(...shuffle(extra, rand).slice(0, 3 - distractNums.length).map(String))
      }
      if (distractNums.length < 3) return null
      const choices = shuffle([correct, ...distractNums], rand)
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { text: displayText.slice(0, 90), direction: "rtl", question: "Which juz' (part) of the Qur'an contains this verse?" },
        choices, correctIndex: choices.indexOf(correct),
        hint: "Juz' boundaries follow the 30-part division of the muṣḥaf.",
        explanation: `${ref} is in juz' ${c.juz}.`,
      }
    }
    case "listening": {
      if (c.words.length > 10) return null
      const next = corpus.find((x) => x.surahId === c.surahId && x.ayahNumber === c.ayahNumber + 1)
      if (!next) return null
      const correctTail = stripBismillahForDisplay(next.uthmani).slice(0, 80)
      const distractors = shuffle(pool.filter((p) => p.globalNumber !== next.globalNumber && p.globalNumber !== c.globalNumber), rand)
        .slice(0, 30).map((p) => stripBismillahForDisplay(p.text).slice(0, 80)).filter((d) => normalizeArabic(d) !== normalizeArabic(correctTail))
      if (distractors.length < 3) return null
      const choices = shuffle([correctTail, ...distractors.slice(0, 3)], rand)
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { ref, direction: "rtl", question: "Listen to the recitation, then choose the verse that follows it." },
        choices, correctIndex: choices.indexOf(correctTail),
        hint: "You may replay the audio as many times as you need.",
        explanation: `After ${ref} comes ${c.surahId}:${c.ayahNumber + 1}.`,
        audioRef: { surahId: c.surahId, ayahNumber: c.ayahNumber },
      }
    }
    case "reciteAyah": {
      if (!displayText.trim()) return null
      return {
        id: `recite-${c.surahId}-${c.ayahNumber}-${Math.floor(rand() * 1e9).toString(36)}`,
        kind,
        surahId: c.surahId,
        ayahNumber: c.ayahNumber,
        prompt: {
          question: `Recite ${ref} from memory — your words appear live in Arabic, then the ayah is revealed and compared word by word. Full tally needed ✅.`,
          text: displayText,
          words: displayText.split(/\s+/).filter(Boolean),
          recite: true,
        },
        choices: [],
        correctIndex: 0,
        hint: "Listen to the reference recitation first, then recite from memory without looking at the verse.",
        explanation: `Your recitation is compared with the verified Uthmani text of ${ref} — green = correct, red = misread, amber = skipped.`,
      }
    }
    case "translationMatch": {
      if (!c.text || c.words.length < 3) return null
      const distractors = shuffle(pool.filter((p) => p.globalNumber !== c.globalNumber && p.translation && p.translation !== c.translation), rand)
        .slice(0, 20).map((p) => p.translation).filter((t) => t && t !== c.translation)
      if (distractors.length < 3) return null
      const choices = shuffle([c.translation, ...distractors.slice(0, 3)], rand)
      return {
        id: qid(kind), kind, surahId: c.surahId, ayahNumber: c.ayahNumber,
        prompt: { text: displayText, ref, direction: "rtl", question: "Which translation matches this verse? (Saheeh International)" },
        choices, correctIndex: choices.indexOf(c.translation),
        hint: "Match the key names and imagery, not just single words.",
        explanation: `${ref}: “${c.translation.slice(0, 140)}”`,
      }
    }
    case "tajweed":
    case "dailyReview": {
      if (kind === "tajweed") return await tajweedQuestion(rand)
      // dailyReview is composed by the route from personal hifz data
      return null
    }
    default:
      return null
  }
}

async function tajweedQuestion(rand: () => number): Promise<QuizQuestion | null> {
  const { db } = await import("@/lib/db")
  const lessons = await db.tajweedLesson.findMany({ where: { isPublished: true }, select: { id: true, contentJson: true, title: true } })
  const questions: QuizQuestion[] = []
  for (const l of lessons as unknown as { id: string; contentJson: string; title: string }[]) {
    try {
      const content = JSON.parse(l.contentJson) as { assessment?: { question: string; options: string[]; correctIndex: number; explanation: string }[] }
      for (const a of content.assessment ?? []) {
        if (a.options.length >= 3 && a.correctIndex >= 0 && a.correctIndex < a.options.length) {
          questions.push({
            id: qid("tajweed"), kind: "tajweed", surahId: 0, ayahNumber: 0,
            prompt: { question: a.question, source: l.title },
            choices: a.options, correctIndex: a.correctIndex,
            hint: "Recall the rule's definition and its signature sound.",
            explanation: a.explanation,
          })
        }
      }
    } catch { /* skip malformed lesson */ }
  }
  if (!questions.length) return null
  return questions[Math.floor(rand() * questions.length)]
}

/** Daily review quiz: questions from the learner's own hifz passages. */
export async function generateDailyReview(userId: string, count = 8): Promise<{ questions: QuizQuestion[]; source: string }> {
  const { db } = await import("@/lib/db")
  const passages = await db.hifzPassage.findMany({ where: { userId }, orderBy: { dueDate: "asc" }, take: 12 })
  const corpus = await getCorpus()
  const rand = rng(Math.floor(Math.random() * 2 ** 31))
  const questions: QuizQuestion[] = []
  if (!passages.length) {
    const starter = [1, 112, 113, 114].flatMap((s) => corpus.filter((c) => c.surahId === s))
    for (let i = 0; i < Math.min(count, 6); i++) {
      const c = starter[Math.floor(rand() * starter.length)]
      const q = await buildQuestion(i % 2 === 0 ? "nextWord" : "completeAyah", toCandidate(c), starter.map(toCandidate), { kind: "mixed", scope: "all", difficulty: "beginner", count, guest: true }, rand)
      if (q) questions.push(q)
    }
    return { questions, source: "starter (no hifz passages yet — a gentle warm-up from short surahs)" }
  }
  const cand = passages.flatMap((p) => corpus.filter((c) => c.surahId === p.surahId && c.ayahNumber >= p.fromAyah && c.ayahNumber <= p.toAyah)).map(toCandidate)
  let guard = 0
  while (questions.length < count && guard < count * 10) {
    guard += 1
    const c = cand[Math.floor(rand() * cand.length)]
    if (!c) break
    const kinds: QuizKind[] = ["nextWord", "completeAyah", "missingWord", "nextAyah", "arrangeWords", "scrabble", "hideWords", "recall"]
    const q = await buildQuestion(kinds[questions.length % kinds.length], c, cand, { kind: "mixed", scope: "all", difficulty: "intermediate", count, guest: false }, rand)
    if (q) questions.push(q)
  }
  return { questions, source: "your own hifz passages" }
}

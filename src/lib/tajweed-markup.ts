// Tajweed markup engine — parses the alquran.cloud "quran-tajweed" edition
// (Tajweed Company / Dar Al-Maarifah colour mushaf markup, Hafs 'an 'Asim)
// into ordered segments, and exposes the rule catalogue used by the reader.
//
// Markup grammar (observed across all 6,236 ayat):
//   [X:NNNN[marked arabic]      — rule X over some letters (outer '[' stays open)
//   :NNNN[ٱ]                    — bare form = Hamzat al-Wasl
//   Rules may nest: [o[ُوٓ[s[اْ]ۚ]  — innermost rule wins for colour.
// A stack parser therefore reconstructs the visible text exactly.

import { BISMILLAH_UTHMANI } from './arabic'

export type TajweedRule =
  | 'h' | 's' | 'l' | 'n' | 'p' | 'o' | 'm' | 'q'
  | 'c' | 'f' | 'i' | 'a' | 'u' | 'w' | 'b' | 'd' | 'g'

export type TajweedSegment = {
  text: string
  rule: TajweedRule | null
}

export type TajweedRuleInfo = {
  code: TajweedRule
  key: string // stable key for CSS var / analytics
  name: string
  nameArabic: string
  colorVar: string // CSS custom property
  family: 'silent' | 'madd' | 'nasal' | 'merge' | 'echo'
  short: string // one-line summary
  detail: string // full explanation shown in the rule sheet
  example: string // Arabic example word
  exampleHint: string
}

export const TAJWEED_RULES: Record<TajweedRule, TajweedRuleInfo> = {
  h: {
    code: 'h', key: 'ham-wasl', name: 'Hamzat al-Wasl', nameArabic: 'هَمْزَةُ الوَصْل',
    colorVar: '--tj-h', family: 'silent',
    short: 'Connecting hamza (ٱ) — silent unless you start from it.',
    detail: 'The alif with the small ṣād (ٱ) is a connecting hamza. When the word is joined to the word before it, you skip this hamza completely; you pronounce it only when you begin recitation from that word. In this mushaf it is marked in grey so you never stop on it mid-flow.',
    example: 'وَٱتَّقُواْ', exampleHint: 'wa-ttaqū — the ٱ is skipped in the flow of recitation.',
  },
  s: {
    code: 's', key: 'silent', name: 'Silent letter', nameArabic: 'حَرْفٌ لَا يُنْطَق',
    colorVar: '--tj-s', family: 'silent',
    short: 'A written letter that is not pronounced.',
    detail: 'These letters appear in the Uthmani script but are not read: the small waw (ۥ) and small yah (ۦ), the alif written after a final waw or yah when stopping (كَفَرُواْ → kafarū), and similar orthographic letters. Read the word as if the grey letter were not there.',
    example: 'ءَامَنُو[s?]', exampleHint: 'Read "āmanū" — the final alif is silent when continuing.',
  },
  l: {
    code: 'l', key: 'lam-shamsiyyah', name: 'Lam Shamsiyyah', nameArabic: 'اللَّامُ الشَّمْسِيَّة',
    colorVar: '--tj-l', family: 'silent',
    short: 'The lam of «al» melts into the next sun letter.',
    detail: 'When «ال» is followed by a sun letter (like ن، ل، س، ر، ت…), the lam is not pronounced: it is fully merged into the next letter, which is read doubled with a shaddah. One clean sound, no ghunnah.',
    example: 'ٱلشَّمْس', exampleHint: 'ash-shams — not "al-shams".',
  },
  n: {
    code: 'n', key: 'madd-normal', name: 'Madd Ṭabī\'ī (natural)', nameArabic: 'مَدّ طَبِيعِي',
    colorVar: '--tj-n', family: 'madd',
    short: 'Natural prolongation — hold for 2 counts.',
    detail: 'A madd letter (alif after fathah, yah after kasrah, waw after dammah — including the dagger alif ـٰ) with neither hamz nor sukoon after it. Stretch exactly 2 harakāt — not more, not less.',
    example: 'ٱلرَّحْمَـٰنِ', exampleHint: 'ar-Raḥmān — hold the ā for 2 counts.',
  },
  p: {
    code: 'p', key: 'madd-permissible', name: 'Madd Ja\'iz (permissible)', nameArabic: 'مَدّ جَائِز',
    colorVar: '--tj-p', family: 'madd',
    short: 'Permissible prolongation — 2, 4 or 6 counts.',
    detail: 'A madd letter followed by a hamz or sukoon in a separate word, or the madd of ṣalā-type words: the reciter may hold 2, 4 or 6 counts consistently. The colour reminds you the length is a choice, not fixed.',
    example: 'نَسْتَعِينُ', exampleHint: 'nasta\'īn — hold the ī 2, 4 or 6 counts.',
  },
  o: {
    code: 'o', key: 'madd-obligatory', name: 'Madd Wājib (obligatory)', nameArabic: 'مَدّ وَاجِب',
    colorVar: '--tj-o', family: 'madd',
    short: 'Obligatory prolongation — about 4–5 counts.',
    detail: 'A madd meeting a hamz in the same word, or the madd of aṣ-ṣalāh-type words: the prolongation of 4–5 counts is obligatory in the way of Hafs. Never shorten it.',
    example: 'سَوَاءٌ', exampleHint: 'sawā\' — hold ~4–5 counts before the hamz.',
  },
  m: {
    code: 'm', key: 'madd-necessary', name: 'Madd Lāzim (necessary)', nameArabic: 'مَدّ لَازِم',
    colorVar: '--tj-m', family: 'madd',
    short: 'Necessary prolongation — exactly 6 counts.',
    detail: 'A madd letter followed by a permanent sukoon or shaddah inside one word (like the letters at the start of some surahs — الم — or آلْآن): hold a full 6 counts. This is the longest obligatory madd.',
    example: 'ٱلْم', exampleHint: 'Alif-Lām-Mīm — the maddah over the letter gives 6 counts.',
  },
  q: {
    code: 'q', key: 'qalqalah', name: 'Qalqalah', nameArabic: 'قَلْقَلَة',
    colorVar: '--tj-q', family: 'echo',
    short: 'Echoing pulse on ق ط ب ج د with sukoon.',
    detail: 'The letters of the phrase قُطْبُ جَدٍ (ق ط ب ج د) carrying sukoon (or shaddah) are pronounced with a small echoing bounce — a distinct pulse, not a vowel. Stronger when stopping on the letter (sughra → kubra).',
    example: 'قُلْ', exampleHint: 'qul — feel the small echo on the qāf.',
  },
  c: {
    code: 'c', key: 'ikhfa-shafawi', name: 'Ikhfa\' Shafawi', nameArabic: 'إِخْفَاء شَفَوِي',
    colorVar: '--tj-c', family: 'nasal',
    short: 'Meem sakin before م or ب — hide with ghunnah.',
    detail: 'A meem with sukoon followed by م or ب: the meem is hidden (ikhfa\') and read with a clear ghunnah of 2 counts, lips lightly together. Called "shafawi" because it happens at the lips.',
    example: 'تَرْمِيهِم بِحِجَارَةٍ', exampleHint: 'tar-mī-him bi-… — nasalise the meem into the bā\'.',
  },
  f: {
    code: 'f', key: 'ikhfa', name: 'Ikhfa\'', nameArabic: 'إِخْفَاء',
    colorVar: '--tj-f', family: 'nasal',
    short: 'Noon sakin / tanwin hidden before the 15 ikhfa letters.',
    detail: 'Noon sakin or tanwin followed by any of the 15 ikhfa letters (ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك): the noon disappears into a ghunnah of about 2 counts with the tongue positioned for the next letter — a smooth "hidden" sound.',
    example: 'مِن ذَهَبٍ', exampleHint: 'min dhahab — the n slides into a nasal dh.',
  },
  i: {
    code: 'i', key: 'iqlab', name: 'Iqlab', nameArabic: 'إِقْلَاب',
    colorVar: '--tj-i', family: 'nasal',
    short: 'Noon sakin / tanwin before ب — flip into a meem.',
    detail: 'Noon sakin or tanwin followed by ب: the noon is converted (iqlab = "turning") into a meem with ghunnah of 2 counts. In the mushaf a small meem is written over the noon.',
    example: 'مِن بَعْدِ', exampleHint: 'mim ba\'d — say it as if written مِيم بَعْدِ.',
  },
  a: {
    code: 'a', key: 'idgham-ghunnah', name: 'Idgham with Ghunnah', nameArabic: 'إِدْغَام بِغُنَّة',
    colorVar: '--tj-a', family: 'merge',
    short: 'Noon sakin / tanwin merges into ي ن م و with ghunnah.',
    detail: 'Noon sakin or tanwin followed by ي، ن، م، و: the noon merges fully into the next letter and the sound keeps a nasal ghunnah of 2 counts. This is why tanwin words flow so smoothly into the next word.',
    example: 'مَن يَقُولُ', exampleHint: 'may-yaqūl — complete merge with nasalisation.',
  },
  u: {
    code: 'u', key: 'idgham-bila-ghunnah', name: 'Idgham without Ghunnah', nameArabic: 'إِدْغَام بِغَيْرِ غُنَّة',
    colorVar: '--tj-u', family: 'merge',
    short: 'Noon sakin / tanwin merges into ل or ر — no ghunnah.',
    detail: 'Noon sakin or tanwin followed by ل or ر: full merge into the next letter with a clear (non-nasal) sound. لَمْ يَلِدْ وَلَمْ يُولَدْ and رَبٍّ مِن رِّزْقٍ show the flow.',
    example: 'مِن رَّبِّهِمْ', exampleHint: 'mir-rab — clean merge, no nasalisation.',
  },
  w: {
    code: 'w', key: 'idgham-shafawi', name: 'Idgham Shafawi', nameArabic: 'إِدْغَام شَفَوِي',
    colorVar: '--tj-w', family: 'merge',
    short: 'Meem sakin merges into a following م.',
    detail: 'A meem with sukoon followed by م: the first meem merges completely into the second with a ghunnah of 2 counts — the lips close once and stay closed through the nasal sound.',
    example: 'كَم مِن', exampleHint: 'kam-min — one sustained nasal sound.',
  },
  b: {
    code: 'b', key: 'idgham-mutaqaribayn', name: 'Idgham Mutaqāribayn', nameArabic: 'إِدْغَام مُتَقَارِبَيْن',
    colorVar: '--tj-b', family: 'merge',
    short: 'Two close letters merge — like ل into ر.',
    detail: 'When two letters of close articulation meet (ل then ر، and the like), the first merges into the second: قُلْ رَبِّ is read "qur-rab". These merges are rare — treasure them.',
    example: 'قُلْ رَبِّ', exampleHint: 'qur-rabbi — the lam disappears into the rā\'.',
  },
  d: {
    code: 'd', key: 'idgham-mutajanisayn', name: 'Idgham Mutajānisayn', nameArabic: 'إِدْغَام مُتَجَانِسَيْن',
    colorVar: '--tj-d', family: 'merge',
    short: 'Two same-origin letters merge — like د into ت.',
    detail: 'Letters sharing the same makhraj (point of articulation) but differing qualities merge: أَرَ[د] تَّبَيَّنَ is read with the dā\' flowing into the tā\'. Listen for the single smooth consonant.',
    example: 'قَدْ تَّبَيَّنَ', exampleHint: 'qat-tabayyana — د melts into ت.',
  },
  g: {
    code: 'g', key: 'ghunnah', name: 'Ghunnah', nameArabic: 'غُنَّة',
    colorVar: '--tj-g', family: 'nasal',
    short: 'Noon or meem with shaddah — nasalise for 2 counts.',
    detail: 'Every نّ or مّ (noon/meem carrying shaddah) is read with a full ghunnah of about 2 counts — the sound resonates in the nose. This includes the double meem in بِسْمِ رَبِّكَ مُحَمَّدٌ-type words.',
    example: 'إِنَّ', exampleHint: 'inna — hold the nasal sound for 2 counts.',
  },
}

export const TAJWEED_RULE_LIST: TajweedRuleInfo[] = Object.values(TAJWEED_RULES)

const TOK_RULE = /^\[([a-z])(?::\d+)?\[/
const TOK_BARE = /^:(\d+)\[/

type Node = { rule: TajweedRule | null; text: string; kids: Node[] }
type Frame = { rule: TajweedRule | null; lit: string; kids: Node[] }

/**
 * Parse markup into ordered segments (innermost rule wins for colour).
 * Malformed input degrades gracefully: unclosed rules flush their text as plain.
 */
export function parseTajweedMarkup(raw: string): TajweedSegment[] {
  const root: Node = { rule: null, text: '', kids: [] }
  const stack: Frame[] = [{ rule: null, lit: '', kids: root.kids }]
  const flush = (fr: Frame) => {
    if (fr.lit) { fr.kids.push({ text: fr.lit, rule: null, kids: [] }); fr.lit = '' }
  }
  let i = 0
  while (i < raw.length) {
    const top = stack[stack.length - 1]
    const ch = raw[i]
    if (ch === '[') {
      const m = TOK_RULE.exec(raw.slice(i, i + 16))
      if (m) {
        flush(top)
        stack.push({ rule: m[1] as TajweedRule, lit: '', kids: [] })
        i += m[0].length
        continue
      }
      // stray markup bracket (e.g. the alt-form group [ٮٰ] in 32:3):
      // not a rule opener — drop the bracket glyph, keep the content
      i += 1
      continue
    }
    if (ch === ':') {
      const m = TOK_BARE.exec(raw.slice(i, i + 16))
      if (m) {
        flush(top)
        stack.push({ rule: 'h', lit: '', kids: [] }) // bare :N[ٱ] = hamzat al-wasl
        i += m[0].length
        continue
      }
    }
    if (ch === ']') {
      if (stack.length > 1) {
        flush(top)
        const done = stack.pop()!
        // attach the rule node to the enclosing frame at the right position
        stack[stack.length - 1].kids.push({ rule: done.rule, text: '', kids: done.kids })
      }
      // a closer with no open frame is stray markup — drop the glyph
      i += 1
      continue
    }
    top.lit += ch
    i += 1
  }
  while (stack.length > 1) {
    // unclosed rule(s) — degrade gracefully: keep their text, drop the rule
    const fr = stack.pop()!
    if (fr.lit) fr.kids.push({ text: fr.lit, rule: null, kids: [] })
    stack[stack.length - 1].kids.push(...fr.kids)
  }
  flush(stack[0])
  return flatten(root, null)
}

/** Innermost rule wins: children inherit the enclosing rule unless they carry their own. */
function flatten(node: Node, inherited: TajweedRule | null): TajweedSegment[] {
  const out: TajweedSegment[] = []
  for (const k of node.kids) {
    const eff = k.rule ?? inherited
    if (k.kids && k.kids.length) out.push(...flatten(k, eff))
    else out.push({ text: k.text, rule: eff })
  }
  return out
}

/** Plain (unmarked) text of an ayah's markup — for copy/share and bismillah stripping. */
export function segmentsToText(segs: TajweedSegment[]): string {
  return segs.map((s) => s.text).join('')
}

/** Rules present in an ayah with occurrence counts, in first-seen order. */
export function rulesInSegments(segs: TajweedSegment[]): { rule: TajweedRule; count: number }[] {
  const order: TajweedRule[] = []
  const counts = new Map<TajweedRule, number>()
  for (const s of segs) {
    if (!s.rule) continue
    if (!counts.has(s.rule)) order.push(s.rule)
    counts.set(s.rule, (counts.get(s.rule) ?? 0) + 1)
  }
  return order.map((rule) => ({ rule, count: counts.get(rule)! }))
}

/**
 * Drop the embedded bismillah shown before the first ayah of most surahs
 * (mirrors the reader's plain-text strip of the first four words).
 */
export function stripLeadingBismillah(segs: TajweedSegment[]): TajweedSegment[] {
  const words = segmentsToText(segs).trim().split(/\s+/)
  if (words.length < 5) return segs
  // Only strip when the markup actually begins with the Bismillah — some ayat
  // markup omits it, and stripping blindly would drop the first four real words
  // (breaking both the displayed ayah and word-by-word alignment).
  const stripDiacritics = (s: string) => s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u200C]/g, '')
  const bismillahWords = BISMILLAH_UTHMANI.split(' ').map(stripDiacritics)
  const sameStart = bismillahWords.every((w, i) => stripDiacritics(words[i] ?? '') === w)
  if (!sameStart) return segs
  const target = `${words[0]} ${words[1]} ${words[2]} ${words[3]}`
  let seen = ''
  let idx = 0
  for (let i = 0; i < segs.length; i++) {
    const next = seen + segs[i].text
    if (next.includes(target)) {
      const cut = next.indexOf(target) + target.length
      const head = next.slice(0, cut)
      if (i === 0 && head === segs[0].text) {
        // the bismillah ends exactly at this segment — drop it whole
        idx = i + 1
      } else {
        const cloned = [...segs]
        const rest = next.slice(cut)
        cloned[i] = { ...cloned[i], text: rest }
        idx = i
        return cloned.slice(idx).filter((s) => s.text.length > 0)
      }
      // find the following whitespace inside remaining segments
      for (let j = idx; j < segs.length; j++) {
        const m = /^\s+/.exec(segs[j].text)
        if (m) {
          const cloned = [...segs]
          cloned[j] = { ...cloned[j], text: segs[j].text.slice(m[0].length) }
          return cloned.slice(j).filter((s) => s.text.length > 0)
        }
        if (j === segs.length - 1) return []
      }
      return segs.slice(idx)
    }
    seen = next
  }
  return segs
}

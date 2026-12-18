/**
 * Qareen — Tajweed Academy content, Modules 6–10.
 *
 * Riwayah: Hafs 'an 'Asim only.
 * Arabic examples are short, famous phrases with references in "surah:ayah" form.
 * No hadith or scholar quotations are used. Lessons carry calm, encouraging tone.
 */

export type TajweedExample = { arabic: string; reference: string; transliteration: string; note?: string }
export type TajweedAssessment = { question: string; options: string[]; correctIndex: number; explanation: string }
export type TajweedLessonSeed = {
  id: string; moduleKey: string; moduleTitle: string; orderIndex: number
  title: string; titleArabic?: string; summary: string
  content: {
    definition: string
    explanation: string
    examples: TajweedExample[]
    commonMistakes: string[]
    practice: string[]
    assessment: TajweedAssessment[]
  }
}

export const TAJWEED_MODULES_B: { key: string; title: string; lessons: TajweedLessonSeed[] }[] = [
  {
    key: "m6",
    title: "Qalqalah",
    lessons: [
      {
        id: "m6-l1",
        moduleKey: "m6",
        moduleTitle: "Qalqalah",
        orderIndex: 1,
        title: "What Is Qalqalah? The Echo Letters",
        titleArabic: "القلقلة",
        summary: "Meet the five echo letters ق، ط، ب، ج، د and learn how a light bounce gives each one a clear, crisp sound.",
        content: {
          definition:
            "Qalqalah is the light bouncing echo given to one of five letters — ق، ط، ب، ج، د — when it carries sukun. Reciters remember them through the little phrase قُطْبُ جَدٍ (Qutbu Jad). The echo releases the pressure inside the letter without adding any vowel.",
          explanation:
            "Qalqalah belongs to five letters that carry sukun: ق، ط، ب، ج، د — remembered by the phrase قُطْبُ جَدٍ (Qutbu Jad). Each of these letters is produced with a small pocket of pressure inside the mouth. When the letter is still (sakin), that pressure releases as a gentle bounce, like a soft drum tap at the very end of the letter. To feel it, pronounce the letter د slowly and notice the tiny spring at its close; that spring is qalqalah. Keep three guardrails in mind. First, the echo belongs only to the sakin form of the letter — a moving قُ or طَ has no bounce at all. Second, the bounce must never grow into a vowel; you do not turn قُلْ into قُلَ or add any tail after the echo. Third, strength varies: a light tap while recitation flows onward, a firmer tap when stopping — we will compare the two strengths in the next lesson. Say the five letters aloud a few times each day until the bounce feels natural rather than performed.",
          examples: [
            { arabic: "الْفَلَقِ", reference: "113:1", transliteration: "al-falaq", note: "When you stop on this word — الْفَلَقْ — the sakin ق releases a gentle bounce." },
            { arabic: "لَمْ يَلِدْ", reference: "112:3", transliteration: "lam yalid", note: "The د carries sukun while recitation continues, so it echoes lightly before the next words." },
            { arabic: "غَاسِقٍ إِذَا وَقَبَ", reference: "113:3", transliteration: "ghasiqin idha waqab", note: "Stopping on وَقَبْ gives the sakin ب a clear, dignified bounce." },
          ],
          commonMistakes: [
            "Adding a vowel after the echo, turning the bounce into an extra syllable such as قَلَ instead of قَلْ.",
            "Echoing a qalqalah letter that carries a vowel — the echo belongs only to the sakin form.",
            "Bouncing so forcefully that the letter sounds doubled or produces a second tiny syllable.",
            "Assuming only ق and ط have the echo and forgetting the letters ب، ج، د of the same family.",
          ],
          practice: [
            "Say the phrase قُطْبُ جَدٍ slowly five times, pausing after each letter to feel its small bounce.",
            "Recite لَمْ يَلِدْ (112:3) three times, holding the د lightly each time before continuing.",
            "Record yourself stopping on وَقَبْ (113:3), then compare your echo with a trusted reciter.",
          ],
          assessment: [
            {
              question: "Which group contains ALL five qalqalah letters?",
              options: ["ق، ط، ب، ج، د", "ج، ح، خ، ع، غ", "ب، م، و، ي، ن", "ص، ض، ط، ظ، ق"],
              correctIndex: 0,
              explanation: "The five echo letters are exactly ق، ط، ب، ج، د, kept together in the memorable phrase قُطْبُ جَدٍ. The throat letters ح، خ، ع، غ belong to other letter families and never take this echo.",
            },
            {
              question: "When does a qalqalah letter produce its bounce?",
              options: ["Only when it carries sukun", "Whenever the letter appears", "Only when it carries fathah", "Only at the end of a surah"],
              correctIndex: 0,
              explanation: "The echo is the release of pressure inside the still, sakin form of the letter. A moving form like قُ or بَ flows without any bounce.",
            },
            {
              question: "What must you avoid when producing qalqalah?",
              options: ["Adding a vowel after the bounce", "Reciting at a slow pace", "Stopping at the ends of ayahs", "Reading the letters ق and ط"],
              correctIndex: 0,
              explanation: "The echo releases sound inside the letter itself; it must never grow into a following vowel or extra syllable. Reciting slowly, stopping well, and reading ق and ط are all healthy habits.",
            },
          ],
        },
      },
      {
        id: "m6-l2",
        moduleKey: "m6",
        moduleTitle: "Qalqalah",
        orderIndex: 2,
        title: "Qalqalah Sughra and Kubra",
        titleArabic: "القلقلة الصغرى والكبرى",
        summary: "Two strengths of echo — a light bounce while flowing (sughra) and a firmer bounce when stopping (kubra).",
        content: {
          definition:
            "Qalqalah sughra is the small echo of a sakin qalqalah letter while recitation continues. Qalqalah kubra is the firmer echo heard when you stop exactly on that letter. Some teachers count a middle level at an ayah's end when continuing onward, but these two are the essential pair.",
          explanation:
            "Qalqalah has two main strengths. Qalqalah sughra — the small echo — happens when a qalqalah letter carries sukun and your recitation continues, either mid-word or at the end of a word you are passing through. You hear it in يَلِدْ inside 112:3, where the د of the first word still leans toward the words that follow. Qalqalah kubra — the greater echo — happens when you stop exactly on a qalqalah letter, such as أَحَدْ at the end of 112:1 or الْفَلَقْ at the end of 113:1. The stopped letter has no vowel to slide into, so its echo is firmer and much easier to hear. Some teachers add a middle level when the letter closes an ayah but you continue into the next ayah; keep it simple for now — light while moving, stronger while stopped. Practice both strengths on the same letter, like the د of يَلِدْ and يُولَدْ, and let your ear, not your memory, judge the difference between them.",
          examples: [
            { arabic: "يَلِدْ", reference: "112:3", transliteration: "yalid", note: "Qalqalah sughra: the recitation continues, so the د bounces only lightly." },
            { arabic: "وَلَا يَئُودُهُ حِفْظُهُمَا", reference: "2:255", transliteration: "wa la ya-uduhu hifzuhuma", note: "The د in يَئُودُهُ is sakin mid-ayah — a clear sughra example inside a long ayah." },
            { arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ", reference: "112:1", transliteration: "Qul huwa Allahu ahad", note: "Stopping here gives أَحَدْ its kubra echo — firm and audible." },
            { arabic: "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ", reference: "113:1", transliteration: "Qul a-udhu bi-rabbi l-falaq", note: "Stopping on الْفَلَقْ gives the ق a kubra echo at the end of the ayah." },
          ],
          commonMistakes: [
            "Giving kubra strength to letters mid-flow, making normal words sound like full stops.",
            "Dropping the echo entirely when stopping, flattening أَحَدْ into a plain consonant.",
            "Turning the stopped form أَحَدْ into أَحَدَ or أَحَدً by adding a vowel where none belongs.",
            "Confusing the strong bounce with elongation — kubra is firmer, not longer.",
          ],
          practice: [
            "Contrast drill: recite يَلِدْ mid-flow, then stop on يُولَدْ and feel the echo strengthen.",
            "Recite 113:1 and stop deliberately on الْفَلَقْ, letting the ق echo once, cleanly.",
            "Record both strengths of the same letter — يَلِدْ and أَحَدْ — and listen back for the difference.",
          ],
          assessment: [
            {
              question: "Qalqalah sughra occurs when...",
              options: ["The qalqalah letter is sakin and recitation continues", "You stop exactly on the letter", "The letter carries a vowel", "You begin a new surah"],
              correctIndex: 0,
              explanation: "Sughra is the small echo of a sakin qalqalah letter while your voice keeps moving onward. The firmer kubra belongs to the stopped form.",
            },
            {
              question: "Stopping at the end of 112:1 — قُلْ هُوَ اللَّهُ أَحَدٌ — produces...",
              options: ["Qalqalah kubra on the final د", "Qalqalah sughra on the final د", "No qalqalah at all", "Idgham of two letters"],
              correctIndex: 0,
              explanation: "Because you stop on أَحَدْ, the final د has no vowel after it, so its echo is the stronger kubra form.",
            },
            {
              question: "In لَمْ يَلِدْ وَلَمْ يُولَدْ (112:3), the د of يَلِدْ is...",
              options: ["Sughra, because recitation continues", "Kubra, because the word ends", "Not qalqalah, because it is mid-ayah", "A long vowel, because it is stressed"],
              correctIndex: 0,
              explanation: "Although يَلِدْ ends the word, the recitation flows onward to وَلَمْ يُولَدْ, so the echo stays light — sughra.",
            },
          ],
        },
      },
      {
        id: "m6-l3",
        moduleKey: "m6",
        moduleTitle: "Qalqalah",
        orderIndex: 3,
        title: "Qalqalah in Surat Al-Ikhlas",
        titleArabic: "تطبيق القلقلة",
        summary: "Walk through 112:1-4 and hear the echo appear naturally in every ayah of this famous surah.",
        content: {
          definition:
            "Surat Al-Ikhlas places a qalqalah moment in every single ayah. That makes it the ideal practice text for hearing both strengths of the echo inside a short, beloved passage. Recite it slowly and let each bounce stay light and musical.",
          explanation:
            "Surat Al-Ikhlas is a perfect training ground because every ayah carries qalqalah. In 112:1, قُلْ هُوَ اللَّهُ أَحَدٌ, stop at the end and give the final د of أَحَدْ a clear, dignified bounce. In 112:2, اللَّهُ الصَّمَدُ, the same letter returns: stopping gives الصَّمَدْ another kubra echo — resist the temptation to overdo it the second time. In 112:3, لَمْ يَلِدْ وَلَمْ يُولَدْ, you meet sughra twice, once in each word, while the recitation flows onward. And in 112:4, وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ, the surah closes on أَحَدْ with one final kubra. Notice the pattern: the echo is present in every line, yet it stays small and musical, never dominating the melody of the surah. Read the surah slowly first, then at a normal pace, listening each time for the tap of the د. By the third round the echo should feel like part of the surah's own rhythm rather than a rule you are performing.",
          examples: [
            { arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ", reference: "112:1", transliteration: "Qul huwa Allahu ahad", note: "Stop on أَحَدْ — a firm kubra echo opens the surah." },
            { arabic: "اللَّهُ الصَّمَدُ", reference: "112:2", transliteration: "Allahu s-samad", note: "Stop on الصَّمَدْ — the same د echoes again, kept modest this time." },
            { arabic: "لَمْ يَلِدْ وَلَمْ يُولَدْ", reference: "112:3", transliteration: "lam yalid wa lam yulad", note: "Two sughra echoes while the recitation flows onward." },
            { arabic: "وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ", reference: "112:4", transliteration: "wa lam yakun lahu kufuwan ahad", note: "The surah closes on أَحَدْ with one final kubra echo." },
          ],
          commonMistakes: [
            "Reading the stop on الصَّمَدْ (112:2) far louder than the one on أَحَدْ (112:1), breaking the surah's evenness.",
            "Skipping the light echo in يُولَدْ (112:3) because the word feels rushed.",
            "Rushing 112:4 and losing the final echo of أَحَدْ entirely.",
            "Adding a vowel after each echo, as in أَحَدَ, instead of ending cleanly on the bounced letter.",
          ],
          practice: [
            "Recite the whole surah slowly, tapping a finger at each qalqalah moment before it sounds.",
            "Recite again with a deliberate stop at every ayah end, comparing the three kubra echoes for evenness.",
            "Record the surah once today and once after a week; listen for a calmer, smaller echo over time.",
          ],
          assessment: [
            {
              question: "How many qalqalah moments does لَمْ يَلِدْ وَلَمْ يُولَدْ (112:3) contain?",
              options: ["Two — one in each word", "One — only in the first word", "Three — one per word plus the stop", "None — both letters carry vowels"],
              correctIndex: 0,
              explanation: "Both words end in a sakin د: يَلِدْ and يُولَدْ. Since recitation continues through both, each receives a light sughra echo.",
            },
            {
              question: "At the end of اللَّهُ الصَّمَدُ (112:2), the echo falls on...",
              options: ["The د of الصَّمَدْ", "The م of اللَّهُ", "The ل of الصَّمَدُ", "The ه of اللَّهُ"],
              correctIndex: 0,
              explanation: "The letters ق، ط، ب، ج، د are the only ones that echo, and الصَّمَدْ closes on د — so that final letter takes the kubra bounce when you stop.",
            },
            {
              question: "When you stop on the final word of 112:4, كُفُوًا أَحَدٌ, the word أَحَدٌ is read...",
              options: ["أَحَدْ with qalqalah kubra", "أَحَدَ with a fathah", "أَحَدِ with a kasrah", "أَحَدُن with a following nun"],
              correctIndex: 0,
              explanation: "Stopping tames the tanwin into sukun, and the sakin د — a qalqalah letter — releases its firm kubra echo: أَحَدْ.",
            },
          ],
        },
      },
    ],
  },
  {
    key: "m7",
    title: "Tafkhim and Tarqiq",
    lessons: [
      {
        id: "m7-l1",
        moduleKey: "m7",
        moduleTitle: "Tafkhim and Tarqiq",
        orderIndex: 1,
        title: "Heavy and Light Letters: An Overview",
        titleArabic: "التفخيم والترقيق",
        summary: "Seven letters are always heavy, two are conditional, and the rest stay light by default.",
        content: {
          definition:
            "Tafkhim is the full, thick resonance given to certain letters; tarqiq is the thin, crisp sound of the rest. In Hafs, seven letters are always heavy: خ، ص، ض، ط، ظ، غ، ق. The letters ر and ل are conditional, changing with their vowels, and every other letter stays light by default.",
          explanation:
            "In Hafs recitation, seven letters are always heavy: خ، ص، ض، ط، ظ، غ، ق — remembered by the phrase خُصَّ ضَغْطٍ قِظْ. Heaviness, or tafkhim, is a feeling of fullness in the mouth, as if the sound rises with a warm, thick body; it is not a vowel change and not an elongation. Everything else is light, or muraqqaq, by default — read thin and crisp from the front of the mouth. Between the two camps sit two conditional letters: ر and ل, each of which sometimes leans heavy and sometimes light depending on its vowels — they have their own lessons in this module. When practicing, do two things. First, pronounce the seven heavy letters in a row and feel how the back of the mouth lifts and fills for each one. Then contrast one heavy letter with a light neighbor, like ص against س, and notice how different the very same breath feels. Finally, keep heaviness contained inside its own letter: let it glow without spilling onto the vowels and neighbors around it.",
          examples: [
            { arabic: "اللَّهُ الصَّمَدُ", reference: "112:2", transliteration: "Allahu s-samad", note: "The ص of الصَّمَدُ is one of the seven always-heavy letters." },
            { arabic: "الْحَيُّ الْقَيُّومُ", reference: "2:255", transliteration: "al-hayyu l-qayyum", note: "The ق of الْقَيُّومُ is always heavy, whatever its vowel." },
            { arabic: "وَالْقُرْآنِ الْحَكِيمِ", reference: "36:2", transliteration: "wa l-qur-ani l-hakim", note: "The ق inside الْقُرْآنِ stays heavy even next to a light definite article." },
          ],
          commonMistakes: [
            "Treating tafkhim as elongation — heaviness thickens the sound; it never stretches its vowel.",
            "Making ر and ل automatically heavy after learning this lesson, before studying their own rules.",
            "Letting heaviness spill onto neighboring light letters, thickening a whole word instead of one letter.",
            "Confusing look-alike letters such as س and ص, giving the light س a heavy ص sound.",
          ],
          practice: [
            "Pronounce the seven heavy letters خ ص ض ط ظ غ ق one by one, feeling the fullness of each.",
            "Recite الْقَيُّومُ (2:255) three times, keeping the ق heavy and everything around it light.",
            "Contrast صَ and سَ aloud ten times until the heavy-light difference feels obvious.",
          ],
          assessment: [
            {
              question: "How many letters are always heavy in Hafs recitation?",
              options: ["Seven", "Five", "Three", "Ten"],
              correctIndex: 0,
              explanation: "The seven always-heavy letters are خ، ص، ض، ط، ظ، غ، ق — gathered in the phrase خُصَّ ضَغْطٍ قِظْ.",
            },
            {
              question: "Which pair of letters changes between heavy and light depending on its vowels?",
              options: ["ر and ل", "ق and ط", "م and ن", "س and ص"],
              correctIndex: 0,
              explanation: "ر and ل are the two conditional letters; the rest are fixed — seven always heavy, the others always light.",
            },
            {
              question: "Tafkhim is best described as...",
              options: ["A thick, full sound inside one letter", "A longer vowel", "A bouncing echo", "A silent letter"],
              correctIndex: 0,
              explanation: "Tafkhim thickens the letter's own sound with fullness in the mouth. Elongation, echoing, and silence are entirely different matters.",
            },
          ],
        },
      },
      {
        id: "m7-l2",
        moduleKey: "m7",
        moduleTitle: "Tafkhim and Tarqiq",
        orderIndex: 2,
        title: "The Letter Raa: Heavy or Light?",
        titleArabic: "أحكام الراء",
        summary: "Raa follows its vowels — fathah or dammah makes it heavy, kasrah makes it light, sukun looks backward.",
        content: {
          definition:
            "The letter ر follows its written vowels in a simple pattern. With fathah or dammah it is heavy, and with kasrah it is light. When it carries sukun, you look at the vowel written on the letter just before it to decide.",
          explanation:
            "The letter ر follows its written vowels. With fathah or dammah it is heavy: listen to الرَّحْمَٰنِ and الرَّحِيمِ in 1:1, where every ر carries fathah and sounds full. With kasrah it is light: in شَرِّ of 113:2 the kasrah on the ر keeps it thin and crisp. When ر carries sukun, you look one step back at the vowel before it: a kasrah before it keeps ر light, as in الصِّرَاطَ of 1:6, while a dammah or fathah before it keeps ر heavy, as in كُرْسِيُّهُ of 2:255. Two gentle cautions. First, judge from the written vowels of the mushaf, not from habit; many readers overcorrect and make every ر heavy once they learn this rule. Second, when ر is heavy, keep the fullness inside the ر itself — the letters before and after it remain whatever they are. Mark every ر in 113:1-5 before reciting the surah, then read it slowly and let the marked vowels lead your voice.",
          examples: [
            { arabic: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ", reference: "1:1", transliteration: "Bismillahi r-rahmani r-rahim", note: "Every ر here carries fathah, so both names sound heavy and full." },
            { arabic: "اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ", reference: "1:6", transliteration: "Ihdina s-sirata l-mustaqim", note: "The ر of الصِّرَاطَ is sakin after a kasrah — a classic light ر." },
            { arabic: "مِن شَرِّ مَا خَلَقَ", reference: "113:2", transliteration: "min sharri ma khalaq", note: "The ر of شَرِّ carries kasrah, so it is read light." },
            { arabic: "وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ", reference: "2:255", transliteration: "wasi-a kursiyyuhu s-samawati wa l-ard", note: "The sakin ر of كُرْسِيُّهُ follows a dammah, so it is heavy." },
          ],
          commonMistakes: [
            "Making every ر heavy after learning the rule — the kasrah cases stay genuinely light.",
            "In the sukun case, judging by the vowel on ر itself instead of the vowel on the letter before it.",
            "Letting a heavy ر darken the vowels around it so the whole word thickens.",
            "Hearing a reciter's style and copying it without checking the written vowels first.",
          ],
          practice: [
            "Contrast drill: recite الصِّرَاطَ (light ر) and الرَّحْمَٰنِ (heavy ر) back to back five times.",
            "Read شَرِّ (113:2) ten times, keeping the ر thin and crisp.",
            "Mark every ر in 113:1-5 as heavy or light, then recite the surah following your marks.",
          ],
          assessment: [
            {
              question: "A ر carrying fathah or dammah is...",
              options: ["Heavy", "Light", "Silent", "Echoed"],
              correctIndex: 0,
              explanation: "Fathah and dammah give ر its heavy, full sound — as in الرَّحْمَٰنِ and الرَّحِيمِ of 1:1. Kasrah is what makes it light.",
            },
            {
              question: "In الصِّرَاطَ (1:6), the ر is...",
              options: ["Light, because the letter before it carries kasrah", "Heavy, because the word is long", "Heavy, because it follows ص", "Light, because it stands at the end"],
              correctIndex: 0,
              explanation: "The ر here is sakin, so we look backward: the صِّ before it carries kasrah, which keeps the ر light.",
            },
            {
              question: "When ر carries sukun, you decide its heaviness by...",
              options: ["The vowel on the letter just before it", "The vowel written after it", "Reading it always heavy", "The length of the ayah"],
              correctIndex: 0,
              explanation: "A sakin ر borrows its color from the previous letter: kasrah keeps it light, fathah or dammah keeps it heavy.",
            },
          ],
        },
      },
      {
        id: "m7-l3",
        moduleKey: "m7",
        moduleTitle: "Tafkhim and Tarqiq",
        orderIndex: 3,
        title: "The Letter Laam and the Laam of Allah",
        titleArabic: "أحكام اللام ولفظ الجلالة",
        summary: "Ordinary lam stays light; the lam inside the name of Allah is heavy by default, with a graceful light exception.",
        content: {
          definition:
            "Ordinary lam letters are read light, including the lam of the definite article. The lam inside the name of Allah, called lafz al-jalalah, is heavy by default. It turns light when the lam itself carries kasrah, or when you arrive at the name with a kasrah on the previous word.",
          explanation:
            "Most lam letters in the Quran are light, including the lam of the definite article in words like الْفَلَقِ. The famous exception is the lam inside the name of Allah — the phrase called lafz al-jalalah. Its default state is heavy: hear the full, settled lam in اللَّهُ of 112:1 and 112:2. But Hafs grants a graceful exception: when the lam itself carries kasrah, as in لِلَّهِ of 1:2, it is read light; and when you arrive at the name with a kasrah on the previous word, as in بِسْمِ اللَّهِ of 1:1, the lam is also read light. Note carefully that the exception belongs only to the word Allah — a similar-looking word such as الْعَالَمِينَ keeps its ordinary light lam and receives no tafkhim at all. Practice by contrasting لِلَّهِ and اللَّهُ back to back, then recite 1:1-2 slowly and listen to how the lam softens after بِسْمِ and returns to its full state in اللَّهُ الصَّمَدُ of 112:2.",
          examples: [
            { arabic: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ", reference: "1:1", transliteration: "Bismillahi r-rahmani r-rahim", note: "You arrive at the name of Allah with kasrah on بِسْمِ, so the lam is read light in Hafs." },
            { arabic: "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ", reference: "1:2", transliteration: "Al-hamdu lillahi rabbi l-alamin", note: "In لِلَّهِ the lam itself carries kasrah — another light lam of Allah." },
            { arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ", reference: "112:1", transliteration: "Qul huwa Allahu ahad", note: "The lam of اللَّهُ carries dammah by default — heavy and full." },
            { arabic: "اللَّهُ الصَّمَدُ", reference: "112:2", transliteration: "Allahu s-samad", note: "The same heavy lam opens this ayah, warm and settled." },
          ],
          commonMistakes: [
            "Reading the lam of بِسْمِ اللَّهِ heavy and missing the light exception of 1:1.",
            "Extending tafkhim to ordinary lam words such as الْعَالَمِينَ because they resemble the name of Allah.",
            "Making the whole word لِلَّهِ heavy when the kasrah has changed only the lam to light.",
            "Switching between heavy and light lam within one recitation session without noticing the inconsistency.",
          ],
          practice: [
            "Recite 1:1 twice, listening specifically for the light lam of Allah after بِسْمِ.",
            "Contrast لِلَّهِ (1:2) with اللَّهُ (112:2) five times to feel light versus heavy.",
            "Record 1:1-2 and 112:1-2 in one session; check that every lam of Allah matches its vowel case.",
          ],
          assessment: [
            {
              question: "The default state of the lam inside the name of Allah is...",
              options: ["Heavy", "Light", "Silent", "Echoed"],
              correctIndex: 0,
              explanation: "Lafz al-jalalah is heavy by default — as in اللَّهُ of 112:1 and 112:2 — with specific light exceptions in kasrah cases.",
            },
            {
              question: "In بِسْمِ اللَّهِ (1:1), the lam of Allah in Hafs is...",
              options: ["Light, because you arrive with a kasrah", "Heavy, in every case", "Heavy, because it begins the phrase", "Light, because it carries sukun"],
              correctIndex: 0,
              explanation: "بِسْمِ hands you over to the name with a kasrah, so the lam of Allah is read light — a well-known Hafs exception.",
            },
            {
              question: "Which word shows the lam of Allah read light because the lam itself carries kasrah?",
              options: ["لِلَّهِ (1:2)", "اللَّهُ (112:1)", "الصَّمَدُ (112:2)", "الْعَالَمِينَ (1:2)"],
              correctIndex: 0,
              explanation: "In لِلَّهِ the lam carries kasrah directly, so it is light. الْعَالَمِينَ is not the name of Allah and is simply an ordinary light lam.",
            },
          ],
        },
      },
      {
        id: "m7-l4",
        moduleKey: "m7",
        moduleTitle: "Tafkhim and Tarqiq",
        orderIndex: 4,
        title: "Tafkhim and Tarqiq in Context",
        titleArabic: "تطبيق التفخيم والترقيق",
        summary: "Blend the heavy letters, the raa rules, and the lam of Allah into smooth, balanced recitation.",
        content: {
          definition:
            "This lesson gathers the heaviness and lightness rules into connected recitation. Always-heavy letters, the vowel-driven ر, and the lam of Allah all appear together in famous phrases. The goal is balance: full where the vowels demand it, crisp everywhere else.",
          explanation:
            "Now blend the rules into flowing recitation. Always-heavy letters appear everywhere: the خ of خَلَقَ in 55:3, the ق of الْقُرْآنِ in 36:2, and of الْقَيُّومُ in 2:255. The ر obeys its vowels: heavy in الرَّحْمَٰنُ of 55:1, light in الصِّرَاطَ of 1:6. The lam of Allah stands heavy in اللَّهُ but softens in بِسْمِ اللَّهِ and لِلَّهِ. As you recite, aim for balance rather than drama: a heavy letter should sound full and settled, not shouted, and a light letter should stay crisp without losing its written vowel. A useful self-check is to recite one ayah twice — once exaggerating the heaviness, once exaggerating the lightness — and then settle in the middle, where the vowels naturally place the sound. Long passages like the opening of 2:255 are excellent endurance practice, because they combine heavy letters, both colors of ر, and the lam of Allah within a single breath-group. Mark, recite, listen, and refine — in that order, calmly.",
          examples: [
            { arabic: "الرَّحْمَٰنُ", reference: "55:1", transliteration: "ar-Rahman", note: "The surah opens with a heavy, fathah-carrying ر." },
            { arabic: "خَلَقَ الْإِنسَانَ", reference: "55:3", transliteration: "khalaqa l-insan", note: "The خ is one of the seven always-heavy letters; the lam of the article stays light." },
            { arabic: "وَالْقُرْآنِ الْحَكِيمِ", reference: "36:2", transliteration: "wa l-qur-ani l-hakim", note: "The ق is always heavy, and the sakin ر follows a dammah — heavy as well." },
          ],
          commonMistakes: [
            "Over-thickening whole words after learning this module, instead of coloring single letters.",
            "Letting tarqiq swallow a written vowel, so a light ر seems to lose its kasrah or fathah.",
            "Ignoring ر inside long ayahs like 2:255 because attention stays on the famous heavy letters.",
            "Treating every lam like the lam of Allah, or every lam of Allah like an ordinary lam.",
          ],
          practice: [
            "Recite 55:1-4 and mark every heavy moment before reading it aloud.",
            "Apply the rules to كُرْسِيُّهُ and الْقَيُّومُ within 2:255, reciting the fragments five times each.",
            "Record 1:1-6 and 36:1-2; listen back and label each ر and lam you hear as heavy or light.",
          ],
          assessment: [
            {
              question: "In وَالْقُرْآنِ الْحَكِيمِ (36:2), the ر of الْقُرْآنِ is...",
              options: ["Heavy, following a dammah", "Light, following a kasrah", "Optional, by reciter choice", "Silent, because it carries sukun"],
              correctIndex: 0,
              explanation: "The ر here is sakin and the قُ before it carries dammah, so the ر is heavy — and the ق is always heavy in any case.",
            },
            {
              question: "Which description best fits tarqiq?",
              options: ["Thin and crisp", "Thick and full", "Bouncing", "Nasal"],
              correctIndex: 0,
              explanation: "Tarqiq is the light, crisp color of a letter. Bouncing belongs to qalqalah, and nasality belongs to ghunnah — separate matters entirely.",
            },
            {
              question: "What should guide your heavy and light choices in connected recitation?",
              options: ["The written vowels on or before each letter", "Personal preference", "The speed of your recitation", "The length of the surah"],
              correctIndex: 0,
              explanation: "Vowels decide: always-heavy letters stay heavy, ر follows its vowel or the vowel before its sukun, and the lam of Allah follows its known cases.",
            },
          ],
        },
      },
    ],
  },
  {
    key: "m8",
    title: "Waqf and Ibtida",
    lessons: [
      {
        id: "m8-l1",
        moduleKey: "m8",
        moduleTitle: "Waqf and Ibtida",
        orderIndex: 1,
        title: "Stopping and Starting with Meaning",
        titleArabic: "الوقف والابتداء",
        summary: "Pauses are meaning decisions first and breath decisions second — learn to find the natural seams.",
        content: {
          definition:
            "Waqf means stopping at a point the meaning supports, and ibtida means beginning again from a word that opens a complete thought. Pauses are decisions about meaning first and breath second. Planning them before reciting keeps every phrase whole and dignified.",
          explanation:
            "Waqf means stopping, and ibtida means beginning again — and both are decisions about meaning before they are decisions about breath. The Quran's phrases are built in complete units, and pausing inside a unit can bend its message. Before reciting, glance at the passage and find its natural seams: ayah ends, and inside long ayahs, the points where a phrase closes. In 1:2, الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ forms one complete sentence, so its end is a confident stop. In 1:5, إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ, the word وَ marks a natural hinge, and pausing there honors the parallel structure. In 2:255, لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ must stay gathered, because it is one single thought about sleep and slumber never overtaking Allah. Plan your breath at the seams, not wherever your lungs happen to empty. With this habit your stops will sound deliberate and dignified, and every new beginning will start from a word that carries its full meaning.",
          examples: [
            { arabic: "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ", reference: "1:2", transliteration: "Al-hamdu lillahi rabbi l-alamin", note: "A complete sentence — its end is a natural, confident stopping point." },
            { arabic: "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ", reference: "1:5", transliteration: "Iyyaka na-budu wa-iyyaka nasta-in", note: "A pause at the وَ respects the balanced, parallel structure of the ayah." },
            { arabic: "لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ", reference: "2:255", transliteration: "la ta-khudhuhu sinatun wa la nawm", note: "One connected thought — keep the whole phrase together and breathe after it." },
          ],
          commonMistakes: [
            "Stopping wherever breath runs out, regardless of whether the meaning is complete.",
            "Beginning again mid-phrase from a word that depends on what came before it.",
            "Reciting long ayahs like 2:255 without planning any breath points in advance.",
            "Treating every line break in a printed layout as a permission to pause.",
          ],
          practice: [
            "Read 112:1 aloud and ask yourself whether the meaning is complete before you allow the pause.",
            "Mark two sensible breath points in the first sentence of 2:255 before reciting it.",
            "Recite 1:5 with a planned, meaningful pause at the وَ — then once more in one breath to compare.",
          ],
          assessment: [
            {
              question: "The main guide for choosing where to stop is...",
              options: ["The meaning of the text", "Running out of air", "Counting the letters", "Personal comfort"],
              correctIndex: 0,
              explanation: "Waqf serves the message: stops land where a thought completes. Breath can be trained and planned around those seams.",
            },
            {
              question: "Why should لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ (2:255) stay together?",
              options: ["Because a pause after تَأْخُذُهُ breaks the sentence's meaning", "Because the phrase is too short to pause", "Because its letters are all heavy", "Because the ayah is very long"],
              correctIndex: 0,
              explanation: "The phrase is one thought — sleep and slumber never overtaking Him. Cutting it after تَأْخُذُهُ strands an incomplete statement.",
            },
            {
              question: "Ibtida means...",
              options: ["Beginning again from a suitable word", "Stopping permanently", "Slowing the recitation down", "Repeating an ayah"],
              correctIndex: 0,
              explanation: "Ibtida is the art of resuming from a word that opens a complete thought, so the restart sounds natural and whole.",
            },
          ],
        },
      },
      {
        id: "m8-l2",
        moduleKey: "m8",
        moduleTitle: "Waqf and Ibtida",
        orderIndex: 2,
        title: "Reading the Pause Symbols",
        titleArabic: "علامات الوقف",
        summary: "م means must stop, لا means do not stop, ج and صلى mean permissible, and قلى recommends stopping.",
        content: {
          definition:
            "Printed mushafs use small symbols to mark pause choices at specific spots. Four groups cover nearly everything: م requires a stop, لا forbids one, ج and صلى make it permissible, and قلى recommends stopping. Editions differ on placement, so read the marks of your own mushaf and always test the meaning.",
          explanation:
            "Printed mushafs mark permissible and required pauses with small symbols, and learning them removes guesswork. Four groups cover almost everything you will meet. The symbol م (waqf lazim) marks a required stop — when you reach it, pause even mid-sentence, because continuing would confuse the meaning. The symbol لا marks the opposite: do not stop here, because a pause would break the sentence. The symbols ج and صلى mark a permissible pause — stopping and continuing are both sound choices, and with صلى many teachers lean gently toward continuing. The symbol قلى marks the better choice as stopping. Editions differ in exactly where these marks are placed, so treat them as guides from your own mushaf, not as universal law. Whenever you meet any symbol, run a quick meaning test: if stopping completes a thought, stop; if it strands a phrase, continue. At the end of every ayah, such as أَحَدٌ in 112:1, a pause is always acceptable, because the ayah closes a complete unit of meaning.",
          examples: [
            { arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ", reference: "112:1", transliteration: "Qul huwa Allahu ahad", note: "An ayah end accepts a pause in every mushaf — the unit is complete." },
            { arabic: "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا", reference: "94:5", transliteration: "fa-inna ma-a l-usri yusra", note: "Many mushafs mark a pause option near this phrase; test the meaning before resting." },
            { arabic: "مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ", reference: "2:255", transliteration: "man dha lladhi yashfa-u indahu illa bi-idhnih", note: "Long ayahs carry several pause symbols; read the mark, then confirm the meaning allows it." },
          ],
          commonMistakes: [
            "Memorizing the symbols from a chart but never applying them to the pages you actually recite.",
            "Ignoring a لا mark and pausing anyway, splitting a sentence the mushaf protects.",
            "Treating all symbols as identical when م, لا, ج, صلى, and قلى carry different instructions.",
            "Copying symbols from a friend's mushaf of a different edition instead of checking your own copy.",
          ],
          practice: [
            "Open any mushaf page and find one mark each of م, لا, ج, and قلى — write down what each tells you.",
            "Recite 94:5-6 with a planned pause between them, using the symbols in your own mushaf as the guide.",
            "Ask your teacher to walk you through the pause marks on the page you are currently memorizing.",
          ],
          assessment: [
            {
              question: "What does the symbol م (waqf lazim) tell you?",
              options: ["You must stop here", "Never stop here", "Stopping is optional", "Better to continue"],
              correctIndex: 0,
              explanation: "م is waqf lazim — a required stop. Reaching it, you pause even mid-sentence, because continuing would garble the meaning.",
            },
            {
              question: "What does the symbol لا tell you?",
              options: ["Do not stop here", "You must stop here", "Repeat the ayah", "Slow down here"],
              correctIndex: 0,
              explanation: "لا marks a forbidden pause: stopping would break the sentence, so the recitation continues smoothly past it.",
            },
            {
              question: "Which two symbols mean a pause is simply permissible?",
              options: ["ج and صلى", "م and لا", "قلى and لا", "م and ج"],
              correctIndex: 0,
              explanation: "ج and صلى both permit stopping or continuing. م requires a stop, لا forbids it, and قلى recommends stopping.",
            },
          ],
        },
      },
      {
        id: "m8-l3",
        moduleKey: "m8",
        moduleTitle: "Waqf and Ibtida",
        orderIndex: 3,
        title: "How Word Endings Change at a Stop",
        titleArabic: "أحكام الوقف على الآخر",
        summary: "Vowels settle into sukun, tanwin tames into sukun or alif, and endings already sakin stay as they are.",
        content: {
          definition:
            "Stopping reshapes the final sound of the word you rest on. Ending vowels settle into sukun, tanwin becomes sukun or a long alif, and endings already sakin stay unchanged. When you resume, the original vowels return exactly as written.",
          explanation:
            "Stopping is not only silence; it reshapes the ending of the word you stop on. A word ending in a vowel settles into sukun: الْعَالَمِينَ of 1:2 becomes الْعَالَمِينْ at a stop, its final kasrah gently released. Tanwin behaves in two ways: tanwin kasr or damm tames into sukun, so أَحَدٌ of 112:1 is stopped as أَحَدْ — and because د is a qalqalah letter, that stop produces the kubra echo from Module 6. Tanwin fath is read with a long alif, so يُسْرًا of 94:5 becomes يُسْرَا at a pause. Endings that are already sakin stay exactly as they are: يَلِدْ of 112:3 is identical whether you pause or flow onward. When you resume after a pause, the original vowel returns, which is why the very same word sounds different mid-flow. Practice both states of one word before moving to the next; hearing the ending change and then return is what makes waqf feel natural rather than mechanical.",
          examples: [
            { arabic: "أَحَدٌ", reference: "112:1", transliteration: "ahad (stopped: ahad)", note: "Tanwin kasr settles into sukun at a stop — أَحَدْ — with qalqalah kubra on the د." },
            { arabic: "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا", reference: "94:5", transliteration: "fa-inna ma-a l-usri yusra", note: "Tanwin fath is stopped with a long alif: يُسْرَا." },
            { arabic: "لَمْ يَلِدْ وَلَمْ يُولَدْ", reference: "112:3", transliteration: "lam yalid wa lam yulad", note: "Endings already sakin stay unchanged whether you pause or continue." },
            { arabic: "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ", reference: "1:2", transliteration: "Al-hamdu lillahi rabbi l-alamin", note: "At a stop the final kasrah settles: الْعَالَمِينْ." },
          ],
          commonMistakes: [
            "Pronouncing a final kasrah or dammah at a stop instead of settling it into sukun.",
            "Stopping on يُسْرًا without the alif, reading a short يُسْرَ where يُسْرَا belongs.",
            "Adding a vowel to يَلِدْ at a stop, when its sakin ending should remain exactly as written.",
            "Forgetting that the original vowels return when you resume, and reading the stopped form mid-flow.",
          ],
          practice: [
            "Recite 112:1 stopping correctly on أَحَدْ, then join onward and hear the tanwin return.",
            "Drill يُسْرًا of 94:5 in both states: يُسْرَا at a pause, يُسْرًا mid-flow.",
            "Recite 1:2 twice — once pausing on الْعَالَمِينْ, once flowing into 1:3 — and compare the endings.",
          ],
          assessment: [
            {
              question: "When you stop on أَحَدٌ (112:1), you read...",
              options: ["أَحَدْ with a light, firm echo", "أَحَدَ", "أَحَدِ", "أَحَدُن"],
              correctIndex: 0,
              explanation: "The tanwin settles into sukun, and the sakin د — a qalqalah letter — releases its kubra echo: أَحَدْ.",
            },
            {
              question: "Tanwin fath at a stop is read...",
              options: ["With a long alif, as in يُسْرَا", "With a plain sukun", "Dropped entirely", "As a doubled letter"],
              correctIndex: 0,
              explanation: "Tanwin fath surfaces as a long alif when you stop: يُسْرًا of 94:5 becomes يُسْرَا at the pause.",
            },
            {
              question: "A word ending in sukun, like يَلِدْ, at a stop...",
              options: ["Stays exactly as it is", "Loses its sukun", "Gains a vowel", "Becomes silent"],
              correctIndex: 0,
              explanation: "Endings already sakin do not change: يَلِدْ sounds the same whether you pause there or recite onward.",
            },
          ],
        },
      },
      {
        id: "m8-l4",
        moduleKey: "m8",
        moduleTitle: "Waqf and Ibtida",
        orderIndex: 4,
        title: "Pauses That Protect the Meaning",
        titleArabic: "الوقف على المعنى",
        summary: "Some stops would distort the message — train your ear to hear complete thought-units and rest there.",
        content: {
          definition:
            "A good pause completes a thought; a careless pause can bend the message. Some phrase-units must be kept together because stopping inside them strands half a sentence. Others stand complete and welcome a rest, giving you confident places to breathe.",
          explanation:
            "Some pauses protect the message; others quietly distort it. Train your ear to hear complete thought-units. In 112:1, the words قُلْ هُوَ on their own mean only 'Say: He' — incomplete and hanging — so carry the recitation through اللَّهُ أَحَدٌ before resting at the ayah's end. In 2:255, stopping after تَأْخُذُهُ would sever the sentence about sleep and slumber never overtaking Him; keep لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ together and breathe after نَوْمٌ. Safe stops are just as important to recognize: يُسْرًا closing 94:5 is a complete statement, and 94:6, إِنَّ مَعَ الْعُسْرِ يُسْرًا, stands as a full, self-contained promise, so both welcome a pause. When you begin again, prefer starting points that open a unit — a new ayah, or a word like إِنَّ that begins a sentence — rather than a connective like وَ in the middle of a thought. One minute of meaning-planning before reciting will make every pause sound chosen rather than accidental.",
          examples: [
            { arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ", reference: "112:1", transliteration: "Qul huwa Allahu ahad", note: "Continue through اللَّهُ أَحَدٌ — stopping after قُلْ هُوَ would leave the meaning hanging." },
            { arabic: "لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ", reference: "2:255", transliteration: "la ta-khudhuhu sinatun wa la nawm", note: "Hold the whole phrase and breathe only after نَوْمٌ." },
            { arabic: "إِنَّ مَعَ الْعُسْرِ يُسْرًا", reference: "94:6", transliteration: "inna ma-a l-usri yusra", note: "A complete, self-contained promise — a safe and natural stopping point." },
          ],
          commonMistakes: [
            "Pausing mid-phrase from habit, especially inside famous passages recited quickly.",
            "Restarting from a connective like وَ while the thought it joins has not been completed.",
            "Letting lung capacity decide stops instead of preparing breath points from the meaning.",
            "Confusing a permitted pause with a wise one — a mark allows it, but meaning should confirm it.",
          ],
          practice: [
            "Recite 112:1 planning never to pause after قُلْ هُوَ — land only on أَحَدْ.",
            "Recite the first sentence of 2:255 inside one breath-group, from اللَّهُ through نَوْمٌ.",
            "Write one sentence explaining why 94:6 is a safe stop, then verify it by reciting both ayahs aloud.",
          ],
          assessment: [
            {
              question: "Stopping after قُلْ هُوَ in 112:1...",
              options: ["Leaves the meaning incomplete", "Is required by the mushaf", "Is the best stopping point", "Changes the actual words"],
              correctIndex: 0,
              explanation: "قُلْ هُوَ means only 'Say: He' — an unfinished fragment. The thought completes at اللَّهُ أَحَدٌ, so carry the recitation there before resting.",
            },
            {
              question: "A safe principle for choosing pauses is to prefer stops...",
              options: ["At complete meaning units", "Wherever the printed line breaks", "Every three words", "Only at the starts of ayahs"],
              correctIndex: 0,
              explanation: "Complete units make honest resting points. Line breaks and word counts are layout details, not meaning.",
            },
            {
              question: "Which of these is a complete, safe stopping point?",
              options: ["يُسْرًا at the end of 94:5", "مَعَ in the middle of 94:5", "إِنَّ at the start of 94:6", "فَإِنَّ at the start of 94:5"],
              correctIndex: 0,
              explanation: "يُسْرًا closes a full statement in 94:5. The other options would stop inside the sentence before its thought is complete.",
            },
          ],
        },
      },
    ],
  },
  {
    key: "m9",
    title: "Advanced Topics",
    lessons: [
      {
        id: "m9-l1",
        moduleKey: "m9",
        moduleTitle: "Advanced Topics",
        orderIndex: 1,
        title: "The Two Hamzas: Wasl and Qat'",
        titleArabic: "همزة الوصل وهمزة القطع",
        summary: "Some alifs are summoned only at a fresh start; others are pronounced every single time.",
        content: {
          definition:
            "Arabic begins words with two kinds of hamza. Hamzat al-qat' is pronounced every time you pass it, while hamzat al-wasl is pronounced only when you start recitation from it. Telling them apart keeps joined recitation smooth and word beginnings accurate.",
          explanation:
            "Arabic hamzas come in two kinds. Hamzat al-qat' — the cutting hamza, written as أ or إ — is pronounced every time you pass it, whether starting or joined: the أَعُوذُ of 113:1 and the إِذَا of 113:3 always carry their hamza sound. Hamzat al-wasl — the joining hamza, written as a bare alif — is pronounced only when you begin recitation from it, and glides silently when you arrive from a previous word. The alif of the definite article in الْفَلَقِ is hamzat al-wasl: starting the ayah fresh you say al-falaq, but joined after بِرَبِّ it flows as bi-rabbi-l-falaq with no extra alif. The verb اهْدِنَا of 1:6 begins with hamzat al-wasl too, pronounced with a kasrah only at a fresh start. Train your eyes first to notice the difference on the page, then your voice to honor it: skipping a wasl alif when joined keeps the connection smooth, while honoring a qat' hamza keeps each word's identity intact.",
          examples: [
            { arabic: "أَعُوذُ", reference: "113:1", transliteration: "a-udhu", note: "Hamzat al-qat' — the hamza is heard whether you start here or join from before." },
            { arabic: "الْفَلَقِ", reference: "113:1", transliteration: "al-falaq", note: "The alif of the definite article is hamzat al-wasl — silent when joined." },
            { arabic: "اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ", reference: "1:6", transliteration: "Ihdina s-sirata l-mustaqim", note: "اهْدِنَا opens with hamzat al-wasl, given a kasrah only at a fresh start." },
            { arabic: "وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ", reference: "113:3", transliteration: "wa min sharri ghasiqin idha waqab", note: "إِذَا carries hamzat al-qat' — pronounced even mid-flow." },
          ],
          commonMistakes: [
            "Pronouncing the wasl alif when joining, turning bi-rabbi l-falaq into bi-rabbi al-falaq.",
            "Dropping the hamza of hamzat al-qat' words such as أَعُوذُ when reciting quickly.",
            "Confusing the written shapes, treating every bare alif as hamzat al-qat' or vice versa.",
            "Adding an extra breath before hamzat al-qat' mid-sentence, breaking the connection between words.",
          ],
          practice: [
            "Recite 113:1 joined from 112:4, deliberately skipping the wasl alif of الْفَلَقِ.",
            "Contrast the two openings of 113:1: أَعُوذُ (qat') against الْفَلَقِ (wasl).",
            "Mark every hamza on one mushaf page as wasl or qat', then recite the page honoring your marks.",
          ],
          assessment: [
            {
              question: "Hamzat al-wasl is pronounced...",
              options: ["Only when beginning recitation from it", "On every single pass", "Never in joined recitation", "Only at the ends of ayahs"],
              correctIndex: 0,
              explanation: "The joining hamza sounds only at a fresh start; arriving from a previous word, its alif glides silently away.",
            },
            {
              question: "When joined from a previous word, the alif in الْفَلَقِ (113:1)...",
              options: ["Is not pronounced", "Must be pronounced", "Becomes a long aa sound", "Turns into an echo"],
              correctIndex: 0,
              explanation: "The definite article's alif is hamzat al-wasl: joined, it disappears — bi-rabbi l-falaq flows without any extra alif.",
            },
            {
              question: "Which word begins with hamzat al-qat'?",
              options: ["أَعُوذُ (113:1)", "الْفَلَقِ (113:1)", "النَّاسِ (114:1)", "اهْدِنَا (1:6)"],
              correctIndex: 0,
              explanation: "أَعُوذُ opens with a cutting hamza that is always pronounced. The others begin with hamzat al-wasl.",
            },
          ],
        },
      },
      {
        id: "m9-l2",
        moduleKey: "m9",
        moduleTitle: "Advanced Topics",
        orderIndex: 2,
        title: "Ghunnah: Depth and Duration",
        titleArabic: "الغنة",
        summary: "A nasal hum held about two counts — alive at shaddah, in ikhfa, and wherever the rules call for it.",
        content: {
          definition:
            "Ghunnah is the nasal resonance of the ن and م sound family. In the main rules it is held for about two counts while the mouth prepares the next letter. You will hear it at shaddah letters, in ikhfa, and after a sakin م before ي.",
          explanation:
            "Ghunnah is the nasal resonance that belongs to the ن and م family of sounds — the letters ي، ن، م، و carry this nasal quality wherever the rules require it. You feel it as a gentle hum in the nose while the mouth quietly prepares the next letter. Its standard duration is about two counts — roughly the length of saying 'one-two' at recitation speed. You will hear it in the main places of this course: ن or م carrying shaddah, as in النَّاسِ of 114:2; ikhfa, where a sakin ن hides into one of its following letters, as in مِن شَرِّ of 113:2 and الْإِنسَانَ of 55:3; and a sakin م before ي, as in لَمْ يَلِدْ of 112:3. Two adjustments keep it beautiful: do not stretch the hum into four or five counts, and do not let it collapse into a plain consonant with no nasal life at all. A simple test: say النَّاسِ while lightly touching your nose — you should feel a clean vibration for about two counts.",
          examples: [
            { arabic: "مَلِكِ النَّاسِ", reference: "114:2", transliteration: "maliki n-nas", note: "The shaddah on ن gives a clear, counted ghunnah of about two." },
            { arabic: "مِن شَرِّ مَا خَلَقَ", reference: "113:2", transliteration: "min sharri ma khalaq", note: "Ikhfa: the sakin ن of مِن hides into ش while the nasal hum holds." },
            { arabic: "لَمْ يَلِدْ", reference: "112:3", transliteration: "lam yalid", note: "The sakin م before ي is hidden with ghunnah — a nasal م blended toward ي." },
            { arabic: "خَلَقَ الْإِنسَانَ", reference: "55:3", transliteration: "khalaqa l-insan", note: "Ikhfa inside الْإِنسَانَ: the ن hums before س emerges." },
          ],
          commonMistakes: [
            "Stretching the nasal hum to four or more counts and slowing the rhythm noticeably.",
            "Dropping the nasality entirely, so an ikhfa sounds like a plain quick consonant.",
            "Humming from the throat instead of the nose, producing a strained rather than smooth sound.",
            "Applying ghunnah to every ن and م automatically, including the moving ones that carry vowels.",
          ],
          practice: [
            "Pinch test: recite النَّاسِ (114:2) with a fingertip on your nose and feel the two-count vibration.",
            "Hold the nasal in لَمْ يَلِدْ (112:3) for two counts, then release into the ي.",
            "Recite 113:1-2 slowly, counting one-two under your breath at مِن شَرِّ.",
          ],
          assessment: [
            {
              question: "Ghunnah is...",
              options: ["A nasal sound", "An echoing bounce", "A long vowel", "A required stop"],
              correctIndex: 0,
              explanation: "Ghunnah is the nasal resonance of the ن and م family. Echoes belong to qalqalah, and stops belong to waqf.",
            },
            {
              question: "The standard duration of ghunnah is about...",
              options: ["Two counts", "Six counts", "Half a count", "No count at all"],
              correctIndex: 0,
              explanation: "Ghunnah is measured at about two counts — enough to hear the nasal clearly, short enough to keep the flow graceful.",
            },
            {
              question: "In مِن شَرِّ (113:2), the sakin ن of مِن is...",
              options: ["Hidden with a nasal ghunnah", "Fully and clearly pronounced", "Changed into a م", "Dropped without any sound"],
              correctIndex: 0,
              explanation: "This is ikhfa: the ن hides into the following letter while a two-count nasal hum carries the moment.",
            },
          ],
        },
      },
      {
        id: "m9-l3",
        moduleKey: "m9",
        moduleTitle: "Advanced Topics",
        orderIndex: 3,
        title: "When Sakin Letters Meet",
        titleArabic: "التقاء الساكنين",
        summary: "Identical neighbors melt into one strengthened letter — the basics of idgham mutamathil — plus a look at sakht.",
        content: {
          definition:
            "When a sakin letter is followed by its identical twin, the pair merges into one strengthened letter; this is idgham mutamathil. A close cousin, idgham mithlayn, joins letters of the same makhraj with different shapes. A special echo called sakht accompanies merged ق and ط carrying shaddah.",
          explanation:
            "When a sakin letter is followed by its identical twin, the two melt into one strengthened letter — this is idgham mutamathil, and the mushaf shows it with a shaddah on the second letter. Hear it in الَّذِي of 114:5, where the sakin ل of the definite article merges into the lam of the word; in الْوَسْوَاسِ of 114:4, where س meets س; in النَّفَّاثَاتِ of 113:4, where ن meets ن; and in يُوَسْوِسُ of the same ayah, where the twin letters of the word join again. A close cousin called idgham mithlayn joins letters that share a makhraj but differ in shape — its details will come best from your teacher. One special case deserves a note: when ق or ط carries a shaddah, the first stroke keeps a faint qalqalah echo before merging — a slight pressure called sakht — and its clearest examples are best learned by ear with a qualified reciter. Practice the identical pairs slowly, feeling each doubled letter as one strong, single sound rather than two separate taps.",
          examples: [
            { arabic: "الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ", reference: "114:5", transliteration: "alladhi yuwaswisu fi suduri n-nas", note: "Two merges in one ayah: ل into ل in الَّذِي, and س into س in يُوَسْوِسُ." },
            { arabic: "مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ", reference: "114:4", transliteration: "min sharri l-waswasi l-khannas", note: "The س meets its twin in الْوَسْوَاسِ and melts into one shaddah." },
            { arabic: "وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ", reference: "113:4", transliteration: "wa min sharri n-naffathati fi l-uqad", note: "ن meets ن in النَّفَّاثَاتِ — one strengthened, nasal single letter." },
          ],
          commonMistakes: [
            "Pronouncing both letters of the pair separately, instead of one blended, doubled sound.",
            "Merging without strengthening — producing a single weak letter with no shaddah pressure.",
            "Applying heavy force to sakht pairs, when the echo should be faint and controlled.",
            "Forgetting the nasal quality when the merged pair involves ن, as in النَّفَّاثَاتِ.",
          ],
          practice: [
            "Recite الَّذِي (114:5) slowly five times, feeling one doubled ل rather than two separate letters.",
            "Find three merged pairs on a single mushaf page and mark each shaddah you discover.",
            "Listen to a trusted reciter's النَّفَّاثَاتِ (113:4) and imitate the single strong doubled ن.",
          ],
          assessment: [
            {
              question: "In الَّذِي (114:5), the sakin ل of the definite article...",
              options: ["Merges into the second ل, forming a shaddah", "Is read fully and separately", "Changes into a ن", "Is dropped without any sound"],
              correctIndex: 0,
              explanation: "Identical letters merge into one strengthened letter — idgham mutamathil — so the pair is heard as a single doubled ل.",
            },
            {
              question: "Idgham mutamathil joins...",
              options: ["Two identical letters", "Two long vowels", "A vowel with a sukun", "Two different words"],
              correctIndex: 0,
              explanation: "Mutamathil means identical: a sakin letter followed by its exact twin merges into one mushaddad letter.",
            },
            {
              question: "Sakht is the special faint echo attached to...",
              options: ["ق or ط carrying shaddah", "ن carrying sukun", "م at the end of a word", "ر carrying kasrah"],
              correctIndex: 0,
              explanation: "Sakht accompanies the merged pair when ق or ط carries a shaddah — a faint qalqalah pressure on the first stroke, best refined by ear.",
            },
          ],
        },
      },
      {
        id: "m9-l4",
        moduleKey: "m9",
        moduleTitle: "Advanced Topics",
        orderIndex: 4,
        title: "Advanced Rules in Real Recitation",
        titleArabic: "تطبيق الأحكام المتقدمة",
        summary: "Wasl and qat', ghunnah, merges, and stop echoes converge in the two closing surahs of the Quran.",
        content: {
          definition:
            "Advanced rules prove themselves only inside real recitation. This lesson walks famous ayahs where wasl and qat', ghunnah, merges, and stop echoes all appear together. The rhythm of recite, name, and continue turns knowledge into instinct.",
          explanation:
            "Advanced rules come alive only inside real recitation, so let the two closing surahs be your laboratory. In 114:1, قُلْ أَعُوذُ بِرَبِّ النَّاسِ, you meet hamzat al-qat' in أَعُوذُ and a ghunnah in النَّاسِ. In 114:4, مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ, three rules stack in one line: ikhfa in مِن شَرِّ, the identical merge in الْوَسْوَاسِ, and shaddah-with-ghunnah in الْخَنَّاسِ. In 114:5, الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ, the merges repeat and the ayah closes with another nasal doubled ن. Cross now to 113:3, وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ: a cutting hamza in إِذَا, and if you stop, qalqalah kubra on وَقَبْ. Then 113:4 gathers the doubled ن of النَّفَّاثَاتِ together with the stop echo of الْعُقَدْ. Recite each ayah, pause for one breath, quietly name the rules you just used, and continue. This rhythm — recite, name, continue — turns rule knowledge into instinct within a few steady sessions.",
          examples: [
            { arabic: "قُلْ أَعُوذُ بِرَبِّ النَّاسِ", reference: "114:1", transliteration: "Qul a-udhu bi-rabbi n-nas", note: "Hamzat al-qat' in أَعُوذُ and a clear ghunnah in النَّاسِ." },
            { arabic: "مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ", reference: "114:4", transliteration: "min sharri l-waswasi l-khannas", note: "Three advanced rules stacked in a single line." },
            { arabic: "وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ", reference: "113:3", transliteration: "wa min sharri ghasiqin idha waqab", note: "A cutting hamza in إِذَا, and at a stop, qalqalah kubra on وَقَبْ." },
          ],
          commonMistakes: [
            "Memorizing rule names but never hearing them while reading connected text.",
            "Losing the melody entirely to analysis, so recitation sounds like a rule checklist.",
            "Reviewing advanced rules once and expecting them to stick without spaced repetition.",
            "Skipping the stop echoes at الْعُقَدْ and وَقَبْ because the lines feel familiar.",
          ],
          practice: [
            "Recite Surah 114 fully, pausing after each ayah to name one rule you just applied.",
            "Do the same for Surah 113, listening specifically for وَقَبْ and الْعُقَدْ stop echoes.",
            "Note one question about any advanced rule and bring it to your next teacher review.",
          ],
          assessment: [
            {
              question: "In إِذَا وَقَبَ (113:3), stopping on وَقَبْ applies...",
              options: ["Qalqalah kubra", "Ikhfa", "Ghunnah", "Tarqiq"],
              correctIndex: 0,
              explanation: "The ب of وَقَبَ is a qalqalah letter; stopping there gives the firm kubra echo — وَقَبْ.",
            },
            {
              question: "Which rule appears in الْخَنَّاسِ (114:4)?",
              options: ["Shaddah with ghunnah", "Qalqalah", "Hamzat al-qat'", "Tafkhim of ر"],
              correctIndex: 0,
              explanation: "The shaddah on the doubled ن brings a clear, counted ghunnah. No qalqalah letters, hamzas, or ر appear in this word.",
            },
            {
              question: "The best way to keep advanced rules alive is...",
              options: ["Short, regular applied review inside real recitation", "Reading rule lists only", "Reciting without ever listening", "Studying the rules a single time"],
              correctIndex: 0,
              explanation: "Rules become instinct through the rhythm of recite, name, and continue — repeated in short, steady sessions.",
            },
          ],
        },
      },
    ],
  },
  {
    key: "m10",
    title: "Applied Tajweed",
    lessons: [
      {
        id: "m10-l1",
        moduleKey: "m10",
        moduleTitle: "Applied Tajweed",
        orderIndex: 1,
        title: "Running a Guided Ayah Practice",
        titleArabic: "التدريب الموجه على الآي",
        summary: "A calm five-step loop — preview, listen, mark, recite, record — that trains eyes, ears, and voice together.",
        content: {
          definition:
            "A guided ayah practice is a short, repeatable loop that trains eyes, ears, and voice together. You preview, listen, mark, recite, and record — in that order. Ten focused minutes of the loop outlast an hour of aimless repetition.",
          explanation:
            "A guided ayah practice is a short, repeatable loop that trains eyes, ears, and voice together. Step one: choose a brief, familiar passage — Surat Al-Ikhlas or the opening of Al-Falaq are ideal. Step two: listen once to a trusted reciter with your mushaf open, doing nothing but listening. Step three: mark the rules lightly in pencil — qalqalah letters, heavy and light letters, shaddahs, stopping points. Step four: recite the passage slowly, letting the marks lead, and repeat it two or three times, easing toward a natural pace. Step five: record yourself, then listen with kindness, comparing your marks against your sound, and note exactly one thing to improve tomorrow. On 112:1, for example, you would mark the heavy lam of اللَّهُ and the stop echo on أَحَدْ; on 1:6, the light ر of الصِّرَاطَ and the joining alif of اهْدِنَا. Ten focused minutes of this loop each day will outpace an hour of aimless repetition — and it keeps recitation gentle, deliberate, and encouraging.",
          examples: [
            { arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ", reference: "112:1", transliteration: "Qul huwa Allahu ahad", note: "Mark the heavy lam of اللَّهُ and the stop echo on أَحَدْ before reciting." },
            { arabic: "اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ", reference: "1:6", transliteration: "Ihdina s-sirata l-mustaqim", note: "Mark the light ر of الصِّرَاطَ and the joining alif of اهْدِنَا." },
            { arabic: "وَلَا يَئُودُهُ حِفْظُهُمَا", reference: "2:255", transliteration: "wa la ya-uduhu hifzuhuma", note: "Mark the sughra echo on the د of يَئُودُهُ as an advanced practice item." },
          ],
          commonMistakes: [
            "Skipping the listening step and jumping straight into reciting from the page.",
            "Marking the rules carefully but then reciting at full speed, ignoring the very marks you made.",
            "Judging your recording harshly instead of noting one specific, fixable improvement.",
            "Choosing passages too long for one session, so the loop never completes.",
          ],
          practice: [
            "Run the full five-step loop on 112:1-4 today, ending with one recording.",
            "Repeat the loop tomorrow on 1:6, keeping the session under ten minutes.",
            "Keep a one-line journal after each loop: passage, date, and the single improvement for next time.",
          ],
          assessment: [
            {
              question: "What comes first in the guided practice loop?",
              options: ["Listening attentively to the passage", "Recording yourself", "Testing your memory", "Memorizing rule definitions"],
              correctIndex: 0,
              explanation: "The ear leads the loop: one attentive listen with the mushaf open sets the model your voice will follow.",
            },
            {
              question: "After reciting, the healthiest next step is...",
              options: ["Recording and comparing kindly", "Stopping all practice", "Speeding up immediately", "Skipping the review"],
              correctIndex: 0,
              explanation: "A kind recording check, with exactly one noted improvement, closes the loop and sets up tomorrow's progress.",
            },
            {
              question: "A good practice passage is...",
              options: ["Short and familiar", "The longest surah available", "A random page each day", "Only the hardest words"],
              correctIndex: 0,
              explanation: "Short, familiar passages let the whole loop finish inside ten focused minutes — which is what builds steady skill.",
            },
          ],
        },
      },
      {
        id: "m10-l2",
        moduleKey: "m10",
        moduleTitle: "Applied Tajweed",
        orderIndex: 2,
        title: "A Strategy for Identifying Rules",
        titleArabic: "استراتيجية تحديد الأحكام",
        summary: "Scan the page in a fixed order — echo letters, hamzas, shaddahs, sakin ن and م, then ر and lam.",
        content: {
          definition:
            "Identifying rules becomes easy with a fixed scanning order, so your eyes always know where to look next. You move from echo letters to hamzas, shaddahs, sakin ن and م, then ر and lam, and finally stopping points. Scan before reciting so the marks serve the voice.",
          explanation:
            "Identifying rules is easiest with a fixed scanning order, so your eyes always know where to look next. Begin with the echo letters: any sakin ق، ط، ب، ج، د gets a small mark for qalqalah. Second, check the hamzas: wasl or qat'? Third, find the shaddahs — each one hints at a merge or a ghunnah. Fourth, locate sakin ن and م and trace the letter that follows each of them. Fifth, inspect every ر for its vowel color. Sixth, spot the lam of Allah. Finally, decide your stopping points. Apply the scan to 113:1: أَعُوذُ opens with a cutting hamza, بِرَبِّ carries a heavy ر with fathah, and stopping on الْفَلَقْ echoes the ق. In 113:4 you will find the merge of النَّفَّاثَاتِ and the stop echo of الْعُقَدْ. Scan before you recite, not during — the marks then serve the voice instead of competing with it. With two or three weeks of this fixed order, recognition becomes almost instant, and the page begins to explain itself.",
          examples: [
            { arabic: "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ", reference: "113:1", transliteration: "Qul a-udhu bi-rabbi l-falaq", note: "Scan finds: hamzat al-qat' in أَعُوذُ, a heavy ر in بِرَبِّ, and a stop echo on الْفَلَقْ." },
            { arabic: "وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ", reference: "113:4", transliteration: "wa min sharri n-naffathati fi l-uqad", note: "Scan finds: ikhfa at مِن شَرِّ, the doubled ن merge, and a stop echo on الْعُقَدْ." },
            { arabic: "مِن شَرِّ مَا خَلَقَ", reference: "113:2", transliteration: "min sharri ma khalaq", note: "Scan finds: ikhfa at مِن شَرِّ and a light ر carrying kasrah in شَرِّ." },
          ],
          commonMistakes: [
            "Hunting rules letter by letter in random order, so some categories are always missed.",
            "Forgetting the stopping points until the moment breath runs out mid-phrase.",
            "Trying to scan an entire long surah in one session instead of a few ayahs.",
            "Scanning while reciting at the same time, so the eyes and voice compete for attention.",
          ],
          practice: [
            "Apply the full scan to 113:1-2 with a pencil, then recite the two ayahs following your marks.",
            "Scan 113:4 once and count how many rules you found; repeat tomorrow and compare the counts.",
            "Recite a passage you already scanned without the page, then check which marks you remembered.",
          ],
          assessment: [
            {
              question: "In the scanning strategy, what do you check for first?",
              options: ["Sakin qalqalah letters", "The longest ayahs", "Word counts", "Chapter names"],
              correctIndex: 0,
              explanation: "The scan opens with the echo letters ق، ط، ب، ج، د carrying sukun, then moves through hamzas, shaddahs, and the rest in fixed order.",
            },
            {
              question: "Seeing النَّفَّاثَاتِ on the page signals...",
              options: ["A merge of identical letters", "A required stop", "Qalqalah", "Tarqiq of ر"],
              correctIndex: 0,
              explanation: "The shaddah on the doubled ن shows the نْن pair merging — idgham mutamathil — with a nasal ghunnah you can hear immediately.",
            },
            {
              question: "In بِرَبِّ (113:1), the ر is...",
              options: ["Heavy, because it carries fathah", "Light, because it carries kasrah", "Echoed", "Merged"],
              correctIndex: 0,
              explanation: "The ر of بِرَبِّ carries fathah, and fathah makes ر heavy — a quick win for your scan.",
            },
          ],
        },
      },
      {
        id: "m10-l3",
        moduleKey: "m10",
        moduleTitle: "Applied Tajweed",
        orderIndex: 3,
        title: "Listening, Self-Assessment, and Teacher Review",
        titleArabic: "الإصغاء والتقييم ومراجعة المعلم",
        summary: "Train the ear with echo practice, grade yourself gently, and arrive at teacher review with specific questions.",
        content: {
          definition:
            "Listening can be trained on purpose through echo repetition and gentle shadowing. Self-assessment works best as a weekly, kind, structured review of a fixed passage. Teacher review lands best when you arrive with specific questions and prepared recordings.",
          explanation:
            "Listening is a skill you can train on purpose. Use the echo method: play one short phrase from a trusted reciter, pause, and repeat it back, imitating rhythm and rules; then try shadowing, reciting along quietly a half-beat behind. For self-assessment, score yourself gently from one to five on four tracks — letter accuracy, rule application, stopping, and flow — and celebrate any movement, not only perfection. Recording weekly in the same passage, such as 94:5-6, gives you an honest progress tape to look back on. Before a teacher review, prepare two things: a short passage you have practiced well, and two or three specific questions, such as 'Is my stop echo on الصَّمَدْ too strong?' or 'Is my lam light in بِسْمِ اللَّهِ?' Specific questions honor your teacher's time and return precise guidance in exchange. Bring your recordings and your marked mushaf page with you. Review, adjust, and return — steady cycles like this are how tajweed quietly becomes second nature.",
          examples: [
            { arabic: "اللَّهُ الصَّمَدُ", reference: "112:2", transliteration: "Allahu s-samad", note: "A perfect self-check question: is my stop echo on الصَّمَدْ balanced?" },
            { arabic: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ", reference: "1:1", transliteration: "Bismillahi r-rahmani r-rahim", note: "Check the light lam of Allah against the heavy ر pair in the same line." },
            { arabic: "إِنَّ مَعَ الْعُسْرِ يُسْرًا", reference: "94:6", transliteration: "inna ma-a l-usri yusra", note: "A lovely echo-practice phrase: listen once, repeat once, compare once." },
          ],
          commonMistakes: [
            "Comparing your voice with master reciters harshly instead of tracking your own progress.",
            "Recording so rarely that no honest picture of your recitation ever forms.",
            "Asking teachers vague questions that cannot return specific, actionable guidance.",
            "Grading only the mistakes and never acknowledging genuine improvement week to week.",
          ],
          practice: [
            "Shadow 94:5-6 three times: listen, repeat from the sound, then read with the page.",
            "Write two specific rule questions from your most recent recording to bring to your teacher.",
            "Schedule a review session and prepare one marked page and one recording to share.",
          ],
          assessment: [
            {
              question: "In echo practice, you...",
              options: ["Repeat each phrase after the reciter", "Read silently only", "Skip the reciter entirely", "Recite from memory first"],
              correctIndex: 0,
              explanation: "The echo method pairs your ear and voice: one phrase from the reciter, then your immediate, attentive repeat.",
            },
            {
              question: "The best questions for a teacher review are...",
              options: ["Specific and rule-focused", "General and vague", "Only about speed", "Only about memorization"],
              correctIndex: 0,
              explanation: "A question like 'Is my stop echo on الصَّمَدْ too strong?' gives your teacher a precise point to listen for and correct.",
            },
            {
              question: "Self-assessment should be...",
              options: ["Gentle and consistent", "Harsh and rare", "Avoided entirely", "Focused only on errors"],
              correctIndex: 0,
              explanation: "Kind, weekly review on fixed tracks builds an honest picture — and celebrating progress keeps motivation alive.",
            },
          ],
        },
      },
    ],
  },
]

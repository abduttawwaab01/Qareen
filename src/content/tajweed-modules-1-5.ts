/**
 * Tajweed Academy — Modules 1–5 content seeds.
 * Riwayah: Hafs 'an 'Asim (the narration followed by most of the Muslim world).
 * Sourcing policy: every Arabic example is a short, verifiable Qur'anic phrase
 * with its correct surah:ayah reference. No hadith or scholar quotations are used.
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

export const TAJWEED_MODULES_A: { key: string; title: string; lessons: TajweedLessonSeed[] }[] = [
  {
    key: "m1",
    title: "Foundations",
    lessons: [
      {
        id: "m1-l1",
        moduleKey: "m1",
        moduleTitle: "Foundations",
        orderIndex: 1,
        title: "What Tajweed Is and Why It Matters",
        titleArabic: "التَّجْوِيد وَأَهَمِّيَّتُهُ",
        summary: "Tajweed is the art of reciting every letter from its correct place with its proper qualities, so the Qur'an sounds exactly as it was revealed.",
        content: {
          definition:
            "Tajweed means to make something excellent or well-formed. As a recitation science, it is the set of rules that governs where each letter of the Qur'an is articulated and how it is pronounced. It preserves the precise sound of the revelation as it has been passed down through unbroken chains of teachers.",
          explanation:
            "The Qur'an was revealed in Arabic and passed on through spoken recitation long before it reached printed pages. The Prophet ﷺ taught his companions to read with care, and as Islam spread, scholars developed tajweed into a precise science so that every generation could reproduce the same sounds they had received. This course follows the reading of Hafs 'an 'Asim, the narration used by most of the Muslim world today. Articulation matters because letters are meaningful building blocks: when ح and ه, or ق and ك, are pronounced from the wrong place, the sound can drift into a different word entirely, and the meaning of an ayah can be disturbed. Tajweed protects against that drift. Approach it calmly: every learner begins with imperfect sounds, and steady, gentle practice is exactly how students of recitation have trained for centuries.",
          examples: [
            {
              arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ",
              reference: "112:1",
              transliteration: "Qul huwa Allahu ahad",
              note: "A complete sentence every learner knows — recite it slowly, giving each letter its full right.",
            },
            {
              arabic: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
              reference: "1:1",
              transliteration: "Bismillahi r-Rahmani r-Rahim",
              note: "Listen for the crisp م in بِسْمِ and the long vowels of الرَّحْمَٰنِ الرَّحِيمِ in this one opening phrase.",
            },
            {
              arabic: "اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ",
              reference: "1:6",
              transliteration: "Ihdina s-sirata l-mustaqim",
              note: "Notice the long ا vowels and the strong ض — a famous letter for careful mouths.",
            },
          ],
          commonMistakes: [
            "Reciting so quickly that letters are swallowed and heavy and light sounds blur together.",
            "Treating tajweed as an optional extra rather than a calm way of honoring the recitation.",
            "Comparing yourself to fluent reciters and feeling discouraged instead of noticing steady progress.",
          ],
          practice: [
            "Recite Al-Ikhlas (112:1-4) slowly, focusing on one clear letter at a time.",
            "Listen to a slow, clear reciter and imitate one ayah at a time, pausing between attempts.",
            "Say every new rule aloud as you learn it, so your mouth practices while your mind understands.",
          ],
          assessment: [
            {
              question: "What does the word tajweed literally convey?",
              options: ["To memorize rapidly", "To make something excellent or well", "To translate into another language", "To recite without moving the lips"],
              correctIndex: 1,
              explanation:
                "The root of tajweed carries the sense of making a thing good and excellent; in recitation it means giving every letter its right of correct articulation and qualities.",
            },
            {
              question: "Which riwayah does this course follow?",
              options: ["Warsh 'an Nafi'", "Hafs 'an 'Asim", "Qalun 'an Nafi'", "Al-Bazzi 'an Ibn Kathir"],
              correctIndex: 1,
              explanation:
                "Hafs 'an 'Asim is the narration followed by the majority of the Muslim world, and this course keeps to it consistently across all lessons.",
            },
            {
              question: "Why is careful articulation important in recitation?",
              options: ["It makes the recitation louder", "It changes how long a surah takes to read", "It preserves each word's exact sound, protecting the meaning", "It is only needed when leading prayers"],
              correctIndex: 2,
              explanation:
                "Letters pronounced from the wrong place can drift into different words; correct articulation protects the precise sound and meaning of the revelation.",
            },
          ],
        },
      },
      {
        id: "m1-l2",
        moduleKey: "m1",
        moduleTitle: "Foundations",
        orderIndex: 2,
        title: "Arabic Letter Recognition",
        titleArabic: "التَّعَرُّف عَلَى الحُرُوف",
        summary: "Learn the 28 letters, their shapes in the mushaf, and the vowel marks that control how they sound.",
        content: {
          definition:
            "The Arabic alphabet has 28 letters written from right to left, each with distinct isolated, initial, medial, and final shapes. Short vowel marks (harakat) — fatha, damma, and kasra — sit above or below letters, while sukoon marks a vowelless letter and shaddah marks a doubled one.",
          explanation:
            "The mushaf presents Arabic in flowing script, where a letter changes shape depending on its position, and small marks above and below carry the vowels. The three short vowels are fatha with an a sound, damma with a u sound, and kasra with an i sound. A small circle marks sukoon, a letter without a vowel, while shaddah doubles a letter so it closes one beat and then opens with its vowel. Long vowels appear when alif, waw, or ya follow a matching short vowel. The Uthmani script used in Qur'an printing adds a few special marks, such as the small superscript alif in الرَّحْمَٰنِ, so read gently and do not let unfamiliar shapes discourage you. Strong letter recognition makes every later tajweed rule easier, because you can see the rule forming on the page before your tongue produces it.",
          examples: [
            {
              arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ",
              reference: "112:1",
              transliteration: "Qul huwa Allahu ahad",
              note: "Contains ق, ل, ه, و, د, أ and a long و in هُوَ — name each letter before reciting.",
            },
            {
              arabic: "اللَّهُ الصَّمَدُ",
              reference: "112:2",
              transliteration: "Allahu s-samad",
              note: "Two shaddah letters (لَّ and صَّ) — each is recited as a doubled sound.",
            },
            {
              arabic: "وَالْقُرْآنِ الْحَكِيمِ",
              reference: "36:2",
              transliteration: "wal-qur'ani l-hakim",
              note: "A long line of distinct letters: و ق ر آ ن ح ك م. The آ shows a long alif.",
            },
          ],
          commonMistakes: [
            "Confusing look-alike letters such as ب ت ث, ج ح خ, د ذ, or ر ز.",
            "Ignoring the harakat and guessing vowel sounds from memory of the recitation.",
            "Reading a shaddah letter as a single letter instead of a doubled sound.",
          ],
          practice: [
            "Write or trace the 28 letters and say each name and sound aloud.",
            "Take one ayah of Al-Fatiha and identify every letter with its harakah before reciting it.",
            "Drill look-alike letter pairs by reading them in mixed order until you distinguish them instantly.",
          ],
          assessment: [
            {
              question: "How many letters are in the Arabic alphabet?",
              options: ["26", "28", "29 written characters but 28 letters", "32"],
              correctIndex: 1,
              explanation:
                "The Arabic alphabet has 28 letters; the hamza is treated as a separate sound rather than one of the 28 letters.",
            },
            {
              question: "What does a shaddah indicate?",
              options: ["The letter is silent", "The letter is doubled: it closes one beat then opens with its vowel", "The letter is long", "The letter is heavy"],
              correctIndex: 1,
              explanation:
                "A shaddah merges two letters into one written shape: the first is held with sukoon and the second opens with the vowel, creating a strong doubled beat.",
            },
            {
              question: "Which of these is a set of look-alike letters worth drilling carefully?",
              options: ["ب ت ث and د ذ", "ل ق ن", "م و ه", "ي alone"],
              correctIndex: 0,
              explanation:
                "ب ت ث differ only in their dots, and د ذ likewise; drilling such sets protects accurate recognition at reciting speed.",
            },
          ],
        },
      },
      {
        id: "m1-l3",
        moduleKey: "m1",
        moduleTitle: "Foundations",
        orderIndex: 3,
        title: "Awareness of Correct Articulation",
        titleArabic: "الوَعْي بِالتَّلَفُّظ الصَّحِيح",
        summary: "Recitation is a physical act — learn to notice where each sound forms in your mouth while you recite.",
        content: {
          definition:
            "Correct articulation awareness means noticing where and how each sound forms in the mouth, throat, and lips while you recite. It is the habit of reciting with conscious attention instead of relying on muscle memory alone.",
          explanation:
            "Recitation is a physical act. Every sound begins somewhere specific: some letters rise from the throat, some roll from the tongue tip, and some seal the lips. When you recite on autopilot, the mouth takes shortcuts, and small errors quietly settle in. The remedy is conscious attention — the same quality the Qur'an points to when it commands measured recitation in Surah Al-Muzzammil. Practical awareness means feeling your articulators as you recite: notice the lips close for م and ب, feel the tongue tap for د and ت, and sense the throat engage for ح and ع. Give shaddah letters their full doubled beat, and give each long vowel its complete count. This kind of noticing is not self-criticism; it is simple observation. Over time, awareness turns into habit, and correct sound becomes your natural default rather than something you must force.",
          examples: [
            {
              arabic: "وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا",
              reference: "73:4",
              transliteration: "wa rattili l-qur'ana tartila",
              note: "The Qur'an itself invites measured, careful recitation — tarteel is the model for this whole course.",
            },
            {
              arabic: "مِن شَرِّ مَا خَلَقَ",
              reference: "113:2",
              transliteration: "min sharri ma khalaq",
              note: "شَرِّ carries a shaddah: feel the doubled ر close and open again.",
            },
            {
              arabic: "خَلَقَ الْإِنسَانَ",
              reference: "55:3",
              transliteration: "khalaqa l-insana",
              note: "Three different articulators in three letters: خ from the throat, ل from the tongue edge, ن from the tongue tip with nasal tone.",
            },
          ],
          commonMistakes: [
            "Reciting at conversational speed, leaving no room to feel each articulation point.",
            "Guessing tongue placement instead of checking how a letter actually feels in your own mouth.",
            "Skipping the doubled beat of shaddah letters, so strength drops out of the recitation.",
          ],
          practice: [
            "Recite one ayah in front of a mirror and watch your lips and jaw as each letter forms.",
            "Record yourself reciting Al-Fatiha once a week and compare the recordings over time.",
            "Recite Al-Fatiha slowly while giving special attention to the throat letters ح, ع, and غ in 1:7.",
          ],
          assessment: [
            {
              question: "What is tarteel?",
              options: ["Reciting as fast as possible", "Measured, deliberate recitation", "Reciting silently in the heart", "Translating while reciting"],
              correctIndex: 1,
              explanation:
                "Surah Al-Muzzammil 73:4 commands وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا — recite the Qur'an in measured, unhurried tones, which is the standard this course encourages.",
            },
            {
              question: "Where does the letter خ form its sound?",
              options: ["At the lips", "At the tip of the tongue", "In the upper part of the throat", "In the nasal passage"],
              correctIndex: 2,
              explanation:
                "خ rises from the upper part of the throat, near the mouth; contrasting it with the deeper ح builds strong articulation awareness.",
            },
            {
              question: "Which habit best builds articulation awareness?",
              options: ["Reciting at conversation speed", "Reciting slowly while noticing where each sound forms", "Studying translation only", "Listening without ever reciting aloud"],
              correctIndex: 1,
              explanation:
                "Awareness grows when production and observation happen together: slow recitation with attention to the lips, tongue, and throat.",
            },
          ],
        },
      },
      {
        id: "m1-l4",
        moduleKey: "m1",
        moduleTitle: "Foundations",
        orderIndex: 4,
        title: "Introduction to Makharij al-Huruf",
        titleArabic: "مُقَدِّمَة فِي مَخَارِج الحُرُوف",
        summary: "Meet the map of articulation points: five regions that host the seventeen classical makharij of the Arabic letters.",
        content: {
          definition:
            "A makhraj (plural: makharij) is the exact place where a letter's sound originates and the way it exits. Classical scholars of recitation mapped five main regions containing seventeen articulation points.",
          explanation:
            "Think of the mouth as a small building with five floors. The empty space above the tongue, called al-jawf, hosts the three long vowels. The throat, al-halq, produces six letters: the deep hamza and ha, the middle ayn and haa, and the nearest ghayn and kha. The tongue, al-lisan, is the busiest region, covering most of the alphabet from the deep ق down to the tip letters ن, ل, and ر. The lips, ash-shafatan, produce ف, ب, م, and و, and the nasal passage above gives the ghunnah its humming quality. You do not need to memorize every point today; this lesson builds the map. What matters now is the idea that each letter owns an address, and that similar-sounding neighbors, like ق and ك or ص and س, live at different addresses. Module two will visit each region with focused practice.",
          examples: [
            {
              arabic: "الْحَيُّ الْقَيُّومُ",
              reference: "2:255",
              transliteration: "al-hayyu l-qayyum",
              note: "ح rises from the throat while ق comes from the deepest part of the tongue — two different addresses in one phrase.",
            },
            {
              arabic: "عَمَّ يَتَسَاءَلُونَ",
              reference: "78:1",
              transliteration: "'amma yatasa'alun",
              note: "ع rises from the middle of the throat; م closes the lips with a nasal tone.",
            },
            {
              arabic: "خَلَقَ الْإِنسَانَ",
              reference: "55:3",
              transliteration: "khalaqa l-insana",
              note: "Three regions in one phrase: خ throat, ل tongue, ن tongue tip with nasal ghunnah.",
            },
          ],
          commonMistakes: [
            "Pronouncing ح like ه, flattening a throat letter into a breath sound.",
            "Pronouncing ق like ك, pulling a deep tongue letter forward.",
            "Assuming that letters which look or sound similar must share the same makhraj.",
          ],
          practice: [
            "Place a finger lightly on your throat and recite ء, ه, ع, ح, غ, خ to feel them engage.",
            "Say قُلْ then كَلَامَ a few times to feel how ق sits deeper than ك.",
            "Recite Surah Ar-Rahman 55:1-4 slowly, naming the region of each letter as you go.",
          ],
          assessment: [
            {
              question: "What is a makhraj?",
              options: ["A vowel mark", "The exact place where a letter's sound originates and exits", "A recitation speed", "A style of writing"],
              correctIndex: 1,
              explanation:
                "Makhraj means articulation point: the position in the mouth, throat, or nasal passage where a letter's sound begins.",
            },
            {
              question: "How many main articulation regions do teachers usually describe?",
              options: ["Three", "Four", "Five", "Seven"],
              correctIndex: 2,
              explanation:
                "The jawf, throat, tongue, lips, and nasal passage together host the seventeen classical articulation points.",
            },
            {
              question: "Which letters belong to the throat region?",
              options: ["ء ه ع ح غ خ", "ق ك ج ش", "م ب و ف", "ص س ز"],
              correctIndex: 0,
              explanation:
                "The six throat letters are hamza, ha, ayn, haa, ghayn, and kha — they will return in module three as the letters of izhar halqi.",
            },
          ],
        },
      },
    ],
  },
  {
    key: "m2",
    title: "Makharij and Sifat",
    lessons: [
      {
        id: "m2-l1",
        moduleKey: "m2",
        moduleTitle: "Makharij and Sifat",
        orderIndex: 1,
        title: "Major Articulation Regions",
        titleArabic: "مَنَاطِق المَخَارِج الكُبْرَى",
        summary: "The seventeen makharij group neatly into four practical regions: throat, tongue, lips, and nasal passage.",
        content: {
          definition:
            "Most tajweed teachers group the seventeen makharij into four practical regions: the throat (halq), the tongue (lisan), the lips (shafatan), and the nasal passage (khaysum). The empty mouth space (jawf) hosts the three long-vowel letters.",
          explanation:
            "Grouping the seventeen makharij into four practical regions keeps learning manageable. The throat produces the letters ء, ه, ع, ح, غ, خ. Listen to how they contrast in أَعُوذُ: the hamza starts at the very bottom of the throat while ع rises slightly higher. The tongue hosts the largest family, from deep ق to the tip letters ن, ل, and ر. The lips produce ف with the teeth touching the inner lip, ب and م with closed lips, and rounded و. Finally, the nasal passage gives ن, م, and the ghunnah their resonance; hum م while gently pinching your nose and you will feel it cut off. Train region awareness with contrast pairs, such as ق against ك, ح against خ, and ع against the hamza. Once the four regions feel familiar in your own mouth, the precise points in the next lesson will settle quickly.",
          examples: [
            {
              arabic: "قُلْ أَعُوذُ بِرَبِّ النَّاسِ",
              reference: "114:1",
              transliteration: "a'udhu bi-rabbi n-nas",
              note: "One ayah, four regions: ء and ع in the throat, ر on the tongue, ب at the lips, ن with nasal tone.",
            },
            {
              arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ",
              reference: "112:1",
              transliteration: "Qul huwa Allahu ahad",
              note: "ق from the deep tongue, ل from its edges, ه from the throat, م from the lips.",
            },
            {
              arabic: "وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ",
              reference: "113:5",
              transliteration: "wa min sharri hasidin idha hasad",
              note: "م lips, ش tongue, ح throat, ن nasal — every region appears in a single ayah.",
            },
          ],
          commonMistakes: [
            "Flattening throat letters like ح and ع into ordinary mouth sounds.",
            "Closing the lips for ن the way they close for م, losing the nasal quality.",
            "Merging ق into ك so that deep and near tongue letters sound identical.",
          ],
          practice: [
            "Map the letters of 114:1 to their regions aloud before reciting the ayah.",
            "Recite the contrast pairs ق/ك, ح/خ, and ع/ء ten times each, feeling the different depths.",
            "Hum م with your nostrils gently closed to confirm where the ghunnah lives.",
          ],
          assessment: [
            {
              question: "Which region produces غ and خ?",
              options: ["The lips", "The throat", "The nasal passage", "The empty mouth space"],
              correctIndex: 1,
              explanation:
                "غ and خ come from the nearest part of the throat, just above the tongue root.",
            },
            {
              question: "The ghunnah resonates primarily in the…",
              options: ["Cheeks", "Nasal passage", "Chest", "Jaw"],
              correctIndex: 1,
              explanation:
                "The ghunnah is a nasal tone produced in the nasal passage; it colors ن, م, and several merging rules you will meet in module three.",
            },
            {
              question: "ف is articulated between…",
              options: ["Both lips pressed together", "The inner lower lip and the edges of the upper front teeth", "The tongue tip and the palate", "The throat and the tongue root"],
              correctIndex: 1,
              explanation:
                "ف forms where the inner part of the lower lip meets the edges of the two upper front teeth.",
            },
          ],
        },
      },
      {
        id: "m2-l2",
        moduleKey: "m2",
        moduleTitle: "Makharij and Sifat",
        orderIndex: 2,
        title: "Individual Articulation Points Overview",
        titleArabic: "نَظَرَة عَلَى المَخَارِج",
        summary: "A guided tour of all seventeen makharij, walking the tongue from back to tip before finishing at the lips and throat.",
        content: {
          definition:
            "Within the four regions, scholars count seventeen precise makharij. For example, ق and ك sit one level apart at the back of the tongue, while ظ, ت, and د share a single point at the roots of the two upper front teeth, with ط adding extra pressure there.",
          explanation:
            "Walk the tongue from back to tip and the seventeen points unfold in order. Deepest sits ق against the upper throat area, with ك slightly lower and nearer. The middle of the tongue meets the palate for ج, ش, and ي. The wide edge of the tongue produces ض as it presses against the upper molars, which is why this letter is famously challenging for new learners. The sides then serve ل, and the tip serves ن and ر, each with its own touch and texture. The tip group continues: ظ, ت, د, ط at the roots of the upper front teeth; ص, س, ز just above the lower teeth; and ث near their edges. The lips add ف, ب, م, و, and the throat completes the map with ء, ه, ع, ح, غ, خ. Do not chase perfection alone — a teacher's ear, or careful comparison with clear recordings, refines these positions faster than description ever can.",
          examples: [
            {
              arabic: "الرَّحْمَٰنِ الرَّحِيمِ",
              reference: "1:3",
              transliteration: "ar-rahmani r-rahim",
              note: "ر from the tongue tip, ح from mid-throat, م at the lips, ن at the tip with nasal tone — four points in two words.",
            },
            {
              arabic: "صِرَاطَ الْمُسْتَقِيمَ",
              reference: "1:6",
              transliteration: "sirata l-mustaqim",
              note: "A precise-point workout: ص near the lower teeth, ط pressed at the upper teeth roots, ق deep in the tongue.",
            },
            {
              arabic: "يَا أَيُّهَا الْمُزَّمِّلُ",
              reference: "73:1",
              transliteration: "ya ayyuha l-muzzammil",
              note: "أ deep throat, يّ mid-tongue doubled, ز near the lower teeth, ل at the tongue edge, م at the lips.",
            },
          ],
          commonMistakes: [
            "Pulling ق forward until it sounds like ك.",
            "Pronouncing ض as د or ز, losing the side-of-tongue press.",
            "Reciting ر without its tap and ث as س or ت, blurring distinct points.",
          ],
          practice: [
            "Say the minimal pairs ق/ك and ط/ت slowly, articulating each from its own point.",
            "Recite 1:1-3 and name the makhraj of each letter in a whisper before voicing it.",
            "Ask a teacher or use a clear recording to check your ض and ظ, the two most commonly drifted letters.",
          ],
          assessment: [
            {
              question: "How many classical makharij do scholars count in total?",
              options: ["Twelve", "Fifteen", "Seventeen", "Twenty"],
              correctIndex: 2,
              explanation:
                "The classical count is seventeen articulation points, distributed across the throat, tongue, lips, nasal passage, and jawf.",
            },
            {
              question: "Which letter is articulated from the deepest part of the tongue?",
              options: ["ك", "ق", "ج", "ل"],
              correctIndex: 1,
              explanation:
                "ق is produced from the extreme back of the tongue against the upper throat area; ك sits one level lower and nearer.",
            },
            {
              question: "The letter ض is produced by…",
              options: ["The tongue tip tapping the teeth", "The edge of the tongue pressing against the upper molars", "Both lips together", "The middle of the throat"],
              correctIndex: 1,
              explanation:
                "ض uses the side of the tongue pressing against the upper molars, which gives it its full, heavy character.",
            },
          ],
        },
      },
      {
        id: "m2-l3",
        moduleKey: "m2",
        moduleTitle: "Makharij and Sifat",
        orderIndex: 3,
        title: "Sifat: Heavy vs Light Letters (Tafkhim and Tarqiq)",
        titleArabic: "التَّفخِيم والتَّرقِيق",
        summary: "Qualities matter as much as places: learn which letters sound heavy, which stay light, and how vowels modulate them.",
        content: {
          definition:
            "Sifat are the qualities that accompany a letter's sound as it leaves its makhraj. Tafkhim (heaviness) fills the mouth with a deep, full resonance, while tarqiq (lightness) keeps a letter thin and bright.",
          explanation:
            "The heavy group خ, ص, ض, ط, ظ, غ, ق resonates with fullness, while light letters stay thin. Three vowels modulate this weight: a heavy letter is heaviest before fatha, slightly softer before damma, and lightest before kasra, yet it never becomes fully thin. Light letters remain light regardless of their vowels. Two special cases deserve early attention. The letter ق is always heavy, which is why قُلْ sounds round and full. The letter ر follows the vowel before it: recited light in الرَّحِيمِ, where a kasra precedes, and heavy in تَرْتِيلًا, where ر is sakin after a fatha. Notice also how neighboring letters lean along: when ق is heavy, the letters around it share a touch of that weight. Practice by feel rather than by theory — recite the heavy letters slowly, sense the mouth fill, then compare with a light letter such as س.",
          examples: [
            {
              arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ",
              reference: "112:1",
              transliteration: "Qul huwa Allahu ahad",
              note: "The ق in قُلْ is heavy: a full, rounded echo at the back of the mouth.",
            },
            {
              arabic: "اللَّهُ الصَّمَدُ",
              reference: "112:2",
              transliteration: "Allahu s-samad",
              note: "ص belongs to the always-heavy group — keep it full despite the busy doubled beat.",
            },
            {
              arabic: "الرَّحْمَٰنِ الرَّحِيمِ",
              reference: "1:3",
              transliteration: "ar-rahmani r-rahim",
              note: "Both ر sounds here are light, because a kasra precedes each one.",
            },
            {
              arabic: "وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا",
              reference: "73:4",
              transliteration: "wa rattili l-qur'ana tartila",
              note: "Contrast: the ر of تَرْتِيلًا is sakin after a fatha, so it is recited heavy.",
            },
          ],
          commonMistakes: [
            "Making ق thin like ك, losing its fullness at the back of the mouth.",
            "Letting heavy letters go light before kasra, flattening the recitation.",
            "Over-rounding every letter to sound reverent, which distorts genuinely light letters.",
          ],
          practice: [
            "Recite خ ص ض ط ظ غ ق slowly, feeling the mouth fill with each one.",
            "Recite 112:1-2 and mark every heavy letter before reciting again with awareness.",
            "Contrast ر in 1:3 (light) with ر in 73:4 (heavy) five times in a row.",
          ],
          assessment: [
            {
              question: "Which group of letters is known for tafkhim (heaviness)?",
              options: ["خ ص ض ط ظ غ ق", "ب م و ف", "ث د ذ ز", "ه ء ع"],
              correctIndex: 0,
              explanation:
                "The seven letters خ ص ض ط ظ غ ق carry heaviness; the rest of the alphabet is recited light, with only a few special cases.",
            },
            {
              question: "A heavy letter is heaviest before which vowel?",
              options: ["Kasra", "Damma", "Fatha", "Sukoon only"],
              correctIndex: 2,
              explanation:
                "Fatha opens the mouth fullest, so heaviness is strongest there; damma softens it slightly and kasra lightens it most.",
            },
            {
              question: "In الرَّحِيمِ the letter ر is…",
              options: ["Heavy", "Light, because a kasra precedes it", "Silent", "Doubled"],
              correctIndex: 1,
              explanation:
                "ر follows the vowel before it; after kasra it is recited light, as in الرَّحِيمِ.",
            },
          ],
        },
      },
      {
        id: "m2-l4",
        moduleKey: "m2",
        moduleTitle: "Makharij and Sifat",
        orderIndex: 4,
        title: "Listening: Your First Practice Tool",
        titleArabic: "الاسْتِمَاع الوَاعِي",
        summary: "Train the ear before perfecting the tongue — deliberate listening builds the mental model every rule depends on.",
        content: {
          definition:
            "Deliberate listening means focused, repeated exposure to clear recitation with a specific feature in mind. The ear usually recognizes a correct sound before the mouth can produce it, which makes listening your fastest teacher.",
          explanation:
            "Your ear is the fastest learner in this process. Before the mouth can produce a sound accurately, it must recognize that sound as correct, and that recognition comes from deliberate listening. Choose one slow, clear reciter and stay with that choice; recordings in the classical teaching style, such as those of Al-Husary or Al-Minshawi, are widely used because every rule can be heard distinctly. Then turn listening into a loop: listen to one ayah, repeat it immediately in the same rhythm, record yourself, and compare. Do not try to hear everything at once. Give each listening pass a single focus, such as only the ghunnah, or only the heavy letters, or only the long vowels. Short daily sessions of five to ten minutes outperform rare marathon efforts. Approach this with patience toward yourself; the ear sharpens steadily, and progress becomes audible when you compare recordings from different weeks.",
          examples: [
            {
              arabic: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
              reference: "1:1",
              transliteration: "Bismillahi r-Rahmani r-Rahim",
              note: "Listen for the crisp clear م at the end of بِسْمِ before the ل of اللَّهِ.",
            },
            {
              arabic: "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ",
              reference: "1:5",
              transliteration: "iyyaka na'budu wa-iyyaka nasta'in",
              note: "A listening favorite: doubled يّ beats and the long, strong stretch of إِيَّاكَ.",
            },
            {
              arabic: "مِنَ الْجِنَّةِ وَالنَّاسِ",
              reference: "114:6",
              transliteration: "mina l-jinnati wa n-nas",
              note: "Hear the hidden noon of مِنَ الْجِنَّةِ and the humming ghunnah inside جِنَّةِ.",
            },
          ],
          commonMistakes: [
            "Listening passively in the background while attention is elsewhere.",
            "Switching reciters and focus points constantly, so the ear never settles.",
            "Listening without ever reciting aloud, which builds recognition but not production.",
          ],
          practice: [
            "Shadow one short surah daily for five to ten minutes: listen, repeat, record.",
            "Give each session one single focus, such as ghunnah this week and heavy letters next week.",
            "Keep a weekly recording archive and listen to the oldest and newest side by side.",
          ],
          assessment: [
            {
              question: "What is the main purpose of deliberate listening?",
              options: ["Entertainment", "Building an accurate mental model of correct sound", "Learning translations faster", "Increasing recitation speed"],
              correctIndex: 1,
              explanation:
                "The ear learns to recognize correct sound first; that recognition is the standard your mouth then works toward.",
            },
            {
              question: "Which practice loop serves learners best?",
              options: ["Listen once and move on", "Listen, repeat aloud, record yourself, and compare", "Read silently only", "Switch reciters constantly"],
              correctIndex: 1,
              explanation:
                "The listen-repeat-record-compare loop connects what you hear to what you produce, closing the gap steadily.",
            },
            {
              question: "How should you focus during one listening session?",
              options: ["On every rule at once", "On one small feature, such as ghunnah or heavy letters", "On nothing in particular", "On reading speed"],
              correctIndex: 1,
              explanation:
                "A single focus per pass keeps attention sharp and makes progress measurable from session to session.",
            },
          ],
        },
      },
    ],
  },
  {
    key: "m3",
    title: "Noon Sakinah and Tanween",
    lessons: [
      {
        id: "m3-l1",
        moduleKey: "m3",
        moduleTitle: "Noon Sakinah and Tanween",
        orderIndex: 1,
        title: "Izhar Halqi (Clear Throat Recitation)",
        titleArabic: "الإِظْهَار الحَلْقِيّ",
        summary: "When noon sakinah or tanween meets one of the six throat letters, the noon is recited clearly and fully.",
        content: {
          definition:
            "Izhar means to make clear. When noon sakinah — or the hidden noon of tanween — is followed by one of the six throat letters ء, ه, ع, ح, غ, خ, the noon sound is pronounced fully and distinctly, without merging or hiding.",
          explanation:
            "Izhar means clarity. When noon sakinah, or the hidden noon of tanween, is followed by one of the six throat letters ء, ه, ع, ح, غ, خ, the noon is pronounced fully and clearly, without merging and without hiding. The name izhar halqi refers to the throat, al-halq, because the following letter always rises from that region. Recite the noon with its natural light nasal tone, then move cleanly into the throat letter. In كُفُوًا أَحَدٌ, the tanween sounds as a clear n before the hamza. In أَنْعَمْتَ, the noon of نْ stays distinct before the ayn. The most common error is accidentally hiding the noon, as if it were ikhfa, or merging it into the throat letter. Keep the noon audible and brief; clarity, not length, is the goal. Because all six letters come from nearby places in the throat, this rule feels natural once practiced aloud.",
          examples: [
            {
              arabic: "وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ",
              reference: "112:4",
              transliteration: "wa lam yakun lahu kufuwan ahad",
              note: "The tanween of كُفُوًا meets ء — the n sound is clear before the deep throat hamza.",
            },
            {
              arabic: "صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ",
              reference: "1:7",
              transliteration: "sirata lladhina an'amta 'alayhim",
              note: "نْ + ع: a clear, complete noon followed by the middle-throat ayn.",
            },
            {
              arabic: "انقُصْ مِنْهُ قَلِيلًا",
              reference: "73:3",
              transliteration: "unqus minhu qalilan",
              note: "نْ + ه: the noon stays clear and light before the soft throat ه.",
            },
          ],
          commonMistakes: [
            "Hiding the noon as if the rule were ikhfa, so the throat letter swallows it.",
            "Stretching the ghunnah into a long hum when izhar calls for clarity, not length.",
            "Dropping the noon entirely and jumping straight to the following throat letter.",
          ],
          practice: [
            "Recite the six letters ء, ه, ع, ح, غ, خ slowly, feeling each one in the throat.",
            "Recite 112:4 ten times, keeping the tanween of كُفُوًا crisp and clear.",
            "Underline every throat letter in 1:7, then recite the ayah slowly through each marked point.",
          ],
          assessment: [
            {
              question: "Which letters trigger izhar halqi?",
              options: ["ي ر م ل و ن", "ء ه ع ح غ خ", "ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك", "ب only"],
              correctIndex: 1,
              explanation:
                "Izhar halqi applies before the six throat letters: hamza, ha, ayn, haa, ghayn, and kha.",
            },
            {
              question: "How is the noon recited in izhar?",
              options: ["Hidden completely", "Merged into the next letter", "Clearly, without merging", "Turned into a meem"],
              correctIndex: 2,
              explanation:
                "Izhar means clarity: the noon is fully pronounced with its natural light nasal tone and is never merged or hidden.",
            },
            {
              question: "In كُفُوًا أَحَدٌ the tanween is followed by…",
              options: ["ب, so iqlab applies", "ء, so the tanween is recited clearly", "م, so idgham shafawi applies", "ش, so ikhfa applies"],
              correctIndex: 1,
              explanation:
                "أَحَدٌ begins with the throat hamza ء, which triggers izhar halqi — the tanween stays clear.",
            },
          ],
        },
      },
      {
        id: "m3-l2",
        moduleKey: "m3",
        moduleTitle: "Noon Sakinah and Tanween",
        orderIndex: 2,
        title: "Idgham: With and Without Ghunnah",
        titleArabic: "الإِدْغَام بِغُنَّةٍ وَبِلَا غُنَّةٍ",
        summary: "Before ي ر م ل و ن the noon merges into the next letter — with a nasal tone for ي ن م و, and without any tone for ل ر.",
        content: {
          definition:
            "Idgham means to merge. When noon sakinah or tanween meets ي, ر, م, ل, و, or ن at the start of the next word, the noon disappears into that letter, which is then recited doubled. With ي, ن, م, و the merge carries ghunnah; with ل and ر it carries none.",
          explanation:
            "Idgham means merging. When noon sakinah or tanween meets ي, ر, م, ل, و, or ن at the start of the next word, the noon disappears into that letter, which takes a shaddah. The six letters split into two families. With ي, ن, م, و the merge carries ghunnah, a nasal tone that sounds through the doubled letter; in سِنَةٌ وَلَا نَوْمٌ, the tanween of سِنَةٌ merges into و with a humming quality, recited roughly as sinatuw-wala. With ل and ر the merge is clean and sharp, with no ghunnah at all; in عِنْدَهُ, the noon slides into د and the result is heard as ʿiddahu. Notice that idgham works across word boundaries, so watch the first letter of every following word. Beginners often add ghunnah where none belongs, or fail to merge and recite a full noon. Practice both families aloud until the difference in sound feels obvious.",
          examples: [
            {
              arabic: "مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ",
              reference: "2:255",
              transliteration: "man dha lladhi yashfa'u 'indahu illa bi-idhnih",
              note: "عِنْدَهُ is recited ʿiddahu — the noon merges into د with no ghunnah at all.",
            },
            {
              arabic: "لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ",
              reference: "2:255",
              transliteration: "la ta'khudhuhu sinatuv-wala nawm",
              note: "The tanween of سِنَةٌ merges into و with a nasal ghunnah: sinatuw-wala.",
            },
          ],
          commonMistakes: [
            "Adding a nasal hum to the ل and ر merges, where no ghunnah belongs.",
            "Leaving a full clear noon and then pronouncing the next letter separately.",
            "Mixing up the two families and applying ghunnah to ل ر instead of ي ن م و.",
          ],
          practice: [
            "Recite the two letter families aloud — ي ن م و with a hum, ل ر clean and sharp.",
            "Drill عِنْدَهُ and سِنَةٌ وَلَا back to back until the difference is automatic.",
            "Shadow a slow reciter through 2:255, pausing at each merge to name the type.",
          ],
          assessment: [
            {
              question: "Which six letters trigger idgham after noon sakinah or tanween?",
              options: ["ء ه ع ح غ خ", "ي ر م ل و ن", "ب م and و", "Only ن"],
              correctIndex: 1,
              explanation:
                "Idgham applies before ي, ر, م, ل, و, and ن; the noon merges into a doubled version of that letter.",
            },
            {
              question: "Idgham without ghunnah occurs before which letters?",
              options: ["ل and ر", "ي and و", "ن and م", "ب and م"],
              correctIndex: 0,
              explanation:
                "The merges into ل and ر are clean and sharp, with no nasal tone; all other idgham letters carry ghunnah.",
            },
            {
              question: "عِنْدَهُ is recited as…",
              options: ["ʿinndahu with a long hum", "ʿiddahu, the noon merged into د with no ghunnah", "ʿindahu with a fully clear noon", "ʿimbdahu with a hidden meem"],
              correctIndex: 1,
              explanation:
                "Before د, the noon merges without ghunnah, so عِنْدَهُ sounds as ʿiddahu.",
            },
          ],
        },
      },
      {
        id: "m3-l3",
        moduleKey: "m3",
        moduleTitle: "Noon Sakinah and Tanween",
        orderIndex: 3,
        title: "Iqlab: Turning Into Meem",
        titleArabic: "الإِقْلَاب",
        summary: "Before ب, the noon sound converts into a hidden, nasalized meem that merges into the following letter.",
        content: {
          definition:
            "Iqlab means to change. When noon sakinah or tanween meets ب, the noon sound is transformed into a meem, recited with ghunnah, and hidden into the ب that follows.",
          explanation:
            "Iqlab means conversion. When noon sakinah or tanween is followed by ب, the noon sound turns into a meem and is then hidden into the ب with ghunnah. The mechanics are simple and physical: the lips close lightly as if for م, a gentle nasal tone sounds for about two counts, and the ب releases from that closed position. In مِنْ بَيْنِ أَيْدِيهِمْ, the noon of مِنْ is recited as a hidden meem, so the phrase flows smoothly with a nasal hum between the two words. In مِنْ بَعْدِ إِيمَانِكُمْ the same transformation occurs on the written noon. Color-coded mushafs mark this rule with a small meem above the noon, which is a helpful visual reminder while reading. The main errors are leaving a clear noon before ب, or losing the nasal tone entirely and reciting a plain b sound. Keep the lips closed through the hum, then let the ب emerge.",
          examples: [
            {
              arabic: "وَجَعَلْنَا مِنْ بَيْنِ أَيْدِيهِمْ سَدًّا",
              reference: "36:9",
              transliteration: "wa ja'alna min bayni aydihim saddan",
              note: "نْ before بَيْنِ is recited as a nasalized meem, then merges smoothly into the ب.",
            },
            {
              arabic: "مِنْ بَعْدِ إِيمَانِكُمْ",
              reference: "2:109",
              transliteration: "min ba'di imanikum",
              note: "The same rule on a written noon: it becomes a hidden meem before بَعْدِ.",
            },
          ],
          commonMistakes: [
            "Pronouncing a clear noon before ب instead of converting it to a meem sound.",
            "Losing the ghunnah so the rule collapses into a plain, abrupt b.",
            "Confusing iqlab with ikhfa shafawi, which involves an actual م rather than a ن.",
          ],
          practice: [
            "Say مِنْ بَيْنِ slowly, closing the lips and humming two counts before releasing the ب.",
            "Recite 36:9 in full, pausing briefly at each rule point to confirm the conversion.",
            "Write the iqlab letter (ب) on a card and scan a short surah for every occurrence.",
          ],
          assessment: [
            {
              question: "Iqlab happens when noon sakinah or tanween meets which letter?",
              options: ["ب", "ي", "ع", "ف"],
              correctIndex: 0,
              explanation:
                "Iqlab applies only before ب: the noon sound changes into a meem and hides into it.",
            },
            {
              question: "In iqlab the noon is recited as…",
              options: ["A clear noon", "A hidden meem with ghunnah, merging into ب", "A heavy ر", "Complete silence"],
              correctIndex: 1,
              explanation:
                "The noon converts to a meem sound: lips closed, gentle nasal tone, then the ب is released.",
            },
            {
              question: "In مِنْ بَيْنِ أَيْدِيهِمْ the نْ of مِنْ is…",
              options: ["Pronounced clearly", "Recited as a nasalized meem before ب", "Merged into ي", "Dropped entirely"],
              correctIndex: 1,
              explanation:
                "بَيْنِ begins with ب, so the noon becomes a hidden, humming meem — the classic iqlab transformation.",
            },
          ],
        },
      },
      {
        id: "m3-l4",
        moduleKey: "m3",
        moduleTitle: "Noon Sakinah and Tanween",
        orderIndex: 4,
        title: "Ikhfa: The Hidden Noon",
        titleArabic: "الإِخْفَاء",
        summary: "Before the remaining fifteen letters, the noon is hidden: the tongue pre-positions while a soft nasal tone sounds.",
        content: {
          definition:
            "Ikhfa means to hide. When noon sakinah or tanween is followed by any of the fifteen letters ت, ث, ج, د, ذ, ز, س, ش, ص, ض, ط, ظ, ف, ق, ك, the noon is not fully pronounced; a soft ghunnah sounds for about two counts while the tongue prepares the next letter.",
          explanation:
            "Ikhfa means hiding. The fifteen triggering letters are ت, ث, ج, د, ذ, ز, س, ش, ص, ض, ط, ظ, ف, ق, ك. When noon sakinah or tanween meets any of them, the noon is not pronounced fully; instead, the tongue moves toward the following letter's articulation point while a soft nasal tone sounds for about two counts. The ghunnah adjusts its color slightly: before ق, غ, or خ it darkens, and before ف it lightens, as the mouth prepares the next sound. This is the most frequent rule in recitation, so patience here pays dividends everywhere. In مِن شَرِّ مَا خَلَقَ, the tanween hides before ش. In مِنَ الْجِنَّةِ وَالنَّاسِ, the noon hides before ج. Common mistakes include pronouncing the noon clearly, stretching the ghunnah too long, or leaving the tongue lazy so the next letter sounds detached. Aim for smooth, gentle concealment — neither swallowed nor exaggerated.",
          examples: [
            {
              arabic: "مِن شَرِّ مَا خَلَقَ",
              reference: "113:2",
              transliteration: "min sharri ma khalaq",
              note: "The tanween of مِن hides before ش: a soft nasal hum, no clear noon.",
            },
            {
              arabic: "مِنَ الْجِنَّةِ وَالنَّاسِ",
              reference: "114:6",
              transliteration: "mina l-jinnati wa n-nas",
              note: "نْ before ج is hidden — recited roughly as minal-jinnati.",
            },
            {
              arabic: "الَّذِي أَنقَضَ ظَهْرَكَ",
              reference: "94:3",
              transliteration: "alladhi anqada zahrak",
              note: "نْ before ق hides with a slightly darker, fuller ghunnah.",
            },
            {
              arabic: "مَنْ ذَا الَّذِي يَشْفَعُ",
              reference: "2:255",
              transliteration: "man dha lladhi yashfa'u",
              note: "نْ before ذ hides lightly — heard as man dha.",
            },
          ],
          commonMistakes: [
            "Pronouncing the noon clearly, as if the rule were izhar.",
            "Stretching the hidden ghunnah four counts or more when two are enough.",
            "Keeping the tongue lazy, so the following letter pops out detached from the hum.",
          ],
          practice: [
            "Recite نْ followed by each of the fifteen letters, hiding the noon into every one.",
            "Shadow a reciter through 113:1-3, matching the length of each hidden ghunnah.",
            "Alternate an izhar ayah and an ikhfa ayah five times to feel the contrast.",
          ],
          assessment: [
            {
              question: "How many letters trigger ikhfa?",
              options: ["Six", "Sixteen", "Fifteen", "Three"],
              correctIndex: 2,
              explanation:
                "After the six throat letters, the six idgham letters, and ب, the remaining fifteen letters all trigger ikhfa.",
            },
            {
              question: "In ikhfa the noon is…",
              options: ["Recited clearly", "Hidden: the tongue pre-positions toward the next letter while a soft ghunnah sounds", "Turned into ب", "Doubled"],
              correctIndex: 1,
              explanation:
                "Ikhfa conceals the noon for about two nasal counts while the tongue quietly prepares the following letter.",
            },
            {
              question: "Which example demonstrates ikhfa?",
              options: ["عَنكَ (before ع)", "مِن شَرِّ (tanween before ش)", "عِنْدَهُ (before د)", "كُفُوًا أَحَدٌ (before ء)"],
              correctIndex: 1,
              explanation:
                "ش is one of the fifteen ikhfa letters, so the tanween of مِن hides before it; the other examples are izhar or idgham.",
            },
          ],
        },
      },
      {
        id: "m3-l5",
        moduleKey: "m3",
        moduleTitle: "Noon Sakinah and Tanween",
        orderIndex: 5,
        title: "The Four Rules Together",
        titleArabic: "مُرَاجَعَة أَحْكَام النُّون السَّاكِنَة",
        summary: "One small map for everything: check the letter after the noon, and the rule announces itself.",
        content: {
          definition:
            "Noon sakinah and tanween behave in four ways depending on the letter that follows: clear (izhar), merged (idgham), converted into a meem (iqlab), or hidden (ikhfa). Recognizing which case you are in is the whole skill.",
          explanation:
            "Four rules now fit on one small map. When noon sakinah or tanween meets the next word, check the following letter and the rule announces itself. A throat letter — ء, ه, ع, ح, غ, خ — gives clear izhar. One of ي, ر, م, ل, و, ن gives idgham, with ghunnah for ي, ن, م, و and without for ل, ر. The letter ب converts the noon into a hidden meem, which is iqlab. Any of the remaining fifteen letters hides the noon softly, which is ikhfa. Notice how the examples mix all four rules across a few famous verses, from the clear noon in عَنكَ to the merged noon in عِنْدَهُ. Speed of recognition matters more than speed of recitation at this stage; say the rule name silently before reciting, then recite slowly. Within a week of daily drills on short surahs, identifying the rule becomes nearly automatic.",
          examples: [
            {
              arabic: "وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ",
              reference: "113:3",
              transliteration: "wa min sharri ghasiqin idha waqab",
              note: "Ikhfa: the tanween of مِن hides before ش.",
            },
            {
              arabic: "وَوَضَعْنَا عَنكَ وِزْرَكَ",
              reference: "94:2",
              transliteration: "wa wada'na 'anka wizrak",
              note: "Izhar halqi: a clear noon before the throat letter ع in عَنكَ.",
            },
            {
              arabic: "يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ",
              reference: "2:255",
              transliteration: "yashfa'u 'indahu illa bi-idhnih",
              note: "Idgham without ghunnah: عِنْدَهُ flows as ʿiddahu.",
            },
            {
              arabic: "مِنْ بَيْنِ أَيْدِيهِمْ سَدًّا",
              reference: "36:9",
              transliteration: "min bayni aydihim saddan",
              note: "Iqlab: the noon becomes a hidden meem before بَيْنِ.",
            },
          ],
          commonMistakes: [
            "Memorizing the letter lists without drilling real verses, so recognition stays slow.",
            "Rushing mid-ayah and blending rules together instead of pausing and reciting slowly.",
            "Confusing izhar and ikhfa by forgetting to check whether the next letter is a throat letter.",
          ],
          practice: [
            "Take Surahs Al-Ikhlas to An-Nas and label every noon sakinah and tanween with its rule.",
            "Recite those surahs slowly, pausing briefly at each rule point during the first pass.",
            "Explain the four-rule decision map to a friend; teaching it cements it.",
          ],
          assessment: [
            {
              question: "When you see noon sakinah or tanween, what should you check first?",
              options: ["The length of the ayah", "The letter that follows", "Your breathing", "The surah name"],
              correctIndex: 1,
              explanation:
                "The following letter alone determines the rule: throat for izhar, ي ر م ل و ن for idgham, ب for iqlab, the rest for ikhfa.",
            },
            {
              question: "سِنَةٌ وَلَا نَوْمٌ: the tanween of سِنَةٌ meets و, so the rule is…",
              options: ["Izhar", "Idgham with ghunnah", "Iqlab", "Ikhfa"],
              correctIndex: 1,
              explanation:
                "و is one of the idgham letters that carry ghunnah, so the tanween merges into it with a nasal tone.",
            },
            {
              question: "Which pairing of rule and example is correct?",
              options: ["Izhar — عَنكَ", "Iqlab — عِنْدَهُ", "Idgham — مِن شَرِّ", "Ikhfa — كُفُوًا أَحَدٌ"],
              correctIndex: 0,
              explanation:
                "عَنكَ begins with the throat letter ع, so it is izhar halqi; the other pairings are mismatched.",
            },
          ],
        },
      },
    ],
  },
  {
    key: "m4",
    title: "Meem Sakinah",
    lessons: [
      {
        id: "m4-l1",
        moduleKey: "m4",
        moduleTitle: "Meem Sakinah",
        orderIndex: 1,
        title: "Ikhfa Shafawi (Hidden Before ب)",
        titleArabic: "الإِخْفَاء الشَّفَوِيّ",
        summary: "When meem sakinah meets ب, the meem hides at the nearly closed lips with a soft two-count ghunnah.",
        content: {
          definition:
            "Ikhfa shafawi is the labial hiding rule. When meem sakinah is followed by ب, the م is not fully pronounced: the lips close softly toward each other and a gentle ghunnah sounds for about two counts before the ب is released.",
          explanation:
            "Ikhfa shafawi is the labial hiding. When meem sakinah is followed by ب, the م is not pronounced fully; the lips close softly toward each other and a gentle ghunnah sounds for about two counts before the ب releases. Because both letters are produced at the lips, the transition is small and smooth, which makes this rule easy to feel physically. In اسْتَمْسَكَ بِالْعُرْوَةِ, the م of اسْتَمْسَكَ hides into the ب of بِالْعُرْوَةِ. In تَرْمِيهِم بِحِجَارَةٍ, the م of هُمْ hides the same way. Keep the nasal tone present; if it disappears, the phrase sounds like a plain b. Distinguish this rule carefully from iqlab: iqlab happens when a noon or tanween meets ب, while ikhfa shafawi happens when an actual م meets ب. Recite the example phrases slowly, feel the lips almost touching, and let the hum carry you into the ب.",
          examples: [
            {
              arabic: "فَقَدِ اسْتَمْسَكَ بِالْعُرْوَةِ الْوُثْقَىٰ",
              reference: "2:256",
              transliteration: "faqadi stamsaka bil-'urwati l-wuthqa",
              note: "The م of اسْتَمْسَكَ hides softly into بِالْعُرْوَةِ — lips nearly closed, gentle hum.",
            },
            {
              arabic: "تَرْمِيهِم بِحِجَارَةٍ مِّن سِجِّيلٍ",
              reference: "105:4",
              transliteration: "tarmihim bi-hijaratin min sijjil",
              note: "The م of هُمْ hides before بِحِجَارَةٍ in the same smooth labial way.",
            },
          ],
          commonMistakes: [
            "Replacing the م with a full ب, so the soft ghunnah vanishes entirely.",
            "Pronouncing the م clearly and separately before the ب.",
            "Applying ikhfa shafawi to a tanween before ب, when that case is actually iqlab.",
          ],
          practice: [
            "Recite the phrase اسْتَمْسَكَ بِالْعُرْوَةِ slowly ten times, feeling the lip closure each time.",
            "Count a gentle two-beat hum before releasing the ب in تَرْمِيهِم بِحِجَارَةٍ.",
            "Compare one ikhfa shafawi phrase with one iqlab phrase to keep the two rules distinct.",
          ],
          assessment: [
            {
              question: "Ikhfa shafawi occurs when meem sakinah is followed by…",
              options: ["م", "ب", "ن", "ف"],
              correctIndex: 1,
              explanation:
                "Ikhfa shafawi has exactly one trigger: the letter ب following a sakin meem.",
            },
            {
              question: "How is the hidden meem recited in ikhfa shafawi?",
              options: ["Clearly with parted lips", "With a soft ghunnah at nearly closed lips for about two counts", "As a heavy letter", "Dropped completely"],
              correctIndex: 1,
              explanation:
                "The lips close softly, a gentle nasal tone sounds for roughly two counts, and then the ب emerges.",
            },
            {
              question: "The tanween before ب, as in مِنْ بَعْدِ إِيمَانِكُمْ (2:109), is treated as…",
              options: ["Ikhfa shafawi", "Iqlab, because the tanween counts as a noon", "Idgham shafawi", "Izhar shafawi"],
              correctIndex: 1,
              explanation:
                "Tanween behaves like noon sakinah, so before ب it is iqlab; ikhfa shafawi applies only to an actual meem sakinah.",
            },
          ],
        },
      },
      {
        id: "m4-l2",
        moduleKey: "m4",
        moduleTitle: "Meem Sakinah",
        orderIndex: 2,
        title: "Idgham Shafawi (Merging Into م)",
        titleArabic: "الإِدْغَام الشَّفَوِيّ",
        summary: "When meem sakinah meets another م, the two merge into one doubled meem with a two-count ghunnah.",
        content: {
          definition:
            "Idgham shafawi occurs when meem sakinah is followed by another م. The first م disappears completely into the second, which carries a shaddah and a two-count ghunnah, so you hear one strong doubled meem.",
          explanation:
            "Idgham shafawi is the labial merge. When meem sakinah is followed by another م, the first م disappears completely into the second, which carries a shaddah and a two-count ghunnah. There is no trace of a separate meem; you hear one doubled, humming م. In وَآمَنَهُم مِّنْ خَوْفٍ, the م at the end of هُمْ merges into the م of مِّنْ, and Surah Quraysh contains this pattern twice in a single ayah, since وَأَطْعَمَهُم مِّنْ جُوعٍ behaves identically. In فَهُمْ مُقْمَحُونَ the same merge appears at the end of the ayah. The common mistakes are pronouncing two distinct meems, or reciting the doubled meem too quickly without its ghunnah. Practice by holding the nasal tone through the doubled letter, feeling the lips stay closed the whole time. Since only one letter triggers this rule, a single drilled ayah like Quraysh 106:4 can teach the entire pattern.",
          examples: [
            {
              arabic: "وَأَطْعَمَهُم مِّنْ جُوعٍ",
              reference: "106:4",
              transliteration: "wa at'amahum min ju'in",
              note: "هُمْ مِّنْ: the first م merges into the doubled م with a steady ghunnah.",
            },
            {
              arabic: "وَآمَنَهُم مِّنْ خَوْفٍ",
              reference: "106:4",
              transliteration: "wa amanahum min khawf",
              note: "The identical merge appears again later in the same ayah.",
            },
            {
              arabic: "فَهُمْ مُقْمَحُونَ",
              reference: "36:8",
              transliteration: "fahum muqmahun",
              note: "هُمْ + مُقْمَحُونَ becomes one doubled, humming م at the ayah's close.",
            },
          ],
          commonMistakes: [
            "Pronouncing two separate meems instead of one merged doubled letter.",
            "Rushing through the shaddah, so the two-count ghunnah is lost.",
            "Confusing this rule with ikhfa shafawi, which occurs before ب rather than م.",
          ],
          practice: [
            "Recite 106:4 slowly twice, focusing only on the two labial merges.",
            "Hold the ghunnah for a steady two counts through each doubled م.",
            "Mark the doubled meems on a printed page of Surah Quraysh before reciting.",
          ],
          assessment: [
            {
              question: "Idgham shafawi is triggered by which following letter?",
              options: ["ب", "م", "و", "A throat letter"],
              correctIndex: 1,
              explanation:
                "Only a following م triggers this rule: the two identical lip letters merge into one doubled meem.",
            },
            {
              question: "The result of idgham shafawi is…",
              options: ["Two separate meems", "One doubled meem with shaddah and ghunnah", "A hidden noon", "A long a vowel"],
              correctIndex: 1,
              explanation:
                "The first meem disappears; the second is doubled (shaddah) and recited with about two counts of ghunnah.",
            },
            {
              question: "In وَآمَنَهُم مِّنْ خَوْفٍ, what happens to the م of هُمْ?",
              options: ["It merges completely into the م of مِّنْ", "It is recited clearly", "It becomes a ب", "It doubles the ف"],
              correctIndex: 0,
              explanation:
                "This is the classic idgham shafawi: the sakin meem vanishes into the doubled م of مِّنْ.",
            },
          ],
        },
      },
      {
        id: "m4-l3",
        moduleKey: "m4",
        moduleTitle: "Meem Sakinah",
        orderIndex: 3,
        title: "Izhar Shafawi (Clear Before Everything Else)",
        titleArabic: "الإِظْهَار الشَّفَوِيّ",
        summary: "Before any letter except م and ب, the meem sakinah stays clear with only its natural light nasal tone.",
        content: {
          definition:
            "Izhar shafawi applies when meem sakinah is followed by any letter other than م and ب. The م is recited clearly with the lips gently parting, carrying only its natural light nasal tone.",
          explanation:
            "Izhar shafawi is the clear labial rule, and it covers most cases: when meem sakinah is followed by any letter other than م and ب, the م is recited clearly with only its natural light nasal tone. The lips part slightly, the م remains audible, and the next letter follows without merging or hiding. In أَلَمْ نَشْرَحْ لَكَ, the م before ن is clear. In عَمَّ يَتَسَاءَلُونَ, the م before ي stays distinct. In وَلَمْ يَلِدْ وَلَمْ يُولَدْ, every م sounds clean before ي. The mistakes usually go in one of two directions: some learners hum the م into a long nasal stretch, while others swallow it until it almost vanishes. Both extremes are incorrect; the sound should be simply clear and natural. Practice by reciting مْ followed by several different letters, such as ن, ي, ل, ع, and ف, and confirm each م remains clear and light.",
          examples: [
            {
              arabic: "أَلَمْ نَشْرَحْ لَكَ صَدْرَكَ",
              reference: "94:1",
              transliteration: "alam nashrah laka sadrak",
              note: "مْ before ن is clear — heard plainly as alam nashrah.",
            },
            {
              arabic: "عَمَّ يَتَسَاءَلُونَ",
              reference: "78:1",
              transliteration: "'amma yatasa'alun",
              note: "The م of عَمَّ stays clear before ي with only a light natural nasal tone.",
            },
            {
              arabic: "وَلَمْ يَلِدْ وَلَمْ يُولَدْ",
              reference: "112:3",
              transliteration: "wa lam yalid wa lam yulad",
              note: "Both لَمْ words keep a clean, light م before ي — no merging, no hiding.",
            },
          ],
          commonMistakes: [
            "Humming the م into an exaggerated nasal stretch beyond its natural tone.",
            "Swallowing the م until it disappears before the next letter.",
            "Rounding the lips heavily, which muddies the clarity that izhar requires.",
          ],
          practice: [
            "Recite مْ followed by ن, ي, ل, ع, and ف in turn, keeping each م clearly audible.",
            "Recite 112:3 slowly twice, confirming both لَمْ words sound clean.",
            "Record one ayah with izhar shafawi and check that no hidden or merged meem crept in.",
          ],
          assessment: [
            {
              question: "Izhar shafawi applies before which letters?",
              options: ["م and ب only", "All letters except م and ب", "Throat letters only", "Long vowels only"],
              correctIndex: 1,
              explanation:
                "Every letter except م (idgham shafawi) and ب (ikhfa shafawi) leaves the meem sakinah clear.",
            },
            {
              question: "In أَلَمْ نَشْرَحْ لَكَ, the م of أَلَمْ is…",
              options: ["Merged into ن", "Hidden completely", "Recited clearly with a light natural nasal tone", "Changed into ب"],
              correctIndex: 2,
              explanation:
                "ن is neither م nor ب, so the rule is izhar shafawi: the meem stays clear and lightly nasal.",
            },
            {
              question: "How many rules govern meem sakinah across word boundaries?",
              options: ["Two", "Three", "Five", "Seven"],
              correctIndex: 1,
              explanation:
                "Three: ikhfa shafawi before ب, idgham shafawi before م, and izhar shafawi before everything else.",
            },
          ],
        },
      },
    ],
  },
  {
    key: "m5",
    title: "Madd",
    lessons: [
      {
        id: "m5-l1",
        moduleKey: "m5",
        moduleTitle: "Madd",
        orderIndex: 1,
        title: "Madd Asli (Natural Lengthening)",
        titleArabic: "المَدّ الطَّبِيعِيّ",
        summary: "The foundation of all lengthening: a madd letter with nothing after it is held for exactly two counts.",
        content: {
          definition:
            "Madd means extension. Madd asli, also called tabii or natural madd, occurs when a madd letter — alif after fatha, waw after damma, or ya after kasra — is followed by a consonant carrying its own vowel, with no hamza and no sukoon after it.",
          explanation:
            "Madd means lengthening, and madd asli, also called tabii or natural, is its foundation. It occurs when one of the three madd letters — alif after fatha, waw after damma, or ya after kasra — is followed by a consonant that carries its own vowel, with no hamza and no sukoon after it. The stretch is exactly two counts, everywhere in the Qur'an, in every mode of recitation, whether reciting quickly or slowly. In الرَّحْمَٰنِ الرَّحِيمِ, the alif of مَٰن and the ya of رَحِيمِ each hold two counts. In هُوَ اللَّهُ أَحَدٌ, the waw of هُوَ flows naturally into the next word. The most common errors are cutting the stretch to a single count, or over-stretching it toward four because a habit from another rule creeps in. Establish an internal two-beat rhythm, perhaps a gentle finger tap, and keep it steady across every natural madd you meet.",
          examples: [
            {
              arabic: "الرَّحْمَٰنِ الرَّحِيمِ",
              reference: "1:3",
              transliteration: "ar-rahmani r-rahim",
              note: "The ا of مَٰن and the ي of رَحِيمِ each stretch two steady counts.",
            },
            {
              arabic: "هُوَ اللَّهُ أَحَدٌ",
              reference: "112:1",
              transliteration: "Qul huwa Allahu ahad",
              note: "The و of هُوَ and the ا of أَحَدٌ are plain two-count stretches.",
            },
            {
              arabic: "عَلَّمَ الْقُرْآنَ",
              reference: "55:2",
              transliteration: "'allama l-qur'an",
              note: "The ا of قُرْآنَ lengthens naturally two counts before the ن.",
            },
            {
              arabic: "مِن شَرِّ مَا خَلَقَ",
              reference: "113:2",
              transliteration: "min sharri ma khalaq",
              note: "مَا before خ: a textbook natural madd of two counts.",
            },
          ],
          commonMistakes: [
            "Cutting natural madd to a single quick count.",
            "Stretching tabii madd four counts or more out of habit.",
            "Adding a breathy h sound at the end of the stretched vowel.",
          ],
          practice: [
            "Tap two steady beats with your fingers for every madd letter in 112:1-4.",
            "Recite 1:1-4 counting each natural stretch aloud as one-two.",
            "Compare a two-count word like مَا with a four-count muttasil to feel the difference.",
          ],
          assessment: [
            {
              question: "Which three letters act as madd letters?",
              options: ["ا و ي", "ب م ن", "ق ط ظ", "ه ع ح"],
              correctIndex: 0,
              explanation:
                "Alif after fatha, waw after damma, and ya after kasra are the three madd letters of the Qur'an.",
            },
            {
              question: "Madd asli is held for…",
              options: ["One count", "Two counts, everywhere", "Six counts only at stops", "A random length"],
              correctIndex: 1,
              explanation:
                "Natural madd is fixed at two counts in every recitation speed and every mode, with no exceptions.",
            },
            {
              question: "The ا in مَا (مِن شَرِّ مَا خَلَقَ) is an example of…",
              options: ["Madd muttasil", "Madd lazim", "Madd asli of two counts", "No madd at all"],
              correctIndex: 2,
              explanation:
                "A madd letter followed by a vowel-bearing consonant, with no hamza or sukoon, is natural madd of two counts.",
            },
          ],
        },
      },
      {
        id: "m5-l2",
        moduleKey: "m5",
        moduleTitle: "Madd",
        orderIndex: 2,
        title: "Madd Muttasil (Joined)",
        titleArabic: "المَدّ المُتَّصِل",
        summary: "When a madd letter meets a hamzah inside the same word, the stretch becomes long and obligatory: four to five counts.",
        content: {
          definition:
            "Madd muttasil, the joined madd, occurs when a madd letter is followed by a hamzah in the same word. In Hafs 'an 'Asim it is recited with an obligatory stretch of four to five counts.",
          explanation:
            "Madd muttasil, the joined madd, occurs when a madd letter is followed by hamzah in the same word. This combination creates the strongest stretch in Hafs 'an 'Asim: four to five counts, obligatory at every recitation speed. In يَتَسَاءَلُونَ, the alif before the hamza stretches long inside one word. In قَدْ جَاءَكُمُ الرَّسُولُ بِالْحَقِّ, the alif of جَاءَ reaches into the hamza, producing the well-known long jaaa sound. In مِنَ السَّمَاءِ, the alif before the final hamza of السَّمَاءِ behaves the same way. Choose either four or five counts and remain consistent; a reciter who changes length from ayah to ayah sounds unsettled. The frequent mistakes are shortening muttasil to a natural two counts, or starting the stretch and then abandoning it halfway. Count aloud at first — one-two-three-four at a calm pace — until your mouth remembers the duration on its own.",
          examples: [
            {
              arabic: "عَمَّ يَتَسَاءَلُونَ",
              reference: "78:1",
              transliteration: "'amma yatasa'alun",
              note: "The ا before the hamza of ءَلُونَ stretches long within one word.",
            },
            {
              arabic: "قَدْ جَاءَكُمُ الرَّسُولُ بِالْحَقِّ",
              reference: "4:170",
              transliteration: "qad ja'akumu r-rasulu bil-haqq",
              note: "جَاءَ: alif madd plus hamza in the same word gives the long jaaa sound.",
            },
            {
              arabic: "مِنَ السَّمَاءِ",
              reference: "2:19",
              transliteration: "mina s-sama'",
              note: "The ا before the final hamza of السَّمَاءِ is a joined four-to-five-count stretch.",
            },
          ],
          commonMistakes: [
            "Shortening muttasil to a natural two counts.",
            "Beginning the stretch and dropping it halfway through the hamza.",
            "Mixing four counts in one ayah and five in the next without a settled choice.",
          ],
          practice: [
            "Count four steady beats aloud on جَاءَ before reciting the full ayah.",
            "Recite 78:1 twice, matching the joined stretch both times.",
            "Listen to a clear reciter's muttasil and mimic its exact length in echo practice.",
          ],
          assessment: [
            {
              question: "Madd muttasil occurs when…",
              options: ["A madd letter meets a hamzah in the same word", "A madd letter meets a hamzah in the next word", "You stop on a word", "A shaddah follows a madd letter"],
              correctIndex: 0,
              explanation:
                "Muttasil means joined: the madd letter and the triggering hamzah sit inside one word.",
            },
            {
              question: "In Hafs 'an 'Asim, muttasil is recited…",
              options: ["Two counts", "Four to five counts", "Exactly three counts", "Only when pausing"],
              correctIndex: 1,
              explanation:
                "The joined madd is obligatory and long: four to five counts in this narration.",
            },
            {
              question: "جَاءَكُمُ contains which kind of madd?",
              options: ["Madd muttasil", "Madd munfasil", "Madd asli", "Madd arid"],
              correctIndex: 0,
              explanation:
                "The alif of جَاءَ is followed by a hamzah within the same word, which is the definition of muttasil.",
            },
          ],
        },
      },
      {
        id: "m5-l3",
        moduleKey: "m5",
        moduleTitle: "Madd",
        orderIndex: 3,
        title: "Madd Munfasil (Separated)",
        titleArabic: "المَدّ المُنْفَصِل",
        summary: "Same trigger as muttasil, but the madd letter and hamzah live in two different words — the stretch bridges the gap.",
        content: {
          definition:
            "Madd munfasil, the separated madd, occurs when a madd letter ends one word and a hamzah begins the next word. In Hafs 'an 'Asim it is stretched four to five counts, just like muttasil but across the word boundary.",
          explanation:
            "Madd munfasil, the separated madd, occurs when a madd letter ends one word and a hamzah begins the next word. The stretch crosses the small gap between the words, and in Hafs it is recited four to five counts, exactly like muttasil. In يَا أَيُّهَا الْمُزَّمِّلُ, the alif of يَا stretches into the hamza of أَيُّهَا. In وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ, the long aa of كُفُوًا reaches toward أَحَدٌ. In إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ, the alif of إِنَّا connects into the following hamza. The distinction to remember is location: muttasil joins within one word, munfasil bridges two words, and both take four to five counts in this narration. Learners often mistake munfasil for a plain natural madd and cut it short, or stop the stretch midway through the gap. Let the sound travel smoothly across the word boundary without a pause.",
          examples: [
            {
              arabic: "يَا أَيُّهَا الْمُزَّمِّلُ",
              reference: "73:1",
              transliteration: "ya ayyuha l-muzzammil",
              note: "يَا ends with madd; أَيُّهَا begins with hamza — one stretch across two words.",
            },
            {
              arabic: "وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ",
              reference: "112:4",
              transliteration: "wa lam yakun lahu kufuwan ahad",
              note: "The long aa of كُفُوًا reaches into the hamza of أَحَدٌ.",
            },
            {
              arabic: "إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ",
              reference: "108:1",
              transliteration: "inna a'taynaka l-kawthar",
              note: "The ا after نَا in إِنَّا stretches before the hamza of أَعْطَيْنَاكَ.",
            },
          ],
          commonMistakes: [
            "Reciting munfasil as a quick natural madd of two counts.",
            "Pausing in the middle of the stretch between the two words.",
            "Confusing this rule with muttasil and checking for the hamzah inside the same word.",
          ],
          practice: [
            "Recite 73:1-2, clapping once for the full separated stretch each time.",
            "Compare كُفُوًا أَحَدٌ (munfasil) with هُوَ (tabii) to feel four counts versus two.",
            "Find three more munfasil cases in your current surah and mark the word pairs.",
          ],
          assessment: [
            {
              question: "Madd munfasil spans…",
              options: ["One word", "Two words: a madd letter ends one word and a hamzah begins the next", "A full ayah only", "Only the basmalah"],
              correctIndex: 1,
              explanation:
                "Munfasil means separated: the madd letter and its triggering hamzah sit in two consecutive words.",
            },
            {
              question: "In Hafs 'an 'Asim, munfasil is stretched…",
              options: ["Two counts", "Four to five counts", "Six counts always", "Not at all"],
              correctIndex: 1,
              explanation:
                "Like muttasil, the separated madd takes an obligatory four-to-five-count stretch in this narration.",
            },
            {
              question: "يَا أَيُّهَا demonstrates…",
              options: ["Madd muttasil", "Madd munfasil", "Madd lazim", "Madd arid"],
              correctIndex: 1,
              explanation:
                "The madd of يَا is in one word and the hamzah of أَيُّهَا in the next — the definition of munfasil.",
            },
          ],
        },
      },
      {
        id: "m5-l4",
        moduleKey: "m5",
        moduleTitle: "Madd",
        orderIndex: 4,
        title: "Madd Lazim (Compulsory)",
        titleArabic: "المَدّ اللَّازِم",
        summary: "The longest madd in Hafs: a madd letter followed by permanent sukoon is held for six fixed counts.",
        content: {
          definition:
            "Madd lazim, the compulsory madd, occurs when a madd letter is followed by a permanent sukoon — typically a letter carrying shaddah, or a sakin letter that never takes a vowel. In Hafs it is always recited six counts.",
          explanation:
            "Madd lazim, the compulsory madd, is the longest in Hafs: six fixed counts. It occurs when a madd letter is followed by a permanent sukoon, meaning a letter that never takes a vowel, typically because of a shaddah, or the fixed sukoon within and at the end of certain words. Scholars divide it into kilmi, appearing inside words like الضَّالِّينَ, where the alif stretches into the doubled sakin lam, and harfi, appearing in the single-letter openings such as يسٓ, where each letter is recited by name with a six-count stretch. Even the small word قُلْ carries this rule, since its lam never takes a vowel. The mistakes are under-stretching to four counts, or compressing lazim when reciting quickly; the six counts remain fixed regardless of speed. Practice with a steady six-beat count on الضَّالِّينَ and on يسٓ, and let the length feel deliberate rather than strained.",
          examples: [
            {
              arabic: "وَلَا الضَّالِّينَ",
              reference: "1:7",
              transliteration: "wa la d-dallin",
              note: "الضَّالِّينَ: the ا stretches six counts into the doubled sakin ل — the classic kilmi example.",
            },
            {
              arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ",
              reference: "112:1",
              transliteration: "Qul huwa Allahu ahad",
              note: "قُلْ: madd plus permanent sukoon — six full counts every single time.",
            },
            {
              arabic: "الْحَاقَّةُ",
              reference: "69:1",
              transliteration: "al-haqqah",
              note: "The ا of حَا stretches six counts into the doubled قّ.",
            },
            {
              arabic: "يسٓ",
              reference: "36:1",
              transliteration: "Ya-Sin",
              note: "A letter-name madd (harfi): the opening letter carries a six-count stretch.",
            },
          ],
          commonMistakes: [
            "Stretching lazim only four counts, which is the muttasil length, not the compulsory six.",
            "Compressing the six counts when reciting quickly, though lazim never shortens.",
            "Treating the single-letter openings casually instead of giving each its full six counts.",
          ],
          practice: [
            "Count six steady beats on الضَّالِّينَ until the length feels settled in your mouth.",
            "Recite 1:5-7 slowly, giving every lazim stretch its complete six counts.",
            "Recite يسٓ three times with a counted six-beat stretch on the opening letter.",
          ],
          assessment: [
            {
              question: "Madd lazim is triggered by…",
              options: ["A hamzah in the same word", "A permanent sukoon after a madd letter", "A temporary pause only", "A kasra"],
              correctIndex: 1,
              explanation:
                "Lazim requires a madd letter followed by permanent sukoon, such as a doubled letter carrying shaddah.",
            },
            {
              question: "The length of madd lazim is…",
              options: ["Two counts", "Four counts", "Six fixed counts", "Optional"],
              correctIndex: 2,
              explanation:
                "The compulsory madd is the longest fixed stretch in Hafs: exactly six counts at every speed.",
            },
            {
              question: "الضَّالِّينَ is an example of…",
              options: ["Madd lazim kilmi", "Madd munfasil", "Madd tabii", "Madd muttasil"],
              correctIndex: 0,
              explanation:
                "Inside one word, the alif meets a doubled sakin lam — compulsory madd of six counts, kilmi type.",
            },
          ],
        },
      },
      {
        id: "m5-l5",
        moduleKey: "m5",
        moduleTitle: "Madd",
        orderIndex: 5,
        title: "Madd 'Arid lis-Sukun (At the Pause)",
        titleArabic: "المَدّ العَارِض لِلسُّكُون",
        summary: "Only when you stop on a word does a temporary sukoon create this optional stretch of two, four, or six counts.",
        content: {
          definition:
            "Madd arid lis-sukun, the madd presented by stopping, occurs when you pause on a word whose madd letter is followed by a sukoon that exists only because of the pause. In Hafs it may be recited two, four, or six counts.",
          explanation:
            "Madd arid lis-sukun, the madd presented by stopping, appears only when you pause on a word. While reciting continuously, the final letter of such words carries a vowel; when you stop, that letter becomes sakin, and if a madd letter precedes it, an optional stretch appears. In Hafs you may hold it two, four, or six counts, and teachers commonly choose four or six; the essential quality is consistency. In الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ, stopping on الْعَالَمِينَ turns the final noon into sukoon after the long ii, creating the stretch. In اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ, the pause does the same to the م of الْمُسْتَقِيمَ. Remember the boundary of this rule: no pause means no arid madd, and the word simply keeps its natural two-count sounds. Practice Fatiha slowly, stopping at every ayah with your chosen count, and keep that choice stable throughout the recitation.",
          examples: [
            {
              arabic: "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ",
              reference: "1:2",
              transliteration: "al-hamdu lillahi rabbi l-'alamin",
              note: "Stopping on الْعَالَمِينَ creates the temporary sukoon: stretch the ي by your chosen count.",
            },
            {
              arabic: "اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ",
              reference: "1:6",
              transliteration: "ihdina s-sirata l-mustaqim",
              note: "At a pause the م of الْمُسْتَقِيمَ turns sakin after the long ii — an arid stretch.",
            },
            {
              arabic: "الرَّحْمَٰنِ الرَّحِيمِ",
              reference: "1:3",
              transliteration: "ar-rahmani r-rahim",
              note: "Ending the ayah with a chosen four-count stretch on رَحِيم is a widely taught style.",
            },
          ],
          commonMistakes: [
            "Applying arid madd while reciting continuously, when no pause has created a sukoon.",
            "Changing the stretch length from ayah to ayah instead of keeping one consistent choice.",
            "Confusing arid with lazim, whose six counts are fixed rather than flexible.",
          ],
          practice: [
            "Recite Al-Fatiha pausing at every ayah with a consistent chosen stretch, such as four counts.",
            "Try the same passage at six counts once, then settle on the length that feels steady.",
            "Record a full surah with stops and verify the pause stretches are all the same length.",
          ],
          assessment: [
            {
              question: "Madd arid lis-sukun appears…",
              options: ["Whenever a madd letter occurs", "Only when you pause and the final letter turns sakin", "Only in single-letter openings", "Only at the basmalah"],
              correctIndex: 1,
              explanation:
                "The sukoon in arid is temporary, created by stopping; without the pause, the rule simply does not exist.",
            },
            {
              question: "In Hafs, the accepted lengths for arid lis-sukun are…",
              options: ["Two, four, or six counts", "One or three counts", "Exactly five counts", "None; it is forbidden"],
              correctIndex: 0,
              explanation:
                "Because the sukoon is temporary, the stretch is flexible: two, four, or six counts, with consistency expected.",
            },
            {
              question: "If you continue reciting without stopping on الْعَالَمِينَ, its final letters…",
              options: ["Still take an arid madd of six", "Keep their normal vowels with natural madd only", "Become lazim", "Drop off entirely"],
              correctIndex: 1,
              explanation:
                "No pause means no temporary sukoon and no arid madd; the word keeps its ordinary vowel sounds.",
            },
          ],
        },
      },
    ],
  },
];

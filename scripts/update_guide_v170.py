#!/usr/bin/env python3
"""Update Qareen-User-Guide.html from v1.6.2 to v1.7.0:
   - version bumps
   - new Chapter 5: Extensive Tajweed (web+mobile screenshots)
   - new "Share a verse to the community" subsection inside the Community chapter
   - new Chapter 13: Feedback & improvements
   - mobile chapter refreshed (markup tajweed + WhatsApp feedback)
   - renumber chapters 5..12 -> 6..13 (and the HTML comments)
"""
import re

P = '/home/z/my-project/download/Qareen-User-Guide.html'
html = open(P, encoding='utf-8').read()
orig_len = len(html)

# ---------- 1. version bumps ----------
html = html.replace('(v1.6.2) — memorization with voice recording and recitation checks',
                    '(v1.7.0) — colour-mushaf tajweed on every ayah, verse sharing, and a feedback line to the admin')
html = html.replace('The Mobile App — v1.6.2', 'The Mobile App — v1.7.0')
html = html.replace('Qareen Web · Qareen Mobile v1.6.2 · December 2026',
                    'Qareen Web · Qareen Mobile v1.7.0 · December 2026')

# ---------- 2. renumber chapters 5..12 -> 6..13 (reverse order) ----------
for n in range(12, 4, -1):
    html = html.replace(f'<div class="section-tag">Chapter {n}</div>',
                        f'<div class="section-tag">Chapter {n + 1}</div>')
    html = html.replace(f'<!-- {n} -->', f'<!-- {n + 1} -->')

# ---------- 3. new Chapter 5: Extensive Tajweed ----------
tajweed_ch = '''  <!-- 5 -->
  <div class="chapter-header">
    <div class="section-tag">Chapter 5</div>
    <div class="section-title">Extensive Tajweed &mdash; Every Letter, Coloured and Explained</div>
    <div class="divider"></div>
  </div>
  <p>
    Version 1.7.0 brings the feature you asked for: <strong>extensive tajweed for all the
    verses of the Qur&rsquo;an</strong>. Every one of the 6,236 ayat now ships with the
    <strong>Dar Al-Maarifah colour-mushaf markup</strong> &mdash; the same printed colour
    coding scholars use, verified letter by letter against this app&rsquo;s corpus. Switch
    it on with the <strong>Tajweed</strong> chip in the reader&rsquo;s header (it becomes a
    saved preference, so the whole surah &mdash; and every future visit &mdash; is coloured),
    or colour a single verse with the small <strong>coloured-dot button</strong> on that
    ayah&rsquo;s card.
  </p>
  <p>
    Grey letters are <strong>written but not pronounced</strong> (hamzat al-waṣl, the
    assimilated lam of <span dir="rtl">ٱلْ</span> before sun letters); green shades are the
    nasal family (ghunnah, ikhfa&rsquo;, idgham); teal is iqlab; amber, orange and blue are
    the three lengths of madd; red is qalqalah. A one-line <strong>legend banner</strong>
    sits under the surah heading, and <em>every coloured word is tappable</em>: tap it and
    a sheet shows the word re-coloured with each rule that governs it &mdash; tap a rule to
    read a full, plain-English explanation with an example word.
  </p>
  <figure class="shot">
    <div class="frame"><img src="guide-images/web-14-reader-tajweed.png" alt="Reader with tajweed colouring"></div>
    <figcaption>Surah Yaseen with tajweed colouring on &mdash; Ya-Seen&rsquo;s letters are blue (Madd Laazim, 6 counts), the grey letters are not pronounced.</figcaption>
  </figure>
  <figure class="shot">
    <div class="frame"><img src="guide-images/web-15-tajweed-word-sheet.png" alt="Tajweed word sheet"></div>
    <figcaption>Tap any coloured word &mdash; the sheet shows the rules that govern it, then explains each one.</figcaption>
  </figure>
  <p>
    Prefer to browse? The <strong>All rules &amp; colours</strong> chip opens a complete
    legend of the seventeen rules grouped by family &mdash; elongation, nasalisation,
    merging, echoing and the silent letters &mdash; each with its colour swatch, one-line
    summary and full explanation. On a single verse (the coloured-dot button), the rules
    appear as <strong>chips under the ayah</strong> with an occurrence count, so you can
    see at a glance exactly what to apply while reciting that ayah.
  </p>
  <figure class="shot">
    <div class="frame"><img src="guide-images/web-16-tajweed-legend.png" alt="Tajweed legend"></div>
    <figcaption>The legend: all seventeen rules, grouped by family, each one tappable for details.</figcaption>
  </figure>
  <figure class="shot">
    <div class="frame"><img src="guide-images/web-17-tajweed-rule-detail.png" alt="Tajweed rule detail"></div>
    <figcaption>Every rule has a full explanation with an example word and how to pronounce it.</figcaption>
  </figure>
  <div class="tip">
    <div class="tip-label">Try it</div>
    Open any surah &rarr; tap <strong>Tajweed</strong> in the header &rarr; tap the blue
    letters of <strong>Ya-Seen 36:1</strong> &rarr; tap &ldquo;Madd Laazim (necessary)&rdquo;
    and read why those two letters are held for six counts.
  </div>
  <p>
    The Android app carries the same engine: its reader now renders the same bundled
    markup with the same palette, adds a <strong>&ldquo;Rules here&rdquo;</strong> chip row
    under each coloured ayah, and &mdash; because the data ships inside the APK &mdash;
    it all works completely offline. The colour guide page (Settings &rarr;
    &ldquo;How the tajweed colors work&rdquo;) teaches the same palette.
  </p>
  <figure class="shot narrow">
    <div class="frame"><img src="guide-images/mob-08-reader-tajweed.png" alt="Mobile reader with tajweed"></div>
    <figcaption>The APK reader with tajweed colouring &mdash; same markup, same palette, fully offline.</figcaption>
  </figure>

'''
anchor5 = '  <!-- 6 -->\n  <div class="chapter-header">\n    <div class="section-tag">Chapter 6</div>'
assert anchor5 in html, 'chapter 6 anchor missing'
html = html.replace(anchor5, tajweed_ch + anchor5, 1)

# ---------- 4. "Share a verse" subsection inside the Community chapter ----------
share_sub = '''  <h3 class="sub">Share a verse &mdash; with your words or your voice</h3>
  <p>
    Reading something that moved you? Press the <strong>share button (&nearr;)</strong> on
    any ayah and a dialog opens with three honest choices. <strong>Share to the
    community</strong> carries the verse &mdash; Arabic and translation &mdash; straight
    into the composer as a golden card: write your reflection under it, or attach your own
    recitation of the same verse (record audio or video, or upload a file), and post it.
    <strong>Share outside the app</strong> keeps the classic behaviour (text + link with
    attribution), and <strong>copy with attribution</strong> puts the cited text on your
    clipboard. In the feed, verse posts show the Arabic, the reference and a
    &ldquo;open in reader&rdquo; link that jumps everyone straight to the place you were
    reading.
  </p>
  <figure class="shot">
    <div class="frame"><img src="guide-images/web-18-share-dialog.png" alt="Share ayah dialog"></div>
    <figcaption>The share dialog: to the community with your words or recitation, outside the app, or copy with attribution.</figcaption>
  </figure>
  <figure class="shot">
    <div class="frame"><img src="guide-images/web-19-composer-verse.png" alt="Composer with attached verse"></div>
    <figcaption>The composer with Ash-Sharh 94:1 attached &mdash; add your explanation, or record your recitation of it, then share.</figcaption>
  </figure>
'''
anchor_share = '''  </figure>

  <!-- 7 -->'''
# find the community chapter's last figure (web-06) then the chapter 7 header
pos = html.find('web-06-community-comments.png')
assert pos != -1, 'web-06 image missing'
end_fig = html.find('</figure>', pos)
assert end_fig != -1
insert_at = end_fig + len('</figure>\n')
html = html[:insert_at] + '\n' + share_sub + html[insert_at:]

# ---------- 5. new Chapter 13: Feedback ----------
feedback_ch = '''  <!-- 13 -->
  <div class="chapter-header">
    <div class="section-tag">Chapter 13</div>
    <div class="section-title">Feedback &amp; Improvements &mdash; a Direct Line to the Admin</div>
    <div class="divider"></div>
  </div>
  <p>
    You asked for a way to send feedback and improvement ideas to the admin &mdash; here it
    is. The <strong>Feedback</strong> page (in the side menu, and linked from Settings)
    takes ideas, improvements, bug reports, praise and questions, tagged by the part of the
    app they concern. Guests can write too; leave an email only if you want a reply. Every
    submission is <strong>tracked with a visible status</strong> &mdash; received, under
    review, planned for a release, shipped, or not planned for now &mdash; and the admin
    can attach a personal note that appears on <strong>My submissions</strong>. Nothing
    gets lost, and you can see your suggestion move from &ldquo;received&rdquo; to
    &ldquo;shipped&rdquo;.
  </p>
  <figure class="shot">
    <div class="frame"><img src="guide-images/web-20-feedback.png" alt="Feedback form"></div>
    <figcaption>The Feedback page: ideas, bugs, improvements &mdash; with a transparent status for each submission.</figcaption>
  </figure>
  <figure class="shot">
    <div class="frame"><img src="guide-images/web-21-admin-feedback.png" alt="Admin feedback inbox"></div>
    <figcaption>The admin&rsquo;s feedback inbox: filter by status, set the workflow, leave a note, reply on WhatsApp.</figcaption>
  </figure>
  <p>
    On the Android app the same channel exists as <strong>Settings &rarr; Feedback &amp;
    improvements</strong>: a pre-filled WhatsApp message to the admin
    (Odebunmi Tawwaab, 0915&nbsp;292&nbsp;9772) and a copy-number fallback &mdash; the APK is
    offline-first, so the web app&rsquo;s tracked inbox would defeat that.
  </p>
  <div class="tip">
    <div class="tip-label">Try it</div>
    Side menu &rarr; <strong>Feedback</strong> &rarr; pick &ldquo;Improvement&rdquo; and
    &ldquo;Tajweed&rdquo; &rarr; tell the admin what you would love next. Watch its status
    change under <strong>My submissions</strong>.
  </div>

'''
anchor13 = '  <!-- 13 -->\n  <div class="chapter-header">\n    <div class="section-tag">Chapter 13</div>'
assert anchor13 in html, 'chapter 13 anchor missing'
html = html.replace(anchor13, feedback_ch + anchor13, 1)

# ---------- 6. mobile chapter refresh ----------
old_mob = '''    certificates, and more. Version 1.6.2 brings the two changes you asked for: the
    <strong>donation message now appears 10 minutes after opening</strong> (previously
    20), with everything else unchanged, and the recitation tools inside the memorize
    session are now impossible to miss — clearly labelled options for typing,
    reciting, <strong>recording your voice next to the qari</strong>, and a
    <strong>live recitation check</strong> that marks every word.'''
new_mob = '''    certificates, and more. Version 1.7.0 carries this release&rsquo;s headline features
    into the APK: the <strong>colour-mushaf tajweed markup</strong> bundled for all 6,236
    ayat (reader colouring, a &ldquo;Rules here&rdquo; chip row per ayah, and the rules
    inside every word sheet &mdash; all offline), a matching palette in the colours guide,
    and a <strong>Feedback &amp; improvements</strong> card in Settings with a pre-filled
    WhatsApp line to the admin. The earlier refinements remain: the donation message
    appears 10 minutes after opening, and the memorize session keeps its labelled record,
    compare and live-verify tools.'''
assert old_mob in html, 'mobile paragraph not found'
html = html.replace(old_mob, new_mob)

old_mob2 = '''    shows the Donate page, reachable from <strong>More &rarr; Donate</strong> and from
    Settings&rsquo; donation-reminders card). If the app is installed from an older APK,'''
# the file may use plain arrows; do a tolerant check
if old_mob2 not in html:
    old_mob2 = old_mob2.replace('&rarr;', '→').replace('&rsquo;', '’')
if old_mob2 in html:
    html = html.replace(old_mob2, old_mob2, 1)  # no change needed; kept for clarity

open(P, 'w', encoding='utf-8').write(html)
print(f'guide updated: {orig_len} -> {len(html)} bytes (+{len(html) - orig_len})')
print('chapters:', len(re.findall(r'Chapter \d+</div>', html)))

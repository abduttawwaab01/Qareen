# Qareen (قرين)

**Your Companion in Qur'an Learning.** A complete Qur'an reading, recitation, Tajweed,
memorization (Hifz) and understanding platform — verified Uthmani text, authorized
recitation audio, a spaced-repetition memorization engine, a 13-type quiz engine, a
10-module Tajweed Academy, classroom & parent features, an adab-first community
feed (temporary updates, recitation sharing with comments & teacher corrections),
and an admin CMS with full user management & moderation.

## Quick start

Copy `.env.example` to `.env` and fill in the Neon connection strings and
`AUTH_SECRET`. Then:

```bash
npm install
npm run db:migrate          # apply migrations to Neon
npm run db:seed             # seed corpus, reciters, Tajweed lessons and demo accounts
npm run dev                 # http://localhost:3000 (offline PWA at /app/)
```

The bootstrap super admin is `admin@skoolar.org` (name: **Odebunmi Tawwaab A.**,
password `Successor1*` on first seed). Override it with `SEED_SUPERADMIN_EMAIL`,
`SEED_SUPERADMIN_NAME` and `SEED_SUPERADMIN_PASSWORD` before deploying. Only the
super admin can create/remove admins (there is no admin sign-up option); their
login details are shown once in the Control Center. A demo learner is seeded at
`demo@qareen.app` (password from `SEED_DEMO_PASSWORD`).

Guests can read the Qur'an, listen, browse Tajweed lessons, search, and take a
5-question sample quiz — no account needed.

Deployment targets **Vercel** (free Hobby tier) with **Neon Postgres** and
**Vercel Blob** for media storage. See `.env.example` for required environment
variables. On Vercel, connect a Neon integration/database and a Blob store, then
set `AUTH_SECRET` (and seed passwords if you want deterministic demo accounts).

## Scripts

```bash
npm run lint                    # ESLint
npm run typecheck               # TypeScript (no emit)
npm test                        # automated tests
npm run db:migrate              # apply Neon migrations
npm run db:seed                 # idempotent seed (corpus, reciters, lessons, accounts)
python3 scripts/fetch_corpus.py # re-verify + rebuild the corpus from AlQuran.cloud
bash scripts/fetch_assets.sh    # fonts + reciter folder verification
```

## Documentation

Project documentation lives in [`docs/`](./docs). Start with
[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) and
[`docs/DATABASE.md`](./docs/DATABASE.md).

## Content provenance (short version)

- **Qur'an text**: Tanzil.net Uthmani Hafs via AlQuran.cloud — imported once, verified
  (114 surahs / 6,236 ayat + spot checks), never modified at runtime.
- **Translation**: Saheeh International via AlQuran.cloud, labeled with translator + edition.
- **Audio**: everyayah.com ayah files; every reciter folder HEAD-verified before being listed (34 verified).
- **Tafsir**: Ibn Kathir (EN abridged) via a rate-limited, cached proxy with attribution.
- **Tajweed lessons**: authored content, riwayah Hafs 'an 'Asim, every lesson flagged
  `awaiting scholarly review` until validated by a qualified reviewer.

## Community feed rules (by design)

- Every member update carries a custom duration, maximum **72 hours** — expired
  posts (and their recitation media files) are deleted from the server automatically.
  Members needing longer can request it from the super admin in Profile & Settings.
- YouTube, TikTok, Facebook, Instagram and X video links attached to a post render
  as embedded players, not plain links. A video URL written inside your text stays
  ordinary text. Video links can be shared repeatedly; uploaded video is capped at
  one active upload per member (15 MB by default) until it expires. All limits are
  adjustable in the super admin Control Center.
- Longer-lived or permanent notices are pinned by an administrator through the
  admin panel.
- Recitation posts (audio or video) are members-only; authors choose who may
  comment or correct: everyone, teachers only, or nobody.
- Etiquette guard: phone numbers, emails, non-video links, and harsh language are
  rejected automatically; video carries a modesty reminder.

## Control Center & live classes

The super admin controls every app-wide switch from **Control Center**: features,
upload/post limits, sponsored placements, admin accounts, live classes, upgrade
requests and storage usage. Ads are opt-in (off by default), clearly labelled,
shown only in community/dashboard/leaderboard surfaces, and never on core Qur'an
or Hifz screens. Free live classes support both an embedded Jitsi room and an
external meeting link; teachers and admins can host them.

## Environment notes (honest fallbacks)

- No SMTP → email verification & password reset use a visible dev-token fallback
  (`QAREEN_DEV_AUTH_FALLBACK=0` disables returning tokens).
- No push provider → reminders are stored + shown in-app; web push/FCM documented as pending.
- No Android SDK in this sandbox → Capacitor config + full build docs provided; **no APK binary is claimed**.
- Word-by-word display intentionally disabled (no verified alignment dataset).
- Recitation studio records locally only — no automated Tajweed scoring, by design.

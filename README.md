# Indie Core Live Invest: Virtual Investment & Community Choice

Demo Day audience members scan the QR code on stage, join without an account or password, and invest **Indie Coin ($IC)** in the startups. The big screen shows a live investment feed, and the finale reveals the **Community Choice** ranking from last place to first. At the end, every investor gets a shareable "Angel Investor Card" on their phone.

Live: **https://invest.gamedev.ist** · The app's interface is in Turkish. Changes are listed in [CHANGELOG.md](CHANGELOG.md).

| Page | Who | What it does |
|---|---|---|
| `/` (or `/invest`) | Audience (phone or desktop) | Nickname + avatar badge (or anonymous) → +50K / +100K / +250K / ALL-IN / custom amount → portfolio drawer → end-of-event investor card |
| `/stage` (or `/screen`) | LED screen / projector | 5 stage modes: QR Waiting · Live Pitch · Voting Locked · Suspense · Reveal; sound effects, momentum meter, announcement ticker |
| `/admin` | Organizers | Live Director: stage modes (shortcuts 1–5), put a startup on stage, investment scope, sound, startup CRUD with drag-and-drop ordering, investor moderation, announcement ticker, budget, CSV report, telemetry, reset with double confirmation |

**Tech stack:** Next.js 16 (App Router, Server Actions, strict TypeScript) · Supabase (PostgreSQL, RLS, RPCs, Realtime) · Zustand · Tailwind CSS 4 + shadcn/ui · Framer Motion · dnd-kit · zod

## Installation

1. **Supabase**: run the migrations in the SQL Editor, **in order** (all are idempotent):
   - [`001_init.sql`](supabase/migrations/001_init.sql): tables, RLS, RPCs, Realtime
   - [`002_realtime_config_only.sql`](supabase/migrations/002_realtime_config_only.sql): limits the Realtime publication to `event_config`
   - [`003_investor_moderation.sql`](supabase/migrations/003_investor_moderation.sql): rename / ban investors, masked names
   - [`004_stage_ticker.sql`](supabase/migrations/004_stage_ticker.sql): stage announcement ticker
   - [`005_awards_tiebreak.sql`](supabase/migrations/005_awards_tiebreak.sql): deterministic award ties
   - [`006_registration_guard.sql`](supabase/migrations/006_registration_guard.sql): registration switch (auto-closes when voting locks), join-rate alarm
   - [`supabase/seed.sql`](supabase/seed.sql): *development only*, demo startups + fake investors
2. Copy `.env.example` to `.env.local` and fill it in:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...   # publishable/anon: in the browser, read-only
   SUPABASE_SERVICE_ROLE_KEY=...       # secret/service_role: SERVER ONLY
   ADMIN_SECRET_KEY=...                # /admin key, at least 16 characters
   NEXT_PUBLIC_SITE_URL=https://invest.gamedev.ist   # QR, OpenGraph and canonical URL (default if unset)
   ```
3. `npm install && npm run dev` (http://localhost:3100)

> The local dev server talks to the **live** database. Don't invest or publish from a local test unless you clean up afterwards.

## Deploy

The Vercel project is connected to this repository: **every push to `main` goes to production automatically** (https://invest.gamedev.ist); other branches produce preview deployments that require a Vercel login. Environment variables live in Vercel → Project Settings → Environment Variables (`SUPABASE_SERVICE_ROLE_KEY` and `ADMIN_SECRET_KEY` are Production-only secrets). `NEXT_PUBLIC_*` values are inlined at build time, so changing one needs a redeploy.

The domain `invest.gamedev.ist` is a CNAME to Vercel; SSL is issued by Vercel.

## Commands

```
npm run dev / build / lint / typecheck
npm test                             # unit tests (Vitest) + SQL rule tests on an in-memory Postgres (PGlite); never touches Supabase
npm run test:e2e                     # browser end-to-end tests (Playwright) against a fake in-memory Supabase; never touches the live project
npm run dev:fake                     # manual testing: the app on port 3110 against a fake in-memory Supabase (demo data, nothing is saved, never the live project)
npm run supabase:start               # optional: a real local Supabase in Docker (migrations + seed applied); supabase:stop, supabase:reset
npm run dev:local                    # the app on port 3120 against that local Supabase (with Realtime); never the live project
npm run seed -- --investors 150      # demo startups + 150 fake investors and investments
npm run simulate -- --rate 40        # live investment stream, ~40 per second (Ctrl+C)
npm run stress                       # concurrency stress test (see below); refuses if real investors exist
npm run stress -- --force            # runs anyway and DELETES real investors (asks you to type SIFIRLA)
npm run stress -- --force --yes      # same, without the prompt (required in non-interactive shells)
npm run load                         # read+write load test: 500 polling phones + ~40 investments/s for 60 s (refuses if real investors exist)
npm run reset                        # deletes investments, refills budgets (asks you to type SIFIRLA)
npm run reset -- --delete-investors  # also deletes investors: RUN THIS BEFORE THE EVENT
npm run reset -- --delete-investors --yes  # same, without the prompt (required in non-interactive shells)
```

> `reset` always asks for confirmation: type `SIFIRLA` at the prompt, or pass `--yes`. Without a terminal and without `--yes` it stops and deletes nothing.

> ⚠️ Before the event: in Admin, run **Reset event data** (UI label `Etkinlik verilerini sıfırla`) with **Also delete investors** (UI label `Yatırımcıları da sil`) turned on, or run `npm run reset -- --delete-investors`.

## Architecture

### All money movements happen in the database, atomically
The `execute_investment` RPC runs in a single transaction: mode/scope check → lock the investor row with **`SELECT … FOR UPDATE`** → balance check → `investors ↓`, `startups ↑`, `investments +1`. The lock order is always `investors → startups` (no deadlocks). The balance the client shows is only an optimistic estimate.

### Security
- The browser (anon) **cannot write** to any table; `startups`, `event_config` and `investments` are read-only. `investors` is fully closed.
- Write RPCs are open to `service_role` only; every Server Action validates its input with `zod`.
- Device identity: a random UUID in the browser (`localStorage: ic_investor_token`, with a cookie backup); the database stores only its **SHA-256 hash**. The investor identity is never accepted from the client.
- Admin: a signed, httpOnly `__Host-` cookie valid for 16 hours; login throttling per IP; every admin action verifies the session itself. Reset also requires typing the confirmation word `SIFIRLA` ("RESET"), which the server verifies.
- Server-side abuse brake: a second transaction from the same investor within 100 ms is rejected.
- Security headers (HSTS, frame protection for `/`, `/invest`, `/admin`; `/stage` may be framed for OBS) are set in `next.config.ts`.

### Real-time load strategy (300–500 people)
On the Supabase **Free** plan, Realtime is limited to **200 concurrent connections / 100 messages per second**. Realtime is therefore used only by the few display screens, and only for `event_config` (mode changes):
- **Phones don't use Realtime.** They read the single-row `event_config` by primary key about every 2.5 s (with random jitter). A mode change reaches the phone in ≲3 s. The startup list is fetched only when `data_version` changes. When a phone is unlocked or the page is restored, config, startups and balance are refetched at once.
- **Stage / admin**: Realtime only for `event_config`; funding totals are read in bulk every 1–1.5 s (no message per investment), and the investment feed arrives by cursor-based polling every 0.8 s.
- **Mobile**: optimistic ledger (each pending investment is a separate entry; on error only that entry is rolled back), 300 ms button throttling, haptics, a flying "+100.000 $IC" label (Turkish number format, as shown in the app).
- **Stage feed**: at most ~3.5 bubbles per second; a backlog collapses into a summary bubble; duplicates are filtered by ID; at most 9 bubbles in the DOM.

> Recommendation for the event day: upgrade Supabase to **Pro** (a stronger CPU, 500 Realtime connections). The architecture is designed to work on the Free plan as well.

### Stage screen
The stage canvas has a 1080 px base and adapts its other side to the screen's aspect ratio (16:10 to 21:9, 4:3 projectors, portrait LED walls) instead of letterboxing; it is scaled on the GPU with `transform`. CSS `blur()`/`backdrop-filter` is avoided on the stage for LED frame rates.

- **Sound effects** are synthesized with the Web Audio API (no audio files). Sound plays only when the admin's global sound switch is on and the stage screen is not muted; the first click on the stage unlocks audio (a browser rule).
- **Momentum meter**: during a pitch, shows how much the startup on stage raised in the last 10 seconds.
- **Announcement ticker**: a message sent from the admin appears at the bottom of the stage; the scene scales down so nothing overlaps.

### Nickname moderation
Names appear on the big screen: Unicode normalization, removal of direction-changing and zero-width characters, a limit on "zalgo" combining marks, at most 4 emoji, at least one letter or digit, and a basic Turkish/English profanity filter (`src/server/nickname.ts`). Admins can rename or ban investors; banned investors are shown as `Gizli Melek` ("Hidden Angel") everywhere.

### Stress test results (`npm run stress`, live Supabase, eu-central-1)
| Scenario | Result |
|---|---|
| 500 investors in **the same** startup **at the same time** | 500/500 succeeded, ~176 requests/s, `total_raised` = Σ investments |
| 25 racers × 25 concurrent requests (each 60% of the balance) | **Exactly 1** success per racer, 600 requests correctly rejected: no double spending |
| Consistency (525 investors) | 0 negative balances · 0 `remaining + invested = budget` violations · 0 ledger/startup total violations |

### Load test results (`npm run load`, live Supabase, 2026-12-13)
500 simulated phones polling `event_config` with the anon key (~2.5 s, jittered) while ~40 investments/s go through the invest RPC, for 60 s. The script refuses to run when real investors exist and deletes its test data afterwards. It measures Supabase (where phones poll), not the Vercel Server Action layer.

| Traffic | Result |
|---|---|
| Phone polling: 11,750 reads (186/s) | 0 errors · p50 57 ms · p95 73 ms · p99 92 ms |
| Investments: 2,400 calls (38/s) | 0 unexpected errors (26 `RATE_LIMITED` rule rejections) · p50 61 ms · p95 78 ms · p99 102 ms |
| Consistency | startup totals = investor totals = 2,374 successful investments |

## Stage flow
1. **QR Waiting**: while the hall fills up, the screen shows a giant QR code, the names of people who just joined, and a live counter.
2. **Put on stage** (or "Next") in Admin → automatically **Live Pitch** (fund counter, momentum meter, live feed with gold "lead investment" cards for ≥250K).
3. When the pitches are over, **Lock voting** (3) → **Suspense** (4): ranking hidden, amounts scrambled.
4. **Reveal results** (5, asks for confirmation) → 4th place and below are revealed from the bottom up → 3rd, 2nd and 1st rise to the podium with confetti and a fanfare → awards: highest single investment, most active investor, highest total investment, widest backer base.
5. When the awards appear, every phone opens its **Angel Investor Card** (total invested, number of investments, favorite startup, and a "champion discoverer" badge for those who backed the winner), ready to share or download.

Moving the mouse on the stage screen shows the fullscreen and sound buttons at the top right.

## Admin operations
- **CSV report**: Community Choice ranking, funding per startup and every investment in one Excel-compatible file (UTF-8 BOM, `;` separator, Istanbul time).
- **Telemetry strip**: Realtime state, transactions per minute, active investors (distinct investors in the last 5 minutes; phones send no heartbeat, so connected devices are not counted) and new sign-ups per minute, highlighted with a warning when they reach the alert threshold.
- **Registration control**: new sign-ups can be closed or reopened at any time and close automatically when voting is locked; investors who already joined are never affected. The join alert threshold (default 60/min) is stored in the database. Banning an investor voids their investments by default (can be unticked). New sign-ups are also rate-limited per IP through a Vercel Firewall rule (`@vercel/firewall`, ID `join`); investments are never affected by it.
- **Admin sessions**: Admin → Sistem → "Diğer oturumları kapat" invalidates every other admin session. Admin logins are throttled per server instance; the code also checks a Vercel Firewall limit with ID `admin-login`, which only takes effect once such a rule exists (the Hobby plan allows a single rate-limit rule, used by `join`).

## Backups and data export

The database is on the Supabase **Free** plan: there is no point-in-time recovery and no downloadable daily backup. Before and after each event:

0. **Data backup without the database password** — `npm run backup` exports every table as JSON to `backups/<timestamp>/` (read-only, uses the service key from `.env.local`; the folder is gitignored).

1. **Before doors open** — take a full dump (the connection string is in Supabase → Project Settings → Database → Connection string, "Session pooler"; it contains the database password, so never commit or paste it anywhere):

   ```sh
   pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --file=backup-$(date +%Y%m%d-%H%M).dump
   ```

   Restore into a fresh project with `pg_restore --no-owner --dbname "$TARGET_DB_URL" backup-….dump`.
2. **After the reveal** — download the CSV report (Admin → Sistem → Etkinlik raporu). It is the human-readable record of the ranking and every investment.

Keep dumps out of the repository (they contain nicknames and device fingerprints).

## Monitoring and event-day runbook

- `GET /api/health` returns `{"ok":true}` when the app can read the database (503 otherwise). The **Uptime** GitHub Action (`.github/workflows/uptime.yml`) calls it every 6 hours: a failure emails the repository owner, and each run keeps the Free-plan Supabase project from being paused for inactivity.
- Step-by-step checklist for the show (in Turkish), including rollback: [`docs/event-runbook.md`](docs/event-runbook.md). Vercel Instant Rollback was rehearsed on 2026-12-11 (took effect in seconds; promote back ~20 s).

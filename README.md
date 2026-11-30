# Indie Core Live Invest: Virtual Investment & Audience Vote

[Türkçe README](README.tr.md)

Demo Day audience members scan the QR code on stage, join without signing up or a password, and invest **Indie Coin ($IC)** in the startups. The big screen shows a live investment feed, and the finale reveals the "Audience Vote Champion" from last place to first.

| Page | Who | What it does |
|---|---|---|
| `/` (or `/invest`) | Audience (mobile) | Nickname or "Anonymous Angel" → +50K / +100K / +250K / ALL IN / custom amount → portfolio |
| `/stage` (or `/screen`) | LED screen (1920×1080 / 4K) | 5 stage modes: QR Waiting · Live Pitch · Voting Locked · Results Hidden · Grand Reveal |
| `/admin` | Admin | Live Director: stage mode (shortcuts 1–5), put a startup on stage, scope, sound, startup CRUD with drag-and-drop ordering, budget, reset with double confirmation |

The app's interface is in Turkish.

**Tech stack:** Next.js 16 (App Router, Server Actions, strict TypeScript) · Supabase (PostgreSQL, RLS, Realtime) · Zustand · Tailwind CSS 4 + shadcn/ui · Framer Motion · dnd-kit · zod

## Installation

1. **Supabase**: run these in the SQL Editor, in order:
   - [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql): tables, RLS, RPCs, Realtime (safe to run again)
   - [`supabase/migrations/002_realtime_config_only.sql`](supabase/migrations/002_realtime_config_only.sql): limits the Realtime publication to `event_config`
   - [`supabase/seed.sql`](supabase/seed.sql): *development only*, demo startups + 20 fake investors
2. Copy `.env.example` to `.env.local` and fill it in:
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...   # publishable/anon: in the browser, read-only
   SUPABASE_SERVICE_ROLE_KEY=...       # secret/service_role: SERVER ONLY
   ADMIN_SECRET_KEY=...                # /admin key, at least 16 characters
   NEXT_PUBLIC_SITE_URL=https://invest.gamedev.ist   # QR, OpenGraph and canonical URL (default if unset)
   ```
3. `npm install && npm run dev`

## Deploy

The Vercel project is connected to this repository: **every push to `main` goes to production automatically** (https://invest.gamedev.ist); other branches produce preview deployments that require a Vercel login. Environment variables live in Vercel → Project Settings → Environment Variables (`SUPABASE_SERVICE_ROLE_KEY` and `ADMIN_SECRET_KEY` are Production only and secret).

## Commands

```
npm run seed -- --investors 150      # demo startups + 150 fake investors and investments
npm run simulate -- --rate 40        # live investment stream, ~40 per second (Ctrl+C)
npm run stress                       # concurrency stress test (see below)
npm run reset                        # deletes investments, refills budgets
npm run reset -- --delete-investors  # also deletes investors: RUN THIS BEFORE THE EVENT
```

> ⚠️ Before the event: Admin → **Etkinlik verilerini sıfırla** (reset event data) with "Yatırımcıları da sil" (also delete investors) turned on, or `npm run reset -- --delete-investors`.

## Architecture

### All money movements happen in the database, atomically
The `execute_investment` RPC runs in a single transaction: mode/scope check → lock the investor row with **`SELECT … FOR UPDATE`** → balance check → `investors ↓`, `startups ↑`, `investments +1`. The lock order is always `investors → startups` (no deadlocks). The balance the client shows is only an optimistic estimate.

### Security
- The browser (anon) **cannot write** to any table; `startups`, `event_config` and `investments` are read-only. `investors` is fully closed.
- Write RPCs are open to `service_role` only; every Server Action validates its input with `zod`.
- Device identity: a random UUID in the browser (`localStorage: ic_investor_token`); the database stores only its **SHA-256 hash**. The investor identity is never accepted from the client.
- Admin: a signed, httpOnly `__Host-` cookie valid for 12 hours; login throttling per IP; every admin action verifies the session itself. Reset also requires the "SIFIRLA" (RESET) confirmation on the server.
- Server-side abuse brake: a second transaction from the same investor within 100 ms is rejected.

### Real-time load strategy (300–500 people)
On the Supabase **Free** plan, Realtime is limited to **200 concurrent connections / 100 messages per second**. So Realtime is used only for the few screens, and only for `event_config` (mode changes) (`002_realtime_config_only.sql`):
- **Phones don't use Realtime.** They read the single-row `event_config` by primary key about every 2.5 s (with random jitter; the Free plan has no API request limit). A mode change reaches the phone in ≲3 s; if the server says "investing is closed", it refreshes at once. The startup list is fetched only when `data_version` changes.
- **Stage / admin**: Realtime only for `event_config`; funding totals are read in bulk every 1–1.5 s (no message per investment, at most one redraw per second), and the investment feed arrives by cursor-based polling every 0.8 s.
- **Mobile**: optimistic ledger (each pending investment is a separate entry; on error only that entry is rolled back), 300 ms button throttling, haptics, a flying "−100K".
- **Stage feed**: at most ~3.5 bubbles per second; a backlog collapses into a "+N investments at once!" summary; duplicates are filtered by ID; at most 9 bubbles in the DOM. The 1920×1080 canvas is scaled on the GPU.

> Recommendation for the event day: upgrade Supabase to **Pro** (a stronger CPU, 500 Realtime connections). The architecture is designed to work on the Free plan as well.

### Nickname moderation
Names appear on the big screen: Unicode normalization, removal of direction-changing and zero-width characters, a limit on "zalgo" combining marks, at most 4 emoji, at least one letter or digit, and a basic Turkish/English profanity filter (`src/server/nickname.ts`).

### Stress test results (`npm run stress`, live Supabase, eu-central-1)
| Scenario | Result |
|---|---|
| 500 investors in **the same** startup **at the same time** | 500/500 succeeded, ~176 requests/s, `total_raised` = Σ investments |
| 25 racers × 25 concurrent requests (each 60% of the balance) | **Exactly 1** success per racer, 600 requests correctly rejected: no double spending |
| Consistency (525 investors) | 0 negative balances · 0 `remaining + invested = budget` violations · 0 ledger/startup total violations |

## Stage flow
1. **QR Waiting**: while the hall fills up, a giant QR code, the names of people who just joined and a live counter.
2. **Put on stage** (or "Next") in Admin → automatically **Live Pitch**.
3. When the pitches are over, **Voting Locked** (3) → **Results Hidden** (4).
4. **Grand Reveal** (5, asks for confirmation) → 4th place and below are revealed from the bottom up → 3rd, 2nd and 1st rise to the podium with confetti and a fanfare → Whale of the Night, Fastest Finger, Most Generous Angel, Crowd Favorite.

Moving the mouse on the stage screen shows the fullscreen and sound buttons at the top right; sound needs one click on the screen first (a browser rule).

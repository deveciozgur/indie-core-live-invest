# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Live audience-voting app for a Demo Day: phones invest virtual "Indie Coin" in startups, an LED stage screen shows a live feed and a final reveal, and an admin "Live Director" drives the show. The UI, code comments and error messages are in **Turkish** — keep new user-facing text in Turkish. See `README.md` for the product overview, stage flow and stress-test results.

**Copy rules:** the vote is called **"Community Choice"** (never "Halk Oylaması"; leaderboard = "Community Choice Sıralaması", winner = "Community Choice Şampiyonu", Turkish suffix with apostrophe: "Community Choice'a" — write `&apos;` in JSX). Inside `uppercase` text (e.g. stage `Eyebrow`) wrap English words in `<span lang="en">` — the page is `lang="tr"`, so CSS uppercases `i` to `İ`. Public screens (phone, stage) use a formal, inviting **"siz"** tone — no slang or bare imperatives ("Katılın", "Bakiyeniz", "Yetersiz bakiye"); the currency is always `$IC` / "sanal yatırım bütçesi". Admin UI may use standard verbs (Kaydet, Sil, Vazgeç).

## Commands

```
npm run dev          # next dev (port 3100 — 3000 is used by other local projects; also the "dev" entry in .claude/launch.json)
npm run build
npm run lint         # eslint
npm run typecheck    # tsc --noEmit
npm test             # vitest run (unit tests + SQL rule tests on in-memory PGlite; never the live database); npm run test:watch
npm run seed -- --investors 150       # demo startups + fake investors (needs .env.local service key)
npm run simulate -- --rate 40         # live investment stream against Supabase (Ctrl+C)
npm run reset [-- --delete-investors | --wipe-startups] [--yes]   # asks to type SIFIRLA unless --yes
npm run stress                        # concurrency stress test against the LIVE Supabase project
npm run load [-- --phones 500 --duration 60 --invest-rate 40]   # read+write load test against the LIVE project (refuses if real investors exist, cleans up)
npm run backup                        # read-only JSON export of all tables to backups/ (gitignored)
```

Verification is `npm test` + `typecheck` + `lint`, plus the `seed`/`simulate`/`stress` scripts for the database. Unit tests (Vitest, `src/**/*.test.ts`, config `vitest.config.mts`) cover pure functions, the stores and the `useInvest` hook (jsdom + @testing-library/react via a per-file `// @vitest-environment jsdom` comment; server actions are mocked) — ranking, reveal timeline, nickname filter, zod schemas, CSV escaping (`src/server/csv.ts`), admin session tokens, the Zustand stores (optimistic ledger / hold window), `optimisticConfig`, deploy-skew reload, join rate limit; `server-only` is aliased to a stub (`test/server-only-stub.ts`) and `next/headers` is mocked. **SQL rule tests** (`test/db/rules.test.ts`, helper `test/db/pglite.ts`) load every numbered file in `supabase/migrations/` into an in-memory Postgres (PGlite, with the Supabase roles, default grants and `supabase_realtime` publication stubbed) and check the invest, join, ban/void, rename, reset, startup-delete and anon-permission rules, and that every code the SQL raises is in `RPC_ERROR_CODES`; a new migration is picked up automatically, so a rule change there needs its test updated. One connection only — concurrency stays in `npm run stress`. Never write ad-hoc rule tests against the live database; add them here. None of these tests touch Supabase. GitHub Actions (`.github/workflows/ci.yml`, Node 24) runs `npx next typegen`, typecheck, lint, tests and build on pushes to `main` and on every PR (placeholder Supabase env, no secrets). The DB scripts live in `scripts/`, run with `tsx`, read `.env.local` and hit the real database (fake investors use the `sim:` fingerprint prefix).

## Workflow rules

- Use the project command `/update-project <request>` (`.claude/commands/update-project.md`) for changes: plan → approval → small steps → verify → commit. Talk to the user in Turkish.
- **Commits:** English Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, `copy:`). Older history is in Turkish; don't rewrite it.
- **Every change** gets a dated entry in `CHANGELOG.md` (newest first). Update this file when architecture, data shape or workflow changes. `README.md` is **English only**.
- **Never push or deploy without the user's explicit approval** (push to `main` = production).
- **Schema changes:** add a new numbered, idempotent file in `supabase/migrations/` (next is `010_…sql`; keep the existing numbering — not the date-named files the generic `/update-project` text mentions) with a commented rollback block, and ask the user before applying it to the live database.
- Ask before deleting or overwriting files; note out-of-scope problems in the report instead of fixing them.

**Deploy:** every push to `main` deploys to production (https://invest.gamedev.ist) via Vercel. Don't push to `main` casually. The GitHub repo (`deveciozgur/indie-core-live-invest`) is **public** — never commit secrets, keys or `.env*` files (only `.env.example`).

## Stack

Next.js 16 App Router + Server Actions (React 19, strict TS) · Supabase (Postgres, RLS, RPCs, Realtime) · Zustand · Tailwind 4 + shadcn/ui (`src/components/ui`) · Framer Motion · dnd-kit · zod 4. Node.js is pinned to `24.x` (`package.json` `engines`) so Vercel, CI and local runs match — don't loosen it to a range. **TypeScript runs side by side** (the setup the TypeScript 7 announcement recommends): `@typescript/native` is an npm alias for `typescript@7` and provides `tsc`, so `npm run typecheck` uses TypeScript 7; the `typescript` name is an alias for `@typescript/typescript6` (binary `tsc6`), which ESLint (`typescript-eslint` accepts only `<6.1`) and `next build` import. Don't point `typescript` at 7 until `typescript-eslint` and `eslint-config-next` support it — lint crashes. `@types/node` is `^26` while the runtime is 24: don't use Node 25/26-only APIs. Path alias `@/` → `src/`. `next.config.ts` enables `cacheComponents` (+ `partialPrefetching`): request-time server work must sit under `<Suspense>` / after `await connection()` (see `src/app/admin/page.tsx`).

## Architecture

**Routes:** `/` and `/invest` → `InvestorApp` (mobile); `/stage` and `/screen` → stage canvas (`src/components/stage/stage-canvas.tsx`: 1080 px base, the other side adapts to the screen aspect to avoid letterboxing, GPU-scaled via `transform`; portrait screens <0.8 aspect get `data-stage-layout="tall"` → style with the Tailwind `tall:` variant); `/admin` → admin console.

**Write path — all mutations go through Server Actions → Postgres RPCs.**
- The browser Supabase client (`src/lib/supabase/client.ts`, anon key) is **read-only**; RLS blocks all anon writes and `investors` is fully closed to anon.
- Server Actions in `src/server/actions/` use the `service_role` client from `src/lib/supabase/admin.ts` (`server-only`). Write RPCs are granted to `service_role` only.
- Investments are idempotent (migration 009): `useInvest` sends its optimistic entry id as `p_request_id`, which becomes `investments.id`; a repeat with the same id returns the current state without charging, so the hook retries once after a network error. 009 is applied, so the action always sends `p_request_id` when it has one; the pre-009 fallback to the unprotected 3-argument call (`PGRST202`) was removed — don't reintroduce it.
- Business logic that touches money lives in SQL (`execute_investment`, `reset_event_data`, `admin_set_investor_banned`, …): single transaction, `SELECT … FOR UPDATE` on the investor, lock order always `investors → startups`. Don't move balance logic into TypeScript.
- RPCs signal rule violations with `raise exception 'CODE'`; `toRpcErrorCode` maps the message to a code from `RPC_ERROR_CODES` in `src/types/database.ts`. Adding a new error code means updating the SQL, `RPC_ERROR_CODES`, and `ERROR_MESSAGES` in `src/lib/action-result.ts`. Codes thrown only by actions (`JOIN_RATE_LIMITED`, `REVEAL_IN_PROGRESS`, …) live in `ActionErrorCode` in that file.

**Action conventions** (`src/server/actions/_runner.ts`):
- Every action returns `ActionResult<T>` (`{ok:true,data} | {ok:false,error,fieldErrors?}`) and wraps its body in `run(...)`; admin actions **must** use `runAdmin(...)`, which verifies the signed admin cookie first.
- Validate inputs with zod schemas from `src/server/validation.ts`; use `unwrap(res)` on Supabase responses and throw `ActionError(code)` for expected failures. Raw errors never reach the client.
- **Never poll with a Server Action:** Next.js dispatches them one at a time per tab, so a poll delays the director's buttons. Admin reads that need the service role go through a route handler that calls `verifyAdminSession()` first (`src/app/api/admin/investors/route.ts`). Optimistic `event_config` changes use `optimisticConfig()` (`src/lib/optimistic-config.ts`), which applies only the latest change's result.
- On the client, call actions via `runAction()` (`src/lib/run-action.ts`), which shows Turkish toasts and reloads on `UNAUTHORIZED`.

**Identity:** investors have no accounts. The client keeps a random device token in `localStorage` (`ic_investor_token`); the server stores only `v1:` + SHA-256 of it as `device_fingerprint`. Actions never accept `investor_id` from the client. Admin auth (`src/server/auth/admin-session.ts`) is a signed httpOnly cookie (`__Host-ic_admin` in production, plain `ic_admin` in dev) derived from `ADMIN_SECRET_KEY`, with per-IP login throttling. Revocation (migration 007): sessions whose `iat` is before `event_config.admin_sessions_valid_after` are rejected (`src/server/auth/admin-epoch.ts`, read per verification, fail-open if unreadable); Admin → Sistem → "Diğer oturumları kapat" sets it and re-issues the current cookie.

**Read/sync path — designed around Supabase Free limits (200 Realtime conns, 100 msg/s) for 300–500 phones:**
- `useEventSync` (`src/hooks/use-event-sync.ts`) has two modes: `"mobile"` polls the single-row `event_config` every ~2.5 s with jitter and **never uses Realtime**; the startup list (and the investor session) is refetched only when `list_version` changes (`phoneDataVersion()`, falls back to `data_version` before migration 007). `"display"` (stage/admin) subscribes via Realtime to `event_config` only and bulk-polls `startups` every 1–1.5 s.
- The stage investment feed is cursor-based polling (`use-stage-feed.ts`), rate-limited and collapsed into summaries when backlogged.
- Two counters on `event_config`: `data_version` is bumped by every list change, moderation and reset (stage feed, awards and admin follow it); `list_version` (migration 007) only by startup list changes and reset — phones follow **only** `list_version`, so a ban/rename doesn't make 500 phones refetch. An admin change phones must see has to bump `list_version` (the startups trigger and `reset_event_data` do).
- Do not add Realtime subscriptions for phones or per-investment Realtime messages.
- Resume sync: `useEventSync` and `useInvestorSession` refetch config, startups and the investor's balance on `visibilitychange`, `pageshow` (iOS bfcache), `focus` and `online`, debounced to one request (~800 ms) — keep this when touching those hooks. `event-store.realtime` tracks the display-mode channel (`connected`/`reconnecting`/`off`) for the admin telemetry.

**Client state:** Zustand stores in `src/stores/`. `event-store` holds config + startups with optimistic updates (`patchConfigOptimistic`, `reorderOptimistic` return rollback fns; a short hold window ignores stale server data). `investor-store` keeps an optimistic ledger where each pending investment is a separate entry rolled back individually on error. Client balance is only an estimate — the DB is authoritative.

**Stage modes** (`StageMode` in `src/types/database.ts`, metadata/hotkeys in `src/lib/stage-modes.ts`): `LOBBY_QR → PITCHING → VOTING_LOCKED → LEADERBOARD_SUSPENSE → LEADERBOARD_REVEAL`. Investing is allowed only in `INVESTABLE_MODES`; the DB enforces this and the "only the startup on stage" scope. Each mode has a scene component in `src/components/stage/`. The reveal is split: `reveal-scene.tsx` owns the timeline and header, `reveal-podium.tsx` the podium/list/confetti, `reveal-awards.tsx` the awards fetch and row. The admin `stage-director.tsx` owns state and actions; its visual parts live in `stage-mode-controls.tsx`.

**Design system** (`src/app/globals.css`): obsidian `#060609` background, tokens `brand` (#7C3AED), `coin` (#10B981), `gold` (#F59E0B), `live` (#F97316); body font Plus Jakarta Sans, `font-display` = Space Grotesk for headings/numbers (always `tabular` for amounts); helpers `.mesh-bg`, `.glass`, `.neon-live|brand|gold`, `.bg-allin`, `.aura`. On the stage avoid CSS `blur()`/`backdrop-filter` (LED FPS) — use radial gradients. Investor avatars are an emoji prefix on the nickname (`src/lib/avatar.ts`, `splitAvatar()` to render) — no schema field.

**V2 show features** (where things live):
- **Stage sounds** — `src/lib/sound.ts`, Web Audio only (no audio files): one master gain + compressor; `playInvest` / `playMajor` (≥250K or a folded summary) / `playRevealIntro` / `playFanfare` / `playThump`. Two switches must both allow sound: admin `event_config.sound_enabled` (global) and the stage's local mute (`localStorage` `ic_stage_muted`); the engine unlocks on the first click (autoplay rules).
- **Momentum meter** — `src/components/stage/momentum.tsx`: samples the active startup's `total_raised` and shows the raise over the last 10 s (no per-investment data); recomputes on each new sample, not only on its 1 s timer.
- **Announcement ticker** — `event_config.ticker_message` (≤200 chars, migration 004), set by `setTickerMessage` (admin `TickerControl`). It deliberately does **not** bump `data_version`. On the stage (`ticker-band.tsx`) the scene is scaled down by `transform` while the band is visible, so fixed-height layouts (podium) never overlap it.
- **Investor card** — `src/components/investor/investor-card.tsx` + `src/lib/investor-card-canvas.ts` (1080×1920 PNG drawn with Canvas 2D, Web Share or download). It auto-opens only after the stage reveal reaches the awards, using the **shared** `src/lib/reveal-timeline.ts`; change reveal timing only there, or phones will spoil the champion. The champion is computed from freshly fetched startup totals (phones don't poll them).
- **Admin ops** — CSV export `src/server/actions/admin-report.ts` (UTF-8 BOM, `;` separator, Istanbul time, formula-injection guard); `telemetry-strip.tsx` (Realtime state, TPM from an anon count query, "active investors" = distinct investors in the last 5 min — phones send no heartbeat by design, so connected devices are not measurable).

**Robustness rules (from the bug hunt):** generate ids with `uuid()` from `src/lib/uuid.ts` (never `crypto.randomUUID()` directly — missing on iOS < 15.4 and on plain-http LAN testing); rank startups only via `rankStartups`/`compareRank` in `src/lib/ranking.ts` (total ↓, pitch order ↑, id) so stage, phone card and CSV agree on ties; SQL award queries need a full tie-break. Render errors are caught by `src/app/error.tsx` (phone/admin, retry button), `src/app/stage/error.tsx` (auto-retry every 3 s, no blur) and `src/app/global-error.tsx` (root layout; inline styles) — these use Next 16's `retry()` prop, not `reset()`. Deploy skew (Vercel Hobby has no Skew Protection): when a Server Action call throws `UnrecognizedActionError` (old bundle after a deploy), `reloadIfStaleDeploy()` (`src/lib/deploy-skew.ts`) reloads the page once per 60 s per tab (no reload without `sessionStorage`); it is wired into `useInvest`, `useInvestorSession` (refresh + join) and `runAction`. A failed invest with `UNKNOWN` is **not** reported as refunded — the client refetches the real balance.

**Vote integrity / registration guard** (migration 006):
- `event_config.registration_open` (default `true`): a BEFORE UPDATE trigger (`auto_close_registration`, fires only when `stage_mode` changes) closes it on `VOTING_LOCKED`, `LEADERBOARD_SUSPENSE` or `LEADERBOARD_REVEAL`; switching back to `PITCHING` does **not** reopen it. Admins toggle it with `setRegistrationOpen`; `reset_event_data` reopens it. No `data_version` bump — phones already poll `event_config`.
- `register_or_get_investor` raises `REGISTRATION_CLOSED` only for a **new** fingerprint with a nickname while closed; existing investors always get their row back (session, investing). There is deliberately no max-investor cap and no event code.
- `event_config.join_alert_per_min` (default 60, 1–10000, `setJoinAlertThreshold`) + public RPC `get_join_rate()` (count-only: joins in the last 60 s incl. banned, plus the threshold). Only the admin polls it (`src/hooks/use-join-rate.ts`, 5 s, paused when hidden) — never phones. Telemetry highlights the cell and shows a warning when `joins ≥ threshold`.
- Phones without a session show a "registration closed" screen in `onboarding.tsx`. 006 is applied, so the code reads `registration_open`, `join_alert_per_min` and `get_join_rate()` directly — the pre-006 missing-column/RPC fallbacks were removed. The admin ban dialog has "void investments" checked by default; `setInvestorBanned` refuses voiding during `LEADERBOARD_REVEAL` (`REVEAL_IN_PROGRESS` — the stage has frozen the ranking), banning alone still works.
- Join rate limit (Vercel Firewall): `joinEvent` calls `isJoinRateLimited()` (and `loginAdmin` calls `isAdminLoginRateLimited()`, firewall ID `admin-login`, same fail-open helper — **no rule exists for it**: the Hobby plan allows one rate-limit rule and `join` uses it; the check returns not-found → allowed until a Pro plan adds the rule, low threshold e.g. 10/60 s) (`src/server/join-rate-limit.ts`, `@vercel/firewall` `checkRateLimit("join")`, keyed by client IP) and throws `JOIN_RATE_LIMITED`. **Only joins** are checked — never put a path-based rule on `POST /` or `/invest`: every Server Action (including `invest`) posts to the page path, and the whole venue may share one IP. The rule itself lives in Vercel → Firewall → Rate limit with the `@vercel/firewall` condition `join` ("Join rate limit (joinEvent)", published 2026-12-11: fixed window 200 requests / 60 s per IP → 429); keep the threshold high (venue NAT). The check is fail-open (no rule / dev / timeout / error → allowed).

**Nicknames** appear on the big screen: sanitization/profanity filtering is in `src/server/nickname.ts`; banned investors are shown as `masked_nickname()` ("Gizli Melek") in all public RPC output.

## Database & schema changes

- **Never run `supabase config push` or `supabase db push` against the live project.** `supabase/config.jsonc` holds unedited `supabase init` defaults for local development only (e.g. a localhost `auth.site_url`), and migrations were applied by hand, so a push could overwrite live settings or re-run applied files. Change live settings in the Supabase dashboard and the schema through the migration flow below. `.claude/settings.json` denies both commands; that is a guard against accidents, not a security boundary.
- Migrations in `supabase/migrations/` are applied **in order** to the single (production) Supabase project `onerbrksmucgiywyxcna` (dashboard name `invest-gamedev-ist`; the ref never changes), via the Supabase SQL Editor or the Supabase MCP `apply_migration` (`001_init` … `006_registration_guard` are applied — 006 was applied on 2026-12-08, before the code that reads its columns and RPC was deployed). `007_ops_hardening` (list_version, admin session revocation, reset lock order, "funded startup can't be deleted" guard → `STARTUP_HAS_INVESTMENTS`) was applied on 2026-12-11, before the code that uses it was deployed; the code still tolerates its absence (fallbacks). `008_telemetry_and_indexes` (`get_active_investors()` count-only RPC for the admin telemetry, drops two unused indexes) was applied on 2026-12-11, before its code was deployed. `009_invest_idempotency` was applied on 2026-12-12, before its code was deployed. Per-file status and the "never re-run 001–005" rule: `supabase/migrations/README.md`. Backups (Free plan, no PITR): `pg_dump` before doors open + the CSV report after the reveal — see README → Backups. There is no local Supabase stack or migration runner, and no separate staging database. Write migrations to be idempotent and add a new numbered file rather than editing applied ones. `supabase/seed.sql` is dev-only.
- `src/types/database.ts` mirrors the schema in `supabase gen types` format plus hand-written helpers at the bottom (`INVESTABLE_MODES`, `RPC_ERROR_CODES`, public types). Update it by hand (or regenerate and preserve the helper section) whenever SQL changes.

## Environment

`.env.local` (see `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `ADMIN_SECRET_KEY` (≥16 chars; in production the `.env.example` placeholder `change-me…` is rejected), `NEXT_PUBLIC_SITE_URL` (QR/OG/canonical; defaults to the production URL via `src/lib/site-url.ts`). There is no `ADMIN_PASSWORD` — it was removed.

**Local testing tips:** the dev server talks to the **live** database — never invest or publish from a local test unless you clean up afterwards. To open `/admin` locally, put a throwaway `ADMIN_SECRET_KEY` in `.env.development.local` (gitignored; overrides `.env.local` only in `next dev`) and delete it when done. If a new Tailwind variant/class doesn't show up in dev, Turbopack's CSS cache is stale: stop the server and `rm -rf .next/dev`.

`NEXT_PUBLIC_*` values are inlined at **build time**: changing one on Vercel needs a redeploy. Leave `NEXT_PUBLIC_SITE_URL` empty locally (QR then points to production); set it to your LAN address only to test the QR flow from a phone.

## Production (Vercel + DNS)

- Vercel project `invest-gamedev-ist` (`prj_2IsNvn2cZKdWZBqJAcsuooZ5p3k6`, renamed from `indie-core-demo-day` on 2026-12-22; team `gamedev-ist`, linked in `.vercel/` by id), Git-connected to `main`. Env vars live in Vercel → Settings → Environment Variables; `SUPABASE_SERVICE_ROLE_KEY` and `ADMIN_SECRET_KEY` are Production-only secrets. The old `indie-core-demo-day.vercel.app` domain still works but QR codes always point to `SITE_URL`.
- Domain: `invest.gamedev.ist` is a **CNAME → `ed2674710af82623.vercel-dns-017.com`** in the `gamedev.ist` DNS zone (DirectAdmin hosting, nameservers `ns1/ns2.savebutonu.com`). SSL is issued and auto-renewed by Vercel (Let's Encrypt).
- **Do not create an `invest` subdomain or SSL certificate in DirectAdmin**: it adds an A record to the old host (`185.149.103.163`) that conflicts with the CNAME and breaks the site. `event.gamedev.ist` is set up the same way (CNAME to Vercel).
- Security headers are in `next.config.ts`: a base CSP on every path (no nonce, so `script-src` allows inline; `connect-src` is limited to the site and the Supabase project from `NEXT_PUBLIC_SUPABASE_URL` — add any new browser-side external service there, or it will be blocked); Dependabot (`.github/dependabot.yml`) opens weekly minor/patch PRs only; HSTS everywhere; `/`, `/invest`, `/admin` cannot be framed; `/stage` and `/screen` allow framing (`frame-ancestors *`) for OBS/presentation tools; `/admin` is `no-store`. Metadata/OG/PWA: `src/app/layout.tsx`, `opengraph-image.tsx`, `manifest.ts`, `robots.ts` (admin/stage are disallowed).
- Health/uptime: `src/app/api/health/route.ts` (one PK read, no details leaked) is polled every 6 h by `.github/workflows/uptime.yml` — it also keeps the Free Supabase project from pausing. The org is on the Free plan with 2 active projects already, so a staging project needs a paid plan. Event checklist + rollback steps: `docs/event-runbook.md`.
- Before the event: run a reset with investors deleted (`npm run reset -- --delete-investors` or Admin → Sistem → Sıfırla).
- **Event day:** no deploys from doors-open until the end of the show (a new build changes Server Action IDs; phones holding the old bundle fail their next action and reload once via `reloadIfStaleDeploy` — a recovery, not a licence to deploy). Close registration in Admin → Sistem once seating is done (it also closes itself on VOTING_LOCKED). Watch the "Yeni katılım / dk" telemetry cell; ban and void suspicious investors.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

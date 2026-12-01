# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Live audience-voting app for a Demo Day: phones invest virtual "Indie Coin" in startups, an LED stage screen shows a live feed and a final reveal, and an admin "Live Director" drives the show. The UI, code comments and error messages are in **Turkish** — keep new user-facing text in Turkish. See `README.md` for the product overview, stage flow and stress-test results.

## Commands

```
npm run dev          # next dev (port 3000)
npm run build
npm run lint         # eslint
npm run typecheck    # tsc --noEmit
npm run seed -- --investors 150       # demo startups + fake investors (needs .env.local service key)
npm run simulate -- --rate 40         # live investment stream against Supabase (Ctrl+C)
npm run reset [-- --delete-investors | --wipe-startups]
npm run stress                        # concurrency stress test against the LIVE Supabase project
```

There is no unit-test framework; verification is `typecheck` + `lint` + the `seed`/`simulate`/`stress` scripts (all in `scripts/`, run with `tsx`, they read `.env.local` and hit the real database — fake investors use the `sim:` fingerprint prefix).

**Deploy:** every push to `main` deploys to production (https://invest.gamedev.ist) via Vercel. Don't push to `main` casually. The GitHub repo (`deveciozgur/indie-core-live-invest`) is **public** — never commit secrets, keys or `.env*` files (only `.env.example`).

## Stack

Next.js 16 App Router + Server Actions (React 19, strict TS) · Supabase (Postgres, RLS, RPCs, Realtime) · Zustand · Tailwind 4 + shadcn/ui (`src/components/ui`) · Framer Motion · dnd-kit · zod 4. Path alias `@/` → `src/`.

## Architecture

**Routes:** `/` and `/invest` → `InvestorApp` (mobile); `/stage` and `/screen` → stage canvas (fixed 1920×1080, GPU-scaled); `/admin` → admin console.

**Write path — all mutations go through Server Actions → Postgres RPCs.**
- The browser Supabase client (`src/lib/supabase/client.ts`, anon key) is **read-only**; RLS blocks all anon writes and `investors` is fully closed to anon.
- Server Actions in `src/server/actions/` use the `service_role` client from `src/lib/supabase/admin.ts` (`server-only`). Write RPCs are granted to `service_role` only.
- Business logic that touches money lives in SQL (`execute_investment`, `reset_event_data`, `admin_set_investor_banned`, …): single transaction, `SELECT … FOR UPDATE` on the investor, lock order always `investors → startups`. Don't move balance logic into TypeScript.
- RPCs signal rule violations with `raise exception 'CODE'`; `toRpcErrorCode` maps the message to a code from `RPC_ERROR_CODES` in `src/types/database.ts`. Adding a new error code means updating the SQL, `RPC_ERROR_CODES`, and `ERROR_MESSAGES` in `src/lib/action-result.ts`.

**Action conventions** (`src/server/actions/_runner.ts`):
- Every action returns `ActionResult<T>` (`{ok:true,data} | {ok:false,error,fieldErrors?}`) and wraps its body in `run(...)`; admin actions **must** use `runAdmin(...)`, which verifies the signed admin cookie first.
- Validate inputs with zod schemas from `src/server/validation.ts`; use `unwrap(res)` on Supabase responses and throw `ActionError(code)` for expected failures. Raw errors never reach the client.
- On the client, call actions via `runAction()` (`src/lib/run-action.ts`), which shows Turkish toasts and reloads on `UNAUTHORIZED`.

**Identity:** investors have no accounts. The client keeps a random device token in `localStorage` (`ic_investor_token`); the server stores only `v1:` + SHA-256 of it as `device_fingerprint`. Actions never accept `investor_id` from the client. Admin auth (`src/server/auth/admin-session.ts`) is a signed httpOnly `__Host-` cookie derived from `ADMIN_SECRET_KEY`, with per-IP login throttling.

**Read/sync path — designed around Supabase Free limits (200 Realtime conns, 100 msg/s) for 300–500 phones:**
- `useEventSync` (`src/hooks/use-event-sync.ts`) has two modes: `"mobile"` polls the single-row `event_config` every ~2.5 s with jitter and **never uses Realtime**; the startup list is refetched only when `data_version` changes. `"display"` (stage/admin) subscribes via Realtime to `event_config` only and bulk-polls `startups` every 1–1.5 s.
- The stage investment feed is cursor-based polling (`use-stage-feed.ts`), rate-limited and collapsed into summaries when backlogged.
- Any admin change that should be visible to clients must bump `data_version` (DB triggers / RPCs do this) — otherwise phones won't refetch.
- Do not add Realtime subscriptions for phones or per-investment Realtime messages.

**Client state:** Zustand stores in `src/stores/`. `event-store` holds config + startups with optimistic updates (`patchConfigOptimistic`, `reorderOptimistic` return rollback fns; a short hold window ignores stale server data). `investor-store` keeps an optimistic ledger where each pending investment is a separate entry rolled back individually on error. Client balance is only an estimate — the DB is authoritative.

**Stage modes** (`StageMode` in `src/types/database.ts`, metadata/hotkeys in `src/lib/stage-modes.ts`): `LOBBY_QR → PITCHING → VOTING_LOCKED → LEADERBOARD_SUSPENSE → LEADERBOARD_REVEAL`. Investing is allowed only in `INVESTABLE_MODES`; the DB enforces this and the "only the startup on stage" scope. Each mode has a scene component in `src/components/stage/`.

**Design system** (`src/app/globals.css`): obsidian `#060609` background, tokens `brand` (#7C3AED), `coin` (#10B981), `gold` (#F59E0B), `live` (#F97316); `font-display` = Space Grotesk for headings/numbers (always `tabular` for amounts); helpers `.mesh-bg`, `.glass`, `.neon-live|brand|gold`, `.bg-allin`, `.aura`. On the stage avoid CSS `blur()`/`backdrop-filter` (LED FPS) — use radial gradients. Investor avatars are an emoji prefix on the nickname (`src/lib/avatar.ts`, `splitAvatar()` to render) — no schema field.

**Nicknames** appear on the big screen: sanitization/profanity filtering is in `src/server/nickname.ts`; banned investors are shown as `masked_nickname()` ("Gizli Melek") in all public RPC output.

## Database & schema changes

- Migrations in `supabase/migrations/` are applied **in order** to the single (production) Supabase project `onerbrksmucgiywyxcna`, via the Supabase SQL Editor or the Supabase MCP `apply_migration` (all three — `001_init`, `002_realtime_config_only`, `003_investor_moderation` — are applied). There is no local Supabase stack or migration runner, and no separate staging database. Write migrations to be idempotent and add a new numbered file rather than editing applied ones. `supabase/seed.sql` is dev-only.
- `src/types/database.ts` mirrors the schema in `supabase gen types` format plus hand-written helpers at the bottom (`INVESTABLE_MODES`, `RPC_ERROR_CODES`, public types). Update it by hand (or regenerate and preserve the helper section) whenever SQL changes.

## Environment

`.env.local` (see `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `ADMIN_SECRET_KEY` (≥16 chars; in production the `.env.example` placeholder `change-me…` is rejected), `NEXT_PUBLIC_SITE_URL` (QR/OG/canonical; defaults to the production URL via `src/lib/site-url.ts`). There is no `ADMIN_PASSWORD` — it was removed.

`NEXT_PUBLIC_*` values are inlined at **build time**: changing one on Vercel needs a redeploy. Leave `NEXT_PUBLIC_SITE_URL` empty locally (QR then points to production); set it to your LAN address only to test the QR flow from a phone.

## Production (Vercel + DNS)

- Vercel project `indie-core-demo-day` (team `gamedev-ist`, linked in `.vercel/`), Git-connected to `main`. Env vars live in Vercel → Settings → Environment Variables; `SUPABASE_SERVICE_ROLE_KEY` and `ADMIN_SECRET_KEY` are Production-only secrets. `indie-core-demo-day.vercel.app` still works but QR codes always point to `SITE_URL`.
- Domain: `invest.gamedev.ist` is a **CNAME → `ed2674710af82623.vercel-dns-017.com`** in the `gamedev.ist` DNS zone (DirectAdmin hosting, nameservers `ns1/ns2.savebutonu.com`). SSL is issued and auto-renewed by Vercel (Let's Encrypt).
- **Do not create an `invest` subdomain or SSL certificate in DirectAdmin**: it adds an A record to the old host (`185.149.103.163`) that conflicts with the CNAME and breaks the site. `event.gamedev.ist` is set up the same way (CNAME to Vercel).
- Security headers are in `next.config.ts`: HSTS everywhere; `/`, `/invest`, `/admin` cannot be framed; `/stage` and `/screen` allow framing (`frame-ancestors *`) for OBS/presentation tools; `/admin` is `no-store`. Metadata/OG/PWA: `src/app/layout.tsx`, `opengraph-image.tsx`, `manifest.ts`, `robots.ts` (admin/stage are disallowed).
- Before the event: run a reset with investors deleted (`npm run reset -- --delete-investors` or Admin → Sistem → Sıfırla).

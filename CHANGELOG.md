# Changelog

All notable changes to Indie Core Live Invest. Dates are in Europe/Istanbul time.
Every push to `main` deploys to production (https://invest.gamedev.ist).

## 2027-01-02

- fix(phone): in the wallet header the "$IC" after a full 1.000.000 balance no longer slides under the name tag. The balance keeps its width and a long name is shortened instead; the amount is slightly smaller on phones narrower than 390 px. Checked at seven widths from 320 to 1280 px with short and long names and a 10.000.000 budget.
- perf(phone): the join screen no longer stalls while it opens on slow phones. The browser shaped the eight badge emojis and all the form text for the first time in one blocking layout just as the panel slid in. `JoinWarmup` now shapes the same text invisibly, one line at a time, while the loading screen waits for the server. Measured with a 6x slowed CPU on a local production build: longest frame 483 → 283 ms (median of 9), the layout itself about 350–510 → 54–100 ms. The panel's backdrop blur is also gone; it sat behind a 95% opaque surface, and the screen looks the same.
- chore(deps-dev): `tsx` 4.23.16 → 4.23.18 (Dependabot #9). `tsx` only runs the project's scripts (backup, reset, seed, the local dev helpers); nothing in the deployed app changes. CI passed on the PR and on `main`, and the backup and reset scripts were run with the new version.
- feat(dev): a real local Supabase in Docker as a second way to test without the live project. `npm run supabase:start` starts it (the Supabase CLI is a pinned dev dependency; all 11 migrations and `seed.sql` apply cleanly), `npm run dev:local` runs the app against it on port 3120 with keys read from `supabase status` at run time, `supabase:stop` and `supabase:reset` manage it. Unlike `dev:fake` it has real PostgREST and Realtime and keeps its data. Tried end to end: permissions over the real REST API, join and invest, Realtime connected in the admin telemetry.
- fix: the Content-Security-Policy allowed only `wss://` for Supabase, which blocked Realtime against a local `http://` Supabase; it now allows `ws://` when the Supabase URL is `http://`. For the live `https://` URL the header is unchanged.
- chore: `.claude/settings.json` also denies `supabase link` and any Supabase command with `--remote`, so the CLI cannot be pointed at the live project by accident.
- feat: open pages notice a new deployment and reload themselves at a safe moment (instead of Vercel's paid Skew Protection). Each page carries its build id and compares it with `GET /api/version`; after two mismatching checks the phone reloads only when no investment is pending, no field is being typed in and the screen has been idle for 10 s (with a random delay to spread the load), the stage reloads only in the lobby, and the admin only shows a "Yeni sürüm yayında" notice. One automatic reload per tab per 10 minutes, three per session; `NEXT_PUBLIC_AUTO_RELOAD=off` disables automatic reloads. The existing reload on an unrecognized Server Action stays as the fallback. Covered by unit tests and two browser tests.
- fix(admin): the "Son hatalar" card sits above the reset card instead of at the very bottom of the page, where it was easy to miss.
- chore(db): migrations `010_error_log` and `011_admin_login_throttle` are applied to the live database (after a backup). Checked there: both tables have RLS on with no policy and no privileges for the browser roles, all five functions are executable by `service_role` only, and the existing data is unchanged.
- docs: the event runbook lists what replaced the paid items (error log, shared login counter, `npm run dev:fake`), adds the "Son hatalar" card and the migration check to the checklists, and keeps two items deferred on purpose: the version check with automatic reload (too risky three weeks before the event) and a Docker-based local Supabase (optional).
- feat: a failed-login counter for the admin key that all server instances share (migration `011_admin_login_throttle.sql`, **not applied to the live database yet**), instead of the second Vercel Firewall rule that needs a paid plan. Five wrong keys in ten minutes lock further wrong attempts for that client; the client is identified by a keyed hash of its IP, never the IP. The correct key is always accepted, even while locked, so wrong attempts from the venue's shared IP cannot lock the director out (brute-force protection remains the long random key). If the table is missing or the database is slow, login is not blocked. Covered by rule tests and a browser test.
- feat: a built-in error log instead of a paid error tracker (migration `010_error_log.sql`, **not applied to the live database yet**). Unexpected browser errors (error boundaries, uncaught errors and promise rejections) and server errors (actions that end as `UNKNOWN`, render and route-handler errors) are written to a new `error_events` table and listed in Admin → Sistem → "Son hatalar", with a clear button. Text is scrubbed before it is stored: ids, e-mails, device fingerprints, token-like strings and numbers with four or more digits (investment amounts) are masked, and no IP, nickname or cookie is kept. The same error is one row with a counter; the table holds at most 200 distinct errors and accepts 30 new ones per minute. The table and its functions are closed to the browser key (rule tests), and a browser test covers the whole path. Until the migration is applied the code skips logging silently.
- feat(dev): `npm run dev:fake` starts the app against the fake in-memory Supabase used by the browser tests, with five demo startups and a throwaway admin key, so joining, investing, banning and resetting can be tried by hand without touching the live project. This replaces the need for a second (paid) Supabase project for manual testing. Data lives in memory and is gone when the command stops; there is no Realtime.
- chore(lint): TypeScript 6 is gone; the project runs on TypeScript 7.1 only. ESLint's TypeScript support still requires the TypeScript 6 compiler API, so the linter is now oxlint (`npm run lint` = `oxlint --type-aware`, config `.oxlintrc.json`), with type-aware rules fed by `oxlint-tsgolint` from TypeScript 7. Removed: `eslint`, `eslint-config-next`, `typescript-eslint`, the `@typescript/typescript6` alias and `eslint.config.mjs`. Kept: 100 of the 106 rules that were active (React, hooks and React Compiler rules, Next.js, jsx-a11y, import, TypeScript incl. typed rules) with the same severities and exemptions; six rules have no oxlint equivalent. `next build` and `tsc` both type-check with TypeScript 7 (a deliberate type error fails both). Lint takes about 1.5 s instead of 11–20 s.
- chore(lint): ESLint now takes its type information from TypeScript 7.1. `typescript-eslint` 8.79.0 (first release with TypeScript 7.1 support, pinned as a direct dev dependency) is used with its `tsgo` backend, and typed rules are on for all `*.ts`/`*.tsx` (unhandled promises, promise misuse, unsafe `any`). Two findings fixed: the stats poll passed an async function straight to `setTimeout`, and the seed script's entry promise was not marked as ignored. TypeScript 6 stays installed because typescript-eslint still parses with its API (upstream #13496); removing it is not possible yet.
- feat: logos for the 12 startups. Square 384 px tiles cut from the studios' Deep Jam one-pagers are served from `public/logos/` and set as `logo_url` on the live startups (wordmarks on their own background colour; for Huginn, Dungeon for Bosses and Nightmare, whose one-pagers have no designed logo, a square crop of the game art).

## 2027-01-01

- test: browser end-to-end tests (`npm run test:e2e`, Playwright, also a new `e2e` job in CI). Five flows run in a real browser: join and invest on the phone (balance, database rows, session kept after reload); registration closed for new devices while registered ones continue; a wrong admin key is refused; the admin starts a pitch and locks voting and the phone can no longer invest; the stage lobby counter and the reveal announce the champion. They never touch the live project: a small fake Supabase server (`test/e2e/fake-supabase.ts`) serves the app's queries from the in-memory PGlite database with all migrations, and the app is started on its own port with env vars pointing at it. No application code changed.
- fix: portrait stage screens with 12 startups (checked at 9:16 with mocked data; landscape rechecked with 12 and 5 startups):
  - reveal: the awards boxes covered the last three list rows; list rows now shrink in portrait too, and the podium spacing is tighter so they stay readable;
  - ranking suspense: rows now share the available height instead of a fixed 44 px, long names wrap to two lines instead of being cut, and the hidden amount no longer breaks onto a second line.
- fix: the champion's crown no longer touches the title on the reveal. With the awards row open the podium had only 4 px of spare height, so the crown reached the last letters of a long champion name. Podium blocks are 15% shorter (400/300/230 → 340/255/195 px) and the podium logo is 100 px; checked locally with mocked data, including a name with descenders.
- fix: the stage fits 12 startups. Found by entering the real list (12 studios) and viewing each scene at 16:9:
  - reveal: the list of places 4–12 ran off the bottom and sat under the awards row; its rows now shrink with the number of startups (at most 84 px) and always leave room for the awards;
  - ranking suspense: 88 px logos overlapped in 44 px rows and names were cut with "…"; logo, text and bar sizes now follow the row height;
  - podium: names longer than 20 characters wrap to two lines instead of being cut.
- chore: the live startup list is now the 12 Demo Day studios (names, studios and Turkish taglines taken from the Demo Day playlist); the five demo startups were removed after a backup. No logos yet, so initials are shown.
- docs: the runbook's deferred-work line lists what is still open (Sentry, Vercel Pro, a second Supabase project, browser end-to-end tests, ESLint on TypeScript 7) and drops what is done (dependency upgrades, component splits, the load test).
- chore(deps): type checking moves to TypeScript 7.1.2 (`npm run typecheck`, via the `@typescript/native` alias). ESLint and `next build` keep the TypeScript 6 API through `@typescript/typescript6` (6.0.3, replaces 5.9.3), because `typescript-eslint` and `eslint-config-next` accept only `<6.1`; this is the side-by-side setup from the TypeScript 7 announcement. `@types/node` 24 → 26 (the runtime stays on Node 24.x). No code change was needed; tests, both type checks, lint and build pass.
- chore(deps): `radix-ui` 1.9.1 → 1.10.1 (Dependabot #8). Tests, typecheck, lint and build pass; the admin panel's switches and the startup edit dialog were checked in a local run.
- chore(deps): the 12 minor/patch updates from Dependabot #6, applied on top of current `main`: `next` and `eslint-config-next` 16.5.1 → 16.5.3, `@supabase/supabase-js` 2.120.0 → 2.121.0, `@vercel/firewall` 2.0.0 → 2.0.2, `framer-motion` 15.0.2 → 15.0.3, `lucide-react` 1.89.0 → 1.96.0, `radix-ui` 1.8.4 → 1.9.1, `tw-animate-css` 1.4.0 → 1.5.0, `zustand` 5.1.0 → 5.1.1, `@types/react` 19.3.4, `jsdom` 31.3.0, `tsx` 4.23.16. Tests, typecheck, lint and build pass; phone, stage and admin pages checked in a local run. No code change.
- test: SQL rule tests that never touch the live database. `npm test` now loads migrations 001–009 into an in-memory Postgres (PGlite, new dev dependency) and checks 58 cases: investing (amounts, budget, stage modes, "only the startup on stage", repeat protection), joining and the registration switch, banning with and without voiding, renaming, reset, the funded-startup delete guard, and that the browser key can neither write tables nor call write RPCs. Closes the rule test left open since 2026-12-19. No application code changed.
- chore(deps-dev): `minimatch` 11.0.12 → 11.0.31 (Dependabot #7, lockfile only). Closes two moderate `npm audit` advisories in a package that only ESLint uses; nothing in the deployed app changes.
- docs: `CLAUDE.md` catches up with the code — test coverage and CI details (`optimisticConfig`, the `server-only` stub path, `npx next typegen`, Node 24), the next migration number (`010`), the Node `24.x` pin, `ActionErrorCode`, and the `REVEAL_IN_PROGRESS` rule for voiding investments. No code change.

## 2026-12-31

- fix: `invest` no longer falls back to the unprotected 3-argument `execute_investment_for_device` call when the RPC returns `PGRST202`. Migration 009 is applied, so the fallback was dead code, and if it had ever fired, a retried request would have been charged twice. Calls with a `requestId` now always use the idempotent signature, and errors surface as normal action errors.
- chore: the `/guncelle` command is now `/update-project` (`.claude/commands/update-project.md`) and its text is in English; the flow is unchanged.

## 2026-12-28

- fix: pin Node.js to `24.x` in `package.json`. `>=22` made Vercel ignore the project setting (24.x) and build and run on Node 26, while CI and local tests use 24; it would also have jumped to each new major on its own.

## 2026-12-22

- chore: the Vercel project is renamed `indie-core-demo-day` → `invest-gamedev-ist` (same project id, domains and env vars; `invest.gamedev.ist` and the old `.vercel.app` address still work). The Supabase project gets the same name in its dashboard; its ref `onerbrksmucgiywyxcna` and URL do not change.

## 2026-12-19

- fix: stage layout problems found in a full test round (checked at 16:9, 4:3, 21:9 and portrait with 6 to 80 character names):
  - podium names longer than the column ran under the neighbouring logos; they now stay inside it;
  - the pitch title was cut with "…" after about 13 characters; longer names get a smaller size or two lines;
  - large titles clipped the dot of "İ" and the cedilla of "Ç"/"Ş";
  - the lobby investor counter touched the bottom edge at 16:9 (QR 520 → 480 px);
  - when many people joined at once, outgoing names pushed the lobby lists over the counter.
- test: code checks, `npm run stress` and `npm run load` passed; anonymous writes and write RPCs are rejected.

## 2026-12-18

- fix: admin stage buttons no longer wait behind the investor list. Next.js sends Server Actions one at a time per tab, so the 5 s list poll (one call per 50 rows) delayed mode changes: up to 1.1 s with 400 rows, and 4.7 s then 8.3 s and growing with 700 ms of added latency. The list is now a read-only route (`GET /api/admin/investors`, same admin session check) with a single request in flight; the same tests give ≤ 0.21 s and ≤ 0.96 s.
- fix: the red "Veri hatası" banner stayed after a brief connection drop until the data changed; it now clears on the next successful read.
- fix: pressing stage modes quickly could flash back to the previous mode when the first response arrived; only the latest change is applied (`src/lib/optimistic-config.ts`, unit tests).
- perf: investor rows re-render only when their visible values change.

## 2026-12-15

- chore: guard the live Supabase project against accidental CLI pushes — `.claude/settings.json` denies `supabase config push` and `supabase db push` (Bash and PowerShell, including `npx` and flag variants), with a matching rule in `CLAUDE.md` and a warning at the top of `supabase/config.jsonc` (local defaults only; no setting changed).

## 2026-12-13

- fix: the join screen's heading was cut off at the left edge on 1024–1170 px wide screens (tablets in landscape, small laptops): the text column can now shrink and the gap is smaller below `xl`. Phone layout unchanged.
- feat: `npm run load` (`scripts/load-test.ts`) — read+write load test: 500 phones polling with the anon key plus ~40 investments/s for 60 s. Passed on the live project: 11,750 reads at 186/s (p95 73 ms, 0 errors), 2,400 investment calls (p95 78 ms, 0 unexpected errors), totals consistent. Results in README.
- refactor: split `reveal-scene` (→ `reveal-podium`, `reveal-awards`) and `stage-director` (→ `stage-mode-controls`); JSX moved verbatim. Verified locally with fake investors: admin buttons, hotkeys, reveal confirmation, full reveal with awards; data reset afterwards.
- TypeScript 7 is still blocked (`eslint-config-next` 16.5.1 requires TypeScript < 6.1).

## 2026-12-12

- fix: stage eyebrow labels showed "COMMUNİTY CHOİCE" (Turkish uppercasing of `i` under `lang="tr"`); "Community Choice" is now wrapped in `<span lang="en">` like "Indie Core". Found in a full production rehearsal (fake `sim:` investors, all five stage modes, then reset).
- feat: idempotent investments — migration `009_invest_idempotency` (applied 2026-12-12, verified in a rolled-back transaction) makes the phone's request id the investment id; a repeat returns the current state without charging. `useInvest` now retries once with the same id after a connection error (falls back to the old call until 009 is applied).
- test: `useInvest` hook tests (jsdom + @testing-library/react): request id, same-id network retry, rate-limit retry, rule errors, stale deploy, insufficient balance.
- refactor: split `invest-view` (→ `startup-cards`, `action-dock`), `investor-moderation` (→ `investor-dialogs`) and `system-panel` (→ `system-ops-cards`). `reveal-scene` and `stage-director` deliberately left whole (show-critical timing, no test coverage).
- chore(deps): framer-motion 15, Vitest 5, ESLint 10; `@types/node` 24 and CI on Node 24 to match the Vercel runtime. TypeScript 7 is blocked (`eslint-config-next` requires TypeScript < 6.1).

## 2026-12-11

- feat: `GET /api/health` (database read, 200/503) and an **Uptime** GitHub Action every 6 h — emails the owner on failure and keeps the Free Supabase project from pausing; `/api/` disallowed in robots.
- feat: `npm run backup` — read-only JSON export of all tables to gitignored `backups/` (first backup taken).
- docs: `docs/event-runbook.md` (event-day checklist and incident table). Rehearsed Vercel Instant Rollback and promote-back on production (identical app code, no downtime).
- chore: Dependabot also ignores major GitHub Actions updates.
- chore(deps): merged Dependabot updates — `next` 16.5.1, `radix-ui` 1.8.4, `lucide-react` 1.89.0, `eslint-config-next` 16.5.1; CI actions `checkout` and `setup-node` v7.
- chore: ignore the local `PROJECT_HEALTH_AUDIT.md` (security roadmap; the repo is public).
- feat: health-audit P2 items.
  - Security: base Content-Security-Policy on every path (`connect-src` limited to the site and the Supabase project, `object-src 'none'`, `base-uri`/`form-action 'self'`); admin login also checks a Vercel Firewall limit (`admin-login`) — dormant until a rule exists (Hobby allows one rate-limit rule, already used by `join`).
  - Reliability: display screens ignore out-of-order startup responses (fund counters no longer tick backwards); the reveal re-fetches totals before the first row opens (no missed last-second votes when jumping straight from PITCHING); the investor list catches failed loads; voiding investments is refused during the reveal (`REVEAL_IN_PROGRESS`), banning still works.
  - Database: migration `008_telemetry_and_indexes` (applied 2026-12-11) — count-only `get_active_investors()` (the admin telemetry no longer downloads up to 1000 rows every 5 s and was silently capped) and two unused indexes dropped.
  - Process: Dependabot (weekly minor/patch, majors ignored), `supabase/migrations/README.md` (status + "never re-run 001–005"), README backup/export procedure, `*.dump` gitignored; removed the dead `playCoin`.
- ops: published the Vercel Firewall rule "Join rate limit (joinEvent)" (`@vercel/firewall` id `join`, 200 requests / 60 s per IP, 429). The sign-up limit is now active in production.
- feat: migration `007_ops_hardening` (applied to the live database on 2026-12-11): `event_config.list_version` (bumped only by startup list changes and reset, phones follow it instead of `data_version` so moderation doesn't trigger a 500-phone refetch herd); `reset_event_data` locks `investors → startups` before writing (same order as investing, no deadlock with in-flight investments); a startup that has raised money can't be deleted (`STARTUP_HAS_INVESTMENTS`, the delete dialog says so); `admin_sessions_valid_after` for revoking admin sessions.
- feat: Admin → Sistem → "Admin oturumları" card: "Diğer oturumları kapat" invalidates every other admin session.
- chore: unit tests for the investor/event stores; GitHub Actions CI (typecheck, lint, test, build).
- fix: a phone whose first startups request failed (weak Wi-Fi) retries on the next config poll instead of staying on "Bir sonraki sunum hazırlanıyor…".
- fix: the stage awards panel retries `get_awards` with backoff (1→8 s) instead of never appearing after one failed request.
- fix: the investor card no longer trusts the phone clock. Phones that saw the switch to the reveal wait the full timeline locally; phones opened during the reveal correct for clock skew with the server `Date` header. Opening is spread over 0–1.5 s so hundreds of phones don't fetch at once.
- fix: deploy-skew recovery. Vercel Hobby has no Skew Protection, so a phone (or admin) still running the previous build got `UnrecognizedActionError` on every action after a deploy. `reloadIfStaleDeploy()` now reloads the page once (at most once per 60 s per tab) in `useInvest`, `useInvestorSession` and `runAction`.
- fix: an invest that fails with an unknown/network error no longer says "tutar bakiyenize iade edildi" (it may have gone through); the phone says the status is being checked and refetches the real balance at once.
- feat: join-only rate limit via Vercel Firewall. `joinEvent` checks `@vercel/firewall` `checkRateLimit("join")` (per client IP) and returns `JOIN_RATE_LIMITED` ("Şu anda yoğun katılım isteği alıyoruz…") when the limit is hit. Investments are not checked. Fail-open when the rule is missing, in development, on timeout or on error. The rule is configured in Vercel → Firewall.
- docs: event-day rules in `CLAUDE.md` (deploy freeze, close registration after seating, watch the join-rate cell).
- fix: error boundaries. `src/app/error.tsx` shows a "Yeniden dene" card on phones and admin instead of a blank page; `src/app/stage/error.tsx` shows a dark "Yeniden bağlanıyor…" screen on the LED stage and retries by itself every 3 s; `src/app/global-error.tsx` covers a crash in the root layout (inline styles, since global CSS is not loaded there).

## 2026-12-10

- fix: an investor's portfolio pages through `investments` (1000 rows per request, ordered by `id`), so investors with more than 1000 investments see all of them.
- fix: `npm run stress` stops when it cannot count real investors (a query error no longer counts as 0 and leads to deleting live data).
- fix: `npm run stress -- --force` asks you to type `SIFIRLA` (or pass `--yes`) before deleting real investors; without a terminal and without `--yes` it stops. README commands updated.
- fix: `npm run stress` restores `registration_open` after the test; `reset_event_data` used to leave registration open even if it had been closed.
- chore: `shadcn` (CLI, used only at build time for `shadcn/tailwind.css`) moved to `devDependencies`; `engines.node` set to `>=22` (the `cn` package requires it); `@types/node` aligned to `^22`.

## 2026-12-08 — Fixes after review

- fix: admin logout now works in production — `destroyAdminSession` writes the `__Host-ic_admin` cookie with the same options as login (`Secure`, `path=/`, `httpOnly`, `sameSite=strict`) and `maxAge: 0`; `cookies().delete()` omitted `Secure`, so browsers ignored it.
- fix: CSV report pages through `investors` (1000 rows per request) like `investments`, so counts and nicknames stay complete above 1000 investors.
- fix: `npm run reset` asks you to type `SIFIRLA` (or pass `--yes`) before deleting anything; without a terminal and without `--yes` it stops. README and `CLAUDE.md` commands updated.
- refactor: migration 006 is applied, so the pre-006 fallbacks for missing `registration_open` / `join_alert_per_min` columns and the `get_join_rate` RPC were removed (system panel, investor app, stage director, `useJoinRate` comment); `CLAUDE.md` note updated.
- test: logout clears the production cookie with `Secure` + `path=/` + `maxAge: 0`.
- docs: `deviceTokenSchema` comment says the token is generated with `uuid()`, not `crypto.randomUUID()`.

## 2026-12-08 — Vote integrity, stage 3: detection + cleanup

- feat: admin-only `useJoinRate` hook polls `get_join_rate()` every 5 s (paused while hidden, refreshed on resume); telemetry strip shows new sign-ups per minute and highlights the cell with a warning ("Olağandışı katılım: moderasyonu kontrol edin.") when the threshold is reached.
- feat: the ban dialog now has "void investments" checked by default, with an explicit irreversible-action warning; nothing is voided for investors without investments.
- docs: `CLAUDE.md` and `README.md` document migration 006, the auto-close trigger, `get_join_rate` and `REGISTRATION_CLOSED`.

## 2026-12-08 — Vote integrity, stage 2: admin switch + phone screen

- feat: admin System panel "Katılım" card — open/close new sign-ups (optimistic) and edit the join alert threshold (/min); note that registration closes automatically when voting locks.
- feat: "Katılım kapalı" badge in the admin stage control while sign-ups are closed.
- feat: phones without a session show a formal "registration closed" screen instead of the join form; it returns within ~3 s when registration reopens. A `REGISTRATION_CLOSED` reply from the server shows a toast and the same screen.
- fix: `event-store` config comparison now includes `ticker_message`, `registration_open` and `join_alert_per_min`.

## 2026-12-08 — Vote integrity, stage 1: database + server

- feat: migration `006_registration_guard` (not yet applied to the live database): `event_config.registration_open` (default `true`) and `join_alert_per_min` (default 60, 1–10000); a trigger closes registration when the stage switches to `VOTING_LOCKED`, `LEADERBOARD_SUSPENSE` or `LEADERBOARD_REVEAL`; `register_or_get_investor` rejects only *new* sign-ups with `REGISTRATION_CLOSED` (existing investors are never affected); `reset_event_data` reopens registration; new public `get_join_rate()` returns only counts (joins in the last 60 s + alert threshold).
- feat: admin actions `setRegistrationOpen` and `setJoinAlertThreshold` (no `data_version` bump), `joinAlertSchema`, `REGISTRATION_CLOSED` error message, database types.
- test: `joinAlertSchema` boundary tests.

## 2026-12-07 — Maintenance

- chore: approve the `esbuild@0.28.2` install script in `allowScripts` (npm 11 warned on every install; used by `tsx` and Vitest). Pinned to the version, so a future esbuild bump asks again.

## 2026-12-06 — Maintenance: deps, dev port, tests

- chore(deps): `npm audit fix` (low-severity `minimatch` advisory, lockfile only); next / eslint-config-next 16.5.0, react / react-dom 19.3.1, tailwindcss / @tailwindcss/turbopack 4.3.5, lucide-react, radix-ui, shadcn minor updates. Majors (typescript 7, eslint 10, framer-motion 15, @types/node 26) deliberately postponed until after Demo Day.
- chore: dev server runs on port 3100 (`next dev -p 3100`) — 3000 clashed with other local projects.
- test: add Vitest (`npm test`) with unit tests for ranking, reveal timeline, nickname sanitizing/filtering, zod schemas, CSV escaping and admin session tokens; CSV cell helpers moved to `src/server/csv.ts`.
- fix: startup logo URLs must be `https://` (http logos are blocked as mixed content on the HTTPS site).
- copy: nickname emoji-limit error uses the formal "siz" tone.
- docs: document the per-environment admin cookie name in `CLAUDE.md`.

## 2026-12-06 — Process & docs

- docs: README and CHANGELOG language review — Turkish UI labels are now described in English (exact labels kept as code-formatted UI strings), minor grammar fixes.
- docs: add this changelog, refresh the README (Community Choice naming, migrations 001–005, V2 features, adaptive stage canvas), add workflow rules to `CLAUDE.md` and the project `/guncelle` command.

## 2026-12-05 — V2.0 bug hunt

- fix: `uuid()` fallback via `crypto.getRandomValues` — phones without `crypto.randomUUID` (iOS < 15.4, plain-http LAN testing) could not create a device token and stayed on the loading screen.
- fix: stage feed retries its initial query with backoff; previously, a single failed request left the live feed dead until the page was reloaded.
- fix: stage sound recovers when the browser suspends the `AudioContext` (tab in background, iOS interruption); the sound button reflects the real state.
- fix: investor card closes when the reveal mode ends, so restarting the reveal can no longer show the champion early.
- fix: one shared ranking rule (`src/lib/ranking.ts`: total ↓, pitch order ↑, id) for stage, phone card and CSV.
- fix: migration `005_awards_tiebreak` — `get_awards` is fully deterministic on ties.
- fix: CSV quotes fields that contain commas; portfolio drawer drags only by its handle (list scrolls again); no horizontal scrolling on phones.

## 2026-12-05 — V2.0 show features

- feat: stage sounds synthesized with the Web Audio API (normal / major investment, reveal intro), with a per-screen mute button.
- feat: investment momentum meter on the pitch scene (raise over the last 10 s).
- feat: announcement ticker — admin sends a message to the bottom of the stage screen (migration `004_stage_ticker`).
- feat: shareable "Angel Investor Card" on phones at the end of the reveal (1080×1920 PNG, Web Share or download), timed with the stage so it never spoils the champion.

## 2026-12-03 — V2.0 operations

- feat: instant resync when a phone is unlocked or the page is restored (`visibilitychange`, `pageshow`, `focus`, `online`).
- feat: one-click Excel-compatible CSV report (ranking + all investments).
- feat: admin telemetry strip (Realtime state, transactions per minute, active investors).

## 2026-12-01 — Production, redesign and copy

- feat: production setup for `invest.gamedev.ist` (canonical URL, QR target, OpenGraph image, manifest, security headers).
- feat: responsive layouts — desktop investor view, adaptive stage canvas (16:10…21:9, 4:3, portrait), phone/tablet admin.
- feat: Indie Core design system and visual redesign of all three screens; investor avatars.
- copy: formal, consistent Turkish copy; the vote is now called **Community Choice**.
- fix: admin stage box shows the state name instead of the action name.

## 2026-11-30 — Initial release

- feat: virtual investment & audience vote platform — mobile investor app, LED stage screen with five modes, admin Live Director, Supabase schema with atomic investment RPCs.
- feat: admin investor moderation (rename, ban, optionally void investments).
- fix: pre-event audit fixes (Realtime quotas, reveal reload, pitch overflow).

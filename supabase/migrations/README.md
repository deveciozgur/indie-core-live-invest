# Migrations

Applied **in order**, by hand, to the single production Supabase project (`onerbrksmucgiywyxcna`) via the SQL Editor or the Supabase MCP `apply_migration`. There is no migration runner and no staging database.

| File | What it does | Applied | Safe to re-run? |
|---|---|---|---|
| `001_init.sql` | Tables, RLS, grants, core RPCs (`execute_investment`, `reset_event_data`, …), `data_version` trigger | yes | **No** — redefines functions that later files replaced |
| `002_realtime_config_only.sql` | Realtime publishes only `event_config` | yes | Yes (but recreates an index 008 drops) |
| `003_investor_moderation.sql` | Ban / rename / void, `masked_nickname()` | yes | **No** — reverts `execute_investment`, `register_or_get_investor`, `get_awards` |
| `004_stage_ticker.sql` | `event_config.ticker_message` | yes | Yes |
| `005_awards_tiebreak.sql` | Full tie-break in `get_awards` | yes | **No** if a later file redefines `get_awards` |
| `006_registration_guard.sql` | Registration switch + auto-close, join alert, `get_join_rate()` | yes (2026-12-08) | Yes (idempotent) |
| `007_ops_hardening.sql` | `list_version`, admin session revocation, reset lock order, funded-startup delete guard | yes (2026-12-11) | Yes (idempotent) |
| `008_telemetry_and_indexes.sql` | `get_active_investors()` count-only RPC, drop two unused indexes | yes (2026-12-11) | Yes (idempotent) |
| `009_invest_idempotency.sql` | Request id = investment id; repeats return the current state without charging (recreates both invest RPCs with a defaulted 4th argument) | yes (2026-12-12) | Yes (idempotent; run as one transaction) |
| `010_error_log.sql` | `error_events` table (closed to anon), `log_error_event()` (dedup, 200-row cap, 30 new rows/min, 14-day pruning) and `clear_error_events()` for the admin error log | **not yet** (code tolerates its absence) | Yes (idempotent) |
| `011_admin_login_throttle.sql` | `admin_login_attempts` (closed to anon; key is an HMAC of the client IP, never the IP) and `admin_login_failed()` / `admin_login_locked()` / `admin_login_clear()` — a failed-login counter shared by all server instances (5 per 10 minutes) | **not yet** (code tolerates its absence) | Yes (idempotent) |

## Rules

- **Never re-run 001–005** on the live database: they `create or replace` functions with their original bodies and would silently undo later fixes. To change one of those functions, add a new numbered file that redefines it.
- New files are numbered (`009_…sql`), idempotent (`if not exists`, `create or replace`, `drop … if exists`), and end with a commented **rollback** block.
- Apply a migration **before** deploying code that depends on it. Prefer additive changes that the previous code also tolerates.
- After applying, update `src/types/database.ts` by hand and the "Applied" column above.
- Ask before applying anything to the live database (`CLAUDE.md`).

# Production deploy log — NexEstate (`ynpdtbgmbunntckqmcaf`)

**Site:** https://www.nexestate.co · **Vercel:** `nexestate_v2`  
**Started:** 2026-12-09 (owner blanket approval)

## Preflight re-run (2026-12-09 PM — after account switch)

| Check | Result |
|-------|--------|
| GitHub repo | **PASS** — `Nexestate/NexEstate-v2`; CLI switched to account **Nexestate** (was **Adwrks365** active) |
| Supabase project | **PASS** — linked `ynpdtbgmbunntckqmcaf`, org `vibfmfmvkhypcwxfxulx` |
| Supabase CLI identity | `SUPABASE_ACCESS_TOKEN` in env (length **44**) — still **read-scoped** |
| `database_write` | **FAIL 403** — migrations / DB inspect |
| `edge_functions_write` | **FAIL 403** — deploy `complete-signing` |
| `organizations_read` | **FAIL 403** — `orgs list` |
| Edge read | **PASS** — `functions list` |
| MCP | **SKIP** — auth declined |
| Vercel CLI | `npx vercel whoami` → `info-88828003` (verify team owns `nexestate_v2`) |
| Backup/PITR | **NOT VERIFIED** — needs Dashboard or token with project read |

**פריסת Production לא התחילה** — חסימת כתיבה ב-Supabase CLI נשארה.

**תיקון מומלץ (ללא מפתח חדש):** הריצו `npx supabase login` בטרמינל מקומי עם אותו PAT שכולל `database_write` + `edge_functions_write` לפרויקט NexEstate, או עדכנו `SUPABASE_ACCESS_TOKEN` בסביבת Cursor ל-PAT מלא (לא מפתח anon).

## Preflight results (automated)

| Check | Result |
|-------|--------|
| Project ref linked | **PASS** — `ynpdtbgmbunntckqmcaf`, ACTIVE_HEALTHY, PG 17 |
| MCP Supabase SQL | **SKIP** — user skipped MCP auth |
| `migration list --linked` | **BLOCKED** — `403` missing `database_write` |
| Edge `functions list` | **PASS** — prod has `notify-share` v2, `admin-import-deals` v7; **no** `complete-signing` / `generate-agreement-pdf` |
| Edge deploy (#51) | **BLOCKED** — `403` missing `edge_functions_write` (bundle built ~3.7 MB) |
| Backup / PITR | **NOT VERIFIED** — requires Dashboard (see runbook) |

## Owner action required (unblock automation)

1. **Supabase Dashboard → Account → Access Tokens:** create scoped token with **`database_write`** and **`edge_functions_write`** for org `vibfmfmvkhypcwxfxulx`, project `ynpdtbgmbunntckqmcaf` only.  
2. `npx supabase login` with that token (or set `SUPABASE_ACCESS_TOKEN`).  
3. **Database → Backups:** confirm snapshot < 24h before any migration.  
4. Re-run agent wave **A** or execute SQL manually from paths below.

**Do not** use `supabase db push` without migration files in `supabase/migrations/` and per-step smoke.

## Waves — planned vs applied

| Wave | PR | DB / Edge / Vercel | Applied prod |
|------|-----|-------------------|--------------|
| A | #49 RLS | `20261209130000_public_properties_featured_rls.sql` on branch `security/public-marketing-featured-rls` | **No** |
| A | #34 | `20261208150000_profiles_role_guard.sql` on `security/pr7-profile-role-guard-ready` | **No** |
| A | #35 | Edge `notify-share` + migration if any on `security/pr3-notify-share-ready` | **No** |
| B | #28 | marketing migrations ×3 + bucket | **No** |
| C | #50 | messaging migrations ×2 + `send-tenant-messages` | **No** |
| D | #36 | signing public RPC migration | **No** |
| D | #51 | `complete-signing`, `generate-agreement-pdf` @ `c802a8a` | **No** |
| E | #37 | tenant documents (repo migration exists) | **No** |
| F | #52 | finance drafts `160000`→`33300` | **No** |
| G | #21 | `33300` renew atomic (with F) | **No** |

## Feature flags (prod)

All module flags remain **off** until corresponding wave applied and smoke PASS.

## Merges to `main`

**None** in this session (deploy blocked; no direct push to main).

## Next agent run (after token fix)

1. Dashboard backup confirmation logged in this file.  
2. Apply Wave A migrations one file at a time + READ-ONLY queries from `OWNER_RELEASE_RUNBOOK_DEC2026.md`.  
3. Deploy `notify-share` (#35), then Edge #51 with `--yes`.  
4. Vercel promote + env flags per wave.  
5. Smoke + update this log with SHA per step.
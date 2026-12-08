# Owner approval checklist — Dec 2026

## Published to production (this run)

| Item | SHA / PR | Verified |
|------|-----------|----------|
| KPI + Playwright matrix | PR **#31** → `68c1164` | Vercel Production deploy **68c1164**; Vitest 76; Playwright 144 (pre-merge) |

**Prod smoke (unauthenticated):** `https://www.nexestate.co` loads. **Authenticated dashboard:** NOT TESTED (no owner session).

**QA build in prod:** `VITE_QA_DEMO` only in `scripts/build-qa.mjs` — standard Vercel build does **not** set it.

---

## Ready to deploy (after explicit approval)

| PR | Change type | Tested locally | Risk | Your action |
|----|-------------|----------------|------|-------------|
| **#3** | Edge `notify-share` + delivery migration | Vitest **15** on logic/authorize | Broken share emails if misconfigured | Approve Edge deploy + migration on **staging**, then prod |
| **#7** / **#4** | `profiles_role_guard` migration | SQL script prepared; trigger reviewed | Legitimate admin role updates need admin actor | Approve migration window + run escalation SQL on staging |
| **#5** | Signing RPC hardening | Branch only | Public signing breakage | Approve staging RPC migration + signing E2E |
| **#28** | `marketing_listings` + Storage | Service Vitest (draft branch) | Marketing data leak if RLS wrong | Approve isolated DB apply + Storage bucket policies |

---

## Blocked on you

1. **Supabase MCP auth** — authenticate MCP for `project-0-NexEstate-v2-supabase-nexestate` or run `docs/DATA_INTEGRITY_READ_ONLY_QUERIES.sql` in dashboard and paste results.
2. **Staging project** (recommended) — clone/ref for migrations #3/#5/#7/#28 before prod.
3. **Logged-in prod smoke** — broker + admin quick path after each security deploy.

---

## Still open (Master Task)

- Full marketing module (PR #28 UI + public search + leads)
- Atomic lease renewal (PR #21)
- Design System rollout across Tenant/CRM/Admin/Buyer
- Documents vault real Storage in isolated env
- Chart/module code-split (813KB main baseline)
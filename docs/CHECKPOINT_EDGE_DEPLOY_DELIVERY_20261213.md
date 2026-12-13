# Edge deploy + signing delivery — checkpoint (13 Dec 2026)

## P0 Edge deploy — resolved

| Item | Detail |
|------|--------|
| **Root cause** | Bare `npx supabase functions deploy` used the **interactive CLI login** PAT, which lacks `edge_functions_write`. |
| **Fix** | Use approved wrapper: `node scripts/invoke-supabase-deploy.mjs functions deploy … --remote=ynpdtbgmbunntckqmcaf --yes` (loads `supabase/.env.deploy.local` → `cursor-nexestate-deploy` PAT). |
| **Verify access** | `node scripts/verify-supabase-deploy-access.mjs` → PASS (projects, migrations, functions list). |
| **Deployed** | `generate-agreement-pdf` **v5**, `send-signing-link` **v3** on `ynpdtbgmbunntckqmcaf`. |
| **Security probe** | Unauthenticated POST → **401** `UNAUTHORIZED_NO_AUTH_HEADER` (both functions). |

Do **not** print tokens. Do **not** replace global CLI login unless intentional.

## Signing delivery — evidence (not assumed)

| State | Meaning in product |
|-------|---------------------|
| Link created | Row in `signing_links`; modal «קישור פעיל… לא אוטומטית» |
| Link copied / WhatsApp | User action only; no server event |
| Email accepted | Edge `send-signing-link` success → `sent_at` set + Resend `emailId` |
| Email failed | Edge 502 + mapped Hebrew error; UI toast (agreements) / modal |
| Manual «הועבר» | `status=sent` without `sent_at` → «לא אומת מייל» |

**Prod logs (12–13 Dec window):** No `send-signing-link` / Resend error lines in ClickHouse `edge_logs` — **no recent production send attempts captured** in that window. Cannot confirm owner’s incident without timestamp/link id.

**Local QA:** Demo mode blocks real send; localDB uses Mailpit when configured. **External delivery proof** still requires owner-triggered send on prod with verified `RESEND_FROM_EMAIL` domain (read-only: check Supabase Edge secrets dashboard).

## A3 completion notes

- **Main app:** `16f54bb` (includes #120 + #121).
- **WebKit:** Windows Playwright launch crash — **not passed**; Chromium mobile OK.
- **PWA:** Physical device cache check **pending owner**.
- **PR #118 / #119:** See separate PR comments.
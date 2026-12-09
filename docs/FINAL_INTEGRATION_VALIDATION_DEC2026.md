# Final integration validation — Dec 2026

**Labels:** `LOCAL TESTED` = `127.0.0.1:54421` only · `STAGING TESTED` = cloud project (not done) · Production unchanged.

**Scripts:** `scripts/local-stack-integration.mjs` (15) · `scripts/local-stack-integration-extended.mjs` (8+) · `scripts/notify-share-jwt-matrix.mjs` (6 JWT, PR #35 code).

### Extended run (LOCAL TESTED)

| Key | PR | Result | Notes |
|-----|-----|--------|--------|
| claim_pending_invites | #34 | PASS | signup invitee → `property_shares` |
| notify_disabled | #35 | **PASS (503)** | PR #35 code + `supabase functions serve --env-file supabase/.env.local` (`NOTIFY_SHARE_DISABLED=true`); no email path |
| gateway verify_jwt config | #35 | PASS | `config.toml` |
| storage admin | #37 | PASS | admin upload |
| storage partner + share | #37 | PASS | v2 paths + property-scoped RLS (`c1035ef`) |
| signing expired | #36 | PASS | public RPC empty |
| signing completed replay | #36 | PASS | completed token |
| renew_lease_atomic | #21 | PASS | draft SQL local |
| marketing vitest | #28 | PASS | `marketingListings.test.ts` exists |
| marketing DB local | #28 | PASS | `local-marketing-listings-integration.mjs` (draft branch) |
| partner storage suite | #37 | PASS | read/write/revoke/cross-property (PR #37 branch `d608424`) |
| NOTIFY_SHARE_DISABLED | #35 | **PASS** | 2026-12-09; stop duplicate edge container first if conflict |
| Kong gateway JWT | #35 | PARTIAL | local: no-Auth → 401 (in-function); **Kong PASS** אחרי פריסה מבוקרת |

## Requires cloud Staging (not replaceable locally)

| Item | Why |
|------|-----|
| Google OAuth E2E | separate OAuth client + redirect URL |
| Resend real email | provider keys + deliverability |
| Kong `verify_jwt` proof for Edge | hosted Supabase/Vercel preview alignment |
| Full prod-like signing PDF flow | storage + edge secrets in cloud |
| Cross-browser OAuth register/invite | external IdP |

---

## 15 integration checks (detail)

| # | Key | PR | What | Real JWT | Real local DB | Real local Storage | Gaps |
|---|-----|-----|------|----------|---------------|-------------------|------|
| 1 | pr34_broker_signup_role | #34 | `signUp` + metadata `role:broker` → `profiles.role` | Yes (signup session) | Yes | — | No invite-claim flow |
| 2 | pr34_block_self_admin | #34 | Buyer `UPDATE profiles SET role=admin` blocked | Yes | Yes | — | — |
| 3 | pr34_admin_profile | #34 | Synthetic admin via service + trigger off (test hook) | — | Yes | — | Not pure signup path |
| 4 | pr34_admin_assign_rpc | #34 | Admin `admin_assign_user_role` → partner | Yes (`signInWithPassword` + RPC) | Yes | — | Promotion via SQL for test admin |
| 5 | pr34_data_separation | #34 | Buyer RLS: no read broker property | Yes | Yes | — | — |
| 6 | pr35_requires_jwt | #35 | POST notify-share without Bearer | No | Edge + DB | — | Needs PR #35 `index.ts` locally |
| 7 | pr35_blocks_impersonation | #35 | Broker JWT + wrong `sharedByUserId` | Yes | Yes | — | — |
| 8 | pr35_authorized_share | #35 | Broker JWT + valid share row | Yes | Yes (`property_shares`) | — | No Resend send |
| 9 | pr35_idempotency | #35 | Second send → `duplicate: true` | Yes | Yes (`notify_share_deliveries`) | — | — |
| 10 | pr36_public_rpc | #36 | `get_signing_link_public_by_token` | Anon key only | Yes | — | — |
| 11 | pr36_no_hidden | #36 | Public row omits `hidden_details`, `broker_id` | Anon | Yes | — | — |
| 12 | pr36_anon_full_rpc_blocked | #36 | `get_signing_link_by_token` denied for anon | Anon | Yes | — | Prod must keep REVOKE |
| 13 | pr37_upload | #37 | Broker uploads to `tenant-documents/{uid}/{tenantId}/...` | Yes (`signInWithPassword`) | Yes (tenant row) | Yes | — |
| 14 | pr37_signed_url | #37 | `createSignedUrl` | Yes | — | Yes | — |
| 15 | pr37_cross_user_denied | #37 | Other user `download` fails | Yes | — | Yes RLS | Admin override not tested |

---

## notify-share — JWT & gateway

| Layer | Local dev | Intended production |
|-------|-----------|---------------------|
| Kong `verify_jwt` | **Off** when using `supabase functions serve --no-verify-jwt` | **On** — `supabase/config.toml` `[functions.notify-share] verify_jwt = true` |
| In-function | PR #35: `auth.getUser(token)` + authorize + delivery guard | Same code on deploy |

**JWT matrix (LOCAL, PR #35 code):** missing header 401 · fake JWT 401 · expired JWT 401 · anon key as Bearer 401 · buyer without property rights 403 · broker authorized PASS.

**Not tested locally:** `NOTIFY_SHARE_DISABLED=true` (503) · `pending_invites` notification path · Kong rejection with `verify_jwt=true` (run `functions serve` without `--no-verify-jwt` optional) · Resend HTTP · production Edge secrets.

**main branch gap:** `notify-share/index.ts` on `main` is still **legacy** (no in-function JWT). MERGE **PR #35** before production deploy.

---

## Staging (`nexestate-staging`)

See `docs/STAGING_CLOUD_AUTH_SETUP.md` (PR #34 branch) and `docs/VERCEL_CLI_NEXESTATE.md`.

**Quota:** Supabase MCP not authenticated this session — **you** must verify: Dashboard → org `vibfmfmvkhypcwxfxulx` → Billing → active free projects (typically **2** on Free; production `ynpdtbgmbunntckqmcaf` uses one slot).

**Manual steps (no prod data, no prod OAuth):**

1. Confirm free project slot.
2. Create project `nexestate-staging` (EU), strong DB password in vault.
3. `supabase link --project-ref <STAGING_REF>` (never `ynpdtbgmbunntckqmcaf`).
4. Apply migrations from approved PR branches; synthetic seed only.
5. New Google OAuth client → staging Supabase Auth only.
6. Vercel Preview env: `VITE_SUPABASE_URL` + anon key for staging only.

---

## PR readiness (before Production infra change)

| PR | LOCAL TESTED | Remaining for prod approval |
|----|--------------|----------------------------|
| #34 | Yes | Merge + `db push` once; smoke register roles; `admin_assign` audit log review |
| #35 | Yes | Merge edge + delivery migration; Resend key staging; prod edge deploy approval |
| #36 | Yes | Single signing migration with #5 client; REVOKE anon on full RPC in prod |
| #37 | Yes | Storage migration; app `document_files` JSON sync QA; no prod PII |
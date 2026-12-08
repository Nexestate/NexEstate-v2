# Local stack integration (Auth API real) — 8 Dec 2026

**Target:** `http://127.0.0.1:54421` · **NOT staging · NOT production**

Run: `node scripts/local-stack-integration.mjs` after `supabase start` and applying draft SQL (PR #7, delivery guard, signing public RPC, tenant storage).

## Latest run — all PASS

| Check | Result |
|--------|--------|
| PR34 broker signup role allowlist | PASS |
| PR34 block self→admin | PASS |
| PR34 admin_assign_user_role (JWT) | PASS |
| PR34 data separation (buyer/property) | PASS |
| PR35 JWT required | PASS |
| PR35 impersonation blocked | PASS |
| PR35 authorized share (Resend skipped locally) | PASS |
| PR35 idempotency duplicate | PASS |
| PR36 public RPC / no hidden fields | PASS |
| PR36 anon full RPC blocked | PASS |
| PR37 upload + signed URL + cross-user denied | PASS |

**Note:** Production Vercel SHA — verify in Dashboard against Git `1e2ccf1` (smoke `/login` 200).
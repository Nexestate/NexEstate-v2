# PR #5 — Signing — READY FOR APPROVAL (staging)

## Fixed

- `get_signing_link_public_by_token`: no `broker_id`, `hidden_details`, internal JSON.
- `REVOKE` full-row RPC from `anon`; app prefers public RPC (`signingService.ts`).

## Signed link viewing

`signed` rows remain readable with redacted address until `show_address_before_signing` or post-sign.

## Local SQL

Apply `supabase/draft/sql/20261208140000_rpc_signing_public_minimal.sql`; run `scripts/local-signing-rpc-tests.sql`.

## Client

No fallback to `get_signing_link_by_token` (avoids leaking full row).

## E2E

`e2e/signing-public.spec.ts` (invalid token, no internal fields in HTML).

## Deploy

DB RPC migration → frontend (already dual-path RPC) → Edge `get-signing-link` sanitize (optional follow-up).
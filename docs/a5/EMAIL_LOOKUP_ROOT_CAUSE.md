# Signing email “קישור לא נמצא” — verified root cause

## Owner symptom

Public `/sign/:token` works; broker UI **שליחה במייל** returns **קישור החתימה לא נמצא** (`NOT_FOUND`).

## Reproduction (local synthetic)

1. Create finalized `signing_links` row with valid `token`.
2. Call `send-signing-link` with a **non-existent** `signingLinkId` but correct `signingUrl` containing the live token.

**Before A5:** edge looked up **only** `signingLinkId` → `NOT_FOUND` while the token was valid.

**After A5:** `resolveSigningLink` falls back to `token` from `signingUrl` / body when id missing; returns the correct row when the caller is the authorized broker (or admin).

## Additional guards (A5)

- `TOKEN_MISMATCH` when `signingLinkId` resolves row A but `/sign/` URL token belongs to another row.
- `FORBIDDEN` when token resolves another broker’s agreement.
- `/sign/` path required on custom `signingUrl`; `expires_at` loaded and enforced.
- Superseded tokens are not in DB; old URL with valid id → `TOKEN_MISMATCH`.

## Not the cause

Resend/domain misconfiguration produces `EMAIL_PROVIDER` (502), not `NOT_FOUND`.

## Production note

Hosted Edge on production must include A5 `send-signing-link` before owner re-tests email send (deploy only after local acceptance).
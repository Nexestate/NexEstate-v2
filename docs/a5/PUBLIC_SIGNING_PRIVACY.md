# Public signing privacy (get-signing-link)

## Finding

Unauthenticated `get-signing-link` previously returned the full `signing_links` row, including `hidden_details` (clauses, delivery metadata, internal JSON).

## Fix

`supabase/functions/_shared/public-signing-link.ts` defines an explicit allowlist via `toPublicSigningLink()`:

- Contract-facing columns needed for `/sign/:token` (client name, terms summary fields, address rules, PDF URL when signed, etc.).
- For signed links only: `signer_copy_delivery_status` (client leg status string), derived from `hidden_details.signed_copy_delivery` server-side.

Excluded from every public response:

- `hidden_details`, `signature_data`, `broker_id`, `recipient_email`, provider IDs, broker delivery emails, Resend IDs, internal notes.

`complete-signing` returns the same sanitized shape in its post-sign `data` snapshot (no raw `hidden_details`).

## Verification

`e2e-localdb/a5-signing-email-preview.spec.ts` — **get-signing-link strips hidden_details and internal delivery metadata**.

Functional signing, confirmation, PDF download, and delivery UX unchanged for signers.
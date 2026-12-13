# Controlled external email test (requires separate owner approval)

## Goal

Verify real Resend delivery for **synthetic** agreements only — not automated QA.

## Recipients

Two owner-controlled inboxes (e.g. broker test + signer test). No customer PII.

## Scenarios

1. **Signing invitation** — authorized broker sends `send-signing-link` for a synthetic unsigned agreement; confirm email received and link opens `/sign/:token` on production.
2. **Signed-copy delivery** — complete signing on synthetic agreement; confirm broker and signer receive emails with authorized PDF download link; confirm PDF opens and matches signed snapshot.

## Data

- New synthetic `signing_links` row(s) on production **or** dedicated QA broker account.
- Clause text: fixed Hebrew placeholder; property address: synthetic.
- Delete or archive test rows after verification (no modification of historical signed agreements).

## Evidence to collect

- Resend dashboard message IDs (admin view only).
- Inbox screenshots (redact tokens in shared docs).
- Production Edge Function version IDs at test time.

## Cost / privacy

- Standard Resend usage only; no paid add-ons.
- No real client data.

## Execution gate

Do **not** run until owner replies with explicit approval and recipient addresses.
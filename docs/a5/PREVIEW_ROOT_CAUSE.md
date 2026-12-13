# Agreement preview unavailable — verified causes (A5)

## Symptoms

Broker **תצוגה מקדימה** showed a generic failure while `/sign/:token` worked.

## Verified causes

1. **Frontend swallowed Edge errors** — `generateAgreementPdf` returned `null` without surfacing `error` / `code` from `generate-agreement-pdf`.
2. **Signed agreements blocked in preview mode** — Edge returned 400 for signed rows instead of serving the immutable `pdf_url` or regenerating signed artifact.
3. **No document open** — successful preview only set state; owners saw “unavailable” when they expected a document.
4. **Optional:** local PDF download URLs referenced `kong` host — browser fetch failed unless rewritten to `127.0.0.1:54421` (local only).

## A5 fixes

- Preview opens authorized PDF in a new tab; Hebrew error text propagated.
- Signed agreements use stored/generated signed PDF path.
- E2E asserts `%PDF-` magic bytes on synthetic preview.
# Public header navigation — evidence

## After (grouped nav, Dec 14 2026)

`after/header-{320,390,768,1024,1280,1366,1440,1920}.png` — captured via `e2e/capture-public-nav-screenshots.spec.ts`.

Visual review: logo visible, dropdowns **פתרונות** / **מידע וכלים**, labeled מועדפים/מצב תצוגה, no horizontal overflow at listed widths.

## Before (owner UAT complaint)

Pre-change crowding/overlap documented in `docs/OWNER_PUBLIC_REVIEW_20261214.md` and audit captures under `docs/screenshots/audit/before/` (where available). Compare side-by-side at 1280px and 1024px.

Regenerate after: `npx playwright test e2e/capture-public-nav-screenshots.spec.ts --project=desktop --workers=1`
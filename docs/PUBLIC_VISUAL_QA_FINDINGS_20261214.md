# Public visual QA — local findings (2026-12-14)

**Method:** Playwright full-page captures `docs/screenshots/public/solutions/*` + E2E at 390px.

## Passed

- RTL + Assistant font on public layout.
- Solution pages: distinct copy, real screenshots with captions (הדגמה מקומית).
- Homepage features: product screenshots (not DashboardMockup).
- `/prices`: no fabricated price table.
- `/contact`: form + privacy link; success state.
- Footer: `/contact` (not mailto-only).
- Popup: dismiss + no `/broker` dialog.

## Fixed this pass

- Removed «אלפי» / inflated audience claims (hero CTA, market subtitle, feature blurb).
- CTA bottom: demo instead of unverified user counts.

## Residual (acceptable / noted)

- `DashboardMockup.tsx` unused on public routes — retained for possible internal demos only.
- `RECENT_DEALS` / `AUCTIONS` on landing remain **illustrative** demo cards (not labeled) — owner may want «הדגמה» badges in a follow-up.
- SPA: subroute crawler title = `index.html` default until JS (see `PUBLIC_SEO_CRAWLER_20261214.md`).
- Logo «BETA» badge — product honesty, not a customer stat.

## Owner feedback requested

- Demo deals/auctions labeling on homepage.
- Screenshot crops on very narrow 320px (optional extra captures).
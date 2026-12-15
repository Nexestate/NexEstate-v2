# Owner checkpoint — 14 Dec 2026 (navigation, SEO, MVP)

## Navigation (UAT fix)

- Desktop: **פתרונות** and **מידע וכלים** dropdowns; primary links שוק / סרטונים / המכירות.
- **שחקני שוק** from 1366px+ (mobile sheet always).
- Labeled actions: מועדפים, מצב תצוגה, התחברות, פרסם — no icon-only chrome on `md+`.
- Keyboard: `aria-expanded`, menu roles, Escape, arrow keys in menus.
- Visual proof: `e2e-localdb/public-header-nav.spec.ts` → run with local stack; capture `docs/screenshots/public/nav/` after acceptance.

## Demo labeling

- Homepage auction/deal cards: **דוגמה** / **דוגמה להדגמה**; deals subtitle corrected.

## SEO / initial HTML

- `src/data/publicRouteMeta.json` + post-build `scripts/generate-public-route-html.mjs` (`npm run build`).
- Verify: `curl -s http://localhost:4173/solutions/brokers | findstr "<title>"` after `npm run preview`.
- **Dynamic** listing/broker/agency: still SPA meta via `setPublicPageMeta`; edge HTML shell deferred (no prod deploy).

## Chatbot / support MVP (local)

- Public: `PublicVisitorAssistant` — curated KB, link to `/contact`.
- Auth: `support_ticket_messages` migration + thread UI (Settings + Admin). Async only; no live chat, no email.

## Owner decisions (unchanged)

1. Production rollback execution + read-only verify.
2. Approve migration batch (B+ v2, Wave D, public inquiries, support messages, public HTML).
3. Market data source, final pricing, PR #118.

## Production blockers

- No SQL/deploy/merge without explicit approval.
- Video Studio OFF in production.

## Work package metrics (this batch)

- Pushes: **0** (per cost-saving rule until owner requests commit).
- Preview deployments: **0**.
- Local tests: run `npm run build`, `npm test`, targeted Playwright before push.
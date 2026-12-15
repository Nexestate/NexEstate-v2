# Commercial planning (owner review — no published prices)

## Public visitor chatbot (proposal)

- Scope: FAQ on **verified** product capabilities + link to `/contact`.
- No invented pricing; escalate to human via `submit_public_site_inquiry`.
- Cost control: cached responses, rate limits, no external LLM billing without approval.

## Authenticated support chat (proposal)

- Extend `support_tickets` thread model or new `support_conversations` (future migration).
- Admin inbox (`/admin/support`) + notifications; not visible to brokers.

## Subscription model (research only)

| Plan sketch | Audience | Limits (example) |
|-------------|----------|------------------|
| Solo broker | מתווך | מודעות / וידאו / משתמשים |
| Agency | משרד | מושבים, צוות, rollup |
| Owner/PM | ניהול נכס | נכסים מנוהלים |

Trial, annual discount, add-ons (Video Studio, extra storage) — **pending owner pricing decision**.

## Transaction map / market data

- Lawful sources: רשם המקרקעין / ממשלתי / פתוח ברישיון — research in `TRANSACTION_MAP_FEASIBILITY` (update below).
- `/prices` stays honest until source approved.
- Align with existing `/deals` architecture — no scraping.

## Future modules (unchanged)

Native **Website Builder**, digital business cards, authorized listing sync — dashboard-native, not Adwrks referral.
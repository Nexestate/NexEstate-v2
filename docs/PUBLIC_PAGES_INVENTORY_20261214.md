# Public pages inventory (2026-12-14)

| Path | H1 / hero | Meta | Notes |
|------|-----------|------|-------|
| `/` | מצא. פרסם. סגור עסקה. | title + FAQ JSON-LD | Landing |
| `/market` | שוק נכסים | via MarketPage | Dynamic listings |
| `/market/listing/:id` | listing title | per-listing canonical | Events + lead form |
| `/agent/:slug` | broker | per-profile | Public broker |
| `/agency/:slug` | agency | per-profile | Team consent display |
| `/auctions` | מכירות פומביות | public meta | |
| `/deals` | מפת עסקאות | demo/placeholder | Not official registry |
| `/players` | שחקני שוק | | Directory style |
| `/opportunities` | הזדמנויות | | Links to calculator |
| `/calculator` | מחשבון תשואה | improved formulas + disclaimer | |
| `/prices` | מחירי שוק | informational unavailable state | No live market table |
| `/contact` | צור קשר | yes | Public inquiries (admin only) |
| `/solutions` | פתרונות לפי תפקיד | **new** hub | |
| `/solutions/{brokers,agencies,owners,managers}` | audience title | **new** | DashboardMockup demo |
| `/reels` | רילס | | Video feed |
| `/terms`, `/privacy` | legal | | |
| `/login`, `/register` | auth | noindex not set | |

Sitemap: `supabase/functions/public-sitemap` includes static + published listings/profiles.
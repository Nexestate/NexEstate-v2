# Public SEO / crawler initial HTML (2026-12-14)

## Architecture

SPA (Vite + React). **Build-time** shells: `publicRouteMeta.json` + `generate-public-route-html.mjs` inject meta, `#public-static-content` (h1 + links), JSON-LD. **Dynamic** optional: `generate-dynamic-public-html.mjs` (local Supabase `public_*` views only). **Runtime** `setPublicPageMeta` still updates SPA navigation.

## Crawler-visible without JS

| Resource | Initial HTML |
|----------|----------------|
| `/` (`index.html`) | title, description, og:*, canonical `/`, robots index |
| `/solutions/*`, `/contact`, `/calculator` | **Same shell** until JS runs — crawlers that execute JS see full meta |
| Public API sitemap | Edge `public-sitemap` — listings, brokers, agencies |

## Verify locally

```powershell
npm run build
npx vite preview --port 4174
Invoke-WebRequest http://localhost:4174/ -UseBasicParsing | Select-Object -Expand Content | Select-String "<title>"
Invoke-WebRequest http://localhost:4174/solutions/brokers -UseBasicParsing | Select-Object -Expand Content | Select-String "<title>"
# Subroutes: title in shell is home default until hydration — documented gap
```

## Gaps (no paid prerender)

- OG/Twitter per solution page in **first byte** — needs future approved prerender/edge (see PHASE10 master plan).
- Do not expose drafts: public views + RLS unchanged.

## Checklist

- [x] Sitemap static paths include solutions, contact
- [x] Listing/broker/agency dynamic URLs in sitemap
- [x] Sign routes noindex in app meta
- [ ] Per-route static HTML meta (future work package)
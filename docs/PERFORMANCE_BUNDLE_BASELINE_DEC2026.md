# Main bundle baseline — Dec 2026

| Metric | Before (#30 main) | After (#31 local build) | Notes |
|--------|-------------------|-------------------------|--------|
| Main chunk (min) | ~813 KB (PR #31) | ~812.6 KB (PR #32 local) | Kanban lazy-load deferred (generic TS) |
| Gzip (approx) | ~222 KB | ~222 KB | `npm run build:qa` |

## Candidates (not all implemented)

- Lazy-load chart library on Reports + Home charts only
- Split broker routes (already partially lazy)
- Dedupe supabase client imports in rare paths
- Image: responsive sources for property cards

## Next measurement

After chart lazy-load PR: record `dist/assets/index-*.js` size and LCP on `/broker/reports`.
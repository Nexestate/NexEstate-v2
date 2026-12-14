# Public website content & SEO audit (in progress)

**Baseline main:** `4242e5c` · **Date started:** 2026-12-14

## Page inventory (routes)

| Route | Purpose | Audit status |
|-------|---------|--------------|
| `/` | Landing | Pending H1/meta/OG |
| `/market` | Marketplace | Pending |
| `/reels` | Public reels | Pending |
| `/login`, `/register` | Auth | Scanned in audit screenshots |
| `/terms`, `/forgot-password` | Legal/auth | Pending |
| `/agent/:slug` | Broker public profile | Pending |
| `/agency/:slug` | Agency public profile | Pending |
| **מחירים** route | Market prices (not subscription) | **Rename nav** → מחירי נדל״ן / השוק (Part C) |

## Initial findings (to validate)

- Placeholder/demo stats on landing — **flag for replacement** with verified capabilities only.
- Client-only meta for some public routes — Wave F partial; **verify initial HTML** per Checkpoint C.
- Contact/footer emails — **audit against owner-verified list** (no invented addresses).

## Next steps (local, no deploy)

1. Crawl each route: title, description, canonical, robots, H1 hierarchy.
2. Fix misleading «מחירים» navigation label where content is market data.
3. Draft role-specific solution pages (broker, agency, owner, buyer) with synthetic screenshots only.
4. Forms: reuse leads infrastructure with page attribution.

## Restrictions

- No synthetic **production** listings.
- No fake testimonials or transaction counts.
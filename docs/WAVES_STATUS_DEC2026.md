# NexEstate — Approved Development Waves: status (2026-12-09 PM)

**Baseline:** `main` @ `5905e42` (#53 integrations hub deployed). **Prod Supabase** `ynpdtbgmbunntckqmcaf` — no migration / RLS / Edge / Storage / data changes this session (prod SQL audit blocked: MCP disconnected).

| Wave | Branch / PR | SHA | Status | Tests | Prod / deploy |
|------|-------------|-----|--------|-------|----------------|
| 2 — unit marketing (#28) | [#28](https://github.com/Nexestate/NexEstate-v2/pull/28) Draft | `cef5e9e` | **Local + tested** *(not re-run this session)* | Playwright UI→DB + RPC guards (see PR body) | Migrations + Storage approval |
| 3 — messaging + tenant card share | [#50](https://github.com/Nexestate/NexEstate-v2/pull/50) Draft | `f3dd64a` | **Local + tested** *(not re-run this session)* | SQL 43/43 scripts, Playwright 6/6 | Migrations + Edge `send-tenant-messages` + Resend |
| #21 — lease renewal + signing | [#21](https://github.com/Nexestate/NexEstate-v2/pull/21) Draft | `9e5d65e` | **Local + tested** *(full E2E vault pending)* | SQL + Playwright 2/2 | Migration approval; renewal not one atomic TX with finance copy |
| **P0 Signing PDF** | [#51](https://github.com/Nexestate/NexEstate-v2/pull/51) · **`fix/signing-pdf-hebrew-crash`** | **`c802a8a`** | **Ready for Edge approval** | **`local-signing-pdf-hebrew.mjs` 13/13** @ 2026-12-09 local; sample `docs/samples/PR51_HEBREW_SIGNED_SAMPLE.pdf` | **Edge deploy only** — not deployed |
| 4 — Finance Phase B | [#52](https://github.com/Nexestate/NexEstate-v2/pull/52) Draft | *push pending* | **Final QA (local)** | ledger 53/53, meter QA **16/16**, Vitest **4/4**, Playwright **6/6** | draft SQL `33100`/`33200` (renamed from invalid `24:xx`); flag off in prod |
| 5 — integrations hub | [#53](https://github.com/Nexestate/NexEstate-v2/pull/53) merged | `5905e42` | **Deployed** | Playwright `integrations-hub` 4/4 | Live |
| Docs / resume | [#54](https://github.com/Nexestate/NexEstate-v2/pull/54) Draft | `8752c37` | This file | — | — |

## P0 — #51 what changed (`c802a8a` on `fix/signing-pdf-hebrew-crash`)

| Layer | Delivers |
|-------|----------|
| **Hotfix** | Signature saved even if PDF/email fails; no false “חתימה נכשלה”; duplicate sign → 200 + `already_signed` |
| **Hebrew PDF** | Noto Sans Hebrew + `@pdf-lib/fontkit` + `bidi-js` RTL; terms in Hebrew; signature image preserved |
| **Recovery** | `generate-agreement-pdf` with `forceRegenerate`; storage **not** overwritten unless forced; `SignPage` “הפקת מסמך מחדש” when `pdf_status=failed` |
| **Optional DB** | `DRAFT_20261209130000_signing_pdf_status.sql` — `pdf_generation_status` / error / timestamp (local applied) |

**Not deployed to prod.** Update PR #51 to track branch `fix/signing-pdf-reliability` (push to old head was non–fast-forward).

## Wave 2 / 3 — what actually works (verified on branches above)

**#28 (`cef5e9e`):** DB draft for `unit_marketing_listings`, public unit pages, lead RPC, gallery storage rules, broker UI behind `VITE_ENABLE_MARKETING_LISTINGS_DB`, Playwright localdb. Blocks: prod migration + bucket policies.

**#50 (`f3dd64a`):** Tenant message batches + Edge mock provider; secure tenant card shares (token hash, sections, expiry); workspace tabs (tasks, messages); flags `VITE_ENABLE_TENANT_MESSAGING`, `VITE_ENABLE_TENANT_CARD_SHARE`. Blocks: migrations + Edge deploy + Resend for real email.

## Finance #52 progress (`bda1b4d`)

**Done (local, tested):** Ledger RPCs, RLS hardening, tenant “כספים” tab, charges/receipts/allocations/checks, rent generation, **`monthly_rent_amount_basis` on lease** (net/gross/unknown — no per-month guess), `finance_property_balances` view draft.

**Still open (resume):** Payment instruments UI, standing orders UI + history, charge catalog UI, property-level finance tab (view exists), meters (Phase D), renewal ancillary copy (#21), integrations mock adapters, #49 preflight, ENUM tests, Playwright flake fix PR, master tasks.

## Approval packages

| Package | Doc / branch |
|---------|----------------|
| #51 Edge only | `docs/PR51_EDGE_DEPLOY_APPROVAL_DEC2026.md` · `c802a8a` · sample PDF on branch |
| #52 Finance migrations | `docs/PR52_DEPLOY_APPROVAL_DEC2026.md` · PR #52 |
| #49 / #34 security | `docs/SECURITY_DEPLOY_CHECKLIST_P49_P34_DEC2026.md` |
| #49 RLS featured | PR #49 · preflight TBD |
| #34–#37 | Per existing deploy packages |

## Owner actions (unchanged)

1. **Approve Edge deploy** `complete-signing` + `generate-agreement-pdf` → `ynpdtbgmbunntckqmcaf` (P0).
2. Review draft PRs #21, #28, #50, #52 for migrations.
3. Prod read-only audit: `SELECT count(*) … signed AND pdf_url IS NULL FROM signing_links` when SQL access restored.
4. Morning: still blocked on paid sandbox — continue mock adapters locally.

## Playwright flakes

Still present under parallel load (`responsive-shell`, webkit nav). **Not ignored** — fix in a separate safe PR (timing/isolation), not blanket timeouts.
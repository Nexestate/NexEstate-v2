<<<<<<< HEAD
# NexEstate — Approved Development Waves: status (2026-12-09)

Baseline at start: `main` @ `1371a2a`. `main` now @ `5905e42` (#53).
Supabase prod `ynpdtbgmbunntckqmcaf` — **no migration, RLS, Edge, Storage, ENUM or data change was made.** Only read-only metadata queries were run.

Status terms: **Merged + deployed** = live on nexestate.co. **Local + tested** = works against Supabase Local and is behind a flag that is off in production. Nothing local-only is presented as a working production module.

| Wave | Branch / PR | SHA | Status | Tests | Prod |
|------|-------------|-----|--------|-------|------|
| 2 — unit marketing (#28) | [#28](https://github.com/Nexestate/NexEstate-v2/pull/28) Draft | `cef5e9e` | Local + tested | see PR | Needs migration approval |
| 3 — tenant messaging, secure tenant card share, workspace | [#50](https://github.com/Nexestate/NexEstate-v2/pull/50) Draft | `f3dd64a` | Local + tested | SQL 20/20 + 23/23, Playwright UI→DB 6/6 | Needs migrations + Edge `send-tenant-messages` + Resend approval |
| #21 — lease renewal + signing | [#21](https://github.com/Nexestate/NexEstate-v2/pull/21) Draft | `9e5d65e` | Local + tested | SQL 23/23 + 10/10, Playwright 2/2 (tenant draws signature) | Needs migration approval; fixes a SECURITY DEFINER ownership hole in `renew_lease_atomic` |
| Signing PDF Hebrew crash (prod bug) | [#51](https://github.com/Nexestate/NexEstate-v2/pull/51) Draft | `770e78e` | Fix ready | covered by #21 E2E | Needs **Edge deploy approval** for `complete-signing` |
| 4 — Finance Phase B ledger | [#52](https://github.com/Nexestate/NexEstate-v2/pull/52) Draft | `513a6cc` | Local + tested | SQL/RLS 44/44, Vitest 10/10, Playwright UI→DB 3/3 | Needs migration approval (2 draft SQL files) |
| 5 — integrations hub | [#53](https://github.com/Nexestate/NexEstate-v2/pull/53) | `5905e42` | **Merged + deployed** | Vitest 105/105, Playwright 4/4 + full demo suite (only baseline flakes) | Live: verified in production `SettingsPage` chunk |

## Findings that matter

1. **Signing (production):** `complete-signing` saves the signature, then pdf-lib throws on Hebrew text (WinAnsi font). The signer sees "שגיאה בשמירת החתימה" and no PDF is stored, even though the signature *is* saved. Fix in #51 (frontend part + Edge part). Proper Hebrew PDF (embedded font + RTL) is a follow-up.
2. **`renew_lease_atomic`** (draft #21): was SECURITY DEFINER without an ownership check — any authenticated user could renew any lease. Fixed in the #21 draft (never deployed).
3. **Finance core draft:** five tables had RLS without policies; allocations could target another manager's charge; no over-allocation guard. Fixed in #52 before any UI.
4. **Settings → Billing (production):** asked for provider API keys in the browser and marked them "מחובר" without verification. The tables (`payment_integrations`, `outbound_webhooks`) do not exist in prod, so nothing was ever stored. Replaced by the honest hub (#53, live).

## Not done — exact resume point

| Item | Why not | Next step |
|------|---------|-----------|
| Morning adapter (and all other providers) | Requires a Morning sandbox account/API key (paid plan per Morning docs) and server-side secret storage — both need owner action | Owner: create sandbox, approve secret storage. Then: server-side adapter in `supabase/functions/`, local tests, record `evidence` in `providerRegistry.ts` |
| Wave 4 UI remainder | Scope | Standing orders + payment instruments UI, charge catalog, property/unit-level charges UI (DB ready), copy ancillary charges on renewal (#21), `lease_payments` migration plan, historical VAT |
| Wave 5 remainder | Scope | Finance tab in managed property (aggregate `finance_tenant_balances`), meters (Phase D) — no schema yet |
| #49 preflight package | Not started this run | Authenticated-but-unauthorized tests, migration history + backup check, impact and forward-fix plan |
| Read-only SQL for the mistaken building | Not started | Use `docs/DATA_INTEGRITY_READ_ONLY_QUERIES.sql` pattern; read-only only |
| Property-kind ENUM local tests (`mixed_use`, `warehouse`, `other`) | Not started | Local migration + tests; prod ENUM change needs approval |
| Master task items (CRM, workspaces, reports, admin, buyer, settings, design system, RTL/Light/Dark) | Not started | After the above |

## Owner actions

1. Approve or reject Edge deploy of `complete-signing` to `ynpdtbgmbunntckqmcaf` (#51) — user-facing production bug.
2. Review Draft PRs #21, #28, #50, #52; approve migrations per PR (each states its target).
3. Morning sandbox account (for the first real adapter).
4. Resend sender/domain + `TENANT_MESSAGING_PROVIDER=resend` only when Wave 3 is approved.

## Known test noise

Demo Playwright baseline on `main`: `responsive-shell` "mobile drawer fully hidden when closed" and some `mobile-390-webkit` navigation tests fail under parallel load and pass alone. Unchanged by this run.
=======
# NexEstate — Approved Development Waves: status (2026-12-09 PM)

**Baseline:** `main` @ `5905e42` (#53 integrations hub deployed). **Prod Supabase** `ynpdtbgmbunntckqmcaf` — no migration / RLS / Edge / Storage / data changes this session (prod SQL audit blocked: MCP disconnected).

| Wave | Branch / PR | SHA | Status | Tests | Prod / deploy |
|------|-------------|-----|--------|-------|----------------|
| 2 — unit marketing (#28) | [#28](https://github.com/Nexestate/NexEstate-v2/pull/28) Draft | `cef5e9e` | **Local + tested** | Playwright UI→DB + RPC guards (see PR body) | Migrations + Storage approval |
| 3 — messaging + tenant card share | [#50](https://github.com/Nexestate/NexEstate-v2/pull/50) Draft | `f3dd64a` | **Local + tested** | SQL 43/43 scripts, Playwright 6/6 | Migrations + Edge `send-tenant-messages` + Resend |
| #21 — lease renewal + signing | [#21](https://github.com/Nexestate/NexEstate-v2/pull/21) Draft | `9e5d65e` | **Local + tested** | SQL + Playwright 2/2 | Migration approval; `renew_lease_atomic` auth fix |
| **P0 Signing PDF** | [#51](https://github.com/Nexestate/NexEstate-v2/pull/51) Draft *(head outdated)* + **`fix/signing-pdf-reliability`** | **`a9ce1b9`** | **Ready for Edge approval** | **`scripts/local-signing-pdf-hebrew.mjs` 13/13**; SignPage UX | **Edge deploy only** — see `docs/PR51_EDGE_DEPLOY_APPROVAL_DEC2026.md` |
| 4 — Finance Phase B | [#52](https://github.com/Nexestate/NexEstate-v2/pull/52) Draft | **`bda1b4d`** | **In progress (local)** | SQL **44/44**, Vitest 10/10, Playwright UI→DB 3/3 | 3 draft SQL files; flag `VITE_ENABLE_FINANCE_LEDGER` off in prod |
| 5 — integrations hub | [#53](https://github.com/Nexestate/NexEstate-v2/pull/53) merged | `5905e42` | **Deployed** | Playwright `integrations-hub` 4/4 | Live |
| Docs / resume | [#54](https://github.com/Nexestate/NexEstate-v2/pull/54) Draft | `8752c37` | This file | — | — |

## P0 — #51 what changed (`a9ce1b9`)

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
| #51 Edge only | `docs/PR51_EDGE_DEPLOY_APPROVAL_DEC2026.md` · `a9ce1b9` |
| #52 Finance migrations | PR #52 + `supabase/draft/sql/*finance*` |
| #49 RLS featured | PR #49 · preflight TBD |
| #34–#37 | Per existing deploy packages |

## Owner actions (unchanged)

1. **Approve Edge deploy** `complete-signing` + `generate-agreement-pdf` → `ynpdtbgmbunntckqmcaf` (P0).
2. Review draft PRs #21, #28, #50, #52 for migrations.
3. Prod read-only audit: `SELECT count(*) … signed AND pdf_url IS NULL FROM signing_links` when SQL access restored.
4. Morning: still blocked on paid sandbox — continue mock adapters locally.

## Playwright flakes

Still present under parallel load (`responsive-shell`, webkit nav). **Not ignored** — fix in a separate safe PR (timing/isolation), not blanket timeouts.
>>>>>>> b9deeda (docs: update waves status after signing P0 and finance VAT basis)

# Release packages — final RC (no deploy)

**Branch (local):** `feat/wave-b-d-public-dec14`  
**Target Supabase (when approved):** `ynpdtbgmbunntckqmcaf`  
**Pushes:** 0 until owner approves

---

## A — Production safeguards & incident

| Artifact | Purpose |
|----------|---------|
| `scripts/lib/sql-target-guard.mjs` + tests | Block wrong DB target |
| `docs/PRODUCTION_SQL_SAFEGUARDS.md` | Operator rules |
| `docs/incidents/*` | Rollback package SHA `2438ad80…` |
| `migrations-held/20261229110000_wave_b_plus_production_rollback.sql` | Corrective SQL — **owner execution only** |

**No agent execution.** Incident **open.**

---

## B — Wave B+ & Wave D

| Migration | SHA-256 |
|-----------|---------|
| `20261229120000_wave_b_plus_invite_notify_v2.sql` | `6f163c32914f7754b9324b43eac8b686714818f1e49b743bc5aae4ed74553c88` |
| `20261229101000_wave_d_marketing_performance_v2.sql` | `83c14a17bfc7cbedd2730826d158d5ef496bab91785e214a52153f35416e9232` |

Docs: `WAVE_B_PLUS_OWNER_APPROVAL_PACKAGE.md`, `WAVE_D_OWNER_APPROVAL_PACKAGE.md`  
E2E: `wave-b-plus-*`, `wave-d-marketing-performance.spec.ts` — **11 tests passed** (session)

**Depends on:** rollback decision if prod ledger still inconsistent.

---

## C — Public frontend, nav, SEO, assistant

- `LandingHeader`, solution pages, `PublicVisitorAssistant`, static SEO scripts
- `publicRouteMeta.json`, `generate-public-route-html.mjs`, `verify-dist-production-seo.mjs`
- **Excluded from default build:** local synthetic dynamic HTML (`build:dynamic-seo:local` only)

E2E public: **140 passed** (multi-project)

---

## D — Public inquiries & support messaging

| Migration | SHA-256 |
|-----------|---------|
| `20261229130000_public_site_inquiries.sql` | `62aa83051c06d9ee0656aba9d3de0175b200f9be78653ac752898962cd6299aa` |
| `20261229145000_support_ticket_messages.sql` | `247308fa12eed57133bbf11c0ec0558029e2a55635f70f1275529ba73be9194b` |

E2E: `public-inquiry.spec.ts`, `support-ticket-thread.spec.ts`, `public-popup-calculator.spec.ts`

---

## Proposed commits (after approval — 2 logical commits)

1. `feat(public): navigation, SEO static shells, assistant, inquiries UI`  
2. `feat(db-local): migrations B+ v2, Wave D, inquiries, support threads + safeguards docs`

Or **single squashed commit** for one Preview.

---

## Safe release sequence (production)

1. Owner rollback (if required) + read-only verify  
2. Apply migrations B+ → D → inquiries → support (approved pipeline only)  
3. Deploy frontend once (Preview first)  
4. Verify static HTML on Preview (`curl` `/solutions/brokers`)  
5. Production deploy only after Preview sign-off  

**Expected Vercel builds after approval:** 1 Preview (+ 1 Production if approved)

---

## Frontend/backend compatibility

- Do **not** deploy frontend that calls `append_support_ticket_message` / `submit_public_site_inquiry` until matching migrations exist on target DB.
- Wave D UI requires `20261229101000` applied.
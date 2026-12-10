# Owner UAT — P0 Marketing Publish (`created_by`)

**Target:** NexEstate `ynpdtbgmbunntckqmcaf` · PR branch `fix/p0-marketing-publish-created-by`

## Root cause

| Layer | Finding |
|-------|---------|
| UI | `MarketingPropertyCreateWizard` → `QuickAddModals.handleMarketingPropertyCreate` |
| Property insert | `createProperty()` sent `PropertyInsert` **without** `created_by` / `owner_id` |
| Production DB | `properties.created_by` **NOT NULL** (enforced on live; guard missing in repo history for inserts) |
| Marketing listings | `marketing_listings_guard` already sets `created_by` from `auth.uid()` on insert — **asymmetric** with `properties` |
| Publish path (secondary) | Marketing listing upsert was tied to video flag; publish requires `unit_id` via `marketing_listings_guard` |

**Why marketing touches `properties`:** Marketing ads remain anchored to a `properties` row + optional `property_units` + `marketing_listings` — same architecture as managed portfolio + explicit publish, not bypassed.

**Partial failures:** If `createProperty` succeeds and listing/media fails, a property row (and gallery objects under property bucket) may exist; UI reports partial save via `toUserFacingError(..., { savedPartially: true })`.

## Fix (P0)

1. **Migration** `20261220140000_properties_created_by_guard.sql` — `BEFORE INSERT` trigger fills `created_by`, `broker_id`, `owner_id` from session when null.
2. **`createProperty`** — requires `getUser()`, validates `broker_id === user.id`, sets `created_by` + `owner_id`.
3. **`handleMarketingPropertyCreate`** — always upserts `marketing_listings` (sale/rent); `ensurePrimaryMarketingUnit` before publish; Hebrew errors via `toUserFacingError`.
4. **`ensurePrimaryMarketingUnit`** — sets `broker_id` on synthetic unit insert for RLS.

## QA

| Check | Result |
|-------|--------|
| `npm test` | 151/151 |
| `npm run build` | PASS |
| Playwright localdb `marketing-property-wizard.spec.ts` | Run with local stack: `npx playwright test -c playwright.localdb.config.ts marketing-property-wizard` |
| Prod migration | `node scripts/production-apply-sql.mjs 20261220140000 supabase/migrations/20261220140000_properties_created_by_guard.sql` (after PR merge) |
| Production SHA (post P0) | **`4579698`** — merge PR #79; migration `20261220140000` applied to `ynpdtbgmbunntckqmcaf` |
| Playwright localdb | **5/5** `marketing-property-wizard.spec.ts` |
| Security (local) | **5/5** `scripts/local-properties-created-by-security.mjs` |
| Bootstrap local | **45/45** `scripts/local-db-full-bootstrap.mjs` |

## P1 (separate PRs)

- Full Playwright matrix (unpublish, double-click, two brokers, orphans).
- Wizard attribute model (`marketing_listings.attributes` JSONB) + public listing UI.
- Broad Hebrew error audit across forms.
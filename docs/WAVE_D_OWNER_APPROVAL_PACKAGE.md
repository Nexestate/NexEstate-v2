# Wave D — owner production approval package (draft)

**Migration:** `supabase/migrations/20261229101000_wave_d_marketing_performance_v2.sql`

## Depends on

Marketing events + leads already on prod; extends `my_marketing_listing_performance(p_since, p_until)` + `agency_marketing_performance`.

## Frontend

`/broker/marketing-performance` — deploy with migration.

## Local tests

`e2e-localdb/wave-d-marketing-performance.spec.ts`

## Approval

Separate token from B+ or public inquiries migration `20261229130000`.

## Privacy

Broker B cannot list broker A listings in performance RPC (E2E verified).
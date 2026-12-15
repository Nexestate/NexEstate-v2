# Wave D release candidate

**Migration:** `supabase/migrations/20261229101000_wave_d_marketing_performance_v2.sql` — **not on production**

## Sequence (proposal)

1. Complete Wave B+ rollback on prod (`20261229110000`)
2. Deploy frontend package with marketing performance UI (when approved)
3. Apply `20261229101000` with separate owner SQL token
4. Verify read-only: RPC signatures, broker isolation

## Local acceptance

`e2e-localdb/wave-d-marketing-performance.spec.ts` — views, contact vs lead, dedup, broker B isolation, video_complete, empty state.

## Not counted as leads

WhatsApp/phone clicks; opening contact form = `contact` event only.
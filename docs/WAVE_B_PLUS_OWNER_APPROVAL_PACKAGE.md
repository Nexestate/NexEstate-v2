# Wave B+ — owner production approval package (draft)

**Not for deploy until rollback `20261229110000` verified on prod.**

## Migration

`supabase/migrations/20261229120000_wave_b_plus_invite_notify_v2.sql`

## Frontend compatibility

Deploy frontend that reads optional inviter fields only when present; works with 8- or 10-column `my_agency_memberships`.

## Local tests

- `e2e-localdb/wave-b-plus-agency-membership.spec.ts`
- `e2e-localdb/wave-b-plus-invite-concurrency.spec.ts` (25/day + independent inviters)
- `scripts/local-wave-b-rollback-acceptance.mjs` (v2 restore step)

## Ordering

1. Prod rollback `20261229110000`
2. Apply `20261229120000` + frontend
3. Read-only verify invites + `info` notifications

## Approval token

`ynpdtbgmbunntckqmcaf:20261229120000:<sha256-of-v2-file>` + owner ack file.

## Recovery

Re-run held rollback body functions only with **new** owner-approved corrective if v2 fails mid-apply.
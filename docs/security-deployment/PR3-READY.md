# PR #3 — notify-share — READY FOR APPROVAL

## Fixed

- `index.ts` wired: JWT, `notifyShareAuthorize`, `DeliveryGuard`, idempotency, impersonation block.
- Actor from JWT only (not `body.sharedByUserId`).

## Tests

- Vitest **18/18** (`notifyShareLogic`, `notifyShareAuthorize`, deploy integration).
- Local: DB `notify_share_deliveries` before hardened Edge (fail-closed without table).

## Deploy order

1. `20261205150000_notify_share_delivery_guard.sql`
2. Deploy Edge `notify-share`

Rollback Edge to previous revision; DB table harmless if unused.

## Not tested on prod

No real email; staging invoke with JWT required.
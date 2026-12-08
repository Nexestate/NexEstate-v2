# PR #7 — READY FOR APPROVAL (staging)

## Fixed

- Self role escalation blocked (trigger + RLS `WITH CHECK`).
- `user_metadata.role` ignored at signup; roles from `pending_invites` / `admin_assign_user_role`.
- Admin `UPDATE` + RPC with explicit `WITH CHECK (is_admin())`.

## Local SQL results (54422)

| Test | Result |
|------|--------|
| buyer→admin self | `buyer` |
| admin→partner on other user | `UPDATE 1`, role `partner` |
| `admin_assign_user_role` | `manager` |
| cross-user name tamper | `UPDATE 0` |
| metadata signup role admin | profile `buyer` |

## Production alignment

Apply `20261208150000_profiles_role_guard.sql` on staging clone first.

## Not yet tested

Google OAuth E2E, full invite matrix on staging with real Auth JWT.

## Rollback

**PITR / snapshot only.** `profiles_role_guard_rollback.sql` is break-glass (re-opens escalation).

## Deploy

DB migration only → verify isolated script + staging → owner approval → prod window.
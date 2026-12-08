# PR #7 — Role assignment (no client trust)

## Default signup

All new accounts receive `profiles.role = buyer` in `handle_new_user`.  
`raw_user_meta_data.role` is **ignored** (blocks OAuth/signup escalation).

## Legitimate non-buyer roles

| Path | Mechanism |
|------|-----------|
| Property invite | `pending_invites` + `claim_pending_invites` on profile insert |
| Admin role-only invite | `pending_invites` with `property_id` NULL, `intended_role` set, `invited_by` admin/superadmin |
| Admin operator | `admin_assign_user_role(target, role)` or `UPDATE` under admin JWT + RLS |

Broker self-registration without invite remains `buyer` until an admin or invite promotes — by design.

## Rollback

Use snapshot/PITR. `profiles_role_guard_rollback.sql` is **break-glass only** (re-opens escalation).
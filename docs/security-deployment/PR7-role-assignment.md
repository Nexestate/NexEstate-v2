# PR #7 — Role assignment (no client trust)

## Default signup

`handle_new_user` accepts **allowlisted** self-service roles in metadata (`broker`, `developer`, `owner`, `buyer`, `investor`, `manager`, `receiver`, `partner`) — aligned with `SIGNUP_ROLES` in `src/lib/authErrors.ts`.  
`admin` / `superadmin` in metadata → forced to `buyer`.  
Property access still requires shares/invites; role ≠ data access.

## Legitimate non-buyer roles

| Path | Mechanism |
|------|-----------|
| Property invite | `pending_invites` + `claim_pending_invites` on profile insert |
| Admin role-only invite | `pending_invites` with `property_id` NULL, `intended_role` set, `invited_by` admin/superadmin |
| Admin operator | `admin_assign_user_role(target, role)` or `UPDATE` under admin JWT + RLS |

Broker self-registration without invite remains `buyer` until an admin or invite promotes — by design.

## Rollback

Use snapshot/PITR. `profiles_role_guard_rollback.sql` is **break-glass only** (re-opens escalation).
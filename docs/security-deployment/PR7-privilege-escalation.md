# Security deployment approval — PR #7 (privilege escalation)

**Status:** Prepared in repo · **NOT deployed to production** (`ynpdtbgmbunntckqmcaf`)

**Migration file (manual only):** `supabase/draft/sql/20261205120000_profiles_role_guard.sql`

## Problem

Potential role or RLS paths allowing a user to elevate privileges (e.g. self-assign admin, bypass `profiles.role` checks via client-only UI).

## Solution (summary)

Harden server-side checks: RLS on `profiles`, restricted updates to `role`, audit triggers/policies as defined in PR #7 branch. UI must not be the sole gate.

## Tests performed (pre-deploy)

- [ ] SQL policy tests in isolated Supabase project
- [ ] Manual: broker cannot PATCH own `role` to `admin`
- [ ] Vitest / regression suite on target branch

## Impact on existing users

Low if policies only **deny** unauthorized writes; risk if legitimate admin workflows relied on overly permissive policies.

## Deployment order

1. Backup / snapshot DB
2. Apply migration during maintenance window
3. Deploy Edge/Auth only if included in same PR
4. Smoke: login per role, profile update, invite claim

## Rollback

Revert migration policies per PR #7 rollback script; redeploy previous app SHA if client changes bundled.

## Owner actions required

- [ ] Explicit written approval to apply migration on `ynpdtbgmbunntckqmcaf`
- [ ] Confirm maintenance window and rollback owner
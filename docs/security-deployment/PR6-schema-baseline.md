# Security deployment approval — PR #6 (schema baseline)

**Status:** Prepared · **NOT deployed to production**

## Problem

Drift between production schema and documented RLS baseline; missing constraints enable inconsistent auth assumptions.

## Solution

Baseline migration aligning policies, grants, and extensions; verification queries in isolated clone.

## Tests

- [ ] `pg_dump --schema-only` diff vs expected
- [ ] RLS on for all tenant tables
- [ ] No `SECURITY DEFINER` functions without audit

## Rollback

Restore snapshot taken before migration.

## Owner actions

- [ ] Clone prod → apply in clone first
- [ ] Sign off on diff report
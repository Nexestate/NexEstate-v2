# Security deployment approval — PR #5 (Signing RPC)

**Status:** Prepared · **NOT deployed to production**

## Problem

Public signing token path may expose property PII before signature, or RPC may allow token reuse / bypass completion checks.

## Solution

Lock down RPC: token-scoped read, single-use completion, no tenant PII in pre-sign responses.

## Tests

- [ ] Invalid token → error
- [ ] Complete twice → rejected
- [ ] Post-sign reveals allowed fields only

## Rollback

Revert RPC migration; keep previous signing flow active.

## Owner actions

- [ ] Approve DB RPC migration separately from app deploy
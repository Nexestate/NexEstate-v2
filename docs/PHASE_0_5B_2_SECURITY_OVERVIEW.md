# Phase 0.5B.2 — Security Remediation Overview

This phase prepares **code and migrations** only. No production deploy, merge, Edge delete, or DB apply until explicit approval.

## PR map

| PR | Branch | Contents |
|----|--------|----------|
| **PR-A** | `phase-0.5b.2/pr-a-project-isolation` | `.cursor/rules/project-isolation.mdc`, security/removal/baseline docs |
| **PR-B** | `phase-0.5b.2/pr-b-notify-share` | Hardened `notify-share` + Vitest |
| **PR-C** | `phase-0.5b.2/pr-c-schema-baseline` | `SCHEMA_BASELINE_STATUS.md` (export BLOCKED) |
| **PR-D** | `phase-0.5b.2/pr-d-profiles-role-guard` | Migration + privilege escalation doc + SQL tests |
| **PR-E** | `phase-0.5b.2/pr-e-rpc-signing` | RPC migration + `SECURITY_RPC_REMEDIATION.md` |

Foreign Edge removal: `FOREIGN_EDGE_REMOVAL_RUNBOOK.md` — execute only after approval.

## Product boundary

NexEstate is independent. **No iCount** integration. Insytix Edge functions are removal targets only.
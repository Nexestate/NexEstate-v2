# Restore point — before Sprint C1 controlled release (PR #141)

- **UTC capture:** 2026-12-17 (pre-migration apply)
- **Project:** Nexestate's Project (`ynpdtbgmbunntckqmcaf`)
- **Organization:** `vibfmfmvkhypcwxfxulx`
- **Approved HEAD:** `94cc2ac23deeee6d8a44109c4153c206a0b01d39`
- **Production URL:** https://www.nexestate.co
- **main at capture:** `06fc0f2` (PR #140)

## Backups
- **WAL-G:** enabled
- **PITR:** disabled
- **Physical backup list:** empty/null at API check (same pattern as pre-63000)
- **Rollback preference:** surgical (disable Edge / kill switch / FE revert). Do **not** DELETE reply history or Audit on rollback.

## Business snapshot (RO)
| Item | Value |
|------|--------|
| Leases | 29 |
| Owner Principal | `e5b63eaa-…` · `viner.michael@gmail.com` · admin · count=1 |
| QA | `phase1.qa.admin@nexestate.co` · buyer · banned_until 2027-12-17 · sessions 0 · refresh 0 |
| Broker | `nexuservice@gmail.com` · broker |
| support_tickets | 1 |
| public_site_inquiries | 3 |
| Migration 63000 | yes (`20261229163000`) |
| Migration 62000 | no |
| C1 tables / 170000+171000 | not yet |

## Edge before C1
| Function | Version | Status |
|----------|---------|--------|
| notify-public-inquiry | 3 | ACTIVE |
| admin-manage-user | 1 | ACTIVE |
| admin-reply-inquiry | — | NOT_DEPLOYED |

## Constraints preserved
- PR #118 OPEN
- Video Studio OFF (`VITE_ENABLE_VIDEO_STUDIO` unset in prod)

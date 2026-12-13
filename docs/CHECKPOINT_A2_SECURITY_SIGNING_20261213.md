# Checkpoint A2 — Security + signing context + mobile wizard (in progress)

**Production (verified 2026-12-13):** GitHub Production **`223881a`** ≡ `origin/main` · bundle `https://www.nexestate.co/assets/index-CCoNu5NG.js` · markers: `מסמכים לחתימה`, `הסכמי תיווך וחתימות`, `סוג העסקה`, `WizardStepChrome`.

## Merged PRs (security + signing)

| PR | SHA | Migrations (prod) | Edge |
|----|-----|-------------------|------|
| [#113](https://github.com/Nexestate/NexEstate-v2/pull/113) ownership guard | `f78d944` | `20261227100000` | — |
| [#114](https://github.com/Nexestate/NexEstate-v2/pull/114) notify-share | `bb5cf9d` | `20261227105000` | `notify-share` deployed |
| [#115](https://github.com/Nexestate/NexEstate-v2/pull/115) invite ≠ role | `ac4cf4b` | `20261227110000` | — |
| [#116](https://github.com/Nexestate/NexEstate-v2/pull/116) signing context | `5a4ead9` | — | — |

**Production DB checks:** all three `20261227*` migrations applied; `properties_guard_ownership` trigger present; `reserve_notify_share_delivery` + grants; `claim_invites_for_user` md5 matches local; property `owner_md5` unchanged.

## Tests (last green run — ownership checkpoint)

| Suite | Result |
|-------|--------|
| `property-ownership-guard` | 8 tests |
| `notify-share-authorization` | 12 tests |
| `invite-no-global-role` + forgery | pass |
| Full localDB | 256 passed, 2 skipped |

**Local QA:** `node scripts/run-a2-localdb-regression.mjs` (exits **2** if Docker/Supabase unavailable — environment only). Full localDB: `npx playwright test -c playwright.localdb.config.ts`.

**Screenshots:** worktree `C:\Users\User\nx-wt-a2-before` @ `5a4ead9` for BEFORE; `main` + `AUDIT_PHASE=after` for AFTER. Spec: `signing-wizard-mobile.spec.ts` · widths `AUDIT_WIDTHS=320,360,390,430`.

## Vitest 182 → 177

The drop is **not lost product coverage**:

- `notify-share` unit tests were **rewritten** for the new authorize/guard model (old client-trusted-body tests removed).
- **+3 net** tests in `notifyShareLogic.test.ts` (plain email, link neutralization, template escape).
- **Replaced by** `e2e-localdb/notify-share-authorization.spec.ts` (12 scenarios) and expanded `property-ownership-guard` / `property-share-forgery` localDB specs.

Current: **Vitest 177/177** passing on `main`.

## PR #116 signing separation (released)

- Property: `?tab=signing` — **מסמכים לחתימה**, links filtered by `property_id` (+ drafts excluded).
- CRM: `/broker/agreements` — **הסכמי תיווך וחתימות**; `?property=` redirects to property tab.
- Stranger broker: no `signing_links` / `properties` rows (e2e assertion).

## Mobile signing wizard ([#117](https://github.com/Nexestate/NexEstate-v2/pull/117) — **merged** `223881a`)

- `WizardStepChrome`: compact mobile line + progress bar; desktop keeps horizontal `ProcessFlowSteps`.
- Applied to brokerage signing, **managed** and **marketing** property wizards (`footerLeading` / `ביטול` on step 0).
- Screenshots: `docs/screenshots/audit/{before,after}/signing-wizard-mobile/` — run with local Supabase + `CAPTURE_EVIDENCE=1` + `AUDIT_PHASE=before|after`.

## VAT

See [VAT_UNKNOWN_LEASES_READONLY_20261213.md](./VAT_UNKNOWN_LEASES_READONLY_20261213.md) — **29** unknown-basis leases confirmed read-only.

## Checkpoint A (#102–#106) — prior tranche (not repeated)

Documented in merged PRs [#108–#112](https://github.com/Nexestate/NexEstate-v2/pulls?q=is%3Apr+is%3Amerged): VAT UI tests, mobile nav/1440 strip, honesty landing, auth/sign polish, flat mobile cards (#109). Evidence screenshots under `docs/screenshots/audit/`.

## Next (master plan)

1. Merge mobile signing wizard PR + screenshots.
2. Global wizard audit — adopt `WizardStepChrome` on managed/marketing wizards.
3. Wave B+ P2, Wave D, Video Studio (B), SEO (C), final regression (D).
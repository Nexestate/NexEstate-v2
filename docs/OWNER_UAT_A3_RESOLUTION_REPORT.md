# Owner UAT Round 2 (Checkpoint A3) — resolution report

**Branch:** `fix/owner-uat-a3` · **Baseline QA:** Vitest 178/178 · A2 41/41 · localDB 276 passed / 0 failed / 2 skipped  
**Production:** not released on this branch until PR merge + Edge deploy (see §Release)

---

## A. Signing wizard (mobile)

| | |
|--|--|
| **Original problem** | Mobile showed full desktop step rail (misleading “7 steps” faux list), fields buried below fold, unclear navigation labels. |
| **Root cause** | Tailwind `sm:` breakpoints in Vite preview build did not match Playwright/mobile; desktop `ProcessFlowSteps` still rendered. |
| **Implementation** | `WizardStepChrome`: `useMinViewportWidth(640)` toggles mobile line «שלב X מתוך Y», `stepAction` hints, progress bar, sticky footer with RTL chevrons (`הקודם` / `המשך`). Desktop keeps `ProcessFlowSteps`. Brokerage wizard 7 steps incl. «סעיפי הסכם». |
| **Files** | `src/components/ui/WizardStepChrome.tsx`, `src/components/property/BrokerageAgreementSteps.tsx` |
| **Tests** | `e2e-localdb/signing-wizard-mobile.spec.ts`, `owner-uat-signing-mobile.spec.ts` (19/20 projects; Chromium 320–430 pass) |
| **Visual** | AFTER: `docs/screenshots/audit/after/signing-wizard-mobile/` · BEFORE (pre-A3 rail): compare `docs/screenshots/audit/before/broker/agreements-390.png` (CRM context; wizard shots at `5a4ead9` worktree — capture blocked: no `node_modules` in worktree) |
| **WebKit** | `webkit-390` failed **launch crash** (Playwright/WebKit on Windows), not assertion failure — **retry on CI/macOS or physical device (owner pending)** |
| **PWA / SW** | `registerServiceWorker` registers `/sw.js` optionally; **no prod cache-bust verification in this pass** — physical device + prod smoke pending owner |
| **Status** | **Released in PR** (app); WebKit/PWA **open P2 verification** |

---

## B. Agreement delivery

| | |
|--|--|
| **Original problem** | UI implied email «נשלח» without provider send; demo mode faked success; confusion between link creation vs delivery. |
| **Root cause** | `status=sent` without `sent_at`; demo `sendSigningLinkEmail` returned success; Resend/domain gaps on server return 502 while link still valid. |
| **Implementation** | `presentSigningLink`: emailed only if `sent_at`; manual sent → «הועבר ללקוח (לא אומת מייל)». Modal copy: link active, not auto-sent. WhatsApp = prepared text only. `sendSigningLinkEmail` demo → failure. Resend via Edge sets `sent_at`. Rate limit 60s on Edge. |
| **Files** | `src/lib/signingLinkPresentation.ts`, `CreateSigningLinkModal.tsx`, `AgreementLinkActionsMenu.tsx`, `useSigningLinks.ts`, `edgeFunctions.ts`, `supabase/functions/send-signing-link/` |
| **Tests** | `signingLinkPresentation.test.ts` · local send uses mocked/provider (no prod email) |
| **Why agreement “not sent”** | Typical: missing `RESEND_API_KEY`, unverified sender domain, or broker used copy/WhatsApp without «שלח במייל» — UI now states this explicitly. |
| **Retry** | Resend same link id (no new row); create wizard only on new agreement. |
| **Status** | **PR** + **Edge deploy** `send-signing-link` (URL allowlist, admin-only `providerDetail`) |

---

## C. Public signing screen

| | |
|--|--|
| **Original problem** | Signature pad misaligned; touch coordinates wrong on HiDPI. |
| **Root cause** | Canvas CSS size vs backing store; missing DPR / `ResizeObserver`. |
| **Implementation** | `SignaturePad` DPR scaling + resize; `SignPage` safe-area padding. |
| **Files** | `src/components/ui/SignaturePad.tsx`, `src/pages/sign/SignPage.tsx` |
| **Tests** | Synthetic flow `brokerage-localdb-flow.spec.ts` (preview PDF + sign row update); no prod signed docs touched |
| **PDF inspect** | Local Edge `generate-agreement-pdf` preview URL returned in test — **manual pixel review of signature embed optional** (P2) |
| **Status** | **PR** |

---

## D. Brokerage agreement clauses

| | |
|--|--|
| **Original problem** | No editable standard clauses per deal type before send. |
| **Implementation** | Defaults in `brokerageAgreementClauses.ts`; step 5 editor; persisted in `hidden_details.agreement_clauses`, `wizard_version: 3`; PDF renders clauses (`agreement-pdf.ts`). Legal notice: templates not legal advice. |
| **Files** | `src/lib/brokerageAgreementClauses.ts`, `BrokerageAgreementSteps.tsx`, `brokerageAgreementDraftService.ts`, `supabase/functions/_shared/agreement-pdf.ts` |
| **Tests** | Wizard e2e extra step; `brokerage-wizard-ui.spec.ts` |
| **Limitations** | Documented in `BROKERAGE_CLAUSE_LEGAL_NOTICE` — no automated legal validation |
| **Status** | **Released** (#120); **#121** fixes direct-create `hidden_details` path (post-review) |

---

## E. Signing context separation

| | |
|--|--|
| **Original problem** | Risk of CRM brokerage agreements mixed with property signing tab. |
| **Implementation** | (from #116, verified this branch) Property: «מסמכים לחתימה»; CRM: «הסכמי תיווך וחתימות»; query `?property=` redirects to property tab; RLS blocks stranger reads. |
| **Files** | `PropertySubNav`, `PropertyWorkspacePanels`, `AgreementsPage`, `navigation.ts` |
| **Tests** | `signing-context-separation.spec.ts` **pass** |
| **Status** | **Already on main (#116)**; re-verified in A3 QA |

---

## F. Reports and analytics

| | |
|--|--|
| **Original problem** | Reports felt single-property; unclear portfolio scope. |
| **Implementation** | `GlobalPortfolioBanner` when unfiltered; copy «כל הנכסים המנוהלים (N)»; drill banner to clear single-property filter; existing KPI labels distinguish contractual vs collected vs expected (period presets unchanged). |
| **Files** | `ReportsPage.tsx` |
| **Tests** | Full audit includes `broker/reports-*`; no new dedicated e2e |
| **Gaps** | Single-property account UX — uses same portfolio copy (acceptable); **owner confirm** date-range semantics subtitle |
| **Status** | **PR** |

---

## G. Documents

| | |
|--|--|
| **Original problem** | «רק חסרים» unclear. |
| **Implementation** | Label «מסמכים חסרים בלבד» in vault + property documents section (filter unchanged). |
| **Files** | `DocumentsVaultPage.tsx`, `PropertyDocumentsSection.tsx` |
| **Tests** | Audit screens `broker/documents-*` |
| **Status** | **PR** (copy); deeper empty-state polish **P2**

---

## H. Tasks

| | |
|--|--|
| **Original problem** | «קנבן» jargon; weak create CTA. |
| **Implementation** | `ViewToggle`: «לוח משימות»; primary **משימה חדשה** via `useQuickAdd('task')`; empty state action (existing task system). |
| **Files** | `Tabs.tsx`, `TasksPage.tsx` |
| **Tests** | `owner-uat-tabs-localization` + audit `tasks-*` |
| **Status** | **PR** — edit/status/priority remain existing CRM flows |

---

## Security (pre-deploy)

Independent review: **4 findings addressed in this branch**

- `generate-agreement-pdf`: requires session; broker/admin ownership check.
- Client signing tokens: server-generated (`create_broker_signing_link`); client no longer passes short token.
- RPC fallback: `get_signing_link_public_by_token`.
- `send-signing-link`: signing URL host allowlist; `providerDetail` admins only.

Deploy targets: **`ynpdtbgmbunntckqmcaf`** — `generate-agreement-pdf`, `send-signing-link` only.

---

## PR #118 (docs / VAT)

- Removes tracked raw JSON path; summary table without UUIDs; raw export gitignored.
- **Historical risk:** JSON still in git history (`516c386`, `223881a`) — report separately; no history rewrite without approval.
- **29 leases:** unchanged in prod; no bulk classification in this release.

---

## PR #119 (Video Studio)

Deferred after A3 merge; `VITE_ENABLE_VIDEO_STUDIO` stays off in prod until export QA + sample videos signed off.

---

## Physical device testing

**Pending owner UAT** on real iOS/Android installs (PWA cache, WebKit signing).
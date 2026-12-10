# Master Task — Production UAT (Dec 2026)

_Last updated: Phase 9 — Dec 10 2026_

## Production baseline

| Item | Value |
|------|--------|
| **PR #62** | `29be591` |
| **PR #63** | `4efcccc` — PDF preview, integration Edge, glossary |
| **PR #64** | Phase 6 — אבטחת אינטגרציות, 11/11 shares, E2E brokerage local |
| **PR #65** | `a31d031` — אינטגרציות, CRM, design tokens |
| **PR #66** | `ee90ed8` — Wave A KPI, lead convert modal, visual specs |
| **PR #67** | `7b6ffa4` — RPC convert, CRM workspace, visual artifacts |
| **PR #68** | `6fa26ab` — Light QA, RTL, CRM agreements, brokerage UI E2E, iCount/SUMIT UI |
| **PR #69** | `a11986a` — RTL tail, docs |
| **PR #70** | `28e5151` — Phase 9 Wave A: wizards, images, auctions |
| **PR #71** | `4f022d1` — P0 private media, auction consent, auctions KPI |
| **PR #72** | `e34b5ca` — auctions wizard, bidding gate, payment adapters, workspaces |
| **PR #73** | `83337c6` — Phase 9 closure: partial upload, unpublish media, verify scripts |
| **PR #75** | `0dbf29a` — local bootstrap, storage 18/18, gallery E2E, release readiness |
| **PR #76** | _(this branch)_ — Buyer RentDisplay fix, portfolio overview, KPI drill-down E2E |
| **Vercel Production** | `0dbf29a` — verify-production-phase9 PASS; לעדכן אחרי merge #76 |
| **Local bootstrap** | `local-db-full-bootstrap.mjs` **39/39**; media security **18/18**; auction **6/6** |
| **Vercel Production** | מאומת אחרי כל merge — ראה `PHASE9_PROGRESS_DEC2026.md` |
| **Supabase** | `ynpdtbgmbunntckqmcaf` |
| **Migrations (Phase 9)** | `20261210400000`–`20261210420000` |
| **Edge** | `save-integration-connection` (iCount/SUMIT) via `invoke-supabase-deploy.mjs` |

## Finance

| Test | Result |
|------|--------|
| `local-finance-ledger.mjs` | **54/54** |
| `local-finance-shares-rls.mjs` | **14/14** |
| `local-property-share-rls.mjs` | **11/11** |
| `local-integration-security.mjs` | **4/4** |
| `e2e-brokerage-signing-local.mjs` | draft→finalize→sign **PASS** (local) |

**Live UI smoke:** עדיין ידני — לא מספיק HTTP 200 של דף הבית.

## Phase 4 (#62) — shipped

- `can_read_property_finance` + `has_property_share` fix
- `finalizeBrokerageAgreementDraft`
- `properties.managed_meta` + dual-write
- `business_integration_connections`
- `ProcessFlowSteps` on brokerage + managed wizards

## Phase 6 — Integration security (shipped in #64)

| Item | Detail |
|------|--------|
| **Encryption** | AES-256-GCM envelope ב-Edge; מפתח: `INTEGRATION_CREDENTIALS_KEY` (Supabase Secret) |
| **Save blocked** | בלי מפתח הצפנה — **503** (אין שמירת מפתחות אמיתיים) |
| **REST** | אין SELECT ל-`credentials_encrypted` ל-`authenticated`; view עם `security_invoker` + סינון `manager_id` |
| **Audit** | `integration_connection_audit` |
| **Disconnect / rotate** | Edge actions + audit |
| **Sandbox/Prod** | Production חסום אלא אם `INTEGRATION_ALLOW_PRODUCTION=true` |

## Phase 5 (#63)

| Area | Status |
|------|--------|
| **PDF** | Preview mode (watermark, לא חתום); signed mode idempotent (`pdf_url`); עמלה + סוגי עסקה ב-PDF |
| **סטטוסים** | `presentSigningLink` + עמוד הסכמים |
| **אינטגרציות** | Edge `save-integration-connection`; view `business_integration_connections_public`; Morning sandbox test |
| **UX** | `docs/UX_GLOSSARY_HE.md` |
| **RTL** | `docs/RTL_AUDIT_DEC2026.md` — מסכים נוספים ב-backlog |
| **Design** | `StatCard` ניגודיות כהה (ערך KPI) |
| **managed_meta** | `validateManagedMeta` לפני שמירה |
| **E2E** | `e2e-localdb/brokerage-agreement-flow.spec.ts` (פתיחת אשף) |

## Vitest / Build

- **136/136** Vitest
- `tsc -b && vite build` OK

## PRs

| PR | תוכן |
|----|------|
| #62 | Phase 4 — **מוזג** |
| **#63** | Phase 5 — brokerage PDF/status, integrations Edge, docs |

## Phase 8 — Wave A (Design + Mobile + CRM convert)

| Item | Status |
|------|--------|
| **KpiSection** | גריד KPI + סינון פעיל + גלילה לתוצאות |
| **Lead convert** | בחירה לקוח קיים/חדש, `converted_client_id` אטומי |
| **Morning UI** | לא מציג «פעיל» ללא `status=connected`; בדיקה דורשת מפתחות אמיתיים |
| **Edge** | סינתטי רק `test_only` / `INTEGRATION_QA_ALLOW_SYNTHETIC_SAVE` (לוקאלי) |
| **E2E** | `crm-lead-convert.spec.ts`, `phase8-visual-core.spec.ts` |
| **מטריצה** | `docs/PHASE8_UI_MATRIX.md` |

## Phase 7 — shipped (#65)

| Item | Status |
|------|--------|
| **INTEGRATION_CREDENTIALS_KEY** | **מוגדר בפרוד** (Dashboard, Dec 10); Edge redeployed; `verify-integration-secret-config.mjs` PASS |
| **Integration QA** | `local-integration-security` 4/4; `local-integration-encrypt-roundtrip` ALL PASS; prod audit — אין שורות חיבור (טבלה ריקה) |
| **Morning UI** | `MorningIntegrationPanel` — בדיקה / שמירה מוצפנת / ניתוק / סטטוס מ-view |
| **Design tokens** | `PageSection`, `MoneyText`, `.text-amount`, `PageHeader` line-clamp, KPI filter bar id |
| **CRM** | `convertLeadToClient`, migration `converted_client_id`, activity timeline (tasks + linked leads) |
| **Integration scripts** | `set-integration-encryption-key.mjs`, `audit-integration-credentials.mjs`, `local-integration-encrypt-roundtrip.mjs` |

## Final release gate (Dec 10 — post #75)

| Gate | Result |
|------|--------|
| Buyer P0 crash | **FIXED** — `RentDisplayProvider` on `DashboardLayout`; **18/18** buyer visual |
| Broker portfolio / KPI | סקירת תיק + `?property=` + ניווט KPI; **3/3** Playwright |
| Vitest | **146/146** |
| phase8-visual-core | **196/196** (chromium + webkit, 320–1440, light/dark) |
| Admin/Landing screenshots | **9/9** `phase8-visual-admin-landing` |
| GO Marketing & AI | **GO** — see `RELEASE_READINESS_DEC2026.md` |

## נותר

- ~~הגדרת `INTEGRATION_CREDENTIALS_KEY` בפרוד~~ + roundtrip מקומי — **בוצע**; Webhooks Morning עדיין backlog
- ~~Buyer visual 18/18~~ — **בוצע** (#76)
- ~~Portfolio overview owner UAT~~ — **בוצע** (#76); אימות חוזר בפרוד אחרי deploy
- Production smoke מחובר + אימות Vercel SHA ≥ `ce623ec`
- Design System רוחבי על כל המסכים ברשימת Phase 7
- Mobile UX + צילומי מסך Playwright (ללא PII ב-Git)
- Global RTL + UX writing מעבר לתיעוד
- CRM — הסכמים, הודעות נשלחות, העדפות מלאות
- Tenant / Property workspaces
- Brokerage Playwright מלא + 6 PDF סינתטיים
- אינטגרציות Morning UI אחרי מפתח הצפנה
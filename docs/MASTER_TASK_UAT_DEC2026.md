# Master Task — Production UAT (Dec 2026)

_Last updated: Phase 6 — Dec 10 2026_

## Production baseline

| Item | Value |
|------|--------|
| **PR #62** | `29be591` |
| **PR #63** | `4efcccc` — PDF preview, integration Edge, glossary |
| **PR #64** | Phase 6 — אבטחת אינטגרציות, 11/11 shares, E2E brokerage local |
| **Vercel Production** | לאמת SHA לאחר merge #64 ב-Vercel Dashboard |
| **Supabase** | `ynpdtbgmbunntckqmcaf` |
| **Edge (Dec 10)** | `generate-agreement-pdf` (preview/signed), `save-integration-connection` |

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

## נותר

- Global RTL + UX writing רוחבי + Design System מלא
- CRM / Workspaces משמעותי
- Playwright E2E brokerage מלא (local Supabase signing schema)
- צילומי מסך לפני/אחרי (ללא PII) — לא ב-Git
- PDF דוגמה לכל סוג עסקה (סינתטי)
- אימות פיננסי חי עם משתמש אמיתי
# Master Task — Production UAT (Dec 2026)

_Last updated: Phase 5 in progress — Dec 10 2026_

## Production baseline

| Item | Value |
|------|--------|
| **PR #62 merged** | `29be591` — finance share RLS, brokerage finalize, managed_meta, RTL wizards |
| **Prior #61** | `5029193` |
| **Vercel Production** | אחרי merge #62 — לאמת SHA ב-Vercel Dashboard (מקור: `main` @ `29be591`) |
| **Supabase** | `ynpdtbgmbunntckqmcaf` |
| **Edge (Dec 10)** | `generate-agreement-pdf` (preview/signed), `save-integration-connection` |

## Finance

| Test | Result |
|------|--------|
| `local-finance-ledger.mjs` | **54/54** |
| `local-finance-shares-rls.mjs` | **14/14** |
| `local-property-share-rls.mjs` | **10/11** local (marketing insert schema); core view/edit/admin matrix **PASS** |

**Live UI smoke:** עדיין ידני — לא מספיק HTTP 200 של דף הבית.

## Phase 4 (#62) — shipped

- `can_read_property_finance` + `has_property_share` fix
- `finalizeBrokerageAgreementDraft`
- `properties.managed_meta` + dual-write
- `business_integration_connections`
- `ProcessFlowSteps` on brokerage + managed wizards

## Phase 5 (#63 WIP)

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
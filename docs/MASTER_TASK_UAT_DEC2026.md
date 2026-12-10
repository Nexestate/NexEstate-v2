# Master Task — Production UAT (Dec 2026)

_Last updated: Phase 4 slice — Dec 10 2026_

## Production baseline

| Item | Value |
|------|--------|
| **Merged PR #61** | `5029193` — VAT RPC, meters RTL/UX, brokerage draft resume |
| **Production Vercel SHA (pre-#62)** | `5029193` — [nexestate.co](https://nexestate.co) homepage **200 OK** |
| **Finance flags** | `VITE_ENABLE_FINANCE_LEDGER`, `VITE_ENABLE_LEASE_RENEWAL`, `VITE_ENABLE_LEASE_RENEWAL_ATOMIC` (owner-set on Vercel) |
| **Supabase ref** | `ynpdtbgmbunntckqmcaf` only |

## P0 — Finance (grants + VAT) — done in #60 / #61

| | |
|---|---|
| **GRANTs** | `20261210100000_finance_authenticated_grants.sql` |
| **VAT RPC** | `20261210120000_fix_finance_generate_rent_charges.sql` |
| **Ledger tests** | `local-finance-ledger.mjs` **54/54** |
| **Manual smoke** | `scripts/finance-production-smoke.mjs` — checklist + homepage; authenticated read-only UI still manual |

## Phase 4 — Finance partner permissions (#62 WIP)

| | |
|---|---|
| **Policy** | צפייה בנכס (`view` share) **≠** צפייה בכספים. קריאת מידע פיננסי רגיש: בעלים/מתווך/`is_admin` **או** שיתוף ברמת **`admin`** בלבד. |
| **DB** | `can_read_property_finance(property_id)` + תיקון `has_property_share` (רמות edit/admin/view); מדיניות SELECT על `billing_charges`, `property_meters`, `meter_readings`, `payment_receipts`. |
| **Migration** | `20261210140000_finance_share_admin_read.sql` — **הוחל בפרוד** (db push ממוקד, Dec 10). |
| **RLS tests** | `local-finance-shares-rls.mjs` **14/14** (view/edit ללא קריאת חיובים; admin שותף כן). |

## Phase 4 — Brokerage agreement flow (#62 WIP)

| Done | Pending |
|------|---------|
| אשף + CRM + טיוטה בשרת + המשך מהיסטוריה (#61) | התאמת PDF לכל סוג עסקה end-to-end |
| **`finalizeBrokerageAgreementDraft`** — עדכון אותה שורה, טוקן חי, `hidden_details` ללא `isBrokerageDraft`, idempotent retry | ארכיון טיוטה מפורש / סטטוס PDF בעמוד היסטוריה |
| אחרי יצירה: מייל, WhatsApp, העתקה, **הפקת PDF** (Edge) | Playwright E2E סינתטי מלא |

## Phase 4 — RTL (`ProcessFlowSteps`)

| מסך | סטטוס |
|-----|--------|
| מונים | ✅ (#61) |
| הסכם תיווך (אשף) | ✅ (#62) |
| אשף נכס מנוהל (יצירה/עריכה) | ✅ (#62) |
| חידוש חוזים, חתימה, קליטת שוכר, שיווק, הגדרות | 🔄 נדרש אודיט רוחבי נוסף |

## Phase 4 — `managed_meta`

| | |
|---|---|
| **מיגרציה** | `20261210150000_properties_managed_meta.sql` — עמודת JSONB + GIN; **פרוד** |
| **אפליקציה** | dual-write: `description` (מרקר legacy) + `managed_meta`; קריאה דרך `resolveManagedMeta` |
| **סטטוסים** | הפרדה תיעודית ב-`ManagedPropertyMeta` (ניהול / תפעול / שיווק); UI עדיין דורש אודיט תצוגת `rented` |

## Phase 4 — Integrations

| | |
|---|---|
| **Registry** | `providerRegistry.ts` (unchanged stages — אין `active` ללא Sandbox) |
| **Adapters** | `morningAdapter` + `registryAdapters`; בדיקת חיבור מחזירה `missing_credentials` ללא רשת |
| **DB** | `business_integration_connections` — **פרוד**; RLS לפי `manager_id` |
| **חסר** | Edge לשמירת credentials מוצפנים, webhook verification, שאר ספקים |

## בדיקות (Phase 4 slice)

- Vitest: **133/133**
- Build (`tsc -b && vite build`): OK
- `local-finance-ledger.mjs`: **54/54**
- `local-finance-shares-rls.mjs`: **14/14**
- Finance prod smoke script: homepage **200**; UI checklist לא מסומן (ידני)

## PRs

| PR | תוכן | סטטוס |
|----|------|--------|
| #60 | Finance GRANTs | מוזג `980334f` |
| #61 | VAT + meters RTL + draft resume | מוזג `5029193` |
| **#62** (target) | Finance share RLS + brokerage finalize + RTL wizards + managed_meta + Morning adapter | **פתוח / בדרך** |

## נותר ל-Phase 4–5

- Global RTL + UX Writing רוחבי (Admin, Buyer, חתימה, renewal, settings)
- Design system audit (KPI לחיצה, ניגודיות כהה, 320–1440)
- CRM / Workspaces משמעותי
- אינטגרציות: Edge credentials, iCount/SUMIT/GROW adapters
- צילומי מסך QA סינתטיים + Playwright
- עדכון Production SHA לאחר merge #62 + Vercel deploy
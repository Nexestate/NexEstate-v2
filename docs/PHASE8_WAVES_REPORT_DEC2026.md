# Phase 8 — דוח מאוחד Waves A–E (Dec 2026)

## Baseline

| פריט | ערך |
|------|-----|
| נקודת המשך | `main` @ `ee90ed8` (merge PR #66) |
| פריסת פרוד נוכחית | Vercel Production **`ee90ed8`** |
| Supabase | `ynpdtbgmbunntckqmcaf` |
| ענף עבודה | `feat/phase8-waves-abc-close` (ממתין PR) |

## PRs

| PR | תוכן מוצע | סטטוס |
|----|-----------|--------|
| #66 | Wave A ראשון (KPI, המרת ליד, Morning UX, specs) | **ממוזג** → `ee90ed8` |
| TBD | Atomic convert RPC, CRM workspace, RTL links, visual/PDF/brokerage QA, Edge guard | **בהכנה** |

## Wave A — סגירה

**פונקציונלי**

- RPC `convert_lead_to_client` — נעילת שורה, idempotency, rollback על כשל.
- `leadsService` משתמש ב-RPC בפרוד.
- מיגרציות: `20261210300000_convert_lead_to_client_rpc.sql`, `20261210310000_clients_linked_property_id.sql`.

**בדיקות (הורצו)**

- `e2e-localdb/crm-lead-convert.spec.ts` — PASS
- `scripts/local-lead-convert-concurrency.mjs` — PASS
- `scripts/verify-prod-no-integration-qa-flag.mjs` — PASS
- `e2e-localdb/phase8-visual-core.spec.ts` — 35× Chromium + 35× WebKit (dark)

**אבטחה אינטגרציות**

- `INTEGRATION_QA_ALLOW_SYNTHETIC_SAVE` לא בפרוד; Edge מאפשר synthetic save רק `localhost` + flag.

## Wave B — RTL + UX Writing

- רכיבים: `DirectionalChevron`, `ForwardLinkText`.
- עדכונים: `ManagedPropertyCreateWizard`, `TenantCrmTable`, `Home`, `PropertyWorkspacePanels`.
- מסמכי מקור: `RTL_AUDIT_DEC2026.md`, `UX_GLOSSARY_HE.md` — המשך backlog מפורט במטריצה.

## Wave C — CRM + Workspaces

- `CrmClientWorkspacePanel` + שילוב ב-`CrmDetailModal` (לקוח).
- פעילות אמיתית דרך `crmActivityService` (ללא mock בפרוד).

## Wave D — Brokerage

- `scripts/e2e-brokerage-signing-local.mjs` — PASS
- `e2e-localdb/brokerage-localdb-flow.spec.ts` — PDF preview + חתימה סינתטית
- `scripts/generate-brokerage-pdf-samples.mjs` — 6 קבצי PDF ב-`docs/screenshots/phase8/pdf-samples/`

## Wave E — Integrations

- Morning: חיבור מוצפן + בדיקת Sandbox; badge «מחובר» רק `status=connected`.
- ספקי תשלום/חשבונאות נוספים: registry + UI «בקרוב»; **לא** מסומנים מחוברים ללא adapter ואימות.

## QA ויזואלי

ראו `docs/PHASE8_UI_MATRIX.md`. צילומים: `docs/screenshots/phase8/`.

## חסימות / המשך

1. הרצת מלאה של `phase8-visual-core` עם **light** (70×2 דפדפנים) — spec מעודכן, דורש זמן CI מקומי.
2. Wave B מלא — Buyer/Admin/Landing חצים טקסטואליים.
3. Wave C — Tenant/Unit workspace עם `PageSection` / `KpiSection` בכל הטאבים.
4. Wave E — adapters + webhooks ל-iCount/SUMIT/GROW/… (ללא תשלומים אמיתיים).
5. מיגרציה `20261210310000` — להחיל בפרוד אם עמודה חסרה (idempotent); **לא** `db push` גורף.

## מדיניות שנשמרה

- אין push ישיר ל-`main`.
- אין Supabase נוסף.
- אין שינוי נתונים עסקיים קיימים ב-QA.
- `FUTURE_MARKETING_AI_ROADMAP.md` — לא הוחל.
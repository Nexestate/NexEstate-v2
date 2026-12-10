# Phase 8 — מטריצת מסכים (בדיקות שחרור)

**פרודקשן (לפני PR נוסף):** `ee90ed8` (#66) — אומת ב-GitHub Deployments → Vercel Production.

**סביבת בדיקה מקומית:** Supabase `127.0.0.1:54421`, Playwright preview `localhost:4174`.

| מסך | Wave | Desktop | Mobile (320–430) | Tablet (768) | Wide (1024–1440) | Chromium | WebKit | Dark | Light | צילום (דוגמה) | בדיקות אוטומטיות |
|-----|------|---------|------------------|--------------|------------------|----------|--------|------|-------|---------------|------------------|
| לוח בקרה `/broker` | A | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (spec) | `dashboard-390-chromium-dark.png` | `phase8-visual-core` |
| לידים `/broker/leads` | A/C | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (spec) | `crm-leads-390-chromium-dark.png` | `crm-lead-convert`, visual |
| נכסים מנוהלים (רשימה) | A/C | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (spec) | `property-workspace-list-768-chromium-dark.png` | visual |
| הסכמים `/broker/agreements` | D | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (spec) | `agreements-1024-chromium-dark.png` | `brokerage-localdb-flow` |
| הגדרות `/broker/settings` | A/E | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (spec) | `settings-430-chromium-dark.png` | `verify-prod-no-integration-qa-flag` |
| Workspace לקוח (מודל CRM) | C | build ✓ | — | — | — | — | — | ✓ | — | manual | `CrmClientWorkspacePanel` |
| PDF תיווך (6 סוגים) | D | N/A | N/A | N/A | N/A | — | — | — | — | `pdf-samples/brokerage-*-synthetic.pdf` | `generate-brokerage-pdf-samples.mjs` |

## Wave A — סטטוס

| בדיקה | תוצאה |
|-------|--------|
| Vercel Production SHA | `ee90ed8` |
| `crm-lead-convert.spec.ts` | **PASS** |
| `local-lead-convert-concurrency.mjs` | **PASS** (RPC `FOR UPDATE`, idempotent) |
| `verify-prod-no-integration-qa-flag.mjs` | **PASS** |
| Edge `save-integration-connection` synthetic guard | localhost + flag בלבד; פרוד ללא `INTEGRATION_QA_ALLOW_SYNTHETIC_SAVE` |

## Wave B — סטטוס (חלקי)

- `DirectionalChevron`, `ForwardLinkText` — דשבורד מתווך, פאנלי נכס, אשף נכס מנוהל, עימוד טבלת שוכרים.
- Backlog: לנדינג, Buyer/Admin «←» טקסטואלי, מודלים נוספים — ראו `RTL_AUDIT_DEC2026.md`.

## Wave C — סטטוס (חלקי)

- `CrmClientWorkspacePanel`: סקירה, העדפות, לידים מקושרים, פעילות, משימות; `PageSection`, `MoneyText`.
- Backlog: העמקת workspace שוכר/יחידה, KPI אדמין/קונה.

## Wave D — סטטוס

| בדיקה | תוצאה |
|-------|--------|
| `e2e-brokerage-signing-local.mjs` | **PASS** |
| `brokerage-localdb-flow.spec.ts` | מיועד ב-CI מקומי |
| 6 PDF סינתטיים | **PASS** (~7KB preview כל אחד) |

## Wave E — סטטוס

| ספק | UI | אימות חיבור | הערה |
|-----|-----|-------------|------|
| Morning | `MorningIntegrationPanel` | OAuth Sandbox אמיתי בלבד ל«מחובר» | `mock_local` registry |
| iCount, SUMIT, GROW, Cardcom, PayPlus, Tranzila | כרטיס ב-`IntegrationsHub` | **אין** — `coming_soon` / ללא adapter | אין סליקה/תשלום אמיתי ב-QA |

## צילומי מסך

נתיב: `docs/screenshots/phase8/` — 35×2 דפדפנים (dark); light מתווסף ב-spec המעודכן (`*-light.png` לאחר הרצה מלאה).

**בדיקה ויזואלית (דגימה):** דשבורד 390px — RTL תקין, ניווט תחתון, KPI ו«סקירת תיק» ללא גלילה אופקית; לידים — `KpiSection` ופילטרים קריאים במובייל.
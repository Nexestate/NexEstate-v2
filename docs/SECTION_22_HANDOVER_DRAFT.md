# דוח מסירה — סעיף 22 (טיוטה, לא סיום)

**עודכן:** 2026-12-07 · **סטטוס:** Master Task **בביצוע** — לא לסמן כהושלם.

## 1. Baseline פרודקשן

| שדה | ערך |
|-----|-----|
| Repo | Nexestate/NexEstate-v2 |
| `main` (GitHub) | `d2b7d72` (PR #29) · PR #30 KPI מלא (branch) |
| Production | https://www.nexestate.co |
| Supabase ref | `ynpdtbgmbunntckqmcaf` |

## 2. פרסומים לפרודקשן (ממוזגים)

| PR | תיאור | Merge SHA |
|----|--------|-----------|
| #10 | מע״מ גלובלי | `0a0c3c7` |
| #11 | CRM שוכרים + UI contrast | `834ad10` |
| #12 | דשבורד BI, workspace שוכר, כרטיסי נכס | `4a8d3e1` |
| #13 | ניווט, ErrorBoundary, דוחות/תשלומים | `0815165` |
| #14 | יחידות KPI + כרטיסים | `ac1e78d` |
| #15 | חוזים, כספת, hero | `d60ecba` |
| #16 | מטריקות + UI QA | `0ece2db` |
| — | vitest/config CI | `afafcbe` |
| #17 | StickyWorkspaceNav + הדר קומפקטי | `366fa04` |
| #18 | BrokerHome + renewal + lazy routes | `f70a161` |
| #19 | Nested sticky + renewal policy | `a3eaa26` |
| #20 | ניווט נכס — חוזים בלשונית ראשית; גייט חידוש | `8445e27` |
| #21 | **Draft** RPC migration (לא לפרוד) | `894f5ac` |
| #22 | Code-split broker routes (~809KB main) | `0638366` |
| #23 | IA ניווט גלובלי/נכס | `1476329` |
| #24 | BrokerWorkspaceShell + Playwright QA | `3b06ede` |
| #25 | CRM shell (לידים/משימות) | `7fda9c2` |
| #26 | Property-centric IA | `4cdf2e5` |
| #27 | Marketing `featured` intent + QA | `4557e73` |
| #29 | Sidebar subtree, דוחות, KPI יחידות, טיוטת פרסום (QA) | `d2b7d72` |
| #30 | KPI לחיצים — שוכרים, חוזים, תשלומים, משימות, מסמכים, הסכמים | (בתור) |
| Draft | `marketing_listings` schema | PR נפרד — לא לפרוד |

### פירוט PR #12

- `brokerDashboardInsights.ts` — הכנסה לפי נכס, חוזים לסיום, תשלומים פתוחים.
- `BrokerHome` — KPI מורחב, גרפים ורשימות תשלומים/חוזים.
- `TenantDetailWorkspace` — לשוניות שוכר (סקירה, חוזים, תשלומים, מסמכים, הערות).
- `ManagedPropertyCard` + `PropertiesPage` — כרטיסים/טבלה.
- `IncomeByPropertyChart`, `StatCard` subtitle.
- `EntityDetailModal` — שימוש ב-workspace שוכר.

## 3. Smoke ובדיקות

ראה `docs/PRODUCTION_SMOKE_PR11-14.md`.

| אזור | תוצאה |
|------|--------|
| אתר ציבורי + login | PASS (ללא auth) |
| דשבורד מלא / ניווט נכס (תפריט אחד דביק) | **NOT TESTED** |
| VAT Vitest | PASS (מקומי) |
| VAT ידני 1/10/24 | **NOT TESTED** |

## 4. PRs פתוחים / בתור

| PR | סטטוס |
|----|--------|
| #15 (בהכנה) | חוזים, כספת מסמכים, DS, property hero |
| #3–#7 אבטחה | ראה `docs/SECURITY_DEPLOY_PLAN_PR3-7.md` |

## 5. משימות Master — סטטוס כנה

| תחום | סטטוס |
|------|--------|
| דשבורד ראשי BI | **חלקי** (#12, #13) |
| נכסים + workspace | **חלקי** (#12, #15 hero) |
| שוכר + לשוניות | **חלקי** (#12) |
| חוזים ייעודי + חידוש | **בפריסה #15** |
| פיננסי/דוחות | **חלקי** |
| כספת מסמכים | **בפריסה #15** (UI) |
| חתימות | **חלקי** (Agreements) |
| CRM | **חלקי** |
| Admin/Buyer | **לא התחיל** |
| Design System מלא | **התחלה** (`DESIGN_SYSTEM.md`, sidebar) |
| מובייל / Light-Dark | **חלקי** |
| ביצועים | **לא** (chunk גדול) |
| אתר ציבורי | **לא** |
| QA מלא | **לא** |

## 6. חסימות / אישור בעלים

- Migrations / RLS / Edge / Storage prod
- MCP audit שוכרים כפולים
- Smoke דשבורד בפרוד עם משתמש אמיתי

## 7. צילומי מסך

| קובץ | תיאור |
|------|--------|
| `prod-smoke-landing.png` | login פרוד (אין דשבורד) |

**לפני/אחרי דשבורד:** נדרשות בדיקות מחוברות — חסר.
# דוח מסירה — סעיף 22 (טיוטה, לא סיום)

**עודכן:** 2026-12-09 (Wave 1) · **סטטוס:** Master Task **בביצוע** — לא לסמן כהושלם.

## 1. Baseline פרודקשן

| שדה | ערך |
|-----|-----|
| Repo | Nexestate/NexEstate-v2 |
| `main` (GitHub) | **`1371a2a`** · #48 merged (mock שוכרים) · #47/#46 בפרוד |
| Production DEPLOYED | GitHub env `Production` @ **`1371a2a`** (2026-12-09T08:50:45Z) |
| Production | https://www.nexestate.co |
| Supabase ref | `ynpdtbgmbunntckqmcaf` (MCP קריאה בלבד) |
| Staging בענן | **לא מאושר** — פיתוח: Local Stack + Preview |
| אינטגרציה | #35 harness 503 · #37 @ `35e8a9f` · #28 `40503b6` full flow · #21 `35ce9bc` RPC+UI scaffold |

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
| #30 | KPI לחיצים — שוכרים, חוזים, תשלומים, משימות, מסמכים, הסכמים | `c515aba` |
| #31 | השלמת KPI (לידים, משימות, תחזוקה), demo רב-נכס, Playwright מטריצה | (בתור) |
| Draft | PR #28 `marketing_listings` + service + RLS | `fa6ffa7` — לא לפרוד |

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
| `test-results/` (Playwright) | כשלונות + `property-centric-qa` screenshots על כל פרויקט viewport |

**לפני/אחרי דשבורד:** נדרשות בדיקות מחוברות — חסר.

## 8. סבב 2026-12-08 (PR #31 / #28 Draft)

**הושלם בפועל**

- KPI: לידים (`leadStatus`, contacted), משימות `not_done` (גלובלי + נכס), הסכמים `signed`, תחזוקה → `unitStatus=maintenance`, Home חוזים לטיפול נפרד
- Demo: נכס מנוהל שני `prop-3` מתכת 34
- Playwright: 6 פרויקטי viewport, `kpi-and-filters` + `responsive-shell`, Vitest 76
- PR #28 Draft @ `fa6ffa7`: `marketingListingsService`, RLS טיוטה, בדיקות שירות (ללא מיגרציה בפרוד)
- מסמכי אישור פריסה אבטחה: `docs/security-deployment/PR3|5|6|7-*.md`
- `docs/KPI_INTERACTIVE_AUDIT.md`, `docs/PERFORMANCE_BUNDLE_BASELINE_DEC2026.md`

**מוכן לאישור**

- מיזוג PR #31 לאחר CI
- בדיקת מיגרציה #28 בסביבה מבודדת

**חסום**

- פריסת אבטחה #3–#7, מיגרציה #28/#21 בפרוד ללא אישור מפורש
- Design System מלא, CRM/Admin/Buyer נתונים אמיתיים, chart code-split

## 9. סבב 2026-12-09 — בעל מערכת (8 נקודות)

| # | נושא | ממצא | שורש | פתרון בקוד | בדיקות | PR / פריסה | חסר |
|---|------|------|------|------------|--------|------------|-----|
| 1 | הודעות לשוכרים | לא מומש | אין מודול | — | — | PR עתידי | תבניות, ערוצים, RLS |
| 2 | שיתוף כרטיס שוכר | לא מומש | אין שיתוף מבוקר | — | — | PR עתידי | PDF / קישור מאובטח |
| 3 | חידוש הסכם דיגיטלי | חלקי | #21 RPC/local PASS | המשך חתימות+כספת | Playwright local | `prep/lease-renewal-ui-rpc` Draft | E2E חתימה מלא |
| 4 | תפריט צד מובייל | רצועה גלויה | רוחב 16rem ≠ 17.5rem + transform | drawer 17.5rem, opacity | Playwright mobile-390 **PASS** | `fix/p0-…` ממתין | WebKit CI |
| 5 | כותרות מובייל | נחתכות | `truncate` בהדר | `line-clamp-2` | ידני/Playwright | אותו PR | צילומי before/after |
| 6 | מע״מ לפי הקשר | בכל עמוד | `showRentVatToggle` גלובלי | `PageHeaderContext.showRentVat` | vitest/build PASS | אותו PR | מסכי buyer/admin |
| 7 | סוגי נכס / נראות | חסר mixed-use | ENUM חלקי ב-UI | labels + טופס מנוהל | build PASS | אותו PR | מיגרציה ENUM אם נדרש |
| 8 | פרסום בניין בטעות | מופיע בשיווק | `featured` על נכס שלם | guard + אישור + הסרה; חיפוש ציבורי | vitest marketingGuard | אותו PR + **#46 מוזג** `a7ba28a` | #28 יחידות; audit DB |

**PR #46:** מוזג ל-`main` @ `a7ba28a` · Vercel PASS · Vitest/Playwright מקומי לפני מיזוג.

**#34–#37:** ללא שינוי מסבב קודם — #34 GO מבוקר בלבד; #37 ממתין אחרי #46; לא נפרס תשתית.

**פעולות לבעלים:** אימות גיבוי לפני מיגרציה #34; SQL read-only למודעות `featured` בפרוד; אישור מיזוג/פריסת PR hotfix P0.
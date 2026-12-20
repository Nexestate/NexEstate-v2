# גל 11 — משטחי עיצוב (השראת Bspace)

## מטרה

שדרוג הדרגתי של ממשק הברוקר — מבנה, היררכיה וחוויית עבודה — ללא החלפת לוגו/מיתוג רשמי.

## PR #198 (ראשון)

| רכיב | שינוי |
|------|--------|
| `theme.css` | `surface-bspace-card`, `kpi-card-bspace`, `workspace-page-header` |
| `StatCard` / `BrokerDashboardHero` | משטחי KPI ודשבורד |
| `BrokerWorkspaceShell` | מסגרת workspace אחידה |
| `WorkspacePageHeader` | כותרת דו-שפתית (עברית + שורת EN אופציונלית) + KPI rail |

## המשך (גל 11–12)

הטמעת `WorkspacePageHeader` בדפים: נכסים, יחידות, שוכרים, כספים, תחזוקה, התראות, מרכז פעולות.

צילומי before/after — אחרי הטמעה ב-3+ מסכים מרכזיים.
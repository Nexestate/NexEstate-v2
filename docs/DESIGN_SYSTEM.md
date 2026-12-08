# NexEstate Design System (v1)

מקור טוקנים: `src/theme.css` · גופנים: Assistant / Heebo · כיוון: RTL · ברירת מחדל: Dark-first.

## צבעים

| תפקיד | ערך |
|--------|-----|
| Primary | `#3b82f6` |
| Success | `#14b8a6` / `#10b981` ב־UI |
| Warning | `#f59e0b` |
| Destructive | `#ef4444` |
| Accent | `#8b5cf6` (גרפים / יחידות) |

משתני `--theme-*` ב־`:root` (בהיר) ו־`html.dark` (כהה). קישורים: `--theme-link` + מחלקה `.text-link`.

## מדדים עסקיים (מקור אמת)

ראה `src/lib/brokerMetrics.ts`:

- **שוכרים ב-KPI:** `countUniqueTenantsWithActiveLease` (לא ספירת רשומות CRM בלבד).
- **חוזים לטיפול:** `leasesRequiringAttention` (±90 יום, כולל פגי תוקף עם `is_active`).

## טיפוגרפיה (מחלקות)

- `.text-display` — ברכת Header
- `.text-page-title` — כותרת עמוד
- `.text-section-title` — כותרת אזור
- `.text-value` — KPI
- `.text-meta` — משני / הסבר

## משטחים

- `.workspace-frame` — מסגרת תוכן דשבורד
- `.dashboard-section` — אזור תוכן מוקף (כרטיס רך)
- `.elevation-card` — טבלאות וכרטיסים
- `.glass-card` — מודלים / פאנלים צפים
- `.skeleton-shimmer` — טעינה

## רכיבי מערכת

| רכיב | נתיב |
|------|------|
| Button, Card, Input, Badge | `src/components/ui/` |
| StatCard | `src/components/dashboard/StatCard.tsx` — תומך `to` / `onClick`, affordance לחיץ (hover/focus/«לחץ לפרטים») |
| BrokerDashboardHero / AttentionStrip | `src/components/dashboard/` |
| ThemeToggle | `src/components/ui/ThemeToggle.tsx` — בהיר/כהה בהדר + הגדרות |
| Table | `src/components/ui/Table.tsx` |
| PageHeader | `src/components/ui/PageHeader.tsx` |
| ErrorBoundary | `src/components/ui/ErrorBoundary.tsx` |
| Tabs / FilterBar | `src/components/ui/` |
| StickyWorkspaceNav | `src/components/ui/StickyWorkspaceNav.tsx` — לשוניות וניווט פנימי דביק |
| PropertySubNav | `src/components/broker/PropertySubNav.tsx` — נכס (סקירה / יחידות / …) |

## ניווט דביק (Sticky)

- **`StickyWorkspaceNav`**: בתחילת העמוד במקום טבעי; בגלילת `<main>` נשאר `sticky top-0` מתחת להדר הראשי (`z-30` מול `z-40` בהדר).
- **וריאנטים:** `page` (ברירת מחדל, bleed לרוחב התוכן) · `embedded` (מודלים / `data-modal-scroll`).
- **מובייל:** גלילה אופקית של הלשוניות בלבד (`overflow-x-auto`, הסתרת scrollbar).
- **`Tabs`**: עוטף את `StickyWorkspaceNav` — כל מסך עם לשוניות מקבל התנהגות אחידה.
- **מדיניות דביקות:** רק ניווט ראשי של workspace (למשל `PropertySubNav`) — `sticky` ברירת מחדל. `Tabs` / סינונים — **לא** דביקים (`sticky=false`).
- **`BrokerWorkspaceShell`:** שלד אחיד למסכי ניהול — KPI, חיפוש, סינון, כרטיס/טבלה, empty/loading/error. שימוש ב־`ManagedUnitsSection`, `PropertyTenantsSection`, `ManagedPaymentsSection`, `LeasesPage`.
- **נכס מנוהל:** סקירה | יחידות | שוכרים | חוזים | תחזוקה | פעילות — ללא תפריט משני שוכרים/חוזים.
- **לשונית פעילה בנכס**: `resolveActive` + `isPropertySubNavActive` (לא `NavLink` ברירת מחדל — מונע כמה לשוניות כחולות ב-`?tab=`).
- **כותרת גלובלית:** `useSetPageHeader(title)` — ללא משפט קבוע מתחת; תת-כותרת רק אם מועברת במפורש.

## דפוסי עמוד

1. כותרת ב־Header הגלובלי (`useSetPageHeader`) + פעולות בשורת העמוד
2. `StatCardGrid` ל־KPI
3. `FilterBar` + סינונים
4. תוכן: כרטיסים **או** `Table`
5. `EmptyState` / `PageLoader` / `ErrorBoundary`

## מובייל

- `MobileBottomNav` + תפריט «עוד»
- padding תחתון `pb-28` בתוכן ראשי
- כרטיסים במקום טבלאות מתחת `md`
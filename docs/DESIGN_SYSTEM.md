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
| StatCard | `src/components/dashboard/StatCard.tsx` |
| Table | `src/components/ui/Table.tsx` |
| PageHeader | `src/components/ui/PageHeader.tsx` |
| ErrorBoundary | `src/components/ui/ErrorBoundary.tsx` |
| Tabs / FilterBar | `src/components/ui/` |

## דפוסי עמוד

1. `PageHeader` + פעולה ראשית
2. `StatCardGrid` ל־KPI
3. `FilterBar` + סינונים
4. תוכן: כרטיסים **או** `Table`
5. `EmptyState` / `PageLoader` / `ErrorBoundary`

## מובייל

- `MobileBottomNav` + תפריט «עוד»
- padding תחתון `pb-28` בתוכן ראשי
- כרטיסים במקום טבלאות מתחת `md`
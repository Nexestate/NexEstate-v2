# Phase 8 — מטריצת מסכים (שחרור)

**Production:** `6fa26ab` (#68) · Supabase `ynpdtbgmbunntckqmcaf`

## כיסוי ויזואלי (Playwright מקומי)

| מסך | נתיב | Dark Ch+Wk | Light Ch+Wk | הערות |
|-----|------|------------|-------------|--------|
| לוח בקרה | `/broker` | 7×2 ✓ | 7×2 ✓ | `dashboard-*` |
| לידים | `/broker/leads` | 7×2 ✓ | 7×2 ✓ | KpiSection |
| נכסים מנוהלים | `/broker/properties` | 7×2 ✓ | 7×2 ✓ | |
| הסכמים | `/broker/agreements` | 7×2 ✓ | 7×2 ✓ | |
| הגדרות | `/broker/settings` | 7×2 ✓ | 7×2 ✓ | אינטגרציות |
| משימות | `/broker/tasks` | — | 7×1 ✓ | Light Chromium בלבד ב-#68 |
| דוחות | `/broker/reports` | — | 7×1 ✓ | |
| קונה — דשבורד | `/buyer` | — | spec | `phase8-visual-buyer.spec.ts` |
| אדמין / לנדינג | — | backlog | backlog | |

רוחבים: 320, 360, 390, 430, 768, 1024, 1440. צילומים: `docs/screenshots/phase8/`.

## בדיקות פונקציונליות

| בדיקה | סטטוס |
|--------|--------|
| `crm-lead-convert.spec.ts` | PASS |
| `brokerage-wizard-ui.spec.ts` | PASS |
| `brokerage-localdb-flow.spec.ts` | PASS |
| `local-lead-convert-concurrency.mjs` | PASS |
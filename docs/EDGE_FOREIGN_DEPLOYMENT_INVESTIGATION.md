# חקירה היסטורית: `admin-api` ו-`icount-webhook` בפרויקט NexEstate

**סטטוס:** חקירה הושלמה · **הסרה בוצעה ידנית** 5.12.2026 (Dashboard NexEstate בלבד)  
**Project ref:** `ynpdtbgmbunntckqmcaf`

## סיכום מנהלים

| שאלה | ממצא |
|------|------|
| פריסה שגויה או אינטגרציה מתוכננת ל-NexEstate? | **VERIFIED: פריסה שגויה / זליגת Insytix** — לא אינטגרציה NexEstate פעילה |
| רמת ביטחון | P0 — קוד זר + endpoints; **ללא** secrets iCount מוגדרים; **ללא** סכימת Insytix ב-DB |

## ציר זמן (מטא-דאטה Supabase + מסמכי repo)

| תאריך (UTC) | אירוע |
|-------------|--------|
| **2026-08-23 ~07:10** | `notify-share` נוצר — **קוד NexEstate** (קיים ב-repo) |
| **2026-08-23 ~12:53** | `icount-webhook` נוצר — קוד Insytix (subscriptions, plan types ל-SaaS אתרים) |
| **2026-08-23 ~13:33** | `admin-api` נוצר — קוד Insytix (`sites`, `events`, מיילי share/transfer) |
| **2026-08-24 ~07:31** | `admin-api` עודכן (גרסה 3) |
| **2026-08-23** | Custom Secrets `RESEND_*`, `APP_URL` עודכנו (Dashboard — אימות ידני) |
| **2026-09-02** | Commit `86418e2` — Payment Hub ב-repo: `payment-webhook`, `issue-invoice` (**לא** `icount-webhook`) |
| **2026-10-10** | Phase 1: `admin-import-deals` נפרס ל-NexEstate; מסמך מציין ש-`icount-webhook` ו-`admin-api` **נשארו ללא מגע** (כבר היו בפרויקט) |

**מסקנה זמנית:** אצווה פריסה ב-**23.8.2026** — NexEstate (`notify-share`) יחד עם שתי פונקציות Insytix באותו פרויקט Supabase, כנראה **CLI/dashboard עם יעד שגוי** או deploy של bundle מפרויקט Insytix.

## ראיות — לא אינטגרציה NexEstate מתוכננת

1. **Git `NexEstate-v2`:** אין תיקיות `supabase/functions/admin-api` או `icount-webhook`; אין אזכור ב-`supabase/config.toml`.
2. **Frontend:** אין קריאות ל-slugs אלו; iCount ב-`domain.ts` הוא **vendor עתידי** ל-Payment Hub — לא ה-webhook של Insytix.
3. **DB פרוד:** אין `sites`, `subscriptions`, `payment_logs`, `events` (Insytix).
4. **Secrets (Dashboard):** רק Resend + `APP_URL` — **אין** `ICOUNT_*` (אומת ידנית 5.12.2026).
5. **קוד Insytix בפרוד:** ברירות מחדל `Insytix <noreply@insytix.co>`, `developer@insytix.co`, מסלולי `/accept-share`, טבלת `sites`.
6. **נתיב NexEstate חלופי:** repo כולל `payment-webhook` + `issue-invoice` — **לא** deployed לפרוד (404 בבדיקות Phase 0).

## ראיות — לא "העתקה מכוונת" של מוצר שלם

- אין טבלאות/מיגרציות Insytix ב-NexEstate.
- אין secrets iCount → webhook לא הושלם כאינטגרציה גם אם נפרס.
- Phase 1 מתעדים את הפונקציות הזרות כקיימות מראש, לא כחלק מ-scope NexEstate.

## תרחיש סביר (POTENTIAL, לא ניתן להוכיח ללא לוגי deploy)

מפתח/CLI עם הרשאה ל-`ynpdtbgmbunntckqmcaf` פרס bundle Edge מ-workspace Insytix (או `supabase functions deploy` מ-repo שגוי) באותו יום שבו הוגדרו Resend secrets ו-`notify-share` ל-NexEstate. תיעוד org מציין היסטורית בלבול MCP/CLI בין Insytix ל-NexEstate (`NEXESTATE_ACCOUNT_AND_AUTH_RECOVERY.md`, `NEXESTATE_AUDIT_FINDINGS.json` ACC-001).

## מה נשאר BLOCKED

- מי ביצע deploy (לוג Dashboard / audit trail Supabase) — לא נשלף בסשן זה.
- האם iCount חיצוני שולח ל-URL NexEstate — עדיין דורש בדיקה ידנית ב-iCount **מחוץ** ל-NexEstate (לא לשנות שם כלום).

## ניקוי — אומת 5.12.2026

| פעולה | מצב |
|--------|-----|
| מחיקת `admin-api` | **בוצע** — probe: **404** |
| מחיקת `icount-webhook` | **בוצע** — probe: **404** |
| Custom Secrets | **ללא שינוי** (`RESEND_*`, `APP_URL`) |
| גיבוי מקומי | `.phase0-audit/edge-functions-backup/` (מחוץ ל-Git) |

אימות READ-ONLY: `docs/PHASE_0_5B_4_POST_REMOVAL_VERIFICATION.md`.
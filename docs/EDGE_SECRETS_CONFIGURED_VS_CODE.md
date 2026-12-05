# Edge Functions — Secrets בפועל לעומת משתנים בקוד

**Project ref:** `ynpdtbgmbunntckqmcaf` · **אומת ידנית ב-Dashboard:** 5 בדצמבר 2026 (Adwrks)

## Custom Secrets המוגדרים בפרויקט NexEstate

| Secret | עודכן לאחרונה (Dashboard) |
|--------|---------------------------|
| `RESEND_API_KEY` | 23 באוגוסט 2026 |
| `RESEND_FROM_EMAIL` | 23 באוגוסט 2026 |
| `APP_URL` | 23 באוגוסט 2026 |

**אין** `ICOUNT_*` · **אין** `DEVELOPER_EMAILS` · **אין** `SITE_URL` / `NEXT_PUBLIC_SITE_URL` כ-Custom Secrets.

> Supabase מספק אוטומטית ל-Edge (לא ברשימת Custom Secrets): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

## משתני סביבה שמוזכרים בקוד — אך לא כ-Custom Secret

### פונקציות NexEstate (ב-repo)

| משתנה | איפה | סטטוס בפרוד |
|--------|------|-------------|
| `RESEND_API_KEY` | `_shared/resend.ts` | **מוגדר** |
| `RESEND_FROM_EMAIL` | `_shared/resend.ts` | **מוגדר** |
| `APP_URL` | `_shared/resend.ts` (`appBaseUrl`) | **מוגדר** |
| `SUPABASE_*` | `_shared/supabase-admin.ts` | **מוזן אוטומטית** |

### פונקציות Insytix (רק בפרוד — לא ב-repo)

| משתנה | בקוד (גיבוי פרוד) | Custom Secret? |
|--------|-------------------|----------------|
| `ICOUNT_WEBHOOK_SECRET` | `icount-webhook` | **לא** — אימות webhook לא פעיל |
| `ICOUNT_API_TOKEN`, `ICOUNT_COMPANY_ID`, `ICOUNT_USER_ID` | `_shared/icount.ts` | **לא** |
| `DEVELOPER_EMAILS` | `_shared/admin.ts` | **לא** — נופל לרשימת default כולל `developer@insytix.co` |
| `NEXT_PUBLIC_SITE_URL`, `SITE_URL` | invite-mail Insytix | **לא** — נופל ל-`origin` / localhost |

## מסקנה לדוחות קודמים

- דוחות 0.5A–0.5B שציינו "הסרת secrets זרים" **לא** רלוונטיים כיום לרשימת Custom Secrets — **אין מה להסיר** מ-beyond מחיקת הפונקציות עצמן.
- סיכון `icount-webhook`: **לא** מ-missing secret ב-Dashboard (הסוד לא הוגדר מעולם); הסיכון הוא endpoint ציבורי + service role בקוד.

## מדיניות עתידית

לפני מחיקת `admin-api` / `icount-webhook`: **אין** שלב נפרד של ניקוי Custom Secrets עבור `ICOUNT_*` (לא קיימים). שמור `RESEND_*` ו-`APP_URL` ל-`notify-share` / מייל NexEstate.
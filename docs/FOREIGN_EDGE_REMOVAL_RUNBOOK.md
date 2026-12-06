# הסרת Edge Functions זרות — NexEstate בלבד

**סטטוס:** **הושלם** (מחיקה ידנית 5.12.2026) · אימות: `PHASE_0_5B_4_POST_REMOVAL_VERIFICATION.md`  
**Project ref (חובה לאמת):** `ynpdtbgmbunntckqmcaf`  
**Production:** https://nexestate.co

## פונקציות להסרה

| Slug | מקור | `verify_jwt` | סיכון |
|------|------|--------------|--------|
| `admin-api` | Insytix | true | service role על פרויקט NexEstate; לוגיקה לטבלאות שלא קיימות |
| `icount-webhook` | Insytix | **false** | webhook ציבורי; `auth.admin.listUsers`; כתיבה ל-`subscriptions` / `payment_logs` |

## אימותים שבוצעו (READ-ONLY)

- **Project ref:** `get_project_url` → `https://ynpdtbgmbunntckqmcaf.supabase.co` ✓
- **קריאות מ-`src/`:** אין ל-`admin-api` / `icount-webhook` ✓
- **RPC/triggers:** אין תלות DB בפונקציות אלו ✓
- **טבלאות Insytix בפרוד:** `subscriptions`, `sites`, `events`, `payment_logs` — **לא קיימות** ✓

## גיבוי מקומי (שחזור)

מיקום (מחוץ ל-commit): `.phase0-audit/edge-functions-backup/`

| קובץ | תוכן |
|------|------|
| `MANIFEST.json` | גרסאות, `ezbr_sha256`, IDs |
| `admin-api.prod.json` + `admin-api-index.ts` | ייצוא פרוד מלא |
| `icount-webhook.prod.json` + `icount-webhook-index.ts` | ייצוא פרוד + `_shared` משוקף ב-JSON |
| `notify-share-repo-index.ts` / `admin-import-deals-repo-index.ts` | השוואה ל-NexEstate |

**אין** לפרוס מחדש קוד Insytix כ-rollback שגרתי. שחזור חירום רק לארכיון מקומי + פריסה מבוקרת באישור.

## סיכון webhook חיצוני (iCount)

- URL צפוי ב-NexEstate:  
  `https://ynpdtbgmbunntckqmcaf.supabase.co/functions/v1/icount-webhook`
- **BLOCKED:** אימות ב-Dashboard iCount האם URL זה רשום ופעיל — **לא ניתן מ-repo**.
- **סיכון:** אם iCount (או ספק אחר) שולח אירועים — הפונקציה רצה עם **service role**, ללא JWT.
- **Secrets בפועל (Dashboard, אומת ידנית 5.12.2026):** אין `ICOUNT_*` — בקוד, `ICOUNT_WEBHOOK_SECRET` אופציונלי; **בפועל אין אימות webhook כלל**.
- פירוט: `docs/EDGE_SECRETS_CONFIGURED_VS_CODE.md`.
- **אין** לשלוח webhook בדיקה; **אין** לשנות הגדרות בחשבון iCount או כתובות Insytix.

## לוגים

- ~166 קריאות Edge ב-24ש (MCP); פירוק per-path — **לא זמין** (שדה path ריק).
- לפני מחיקה: Log Explorer ב-Dashboard NexEstate → סנן `icount-webhook`, `admin-api` ל-30 יום.

## הוראות הסרה — Supabase Dashboard (NexEstate)

1. התחברות לארגון `vibfmfmvkhypcwxfxulx`, פרויקט **Nexestate's Project** — וידוא ref `ynpdtbgmbunntckqmcaf`.
2. **Edge Functions** → `icount-webhook` → מחק / השבת (לפי אפשרויות UI).
3. **Edge Functions** → `admin-api` → מחק / השבת.
4. **Project Settings → Edge Functions → Secrets:** **אין** Custom Secrets של Insytix/iCount להסרה (רק `RESEND_*` + `APP_URL` — **לשמור**). ראה `EDGE_SECRETS_CONFIGURED_VS_CODE.md`.
5. אימות: מסך Functions מציג רק `notify-share`, `admin-import-deals` (+ עתידיות NexEstate).
6. **אין** stub פגיע בפרוד.

## Secrets — תיקון דוח (Dashboard מול קוד)

| קטגוריה | מצב |
|---------|-----|
| **Custom Secrets בפועל** | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `APP_URL` (עודכנו 23.8.2026) |
| **מוזכר בקוד Insytix בלבד** | `ICOUNT_*`, `DEVELOPER_EMAILS`, `SITE_URL`, `NEXT_PUBLIC_SITE_URL` — **לא** ברשימת Dashboard |
| **אוטומטי Supabase** | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |

**אין** שלב "ניקוי ICOUNT secrets" לפני/אחרי מחיקת Functions — הם לא הוגדרו. **אל תמחק** `RESEND_*` / `APP_URL`.

חקירת פריסה: `docs/EDGE_FOREIGN_DEPLOYMENT_INVESTIGATION.md`.

## Rollback

| פעולה | Rollback |
|--------|-----------|
| מחיקת Function | פריסה מ-`.phase0-audit/edge-functions-backup/*.prod.json` — **רק באישור חירום**, לא כסטנדרט |
| מחיקת secret | שחזור ערך מ-password manager / היסטוריית Dashboard |

## סדר מומלץ לפני production

1. אישור + בדיקת iCount ידנית (או אישור שאין חיבור).
2. מחיקה `icount-webhook` אז `admin-api`.
3. אימות secrets (ללא שינוי — אין זרים מוגדרים).
4. תיעוד ב-commit/CHANGELOG.
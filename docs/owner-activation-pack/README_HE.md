# חבילת הפעלה ידנית — NexEstate

**יעד בלבד:** Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`  
**אין להחיל מהסוכן.** כל שלב רץ בנפרד ב-SQL Editor. אם אימות נכשל — עוצרים.  
**persist נשאר כבוי** עד אישור נפרד לשלב 4.

| משאב | נתיב |
|------|------|
| SQL (עותק חבילה) | `docs/owner-activation-pack/sql/` |
| SQL (מראה) | `scripts/manual-sql-editor/` |
| PDF סינתטי | `docs/owner-activation-pack/חוזה-בדיקת-אחסון-סינתטי.pdf` |
| ניקוי UAT (UI/API בלבד) | `docs/owner-activation-pack/STAGE1-UAT-CLEANUP_UI_HE.md` |
| מיגרציות מוחזקות נוספות | `supabase/migrations-held/` |

## מצב נוכחי (24.12.2026)

- **#231** מוזג ל-`main` (`b70a4f1`). **#230** בפרוד. שחזור `session.json` וטיוטות מהשרת בפרוד.
- קודי SQL מלאים להעתקה: `OWNER_SQL_COPY_PASTE_HE.md`.
- **Stage 1 helper** הוחל ידנית. Verify 14/14 עבר. רישום `20261219130000` **עדיין לא** בוצע.
- **UAT העלאה** — עבר (ממשק + MCP קריאה בלבד).
- **UAT רענון** — **עבר**: «המסמך נטען מהאחסון הפרטי בשרת.» שלב הייבוא שוחזר אחרי «המשך טיפול».
- שני אובייקטי UAT עדיין ב-Storage (14 אובייקטים עד ניקוי). ניקוי **רק** דרך Storage UI/API — ראו `STAGE1-UAT-CLEANUP_UI_HE.md`. **אין** `DELETE FROM storage.objects`.
- **בידוד Storage (פרוד):** מדיניות `ai_lease_imports_*` נבדקה בקריאה בלבד (תיקייה ראשונה = `auth.uid()`). ניסיון הורדה כמשתמש אחר בפרוד לא בוצע (אין session נוסף). בדיקות שליליות למסלול שחזור ולמיזוג טיוטות: Vitest (`sessionDraftRestore.test.ts`) ומדיניות MCP.
- Stage 2 / 3 / 3b לא הוחלו. persist כבוי. `lease_rental_history` ו-RPC אטומי לא קיימים בפרוד.

## תלויות בין שלבים, מיגרציות ודגלים

| שלב | מה מפעילים | תלוי ב | רישום `schema_migrations` | דגל Vercel |
|-----|------------|--------|---------------------------|------------|
| 1 השלמת UAT | רענון, בידוד, ניקוי UI | Helper כבר הוחל | `record-stage1-migration.sql` → `20261219130000` | — |
| 2 היסטוריה | stage2-* | רישום שלב 1 | `record-stage2-migration.sql` → `20261223160000` | — |
| 3 RPC אטומי | stage3-* | טבלת היסטוריה (שלב 2) | `record-stage3-migration.sql` → `20261223170000` | — |
| 3b שדות חוזה | stage3b-* | שלב 3 | `record-stage3b-migration.sql` → `20261224120000` | — |
| 3c אטומי + שדות באותה טרנזקציה | כלול ב-`stage3-atomic-rpc-apply.sql` המעודכן | שלב 3b לפני persist עם `contract_fields` | (אותו רישום 3) | — |
| הפעלת חוזים עתידיים בשרת | `20261224130000_*` ב-held | שלב 3 | רישום ידני `20261224130000` | — |
| הוצאות תפעול | `20261224140000_*` ב-held | אישור נפרד | `20261224140000` | — |
| אחסון חשבוניות | `20261224150000_*` ב-held | אישור נפרד | `20261224150000` | — |
| 4 persist | `stage4-persist-preflight.sql` + redeploy | שלבים 1–3 + **3b** | — | `VITE_ENABLE_AI_LEASE_PERSIST=true` |
| כרטסת פיננסית | held + קוד קיים | טבלת הוצאות מומלצת | `20261224140000` | `VITE_ENABLE_FINANCE_LEDGER` (כבוי) |

**מניעת החלה כפולה:** לפני כל `apply`, הריצו `preflight`. אחרי הצלחה, הריצו `record-*.sql` עם אותו `version` כמו ב-held. פריסות עתידיות דרך `supabase/migrations/` לא יורצו אם הגרסה כבר רשומה.

**שמירה חלקית:** `apply_lease_import_atomic` כותב חוזה, שדות חוזה (כשקיימים ב-payload), ואז שורת היסטוריה **באותה טרנזקציה**. אין להפעיל persist בלי שלב 3b אם נדרשים שדות חוזה מורחבים.

## סדר פעולות לבעלים

### שלב 1 — השלמת UAT Storage

1. ~~רענון~~ — **בוצע בהצלחה** (24.12.2026).
2. אופציונלי: בדיקת `session.json` ממכשיר אחר / אחרי התחברות מחדש — אותה הודעת שחזור טיוטה.
3. `sql/stage1-storage-uat-verify.sql` — עדיין 14 אובייקטים עד ניקוי.
4. בידוד:
   - `sql/stage1-storage-isolation-readonly.sql`
   - buyer / חלון פרטי: אין גישה לנתיבי Storage של ברוקר אחר (UI או API). אין לאפס סיסמה.
5. ניקוי: `STAGE1-UAT-CLEANUP_UI_HE.md` → `sql/stage1-storage-uat-cleanup-verify.sql`
6. `sql/record-stage1-migration.sql`

Rollback: `sql/stage1-storage-rollback.sql` + `sql/unrecord-stage1-migration.sql` רק אם יש רגרסיה.

### שלב 2 — היסטוריה (אישור נפרד)

1. `sql/stage2-history-preflight.sql`
2. `sql/stage2-history-apply.sql`
3. `sql/stage2-history-verify.sql`
4. `sql/record-stage2-migration.sql`
5. Rollback: `sql/stage2-history-rollback.sql` + `sql/unrecord-stage2-migration.sql`

### שלב 3 — RPC אטומי (אישור נפרד)

1. `sql/stage3-atomic-rpc-preflight.sql`
2. `sql/stage3-atomic-rpc-apply.sql` (כולל `contract_fields` באותה טרנזקציה כשפונקציית השדות קיימת)
3. `sql/stage3-atomic-rpc-verify.sql`
4. `sql/record-stage3-migration.sql`

### שלב 3b — שדות חוזה (לפני persist עם שדות מורחבים)

1. `sql/stage3b-contract-fields-preflight.sql`
2. `sql/stage3b-contract-fields-apply.sql`
3. `sql/stage3b-contract-fields-verify.sql`
4. `sql/stage3b-contract-fields-rollback` — `supabase/migrations-held/20261224120000_lease_import_contract_fields_rollback_held.sql`
5. `sql/record-stage3b-migration.sql`

### גלים מוחזקים נוספים (אישור נפרד לכל גל)

| גל | קובץ held | תוכן |
|----|-----------|------|
| חוזים עתידיים בשרת | `20261224130000_future_lease_server_activation_held.sql` | `activate_due_future_leases_batch`, ביטול — **ללא** pg_cron בפרוד עד אישור |
| הוצאות תפעול | `20261224140000_operating_expenses_held.sql` | טבלה + RLS |
| חשבוניות AI | `20261224150000_ai_invoice_imports_storage_held.sql` | דלי פרטי |

### שלב 4 — persist (אישור נפרד)

1. `sql/stage4-persist-preflight.sql` — כולל רישום 3b וקיום `apply_lease_contract_fields`. עצירה אם ערך אחד לא תואם.
2. Vercel `nexestate_v2` → `VITE_ENABLE_AI_LEASE_PERSIST=true` (Production)
3. Redeploy Production
4. בדיקה: ייבוא מאושר → שרת; persist כבוי לא כותב DB. כשל בשדות חוזה מבטל את כל השמירה.

כרטסת: `VITE_ENABLE_FINANCE_LEDGER` נשארת כבויה עד אישור נפרד אחרי טבלת הוצאות.

## ייבוא חוזה אמיתי ראשון

רק אחרי שלב 4. ייצוא נקודתי לפני. אין שליחת מסמך אמיתי לספק AI חיצוני.

## קבצי SQL

כל קובץ `apply`/`verify`/`preflight` מלא. תוצאות Verify בשורות נפרדות (CSV). אין placeholders.
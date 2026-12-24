# חבילת הפעלה ידנית — NexEstate

**יעד בלבד:** Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`  
**אין להחיל מהסוכן.** כל שלב רץ בנפרד ב-SQL Editor. אם אימות נכשל — עוצרים.  
**persist נשאר כבוי** עד אישור נפרד לשלב 4, כולל שער השרת.

| משאב | נתיב |
|------|------|
| SQL (עותק חבילה) | `docs/owner-activation-pack/sql/` |
| SQL (מראה) | `scripts/manual-sql-editor/` |
| קודי העתקה מלאים | `docs/owner-activation-pack/OWNER_SQL_COPY_PASTE_HE.md` |
| PDF סינתטי | `docs/owner-activation-pack/חוזה-בדיקת-אחסון-סינתטי.pdf` |
| ניקוי UAT (UI/API בלבד) | `docs/owner-activation-pack/STAGE1-UAT-CLEANUP_UI_HE.md` |
| מיגרציות מוחזקות נוספות | `supabase/migrations-held/` |

## מצב נוכחי (24.12.2026)

- **#235** ב-`main` (`4065421`). **Stage 1 הושלם** ואומת. חבילת Stage 2/3/3b עודכנה ללוגיקה עסקית לפי סוג פעולה.
- ניקוי UAT: שני קובצי הבדיקה נמחקו בממשק Storage. נותר `.emptyFolderPlaceholder` בגודל 0. שאילתות האימות מתעלמות ממנו.
- ספירות: חוזים 29 · שוכרים 31 · יחידות 30. קבצי Storage ללא סימון תיקייה: 12. כולל placeholder: 13.
- מיגרציה `20261219130000` רשומה בשם `storage_policy_helper_held_manual`.
- **בידוד Storage בפרוד עדיין לא נבדק** בחשבון זר או בלי התחברות. נבדקו מדיניות RLS ומבודד בלבד.
- Stage 2 / 3 / 3b לא הוחלו. persist כבוי. `lease_rental_history`, RPC אטומי, `apply_lease_contract_fields` ו-`lease_persist_runtime` לא קיימים בפרוד.
- `operating_expenses` ודלי `ai-invoice-imports` לא קיימים בפרוד.

## תלויות בין שלבים, מיגרציות ודגלים

| שלב | מה מפעילים | תלוי ב | רישום `schema_migrations` | דגל Vercel |
|-----|------------|--------|---------------------------|------------|
| 1 | הושלם | Helper כבר הוחל | `20261219130000` רשום | — |
| 2 היסטוריה | stage2-* | רישום שלב 1 | `record-stage2-migration.sql` → `20261223160000` | — |
| 3 RPC אטומי | stage3-* | טבלת היסטוריה | `record-stage3-migration.sql` → `20261223170000` | — |
| 3b שדות חוזה | stage3b-* | שלב 3 | `record-stage3b-migration.sql` → `20261224120000` | — |
| 4 persist | preflight + שער שרת + דגל | שלבים 1–3 + 3b | — | `VITE_ENABLE_AI_LEASE_PERSIST=true` |

**מניעת החלה כפולה:** לפני כל `apply` מריצים `preflight`. אחרי הצלחה מריצים `record-*.sql` עם `ON CONFLICT DO NOTHING`.

**שמירה חלקית:** `apply_lease_import_atomic` כותב חוזה, שדות חוזה והיסטוריה באותה טרנזקציה. ערך חסר לא דורס. ערך שאושר במפורש (`fields_approved`) מעדכן ערך קיים. שער השרת `lease_persist_runtime.writes_enabled` נשאר `false` עד אישור persist.

## סדר פעולות לבעלים

### שלב 1 — הושלם

אין צורך בניקוי נוסף של קובצי UAT. אופציונלי: אימות חוזר עם `sql/stage1-storage-uat-cleanup-verify.sql` (צפוי `remaining_uat_objects=0`, 12 קבצים בלי placeholder).

בידוד בפרוד עדיין פתוח: buyer / חלון פרטי מול נתיב ברוקר אחר. אין לאפס סיסמה.

### שלב 2 — היסטוריה (אישור נפרד, עצמאי מ-Stage 3)

מסלול רגיל:
1. `sql/stage2-history-preflight.sql`
2. `sql/stage2-history-apply.sql`
3. `sql/stage2-history-verify.sql`
4. `sql/record-stage2-migration.sql`
5. Rollback: `sql/stage2-history-rollback.sql` + `sql/unrecord-stage2-migration.sql`

מסלול מאוחד: `sql/stage2-history-apply-and-verify.sql` — Apply+Verify בטרנזקציה אחת עם עצירה אוטומטית. אחר כך `record-stage2-migration.sql`.

### שלב 3 — RPC אטומי (אישור נפרד)

מסלול רגיל:
1. `sql/stage3-atomic-rpc-preflight.sql`
2. `sql/stage3-atomic-rpc-apply.sql` (יוצר גם שער persist כבוי, ביטול חוזה עתידי והפעלה באצווה בלי cron)
3. `sql/stage3-atomic-rpc-verify.sql`
4. `sql/record-stage3-migration.sql`
5. Rollback: `sql/stage3-atomic-rpc-rollback.sql` + `sql/unrecord-stage3-migration.sql`

מסלול מאוחד: `sql/stage3-atomic-rpc-apply-and-verify.sql` — Apply+Verify בטרנזקציה אחת עם עצירה אוטומטית. אחר כך `record-stage3-migration.sql`.

### שלב 3b — שדות חוזה (לפני persist עם שדות מורחבים)

מסלול רגיל:
1. `sql/stage3b-contract-fields-preflight.sql`
2. `sql/stage3b-contract-fields-apply.sql`
3. `sql/stage3b-contract-fields-verify.sql`
4. `sql/record-stage3b-migration.sql`
5. Rollback: `sql/stage3b-contract-fields-rollback.sql` + `sql/unrecord-stage3b-migration.sql`

מסלול מאוחד: `sql/stage3b-contract-fields-apply-and-verify.sql`. אחר כך `record-stage3b-migration.sql`.

### שלב 4 — persist (אישור נפרד)

1. `sql/stage4-persist-preflight.sql` — כל הערכים חייבים להתאים, כולל `persist_writes_enabled=false`.
2. אחרי אישור מפורש לכתיבה עסקית: `sql/stage4-persist-enable-server-gate.sql`
3. Vercel `nexestate_v2` → `VITE_ENABLE_AI_LEASE_PERSIST=true` (Production)
4. Redeploy Production
5. כיבוי חירום: `sql/stage4-persist-disable-server-gate.sql` ואז כיבוי הדגל.

כרטסת: `VITE_ENABLE_FINANCE_LEDGER` נשארת כבויה עד אישור נפרד.

### הוצאות תפעול — אישור נפרד, עצמאי מ-persist

הטבלה אינה קיימת בפרוד. אין להציג סכומי הדגמה כהוצאות אמיתיות.

מסלול רגיל: `expenses-preflight.sql` → `expenses-apply.sql` → `expenses-verify.sql` → `record-expenses-migration.sql`.  
מסלול מאוחד: `expenses-apply-and-verify.sql`.  
Rollback: `expenses-rollback.sql` חוסם DROP כשיש רשומות. ביטול הוצאה משנה סטטוס ואינו מוחק.

### דלי חשבוניות — אישור נפרד

הדלי `ai-invoice-imports` אינו קיים בפרוד. אין מחיקת אובייקטים ב-SQL.

`invoice-storage-preflight.sql` → `invoice-storage-apply.sql` → `invoice-storage-verify.sql` → `record-invoice-storage-migration.sql`.  
Rollback חוסם הסרת דלי כשיש טיוטות שמורות.

## ייבוא חוזה אמיתי ראשון

רק אחרי שלב 4. ייצוא נקודתי לפני. אין שליחת מסמך אמיתי לספק AI חיצוני.

## קבצי SQL

כל קובץ `apply`/`verify`/`preflight`/`rollback` מלא. תוצאות Verify בשורות נפרדות. אין placeholders.

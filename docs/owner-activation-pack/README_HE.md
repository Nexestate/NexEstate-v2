# חבילת הפעלה ידנית — NexEstate

**יעד בלבד:** Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co`  
**אין להחיל מהסוכן.** כל שלב רץ בנפרד ב-SQL Editor. אם אימות נכשל — עוצרים.  
**persist נשאר כבוי** עד אישור נפרד לשלב 4.

תיקיית SQL: `scripts/manual-sql-editor/`  
עותק זהה לחבילה: `docs/owner-activation-pack/sql/`

## מצב נוכחי (לא לחזור עליו)

- Stage 1 helper הוחל. Verify 14/14 עבר.
- רישום `20261219130000` עדיין ממתין ל-UAT אפליקציה.
- Stage 2 / 3 לא הוחלו. persist כבוי.
- ספירות בסיס: חוזים 29 · שוכרים 31 · יחידות 30 · Storage 12.

## סדר פעולות לבעלים

### שלב 1 — UAT Storage (הקוד כבר הוחל)

1. היכנסו כ-broker אל `https://www.nexestate.co/broker/lease-import`.
2. העלו את הקובץ `חוזה-בדיקת-אחסון-סינתטי.pdf` מהתיקייה הזו.
   - השם בעברית. **אין** להשתמש בשם שמכיל `synthetic-lease-` כי אז ההעלאה לשרת מדולגת.
3. הצלחה: ההודעה «המסמך נשמר בהצלחה». ב-Network: העלאה ל-`ai-lease-imports` בלי `42501`.
4. רענון הדף: צריכה להופיע השורה «המסמך נטען מהאחסון הפרטי בשרת.» אם מופיע «נטען מהמכשיר» — הבדיקה לא הוכיחה קריאה מהשרת.
5. SQL Editor: `sql/stage1-storage-uat-list.sql` — אמור להופיע אובייקט חדש; חוזים/שוכרים/יחידות נשארים 29/31/30.
6. בידוד בלי `window.supabase`:
   - התנתקו. היכנסו כ-buyer (קיים בפרוד; אין ליצור חשבון ואין לאפס סיסמה).
   - buyer לא אמור לפתוח `/broker/lease-import`.
   - אם אין סיסמת buyer זמינה: אחרי התנתקות פתחו חלון פרטי בלי התחברות — המסמך הפרטי לא אמור להיפתח. בנוסף הריצו את רשימת המדיניות באותו קובץ UAT: `ai_lease_imports_select_own` לפי התיקייה הראשונה = המשתמש.
7. ניקוי: ב-Supabase Storage מחקו **רק** את אובייקט הבדיקה החדש תחת התיקייה שלכם (`…/imports/…/original.pdf` ו-`session.json` אם נוצר). אין למחוק את 12 האובייקטים הקודמים.
8. רק אחרי UAT מוצלח: `sql/record-stage1-migration.sql`.

Rollback לשלב 1 רק אם יש רגרסיה: `sql/stage1-storage-rollback.sql` ואז `sql/unrecord-stage1-migration.sql` אם כבר נרשם.

### שלב 2 — היסטוריה (אישור נפרד)

1. `sql/stage2-history-preflight.sql` — ייצוא CSV. עצירה אם `history_table_exists` אינו `false` או שהספירות אינן 29/31/30.
2. `sql/stage2-history-apply.sql`
3. `sql/stage2-history-verify.sql` — עצירה אם INSERT/UPDATE/DELETE ל-authenticated אינם false.
4. `sql/record-stage2-migration.sql`
5. Rollback: ייצוא שורות היסטוריה אם יש, ואז `sql/stage2-history-rollback.sql` + `sql/unrecord-stage2-migration.sql`.

### שלב 3 — RPC אטומי (אישור נפרד)

1. `sql/stage3-atomic-rpc-preflight.sql`
2. `sql/stage3-atomic-rpc-apply.sql`
3. `sql/stage3-atomic-rpc-verify.sql`
4. `sql/record-stage3-migration.sql`
5. Rollback: `sql/stage3-atomic-rpc-rollback.sql` + `sql/unrecord-stage3-migration.sql`. Rollback אינו מוחק חוזים שכבר נשמרו.

### שלב 4 — persist (אישור נפרד)

1. `sql/stage4-persist-preflight.sql` — כל התלויות חייבות להיות true, ספירות 29/31/30.
2. Vercel → Project `nexestate_v2` → Settings → Environment Variables:
   - Production: `VITE_ENABLE_AI_LEASE_PERSIST` = `true`
3. Redeploy Production (בלי שינוי קוד נוסף).
4. בדיקה: ייבוא סינתטי מאושר כותב לשרת; רענון והתחברות מחדש מציגים את הרשומות; משתמש אחר לא רואה.
5. כיבוי בתקלה: החזירו את המשתנה לריק/`false` ופרסו מחדש. כיבוי **אינו** מבטל כתיבות שכבר בוצעו.
6. תיקון עסקי: כפתור «תקן פעולה עסקית» בהיסטוריה קורא ל-`correct_lease_import_atomic` ומשאיר את ההיסטוריה.

אין להפעיל persist לפני ששלבים 1–3 נרשמו ועברו אימות.

## ייבוא חוזה אמיתי ראשון (אחרי persist)

1. ייצוא לפני: חוזה/יחידה/שוכר של היחידה הנבחרת.
2. העלאת המסמך האמיתי (לא ל-GitHub, לא לספק חיצוני).
3. השוואת שדות: מחולץ / מחושב / קיים / תיקון ידני.
4. אין להחליף סכום מוסכם בסכום מחושב בלי אישור.
5. אין למחוק שדה קיים רק כי חסר במסמך.
6. אישור מפורש → שמירה → רענון → התנתקות והתחברות → השוואת אחרי.

## קבצי SQL

כל קובץ מלא ומוכן להרצה. אין placeholders.

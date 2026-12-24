# ניקוי אובייקטי UAT — רק דרך Storage (לא SQL)

**יעד:** Supabase `ynpdtbgmbunntckqmcaf` · דלי `ai-lease-imports`  
**מתי:** רק אחרי שבדיקת הרענון עברה («המסמך נטען מהאחסון הפרטי בשרת.») ואחרי בדיקת בידוד לפי הצורך.

אין למחוק באמצעות `DELETE FROM storage.objects` ב-SQL Editor. מחיקה דרך SQL עלולה להשאיר אובייקטים יתומים ב-bucket או לפגוע בתאימות ל-Storage API. השתמשו רק בממשק Supabase או ב-Storage API הרשמי עם session של המשתמש או מפתח מתאים.

## אובייקטים למחיקה (שניים בלבד)

מחקו **רק** את הנתיבים הבאים — לא את כל תיקיית `imports` ולא את 12 האובייקטים הקודמים:

1. `9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/original.pdf`
2. `9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/session.json`

אופציונלי אחרי מחיקת שני הקבצים: אם התיקייה `…/f92639cc-d1af-43aa-b89b-aeb23a810cb8/` ריקה, אפשר למחוק את תיקיית הייבוא הספציפית הזו בלבד — לא את `9e68d936-…/imports/` כולה.

## דרך ממשק Supabase

1. Dashboard → Storage → bucket `ai-lease-imports`.
2. נווטו לנתיב המדויק של `original.pdf` → Delete.
3. חזרו על אותו דבר ל-`session.json`.
4. הריצו `sql/stage1-storage-uat-cleanup-verify.sql` ב-SQL Editor (קריאה בלבד) לאימות.

## דרך Storage API (אותו משתמש broker)

התחברות עם JWT של הברוקר (`9e68d936-b863-4563-9b47-713bfdb1c37a`). דוגמה עם `@supabase/supabase-js`:

```typescript
const paths = [
  '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/original.pdf',
  '9e68d936-b863-4563-9b47-713bfdb1c37a/imports/f92639cc-d1af-43aa-b89b-aeb23a810cb8/session.json',
];
const { error } = await supabase.storage.from('ai-lease-imports').remove(paths);
```

שגיאת RLS על נתיב של משתמש אחר = התנהגות נכונה.

## אימות אחרי ניקוי

הריצו `sql/stage1-storage-uat-cleanup-verify.sql`. צפוי:

- `remaining_uat_objects` = `0`
- `ai_lease_imports_after_cleanup` = `12` (או ערך השווה למספר לפני UAT + 2)

אחרי האימות: `sql/record-stage1-migration.sql`.
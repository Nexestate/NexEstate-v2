# חבילת אישור מרוכזת — Storage, שמירה עסקית וגיבוי נקודתי

**יעד:** Supabase `ynpdtbgmbunntckqmcaf` בלבד.  
**אין להחיל** אף סעיף בפרודקשן לפני אישור מפורש.

## מדיניות פיתוח (23.12.2026)

- המערכת בפיתוח, בלי לקוחות מסחריים פעילים. כל המשתמשים כרגע של הבעלים לבדיקה.
- הנתונים הקיימים שייכים לנכס הבעלים. חלקם לא עדכניים. העדכון המתוכנן הוא ייבוא חוזים אמיתיים, לא תיקון ידני.
- **אין** מחיקה, איפוס מסד, איפוס סיסמת Postgres, PAT חדש או שדרוג חבילה.
- גיבוי מלא + שחזור מאומת הם **תנאי להשקה מסחרית**, לא תנאי לכל שינוי בפיתוח.
- לפני שינוי רגיש: ייצוא נקודתי של הרשומות/המדיניות המושפעות.

---

## חלק א — מיגרציית Storage מוחזקת (אושרה מותנית, לא הוחלה בפועל)

**חסם החלה 23.12.2026:** אין נתיב כתיבה תקף לפרוד מהסוכן. ההפעלה המאושרת היא ידנית ב-SQL Editor של הבעלים. חבילה: `docs/MANUAL_SQL_EDITOR_APPLY_PACK_HE.md` ו-`scripts/manual-sql-editor/`. אין ליצור PAT חדש ואין לאפס סיסמה. בפרוד עדיין נכשל Storage עם `permission denied for table broker_public_profiles` עד שלב 1.

**קובץ:** `supabase/migrations-held/20261219130000_storage_policy_helper_held.sql`  
**Rollback:** `supabase/migrations-held/20261219130000_storage_policy_helper_rollback_held.sql`  
**לא להחיל:** `20261219120000_storage_profile_select_held.sql` (מחזיר DML מיותר).

**שורש:** `broker_public_media_public_read` קורא ל-`broker_public_profiles` / `agency_public_profiles` בלי SELECT ל-`authenticated` → 42501 גם על `ai-lease-imports`.

**בדיקה מבודדת שבוצעה:** `node scripts/local-storage-policy-helper-drill.mjs` על Docker `postgres:17`.
- שוחזר 42501 בלי SELECT.
- אחרי helper: קריאת `ai-lease-imports` ו-`broker-public-media` הצליחה.
- לא נוסף GRANT SELECT על טבלאות הפרופיל.
- מדיה לא מפורסמת נשארה חסויה. שם עברי נשמר תחת מפתח ASCII.
- משתמש זר לא קרא ולא העלה לנתיב של אחר. העלאה כפולה לא יצרה אובייקט שני.
- Rollback החזיר 42501 והסיר את הפונקציה.
- ייצוא נקודתי: `docs/STORAGE_POLICY_POINT_EXPORT_HE.md`.

**ייצוא נקודתי לפני החלה (קריאה בלבד):**
- הגדרת המדיניות `broker_public_media_public_read`
- `has_table_privilege` על שתי טבלאות הפרופיל
- ספירת אובייקטים ב-`storage.objects` לפי bucket

**סיכון:** SECURITY DEFINER קורא פרופילים בלי לחשוף את הטבלה. נשאר `search_path` קבוע. אין שינוי בחוזים/שוכרים/יחידות.

**אחרי החלה (רק באישור):** העלאה/הורדה של PDF סינתטי ל-`ai-lease-imports` עם broker, כשל בלי session, משתמש אחר חסום. ספירות 29/31/30 ללא שינוי.

---

## חלק ב — היסטוריית שכירות מוחזקת (לא הוחלה)

**קובץ:** `supabase/migrations-held/20261223160000_lease_rental_history_held.sql`  
**Rollback:** `supabase/migrations-held/20261223160000_lease_rental_history_rollback_held.sql`

הטבלה append-only: אין UPDATE/DELETE, יש CHECK לסוגי אירוע, מסמכים מקושרים, לפני/אחרי, מבצע ומאשר. RLS לפי `manager_id = auth.uid()`. Rollback מוחק את טבלת ההיסטוריה בלבד, לא חוזים/שוכרים/יחידות. לפני rollback יש לייצא את שורות ההיסטוריה אם כבר נוצרו.

## חלק ג — שמירה עסקית אטומית (לא הופעלה)

הקוד קורא ל-RPC מוחזק מאחורי `VITE_ENABLE_AI_LEASE_PERSIST` (כבוי בפרוד). אין כתיבת לקוח רציפה.

**קבצים:**
- `supabase/migrations-held/20261223170000_lease_import_atomic_rpc_held.sql`
- `supabase/migrations-held/20261223170000_lease_import_atomic_rpc_rollback_held.sql`

כולל: יצירה, עדכון שדות חסרים בלבד, החלפת שוכר עם סיום מוסכם, חוזה עתידי בלי החלפת שוכר נוכחי, אידמפוטנטיות, תיקון מתקן בלי מחיקת היסטוריה, בלי העברת תשלומים.

**בדיקה מבודדת:** `node scripts/isolated-lease-import-persist-drill.mjs` על Docker `postgres:17`.

**תנאי להפעלה בפרוד (אישור נפרד לכל שלב):**
1. החלת Storage helper אם רוצים שמירת מסמך מקורי בשרת.
2. החלת טבלת היסטוריה.
3. החלת RPC האטומי.
4. הפעלת `VITE_ENABLE_AI_LEASE_PERSIST=true` ב-Vercel.
5. Rollback: כיבוי הדגל אינו מבטל שורות שכבר נשמרו. תיקון עסקי דרך `correct_lease_import_atomic`. הסרת RPC/היסטוריה רק אחרי ייצוא.

**סיכון:** כתיבה אמיתית ל-29/31/30. הגנה: דגל כבוי, RPC SECURITY DEFINER עם בדיקת בעלות, בלי דריסת שדה קיים, בלי מחיקת שוכר/חוזה קודם, חסימה עם סיבה בעברית.

---

## חלק ד — גיבוי מלא (נדחה להשקה מסחרית)

אין לאפס סיסמה ואין ליצור PAT כרגע.  
גיבוי לוגי מלא, הצפנה אוטומטית ותרגיל שחזור מקיף יושלמו לפני פתיחה ללקוחות חיצוניים.  
הוראות ישנות נשארות ב-`docs/BACKUP_OWNER_STEPS_HE.md` לשימוש באותו שלב בלבד.

---

## חלק ה — GitHub ו-CI (ללא שינוי גלובלי)

מדריך: `docs/GITHUB_ACCOUNT_SEPARATION_HE.md`  
`unit-and-build` עדיין לא required check ב-Protect main — דורש admin ב-`Nexestate`.

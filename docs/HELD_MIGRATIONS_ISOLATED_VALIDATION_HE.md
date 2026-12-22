# אימות מיגרציות מוחזקות — סביבה מבודדת בלבד

יעד מתועד: `ynpdtbgmbunntckqmcaf`. **אין להחיל בפרודקשן** עד גיבוי ושחזור מוכחים ואישור מפורש.

## קבצים
- `supabase/migrations-held/20261219130000_storage_policy_helper_held.sql`
- `supabase/migrations-held/20261219140000_tenant_auth_uid_only_held.sql`

בדיקת מבנה מקומית: `node scripts/backup/inspect-held-migrations.mjs`

## Storage — תרחישי קבלה אחרי החלה מבודדת
- העלאה והורדה של PDF.
- שם קובץ בעברית.
- checksum לפני/אחרי.
- חשבון אחר נחסם.
- הקובץ נשאר אחרי רענון.
- מדיניות `broker_public_media_public_read` לא קוראת טבלאות בלי SELECT.

בפרודקשן כרגע (קריאה בלבד, 22.12): 10 אובייקטים ב-`ai-lease-imports`, כולם PDF, בלי שמות לא-ASCII. אין לפתוח או למחוק את המסמכים.

## שוכרים
- זיהוי לפי `auth.uid()` ו-`tenants.auth_user_id` בלבד.
- אין שיוך אוטומטי לפי אימייל.
- Owner Principal לא מקבל גישה עסקית בלתי מוגבלת.

בפרודקשן העמודה `tenants.auth_user_id` עדיין לא קיימת, ו-`tenant_ids_for_auth_user()` עדיין מתאים לפי אימייל.

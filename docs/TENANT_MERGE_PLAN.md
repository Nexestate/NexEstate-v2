# תוכנית איחוד שוכרים (dry-run — לא פרוד)

## שלב 0 — גיבוי

- `pg_dump` ממוקד: `tenants`, `leases`, `property_units`, `payments`, עמודות `document_files`/`notes`.
- שמירת מזהי UUID לפני שינוי.

## שלב 1 — dry-run (SQL read-only)

1. הרצת `scripts/tenant-duplicate-readonly-audit.sql`.
2. לכל קבוצה: בחירת **survivor** (יותר חוזים פעילים, מסמכים, `created_at` מוקדם).
3. רשימת `UPDATE` מוצעים **ללא** ביצוע — קובץ `merge_dry_run_<date>.sql`.

## שלב 2 — ביצוע (staging בלבד, אחרי אישור)

```sql
BEGIN;
-- עדכון FK: leases.tenant_id, property_units.tenant_id, payments דרך lease
-- מיזוג notes/document_files ל-JSON מאוחד
-- סימון רשומה משנית: status='ended' + note MERGED_INTO=<survivor_id> (לא מחיקה)
COMMIT;
```

## Rollback

- שחזור מגיבוי + ביטול טרנזקציה אם לפני COMMIT.
- אחרי COMMIT: revert script מהגיבוי.

## בדיקה מבודדת

- יצירת שני tenants + leases ב-Docker Postgres → הרצת סקריפט dry-run → אימות שאין יתומים.

**סטטוס:** ממתין לגישת READ-ONLY לפרוד + אישור מפורש לביצוע ב-staging.
# Schema Baseline — מצב והכנה

**Project ref:** `ynpdtbgmbunntckqmcaf`  
**מיגרציות רשמיות בפרויקט (MCP):** ריק  
**קבצים קיימים ב-repo:**

- `supabase/migrations/20261010120000_support_and_import_batches.sql`
- `supabase/migrations/20261017130000_tenant_document_files.sql`
- `schema.sql`, `fix_schema.sql`, `schema.migration.*.sql` (היסטוריים)

## סטטוס ייצוא מלא

| שיטה | תוצאה |
|------|--------|
| `npx supabase db dump --linked` | **BLOCKED** — 403 login role (אין הרשאת ארגון מלאה ב-CLI) |
| MCP `execute_sql` | READ-ONLY נקודתי בלבד — **לא** תחליף `pg_dump` |

**מסקנה:** **לא** נוצר baseline מלא ב-repo בשלב 0.5B.2 (PR-C מסמך הכנה + reconciliation בלבד).

## מה נדרש ל-baseline מלא (לאחר קבלת הרשאות)

```bash
# לאחר חשבון CLI עם גישה ל-vibfmfmvkhypcwxfxulx
npx supabase link --project-ref ynpdtbgmbunntckqmcaf
npx supabase db dump --remote -f supabase/migrations/YYYYMMDDHHMMSS_baseline.sql
```

לכלול: tables, enums, constraints, indexes, views, functions, triggers, policies, grants, extensions; Storage policies בנפרד מ-Dashboard.

## Reconciliation לפני מיגרציית baseline

1. השוואת רשימת טבלאות MCP מול `schema.sql` — 18 טבלאות `public` בפרוד.
2. **לא** להריץ `schema.sql` שלם על DB קיים — כפילות.
3. מיגרציות קיימות ב-repo:
   - `support_and_import_batches` — לבדוק אם כבר יושם ידנית בפרוד.
   - `tenant_document_files` — עמודה `document_files` **לא** בפרוד (0.5A); baseline ישקף מצב פרוד, migration תישאר forward.
4. תיקוני 0.5B.2 (PR-D, PR-E) — מיגרציות **נפרדות** אחרי baseline, לא לפני.

## Rollback

Baseline קובץ אחד read-only — לא מופעל בפרוד עד אישור; rollback = לא להריץ את הקובץ.
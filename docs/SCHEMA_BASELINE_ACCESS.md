# קבלת גישה לייצוא Schema מלא (PR #6)

**מטרה:** `pg_dump` / `supabase db dump` על `ynpdtbgmbunntckqmcaf` בלבד.

## מצב נוכחי

- CLI מקומי: `db dump --linked` → **403** (login role / הרשאות ארגון).
- **לא** ליצור baseline חלקי ב-Git.

## צעדים מומלצים (פעולה ידנית — ללא שינוי MCP/CLI גלובלי של Insytix)

1. הזמנה / גישה ל-organization **vibfmfmvkhypcwxfxulx** ב-Supabase Dashboard (Owner/Developer).
2. התחברות CLI עם אותו חשבון: `npx supabase login` (חשבון NexEstate בלבד).
3. קישור מפורש:  
   `npx supabase link --project-ref ynpdtbgmbunntckqmcaf`  
   (אימות ref לפני אישור).
4. ייצוא read-only:  
   `npx supabase db dump --remote -f supabase/migrations/YYYYMMDDHHMMSS_baseline.sql`
5. השוואה ל-`20261010120000_*` ו-`20261017130000_*` כדי לא לשכפל אובייקטים.
6. PR-C → commit קובץ baseline + הסרת `BASELINE_PENDING.md` רק כשה-dump מלא.

## אסור

- `db reset` / `db push` / migration repair על production.
- שינוי חיבור Insytix או MCP גלובלי.
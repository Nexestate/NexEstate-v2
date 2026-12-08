# Supabase MCP — אימות (NexEstate בלבד)

| פריט | ערך |
|------|-----|
| MCP | `supabase-nexestate` → project `ynpdtbgmbunntckqmcaf` |
| Repo | `Nexestate/NexEstate-v2` |
| מצב נדרש | **קריאה בלבד** (שאילתות SELECT, לוגים, סכימה) |

## מה ללחוץ (בעל המערכת)

1. ב-Cursor: הגדרות → **MCP** → מצא שרת **supabase-nexestate** (או `project-0-NexEstate-v2-supabase-nexestate`).
2. לחץ **Authenticate** / **Connect** / **Sign in with Supabase** (הניסוח תלוי בגרסה).
3. בדפדפן Supabase: התחבר לחשבון שבו יש גישה לארגון `vibfmfmvkhypcwxfxulx` ולפרויקט **Nexestate's Project**.
4. אשר הרשאות **לפרויקט זה בלבד** — אל תאשר ארגונים/פרויקטים אחרים.
5. מומלץ: Personal Access Token **מוגבל** (scoped) לפרויקט `ynpdtbgmbunntckqmcaf` עם הרשאות read בלבד ([תיעוד PAT](https://supabase.com/docs/guides/platform/personal-access-tokens)).
6. חזור ל-Cursor ובקש מהסוכן להריץ שאילתת READ-ONLY אחת לאימות (למשל `SELECT 1`).

**אין** לשלוח סיסמאות, service_role, או מפתחות בצ'אט.

## אם האימות נדחה

הסוכן ימשיך עם:

- Supabase **מקומי** (`supabase start` + Docker)
- `docs/DATA_INTEGRITY_READ_ONLY_QUERIES.sql` ב-SQL Editor (ידני)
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

## שגיאה: `{"message":"Unrecognized client_id"}`

זה קורה כש-Cursor פותח את דף ה-OAuth של Supabase והשרת **לא מזהה** את ה-`client_id` שנשלח (רישום OAuth ישן ב-cache, או כשל ב-Dynamic Client Registration). **הקישור בדפדפן לא יעבוד** — זו לא בעיה בפרויקט NexEstate.

### נסיון א' — רענון OAuth (ללא טוקן)

1. **Cursor → Settings → MCP** (או Plugins): לשרת Supabase לחץ **Disconnect / Log out** אם קיים.
2. הסר את שרת **supabase-nexestate** (או הפלאגין Supabase) מהרשימה.
3. **סגור לגמרי** את כל חלונות Cursor (לא רק את הצ'אט).
4. פתח Cursor מחדש, הוסף שוב את השרת מהקובץ `.cursor/mcp.json` בפרויקט (או התקן מחדש את פלאגין Supabase).
5. לחץ **Authenticate** שוב ובדפדפן בחר רק ארגון **vibfmfmvkhypcwxfxulx** ופרויקט **Nexestate's Project** (`ynpdtbgmbunntckqmcaf`).

אם שוב מופיע `Unrecognized client_id` — עבור לניסיון ב' (מומלץ).

### ניסיון ב' — חיבור ידני עם PAT (קריאה בלבד, מומלץ)

**אין** להדביק את הטוקן בצ'אט, ב-git, או ב-`.env` שמועלה ל-repo.

1. בדפדפן (מחובר לחשבון Supabase של NexEstate):  
   [Supabase → Account → Access Tokens](https://supabase.com/dashboard/account/tokens)
2. **Generate new token**  
   - שם לדוגמה: `cursor-mcp-nexestate-readonly`  
   - **Scope:** רק פרויקט **`ynpdtbgmbunntckqmcaf`** (Nexestate's Project)  
   - הרשאות: לפי הצורך ל-MCP — מינימום לשאילתות/read (למשל `database:read` / read-only; אין `write` / אין deploy מיגרציות אם לא נדרש במפורש)
3. העתק את הטוקן **פעם אחת** (לא יוצג שוב).
4. ב-Windows: **משתני סביבה למשתמש** → משתנה חדש  
   - שם: **`NEXESTATE_SUPABASE_MCP_TOKEN`** (שם ייעודי לפרויקט הזה — לא משפיע על פרויקטים אחרים)  
   - ערך: הטוקן  
   - אפשר להשאיר גם `SUPABASE_ACCESS_TOKEN` אם כבר יצרת; רק NexEstate-v2 קורא את `NEXESTATE_*`  
   - אישור → **סגור Cursor לגמרי** → פתח מחדש (חייבים הפעלה מחדש כדי לטעון env).
5. בפרויקט מוגדר ב-`.cursor/mcp.json` **stdio** (ללא OAuth / בלי דפדפן):
   - `npx @supabase/mcp-server-supabase` + `--project-ref=ynpdtbgmbunntckqmcaf` + `--read-only`
   - `SUPABASE_ACCESS_TOKEN` ← `${env:NEXESTATE_SUPABASE_MCP_TOKEN}`

6. (ישן, לא מומלץ ב-Cursor כש-OAuth נשבר) HTTP + headers:

   - URL: `https://mcp.supabase.com/mcp?project_ref=ynpdtbgmbunntckqmcaf&read_only=true`
   - Header: `Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}`

6. ב-Cursor: **Settings → MCP** → ודא ש-**supabase-nexestate** ירוק / Connected. **אל** תלחץ שוב על קישור OAuth אם ה-PAT עובד.
7. בצ'אט: כתוב «הרץ אימות MCP» — הסוכן ינסה שאילתת READ-ONLY (למשל `SELECT 1`).

אם Cursor לא מזהה `${SUPABASE_ACCESS_TOKEN}`: הפעל Cursor מהטרמינל שבו ה-export קיים, או בדוק בגרסת Cursor האחרונה תמיכה ב-headers ב-MCP (תיעוד: [Supabase MCP](https://supabase.com/docs/guides/getting-started/mcp)).

### ניסיון ג' — בלי MCP (עדיין תקין לסבב הנוכחי)

הרץ ידנית ב-[SQL Editor](https://supabase.com/dashboard/project/ynpdtbgmbunntckqmcaf/sql) את הקבצים:

- `docs/DATA_INTEGRITY_READ_ONLY_QUERIES.sql`
- `docs/data-integrity/01_duplicate_tenants.sql` … `03_active_leases_past_end.sql`

הדבק **רק סיכומי שורות** (מספרים, ללא טלפונים/שמות) בצ'אט אם רוצה שהסוכן ינתח.

## אם האימות נדחה

הסוכן ימשיך עם:

- Supabase **מקומי** (`supabase start` + Docker) — ראה `docs/LOCAL_SUPABASE_SETUP.md`
- שאילתות READ-ONLY ב-SQL Editor (ידני)
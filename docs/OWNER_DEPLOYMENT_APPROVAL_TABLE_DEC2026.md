# טבלת אישורים לבעל המערכת — Dec 2026

סטטוסים: **פורסם** | **מוכן לפריסה** | **מוכן חלקית** | **חסום** | **לא נבדק**

| PR | מטרה | נבדק בפועל | לא נבדק | מיגרציה / נתיב | סביבה | השפעה על משתמשים | גיבוי | סדר פריסה | Rollback | פעולה שלך | סוג |
|----|------|------------|---------|----------------|--------|------------------|--------|-----------|----------|-----------|-----|
| **#31** | KPI + Playwright | Vitest 76, E2E 144, build, Vercel | Smoke מחובר | — | prod | נמוכה | — | — | — | — | **פורסם** `68c1164` |
| **#32** | Vitest אבטחה + Demo banner | Vitest 91, E2E 24 desktop, build; SQL הועבר ל-`supabase/draft/` | Edge/RPC | — (אין ב-`migrations/`) | preview | נמוכה (banner רק ב-demo) | — | אחרי CI | revert SHA | — | **מוכן לפריסה** (frontend) |
| **#3** | notify-share hardened | Vitest 15 מודולים | JWT integration, parallel, email | `supabase/draft/sql/20261205150000_notify_share_delivery_guard.sql` | local/staging | שיתופי מייל | Edge rev | staging → prod | redeploy Edge קודם | אישור + deploy Edge | **מוכן חלקית** |
| **#7** | profiles role guard | קוד מיגרציה נבדק | JWT impersonation SQL | `supabase/draft/sql/20261205120000_profiles_role_guard.sql` | local/staging | עדכון role עצמי | snapshot DB | חלון תחזוקה | `draft/rollbacks/profiles_role_guard_rollback.sql` | אישור + apply staging | **מוכן חלקית** |
| **#5** | Signing RPC | — | token/replay | `phase-0.5b.2/pr-e-rpc-signing` migration | staging | חתימה ציבורית | snapshot | אחרי #7 staging | RPC revert | אישור | **לא נבדק** (DB) |
| **#6** | Schema baseline | — | dump מלא | — | MCP/CLI | — | — | — | — | PAT scoped + MCP auth | **חסום** (403 dump) |
| **#28** | marketing_listings | Vitest שירות, UI draft | Storage, RLS E2E, public search | `draft/sql` + marketing DRAFT ב-#28 branch | local | שיווק | bucket | אחרי אישור | DROP tables | אישור מיגרציה | **מוכן חלקית** |
| **#21** | חידוש חוזים אטומי | Vitest policy מקומי | RPC אטומי E2E | `prep/lease-renewal-rpc-migration` | local | חוזים | snapshot | אחרי #7/#5 | disable flag | אישור | **לא נבדק** (DB) |

## אימות MCP (קריאה בלבד)

ראה `docs/MCP_SUPABASE_AUTH_INSTRUCTIONS.md`. עד לאימות: הרץ `docs/DATA_INTEGRITY_READ_ONLY_QUERIES.sql` ב-SQL Editor (מקטעים נפרדים, ללא PII בדוח).
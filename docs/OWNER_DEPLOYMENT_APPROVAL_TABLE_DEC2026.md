# טבלת אישורים לבעל המערכת — Dec 2026 (מעודכן 8 בדצמבר)

סטטוסים: **פורסם** | **מוכן לפריסה** | **מוכן חלקית** | **חסום** | **לא נבדק**

אימות אחרון: MCP `supabase-nexestate` (stdio + PAT) · פרויקט `ynpdtbgmbunntckqmcaf` · **READ-ONLY** · ללא שינוי בפרודקשן.

| PR | מטרה | נבדק בפועל | לא נבדק | מיגרציה / נתיב | סביבה | השפעה על משתמשים | גיבוי | סדר פריסה | Rollback | פעולה שלך | סוג |
|----|------|------------|---------|----------------|--------|------------------|--------|-----------|----------|-----------|-----|
| **#31** | KPI + Playwright | Vitest, E2E 144, build, Vercel | — | — | prod | נמוכה | — | — | revert SHA | — | **פורסם** `68c1164` |
| **#32** | Vitest אבטחה + Demo banner + draft SQL מחוץ ל-migrations | Vitest **91**, Playwright desktop **24**, build; `supabase/migrations/` רק 2 קבצים; Vercel **success** על `6583b65` | כל 6 viewports Playwright | — | prod `6583b65` | נמוכה (banner רק demo) | — | — | revert SHA | — | **פורסם** |
| MCP fix | חיבור stdio (בלי OAuth) | Connected, `execute_sql`, advisors, Edge list | — | `.cursor/mcp.json` (לא ב-prod) | מקומי | אין | — | commit נפרד ל-main (מומלץ) | — | אישור commit אם רוצים ב-repo | **מוכן לפריסה** (docs/config בלבד) |
| **#3** | notify-share hardened | Vitest 15; **מקומי:** idempotency table; prod Edge v2 | JWT E2E, parallel, מייל | `supabase/draft/sql/20261205150000_notify_share_delivery_guard.sql` | local + MCP | שיתוף מייל | snapshot + Edge | deploy Edge → migration | revert Edge | אישור + deploy | **מוכן חלקית** |
| **#7** | Role guard profiles | **מקומי:** trigger + מניעת admin עצמי; **פרוד:** אין guard | OAuth/invites E2E | `supabase/draft/sql/20261205120000_profiles_role_guard.sql` | local 54422 + MCP prod read | עדכון role עצמי | DB snapshot | חלון תחזוקה | rollback SQL | apply staging → prod | **מוכן חלקית** |
| **#5** | Signing RPC | RPC קיימים בפרוד (`get_signing_link_by_token`, …); advisors WARN על DEFINER+anon | token/replay E2E, מיגרציה hardening | branch `pr-e-rpc-signing` | staging | `/sign/:token` | snapshot | אחרי #7 ב-staging | SQL revert | אישור | **לא נבדק** (DB apply) |
| **#6** | Schema baseline | 18 טבלאות public, RLS on; buckets 3; 2 Edge פעילים | `schema_migrations` ריק ב-MCP; חסר `document_files` ב-tenants | repo: `20261017130000_tenant_document_files.sql` **לא מיושם** | MCP prod | מסמכי דייר | snapshot | apply מיגרציה מאושרת | rollback SQL | אישור apply מיגרציה | **מוכן חלקית** |
| **#28** | marketing_listings | **מקומי:** schema+RLS+מניעת כפול published; אין בפרוד | Storage, public search E2E | `draft/sql/20261207120000_*` | local 54422 | שיווק | bucket | אחרי #6 | DROP | אישור Draft PR | **מוכן חלקית** |
| **#21** | חידוש חוזים אטומי | **מקומי:** `renew_lease_atomic` מיידי/עתידי | concurrent/failure rollback | `draft/sql/20261207120000_lease_renewal_rpc_prep.sql` | local 54422 | חוזים | snapshot | אחרי #7 staging | DROP FUNCTION | אישור Draft | **מוכן חלקית** |
| Docs vault | כספת מסמכים | buckets `documents` פרטי, `agreements-pdf` פרטי; UI קיים | E2E העלאה בין משתמשים | אולי מיגרציה `tenant_document_files` | prod חלקי | מסמכים | — | עם #6 | — | המתין ל-#6 | **מוכן חלקית** |

## אימות תשתית (8 בדצמבר)

| פריט | תוצאה |
|------|--------|
| Production URL | 200 |
| Vercel על `main` | success (`6583b65`) |
| Edge Functions בפרוד | `admin-import-deals`, `notify-share` בלבד |
| Supabase local NexEstate | **פעיל** — `54421–54427` · seed + P0 scripts |
| MCP NexEstate | **פעיל** — read-only |

## שלמות נתונים (מונים בלבד, ללא PII)

| בדיקה | ממצא |
|--------|------|
| כפילויות שוכרים (טלפון) | 1 קבוצה, 5 שורות עודפות |
| כפילויות נכסים (כתובת) | 0 |
| חוזים פעילים אחרי `end_date` | **11** |
| חפיפת חוזים פעילים לאותה יחידה | **0** |
| שכירות פעילה ≠ שכירות ביחידה | **24** (ייתכן מכוון/היסטוריה) |
| פרופילים לפי role | admin 1, broker 1, partner 1 |

## אבטחה — advisors (לא סגור בפרוד עד deploy)

| ממצא | count | הערה |
|------|-------|------|
| SECURITY DEFINER ניתן ל-anon דרך RPC | 18 WARN | כולל `is_admin`, `current_user_role`, signing |
| Idem ל-authenticated | 18 WARN | לבדוק EXECUTE revoke ממוקד |
| `set_updated_at` search_path | 1 WARN | |
| Leaked password protection | 1 WARN | Auth dashboard |

**תיקוני PR #7 / #3 / #5 — מוכנים ב-repo (`supabase/draft/`) — לא הופעלו בפרודקשן.**

## פעולות ידניות מומלצות

1. **פיתוח מקומי:** Studio `http://127.0.0.1:54423` · הרץ שוב `scripts/local-portfolio-seed.sql` ו-`local-p0-integration-tests.sql` אחרי איפוס DB.
2. **Commit ל-main (אופציונלי):** MCP stdio, `config.toml` פורטים, `supabase/draft/sql/*`, scripts, docs.
3. **פריסות שדורשות אישור:** #3 Edge → #7 migration → #6 tenant docs → #5 → #21/#28 (Draft).
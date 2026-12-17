# PR #136 — דוח מסירה סופי (Owner Principal + Hardening)

**תאריך:** 2026-12-17  
**יעד:** NexEstate בלבד (`ynpdtbgmbunntckqmcaf`)  
**PR:** Draft https://github.com/Nexestate/NexEstate-v2/pull/136

## 1. HEAD SHA

יעודכן לאחר ה-push (ראה `git log -1` בענף).

## 2. קבצים עיקריים ששונו

- `supabase/migrations/20261229163000_sprint_e_admin_user_management.sql`
- `supabase/functions/admin-manage-user/index.ts` (ללא שינוי מהותי נוסף בסבב זה)
- `src/lib/services/adminUsersService.ts`
- `src/pages/admin/UsersPage.tsx`
- `scripts/local-sprint-e-owner-principal-qa.mjs`
- `scripts/local-sprint-e-hardening-qa.mjs`
- docs: Runbook, Release plan, Roadmap, Delivery

## 3. מיגרציות ותלויות

| פריט | סטטוס |
|------|--------|
| `63000` | מעודכן מקומית; **לא** בפרוד |
| `62000` | לא נגענו; לא מיושם בפרוד |
| תלות | עצמאי מ־62000 |
| Bootstrap | לא רץ בפרוד; service_role בלבד |

## 4. מטריצת הרשאות סופית

| פעולה | מנהל רגיל | Owner Principal | הערות |
|-------|-----------|-----------------|--------|
| ניהול Broker/Buyer | כן | כן | |
| חסימת משתמש רגיל | כן | כן | |
| צפייה ב־Audit | כן | כן | |
| הענקת/הסרת admin/superadmin | לא | כן | ללא Owner → `owner_principal_required` |
| חסימת/ביטול חסימת מנהל | לא | כן | |
| revoke סשנים של מנהל | לא | כן | |
| פעולה על Owner | לא | לא (מסך רגיל) | `owner_principal_protected` / self |
| Bootstrap/Transfer | לא | לא (JWT) | service_role/ops בלבד |

## 5. תוצאות QA

- Owner Principal QA: **25 PASS / 0 FAIL**
- Hardening QA: **34 PASS / 0 FAIL** (כולל bootstrap מקומי)
- Edge HTTP אמיתי: Broker 403, banned admin 401, owner revoke 200
- רגרסיה עסקית מקומית: properties/units/tenants/leases/finance/support נספרים ללא שגיאה
- Production RO: **29 חוזים**; roles admin×2, broker×1; `63000`/`62000`/owner table — **לא** בפרוד

## 6. צילומי מסך

`docs/comms-audit/assets/sprint-e/` (עברית RTL; Dark/Light מסיבובים קודמים). Vite מקומי היה כבוי בסוף הסבב — צילומים קיימים מהקשחה נשמרו.

## 7. CI / Preview

יעודכן מול HEAD אחרי push.

## 8. סיכונים שנותרו

- Access JWT חתום עד פקיעה (חסום לנתונים מוגנים בשרת)
- קישורי Storage חתומים עד TTL
- תלות במבנה `auth.sessions` / `auth.refresh_tokens`
- Ban של QA עד **2026-12-24 08:38 UTC** — חסם תפעולי לפני פקיעה
- אין Bootstrap בפרוד עדיין → ניהול מנהלים ייחסם בבטחה אחרי migrate עד Bootstrap

## 9. פרסום / Rollback

ראו `SPRINT_E_RELEASE_PLAN_HE.md` + `SPRINT_E_OWNER_PRINCIPAL_RUNBOOK_HE.md`

## 10. Master Roadmap

עודכן `FUTURE_ADMIN_COMMS_ROADMAP_HE.md` (סבב E).

## 11. Production RO

- leases = **29**
- profiles roles: admin=2, broker=1
- אין `platform_owner_principal`, אין `63000`, אין `62000`
- אין שינויי כתיבה בפרוד

## החלטה

**NOT READY FOR RELEASE**

חסמים: אין אישור migrate/bootstrap/Edge/merge לפרוד; חסם QA Ban ל־24.12.

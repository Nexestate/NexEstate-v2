# PR #136 — Final Release Readiness Preflight

**תאריך:** 2026-12-17  
**יעד:** NexEstate בלבד · `ynpdtbgmbunntckqmcaf` · https://nexestate.co  
**אין שינויי פרודקשן במסמך זה — תכנון + RO בלבד.**

## HEAD

| מקור | SHA |
|------|-----|
| מקומי | `231e11904e2c86d5cd520a422cd5e471f3a19ad3` |
| GitHub branch | `231e11904e2c86d5cd520a422cd5e471f3a19ad3` |
| PR #136 head | `231e11904e2c86d5cd520a422cd5e471f3a19ad3` |
| התאמה | **זהה** · working tree נקי מול origin |

## CI / Preview

| בדיקה | תוצאה |
|-------|--------|
| Vercel | **pass** (Deployment completed) |
| Vercel Preview Comments | **success** |
| Commit status aggregate | **success** |
| Draft | נשאר Draft — אין Merge |

## QA (מקומי — סבבים קודמים על אותו ענף)

| suite | תוצאה |
|-------|--------|
| Owner Principal | 25 PASS / 0 FAIL |
| Hardening | 34 PASS / 0 FAIL |
| Edge HTTP | Broker 403 · banned admin 401 · revoke 200 |

## Owner Principal — מועמד (Production RO בלבד)

| שדה | ערך |
|-----|------|
| Email (לחיפוש RO בלבד) | `viner.michael@gmail.com` |
| **UUID מוצע** | `e5b63eaa-1a80-4e55-b051-8ed423ef29c5` |
| role | `admin` |
| banned | **לא** (`banned_until` null) |
| email confirmed | **כן** |
| last_sign_in_at | 2026-12-17 08:34:00 UTC |

**אין Bootstrap עד אישור מפורש של זהות UUID זו.**

## חשבון QA — מצב נוכחי (ללא שינוי)

| שדה | ערך |
|-----|------|
| Email | `phase1.qa.admin@nexestate.co` |
| UUID | `bf54e99b-e84f-403a-90c2-d0ab4f4126cb` |
| role | `admin` |
| banned | **כן** עד **2026-12-24 08:38:47 UTC** |

### תוכנית פרישה (לביצוע רק באישור, אחרי Bootstrap)

1. Owner (או service_role מבוקר) מוריד role → `buyer` דרך `admin_assign_user_role` (עם reason + audit).
2. `admin_force_revoke_sessions` על UUID ה־QA.
3. חסימה ארוכת טווח (`banned_until` רחוק / indefinite) דרך `admin_set_user_ban`.
4. וידוא: login נכשל, `is_admin()=false`, אין גישה ל־`/admin`.
5. **אין מחיקה.**

חלון: להשלים לפני **24.12.2026 08:38 UTC**.

## Production RO — שלמות

| בדיקה | תוצאה |
|-------|--------|
| leases | **29** |
| profiles | admin×2, broker×1 |
| `63000` applied | **false** |
| `62000` applied | **false** |
| `platform_owner_principal` | **לא קיים** |

## נתיבי גישה מוגנים (סיכום אימות)

| נתיב | הגנה |
|------|------|
| PostgREST tables | RESTRICTIVE `ban_gate_*` + permissive קיים |
| Storage authenticated | RESTRICTIVE על `storage.objects` |
| SECURITY DEFINER RPCs | `require_active_user` + שערי admin/owner |
| Edge `admin-manage-user` | fail-closed `is_admin()` |
| הענקת admin | Owner בלבד; מנהל רגיל → `owner_principal_only` |
| Owner account | `owner_principal_protected` + self guards |
| Public/anon | לא נפגע (RESTRICTIVE ל־authenticated בלבד) |
| service_role | נשמר |

Residual ידוע (לא חוסם controlled release): JWT חתום עד פקיעה; Storage signed URLs עד TTL.

## סדר פרסום מבוקר (לביצוע רק באישור)

0. **אישור זהות Owner** = UUID `e5b63eaa-…`  
1. **גיבוי** DB snapshot / אפשרות שחזור מאומתת  
2. **Migration `63000` בלבד** (לא 62000)  
   - Checkpoint: `platform_owner_principal` קיימת וריקה; RESTRICTIVE פעיל; Broker/Buyer login+קריאה עסקית עובדים; ניהול מנהלים → `owner_principal_required`  
3. **Bootstrap** (service_role SQL לפי Runbook) עם UUID המאושר  
   - Checkpoint: `is_owner_principal()` לבעלים; Owner יכול למנות/לחסום admin; מנהל רגיל לא  
4. **Edge deploy** `admin-manage-user`  
   - Checkpoint: HTTP revoke עם JWT Owner; Broker → 403  
5. **Merge Draft→main + FE deploy (Vercel)**  
   - Checkpoint: `/admin/users` מציג תג בעלים; פעולות מושבתות כמצופה  
6. **פרישת QA** (demote→buyer, revoke, ban ארוך)  
7. **Production UAT** (login Owner, ban/role על QA, רגרסיה חוזים/פניות)  
8. סגירת סבב E ב־Roadmap

### תאימות גרסאות / מצבי ביניים

| מצב | משתמשים תקינים | מנהלים |
|-----|----------------|--------|
| לפני migrate | ללא שינוי | כיום |
| אחרי 63000 לפני Bootstrap | עסקי תקין | ניהול מנהלים חסום בבטחה |
| אחרי Bootstrap לפני Edge | FE+RPC מלאים לבעלים | Edge revoke ישן עלול להיות חלש עד deploy — RPC עדיין אוכף |
| אחרי FE | UI תואם מדיניות | |

## Rollback בטוח (לכל שלב)

| שלב כשל | פעולה | אסור |
|---------|--------|------|
| אחרי migrate | השאר שערי ban; אל תשחזר `is_admin` ישן בלי ban-awareness | מחיקת Audit; unban גורף |
| אחרי Bootstrap שגוי | `admin_transfer_owner_principal` ל־UUID מאומת (ops) | Bootstrap חוזר; FE write |
| אחרי Edge | redeploy גרסה קודמת / השבתת פונקציה; RPC נשאר מקור אמת | חשיפת service_role |
| אחרי FE | revert deploy; מדיניות DB נשארת | rollback שמרחיב הרשאות |
| כללי | שמירת 29 חוזים ונתונים עסקיים | מחיקת משתמשים |

## חסמים לביצוע (לא ל־READY controlled)

1. אישור מפורש לזהות Owner UUID  
2. אישור מפורש ל־migrate / bootstrap / Edge / merge  
3. ביצוע פרישת QA לפני 24.12.2026 08:38 UTC  

## החלטה

**READY FOR CONTROLLED RELEASE**

(מוכן לביצוע מבוקר באישור מפורש — לא בוצע עדיין שום צעד פרודקשן.)

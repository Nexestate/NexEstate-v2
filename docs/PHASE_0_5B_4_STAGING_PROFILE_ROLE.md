# Phase 0.5B.4 — בדיקות staging לתיקון הרשאות (profiles.role)

**אין** להחיל על פרודקשן `ynpdtbgmbunntckqmcaf` עד אישור מפורש.

## מיגרציה

`supabase/migrations/20261205120000_profiles_role_guard.sql`

## סביבה מבודדת

1. `npx supabase start` (Docker) — פרויקט מקומי בלבד.
2. `npx supabase db reset` — **רק מקומי**, מחיל migrations מ-`supabase/migrations/` + seed אם קיים.
3. לפני apply ב-staging מרוחק: הרץ `supabase/rollbacks/profiles_role_guard_capture_before_apply.sql` ושמור ארכיון.

## תרחישים (לא E2E אוטומטי בפרוד)

| ID | תרחיש | צפוי |
|----|--------|------|
| S1 | משתמש רגיל מעדכן `full_name` | מותר |
| S2 | משתמש רגיל מנסה `role=admin` ב-UPDATE | נחסם (trigger + WITH CHECK) |
| S3 | Signup עם metadata `role=superadmin` | פרופיל `buyer` |
| S4 | `claim_my_pending_invites` עם הזמנה | role מההזמנה |
| S5 | אדמין מעדכן role של משתמש אחר | מותר |

SQL ידני: `supabase/tests/profile_role_escalation.sql`  
מטריצה: `docs/PHASE_0_5B_3_PR4_TEST_MATRIX.md`

## סטטוס אוטומציה

| בדיקה | סטטוס |
|--------|--------|
| `npm test` על main | עובר (ללא DB) |
| מיגרציה על DB מקומי | **טרם בוצע** — הרץ לאחר `supabase start` |

## Rollback

`supabase/rollbacks/profiles_role_guard_rollback.sql` + ארכיון capture.
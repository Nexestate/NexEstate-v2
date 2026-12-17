# PR #4 — מטריצת בדיקות (staging / מקומי בלבד)

**אין** להריץ בפרודקשן. בדיקות E2E אמיתיות דורשות Supabase מקומי או פרויקט staging נפרד.

## וקטורי escalation — צפי לאחר מיגרציה

| # | תרחיש | צפוי | סוג בדיקה |
|---|--------|------|-----------|
| E1 | משתמש מחובר `PATCH profiles SET role='admin'` על עצמו | נדחה / role לא משתנה | SQL + JWT staging |
| E2 | הרשמה עם `user_metadata.role=superadmin` | פרופיל `buyer` | Auth API staging |
| E3 | Google OAuth משתמש חדש | פרופיל נוצר, `buyer` | E2E staging |
| E4 | עדכון `full_name` / `phone` עצמי | מותר | SQL staging |
| E5 | `claim_my_pending_invites` עם הזמנה תקפה | role מ-`intended_role` | SQL/RPC staging |
| E6 | אדמין מעדכן role משתמש אחר | מותר | SQL staging |
| E7 | UPSERT profile ידני מ-client | אין INSERT policy לרוב המשתמשים | RLS staging |
| E8 | קריאת REST ל-`handle_new_user` | 404/permission denied | REST staging |

## מנגנון trigger

- `profiles_prevent_role_self_escalation` משתמש ב-`auth.uid()` + `profiles.role` — **לא** ב-user_metadata.
- `SECURITY DEFINER` + `SET search_path = public`.

## סטטוס אוטומציה (0.5B.3)

| בדיקה | סטטוס |
|--------|--------|
| ניתוח קוד / מדיניות פרוד (READ-ONLY) | בוצע ב-0.5B.1–2 |
| `npm test` על main | עובר |
| הרצת מיגרציה על DB מקומי | **NOT TESTED** — `supabase db` דורש Docker + הרשאות |

## Rollback

ראה `supabase/rollbacks/profiles_role_guard_rollback.sql` + ארכיון capture.
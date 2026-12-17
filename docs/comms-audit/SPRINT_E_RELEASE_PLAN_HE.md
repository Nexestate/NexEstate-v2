# Sprint E / PR #136 — תוכנית פרסום עתידית ו־Rollback

**סטטוס:** מוכן לתכנון בלבד. **אין** migrate / bootstrap / Edge deploy / merge ללא אישור נפרד.

## חסם תפעולי ידוע

- `phase1.qa.admin@nexestate.co` — Ban עד **2026-12-24 08:38:47 UTC**.
- אין לשנות את החשבון כעת; לפני פקיעה: הארכת Ban או השלמת פרישת QA מאושרת.

## סדר פרסום מומלץ

1. **גיבוי** פרודקשן (DB snapshot).
2. **אימות זהות Owner** מחוץ לקוד (UUID + תפקיד + לא חסום).
3. **Merge PR #136** רק אחרי READY מפורש.
4. **Migration `20261229163000`** (עצמאית מ־62000).
5. **Bootstrap Owner** (service_role SQL לפי Runbook) — מצב ביניים לפני bootstrap: פעולות ניהול מנהלים נכשלות בבטחה; Broker/Buyer רגילים עובדים.
6. **Edge deploy** `admin-manage-user`.
7. **FE** כבר ב־bundle של המיזוג.
8. **Production UAT** על חשבון QA / תרחישי בעלים.
9. **פרישת חשבון QA** רק אחרי UAT (לא עכשיו).

## מצבי ביניים

| מצב | התנהגות |
|-----|---------|
| מיגרציה בלי bootstrap | שערי ban/RLS פעילים; ניהול מנהלים → `owner_principal_required` |
| אחרי bootstrap | Owner מנהל מנהלים; מנהל רגיל מנהל Broker/Buyer |
| Edge ישן לפני deploy | RPC עדיין אוכף; Edge revoke ייכשל עד deploy |

## Rollback בטוח (נבדק מקומית ברמת עקרון)

1. **לא** למחוק Audit / לבטל חסימות / לשחזר תפקידים גורפת.
2. השארת `auth_uid_not_banned` + RESTRICTIVE + `require_active_user` גם אם מסירים UI.
3. אם מבטלים מדיניות Owner בלבד — להשאיר שערי חסימה.
4. שחזור `is_admin()` ישן **ללא** ban-awareness = פרצה; אסור.

## Residual סיכונים

- Access JWT נשאר חתום עד פקיעה (חסום לנתונים מוגנים בשרת).
- קישורי Storage חתומים עד TTL.
- תלות במבנה `auth.sessions` / `auth.refresh_tokens` ל־revoke לפי UUID.

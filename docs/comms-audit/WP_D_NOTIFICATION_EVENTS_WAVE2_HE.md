# WP-D Wave 2 — תשתית אירועי התראות

**סטטוס:** פיתוח (scaffold + בדיקות + SQL מוחזק) · **לא** הוחל בפרודקשן  
**ענף:** `feature/d-admin-notifications-center` · PR #147  
**יעד תשתית (כשיאושר):** Supabase `ynpdtbgmbunntckqmcaf` בלבד

## עקרון
הרחבה של `notifications` + `useRealtimeNotifications` — **ללא** מערכת התראות מקבילה.

## סוגי אירוע (Wave 2)
| אירוע | מקור עתידי | קהל |
|--------|------------|-----|
| פנייה חדשה | `notify-public-inquiry` | אדמין פלטפורמה |
| כשל משלוח מייל | C1 / Resend | אדמין פלטפורמה |
| תשובת נכנסת | C2 webhook | אדמין פלטפורמה |
| סיום חוזה | jobs / leases RPC | סוכנות (tenant) |
| חוב / תשלום | finance edges | סוכנות |
| תחזוקה | maintenance WP | סוכנות / אדמין |
| כשל גיבוי | WP-BACKUP | אדמין |
| תקלת מערכת | platform ops | אדמין |

`severity_kind`: `planned_maintenance` מול `unexpected_outage` — העתק UI ב-`formatNotificationForViewer`.

## רכיבים
| שכבה | מיקום |
|------|--------|
| טקסונומיה + dedupe + deep links | `src/lib/notifications/*` |
| UI אדמין (רשימה קיימת) | `src/pages/admin/NotificationsPage.tsx` |
| Realtime (קיים) | `src/hooks/useRealtimeNotifications.ts` |
| SQL מוחזק | `supabase/migrations-held/20261217180000_wp_d_notification_events_wave2.sql` |

## הרשאות ו-RBAC
- **RLS:** משתמש רואה/מעדכן רק שורות עם `user_id = auth.uid()` (הוסר מדיניות "אדמין רואה הכל").
- **אמיט:** `emit_platform_notification` — `SECURITY DEFINER`, `service_role` בלבד; בודק קהל בקוד המפיק (Edge/RPC).
- **בידוד סוכנות:** `agency_profile_id` על השורה; רשימת נמענים נגזרת משרת מחברות סוכנות — לא מהלקוח.

## Dedupe
- מפתח: `buildNotificationDedupeKey` / עמודה `dedupe_key`.
- אינדקס ייחודי `(user_id, dedupe_key)`; אודיט `deduped` ב-`notification_emit_audit`.

## העדפות
- טבלת `notification_preferences` (מוחזק) + מיפוי FE ב-`preferences.ts`.
- localStorage הקיים נשאר עד סנכרון שרת.

## קישורים עמוקים
- `adminDeepLinkForEntity` + `resolveSafeNotificationLink` — רק נתיבים יחסיים מותרים.

## פערים לגל הבא
- [ ] חיווט מפיקים (inquiry, C1 fail, C2) ל-`emit_platform_notification`
- [ ] סנכרון העדפות localStorage ↔ DB
- [ ] בדיקות RLS אינטגרציה (local Supabase)
- [ ] `check-alerts` Edge (תחזוקת חוזים/חובות) — עדיין חסר ב-repo
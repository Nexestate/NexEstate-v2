# Sprint D — מרכז התראות אדמין (מימוש PR #147)

**סטטוס:** פעיל על טבלת `notifications` קיימת + RLS — **ללא** החלת `migrations-held/20261217180000_wp_d_notification_events_wave2.sql` בפרוד.

## מה נשלח ב-FE

- `/admin/notifications` — מרכז התראות (לא Placeholder): נקרא / סמן הכל, סינון לא נקרא, חומרה, משפחת אירוע, חיפוש.
- קישורים עמוקים מסוננים (`resolveSafeNotificationLink`).
- הודעות בעברית; `technical_detail` רק ל־`admin` / `superadmin`.
- תגיות `severity_kind` לתחזוקה מתוכננת מול תקלה — אם העמודות חסרות בפרוד, ה-UI ממשיך לעבוד (שדות אופציונליים).
- העדפות מורחבות ב־`localStorage` (מרכז התראות + טאב התראות באדמין).
- `useNotificationsListRefresh` — רענון רשימה בזמן אמת.
- `emitInApp.ts` — עזרי `createNotification` לפנייה / כשל מייל **ללא** שליחת מייל חיצוני; מחווט ממרכז תמיכה כשערוץ מייל נכשל.

## פערים מכוונים (שלב הבא — Edge / held SQL)

| נושא | הערה |
|------|------|
| `emit_platform_notification` RPC | קיים רק ב־**migrations-held**; לא מוחל בפרוד |
| `emitServer.ts` + `scripts/lib/platform-notification-emit.mjs` | מיפוי ל-RPC + dry-run לסקריפטים (גיבוי, סריקת חוזה stub) · Edge: `planEdgeEmitPlatformNotification` |
| מפיקי Edge `notify-public-inquiry` | in-app לאדמין נשען על `claim_public_inquiry_inapp_notify` (service_role) — לא על FE emit |
| פניות חדשות לכל אדמיני פלטפורמה | דורש פאנאאוט שרת (held SQL או Edge), לא רק `createNotification` מהדפדפן |
| `notification_preferences` בדאטאבייס | טבלה ב-held; UI משתמש ב-localStorage עד deploy |
| dedupe_key ברמת DB | בדפדפן: מניעת כפילות בסשן בלבד (`sessionStorage`) |

## בדיקות

- `src/lib/notifications/notificationWave2.test.ts`
- `src/lib/services/notificationsService.test.ts`
- `npm run test` (יחידות `src/` + `scripts/lib/`)
- `npm run build`
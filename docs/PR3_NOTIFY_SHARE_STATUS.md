# PR #3 — notify-share (סטטוס)

## בוצע בסשן

- DB-backed idempotency + rate limit (`notify_share_deliveries` + `assertDeliveryAllowed`).
- 503 אם הטבלה לא קיימת (fail closed — לא שליחת מייל).

## בדיקות אוטומטיות

- `npm test` — 28 בדיקות (logic + authorize).

## חסר / NOT TESTED

- אינטגרציה מול Postgres אמיתי עם טבלת delivery.
- בקשות מקבילות מספר instances Edge.
- E2E מול פרונט `usePropertyShares`.
- שליחת מייל (מכוון — אין Resend בבדיקות).

## CI

- **Vercel:** deployment נכשל (`dpl_7UUG3pUvLWgm9Gwuwrbaf5bTX7Uh`) — בדיקה ב-Dashboard צוות `nexus-d804` / הרשאות פרויקט; לא זוהה כשל קוד מקומי (vitest עובר).

## פריסה

- אין deploy עד אישור. יש להחיל מיגרציה `20261205150000_notify_share_delivery_guard.sql` ב-**staging בלבד** לפני פריסת Edge.
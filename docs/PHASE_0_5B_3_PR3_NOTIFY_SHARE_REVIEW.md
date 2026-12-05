# PR #3 — סקירת notify-share (ללא deploy)

## מה תוקן

- אימות `Authorization: Bearer` + `auth.getUser` בשרת.
- `sharedByUserId` מה-client → **403** אם לא תואם ל-JWT (או התעלמות ממנו לשם השולח).
- `actorCanManageProperty` — broker/owner/admin/share edit לפני מייל.
- `verifyShareOrInviteExists` — שורת `pending_invites` או `property_shares` תואמת נמען.
- ולידציה ל-email, UUID, רמות הרשאה.
- Idempotency + rate limit **בזיכרון isolate** (ראה מגבלות).

## מגבלות מכוונות (לא מוסתרות)

| נושא | הערכה |
|------|--------|
| Rate limit / idempotency | **מקומי ל-instance** — לא הגנה מבוזרת מלאה בין replicas / cold start |
| service role | משמש לקריאות אימות **אחרי** שעברו בדיקות JWT והרשאה לוגית — לא נאמן ל-body לזהות שולח |
| Resend | ללא שינוי — `sendResendEmail` רק אחרי כל השלבים; בדיקות unit עם mock בלבד |

## תאימות פרונט

- `usePropertyShares` עדיין שולח `sharedByUserId` — תואם (שרת מאמת מול JWT).
- אין דרישת שינוי client לפני deploy.

## בדיקות

- Vitest: 15 tests (logic + authorize mocks) — **לא E2E**.
- אין שליחת מייל אמיתי.
# מסלול מהיר — ייבוא חוזי שכירות (עדיפות לבעלים)

יעד: `/broker/lease-import` ב-production. **אין קשר למסלול חתימה דיגיטלית.**

## מה עובד כבר בלי כתיבה לשרת

- העלאת PDF/DOCX בממשק (מקומי בדפדפן).
- חילוץ שדות, זיהוי נכס/יחידה/שוכר, תאריכים, סכומים ומע"מ.
- תצוגת מקדימה ומסך אישור לפני שמירה.
- `isAiLeaseImportPilotEnabled()` — פעיל תמיד (לא תלוי בדגל persist).

## מה נדרש לשמירת חוזה **אחד** בניסיון

| שלב | חובה | הערה |
|-----|------|------|
| Stage 2+3+3b | כן | כבר הוחל לפי דיווח — RPC `apply_lease_import_atomic` |
| `stage4-persist-preflight.sql` | כן | אימות לפני פתיחת שער |
| `stage4-persist-enable-server-gate.sql` | כן | אישור כתיבה עסקית |
| Vercel `VITE_ENABLE_AI_LEASE_PERSIST=true` | כן | Production בלבד + redeploy |
| כרטסת / הוצאות / חשבוניות | לא | נשארים כבויים |
| חתימה / signed-contracts / Edge חתימה | לא | מסלול נפרד |
| `writes_enabled` כללי אחר | לא | רק שער lease persist |

## שמירת מסמך מקור

- העלאה ל-Storage (דלי מסמכים מבודד) — מומלץ; `isAiLeaseStorageUploadEnabled()` פעיל ב-live כברירת מחדל.
- לא חוסם חילוץ אם ההעלאה נכשלת — השמירה העסקית עדיין דורשת שלב 4.

## לפני החוזה הראשון

1. `STAGE4_PERSIST_HE.md` — preflight → שער → Vercel → אימות.
2. `FIRST_REAL_LEASE_IMPORT_HE.md` — תרחיש אחד (עדכון / החלפת שוכר / עתידי).
3. ייצוא נקודתי של חוזה/שוכר/יחידה לגיבוי.

## GO / NO-GO

- **חילוץ + preview:** GO כבר היום (ללא שינוי פרודקשן).
- **שמירת חוזה אחד:** GO אחרי שלב 4 + redeploy — **לא** דורש חתימה.
- **חתימה דיגיטלית:** NO-GO עד security apply + service-grants + דלי + Edge.
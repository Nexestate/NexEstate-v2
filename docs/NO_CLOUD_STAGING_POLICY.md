# NexEstate — אין Staging בענן (החלטת בעלים, Dec 2026)

**מחייב:** לא יוקם פרויקט Supabase נוסף (`nexestate-staging` או אחר). לא יבוקש שוב אישור לכך.

## תשתיות מותרות לפיתוח ו-QA

| תשתית | שימוש |
|--------|--------|
| Supabase Production `ynpdtbgmbunntckqmcaf` | **MCP / קריאה בלבד** — לא migrations, לא Auth/RLS/Edge/Storage writes |
| Supabase Local (54421–54427) | Auth API אמיתי, Postgres, Storage, Edge מקומי |
| Docker | DB מקומי, `psql` |
| Vitest / Playwright | יחידה + E2E מקומי |
| Vercel Preview | פריסות ענף; **Production** — רק אימות SHA (GitHub Deployments) |

## מה לא ניתן לשחזר מקומית (תיעוד סיכון + אימות מבוקר אחרי פריסה מאושרת)

- Google OAuth E2E מלא (IdP חיצוני + redirect פרוד)
- Resend / מייל אמיתי
- Kong `verify_jwt` על Edge מארח (מקומי: לעיתים `functions serve --no-verify-jwt`)
- חתימה דיגיטלית + PDF בפרוד עם secrets ענן

**אין לעקוף** בדיקות אבטחה מהותיות — מטריצת JWT, RLS, RPC ו-Storage מקומית נשארת חובה לפני אישור infra.
# שלב 4 — הפעלת שמירה אמיתית

יעד בלבד: Supabase `ynpdtbgmbunntckqmcaf` · `https://www.nexestate.co` · Vercel `nexestate_v2`.

אין להפעיל שלב זה לפני שהחבילה המאוחדת של Stage 2+3+3b עברה, וכל שורות הסיכום `ok=true`.

שער הכתיבה בשרת נשאר כבוי עד אישור נפרד לשלב זה.

## 1. Preflight

העתיקו במלואו את `sql/stage4-persist-preflight.sql`. כל הערכים חייבים להתאים, כולל `persist_writes_enabled=false`.

## 2. שער שרת

אחרי אישור מפורש לכתיבה עסקית:

העתיקו במלואו את `sql/stage4-persist-enable-server-gate.sql`.

צפוי: `writes_enabled=true`.

## 3. Vercel

1. פתחו את פרויקט `nexestate_v2`.
2. Settings → Environment Variables.
3. הוסיפו או עדכנו ב-Production בלבד: `VITE_ENABLE_AI_LEASE_PERSIST=true`.
4. אל תשנו `VITE_ENABLE_FINANCE_LEDGER`. הוא נשאר כבוי.
5. Redeploy ל-Production.

## 4. אימות אחרי פרסום

1. היכנסו כברוקר ל-`https://www.nexestate.co/broker/lease-import`.
2. ודאו שאין הודעת «כתיבה עסקית לשרת כבויה» במסך האישור.
3. עדיין אל תשמרו חוזה אמיתי לפני קריאת `FIRST_REAL_LEASE_IMPORT_HE.md`.
4. ב-SQL Editor, קריאה בלבד:

```sql
SELECT writes_enabled FROM public.lease_persist_runtime WHERE singleton;
SELECT count(*) AS leases FROM public.leases;
SELECT count(*) AS tenants FROM public.tenants;
SELECT count(*) AS units FROM public.property_units;
SELECT count(*) AS history_rows FROM public.lease_rental_history;
```

לפני הייבוא הראשון: `writes_enabled=true`, חוזים 29, שוכרים 31, יחידות 30, היסטוריה 0.

## 5. כיבוי חירום

1. העתיקו במלואו את `sql/stage4-persist-disable-server-gate.sql`.
2. ב-Vercel הסירו או כבו `VITE_ENABLE_AI_LEASE_PERSIST`.
3. Redeploy Production.
4. כיבוי הדגל אינו מבטל שמירה שכבר בוצעה. היסטוריה וחוזים קודמים נשארים.

## מה לא עושים בשלב זה

- אין Edge Function חדש ואין cron.
- אין הפעלת כרטסת פיננסית.
- אין מחיקת נתונים קיימים.
- אין שליחת חוזה אמיתי לספק AI חיצוני.

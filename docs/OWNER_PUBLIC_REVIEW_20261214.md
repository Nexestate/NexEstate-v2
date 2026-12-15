# סקירת בעלים — אתר ציבורי (מעודכן)

## הפעלה (מקומי בלבד)

```powershell
cd C:\Users\User\NexEstate-v2
# Supabase מקומי: 127.0.0.1:54421
npm run dev
```

**Base:** http://localhost:5173

## קישורים ישירים

| דף | URL |
|----|-----|
| דף הבית | http://localhost:5173/ |
| פתרונות | http://localhost:5173/solutions |
| מתווכים | http://localhost:5173/solutions/brokers |
| משרדים | http://localhost:5173/solutions/agencies |
| בעלי נכסים | http://localhost:5173/solutions/owners |
| מנהלי נכסים | http://localhost:5173/solutions/managers |
| קונים | http://localhost:5173/solutions/buyers |
| צור קשר | http://localhost:5173/contact |
| מחירי שוק | http://localhost:5173/prices |
| מחשבון תשואה | http://localhost:5173/calculator |
| שוק נכסים | http://localhost:5173/market |
| מכירות פומביות | http://localhost:5173/auctions |
| מפת עסקאות (תכנון) | http://localhost:5173/deals |
| הזדמנויות | http://localhost:5173/opportunities |
| שחקני שוק | http://localhost:5173/players |

## נתונים

- **אין** חיבור לפרודקשן בבדיקות מקומיות.
- פניות ציבוריות → טבלה מקומית `public_site_inquiries` (מיגרציה `20261229130000` — לא מאושרת לפרוד).

## צילומי מסך לבדיקה

`docs/screenshots/public/solutions/` — 390 / 768 / 1280

## משוב מבוקש

1. ניסוח Hero ו-CTA.
2. תדירות popup (14 שניות).
3. מקור נתוני שוק עתידי.
4. פרטי קשר מאומתים בפוטר.
5. אישור rollback פרודקשן (נפרד).

**ללא Vercel** לסקירה זו.
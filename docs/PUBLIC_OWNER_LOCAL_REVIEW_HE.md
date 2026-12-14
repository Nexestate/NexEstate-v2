# סקירת בעלים מקומית — אתר ציבורי ותמיכה (14.12.2026)

## הפעלה

1. Supabase מקומי: `npx supabase start` (פורט 54421).
2. מיגרציות: `npx supabase db reset` או `migration up` — כולל `20261229145000_support_ticket_messages`.
3. `.env.local` עם `VITE_SUPABASE_URL=http://127.0.0.1:54421` ו-anon מקומי.
4. `npm run dev` → **http://localhost:5173**

## קישורים לבדיקה

| נושא | כתובת |
|------|--------|
| דף בית | http://localhost:5173/ |
| ניווט (פתרונות / כלים) | כל דף ציבורי — כותרת עליונה |
| פתרון מתווכים | http://localhost:5173/solutions/brokers |
| עוזר מבקרים | כפתור «שאלות נפוצות» בפינה |
| צור קשר | http://localhost:5173/contact |
| מחשבון | http://localhost:5173/calculator |
| מחירי שוק | http://localhost:5173/prices |
| שוק | http://localhost:5173/market |
| תמיכה (מחובר) | http://localhost:5173/broker/settings → לשונית פרטיות/תמיכה |
| אדמין פניות | http://localhost:5173/admin/support |

## צילומי ניווט

לאחר הרצת `npx playwright test e2e/capture-public-nav-screenshots.spec.ts --project=desktop`:

`docs/screenshots/public/nav/after/header-{320,390,768,1024,1280,1366,1440,1920}.png`

לפני התיקון: השוו לצילומי audit קודמים או לסעיף UAT ב-`OWNER_PUBLIC_REVIEW_20261214.md`.

## SEO מקומי (ללא JS)

```powershell
npm run build
npm run verify:public-seo
npm run preview
# בדיקה: Invoke-WebRequest http://localhost:4173/solutions/brokers -UseBasicParsing | Select-String "public-static-content"
```

## צ'קליסט קבלה (עברית)

- [ ] לוגו נראה במלואו בכל הרוחבים
- [ ] אין גלילה אופקית
- [ ] תפריטי פתרונות ומידע וכלים נפתחים ונגישים במקלדת
- [ ] עוזר אתר לא חוסם ניווט; פופאפ שיווקי לא במקביל לעוזר פתוח
- [ ] טופס צור קשר שומר מקור (`source_path`)
- [ ] תמיכה: פתיחה → תשובת אדמין → התראה → שרשור — משתמש אחר חסום
- [ ] אין טענות מחיר/נתוני שוק מזויפים בדף הבית

**אין דחיפה ל-Vercel לצורך סקירה זו.**